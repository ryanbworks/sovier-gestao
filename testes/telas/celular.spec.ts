import { expect, test } from "@playwright/test";
import { entrarComSenha, foto, semRolagemLateral } from "./comum";

test("consulta e cadastro pelo celular", async ({ page }) => {
  await entrarComSenha(page);
  await semRolagemLateral(page);
  await foto(page, "cel-produtos");

  await page.getByRole("link", { name: /Vestido curto estampado/ }).click();
  await expect(page.getByRole("heading", { name: "Vestido curto estampado" })).toBeVisible();
  await page.getByRole("button", { name: "Lilás" }).click();
  await expect(page.getByText("Estoque inicial, Lilás G")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-peca");

  await page.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await foto(page, "cel-editar");
  await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
  await expect(page).toHaveURL(/\/produtos\/\d+$/);

  await page.getByRole("link", { name: "Produtos" }).first().click();
  await page.getByRole("link", { name: "Novo produto" }).click();
  const janela = page.getByRole("dialog");
  await janela.getByLabel("Nome da peça").fill("Blusa do celular");
  await janela.getByLabel("Preço de venda").fill("59,90");
  await janela.getByLabel("Nova cor").fill("Rosa");
  await janela.getByRole("button", { name: "Adicionar cor" }).click();
  await janela.getByRole("button", { name: "Mais uma M Rosa" }).click();
  await janela.getByRole("button", { name: "Mais uma M Rosa" }).click();
  await expect(janela.getByLabel("Quantidade de M Rosa")).toHaveValue("2");
  await foto(page, "cel-novo");
  await janela.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(janela.getByText("Produto cadastrado")).toBeVisible();
  await expect(janela.getByText("R$ 59,90 · 3 variantes · 2 peças")).toBeVisible();
  await foto(page, "cel-feito");
  await janela.getByRole("button", { name: "Ver produtos" }).click();
  await expect(page.getByRole("link", { name: /Blusa do celular/ })).toBeVisible();
});
