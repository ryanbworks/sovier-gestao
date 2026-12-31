"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function Busca() {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [texto, setTexto] = useState(params.get("q") ?? "");
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Já clicou em outra aba e ela ainda está abrindo. Filtrar agora cancelaria a troca. */
  const saindo = useRef(false);

  useEffect(() => {
    saindo.current = false;
  }, [params]);
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || !(e.target as Element).closest?.("a[href]")) return;
      saindo.current = true;
      clearTimeout(espera.current);
    };
    document.addEventListener("click", clique, true);
    return () => {
      document.removeEventListener("click", clique, true);
      clearTimeout(espera.current);
    };
  }, []);

  return (
    <input
      type="search"
      aria-label="Filtrar lista"
      placeholder="Filtrar por peça"
      value={texto}
      onChange={(e) => {
        const valor = e.target.value;
        setTexto(valor);
        clearTimeout(espera.current);
        if (saindo.current) return;
        espera.current = setTimeout(() => {
          const novos = new URLSearchParams(params);
          novos.delete("ver");
          if (valor.trim()) novos.set("q", valor.trim());
          else novos.delete("q");
          router.replace(`${caminho}?${novos}`, { scroll: false });
        }, 250);
      }}
      className="campo md:ml-auto md:w-60"
    />
  );
}
