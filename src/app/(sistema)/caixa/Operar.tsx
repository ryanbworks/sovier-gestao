"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useAviso } from "@/componentes/Avisos";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { semResposta } from "@/componentes/semResposta";
import { lerReais, reais } from "@/dominio/dinheiro";
import { novoLote } from "@/dominio/lote";
import { fechar, registrarLancamento } from "./acoes";

type Operacao = "suprimento" | "sangria" | "despesa" | "fechar";
const OPERACOES: Record<Operacao, { nome: string; icone: NomeIcone; texto: string; feito: string }> = {
  suprimento: { nome: "Suprimento", icone: "entra", texto: "Dinheiro que entra na gaveta, como troco.", feito: "Suprimento registrado" },
  sangria: { nome: "Sangria", icone: "sai", texto: "Dinheiro que sai da gaveta para o cofre ou banco.", feito: "Sangria registrada" },
  despesa: { nome: "Despesa", icone: "dinheiro", texto: "Gasto da loja pago com dinheiro da gaveta.", feito: "Despesa registrada" },
  fechar: { nome: "Fechar caixa", icone: "cadeado", texto: "Conte o dinheiro da gaveta e digite o valor.", feito: "Caixa fechado" },
};

export function Operar({ caixaId, esperado }: { caixaId: number; esperado: number }) {
  const router = useRouter();
  const avisar = useAviso();
  const [operacao, setOperacao] = useState<Operacao | null>(null);
  const [texto, setTexto] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, enviar] = useTransition();
  /** O mesmo até o servidor responder: repetir depois de uma queda não conta duas vezes. */
  const lote = useRef<string>(null);

  const valor = lerReais(texto);
  const fechando = operacao === "fechar";
  const diferenca = valor === null ? null : valor - esperado;

  function escolher(nova: Operacao | null) {
    setOperacao(nova);
    setTexto("");
    setObservacao("");
    setErro("");
  }

  function gravar() {
    if (!operacao || enviando) return;
    if (valor === null) return setErro(texto.trim() ? "Confira o valor." : fechando ? "Digite quanto dinheiro tem na gaveta." : "Digite o valor.");
    if (operacao !== "fechar" && !valor) return setErro("Digite o valor.");
    if ((operacao === "sangria" || operacao === "despesa") && valor > esperado) return setErro(`A gaveta só tem ${reais(esperado)}.`);
    enviar(async () => {
      const r = await (operacao === "fechar"
        ? fechar({ caixaId, contado: valor, visto: esperado, observacao })
        : registrarLancamento({ lote: (lote.current ??= novoLote()), tipo: operacao, valor, descricao: observacao })
      ).catch((e) => ({ falha: semResposta(e, "Sem conexão com o sistema. Tente de novo, não vai contar duas vezes.") }));
      if ("falha" in r) return setErro(r.falha);
      lote.current = null;
      if (r.erro) {
        setErro(r.erro);
        router.refresh();
        return;
      }
      avisar({ texto: fechando ? OPERACOES.fechar.feito : `${OPERACOES[operacao].feito}: ${reais(valor)}` });
      escolher(null);
    });
  }

  return (
    <>
      <div role="group" aria-label="Operações do caixa" className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:absolute lg:top-8 lg:right-8 lg:flex">
        {(Object.keys(OPERACOES) as Operacao[]).map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={o === operacao}
            onClick={() => escolher(o === operacao ? null : o)}
            className={`botao ${o === "fechar" ? "botao-cheio" : `botao-linha ${o === operacao ? "shadow-[inset_0_0_0_1px_var(--color-tinta)]" : ""}`} max-md:min-h-12 max-md:px-3`}
          >
            <Icone nome={OPERACOES[o].icone} tamanho={18} />
            {OPERACOES[o].nome}
          </button>
        ))}
      </div>
      {operacao && (
        <form
          key={operacao}
          aria-label={OPERACOES[operacao].nome}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            gravar();
          }}
          className="surge flex flex-wrap items-start gap-x-4 gap-y-3.5 border border-linha bg-painel px-5 py-4.5"
        >
          <div className="flex-[1_1_200px]">
            <h2 className="text-[17px] font-bold">{OPERACOES[operacao].nome}</h2>
            <p className="mt-0.75 text-cinza">{OPERACOES[operacao].texto}</p>
          </div>
          <label className="rotulo flex-[1_1_190px] md:max-w-50">
            {fechando ? "Dinheiro contado" : "Valor"}
            <input
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setErro("");
              }}
              className="campo"
            />
            {fechando && (
              <span className={`font-normal ${diferenca ? "text-ambar" : "text-cinza"}`}>
                {diferenca === null
                  ? `Esperado: ${reais(esperado)}`
                  : !diferenca
                    ? "Confere com o esperado"
                    : `${diferenca > 0 ? "Sobram" : "Faltam"} ${reais(Math.abs(diferenca))}`}
              </span>
            )}
          </label>
          <label className="rotulo flex-[1_1_220px]">
            Observação
            <input maxLength={80} placeholder="Opcional" value={observacao} onChange={(e) => setObservacao(e.target.value)} className="campo" />
          </label>
          <div className="flex gap-1 max-md:w-full md:pt-6.75">
            <button type="submit" disabled={enviando} className="botao botao-cheio max-md:min-h-12 max-md:flex-1">
              {enviando ? "Registrando" : fechando ? "Fechar caixa" : "Registrar"}
            </button>
            <button type="button" onClick={() => escolher(null)} className="botao botao-limpo px-3">
              Cancelar
            </button>
          </div>
          {erro && (
            <p role="alert" className="w-full font-bold text-vermelho">
              {erro}
            </p>
          )}
        </form>
      )}
    </>
  );
}
