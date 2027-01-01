import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { Foto } from "@/componentes/Peca";
import { diaEHora } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { listarProdutos, ultimosMovimentos } from "@/dominio/produtos";
import { contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { Grade } from "./Grade";

export const metadata: Metadata = { title: "Peça" };

export default async function PaginaDaPeca({ params }: PageProps<"/produtos/[id]">) {
  await exigirPessoa();
  const id = Number((await params).id);
  const produto = Number.isInteger(id) ? listarProdutos(banco(), id)[0] : undefined;
  if (!produto) notFound();
  const movimentos = ultimosMovimentos(banco(), id);

  return (
    <main className="mx-auto w-full max-w-180">
      <header className="flex items-center justify-between border-b border-linha px-2.5 py-2">
        <Link href="/produtos" className="botao botao-limpo gap-2 pr-3.5 pl-2">
          <Icone nome="voltar" />
          Produtos
        </Link>
        <Link href={`/produtos?editar=${id}&de=peca`} className="botao botao-limpo gap-2 px-3">
          <Icone nome="lapis" tamanho={19} />
          Editar
        </Link>
      </header>
      <div className="grid gap-4.5 p-4">
        <div className="flex items-end gap-4">
          <Foto id={produto.foto} nome={produto.nome} tamanho="m" className="h-45 w-36" />
          <div>
            <h1 className="titulo text-[25px]">{produto.nome}</h1>
            <p className="mt-2.5 text-[19px] font-bold">{reais(produto.preco)}</p>
            <p className="mt-0.5 text-cinza">
              {contar(produto.total, "peça", "peças")} na loja
              {produto.cores.length > 1 && `, em ${produto.cores.length} cores`}
            </p>
            {produto.fora && <p className="mt-0.5 font-semibold">Fora de linha</p>}
          </div>
        </div>
        <Grade produto={produto} />
        {!produto.fora && (
          <div className="flex flex-wrap gap-2">
            <Link href={`/venda?peca=${id}`} className="botao botao-cheio min-h-13 w-full">
              Vender
            </Link>
            <Link href={`/estoque?peca=${id}`} className="botao botao-linha min-h-12 flex-1">
              <Icone nome="entra" tamanho={18} />
              Dar entrada
            </Link>
            <Link href={`/estoque/etiquetas?peca=${id}`} className="botao botao-linha min-h-12 flex-1">
              <Icone nome="etiqueta" tamanho={18} />
              Etiquetas
            </Link>
          </div>
        )}
        <section>
          <h2 className="text-[17px] font-bold">Últimas movimentações</h2>
          {!movimentos.length && <p className="pt-2 text-cinza">Nenhuma peça entrou ou saiu ainda.</p>}
          {movimentos.map((m) => (
            <div key={m.id} className="flex justify-between gap-3 border-b border-linha py-2.5">
              <div>
                <b>
                  {m.motivo}, {m.cor} {m.tamanho}
                </b>
                <div className="text-sm text-cinza">
                  {m.pessoa}, {diaEHora(m.criadoEm).dia} às {diaEHora(m.criadoEm).hora}
                </div>
              </div>
              <b>{m.quantidade > 0 ? `+${m.quantidade}` : `−${-m.quantidade}`}</b>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
