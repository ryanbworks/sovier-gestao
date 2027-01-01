import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Avatar } from "@/componentes/Avatar";
import { Busca } from "@/componentes/Busca";
import { Icone } from "@/componentes/Icone";
import { Numeros } from "@/componentes/Numeros";
import { Foto } from "@/componentes/Peca";
import { diaDe, diaEHora, nomeDoMes } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { verLoja } from "@/dominio/loja";
import { listarVendas, maisVendidos, mesesAnteriores, periodo, porForma, resumo, type LinhaDeVenda } from "@/dominio/relatorios";
import { contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { OutroMes } from "./OutroMes";

export const metadata: Metadata = { title: "Relatórios" };

const PASSO = 50;
const um = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor) ?? "";
const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1);

export default async function Relatorios({ searchParams }: PageProps<"/relatorios">) {
  const pessoa = await exigirPessoa();
  const p = await searchParams;
  const db = banco();
  const mesAtual = diaDe(new Date()).slice(0, 7);
  const per = periodo(um(p.periodo) || mesAtual);
  const busca = um(p.q).trim();
  const ver = Math.min(Math.max(Number(um(p.ver)) || PASSO, PASSO), 2000);

  const r = resumo(db, per);
  const formas = porForma(db, per);
  const maior = Math.max(1, ...formas.map((f) => f.valor));
  const recebido = formas.reduce((t, f) => t + Math.max(0, f.valor), 0);
  const top = maisVendidos(db, per, 10);
  const { linhas, temMais } = listarVendas(db, { ...per, busca, limite: ver });
  const deQuando = per.chave === "hoje" ? "de hoje" : per.chave === "7dias" ? "dos últimos 7 dias" : `de ${per.nome}`;
  const emQuando = per.chave === "hoje" ? "hoje" : per.chave === "7dias" ? "em 7 dias" : `em ${per.nome}`;

  const endereco = (mudanca: Record<string, string | undefined>) => {
    const partes = { periodo: per.chave === mesAtual ? undefined : per.chave, q: busca, ...mudanca };
    const texto = new URLSearchParams(Object.entries(partes).filter((x): x is [string, string] => !!x[1])).toString();
    return texto ? `/relatorios?${texto}` : "/relatorios";
  };
  const meses = mesesAnteriores(db).map((mes) => ({ mes, nome: `${maiuscula(nomeDoMes(mes))}${mes.slice(0, 4) === mesAtual.slice(0, 4) ? "" : ` de ${mes.slice(0, 4)}`}` }));

  return (
    <main className="mx-auto flex w-full max-w-310 flex-col gap-5.5 px-4 pt-4 pb-6 md:gap-7 md:px-8 md:pt-7.5 md:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
        <div className="flex flex-1 items-center justify-between">
          <div>
            <h1 className="titulo text-[27px] md:text-[30px]">Relatórios</h1>
            <p className="mt-1.5 text-cinza">Vendas da {verLoja(db).nome}</p>
          </div>
          <Avatar nome={pessoa.nome} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <nav aria-label="Período" className="flex gap-1.5">
            {[["hoje", "Hoje"], ["7dias", "7 dias"], [mesAtual, maiuscula(nomeDoMes(mesAtual))]].map(([chave, nome]) => (
              <Link key={chave} href={endereco({ periodo: chave === mesAtual ? undefined : chave, q: undefined })} scroll={false} aria-current={per.chave === chave ? "true" : undefined} className="chip md:min-h-11">
                {nome}
              </Link>
            ))}
          </nav>
          {meses.length > 0 && <OutroMes meses={meses} atual={per.chave} />}
        </div>
      </div>

      <Numeros
        itens={[
          { nome: "Faturamento", valor: reais(r.faturamento), ajuda: r.devolvido ? <>{per.texto}, já sem <span className="whitespace-nowrap">{reais(r.devolvido)}</span> devolvidos</> : per.texto, destaque: true },
          { nome: "Vendas", valor: String(r.vendas), ajuda: "concluídas" },
          { nome: "Ticket médio", valor: reais(r.ticket), ajuda: "valor por venda" },
          { nome: "Lucro das peças", valor: reais(r.lucro), ajuda: "vendido menos o custo, sem o frete" },
        ]}
      />

      <div className="grid gap-x-11 gap-y-7.5 lg:grid-cols-2">
        <section>
          <h2 className="mb-1 text-[17px] font-bold">Formas de pagamento</h2>
          {formas.map((f) => (
            <div key={f.forma} className="flex items-center gap-3.5 border-b border-linha py-3">
              <span className="grid size-9 flex-none place-items-center rounded-full bg-menu text-[#45433d]">
                <Icone nome={f.forma} tamanho={18} />
              </span>
              <div className="grid min-w-0 flex-1 gap-1.5">
                <div className="flex justify-between font-bold">
                  <span>{f.nome}</span>
                  <span>{reais(f.valor)}</span>
                </div>
                <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-areia">
                  <span className="block h-full rounded-full bg-tinta transition-transform duration-400 ease-sai motion-reduce:transition-none" style={{ transform: `translateX(${(Math.max(0, f.valor) / maior - 1) * 100}%)` }} />
                </span>
                <span className="text-sm text-cinza">
                  {recebido > 0 && f.valor >= 0 && `${((f.valor / recebido) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do recebido · `}
                  {contar(f.vezes, "pagamento", "pagamentos")}
                </span>
              </div>
            </div>
          ))}
        </section>
        <section>
          <h2 className="mb-1.5 text-[17px] font-bold">Mais vendidos {emQuando}</h2>
          {top.length ? (
            <ol>
              {top.map((x) => (
                <li key={x.id} className="flex items-center gap-3.5 border-b border-linha py-2.25">
                  <Foto id={x.foto} tamanho="p" className="h-12 w-9.5" />
                  <span className="min-w-0 flex-1 md:flex md:items-center md:justify-between md:gap-3">
                    <b className="block">{x.nome}</b>
                    <span className="text-cinza max-md:text-sm">{reais(x.valor)}</span>
                  </span>
                  <b className="min-w-12 text-right">{x.quantidade} pç</b>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-6 text-cinza">Nenhuma peça vendida {emQuando}.</p>
          )}
        </section>
      </div>

      <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="text-[17px] font-bold">Vendas {deQuando}</h2>
          <Busca key={per.chave} rotulo="Filtrar vendas" dica="Peça, forma, pessoa ou número" className="md:w-77.5" />
        </div>
        {linhas.length ? (
          <Vendas linhas={linhas} />
        ) : (
          <div className="grid gap-1.5 px-5 py-12 text-center">
            <h3 className="text-[17px] font-bold">{busca ? "Nenhuma venda com esse filtro" : `Nenhuma venda ${deQuando}`}</h3>
            <p className="text-cinza">{busca ? "Tente o nome da peça, a forma de pagamento ou quem vendeu." : "Escolha outro período."}</p>
          </div>
        )}
        {temMais && (
          <Link href={endereco({ ver: String(ver + PASSO) })} scroll={false} className="botao botao-linha mt-2 justify-self-center">
            Ver mais
          </Link>
        )}
      </section>
    </main>
  );
}

const TH = "border-b border-linha-forte px-3 py-2.5 text-left text-sm font-semibold whitespace-nowrap text-cinza first:pl-0 last:pr-0";
const TD = "border-b border-linha px-3 py-2.75 align-top first:pl-0 last:pr-0";

function Data({ data }: { data: Date }) {
  const { dia, hora } = diaEHora(data);
  return (
    <>
      {diaDe(data) !== diaDe(new Date()) && `${dia} `}
      {hora}
    </>
  );
}

function Total({ v }: { v: LinhaDeVenda }) {
  return (
    <>
      <b className="whitespace-nowrap">{reais(v.total)}</b>
      {v.trocas > 0 && (
        <span className="block text-sm whitespace-nowrap text-cinza">{v.diferenca ? `${v.diferenca > 0 ? "+ " : ""}${reais(v.diferenca)} na troca` : "teve troca"}</span>
      )}
    </>
  );
}

function Vendas({ linhas }: { linhas: LinhaDeVenda[] }) {
  return (
    <>
      <ul className="border-t border-linha md:hidden">
        {linhas.map((v) => (
          <li key={v.id} className="border-b border-linha">
            <Link href={`/venda/${v.id}`} className="flex gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <b className="block">{v.pecas}</b>
                <span className="text-sm text-cinza">
                  nº {v.id} · <Data data={v.criadoEm} /> · {v.formas} · {v.pessoa}
                </span>
              </span>
              <span className="text-right">
                <Total v={v} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full min-w-215 border-separate border-spacing-0">
          <thead>
            <tr>
              <th scope="col" className={TH}>Venda</th>
              <th scope="col" className={TH}>Hora</th>
              <th scope="col" className={TH}>Peças</th>
              <th scope="col" className={TH}>Pagamento</th>
              <th scope="col" className={TH}>Quem vendeu</th>
              <th scope="col" className={`${TH} text-right`}>Desconto</th>
              <th scope="col" className={`${TH} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((v) => (
              <tr key={v.id} className="hover:bg-painel">
                <td className={`${TD} whitespace-nowrap`}>
                  <Link href={`/venda/${v.id}`} className="font-bold underline-offset-3 hover:underline">
                    nº {v.id}
                  </Link>
                </td>
                <td className={`${TD} whitespace-nowrap text-cinza`}>
                  <Data data={v.criadoEm} />
                </td>
                <td className={TD}>{v.pecas}</td>
                <td className={`${TD} text-cinza`}>{v.formas}</td>
                <td className={`${TD} text-cinza`}>{v.pessoa}</td>
                <td className={`${TD} text-right whitespace-nowrap text-cinza`}>{v.desconto ? `− ${reais(v.desconto)}` : ""}</td>
                <td className={`${TD} text-right`}>
                  <Total v={v} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
