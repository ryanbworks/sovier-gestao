import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { atividades, trocas, user, variantes, vendas } from "@/db/schema";
import { abrirCaixa } from "@/dominio/caixa";
import { novoLote } from "@/dominio/lote";
import { anosDoMei, mesesDoMei, mesValido, salvarVendasDeFora, tetoDe, verMei } from "@/dominio/mei";
import { criarProduto } from "@/dominio/produtos";
import { periodo, resumo } from "@/dominio/relatorios";
import { trocar } from "@/dominio/trocas";
import { desfazerVenda, vender } from "@/dominio/vendas";

let banco: Banco;
let peca: number;
const EM_JUNHO = new Date("2027-06-15T15:00:00Z");
const fora = (mes: string, valor: number, agora = EM_JUNHO) => salvarVendasDeFora(banco, mes, valor, "camila", agora);
const vendaEm = (data: string, frete = 0) => {
  const id = vender(banco, {
    lote: novoLote(), itens: [{ varianteId: peca, quantidade: 1 }], cliente: "Ana", entrega: frete ? "correios" : "loja", endereco: frete ? "54700-000, 10" : "", desconto: 0, frete,
    pagamentos: [{ forma: "pix", recebido: 10000 + frete }], total: 10000 + frete,
  }, "camila");
  banco.update(vendas).set({ criadoEm: new Date(data) }).where(eq(vendas.id, id)).run();
  return id;
};

beforeEach(() => {
  banco = abrirBanco(":memory:");
  migrar(banco);
  banco.insert(user).values({ id: "camila", name: "Camila", email: "camila@exemplo.test" }).run();
  criarProduto(banco, {
    nome: "Vestido", categoria: "Vestidos", custo: 5000, preco: 10000, minimo: 1, foto: null, tamanhos: ["P"], cores: ["Verde"],
    iniciais: [{ cor: "Verde", tamanho: "P", quantidade: 20 }],
  }, "camila");
  peca = banco.select().from(variantes).get()!.id;
  abrirCaixa(banco, 0, "camila");
});

it("o teto de cada ano é o da lei", () => {
  expect([2025, 2026, 2027, 2028, 2030].map(tetoDe)).toEqual([8100000, 8100000, 11000000, 14000000, 14000000]);
});

it("cada venda cai no mês da loja, com frete, e a devolução sai no mês em que aconteceu", () => {
  const a = vendaEm("2027-02-01T02:59:59Z"); // último segundo de janeiro na loja
  vendaEm("2027-02-01T03:00:00Z", 2500);
  vendaEm("2027-01-01T02:59:59Z"); // ainda é 2026
  desfazerVenda(banco, vendaEm("2027-03-10T12:00:00Z"), "camila");
  trocar(banco, { lote: novoLote(), vendaId: a, volta: [{ origem: null, varianteId: peca, quantidade: 1 }], leva: [], defeito: false, forma: null, diferenca: -10000 }, "camila");
  banco.update(trocas).set({ criadoEm: new Date("2027-04-02T12:00:00Z") }).run();
  fora("2027-04", 50000);

  const meses = mesesDoMei(banco, 2027);
  expect(meses.map((m) => m.total)).toEqual([10000, 12500, 0, 40000, 0, 0, 0, 0, 0, 0, 0, 0]);
  expect(meses[3]).toMatchObject({ vendido: 0, devolvido: 10000, fora: 50000 });
  for (const m of meses) expect(m.total - m.fora).toBe(resumo(banco, periodo(m.mes, new Date("2027-12-31T15:00:00Z"))).faturamento);
  expect(mesesDoMei(banco, 2026)[11].total).toBe(10000);
  expect(anosDoMei(banco, EM_JUNHO)).toEqual([2027, 2026]);
});

it("salvar de novo troca o valor do mês e deixa registro de quem mudou", () => {
  const inicio = banco.select().from(atividades).all().length;
  fora("2027-01", 300000);
  fora("2027-01", 200000);
  fora("2027-01", 200000);
  expect(mesesDoMei(banco, 2027)[0].fora).toBe(200000);
  const novas = banco.select().from(atividades).all().slice(inicio);
  expect(novas.map((a) => a.descricao)).toEqual([
    "Mudou as vendas por fora de janeiro de 2027: R$ 0,00 → R$ 3.000,00",
    "Mudou as vendas por fora de janeiro de 2027: R$ 3.000,00 → R$ 2.000,00",
  ]);
  for (const [mes, valor] of [["2027-07", 100], ["2027-13", 100], ["x", 100], ["2027-02", -1], ["2027-02", 1.5], ["2027-02", NaN]] as const) expect(() => fora(mes, valor)).toThrow();
  expect(mesValido("2027-06", EM_JUNHO)).toBe(true);
});

it("avisa pelo ritmo antes de passar", () => {
  fora("2027-04", 900000);
  expect(verMei(banco, 2027, EM_JUNHO)).toMatchObject({ situacao: "ok", total: 900000, falta: 10100000, porMes: 1442857 });
  // Começou em abril: a média é de abril e maio, e não de janeiro a maio.
  fora("2027-05", 1100000);
  expect(verMei(banco, 2027, EM_JUNHO)).toMatchObject({ previsao: 8500000, situacao: "ok" });
  // Metade de junho já foi: conta o que vendeu de verdade e meia média para o resto do mês.
  fora("2027-06", 2500000);
  expect(verMei(banco, 2027, EM_JUNHO)).toMatchObject({ previsao: 11000000, situacao: "ok" });
  fora("2027-06", 2500001);
  expect(verMei(banco, 2027, EM_JUNHO)).toMatchObject({ previsao: 11000001, situacao: "atencao" });
  // No último dia do ano, a previsão é o que foi vendido.
  const fim = verMei(banco, 2027, new Date("2028-01-01T02:00:00Z"));
  expect(fim.previsao).toBe(fim.total);
  expect(verMei(banco, 2027, EM_JUNHO).meses).toHaveLength(6);
});

it("com um mês só, avisa aos 80% do limite", () => {
  fora("2027-06", 8799999);
  expect(verMei(banco, 2027, EM_JUNHO)).toMatchObject({ previsao: null, situacao: "ok" });
  fora("2027-06", 8800000);
  expect(verMei(banco, 2027, EM_JUNHO).situacao).toBe("atencao");
});

it("separa quem passou pouco de quem passou mais de 20%", () => {
  const situacao = (valor: number) => (fora("2026-05", valor), verMei(banco, 2026, EM_JUNHO));
  expect(situacao(8100000)).toMatchObject({ situacao: "ok", falta: 0, corrente: false, previsao: null, porMes: null });
  expect(situacao(8100001).situacao).toBe("passou");
  expect(situacao(9720000).situacao).toBe("passou");
  expect(situacao(9720001)).toMatchObject({ situacao: "passou-muito", falta: 0 });
  expect(verMei(banco, 2026, EM_JUNHO).meses).toHaveLength(12);
});
