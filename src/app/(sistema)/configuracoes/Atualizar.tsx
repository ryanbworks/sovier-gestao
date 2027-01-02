"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useEnviar } from "@/componentes/enviar";
import { atualizarAgora } from "./acoes";

export function Atualizar({ andando, nome }: { andando: boolean; nome: string }) {
  const router = useRouter();
  const { erro, enviando, enviar } = useEnviar();

  useEffect(() => {
    if (!andando) return;
    const tempo = setInterval(async () => {
      // Na troca o sistema fica fora por alguns segundos. Recarregar nessa hora mostraria uma página de erro.
      const r = await fetch("/icon.svg", { cache: "no-store" }).catch(() => null);
      if (r?.ok) router.refresh();
    }, 4_000);
    return () => clearInterval(tempo);
  }, [andando, router]);

  if (andando) return null;
  return (
    <div className="grid justify-items-start gap-2">
      <button type="button" disabled={enviando} onClick={() => enviar(atualizarAgora)} className="botao botao-linha max-md:min-h-13 max-md:w-full">
        {nome}
      </button>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
    </div>
  );
}
