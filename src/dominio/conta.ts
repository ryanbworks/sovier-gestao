import { reais } from "./dinheiro";

export type Forma = "pix" | "dinheiro" | "credito" | "debito";
export type Entrega = "loja" | "entrega" | "correios";

export const FORMAS: { forma: Forma; nome: string }[] = [
  { forma: "pix", nome: "Pix" },
  { forma: "dinheiro", nome: "Dinheiro" },
  { forma: "credito", nome: "Crédito" },
  { forma: "debito", nome: "Débito" },
];
export const ENTREGAS: { entrega: Entrega; nome: string }[] = [
  { entrega: "loja", nome: "Na loja" },
  { entrega: "entrega", nome: "Entrega" },
  { entrega: "correios", nome: "Correios" },
];
export const nomeDaForma = (forma: Forma) => FORMAS.find((f) => f.forma === forma)!.nome;

type Conta = {
  subtotal: number;
  desconto: number;
  frete: number;
  /** Valor nulo quer dizer "o que faltar". */
  pagamentos: { forma: Forma; valor: number | null }[];
};

/** A mesma conta na tela e no servidor. `problema` diz por que ainda não dá para concluir. */
export function fecharConta({ subtotal, desconto, frete, pagamentos }: Conta) {
  const total = subtotal - desconto + frete;
  let resta = Math.max(0, total - pagamentos.reduce((t, p) => t + (p.valor ?? 0), 0));
  const recebidos = pagamentos.map(({ forma, valor }) => {
    if (valor !== null) return { forma, recebido: valor };
    const recebido = resta;
    resta = 0;
    return { forma, recebido };
  });
  const soma = recebidos.reduce((t, p) => t + p.recebido, 0);
  const outras = recebidos.filter((p) => p.forma !== "dinheiro").reduce((t, p) => t + p.recebido, 0);
  const temDinheiro = recebidos.some((p) => p.forma === "dinheiro");
  const falta = Math.max(0, total - soma);
  const troco = temDinheiro ? Math.max(0, soma - Math.max(total, outras)) : 0;
  const zerado = recebidos.find((p) => p.recebido <= 0);

  const problema =
    desconto < 0 || frete < 0 || desconto > subtotal
      ? "Confira o desconto e o frete."
      : total <= 0
        ? "O desconto não pode zerar a venda."
        : !pagamentos.length
          ? "Escolha a forma de pagamento."
          : falta
            ? `Ainda faltam ${reais(falta)}.`
            : outras > total
              ? "O pagamento passou do total."
              : temDinheiro && outras === total
                ? "As outras formas já pagam tudo. Tire o dinheiro."
                : zerado
                  ? `Informe o valor em ${nomeDaForma(zerado.forma)}.`
                  : "";

  return {
    total,
    falta,
    troco,
    passou: soma > total && !troco,
    problema,
    pagos: recebidos.map((p) => ({ ...p, valor: p.forma === "dinheiro" ? total - outras : p.recebido })),
  };
}
