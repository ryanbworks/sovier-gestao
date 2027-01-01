import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { banco } from "@/db/conexao";
import { lerConvite, valeParaPrimeira } from "@/servidor/pessoas";
import { Moldura } from "../../entrar/Moldura";
import { Criar } from "./Criar";

export const metadata: Metadata = { title: "Primeiro acesso" };

export default async function PrimeiroAcesso({ params }: PageProps<"/primeiro-acesso/[convite]">) {
  await connection();
  const { convite } = await params;
  const pessoa = lerConvite(banco(), convite);
  const primeira = valeParaPrimeira(banco(), convite, process.env.BETTER_AUTH_SECRET!);
  return (
    <Moldura>
      {pessoa || primeira ? (
        <Criar convite={convite} pessoa={pessoa} />
      ) : (
        <>
          <div className="grid gap-1.5">
            <h1 className="titulo text-[28px] lg:text-[32px]">Este link não vale mais</h1>
            <p className="text-cinza">Ele funciona uma vez só e vence em poucos dias. Se você já criou a sua senha, é só entrar. Se não, peça um link novo para quem te mandou este.</p>
          </div>
          <Link href="/entrar" className="botao botao-cheio min-h-13.5 text-base">
            Ir para a entrada
          </Link>
        </>
      )}
    </Moldura>
  );
}
