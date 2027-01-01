import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { movimentos, pedidoPassos, user, variantes, vendas } from "@/db/schema";
import { abrirCaixa, caixaAberto, esperadoNaGaveta, fecharCaixa, verCaixa } from "@/dominio/caixa";
import { ErroDaLoja } from "@/dominio/erro";
import { desfazer } from "@/dominio/estoque";
import { novoLote } from "@/dominio/lote";
import { avancar, contarPendentes, filtrarPedidos, listarPedidos, mensagemDoPedido, pendentes, voltarPasso } from "@/dominio/pedidos";
import { criarProduto, editarProduto, listarProdutos } from "@/dominio/produtos";
import { acumulado, listarVendas, maisVendidos, mesesAnteriores, periodo, porForma, resumo } from "@/dominio/relatorios";
import { cancelarPedido, desfazerTroca, itensComACliente, repartir, trocar, verTrocas, type PedidoDeTroca } from "@/dominio/trocas";
import { desfazerVenda, vender, verVenda, type Pedido } from "@/dominio/vendas";
import { diasNoMes, inicioDo } from "@/dominio/data";

let banco: Banco;
let ids: number[];
const vestido = {
  nome: "Vestido", categoria: "Vestidos", custo: 5000, preco: 10000, minimo: 1, foto: null, tamanhos: ["P", "M"], cores: ["Verde"],
  iniciais: [{ cor: "Verde", tamanho: "P", quantidade: 4 }, { cor: "Verde", tamanho: "M", quantidade: 5 }],
};
const saia = { ...vestido, nome: "Saia", categoria: "Saias", custo: 3000, preco: 6000, tamanhos: ["P"], iniciais: [{ cor: "Verde", tamanho: "P", quantidade: 6 }] };
const saldos = () => banco.select().from(variantes).orderBy(variantes.id).all().map((v) => v.quantidade);
const gaveta = () => esperadoNaGaveta(banco, caixaAberto(banco)!);
const comEla = (id: number) => itensComACliente(banco, [id]).get(id)!;
const pix = () => porForma(banco, periodo("hoje")).find((f) => f.forma === "pix")!.valor;

const venda = (mudanca: Partial<Pedido> = {}) =>
  vender(banco, {
    lote: novoLote(), itens: [{ varianteId: ids[0], quantidade: 1 }], cliente: "Ana", entrega: "loja", endereco: "", desconto: 0, frete: 0,
    pagamentos: [{ forma: "dinheiro", recebido: mudanca.total ?? 10000 }], total: 10000, ...mudanca,
  }, "camila");
const pedido = () => venda({ entrega: "correios", endereco: "54700-000, 10", frete: 2500, total: 12500 });
const troca = (vendaId: number, mudanca: Partial<PedidoDeTroca> = {}): PedidoDeTroca => ({
  lote: novoLote(), vendaId, volta: [{ origem: null, varianteId: ids[0], quantidade: 1 }], leva: [], defeito: false, forma: null, diferenca: -10000, ...mudanca,
});

beforeEach(() => {
  banco = abrirBanco(":memory:");
  migrar(banco);
  banco.insert(user).values([
    { id: "camila", name: "Camila", email: "camila@exemplo.test" },
    { id: "renata", name: "Renata", email: "renata@exemplo.test" },
  ]).run();
  for (const p of [vestido, saia]) criarProduto(banco, p, "camila");
  ids = banco.select().from(variantes).orderBy(variantes.id).all().map((v) => v.id);
  abrirCaixa(banco, 15000, "renata");
});

describe("troca e devolução", () => {
  it("devolução volta a peça e sai em Pix, mesmo se ela pagou em dinheiro", () => {
    const id = venda();
    trocar(banco, troca(id), "renata");
    expect(saldos()).toEqual([4, 5, 6]);
    expect(gaveta()).toBe(25000);
    expect(pix()).toBe(-10000);
    expect(verCaixa(banco)!.linhas[0]).toMatchObject({ descricao: `Devolução da venda nº ${id}`, forma: "pix", valor: -10000, pessoa: "Renata" });
    expect(comEla(id)).toEqual([]);
    expect(verVenda(banco, id)!.podeTrocar).toBe(false);
    expect(() => trocar(banco, troca(id), "renata")).toThrow("Essa peça já tinha sido devolvida.");
  });

  it("vale o que ela pagou, com o desconto do dia, sem perder centavo", () => {
    expect(repartir([10000, 10000, 10000], 20000)).toEqual([6667, 6666, 6667]);
    const id = venda({ itens: [{ varianteId: ids[0], quantidade: 2 }, { varianteId: ids[2], quantidade: 1 }], desconto: 3333, total: 22667 });
    expect(comEla(id).flatMap((i) => i.valores).reduce((a, b) => a + b)).toBe(22667);
    const [a] = comEla(id)[0].valores;
    trocar(banco, troca(id, { diferenca: -a }), "camila");
    const resto = comEla(id).flatMap((i) => i.valores).reduce((x, y) => x + y);
    trocar(banco, troca(id, { volta: comEla(id).map((i) => ({ origem: i.origem, varianteId: i.varianteId, quantidade: i.valores.length })), diferenca: -resto }), "camila");
    expect(pix()).toBe(-22667);
    expect(resumo(banco, periodo("hoje"))).toMatchObject({ faturamento: 0, lucro: 0 });
  });

  it("ela paga a diferença, e a peça que levou pode ser trocada depois", () => {
    const id = venda({ itens: [{ varianteId: ids[2], quantidade: 1 }], total: 6000 });
    const p = troca(id, { volta: [{ origem: null, varianteId: ids[2], quantidade: 1 }], leva: [{ varianteId: ids[1], quantidade: 1 }], diferenca: 4000 });
    expect(() => trocar(banco, p, "camila")).toThrow("Escolha como ela paga a diferença.");
    const t = trocar(banco, { ...p, forma: "dinheiro" }, "camila");
    expect(trocar(banco, { ...p, forma: "dinheiro" }, "camila")).toBe(t);
    expect(saldos()).toEqual([4, 4, 6]);
    expect(gaveta()).toBe(25000);
    expect(comEla(id)).toMatchObject([{ origem: t, tamanho: "M", valores: [10000] }]);

    editarProduto(banco, 1, { ...vestido, preco: 15000, iniciais: [] }, "camila");
    trocar(banco, troca(id, { volta: [{ origem: t, varianteId: ids[1], quantidade: 1 }] }), "camila");
    expect(pix()).toBe(-10000);
    expect(() => desfazerTroca(banco, t, "camila")).toThrow("Desfaça a última primeiro.");
  });

  it("peça com defeito fica fora da venda e troca pela mesma", () => {
    const id = venda();
    trocar(banco, troca(id, { defeito: true, leva: [{ varianteId: ids[0], quantidade: 1 }], diferenca: 0 }), "camila");
    expect(saldos()).toEqual([2, 5, 6]);
    expect(verCaixa(banco)!.linhas).toHaveLength(1);
    expect(resumo(banco, periodo("hoje"))).toMatchObject({ faturamento: 10000, lucro: 0 });
  });

  it("volta para um tamanho que tinha saído do cadastro", () => {
    const id = venda({ itens: [{ varianteId: ids[0], quantidade: 4 }], total: 40000 });
    editarProduto(banco, 1, { ...vestido, tamanhos: ["M"], iniciais: [] }, "camila");
    trocar(banco, troca(id), "camila");
    expect(listarProdutos(banco, 1)[0].variantes.map((v) => [v.tamanho, v.quantidade])).toEqual([["P", 1], ["M", 5]]);
  });

  it.each<[Partial<PedidoDeTroca>, string]>([
    [{ volta: [] }, "Marque a peça que ela devolveu."],
    [{ volta: [{ origem: null, varianteId: 1, quantidade: 2 }] }, "Essa peça já tinha sido devolvida."],
    [{ volta: [{ origem: null, varianteId: 1, quantidade: 0.5 }] }, "Confira as quantidades."],
    [{ volta: [{ origem: null, varianteId: 1, quantidade: 1 }, { origem: null, varianteId: 1, quantidade: 1 }] }, "Confira as quantidades."],
    [{ volta: [{ origem: 9, varianteId: 1, quantidade: 1 }] }, "Essa peça já tinha sido devolvida."],
    [{ leva: [{ varianteId: 3, quantidade: 7 }] }, "Só tem 6 de Saia P Verde."],
    [{ diferenca: -9000 }, "Um preço mudou agora."],
    [{ vendaId: 99 }, "Não achei essa venda."],
    [{ lote: "x" }, "Recarregue a página"],
  ])("recusa %o e nada muda", (mudanca, mensagem) => {
    const id = venda();
    expect(() => trocar(banco, troca(id, mudanca), "camila")).toThrow(mensagem);
    expect(saldos()).toEqual([3, 5, 6]);
    expect([gaveta(), pix()]).toEqual([25000, 0]);
  });

  it("desfazer volta tudo, uma vez só, e só com o caixa aberto", () => {
    const id = venda();
    const p = troca(id, { leva: [{ varianteId: ids[2], quantidade: 1 }], diferenca: -4000 });
    const t = trocar(banco, p, "camila");
    expect(() => desfazer(banco, p.lote, "camila")).toThrow("Isso é uma troca.");
    expect(() => desfazerVenda(banco, id, "camila")).toThrow("Desfaça a troca antes.");
    expect(verTrocas(banco, id)).toMatchObject([{ podeDesfazer: true, volta: [{ valor: 10000 }], leva: [{ valor: 6000 }] }]);
    desfazerTroca(banco, t, "renata");
    desfazerTroca(banco, t, "renata");
    expect(saldos()).toEqual([3, 5, 6]);
    expect(pix()).toBe(0);
    expect(comEla(id)).toMatchObject([{ origem: null, valores: [10000] }]);

    const outra = trocar(banco, { ...p, lote: novoLote() }, "camila");
    fecharCaixa(banco, { caixaId: 1, contado: 25000, visto: 25000, observacao: "" }, "camila");
    expect(() => desfazerTroca(banco, outra, "camila")).toThrow("O caixa dessa troca já foi fechado.");
    expect(() => trocar(banco, troca(id, { volta: [{ origem: outra, varianteId: ids[2], quantidade: 1 }], diferenca: -6000 }), "camila")).toThrow("O caixa está fechado.");
  });

  it("não desfaz a devolução se a peça já foi vendida de novo", () => {
    const id = venda({ itens: [{ varianteId: ids[0], quantidade: 4 }], total: 40000 });
    const t = trocar(banco, troca(id), "camila");
    venda();
    expect(() => desfazerTroca(banco, t, "camila")).toThrow("já foi vendida de novo");
    expect(saldos()[0]).toBe(0);
  });
});

describe("pedidos", () => {
  const passo = (vendaId: number, p: "separado" | "enviado" | "entregue", rastreio = "") => avancar(banco, { vendaId, passo: p, rastreio }, "renata");
  const ver = (id: number) => listarPedidos(banco, id)[0];

  it("anda de separar até entregue, com nome e hora em cada passo", () => {
    venda();
    const id = pedido();
    expect(listarPedidos(banco)).toHaveLength(1);
    expect(ver(id)).toMatchObject({ etapa: "separar", total: 12500, pago: "Dinheiro", historico: [{ nome: "Venda concluída", pessoa: "Camila" }] });
    expect(() => passo(id, "enviado", "AA123456789BR")).toThrow("Esse pedido mudou agora.");
    expect(passo(id, "separado")).toBe("Peças separadas");
    passo(id, "separado");
    expect(() => passo(id, "enviado")).toThrow("Digite o código de rastreio");
    expect(() => passo(id, "enviado", "123")).toThrow("O código tem 2 letras");
    passo(id, "enviado", " aa123456789 br");
    expect(ver(id)).toMatchObject({ etapa: "caminho", rastreio: "AA123456789BR" });
    expect(mensagemDoPedido(ver(id))).toBe("Oi, Ana! Seu pedido foi enviado. O código de rastreio é AA123456789BR.");
    expect(() => cancelarPedido(banco, id, "camila")).toThrow("Esse pedido já saiu.");
    expect(() => desfazerVenda(banco, id, "camila")).toThrow("Esse pedido já saiu");
    passo(id, "entregue");
    expect(ver(id).historico.map((h) => h.nome)).toEqual(["Entregue", "Enviado pelos Correios", "Peças separadas", "Venda concluída"]);
    voltarPasso(banco, id, "entregue");
    expect(ver(id).etapa).toBe("caminho");
    expect(() => voltarPasso(banco, id, "separado")).toThrow("já andou de novo");
    expect(banco.select().from(pedidoPassos).all()).toHaveLength(3);
  });

  it("cancelar devolve tudo em Pix, com o frete, uma vez só, e dá para desfazer", () => {
    const id = pedido();
    expect(contarPendentes(banco)).toBe(1);
    const { trocaId, devolver } = cancelarPedido(banco, id, "camila");
    expect(devolver).toBe(12500);
    expect(cancelarPedido(banco, id, "renata")).toEqual({ trocaId, devolver });
    expect(saldos()).toEqual([4, 5, 6]);
    expect(pix()).toBe(-12500);
    expect(gaveta()).toBe(27500);
    expect(resumo(banco, periodo("hoje"))).toMatchObject({ faturamento: 0, vendas: 0, ticket: 0, lucro: 0, devolvido: 12500 });
    expect(contarPendentes(banco)).toBe(0);
    expect(() => passo(id, "separado")).toThrow("Esse pedido foi cancelado.");
    expect(filtrarPedidos(listarPedidos(banco), { busca: "" })).toHaveLength(0);
    expect(filtrarPedidos(listarPedidos(banco), { etapa: "cancelado", busca: "ana" })).toHaveLength(1);
    desfazerTroca(banco, trocaId, "camila");
    expect(ver(id).etapa).toBe("separar");
    expect(saldos()).toEqual([3, 5, 6]);
  });

  it("troca antes de separar muda as peças do pedido", () => {
    const id = pedido();
    trocar(banco, troca(id, { leva: [{ varianteId: ids[1], quantidade: 1 }], diferenca: 0 }), "camila");
    expect(ver(id)).toMatchObject({ etapa: "separar", itens: [{ tamanho: "M" }], total: 12500 });
    expect(cancelarPedido(banco, id, "camila").devolver).toBe(12500);
    expect(saldos()).toEqual([4, 5, 6]);
  });

  it("chama pelo nome, mesmo com o WhatsApp no campo", () => {
    const base = { etapa: "separar" as const, entrega: "entrega" as const, rastreio: null };
    expect(mensagemDoPedido({ ...base, cliente: "Bia (81) 99999-0000" })).toMatch(/^Oi, Bia! /);
    expect(mensagemDoPedido({ ...base, cliente: "81999990000" })).toMatch(/^Oi! Recebemos/);
  });
});

describe("relatórios", () => {
  it("cada dia fica no dia da loja, e o mês fecha certo", () => {
    expect(diasNoMes("2028-02")).toBe(29);
    const agora = new Date("2027-01-01T01:30:00Z"); // 22:30 de 31/12 na loja
    expect(periodo("hoje", agora)).toMatchObject({ primeiro: "2026-12-31", texto: "31 de dezembro" });
    expect(periodo("7dias", agora).texto).toBe("de 25 a 31 de dezembro");
    expect(periodo("7dias", new Date("2027-01-03T15:00:00Z")).texto).toBe("de 28 de dezembro a 3 de janeiro");
    expect(periodo("2099-01", agora)).toMatchObject({ chave: "2026-12", nome: "dezembro" });
    expect(periodo("2026-11", agora)).toMatchObject({ texto: "de 1 a 30 de novembro", ate: inicioDo("2026-12-01") });

    const [a, b, c] = [venda(), venda(), venda()];
    const datar = (id: number, data: string) => banco.update(vendas).set({ criadoEm: new Date(data) }).where(eq(vendas.id, id)).run();
    datar(a, "2026-12-01T02:59:59Z"); // último segundo de novembro
    datar(b, "2026-12-01T03:00:00Z"); // primeiro segundo de dezembro
    datar(c, "2027-01-01T02:59:59Z");
    expect(resumo(banco, periodo("2026-12", agora)).faturamento).toBe(20000);
    expect(acumulado(banco, "2026-12", 31).filter((x) => x === 10000)).toHaveLength(30);
    expect(acumulado(banco, "2026-12", 31).at(-1)).toBe(20000);
    expect(acumulado(banco, "2026-11", 30).slice(-2)).toEqual([0, 10000]);
    expect(mesesAnteriores(banco, agora)).toEqual(["2026-11"]);
    expect(listarVendas(banco, { ...periodo("2026-12", agora), limite: 1 })).toMatchObject({ linhas: [{ id: c, formas: "Dinheiro" }], temMais: true });
  });

  it("mais vendidos desconta o que voltou", () => {
    const id = venda({ itens: [{ varianteId: ids[0], quantidade: 2 }], desconto: 2000, total: 18000 });
    trocar(banco, troca(id, { leva: [{ varianteId: ids[2], quantidade: 1 }], diferenca: -3000 }), "camila");
    expect(maisVendidos(banco, periodo("hoje"), 5)).toMatchObject([{ nome: "Vestido", quantidade: 1, valor: 9000 }, { nome: "Saia", quantidade: 1, valor: 6000 }]);
  });

  it("depois de um dia misturado, estoque, caixa e relatório contam a mesma história", () => {
    let semente = 7;
    const sorte = (n: number) => (semente = (semente * 48271) % 2147483647) % n;
    const inicio = saldos().reduce((a, b) => a + b);
    const feitas: number[] = [];
    let recusadas = 0;
    for (let i = 0; i < 400; i++) {
      try {
        const id = feitas[sorte(feitas.length || 1)];
        const tipo = sorte(6);
        if (tipo < 2 || !id) {
          const q = 1 + sorte(2);
          const k = sorte(3);
          const desconto = sorte(999);
          const envia = sorte(2) === 1;
          const frete = envia ? sorte(3000) : 0;
          const total = [10000, 10000, 6000][k] * q - desconto + frete;
          feitas.push(venda({
            itens: [{ varianteId: ids[k], quantidade: q }], desconto, frete, total, entrega: envia ? "entrega" : "loja", endereco: "Rua A",
            pagamentos: [{ forma: "pix", recebido: 1000 }, { forma: "dinheiro", recebido: total }],
          }));
        } else if (tipo === 2) desfazerVenda(banco, id, "camila");
        else if (tipo === 3) cancelarPedido(banco, id, "camila");
        else if (tipo === 4) {
          const t = verTrocas(banco, id).findLast((x) => x.podeDesfazer);
          if (t) desfazerTroca(banco, t.id, "camila");
        } else {
          const itens = comEla(id);
          const item = itens[sorte(itens.length || 1)];
          const k = sorte(3);
          const leva = sorte(2) && item ? [{ varianteId: ids[k], quantidade: 1 }] : [];
          if (item) {
            trocar(banco, troca(id, {
              volta: [{ origem: item.origem, varianteId: item.varianteId, quantidade: 1 }], leva, defeito: sorte(4) === 0, forma: sorte(2) ? "dinheiro" : "credito",
              diferenca: (leva.length ? [10000, 10000, 6000][k] : 0) - item.valores[0],
            }), "renata");
          }
        }
      } catch (e) {
        if (!(e instanceof ErroDaLoja)) throw e;
        recusadas++;
      }
    }
    expect(feitas.length).toBeGreaterThan(20);
    expect(recusadas).toBeGreaterThan(20);
    const hoje = periodo("hoje");
    const total = resumo(banco, hoje);
    expect(porForma(banco, hoje).reduce((t, f) => t + f.valor, 0)).toBe(total.faturamento);
    const caixa = verCaixa(banco)!;
    expect(caixa.formas.map((f) => f.valor)).toEqual(porForma(banco, hoje).map((f) => f.valor));
    const valendo = caixa.linhas.filter((l) => !l.desfeita);
    expect(valendo.reduce((t, l) => t + l.valor, 0)).toBe(total.faturamento);
    expect(gaveta()).toBe(15000 + valendo.filter((l) => l.forma === "dinheiro").reduce((t, l) => t + l.valor, 0));
    expect(acumulado(banco, hoje.primeiro.slice(0, 7), 31).at(-1)).toBe(total.faturamento);
    expect(contarPendentes(banco)).toBe(pendentes(listarPedidos(banco)));
    // O saldo de cada peça é a soma do histórico dela.
    const historia = banco.select({ v: movimentos.varianteId, q: sql<number>`sum(${movimentos.quantidade})` }).from(movimentos).groupBy(movimentos.varianteId).all();
    expect(historia.map((h) => h.q)).toEqual(saldos());
    // O que está com as clientes, mais a arara, mais os defeitos, é tudo o que entrou.
    const valem = banco.select().from(vendas).all().filter((v) => !v.desfeitaEm).map((v) => v.id);
    const fora = [...itensComACliente(banco, valem).values()].flat().reduce((t, i) => t + i.valores.length, 0);
    const defeitos = valem.flatMap((id) => verTrocas(banco, id)).filter((t) => t.defeito && !t.desfeitaEm).flatMap((t) => t.volta).reduce((t, i) => t + i.quantidade, 0);
    expect(saldos().reduce((a, b) => a + b) + fora + defeitos).toBe(inicio);
    expect(maisVendidos(banco, hoje, 9).reduce((t, p) => t + p.quantidade, 0)).toBe(fora);
  });
});
