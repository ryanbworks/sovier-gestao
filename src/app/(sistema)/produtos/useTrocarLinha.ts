"use client";

import { useTransition } from "react";
import { useAviso } from "@/componentes/Avisos";
import { trocarLinha } from "./acoes";

export function useTrocarLinha() {
  const avisar = useAviso();
  const [trocando, comecar] = useTransition();

  function trocar(produto: { id: number; nome: string }, fora: boolean, depois?: () => void) {
    comecar(async () => {
      const resposta = await trocarLinha(produto.id, fora);
      if (resposta.erro !== undefined) return avisar({ texto: resposta.erro });
      avisar({
        texto: fora ? `${produto.nome} saiu de linha` : `${produto.nome} voltou para a loja`,
        acao: { nome: "Desfazer", fazer: () => trocar(produto, !fora) },
      });
      depois?.();
    });
  }
  return { trocar, trocando };
}
