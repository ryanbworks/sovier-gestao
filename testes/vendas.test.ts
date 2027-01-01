import { beforeEach, describe, expect, it } from "vitest";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { caixas, movimentos, user, vendas } from "@/db/schema";
import { abrirCaixa, caixaAberto, esperadoNaGaveta, fecharCaixa, lancar, verCaixa } from "@/dominio/caixa";
import { fecharConta } from "@/dominio/conta";
import { desfazer } from "@/dominio/estoque";
import { novoLote } from "@/dominio/lote";
import { criarProduto, editarProduto, listarProdutos, mudarLinha } from "@/dominio/produtos";
import { desfazerVenda, vender, verVenda, type Pedido } from "@/dominio/vendas";

let banco: Banco;
let produto: number;
const cadastro = {
  nome: "Vestido", categoria: "Vestidos", custo: 5000, preco: 10000, minimo: 1, foto: null,
  tamanhos: ["P", "M"], cores: ["Verde"],
  iniciais: [{ cor: "Verde", tamanho: "P", quantidade: 1 }, { cor: "Verde", tamanho: "M", quantidade: 5 }],
};
const v = () => listarProdutos(banco, produto)[0].variantes;
const saldos = () => v().map((x) => x.quantidade);
const gaveta = () => esperadoNaGaveta(banco, caixaAberto(banco)!);
const pedido = (mudanca: Partial<Pedido> = {}): Pedido => ({
  lote: novoLote(), itens: [{ varianteId: v()[1].id, quantidade: 2 }], cliente: "", entrega: "loja", endereco: "",
  desconto: 0, frete: 0, pagamentos: [{ forma: "dinheiro", recebido: 20000 }], total: 20000, ...mudanca,
});
/** Estoque, vendas e caixa iguais a antes. */
const nadaMudou = () => {
  expect(saldos()).toEqual([1, 5]);
  expect(banco.select().from(vendas).all()).toEqual([]);
  expect(gaveta()).toBe(15000);
};

beforeEach(() => {
  banco = abrirBanco(":memory:");
  migrar(banco);
  banco.insert(user).values([
    { id: "camila", name: "Camila", email: "camila@exemplo.test" },
    { id: "renata", name: "Renata", email: "renata@exemplo.test" },
  ]).run();
  produto = criarProduto(banco, cadastro, "camila");
  abrirCaixa(banco, 15000, "renata");
});

describe("conta", () => {
  const conta = (desconto: number, ...pagamentos: [("pix" | "dinheiro" | "credito"), number | null][]) =>
    fecharConta({ subtotal: 35980, desconto, frete: 0, pagamentos: pagamentos.map(([forma, valor]) => ({ forma, valor })) });

  it("dá troco só do dinheiro", () => {
    expect(conta(0, ["dinheiro", 40000])).toMatchObject({ troco: 4020, problema: "", pagos: [{ valor: 35980, recebido: 40000 }] });
    expect(conta(0, ["credito", 30000], ["dinheiro", 10000])).toMatchObject({ troco: 4020, pagos: [{ valor: 30000 }, { valor: 5980 }] });
    expect(conta(0, ["pix", 40000])).toMatchObject({ troco: 0, passou: true, problema: "O pagamento passou do total." });
    expect(conta(0, ["pix", 40000], ["dinheiro", 1000])).toMatchObject({ troco: 1000, problema: "O pagamento passou do total." });
  });
  it("campo vazio completa o que falta", () => {
    expect(conta(980, ["pix", 10000], ["credito", null])).toMatchObject({ total: 35000, falta: 0, problema: "", pagos: [{ valor: 10000 }, { valor: 25000 }] });
  });
  it.each([
    [conta(0), "Escolha a forma de pagamento."],
    [conta(0, ["pix", 30000]), "Ainda faltam R$ 59,80."],
    [conta(35980, ["pix", null]), "O desconto não pode zerar a venda."],
    [conta(40000, ["pix", null]), "Confira o desconto e o frete."],
    [conta(0, ["pix", 35980], ["credito", null]), "Informe o valor em Crédito."],
    [conta(0, ["pix", 35980], ["dinheiro", 5000]), "As outras formas já pagam tudo. Tire o dinheiro."],
  ])("não conclui: %#", (c, problema) => expect(c.problema).toBe(problema));
});

describe("venda", () => {
  it("baixa o estoque, guarda o pagamento e entra no caixa", () => {
    const id = vender(
      banco,
      pedido({
        itens: [{ varianteId: v()[1].id, quantidade: 2 }, { varianteId: v()[0].id, quantidade: 1 }],
        cliente: " Ana ", entrega: "correios", endereco: "54700-000, 10", desconto: 1000, frete: 2500, total: 31500,
        pagamentos: [{ forma: "pix", recebido: 10000 }, { forma: "dinheiro", recebido: 25000 }],
      }),
      "camila",
    );
    expect(saldos()).toEqual([0, 3]);
    expect(gaveta()).toBe(15000 + 21500);
    expect(verVenda(banco, id)).toMatchObject({
      cliente: "Ana", subtotal: 30000, total: 31500, troco: 3500, pessoa: "Camila", podeDesfazer: true,
      itens: [{ tamanho: "M", quantidade: 2, preco: 10000, saldo: 3 }, { tamanho: "P", saldo: 0 }],
    });
    expect(banco.select().from(movimentos).all().at(-1)).toMatchObject({ motivo: `Venda nº ${id}`, tipo: "saida", quantidade: -1 });
  });

  it("frete não entra em venda na loja", () => {
    expect(() => vender(banco, pedido({ frete: 2500, total: 22500 }), "camila")).toThrow("Um preço mudou agora.");
    nadaMudou();
  });

  it("a última peça só sai uma vez", () => {
    const ultima = () => pedido({ itens: [{ varianteId: v()[0].id, quantidade: 1 }], total: 10000, pagamentos: [{ forma: "pix", recebido: 10000 }] });
    vender(banco, ultima(), "camila");
    expect(() => vender(banco, ultima(), "renata")).toThrow("Vestido P Verde acabou de esgotar.");
    expect(saldos()).toEqual([0, 5]);
  });

  it("a mesma venda repetida conta uma vez só", () => {
    const p = pedido();
    const id = vender(banco, p, "camila");
    expect(vender(banco, p, "camila")).toBe(id);
    expect(() => vender(banco, { ...p, itens: [{ varianteId: v()[1].id, quantidade: 1 }], total: 10000 }, "camila")).toThrow(
      `A tentativa anterior já virou a venda nº ${id}.`,
    );
    expect(saldos()).toEqual([1, 3]);
    expect(gaveta()).toBe(35000);
  });

  it("para se o preço mudou, e o preço antigo fica na venda feita", () => {
    const id = vender(banco, pedido(), "camila");
    editarProduto(banco, produto, { ...cadastro, preco: 12000, iniciais: [] }, "renata");
    expect(() => vender(banco, pedido(), "camila")).toThrow("Um preço mudou agora. O total passou para R$ 240,00.");
    expect(verVenda(banco, id)!.itens[0].preco).toBe(10000);
  });

  it.each<[Partial<Pedido>, string]>([
    [{ itens: [] }, "Bipe pelo menos uma peça."],
    [{ itens: [{ varianteId: 2, quantidade: 6 }], total: 60000 }, "Só tem 5 de Vestido M Verde."],
    [{ itens: [{ varianteId: 2, quantidade: 0.5 }] }, "Confira as quantidades."],
    [{ itens: [{ varianteId: 2, quantidade: 1 }, { varianteId: 2, quantidade: 1 }] }, "Confira as quantidades."],
    [{ itens: [{ varianteId: 99, quantidade: 1 }] }, "Uma das peças saiu do cadastro."],
    [{ entrega: "entrega" }, "Para enviar, diga quem é a cliente."],
    [{ entrega: "entrega", cliente: "Ana" }, "Falta o endereço de quem vai receber."],
    [{ pagamentos: [{ forma: "pix", recebido: 10000 }] }, "Ainda faltam R$ 100,00."],
    [{ pagamentos: [{ forma: "pix", recebido: -5 }, { forma: "dinheiro", recebido: 20005 }] }, "Informe o valor em Pix."],
    [{ desconto: -1000, total: 21000 }, "Confira o desconto e o frete."],
    [{ desconto: 0.5 }, "Confira os valores."],
    [{ lote: "x" }, "Recarregue a página e tente de novo."],
  ])("recusa %o e não deixa nada pela metade", (mudanca, mensagem) => {
    expect(() => vender(banco, pedido(mudanca), "camila")).toThrow(mensagem);
    nadaMudou();
  });

  // A tela nunca manda isto. Quem mexer no pedido por fora dela também não consegue.
  it.each<[string, (id: number) => Partial<Pedido>]>([
    ["preço inventado", () => ({ total: 1, pagamentos: [{ forma: "pix", recebido: 1 }] })],
    ["quantidade negativa", (id) => ({ itens: [{ varianteId: id, quantidade: -2 }], total: -20000, pagamentos: [{ forma: "pix", recebido: -20000 }] })],
    ["quantidade zero", (id) => ({ itens: [{ varianteId: id, quantidade: 0 }], total: 0, pagamentos: [] })],
    ["meia peça", (id) => ({ itens: [{ varianteId: id, quantidade: 0.5 }], total: 5000, pagamentos: [{ forma: "pix", recebido: 5000 }] })],
    ["a mesma peça repetida além do estoque", (id) => ({ itens: Array.from({ length: 6 }, () => ({ varianteId: id, quantidade: 1 })), total: 60000, pagamentos: [{ forma: "pix", recebido: 60000 }] })],
    ["desconto negativo", () => ({ desconto: -500, total: 20500, pagamentos: [{ forma: "pix", recebido: 20500 }] })],
    ["desconto maior que a venda", () => ({ desconto: 20100, total: -100, pagamentos: [{ forma: "pix", recebido: -100 }] })],
    ["frete negativo", () => ({ entrega: "entrega", cliente: "Gabi", endereco: "Rua A", frete: -500, total: 19500, pagamentos: [{ forma: "pix", recebido: 19500 }] })],
    ["pagamento negativo escondido no meio", () => ({ pagamentos: [{ forma: "pix", recebido: 20500 }, { forma: "credito", recebido: -500 }] })],
    ["número que não é número", () => ({ total: NaN, desconto: NaN })],
  ])("recusa venda com %s", (_, mudar) => {
    expect(() => vender(banco, pedido(mudar(v()[1].id)), "camila")).toThrow();
    nadaMudou();
  });

  it("não vende com o caixa fechado nem peça fora de linha", () => {
    mudarLinha(banco, produto, true, "camila");
    expect(() => vender(banco, pedido(), "camila")).toThrow("Uma das peças saiu do cadastro.");
    mudarLinha(banco, produto, false, "camila");
    fecharCaixa(banco, { caixaId: 1, contado: 15000, visto: 15000, observacao: "" }, "camila");
    expect(() => vender(banco, pedido(), "camila")).toThrow("O caixa está fechado.");
  });
});

describe("desfazer venda", () => {
  it("volta as peças e o dinheiro, uma vez só, e a venda continua na lista", () => {
    const id = vender(banco, pedido(), "camila");
    desfazerVenda(banco, id, "renata");
    desfazerVenda(banco, id, "renata");
    expect(saldos()).toEqual([1, 5]);
    expect(gaveta()).toBe(15000);
    expect(verCaixa(banco)!.linhas).toMatchObject([{ descricao: `Venda nº ${id}`, desfeita: true }]);
    expect(verVenda(banco, id)!.podeDesfazer).toBe(false);
  });
  it("não deixa desfazer pelo estoque, sem o dinheiro na gaveta nem depois de fechar", () => {
    const p = pedido();
    const id = vender(banco, p, "camila");
    expect(() => desfazer(banco, p.lote, "camila")).toThrow("Isso é uma venda.");
    lancar(banco, { lote: novoLote(), tipo: "sangria", valor: 30000, descricao: "" }, "camila");
    expect(() => desfazerVenda(banco, id, "camila")).toThrow("A gaveta não tem R$ 200,00 para devolver.");
    fecharCaixa(banco, { caixaId: 1, contado: 5000, visto: 5000, observacao: "" }, "camila");
    expect(() => desfazerVenda(banco, id, "camila")).toThrow("O caixa dessa venda já foi fechado.");
    expect(saldos()).toEqual([1, 3]);
  });
});

describe("caixa", () => {
  it("fecha com a diferença certa e o próximo começa do zero", () => {
    vender(banco, pedido({ pagamentos: [{ forma: "credito", recebido: 5000 }, { forma: "dinheiro", recebido: 20000 }] }), "camila");
    const sangria = { lote: novoLote(), tipo: "sangria" as const, valor: 10000, descricao: "" };
    lancar(banco, sangria, "camila");
    lancar(banco, sangria, "camila");
    lancar(banco, { lote: novoLote(), tipo: "despesa", valor: 1850, descricao: "Sacolas" }, "renata");
    lancar(banco, { lote: novoLote(), tipo: "suprimento", valor: 500, descricao: "" }, "renata");
    const caixa = verCaixa(banco)!;
    expect(caixa).toMatchObject({ aberto: true, inicial: 15000, saidas: 11850, suprimento: 500, esperado: 18650, quemAbriu: "Renata" });
    expect(caixa.formas.map((f) => f.valor)).toEqual([0, 15000, 5000, 0]);
    expect(caixa.linhas).toHaveLength(5);

    expect(() => fecharCaixa(banco, { caixaId: 1, contado: 18000, visto: 15000, observacao: "" }, "camila")).toThrow("O esperado passou para R$ 186,50.");
    expect(fecharCaixa(banco, { caixaId: 1, contado: 18000, visto: 18650, observacao: "Faltou moeda" }, "camila")).toBe(-650);
    expect(() => fecharCaixa(banco, { caixaId: 1, contado: 18000, visto: 18650, observacao: "" }, "camila")).toThrow("Esse caixa já foi fechado.");
    expect(verCaixa(banco)).toMatchObject({ aberto: false, contado: 18000, esperado: 18650, quemFechou: "Camila" });

    abrirCaixa(banco, 0, "camila");
    expect(verCaixa(banco)).toMatchObject({ aberto: true, esperado: 0, linhas: [] });
  });
  it("só um caixa aberto por vez, e a gaveta não fica negativa", () => {
    expect(() => abrirCaixa(banco, 0, "camila")).toThrow("O caixa já foi aberto por Renata.");
    expect(() => banco.insert(caixas).values({ inicial: 0, abertoPor: "camila" }).run()).toThrow();
    expect(() => lancar(banco, { lote: novoLote(), tipo: "sangria", valor: 15001, descricao: "" }, "camila")).toThrow("A gaveta só tem R$ 150,00.");
    expect(() => lancar(banco, { lote: novoLote(), tipo: "sangria", valor: 0, descricao: "" }, "camila")).toThrow("Digite o valor.");
    expect(gaveta()).toBe(15000);
  });
});
