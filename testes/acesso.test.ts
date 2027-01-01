import { beforeEach, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { aparelhos, session, user } from "@/db/schema";
import { auth } from "@/servidor/auth";
import { salvarPessoa } from "@/servidor/pessoas";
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
async function pedir(caminho: string, corpo: unknown, cookies = "") {
  const r = await auth().handler(
    new Request(`http://localhost:3000/api/auth${caminho}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`,
        cookie: cookies,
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

it("ninguém cria conta pela internet", async () => {
  const r = await pedir("/sign-up/email", { name: "Alguém", email: "x@exemplo.test", password: "senha-bem-grande" });
  expect(r.status).not.toBe(200);
  expect(banco.select().from(user).all()).toHaveLength(2);
});

it("reconhece PIN fácil", () => {
  expect(["0000", "1234", "9876"].every(pinFraco)).toBe(true);
  expect(pinFraco("2580")).toBe(false);
});
