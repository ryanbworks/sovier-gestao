import { and, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { pagamentos, trocas, vendas } from "@/db/schema";
import { FORMAS, type Forma } from "./conta";
import { diaDe, diasNoMes, inicioDo, nomeDoMes, porExtenso, somarDias, somarMeses } from "./data";
import { combina } from "./texto";

export type Periodo = { chave: string; nome: string; texto: string; de: Date; ate: Date; primeiro: string; ultimo: string };

/** "hoje", "7dias" ou um mês como "2026-12". O fim é sempre o início do dia seguinte. */
export function periodo(chave: string, agora = new Date()): Periodo {
  const hoje = diaDe(agora);
  const montar = (nome: string, primeiro: string, ultimo: string): Periodo => ({
    chave, nome, primeiro, ultimo,
    texto: primeiro === ultimo ? porExtenso(ultimo) : `de ${Number(primeiro.slice(8))}${primeiro.slice(0, 7) === ultimo.slice(0, 7) ? "" : ` de ${nomeDoMes(primeiro.slice(0, 7))}`} a ${porExtenso(ultimo)}`,
    de: inicioDo(primeiro),
    ate: inicioDo(somarDias(ultimo, 1)),
  });
  if (chave === "hoje") return montar("Hoje", hoje, hoje);
  if (chave === "7dias") return montar("7 dias", somarDias(hoje, -6), hoje);
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(chave) && chave <= hoje.slice(0, 7) ? chave : hoje.slice(0, 7);
  const ultimo = mes === hoje.slice(0, 7) ? hoje : `${mes}-${diasNoMes(mes)}`;
  return { ...montar(nomeDoMes(mes), `${mes}-01`, ultimo), chave: mes };
}

const naVenda = (p: Pick<Periodo, "de" | "ate">) => and(isNull(vendas.desfeitaEm), gte(vendas.criadoEm, p.de), lt(vendas.criadoEm, p.ate));
const naTroca = (p: Pick<Periodo, "de" | "ate">) => and(isNull(trocas.desfeitaEm), gte(trocas.criadoEm, p.de), lt(trocas.criadoEm, p.ate));
const soma = (coluna: unknown) => sql<number>`coalesce(sum(${coluna}), 0)`;

/** Faturamento é o que entrou menos o que a loja devolveu. Bate com a soma das formas de pagamento. */
export function resumo(banco: Banco, p: Pick<Periodo, "de" | "ate">) {
  const v = banco
    .select({ total: soma(vendas.total), frete: soma(vendas.frete), n: sql<number>`count(*)` })
    .from(vendas)
    .where(naVenda(p))
    .get()!;
  const t = banco
    .select({
      diferenca: soma(trocas.diferenca),
      devolvido: sql<number>`coalesce(-sum(min(${trocas.diferenca}, 0)), 0)`,
      frete: soma(trocas.frete),
    })
    .from(trocas)
    .where(naTroca(p))
    .get()!;
  const custoVendido = banco.get<{ c: number }>(sql`
    select coalesce(sum(i.custo * i.quantidade), 0) as c from venda_itens i join vendas on vendas.id = i.venda_id where ${naVenda(p)}`).c;
  // Peça com defeito não volta para a arara: o custo dela fica com a loja.
  const custoTrocado = banco.get<{ c: number }>(sql`
    select coalesce(sum(i.custo * i.quantidade * (case when i.sentido = 'leva' then 1 when trocas.defeito then 0 else -1 end)), 0) as c
    from troca_itens i join trocas on trocas.id = i.troca_id where ${naTroca(p)}`).c;
  // Pedido cancelado não conta como venda nem entra no valor médio.
  const cancelada = sql`exists (select 1 from trocas c where c.venda_id = ${vendas.id} and c.tipo = 'cancelamento' and c.desfeita_em is null)`;
  const valendo = banco
    .select({ total: soma(vendas.total), n: sql<number>`count(*)` })
    .from(vendas)
    .where(and(naVenda(p), sql`not ${cancelada}`))
    .get()!;
  const faturamento = v.total + t.diferenca;
  return {
    faturamento,
    devolvido: t.devolvido,
    vendas: valendo.n,
    ticket: valendo.n ? Math.round(valendo.total / valendo.n) : 0,
    lucro: faturamento - (v.frete - t.frete) - custoVendido - custoTrocado,
  };
}

export function porForma(banco: Banco, p: Pick<Periodo, "de" | "ate">) {
  const linhas = [
    ...banco
      .select({ forma: pagamentos.forma, valor: soma(pagamentos.valor), vezes: sql<number>`count(*)` })
      .from(pagamentos)
      .innerJoin(vendas, eq(pagamentos.vendaId, vendas.id))
      .where(naVenda(p))
      .groupBy(pagamentos.forma)
      .all(),
    ...banco
      .select({ forma: trocas.forma, valor: soma(trocas.diferenca), vezes: sql<number>`sum(${trocas.diferenca} > 0)` })
      .from(trocas)
      .where(and(naTroca(p), sql`${trocas.forma} is not null`))
      .groupBy(trocas.forma)
      .all(),
  ];
  return FORMAS.map(({ forma, nome }) => {
    const dela = linhas.filter((l) => l.forma === forma);
    return { forma: forma as Forma, nome, valor: dela.reduce((t, l) => t + l.valor, 0), vezes: dela.reduce((t, l) => t + l.vezes, 0) };
  });
}

/** Já sem o que voltou e com o que saiu em troca. */
export function maisVendidos(banco: Banco, p: Pick<Periodo, "de" | "ate">, limite: number) {
  return banco.all<{ id: number; nome: string; foto: string | null; quantidade: number; valor: number }>(sql`
    select p.id, p.nome, p.foto, sum(l.q) as quantidade, cast(round(sum(l.valor)) as integer) as valor from (
      select i.variante_id as v, i.quantidade as q, 1.0 * i.preco * i.quantidade * (vendas.subtotal - vendas.desconto) / vendas.subtotal as valor
      from venda_itens i join vendas on vendas.id = i.venda_id where ${naVenda(p)}
      union all
      select i.variante_id, case i.sentido when 'leva' then i.quantidade else -i.quantidade end, case i.sentido when 'leva' then i.valor else -i.valor end
      from troca_itens i join trocas on trocas.id = i.troca_id where ${naTroca(p)}
    ) l join variantes on variantes.id = l.v join produtos p on p.id = variantes.produto_id
    group by p.id having sum(l.q) > 0 order by quantidade desc, valor desc, p.nome limit ${limite}`);
}

/** Faturamento somado dia a dia. O primeiro número é o do dia 1. */
export function acumulado(banco: Banco, mes: string, ateODia: number) {
  const p = { de: inicioDo(`${mes}-01`), ate: inicioDo(`${somarMeses(mes, 1)}-01`) };
  const dias = banco.all<{ dia: number; valor: number }>(sql`
    select cast(strftime('%d', quando / 1000 - 10800, 'unixepoch') as integer) as dia, sum(valor) as valor from (
      select vendas.criado_em as quando, vendas.total as valor from vendas where ${naVenda(p)}
      union all select trocas.criado_em, trocas.diferenca from trocas where ${naTroca(p)}
    ) group by dia`);
  let total = 0;
  return Array.from({ length: ateODia }, (_, i) => (total += dias.find((d) => d.dia === i + 1)?.valor ?? 0));
}

/** Meses antes do atual que têm venda, do mais novo para o mais antigo. */
export function mesesAnteriores(banco: Banco, agora = new Date()) {
  const atual = diaDe(agora).slice(0, 7);
  return banco
    .all<{ mes: string }>(sql`select distinct strftime('%Y-%m', criado_em / 1000 - 10800, 'unixepoch') as mes from vendas order by mes desc`)
    .map((l) => l.mes)
    .filter((mes) => mes < atual);
}

/** As vendas do período, ou as mais novas de todas, com as peças em uma linha. */
export function listarVendas(banco: Banco, f: { de?: Date; ate?: Date; busca?: string; limite: number; desfeitas?: boolean }) {
  const linhas = banco.all<{
    id: number; criadoEm: number; total: number; desconto: number; desfeitaEm: number | null; pessoa: string; pecas: string; foto: string | null; codigos: string; diferenca: number; trocas: number;
  }>(sql`
    select vendas.id, vendas.criado_em as criadoEm, vendas.total, vendas.desconto, vendas.desfeita_em as desfeitaEm, user.name as pessoa,
      group_concat(produtos.nome || ' ' || variantes.tamanho || case when i.quantidade > 1 then ' (' || i.quantidade || ')' else '' end, ', ') as pecas,
      min(produtos.foto) as foto, group_concat(variantes.ean || ' ' || variantes.sku || ' ' || cores.nome, ' ') as codigos,
      (select coalesce(sum(t.diferenca), 0) from trocas t where t.venda_id = vendas.id and t.desfeita_em is null) as diferenca,
      (select count(*) from trocas t where t.venda_id = vendas.id and t.desfeita_em is null) as trocas
    from vendas join user on user.id = vendas.pessoa_id
    join venda_itens i on i.venda_id = vendas.id join variantes on variantes.id = i.variante_id
    join cores on cores.id = variantes.cor_id join produtos on produtos.id = variantes.produto_id
    where ${and(f.desfeitas ? undefined : isNull(vendas.desfeitaEm), f.de && gte(vendas.criadoEm, f.de), f.ate && lt(vendas.criadoEm, f.ate)) ?? sql`1 = 1`}
    group by vendas.id order by vendas.id desc ${f.busca ? sql`` : sql`limit ${f.limite + 1}`}`);
  const formas = Map.groupBy(
    linhas.length
      ? banco.select({ vendaId: pagamentos.vendaId, forma: pagamentos.forma }).from(pagamentos).where(inArray(pagamentos.vendaId, linhas.map((l) => l.id))).all()
      : [],
    (x) => x.vendaId,
  );
  const todas = linhas
    .map(({ criadoEm, codigos, ...l }) => ({
      ...l,
      criadoEm: new Date(criadoEm),
      codigos,
      formas: (formas.get(l.id) ?? []).map((x) => FORMAS.find((k) => k.forma === x.forma)!.nome).join(" + "),
    }))
    .filter((l) => !f.busca || combina([String(l.id), l.pecas, l.codigos, l.formas, l.pessoa], f.busca));
  return { linhas: todas.slice(0, f.limite), temMais: todas.length > f.limite };
}
export type LinhaDeVenda = ReturnType<typeof listarVendas>["linhas"][number];
