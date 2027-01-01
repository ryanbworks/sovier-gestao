import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { pagamentos, pedidoPassos, trocas, user, vendas } from "@/db/schema";
import { nomeDaForma, type Entrega } from "./conta";
import { ErroDaLoja } from "./erro";
import { saudacao } from "./mensagem";
import { combina } from "./texto";
import { itensComACliente, jaSaiu } from "./trocas";

export type Passo = "separado" | "enviado" | "entregue";
const PASSOS: Passo[] = ["separado", "enviado", "entregue"];

export type Etapa = "separar" | "enviar" | "caminho" | "entregue" | "cancelado";
export const ETAPAS: { etapa: Etapa; nome: string }[] = [
  { etapa: "separar", nome: "Para separar" },
  { etapa: "enviar", nome: "Para enviar" },
  { etapa: "caminho", nome: "A caminho" },
  { etapa: "entregue", nome: "Entregue" },
  { etapa: "cancelado", nome: "Cancelado" },
];
export const nomeDaEtapa = (etapa: Etapa) => ETAPAS.find((e) => e.etapa === etapa)!.nome;

function nomeDoPasso(passo: Passo, entrega: Entrega) {
  if (passo === "separado") return "Peças separadas";
  if (passo === "entregue") return "Entregue";
  return entrega === "correios" ? "Enviado pelos Correios" : "Saiu para entrega";
}

/** O próximo botão de cada etapa. */
export function proximoPasso(etapa: Etapa, entrega: Entrega): { passo: Passo; botao: string } | null {
  if (etapa === "separar") return { passo: "separado", botao: "Marcar como separado" };
  if (etapa === "enviar") return { passo: "enviado", botao: entrega === "correios" ? "Marcar como enviado" : "Saiu para entrega" };
  if (etapa === "caminho") return { passo: "entregue", botao: "Marcar como entregue" };
  return null;
}

/** Anda um passo. Repetir o mesmo passo não faz nada, e pular passo não pode. */
export function avancar(banco: Banco, p: { vendaId: number; passo: Passo; rastreio: string }, pessoaId: string) {
  return banco.transaction(
    (tx) => {
      const venda = tx.select().from(vendas).where(and(eq(vendas.id, p.vendaId), ne(vendas.entrega, "loja"))).get();
      if (!venda) throw new ErroDaLoja("Não achei esse pedido.");
      if (venda.desfeitaEm) throw new ErroDaLoja("A venda desse pedido foi desfeita.");
      const feitos = tx
        .select()
        .from(pedidoPassos)
        .where(and(eq(pedidoPassos.vendaId, p.vendaId), isNull(pedidoPassos.voltouEm)))
        .all();
      if (feitos.some((f) => f.passo === p.passo)) return nomeDoPasso(p.passo, venda.entrega);
      if (PASSOS[feitos.length] !== p.passo) throw new ErroDaLoja("Esse pedido mudou agora. Confira a situação dele.");
      if (p.passo !== "entregue" && !itensComACliente(tx, [p.vendaId]).get(p.vendaId)!.length) throw new ErroDaLoja("Esse pedido foi cancelado.");

      const rastreio = p.passo === "enviado" && venda.entrega === "correios" ? p.rastreio.replace(/\s/g, "").toUpperCase() : null;
      if (rastreio === "") throw new ErroDaLoja("Digite o código de rastreio dos Correios.");
      if (rastreio && !/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(rastreio)) {
        throw new ErroDaLoja("O código tem 2 letras, 9 números e 2 letras, como AA123456789BR.");
      }
      tx.insert(pedidoPassos).values({ vendaId: p.vendaId, passo: p.passo, rastreio, pessoaId }).run();
      return nomeDoPasso(p.passo, venda.entrega);
    },
    { behavior: "immediate" },
  );
}

/** Desfaz o último passo. Ele continua guardado, marcado como desfeito. */
export function voltarPasso(banco: Banco, vendaId: number, passo: Passo) {
  banco.transaction(
    (tx) => {
      const feitos = tx
        .select()
        .from(pedidoPassos)
        .where(and(eq(pedidoPassos.vendaId, vendaId), isNull(pedidoPassos.voltouEm)))
        .orderBy(pedidoPassos.id)
        .all();
      const ultimo = feitos.at(-1);
      if (ultimo?.passo !== passo) throw new ErroDaLoja("Esse pedido já andou de novo. Confira a situação dele.");
      tx.update(pedidoPassos).set({ voltouEm: new Date() }).where(eq(pedidoPassos.id, ultimo.id)).run();
    },
    { behavior: "immediate" },
  );
}

/* ---------- consultas ---------- */

/** Todos os pedidos, do mais novo para o mais antigo. `soId` traz um só. */
export function listarPedidos(banco: Banco, soId?: number) {
  const deUm = <T,>(condicao: T) => (soId === undefined ? undefined : condicao);
  const linhas = banco
    .select({ venda: vendas, pessoa: user.name })
    .from(vendas)
    .innerJoin(user, eq(vendas.pessoaId, user.id))
    .where(and(ne(vendas.entrega, "loja"), isNull(vendas.desfeitaEm), deUm(eq(vendas.id, soId!))))
    .orderBy(desc(vendas.id))
    .all();
  const passos = Map.groupBy(
    banco
      .select({ p: pedidoPassos, pessoa: user.name })
      .from(pedidoPassos)
      .innerJoin(user, eq(pedidoPassos.pessoaId, user.id))
      .where(and(isNull(pedidoPassos.voltouEm), deUm(eq(pedidoPassos.vendaId, soId!))))
      .orderBy(pedidoPassos.id)
      .all(),
    (x) => x.p.vendaId,
  );
  const mudancas = Map.groupBy(
    banco
      .select({ t: trocas, pessoa: user.name })
      .from(trocas)
      .innerJoin(user, eq(trocas.pessoaId, user.id))
      .where(and(isNull(trocas.desfeitaEm), deUm(eq(trocas.vendaId, soId!))))
      .orderBy(trocas.id)
      .all(),
    (x) => x.t.vendaId,
  );
  const formas = Map.groupBy(
    banco
      .select({ vendaId: pagamentos.vendaId, forma: pagamentos.forma })
      .from(pagamentos)
      .innerJoin(vendas, eq(pagamentos.vendaId, vendas.id))
      .where(and(ne(vendas.entrega, "loja"), deUm(eq(vendas.id, soId!))))
      .all(),
    (x) => x.vendaId,
  );
  const comEla = itensComACliente(banco, linhas.map((l) => l.venda.id));

  return linhas.map(({ venda: v, pessoa }) => {
    const feitos = passos.get(v.id) ?? [];
    const trocasDela = mudancas.get(v.id) ?? [];
    const itens = comEla.get(v.id)!;
    const cancelado = !itens.length && feitos.length < 2;
    const etapa: Etapa = cancelado ? "cancelado" : (["separar", "enviar", "caminho", "entregue"] as const)[feitos.length];
    const historico = [
      ...feitos.toReversed().map((f) => ({ nome: nomeDoPasso(f.p.passo, v.entrega), pessoa: f.pessoa, criadoEm: f.p.criadoEm })),
      ...trocasDela.toReversed().map((t) => ({
        nome: { troca: "Troca", devolucao: "Devolução", cancelamento: "Pedido cancelado" }[t.t.tipo], pessoa: t.pessoa, criadoEm: t.t.criadoEm,
      })),
      { nome: "Venda concluída", pessoa, criadoEm: v.criadoEm },
    ].toSorted((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
    return {
      id: v.id,
      cliente: v.cliente!,
      entrega: v.entrega,
      endereco: v.endereco!,
      frete: v.frete,
      total: v.total + trocasDela.reduce((t, x) => t + x.t.diferenca, 0),
      itens: itens.map(({ varianteId, nome, foto, tamanho, cor, valores }) => ({ varianteId, nome, foto, tamanho, cor, quantidade: valores.length, valor: valores.reduce((t, x) => t + x, 0) })),
      pago: (formas.get(v.id) ?? []).map((f) => nomeDaForma(f.forma)).join(" + "),
      rastreio: feitos.find((f) => f.p.rastreio)?.p.rastreio ?? null,
      cancelamento: trocasDela.find((t) => t.t.tipo === "cancelamento")?.t.id ?? null,
      etapa,
      historico,
    };
  });
}
export type Pedido = ReturnType<typeof listarPedidos>[number];

export function filtrarPedidos(lista: Pedido[], f: { etapa?: string; busca: string }) {
  return lista.filter(
    (p) =>
      (f.etapa ? p.etapa === f.etapa : p.etapa !== "cancelado") &&
      combina([String(p.id), p.cliente, p.endereco, p.rastreio ?? "", ...p.itens.map((i) => i.nome)], f.busca),
  );
}

/** Quantos ainda dependem da loja: separar ou enviar. */
export const pendentes = (lista: Pedido[]) => lista.filter((p) => p.etapa === "separar" || p.etapa === "enviar").length;

export const podeCancelar = (banco: Banco, p: Pedido) => p.etapa !== "cancelado" && !jaSaiu(banco, p.id);

export function mensagemDoPedido(p: Pick<Pedido, "cliente" | "etapa" | "entrega" | "rastreio">) {
  const oi = saudacao(p.cliente);
  switch (p.etapa) {
    case "separar":
      return `${oi} Recebemos seu pagamento. Já vamos separar suas peças.`;
    case "enviar":
      return `${oi} Suas peças já estão separadas e o envio sai em breve.`;
    case "caminho":
      return p.entrega === "correios" ? `${oi} Seu pedido foi enviado. O código de rastreio é ${p.rastreio}.` : `${oi} Seu pedido saiu para entrega.`;
    case "entregue":
      return `${oi} Seu pedido chegou. Se precisar trocar, é só chamar a gente.`;
    case "cancelado":
      return `${oi} Seu pedido foi cancelado e devolvemos o valor em Pix.`;
  }
}

/** O mesmo número de `pendentes`, sem montar os pedidos. Aparece no menu de todas as telas. */
export function contarPendentes(banco: Banco) {
  return banco.get<{ n: number }>(sql`
    select count(*) as n from vendas v where v.entrega <> 'loja' and v.desfeita_em is null
      and not exists (select 1 from pedido_passos p where p.venda_id = v.id and p.passo = 'enviado' and p.voltou_em is null)
      and (select sum(quantidade) from venda_itens i where i.venda_id = v.id)
        + (select coalesce(sum(case i.sentido when 'leva' then i.quantidade else -i.quantidade end), 0)
           from troca_itens i join trocas t on t.id = i.troca_id where t.venda_id = v.id and t.desfeita_em is null) > 0`).n;
}
