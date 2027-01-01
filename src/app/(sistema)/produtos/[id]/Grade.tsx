"use client";

import { useState } from "react";
import { corDaQuantidade } from "@/componentes/Peca";
import type { Produto } from "@/dominio/produtos";

export function Grade({ produto }: { produto: Produto }) {
  const [cor, setCor] = useState(produto.cores[0]?.nome);
  return (
    <>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Cor</h2>
        <div className="flex flex-wrap gap-1.5">
          {produto.cores.map((c) => (
            <button key={c.nome} type="button" aria-pressed={c.nome === cor} onClick={() => setCor(c.nome)} className="chip min-h-12 flex-1 gap-2 font-bold">
              <span aria-hidden="true" className="size-4.5 flex-none rounded-full border border-borda" style={{ background: c.hex }} />
              {c.nome}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Quantas tem</h2>
        <dl className="grid grid-cols-3 gap-1.5">
          {produto.variantes
            .filter((v) => v.cor === cor)
            .map((v) => (
              <div key={v.id} className="grid min-h-20.5 place-content-center rounded-[18px] border border-borda text-center">
                <dt className="font-semibold">{v.tamanho}</dt>
                <dd className={`text-[28px] leading-tight font-bold ${corDaQuantidade(v.quantidade, produto.minimo)}`}>{v.quantidade}</dd>
              </div>
            ))}
        </dl>
      </div>
    </>
  );
}
