"use client";

import { sair } from "@/componentes/sair";

export function Avatar({ nome }: { nome: string }) {
  return (
    <button
      type="button"
      onClick={sair}
      aria-label={`${nome}. Trocar de pessoa`}
      className="grid size-11 place-items-center rounded-full bg-tinta font-bold text-white md:hidden"
    >
      {nome[0]}
    </button>
  );
}
