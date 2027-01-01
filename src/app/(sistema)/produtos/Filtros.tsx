"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LerComCamera } from "@/componentes/Camera";
import { Icone } from "@/componentes/Icone";
import { CATEGORIAS } from "@/dominio/catalogo";

type Filtro = { busca: string; categoria: string; tamanho: string; situacao: string };

const SITUACOES = [
  ["", "Todo o estoque"],
  ["ok", "Em estoque"],
  ["baixo", "Estoque baixo"],
  ["esgotado", "Com tamanho esgotado"],
  ["fora", "Fora de linha"],
];
const TAMANHOS = ["P", "M", "G", "GG"];

function endereco(f: Filtro) {
  const partes = { q: f.busca.trim(), cat: f.categoria, tam: f.tamanho, sit: f.situacao };
  const busca = new URLSearchParams(Object.entries(partes).filter(([, valor]) => valor)).toString();
  return busca ? `/produtos?${busca}` : "/produtos";
}

export function Filtros({ filtro }: { filtro: Filtro }) {
  const router = useRouter();
  const [texto, setTexto] = useState(filtro.busca);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const com = (mudanca: Partial<Filtro>) => endereco({ ...filtro, busca: texto, ...mudanca });

  useEffect(() => () => clearTimeout(espera.current), []);

  function buscar(valor: string, demora: number) {
    setTexto(valor);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => router.replace(endereco({ ...filtro, busca: valor }), { scroll: false }), demora);
  }

  const chip = (nome: string, href: string, ligado: boolean) => (
    <Link key={nome} href={href} scroll={false} aria-current={ligado ? "true" : undefined} className="chip">
      {nome}
    </Link>
  );

  return (
    <div className="grid gap-3 max-md:sticky max-md:top-0 max-md:z-10 max-md:border-b max-md:border-linha max-md:bg-white max-md:px-4 max-md:py-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3">
        <form
          role="search"
          className="relative min-w-0 max-md:w-full md:max-w-90 md:flex-[1_1_260px]"
          onSubmit={(e) => {
            e.preventDefault();
            buscar(texto, 0);
          }}
        >
          <span className="pointer-events-none absolute top-3.5 left-3.75 text-cinza md:top-3">
            <Icone nome="busca" />
          </span>
          <input
            type="search"
            aria-label="Filtrar produtos"
            placeholder="Nome, cor ou código"
            value={texto}
            onChange={(e) => buscar(e.target.value, 250)}
            className="campo pl-11 max-md:pr-13"
          />
          <LerComCamera className="absolute top-0.5 right-0.5 size-11 md:hidden" aoLer={(codigo) => (buscar(codigo, 0), "")} />
        </form>
        <select
          aria-label="Situação do estoque"
          value={filtro.situacao}
          onChange={(e) => router.replace(com({ situacao: e.target.value }), { scroll: false })}
          className="campo max-md:hidden md:w-57.5"
        >
          {SITUACOES.map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
        <div role="group" aria-label="Tem no tamanho" className="flex items-center gap-1.5">
          <span className="text-sm text-cinza">
            Tem no<span className="max-md:hidden"> tamanho</span>
          </span>
          {chip("Todos", com({ tamanho: "" }), !filtro.tamanho)}
          {TAMANHOS.map((t) => chip(t, com({ tamanho: t }), filtro.tamanho === t))}
        </div>
      </div>
      <div role="group" aria-label="Categoria" className="flex flex-wrap gap-1.5 max-md:hidden">
        {chip("Todas", com({ categoria: "" }), !filtro.categoria)}
        {CATEGORIAS.map((c) => chip(c, com({ categoria: c }), filtro.categoria === c))}
      </div>
    </div>
  );
}
