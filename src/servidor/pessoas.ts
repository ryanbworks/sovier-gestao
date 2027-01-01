import { hashPassword } from "better-auth/crypto";
import { generateId } from "better-auth";
import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { account, atividades, codigos, errosDePin, pins, session, user } from "@/db/schema";
import { ErroDaLoja } from "@/dominio/erro";
import { guardarPin, pinFraco } from "./pin";

type Dados = { nome: string; email: string; senha: string; pin: string };

/** Cria a pessoa ou, se o e-mail já existe, troca nome, senha e PIN e encerra as sessões abertas. */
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
      // Quem cuida do servidor usa isto também quando ela perde o celular.
      tx.delete(codigos).where(eq(codigos.pessoaId, id)).run();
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

/** Pela tela, e-mail repetido é erro: trocar o acesso de alguém tem caminho próprio. */
export async function cadastrarPessoa(banco: Banco, dados: Dados, quem: string, chave: string) {
  const nome = dados.nome.trim().replace(/\s+/g, " ");
  const email = dados.email.trim().toLowerCase();
  if (!nome || nome.length > 40) throw new ErroDaLoja("Diga o nome dela, com até 40 letras.");
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 120) throw new ErroDaLoja("Digite um e-mail completo.");
  conferirSenha(dados.senha);
  conferirPinNovo(dados.pin);
  if (banco.select().from(user).where(eq(user.email, email)).get()) throw new ErroDaLoja("Já existe uma pessoa com esse e-mail.");
  await salvarPessoa(banco, { ...dados, nome, email }, chave);
  anotar(banco, quem, `Cadastrou ${nome}`);
}

const acharPessoa = (banco: Banco, id: string) => {
  const pessoa = banco.select().from(user).where(eq(user.id, id)).get();
  if (!pessoa) throw new ErroDaLoja("Não achei essa pessoa.");
  return pessoa;
};

/** Troca a senha, o PIN ou os dois. Ela sai de todos os aparelhos em que estiver. */
export async function trocarAcesso(banco: Banco, d: { pessoaId: string; senha: string; pin: string }, quem: string, chave: string) {
  const pessoa = acharPessoa(banco, d.pessoaId);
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
  anotar(banco, quem, `Trocou ${[pin && "o PIN", senha && "a senha"].filter(Boolean).join(" e ")} de ${pessoa.name}`);
}

/** Ninguém tira o próprio acesso, então sempre sobra alguém. O que ela já fez continua com o nome dela. */
export function mudarAcesso(banco: Banco, pessoaId: string, ativo: boolean, quem: string) {
  const pessoa = acharPessoa(banco, pessoaId);
  if (pessoaId === quem) throw new ErroDaLoja("Você não pode tirar o próprio acesso.");
  if (pessoa.ativo === ativo) return;
  banco.transaction((tx) => {
    tx.update(user).set({ ativo, updatedAt: new Date() }).where(eq(user.id, pessoaId)).run();
    tx.delete(session).where(eq(session.userId, pessoaId)).run();
  });
  anotar(banco, quem, `${ativo ? "Devolveu" : "Tirou"} o acesso de ${pessoa.name}`);
}

export function listarPessoas(banco: Banco) {
  const comCodigo = new Set(banco.select().from(codigos).where(isNotNull(codigos.ligadoEm)).all().map((c) => c.pessoaId));
  return banco
    .select({ id: user.id, nome: user.name, email: user.email, ativo: user.ativo, vistoEm: user.vistoEm })
    .from(user)
    .orderBy(desc(user.ativo), asc(user.name))
    .all()
    .map((p) => ({ ...p, codigo: comCodigo.has(p.id) }));
}
export type PessoaDaLoja = ReturnType<typeof listarPessoas>[number];
