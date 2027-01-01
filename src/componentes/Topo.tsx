"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icone } from "./Icone";

/** O leitor digita o código e aperta Enter sozinho. F2 leva para o campo de qualquer tela. */
export function Topo() {
  const campo = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if (e.key !== "F2" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      campo.current?.focus();
      campo.current?.select();
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  return (
    <div className="sticky top-0 z-10 hidden border-b border-linha bg-white px-6 py-2 md:flex print:hidden">
      <form
        role="search"
        className="relative w-full max-w-130"
        onSubmit={(e) => {
          e.preventDefault();
          const busca = campo.current?.value.trim();
          if (busca) router.push(`/produtos?q=${encodeURIComponent(busca)}`);
          campo.current?.select();
        }}
      >
        <span className="pointer-events-none absolute top-3 left-4 text-cinza">
          <Icone nome="codigo" />
        </span>
        <input
          ref={campo}
          type="search"
          aria-label="Bipar ou buscar peça"
          placeholder="Bipe o código ou busque a peça"
          className="campo pr-13.5 pl-11.5"
        />
        <kbd className="pointer-events-none absolute top-2.5 right-3.5 rounded-md border border-borda bg-white px-1.5 py-1 font-sans text-[13px] leading-none text-cinza">
          F2
        </kbd>
      </form>
    </div>
  );
}
