import Link from "next/link";
import { Icone } from "@/componentes/Icone";
import { Foto } from "@/componentes/Peca";
import { nomeDaForma } from "@/dominio/conta";
import { quando } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import type { mudancasDoLote } from "@/dominio/estoque";
import type { Troca } from "@/dominio/trocas";
import { DesfazerTroca } from "./DesfazerTroca";

export function Feita({ troca: t, estoque }: { troca: Troca; estoque: ReturnType<typeof mudancasDoLote> }) {
  return (
    <main className="mx-auto w-full max-w-130 md:py-8">
      <div className="bg-tinta px-6.5 pt-6.5 pb-6 text-white">
        <p role="status" className="flex items-center gap-2.5 font-bold text-verde-claro">
          <Icone nome="certo" tamanho={19} />
          {t.leva.length ? "Troca concluída" : "Devolução concluída"}
        </p>
        <h1 className="titulo mt-2 text-[34px]">{t.diferenca ? reais(Math.abs(t.diferenca)) : "Sem diferença"}</h1>
        <p className="mt-1.5 text-linha-forte">
          {t.diferenca > 0 ? `Recebido em ${nomeDaForma(t.forma!)}` : t.diferenca < 0 ? "Faça o Pix desse valor para a cliente" : "Nada a pagar"} · {quando(t.criadoEm)} · {t.pessoa}
        </p>
      </div>
      <div className="grid gap-4.5 px-6.5 py-5.5 md:border md:border-t-0 md:border-linha">
        <div>
          <h2 className="mb-1 text-sm font-semibold text-cinza">Estoque atualizado</h2>
          {estoque.map((m) => (
            <div key={m.varianteId} className="flex items-center gap-3 border-b border-linha py-2.25">
              <Foto id={m.foto} tamanho="p" className="h-10.5 w-8.5" />
              <div className="min-w-0 flex-1">
                <div className="font-bold">{m.nome}</div>
                <div className="text-sm text-cinza">
                  {m.tamanho} · {m.cor}
                </div>
              </div>
              <b className="whitespace-nowrap">
                {m.saldo - m.quantidade} → {m.saldo}
              </b>
            </div>
          ))}
          {!estoque.length && !t.defeito && <p className="py-2">Nada mudou no estoque.</p>}
          {t.defeito && <p className="pt-3 font-semibold text-ambar">{t.volta.map((v) => `${v.nome} ${v.tamanho}`).join(", ")}: fora da venda, com defeito.</p>}
        </div>
        <div className="grid gap-2">
          <Link href="/venda" className="botao botao-cheio min-h-13">
            Nova venda
          </Link>
          <Link href={`/venda/${t.vendaId}`} className="botao botao-linha min-h-12">
            <Icone nome="impressora" tamanho={18} />
            Comprovante
          </Link>
          {t.podeDesfazer && <DesfazerTroca id={t.id} vai={`/venda/${t.vendaId}`} />}
        </div>
      </div>
    </main>
  );
}
