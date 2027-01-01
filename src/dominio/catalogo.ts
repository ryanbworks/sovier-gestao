import { simples } from "./texto";

export const CATEGORIAS = [
  "Vestidos",
  "Tubinhos",
  "Conjuntos",
  "Blusas e tops",
  "Saias",
  "Calças",
  "Moda praia",
  "Acessórios",
] as const;

export type Categoria = (typeof CATEGORIAS)[number];

const LETRAS = ["PP", "P", "M", "G", "GG"];
const NUMEROS = ["34", "36", "38", "40", "42", "44"];

const ORDEM = [...LETRAS, ...NUMEROS, "Único"];

export function gradeDa(categoria: string) {
  if (categoria === "Calças") return NUMEROS;
  if (categoria === "Acessórios") return ["Único"];
  return LETRAS;
}

export function gradeInicial(categoria: string) {
  if (categoria === "Calças") return ["36", "38", "40", "42"];
  if (categoria === "Acessórios") return ["Único"];
  return ["P", "M", "G"];
}

export function porTamanho(a: string, b: string) {
  return ORDEM.indexOf(a) - ORDEM.indexOf(b);
}

const TONS: [string, string][] = [
  ["azul-marinho", "#23306E"],
  ["marinho", "#23306E"],
  ["azul-claro", "#A9C8E6"],
  ["jeans", "#4A6C94"],
  ["azul", "#2F5FA8"],
  ["verde-oliva", "#5A6147"],
  ["verde-claro", "#BFDDA0"],
  ["verde", "#3F7D4E"],
  ["off-white", "#F2E9DC"],
  ["branco", "#FFFFFF"],
  ["preto", "#1B1B1D"],
  ["cinza", "#8D8D8D"],
  ["bege", "#D9C4A3"],
  ["nude", "#DDB89B"],
  ["caramelo", "#A9683A"],
  ["marrom", "#6E463F"],
  ["terracota", "#B4553A"],
  ["vinho", "#7C1138"],
  ["vermelho", "#B3202C"],
  ["coral", "#EF7B63"],
  ["laranja", "#E07B2F"],
  ["mostarda", "#C9992B"],
  ["amarelo", "#EBD98A"],
  ["pink", "#D6246E"],
  ["magenta", "#9C1C6B"],
  ["rosa", "#E7A3B5"],
  ["lilas", "#C9C0EC"],
  ["roxo", "#5B3A86"],
  ["dourado", "#C6A04A"],
  ["prata", "#BDBFC3"],
];

/** Bolinha que acompanha o nome da cor. Nome desconhecido fica neutro. */
export function tomDaCor(nome: string) {
  const alvo = simples(nome).replace(/\s+/g, "-");
  return TONS.find(([tom]) => alvo.startsWith(tom))?.[1] ?? "#E1E1D5";
}
