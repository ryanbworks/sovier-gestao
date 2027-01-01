import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { Foto } from "@/componentes/Peca";
import { caixaAberto } from "@/dominio/caixa";
import { quando } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { mudancasDoLote } from "@/dominio/estoque";
import { listarProdutos } from "@/dominio/produtos";
import { listarVendas } from "@/dominio/relatorios";
import { itensComACliente, verTroca } from "@/dominio/trocas";
import { verVenda } from "@/dominio/vendas";
import { exigirPessoa } from "@/servidor/sessao";
import { CaixaFechado } from "../CaixaFechado";
import { BuscarCompra } from "./BuscarCompra";
import { Feita } from "./Feita";
import { Trocar } from "./Trocar";

export const metadata: Metadata = { title: "Troca ou devolução" };

const PASSO = 30;
const um = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor) ?? "";

export default async function Troca({ searchParams }: PageProps<"/venda/troca">) {
  await exigirPessoa();
  if (!caixaAberto(banco())) return <CaixaFechado volta="troca" />;
  const p = await searchParams;
  const feita = Number(um(p.feita)) ? verTroca(banco(), Number(um(p.feita))) : null;
  if (feita && !feita.desfeitaEm) return <Feita troca={feita} estoque={mudancasDoLote(banco(), feita.lote)} />;
  const venda = Number(um(p.venda)) ? verVenda(banco(), Number(um(p.venda))) : null;

  if (venda?.podeTrocar) {
    const pecas = listarProdutos(banco())
      .filter((x) => !x.fora)
      .map(({ id, nome, categoria, preco, foto, cores, total, variantes }) => ({ id, nome, categoria, preco, foto, cores, total, variantes }))
      .toSorted((a, b) => Number(!a.total) - Number(!b.total));
    const compra = {
      id: venda.id,
      resumo: `${quando(venda.criadoEm)} · ${reais(venda.total)} · ${venda.pessoa}`,
      itens: itensComACliente(banco(), [venda.id]).get(venda.id)!.map(({ origem, varianteId, valores, produtoId, nome, foto, tamanho, cor }) => ({ origem, varianteId, valores, produtoId, nome, foto, tamanho, cor })),
    };
    return <Trocar key={venda.id} compra={compra} pecas={pecas} />;
  }

  const busca = um(p.q).trim();
  const ver = Math.min(Math.max(Number(um(p.ver)) || PASSO, PASSO), 500);
  const { linhas, temMais } = listarVendas(banco(), { busca, limite: ver });
  const comEla = itensComACliente(banco(), linhas.map((l) => l.id));
  const compras = linhas.filter((l) => comEla.get(l.id)!.length);

  return (
    <main className="mx-auto flex w-full max-w-220 flex-col gap-5 px-4 pt-4 pb-6 md:px-7 md:pt-6.5 md:pb-10">
      <Cabecalho />
      <h2 className="-mb-2 text-[17px] font-bold">Qual foi a compra?</h2>
      <BuscarCompra />
      {compras.length ? (
        <ul aria-label="Compras">
          {compras.map((v) => (
            <li key={v.id} className="border-b border-linha">
              <Link href={`/venda/troca?venda=${v.id}`} className="flex items-center gap-3.5 px-1.5 py-2.5 hover:bg-painel">
                <Foto id={v.foto} tamanho="p" className="h-12.5 w-10" />
                <span className="min-w-0 flex-1">
                  <b className="block">{comEla.get(v.id)!.map((i) => `${i.nome} ${i.tamanho}${i.valores.length > 1 ? ` (${i.valores.length})` : ""}`).join(", ")}</b>
                  <span className="text-sm text-cinza">
                    nº {v.id} · {quando(v.criadoEm)}
                  </span>
                </span>
                <b className="whitespace-nowrap">{reais(v.total + v.diferenca)}</b>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-1.5 px-5 py-12 text-center">
          <h3 className="text-[17px] font-bold">Nenhuma compra encontrada</h3>
          <p className="text-cinza">{busca ? "Tente o número do comprovante ou o nome da peça." : "As vendas aparecem aqui para trocar ou devolver."}</p>
        </div>
      )}
      {temMais && (
        <Link href={`/venda/troca?${new URLSearchParams({ ...(busca && { q: busca }), ver: String(ver + PASSO) })}`} scroll={false} className="botao botao-linha self-center">
          Ver mais antigas
        </Link>
      )}
    </main>
  );
}

function Cabecalho() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2.5">
      <div>
        <h1 className="titulo text-[27px] md:text-[30px]">Troca ou devolução</h1>
        <p className="mt-1.5 text-cinza">Vale o preço que a cliente pagou, já com o desconto daquele dia.</p>
      </div>
      <Link href="/venda" className="botao botao-linha max-md:hidden">
        <Icone nome="voltar" tamanho={18} />
        Voltar para a venda
      </Link>
    </div>
  );
}
