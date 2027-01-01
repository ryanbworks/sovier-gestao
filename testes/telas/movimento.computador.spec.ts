import { expect, test } from "@playwright/test";
import { abrir } from "./comum";

test("a pílula do menu responde no toque, antes de a tela chegar", async ({ page }) => {
  await abrir(page, "/produtos");
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  const pilula = menu.locator("span[aria-hidden].bg-tinta").first();
  const alvo = menu.getByRole("link", { name: "Caixa" });
  let soltar = () => {};
  const espera = new Promise<void>((r) => (soltar = r));
  await page.route(/\/caixa/, async (rota) => {
    await espera;
    await rota.continue();
  });
  await alvo.click();
  const y = (await alvo.boundingBox())!.y;
  await expect.poll(async () => Math.abs((await pilula.boundingBox())!.y - y)).toBeLessThan(1);
  await expect(page).toHaveURL(/produtos/);
  soltar();
  await expect(alvo).toHaveAttribute("aria-current", "page");
  expect(Math.abs((await pilula.boundingBox())!.y - y)).toBeLessThan(1);
});

test("bipar rápido conta todas, sem esperar animação", async ({ page }) => {
  await abrir(page, "/produtos?q=branco floral azul");
  await page.getByRole("button", { name: "Abrir Vestido branco floral azul" }).click();
  const codigo = await page.getByRole("cell", { name: /^2\d{12}$/ }).nth(3).innerText();
  await abrir(page, "/venda");
  for (let i = 0; i < 4; i++) {
    await page.keyboard.type(codigo);
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("list", { name: "Peças da venda" }).getByRole("status")).toHaveText("4");
});

test("bipar antes de a tela ligar conta todas", async ({ page }) => {
  await abrir(page, "/produtos?q=branco floral azul");
  await page.getByRole("button", { name: "Abrir Vestido branco floral azul" }).click();
  const codigo = await page.getByRole("cell", { name: /^2\d{12}$/ }).nth(3).innerText();
  // Segura os arquivos da página: o HTML aparece, mas nada responde ainda.
  let soltar = () => {};
  const preso = new Promise<void>((r) => (soltar = r));
  await page.route("**/*.js*", async (rota) => {
    await preso;
    await rota.continue();
  });
  await page.goto("/venda", { waitUntil: "commit" });
  const busca = page.getByRole("searchbox", { name: "Bipar ou buscar peça" });
  await busca.click();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.type(codigo);
    await page.keyboard.press("Enter");
  }
  soltar();
  await expect(page.getByRole("list", { name: "Peças da venda" }).getByRole("status")).toHaveText("3");
  await expect(busca).toHaveValue("");
  await expect(page).toHaveURL("/venda");
});

test("com menos movimento, nada anda na tela", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrir(page, "/produtos?novo=1");
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.getByRole("dialog").evaluate((d) => getComputedStyle(d).animationName)).toBe("aparecer");
});
