import Link from "next/link";
import { Icone } from "@/componentes/Icone";

export function CaixaFechado({ volta }: { volta: string }) {
  return (
    <main className="grid justify-items-center gap-3 px-5 py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-menu">
        <Icone nome="cadeado" />
      </span>
      <h1 className="titulo text-[27px]">O caixa está fechado</h1>
      <p className="max-w-[40ch] text-cinza">Conte o dinheiro da gaveta e abra o caixa. Depois você já volta para a {volta}.</p>
      <Link href={`/caixa?volta=${volta}`} className="botao botao-cheio min-h-12.5">
        Abrir caixa
      </Link>
    </main>
  );
}
