import { expect, test, type Page } from "@playwright/test";
import { readBarcodes } from "zxing-wasm/reader";
import { abrir, foto, semRolagemLateral } from "./comum";

// Um ponto da tela vira um ponto da impressora térmica comum, de 203 por polegada.
test.use({ deviceScaleFactor: 203 / 96 });

const campo = (page: Page, nome: string) => page.getByRole("textbox", { name: new RegExp(`^${nome}, tem`) });
/** Quantas páginas sairiam na impressora. */
const paginas = async (page: Page) =>
  (await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page\b/g)?.length;

test("entrada com etiquetas que o leitor lê, e desfazer", async ({ page }) => {
  await abrir(page, "/produtos");
  await page.getByRole("button", { name: "Abrir Vestido curto estampado" }).click();
  await page.getByRole("link", { name: "Dar entrada" }).click();
  await expect(page.getByRole("combobox", { name: "Peça" })).toHaveValue(/\d+/);
  await page.getByRole("button", { name: "Registrar entrada" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "pelo menos um tamanho" })).toBeVisible();

  await campo(page, "P Verde").fill("2");
  await campo(page, "M Verde").fill("4");
  await campo(page, "G Amarelo").fill("3");
  await expect(page.getByText("3 → 7")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "estoque");
  await page.getByRole("button", { name: "Registrar entrada de 9 peças" }).click();

  await expect(page.getByRole("heading", { name: "Etiquetas" })).toBeVisible();
  await expect(page.getByText("Entrada registrada: 9 peças")).toBeVisible();
  const etiquetas = page.locator("[data-etiqueta]");
  await expect(etiquetas).toHaveCount(9);
  await foto(page, "etiquetas");

  for (const papel of ["50x30", "40x25", "a4"]) {
    await page.getByLabel("Papel").selectOption(papel);
    const codigo = await etiquetas.first().getByRole("img").getAttribute("aria-label");
    const lidos = await readBarcodes(new Uint8Array(await etiquetas.first().screenshot()), { formats: ["EAN13"] });
    expect(lidos.map((l) => `Código de barras ${l.text}`), papel).toEqual([codigo]);
    const vazou = await etiquetas.evaluateAll((es) => es.filter((e) => e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth).length);
    expect(vazou, papel).toBe(0);
    expect(await paginas(page), papel).toBe(papel === "a4" ? 1 : 9);
  }
  await page.getByLabel("Etiquetas de P Verde").fill("30");
  expect(await paginas(page)).toBe(2);

  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Registro desfeito")).toBeVisible();
  await page.getByRole("link", { name: "Estoque", exact: true }).click();
  await page.getByLabel("Filtrar lista").fill("curto estampado");
  await expect(page.getByRole("cell", { name: "Entrada desfeita" })).toHaveCount(3);
  await expect(page.getByRole("cell", { name: "Compra de fornecedor" })).toHaveCount(3);
});

test("saída, contagem, histórico e alertas", async ({ page }) => {
  await abrir(page, "/estoque");
  await page.getByRole("combobox", { name: "Peça" }).selectOption({ label: "Vestido magenta" });
  await page.getByRole("button", { name: "Saída", exact: true }).click();
  await campo(page, "G Magenta").fill("9");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Só tem 3 de G Magenta para dar saída." })).toBeVisible();
  await campo(page, "G Magenta").fill("2");
  await page.getByRole("button", { name: "Registrar saída de 2 peças" }).click();
  await expect(page.getByText("Saída registrada: 2 peças")).toBeVisible();
  await expect(campo(page, "G Magenta")).toHaveAccessibleName("G Magenta, tem 1");
  await foto(page, "historico");

  const alertas = page.getByRole("link", { name: /Alertas de mínimo/ });
  await alertas.click();
  await expect(alertas).toHaveAttribute("aria-current", "true");
  await page.getByLabel("Filtrar lista").fill("magenta");
  await expect(page.getByRole("row", { name: /Vestido magenta/ })).toHaveCount(1);
  await page.getByLabel("Filtrar lista").fill("");
  await expect(page.getByRole("row", { name: /Tubinho marrom/ })).toBeVisible();
  await foto(page, "alertas");
  await page.getByRole("button", { name: "Repor Vestido magenta G Magenta" }).click();
  await expect(campo(page, "G Magenta")).toBeFocused();

  await page.getByRole("button", { name: "Ajuste", exact: true }).click();
  await campo(page, "G Magenta").fill("1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Nada mudou" })).toBeVisible();
  await campo(page, "G Magenta").fill("3");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Ajuste registrado: 2 peças")).toBeVisible();
  await expect(page.getByRole("button", { name: "Repor Vestido magenta G Magenta" })).toHaveCount(0);
});

test("filtrar enquanto a aba abre não cancela a troca", async ({ page }) => {
  await abrir(page, "/estoque");
  await page.route(/aba=alertas/, async (rota) => {
    await new Promise((r) => setTimeout(r, 1_000));
    await rota.continue();
  });
  const alertas = page.getByRole("link", { name: /Alertas de mínimo/ });
  await alertas.click();
  await page.getByLabel("Filtrar lista").fill("magenta");
  await expect(alertas).toHaveAttribute("aria-current", "true");
  await expect(page).toHaveURL(/aba=alertas/);
  // A aba nova abre inteira, com a busca limpa.
  await expect(page.getByLabel("Filtrar lista")).toHaveValue("");
});

test("sem conexão, repetir não conta duas vezes", async ({ page }) => {
  await abrir(page, "/estoque");
  await page.getByRole("combobox", { name: "Peça" }).selectOption({ label: "Vestido folhas verdes" });
  await campo(page, "P Off-white").fill("1");
  await page.getByRole("switch").click();

  // O pedido chega ao sistema, mas a resposta se perde.
  let perdidas = 0;
  await page.route("**/estoque*", async (rota) => {
    if (rota.request().method() !== "POST" || perdidas) return rota.fallback();
    perdidas++;
    await rota.fetch();
    await rota.abort();
  });
  const botao = page.getByRole("button", { name: "Registrar entrada de 1 peça" });
  await botao.click();
  await expect(page.getByRole("alert").filter({ hasText: "não vai contar duas vezes" })).toBeVisible();
  await botao.click();
  await expect(page.getByText("Entrada registrada: 1 peça")).toBeVisible();
  await expect(campo(page, "P Off-white")).toHaveAccessibleName("P Off-white, tem 9");
  expect(perdidas).toBe(1);
});
