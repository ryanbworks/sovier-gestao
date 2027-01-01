"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { banco } from "@/db/conexao";
import { ErroDaLoja } from "@/dominio/erro";
import { criarProduto, editarProduto, mudarLinha } from "@/dominio/produtos";
import { apagarFoto, guardarFoto } from "@/servidor/fotos";
import { exigirPessoa } from "@/servidor/sessao";

const Dados = z.object({
  id: z.number().int().positive().nullable(),
  nome: z.string().max(200),
  categoria: z.string().max(40),
  custo: z.number(),
  preco: z.number(),
  minimo: z.number(),
  tamanhos: z.array(z.string().max(10)).max(20),
  cores: z.array(z.string().max(60)).max(20),
  iniciais: z
    .array(z.object({ cor: z.string().max(60), tamanho: z.string().max(10), quantidade: z.number() }))
    .max(400),
});

export type DadosDoFormulario = z.infer<typeof Dados>;
export type Resposta = { id: number; erro?: undefined } | { erro: string };

function explicar(erro: unknown): { erro: string } {
  if (erro instanceof ErroDaLoja) return { erro: erro.message };
  console.error(erro);
  return { erro: "Não deu para salvar agora. Tente de novo." };
}

export async function salvarProduto(formulario: FormData): Promise<Resposta> {
  const pessoa = await exigirPessoa();
  let foto: string | null = null;
  try {
    const { id, ...dados } = Dados.parse(JSON.parse(String(formulario.get("dados"))));
    const arquivo = formulario.get("foto");
    if (arquivo instanceof File && arquivo.size) foto = await guardarFoto(Buffer.from(await arquivo.arrayBuffer()));

    let salvo = id;
    if (salvo === null) salvo = criarProduto(banco(), { ...dados, foto }, pessoa.id);
    else editarProduto(banco(), salvo, { ...dados, foto }, pessoa.id);
    revalidatePath("/", "layout");
    return { id: salvo };
  } catch (erro) {
    if (foto) await apagarFoto(foto);
    return explicar(erro);
  }
}

export async function trocarLinha(id: number, fora: boolean): Promise<Resposta> {
  const pessoa = await exigirPessoa();
  try {
    mudarLinha(banco(), z.number().int().parse(id), z.boolean().parse(fora), pessoa.id);
    revalidatePath("/", "layout");
    return { id };
  } catch (erro) {
    return explicar(erro);
  }
}
