import sharp from "sharp";
import { expect, it } from "vitest";
import { readBarcodes } from "zxing-wasm/reader";
import { barrasDoEan, COLUNAS, eanDaVariante, tracoDoEan } from "@/dominio/ean";

it("desenha o EAN conhecido", () => {
  expect(barrasDoEan("4006381333931")).toBe(
    "10100011010100111010111101111010001001011001101010100001010000101000010111010010000101100110101",
  );
  expect(() => barrasDoEan("4006381333932")).toThrow();
});

it.each([1, 58, 4321, 98765432])("um leitor de verdade lê a etiqueta da variante %i", async (id) => {
  const ean = eanDaVariante(id);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${COLUNAS * 3}" height="120" viewBox="0 0 ${COLUNAS} 1" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${tracoDoEan(ean)}"/></svg>`;
  const png = await sharp(Buffer.from(svg)).flatten({ background: "#fff" }).png().toBuffer();
  const lidos = await readBarcodes(new Uint8Array(png), { formats: ["EAN13"] });
  expect(lidos.map((l) => l.text)).toEqual([ean]);
});
