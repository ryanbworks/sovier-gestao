"use client";

import { useAviso } from "./Avisos";
import { Icone } from "./Icone";

export function Copiar({ texto, nome, feito }: { texto: string; nome: string; feito: string }) {
  const avisar = useAviso();
  return (
    <button
      type="button"
      onClick={() =>
        Promise.resolve()
          .then(() => navigator.clipboard.writeText(texto))
          .then(
            () => avisar({ texto: feito }),
            () => avisar({ texto: "Não deu para copiar. Selecione o texto na tela.", erro: true }),
          )
      }
      className="botao botao-linha"
    >
      <Icone nome="copia" tamanho={18} />
      {nome}
    </button>
  );
}
