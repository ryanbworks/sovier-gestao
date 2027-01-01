import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral } from "./comum";

test("limite do MEI e fechamento no celular", async ({ page }) => {
  await abrir(page, "/relatorios/mei");
  await expect(page.getByRole("heading", { name: "Dentro do limite" })).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-mei");
  await page.getByRole("list").getByRole("link", { name: /R\$/ }).first().click();
  await expect(page.getByText("Total do mês")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-mei-mes");
});
