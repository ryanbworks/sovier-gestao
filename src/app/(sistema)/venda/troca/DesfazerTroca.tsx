"use client";

import { useRouter } from "next/navigation";
import { useAviso } from "@/componentes/Avisos";
import { useEnviar } from "@/componentes/enviar";
import { desfazer } from "./acoes";

export function DesfazerTroca({ id, vai }: { id: number; vai?: string }) {
  const router = useRouter();
  const avisar = useAviso();
  const { erro, enviando, enviar } = useEnviar();
  return (
    <>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <button
        type="button"
        disabled={enviando}
        onClick={() =>
          enviar(
            () => desfazer(id),
            () => {
              avisar({ texto: "Troca desfeita" });
              if (vai) router.push(vai);
            },
          )
        }
        className="botao botao-limpo"
      >
        {enviando ? "Desfazendo" : "Desfazer"}
      </button>
    </>
  );
}
