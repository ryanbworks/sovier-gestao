const partes = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Recife",
});

/** Dia e hora da loja, onde quer que o servidor esteja. */
export function diaEHora(data: Date) {
  const [dia, hora] = partes.format(data).split(", ");
  return { dia, hora };
}
