"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Busca } from "@/componentes/Busca";
import { useLeitor } from "@/componentes/leitor";

/** Bipar a etiqueta da peça devolvida mostra as compras em que ela saiu. */
export function BuscarCompra() {
  const router = useRouter();
  const [lido, setLido] = useState("");
  useLeitor((texto) => {
    setLido(texto);
    router.replace(`/venda/troca?q=${encodeURIComponent(texto)}`);
    return true;
  });
  return <Busca key={lido} inicial={lido} rotulo="Buscar compra" dica="Número da venda, peça ou código" className="" />;
}
