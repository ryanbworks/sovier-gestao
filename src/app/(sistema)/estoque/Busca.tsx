"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function Busca() {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [texto, setTexto] = useState(params.get("q") ?? "");
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(espera.current), []);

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
