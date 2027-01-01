import { expect, type Page } from "@playwright/test";
import { PESSOAS } from "../../exemplos/pessoas";

export const SESSAO = "test-results/sessao.json";

/** Espera a página ligar, para o teste não digitar antes da hora. */
export async function abrir(page: Page, endereco: string) {
  await page.goto(endereco);
  await ligar(page);
}

export async function ligar(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll("button")].some((b) => Object.keys(b).some((k) => k.startsWith("__reactProps"))),
  );
}

export async function entrarComSenha(page: Page, pessoa = PESSOAS[0]) {
  await abrir(page, "/entrar");
  await page.getByLabel("E-mail").fill(pessoa.email);
  await page.getByLabel("Senha", { exact: true }).fill(pessoa.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /feira|sábado|domingo/i })).toBeVisible();
}

export async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth))).toBeLessThanOrEqual(page.viewportSize()!.width);
}

export const foto = (page: Page, nome: string) =>
  process.env.FOTOS ? page.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }) : undefined;

/** Faz uma venda pela tela e devolve o número dela. */
export async function vender(page: Page, peca: string, tamanho: string, forma: string, envio?: { cliente: string; endereco: string; frete: string }) {
  await abrir(page, "/venda");
  await page.getByRole("button", { name: `Vender ${peca}`, exact: true }).click();
  await page.getByRole("group", { name: `Tamanhos de ${peca}` }).getByRole("button", { name: new RegExp(`^${tamanho},`) }).click();
  const seguir = page.getByRole("button", { name: "Ir para pagamento" });
  if (await seguir.isVisible()) await seguir.click();
  if (envio) {
    await page.getByRole("button", { name: "Correios" }).click();
    await page.getByLabel(/^Cliente/).fill(envio.cliente);
    await page.getByLabel("CEP e número").fill(envio.endereco);
    await page.getByLabel("Frete").fill(envio.frete);
  }
  await page.getByRole("group", { name: "Forma de pagamento" }).getByRole("button", { name: forma }).click();
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByText("Venda concluída")).toBeVisible();
  return Number((await page.getByText(/^Venda nº \d+ ·/).innerText()).match(/\d+/)![0]);
}
