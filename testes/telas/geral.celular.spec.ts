import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral } from "./comum";

test("início, relatórios e configurações no celular", async ({ page }) => {
  await abrir(page, "/");
  await expect(page.getByText("Faturamento hoje").first()).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-geral");
  await page.getByRole("navigation", { name: "Outras telas" }).getByRole("link", { name: /Relatórios/ }).click();
  await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-relatorios");
  for (const secao of ["loja", "pessoas", "estoque", "seguranca"]) {
    await abrir(page, `/configuracoes?secao=${secao}`);
    await semRolagemLateral(page);
    await foto(page, `cel-config-${secao}`);
  }
});
