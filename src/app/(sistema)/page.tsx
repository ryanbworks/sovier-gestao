import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { banco } from "@/db/conexao";
import { Avatar } from "@/componentes/Avatar";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import { Numeros } from "@/componentes/Numeros";
import { Foto } from "@/componentes/Peca";
import { Selo } from "@/componentes/Selo";
import { verCaixa } from "@/dominio/caixa";
import { diaDaSemana, diaEHora, diasNoMes, nomeDoMes, quando, somarMeses } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { historico } from "@/dominio/estoque";
import { verLoja } from "@/dominio/loja";
import { verMei } from "@/dominio/mei";
import { contarPendentes } from "@/dominio/pedidos";
import { listarProdutos } from "@/dominio/produtos";
import { acumulado, maisVendidos, periodo, resumo } from "@/dominio/relatorios";
import { contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { Grafico } from "./Grafico";

export const metadata: Metadata = { title: "Visão geral" };

const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1);

export default async function VisaoGeral() {
  const pessoa = await exigirPessoa();
  const db = banco();
  const hoje = periodo("hoje");
  const mes = periodo("mes");
  const doDia = resumo(db, hoje);
  const doMes = resumo(db, mes);

  const dia = Number(hoje.ultimo.slice(8));
  const mesAnterior = somarMeses(mes.chave, -1);
  const atual = acumulado(db, mes.chave, dia);
  const anterior = acumulado(db, mesAnterior, diasNoMes(mesAnterior));
  // Compara com o mesmo pedaço do mês passado. Contra o mês inteiro, todo dia 5 pareceria ruim.
  const antes = anterior[Math.min(dia, anterior.length) - 1];
  const variacao = antes > 0 ? ((doMes.faturamento - antes) / antes) * 100 : null;
  const temVenda = atual.some(Boolean) || anterior.some(Boolean);

  const caixa = verCaixa(db);
  const loja = verLoja(db);
  const variantes = listarProdutos(db).filter((p) => !p.fora).flatMap((p) => p.variantes.map((v) => ({ ...v, peca: p })));
  const alertas = loja.avisarMinimo ? variantes.filter((v) => v.quantidade <= v.peca.minimo).toSorted((a, b) => a.quantidade - b.quantidade) : [];
  const top = maisVendidos(db, mes, 5);
  const ultimas = historico(db, { limite: 4 }).linhas;
  const pedidos = contarPendentes(db);
  const mei = verMei(db, Number(mes.chave.slice(0, 4))).situacao;
  const nome = nomeDoMes(mes.chave);
  const passado = nomeDoMes(mesAnterior);

  return (
    <main className="mx-auto flex w-full max-w-310 flex-col gap-5 pb-6 md:gap-7.5 md:px-8 md:pt-7.5 md:pb-12">
      <header className="flex items-center justify-between border-b border-linha px-4 py-3 md:hidden">
        <Logo largura={92} />
        <span className="flex items-center gap-2 text-sm">
          <Link href="/caixa" className="flex min-h-11 items-center gap-2">
            <span aria-hidden="true" className={`size-1.75 rounded-full ${caixa?.aberto ? "bg-verde-ponto" : "bg-[#7d7a72]"}`} />
            <span className="text-cinza">{caixa?.aberto ? "Caixa" : "Caixa fechado"}</span>
            {caixa?.aberto && <b>{reais(caixa.esperado)}</b>}
          </Link>
          <Avatar nome={pessoa.nome} />
        </span>
      </header>
      <div className="max-md:px-4">
        <h1 className="titulo text-[27px] md:text-[30px]">{`${maiuscula(diaDaSemana(hoje.ultimo))}, ${hoje.texto}`}</h1>
        <p className="mt-1.5 text-cinza max-md:hidden">
          {loja.nome} · {caixa?.aberto ? `caixa aberto ${quando(caixa.abertoEm)} por ${caixa.quemAbriu}` : "caixa fechado"}
        </p>
      </div>

      <section aria-label="Hoje" className="mx-4 grid gap-3.5 bg-tinta p-4.5 text-white md:hidden">
        <div>
          <h2 className="font-semibold text-linha-forte">Faturamento hoje</h2>
          <p className="titulo mt-1 text-[36px]">{reais(doDia.faturamento)}</p>
        </div>
        <p className="flex flex-wrap gap-x-6.5 text-sm text-linha-forte">
          <span>
            <b className="text-[17px] text-white">{doDia.vendas}</b> {doDia.vendas === 1 ? "venda" : "vendas"}
          </span>
          <span>
            <b className="text-[17px] text-white">{reais(doDia.ticket)}</b> por venda
          </span>
        </p>
      </section>
      <div className="grid grid-cols-2 gap-2 px-4 md:hidden">
        <Link href="/venda" className="botao botao-cheio min-h-13">
          <Icone nome="mais" tamanho={18} />
          Nova venda
        </Link>
        <Link href="/estoque" className="botao botao-linha min-h-13">
          <Icone nome="entra" tamanho={18} />
          Dar entrada
        </Link>
      </div>

      <Numeros
        className="max-md:hidden"
        itens={[
          { nome: "Faturamento hoje", valor: reais(doDia.faturamento), ajuda: contar(doDia.vendas, "venda", "vendas"), destaque: true },
          {
            nome: `Faturamento de ${nome}`,
            valor: reais(doMes.faturamento),
            ajuda:
              variacao === null ? (
                contar(doMes.vendas, "venda", "vendas")
              ) : (
                <>
                  <b className={variacao < 0 ? "text-ambar" : "text-verde"}>
                    {variacao < 0 ? "−" : "+"}
                    {Math.abs(variacao).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%
                  </b>{" "}
                  sobre {passado} até o dia {Math.min(dia, anterior.length)}
                </>
              ),
          },
          { nome: "Ticket médio hoje", valor: reais(doDia.ticket), ajuda: "valor por venda" },
          {
            nome: "Peças em estoque",
            valor: variantes.reduce((n, v) => n + v.quantidade, 0).toLocaleString("pt-BR"),
            ajuda: alertas.length ? (
              <Link href="/estoque?aba=alertas" className="font-bold text-tinta underline underline-offset-3">
                {contar(alertas.length, "variante em alerta", "variantes em alerta")}
              </Link>
            ) : (
              `em ${contar(variantes.length, "variante", "variantes")}`
            ),
          },
        ]}
      />

      {(pedidos > 0 || mei !== "ok") && (
        <div className="grid gap-2 max-md:mx-4">
          {pedidos > 0 && <Chamada href="/pedidos" icone="entrega" texto={contar(pedidos, "pedido para separar ou enviar", "pedidos para separar ou enviar")} />}
          {mei !== "ok" && <Chamada href="/relatorios/mei" icone="sino" texto={mei === "atencao" ? "No ritmo atual, as vendas chegam ao limite do MEI" : "As vendas do ano passaram do limite do MEI"} />}
        </div>
      )}

      <div className="grid gap-x-10 gap-y-7.5 max-md:hidden lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section>
          <Titulo texto={`Faturamento acumulado em ${nome}`} href="/relatorios" link="Ver relatórios" />
          {temVenda ? (
            <>
              <p className="mt-2 mb-1.5 flex gap-4.5 text-sm text-cinza">
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="w-4.5 border-t-2 border-tinta" />
                  {maiuscula(nome)}
                </span>
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="w-4.5 border-t-2 border-dashed border-[#7d7a72]" />
                  {maiuscula(passado)}
                </span>
              </p>
              <Grafico
                atual={atual}
                anterior={anterior}
                dias={diasNoMes(mes.chave)}
                descricao={`${maiuscula(nome)} somou ${reais(doMes.faturamento)} até o dia ${dia}. ${maiuscula(passado)} inteiro somou ${reais(anterior.at(-1)!)}.`}
              />
            </>
          ) : (
            <Vazio texto="A linha do mês aparece depois da primeira venda." />
          )}
        </section>
        <section>
          <Titulo texto={`Mais vendidos em ${nome}`} href="/relatorios" link="Ver todos" />
          {top.length ? (
            <ol className="mt-1.5">
              {top.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3.5 border-b border-linha py-1.75 last:border-0">
                  <span className="w-3 text-sm text-cinza">{i + 1}</span>
                  <Foto id={p.foto} tamanho="p" className="h-10.5 w-8.5" />
                  <span className="min-w-0 flex-1">
                    <b className="block">{p.nome}</b>
                    <span className="text-sm text-cinza">{reais(p.valor)}</span>
                  </span>
                  <span>
                    <b>{p.quantidade}</b> <span className="text-cinza">pç</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Vazio texto={`Nenhuma peça vendida em ${nome} ainda.`} />
          )}
        </section>
      </div>

      <div className="grid gap-x-10 gap-y-7.5 max-md:px-4 lg:grid-cols-2">
        {loja.avisarMinimo && (
          <section>
            <div className="flex items-center justify-between gap-3 md:-mt-0.5 md:items-baseline">
              <h2 className="flex items-center gap-2.5 text-[17px] font-bold">
                Estoque baixo {alertas.length > 0 && <Selo n={alertas.length} rotulo="variantes" />}
              </h2>
              {alertas.length > 0 && (
                <Link href="/estoque?aba=alertas" className="flex items-center text-sm text-cinza hover:underline max-md:min-h-11">
                  Ver todos
                </Link>
              )}
            </div>
            {alertas.length ? (
              <ul>
                {alertas.slice(0, 5).map((v) => (
                  <li key={v.id} className="flex items-center gap-3 border-b border-linha py-2">
                    <Foto id={v.peca.foto} tamanho="p" className="h-12 w-9.5" />
                    <span className="min-w-0 flex-1">
                      <b className="block leading-tight">{v.peca.nome}</b>
                      <span className="text-sm text-cinza">
                        {v.tamanho} · {v.cor}
                      </span>
                    </span>
                    <span className={`flex items-center gap-1.75 text-sm font-bold whitespace-nowrap ${v.quantidade ? "text-ambar" : "text-vermelho"}`}>
                      <span aria-hidden="true" className={`size-1.75 rounded-full ${v.quantidade ? "bg-ambar-ponto" : "bg-vermelho-ponto"}`} />
                      {v.quantidade === 0 ? "Esgotado" : v.quantidade === 1 ? "Última" : `Tem ${v.quantidade}`}
                      <span className="font-normal max-md:hidden">de mín. {v.peca.minimo}</span>
                    </span>
                    <Link href={`/estoque?peca=${v.peca.id}`} aria-label={`Repor ${v.peca.nome} ${v.tamanho} ${v.cor}`} className="botao botao-linha px-4 text-sm md:min-h-9.5">
                      Repor
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio texto={variantes.length ? "Nenhum tamanho chegou no estoque mínimo." : "Cadastre a primeira peça em Produtos."} />
            )}
          </section>
        )}
        <section className="max-md:hidden">
          <Titulo texto="Últimas movimentações" href="/estoque" link="Histórico" />
          {ultimas.length ? (
            <ul className="mt-1">
              {ultimas.map((m) => (
                <li key={m.id} className="flex items-center gap-3.5 border-b border-linha py-2.25">
                  <span className={`grid size-9 flex-none place-items-center rounded-full ${m.quantidade > 0 ? "bg-[#dff0e5] text-verde" : "bg-menu text-[#45433d]"}`}>
                    <Icone nome={m.quantidade > 0 ? "entra" : "sai"} tamanho={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b>{m.nome}</b>{" "}
                    <span className="text-cinza">
                      · {m.tamanho} {m.cor}
                    </span>
                    <span className="block text-sm text-cinza">
                      {m.motivo} · {m.pessoa} · {quando(m.criadoEm).replace("hoje às ", "")}
                    </span>
                  </span>
                  <b>{m.quantidade > 0 ? `+${m.quantidade}` : `−${-m.quantidade}`}</b>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio texto="As entradas e saídas aparecem aqui." />
          )}
        </section>
      </div>

      <nav aria-label="Outras telas" className="px-4 md:hidden">
        <Atalho href="/caixa" icone="carteira" nome="Caixa" ajuda={caixa?.aberto ? `Aberto às ${diaEHora(caixa.abertoEm).hora}` : "Fechado"} />
        <Atalho href="/relatorios" icone="grafico" nome="Relatórios" ajuda={`${reais(doMes.faturamento)} em ${nome}`} />
        <Atalho href="/configuracoes" icone="ajustes" nome="Configurações" ajuda="Loja, pessoas e segurança" />
      </nav>
    </main>
  );
}

function Chamada({ href, icone, texto }: { href: string; icone: NomeIcone; texto: string }) {
  return (
    <Link href={href} className="flex min-h-13 items-center gap-3 rounded-2xl bg-menu px-4.5 font-bold hover:bg-areia">
      <Icone nome={icone} />
      <span className="flex-1">{texto}</span>
      <span className="rotate-180">
        <Icone nome="voltar" tamanho={18} />
      </span>
    </Link>
  );
}

function Titulo({ texto, href, link }: { texto: string; href: string; link: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-[17px] font-bold">{texto}</h2>
      <Link href={href} className="text-sm whitespace-nowrap text-cinza hover:underline">
        {link}
      </Link>
    </div>
  );
}

function Vazio({ texto }: { texto: ReactNode }) {
  return <p className="py-6 text-cinza">{texto}</p>;
}

function Atalho({ href, icone, nome, ajuda }: { href: string; icone: NomeIcone; nome: string; ajuda: string }) {
  return (
    <Link href={href} className="flex min-h-15 items-center gap-3.5 border-t border-linha last:border-b">
      <Icone nome={icone} />
      <b className="flex-1">{nome}</b>
      <span className="text-sm text-cinza">{ajuda}</span>
    </Link>
  );
}
