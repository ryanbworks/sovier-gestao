"use client";

import { useEffect, useRef, useState } from "react";
import { Foto } from "@/componentes/Peca";
import type { Produto } from "@/dominio/produtos";
import { reais } from "@/dominio/dinheiro";

export type PecaDaVenda = Pick<Produto, "id" | "nome" | "categoria" | "preco" | "foto" | "cores" | "total" | "variantes">;

/** Com muitas peças, o resto aparece pela busca ou pela categoria. */
const LIMITE = 60;

type Props = { pecas: PecaDaVenda[]; busca: string; limpar: () => void; pedida: number | null; por: (varianteId: number) => void };

export function Escolha({ pecas, busca, limpar, pedida, por }: Props) {
  const [categoria, setCategoria] = useState("");
  const [aberta, setAberta] = useState(pedida);
  const grade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (aberta === null) return;
    const fora = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(`[data-peca="${aberta}"]`)) setAberta(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      grade.current?.querySelector<HTMLElement>(`[data-peca="${aberta}"] button`)?.focus();
      setAberta(null);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberta]);

  const categorias = [...new Set(pecas.map((p) => p.categoria))];
  const ativa = categorias.includes(categoria) ? categoria : "";
  const lista = pecas.filter((p) => !ativa || p.categoria === ativa);

  return (
    <section aria-label="Escolha rápida" className="grid gap-3 max-md:px-4 max-md:pb-4 md:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
        <h2 className="text-[17px] font-bold">
          {busca ? "Resultado da busca" : <><span className="max-md:hidden">Escolha rápida</span><span className="md:hidden">Toque na foto para adicionar</span></>}
        </h2>
        {busca ? (
          <button type="button" onClick={limpar} className="chip">
            Ver todas
          </button>
        ) : (
          <div role="group" aria-label="Categoria" className="flex flex-wrap gap-1.5 max-md:hidden">
            {["", ...categorias].map((c) => (
              <button key={c} type="button" aria-pressed={c === ativa} onClick={() => setCategoria(c)} className="chip">
                {c || "Todas"}
              </button>
            ))}
          </div>
        )}
      </div>
      {!lista.length && <p className="text-cinza">Nenhuma peça com esse nome ou código.</p>}
      <div ref={grade} className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 md:grid-cols-[repeat(auto-fill,minmax(132px,1fr))]">
        {lista.slice(0, LIMITE).map((p) => (
          <Peca
            key={p.id}
            peca={p}
            aberta={aberta === p.id}
            abrir={() => {
              // Peça de um tamanho só entra direto.
              if (p.variantes.length === 1) por(p.variantes[0].id);
              else setAberta(aberta === p.id ? null : p.id);
            }}
            por={(id) => {
              por(id);
              setAberta(null);
            }}
          />
        ))}
      </div>
      {lista.length > LIMITE && <p className="text-cinza">Mostrando {LIMITE} de {lista.length}. Busque pelo nome para achar as outras.</p>}
    </section>
  );
}

function Peca({ peca: p, aberta, abrir, por }: { peca: PecaDaVenda; aberta: boolean; abrir: () => void; por: (id: number) => void }) {
  const [cor, setCor] = useState(() => (p.variantes.find((v) => v.quantidade) ?? p.variantes[0])?.cor);
  const varias = p.cores.length > 1;
  return (
    <div data-peca={p.id} className="relative min-w-0">
      <button type="button" disabled={!p.total} aria-expanded={aberta} aria-label={`Vender ${p.nome}`} onClick={abrir} className="block w-full text-left disabled:opacity-55">
        <Foto id={p.foto} tamanho="m" className="aspect-4/5 w-full" />
        <span className="mt-1.75 block text-sm leading-tight font-bold">{p.nome}</span>
        <span className="block text-sm text-cinza">{p.total ? reais(p.preco) : "Esgotado"}</span>
      </button>
      {aberta && (
        <div role="group" aria-label={`Tamanhos de ${p.nome}`} className="brota absolute inset-x-1.5 top-1.5 z-5 rounded-[14px] bg-white p-2.5 shadow-[0_10px_26px_rgb(19_18_16/0.22)]">
          <div className="mb-1.75 text-sm font-semibold">{varias ? cor : "Tamanho"}</div>
          {varias && (
            <div role="group" aria-label="Cor" className="flex flex-wrap gap-1 pb-2">
              {p.cores.map((c) => (
                <button key={c.nome} type="button" aria-label={c.nome} aria-pressed={c.nome === cor} onClick={() => setCor(c.nome)} className="grid size-9.5 place-items-center rounded-full">
                  <span
                    className={`size-7 rounded-full border border-borda ${c.nome === cor ? "ring-2 ring-tinta ring-offset-2" : ""}`}
                    style={{ background: c.hex }}
                  />
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            {p.variantes
              .filter((v) => v.cor === cor)
              .map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={!v.quantidade}
                  aria-label={`${v.tamanho}, ${v.quantidade} em estoque`}
                  onClick={() => por(v.id)}
                  className="min-h-11 rounded-full border border-borda bg-white hover:border-tinta disabled:border-linha disabled:opacity-45"
                >
                  <b>{v.tamanho}</b> <span className="text-cinza">{v.quantidade}</span>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
