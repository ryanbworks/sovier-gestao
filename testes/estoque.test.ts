import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { movimentos, user } from "@/db/schema";
import { acharVariantes, desfazer, historico, pecasDoLote, registrar, type Registro } from "@/dominio/estoque";
import { novoLote } from "@/dominio/lote";
import { contarAlertas, criarProduto, listarProdutos, mudarLinha } from "@/dominio/produtos";

let banco: Banco;
let id: number;
const v = () => listarProdutos(banco, id)[0].variantes;
const saldos = () => v().map((x) => x.quantidade);
const linhas = () => banco.select().from(movimentos).all().length;
const item = (i: number, quantidade: number) => ({ varianteId: v()[i].id, quantidade, visto: v()[i].quantidade });
const fazer = (tipo: Registro["tipo"], itens: Registro["itens"], lote = novoLote()) => {
  const motivo = { entrada: "Compra de fornecedor", saida: "Peça com defeito", ajuste: "Diferença de contagem" }[tipo];
  return { lote, pecas: registrar(banco, { lote, tipo, motivo, itens }, "renata") };
};

beforeEach(() => {
  banco = abrirBanco(":memory:");
  migrar(banco);
  banco.insert(user).values([
    { id: "camila", name: "Camila", email: "camila@exemplo.test" },
    { id: "renata", name: "Renata", email: "renata@exemplo.test" },
  ]).run();
  id = criarProduto(
    banco,
    {
      nome: "Vestido", categoria: "Vestidos", custo: 5000, preco: 10000, minimo: 2, foto: null,
      tamanhos: ["P", "M", "G"], cores: ["Verde"],
      iniciais: ["P", "M", "G"].map((tamanho, i) => ({ cor: "Verde", tamanho, quantidade: 3 + i })),
    },
    "camila",
  );
});

describe("registro", () => {
  it("entrada soma, saída tira e ajuste troca pelo contado", () => {
    expect(fazer("entrada", [item(0, 2), item(1, 0), item(2, 4)]).pecas).toBe(6);
    expect(saldos()).toEqual([5, 4, 9]);
    expect(fazer("saida", [item(1, 1)]).pecas).toBe(1);
    expect(fazer("ajuste", [item(0, 1), item(1, 3), item(2, 10)]).pecas).toBe(5);
    expect(saldos()).toEqual([1, 3, 10]);
    const ultimo = historico(banco, { limite: 1 });
    expect(ultimo.linhas[0]).toMatchObject({ tipo: "ajuste", quantidade: 1, saldo: 10, pessoa: "Renata", nome: "Vestido" });
    expect(
      banco.get<{ n: number }>(sql`select count(*) as n from variantes v where v.quantidade <> (select sum(m.quantidade) from movimentos m where m.variante_id = v.id)`).n,
    ).toBe(0);
  });

  it("não tira mais do que tem, e um item ruim não deixa nada pela metade", () => {
    const antes = linhas();
    expect(() => fazer("saida", [item(0, 1), item(1, 9)])).toThrow("Só tem 4 de M Verde para dar saída.");
    expect(saldos()).toEqual([3, 4, 5]);
    expect(linhas()).toBe(antes);
  });

  it("o mesmo envio repetido conta uma vez só", () => {
    const { lote } = fazer("entrada", [item(0, 2)]);
    expect(fazer("entrada", [item(0, 2), item(1, 0)], lote).pecas).toBe(2);
    expect(() => fazer("entrada", [item(0, 3)], lote)).toThrow("A tentativa anterior já tinha sido registrada.");
    expect(saldos()[0]).toBe(5);

    const contagem = [item(1, 9)];
    const ajuste = fazer("ajuste", contagem);
    expect(fazer("ajuste", contagem, ajuste.lote).pecas).toBe(5);
    expect(saldos()[1]).toBe(9);
  });

  it("recusa a contagem se alguém mexeu no meio", () => {
    const contagem = [item(0, 1)];
    fazer("saida", [item(0, 1)]);
    expect(() => fazer("ajuste", contagem)).toThrow("O estoque de P Verde mudou para 2 agora. Confira a contagem.");
  });

  it.each([
    [{ itens: [] }, "Preencha a quantidade de pelo menos um tamanho."],
    [{ motivo: "Qualquer" }, "Escolha o motivo."],
    [{ lote: "x" }, "Recarregue a página e tente de novo."],
    [{ itens: [{ varianteId: 1, quantidade: 1.5, visto: 3 }] }, "Confira as quantidades."],
    [{ itens: [{ varianteId: 1, quantidade: -1, visto: 3 }] }, "Confira as quantidades."],
    [{ itens: [{ varianteId: 999, quantidade: 1, visto: 0 }] }, "Um desses tamanhos saiu do cadastro. Recarregue a página."],
  ])("recusa %o", (mudanca, mensagem) => {
    const certo: Registro = { lote: novoLote(), tipo: "entrada", motivo: "Compra de fornecedor", itens: [item(0, 1)] };
    expect(() => registrar(banco, { ...certo, ...mudanca }, "renata")).toThrow(mensagem);
    expect(saldos()).toEqual([3, 4, 5]);
  });
});

describe("desfazer", () => {
  it("volta o saldo, uma vez só, e deixa os dois no histórico", () => {
    const { lote } = fazer("entrada", [item(0, 2), item(1, 1)]);
    const antes = linhas();
    desfazer(banco, lote, "camila");
    desfazer(banco, lote, "camila");
    expect(saldos()).toEqual([3, 4, 5]);
    expect(linhas()).toBe(antes + 2);
    expect(historico(banco, { limite: 1 }).linhas[0]).toMatchObject({ motivo: "Entrada desfeita", pessoa: "Camila" });
  });

  it("não desfaz a entrada se as peças já saíram", () => {
    const { lote } = fazer("entrada", [item(0, 2)]);
    fazer("saida", [item(0, 4)]);
    expect(() => desfazer(banco, lote, "camila")).toThrow("Parte dessas peças já saiu. Corrija com um ajuste.");
    expect(saldos()[0]).toBe(1);
  });
});

it("filtra o histórico e conta o total", () => {
  fazer("saida", [item(0, 1)]);
  expect(historico(banco, { limite: 2 })).toMatchObject({ total: 4, linhas: [{}, {}] });
  expect(historico(banco, { limite: 9, tipo: "saida" }).total).toBe(1);
  expect(historico(banco, { limite: 9, varianteIds: [v()[0].id] }).total).toBe(2);
  expect(historico(banco, { limite: 9, varianteIds: [] }).total).toBe(0);
  expect(acharVariantes(banco, "VERDE vest")).toHaveLength(3);
  expect(acharVariantes(banco, v()[2].ean)).toEqual([v()[2].id]);
  expect(acharVariantes(banco, "azul")).toEqual([]);
});

it("etiqueta só das peças que entraram", () => {
  const { lote } = fazer("ajuste", [item(0, 5), item(1, 1)]);
  expect(pecasDoLote(banco, lote).map((p) => p.quantidade)).toEqual([2]);
});

it("alerta conta quem chegou no mínimo e ignora fora de linha", () => {
  expect(contarAlertas(banco)).toBe(0);
  fazer("saida", [item(0, 1), item(1, 4)]);
  expect(contarAlertas(banco)).toBe(2);
  mudarLinha(banco, id, true, "camila");
  expect(contarAlertas(banco)).toBe(0);
});
