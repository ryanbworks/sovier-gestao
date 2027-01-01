"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone, type NomeIcone } from "./Icone";
import { Logo } from "./Logo";
import { Selo } from "./Selo";

type Item = { nome: string; curto?: string; icone: NomeIcone; href: string; pronto: boolean };

// As partes ainda não prontas aparecem apagadas. Ligue `pronto` ao terminar cada uma.
const ITENS: Item[] = [
  { nome: "Visão geral", curto: "Início", icone: "casa", href: "/", pronto: false },
  { nome: "Produtos", icone: "roupa", href: "/produtos", pronto: true },
  { nome: "Estoque", icone: "cubo", href: "/estoque", pronto: true },
  { nome: "PDV / Vendas", curto: "Vender", icone: "sacola", href: "/venda", pronto: false },
  { nome: "Pedidos", icone: "entrega", href: "/pedidos", pronto: false },
  { nome: "Caixa", icone: "carteira", href: "/caixa", pronto: false },
  { nome: "Relatórios", icone: "grafico", href: "/relatorios", pronto: false },
  { nome: "Configurações", icone: "ajustes", href: "/configuracoes", pronto: false },
];

function useAtual() {
  const caminho = usePathname();
  return (item: Item) => item.pronto && caminho.startsWith(item.href);
}

export function Menu({ nome, alertas }: { nome: string; alertas: number }) {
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
        if (!item.pronto) {
          return (
            <span key={item.nome} aria-disabled="true" title="Em construção" className={`${base} font-semibold text-[#85827a]`}>
              <Icone nome={item.icone} />
              {item.nome}
            </span>
          );
        }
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
        if (!item.pronto) {
          return (
            <span key={rotulo} aria-disabled="true" className={`${base} font-semibold text-[#85827a]`}>
              <Icone nome={item.icone} tamanho={22} />
              {rotulo}
            </span>
          );
        }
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
