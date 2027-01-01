import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const agora = sql`(unixepoch() * 1000)`;
const momento = (nome: string) => integer(nome, { mode: "timestamp_ms" });

/* ---------- pessoas e acesso (as quatro primeiras são do Better Auth) ---------- */

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  createdAt: momento("created_at").notNull().default(agora),
  updatedAt: momento("updated_at").notNull().default(agora),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    expiresAt: momento("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: momento("created_at").notNull().default(agora),
    updatedAt: momento("updated_at").notNull().default(agora),
  },
  (t) => [index("session_user").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: momento("access_token_expires_at"),
    refreshTokenExpiresAt: momento("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: momento("created_at").notNull().default(agora),
    updatedAt: momento("updated_at").notNull().default(agora),
  },
  (t) => [index("account_user").on(t.userId)],
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: momento("expires_at").notNull(),
  createdAt: momento("created_at").notNull().default(agora),
  updatedAt: momento("updated_at").notNull().default(agora),
});

export const pins = sqliteTable("pins", {
  pessoaId: text("pessoa_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
});

/** Computador ou celular que já entrou uma vez com e-mail e senha. */
export const aparelhos = sqliteTable("aparelhos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tokenHash: text("token_hash").notNull().unique(),
  descricao: text("descricao"),
  ultimaPessoaId: text("ultima_pessoa_id").references(() => user.id),
  criadoEm: momento("criado_em").notNull().default(agora),
  usadoEm: momento("usado_em").notNull().default(agora),
});

export const errosDePin = sqliteTable(
  "erros_de_pin",
  {
    aparelhoId: integer("aparelho_id").notNull().references(() => aparelhos.id, { onDelete: "cascade" }),
    pessoaId: text("pessoa_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    erros: integer("erros").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.aparelhoId, t.pessoaId] })],
);

/* ---------- produtos e estoque ---------- */

export const produtos = sqliteTable(
  "produtos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    codigo: text("codigo").notNull().unique(),
    nome: text("nome").notNull(),
    categoria: text("categoria").notNull(),
    custo: integer("custo").notNull().default(0),
    preco: integer("preco").notNull(),
    minimo: integer("minimo").notNull().default(3),
    foto: text("foto"),
    foraDeLinhaEm: momento("fora_de_linha_em"),
    criadoEm: momento("criado_em").notNull().default(agora),
    atualizadoEm: momento("atualizado_em").notNull().default(agora),
  },
  (t) => [
    check("custo_valido", sql`${t.custo} >= 0`),
    check("preco_valido", sql`${t.preco} > 0`),
    check("minimo_valido", sql`${t.minimo} >= 0`),
  ],
);

export const cores = sqliteTable(
  "cores",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    produtoId: integer("produto_id").notNull().references(() => produtos.id),
    nome: text("nome").notNull(),
    hex: text("hex").notNull(),
    ordem: integer("ordem").notNull(),
  },
  (t) => [uniqueIndex("cor_unica").on(t.produtoId, t.nome)],
);

export const variantes = sqliteTable(
  "variantes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    produtoId: integer("produto_id").notNull().references(() => produtos.id),
    corId: integer("cor_id").notNull().references(() => cores.id),
    tamanho: text("tamanho").notNull(),
    sku: text("sku").notNull().unique(),
    ean: text("ean").notNull().unique(),
    quantidade: integer("quantidade").notNull().default(0),
    ativa: integer("ativa", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    uniqueIndex("variante_unica").on(t.corId, t.tamanho),
    index("variante_produto").on(t.produtoId),
    check("sem_estoque_negativo", sql`${t.quantidade} >= 0`),
  ],
);

/** Toda mudança de quantidade. A soma das linhas de uma variante é o saldo dela. */
export const movimentos = sqliteTable(
  "movimentos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    varianteId: integer("variante_id").notNull().references(() => variantes.id),
    tipo: text("tipo", { enum: ["entrada", "saida", "ajuste"] }).notNull(),
    quantidade: integer("quantidade").notNull(),
    saldo: integer("saldo").notNull(),
    motivo: text("motivo").notNull(),
    /** Junta o que foi registrado de uma vez só. */
    lote: text("lote"),
    /** Lote que este movimento desfez. */
    desfaz: text("desfaz"),
    pessoaId: text("pessoa_id").notNull().references(() => user.id),
    criadoEm: momento("criado_em").notNull().default(agora),
  },
  (t) => [
    // Repetir o mesmo envio, ou desfazer duas vezes, não conta de novo.
    uniqueIndex("movimento_lote").on(t.lote, t.varianteId),
    uniqueIndex("movimento_desfaz").on(t.desfaz, t.varianteId),
    index("movimento_data").on(t.criadoEm),
    index("movimento_variante").on(t.varianteId, t.criadoEm),
    check("movimento_com_quantidade", sql`${t.quantidade} <> 0`),
  ],
);

/** O que mudou no cadastro, por quem e quando. */
export const atividades = sqliteTable(
  "atividades",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    pessoaId: text("pessoa_id").notNull().references(() => user.id),
    produtoId: integer("produto_id").references(() => produtos.id),
    descricao: text("descricao").notNull(),
    criadoEm: momento("criado_em").notNull().default(agora),
  },
  (t) => [index("atividade_produto").on(t.produtoId, t.criadoEm)],
);

/* ---------- caixa e vendas ---------- */

/** Do dinheiro contado na abertura ao contado no fechamento. */
export const caixas = sqliteTable(
  "caixas",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    inicial: integer("inicial").notNull(),
    abertoPor: text("aberto_por").notNull().references(() => user.id),
    abertoEm: momento("aberto_em").notNull().default(agora),
    esperado: integer("esperado"),
    contado: integer("contado"),
    observacao: text("observacao"),
    fechadoPor: text("fechado_por").references(() => user.id),
    fechadoEm: momento("fechado_em"),
  },
  (t) => [
    uniqueIndex("um_caixa_aberto").on(sql`(fechado_em is null)`).where(sql`fechado_em is null`),
    check("inicial_valido", sql`${t.inicial} >= 0`),
  ],
);

/** Dinheiro que entra ou sai da gaveta sem ser venda. */
export const lancamentos = sqliteTable(
  "lancamentos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lote: text("lote").notNull().unique(),
    caixaId: integer("caixa_id").notNull().references(() => caixas.id),
    tipo: text("tipo", { enum: ["suprimento", "sangria", "despesa"] }).notNull(),
    valor: integer("valor").notNull(),
    descricao: text("descricao").notNull(),
    pessoaId: text("pessoa_id").notNull().references(() => user.id),
    criadoEm: momento("criado_em").notNull().default(agora),
  },
  (t) => [index("lancamento_caixa").on(t.caixaId), check("lancamento_com_valor", sql`${t.valor} > 0`)],
);

/** O id é o número da venda. O lote liga a venda aos movimentos do estoque. */
export const vendas = sqliteTable(
  "vendas",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lote: text("lote").notNull().unique(),
    caixaId: integer("caixa_id").notNull().references(() => caixas.id),
    pessoaId: text("pessoa_id").notNull().references(() => user.id),
    cliente: text("cliente"),
    entrega: text("entrega", { enum: ["loja", "entrega", "correios"] }).notNull(),
    endereco: text("endereco"),
    subtotal: integer("subtotal").notNull(),
    desconto: integer("desconto").notNull().default(0),
    frete: integer("frete").notNull().default(0),
    total: integer("total").notNull(),
    criadoEm: momento("criado_em").notNull().default(agora),
    desfeitaEm: momento("desfeita_em"),
    desfeitaPor: text("desfeita_por").references(() => user.id),
  },
  (t) => [
    index("venda_caixa").on(t.caixaId),
    index("venda_data").on(t.criadoEm),
    check("total_confere", sql`${t.total} = ${t.subtotal} - ${t.desconto} + ${t.frete} and ${t.total} > 0`),
  ],
);

/** Preço e custo do dia da venda. Mudar o cadastro depois não muda o passado. */
export const vendaItens = sqliteTable(
  "venda_itens",
  {
    vendaId: integer("venda_id").notNull().references(() => vendas.id),
    varianteId: integer("variante_id").notNull().references(() => variantes.id),
    quantidade: integer("quantidade").notNull(),
    preco: integer("preco").notNull(),
    custo: integer("custo").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.vendaId, t.varianteId] }),
    index("item_variante").on(t.varianteId),
    check("item_com_quantidade", sql`${t.quantidade} > 0`),
  ],
);

/** `valor` é o que ficou na loja. `recebido` é o que a cliente entregou: a diferença é o troco. */
export const pagamentos = sqliteTable(
  "pagamentos",
  {
    vendaId: integer("venda_id").notNull().references(() => vendas.id),
    forma: text("forma", { enum: ["pix", "dinheiro", "credito", "debito"] }).notNull(),
    valor: integer("valor").notNull(),
    recebido: integer("recebido").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.vendaId, t.forma] }),
    check("pagamento_valido", sql`${t.valor} > 0 and ${t.recebido} >= ${t.valor}`),
  ],
);
