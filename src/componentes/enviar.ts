"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { semResposta } from "./semResposta";

/** Chama uma ação do servidor cuidando da espera, da queda de internet e do erro. */
export function useEnviar(semConexao?: string) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [enviando, comecar] = useTransition();

  function enviar<T extends { erro?: string }>(acao: () => Promise<T>, depois?: (feito: Extract<T, { erro?: undefined }>) => void) {
    if (enviando) return;
    setErro("");
    comecar(async () => {
      const r = await acao().catch((e) => ({ falha: semResposta(e, semConexao) }));
      if ("falha" in r) return setErro(r.falha);
      if (r.erro !== undefined) {
        setErro(r.erro);
        router.refresh();
        return;
      }
      depois?.(r as Extract<T, { erro?: undefined }>);
    });
  }
  return { erro, setErro, enviando, enviar };
}
