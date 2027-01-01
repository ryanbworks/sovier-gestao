"use client";

import { useState } from "react";
import { useAviso } from "@/componentes/Avisos";
import { useEnviar } from "@/componentes/enviar";
import { lerReais, paraCampo } from "@/dominio/dinheiro";
import { salvarFora } from "./acoes";

type Mes = { mes: string; nome: string; fora: number };

/** Uma linha por mês. Salvar de novo troca o valor do mês. */
export function PorFora({ meses }: { meses: Mes[] }) {
  const avisar = useAviso();
  const { erro, setErro, enviando, enviar } = useEnviar();
  const [mes, setMes] = useState(meses[0].mes);
  const [texto, setTexto] = useState<string | null>(null);
  const escolhido = meses.find((m) => m.mes === mes)!;
  const valor = texto ?? (escolhido.fora ? paraCampo(escolhido.fora) : "");

  return (
    <form
      aria-label="Vendas por fora"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const lido = valor.trim() ? lerReais(valor) : 0;
        if (lido === null) return setErro("Confira o valor.");
        enviar(
          () => salvarFora({ mes, valor: lido }),
          () => {
            setTexto(null);
            avisar({ texto: `Vendas por fora de ${escolhido.nome} salvas` });
          },
        );
      }}
      className="mt-3.5 grid gap-2.5"
    >
      <div className="flex flex-wrap items-end gap-2.5">
        <label className="rotulo flex-[1_1_150px]">
          Mês
          <select
            value={mes}
            onChange={(e) => {
              setMes(e.target.value);
              setTexto(null);
              setErro("");
            }}
            className="campo pl-4"
          >
            {meses.map((m) => (
              <option key={m.mes} value={m.mes}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="rotulo flex-[1_1_150px]">
          Total vendido por fora
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={valor}
            onChange={(e) => {
              setTexto(e.target.value);
              setErro("");
            }}
            className="campo"
          />
        </label>
        <button type="submit" disabled={enviando} className="botao botao-linha max-md:min-h-12 max-md:w-full">
          {enviando ? "Salvando" : "Salvar"}
        </button>
      </div>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
    </form>
  );
}
