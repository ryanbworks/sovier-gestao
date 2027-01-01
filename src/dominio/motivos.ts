export type Tipo = "entrada" | "saida" | "ajuste";

export const TIPOS: { tipo: Tipo; nome: string }[] = [
  { tipo: "entrada", nome: "Entrada" },
  { tipo: "saida", nome: "Saída" },
  { tipo: "ajuste", nome: "Ajuste" },
];

export const MOTIVOS: Record<Tipo, string[]> = {
  entrada: ["Compra de fornecedor", "Devolução de cliente"],
  saida: ["Peça com defeito", "Troca com cliente", "Brinde ou doação", "Uso na vitrine"],
  ajuste: ["Diferença de contagem", "Correção de cadastro"],
};
