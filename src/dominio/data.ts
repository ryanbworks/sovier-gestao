const FUSO = "America/Recife";
const partes = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: FUSO,
});
const chaves = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO });

/** Dia e hora da loja, onde quer que o servidor esteja. */
export function diaEHora(data: Date) {
  const [dia, hora] = partes.format(data).split(", ");
  return { dia, hora };
}

/** "2026-12-31", no fuso da loja. */
export const diaDe = (data: Date) => chaves.format(data);

/** O primeiro instante do dia na loja. Pernambuco não tem horário de verão. */
export const inicioDo = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

export function somarDias(dia: string, n: number) {
  const data = new Date(`${dia}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + n);
  return data.toISOString().slice(0, 10);
}

/** "2026-01" e -1 vira "2025-12". */
export function somarMeses(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export const diasNoMes = (mes: string) => Number(somarDias(`${somarMeses(mes, 1)}-01`, -1).slice(8));

const escrever = (dia: string, formato: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", { ...formato, timeZone: "UTC" }).format(new Date(`${dia}T12:00:00Z`));

/** "dezembro" */
export const nomeDoMes = (mes: string) => escrever(`${mes}-01`, { month: "long" });
/** "31 de dezembro" */
export const porExtenso = (dia: string) => escrever(dia, { day: "numeric", month: "long" });
/** "quinta-feira" */
export const diaDaSemana = (dia: string) => escrever(dia, { weekday: "long" });

/** "hoje às 10:24" ou "30/12 às 14:02" */
export function quando(data: Date, agora = new Date()) {
  const { dia, hora } = diaEHora(data);
  return `${diaDe(data) === diaDe(agora) ? "hoje" : dia} às ${hora}`;
}
