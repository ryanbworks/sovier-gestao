import { hashPassword } from "better-auth/crypto";
import { generateId } from "better-auth";
import { and, eq } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { account, errosDePin, pins, session, user } from "@/db/schema";
import { guardarPin } from "./pin";

type Dados = { nome: string; email: string; senha: string; pin: string };

/** Cria a pessoa ou, se o e-mail já existe, troca nome, senha e PIN e encerra as sessões abertas. */
export async function salvarPessoa(banco: Banco, dados: Dados, chave: string) {
  const email = dados.email.trim().toLowerCase();
  const [senha, pin] = await Promise.all([hashPassword(dados.senha), guardarPin(dados.pin, chave)]);
  return banco.transaction((tx) => {
    const existente = tx.select().from(user).where(eq(user.email, email)).get();
    const id = existente?.id ?? generateId();
    if (existente) {
      tx.update(user).set({ name: dados.nome, ativo: true, updatedAt: new Date() }).where(eq(user.id, id)).run();
      tx.update(account)
        .set({ password: senha, updatedAt: new Date() })
        .where(and(eq(account.userId, id), eq(account.providerId, "credential")))
        .run();
      tx.delete(session).where(eq(session.userId, id)).run();
      tx.delete(errosDePin).where(eq(errosDePin.pessoaId, id)).run();
    } else {
      tx.insert(user).values({ id, name: dados.nome, email, emailVerified: true }).run();
      tx.insert(account)
        .values({ id: generateId(), userId: id, accountId: id, providerId: "credential", password: senha })
        .run();
    }
    tx.insert(pins).values({ pessoaId: id, hash: pin }).onConflictDoUpdate({ target: pins.pessoaId, set: { hash: pin } }).run();
    return { id, nova: !existente };
  });
}
