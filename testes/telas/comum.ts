import { expect, type Page } from "@playwright/test";
import { PESSOAS } from "../../exemplos/pessoas";

export async function entrarComSenha(page: Page, pessoa = PESSOAS[0]) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(pessoa.email);
  await page.getByLabel("Senha", { exact: true }).fill(pessoa.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
}

export async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

export const foto = (page: Page, nome: string) =>
  process.env.FOTOS ? page.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }) : undefined;
