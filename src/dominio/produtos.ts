import { and, asc, count, desc, eq, isNull, lte, sql } from "drizzle-orm";
import type { Banco, Transacao } from "@/db/conexao";
import { atividades, cores, movimentos, produtos, user, variantes } from "@/db/schema";
import { CATEGORIAS, gradeDa, porTamanho, tomDaCor } from "./catalogo";
import { reais } from "./dinheiro";
import { eanDaVariante } from "./ean";
import { ErroDaLoja } from "./erro";
import { movimentar } from "./estoque";
import { novoLote } from "./lote";
import { combina, contar, simples } from "./texto";

export type DadosDoProduto = {
  nome: string;
  categoria: string;
  custo: number;
  preco: number;
  minimo: number;
  foto: string | null;
  tamanhos: string[];
  cores: string[];
  /** Quantas peças entram em cada variante nova. */
  iniciais: { cor: string; tamanho: string; quantidade: number }[];
};

const LIMITE = 100_000_00;

function conferir(d: DadosDoProduto): DadosDoProduto {
  const nome = d.nome.trim().replace(/\s+/g, " ");
  if (!nome) throw new ErroDaLoja("Diga o nome da peça.");
  if (nome.length > 80) throw new ErroDaLoja("Use um nome de até 80 letras.");
  if (!(CATEGORIAS as readonly string[]).includes(d.categoria)) throw new ErroDaLoja("Escolha a categoria.");
  if (!Number.isInteger(d.preco) || d.preco <= 0) throw new ErroDaLoja("Informe o preço de venda.");
  if (!Number.isInteger(d.custo) || d.custo < 0) throw new ErroDaLoja("Confira o preço de custo.");
  if (d.preco > LIMITE || d.custo > LIMITE) throw new ErroDaLoja("Esse preço passou do limite. Confira os números.");
  if (!Number.isInteger(d.minimo) || d.minimo < 0 || d.minimo > 999) throw new ErroDaLoja("Confira o estoque mínimo.");

  const tamanhos = [...new Set(d.tamanhos)].sort(porTamanho);
  if (!tamanhos.length) throw new ErroDaLoja("Escolha pelo menos um tamanho.");
  if (tamanhos.some((t) => !gradeDa(d.categoria).includes(t))) {
    throw new ErroDaLoja("Esses tamanhos não são dessa categoria.");
  }

  const nomes = new Map<string, string>();
  for (const cor of d.cores) {
    const limpa = cor.trim().replace(/\s+/g, " ");
    if (limpa.length > 30) throw new ErroDaLoja("Use um nome de cor de até 30 letras.");
    if (limpa && !nomes.has(simples(limpa))) nomes.set(simples(limpa), limpa);
  }
  if (!nomes.size) throw new ErroDaLoja("Adicione pelo menos uma cor.");

  for (const i of d.iniciais) {
    if (!Number.isInteger(i.quantidade) || i.quantidade < 0 || i.quantidade > 999) {
      throw new ErroDaLoja("Confira as quantidades.");
    }
  }
  return { ...d, nome, tamanhos, cores: [...nomes.values()] };
}

function novoCodigo(tx: Transacao, nome: string) {
  const base =
    simples(nome)
      .split(/[^a-z0-9]+/)
      .filter((p) => p && !["de", "da", "do", "com", "e"].includes(p))
      .map((p) => p[0])
      .join("")
      .slice(0, 3)
      .toUpperCase() || "P";
  for (let n = 1; ; n++) {
    const codigo = n === 1 ? base : `${base}${n}`;
    if (!tx.select().from(produtos).where(eq(produtos.codigo, codigo)).get()) return codigo;
  }
}

function novoSku(tx: Transacao, codigo: string, cor: string, tamanho: string) {
  const letras = simples(cor).replace(/[^a-z0-9]/g, "").toUpperCase() || "X";
  const fim = simples(tamanho).toUpperCase();
  const livre = (sku: string) => !tx.select().from(variantes).where(eq(variantes.sku, sku)).get();
  for (let n = 2; n <= Math.max(2, letras.length); n++) {
    const sku = `SOV-${codigo}-${letras.slice(0, n)}-${fim}`;
    if (livre(sku)) return sku;
  }
  for (let n = 2; ; n++) {
    const sku = `SOV-${codigo}-${letras}${n}-${fim}`;
    if (livre(sku)) return sku;
  }
}

function criarVariante(
  tx: Transacao,
  v: { produtoId: number; codigo: string; corId: number; cor: string; tamanho: string },
) {
  // A transação já segura a escrita, então o próximo número não se repete.
  const { ultimo } = tx.get<{ ultimo: number }>(
    sql`select coalesce((select seq from sqlite_sequence where name = 'variantes'), 0) as ultimo`,
  );
  const id = ultimo + 1;
  tx.insert(variantes)
    .values({
      id,
      produtoId: v.produtoId,
      corId: v.corId,
      tamanho: v.tamanho,
      sku: novoSku(tx, v.codigo, v.cor, v.tamanho),
      ean: eanDaVariante(id),
    })
    .run();
  return id;
}

/** Deixa cores e variantes iguais ao cadastro e dá entrada nas que são novas. */
function montarGrade(tx: Transacao, produtoId: number, codigo: string, d: DadosDoProduto, pessoaId: string) {
  const lote = novoLote();
  const antigas = tx.select().from(cores).where(eq(cores.produtoId, produtoId)).all();
  d.cores.forEach((nome, ordem) => {
    const antiga = antigas.find((c) => simples(c.nome) === simples(nome));
    let corId = antiga?.id;
    if (corId) tx.update(cores).set({ ordem }).where(eq(cores.id, corId)).run();
    else {
      corId = tx.insert(cores).values({ produtoId, nome, hex: tomDaCor(nome), ordem }).returning().get().id;
    }

    for (const tamanho of d.tamanhos) {
      const existente = tx
        .select()
        .from(variantes)
        .where(and(eq(variantes.corId, corId), eq(variantes.tamanho, tamanho)))
        .get();
      if (existente?.ativa) continue;
      const varianteId = existente
        ? existente.id
        : criarVariante(tx, { produtoId, codigo, corId, cor: nome, tamanho });
      if (existente) tx.update(variantes).set({ ativa: true }).where(eq(variantes.id, varianteId)).run();

      const inicial = d.iniciais.find((i) => simples(i.cor) === simples(nome) && i.tamanho === tamanho);
      if (inicial?.quantidade) {
        movimentar(tx, {
          varianteId,
          tipo: "entrada",
          quantidade: inicial.quantidade,
          motivo: "Estoque inicial",
          pessoaId,
          lote,
        });
      }
    }
  });
}

export function criarProduto(banco: Banco, dados: DadosDoProduto, pessoaId: string) {
  const d = conferir(dados);
  return banco.transaction(
    (tx) => {
      const codigo = novoCodigo(tx, d.nome);
      const { id } = tx
        .insert(produtos)
        .values({
          codigo,
          nome: d.nome,
          categoria: d.categoria,
          custo: d.custo,
          preco: d.preco,
          minimo: d.minimo,
          foto: d.foto,
        })
        .returning()
        .get();
      montarGrade(tx, id, codigo, d, pessoaId);
      tx.insert(atividades).values({ pessoaId, produtoId: id, descricao: "Cadastrou o produto" }).run();
      return id;
    },
    { behavior: "immediate" },
  );
}

/** Muda o cadastro. As quantidades que já existem não mudam por aqui. */
export function editarProduto(banco: Banco, id: number, dados: DadosDoProduto, pessoaId: string) {
  const d = conferir(dados);
  banco.transaction(
    (tx) => {
      const antes = tx.select().from(produtos).where(eq(produtos.id, id)).get();
      if (!antes) throw new ErroDaLoja("Esse produto não existe mais.");

      const atuais = tx
        .select({ v: variantes, cor: cores.nome })
        .from(variantes)
        .innerJoin(cores, eq(variantes.corId, cores.id))
        .where(and(eq(variantes.produtoId, id), eq(variantes.ativa, true)))
        .all();
      const tiradas = atuais.filter(
        ({ v, cor }) => !d.tamanhos.includes(v.tamanho) || !d.cores.some((c) => simples(c) === simples(cor)),
      );
      const presa = tiradas.find(({ v }) => v.quantidade > 0);
      if (presa) {
        throw new ErroDaLoja(
          `Ainda tem ${presa.v.quantidade} de ${presa.v.tamanho} ${presa.cor}. Dê saída no Estoque antes de tirar.`,
        );
      }
      for (const { v } of tiradas) tx.update(variantes).set({ ativa: false }).where(eq(variantes.id, v.id)).run();

      tx.update(produtos)
        .set({
          nome: d.nome,
          categoria: d.categoria,
          custo: d.custo,
          preco: d.preco,
          minimo: d.minimo,
          foto: d.foto ?? antes.foto,
          atualizadoEm: new Date(),
        })
        .where(eq(produtos.id, id))
        .run();
      montarGrade(tx, id, antes.codigo, d, pessoaId);

      const mudou = [
        antes.nome !== d.nome && `nome de "${antes.nome}" para "${d.nome}"`,
        antes.categoria !== d.categoria && `categoria para ${d.categoria}`,
        antes.custo !== d.custo && `custo de ${reais(antes.custo)} para ${reais(d.custo)}`,
        antes.preco !== d.preco && `preço de ${reais(antes.preco)} para ${reais(d.preco)}`,
        antes.minimo !== d.minimo && `mínimo de ${antes.minimo} para ${d.minimo}`,
        d.foto && d.foto !== antes.foto && "foto",
        tiradas.length > 0 && `tirou ${contar(tiradas.length, "variante", "variantes")}`,
      ].filter(Boolean);
      tx.insert(atividades)
        .values({ pessoaId, produtoId: id, descricao: mudou.length ? `Mudou ${mudou.join(", ")}` : "Salvou o cadastro" })
        .run();
    },
    { behavior: "immediate" },
  );
}

export function mudarLinha(banco: Banco, id: number, fora: boolean, pessoaId: string) {
  banco.transaction(
    (tx) => {
      const { changes } = tx
        .update(produtos)
        .set({ foraDeLinhaEm: fora ? new Date() : null })
        .where(eq(produtos.id, id))
        .run();
      if (!changes) throw new ErroDaLoja("Esse produto não existe mais.");
      tx.insert(atividades)
        .values({ pessoaId, produtoId: id, descricao: fora ? "Tirou de linha" : "Voltou para a loja" })
        .run();
    },
    { behavior: "immediate" },
  );
}

/* ---------- consultas ---------- */

export type Variante = {
  id: number;
  cor: string;
  hex: string;
  tamanho: string;
  sku: string;
  ean: string;
  quantidade: number;
};

export type Situacao = "ok" | "baixo" | "esgotado" | "fora";

export type Produto = {
  id: number;
  codigo: string;
  nome: string;
  categoria: string;
  custo: number;
  preco: number;
  minimo: number;
  foto: string | null;
  fora: boolean;
  cores: { nome: string; hex: string }[];
  tamanhos: { nome: string; quantidade: number }[];
  variantes: Variante[];
  total: number;
  situacao: Situacao;
  esgotados: number;
};

export function listarProdutos(banco: Banco, soId?: number): Produto[] {
  const linhas = banco
    .select()
    .from(produtos)
    .where(soId === undefined ? undefined : eq(produtos.id, soId))
    .orderBy(desc(produtos.id))
    .all();
  const grade = banco
    .select({
      id: variantes.id,
      produtoId: variantes.produtoId,
      cor: cores.nome,
      hex: cores.hex,
      tamanho: variantes.tamanho,
      sku: variantes.sku,
      ean: variantes.ean,
      quantidade: variantes.quantidade,
    })
    .from(variantes)
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .where(and(eq(variantes.ativa, true), soId === undefined ? undefined : eq(variantes.produtoId, soId)))
    .orderBy(asc(cores.ordem))
    .all();

  const porProduto = Map.groupBy(grade, (v) => v.produtoId);
  return linhas.map((p) => {
    const vs = (porProduto.get(p.id) ?? [])
      .map(({ id, cor, hex, tamanho, sku, ean, quantidade }) => ({ id, cor, hex, tamanho, sku, ean, quantidade }))
      .toSorted((a, b) => (a.cor === b.cor ? porTamanho(a.tamanho, b.tamanho) : 0));
    const nomes = [...new Set(vs.map((v) => v.tamanho))].sort(porTamanho);
    const tamanhos = nomes.map((nome) => ({
      nome,
      quantidade: vs.filter((v) => v.tamanho === nome).reduce((t, v) => t + v.quantidade, 0),
    }));
    const esgotados = tamanhos.filter((t) => t.quantidade === 0).length;
    const fora = p.foraDeLinhaEm !== null;
    return {
      id: p.id,
      codigo: p.codigo,
      nome: p.nome,
      categoria: p.categoria,
      custo: p.custo,
      preco: p.preco,
      minimo: p.minimo,
      foto: p.foto,
      fora,
      cores: [...new Map(vs.map((v) => [v.cor, { nome: v.cor, hex: v.hex }])).values()],
      tamanhos,
      variantes: vs,
      total: vs.reduce((t, v) => t + v.quantidade, 0),
      esgotados,
      situacao: fora ? "fora" : esgotados ? "esgotado" : vs.some((v) => v.quantidade <= p.minimo) ? "baixo" : "ok",
    };
  });
}

export type Filtro = { busca?: string; categoria?: string; tamanho?: string; situacao?: string };

export function filtrar(lista: Produto[], f: Filtro) {
  const fora = f.situacao === "fora";
  return lista.filter((p) => {
    if (p.fora !== fora) return false;
    if (f.situacao && !fora && p.situacao !== f.situacao) return false;
    if (f.categoria && p.categoria !== f.categoria) return false;
    if (f.tamanho && !p.tamanhos.some((t) => t.nome === f.tamanho && t.quantidade > 0)) return false;
    return combina(
      [p.nome, p.categoria, p.codigo, ...p.cores.map((c) => c.nome), ...p.variantes.flatMap((v) => [v.sku, v.ean])],
      f.busca ?? "",
    );
  });
}

/** Variantes no mínimo ou abaixo, das peças que estão à venda. */
export function contarAlertas(banco: Banco) {
  return banco
    .select({ n: count() })
    .from(variantes)
    .innerJoin(produtos, eq(variantes.produtoId, produtos.id))
    .where(and(eq(variantes.ativa, true), isNull(produtos.foraDeLinhaEm), lte(variantes.quantidade, produtos.minimo)))
    .get()!.n;
}

export function ultimosMovimentos(banco: Banco, produtoId: number, limite = 8) {
  return banco
    .select({
      id: movimentos.id,
      tipo: movimentos.tipo,
      quantidade: movimentos.quantidade,
      motivo: movimentos.motivo,
      cor: cores.nome,
      tamanho: variantes.tamanho,
      pessoa: user.name,
      criadoEm: movimentos.criadoEm,
    })
    .from(movimentos)
    .innerJoin(variantes, eq(movimentos.varianteId, variantes.id))
    .innerJoin(cores, eq(variantes.corId, cores.id))
    .innerJoin(user, eq(movimentos.pessoaId, user.id))
    .where(eq(variantes.produtoId, produtoId))
    .orderBy(desc(movimentos.id))
    .limit(limite)
    .all();
}
