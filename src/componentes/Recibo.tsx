import type { ReactNode } from "react";

/** Bloco preto de quando algo foi concluído. Desce como o papel saindo da impressora. */
export function Recibo({ aviso, children }: { aviso: string; children: ReactNode }) {
  return (
    <div className="recibo bg-tinta px-6.5 pt-6.5 pb-6 text-white">
      <p role="status" className="flex items-center gap-2.5 font-bold text-verde-claro">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
          <path d="M5 12.500l4.500 4.500L19 7.500" pathLength={1} className="certo" />
        </svg>
        {aviso}
      </p>
      {children}
    </div>
  );
}

/** O estoque antes e depois: 4 → 3. */
export function Saldo({ antes, depois }: { antes: number; depois: number }) {
  return (
    <b className="whitespace-nowrap">
      {antes} <span className="depois">→ {depois}</span>
    </b>
  );
}
