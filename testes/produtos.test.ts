import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { abrirBanco, migrar, type Banco } from "@/db/conexao";
import { atividades, movimentos, user, variantes } from "@/db/schema";
import { movimentar } from "@/dominio/estoque";
import {
  criarProduto,
  editarProduto,
  filtrar,
  listarProdutos,
  mudarLinha,
  ultimosMovimentos,
  type DadosDoProduto,
} from "@/dominio/produtos";

let banco: Banco;

const vestido: DadosDoProduto = {
  nome: "Vestido midi poá",
  categoria: "Vestidos",
  custo: 5800,
  preco: 13990,
  minimo: 2,
  foto: null,
  tamanhos: ["G", "P", "M"],
  cores: ["Verde", "Vermelho"],
  iniciais: [
    { cor: "Verde", tamanho: "P", quantidade: 5 },
    { cor: "Vermelho", tamanho: "M", quantidade: 3 },
  ],
};
const ver = (id: number) => listarProdutos(banco, id)[0];
const saldosBatem = () =>
  banco.get<{ n: number }>(
    sql`select count(*) as n from variantes v where v.quantidade <> (select coalesce(sum(m.quantidade), 0) from movimentos m where m.variante_id = v.id)`,
  ).n === 0;

beforeEach(() => {
  banco = abrirBanco(":memory:");
  migrar(banco);
  banco.insert(user).values({ id: "camila", name: "Camila", email: "camila@exemplo.test" }).run();
});

describe("cadastro", () => {
  it("cria uma variante por cor e tamanho, em ordem", () => {
    const p = ver(criarProduto(banco, vestido, "camila"));
    expect(p.tamanhos).toEqual([
      { nome: "P", quantidade: 5 },
      { nome: "M", quantidade: 3 },
      { nome: "G", quantidade: 0 },
    ]);
    expect(p.variantes.map((v) => `${v.cor} ${v.tamanho}`)).toEqual([
      "Verde P", "Verde M", "Verde G", "Vermelho P", "Vermelho M", "Vermelho G",
    ]);
    expect([p.total, p.situacao, p.esgotados]).toEqual([8, "esgotado", 1]);
    expect(saldosBatem()).toBe(true);
  });

  it("registra a entrada inicial com o nome de quem cadastrou", () => {
    const id = criarProduto(banco, vestido, "camila");
    expect(ultimosMovimentos(banco, id).map((m) => [m.pessoa, m.motivo, m.quantidade])).toEqual([
      ["Camila", "Estoque inicial", 3],
      ["Camila", "Estoque inicial", 5],
    ]);
  });

  it("não repete código entre produtos nem entre cores parecidas", () => {
    criarProduto(banco, vestido, "camila");
    criarProduto(banco, vestido, "camila");
    const todas = listarProdutos(banco).flatMap((p) => p.variantes);
    expect(new Set(todas.map((v) => v.sku)).size).toBe(12);
    expect(new Set(todas.map((v) => v.ean)).size).toBe(12);
    expect(listarProdutos(banco).map((p) => p.codigo)).toEqual(["VMP2", "VMP"]);
  });

  it.each([
    [{ nome: "  " }, "Diga o nome da peça."],
    [{ preco: 0 }, "Informe o preço de venda."],
    [{ tamanhos: [] }, "Escolha pelo menos um tamanho."],
    [{ cores: [" "] }, "Adicione pelo menos uma cor."],
    [{ tamanhos: ["38"] }, "Esses tamanhos não são dessa categoria."],
    [{ iniciais: [{ cor: "Verde", tamanho: "P", quantidade: -1 }] }, "Confira as quantidades."],
  ])("recusa %o", (mudanca, mensagem) => {
    expect(() => criarProduto(banco, { ...vestido, ...mudanca }, "camila")).toThrow(mensagem);
    expect(listarProdutos(banco)).toHaveLength(0);
  });

  it("junta a mesma cor escrita de dois jeitos", () => {
    const p = ver(criarProduto(banco, { ...vestido, cores: ["Lilás", "lilas"] }, "camila"));
    expect(p.cores.map((c) => c.nome)).toEqual(["Lilás"]);
  });
});

describe("edição", () => {
  it("não mexe nas quantidades que já existem", () => {
    const id = criarProduto(banco, vestido, "camila");
    const iniciais = [{ cor: "Verde", tamanho: "P", quantidade: 99 }, { cor: "Verde", tamanho: "GG", quantidade: 4 }];
    editarProduto(banco, id, { ...vestido, preco: 14990, tamanhos: ["P", "M", "G", "GG"], iniciais }, "camila");
    const p = ver(id);
    expect(p.preco).toBe(14990);
    expect(p.tamanhos.map((t) => t.quantidade)).toEqual([5, 3, 0, 4]);
    expect(saldosBatem()).toBe(true);
    expect(banco.select().from(atividades).all().at(-1)?.descricao).toBe("Mudou preço de R$ 139,90 para R$ 149,90");
  });

  it("não deixa tirar tamanho que ainda tem peça", () => {
    const id = criarProduto(banco, vestido, "camila");
    expect(() => editarProduto(banco, id, { ...vestido, tamanhos: ["M", "G"] }, "camila")).toThrow(
      "Ainda tem 5 de P Verde. Dê saída no Estoque antes de tirar.",
    );
    expect(ver(id).tamanhos).toHaveLength(3);
  });

  it("tira tamanho zerado e devolve o mesmo código quando ele volta", () => {
    const id = criarProduto(banco, vestido, "camila");
    const antes = ver(id).variantes.find((v) => v.tamanho === "G")!.ean;
    editarProduto(banco, id, { ...vestido, tamanhos: ["P", "M"] }, "camila");
    expect(ver(id).tamanhos).toHaveLength(2);
    editarProduto(banco, id, vestido, "camila");
    expect(ver(id).variantes.find((v) => v.tamanho === "G")!.ean).toBe(antes);
  });

  it("guarda a foto quando nenhuma nova é enviada", () => {
    const id = criarProduto(banco, { ...vestido, foto: "abc" }, "camila");
    editarProduto(banco, id, vestido, "camila");
    expect(ver(id).foto).toBe("abc");
  });
});

describe("estoque", () => {
  const venderUma = (varianteId: number) =>
    banco.transaction((tx) =>
      movimentar(tx, { varianteId, tipo: "saida", quantidade: -1, motivo: "Teste", pessoaId: "camila" }),
    );

  it("não vende a mesma última peça duas vezes", () => {
    const id = criarProduto(banco, { ...vestido, iniciais: [{ cor: "Verde", tamanho: "P", quantidade: 1 }] }, "camila");
    const v = ver(id).variantes[0].id;
    expect(venderUma(v)).toBe(0);
    expect(() => venderUma(v)).toThrow("Não tem mais essa quantidade no estoque.");
    expect(banco.select().from(movimentos).all()).toHaveLength(2);
    expect(saldosBatem()).toBe(true);
  });

  it("o próprio banco recusa saldo negativo", () => {
    criarProduto(banco, vestido, "camila");
    expect(() => banco.update(variantes).set({ quantidade: -1 }).run()).toThrow(/sem_estoque_negativo/);
  });
});

describe("busca", () => {
  it("acha por nome sem acento, cor, código de barras e tamanho com peça", () => {
    const id = criarProduto(banco, vestido, "camila");
    const lista = listarProdutos(banco);
    const acha = (f: Parameters<typeof filtrar>[1]) => filtrar(lista, f).length;
    expect(acha({ busca: "poa vermelho" })).toBe(1);
    expect(acha({ busca: ver(id).variantes[0].ean })).toBe(1);
    expect(acha({ busca: "saia" })).toBe(0);
    expect(acha({ tamanho: "P" })).toBe(1);
    expect(acha({ tamanho: "G" })).toBe(0);
  });

  it("produto fora de linha só aparece no filtro dele e pode voltar", () => {
    const id = criarProduto(banco, vestido, "camila");
    mudarLinha(banco, id, true, "camila");
    expect(filtrar(listarProdutos(banco), {})).toHaveLength(0);
    expect(filtrar(listarProdutos(banco), { situacao: "fora" })).toHaveLength(1);
    mudarLinha(banco, id, false, "camila");
    expect(filtrar(listarProdutos(banco), {})).toHaveLength(1);
  });
});
