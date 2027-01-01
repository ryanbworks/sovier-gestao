"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { diaEHora } from "@/dominio/data";
import { desfazerVenda, vender, verVenda, type Venda } from "@/dominio/vendas";
import { tentar } from "@/servidor/acao";

const Pedido = z.object({
  lote: z.string().max(40),
  itens: z.array(z.object({ varianteId: z.number().int(), quantidade: z.number() })).max(200),
  cliente: z.string().max(200),
  entrega: z.enum(["loja", "entrega", "correios"]),
  endereco: z.string().max(400),
  desconto: z.number(),
  frete: z.number(),
  pagamentos: z.array(z.object({ forma: z.enum(["pix", "dinheiro", "credito", "debito"]), recebido: z.number() })).max(4),
  total: z.number(),
});

export type VendaFeita = Venda & { hora: string };

export async function concluirVenda(pedido: z.infer<typeof Pedido>) {
  return tentar((quem) => {
    const venda = verVenda(banco(), vender(banco(), Pedido.parse(pedido), quem.id))!;
    return { venda: { ...venda, hora: diaEHora(venda.criadoEm).hora } satisfies VendaFeita };
  });
}

export async function desfazer(id: number) {
  return tentar((quem) => {
    desfazerVenda(banco(), z.number().int().parse(id), quem.id);
    return {};
  });
}
