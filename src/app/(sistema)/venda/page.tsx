import type { Metadata } from "next";
import { banco } from "@/db/conexao";
import { caixaAberto } from "@/dominio/caixa";
import { diaEHora } from "@/dominio/data";
import { listarProdutos } from "@/dominio/produtos";
import { exigirPessoa } from "@/servidor/sessao";
import { CaixaFechado } from "./CaixaFechado";
import { Vender } from "./Vender";

export const metadata: Metadata = { title: "Venda" };

export default async function Venda({ searchParams }: PageProps<"/venda">) {
  const pessoa = await exigirPessoa();
  const caixa = caixaAberto(banco());

  if (!caixa) {
    return <CaixaFechado volta="venda" />;
  }

  const pecas = listarProdutos(banco())
    .filter((p) => !p.fora)
    .map(({ id, nome, categoria, preco, foto, cores, total, variantes }) => ({ id, nome, categoria, preco, foto, cores, total, variantes }))
    // O que esgotou vai para o fim, para não atrapalhar a escolha.
    .toSorted((a, b) => Number(!a.total) - Number(!b.total));
  const { dia, hora } = diaEHora(caixa.abertoEm);
  const hoje = dia === diaEHora(new Date()).dia;
  const pedida = Number((await searchParams).peca);

  return (
    <Vender
      pessoa={pessoa.id}
      pecas={pecas}
      pedida={pecas.find((p) => p.id === pedida)?.id ?? null}
      resumo={`${pessoa.nome} · caixa aberto desde ${hoje ? hora : `${dia} às ${hora}`}`}
    />
  );
}
