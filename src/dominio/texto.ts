/** Sem acento e em minúsculas, para comparar nomes e buscar. */
export function simples(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Todas as palavras da busca aparecem em algum dos textos. */
export function combina(textos: string[], busca: string) {
  const texto = simples(textos.join(" "));
  return simples(busca)
    .split(/\s+/)
    .every((palavra) => texto.includes(palavra));
}

export function contar(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}
