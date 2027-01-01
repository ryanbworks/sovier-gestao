import type { ReactNode } from "react";
import { Logo } from "@/componentes/Logo";
import { Tecido } from "./Tecido";

/** O tecido da Sovier de um lado, formulário do outro. Serve para entrar e para o primeiro acesso. */
export function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(480px,6fr)]">
      <div className="relative grid h-44 place-items-center overflow-hidden bg-tinta text-white lg:sticky lg:top-0 lg:h-dvh">
        <div aria-hidden="true" className="absolute inset-0">
          <Tecido />
        </div>
        <div className="relative w-37 lg:w-[min(30vw,460px)]">
          <Logo largura="100%" />
        </div>
      </div>
      <main className="grid place-items-center px-5 py-7 lg:px-8 lg:py-12">
        <div className="flex w-full max-w-100 flex-col gap-5">{children}</div>
      </main>
    </div>
  );
}
