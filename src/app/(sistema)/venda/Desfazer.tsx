"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useAviso } from "@/componentes/Avisos";
import { semResposta } from "@/componentes/semResposta";
import { reais } from "@/dominio/dinheiro";
import { desfazer } from "./acoes";

export function DesfazerVenda({ id, total, depois }: { id: number; total: number; depois?: () => void }) {
  const router = useRouter();
  const avisar = useAviso();
  const [perguntando, setPerguntando] = useState(false);
  const [erro, setErro] = useState("");
  const [desfazendo, comecar] = useTransition();

  if (!perguntando) {
    return (
      <button type="button" onClick={() => setPerguntando(true)} className="botao botao-limpo">
        Desfazer venda
      </button>
    );
  }
  return (
    <div role="group" aria-label="Desfazer venda" className="surge grid gap-2.5 border-t border-linha-forte pt-4">
      <p className="font-semibold">Devolva {reais(total)} à cliente. As peças voltam para o estoque.</p>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={desfazendo}
          onClick={() =>
            comecar(async () => {
              const r = await desfazer(id).catch((e) => ({ erro: semResposta(e) }));
              if (r.erro) {
                setErro(r.erro);
                router.refresh();
                return;
              }
              avisar({ texto: `Venda nº ${id} desfeita` });
              depois?.();
            })
          }
          className="botao botao-cheio min-h-12 flex-1"
        >
          {desfazendo ? "Desfazendo" : "Desfazer"}
        </button>
        <button type="button" onClick={() => setPerguntando(false)} className="botao botao-linha min-h-12 flex-1">
          Manter venda
        </button>
      </div>
    </div>
  );
}
