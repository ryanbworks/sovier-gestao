import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { pecasDoLote } from "@/dominio/estoque";
import { verLoja } from "@/dominio/loja";
import { listarProdutos } from "@/dominio/produtos";
import { exigirPessoa } from "@/servidor/sessao";
import { Etiquetas } from "./Etiquetas";

export const metadata: Metadata = { title: "Etiquetas" };

/** De uma entrada (`lote`), uma por peça que chegou. De uma peça (`peca`), uma por peça na loja. */
export default async function PaginaDeEtiquetas({ searchParams }: PageProps<"/estoque/etiquetas">) {
  await exigirPessoa();
  const p = await searchParams;
  const lote = typeof p.lote === "string" ? pecasDoLote(banco(), p.lote) : null;
  const peca = Number(p.peca);
  const ids = lote ? [...new Set(lote.map((l) => l.produtoId))] : Number.isInteger(peca) ? [peca] : [];
  const itens = ids
    .flatMap((id) => listarProdutos(banco(), id))
    .flatMap((x) =>
      x.variantes.map((v) => ({
        id: v.id,
        nome: x.nome,
        tamanho: v.tamanho,
        cor: v.cor,
        preco: x.preco,
        ean: v.ean,
        quantidade: lote ? lote.filter((l) => l.varianteId === v.id).reduce((n, l) => n + l.quantidade, 0) : v.quantidade,
      })),
    );

  const { instagram, whatsapp } = verLoja(banco());

  return (
    <main className="mx-auto w-full max-w-310 max-md:px-4 max-md:pt-2 max-md:pb-6 md:px-8 md:pt-5 md:pb-12 print:max-w-none print:p-0">
      <Link href="/estoque" className="botao botao-limpo -ml-3 gap-2 pr-3.5 pl-2 print:hidden">
        <Icone nome="voltar" />
        Estoque
      </Link>
      {itens.length ? (
        <Etiquetas itens={itens} contato={{ instagram, whatsapp }} />
      ) : (
        <div className="grid justify-items-center gap-3 py-14 text-center">
          <h1 className="text-[17px] font-bold">Não achei essas peças</h1>
          <p className="text-cinza">Abra a peça em Produtos e toque em Imprimir etiquetas.</p>
          <Link href="/produtos" className="botao botao-linha">
            Ver produtos
          </Link>
        </div>
      )}
    </main>
  );
}
