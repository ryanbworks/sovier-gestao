"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Icone } from "@/componentes/Icone";
import { corDaQuantidade, Foto, SituacaoDaPeca, Tamanhos } from "@/componentes/Peca";
import { reais } from "@/dominio/dinheiro";
import type { Produto } from "@/dominio/produtos";
import { contar } from "@/dominio/texto";
import { useTrocarLinha } from "./useTrocarLinha";

type Props = { produtos: Produto[]; aberto: number | null; tamanho: string; vazio: boolean; conta: string };

const margem = (p: Produto) =>
  p.custo ? `${((1 - p.custo / p.preco) * 100).toFixed(1).replace(".", ",")}%` : "sem custo";

const TH = "border-b border-linha-forte px-3 py-2.5 text-left text-sm font-semibold whitespace-nowrap text-cinza";
const TD = "border-b border-linha px-3 py-3 align-middle";

export function Lista({ produtos, aberto: inicial, tamanho, vazio, conta }: Props) {
  const [aberto, setAberto] = useState(inicial);

  if (!produtos.length) {
    return (
      <div className="grid justify-items-center gap-3 px-5 py-14 text-center">
        <h2 className="text-[17px] font-bold">{vazio ? "Nenhuma peça cadastrada" : "Nenhuma peça encontrada"}</h2>
        <p className="text-cinza">
          {vazio ? "Comece pela arara que mais vende." : "Confira o nome ou tire os filtros."}
        </p>
        <Link href={vazio ? "/produtos?novo=1" : "/produtos"} className="botao botao-linha">
          {vazio ? "Cadastrar a primeira" : "Limpar filtros"}
        </Link>
      </div>
    );
  }

  return (
    <>
      {conta && <p className="text-sm text-cinza max-md:px-4 max-md:pt-3">{conta}</p>}

      <ul className="md:hidden">
        {produtos.map((p) => (
          <li key={p.id} className="border-b border-linha">
            <Link href={`/produtos/${p.id}`} className="flex items-center gap-3.5 px-4 py-2.75 active:bg-menu">
              <Foto id={p.foto} tamanho="p" className="h-19.5 w-15.5" />
              <span className="grid min-w-0 flex-1 gap-2">
                <span className="flex justify-between gap-2.5">
                  <b className="leading-tight">{p.nome}</b>
                  <span className="font-semibold whitespace-nowrap">{reais(p.preco)}</span>
                </span>
                <Tamanhos produto={p} marcado={tamanho} />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <th scope="col" className={TH}>
                <span className="pl-9">Produto</span>
              </th>
              <th scope="col" className={TH}>Tamanhos e estoque</th>
              <th scope="col" className={`${TH} text-right`}>Custo</th>
              <th scope="col" className={`${TH} text-right`}>Venda</th>
              <th scope="col" className={`${TH} text-right max-xl:hidden`}>Margem</th>
              <th scope="col" className={`${TH} text-right`}>Disponível</th>
              <th scope="col" className={TH}>Situação</th>
            </tr>
          </thead>
          <tbody>
            {produtos.map((p) => {
              const este = aberto === p.id;
              return (
                <Fragment key={p.id}>
                  <tr onClick={() => setAberto(este ? null : p.id)} className="cursor-pointer hover:bg-painel">
                    <td className={TD}>
                      <div className="flex items-center gap-3.5">
                        <button
                          type="button"
                          aria-expanded={este}
                          aria-label={`${este ? "Fechar" : "Abrir"} ${p.nome}`}
                          className="-mx-3 grid size-11 flex-none place-items-center rounded-full"
                        >
                          <span className={`transition-transform duration-200 ease-sai motion-reduce:transition-none ${este ? "rotate-180" : ""}`}>
                            <Icone nome="abaixo" tamanho={18} />
                          </span>
                        </button>
                        <Foto id={p.foto} tamanho="p" className="h-14.5 w-11.5" />
                        <div>
                          <div className="font-bold">{p.nome}</div>
                          <div className="text-sm text-cinza">
                            {p.categoria} · {p.cores.length > 1 ? `${p.cores.length} cores` : p.cores[0]?.nome}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={TD}>
                      <Tamanhos produto={p} marcado={tamanho} />
                    </td>
                    <td className={`${TD} text-right whitespace-nowrap text-cinza`}>{reais(p.custo)}</td>
                    <td className={`${TD} text-right font-bold whitespace-nowrap`}>{reais(p.preco)}</td>
                    <td className={`${TD} text-right whitespace-nowrap text-cinza max-xl:hidden`}>{margem(p)}</td>
                    <td className={`${TD} text-right font-bold`}>{p.total}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      <SituacaoDaPeca produto={p} />
                    </td>
                  </tr>
                  {este && (
                    <tr>
                      <td colSpan={7} className="border-b border-linha bg-painel px-12 py-4">
                        <div className="surge">
                          <Detalhe produto={p} />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Detalhe({ produto: p }: { produto: Produto }) {
  const { trocar, trocando } = useTrocarLinha();
  return (
    <div className="flex gap-6">
      <Foto id={p.foto} nome={p.nome} tamanho="m" className="h-41.25 w-33" />
      <div className="min-w-0 flex-1">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <th scope="col" className={`${TH} pl-0`}>Variante</th>
              <th scope="col" className={TH}>Código</th>
              <th scope="col" className={TH}>Código de barras</th>
              <th scope="col" className={`${TH} text-right`}>Quantidade</th>
            </tr>
          </thead>
          <tbody>
            {p.variantes.map((v) => (
              <tr key={v.id}>
                <td className="border-b border-linha py-2.25 font-bold">
                  <span className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="size-4 rounded-full border border-borda" style={{ background: v.hex }} />
                    {v.tamanho} · {v.cor}
                  </span>
                </td>
                <td className="border-b border-linha px-3 py-2.25 text-cinza">{v.sku}</td>
                <td className="border-b border-linha px-3 py-2.25 text-cinza">{v.ean}</td>
                <td className={`border-b border-linha px-3 py-2.25 text-right font-bold ${corDaQuantidade(v.quantidade, p.minimo)}`}>
                  {v.quantidade}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {p.fora ? (
            <button type="button" disabled={trocando} onClick={() => trocar(p, false)} className="botao botao-cheio">
              Voltar para a loja
            </button>
          ) : (
            <>
              <Link href={`/venda?peca=${p.id}`} className="botao botao-cheio">
                Vender
              </Link>
              <Link href={`/estoque?peca=${p.id}`} className="botao botao-linha">
                <Icone nome="entra" tamanho={18} />
                Dar entrada
              </Link>
              <Link href={`/estoque/etiquetas?peca=${p.id}`} className="botao botao-linha">
                <Icone nome="etiqueta" tamanho={18} />
                Imprimir etiquetas
              </Link>
              <Link href={`/produtos?editar=${p.id}`} className="botao botao-linha">
                <Icone nome="lapis" tamanho={18} />
                Editar
              </Link>
            </>
          )}
          <span className="ml-auto text-sm text-cinza">{contar(p.total, "peça", "peças")} na loja</span>
        </div>
      </div>
    </div>
  );
}
