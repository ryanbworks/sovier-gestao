/** Último número do EAN-13, calculado a partir dos doze primeiros. */
export function digito(doze: string) {
  const soma = [...doze].reduce((total, n, i) => total + Number(n) * (i % 2 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10;
}

/**
 * Código da etiqueta de uma variante. Os que começam com 2 são reservados para
 * uso interno das lojas, então não batem com código de fabricante.
 */
export function eanDaVariante(id: number) {
  const doze = `2${String(id).padStart(11, "0")}`;
  return `${doze}${digito(doze)}`;
}
