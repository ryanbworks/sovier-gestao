import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Avatar } from "@/componentes/Avatar";
import { Icone } from "@/componentes/Icone";
import { verLoja } from "@/dominio/loja";
import { filtrar, listarProdutos } from "@/dominio/produtos";
import { contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { Editor } from "./Editor";
import { Filtros } from "./Filtros";
import { Lista } from "./Lista";

export const metadata: Metadata = { title: "Produtos" };

const um = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor) ?? "";

export default async function Produtos({ searchParams }: PageProps<"/produtos">) {
  const pessoa = await exigirPessoa();
  const p = await searchParams;
  const filtro = { busca: um(p.q), categoria: um(p.cat), tamanho: um(p.tam), situacao: um(p.sit) };

  const todos = listarProdutos(banco());
  const daVez = filtrar(todos, { situacao: filtro.situacao === "fora" ? "fora" : "" });
  const achados = filtrar(todos, filtro);
  const editando = um(p.editar) ? todos.find((x) => x.id === Number(um(p.editar))) : undefined;

  // Código bipado abre a peça certa direto.
  const bipada = achados.length === 1 && achados[0].variantes.some((v) => v.ean === filtro.busca.trim());
  const aberto = bipada ? achados[0].id : Number(um(p.aberto)) || null;

  const variantes = daVez.reduce((n, x) => n + x.variantes.length, 0);
  const resumo =
    filtro.situacao === "fora"
      ? contar(daVez.length, "produto fora de linha", "produtos fora de linha")
      : `${contar(daVez.length, "produto", "produtos")} · ${contar(variantes, "variante", "variantes")} de tamanho e cor`;

  return (
    <main className="mx-auto flex w-full max-w-310 flex-col md:gap-5.5 md:px-8 md:pt-7.5 md:pb-12">
      <div className="flex items-center justify-between gap-x-6 gap-y-3.5 max-md:px-4 max-md:pt-4 md:items-end">
        <div>
          <h1 className="titulo text-[27px] md:text-[30px]">Produtos</h1>
          <p className="mt-1.5 text-cinza max-md:hidden">{resumo}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/produtos?novo=1" className="botao botao-linha max-md:px-4 md:border-tinta md:bg-tinta md:text-white md:hover:bg-tinta-suave">
            <Icone nome="mais" tamanho={18} />
            Novo produto
          </Link>
          <Avatar nome={pessoa.nome} />
        </div>
      </div>

      <Filtros key={filtro.busca} filtro={filtro} />

      <Lista
        key={`${aberto}`}
        produtos={achados}
        aberto={aberto}
        tamanho={filtro.tamanho}
        vazio={!todos.length}
        conta={achados.length === daVez.length ? "" : `${achados.length} de ${contar(daVez.length, "produto", "produtos")}`}
      />

      {(um(p.novo) || editando) && (
        <Editor key={editando?.id ?? "novo"} minimoPadrao={verLoja(banco()).minimo} produto={editando} volta={um(p.de) === "peca" && editando ? `/produtos/${editando.id}` : "/produtos"} />
      )}
    </main>
  );
}
