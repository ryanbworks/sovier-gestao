import { banco, migrar } from "@/db/conexao";

migrar(banco());
console.log("Banco atualizado.");
