import { and, eq, isNull } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { cores, movimentos, pagamentos, produtos, user, variantes, vendaItens, vendas } from "@/db/schema";
import { caixaAberto, esperadoNaGaveta, exigirCaixa } from "./caixa";
import { fecharConta, type Entrega, type Forma } from "./conta";
import { reais } from "./dinheiro";
import { ErroDaLoja } from "./erro";
import { movimentar } from "./estoque";
import { novoLote } from "./lote";
import { itensComACliente, jaSaiu, trocasAtivas } from "./trocas";

export type Pedido = {
  lote: string;
  itens: { varianteId: number; quantidade: number }[];
  cliente: string;
  entrega: Entrega;
  endereco: string;
  desconto: number;
  frete: number;
  pagamentos: { forma: Forma; recebido: number }[];
  /** O total que estava na tela. Se um preço mudou no meio, a venda para. */
  total: number;
};

/** Baixa o estoque, guarda o pagamento e entra no caixa. Ou tudo acontece, ou nada muda. */
export function vender(banco: Banco, p: Pedido, pessoaId: string) {
  if (!/^[0-9a-f]{24}$/.test(p.lote)) throw new ErroDaLoja("Recarregue a página e tente de novo.");
  if (!p.itens.length) throw new ErroDaLoja("Bipe pelo menos uma peça.");
  if (p.itens.some((i) => !Number.isInteger(i.quantidade) || i.quantidade < 1 || i.quantidade > 999)) {
    throw new ErroDaLoja("Confira as quantidades.");
  }
  if (new Set(p.itens.map((i) => i.varianteId)).size !== p.itens.length) throw new ErroDaLoja("Confira as quantidades.");
  if (new Set(p.pagamentos.map((x) => x.forma)).size !== p.pagamentos.length) throw new ErroDaLoja("Confira o pagamento.");
  if ([p.desconto, p.frete, ...p.pagamentos.map((x) => x.recebido)].some((v) => !Number.isInteger(v))) {
    throw new ErroDaLoja("Confira os valores.");
  }
  const cliente = p.cliente.trim().slice(0, 80) || null;
  const envia = p.entrega !== "loja";
  const endereco = envia ? p.endereco.trim().slice(0, 200) : null;
  if (envia && !cliente) throw new ErroDaLoja("Para enviar, diga quem é a cliente.");
  if (envia && !endereco) throw new ErroDaLoja("Falta o endereço de quem vai receber.");

  return banco.transaction(
    (tx) => {
      const repetida = tx.select().from(vendas).where(eq(vendas.lote, p.lote)).get();
      if (repetida) {
        // A resposta se perdeu no caminho. Se é a mesma venda, está feita.
        const feitos = tx.select().from(vendaItens).where(eq(vendaItens.vendaId, repetida.id)).all();
        const igual =
          repetida.total === p.total &&
          feitos.length === p.itens.length &&
          feitos.every((f) => p.itens.some((i) => i.varianteId === f.varianteId && i.quantidade === f.quantidade));
        if (igual) return repetida.id;
        throw new ErroDaLoja(`A tentativa anterior já virou a venda nº ${repetida.id}. Confira no Caixa.`);
      }
      const caixa = exigirCaixa(tx);

      const itens = p.itens.map((item) => {
        const v = tx
          .select({
            quantidade: variantes.quantidade,
            tamanho: variantes.tamanho,
            cor: cores.nome,
            nome: produtos.nome,
            preco: produtos.preco,
            custo: produtos.custo,
          })
          .from(variantes)
          .innerJoin(cores, eq(variantes.corId, cores.id))
          .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
          .where(and(eq(variantes.id, item.varianteId), eq(variantes.ativa, true), isNull(produtos.foraDeLinhaEm)))
          .get();
        if (!v) throw new ErroDaLoja("Uma das peças saiu do cadastro. Recarregue a página.");
        if (item.quantidade > v.quantidade) {
          throw new ErroDaLoja(
            v.quantidade
              ? `Só tem ${v.quantidade} de ${v.nome} ${v.tamanho} ${v.cor}.`
              : `${v.nome} ${v.tamanho} ${v.cor} acabou de esgotar.`,
          );
        }
        return { ...item, preco: v.preco, custo: v.custo };
      });

      const subtotal = itens.reduce((t, i) => t + i.preco * i.quantidade, 0);
      const frete = envia ? p.frete : 0;
      const conta = fecharConta({
        subtotal,
        desconto: p.desconto,
        frete,
        pagamentos: p.pagamentos.map((x) => ({ forma: x.forma, valor: x.recebido })),
      });
      if (conta.total !== p.total) throw new ErroDaLoja(`Um preço mudou agora. O total passou para ${reais(conta.total)}.`);
      if (conta.problema) throw new ErroDaLoja(conta.problema);

      const { id } = tx
        .insert(vendas)
        .values({
          lote: p.lote, caixaId: caixa.id, pessoaId, cliente, entrega: p.entrega, endereco,
          subtotal, desconto: p.desconto, frete, total: conta.total,
        })
        .returning()
        .get();
      for (const i of itens) {
        tx.insert(vendaItens).values({ vendaId: id, ...i }).run();
        movimentar(tx, {
          varianteId: i.varianteId,
          tipo: "saida",
          quantidade: -i.quantidade,
          motivo: `Venda nº ${id}`,
          pessoaId,
          lote: p.lote,
        });
      }
      for (const { forma, valor, recebido } of conta.pagos) {
        tx.insert(pagamentos).values({ vendaId: id, forma, valor, recebido }).run();
      }
      return id;
    },
    { behavior: "immediate" },
  );
}

/** Para venda registrada por engano, com o caixa dela ainda aberto. A venda continua na lista, marcada. */
export function desfazerVenda(banco: Banco, id: number, pessoaId: string) {
  banco.transaction(
    (tx) => {
      const venda = tx.select().from(vendas).where(eq(vendas.id, id)).get();
      if (!venda) throw new ErroDaLoja("Não achei essa venda.");
      if (venda.desfeitaEm) return;
      const caixa = caixaAberto(tx);
      if (caixa?.id !== venda.caixaId) throw new ErroDaLoja("O caixa dessa venda já foi fechado. Ela não pode mais ser desfeita.");
      if (trocasAtivas(tx, id).length) throw new ErroDaLoja("Essa venda já teve troca ou devolução. Desfaça a troca antes.");
      if (jaSaiu(tx, id)) throw new ErroDaLoja("Esse pedido já saiu da loja. Registre uma devolução quando a peça voltar.");
      const dinheiro = tx
        .select()
        .from(pagamentos)
        .where(and(eq(pagamentos.vendaId, id), eq(pagamentos.forma, "dinheiro")))
        .get();
      if (dinheiro && dinheiro.valor > esperadoNaGaveta(tx, caixa)) {
        throw new ErroDaLoja(`A gaveta não tem ${reais(dinheiro.valor)} para devolver. Registre um suprimento antes.`);
      }
      tx.update(vendas).set({ desfeitaEm: new Date(), desfeitaPor: pessoaId }).where(eq(vendas.id, id)).run();
      const lote = novoLote();
      for (const i of tx.select().from(vendaItens).where(eq(vendaItens.vendaId, id)).all()) {
        movimentar(tx, {
          varianteId: i.varianteId,
          tipo: "entrada",
          quantidade: i.quantidade,
          motivo: `Venda nº ${id} desfeita`,
          pessoaId,
          lote,
          desfaz: venda.lote,
        });
      }
    },
    { behavior: "immediate" },
  );
}

export function verVenda(banco: Banco, id: number) {
  const linha = banco
    .select({ venda: vendas, pessoa: user.name })
    .from(vendas)
    .innerJoin(user, eq(vendas.pessoaId, user.id))
    .where(eq(vendas.id, id))
    .get();
  if (!linha) return null;
  const itens = banco
    .select({
      varianteId: vendaItens.varianteId,
      nome: produtos.nome,
      foto: produtos.foto,
      tamanho: variantes.tamanho,
      cor: cores.nome,
      quantidade: vendaItens.quantidade,
      preco: vendaItens.preco,
      saldo: movimentos.saldo,
    })
    .from(vendaItens)
    .innerJoin(variantes, eq(vendaItens.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .innerJoin(movimentos, and(eq(movimentos.lote, linha.venda.lote), eq(movimentos.varianteId, vendaItens.varianteId)))
    .where(eq(vendaItens.vendaId, id))
    .orderBy(movimentos.id)
    .all();
  const pagos = banco.select().from(pagamentos).where(eq(pagamentos.vendaId, id)).all();
  return {
    ...linha.venda,
    pessoa: linha.pessoa,
    itens,
    pagamentos: pagos,
    troco: pagos.reduce((t, p) => t + p.recebido - p.valor, 0),
    podeDesfazer:
      !linha.venda.desfeitaEm && caixaAberto(banco)?.id === linha.venda.caixaId && !trocasAtivas(banco, id).length && !jaSaiu(banco, id),
    podeTrocar: !linha.venda.desfeitaEm && itensComACliente(banco, [id]).get(id)!.length > 0,
  };
}
export type Venda = NonNullable<ReturnType<typeof verVenda>>;
