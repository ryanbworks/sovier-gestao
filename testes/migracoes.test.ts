import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { expect, it } from "vitest";
import { abrirBanco, migrar } from "@/db/conexao";

const diario = JSON.parse(fs.readFileSync("migracoes/meta/_journal.json", "utf8")) as { entries: { when: number; tag: string }[] };
const tabelas = (banco: ReturnType<typeof abrirBanco>) => banco.$client.prepare("select name, sql from sqlite_master where name not like 'sqlite_%' order by name").all();

/** A pasta de migrações como era em uma versão antiga. */
function pastaAntiga(quantas: number, entradas = diario.entries) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "sovier-migracoes-"));
  fs.mkdirSync(path.join(pasta, "meta"));
  const usadas = entradas.slice(0, quantas);
  for (const e of usadas) fs.copyFileSync(`migracoes/${e.tag}.sql`, path.join(pasta, `${e.tag}.sql`));
  fs.writeFileSync(path.join(pasta, "meta/_journal.json"), JSON.stringify({ ...diario, entries: usadas }));
  return pasta;
}

it("as datas das migrações só andam para a frente", () => {
  const datas = diario.entries.map((e) => e.when);
  expect(datas).toEqual(datas.toSorted((a, b) => a - b));
  expect(new Set(datas).size).toBe(datas.length);
});

it.each(diario.entries.slice(1).map((e, i) => [i + 1, e.tag]))("um banco com %i migrações chega ao mesmo lugar que um novo (%s)", (quantas) => {
  const novo = abrirBanco(":memory:");
  migrar(novo);
  const antigo = abrirBanco(":memory:");
  const pasta = pastaAntiga(quantas as number);
  migrate(antigo, { migrationsFolder: pasta });
  antigo.$client.exec("insert into user (id, name, email, email_verified, created_at, updated_at) values ('a', 'Ana', 'ana@exemplo.test', 1, 0, 0)");
  migrar(antigo);
  expect(tabelas(antigo)).toEqual(tabelas(novo));
  expect(antigo.$client.prepare("select name from user").all()).toEqual([{ name: "Ana" }]);
  fs.rmSync(pasta, { recursive: true });
});

it("migração pulada não deixa o sistema abrir", () => {
  const banco = abrirBanco(":memory:");
  migrate(banco, { migrationsFolder: pastaAntiga(1, diario.entries.map((e) => ({ ...e, when: 9e15 }))) });
  expect(() => migrar(banco)).toThrow("migrações");
});
