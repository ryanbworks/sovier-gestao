import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import { ENTREGAS, nomeDaForma } from "@/dominio/conta";
import { diaEHora } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { verVenda, type Venda } from "@/dominio/vendas";
import { exigirPessoa } from "@/servidor/sessao";
import { DesfazerVenda } from "../Desfazer";
import { Imprimir } from "./Imprimir";

export const metadata: Metadata = { title: "Comprovante" };

/** Abre o WhatsApp com o texto pronto. Quem escolhe a conversa e envia é a pessoa. */
function linkDoWhatsApp(v: Venda, dia: string) {
  const texto = [
    `*Loja Sovier* · Venda nº ${v.id}, ${dia}`,
    "",
    ...v.itens.map((i) => `${i.quantidade}x ${i.nome}, ${i.tamanho} ${i.cor}: ${reais(i.preco * i.quantidade)}`),
    ...(v.desconto ? [`Desconto: − ${reais(v.desconto)}`] : []),
    ...(v.frete ? [`Frete: ${reais(v.frete)}`] : []),
    `*Total: ${reais(v.total)}*`,
    `Pago em ${v.pagamentos.map((p) => nomeDaForma(p.forma)).join(" e ")}.`,
    "",
    "Obrigada pela compra!",
  ].join("\n");
  const numero = (v.cliente ?? "").replace(/\D/g, "");
  const destino = numero.length === 10 || numero.length === 11 ? `55${numero}` : "";
  return `https://wa.me/${destino}?text=${encodeURIComponent(texto)}`;
}

export default async function Comprovante({ params }: PageProps<"/venda/[id]">) {
  await exigirPessoa();
  const id = Number((await params).id);
  const venda = Number.isInteger(id) ? verVenda(banco(), id) : null;
  if (!venda) notFound();
  const { dia, hora } = diaEHora(venda.criadoEm);

  return (
    <main className="mx-auto grid w-full max-w-240 items-start gap-6 px-4 pt-2 pb-6 md:px-8 md:pt-5 md:pb-12 lg:grid-cols-[minmax(0,400px)_300px] print:block print:p-0">
      {/* Bobina de 80 mm ou folha comum: o comprovante cabe na largura das duas. */}
      <style>{"@media print { @page { margin: 4mm } }"}</style>
      <Link href="/caixa" className="botao botao-limpo -ml-3 gap-2 justify-self-start pr-3.5 pl-2 lg:col-span-2 print:hidden">
        <Icone nome="voltar" />
        Caixa
      </Link>

      <article className="grid gap-4 border border-linha p-6 print:max-w-[72mm] print:border-0 print:p-0 print:text-black">
        <header className="grid justify-items-center gap-1 text-center">
          <Logo largura={110} />
          <p className="mt-1 text-sm">Av. Dr. Francisco Correia, 658, Centro. São Lourenço da Mata, PE</p>
          <h1 className="mt-2 text-[17px] font-bold">Venda nº {venda.id}</h1>
          <p className="text-sm">
            {dia} às {hora}. Atendimento: {venda.pessoa}
          </p>
          {venda.desfeitaEm && <p className="font-bold text-vermelho">Venda desfeita</p>}
        </header>
        <ul className="grid gap-2.5 border-y border-dashed border-[#9a978e] py-3">
          {venda.itens.map((i) => (
            <li key={i.varianteId} className="flex justify-between gap-3">
              <span>
                <b>{i.nome}</b>
                <span className="block text-sm">
                  {i.tamanho} · {i.cor}, {i.quantidade} × {reais(i.preco)}
                </span>
              </span>
              <b className="whitespace-nowrap">{reais(i.preco * i.quantidade)}</b>
            </li>
          ))}
        </ul>
        <dl className="grid gap-1">
          {(venda.desconto > 0 || venda.frete > 0) && <Linha nome="Subtotal" valor={reais(venda.subtotal)} />}
          {venda.desconto > 0 && <Linha nome="Desconto" valor={`− ${reais(venda.desconto)}`} />}
          {venda.frete > 0 && <Linha nome="Frete" valor={reais(venda.frete)} />}
          <div className="flex items-baseline justify-between py-1">
            <dt className="font-bold">Total</dt>
            <dd className="titulo text-2xl">{reais(venda.total)}</dd>
          </div>
          {venda.pagamentos.map((p) => (
            <Linha key={p.forma} nome={nomeDaForma(p.forma)} valor={reais(p.recebido)} />
          ))}
          {venda.troco > 0 && <Linha nome="Troco" valor={reais(venda.troco)} />}
        </dl>
        {(venda.cliente || venda.endereco) && (
          <p className="border-t border-dashed border-[#9a978e] pt-3 text-sm break-words">
            {venda.cliente && <>Cliente: {venda.cliente}</>}
            {venda.endereco && (
              <span className="block">
                {ENTREGAS.find((e) => e.entrega === venda.entrega)!.nome}: {venda.endereco}
              </span>
            )}
          </p>
        )}
        <p className="text-center text-sm">Comprovante sem valor fiscal.</p>
      </article>

      <div className="grid gap-2 print:hidden">
        <Imprimir />
        <a href={linkDoWhatsApp(venda, dia)} target="_blank" rel="noreferrer" className="botao botao-linha min-h-12">
          <Icone nome="conversa" tamanho={18} />
          Enviar no WhatsApp
        </a>
        {venda.podeDesfazer && <DesfazerVenda id={venda.id} total={venda.total} />}
      </div>
    </main>
  );
}

function Linha({ nome, valor }: { nome: string; valor: string }) {
  return (
    <div className="flex justify-between">
      <dt>{nome}</dt>
      <dd>{valor}</dd>
    </div>
  );
}
