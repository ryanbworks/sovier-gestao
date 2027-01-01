"use client";

import { useAviso } from "@/componentes/Avisos";
import { Icone } from "@/componentes/Icone";

export function Copiar({ valor }: { valor: string }) {
  const avisar = useAviso();
  return (
    <button
      type="button"
      onClick={() =>
        Promise.resolve()
          .then(() => navigator.clipboard.writeText(valor))
          .then(
            () => avisar({ texto: `${valor} copiado` }),
            () => avisar({ texto: "Não deu para copiar. Selecione o valor na tela." }),
          )
      }
      className="botao botao-linha"
    >
      <Icone nome="copia" tamanho={18} />
      Copiar valor
    </button>
  );
}
