import { NextResponse, type NextRequest } from "next/server";

/**
 * Diz ao navegador que só roda o que veio deste sistema: cada página leva um número sorteado, e script sem ele não roda.
 * Assim, mesmo que um texto malicioso escape para a tela, ele não faz nada.
 */
export function proxy(pedido: NextRequest) {
  // A Cloudflare conta se a pessoa abriu sem o cadeado. Aí ela vai para o mesmo lugar, com ele.
  if (pedido.headers.get("cf-visitor")?.includes('"http"')) {
    return NextResponse.redirect(`https://${pedido.headers.get("host")}${pedido.nextUrl.pathname}${pedido.nextUrl.search}`, 308);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const regras = [
    "default-src 'self'",
    // O leitor de código de barras é em WebAssembly. O modo de desenvolvimento do React precisa de eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const cabecalhos = new Headers(pedido.headers);
  cabecalhos.set("x-nonce", nonce);
  cabecalhos.set("Content-Security-Policy", regras);
  const resposta = NextResponse.next({ request: { headers: cabecalhos } });
  resposta.headers.set("Content-Security-Policy", regras);
  return resposta;
}

export const config = { matcher: ["/((?!api|fotos|leitor|_next/static|_next/image|icon.svg).*)"] };
