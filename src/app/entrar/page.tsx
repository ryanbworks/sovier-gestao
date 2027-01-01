import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { banco } from "@/db/conexao";
import { semNinguem } from "@/servidor/pessoas";
import { pessoaAtual, pessoasDoAparelho } from "@/servidor/sessao";
import { FormEntrar } from "./FormEntrar";
import { Moldura } from "./Moldura";

export const metadata: Metadata = { title: "Entrar" };

export default async function Entrar() {
  if (await pessoaAtual()) redirect("/");
  return (
    <Moldura>
      {semNinguem(banco()) ? (
        <div className="grid gap-1.5">
          <h1 className="titulo text-[28px] lg:text-[32px]">Falta criar o primeiro acesso</h1>
          <p className="text-cinza">O sistema está pronto, mas ainda não tem ninguém cadastrado. Abra o link de primeiro acesso que você recebeu.</p>
        </div>
      ) : (
        <FormEntrar pessoas={await pessoasDoAparelho()} />
      )}
    </Moldura>
  );
}
