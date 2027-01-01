import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral, vender } from "./comum";

test("pedido dos Correios: separa, posta com rastreio, entrega e desfaz", async ({ page }) => {
  const n = await vender(page, "Vestido marinho estampado", "M", "Pix", { cliente: "Dora (81) 98888-7777", endereco: "50000-000, 20", frete: "25" });
  await page.getByRole("link", { name: "Ver pedido" }).click();
  const painel = page.getByRole("complementary", { name: "Pedido aberto" });
  await expect(painel.getByRole("heading", { name: /^Dora/ })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`Abrir pedido ${n} `) })).toContainText("Para separar");
  await foto(page, "pedidos");

  await painel.getByRole("button", { name: "Marcar como separado" }).click();
  await expect(painel.getByLabel("Código de rastreio")).toBeVisible();
  await painel.getByRole("button", { name: "Marcar como enviado" }).click();
  await expect(painel.getByRole("alert")).toBeVisible();
  await painel.getByLabel("Código de rastreio").fill("aa123456789br");
  await foto(page, "pedidos-rastreio");
  await painel.getByRole("button", { name: "Marcar como enviado" }).click();
  await expect(painel.getByText("AA123456789BR", { exact: true })).toBeVisible();
  await expect(painel.getByRole("link", { name: "Abrir conversa" })).toHaveAttribute("href", /^https:\/\/wa\.me\/5581988887777\?text=.*AA123456789BR/);
  await expect(painel.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);

  await painel.getByRole("button", { name: "Marcar como entregue" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`Abrir pedido ${n} `) })).toContainText("Entregue");
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(page.getByRole("link", { name: new RegExp(`Abrir pedido ${n} `) })).toContainText("A caminho");
  await semRolagemLateral(page);

  await page.getByRole("navigation", { name: "Situação" }).getByRole("link", { name: /^Entregue/ }).click();
  await expect(page.getByRole("link", { name: new RegExp(`Abrir pedido ${n} `) })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Situação" }).getByRole("link", { name: /^Todos/ }).click();
  await page.getByRole("searchbox", { name: "Buscar pedido" }).fill("ninguém");
  await expect(page.getByRole("heading", { name: "Nenhum pedido aqui" })).toBeVisible();
});

test("cancelar um pedido manda devolver em Pix e dá para voltar atrás", async ({ page }) => {
  const n = await vender(page, "Vestido marinho estampado", "P", "Crédito", { cliente: "Elisa", endereco: "50000-000, 30", frete: "20" });
  await abrir(page, `/pedidos?pedido=${n}`);
  const painel = page.getByRole("complementary", { name: "Pedido aberto" });
  await painel.getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(painel.getByText(/^Faça um Pix de R\$\s199,90 para a cliente/)).toBeVisible();
  await foto(page, "pedidos-cancelar");
  await painel.getByRole("button", { name: "Cancelar e devolver" }).click();
  await expect(page.getByText(/cancelado\. Devolva R\$\s199,90 em Pix/)).toBeVisible();
  await expect(painel.getByText("Devolvido em Pix")).toBeVisible();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(painel.getByRole("button", { name: "Marcar como separado" })).toBeVisible();
});
