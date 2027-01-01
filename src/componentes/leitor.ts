"use client";

import { useEffect, useEffectEvent } from "react";
import { flushSync } from "react-dom";
import { lerRajada } from "./rajada";
import type { TeclaCedo } from "./teclasCedo";

type AoBipar = (texto: string) => boolean;
let ouvinte: AoBipar | null = null;

/** Entrega o que foi digitado no topo para a tela que estiver ouvindo. */
export function bipar(texto: string) {
  return ouvinte?.(texto) ?? false;
}

/** Bipes de antes de a página ligar só contam se foram agora há pouco. */
const RECENTE = 15_000;

/** O leitor funciona como um teclado: escreve o código e aperta Enter, esteja o cursor onde estiver. */
export function useLeitor(aoBipar: AoBipar) {
  const tratar = useEffectEvent(aoBipar);

  useEffect(() => {
    const este: AoBipar = (texto) => tratar(texto);
    ouvinte = este;
    const ler = lerRajada();

    /** Diz se a tecla fechou a leitura de um código. */
    const receber = ({ key, timeStamp, target }: TeclaCedo) => {
      const codigo = ler(key, timeStamp);
      if (!codigo) return false;
      // Tira o código do campo em que ele caiu, como o nome da cliente.
      if (target instanceof HTMLInputElement && target.value.includes(codigo)) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(target, target.value.replace(codigo, ""));
        target.dispatchEvent(new Event("input", { bubbles: true }));
      }
      // Cada bipe aparece na tela antes do próximo, senão dois seguidos contam como um.
      flushSync(() => void tratar(codigo));
      return true;
    };
    const tecla = (e: KeyboardEvent) => {
      if (document.querySelector("[data-bloqueio]") || !receber(e)) return;
      e.preventDefault();
      e.stopPropagation();
    };

    // Depois dos outros efeitos: a venda guardada na aba volta primeiro, e os bipes entram nela.
    const ligar = setTimeout(() => {
      const cedo = window.teclasCedo;
      if (!cedo) return;
      cedo.parar();
      window.addEventListener("keydown", tecla, true);
      if (cedo.caminho !== window.location.pathname) return;
      for (const t of cedo.lista) if (performance.now() - t.timeStamp < RECENTE) receber(t);
    });
    if (!window.teclasCedo) window.addEventListener("keydown", tecla, true);
    return () => {
      clearTimeout(ligar);
      window.removeEventListener("keydown", tecla, true);
      if (ouvinte === este) ouvinte = null;
    };
  }, []);
}
