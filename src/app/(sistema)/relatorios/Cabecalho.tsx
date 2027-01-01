import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/componentes/Avatar";

const ABAS = [
  { chave: "vendas", nome: "Vendas", href: "/relatorios" },
  { chave: "mei", nome: "MEI", href: "/relatorios/mei" },
] as const;

/** Título, período e a troca entre os dois relatórios. */
export function Cabecalho({ aba, texto, nome, children }: { aba: (typeof ABAS)[number]["chave"]; texto: string; nome: string; children: ReactNode }) {
  return (
    <header className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
        <div className="flex flex-1 items-center justify-between gap-3 max-md:basis-full">
          <div>
            <h1 className="titulo text-[27px] md:text-[30px]">Relatórios</h1>
            <p className="mt-1.5 text-cinza">{texto}</p>
          </div>
          <Avatar nome={nome} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">{children}</div>
      </div>
      <nav aria-label="Relatório" className="flex gap-1 border-b border-linha-forte">
        {ABAS.map((a) => (
          <Link
            key={a.chave}
            href={a.href}
            aria-current={a.chave === aba ? "page" : undefined}
            className={`-mb-px flex min-h-11.5 items-center border-b-2 px-3 font-bold ${a.chave === aba ? "border-tinta" : "border-transparent text-cinza hover:text-tinta"}`}
          >
            {a.nome}
          </Link>
        ))}
      </nav>
    </header>
  );
}
