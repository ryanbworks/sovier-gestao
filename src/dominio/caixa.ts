import { and, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Banco, Transacao } from "@/db/conexao";
import { caixas, lancamentos, pagamentos, trocas, user, vendas } from "@/db/schema";
import { FORMAS, type Forma } from "./conta";
import { reais } from "./dinheiro";
import { ErroDaLoja } from "./erro";

export type TipoDeLancamento = "suprimento" | "sangria" | "despesa";
type Leitura = Banco | Transacao;

const PADRAO: Record<TipoDeLancamento, string> = {
  suprimento: "Reforço de troco",
  sangria: "Sangria para o cofre",
  despesa: "Despesa da loja",
};
const LIMITE = 100_000_00;

function conferirValor(valor: number, minimo: number, erro: string) {
  if (!Number.isInteger(valor) || valor < minimo || valor > LIMITE) throw new ErroDaLoja(erro);
}

export function caixaAberto(banco: Leitura) {
  return banco.select().from(caixas).where(isNull(caixas.fechadoEm)).get();
}

export function exigirCaixa(tx: Transacao) {
  const caixa = caixaAberto(tx);
  if (!caixa) throw new ErroDaLoja("O caixa está fechado. Abra o caixa para continuar.");
  return caixa;
}

function somas(banco: Leitura, caixa: { id: number; inicial: number }) {
  const porForma = banco
    .select({ forma: pagamentos.forma, valor: sql<number>`sum(${pagamentos.valor})`, vezes: sql<number>`count(*)` })
    .from(pagamentos)
    .innerJoin(vendas, eq(pagamentos.vendaId, vendas.id))
    .where(and(eq(vendas.caixaId, caixa.id), isNull(vendas.desfeitaEm)))
    .groupBy(pagamentos.forma)
    .all();
  const porTroca = banco
    .select({ forma: trocas.forma, valor: sql<number>`sum(${trocas.diferenca})`, vezes: sql<number>`sum(${trocas.diferenca} > 0)` })
    .from(trocas)
    .where(and(eq(trocas.caixaId, caixa.id), isNull(trocas.desfeitaEm)))
    .groupBy(trocas.forma)
    .all();
  const porTipo = banco
    .select({ tipo: lancamentos.tipo, valor: sql<number>`sum(${lancamentos.valor})` })
    .from(lancamentos)
    .where(eq(lancamentos.caixaId, caixa.id))
    .groupBy(lancamentos.tipo)
    .all();
  const formas = FORMAS.map(({ forma }) => {
    const partes = [...porForma, ...porTroca].filter((f) => f.forma === forma);
    return { forma, valor: partes.reduce((t, f) => t + f.valor, 0), vezes: partes.reduce((t, f) => t + f.vezes, 0) };
  });
  const tipo = (t: TipoDeLancamento) => porTipo.find((x) => x.tipo === t)?.valor ?? 0;
  const dinheiro = formas.find((f) => f.forma === "dinheiro")!;
  const suprimento = tipo("suprimento");
  const saidas = tipo("sangria") + tipo("despesa");
  return { formas, dinheiro, suprimento, saidas, esperado: caixa.inicial + dinheiro.valor + suprimento - saidas };
}

/** Quanto dinheiro deve estar na gaveta agora. */
export function esperadoNaGaveta(banco: Leitura, caixa: { id: number; inicial: number }) {
  return somas(banco, caixa).esperado;
}

export function abrirCaixa(banco: Banco, inicial: number, pessoaId: string) {
  conferirValor(inicial, 0, "Digite quanto dinheiro tem na gaveta.");
  banco.transaction(
    (tx) => {
      const aberto = caixaAberto(tx);
      if (aberto) {
        const quem = tx.select({ nome: user.name }).from(user).where(eq(user.id, aberto.abertoPor)).get()!.nome;
        throw new ErroDaLoja(`O caixa já foi aberto por ${quem}.`);
      }
      tx.insert(caixas).values({ inicial, abertoPor: pessoaId }).run();
    },
    { behavior: "immediate" },
  );
}

export function lancar(
  banco: Banco,
  l: { lote: string; tipo: TipoDeLancamento; valor: number; descricao: string },
  pessoaId: string,
) {
  if (!/^[0-9a-f]{24}$/.test(l.lote)) throw new ErroDaLoja("Recarregue a página e tente de novo.");
  conferirValor(l.valor, 1, "Digite o valor.");
  const descricao = l.descricao.trim().slice(0, 80) || PADRAO[l.tipo];
  banco.transaction(
    (tx) => {
      const repetido = tx.select().from(lancamentos).where(eq(lancamentos.lote, l.lote)).get();
      if (repetido) {
        if (repetido.tipo === l.tipo && repetido.valor === l.valor) return;
        throw new ErroDaLoja("A tentativa anterior já tinha sido registrada. Confira a lista.");
      }
      const caixa = exigirCaixa(tx);
      const gaveta = esperadoNaGaveta(tx, caixa);
      if (l.tipo !== "suprimento" && l.valor > gaveta) throw new ErroDaLoja(`A gaveta só tem ${reais(gaveta)}.`);
      tx.insert(lancamentos).values({ ...l, descricao, caixaId: caixa.id, pessoaId }).run();
    },
    { behavior: "immediate" },
  );
}

/** `visto` é o esperado que estava na tela na hora da contagem. */
export function fecharCaixa(
  banco: Banco,
  f: { caixaId: number; contado: number; visto: number; observacao: string },
  pessoaId: string,
) {
  conferirValor(f.contado, 0, "Digite quanto dinheiro tem na gaveta.");
  return banco.transaction(
    (tx) => {
      const caixa = caixaAberto(tx);
      if (caixa?.id !== f.caixaId) throw new ErroDaLoja("Esse caixa já foi fechado.");
      const esperado = esperadoNaGaveta(tx, caixa);
      if (esperado !== f.visto) {
        throw new ErroDaLoja(`O caixa mudou agora. O esperado passou para ${reais(esperado)}. Confira a gaveta.`);
      }
      tx.update(caixas)
        .set({
          esperado,
          contado: f.contado,
          observacao: f.observacao.trim().slice(0, 200) || null,
          fechadoPor: pessoaId,
          fechadoEm: new Date(),
        })
        .where(eq(caixas.id, caixa.id))
        .run();
      return f.contado - esperado;
    },
    { behavior: "immediate" },
  );
}

/* ---------- consultas ---------- */

export type LinhaDoCaixa = {
  chave: string;
  vendaId: number | null;
  tipo: "venda" | "troca" | TipoDeLancamento;
  descricao: string;
  forma: Forma;
  valor: number;
  desfeita: boolean;
  pessoa: string;
  criadoEm: Date;
};

/** O caixa aberto ou, se estiver fechado, o último. */
export function verCaixa(banco: Banco) {
  const nome = (id: string | null) => (id ? banco.select({ nome: user.name }).from(user).where(eq(user.id, id)).get()!.nome : "");
  const caixa =
    caixaAberto(banco) ??
    banco.select().from(caixas).where(isNotNull(caixas.fechadoEm)).orderBy(desc(caixas.id)).limit(1).get();
  if (!caixa) return null;

  const dasVendas: LinhaDoCaixa[] = banco
    .select({
      vendaId: vendas.id,
      forma: pagamentos.forma,
      valor: pagamentos.valor,
      desfeitaEm: vendas.desfeitaEm,
      pessoa: user.name,
      criadoEm: vendas.criadoEm,
    })
    .from(pagamentos)
    .innerJoin(vendas, eq(pagamentos.vendaId, vendas.id))
    .innerJoin(user, eq(vendas.pessoaId, user.id))
    .where(eq(vendas.caixaId, caixa.id))
    .all()
    .map(({ desfeitaEm, ...v }) => ({
      ...v,
      chave: `v${v.vendaId}${v.forma}`,
      tipo: "venda" as const,
      descricao: `Venda nº ${v.vendaId}`,
      desfeita: desfeitaEm !== null,
    }));
  const NOME = { troca: "Troca da venda", devolucao: "Devolução da venda", cancelamento: "Cancelamento do pedido" };
  const dasTrocas: LinhaDoCaixa[] = banco
    .select({ t: trocas, pessoa: user.name })
    .from(trocas)
    .innerJoin(user, eq(trocas.pessoaId, user.id))
    // Troca sem diferença não mexe no dinheiro.
    .where(and(eq(trocas.caixaId, caixa.id), ne(trocas.diferenca, 0)))
    .all()
    .map(({ t, pessoa }) => ({
      chave: `t${t.id}`,
      vendaId: t.vendaId,
      tipo: "troca" as const,
      descricao: `${NOME[t.tipo]} nº ${t.vendaId}`,
      forma: t.forma!,
      valor: t.diferenca,
      desfeita: t.desfeitaEm !== null,
      pessoa,
      criadoEm: t.criadoEm,
    }));
  const outras: LinhaDoCaixa[] = banco
    .select({ l: lancamentos, pessoa: user.name })
    .from(lancamentos)
    .innerJoin(user, eq(lancamentos.pessoaId, user.id))
    .where(eq(lancamentos.caixaId, caixa.id))
    .all()
    .map(({ l, pessoa }) => ({
      chave: `l${l.id}`,
      vendaId: null,
      tipo: l.tipo,
      descricao: l.descricao,
      forma: "dinheiro" as const,
      valor: l.tipo === "suprimento" ? l.valor : -l.valor,
      desfeita: false,
      pessoa,
      criadoEm: l.criadoEm,
    }));

  return {
    ...caixa,
    ...somas(banco, caixa),
    aberto: caixa.fechadoEm === null,
    quemAbriu: nome(caixa.abertoPor),
    quemFechou: nome(caixa.fechadoPor),
    linhas: [...outras, ...dasTrocas, ...dasVendas].sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime()),
  };
}
export type Caixa = NonNullable<ReturnType<typeof verCaixa>>;
