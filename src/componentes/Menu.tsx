"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

function useAtual() {
  const caminho = usePathname();
  return (item: Item) => (item.href === "/" ? caminho === "/" : caminho.startsWith(item.href));
}

export function Menu({ nome, alertas, pedidos }: { nome: string; alertas: number; pedidos: number }) {
  const atual = useAtual();
  return (
    <nav
      aria-label="Menu principal"
      className="sticky top-0 hidden h-dvh flex-col gap-0.75 overflow-y-auto border-r border-linha bg-menu px-3 pt-4.5 pb-4 md:flex print:hidden"
    >
      <div className="flex items-end gap-2.25 px-3 pb-4.5">
        <Logo largura={82} />
        <span className="text-[13px] leading-none text-cinza">Gestão</span>
      </div>
      {ITENS.map((item) => {
        const base = "flex min-h-11 items-center gap-3 rounded-full px-3.5";
        const ligado = atual(item);
        return (
          <Link
            key={item.nome}
            href={item.href}
            aria-current={ligado ? "page" : undefined}
            className={`${base} ${ligado ? "bg-tinta font-bold text-white" : "font-semibold text-[#45433d] hover:bg-[#e9e8e0]"}`}
          >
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

export function BarraDoCelular() {
  const atual = useAtual();
  return (
    <nav
      aria-label="Menu"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-0.5 border-t border-linha bg-menu px-2 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:hidden print:hidden"
    >
      {["Início", "Produtos", "Vender", "Pedidos", "Estoque"].map((rotulo) => {
        const item = ITENS.find((i) => (i.curto ?? i.nome) === rotulo)!;
        const base = "grid justify-items-center gap-0.5 rounded-2xl py-1.75 text-[13px]";
        const ligado = atual(item);
        return (
          <Link
            key={rotulo}
            href={item.href}
            aria-current={ligado ? "page" : undefined}
            className={`${base} ${ligado ? "bg-tinta font-bold text-white" : "font-semibold text-[#45433d]"}`}
          >
            <Icone nome={item.icone} tamanho={22} />
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
