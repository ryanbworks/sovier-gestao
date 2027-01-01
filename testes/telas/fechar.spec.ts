import { expect, test } from "@playwright/test";
import { abrir, foto, semRolagemLateral } from "./comum";

const centavos = (texto: string) => Number(texto.replace(/\D/g, ""));
const paraCampo = (c: number) => (c / 100).toFixed(2).replace(".", ",");

test("sangria, fechamento com diferença e reabertura", async ({ page }) => {
  await abrir(page, "/caixa");
  await foto(page, "caixa");
  const esperado = async () => centavos(await page.locator("dl dd.titulo").innerText());
  const antes = await esperado();

  await page.getByRole("button", { name: "Sangria" }).click();
  const sangria = page.getByRole("form", { name: "Sangria" });
  await sangria.getByLabel("Valor").fill("99999");
  await sangria.getByRole("button", { name: "Registrar" }).click();
  await expect(sangria.getByRole("alert")).toHaveText(/^A gaveta só tem/);
  await sangria.getByLabel("Valor").fill("50");
  await sangria.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByRole("row", { name: /Sangria para o cofre/ })).toBeVisible();
  await expect.poll(esperado).toBe(antes - 5000);

  await page.getByRole("button", { name: "Fechar caixa" }).click();
  const fechar = page.getByRole("form", { name: "Fechar caixa" });
  await fechar.getByLabel("Dinheiro contado").fill(paraCampo(antes - 5000));
  await expect(fechar.getByText("Confere com o esperado")).toBeVisible();
  await fechar.getByLabel("Dinheiro contado").fill(paraCampo(antes - 5150));
  await expect(fechar.getByText(/^Faltam R\$\s1,50$/)).toBeVisible();
  await foto(page, "caixa-fechar");
  await fechar.getByRole("button", { name: "Fechar caixa" }).click();
  await expect(page.getByText(/faltaram R\$\s1,50/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Caixa fechado" })).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "caixa-fechado");

  await page.getByRole("button", { name: /^Usar R\$/ }).click();
  await expect(page.getByText("Confere com o último fechamento.")).toBeVisible();
  await page.getByRole("button", { name: "Abrir caixa" }).click();
  await expect(page.getByRole("heading", { name: "Nada lançado ainda" })).toBeVisible();
  expect(await esperado()).toBe(antes - 5150);
});
