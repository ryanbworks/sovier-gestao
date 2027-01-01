import type { ReactNode } from "react";

type Numero = { nome: string; valor: string; ajuda: ReactNode; destaque?: boolean };

/** Faixa com os números principais da tela. */
export function Numeros({ itens, className = "" }: { itens: Numero[]; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 border-y border-linha lg:grid-cols-4 ${className}`}>
      {itens.map((n) => (
        <div key={n.nome} className="border-linha py-3.5 max-lg:odd:border-r max-lg:odd:pr-3.5 max-lg:even:pl-3.5 max-lg:nth-[n+3]:border-t lg:pr-4 lg:not-first:border-l lg:not-first:pl-5">
          <dt className="text-sm font-semibold">{n.nome}</dt>
          <dd className={n.destaque ? "titulo mt-1 text-[22px] md:text-2xl" : "mt-0.5 text-[20px] font-bold md:text-[23px]"}>{n.valor}</dd>
          <dd className="mt-0.5 text-sm text-cinza">{n.ajuda}</dd>
        </div>
      ))}
    </dl>
  );
}
