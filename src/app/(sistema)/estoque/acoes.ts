"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { banco } from "@/db/conexao";
import { ErroDaLoja } from "@/dominio/erro";
import { desfazer, registrar } from "@/dominio/estoque";
import { exigirPessoa } from "@/servidor/sessao";

const Lote = z.string().max(40);
const Dados = z.object({
  lote: Lote,
  tipo: z.enum(["entrada", "saida", "ajuste"]),
  motivo: z.string().max(60),
  itens: z.array(z.object({ varianteId: z.number().int(), quantidade: z.number(), visto: z.number() })).max(400),
});

export type Resposta = { pecas: number; erro?: undefined } | { erro: string };

function tentar(fazer: () => number): Resposta {
  try {
    const pecas = fazer();
    revalidatePath("/", "layout");
    return { pecas };
  } catch (erro) {
    if (erro instanceof ErroDaLoja) return { erro: erro.message };
    console.error(erro);
    return { erro: "Não deu para registrar agora. Tente de novo." };
  }
}

export async function registrarMovimento(dados: z.infer<typeof Dados>): Promise<Resposta> {
  const pessoa = await exigirPessoa();
  return tentar(() => registrar(banco(), Dados.parse(dados), pessoa.id));
}

export async function desfazerMovimento(lote: string): Promise<Resposta> {
  const pessoa = await exigirPessoa();
  return tentar(() => {
    desfazer(banco(), Lote.parse(lote), pessoa.id);
    return 0;
  });
}
