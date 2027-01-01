"use client";

import { useState } from "react";
import { useAviso } from "@/componentes/Avisos";
import { useEnviar } from "@/componentes/enviar";
import { Icone } from "@/componentes/Icone";
import { reais } from "@/dominio/dinheiro";
import type { Passo } from "@/dominio/pedidos";
import { avancarPedido, cancelar, desfazerCancelamento, voltarPedido } from "./acoes";

export function Avancar({ id, passo, botao, pedeRastreio }: { id: number; passo: Passo; botao: string; pedeRastreio: boolean }) {
  const avisar = useAviso();
  const { erro, enviando, enviar } = useEnviar();
  const [rastreio, setRastreio] = useState("");

  return (
    <form
      noValidate
      aria-label="Próximo passo"
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(
          () => avancarPedido({ vendaId: id, passo, rastreio }),
          (r) =>
            avisar({
              texto: `Pedido nº ${id}: ${r.feito.toLowerCase().replace("correios", "Correios")}`,
              acao: {
                nome: "Desfazer",
                fazer: () => void voltarPedido(id, passo).then((v) => avisar({ texto: v.erro ?? "Passo desfeito", erro: !!v.erro }), () => avisar({ texto: "Sem conexão. Não deu para desfazer.", erro: true })),
              },
            }),
        );
      }}
    >
      {pedeRastreio && (
        <label className="rotulo">
          Código de rastreio
          <input value={rastreio} maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="AA000000000BR" onChange={(e) => setRastreio(e.target.value)} className="campo uppercase placeholder:normal-case" />
        </label>
      )}
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <button type="submit" disabled={enviando} className="botao botao-cheio min-h-13 text-base">
        {enviando ? "Registrando" : botao}
      </button>
    </form>
  );
}

export function Cancelar({ id, total }: { id: number; total: number }) {
  const avisar = useAviso();
  const { erro, enviando, enviar } = useEnviar();
  const [perguntando, setPerguntando] = useState(false);

  if (!perguntando) {
    return (
      <button type="button" onClick={() => setPerguntando(true)} className="botao botao-limpo -ml-5 justify-self-start text-vermelho">
        Cancelar pedido
      </button>
    );
  }
  return (
    <div role="group" aria-label="Cancelar pedido" className="surge grid gap-2.5 border-t border-linha-forte pt-4">
      <p className="font-semibold">Faça um Pix de {reais(total)} para a cliente. As peças voltam para o estoque.</p>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={enviando}
          onClick={() =>
            enviar(
              () => cancelar(id),
              (r) =>
                avisar({
                  texto: `Pedido nº ${id} cancelado. Devolva ${reais(r.devolver)} em Pix`,
                  acao: {
                    nome: "Desfazer",
                    fazer: () =>
                      void desfazerCancelamento(r.trocaId).then((v) => avisar({ texto: v.erro ?? "Pedido de volta", erro: !!v.erro }), () => avisar({ texto: "Sem conexão. Não deu para desfazer.", erro: true })),
                  },
                }),
            )
          }
          className="botao botao-cheio min-h-12 flex-1"
        >
          {enviando ? "Cancelando" : "Cancelar e devolver"}
        </button>
        <button type="button" onClick={() => setPerguntando(false)} className="botao botao-linha min-h-12 flex-1">
          Manter pedido
        </button>
      </div>
    </div>
  );
}

export function Copiar({ texto }: { texto: string }) {
  const avisar = useAviso();
  return (
    <button
      type="button"
      onClick={() =>
        // Fora de https o navegador não oferece a área de transferência.
        void (navigator.clipboard?.writeText(texto) ?? Promise.reject()).then(
          () => avisar({ texto: "Mensagem copiada" }),
          () => avisar({ texto: "Não deu para copiar. Selecione o texto.", erro: true }),
        )
      }
      className="botao botao-linha"
    >
      <Icone nome="copia" tamanho={18} />
      Copiar mensagem
    </button>
  );
}
