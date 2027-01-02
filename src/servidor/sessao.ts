import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { banco } from "@/db/conexao";
import { pins, user } from "@/db/schema";
import { marcarUso } from "./atualizacao";
import { auth } from "./auth";
import { acharAparelho, COOKIE_DO_APARELHO } from "./pin";

export const pessoaAtual = cache(async () => {
  const sessao = await auth().api.getSession({ headers: await headers() });
  if (!sessao) return null;
  // Quem perdeu o acesso sai na hora, mesmo com a sessão ainda aberta.
  const pessoa = banco().select().from(user).where(eq(user.id, sessao.user.id)).get();
  return pessoa?.ativo ? { id: pessoa.id, nome: pessoa.name } : null;
});

/** Toda tela e toda ação do sistema começa por aqui. */
export async function exigirPessoa() {
  const pessoa = await pessoaAtual();
  if (!pessoa) redirect("/entrar");
  marcarUso();
  return pessoa;
}

/** Quem pode usar PIN neste aparelho. Aparelho novo não vê nome nenhum. */
export async function pessoasDoAparelho() {
  const aparelho = acharAparelho(banco(), (await cookies()).get(COOKIE_DO_APARELHO)?.value);
  if (!aparelho) return [];
  return banco()
    .select({ id: user.id, nome: user.name })
    .from(user)
    .innerJoin(pins, eq(pins.pessoaId, user.id))
    .where(and(eq(user.ativo, true)))
    .orderBy(asc(user.name))
    .all()
    .map((p) => ({ ...p, ultima: p.id === aparelho.ultimaPessoaId }));
}
