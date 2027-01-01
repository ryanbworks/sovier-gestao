import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { caixaAberto } from "@/dominio/caixa";
import { diaEHora } from "@/dominio/data";
import { listarProdutos } from "@/dominio/produtos";
import { exigirPessoa } from "@/servidor/sessao";
import { Vender } from "./Vender";

export const metadata: Metadata = { title: "Venda" };

export default async function Venda({ searchParams }: PageProps<"/venda">) {
  const pessoa = await exigirPessoa();
  const caixa = caixaAberto(banco());

  if (!caixa) {
    return (
      <main className="grid justify-items-center gap-3 px-5 py-20 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-menu">
          <Icone nome="cadeado" />
        </span>
        <h1 className="titulo text-[27px]">O caixa está fechado</h1>
        <p className="max-w-[40ch] text-cinza">Conte o dinheiro da gaveta e abra o caixa. Depois você já volta para a venda.</p>
        <Link href="/caixa?volta=venda" className="botao botao-cheio min-h-12.5">
          Abrir caixa
        </Link>
      </main>
    );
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
      pecas={pecas}
      pedida={pecas.find((p) => p.id === pedida)?.id ?? null}
      resumo={`${pessoa.nome} · caixa aberto desde ${hoje ? hora : `${dia} às ${hora}`}`}
    />
  );
}
