"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Icone } from "./Icone";

/** `erro` é para quando nada foi feito: tira o sinal de certo. */
type Aviso = { texto: string; erro?: boolean; acao?: { nome: string; fazer: () => void } };

const Contexto = createContext<(aviso: Aviso) => void>(() => {});

export const useAviso = () => useContext(Contexto);

/** Depois de uma atualização do sistema, salvar recarrega a página. O aviso aparece de novo do outro lado. */
const LEMBRETE = "sovier-aviso";

function lembrar(aviso: Aviso | null) {
  try {
    if (aviso) sessionStorage.setItem(LEMBRETE, JSON.stringify({ texto: aviso.texto, erro: aviso.erro, hora: Date.now() }));
    else sessionStorage.removeItem(LEMBRETE);
  } catch {
    // Navegador sem espaço ou sem permissão: o aviso só não sobrevive à recarga.
  }
}

function lembrado(): Aviso | null {
  try {
    const a = JSON.parse(sessionStorage.getItem(LEMBRETE) ?? "null") as (Aviso & { hora: number }) | null;
    return a && Date.now() - a.hora < 10_000 ? { texto: a.texto, erro: a.erro } : null;
  } catch {
    return null;
  }
}

export function Avisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<(Aviso & { vez: number; saindo?: boolean }) | null>(null);
  const avisar = useCallback((novo: Aviso) => {
    lembrar(novo);
    setAviso((antes) => ({ ...novo, vez: (antes?.vez ?? 0) + 1 }));
  }, []);
  const fechar = () => {
    lembrar(null);
    setAviso((a) => a && { ...a, saindo: true });
  };

  useEffect(() => {
    const antes = lembrado();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só o navegador sabe o que ficou guardado
    if (antes) avisar(antes);
  }, [avisar]);

  useEffect(() => {
    if (!aviso) return;
    const tempo = aviso.saindo ? setTimeout(() => setAviso(null), 140) : setTimeout(fechar, aviso.acao ? 12000 : 6000);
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
          <div key={aviso.vez} className={`${aviso.saindo ? "aviso-sai" : "aviso pointer-events-auto"} flex min-h-13 items-center gap-3.5 rounded-2xl bg-tinta py-2 pr-2.5 pl-5 font-semibold text-white`}>
            <span className={aviso.erro ? "" : "text-verde-claro"}>
              <Icone nome={aviso.erro ? "fechar" : "certo"} />
            </span>
            <span className="text-balance">{aviso.texto}</span>
            <button
              type="button"
              onClick={() => {
                if (aviso.saindo) return;
                fechar();
                aviso.acao?.fazer();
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
