"use server";

import * as z from "zod";
import { banco } from "@/db/conexao";
import { salvarVendasDeFora } from "@/dominio/mei";
import { tentar } from "@/servidor/acao";

const Fora = z.object({ mes: z.string().max(7), valor: z.number() });

export async function salvarFora(dados: z.infer<typeof Fora>) {
  return tentar((quem) => {
    const d = Fora.parse(dados);
    salvarVendasDeFora(banco(), d.mes, d.valor, quem.id);
    return {};
  });
}
