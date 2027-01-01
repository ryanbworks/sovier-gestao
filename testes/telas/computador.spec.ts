import { expect, test } from "@playwright/test";
import { PESSOAS } from "../../exemplos/pessoas";
import { abrir, entrarComSenha, foto, ligar, semRolagemLateral } from "./comum";

const [camila, renata] = PESSOAS;

test.describe("aparelho novo", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("sem entrar, nada aparece", async ({ page, request }) => {
    await page.goto("/produtos");
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByText(camila.nome)).toHaveCount(0);
    expect((await request.get(`/fotos/${"a".repeat(24)}/p`)).status()).toBe(401);
  });

  test("senha na primeira vez, depois PIN, e troca de pessoa", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(camila.email);
    await page.getByLabel("Senha", { exact: true }).fill("senha-errada");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "senha errados" })).toBeVisible();

    await entrarComSenha(page);
    await page.getByRole("button", { name: "Trocar de pessoa" }).click();
    await expect(page.getByRole("heading", { name: "Quem está entrando?" })).toBeVisible();
    await ligar(page);
    await foto(page, "entrar-pin");
    await page.getByRole("button", { name: renata.nome }).click();
    await page.getByLabel(`PIN de ${renata.nome}`).fill("9999");
    await page.keyboard.press("Enter");
    await expect(page.getByText("PIN errado. Tente de novo.")).toBeVisible();
    await page.getByLabel(`PIN de ${renata.nome}`).fill(renata.pin);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("navigation").getByText(renata.nome)).toBeVisible();
  });
});

test("busca, filtro e código bipado", async ({ page }) => {
  await abrir(page, "/produtos");
  await semRolagemLateral(page);
  await foto(page, "produtos");
  const linhas = page.getByRole("button", { name: /^(Abrir|Fechar) / });

  await page.getByRole("searchbox", { name: "Filtrar produtos" }).fill("oliva");
  await expect(linhas).toHaveCount(2);
  await page.getByRole("link", { name: "P", exact: true }).click();
  await expect(linhas).toHaveCount(1);

  await page.goto("/produtos");
  await page.getByRole("button", { name: "Abrir Vestido longo floral azul" }).click();
  const codigo = await page.getByRole("cell", { name: /^2\d{12}$/ }).first().innerText();
  await foto(page, "aberto");
  await page.getByRole("link", { name: "Tubinhos" }).click();
  await page.keyboard.press("F2");
  await page.keyboard.type(codigo);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Fechar Vestido longo floral azul" })).toBeVisible();
  await expect(linhas).toHaveCount(1);
});

test("cadastra com foto, edita e tira de linha", async ({ page }) => {
  await abrir(page, "/produtos");
  await page.getByRole("link", { name: "Novo produto" }).click();
  const janela = page.getByRole("dialog");
  await janela.getByLabel("Nome da peça").fill("Saia de teste");
  await janela.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(janela.getByRole("alert")).toHaveText("Informe o preço de venda.");

  await janela.getByLabel("Categoria").selectOption("Saias");
  await janela.getByLabel("Preço de custo").fill("58");
  await janela.getByLabel("Preço de venda").fill("139,90");
  await expect(janela.getByText("Lucro de R$ 81,90 por peça")).toBeVisible();
  await janela.getByLabel("Nova cor").fill("Preto");
  await page.keyboard.press("Enter");
  await janela.getByLabel("Quantidade de P Preto").fill("5");
  await janela.locator("input[type=file]").first().setInputFiles("exemplos/fotos/preto-floral.jpg");
  await foto(page, "novo");
  await page.keyboard.press("Escape");
  await expect(janela).toBeVisible();
  await janela.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(page.getByText("Saia de teste cadastrado com 3 variantes")).toBeVisible();
  const imagem = page.getByRole("img", { name: "Saia de teste" });
  await expect.poll(() => imagem.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole("link", { name: "Editar" }).click();
  await foto(page, "editar");
  await janela.getByRole("button", { name: "P", exact: true }).click();
  await janela.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(janela.getByRole("alert")).toHaveText("Ainda tem 5 de P Preto. Dê saída no Estoque antes de tirar.");
  await janela.getByRole("button", { name: "P", exact: true }).click();
  await janela.getByLabel("Preço de venda").fill("149,90");
  await janela.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(janela).toBeHidden();
  await expect(page.getByRole("cell", { name: "R$ 149,90" }).first()).toBeVisible();

  await page.getByRole("link", { name: "Editar" }).click();
  await janela.getByRole("button", { name: "Tirar de linha" }).click();
  await expect(page.getByText("Saia de teste saiu de linha")).toBeVisible();
  await expect(page.getByRole("button", { name: /Saia de teste/ })).toHaveCount(0);
  await foto(page, "aviso");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByRole("button", { name: /Saia de teste/ })).toBeVisible();
});
