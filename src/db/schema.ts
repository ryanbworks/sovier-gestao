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
