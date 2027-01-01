"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { desfazerTroca, trocar } from "@/dominio/trocas";
import { tentar } from "@/servidor/acao";

const Item = z.object({ varianteId: z.number().int(), quantidade: z.number() });
const Troca = z.object({
  lote: z.string().max(40),
  vendaId: z.number().int(),
  volta: z.array(Item.extend({ origem: z.number().int().nullable() })).max(200),
  leva: z.array(Item).max(200),
  defeito: z.boolean(),
  forma: z.enum(["pix", "dinheiro", "credito", "debito"]).nullable(),
  diferenca: z.number(),
});

export async function concluirTroca(dados: z.infer<typeof Troca>) {
  return tentar((quem) => ({ id: trocar(banco(), Troca.parse(dados), quem.id) }), { atualizar: false });
}

export async function desfazer(id: number) {
  return tentar((quem) => {
    desfazerTroca(banco(), z.number().int().parse(id), quem.id);
    return {};
  });
}
