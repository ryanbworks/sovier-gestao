import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { generateId } from "better-auth";
import { and, asc, desc, eq, gt, isNotNull } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { account, atividades, codigos, convites, errosDePin, pins, session, user } from "@/db/schema";
import { ErroDaLoja } from "@/dominio/erro";
import { guardarPin, pinFraco } from "./pin";

type Dados = { nome: string; email: string; senha: string; pin: string };

/** Só para o banco de exemplo e os testes, que precisam de gente pronta. Na loja, cada uma cria o próprio acesso pelo link. */
export async function salvarPessoa(banco: Banco, dados: Dados, chave: string) {
  const email = dados.email.trim().toLowerCase();
  const [senha, pin] = await Promise.all([hashPassword(dados.senha), guardarPin(dados.pin, chave)]);
  return banco.transaction((tx) => {
    const existente = tx.select().from(user).where(eq(user.email, email)).get();
    const id = existente?.id ?? generateId();
    if (existente) {
      tx.update(user).set({ name: dados.nome, ativo: true, updatedAt: new Date() }).where(eq(user.id, id)).run();
      tx.update(account)
        .set({ password: senha, updatedAt: new Date() })
        .where(and(eq(account.userId, id), eq(account.providerId, "credential")))
        .run();
      tx.delete(session).where(eq(session.userId, id)).run();
      tx.delete(errosDePin).where(eq(errosDePin.pessoaId, id)).run();
    } else {
      tx.insert(user).values({ id, name: dados.nome, email, emailVerified: true }).run();
      tx.insert(account)
        .values({ id: generateId(), userId: id, accountId: id, providerId: "credential", password: senha })
        .run();
    }
    tx.insert(pins).values({ pessoaId: id, hash: pin }).onConflictDoUpdate({ target: pins.pessoaId, set: { hash: pin } }).run();
    return { id, nova: !existente };
  });
}

function conferirSenha(senha: string) {
  if (senha.length < 10) throw new ErroDaLoja("A senha precisa de 10 letras ou mais.");
  if (senha.length > 128) throw new ErroDaLoja("Use uma senha de até 128 letras.");
}
function conferirPinNovo(pin: string) {
  if (!/^\d{4}$/.test(pin)) throw new ErroDaLoja("O PIN tem 4 números.");
  if (pinFraco(pin)) throw new ErroDaLoja("Esse PIN é muito fácil de adivinhar. Escolha outro.");
}
const anotar = (banco: Banco, pessoaId: string, descricao: string) => banco.insert(atividades).values({ pessoaId, descricao }).run();

/** Dias que o link de primeiro acesso vale. */
export const DIAS_DO_CONVITE = 3;
const resumo = (token: string) => createHash("sha256").update(token).digest("hex");

/** O link só aparece uma vez. No banco fica o resumo, que não serve para entrar. */
function convidar(banco: Pick<Banco, "insert">, pessoaId: string) {
  const token = randomBytes(32).toString("base64url");
  const novo = { tokenHash: resumo(token), venceEm: new Date(Date.now() + DIAS_DO_CONVITE * 24 * 60 * 60 * 1000) };
  banco.insert(convites).values({ pessoaId, ...novo }).onConflictDoUpdate({ target: convites.pessoaId, set: novo }).run();
  return `${process.env.BETTER_AUTH_URL}/primeiro-acesso/${token}`;
}

function conferirNomeEEmail(dados: { nome: string; email: string }) {
  const nome = dados.nome.trim().replace(/\s+/g, " ");
  const email = dados.email.trim().toLowerCase();
  if (!nome || nome.length > 40) throw new ErroDaLoja("Digite o nome, com até 40 letras.");
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 120) throw new ErroDaLoja("Digite um e-mail completo.");
  return { nome, email };
}

/** Cadastra sem senha nem PIN e devolve o link para ela criar os dois. */
export function cadastrarPessoa(banco: Banco, dados: { nome: string; email: string }, quem?: string) {
  const { nome, email } = conferirNomeEEmail(dados);
  return banco.transaction((tx) => {
    if (tx.select().from(user).where(eq(user.email, email)).get()) throw new ErroDaLoja("Já existe uma pessoa com esse e-mail.");
    const id = generateId();
    tx.insert(user).values({ id, name: nome, email, emailVerified: true }).run();
    tx.insert(account).values({ id: generateId(), userId: id, accountId: id, providerId: "credential" }).run();
    tx.insert(atividades).values({ pessoaId: quem ?? id, descricao: quem ? `Cadastrou ${nome}` : "Teve o acesso criado pelo servidor" }).run();
    return convidar(tx, id);
  });
}

const acharPessoa = (banco: Banco, id: string) => {
  const pessoa = banco.select().from(user).where(eq(user.id, id)).get();
  if (!pessoa) throw new ErroDaLoja("Não achei essa pessoa.");
  return pessoa;
};

/** A senha e o PIN param de valer na hora, em todos os aparelhos, e ela cria outros pelo link. */
export function resetarAcesso(banco: Banco, pessoaId: string, quem?: string) {
  const pessoa = acharPessoa(banco, pessoaId);
  if (pessoaId === quem) throw new ErroDaLoja("Para o seu acesso, use Trocar PIN ou senha.");
  if (!pessoa.ativo) throw new ErroDaLoja(`${pessoa.name} está sem acesso. Devolva o acesso primeiro.`);
  return banco.transaction((tx) => {
    tx.update(account).set({ password: null, updatedAt: new Date() }).where(and(eq(account.userId, pessoaId), eq(account.providerId, "credential"))).run();
    tx.delete(pins).where(eq(pins.pessoaId, pessoaId)).run();
    tx.delete(errosDePin).where(eq(errosDePin.pessoaId, pessoaId)).run();
    tx.delete(session).where(eq(session.userId, pessoaId)).run();
    tx.insert(atividades).values({ pessoaId: quem ?? pessoaId, descricao: quem ? `Resetou o acesso de ${pessoa.name}` : "Teve o acesso resetado pelo servidor" }).run();
    return convidar(tx, pessoaId);
  });
}

/** De quem é o link, se ele ainda vale. */
export function lerConvite(banco: Banco, token: string) {
  return banco
    .select({ id: user.id, nome: user.name, email: user.email })
    .from(convites)
    .innerJoin(user, eq(user.id, convites.pessoaId))
    .where(and(eq(convites.tokenHash, resumo(token)), gt(convites.venceEm, new Date()), eq(user.ativo, true)))
    .get();
}

const CONVITE_VENCIDO = "Este link não vale mais. Se você já criou a senha, é só entrar. Se não, peça um link novo.";

/** O link vale uma vez: some na mesma hora em que a senha e o PIN são gravados. */
export async function criarAcesso(banco: Banco, token: string, d: { senha: string; pin: string }, chave: string) {
  // Confere antes de fazer a conta da senha, que é pesada de propósito. Link inventado não dá trabalho ao servidor.
  if (!lerConvite(banco, token)) throw new ErroDaLoja(CONVITE_VENCIDO);
  conferirSenha(d.senha);
  conferirPinNovo(d.pin);
  const [senha, pin] = await Promise.all([hashPassword(d.senha), guardarPin(d.pin, chave)]);
  return banco.transaction((tx) => {
    const pessoa = lerConvite(tx as unknown as Banco, token);
    if (!pessoa) throw new ErroDaLoja(CONVITE_VENCIDO);
    tx.delete(convites).where(eq(convites.pessoaId, pessoa.id)).run();
    tx.update(account).set({ password: senha, updatedAt: new Date() }).where(and(eq(account.userId, pessoa.id), eq(account.providerId, "credential"))).run();
    tx.insert(pins).values({ pessoaId: pessoa.id, hash: pin }).onConflictDoUpdate({ target: pins.pessoaId, set: { hash: pin } }).run();
    tx.insert(atividades).values({ pessoaId: pessoa.id, descricao: "Criou a própria senha e o PIN" }).run();
    return pessoa.email;
  });
}

/** Sistema novo, sem ninguém para cadastrar a primeira pessoa. */
export const semNinguem = (banco: Banco) => !banco.select({ id: user.id }).from(user).limit(1).get();

/**
 * O endereço da loja é aberto na internet, então a primeira pessoa também precisa de um link. Ele sai da chave do
 * servidor, sem ficar guardado, e morre sozinho assim que existir alguém.
 */
const tokenDaPrimeira = (chave: string) => createHmac("sha256", chave).update("primeira pessoa do sistema").digest("base64url");
export const linkDaPrimeira = (chave: string) => `${process.env.BETTER_AUTH_URL}/primeiro-acesso/${tokenDaPrimeira(chave)}`;

export function valeParaPrimeira(banco: Banco, token: string, chave: string) {
  const certo = Buffer.from(tokenDaPrimeira(chave));
  const veio = Buffer.from(token);
  return veio.length === certo.length && timingSafeEqual(veio, certo) && semNinguem(banco);
}

export async function criarPrimeira(banco: Banco, token: string, dados: Dados, chave: string) {
  if (!valeParaPrimeira(banco, token, chave)) throw new ErroDaLoja(CONVITE_VENCIDO);
  const { nome, email } = conferirNomeEEmail(dados);
  conferirSenha(dados.senha);
  conferirPinNovo(dados.pin);
  const [senha, pin] = await Promise.all([hashPassword(dados.senha), guardarPin(dados.pin, chave)]);
  return banco.transaction(
    (tx) => {
      if (!semNinguem(tx as unknown as Banco)) throw new ErroDaLoja(CONVITE_VENCIDO);
      const id = generateId();
      tx.insert(user).values({ id, name: nome, email, emailVerified: true }).run();
      tx.insert(account).values({ id: generateId(), userId: id, accountId: id, providerId: "credential", password: senha }).run();
      tx.insert(pins).values({ pessoaId: id, hash: pin }).run();
      tx.insert(atividades).values({ pessoaId: id, descricao: "Criou o primeiro acesso do sistema" }).run();
      return email;
    },
    { behavior: "immediate" },
  );
}

/** Cada uma troca só o próprio acesso. Ela sai de todos os aparelhos em que estiver. */
export async function trocarAcesso(banco: Banco, pessoaId: string, d: { senha: string; pin: string }, chave: string) {
  const pessoa = acharPessoa(banco, pessoaId);
  if (!d.senha && !d.pin) throw new ErroDaLoja("Digite o PIN novo ou a senha nova.");
  if (d.senha) conferirSenha(d.senha);
  if (d.pin) conferirPinNovo(d.pin);
  const [senha, pin] = await Promise.all([d.senha ? hashPassword(d.senha) : null, d.pin ? guardarPin(d.pin, chave) : null]);
  banco.transaction((tx) => {
    if (senha) {
      tx.update(account).set({ password: senha, updatedAt: new Date() }).where(and(eq(account.userId, pessoa.id), eq(account.providerId, "credential"))).run();
    }
    if (pin) {
      tx.insert(pins).values({ pessoaId: pessoa.id, hash: pin }).onConflictDoUpdate({ target: pins.pessoaId, set: { hash: pin } }).run();
      tx.delete(errosDePin).where(eq(errosDePin.pessoaId, pessoa.id)).run();
    }
    tx.delete(session).where(eq(session.userId, pessoa.id)).run();
  });
  anotar(banco, pessoaId, `Trocou ${[pin && "o próprio PIN", senha && "a própria senha"].filter(Boolean).join(" e ")}`);
}

/** Ninguém tira o próprio acesso, então sempre sobra alguém. O que ela já fez continua com o nome dela. */
export function mudarAcesso(banco: Banco, pessoaId: string, ativo: boolean, quem: string) {
  const pessoa = acharPessoa(banco, pessoaId);
  if (pessoaId === quem) throw new ErroDaLoja("Você não pode tirar o próprio acesso.");
  if (pessoa.ativo === ativo) return;
  banco.transaction((tx) => {
    tx.update(user).set({ ativo, updatedAt: new Date() }).where(eq(user.id, pessoaId)).run();
    tx.delete(convites).where(eq(convites.pessoaId, pessoaId)).run();
    tx.delete(session).where(eq(session.userId, pessoaId)).run();
  });
  anotar(banco, quem, `${ativo ? "Devolveu" : "Tirou"} o acesso de ${pessoa.name}`);
}

export function listarPessoas(banco: Banco) {
  const comCodigo = new Set(banco.select().from(codigos).where(isNotNull(codigos.ligadoEm)).all().map((c) => c.pessoaId));
  return banco
    .select({ id: user.id, nome: user.name, email: user.email, ativo: user.ativo, vistoEm: user.vistoEm, pin: pins.pessoaId })
    .from(user)
    .leftJoin(pins, eq(pins.pessoaId, user.id))
    .orderBy(desc(user.ativo), asc(user.name))
    .all()
    .map(({ pin, ...p }) => ({ ...p, codigo: comCodigo.has(p.id), semAcesso: !pin }));
}
export type PessoaDaLoja = ReturnType<typeof listarPessoas>[number];
