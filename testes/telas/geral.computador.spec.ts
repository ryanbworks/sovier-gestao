import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { PESSOAS } from "../../exemplos/pessoas";
import { abrir, entrarComSenha, foto, semRolagemLateral, vender } from "./comum";

test("visão geral e relatórios mostram a venda", async ({ page }) => {
  const n = await vender(page, "Conjunto vinho", "M", "Pix");
  await page.getByRole("link", { name: "Visão geral" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /feira|sábado|domingo/i })).toBeVisible();
  await expect(page.getByRole("img", { name: /^\S+ somou R\$/ })).toBeVisible();
  await expect(page.getByText("Conjunto vinho").first()).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "geral");
  await page.getByRole("link", { name: /^Repor / }).first().click();
  await expect(page).toHaveURL(/\/estoque\?peca=\d+/);

  await page.getByRole("link", { name: "Relatórios" }).click();
  await page.getByRole("link", { name: "Hoje", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Vendas de hoje" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Filtrar vendas" }).fill(String(n));
  await expect(page.getByRole("row", { name: new RegExp(`nº ${n} .*Conjunto vinho`) })).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "relatorios");
  await page.getByRole("searchbox", { name: "Filtrar vendas" }).fill("nada disso");
  await expect(page.getByRole("heading", { name: "Nenhuma venda com esse filtro" })).toBeVisible();
});

test("dados da loja e pessoa nova com acesso próprio", async ({ page, browser }) => {
  await abrir(page, "/configuracoes");
  await page.getByLabel("CNPJ").fill("11.111.111/1111-11");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("form", { name: "Informações da loja" }).getByRole("alert")).toBeVisible();
  await page.getByLabel("CNPJ").fill("11222333000181");
  await page.getByLabel("WhatsApp").fill("81988887777");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByText("Dados da loja salvos")).toBeVisible();
  await foto(page, "config-loja");

  await page.getByRole("link", { name: "Usuários e permissões" }).click();
  await page.getByRole("button", { name: "Nova pessoa" }).click();
  const nova = page.getByRole("form", { name: "Nova pessoa" });
  const lia = { nome: "Lia", email: "lia@exemplo.test", senha: "exemplo-lia-1", pin: "9081" };
  await nova.getByLabel("Nome").fill(lia.nome);
  await nova.getByLabel("E-mail").fill(lia.email);
  await nova.getByLabel("Seu PIN").fill("0000");
  await nova.getByRole("button", { name: "Cadastrar pessoa" }).click();
  await expect(nova.getByRole("alert")).toBeVisible();
  await foto(page, "config-pessoas");
  await nova.getByLabel("Seu PIN").fill(PESSOAS[0].pin);
  await nova.getByRole("button", { name: "Cadastrar pessoa" }).click();
  const pronto = page.getByRole("region", { name: "Link de Lia pronto" });
  await expect(pronto.getByRole("link", { name: "Mandar no WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.*primeiro-acesso/);
  const link = await pronto.getByLabel("Link de Lia").inputValue();
  const linha = page.getByRole("listitem").filter({ hasText: "Lia" });
  await expect(linha).toContainText("Falta criar a senha e o PIN");
  await foto(page, "config-link");

  // No aparelho dela, Lia cria a senha e o PIN e já entra. O link não serve de novo.
  const outro = await browser.newContext({ storageState: undefined, viewport: { width: 390, height: 844 } });
  const dela = await outro.newPage();
  await abrir(dela, link);
  await expect(dela.getByLabel("Seu e-mail de entrada")).toHaveValue(lia.email);
  await dela.getByLabel("Crie uma senha").fill(lia.senha);
  await dela.getByLabel("Crie um PIN").fill("1234");
  await dela.getByRole("button", { name: "Criar e entrar" }).click();
  await expect(dela.locator("form").getByRole("alert")).toContainText("fácil de adivinhar");
  await semRolagemLateral(dela);
  await foto(dela, "primeiro-acesso");
  await dela.getByLabel("Crie um PIN").fill(lia.pin);
  await dela.getByRole("button", { name: "Criar e entrar" }).click();
  await expect(dela.getByRole("heading", { name: /feira|sábado|domingo/i })).toBeVisible();
  await dela.goto(link);
  await expect(dela.getByRole("heading", { name: "Este link não vale mais" })).toBeVisible();
  await foto(dela, "link-usado");

  // Resetar tira ela na hora. O link novo volta a dar acesso.
  await linha.getByRole("button", { name: /Novo link|Resetar senha e PIN/ }).click();
  await linha.getByLabel("Seu PIN").fill(PESSOAS[0].pin);
  await linha.getByRole("form").getByRole("button").first().click();
  await expect(pronto.getByLabel("Link de Lia")).not.toHaveValue(link);
  await dela.goto("/estoque");
  await expect(dela).toHaveURL(/\/entrar/);
  await abrir(dela, await pronto.getByLabel("Link de Lia").inputValue());
  await dela.getByLabel("Crie uma senha").fill(`${lia.senha}-2`);
  await dela.getByLabel("Crie um PIN").fill("5813");
  await dela.getByRole("button", { name: "Criar e entrar" }).click();
  await expect(dela.getByRole("heading", { name: /feira|sábado|domingo/i })).toBeVisible();

  // E perde a entrada quando o acesso é tirado.
  await linha.getByRole("button", { name: "Tirar acesso" }).click();
  await linha.getByLabel("Seu PIN").fill(PESSOAS[0].pin);
  await linha.getByRole("form").getByRole("button", { name: "Tirar acesso" }).click();
  await expect(linha).toContainText("Sem acesso");
  await dela.goto("/estoque");
  await expect(dela).toHaveURL(/\/entrar/);
  await outro.close();
});

/** O mesmo cálculo que o aplicativo do celular faz. */
function codigoDoCelular(chave: string) {
  const bits = [...chave.replace(/\s/g, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const segredo = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const vez = Buffer.alloc(8);
  vez.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac("sha1", segredo).update(vez).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
}

test("o toque que acorda o aparelho não escapa do bloqueio", async ({ browser }) => {
  const c = await browser.newContext({ storageState: undefined });
  const page = await c.newPage();
  await entrarComSenha(page, PESSOAS[1]);
  await page.clock.install();
  // A contagem só começa um instante depois dos botões. Saltar antes disso faria a tela nascer já na hora nova.
  await page.evaluate(() => localStorage.removeItem("sovier-uso"));
  await abrir(page, "/relatorios");
  await page.waitForFunction(() => localStorage.getItem("sovier-uso"));
  // O relógio pula, mas nenhum temporizador roda, como em um computador que dormiu.
  await page.clock.setSystemTime(Date.now() + 60 * 60 * 1000);
  await page.mouse.click(800, 120);
  await expect(page.getByRole("heading", { name: "Tela bloqueada" })).toBeVisible();
  await c.close();
});

test("tela parada bloqueia sem perder a venda, e o código protege aparelho novo", async ({ browser }) => {
  test.setTimeout(60_000);
  const um = await browser.newContext({ storageState: undefined });
  const page = await um.newPage();
  await entrarComSenha(page, PESSOAS[1]);
  await page.clock.install();
  await abrir(page, "/venda");
  await page.getByRole("button", { name: "Vender Conjunto vinho", exact: true }).click();
  await page.getByRole("group", { name: "Tamanhos de Conjunto vinho" }).getByRole("button", { name: /^P,/ }).click();
  await page.getByLabel(/^Cliente/).fill("Gabi");
  await page.clock.fastForward("09:00");
  await expect(page.getByRole("heading", { name: "Tela bloqueada" })).toHaveCount(0);
  const saiu = page.waitForResponse((r) => r.url().endsWith("/sair"));
  await page.clock.fastForward("02:00");
  await saiu;
  await expect(page.getByRole("heading", { name: "Tela bloqueada" })).toBeVisible();
  await foto(page, "bloqueio");
  expect((await um.request.get("/venda", { maxRedirects: 0 })).status(), "a sessão acaba de verdade").toBe(307);
  await page.keyboard.press("Escape");
  await page.getByLabel(/^PIN de/).fill("0000");
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await page.getByLabel(/^PIN de/).fill(PESSOAS[1].pin);
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await expect(page.getByRole("heading", { name: "Tela bloqueada" })).toHaveCount(0);
  await expect(page.getByLabel(/^Cliente/)).toHaveValue("Gabi");
  await expect(page.getByRole("list", { name: "Peças da venda" }).getByRole("listitem")).toHaveCount(1);

  await abrir(page, "/configuracoes?secao=seguranca");
  await page.getByRole("switch", { name: "Verificação em duas etapas" }).click();
  await expect(page.getByAltText("Código para o aplicativo ler")).toBeVisible();
  const chave = await page.getByRole("form", { name: "Ligar verificação" }).locator("b").innerText();
  await foto(page, "config-codigo");
  await page.getByLabel("Código de 6 números").fill(codigoDoCelular(chave));
  await page.getByRole("button", { name: "Ligar", exact: true }).click();
  await expect(page.getByText("Verificação ligada")).toBeVisible();

  const dois = await browser.newContext({ storageState: undefined });
  const novo = await dois.newPage();
  await abrir(novo, "/entrar");
  await novo.getByLabel("E-mail").fill(PESSOAS[1].email);
  await novo.getByLabel("Senha", { exact: true }).fill(PESSOAS[1].senha);
  await novo.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(novo.getByRole("heading", { name: "Confirme que é você" })).toBeVisible();
  await foto(novo, "entrar-codigo");
  await novo.getByLabel("Código de 6 números").fill("000000");
  await novo.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(novo.locator("form").getByRole("alert")).toBeVisible();
  expect((await dois.request.get("/venda", { maxRedirects: 0 })).status()).toBe(307);

  await page.getByRole("switch", { name: "Verificação em duas etapas" }).click();
  await page.getByLabel("Seu PIN").fill(PESSOAS[1].pin);
  await page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(page.getByText("Verificação desligada")).toBeVisible();
  await um.close();
  await dois.close();
});
