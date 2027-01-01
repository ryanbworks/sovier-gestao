import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Banco, Transacao } from "@/db/conexao";
import { cores, pedidoPassos, produtos, trocaItens, trocas, user, variantes, vendaItens, vendas } from "@/db/schema";
import { caixaAberto, esperadoNaGaveta, exigirCaixa } from "./caixa";
import type { Forma } from "./conta";
import { reais } from "./dinheiro";
import { ErroDaLoja } from "./erro";
import { movimentar } from "./estoque";
import { novoLote } from "./lote";

type Leitura = Banco | Transacao;

export type ItemDaCompra = {
  /** Vazio é da própria venda. Número é de uma troca anterior. */
  origem: number | null;
  varianteId: number;
  /** Quanto ela pagou por cada peça que ainda está com ela. */
  valores: number[];
  custo: number;
  produtoId: number;
  nome: string;
  foto: string | null;
  tamanho: string;
  cor: string;
};

const somar = (valores: number[]) => valores.reduce((t, v) => t + v, 0);

/** Reparte o desconto pelas peças sem perder nem criar centavo: a soma dá o que ela pagou. */
export function repartir(precos: number[], pago: number) {
  const cheio = somar(precos);
  let antes = 0;
  let acumulado = 0;
  return precos.map((preco) => {
    acumulado += preco;
    const ate = Math.round((acumulado * pago) / cheio);
    const valor = ate - antes;
    antes = ate;
    return valor;
  });
}

/** O que cada compra ainda tem com a cliente, já contando as trocas. */
export function itensComACliente(banco: Leitura, vendaIds: number[]) {
  const porVenda = new Map<number, ItemDaCompra[]>(vendaIds.map((id) => [id, []]));
  if (!vendaIds.length) return porVenda;

  const daPeca = { produtoId: produtos.id, nome: produtos.nome, foto: produtos.foto, tamanho: variantes.tamanho, cor: cores.nome };
  const comprados = banco
    .select({
      vendaId: vendaItens.vendaId, varianteId: vendaItens.varianteId, quantidade: vendaItens.quantidade,
      preco: vendaItens.preco, custo: vendaItens.custo, pago: vendas.subtotal, desconto: vendas.desconto, ...daPeca,
    })
    .from(vendaItens)
    .innerJoin(vendas, eq(vendaItens.vendaId, vendas.id))
    .innerJoin(variantes, eq(vendaItens.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .where(inArray(vendaItens.vendaId, vendaIds))
    .orderBy(vendaItens.vendaId, vendaItens.varianteId)
    .all();
  for (const [vendaId, linhas] of Map.groupBy(comprados, (c) => c.vendaId)) {
    const unidades = repartir(linhas.flatMap((l) => Array<number>(l.quantidade).fill(l.preco)), linhas[0].pago - linhas[0].desconto);
    for (const { quantidade, varianteId, custo, produtoId, nome, foto, tamanho, cor } of linhas) {
      porVenda.get(vendaId)!.push({ origem: null, varianteId, valores: unidades.splice(0, quantidade), custo, produtoId, nome, foto, tamanho, cor });
    }
  }

  const trocados = banco
    .select({
      vendaId: trocas.vendaId, trocaId: trocas.id, sentido: trocaItens.sentido, varianteId: trocaItens.varianteId,
      origem: trocaItens.origem, quantidade: trocaItens.quantidade, valor: trocaItens.valor, custo: trocaItens.custo, ...daPeca,
    })
    .from(trocaItens)
    .innerJoin(trocas, eq(trocaItens.trocaId, trocas.id))
    .innerJoin(variantes, eq(trocaItens.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .where(and(inArray(trocas.vendaId, vendaIds), isNull(trocas.desfeitaEm)))
    .orderBy(trocaItens.id)
    .all();
  for (const { vendaId, trocaId, sentido, origem, quantidade, valor, ...peca } of trocados) {
    const itens = porVenda.get(vendaId)!;
    if (sentido === "leva") itens.push({ ...peca, origem: trocaId, valores: Array<number>(quantidade).fill(valor / quantidade) });
    else itens.find((i) => i.origem === origem && i.varianteId === peca.varianteId)!.valores.splice(0, quantidade);
  }
  for (const [id, itens] of porVenda) porVenda.set(id, itens.filter((i) => i.valores.length));
  return porVenda;
}

export type PedidoDeTroca = {
  lote: string;
  vendaId: number;
  volta: { origem: number | null; varianteId: number; quantidade: number }[];
  leva: { varianteId: number; quantidade: number }[];
  defeito: boolean;
  /** Como a cliente paga a diferença. Quando é a loja que devolve, é sempre Pix. */
  forma: Forma | null;
  /** A diferença que estava na tela. Se um preço mudou no meio, a troca para. */
  diferenca: number;
};

type Gravar = {
  lote: string;
  tipo: "troca" | "devolucao" | "cancelamento";
  volta: { item: ItemDaCompra; quantidade: number }[];
  leva: { varianteId: number; quantidade: number; preco: number; custo: number }[];
  defeito: boolean;
  frete: number;
  forma: Forma | null;
  motivo: string;
};

function acharVenda(tx: Transacao, id: number) {
  const venda = tx.select().from(vendas).where(eq(vendas.id, id)).get();
  if (!venda) throw new ErroDaLoja("Não achei essa venda.");
  if (venda.desfeitaEm) throw new ErroDaLoja("Essa venda foi desfeita.");
  return venda;
}

const diferencaDe = (g: Pick<Gravar, "volta" | "leva" | "frete">) =>
  somar(g.leva.map((l) => l.preco * l.quantidade)) - somar(g.volta.flatMap((v) => v.item.valores.slice(0, v.quantidade))) - g.frete;

function gravar(tx: Transacao, vendaId: number, g: Gravar, pessoaId: string) {
  const caixa = exigirCaixa(tx);
  const diferenca = diferencaDe(g);
  const { id } = tx
    .insert(trocas)
    .values({
      lote: g.lote, vendaId, caixaId: caixa.id, pessoaId, tipo: g.tipo, defeito: g.defeito, frete: g.frete, diferenca,
      forma: diferenca > 0 ? g.forma : diferenca < 0 ? "pix" : null,
    })
    .returning()
    .get();

  // A mesma peça pode voltar e sair de novo. No estoque, conta só o resultado.
  const saldo = new Map<number, number>();
  const muda = (varianteId: number, n: number) => saldo.set(varianteId, (saldo.get(varianteId) ?? 0) + n);
  for (const { item, quantidade } of g.volta) {
    tx.insert(trocaItens)
      .values({ trocaId: id, sentido: "volta", varianteId: item.varianteId, origem: item.origem, quantidade, valor: somar(item.valores.slice(0, quantidade)), custo: item.custo })
      .run();
    if (g.defeito) continue;
    muda(item.varianteId, quantidade);
    // Se o tamanho já tinha saído do cadastro, volta junto com a peça.
    tx.update(variantes).set({ ativa: true }).where(eq(variantes.id, item.varianteId)).run();
  }
  for (const l of g.leva) {
    tx.insert(trocaItens)
      .values({ trocaId: id, sentido: "leva", varianteId: l.varianteId, quantidade: l.quantidade, valor: l.preco * l.quantidade, custo: l.custo })
      .run();
    muda(l.varianteId, -l.quantidade);
  }
  for (const [varianteId, n] of saldo) {
    if (n) movimentar(tx, { varianteId, tipo: n > 0 ? "entrada" : "saida", quantidade: n, motivo: g.motivo, pessoaId, lote: g.lote });
  }
  return id;
}

/** Ela devolve peças da compra e pode levar outras. Estoque, caixa e compra mudam juntos. */
export function trocar(banco: Banco, p: PedidoDeTroca, pessoaId: string) {
  if (!/^[0-9a-f]{24}$/.test(p.lote)) throw new ErroDaLoja("Recarregue a página e tente de novo.");
  if (!p.volta.length) throw new ErroDaLoja("Marque a peça que ela devolveu.");
  if ([...p.volta, ...p.leva].some((i) => !Number.isInteger(i.quantidade) || i.quantidade < 1 || i.quantidade > 999)) {
    throw new ErroDaLoja("Confira as quantidades.");
  }
  if (
    new Set(p.volta.map((i) => `${i.origem}|${i.varianteId}`)).size !== p.volta.length ||
    new Set(p.leva.map((i) => i.varianteId)).size !== p.leva.length
  ) {
    throw new ErroDaLoja("Confira as quantidades.");
  }

  return banco.transaction(
    (tx) => {
      const repetida = tx.select().from(trocas).where(eq(trocas.lote, p.lote)).get();
      if (repetida) {
        // A resposta se perdeu no caminho. Se é a mesma troca, está feita.
        const feitos = tx.select().from(trocaItens).where(eq(trocaItens.trocaId, repetida.id)).all();
        const chaves = (itens: { origem?: number | null; varianteId: number; quantidade: number }[]) =>
          itens.map((i) => `${i.origem ?? ""}|${i.varianteId}|${i.quantidade}`).sort().join();
        if (
          repetida.vendaId === p.vendaId &&
          repetida.diferenca === p.diferenca &&
          chaves(feitos.filter((f) => f.sentido === "volta")) === chaves(p.volta) &&
          chaves(feitos.filter((f) => f.sentido === "leva")) === chaves(p.leva)
        ) {
          return repetida.id;
        }
        throw new ErroDaLoja("A tentativa anterior já tinha sido registrada. Confira a venda.");
      }
      acharVenda(tx, p.vendaId);
      const comEla = itensComACliente(tx, [p.vendaId]).get(p.vendaId)!;
      const volta = p.volta.map((v) => {
        const item = comEla.find((i) => i.origem === v.origem && i.varianteId === v.varianteId);
        if (!item || item.valores.length < v.quantidade) throw new ErroDaLoja("Essa peça já tinha sido devolvida. Recarregue a página.");
        return { item, quantidade: v.quantidade };
      });
      const leva = p.leva.map((l) => {
        const v = tx
          .select({ quantidade: variantes.quantidade, tamanho: variantes.tamanho, cor: cores.nome, nome: produtos.nome, preco: produtos.preco, custo: produtos.custo })
          .from(variantes)
          .innerJoin(cores, eq(variantes.corId, cores.id))
          .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
          .where(and(eq(variantes.id, l.varianteId), eq(variantes.ativa, true), isNull(produtos.foraDeLinhaEm)))
          .get();
        if (!v) throw new ErroDaLoja("Uma das peças saiu do cadastro. Recarregue a página.");
        if (l.quantidade > v.quantidade) {
          throw new ErroDaLoja(
            v.quantidade ? `Só tem ${v.quantidade} de ${v.nome} ${v.tamanho} ${v.cor}.` : `${v.nome} ${v.tamanho} ${v.cor} acabou de esgotar.`,
          );
        }
        return { ...l, preco: v.preco, custo: v.custo };
      });

      const diferenca = diferencaDe({ volta, leva, frete: 0 });
      if (diferenca !== p.diferenca) throw new ErroDaLoja("Um preço mudou agora. Confira a diferença e conclua de novo.");
      if (diferenca > 0 && !p.forma) throw new ErroDaLoja("Escolha como ela paga a diferença.");
      const tipo = leva.length ? "troca" : "devolucao";
      return gravar(
        tx,
        p.vendaId,
        {
          lote: p.lote, tipo, volta, leva, defeito: p.defeito, frete: 0, forma: p.forma,
          motivo: `${tipo === "troca" ? "Troca" : "Devolução"} da venda nº ${p.vendaId}`,
        },
        pessoaId,
      );
    },
    { behavior: "immediate" },
  );
}

/** Antes de sair da loja. Tudo volta para a arara e a loja devolve o que ela pagou, com o frete. */
export function cancelarPedido(banco: Banco, vendaId: number, pessoaId: string) {
  return banco.transaction(
    (tx) => {
      const venda = acharVenda(tx, vendaId);
      if (venda.entrega === "loja") throw new ErroDaLoja("Essa venda não é um pedido.");
      const feito = tx
        .select()
        .from(trocas)
        .where(and(eq(trocas.vendaId, vendaId), eq(trocas.tipo, "cancelamento"), isNull(trocas.desfeitaEm)))
        .get();
      if (feito) return { trocaId: feito.id, devolver: -feito.diferenca };
      if (jaSaiu(tx, vendaId)) throw new ErroDaLoja("Esse pedido já saiu. Quando a peça voltar, registre a devolução.");
      const volta = itensComACliente(tx, [vendaId]).get(vendaId)!.map((item) => ({ item, quantidade: item.valores.length }));
      if (!volta.length) throw new ErroDaLoja("As peças desse pedido já foram devolvidas.");
      const trocaId = gravar(
        tx,
        vendaId,
        { lote: novoLote(), tipo: "cancelamento", volta, leva: [], defeito: false, frete: venda.frete, forma: null, motivo: `Pedido nº ${vendaId} cancelado` },
        pessoaId,
      );
      return { trocaId, devolver: -tx.select().from(trocas).where(eq(trocas.id, trocaId)).get()!.diferenca };
    },
    { behavior: "immediate" },
  );
}

export function jaSaiu(banco: Leitura, vendaId: number) {
  return !!banco
    .select()
    .from(pedidoPassos)
    .where(and(eq(pedidoPassos.vendaId, vendaId), eq(pedidoPassos.passo, "enviado"), isNull(pedidoPassos.voltouEm)))
    .get();
}

export function trocasAtivas(banco: Leitura, vendaId: number) {
  return banco.select().from(trocas).where(and(eq(trocas.vendaId, vendaId), isNull(trocas.desfeitaEm))).orderBy(trocas.id).all();
}

/** Para registro errado, com o caixa dele ainda aberto. Vale da última para a primeira. */
export function desfazerTroca(banco: Banco, id: number, pessoaId: string) {
  banco.transaction(
    (tx) => {
      const troca = tx.select().from(trocas).where(eq(trocas.id, id)).get();
      if (!troca) throw new ErroDaLoja("Não achei essa troca.");
      if (troca.desfeitaEm) return;
      const caixa = caixaAberto(tx);
      if (caixa?.id !== troca.caixaId) throw new ErroDaLoja("O caixa dessa troca já foi fechado. Ela não pode mais ser desfeita.");
      if (trocasAtivas(tx, troca.vendaId).at(-1)!.id !== id) throw new ErroDaLoja("Essa compra teve outra troca depois. Desfaça a última primeiro.");
      if (troca.forma === "dinheiro" && troca.diferenca > esperadoNaGaveta(tx, caixa)) {
        throw new ErroDaLoja(`A gaveta não tem ${reais(troca.diferenca)} para devolver. Registre um suprimento antes.`);
      }
      tx.update(trocas).set({ desfeitaEm: new Date(), desfeitaPor: pessoaId }).where(eq(trocas.id, id)).run();

      const saldo = new Map<number, number>();
      for (const i of tx.select().from(trocaItens).where(eq(trocaItens.trocaId, id)).all()) {
        if (i.sentido === "volta" && troca.defeito) continue;
        saldo.set(i.varianteId, (saldo.get(i.varianteId) ?? 0) + (i.sentido === "volta" ? -i.quantidade : i.quantidade));
      }
      const lote = novoLote();
      const nome = { troca: "Troca", devolucao: "Devolução", cancelamento: "Cancelamento" }[troca.tipo];
      for (const [varianteId, n] of saldo) {
        if (!n) continue;
        const tem = tx.select({ q: variantes.quantidade }).from(variantes).where(eq(variantes.id, varianteId)).get()!.q;
        if (tem + n < 0) throw new ErroDaLoja("A peça devolvida já foi vendida de novo. Não dá mais para desfazer.");
        movimentar(tx, {
          varianteId, tipo: n > 0 ? "entrada" : "saida", quantidade: n, pessoaId, lote, desfaz: troca.lote,
          motivo: `${nome} da venda nº ${troca.vendaId} ${troca.tipo === "cancelamento" ? "desfeito" : "desfeita"}`,
        });
      }
    },
    { behavior: "immediate" },
  );
}

/** As trocas de uma venda, para o comprovante. */
export function verTrocas(banco: Banco, vendaId: number) {
  const linhas = banco
    .select({ troca: trocas, pessoa: user.name })
    .from(trocas)
    .innerJoin(user, eq(trocas.pessoaId, user.id))
    .where(eq(trocas.vendaId, vendaId))
    .orderBy(trocas.id)
    .all();
  const itens = banco
    .select({ trocaId: trocaItens.trocaId, sentido: trocaItens.sentido, varianteId: trocaItens.varianteId, quantidade: trocaItens.quantidade, valor: trocaItens.valor, nome: produtos.nome, tamanho: variantes.tamanho, cor: cores.nome })
    .from(trocaItens)
    .innerJoin(trocas, eq(trocaItens.trocaId, trocas.id))
    .innerJoin(variantes, eq(trocaItens.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .where(eq(trocas.vendaId, vendaId))
    .orderBy(trocaItens.id)
    .all();
  const aberto = caixaAberto(banco)?.id;
  const ultima = linhas.findLast((l) => !l.troca.desfeitaEm)?.troca.id;
  return linhas.map(({ troca, pessoa }) => ({
    ...troca,
    pessoa,
    volta: itens.filter((i) => i.trocaId === troca.id && i.sentido === "volta"),
    leva: itens.filter((i) => i.trocaId === troca.id && i.sentido === "leva"),
    podeDesfazer: troca.id === ultima && troca.caixaId === aberto,
  }));
}
export type Troca = ReturnType<typeof verTrocas>[number];

export function verTroca(banco: Banco, id: number) {
  const troca = banco.select().from(trocas).where(eq(trocas.id, id)).get();
  return troca ? verTrocas(banco, troca.vendaId).find((t) => t.id === id)! : null;
}
