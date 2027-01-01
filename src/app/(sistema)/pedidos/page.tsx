import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Copiar } from "@/componentes/Copiar";
import { Busca } from "@/componentes/Busca";
import { Icone } from "@/componentes/Icone";
import { Foto } from "@/componentes/Peca";
import { ENTREGAS } from "@/dominio/conta";
import { quando } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { linkDoWhatsApp, numeroDoWhatsApp } from "@/dominio/mensagem";
import { ETAPAS, filtrarPedidos, listarPedidos, mensagemDoPedido, nomeDaEtapa, pendentes, podeCancelar, proximoPasso, type Etapa, type Pedido } from "@/dominio/pedidos";
import { contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { Avancar, Cancelar } from "./Passos";

export const metadata: Metadata = { title: "Pedidos" };

const PASSO = 50;
const um = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor) ?? "";

export default async function Pedidos({ searchParams }: PageProps<"/pedidos">) {
  await exigirPessoa();
  const p = await searchParams;
  const todos = listarPedidos(banco());
  const etapa = ETAPAS.find((e) => e.etapa === um(p.etapa))?.etapa;
  const busca = um(p.q).trim();
  const ver = Math.min(Math.max(Number(um(p.ver)) || PASSO, PASSO), 2000);
  const achados = filtrarPedidos(todos, { etapa, busca });
  const aberto = todos.find((x) => x.id === Number(um(p.pedido)));

  const endereco = (mudanca: Record<string, string | undefined>) => {
    const partes = { etapa, q: busca, ver: ver > PASSO ? String(ver) : undefined, pedido: aberto && String(aberto.id), ...mudanca };
    const texto = new URLSearchParams(Object.entries(partes).filter((x): x is [string, string] => !!x[1])).toString();
    return texto ? `/pedidos?${texto}` : "/pedidos";
  };
  const falta = pendentes(todos);
  const quantos = (e?: Etapa) => filtrarPedidos(todos, { etapa: e, busca: "" }).length;
  const filtros = [{ etapa: undefined, nome: "Todos" }, ...ETAPAS.filter((e) => e.etapa !== "cancelado" || quantos("cancelado"))];

  return (
    <div className="grid lg:min-h-[calc(100dvh-61px)] lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
      <main className={`flex min-w-0 flex-col gap-4 md:px-7 md:pt-6.5 md:pb-10 ${aberto ? "max-lg:hidden" : ""}`}>
        <div className="flex items-center justify-between gap-5 max-md:px-4 max-md:pt-4 md:items-end">
          <div>
            <h1 className="titulo text-[27px] md:text-[30px]">Pedidos</h1>
            <p className="mt-1 text-cinza max-md:text-sm md:mt-1.5">
              {falta ? contar(falta, "pedido para resolver", "pedidos para resolver") : "Nada para resolver"} · {quantos("caminho")} a caminho
            </p>
          </div>
          <Link href="/venda" className="botao botao-linha max-md:px-4">
            <Icone nome="mais" tamanho={18} />
            <span>
              Novo<span className="max-md:hidden"> pedido</span>
            </span>
          </Link>
        </div>
        {todos.length > 0 && (
          <>
            <nav aria-label="Situação" className="flex gap-1.5 max-md:overflow-x-auto max-md:px-4 max-md:py-0.5 max-md:[scrollbar-width:none] md:flex-wrap">
              {filtros.map((f) => (
                <Link key={f.nome} href={endereco({ etapa: f.etapa, ver: undefined })} scroll={false} aria-current={f.etapa === etapa ? "true" : undefined} className="chip">
                  {f.nome} {quantos(f.etapa)}
                </Link>
              ))}
            </nav>
            <div className="max-md:px-4">
              <Busca rotulo="Buscar pedido" dica="Cliente, endereço, peça ou número" className="md:max-w-90" />
            </div>
          </>
        )}
        {achados.length ? (
          <ul aria-label="Lista de pedidos" className="border-t border-linha">
            {achados.slice(0, ver).map((x) => (
              <LinhaDoPedido key={x.id} pedido={x} href={endereco({ pedido: String(x.id) })} aberto={x.id === aberto?.id} />
            ))}
          </ul>
        ) : (
          <div className="grid justify-items-center gap-1.5 px-5 py-13 text-center">
            <h2 className="text-[17px] font-bold">Nenhum pedido aqui</h2>
            <p className="max-w-[44ch] text-cinza">
              {busca ? "Confira o nome ou o número, ou troque o filtro." : "Quando uma venda for para entrega ou Correios, ela aparece nesta lista."}
            </p>
          </div>
        )}
        {achados.length > ver && (
          <div className="flex items-center justify-center gap-4 text-cinza max-md:pb-4">
            {ver} de {achados.length}
            <Link href={endereco({ ver: String(ver + PASSO) })} scroll={false} className="botao botao-linha text-tinta">
              Ver mais
            </Link>
          </div>
        )}
      </main>

      <aside aria-label="Pedido aberto" className={`overflow-x-clip lg:border-l lg:border-linha lg:bg-painel ${aberto ? "" : "max-lg:hidden"}`}>
        {aberto ? (
          <div key={aberto.id} className="entra-lado">
            <Detalhe key={aberto.etapa} pedido={aberto} volta={endereco({ pedido: undefined })} cancelavel={podeCancelar(banco(), aberto)} />
          </div>
        ) : (
          <div className="grid justify-items-center gap-1.5 px-6 py-13 text-center">
            <h2 className="text-[17px] font-bold">Escolha um pedido</h2>
            <p className="max-w-[34ch] text-cinza">Os detalhes, o próximo passo e a mensagem aparecem aqui.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

const CORES: Record<Etapa, [string, string]> = {
  separar: ["", "bg-tinta"],
  enviar: ["", "bg-tinta"],
  caminho: ["text-[#45433d]", "bg-[#7d7a72]"],
  entregue: ["text-verde", "bg-verde-ponto"],
  cancelado: ["text-vermelho", "bg-vermelho-ponto"],
};

function Situacao({ etapa }: { etapa: Etapa }) {
  const [cor, ponto] = CORES[etapa];
  return (
    <span className={`flex items-center gap-1.75 font-bold whitespace-nowrap ${cor}`}>
      <span aria-hidden="true" className={`size-1.75 flex-none rounded-full ${ponto}`} />
      {nomeDaEtapa(etapa)}
    </span>
  );
}

const nomeDaEntrega = (p: Pedido) => ENTREGAS.find((e) => e.entrega === p.entrega)!.nome;

function LinhaDoPedido({ pedido: p, href, aberto }: { pedido: Pedido; href: string; aberto: boolean }) {
  return (
    <li className="border-b border-linha">
      <Link href={href} scroll={false} aria-label={`Abrir pedido ${p.id} de ${p.cliente}`} aria-current={aberto ? "true" : undefined} className={`flex items-center gap-3.5 px-4 py-3.25 ${aberto ? "bg-menu" : "hover:bg-painel"}`}>
        <Foto id={p.itens[0]?.foto ?? null} tamanho="p" className="h-15.5 w-12.5" />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex justify-between gap-3 text-base font-bold">
            <span className="truncate">{p.cliente}</span>
            <span className="whitespace-nowrap">{reais(p.total)}</span>
          </span>
          <span className="text-sm text-cinza">
            {p.itens.map((i) => `${i.nome} (${i.tamanho}${i.quantidade > 1 ? `, ${i.quantidade}` : ""})`).join(", ") || "Peças devolvidas"}
          </span>
          <span className="flex justify-between gap-3 text-sm">
            <span className="truncate text-cinza">
              {nomeDaEntrega(p)} · {p.endereco}
            </span>
            <Situacao etapa={p.etapa} />
          </span>
        </span>
      </Link>
    </li>
  );
}

const TITULO = "mb-1 text-sm font-semibold text-cinza";

function Detalhe({ pedido: p, volta, cancelavel }: { pedido: Pedido; volta: string; cancelavel: boolean }) {
  const proximo = proximoPasso(p.etapa, p.entrega);
  const mensagem = mensagemDoPedido(p);
  return (
    <div className="grid lg:gap-5.5 lg:p-6.5">
      <header className="border-b border-linha px-2.5 py-2 lg:hidden">
        <Link href={volta} className="botao botao-limpo gap-2 pr-3.5 pl-2">
          <Icone nome="voltar" />
          Pedidos
        </Link>
      </header>
      <div className="contents max-lg:grid max-lg:gap-5.5 max-lg:p-4">
        <div className="flex items-start justify-between gap-3 lg:order-1">
          <div className="min-w-0">
            <h2 className="titulo text-[26px] break-words">{p.cliente}</h2>
            <p className="mt-1.25 text-cinza">
              Pedido nº {p.id}
              <Link href={`/venda/${p.id}`} className="ml-2.5 font-semibold text-tinta underline underline-offset-3">
                Comprovante
              </Link>
            </p>
          </div>
          <span className="pt-1.5">
            <Situacao etapa={p.etapa} />
          </span>
        </div>

        <section className="lg:order-3">
          {p.itens.map((i, n) => (
            <div key={n} className="flex items-center gap-3 border-b border-linha py-2.25">
              <Foto id={i.foto} tamanho="p" className="h-12.5 w-10" />
              <span className="min-w-0 flex-1">
                <b className="block leading-tight">{i.nome}</b>
                <span className="text-sm text-cinza">
                  {i.tamanho} · {i.cor}
                  {i.quantidade > 1 && <b className="text-tinta"> · {i.quantidade} peças</b>}
                </span>
              </span>
              <span className="whitespace-nowrap">{reais(i.valor)}</span>
            </div>
          ))}
          {p.etapa !== "cancelado" && p.frete > 0 && (
            <div className="flex justify-between pt-2.5 text-cinza">
              <span>Frete · {nomeDaEntrega(p)}</span>
              <span>{reais(p.frete)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between pt-1.5">
            <span className="font-semibold">{p.etapa === "cancelado" ? "Devolvido em Pix" : `Pago em ${p.pago}`}</span>
            {p.etapa !== "cancelado" && <b className="text-lg">{reais(p.total)}</b>}
          </div>
        </section>

        <section className="lg:order-4">
          <h3 className={TITULO}>{p.entrega === "correios" ? "Enviar pelos Correios para" : "Entregar em"}</h3>
          <p className="font-semibold break-words">{p.endereco}</p>
          {p.rastreio && (
            <p>
              Rastreio <b className="select-all">{p.rastreio}</b>
            </p>
          )}
        </section>

        <section className="grid gap-2 lg:order-5">
          <h3 className="text-sm font-semibold text-cinza">Mensagem para o WhatsApp</h3>
          <p className="rounded-2xl bg-areia px-4 py-3.5 select-text">{mensagem}</p>
          <div className="flex flex-wrap gap-2">
            <Copiar texto={mensagem} nome="Copiar mensagem" feito="Mensagem copiada" />
            {numeroDoWhatsApp(p.cliente) && (
              <a href={linkDoWhatsApp(p.cliente, mensagem)} target="_blank" rel="noreferrer" className="botao botao-linha">
                <Icone nome="conversa" tamanho={18} />
                Abrir conversa
              </a>
            )}
          </div>
        </section>

        <section className="lg:order-6">
          <h3 className={TITULO}>Histórico</h3>
          <ul>
            {p.historico.map((h, n) => (
              <li key={n} className="flex flex-wrap justify-between gap-x-3 border-b border-linha py-2">
                <b className="font-semibold">{h.nome}</b>
                <span className="text-sm text-cinza">
                  {h.pessoa}, {quando(h.criadoEm)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {cancelavel && (
          <div className="grid lg:order-7">
            <Cancelar id={p.id} total={p.total} />
          </div>
        )}
      </div>
      {proximo && (
        <div className="max-lg:sticky max-lg:bottom-[calc(76px+env(safe-area-inset-bottom))] max-lg:z-10 max-lg:border-t max-lg:border-linha max-lg:bg-white max-lg:px-4 max-lg:py-3 md:max-lg:bottom-0 lg:order-2">
          <Avancar id={p.id} passo={proximo.passo} botao={proximo.botao} pedeRastreio={p.etapa === "enviar" && p.entrega === "correios"} />
        </div>
      )}
    </div>
  );
}
