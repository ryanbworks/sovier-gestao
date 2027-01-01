import { createHash, createHmac, randomBytes } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import * as z from "zod";
import type { Banco } from "@/db/conexao";
import { aparelhos, errosDePin, pins } from "@/db/schema";

export const COOKIE_DO_APARELHO = "sovier_aparelho";
export const TENTATIVAS = 5;
const UM_ANO = 60 * 60 * 24 * 365;

const resumo = (token: string) => createHash("sha256").update(token).digest("hex");

/** Quatro números são fáceis de adivinhar fora do sistema, então a chave do servidor entra na conta. */
function temperar(pin: string, chave: string) {
  return createHmac("sha256", chave).update(`pin:${pin}`).digest("hex");
}

export function guardarPin(pin: string, chave: string) {
  return hashPassword(temperar(pin, chave));
}

export function pinFraco(pin: string) {
  return /^(\d)\1{3}$/.test(pin) || "0123456789".includes(pin) || "9876543210".includes(pin);
}

export function acharAparelho(banco: Banco, token: string | null | undefined) {
  if (!token) return undefined;
  return banco.select().from(aparelhos).where(eq(aparelhos.tokenHash, resumo(token))).get();
}

/**
 * PIN só vale em aparelho que já entrou com e-mail e senha. Depois de cinco
 * erros da mesma pessoa no mesmo aparelho, só a senha dela libera de novo.
 */
export function entrarComPin(banco: Banco) {
  return {
    id: "pin",
    endpoints: {
      signInPin: createAuthEndpoint(
        "/sign-in/pin",
        { method: "POST", body: z.object({ pessoaId: z.string().max(64), pin: z.string().regex(/^\d{4}$/) }) },
        async (ctx) => {
          const aparelho = acharAparelho(banco, ctx.getCookie(COOKIE_DO_APARELHO));
          if (!aparelho) {
            throw new APIError("FORBIDDEN", { code: "APARELHO_NOVO", message: "Entre com e-mail e senha." });
          }
          const { pessoaId, pin } = ctx.body;
          const guardado = banco.select().from(pins).where(eq(pins.pessoaId, pessoaId)).get();
          const pessoa = guardado && (await ctx.context.internalAdapter.findUserById(pessoaId));
          if (!guardado || !pessoa || !(pessoa as { ativo?: boolean }).ativo) {
            throw new APIError("UNAUTHORIZED", { code: "PIN_ERRADO", message: "PIN errado. Tente de novo." });
          }

          // A tentativa conta antes de conferir, para pedidos simultâneos não passarem do limite.
          const chave = and(eq(errosDePin.aparelhoId, aparelho.id), eq(errosDePin.pessoaId, pessoaId));
          banco.insert(errosDePin).values({ aparelhoId: aparelho.id, pessoaId }).onConflictDoNothing().run();
          const tentativa = banco
            .update(errosDePin)
            .set({ erros: sql`${errosDePin.erros} + 1` })
            .where(and(chave, lt(errosDePin.erros, TENTATIVAS)))
            .returning()
            .get();
          const bloqueado = () =>
            new APIError("FORBIDDEN", {
              code: "PIN_BLOQUEADO",
              message: "PIN bloqueado neste aparelho. Entre com e-mail e senha.",
            });
          if (!tentativa) throw bloqueado();

          const certo = await verifyPassword({ hash: guardado.hash, password: temperar(pin, ctx.context.secret) });
          if (!certo) {
            const restam = TENTATIVAS - tentativa.erros;
            if (!restam) throw bloqueado();
            throw new APIError("UNAUTHORIZED", {
              code: "PIN_ERRADO",
              message:
                restam <= 2
                  ? `PIN errado. ${restam === 1 ? "Resta 1 tentativa" : `Restam ${restam} tentativas`}.`
                  : "PIN errado. Tente de novo.",
            });
          }

          banco.delete(errosDePin).where(chave).run();
          banco
            .update(aparelhos)
            .set({ ultimaPessoaId: pessoaId, usadoEm: new Date() })
            .where(eq(aparelhos.id, aparelho.id))
            .run();
          const sessao = await ctx.context.internalAdapter.createSession(pessoaId);
          await setSessionCookie(ctx, { session: sessao, user: pessoa });
          return ctx.json({ ok: true });
        },
      ),
    },
    hooks: {
      after: [
        {
          matcher: (ctx) => ctx.path === "/sign-in/email",
          handler: createAuthMiddleware(async (ctx) => {
            const nova = ctx.context.newSession;
            if (!nova) return;
            const pessoaId = nova.user.id;
            const conhecido = acharAparelho(banco, ctx.getCookie(COOKIE_DO_APARELHO));
            if (conhecido) {
              banco
                .update(aparelhos)
                .set({ ultimaPessoaId: pessoaId, usadoEm: new Date() })
                .where(eq(aparelhos.id, conhecido.id))
                .run();
              banco
                .delete(errosDePin)
                .where(and(eq(errosDePin.aparelhoId, conhecido.id), eq(errosDePin.pessoaId, pessoaId)))
                .run();
              return;
            }
            const token = randomBytes(32).toString("base64url");
            banco
              .insert(aparelhos)
              .values({
                tokenHash: resumo(token),
                descricao: ctx.headers?.get("user-agent")?.slice(0, 200),
                ultimaPessoaId: pessoaId,
              })
              .run();
            ctx.setCookie(COOKIE_DO_APARELHO, token, {
              httpOnly: true,
              sameSite: "lax",
              secure: ctx.context.baseURL.startsWith("https://"),
              path: "/",
              maxAge: UM_ANO,
            });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
