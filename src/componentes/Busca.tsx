"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Props = { inicial?: string; rotulo?: string; dica?: string; className?: string };

/** Filtra a lista da página pelo endereço, sem recarregar. */
export function Busca({ inicial, rotulo = "Filtrar lista", dica = "Filtrar por peça", className = "md:ml-auto md:w-60" }: Props) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [texto, setTexto] = useState(inicial || (params.get("q") ?? ""));
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const agora = useRef({ caminho, params });
  /** Hora do toque em um link que ainda está abrindo. Filtrar nessa hora cancelaria a troca de tela. */
  const saindo = useRef(0);

  useEffect(() => {
    agora.current = { caminho, params };
    saindo.current = 0;
  }, [caminho, params]);
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || !(e.target as Element).closest?.("a[href]")) return;
      saindo.current = Date.now();
    };
    document.addEventListener("click", clique, true);
    return () => {
      document.removeEventListener("click", clique, true);
      clearTimeout(espera.current);
    };
  }, []);

  function filtrar(valor: string) {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      // Espera a outra tela abrir e filtra lá. O limite é para o link que não muda o endereço.
      if (Date.now() - saindo.current < 3000) return filtrar(valor);
      const novos = new URLSearchParams(agora.current.params);
      if (valor === (novos.get("q") ?? "")) return;
      novos.delete("ver");
      if (valor) novos.set("q", valor);
      else novos.delete("q");
      router.replace(`${agora.current.caminho}?${novos}`, { scroll: false });
    }, 250);
  }

  return (
    <input
      type="search"
      aria-label={rotulo}
      placeholder={dica}
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        filtrar(e.target.value.trim());
      }}
      className={`campo ${className}`}
    />
  );
}
