import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral, vender } from "./comum";

test("devolução em Pix no celular, com peça de defeito", async ({ page }) => {
  const n = await vender(page, "Vestido frente única floral", "P", "Dinheiro");
  await page.getByRole("button", { name: "Nova venda" }).click();
  await page.getByRole("link", { name: "Troca" }).click();
  await semRolagemLateral(page);
  await foto(page, "cel-troca-buscar");
  await page.getByRole("list", { name: "Compras" }).getByRole("link", { name: new RegExp(`nº ${n} `) }).click();
  await page.getByRole("button", { name: "Tem defeito" }).click();
  await expect(page.getByRole("region", { name: "Acerto" }).getByText("Devolução em Pix")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-troca");
  await page.getByRole("button", { name: /^Concluir devolução/ }).click();
  await expect(page.getByText("Devolução concluída")).toBeVisible();
  await expect(page.getByText("Faça o Pix desse valor para a cliente")).toBeVisible();
  await expect(page.getByText(/fora da venda, com defeito/)).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-troca-feita");
});

test("pedido no celular abre inteiro e volta para a lista", async ({ page }) => {
  const n = await vender(page, "Vestido vermelho com recorte", "P", "Pix", { cliente: "Fátima", endereco: "50000-000, 40", frete: "15" });
  await abrir(page, "/pedidos");
  await semRolagemLateral(page);
  await foto(page, "cel-pedidos");
  await page.getByRole("link", { name: new RegExp(`Abrir pedido ${n} `) }).click();
  await expect(page.getByRole("heading", { name: "Fátima" })).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-pedido");
  await page.getByRole("button", { name: "Marcar como separado" }).click();
  await expect(page.getByLabel("Código de rastreio")).toBeVisible();
  await page.getByRole("link", { name: "Pedidos", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Pedidos", exact: true })).toBeVisible();
});
