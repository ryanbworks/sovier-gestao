"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { avancar, voltarPasso } from "@/dominio/pedidos";
import { cancelarPedido, desfazerTroca } from "@/dominio/trocas";
import { tentar } from "@/servidor/acao";

const Id = z.number().int().positive();
const Passo = z.enum(["separado", "enviado", "entregue"]);
const Avanco = z.object({ vendaId: Id, passo: Passo, rastreio: z.string().max(40) });

export async function avancarPedido(dados: z.infer<typeof Avanco>) {
  return tentar((quem) => ({ feito: avancar(banco(), Avanco.parse(dados), quem.id) }));
}
export async function voltarPedido(vendaId: number, passo: z.infer<typeof Passo>) {
  return tentar(() => {
    voltarPasso(banco(), Id.parse(vendaId), Passo.parse(passo));
    return {};
  });
}
export async function cancelar(vendaId: number) {
  return tentar((quem) => cancelarPedido(banco(), Id.parse(vendaId), quem.id));
}
export async function desfazerCancelamento(trocaId: number) {
  return tentar((quem) => {
    desfazerTroca(banco(), Id.parse(trocaId), quem.id);
    return {};
  });
}
