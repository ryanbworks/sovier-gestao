import Link from "next/link";

export default function PecaNaoEncontrada() {
  return (
    <main className="grid justify-items-center gap-3 px-5 py-20 text-center">
      <h1 className="titulo text-[27px]">Peça não encontrada</h1>
      <p className="text-cinza">O endereço pode estar errado.</p>
      <Link href="/produtos" className="botao botao-linha">
        Ver produtos
      </Link>
    </main>
  );
}
