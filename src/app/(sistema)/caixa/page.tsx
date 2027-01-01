import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Avatar } from "@/componentes/Avatar";
import { Icone } from "@/componentes/Icone";
import { verCaixa, type Caixa, type LinhaDoCaixa } from "@/dominio/caixa";
import { nomeDaForma } from "@/dominio/conta";
import { diaEHora } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { Abrir } from "./Abrir";
import { Operar } from "./Operar";

export const metadata: Metadata = { title: "Caixa" };

/** Só diz o dia quando não é hoje. */
function quando(data: Date) {
  const { dia, hora } = diaEHora(data);
  return dia === diaEHora(new Date()).dia ? `às ${hora}` : `em ${dia} às ${hora}`;
}

function resultado(caixa: Caixa) {
  const diferenca = caixa.contado! - caixa.esperado;
  return diferenca ? `${diferenca > 0 ? "sobraram" : "faltaram"} ${reais(Math.abs(diferenca))}` : "conferido, sem diferença";
}

export default async function PaginaDoCaixa({ searchParams }: PageProps<"/caixa">) {
  const pessoa = await exigirPessoa();
  const { volta: pedida } = await searchParams;
  const volta = pedida === "venda" ? "/venda" : pedida === "troca" ? "/venda/troca" : null;
  const caixa = verCaixa(banco());

  return (
    <main className="relative mx-auto flex w-full max-w-310 flex-col gap-5.5 px-4 pt-4 pb-6 md:px-8 md:pt-7.5 md:pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="titulo text-[27px] md:text-[30px]">Caixa</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-cinza">
            <span aria-hidden="true" className={`size-1.75 rounded-full ${caixa?.aberto ? "bg-verde-ponto" : "bg-[#7d7a72]"}`} />
            <b className={caixa?.aberto ? "text-verde" : "text-[#45433d]"}>{caixa?.aberto ? "Aberto" : "Fechado"}</b>
            {caixa &&
              (caixa.aberto
                ? `${quando(caixa.abertoEm)} por ${caixa.quemAbriu}`
                : `${quando(caixa.fechadoEm!)} por ${caixa.quemFechou} · ${resultado(caixa)}`)}
          </p>
        </div>
        <Avatar nome={pessoa.nome} />
      </div>

      {caixa?.aberto ? <Operar caixaId={caixa.id} esperado={caixa.esperado} /> : <Abrir ficou={caixa?.contado ?? null} volta={volta} />}
      {caixa && <Conta caixa={caixa} />}
    </main>
  );
}

function Conta({ caixa }: { caixa: Caixa }) {
  const maior = Math.max(1, ...caixa.formas.map((f) => f.valor));
  const numeros = [
    ["Saldo inicial", reais(caixa.inicial), "troco em dinheiro"],
    [
      "Vendas em dinheiro",
      reais(caixa.dinheiro.valor),
      caixa.suprimento ? `mais ${reais(caixa.suprimento)} de suprimento` : contar(caixa.dinheiro.vezes, "venda", "vendas"),
    ],
    ["Saídas", reais(-caixa.saidas), "sangrias e despesas"],
    caixa.aberto
      ? ["Dinheiro esperado na gaveta", reais(caixa.esperado), "saldo inicial + dinheiro − saídas"]
      : ["Dinheiro contado", reais(caixa.contado!), `esperado: ${reais(caixa.esperado)}`],
  ];
  return (
    <>
      {!caixa.aberto && (
        <div className="border-t border-linha pt-5.5">
          <h2 className="text-[17px] font-bold">Último caixa</h2>
          {caixa.observacao && <p className="mt-1 text-cinza">{caixa.observacao}</p>}
        </div>
      )}
      <dl className="grid grid-cols-2 border-y border-linha lg:grid-cols-4">
        {numeros.map(([nome, valor, ajuda], i) => (
          <div
            key={nome}
            className="border-linha py-3.5 max-lg:odd:border-r max-lg:odd:pr-3.5 max-lg:even:pl-3.5 max-lg:nth-[n+3]:border-t lg:pr-4 lg:not-first:border-l lg:not-first:pl-5"
          >
            <dt className="text-sm font-semibold">{nome}</dt>
            <dd className={i === 3 ? "titulo mt-1 text-[22px] md:text-2xl" : "mt-0.5 text-[20px] font-bold md:text-[23px]"}>{valor}</dd>
            <dd className="mt-0.5 text-sm text-cinza">{ajuda}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-x-11 gap-y-7.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <section>
          <h2 className="mb-1 text-[17px] font-bold">Recebido por forma de pagamento</h2>
          {caixa.formas.map((f) => (
            <div key={f.forma} className="flex items-center gap-3.5 border-b border-linha py-3.25">
              <span className="grid size-9 flex-none place-items-center rounded-full bg-menu text-[#45433d]">
                <Icone nome={f.forma} tamanho={18} />
              </span>
              <div className="grid min-w-0 flex-1 gap-1.5">
                <div className="flex justify-between font-bold">
                  <span>{nomeDaForma(f.forma)}</span>
                  <span>{reais(f.valor)}</span>
                </div>
                <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-areia">
                  <span className="block h-full rounded-full bg-tinta" style={{ width: `${(f.valor / maior) * 100}%` }} />
                </span>
                <span className="text-sm text-cinza">{contar(f.vezes, "pagamento", "pagamentos")}</span>
              </div>
            </div>
          ))}
          <div className="flex justify-between py-3.25">
            <span className="text-cinza">Total recebido neste caixa</span>
            <b>{reais(caixa.formas.reduce((t, f) => t + f.valor, 0))}</b>
          </div>
        </section>

        <section className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-bold">Movimentações do caixa</h2>
            {caixa.linhas.length > 0 && <span className="text-sm text-cinza">{contar(caixa.linhas.length, "lançamento", "lançamentos")}</span>}
          </div>
          {caixa.linhas.length ? (
            <Linhas linhas={caixa.linhas} />
          ) : (
            <div className="grid gap-1.5 px-5 py-12 text-center">
              <h3 className="text-[17px] font-bold">Nada lançado ainda</h3>
              <p className="text-cinza">As vendas entram aqui sozinhas. Sangria, despesa e suprimento você lança nos botões do topo.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

const TH = "border-b border-linha-forte px-3 py-2.5 text-left text-sm font-semibold text-cinza first:pl-0 last:pr-0";
const TD = "border-b border-linha px-3 py-3 first:pl-0 last:pr-0";
const TIPOS: Record<LinhaDoCaixa["tipo"], string> = { venda: "Venda", troca: "Troca", suprimento: "Suprimento", sangria: "Sangria", despesa: "Despesa" };

function Linhas({ linhas }: { linhas: LinhaDoCaixa[] }) {
  return (
    <table className="relative w-full border-separate border-spacing-0">
      <thead className="max-md:sr-only">
        <tr>
          <th scope="col" className={TH}>Hora</th>
          <th scope="col" className={TH}>Tipo</th>
          <th scope="col" className={TH}>Descrição</th>
          <th scope="col" className={TH}>Forma</th>
          <th scope="col" className={`${TH} text-right`}>Valor</th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l) => {
          const sai = l.valor < 0;
          return (
            <tr key={l.chave} className="hover:bg-painel">
              <td className={`${TD} align-top text-cinza`}>{diaEHora(l.criadoEm).hora}</td>
              <td className={`${TD} align-top font-semibold max-md:hidden ${sai ? "text-ambar" : "text-[#45433d]"}`}>
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className={`size-1.75 rounded-full ${l.desfeita ? "bg-[#7d7a72]" : sai ? "bg-ambar-ponto" : "bg-verde-ponto"}`} />
                  {TIPOS[l.tipo]}
                </span>
              </td>
              <td className={`${TD} align-top`}>
                {l.vendaId ? (
                  <Link href={`/venda/${l.vendaId}`} className="font-bold underline-offset-3 hover:underline max-md:underline">
                    {l.descricao}
                  </Link>
                ) : (
                  <b>{l.descricao}</b>
                )}
                {l.desfeita && <span className="text-cinza"> desfeita</span>}
                <span className="block text-sm text-cinza">
                  <span className="md:hidden">{nomeDaForma(l.forma)} · </span>
                  {l.pessoa}
                </span>
              </td>
              <td className={`${TD} align-top text-cinza max-md:hidden`}>{nomeDaForma(l.forma)}</td>
              <td className={`${TD} text-right align-top font-bold whitespace-nowrap ${l.desfeita ? "font-normal text-cinza line-through" : ""}`}>
                {sai ? "" : "+ "}
                {reais(l.valor)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
