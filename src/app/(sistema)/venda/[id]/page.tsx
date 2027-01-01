import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { banco } from "@/db/conexao";
import { Icone } from "@/componentes/Icone";
import { Imprimir } from "@/componentes/Imprimir";
import { Logo } from "@/componentes/Logo";
import { ENTREGAS, nomeDaForma } from "@/dominio/conta";
import { diaEHora } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { verLoja } from "@/dominio/loja";
import { linkDoWhatsApp } from "@/dominio/mensagem";
import { verTrocas, type Troca } from "@/dominio/trocas";
import { verVenda, type Venda } from "@/dominio/vendas";
import { exigirPessoa } from "@/servidor/sessao";
import { DesfazerVenda } from "../Desfazer";
import { DesfazerTroca } from "../troca/DesfazerTroca";

export const metadata: Metadata = { title: "Comprovante" };

function recado(v: Venda, dia: string, loja: string) {
  return [
    `*${loja}* · Venda nº ${v.id}, ${dia}`,
    "",
    ...v.itens.map((i) => `${i.quantidade}x ${i.nome}, ${i.tamanho} ${i.cor}: ${reais(i.preco * i.quantidade)}`),
    ...(v.desconto ? [`Desconto: − ${reais(v.desconto)}`] : []),
    ...(v.frete ? [`Frete: ${reais(v.frete)}`] : []),
    `*Total: ${reais(v.total)}*`,
    `Pago em ${v.pagamentos.map((p) => nomeDaForma(p.forma)).join(" e ")}.`,
    "",
    "Obrigada pela compra!",
  ].join("\n");
}

export default async function Comprovante({ params }: PageProps<"/venda/[id]">) {
  await exigirPessoa();
  const id = Number((await params).id);
  const venda = Number.isInteger(id) ? verVenda(banco(), id) : null;
  if (!venda) notFound();
  const { dia, hora } = diaEHora(venda.criadoEm);
  const loja = verLoja(banco());
  const trocas = verTrocas(banco(), id);
  const desfazer = trocas.find((t) => t.podeDesfazer);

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
          <p className="mt-1 text-sm">{[loja.endereco, loja.cidade].filter(Boolean).join(". ")}</p>
          {(loja.cnpj || loja.whatsapp || loja.instagram) && (
            <p className="text-sm">{[loja.cnpj && `CNPJ ${loja.cnpj}`, loja.whatsapp && `WhatsApp ${loja.whatsapp}`, loja.instagram].filter(Boolean).join(" · ")}</p>
          )}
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
        {trocas.map((t) => (
          <Mudanca key={t.id} troca={t} />
        ))}
        <p className="text-center text-sm">Comprovante sem valor fiscal.</p>
      </article>

      <div className="grid gap-2 print:hidden">
        <Imprimir />
        <a href={linkDoWhatsApp(venda.cliente, recado(venda, dia, loja.nome))} target="_blank" rel="noreferrer" className="botao botao-linha min-h-12">
          <Icone nome="conversa" tamanho={18} />
          Enviar no WhatsApp
        </a>
        {venda.podeTrocar && (
          <Link href={`/venda/troca?venda=${venda.id}`} className="botao botao-linha min-h-12">
            <Icone nome="troca" tamanho={18} />
            Trocar ou devolver
          </Link>
        )}
        {venda.entrega !== "loja" && !venda.desfeitaEm && (
          <Link href={`/pedidos?pedido=${venda.id}`} className="botao botao-linha min-h-12">
            <Icone nome="entrega" tamanho={18} />
            Ver pedido
          </Link>
        )}
        {desfazer && (
          <div className="mt-3 grid gap-1 border-t border-linha pt-3">
            <p className="text-sm text-cinza">{NOMES[desfazer.tipo]} registrada por engano? Dá para desfazer enquanto o caixa está aberto.</p>
            <DesfazerTroca id={desfazer.id} />
          </div>
        )}
        {venda.podeDesfazer && <DesfazerVenda id={venda.id} total={venda.total} />}
      </div>
    </main>
  );
}

const NOMES = { troca: "Troca", devolucao: "Devolução", cancelamento: "Cancelamento" };

function Mudanca({ troca: t }: { troca: Troca }) {
  const { dia, hora } = diaEHora(t.criadoEm);
  const pecas = (itens: Troca["volta"]) => itens.map((i) => `${i.quantidade > 1 ? `${i.quantidade}x ` : ""}${i.nome} ${i.tamanho} ${i.cor}`).join(", ");
  return (
    <section className={`border-t border-dashed border-[#9a978e] pt-3 text-sm ${t.desfeitaEm ? "text-cinza print:hidden" : ""}`}>
      <h2 className="font-bold">
        {NOMES[t.tipo]} em {dia} às {hora}
        {t.desfeitaEm && ", desfeita"}
      </h2>
      <p>Devolveu: {pecas(t.volta)}{t.defeito && " (com defeito)"}</p>
      {t.leva.length > 0 && <p>Levou: {pecas(t.leva)}</p>}
      <p>
        {t.diferenca > 0 ? `Pagou a diferença de ${reais(t.diferenca)} em ${nomeDaForma(t.forma!)}` : t.diferenca < 0 ? `Recebeu de volta ${reais(-t.diferenca)} em Pix` : "Sem diferença"}
        . Atendimento: {t.pessoa}
      </p>
    </section>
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
