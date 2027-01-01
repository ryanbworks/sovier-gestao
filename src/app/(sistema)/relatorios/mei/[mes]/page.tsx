import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { Imprimir } from "@/componentes/Imprimir";
import { Logo } from "@/componentes/Logo";
import { diaDe, nomeDoMes, porExtenso } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { verLoja } from "@/dominio/loja";
import { mesesDoMei, mesValido } from "@/dominio/mei";
import { exigirPessoa } from "@/servidor/sessao";

export const metadata: Metadata = { title: "Fechamento do mês" };

export default async function Fechamento({ params }: PageProps<"/relatorios/mei/[mes]">) {
  await exigirPessoa();
  const { mes } = await params;
  if (!mesValido(mes)) notFound();
  const ano = Number(mes.slice(0, 4));
  const m = mesesDoMei(banco(), ano).find((x) => x.mes === mes)!;
  const loja = verLoja(banco());
  const hoje = diaDe(new Date());
  const parcial = hoje.startsWith(mes);

  return (
    <main className="mx-auto grid w-full max-w-240 items-start gap-6 px-4 pt-2 pb-6 md:px-8 md:pt-5 md:pb-12 lg:grid-cols-[minmax(0,560px)_300px] print:block print:p-0">
      <style>{"@media print { @page { size: A4; margin: 18mm } }"}</style>
      <Link href={hoje.startsWith(String(ano)) ? "/relatorios/mei" : `/relatorios/mei?ano=${ano}`} className="botao botao-limpo -ml-3 gap-2 justify-self-start pr-3.5 pl-2 lg:col-span-2 print:hidden">
        <Icone nome="voltar" />
        MEI
      </Link>

      <article className="grid gap-5 border border-linha p-5 md:p-7 print:border-0 print:p-0 print:text-black">
        <header className="grid gap-3">
          <Logo largura={110} />
          <div>
            <h1 className="text-[20px] font-bold">
              Vendas de {nomeDoMes(mes)} de {ano}
            </h1>
            <p className="mt-0.5 text-sm">{[loja.nome, loja.cnpj ? `CNPJ ${loja.cnpj}` : "CNPJ não preenchido", loja.cidade].filter(Boolean).join(" · ")}</p>
            {parcial && <p className="mt-1 font-bold text-ambar">Mês ainda aberto: soma até {porExtenso(hoje)}.</p>}
          </div>
        </header>
        <dl className="border-t border-linha-forte">
          <Linha nome="Vendido no sistema" valor={reais(m.vendido)} />
          <Linha nome="Devolvido às clientes" valor={m.devolvido ? `− ${reais(m.devolvido)}` : reais(0)} />
          <Linha nome="Vendido por fora do sistema" valor={reais(m.fora)} />
          <div className="flex items-baseline justify-between gap-3 pt-3.5">
            <dt className="font-bold">Total do mês</dt>
            <dd className="titulo text-[28px]">{reais(m.total)}</dd>
          </div>
        </dl>
        <div className="grid gap-4 border-t border-linha-forte pt-4 text-sm">
          <p>Para preencher à mão:</p>
          <Traco nome="Total com nota fiscal" />
          <Traco nome="Total sem nota fiscal" />
          <Traco nome="Local e data" />
          <Traco nome="Assinatura" />
        </div>
        <p className="text-sm">Guarde junto com as notas das compras do mês. Sem valor fiscal.</p>
      </article>

      <div className="grid gap-3.5 print:hidden">
        <Imprimir />
        <p className="text-sm text-cinza">Serve de base para o relatório mensal do MEI, que deve ser preenchido até o dia 20 do mês seguinte e guardado com as notas.</p>
        {!loja.cnpj && (
          <Link href="/configuracoes" className="text-sm font-bold underline underline-offset-3">
            Preencher o CNPJ da loja
          </Link>
        )}
        <a href="https://www.gov.br/pt-br/servicos/baixar-relatorio-mensal-de-receitas-brutas" target="_blank" rel="noreferrer" className="text-sm font-bold underline underline-offset-3">
          Modelo oficial no gov.br
        </a>
      </div>
    </main>
  );
}

function Linha({ nome, valor }: { nome: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-linha py-2.5">
      <dt>{nome}</dt>
      <dd className="font-bold whitespace-nowrap">{valor}</dd>
    </div>
  );
}

function Traco({ nome }: { nome: string }) {
  return (
    <p className="flex items-end gap-3">
      <span className="whitespace-nowrap">{nome}</span>
      <span aria-hidden="true" className="h-5 flex-1 border-b border-tinta" />
    </p>
  );
}
