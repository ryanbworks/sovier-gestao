import Image from "next/image";
import type { Produto, Situacao } from "@/dominio/produtos";
import { contar } from "@/dominio/texto";
import { Icone } from "./Icone";

export function Foto({ id, nome = "", tamanho, className }: { id: string | null; nome?: string; tamanho: "p" | "m" | "g"; className: string }) {
  return (
    <span className={`relative grid flex-none place-items-center overflow-hidden bg-menu text-cinza ${className}`}>
      {id ? (
        <Image src={`/fotos/${id}/${tamanho}`} alt={nome} fill unoptimized className="object-cover" />
      ) : (
        <Icone nome="roupa" tamanho={24} />
      )}
    </span>
  );
}

const nivel = (quantidade: number, minimo: number) => (quantidade === 0 ? "zero" : quantidade <= minimo ? "baixo" : "bom");

const CORES_DO_NIVEL = {
  zero: "border-vermelho-borda bg-vermelho-fundo [&>span]:font-bold [&>span]:text-vermelho",
  baixo: "border-ambar-borda bg-ambar-fundo [&>span]:font-bold [&>span]:text-ambar",
  bom: "border-linha-forte bg-white [&>span]:text-cinza",
};

export function Tamanhos({ produto, marcado }: { produto: Produto; marcado?: string }) {
  return (
    <span className="flex flex-wrap gap-1.25">
      {produto.tamanhos.map((t) => (
        <span
          key={t.nome}
          className={`inline-flex min-h-7 items-center gap-1.25 rounded-full border px-2.75 text-sm ${CORES_DO_NIVEL[nivel(t.quantidade, produto.minimo)]} ${
            t.nome === marcado ? "ring-[1.5px] ring-tinta ring-inset" : ""
          }`}
        >
          <b>{t.nome}</b>
          <span>{t.quantidade}</span>
        </span>
      ))}
    </span>
  );
}

const SITUACOES: Record<Situacao, { cor: string; ponto: string }> = {
  ok: { cor: "text-[#45433d]", ponto: "bg-verde-ponto" },
  baixo: { cor: "text-ambar", ponto: "bg-ambar-ponto" },
  esgotado: { cor: "text-vermelho", ponto: "bg-vermelho-ponto" },
  fora: { cor: "text-[#45433d]", ponto: "bg-[#7d7a72]" },
};

export function SituacaoDaPeca({ produto }: { produto: Produto }) {
  const { cor, ponto } = SITUACOES[produto.situacao];
  const texto = {
    ok: "Em estoque",
    baixo: "Estoque baixo",
    esgotado: contar(produto.esgotados, "tamanho esgotado", "tamanhos esgotados"),
    fora: "Fora de linha",
  }[produto.situacao];
  return (
    <span className={`flex items-center gap-2 font-semibold ${cor}`}>
      <span aria-hidden="true" className={`size-1.75 flex-none rounded-full ${ponto}`} />
      {texto}
    </span>
  );
}

export function corDaQuantidade(quantidade: number, minimo: number) {
  return { zero: "text-vermelho", baixo: "text-ambar", bom: "" }[nivel(quantidade, minimo)];
}
