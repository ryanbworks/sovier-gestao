import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { abrir, ligar } from "./comum";

const PECA = "Vestido oliva decote V";
const itens = (page: Page) => page.getByRole("list", { name: "Peças da venda" }).getByRole("listitem");

async function comecar(page: Page) {
  await abrir(page, "/venda");
  await page.getByRole("button", { name: `Vender ${PECA}`, exact: true }).click();
  await page.getByRole("group", { name: `Tamanhos de ${PECA}` }).getByRole("button", { name: /^P,/ }).click();
  await page.getByLabel(/^Cliente/).fill("Gabi");
  await page.getByRole("group", { name: "Forma de pagamento" }).getByRole("button", { name: "Pix" }).click();
}

test("recarregar a página não perde a venda pela metade nem a concluída", async ({ page }) => {
  await comecar(page);
  await page.reload();
  await ligar(page);
  await expect(itens(page)).toHaveCount(1);
  await expect(page.getByLabel(/^Cliente/)).toHaveValue("Gabi");
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  const numero = page.getByText(/^Venda nº \d+ ·/);
  const feita = await numero.innerText();
  await page.reload();
  await expect(page.getByText("Venda concluída")).toBeVisible();
  await expect(numero).toHaveText(feita);

  // Aba reaberta mais tarde começa do zero.
  await page.evaluate(() => {
    const g = JSON.parse(sessionStorage.getItem("sovier-venda")!);
    g.feita.em -= 11 * 60 * 1000;
    window.addEventListener("pagehide", () => sessionStorage.setItem("sovier-venda", JSON.stringify(g)));
  });
  await page.reload();
  await ligar(page);
  await expect(page.getByRole("heading", { name: "Nova venda" })).toBeVisible();
  await comecar(page);
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByText("Venda concluída")).toBeVisible();

  // Sair da tela encerra a venda concluída.
  await page.getByRole("link", { name: "Produtos" }).first().click();
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
  await page.goto("/venda");
  await ligar(page);
  await expect(page.getByRole("heading", { name: "Nova venda" })).toBeVisible();
  await expect(page.getByText("Venda concluída")).toHaveCount(0);
});

test("a resposta que se perde não vira duas vendas, mesmo recarregando", async ({ page }) => {
  await comecar(page);
  // A venda chega ao servidor, mas a resposta não volta.
  await page.route("**/venda", async (rota) => {
    if (rota.request().method() !== "POST") return rota.continue();
    await rota.fetch();
    await rota.abort();
  });
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByRole("complementary", { name: "Pagamento" }).getByRole("alert")).toContainText("Sem conexão");
  await page.unroute("**/venda");
  const ultima = async () => Number((await (await page.request.get("/relatorios")).text()).match(/\/venda\/(\d+)/)![1]);
  const registrada = await ultima();
  await page.reload();
  await ligar(page);
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  const numero = Number((await page.getByText(/^Venda nº \d+ ·/).innerText()).match(/\d+/)![0]);
  // Outros percursos podem ter vendido no meio, então a última pode ser maior. A desta tela nunca é.
  expect(numero).toBeLessThanOrEqual(registrada);
});

test("tela de antes de uma atualização diz o que fazer", async ({ page }) => {
  await comecar(page);
  await page.route("**/venda", (rota) =>
    rota.request().method() === "POST" ? rota.fulfill({ status: 404, headers: { "x-nextjs-action-not-found": "1", "content-type": "text/plain" }, body: "Server action not found." }) : rota.continue(),
  );
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByRole("complementary", { name: "Pagamento" }).getByRole("alert")).toContainText("O sistema foi atualizado");
  await page.unroute("**/venda");
  await page.reload();
  await ligar(page);
  await expect(itens(page)).toHaveCount(1);
});

test("Configurações mostra a versão pronta e deixa pedir na hora", async ({ page }) => {
  const pasta = "dados-teste/atualizacao";
  const estado = (situacao: string, versao = "") => fs.writeFileSync(`${pasta}/estado.json`, JSON.stringify({ situacao, versao, em: Date.now() / 1000 }));
  const tela = page.getByRole("main");
  await abrir(page, "/configuracoes?secao=atualizacoes");
  await expect(tela.getByRole("status")).toContainText("Atualização automática desligada");

  fs.mkdirSync(pasta, { recursive: true });
  estado("pronta", "9.9.9");
  fs.writeFileSync(`${pasta}/proxima.json`, JSON.stringify({ versao: "9.9.9", novidades: ["Etiqueta nova"] }));
  await abrir(page, "/configuracoes?secao=atualizacoes");
  await expect(tela.getByRole("status")).toContainText("A versão 9.9.9 está pronta");
  await expect(tela.getByText("Etiqueta nova")).toBeVisible();
  await tela.getByRole("button", { name: "Atualizar agora" }).click();
  await expect(tela.getByRole("status")).toContainText("Procurando versão nova");

  // O atualizador roda fora do sistema: apaga o pedido, troca a versão e avisa. A tela percebe sozinha.
  fs.rmSync("dados-teste/atualizar-agora");
  estado("em-dia");
  await expect(tela.getByRole("status")).toContainText("O sistema está em dia", { timeout: 12_000 });
  expect(fs.existsSync("dados-teste/em-uso")).toBe(true);
  fs.rmSync(pasta, { recursive: true });
});
