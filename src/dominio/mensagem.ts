/** O campo da cliente aceita nome, WhatsApp ou os dois. */
export function numeroDoWhatsApp(cliente: string | null) {
  const numero = (cliente ?? "").replace(/\D/g, "");
  return numero.length === 10 || numero.length === 11 ? `55${numero}` : "";
}

export function saudacao(cliente: string) {
  const nome = cliente.replace(/[\d()+\-.]+/g, " ").trim();
  return nome ? `Oi, ${nome}!` : "Oi!";
}

/** Abre o WhatsApp com o texto pronto. Quem escolhe a conversa e envia é a pessoa. */
export const linkDoWhatsApp = (cliente: string | null, texto: string) =>
  `https://wa.me/${numeroDoWhatsApp(cliente)}?text=${encodeURIComponent(texto)}`;
