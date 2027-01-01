import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral } from "./comum";

test("entrada e listas pelo celular", async ({ page }) => {
  await abrir(page, "/produtos");
  await page.getByRole("link", { name: /Vestido preto floral/ }).click();
  await page.getByRole("link", { name: "Dar entrada" }).click();
  await expect(page.getByRole("combobox", { name: "Peça" })).toBeVisible();
  await page.getByRole("button", { name: "Mais uma P Preto" }).click();
  await page.getByRole("button", { name: "Mais uma P Preto" }).click();
  await page.getByRole("button", { name: "Mais uma GG Preto" }).click();
  await expect(page.getByText("4 → 6")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-estoque");
  await page.getByRole("button", { name: "Registrar entrada de 3 peças" }).click();
  await expect(page.locator("[data-etiqueta]")).toHaveCount(3);
  await semRolagemLateral(page);
  await foto(page, "cel-etiquetas");

  await page.getByRole("link", { name: "Estoque", exact: true }).first().click();
  await page.getByLabel("Filtrar lista").fill("preto floral");
  await expect(page.getByRole("listitem").filter({ hasText: "Compra de fornecedor" })).toHaveCount(2);
  await page.getByLabel("Filtrar lista").scrollIntoViewIfNeeded();
  await foto(page, "cel-historico");
  await page.getByRole("link", { name: /Alertas de mínimo/ }).click();
  await expect(page.getByRole("button", { name: "Repor Tubinho marrom G Marrom" })).toBeVisible();
  await semRolagemLateral(page);
  await page.getByRole("button", { name: "Repor Tubinho marrom G Marrom" }).click();
  await expect(page.getByRole("textbox", { name: "G Marrom, tem 0" })).toBeFocused();
  await foto(page, "cel-repor");
});
