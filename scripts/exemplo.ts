// Banco de exemplo para desenvolvimento. As pessoas, os preços e os acessos são inventados.
import fs from "node:fs/promises";
import { banco, migrar } from "@/db/conexao";
import { produtos, user } from "@/db/schema";
import { criarProduto } from "@/dominio/produtos";
import { guardarFoto } from "@/servidor/fotos";
import { salvarPessoa } from "@/servidor/pessoas";
import { PESSOAS } from "../exemplos/pessoas";

const PMG = ["P", "M", "G"];
const PMGG = [...PMG, "GG"];

// nome, categoria, custo, preço, foto, tamanhos, quantidades por cor
const PECAS: [string, string, number, number, string, string[], Record<string, number[]>][] = [
  ["Conjunto vinho", "Conjuntos", 7200, 16990, "conjunto-vinho", PMG, { Vinho: [5, 6, 4] }],
  ["Conjunto verde-claro", "Conjuntos", 6900, 15990, "conjunto-verde", PMG, { "Verde-claro": [0, 2, 3] }],
  ["Tubinho marrom", "Tubinhos", 4100, 9990, "tubinho-marrom", PMG, { Marrom: [5, 3, 0] }],
  ["Tubinho verde-oliva", "Tubinhos", 4100, 9990, "tubinho-oliva", PMG, { "Verde-oliva": [0, 2, 5] }],
  ["Vestido curto estampado", "Vestidos", 4800, 11990, "curto-estampado", PMG, { Verde: [3, 3, 4], Amarelo: [3, 4, 3], Lilás: [4, 3, 3] }],
  ["Vestido oliva decote V", "Vestidos", 6400, 14990, "oliva-v", PMG, { "Verde-oliva": [4, 3, 7] }],
  ["Vestido preto floral", "Vestidos", 6800, 15990, "preto-floral", PMGG, { Preto: [4, 4, 6, 4] }],
  ["Vestido magenta", "Vestidos", 6200, 14990, "magenta", PMG, { Magenta: [4, 5, 3] }],
  ["Vestido marinho estampado", "Vestidos", 7800, 17990, "marinho", PMG, { "Azul-marinho": [8, 7, 7] }],
  ["Vestido folhas verdes", "Vestidos", 7400, 16990, "folhas-verdes", PMG, { "Off-white": [8, 4, 4] }],
  ["Vestido off-white floral rosa", "Vestidos", 7800, 17990, "offwhite-rosa", PMG, { "Off-white": [5, 7, 5] }],
  ["Vestido branco floral azul", "Vestidos", 7800, 17990, "branco-azul", PMGG, { Branco: [6, 8, 5, 7] }],
  ["Vestido vermelho com recorte", "Vestidos", 8800, 19990, "vermelho-recorte", PMG, { Vermelho: [7, 1, 1] }],
  ["Vestido frente única floral", "Vestidos", 7400, 16990, "frente-unica", PMG, { Branco: [5, 4, 3] }],
  ["Vestido longo floral azul", "Vestidos", 8200, 18990, "longo-azul", PMG, { "Azul-marinho": [2, 3, 4] }],
  ["Vestido floral laranja", "Vestidos", 8200, 18990, "floral-laranja", PMG, { "Off-white": [7, 4, 5] }],
];

const chave = process.env.BETTER_AUTH_SECRET;
if (!chave) throw new Error("Falta o BETTER_AUTH_SECRET. Rode npm run preparar.");
if (process.env.NODE_ENV === "production") throw new Error("Os dados de exemplo não entram no sistema da loja.");

const db = banco();
migrar(db);
if (db.select().from(produtos).get() || db.select().from(user).get()) {
  console.log("O banco já tem dados. Nada mudou.");
} else {
  const pessoas: string[] = [];
  for (const p of PESSOAS) pessoas.push((await salvarPessoa(db, p, chave)).id);
  const fotos = await Promise.all(PECAS.map(async (p) => guardarFoto(await fs.readFile(`exemplos/fotos/${p[4]}.jpg`))));
  PECAS.forEach(([nome, categoria, custo, preco, , tamanhos, cores], i) => {
    criarProduto(
      db,
      {
        nome, categoria, custo, preco, minimo: 2, foto: fotos[i], tamanhos,
        cores: Object.keys(cores),
        iniciais: Object.entries(cores).flatMap(([cor, qs]) =>
          qs.map((quantidade, j) => ({ cor, tamanho: tamanhos[j], quantidade })),
        ),
      },
      pessoas[i % 2],
    );
  });
  console.log(`${PECAS.length} produtos e ${PESSOAS.length} pessoas de exemplo criados.`);
}
