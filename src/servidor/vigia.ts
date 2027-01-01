import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import type { Banco } from "@/db/conexao";
import { acharAparelho, COOKIE_DO_APARELHO } from "./pin";

const JANELA = 15 * 60 * 1000;
export const TENTATIVAS_POR_EMAIL = 10;
/** Memória do servidor: basta para frear, e reiniciar não prende ninguém para fora. */
const tentativas = new Map<string, number[]>();

function contar(email: string, agora: number) {
  const recentes = (tentativas.get(email) ?? []).filter((t) => agora - t < JANELA);
  if (recentes.length >= TENTATIVAS_POR_EMAIL) return false;
  // Apagar antes de gravar põe o e-mail no fim da fila.
  tentativas.delete(email);
  tentativas.set(email, [...recentes, agora]);
  // Quem inventa um e-mail por tentativa não enche a memória: sai o mais antigo.
  if (tentativas.size > 1000) tentativas.delete(tentativas.keys().next().value!);
  return true;
}

/** Só o começo do e-mail vai para o registro. Dá para saber quem é, sem espalhar o endereço. */
const disfarcar = (email: string) => JSON.stringify(email.slice(0, 80).replace(/^(.{2}).*(@.*)$/, "$1…$2"));
const origem = (h?: Headers) => (h?.get("cf-connecting-ip") ?? h?.get("x-forwarded-for") ?? "desconhecida").slice(0, 60).replace(/[^\w.:, -]/g, "");
const emailDe = (corpo: unknown) => String((corpo as { email?: unknown } | undefined)?.email ?? "").trim().toLowerCase();

/**
 * O limite por endereço não segura quem usa muitos endereços. Este conta por e-mail, e só em aparelho desconhecido:
 * um ataque não tranca quem já usa o sistema. Toda entrada recusada fica no registro do servidor.
 */
export function vigiarEntradas(banco: Banco) {
  return {
    id: "vigia",
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === "/sign-in/email",
          handler: createAuthMiddleware(async (ctx) => {
            const email = emailDe(ctx.body);
            if (acharAparelho(banco, ctx.getCookie(COOKIE_DO_APARELHO)) || contar(email, Date.now())) return;
            console.warn(`Entrada recusada: MUITAS_TENTATIVAS, ${disfarcar(email)}, origem ${origem(ctx.headers)}`);
            throw new APIError("TOO_MANY_REQUESTS", { code: "ESPERE", message: "Muitas tentativas com este e-mail. Espere 15 minutos, ou entre por um aparelho que você já usa." });
          }),
        },
      ],
      after: [
        {
          matcher: (ctx) => ctx.path === "/sign-in/email" || ctx.path === "/sign-in/pin",
          handler: createAuthMiddleware(async (ctx) => {
            const volta = ctx.context.returned;
            if (ctx.context.newSession) {
              if (ctx.path === "/sign-in/email") tentativas.delete(emailDe(ctx.body));
              return;
            }
            if (!isAPIError(volta)) return;
            // Senha certa esperando o código do celular é o caminho normal.
            const codigo = volta.body?.code ?? volta.status;
            if (codigo === "PEDE_CODIGO") return;
            const quem = ctx.path === "/sign-in/pin" ? "pelo PIN" : disfarcar(emailDe(ctx.body));
            console.warn(`Entrada recusada: ${codigo}, ${quem}, origem ${origem(ctx.headers)}`);
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
