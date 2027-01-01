import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral, vender } from "./comum";

const centavos = (texto: string) => Number(texto.replace(/\D/g, ""));

test("venda e valor por fora entram no limite do MEI", async ({ page }) => {
  await abrir(page, "/relatorios");
  await page.getByRole("navigation", { name: "Relatório" }).getByRole("link", { name: "MEI" }).click();
  await expect(page.getByRole("heading", { name: "Dentro do limite" })).toBeVisible();
  const primeiro = page.getByRole("row").nth(1);
  const vendido = async () => centavos(await primeiro.getByRole("cell").first().innerText());
  const antes = await vendido();
  await vender(page, "Vestido preto floral", "M", "Pix");
  await abrir(page, "/relatorios/mei");
  // Outros percursos vendem ao mesmo tempo: o total só pode ter subido.
  expect(await vendido()).toBeGreaterThanOrEqual(antes + 15990);

  const form = page.getByRole("form", { name: "Vendas por fora" });
  const campo = form.getByLabel("Total vendido por fora");
  await campo.fill("12x");
  await form.getByRole("button", { name: "Salvar" }).click();
  await expect(form.getByRole("alert")).toHaveText("Confira o valor.");
  await campo.fill("1.234,56");
  await form.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText(/^Vendas por fora de \S+ salvas$/)).toBeVisible();
  await expect(primeiro).toContainText("R$ 1.234,56");
  await expect(campo).toHaveValue("1234,56");
  await semRolagemLateral(page);
  await foto(page, "mei");

  await primeiro.getByRole("link", { name: /^Fechamento de / }).click();
  await expect(page.getByRole("heading", { name: /^Vendas de / })).toBeVisible();
  await expect(page.getByText("R$ 1.234,56")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Imprimir" })).toBeHidden();
  await expect(page.getByText("Total do mês")).toBeVisible();
  await foto(page, "mei-papel");
  await page.emulateMedia({ media: null });

  await page.getByRole("link", { name: "MEI" }).click();
  await campo.fill("");
  await form.getByRole("button", { name: "Salvar" }).click();
  await expect(primeiro).not.toContainText("R$ 1.234,56");
});

test("ano passado mostra o valor para a declaração", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await abrir(page, "/relatorios/mei");
  await page.getByRole("navigation", { name: "Ano" }).getByRole("link").nth(1).click();
  await expect(page.getByRole("heading", { name: "Ficou dentro do limite" })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(13);
  await page.getByRole("button", { name: "Copiar valor" }).click();
  await expect(page.getByText(/ copiado$/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d+,\d\d$/);
  expect((await page.goto("/relatorios/mei/2099-01"))!.status()).toBe(404);
});
