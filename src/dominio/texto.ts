/** Sem acento e em minúsculas, para comparar nomes e buscar. */
export function simples(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function contar(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}
