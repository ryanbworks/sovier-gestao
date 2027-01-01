import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Logo } from "@/componentes/Logo";
import { pessoaAtual, pessoasDoAparelho } from "@/servidor/sessao";
import { FormEntrar } from "./FormEntrar";

export const metadata: Metadata = { title: "Entrar" };

const FOTOS = [
  "vermelho-recorte", "longo-azul", "conjunto-verde", "preto-floral",
  "folhas-verdes", "magenta", "floral-laranja", "tubinho-oliva",
  "branco-azul", "conjunto-vinho", "oliva-v", "frente-unica",
  "marinho", "offwhite-rosa", "tubinho-marrom", "curto-estampado",
];

export default async function Entrar() {
  if (await pessoaAtual()) redirect("/produtos");
  const pessoas = await pessoasDoAparelho();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(480px,6fr)]">
      <div aria-hidden="true" className="grid grid-cols-4 lg:h-dvh lg:grid-rows-4 lg:overflow-hidden">
        {FOTOS.map((foto, i) => (
          <div key={foto} className={`relative h-31 bg-menu lg:h-auto ${i > 3 ? "max-lg:hidden" : ""}`}>
            <Image src={`/entrada/${foto}.jpg`} alt="" fill sizes="25vw" loading="eager" className="object-cover" unoptimized />
          </div>
        ))}
      </div>
      <main className="grid place-items-center px-5 py-7 lg:px-8 lg:py-12">
        <div className="flex w-full max-w-100 flex-col gap-5">
          <Logo largura={140} />
          <FormEntrar pessoas={pessoas} />
        </div>
      </main>
    </div>
  );
}
