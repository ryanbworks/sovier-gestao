import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { banco } from "@/db/conexao";
import * as schema from "@/db/schema";
import { exigirCodigo } from "./codigo";
import { acharAparelho, COOKIE_DO_APARELHO, entrarComPin } from "./pin";
import { vigiarEntradas } from "./vigia";

const HORA = 60 * 60;

function criar() {
  const db = banco();
  return betterAuth({
    appName: "Sovier Gestão",
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    // Ninguém cria conta pela internet: as pessoas são cadastradas em Configurações ou com `npm run pessoa`.
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
    user: { additionalFields: { ativo: { type: "boolean", input: false, required: false } } },
    // Um dia de trabalho. No dia seguinte, pede o PIN de novo.
    session: { expiresIn: 12 * HORA, updateAge: HORA },
    rateLimit: {
      enabled: true,
      storage: "memory",
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-in/pin": { window: 60, max: 30 },
        "/get-session": false,
      },
    },
    advanced: {
      cookiePrefix: "sovier",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (sessao, ctx) => {
            const pessoa = db.select().from(schema.user).where(eq(schema.user.id, sessao.userId)).get();
            if (!pessoa?.ativo) return false;
            if (ctx?.path === "/sign-in/email" && !acharAparelho(db, ctx.getCookie(COOKIE_DO_APARELHO))) {
              await exigirCodigo(db, pessoa.id, ctx.headers?.get("x-codigo"), ctx.context.secret);
            }
          },
          after: async (sessao) => {
            db.update(schema.user).set({ vistoEm: new Date() }).where(eq(schema.user.id, sessao.userId)).run();
          },
        },
      },
    },
    plugins: [vigiarEntradas(db), entrarComPin(db), nextCookies()],
  });
}

const guardado = globalThis as unknown as { authSovier?: ReturnType<typeof criar> };

export function auth() {
  return (guardado.authSovier ??= criar());
}
