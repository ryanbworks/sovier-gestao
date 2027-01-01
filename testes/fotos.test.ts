import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, expect, it } from "vitest";
import { guardarFoto, lerFoto } from "@/servidor/fotos";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "sovier-fotos-"));
process.env.DADOS_DIR = pasta;
afterAll(() => fs.rmSync(pasta, { recursive: true }));
const guardadas = () => (fs.existsSync(path.join(pasta, "fotos")) ? fs.readdirSync(path.join(pasta, "fotos")) : []);

it.each([
  ["SVG com script", '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="9" height="9"/></svg>'],
  ["página", "<html><script>alert(1)</script></html>"],
  ["programa", "MZ\u0000\u0001programa"],
  ["foto cortada", "\u00ff\u00d8\u00ff"],
  ["nada", ""],
])("recusa arquivo que não é foto: %s", async (_, conteudo) => {
  await expect(guardarFoto(Buffer.from(conteudo, "latin1"))).rejects.toThrow(/Use uma foto|Não deu para ler/);
  expect(guardadas()).toEqual([]);
});

it("só lê as cópias da foto, nunca outro arquivo do servidor", async () => {
  const id = await guardarFoto(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#131210" } }).png().toBuffer());
  expect(await lerFoto(id, "m")).toBeInstanceOf(Buffer);
  for (const [i, tamanho] of [["../..", "m"], [id, "../../sovier"], [id, "original"], [id, "constructor"], [`${id}/..`, "m"]]) expect(await lerFoto(i, tamanho), `${i} ${tamanho}`).toBeNull();
});
