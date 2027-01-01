import { expect, test } from "@playwright/test";
import { abrir } from "./comum";

const TELAS = ["/", "/produtos", "/produtos?novo=1", "/estoque", "/venda", "/venda/troca", "/pedidos", "/caixa", "/relatorios", "/relatorios/mei", "/configuracoes", "/configuracoes?secao=pessoas", "/configuracoes?secao=seguranca"];

test("nenhuma tela quebra a proteção do navegador", async ({ page }) => {
  const queixas: string[] = [];
  page.on("console", (m) => m.type() === "error" && queixas.push(`${page.url()} ${m.text()}`));
  page.on("pageerror", (e) => queixas.push(`${page.url()} ${e.message}`));
  for (const tela of TELAS) await abrir(page, tela);
  expect(queixas).toEqual([]);
  // Um script que escapasse para a página não roda.
  await page.evaluate(() => {
    const s = document.createElement("div");
    s.innerHTML = '<img src="x" onerror="window.invadiu = true">';
    document.body.append(s);
  });
  await expect.poll(() => queixas.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => "invadiu" in window)).toBe(false);
});

test("sem entrar, nada sai: telas, dados internos e sair vindo de outro site", async ({ playwright, baseURL, request }) => {
  const fora = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  for (const tela of TELAS) {
    for (const headers of [{}, { rsc: "1" }] as Record<string, string>[]) {
      const r = await fora.get(tela, { headers, maxRedirects: 0 });
      expect(await r.text(), tela).not.toMatch(/R\$|Camila|Renata|@exemplo/);
      expect(r.status(), tela).toBe(307);
    }
  }
  const cabecalhos = (await fora.get("/entrar")).headers();
  expect(cabecalhos["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[\w=]+' 'strict-dynamic'/);
  expect(cabecalhos["permissions-policy"]).toContain("camera=(self)");
  const semCadeado = await fora.get("/entrar?a=1", { headers: { "cf-visitor": '{"scheme":"http"}' }, maxRedirects: 0 });
  expect([semCadeado.status(), semCadeado.headers().location]).toEqual([308, "https://localhost:3100/entrar?a=1"]);
  expect((await fora.get("/entrar", { headers: { "cf-visitor": '{"scheme":"https"}' }, maxRedirects: 0 })).status()).toBe(200);
  await fora.dispose();

  expect((await request.post("/sair", { headers: { origin: "https://site-ruim.test" }, maxRedirects: 0 })).status()).toBe(403);
  expect((await request.get("/venda", { maxRedirects: 0 })).status(), "continua dentro").toBe(200);
});
