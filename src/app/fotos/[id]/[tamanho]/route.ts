import { lerFoto } from "@/servidor/fotos";
import { pessoaAtual } from "@/servidor/sessao";

export async function GET(_: Request, { params }: RouteContext<"/fotos/[id]/[tamanho]">) {
  if (!(await pessoaAtual())) return new Response(null, { status: 401 });
  const { id, tamanho } = await params;
  const foto = await lerFoto(id, tamanho);
  if (!foto) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(foto), {
    // Foto nova ganha outro endereço, então esta nunca muda.
    headers: { "content-type": "image/webp", "cache-control": "private, max-age=31536000, immutable" },
  });
}
