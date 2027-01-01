import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { aparelhos, atividades, codigos, convites, session, user } from "@/db/schema";
import { cnpjValido, salvarLoja, verLoja } from "@/dominio/loja";
import { auth } from "@/servidor/auth";
import { conferirCodigo, emTexto, gerarCodigo, passoDe, prepararCodigo } from "@/servidor/codigo";
import { cadastrarPessoa, criarAcesso, criarPrimeira, lerConvite, linkDaPrimeira, listarPessoas, mudarAcesso, resetarAcesso, salvarPessoa, trocarAcesso, valeParaPrimeira } from "@/servidor/pessoas";
import { pinFraco } from "@/servidor/pin";

process.env.BETTER_AUTH_SECRET = "chave-so-dos-testes-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3000";

const global = globalThis as unknown as { bancoSovier?: Banco; authSovier?: unknown };
let banco: Banco;
let ids: string[];

beforeEach(async () => {
  global.bancoSovier = banco = abrirBanco(":memory:");
  global.authSovier = undefined;
  migrar(banco);
  ids = [];
  for (const [nome, pin] of [["Camila", "2580"], ["Renata", "1470"]]) {
    const dados = { nome, email: `${nome}@exemplo.test`, senha: `senha-de-${nome}`, pin };
    ids.push((await salvarPessoa(banco, dados, process.env.BETTER_AUTH_SECRET!)).id);
  }
});

let ip = 0;
async function pedir(caminho: string, corpo: unknown, cookies = "", outros: Record<string, string> = {}) {
  const r = await auth().handler(
    new Request(`http://localhost:3000/api/auth${caminho}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`,
        cookie: cookies,
        ...outros,
      },
      body: JSON.stringify(corpo),
    }),
  );
  const novos = r.headers.getSetCookie().map((c) => c.split(";")[0]);
  return { status: r.status, corpo: await r.json().catch(() => null), novos, cru: r.headers.getSetCookie() };
}
const comSenha = (nome = "Camila", cookies = "") =>
  pedir("/sign-in/email", { email: `${nome}@exemplo.test`.toLowerCase(), password: `senha-de-${nome}` }, cookies);
const aparelhoDe = (novos: string[]) => novos.find((c) => c.startsWith("sovier_aparelho="))!;
const pin = (pessoaId: string, numero: string, cookies: string) => pedir("/sign-in/pin", { pessoaId, pin: numero }, cookies);

it("PIN não funciona em aparelho que nunca entrou com senha", async () => {
  const r = await pin(ids[0], "2580", "");
  expect([r.status, r.corpo.code]).toEqual([403, "APARELHO_NOVO"]);
  expect((await pin(ids[0], "2580", "sovier_aparelho=inventado")).status).toBe(403);
  expect(banco.select().from(session).all()).toHaveLength(0);
});

it("depois da senha, as duas entram com PIN no mesmo aparelho", async () => {
  const entrada = await comSenha();
  expect(entrada.status).toBe(200);
  expect(entrada.cru.find((c) => c.startsWith("sovier_aparelho"))).toMatch(/HttpOnly/i);
  const aparelho = aparelhoDe(entrada.novos);
  const r = await pin(ids[1], "1470", aparelho);
  expect(r.status).toBe(200);
  expect(r.novos.some((c) => c.startsWith("sovier.session_token="))).toBe(true);
  expect(banco.select().from(session).all().at(-1)?.userId).toBe(ids[1]);
  await comSenha("Renata", aparelho);
  expect(banco.select().from(aparelhos).all()).toHaveLength(1);
});

it("cinco erros bloqueiam o PIN, mesmo o certo, até entrar com a senha", async () => {
  const aparelho = aparelhoDe((await comSenha()).novos);
  const codigos = [];
  for (let i = 0; i < 5; i++) codigos.push((await pin(ids[0], "9999", aparelho)).corpo.code);
  expect(codigos).toEqual(["PIN_ERRADO", "PIN_ERRADO", "PIN_ERRADO", "PIN_ERRADO", "PIN_BLOQUEADO"]);
  expect((await pin(ids[0], "2580", aparelho)).corpo.code).toBe("PIN_BLOQUEADO");
  expect((await pin(ids[1], "1470", aparelho)).status).toBe(200);
  await comSenha("Renata", aparelho);
  expect((await pin(ids[0], "2580", aparelho)).corpo.code).toBe("PIN_BLOQUEADO");
  await comSenha("Camila", aparelho);
  expect((await pin(ids[0], "2580", aparelho)).status).toBe(200);
});

it("tentativas ao mesmo tempo não passam do limite", async () => {
  const aparelho = aparelhoDe((await comSenha()).novos);
  const todas = await Promise.all(Array.from({ length: 12 }, () => pin(ids[0], "9999", aparelho)));
  expect(todas.filter((r) => r.corpo.code === "PIN_ERRADO")).toHaveLength(4);
});

it("quem perdeu o acesso não entra de jeito nenhum", async () => {
  const aparelho = aparelhoDe((await comSenha()).novos);
  banco.update(user).set({ ativo: false }).where(eq(user.id, ids[0])).run();
  const antes = banco.select().from(session).all().length;
  expect((await pin(ids[0], "2580", aparelho)).status).toBe(401);
  expect((await comSenha()).status).not.toBe(200);
  expect(banco.select().from(session).all()).toHaveLength(antes);
});

it("adivinhar a senha de muitos endereços para em 10, sem trancar quem já usa o sistema", async () => {
  const registro = vi.spyOn(console, "warn").mockImplementation(() => {});
  const aparelho = aparelhoDe((await comSenha("Renata")).novos);
  const errar = (cookies = "") => pedir("/sign-in/email", { email: "renata@exemplo.test", password: "chute-do-ladrao" }, cookies);
  const todas = await Promise.all(Array.from({ length: 14 }, () => errar()));
  expect(todas.filter((r) => r.status === 401)).toHaveLength(10);
  expect(todas.filter((r) => r.status === 429 && r.corpo.code === "ESPERE")).toHaveLength(4);
  expect((await comSenha("Renata")).status, "nem a senha certa entra em aparelho desconhecido").toBe(429);
  expect((await comSenha("Camila")).status, "a outra pessoa não é afetada").toBe(200);
  expect((await pin(ids[1], "1470", aparelho)).status, "o aparelho dela continua").toBe(200);
  expect((await comSenha("Renata", aparelho)).status).toBe(200);
  expect((await comSenha("Renata")).status, "entrar de um aparelho conhecido libera").toBe(200);
  const linhas = registro.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("Entrada recusada"));
  expect(linhas.length).toBe(15);
  expect(linhas.filter((l) => /INVALID_EMAIL_OR_PASSWORD, "re…@exemplo\.test", origem 10\.0\./.test(l))).toHaveLength(10);
  expect(linhas.join()).not.toMatch(/renata@|chute/);
  registro.mockRestore();
});

it("ninguém cria conta pela internet", async () => {
  const r = await pedir("/sign-up/email", { name: "Alguém", email: "x@exemplo.test", password: "senha-bem-grande" });
  expect(r.status).not.toBe(200);
  expect(banco.select().from(user).all()).toHaveLength(2);
});

it("reconhece PIN fácil", () => {
  expect(["0000", "1234", "9876"].every(pinFraco)).toBe(true);
  expect(pinFraco("2580")).toBe(false);
});

describe("código de 6 números", () => {
  const chave = process.env.BETTER_AUTH_SECRET!;
  const senhaDaCamila = { email: "camila@exemplo.test", password: "senha-de-Camila" };
  const ligar = async (passo = passoDe(new Date())) => {
    const { texto } = (await prepararCodigo(banco, { id: ids[0], nome: "Camila" }, chave))!;
    const segredo = Buffer.from([...texto].map((l) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(l).toString(2).padStart(5, "0")).join("").match(/.{8}/g)!.map((b) => parseInt(b, 2)));
    expect(await conferirCodigo(banco, ids[0], gerarCodigo(segredo, passo), chave)).toBe("certo");
    return segredo;
  };

  it("gera os códigos do padrão RFC 6238", () => {
    const segredo = Buffer.from("12345678901234567890");
    const casos: [number, string][] = [[59, "287082"], [1111111109, "081804"], [1234567890, "005924"], [20000000000, "353130"]];
    for (const [segundo, codigo] of casos) expect(gerarCodigo(segredo, passoDe(new Date(segundo * 1000)))).toBe(codigo);
    expect(emTexto(segredo)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });

  it("aparelho novo pede o código; aparelho conhecido e a outra pessoa não", async () => {
    const conhecido = aparelhoDe((await comSenha()).novos);
    const segredo = await ligar();
    const antes = banco.select().from(session).all().length;
    const sem = await comSenha();
    expect([sem.status, sem.corpo.code, sem.novos]).toEqual([401, "PEDE_CODIGO", []]);
    const errado = await pedir("/sign-in/email", senhaDaCamila, "", { "x-codigo": "000000" });
    expect([errado.status, errado.corpo.code]).toEqual([401, "CODIGO_ERRADO"]);
    const usado = await pedir("/sign-in/email", senhaDaCamila, "", { "x-codigo": gerarCodigo(segredo, passoDe(new Date())) });
    expect(usado.corpo.code, "o mesmo código não vale duas vezes").toBe("CODIGO_ERRADO");
    expect(banco.select().from(session).all()).toHaveLength(antes);
    const certo = await pedir("/sign-in/email", senhaDaCamila, "", { "x-codigo": gerarCodigo(segredo, passoDe(new Date()) + 1) });
    expect(certo.status).toBe(200);
    expect(aparelhoDe(certo.novos)).toBeTruthy();
    expect((await comSenha("Camila", conhecido)).status).toBe(200);
    expect((await pin(ids[0], "2580", conhecido)).status).toBe(200);
    expect((await comSenha("Renata")).status).toBe(200);
  });

  it("senha errada não conta que o código existe, e cinco erros fazem esperar", async () => {
    const segredo = await ligar();
    expect((await pedir("/sign-in/email", { ...senhaDaCamila, password: "outra-senha-1" })).corpo.code).toBe("INVALID_EMAIL_OR_PASSWORD");
    const agora = new Date();
    const todas = await Promise.all(Array.from({ length: 8 }, () => conferirCodigo(banco, ids[0], "000000", chave, agora)));
    expect(todas.filter((r) => r === "errado")).toHaveLength(4);
    const proximo = gerarCodigo(segredo, passoDe(agora) + 1);
    expect(await conferirCodigo(banco, ids[0], proximo, chave, agora)).toBe("espere");
    const depois = new Date(agora.getTime() + 16 * 60_000);
    expect(await conferirCodigo(banco, ids[0], gerarCodigo(segredo, passoDe(depois)), chave, depois)).toBe("certo");
  });

  it("não vale antes do primeiro código certo, e o segredo fica cifrado", async () => {
    const { texto } = (await prepararCodigo(banco, { id: ids[0], nome: "Camila" }, chave))!;
    expect((await comSenha()).status).toBe(200);
    expect(JSON.stringify(banco.select().from(codigos).all())).not.toContain(texto);
  });
});

describe("pessoas pela tela", () => {
  const chave = process.env.BETTER_AUTH_SECRET!;
  const tokenDe = (link: string) => link.match(/^http:\/\/localhost:3000\/primeiro-acesso\/([\w-]{43})$/)![1];

  it("a pessoa nova cria a própria senha e o PIN pelo link, uma vez só", async () => {
    const nova = { nome: " Ana  Lima ", email: "Ana@Exemplo.test" };
    const token = tokenDe(cadastrarPessoa(banco, nova, ids[0]));
    expect(() => cadastrarPessoa(banco, nova, ids[0])).toThrow("Já existe uma pessoa com esse e-mail.");
    expect(listarPessoas(banco).find((p) => p.nome === "Ana Lima")).toMatchObject({ semAcesso: true, vistoEm: null });
    expect(JSON.stringify(banco.select().from(convites).all()), "o link não fica guardado").not.toContain(token);
    expect((await comSenha("Ana")).status, "sem senha, ninguém entra").toBe(401);
    expect((await pedir("/sign-in/email", { email: "ana@exemplo.test", password: "" })).status).not.toBe(200);

    expect(lerConvite(banco, "inventado")).toBeUndefined();
    await expect(criarAcesso(banco, "inventado", { senha: "senha-de-Ana", pin: "7391" }, chave)).rejects.toThrow("não vale mais");
    await expect(criarAcesso(banco, token, { senha: "curta", pin: "7391" }, chave)).rejects.toThrow("10 letras ou mais");
    await expect(criarAcesso(banco, token, { senha: "senha-de-Ana", pin: "1234" }, chave)).rejects.toThrow("fácil de adivinhar");
    // Dois toques juntos: só um grava.
    const duas = await Promise.allSettled([1, 2].map(() => criarAcesso(banco, token, { senha: "senha-de-Ana", pin: "7391" }, chave)));
    expect(duas.map((d) => d.status).toSorted()).toEqual(["fulfilled", "rejected"]);
    await expect(criarAcesso(banco, token, { senha: "outra-senha-dela", pin: "7391" }, chave)).rejects.toThrow("não vale mais");
    expect((await comSenha("Ana")).status).toBe(200);
    expect(banco.select().from(atividades).all().map((x) => x.descricao)).toEqual(["Cadastrou Ana Lima", "Criou a própria senha e o PIN"]);
  });

  it("a primeira pessoa do sistema se cadastra pelo link, e só ela", async () => {
    const token = tokenDe(linkDaPrimeira(chave));
    const bia = { nome: "Bia", email: "Bia@Exemplo.test", senha: "senha-de-Bia", pin: "7391" };
    expect(valeParaPrimeira(banco, token, chave), "já tem gente").toBe(false);
    await expect(criarPrimeira(banco, token, bia, chave)).rejects.toThrow("não vale mais");

    global.bancoSovier = banco = abrirBanco(":memory:");
    global.authSovier = undefined;
    migrar(banco);
    expect(valeParaPrimeira(banco, token, chave)).toBe(true);
    expect(valeParaPrimeira(banco, "inventado", chave)).toBe(false);
    expect(valeParaPrimeira(banco, token, "outra-chave")).toBe(false);
    await expect(criarPrimeira(banco, "inventado", bia, chave)).rejects.toThrow("não vale mais");
    await expect(criarPrimeira(banco, token, { ...bia, nome: " " }, chave)).rejects.toThrow("Digite o nome");
    await expect(criarPrimeira(banco, token, { ...bia, senha: "curta" }, chave)).rejects.toThrow("10 letras ou mais");
    const duas = await Promise.allSettled([bia, { ...bia, email: "x@exemplo.test" }].map((d) => criarPrimeira(banco, token, d, chave)));
    expect(duas.map((d) => d.status).toSorted()).toEqual(["fulfilled", "rejected"]);
    expect(banco.select().from(user).all()).toHaveLength(1);
    expect(valeParaPrimeira(banco, token, chave)).toBe(false);
  });

  it("resetar derruba a pessoa na hora, e o link novo apaga o anterior", async () => {
    const entrada = await comSenha("Renata");
    const aparelho = aparelhoDe(entrada.novos);
    expect(() => resetarAcesso(banco, ids[0], ids[0])).toThrow("Trocar PIN ou senha");
    const primeiro = tokenDe(resetarAcesso(banco, ids[1], ids[0]));
    expect(banco.select().from(session).where(eq(session.userId, ids[1])).all()).toHaveLength(0);
    expect((await comSenha("Renata", aparelho)).status).toBe(401);
    expect((await pin(ids[1], "1470", aparelho)).status).toBe(401);
    expect((await comSenha("Camila")).status, "a outra continua").toBe(200);

    const segundo = tokenDe(resetarAcesso(banco, ids[1], ids[0]));
    expect(lerConvite(banco, primeiro)).toBeUndefined();
    expect(lerConvite(banco, segundo)?.nome).toBe("Renata");
    banco.update(convites).set({ venceEm: new Date(Date.now() - 1000) }).run();
    expect(lerConvite(banco, segundo), "vencido").toBeUndefined();

    const terceiro = tokenDe(resetarAcesso(banco, ids[1], ids[0]));
    mudarAcesso(banco, ids[1], false, ids[0]);
    expect(() => resetarAcesso(banco, ids[1], ids[0])).toThrow("está sem acesso");
    mudarAcesso(banco, ids[1], true, ids[0]);
    expect(lerConvite(banco, terceiro), "tirar o acesso cancela o link").toBeUndefined();
  });

  it("troca o próprio PIN e tira de quem saiu", async () => {
    const renata = ids[1];
    const entrada = await comSenha("Renata");
    await trocarAcesso(banco, renata, { senha: "", pin: "8462" }, chave);
    expect(banco.select().from(session).where(eq(session.userId, renata)).all()).toHaveLength(0);
    const aparelho = aparelhoDe(entrada.novos);
    expect((await pin(renata, "1470", aparelho)).status).toBe(401);
    expect((await pin(renata, "8462", aparelho)).status).toBe(200);
    expect((await comSenha("Renata")).status).toBe(200);

    expect(() => mudarAcesso(banco, ids[0], false, ids[0])).toThrow("o próprio acesso");
    mudarAcesso(banco, renata, false, ids[0]);
    expect((await pin(renata, "8462", aparelho)).status).toBe(401);
    mudarAcesso(banco, renata, true, ids[0]);
    expect((await pin(renata, "8462", aparelho)).status).toBe(200);
    expect(banco.select().from(atividades).all().map((a) => a.descricao)).toEqual([
      "Trocou o próprio PIN", "Tirou o acesso de Renata", "Devolveu o acesso de Renata",
    ]);
  });
});

it("dados da loja: confere o CNPJ e anota o que mudou", () => {
  expect(cnpjValido("11222333000181")).toBe(true);
  expect(() => salvarLoja(banco, { cnpj: "11.222.333/0001-82" }, ids[0])).toThrow("Esse CNPJ não existe.");
  salvarLoja(banco, { cnpj: "11222333000181", minimo: 5 }, ids[0]);
  salvarLoja(banco, { minimo: 5 }, ids[0]);
  expect(verLoja(banco)).toMatchObject({ nome: "Sovier", cnpj: "11.222.333/0001-81", minimo: 5, bloquear: true });
  expect(banco.select().from(atividades).all().map((a) => a.descricao)).toEqual(["Mudou o CNPJ, o estoque mínimo padrão"]);
});
