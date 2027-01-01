import { auth } from "@/servidor/auth";

/** Formulário comum, sem depender de JavaScript: o botão funciona antes de a página terminar de carregar. */
export async function POST(pedido: Request) {
  // Outro site não pode derrubar quem está vendendo.
  const origem = pedido.headers.get("origin");
  if (origem && origem !== new URL(process.env.BETTER_AUTH_URL!).origin) return new Response(null, { status: 403 });
  const saida = await auth().api.signOut({ headers: pedido.headers, asResponse: true });
  const resposta = new Response(null, { status: 303, headers: { Location: "/entrar" } });
  for (const cookie of saida.headers.getSetCookie()) resposta.headers.append("set-cookie", cookie);
  return resposta;
}
