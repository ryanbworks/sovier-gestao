"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { desfazer, registrar } from "@/dominio/estoque";
import { tentar } from "@/servidor/acao";

const Lote = z.string().max(40);
const Dados = z.object({
  lote: Lote,
  tipo: z.enum(["entrada", "saida", "ajuste"]),
  motivo: z.string().max(60),
  itens: z.array(z.object({ varianteId: z.number().int(), quantidade: z.number(), visto: z.number() })).max(400),
});

export async function registrarMovimento(dados: z.infer<typeof Dados>) {
  return tentar((quem) => ({ pecas: registrar(banco(), Dados.parse(dados), quem.id) }));
}

export async function desfazerMovimento(lote: string) {
  return tentar((quem) => {
    desfazer(banco(), Lote.parse(lote), quem.id);
    return {};
  });
}
