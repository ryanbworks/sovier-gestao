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
  const pasta = path.resolve(/* turbopackIgnore: true */ "migracoes");
  migrate(banco, { migrationsFolder: pasta });
  // O Drizzle pula, sem avisar, a migração com data menor que a última aplicada. Basta o relógio do PC ter mudado.
  const { entries } = JSON.parse(fs.readFileSync(path.join(pasta, "meta/_journal.json"), "utf8")) as { entries: unknown[] };
  const { feitas } = banco.$client.prepare("select count(*) as feitas from __drizzle_migrations").get() as { feitas: number };
  if (feitas < entries.length) throw new Error(`O banco tem ${feitas} de ${entries.length} migrações. Confira as datas em migracoes/meta/_journal.json.`);
}

const guardado = globalThis as unknown as { bancoSovier?: Banco };

/** Abre só no primeiro uso, para a montagem do sistema não criar um banco vazio. */
export function banco() {
  return (guardado.bancoSovier ??= abrirBanco(path.join(pastaDeDados(), "sovier.db")));
}
