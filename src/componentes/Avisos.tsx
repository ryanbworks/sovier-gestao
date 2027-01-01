"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Icone } from "./Icone";

type Aviso = { texto: string; acao?: { nome: string; fazer: () => void } };

const Contexto = createContext<(aviso: Aviso) => void>(() => {});

export const useAviso = () => useContext(Contexto);

export function Avisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = useCallback((novo: Aviso) => setAviso(novo), []);

  useEffect(() => {
    if (!aviso) return;
    const tempo = setTimeout(() => setAviso(null), aviso.acao ? 12000 : 6000);
    return () => clearTimeout(tempo);
  }, [aviso]);

  return (
    <Contexto value={avisar}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 flex justify-center md:bottom-7 print:hidden"
      >
        {aviso && (
          <div className="pointer-events-auto flex min-h-13 items-center gap-3.5 rounded-2xl bg-tinta py-2 pr-2.5 pl-5 font-semibold text-white">
            <span className="text-verde-claro">
              <Icone nome="certo" />
            </span>
            <span className="text-balance">{aviso.texto}</span>
            <button
              type="button"
              onClick={() => {
                aviso.acao?.fazer();
                setAviso(null);
              }}
              className="min-h-11 rounded-full border border-[#6b6962] px-3.5 font-bold hover:border-white"
            >
              {aviso.acao?.nome ?? "Fechar"}
            </button>
          </div>
        )}
      </div>
    </Contexto>
  );
}
