"use client";

import { useEffect, useEffectEvent } from "react";

type AoBipar = (texto: string) => boolean;
let ouvinte: AoBipar | null = null;

/** Entrega o que foi digitado no topo para a tela que estiver ouvindo. */
export function bipar(texto: string) {
  return ouvinte?.(texto) ?? false;
}

const CODIGO = /\d{13}$/;
/** O leitor manda as teclas em rajada. Ninguém digita 13 números tão rápido. */
const RAJADA = 100;

/** O leitor funciona como um teclado: escreve o código e aperta Enter, esteja o cursor onde estiver. */
export function useLeitor(aoBipar: AoBipar) {
  const tratar = useEffectEvent(aoBipar);

  useEffect(() => {
    const este: AoBipar = (texto) => tratar(texto);
    ouvinte = este;
    let lido = "";
    let ultima = 0;

    const tecla = (e: KeyboardEvent) => {
      if (document.querySelector("[data-bloqueio]")) return;
      if (e.key.length === 1) {
        lido = e.timeStamp - ultima < RAJADA ? lido + e.key : e.key;
        ultima = e.timeStamp;
        return;
      }
      if (e.key !== "Enter") return;
      const codigo = e.timeStamp - ultima < RAJADA ? CODIGO.exec(lido)?.[0] : undefined;
      lido = "";
      if (!codigo) return;
      e.preventDefault();
      e.stopPropagation();
      // Tira o código do campo em que ele caiu, como o nome da cliente.
      const campo = e.target;
      if (campo instanceof HTMLInputElement && campo.value.endsWith(codigo)) {
        const limpo = campo.value.slice(0, -codigo.length);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, limpo);
        campo.dispatchEvent(new Event("input", { bubbles: true }));
      }
      tratar(codigo);
    };
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      if (ouvinte === este) ouvinte = null;
    };
  }, []);
}
