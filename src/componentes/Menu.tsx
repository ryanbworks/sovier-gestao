"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icone, type NomeIcone } from "./Icone";
import { Logo } from "./Logo";
import { Selo } from "./Selo";

type Item = { nome: string; curto?: string; icone: NomeIcone; href: string };

const ITENS: Item[] = [
  { nome: "Visão geral", curto: "Início", icone: "casa", href: "/" },
  { nome: "Produtos", icone: "roupa", href: "/produtos" },
  { nome: "Estoque", icone: "cubo", href: "/estoque" },
  { nome: "PDV / Vendas", curto: "Vender", icone: "sacola", href: "/venda" },
  { nome: "Pedidos", icone: "entrega", href: "/pedidos" },
  { nome: "Caixa", icone: "carteira", href: "/caixa" },
  { nome: "Relatórios", icone: "grafico", href: "/relatorios" },
  { nome: "Configurações", icone: "ajustes", href: "/configuracoes" },
];

/** A pílula vai para o item no toque, antes de a tela nova chegar. `aria-current` continua na tela aberta. */
function useAtual() {
  const caminho = usePathname();
  const [indo, setIndo] = useState<string | null>(null);
  const atual = (item: Item) => (item.href === "/" ? caminho === "/" : caminho.startsWith(item.href));
  const marcado = (item: Item) => (indo ? item.href === indo : atual(item));
  return { atual, marcado, setIndo };
}

function Indo({ href, avisar }: { href: string; avisar: (mudar: (antes: string | null) => string | null) => void }) {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    avisar(() => href);
    return () => avisar((antes) => (antes === href ? null : antes));
  }, [pending, href, avisar]);
  return null;
}

const PILULA = "pointer-events-none absolute bg-tinta transition duration-250 ease-sai motion-reduce:transition-none";

export function Menu({ nome, alertas, pedidos }: { nome: string; alertas: number; pedidos: number }) {
  const { atual, marcado, setIndo } = useAtual();
  const onde = ITENS.findIndex(marcado);
  return (
    <nav
      aria-label="Menu principal"
      className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-linha bg-menu px-3 pt-4.5 pb-4 md:flex print:hidden"
    >
      <div className="flex items-end gap-2.25 px-3 pb-4.5">
        <Logo largura={82} />
        <span className="text-[13px] leading-none text-cinza">Gestão</span>
      </div>
      <div className="relative grid auto-rows-fr gap-0.75">
        <span
          aria-hidden="true"
          className={`${PILULA} inset-x-0 top-0 h-[calc((100%-21px)/8)] rounded-full ${onde < 0 ? "opacity-0" : ""}`}
          style={{ transform: `translateY(calc(${Math.max(0, onde)} * (100% + 3px)))` }}
        />
        {ITENS.map((item) => {
          const base = "relative flex min-h-11 items-center gap-3 rounded-full px-3.5 transition-[color] duration-150";
          const ligado = marcado(item);
          return (
            <Link
              key={item.nome}
              href={item.href}
              aria-current={atual(item) ? "page" : undefined}
              className={`${base} ${ligado ? "font-bold text-white" : "font-semibold text-[#45433d] hover:bg-[#e9e8e0]"}`}
            >
              <Indo href={item.href} avisar={setIndo} />
              <Icone nome={item.icone} />
              {item.nome}
              {item.href === "/estoque" && alertas > 0 && (
                <Selo n={alertas} rotulo={alertas === 1 ? "variante no mínimo" : "variantes no mínimo"} className="ml-auto" />
              )}
              {item.href === "/pedidos" && pedidos > 0 && (
                <Selo n={pedidos} rotulo={pedidos === 1 ? "pedido para resolver" : "pedidos para resolver"} className="ml-auto" />
              )}
            </Link>
          );
        })}
      </div>
      <div className="mt-auto flex items-center gap-3 border-t border-linha px-3 pt-4">
        <span aria-hidden="true" className="grid size-9.5 place-items-center rounded-full bg-tinta font-bold text-white">
          {nome[0]}
        </span>
        <div>
          <div className="font-bold">{nome}</div>
          <form action="/sair" method="post">
            <button className="text-sm text-cinza hover:underline">Trocar de pessoa</button>
          </form>
        </div>
      </div>
    </nav>
  );
}

const BARRA = ["Início", "Produtos", "Vender", "Pedidos", "Estoque"];

export function BarraDoCelular() {
  const { atual, marcado, setIndo } = useAtual();
  const itens = BARRA.map((rotulo) => ITENS.find((i) => (i.curto ?? i.nome) === rotulo)!);
  const onde = itens.findIndex(marcado);
  return (
    <nav
      aria-label="Menu"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-linha bg-menu px-2 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:hidden print:hidden"
    >
      <div className="relative grid grid-cols-5 gap-0.5">
        <span
          aria-hidden="true"
          className={`${PILULA} inset-y-0 left-0 w-[calc((100%-8px)/5)] rounded-2xl ${onde < 0 ? "opacity-0" : ""}`}
          style={{ transform: `translateX(calc(${Math.max(0, onde)} * (100% + 2px)))` }}
        />
        {itens.map((item) => {
          const base = "relative grid justify-items-center gap-0.5 rounded-2xl py-1.75 text-[13px] transition-[color] duration-150";
          const ligado = marcado(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={atual(item) ? "page" : undefined}
              className={`${base} ${ligado ? "font-bold text-white" : "font-semibold text-[#45433d]"}`}
            >
              <Indo href={item.href} avisar={setIndo} />
              <Icone nome={item.icone} tamanho={22} />
              {item.curto ?? item.nome}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
