import type { Banco } from "@/db/conexao";
import { atividades, loja } from "@/db/schema";
import { ErroDaLoja } from "./erro";

export type Loja = Omit<typeof loja.$inferSelect, "id">;

const PADRAO: Loja = {
  nome: "Sovier",
  cnpj: "",
  whatsapp: "",
  endereco: "Av. Dr. Francisco Correia, 658, Centro",
  cidade: "São Lourenço da Mata, PE",
  instagram: "@lojasovier",
  minimo: 3,
  avisarMinimo: true,
  etiquetas: true,
  bloquear: true,
};

export function verLoja(banco: Banco): Loja {
  const linha = banco.select().from(loja).get();
  if (!linha) return PADRAO;
  return Object.fromEntries(Object.entries(linha).filter(([campo]) => campo !== "id")) as Loja;
}

/** Os dois últimos números do CNPJ são a conferência dos outros doze. */
export function cnpjValido(numeros: string) {
  if (!/^\d{14}$/.test(numeros) || /^(\d)\1+$/.test(numeros)) return false;
  const digito = (ate: number) => {
    let peso = ate - 7;
    let soma = 0;
    for (let i = 0; i < ate; i++) {
      soma += Number(numeros[i]) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    return soma % 11 < 2 ? 0 : 11 - (soma % 11);
  };
  return digito(12) === Number(numeros[12]) && digito(13) === Number(numeros[13]);
}

const NOMES: Record<keyof Loja, string> = {
  nome: "o nome da loja", cnpj: "o CNPJ", whatsapp: "o WhatsApp", endereco: "o endereço", cidade: "a cidade", instagram: "o Instagram",
  minimo: "o estoque mínimo padrão", avisarMinimo: "o aviso de estoque mínimo", etiquetas: "as etiquetas na entrada", bloquear: "o bloqueio da tela parada",
};

export function salvarLoja(banco: Banco, mudanca: Partial<Loja>, pessoaId: string) {
  const antes = verLoja(banco);
  const limpa = Object.fromEntries(
    Object.entries(mudanca).map(([k, v]) => [k, typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 120) : v]),
  ) as Partial<Loja>;
  const nova: Loja = { ...antes, ...limpa };
  if (!nova.nome) throw new ErroDaLoja("Diga o nome da loja.");
  const cnpj = nova.cnpj.replace(/\D/g, "");
  if (nova.cnpj && !cnpjValido(cnpj)) throw new ErroDaLoja("Esse CNPJ não existe. Confira os números.");
  nova.cnpj = cnpj && cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5");
  nova.whatsapp = nova.whatsapp.replace(/^\D*(\d\d)\D*(\d{4,5})\D*(\d{4})$/, "($1) $2-$3");
  if (!Number.isInteger(nova.minimo) || nova.minimo < 0 || nova.minimo > 999) throw new ErroDaLoja("Confira o estoque mínimo.");

  const mudou = (Object.keys(NOMES) as (keyof Loja)[]).filter((k) => antes[k] !== nova[k]).map((k) => NOMES[k]);
  if (!mudou.length) return;
  banco.transaction((tx) => {
    tx.insert(loja).values({ id: 1, ...nova }).onConflictDoUpdate({ target: loja.id, set: nova }).run();
    tx.insert(atividades).values({ pessoaId, descricao: `Mudou ${mudou.join(", ")}` }).run();
  });
}
