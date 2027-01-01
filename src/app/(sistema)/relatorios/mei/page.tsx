import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { banco } from "@/db/conexao";
import { Copiar } from "@/componentes/Copiar";
import { Icone } from "@/componentes/Icone";
import { Numeros } from "@/componentes/Numeros";
import { nomeDoMes } from "@/dominio/data";
import { paraCampo, reais } from "@/dominio/dinheiro";
import { anosDoMei, verMei, type Mei, type MesDoMei } from "@/dominio/mei";
import { exigirPessoa } from "@/servidor/sessao";
import { Cabecalho } from "../Cabecalho";
import { PorFora } from "./PorFora";

export const metadata: Metadata = { title: "MEI" };

const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1);
const PONTO = { ok: "bg-verde-ponto", atencao: "bg-ambar-ponto", passou: "bg-vermelho-ponto", "passou-muito": "bg-vermelho-ponto" };

function recado(m: Mei): { titulo: string; texto: string } {
  const passou = reais(m.total - m.teto);
  if (m.situacao === "passou-muito") return { titulo: `Passou ${passou} do limite, mais de 20%`, texto: `Nesse caso, a loja deixa de ser MEI desde janeiro de ${m.ano}. Fale com o contador o quanto antes.` };
  if (m.situacao === "passou") return { titulo: `Passou ${passou} do limite`, texto: `Até 20% acima, a loja deixa de ser MEI em janeiro de ${m.ano + 1} e paga imposto sobre a diferença. Fale com o contador.` };
  if (m.situacao === "atencao" && m.previsao !== null) return { titulo: "No ritmo atual, vai passar do limite", texto: `O ano deve fechar perto de ${reais(m.previsao)}. Fale com o contador antes de passar.` };
  if (m.situacao === "atencao") return { titulo: "Mais de 80% do limite já foi usado", texto: "Acompanhe de perto e fale com o contador antes de passar." };
  if (!m.corrente) return { titulo: "Ficou dentro do limite", texto: `Sobraram ${reais(m.falta)}.` };
  return { titulo: "Dentro do limite", texto: m.previsao === null ? "A previsão do ano aparece depois de dois meses fechados com venda." : `No ritmo atual, o ano fecha perto de ${reais(m.previsao)}.` };
}

export default async function PaginaDoMei({ searchParams }: PageProps<"/relatorios/mei">) {
  const pessoa = await exigirPessoa();
  const db = banco();
  const anos = anosDoMei(db);
  const pedido = Number((await searchParams).ano);
  const m = verMei(db, anos.includes(pedido) ? pedido : anos[0]);
  const aviso = recado(m);
  const mostraPrevisao = m.previsao !== null && m.total < m.teto && m.previsao > m.total;
  const parte = (valor: number) => Math.min(100, Math.max(0, (valor / m.teto) * 100));
  const meses = m.meses.toReversed();

  return (
    <main className="mx-auto flex w-full max-w-310 flex-col gap-5.5 px-4 pt-4 pb-6 md:gap-7 md:px-8 md:pt-7.5 md:pb-12">
      <Cabecalho aba="mei" texto="Limite de vendas do ano e fechamento do mês" nome={pessoa.nome}>
        <nav aria-label="Ano" className="flex flex-wrap gap-1.5">
          {anos.map((ano) => (
            <Link key={ano} href={ano === anos[0] ? "/relatorios/mei" : `/relatorios/mei?ano=${ano}`} scroll={false} aria-current={ano === m.ano ? "true" : undefined} className="chip md:min-h-11">
              {ano}
            </Link>
          ))}
        </nav>
      </Cabecalho>

      <section aria-label={`Limite de ${m.ano}`} className="grid gap-5">
        <div className="grid gap-3">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className={`mt-2 size-2.25 flex-none rounded-full ${PONTO[m.situacao]}`} />
            <div>
              <h2 className="text-[19px] font-bold">{aviso.titulo}</h2>
              <p className="mt-0.5 max-w-[68ch] text-cinza">{aviso.texto.replaceAll("R$ ", "R$\u00a0")}</p>
            </div>
          </div>
          <div
            role="img"
            aria-label={`${reais(m.total)} de ${reais(m.teto)}, ${Math.round((m.total / m.teto) * 100)}% do limite`}
            className="relative h-3 overflow-hidden rounded-full bg-areia"
          >
            {mostraPrevisao && <span className="absolute inset-y-0 left-0 bg-[#c9c6bb]" style={{ width: `${parte(m.previsao!)}%` }} />}
            <span className="absolute inset-y-0 left-0 rounded-full bg-tinta" style={{ width: `${parte(m.total)}%` }} />
          </div>
          {mostraPrevisao && (
            <p aria-hidden="true" className="flex gap-4.5 text-sm text-cinza">
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-tinta" />
                Vendido
              </span>
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-[#c9c6bb]" />
                Previsão até dezembro
              </span>
            </p>
          )}
        </div>
        <Numeros
          itens={[
            { nome: `Vendido em ${m.ano}`, valor: reais(m.total), ajuda: `${((m.total / m.teto) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do limite`, destaque: true },
            { nome: "Limite do ano", valor: reais(m.teto), ajuda: "para continuar MEI" },
            m.corrente
              ? { nome: "Ainda cabe", valor: reais(m.falta), ajuda: m.meses.length === 12 ? "até o fim de dezembro" : `cerca de ${reais(m.porMes!)} por mês até dezembro` }
              : { nome: "Sobrou", valor: reais(m.falta), ajuda: "do limite do ano" },
            m.corrente
              ? { nome: "Previsão do ano", valor: m.previsao === null ? "Ainda não dá" : reais(m.previsao), ajuda: m.previsao === null ? "faltam meses fechados" : "pela média dos meses fechados" }
              : { nome: "Declaração anual", valor: "31 de maio", ajuda: `prazo, em ${m.ano + 1}` },
          ]}
        />
      </section>

      <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <h2 className="text-[17px] font-bold">Mês a mês</h2>
        <Meses meses={meses} />
      </section>

      <div className="grid gap-x-11 gap-y-7.5 lg:grid-cols-2">
        <section>
          <h2 className="text-[17px] font-bold">Vendas por fora do sistema</h2>
          <p className="mt-0.75 max-w-[60ch] text-cinza">O limite conta tudo o que entra no CNPJ. Anote aqui o que venderam antes de usar o sistema ou sem registrar nele.</p>
          <PorFora key={m.ano} meses={meses.map((x) => ({ mes: x.mes, nome: maiuscula(nomeDoMes(x.mes)), fora: x.fora }))} />
        </section>
        <section>
          <h2 className="text-[17px] font-bold">Declaração anual de {m.ano}</h2>
          <p className="mt-0.75 max-w-[60ch] text-cinza">
            {m.corrente ? `Este é o total até agora. A declaração é feita no começo de ${m.ano + 1}, com prazo em 31 de maio.` : `Este é o valor das vendas do ano para informar na declaração, até 31 de maio de ${m.ano + 1}.`}
          </p>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <span className="titulo text-[28px]">{reais(m.total)}</span>
            {!m.corrente && <Copiar texto={paraCampo(m.total)} nome="Copiar valor" feito={`${paraCampo(m.total)} copiado`} />}
          </div>
        </section>
      </div>

      <section className="border-t border-linha pt-4.5 text-sm text-cinza">
        <h2 className="font-bold text-tinta">Como a conta é feita</h2>
        <p className="mt-1 max-w-[80ch]">
          Entram as vendas concluídas, com o frete cobrado da cliente, e as vendas por fora. Saem as devoluções, no mês em que aconteceram. Se o CNPJ foi aberto em {m.ano}, o limite é menor, proporcional aos meses. Confira os valores com o contador antes de declarar.
        </p>
      </section>
    </main>
  );
}

const TH = "border-b border-linha-forte px-3 py-2.5 text-right text-sm font-semibold whitespace-nowrap text-cinza first:pl-0 first:text-left last:pr-0";
const TD = "border-b border-linha px-3 py-2 text-right whitespace-nowrap first:pl-0 first:text-left last:pr-0";
const ouTraco = (valor: number, sinal = ""): ReactNode => (valor ? `${sinal}${reais(valor)}` : <span className="text-cinza">R$ 0,00</span>);

function Meses({ meses }: { meses: MesDoMei[] }) {
  return (
    <>
      <ul className="border-t border-linha md:hidden">
        {meses.map((x) => (
          <li key={x.mes} className="border-b border-linha">
            <Link href={`/relatorios/mei/${x.mes}`} className="flex min-h-14 items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <b className="block">{maiuscula(nomeDoMes(x.mes))}</b>
                {(x.devolvido > 0 || x.fora > 0) && (
                  <span className="text-sm text-cinza">{[x.devolvido && `− ${reais(x.devolvido)} devolvidos`, x.fora && `${reais(x.fora)} por fora`].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              <b className="whitespace-nowrap">{reais(x.total)}</b>
              <span className="rotate-180 text-cinza">
                <Icone nome="voltar" tamanho={18} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              {["Mês", "No sistema", "Devolvido", "Por fora", "Total"].map((t) => (
                <th key={t} scope="col" className={TH}>
                  {t}
                </th>
              ))}
              <th scope="col" className={TH}>
                <span className="sr-only">Fechamento</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {meses.map((x) => (
              <tr key={x.mes} className="hover:bg-painel">
                <th scope="row" className={`${TD} font-bold`}>
                  {maiuscula(nomeDoMes(x.mes))}
                </th>
                <td className={TD}>{ouTraco(x.vendido)}</td>
                <td className={TD}>{ouTraco(x.devolvido, "− ")}</td>
                <td className={TD}>{ouTraco(x.fora)}</td>
                <td className={`${TD} font-bold`}>{reais(x.total)}</td>
                <td className={TD}>
                  <Link href={`/relatorios/mei/${x.mes}`} aria-label={`Fechamento de ${nomeDoMes(x.mes)}`} className="botao botao-linha min-h-9.5 px-4 text-sm">
                    Fechamento
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
