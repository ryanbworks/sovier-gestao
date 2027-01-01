import { expect, test, type Page } from "@playwright/test";
import { abrir, foto, semRolagemLateral } from "./comum";

const vender = (page: Page, peca: string) => page.getByRole("button", { name: `Vender ${peca}`, exact: true });
const forma = (page: Page, nome: string) => page.getByRole("group", { name: "Forma de pagamento" }).getByRole("button", { name: nome });

async function codigoDe(page: Page, peca: string, linha: number) {
  await abrir(page, `/produtos?q=${encodeURIComponent(peca)}`);
  await page.getByRole("button", { name: `Abrir ${peca}` }).click();
  return page.getByRole("cell", { name: /^2\d{12}$/ }).nth(linha).innerText();
}

test("leitor, pagamento dividido, troco e desfazer", async ({ page }) => {
  const codigo = await codigoDe(page, "Tubinho marrom", 0);
  await page.getByRole("link", { name: "Nova venda" }).click();
  await expect(page.getByRole("heading", { name: "Bipe a etiqueta da peça" })).toBeVisible();
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByRole("form", { name: "Pagamento" }).getByRole("alert")).toHaveText("Bipe pelo menos uma peça.");
  await foto(page, "venda-vazia");

  // O leitor funciona com o cursor em qualquer lugar, e o código não fica no nome da cliente.
  await page.keyboard.type(codigo);
  await page.keyboard.press("Enter");
  const pecas = page.getByRole("list", { name: "Peças da venda" }).getByRole("listitem");
  await expect(pecas).toHaveCount(1);
  await page.getByLabel(/^Cliente/).fill("Ana");
  await page.keyboard.type(codigo);
  await page.keyboard.press("Enter");
  await expect(pecas.getByRole("status")).toHaveText("2");
  await expect(page.getByLabel(/^Cliente/)).toHaveValue("Ana");
  // Pelo campo do topo também.
  await page.keyboard.press("F2");
  await page.keyboard.type("2000000000000");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Nenhuma peça à venda com o código 2000000000000")).toBeVisible();
  await expect(page).toHaveURL(/\/venda$/);
  await pecas.getByRole("button", { name: /^Menos uma/ }).click();

  const total = Number((await page.getByRole("button", { name: /^Concluir venda/ }).innerText()).replace(/\D/g, ""));
  await page.getByLabel("Valor do desconto").fill("10");
  const novo = total - Math.round(total / 10);
  const reais = (c: number) => new RegExp(`R\\$\\s${Math.floor(c / 100)},${String(c % 100).padStart(2, "0")}`);
  await expect(page.getByRole("button", { name: /^Concluir venda/ })).toHaveText(reais(novo));

  await forma(page, "Pix").click();
  await forma(page, "Dinheiro").click();
  await page.getByLabel("Valor em Pix").fill("50");
  await page.getByLabel("Valor em Dinheiro").fill("10");
  await expect(page.getByText("Falta receber")).toBeVisible();
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByRole("form", { name: "Pagamento" }).getByRole("alert")).toHaveText(/^Ainda faltam/);
  await page.getByLabel("Valor em Dinheiro").fill("500");
  await expect(page.getByText("Troco")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "venda-paga");
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByText("Venda concluída")).toBeVisible();
  await expect(page.getByLabel("Pagamento").getByText(reais(50000 + 5000 - novo))).toBeVisible();
  await foto(page, "venda-feita");

  await page.getByRole("link", { name: "Comprovante" }).click();
  await expect(page.getByRole("article")).toContainText("Tubinho marrom");
  await expect(page.getByRole("article")).toContainText("Cliente: Ana");
  await foto(page, "comprovante");
  expect((await page.pdf({ preferCSSPageSize: true, path: process.env.FOTOS && `${process.env.FOTOS}/comprovante.pdf` })).toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await page.getByRole("button", { name: "Desfazer venda" }).click();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(page.getByText("Venda desfeita", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Desfazer venda" })).toHaveCount(0);
});

test("toque na foto, envio, e a venda espera em outra tela", async ({ page }) => {
  await abrir(page, "/venda");
  await vender(page, "Vestido magenta").click();
  await foto(page, "venda-tamanhos");
  await page.getByRole("group", { name: "Tamanhos de Vestido magenta" }).getByRole("button", { name: /^P,/ }).click();
  await page.getByRole("button", { name: "Correios" }).click();
  await page.getByLabel("Frete").fill("25");
  await page.getByRole("link", { name: "Produtos", exact: true }).click();
  await page.getByRole("link", { name: "Nova venda" }).click();
  await expect(page.getByRole("list", { name: "Peças da venda" }).getByRole("listitem")).toHaveCount(1);

  const concluir = page.getByRole("button", { name: /^Concluir venda/ });
  const alerta = page.getByRole("form", { name: "Pagamento" }).getByRole("alert");
  await concluir.click();
  await expect(alerta).toHaveText("Para enviar, diga quem é a cliente.");
  await page.getByLabel(/^Cliente/).fill("Bia");
  await concluir.click();
  await expect(alerta).toHaveText("Falta o endereço de quem vai receber.");
  await page.getByLabel("CEP e número").fill("54700-000, 10");
  await forma(page, "Crédito").click();
  await foto(page, "venda-envio");
  // Tela média, como a de um tablet: o pagamento vira um segundo passo.
  await page.setViewportSize({ width: 900, height: 1000 });
  await semRolagemLateral(page);
  await foto(page, "medio-pecas");
  await page.getByRole("button", { name: "Ir para pagamento" }).click();
  await semRolagemLateral(page);
  await foto(page, "medio-pagar");
  await page.setViewportSize({ width: 1440, height: 1000 });

  // A venda chega ao sistema, mas a resposta se perde. Tentar de novo não cobra duas vezes.
  let perdidas = 0;
  await page.route("**/venda*", async (rota) => {
    if (rota.request().method() !== "POST" || perdidas) return rota.fallback();
    perdidas++;
    await rota.fetch();
    await rota.abort();
  });
  await concluir.click();
  await expect(alerta).toContainText("não vai cobrar duas vezes");
  await concluir.click();
  await expect(page.getByText("Venda concluída")).toBeVisible();
  expect(perdidas).toBe(1);
  const numero = (await page.getByText(/^Venda nº \d+ ·/).innerText()).match(/\d+/)![0];
  await abrir(page, "/caixa");
  await expect(page.getByRole("row", { name: new RegExp(`Venda nº ${numero}\\b`) })).toHaveCount(1);
  await abrir(page, "/estoque?peca=");
  await page.getByLabel("Filtrar lista").fill("magenta");
  await expect(page.getByRole("cell", { name: `Venda nº ${numero}`, exact: true })).toHaveCount(1);
});
