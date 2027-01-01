import { and, eq, gte, sql } from "drizzle-orm";
import type { Transacao } from "@/db/conexao";
import { movimentos, variantes } from "@/db/schema";
import { ErroDaLoja } from "./erro";

type Movimento = {
  varianteId: number;
  tipo: "entrada" | "saida" | "ajuste";
  /** Positivo entra, negativo sai. */
  quantidade: number;
  motivo: string;
  pessoaId: string;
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
