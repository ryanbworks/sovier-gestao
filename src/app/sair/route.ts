import { auth } from "@/servidor/auth";

/** Formulário comum, sem depender de JavaScript: o botão funciona antes de a página terminar de carregar. */
export async function POST(pedido: Request) {
  const saida = await auth().api.signOut({ headers: pedido.headers, asResponse: true });
  const resposta = new Response(null, { status: 303, headers: { Location: "/entrar" } });
  for (const cookie of saida.headers.getSetCookie()) resposta.headers.append("set-cookie", cookie);
  return resposta;
}
