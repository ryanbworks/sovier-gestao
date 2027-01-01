import { expect, type Page } from "@playwright/test";
import { PESSOAS } from "../../exemplos/pessoas";

export const SESSAO = "test-results/sessao.json";

/** Espera a página ligar, para o teste não digitar antes da hora. */
export async function abrir(page: Page, endereco: string) {
  await page.goto(endereco);
  await page.waitForFunction(() =>
    [...document.querySelectorAll("button")].some((b) => Object.keys(b).some((k) => k.startsWith("__reactProps"))),
  );
}

export async function entrarComSenha(page: Page, pessoa = PESSOAS[0]) {
  await abrir(page, "/entrar");
  await page.getByLabel("E-mail").fill(pessoa.email);
  await page.getByLabel("Senha", { exact: true }).fill(pessoa.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
}

export async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth))).toBeLessThanOrEqual(page.viewportSize()!.width);
}

export const foto = (page: Page, nome: string) =>
  process.env.FOTOS ? page.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }) : undefined;
