"use client";

import { Icone } from "@/componentes/Icone";

export function Imprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="botao botao-cheio min-h-13">
      <Icone nome="impressora" tamanho={18} />
      Imprimir
    </button>
  );
}
