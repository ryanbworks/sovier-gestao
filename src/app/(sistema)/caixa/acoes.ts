"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { banco } from "@/db/conexao";
import { abrirCaixa, fecharCaixa, lancar } from "@/dominio/caixa";
import { ErroDaLoja } from "@/dominio/erro";
import { exigirPessoa } from "@/servidor/sessao";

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

export type Resposta = { erro?: string };

async function tentar(fazer: (pessoaId: string) => void): Promise<Resposta> {
  const pessoa = await exigirPessoa();
  try {
    fazer(pessoa.id);
    revalidatePath("/", "layout");
    return {};
  } catch (erro) {
    if (erro instanceof ErroDaLoja) return { erro: erro.message };
    console.error(erro);
    return { erro: "Não deu para registrar agora. Tente de novo." };
  }
}

export async function abrir(inicial: number) {
  return tentar((quem) => abrirCaixa(banco(), z.number().parse(inicial), quem));
}
export async function registrarLancamento(dados: z.infer<typeof Lancamento>) {
  return tentar((quem) => lancar(banco(), Lancamento.parse(dados), quem));
}
export async function fechar(dados: z.infer<typeof Fechamento>) {
  return tentar((quem) => void fecharCaixa(banco(), Fechamento.parse(dados), quem));
}
