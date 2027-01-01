/** Nome único de um registro. Funciona também fora de endereço seguro, ao contrário de randomUUID. */
export function novoLote() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, "0")).join("");
}
