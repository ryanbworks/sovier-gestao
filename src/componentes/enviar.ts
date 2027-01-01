"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Chama uma ação do servidor cuidando da espera, da queda de internet e do erro. */
export function useEnviar(semConexao = "Sem conexão com o sistema. Tente de novo.") {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [enviando, comecar] = useTransition();

  function enviar<T extends { erro?: string }>(acao: () => Promise<T>, depois?: (feito: Extract<T, { erro?: undefined }>) => void) {
    if (enviando) return;
    setErro("");
    comecar(async () => {
      const r = await acao().catch(() => null);
      if (!r) return setErro(semConexao);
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
