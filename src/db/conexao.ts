import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export function pastaDeDados() {
  return path.resolve(/* turbopackIgnore: true */ process.env.DADOS_DIR ?? "./dados");
}

export function abrirBanco(arquivo: string) {
  if (arquivo !== ":memory:") fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const sqlite = new Database(arquivo);
  sqlite.pragma("journal_mode = WAL");
  // Só confirma depois de gravar no disco. Sem isso, faltar luz poderia levar as últimas vendas.
  sqlite.pragma("synchronous = FULL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  return drizzle(sqlite, { schema });
}

export type Banco = ReturnType<typeof abrirBanco>;
export type Transacao = Parameters<Parameters<Banco["transaction"]>[0]>[0];

export function migrar(banco: Banco) {
  migrate(banco, { migrationsFolder: path.resolve(/* turbopackIgnore: true */ "migracoes") });
}

const guardado = globalThis as unknown as { bancoSovier?: Banco };

/** Abre só no primeiro uso, para a montagem do sistema não criar um banco vazio. */
export function banco() {
  return (guardado.bancoSovier ??= abrirBanco(path.join(pastaDeDados(), "sovier.db")));
}
