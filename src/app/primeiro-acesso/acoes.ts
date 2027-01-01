"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { ErroDaLoja } from "@/dominio/erro";
import { criarAcesso, criarPrimeira, semNinguem } from "@/servidor/pessoas";

const Dados = z.object({ convite: z.string().max(100), nome: z.string().max(200), email: z.string().max(200), senha: z.string().max(200), pin: z.string().max(10) });

/** A única ação sem login: quem prova quem é a pessoa é o link. */
export async function criarMeuAcesso(dados: z.infer<typeof Dados>): Promise<{ email: string; erro?: undefined } | { erro: string }> {
  try {
    const { convite, ...d } = Dados.parse(dados);
    const criar = semNinguem(banco()) ? criarPrimeira : criarAcesso;
    return { email: await criar(banco(), convite, d, process.env.BETTER_AUTH_SECRET!) };
  } catch (erro) {
    if (erro instanceof ErroDaLoja) return { erro: erro.message };
    // Sem os dados: a senha não pode ir parar no registro do servidor.
    console.error("Primeiro acesso falhou", erro instanceof Error ? erro.name : "");
    return { erro: "Não deu para criar o acesso agora. Tente de novo." };
  }
}
