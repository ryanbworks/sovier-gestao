import { and, gte, isNull, lt, sql } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { atividades, trocas, vendas, vendasDeFora } from "@/db/schema";
import { diaDe, diasNoMes, inicioDo, nomeDoMes } from "./data";
import { reais } from "./dinheiro";
import { ErroDaLoja } from "./erro";

/** Teto de vendas do MEI no ano, pela Lei Complementar 238/2026. Se a lei mudar, muda aqui. */
export const tetoDe = (ano: number) => (ano <= 2026 ? 81_000_00 : ano === 2027 ? 110_000_00 : 140_000_00);
/** Até aqui, deixar de ser MEI vale só no ano seguinte. Acima, volta para janeiro do próprio ano. */
const TOLERANCIA = 1.2;

export type Situacao = "ok" | "atencao" | "passou" | "passou-muito";
export type MesDoMei = { mes: string; vendido: number; devolvido: number; fora: number; total: number };

/** Os doze meses do ano. A devolução conta no mês em que aconteceu, como no faturamento dos Relatórios. */
export function mesesDoMei(banco: Banco, ano: number): MesDoMei[] {
  const [de, ate] = [inicioDo(`${ano}-01-01`), inicioDo(`${ano + 1}-01-01`)];
  const linhas = banco.all<{ mes: string; vendido: number; devolvido: number; fora: number }>(sql`
    select mes, sum(vendido) as vendido, sum(devolvido) as devolvido, sum(fora) as fora from (
      select strftime('%Y-%m', ${vendas.criadoEm} / 1000 - 10800, 'unixepoch') as mes, ${vendas.total} as vendido, 0 as devolvido, 0 as fora
      from vendas where ${and(isNull(vendas.desfeitaEm), gte(vendas.criadoEm, de), lt(vendas.criadoEm, ate))}
      union all
      select strftime('%Y-%m', ${trocas.criadoEm} / 1000 - 10800, 'unixepoch'), max(${trocas.diferenca}, 0), max(-${trocas.diferenca}, 0), 0
      from trocas where ${and(isNull(trocas.desfeitaEm), gte(trocas.criadoEm, de), lt(trocas.criadoEm, ate))}
      union all
      select mes, 0, 0, valor from vendas_de_fora where mes between ${`${ano}-01`} and ${`${ano}-12`}
    ) group by mes`);
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, "0")}`;
    const { vendido = 0, devolvido = 0, fora = 0 } = linhas.find((l) => l.mes === mes) ?? {};
    return { mes, vendido, devolvido, fora, total: vendido - devolvido + fora };
  });
}

/** Quanto o ano soma se os dias que faltam forem como a média dos meses já fechados. Com menos de dois, não dá para dizer. */
function prever(meses: MesDoMei[], hoje: string) {
  const mesAtual = Number(hoje.slice(5, 7));
  const fechados = meses.slice(0, mesAtual - 1);
  const primeiro = fechados.findIndex((m) => m.total > 0);
  const contam = primeiro < 0 ? [] : fechados.slice(primeiro);
  if (contam.length < 2) return null;
  const soma = contam.reduce((t, m) => t + m.total, 0);
  const media = soma / contam.length;
  const restoDoMes = 1 - Number(hoje.slice(8)) / diasNoMes(hoje.slice(0, 7));
  return Math.round(soma + meses[mesAtual - 1].total + media * (restoDoMes + 12 - mesAtual));
}

export function verMei(banco: Banco, ano: number, agora = new Date()) {
  const hoje = diaDe(agora);
  const [anoAtual, mesAtual] = hoje.split("-").map(Number);
  const teto = tetoDe(ano);
  const todos = mesesDoMei(banco, ano);
  const total = todos.reduce((t, m) => t + m.total, 0);
  const corrente = ano === anoAtual;
  const previsao = corrente ? prever(todos, hoje) : null;
  const falta = Math.max(0, teto - total);
  const situacao: Situacao =
    total > teto * TOLERANCIA ? "passou-muito"
    : total > teto ? "passou"
    : corrente && (previsao === null ? total >= teto * 0.8 : previsao > teto) ? "atencao"
    : "ok";
  return {
    ano, teto, total, previsao, falta, situacao, corrente,
    meses: corrente ? todos.slice(0, mesAtual) : todos,
    porMes: corrente ? Math.floor(falta / (13 - mesAtual)) : null,
  };
}
export type Mei = ReturnType<typeof verMei>;

/** Do primeiro ano com venda até o atual. O anterior sempre aparece: é dele a declaração que vence em maio. */
export function anosDoMei(banco: Banco, agora = new Date()) {
  const atual = Number(diaDe(agora).slice(0, 4));
  const { primeiro } = banco.get<{ primeiro: string | null }>(sql`
    select min(mes) as primeiro from (
      select strftime('%Y', min(criado_em) / 1000 - 10800, 'unixepoch') as mes from vendas union all select substr(min(mes), 1, 4) from vendas_de_fora)`);
  const desde = Math.min(atual - 1, Number(primeiro ?? atual));
  return Array.from({ length: atual - desde + 1 }, (_, i) => atual - i);
}

/** O mês pedido no endereço, só quando existe e já começou. */
export function mesValido(mes: string, agora = new Date()) {
  return /^20\d\d-(0[1-9]|1[0-2])$/.test(mes) && mes <= diaDe(agora).slice(0, 7);
}

/** O que a loja vendeu no mês sem passar pelo sistema. Salvar de novo troca o valor, não soma. */
export function salvarVendasDeFora(banco: Banco, mes: string, valor: number, pessoaId: string, agora = new Date()) {
  if (!mesValido(mes, agora)) throw new ErroDaLoja("Esse mês ainda não começou.");
  if (!Number.isInteger(valor) || valor < 0 || valor > 1_000_000_00) throw new ErroDaLoja("Confira o valor.");
  banco.transaction((tx) => {
    const antes = tx.select().from(vendasDeFora).where(sql`${vendasDeFora.mes} = ${mes}`).get()?.valor ?? 0;
    if (antes === valor) return;
    tx.insert(vendasDeFora)
      .values({ mes, valor, pessoaId, atualizadoEm: agora })
      .onConflictDoUpdate({ target: vendasDeFora.mes, set: { valor, pessoaId, atualizadoEm: agora } })
      .run();
    tx.insert(atividades).values({ pessoaId, descricao: `Mudou as vendas por fora de ${nomeDoMes(mes)} de ${mes.slice(0, 4)}: ${reais(antes)} → ${reais(valor)}` }).run();
  });
}
