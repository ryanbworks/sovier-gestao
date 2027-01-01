/** Valores andam em centavos inteiros. Só viram texto na tela. */
export function reais(centavos: number) {
  const [inteiro, decimal] = (Math.abs(centavos) / 100).toFixed(2).split(".");
  const milhar = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${centavos < 0 ? "− " : ""}R$ ${milhar},${decimal}`;
}

/** Texto para preencher um campo de preço: 18990 vira "189,90". */
export function paraCampo(centavos: number) {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

/** Lê o que a pessoa digitou. Devolve null quando não é um valor. */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, "");
  if (!limpo) return null;
  // Com vírgula, o ponto separa milhar. Sem vírgula, "1.500" é mil e quinhentos e "15.50" é quinze e cinquenta.
  const normal = limpo.includes(",")
    ? /^(\d+|\d{1,3}(\.\d{3})+),\d{0,2}$/.test(limpo) && limpo.replaceAll(".", "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(limpo)
      ? limpo.replaceAll(".", "")
      : /^\d+(\.\d{1,2})?$/.test(limpo) && limpo;
  if (!normal) return null;
  return Math.round(Number(normal) * 100);
}
