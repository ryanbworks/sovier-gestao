import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pessoaAtual, pessoasDoAparelho } from "@/servidor/sessao";
import { FormEntrar } from "./FormEntrar";
import { Moldura } from "./Moldura";

export const metadata: Metadata = { title: "Entrar" };

export default async function Entrar() {
  if (await pessoaAtual()) redirect("/");
  return (
    <Moldura>
      <FormEntrar pessoas={await pessoasDoAparelho()} />
    </Moldura>
  );
}
