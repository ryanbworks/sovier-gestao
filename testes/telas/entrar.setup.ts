import { expect, test } from "@playwright/test";
import { abrir, entrarComSenha, foto, SESSAO } from "./comum";

// Uma entrada e um caixa aberto servem para os outros percursos, que rodam ao mesmo tempo.
test("entrar e abrir o caixa", async ({ page }) => {
  await entrarComSenha(page);
  await page.context().storageState({ path: SESSAO });

  await abrir(page, "/venda");
  await expect(page.getByRole("heading", { name: "O caixa está fechado" })).toBeVisible();
  await foto(page, "venda-fechado");
  await page.getByRole("link", { name: "Abrir caixa" }).click();
  await page.getByRole("button", { name: "Abrir caixa" }).click();
  await expect(page.getByRole("form", { name: "Abrir caixa" }).getByRole("alert")).toHaveText("Digite quanto dinheiro tem na gaveta.");
  await page.getByLabel("Dinheiro na gaveta").fill("150");
  await foto(page, "caixa-abrir");
  await page.getByRole("button", { name: "Abrir caixa" }).click();
  await expect(page.getByRole("heading", { name: "Nova venda" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Caixa aberto/ })).toBeVisible();
});
