"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { banco } from "@/db/conexao";
import { diaEHora } from "@/dominio/data";
import { ErroDaLoja } from "@/dominio/erro";
import { desfazerVenda, vender, verVenda, type Venda } from "@/dominio/vendas";
import { exigirPessoa } from "@/servidor/sessao";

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

async function tentar<T extends object>(fazer: (pessoaId: string) => T): Promise<(T & { erro?: undefined }) | { erro: string }> {
  const pessoa = await exigirPessoa();
  try {
    const feito = fazer(pessoa.id);
    revalidatePath("/", "layout");
    return feito;
  } catch (erro) {
    if (erro instanceof ErroDaLoja) return { erro: erro.message };
    console.error(erro);
    return { erro: "Não deu para registrar agora. Tente de novo." };
  }
}

export async function concluirVenda(pedido: z.infer<typeof Pedido>) {
  return tentar((quem) => {
    const venda = verVenda(banco(), vender(banco(), Pedido.parse(pedido), quem))!;
    return { venda: { ...venda, hora: diaEHora(venda.criadoEm).hora } satisfies VendaFeita };
  });
}

export async function desfazer(id: number) {
  return tentar((quem) => {
    desfazerVenda(banco(), z.number().int().parse(id), quem);
    return {};
  });
}
