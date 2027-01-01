"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { abrirCaixa, fecharCaixa, lancar } from "@/dominio/caixa";
import { tentar } from "@/servidor/acao";

const Lancamento = z.object({
  lote: z.string().max(40),
  tipo: z.enum(["suprimento", "sangria", "despesa"]),
  valor: z.number(),
  descricao: z.string().max(200),
});
const Fechamento = z.object({
  caixaId: z.number().int(),
  contado: z.number(),
  visto: z.number(),
  observacao: z.string().max(400),
});

export async function abrir(inicial: number) {
  return tentar((quem) => {
    abrirCaixa(banco(), z.number().parse(inicial), quem.id);
    return {};
  });
}
export async function registrarLancamento(dados: z.infer<typeof Lancamento>) {
  return tentar((quem) => {
    lancar(banco(), Lancamento.parse(dados), quem.id);
    return {};
  });
}
export async function fechar(dados: z.infer<typeof Fechamento>) {
  return tentar((quem) => ({ diferenca: fecharCaixa(banco(), Fechamento.parse(dados), quem.id) }));
}
