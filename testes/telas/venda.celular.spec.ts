import { expect, test } from "@playwright/test";
import { eanDaVariante, tracoDoEan } from "../../src/dominio/ean";
import { abrir, foto, semRolagemLateral } from "./comum";

test("vende pela câmera e pela foto no celular", async ({ page }) => {
  // Põe uma etiqueta de verdade na frente de uma câmera de mentira. O resto é o leitor real.
  await page.addInitScript((traco) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const tela = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
      const pincel = tela.getContext("2d")!;
      const pintar = () => {
        pincel.fillStyle = "#cfcabf";
        pincel.fillRect(0, 0, 1280, 720);
        pincel.fillStyle = "#fff";
        pincel.fillRect(300, 180, 680, 360);
        pincel.save();
        pincel.translate(355, 240);
        pincel.scale(6, 6);
        pincel.fillStyle = "#111";
        pincel.fill(new Path2D(traco));
        pincel.restore();
      };
      pintar();
      setInterval(pintar, 60);
      const imagem = tela.captureStream(15);
      Object.assign(window, { imagem });
      return imagem;
    };
  }, tracoDoEan(eanDaVariante(1)));
  const deFora: string[] = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== "localhost") deFora.push(r.url());
  });

  await abrir(page, "/venda");
  await expect(page.getByRole("link", { name: "Caixa", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ler etiqueta com a câmera" }).click();
  const camera = page.getByRole("dialog", { name: "Ler etiqueta" });
  await expect(camera.getByRole("status")).toContainText("na venda");
  await foto(page, "cel-camera");
  // Parada na frente da câmera, a mesma etiqueta conta uma vez só.
  await page.waitForTimeout(2_000);
  await expect(camera.getByRole("status")).not.toContainText(": 2");
  expect(deFora).toEqual([]);
  await camera.getByRole("button", { name: "Pronto" }).click();
  await expect(camera).toHaveCount(0);
  const ligada = await page.evaluate(() => (window as unknown as { imagem: MediaStream }).imagem.getTracks()[0].readyState);
  expect(ligada, "a câmera desliga ao sair").toBe("ended");
  await expect(page.getByRole("list", { name: "Peças da venda" }).getByRole("listitem")).toHaveCount(1);

  await page.getByRole("searchbox", { name: "Buscar peça para vender" }).fill("folhas");
  await page.getByRole("button", { name: "Vender Vestido folhas verdes" }).click();
  await foto(page, "cel-venda-tamanhos");
  await page.getByRole("group", { name: /^Tamanhos de/ }).getByRole("button", { name: /^M,/ }).click();
  await expect(page.getByRole("list", { name: "Peças da venda" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("searchbox", { name: "Buscar peça para vender" }).fill("");
  await semRolagemLateral(page);
  await foto(page, "cel-venda");

  await page.getByRole("button", { name: "Ir para pagamento" }).click();
  await page.getByRole("button", { name: "Entrega", exact: true }).click();
  await page.getByLabel(/^Cliente/).fill("Carla");
  await page.getByLabel("Endereço").fill("Rua das Flores, 10");
  await page.getByLabel("Frete").fill("10");
  await page.getByRole("button", { name: "Pix" }).click();
  await semRolagemLateral(page);
  await foto(page, "cel-pagar");
  await page.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByText("Venda concluída")).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-venda-feita");
  await page.getByRole("link", { name: "Comprovante" }).click();
  await expect(page.getByRole("link", { name: "Enviar no WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await semRolagemLateral(page);
  await foto(page, "cel-comprovante");
  await abrir(page, "/caixa");
  await expect(page.getByRole("heading", { name: "Caixa", exact: true })).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, "cel-caixa");
});

test("abre a câmera do aparelho e avisa se ela parar", async ({ page }) => {
  // Abre pelo caminho real do navegador e, logo depois, finge que uma ligação tomou a câmera.
  await page.addInitScript(() => {
    const abrirCamera = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (pedido) => {
      const imagem = await abrirCamera(pedido);
      const [sinal] = imagem.getVideoTracks();
      Object.assign(window, { largura: sinal.getSettings().width });
      setTimeout(() => sinal.dispatchEvent(new Event("ended")), 300);
      return imagem;
    };
  });
  await abrir(page, "/venda");
  await page.getByRole("button", { name: "Ler etiqueta com a câmera" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("A câmera parou. Feche e abra de novo.");
  expect(await page.evaluate(() => (window as unknown as { largura: number }).largura)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("câmera bloqueada explica o que fazer", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("", "NotAllowedError");
    };
  });
  await abrir(page, "/venda");
  await page.getByRole("button", { name: "Ler etiqueta com a câmera" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("bloqueou a câmera");
  await page.getByRole("button", { name: "Fechar câmera" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
