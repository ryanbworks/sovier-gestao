import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral, vender } from "./comum";

test("troca por peça mais cara cobra a diferença e aparece no comprovante", async ({ page }) => {
  const n = await vender(page, "Vestido branco floral azul", "P", "Débito");
  await abrir(page, "/venda/troca");
  await foto(page, "troca-buscar");
  await page.getByRole("searchbox", { name: "Buscar compra" }).fill(String(n));
  await page.getByRole("list", { name: "Compras" }).getByRole("link", { name: new RegExp(`nº ${n} `) }).click();
  await expect(page.getByRole("checkbox", { name: /^Devolveu Vestido branco/ })).toBeChecked();

  // Outro tamanho da mesma peça não muda o valor.
  await page.getByRole("button", { name: /^Levar Vestido branco floral azul M/ }).click();
  const acerto = page.getByRole("complementary", { name: "Acerto" });
  await expect(acerto.getByText("Sem diferença")).toBeVisible();
  await page.getByRole("button", { name: /^Tirar Vestido branco/ }).click();

  await page.getByRole("button", { name: "Escolher outra peça" }).click();
  await page.getByRole("searchbox", { name: "Buscar peça para levar" }).fill("longo floral");
  await page.getByRole("button", { name: "Vender Vestido longo floral azul" }).click();
  await page.getByRole("group", { name: "Tamanhos de Vestido longo floral azul" }).getByRole("button", { name: /^G,/ }).click();
  await expect(acerto.getByText("Cliente paga")).toBeVisible();
  await acerto.getByRole("button", { name: "Concluir troca" }).click();
  await expect(acerto.getByRole("alert")).toHaveText("Escolha como ela paga a diferença.");
  await acerto.getByRole("button", { name: "Crédito" }).click();
  await semRolagemLateral(page);
  await foto(page, "troca");

  // A resposta se perde no caminho. Repetir não troca duas vezes.
  let perdidas = 0;
  await page.route("**/venda/troca*", async (rota) => {
    if (rota.request().method() !== "POST" || perdidas) return rota.fallback();
    perdidas++;
    await rota.fetch();
    await rota.abort();
  });
  await acerto.getByRole("button", { name: "Concluir troca" }).click();
  await expect(acerto.getByRole("alert")).toContainText("não vai contar duas vezes");
  await acerto.getByRole("button", { name: "Concluir troca" }).click();
  await expect(page.getByText("Troca concluída")).toBeVisible();
  await expect(page.getByRole("heading", { name: /R\$\s10,00/ })).toBeVisible();
  await expect(page.getByText("3 → 4").or(page.getByText("4 → 3"))).toBeVisible();
  await foto(page, "troca-feita");

  await page.getByRole("link", { name: "Comprovante" }).click();
  await expect(page.getByRole("heading", { name: /^Troca em / })).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText(/Pagou a diferença de R\$\s10,00 em Crédito/);
  await expect(page.getByRole("button", { name: "Desfazer venda" })).toHaveCount(0);
  await foto(page, "comprovante-troca");
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(page.getByRole("heading", { name: /desfeita$/ })).toBeVisible();
});

test("o leitor acha a compra e põe a peça nova na troca", async ({ page }) => {
  await vender(page, "Vestido off-white floral rosa", "P", "Pix");
  await abrir(page, "/produtos?q=off-white floral rosa");
  await page.getByRole("button", { name: "Abrir Vestido off-white floral rosa" }).click();
  const codigos = page.getByRole("cell", { name: /^2\d{12}$/ });
  const [p, m] = [await codigos.nth(0).innerText(), await codigos.nth(1).innerText()];
  await abrir(page, "/venda/troca");
  await page.keyboard.type(p);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(p));
  await page.getByRole("list", { name: "Compras" }).getByRole("link", { name: /off-white floral rosa/ }).first().click();
  await expect(page.getByRole("heading", { name: "O que ela devolveu" })).toBeVisible();
  await page.keyboard.type(m);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "Peças que ela vai levar" }).getByRole("listitem")).toContainText("M · Off-white");
});
