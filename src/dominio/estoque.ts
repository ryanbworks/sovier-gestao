import { and, count, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import type { Banco, Transacao } from "@/db/conexao";
import { cores, movimentos, produtos, trocas, user, variantes, vendas } from "@/db/schema";
import { ErroDaLoja } from "./erro";
import { novoLote } from "./lote";
import { MOTIVOS, type Tipo } from "./motivos";
import { combina } from "./texto";

type Movimento = {
  varianteId: number;
  tipo: Tipo;
  /** Positivo entra, negativo sai. */
  quantidade: number;
  motivo: string;
  pessoaId: string;
  lote?: string;
  desfaz?: string;
};

/** Único caminho que muda quantidade: o saldo e o registro andam juntos. */
export function movimentar(tx: Transacao, m: Movimento) {
  const variante = tx
    .update(variantes)
    .set({ quantidade: sql`${variantes.quantidade} + ${m.quantidade}` })
    .where(and(eq(variantes.id, m.varianteId), gte(sql`${variantes.quantidade} + ${m.quantidade}`, 0)))
    .returning({ saldo: variantes.quantidade })
    .get();
  if (!variante) throw new ErroDaLoja("Não tem mais essa quantidade no estoque.");
  tx.insert(movimentos).values({ ...m, saldo: variante.saldo }).run();
  return variante.saldo;
}

export type Registro = {
  lote: string;
  tipo: Tipo;
  motivo: string;
  /** `visto` é o saldo que estava na tela. `quantidade` é quanto entrou, saiu ou foi contado. */
  itens: { varianteId: number; quantidade: number; visto: number }[];
};

/** Entrada, saída ou contagem de uma peça. Ou tudo entra, ou nada muda. */
export function registrar(banco: Banco, r: Registro, pessoaId: string) {
  if (!/^[0-9a-f]{24}$/.test(r.lote)) throw new ErroDaLoja("Recarregue a página e tente de novo.");
  if (!MOTIVOS[r.tipo]?.includes(r.motivo)) throw new ErroDaLoja("Escolha o motivo.");
  if (r.itens.some((i) => !Number.isInteger(i.quantidade) || i.quantidade < 0 || i.quantidade > 999)) {
    throw new ErroDaLoja("Confira as quantidades.");
  }
  if (new Set(r.itens.map((i) => i.varianteId)).size !== r.itens.length) throw new ErroDaLoja("Confira as quantidades.");

  return banco.transaction(
    (tx) => {
      const repetido = tx.select().from(movimentos).where(eq(movimentos.lote, r.lote)).all();
      if (repetido.length) {
        // A resposta se perdeu no caminho. Se o pedido é o mesmo, está feito.
        const pedido = r.itens.filter((i) => (r.tipo === "ajuste" ? i.quantidade !== i.visto : i.quantidade > 0));
        const igual =
          pedido.length === repetido.length &&
          repetido.every((m) => {
            const i = pedido.find((x) => x.varianteId === m.varianteId);
            return m.tipo === r.tipo && i?.quantidade === (r.tipo === "ajuste" ? m.saldo : Math.abs(m.quantidade));
          });
        if (!igual) throw new ErroDaLoja("A tentativa anterior já tinha sido registrada. Confira o histórico.");
        return repetido.reduce((n, m) => n + Math.abs(m.quantidade), 0);
      }

      let pecas = 0;
      for (const item of r.itens) {
        const v = tx
          .select({ quantidade: variantes.quantidade, tamanho: variantes.tamanho, cor: cores.nome })
          .from(variantes)
          .innerJoin(cores, eq(variantes.corId, cores.id))
          .where(and(eq(variantes.id, item.varianteId), eq(variantes.ativa, true)))
          .get();
        if (!v) throw new ErroDaLoja("Um desses tamanhos saiu do cadastro. Recarregue a página.");

        if (r.tipo === "ajuste" && v.quantidade !== item.visto) {
          throw new ErroDaLoja(`O estoque de ${v.tamanho} ${v.cor} mudou para ${v.quantidade} agora. Confira a contagem.`);
        }
        if (r.tipo === "saida" && item.quantidade > v.quantidade) {
          throw new ErroDaLoja(`Só tem ${v.quantidade} de ${v.tamanho} ${v.cor} para dar saída.`);
        }
        const diferenca = { entrada: item.quantidade, saida: -item.quantidade, ajuste: item.quantidade - v.quantidade }[r.tipo];
        if (!diferenca) continue;
        movimentar(tx, {
          varianteId: item.varianteId,
          tipo: r.tipo,
          quantidade: diferenca,
          motivo: r.motivo,
          pessoaId,
          lote: r.lote,
        });
        pecas += Math.abs(diferenca);
      }
      if (!pecas) {
        throw new ErroDaLoja(
          r.tipo === "ajuste" ? "A contagem está igual ao estoque. Nada mudou." : "Preencha a quantidade de pelo menos um tamanho.",
        );
      }
      return pecas;
    },
    { behavior: "immediate" },
  );
}

const DESFEITO: Record<Tipo, string> = { entrada: "Entrada desfeita", saida: "Saída desfeita", ajuste: "Ajuste desfeito" };

/** Registra o contrário. O que foi feito continua no histórico. */
export function desfazer(banco: Banco, lote: string, pessoaId: string) {
  banco.transaction(
    (tx) => {
      const feitos = tx.select().from(movimentos).where(eq(movimentos.lote, lote)).all();
      if (!feitos.length || feitos[0].desfaz) throw new ErroDaLoja("Não achei esse registro para desfazer.");
      if (tx.select().from(vendas).where(eq(vendas.lote, lote)).get()) {
        throw new ErroDaLoja("Isso é uma venda. Desfaça pela própria venda.");
      }
      if (tx.select().from(trocas).where(eq(trocas.lote, lote)).get()) {
        throw new ErroDaLoja("Isso é uma troca. Desfaça pela venda dela.");
      }
      if (tx.select().from(movimentos).where(eq(movimentos.desfaz, lote)).get()) return;
      const outro = novoLote();
      for (const m of feitos) {
        const saldo = tx.select({ q: variantes.quantidade }).from(variantes).where(eq(variantes.id, m.varianteId)).get()!.q;
        if (saldo - m.quantidade < 0) throw new ErroDaLoja("Parte dessas peças já saiu. Corrija com um ajuste.");
        movimentar(tx, {
          varianteId: m.varianteId,
          tipo: "ajuste",
          quantidade: -m.quantidade,
          motivo: DESFEITO[m.tipo],
          pessoaId,
          lote: outro,
          desfaz: lote,
        });
      }
    },
    { behavior: "immediate" },
  );
}

/* ---------- consultas ---------- */

export type LinhaDoHistorico = {
  id: number;
  tipo: Tipo;
  quantidade: number;
  saldo: number;
  motivo: string;
  lote: string | null;
  produtoId: number;
  nome: string;
  foto: string | null;
  tamanho: string;
  cor: string;
  pessoa: string;
  criadoEm: Date;
};

/** `varianteIds` limita às peças achadas na busca. Lista vazia não devolve nada. */
export function historico(banco: Banco, f: { tipo?: Tipo; varianteIds?: number[]; limite: number }) {
  const onde = and(
    f.tipo && eq(movimentos.tipo, f.tipo),
    f.varianteIds && inArray(movimentos.varianteId, f.varianteIds),
  );
  const linhas: LinhaDoHistorico[] = banco
    .select({
      id: movimentos.id,
      tipo: movimentos.tipo,
      quantidade: movimentos.quantidade,
      saldo: movimentos.saldo,
      motivo: movimentos.motivo,
      lote: movimentos.lote,
      produtoId: produtos.id,
      nome: produtos.nome,
      foto: produtos.foto,
      tamanho: variantes.tamanho,
      cor: cores.nome,
      pessoa: user.name,
      criadoEm: movimentos.criadoEm,
    })
    .from(movimentos)
    .innerJoin(variantes, eq(movimentos.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .innerJoin(user, eq(movimentos.pessoaId, user.id))
    .where(onde)
    .orderBy(desc(movimentos.id))
    .limit(f.limite)
    .all();
  const total = banco.select({ n: count() }).from(movimentos).where(onde).get()!.n;
  return { linhas, total };
}

/** Também acha variantes e peças que já saíram de linha, porque o histórico delas continua. */
export function acharVariantes(banco: Banco, busca: string) {
  return banco
    .select({ id: variantes.id, nome: produtos.nome, cor: cores.nome, sku: variantes.sku, ean: variantes.ean })
    .from(variantes)
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .all()
    .filter((v) => combina([v.nome, v.cor, v.sku, v.ean], busca))
    .map((v) => v.id);
}

/** Quantas peças de cada variante entraram em um lote, para imprimir as etiquetas. */
export function pecasDoLote(banco: Banco, lote: string) {
  return banco
    .select({ varianteId: movimentos.varianteId, quantidade: movimentos.quantidade, produtoId: variantes.produtoId })
    .from(movimentos)
    .innerJoin(variantes, eq(movimentos.varianteId, variantes.id))
    .where(and(eq(movimentos.lote, lote), gt(movimentos.quantidade, 0)))
    .all();
}

/** O que um registro mudou no estoque, com o saldo depois dele. */
export function mudancasDoLote(banco: Banco, lote: string) {
  return banco
    .select({
      varianteId: movimentos.varianteId, quantidade: movimentos.quantidade, saldo: movimentos.saldo,
      nome: produtos.nome, foto: produtos.foto, tamanho: variantes.tamanho, cor: cores.nome,
    })
    .from(movimentos)
    .innerJoin(variantes, eq(movimentos.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .where(eq(movimentos.lote, lote))
    .orderBy(movimentos.id)
    .all();
}
