/** Último número do EAN-13, calculado a partir dos doze primeiros. */
export function digito(doze: string) {
  const soma = [...doze].reduce((total, n, i) => total + Number(n) * (i % 2 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10;
}

export const ean13Valido = (ean: string) => /^\d{13}$/.test(ean) && digito(ean.slice(0, 12)) === Number(ean[12]);

/**
 * Código da etiqueta de uma variante. Os que começam com 2 são reservados para
 * uso interno das lojas, então não batem com código de fabricante.
 */
export function eanDaVariante(id: number) {
  const doze = `2${String(id).padStart(11, "0")}`;
  return `${doze}${digito(doze)}`;
}

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((barras) => [...barras].map((b) => (b === "1" ? "0" : "1")).join(""));
const G = R.map((barras) => [...barras].reverse().join(""));
const PARIDADE = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** As 95 colunas do EAN-13: 1 é barra, 0 é espaço. */
export function barrasDoEan(ean: string) {
  if (!ean13Valido(ean)) throw new Error(`EAN inválido: ${ean}`);
  const n = [...ean].map(Number);
  const esquerda = n.slice(1, 7).map((d, i) => (PARIDADE[n[0]][i] === "L" ? L : G)[d]);
  const direita = n.slice(7).map((d) => R[d]);
  return ["101", ...esquerda, "01010", ...direita, "101"].join("");
}

/** Margem branca que o leitor precisa, em colunas. */
export const SILENCIO = { antes: 11, depois: 7 };
export const COLUNAS = SILENCIO.antes + 95 + SILENCIO.depois;

/** Desenho das barras em SVG: uma unidade de largura por coluna, uma de altura no total. */
export function tracoDoEan(ean: string) {
  return Array.from(barrasDoEan(ean).matchAll(/1+/g), (b) => `M${SILENCIO.antes + b.index} 0h${b[0].length}v1h-${b[0].length}z`).join("");
}
