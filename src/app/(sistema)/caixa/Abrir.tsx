"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { semResposta } from "@/componentes/semResposta";
import { lerReais, paraCampo, reais } from "@/dominio/dinheiro";
import { abrir } from "./acoes";

export function Abrir({ ficou, volta }: { ficou: number | null; volta: string | null }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [abrindo, comecar] = useTransition();
  const valor = lerReais(texto);

  let ajuda = "Digite 0 se a gaveta estiver vazia.";
  if (valor !== null && ficou !== null) {
    const diferenca = valor - ficou;
    ajuda = !diferenca
      ? "Confere com o último fechamento."
      : diferenca > 0
        ? `Tem ${reais(diferenca)} a mais que no último fechamento.`
        : `Faltam ${reais(-diferenca)} em relação ao último fechamento.`;
  }

  return (
    <form
      aria-label="Abrir caixa"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (valor === null) return setErro(texto.trim() ? "Confira o valor." : "Digite quanto dinheiro tem na gaveta.");
        comecar(async () => {
          const r = await abrir(valor).catch((e) => ({ erro: semResposta(e) }));
          if (r.erro) {
            setErro(r.erro);
            router.refresh();
          } else if (volta) router.push(volta);
        });
      }}
      className="flex flex-wrap items-start gap-x-12 gap-y-6 border border-linha bg-painel p-5 md:px-7 md:py-6.5"
    >
      <div className="flex-[1_1_300px]">
        <h2 className="titulo text-2xl">Abrir o caixa</h2>
        <p className="mt-2 max-w-[46ch] text-cinza">Conte o dinheiro que está na gaveta para dar troco. É com ele que a conta do dia começa.</p>
        {ficou !== null && (
          <p className="mt-3.5">
            No último fechamento ficaram <b>{reais(ficou)}</b>.
          </p>
        )}
      </div>
      <div className="grid max-w-130 flex-[1_1_300px] gap-4">
        <label className="rotulo">
          Dinheiro na gaveta
          <span className="relative block">
            <span className="absolute top-4 left-5.5 text-lg font-normal text-cinza">R$</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setErro("");
              }}
              className="campo min-h-15.5 pl-14.5 text-[26px] font-bold"
            />
          </span>
          <span className="font-normal text-cinza">{ajuda}</span>
        </label>
        {erro && (
          <p role="alert" className="font-bold text-vermelho">
            {erro}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={abrindo} className="botao botao-cheio min-h-12.5 flex-[1_1_200px]">
            {abrindo ? "Abrindo" : "Abrir caixa"}
          </button>
          {ficou !== null && (
            <button type="button" onClick={() => setTexto(paraCampo(ficou))} className="botao botao-linha min-h-12.5">
              Usar {reais(ficou)}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
