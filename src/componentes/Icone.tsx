const DESENHOS = {
  casa: "M4 10.5 12 4l8 6.500V20H4zM9.500 20v-6h5v6",
  roupa: "M9 4l3 2 3-2 5 3-2 4-2-1v10H8V10l-2 1-2-4z",
  cubo: "M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9",
  sacola: "M5 4h14v16H5zM5 8h14M9 11.500a3 3 0 0 0 6 0",
  carteira: "M4 6h13v3M4 6v13h16V9H4M15.500 14h1",
  grafico: "M4 4v16h16M7 15l4-5 3 3 6-7",
  ajustes: "M4 8h6M14 8h6M12 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4M4 16h3M11 16h9M9 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  busca: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15.500 15.500 20 20",
  codigo: "M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.500 9v6M16 9v6",
  mais: "M12 5v14M5 12h14",
  menos: "M5 12h14",
  abaixo: "M7 10l5 5 5-5",
  fechar: "M6 6l12 12M18 6 6 18",
  lapis: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3",
  certo: "M5 12.500 9.500 17 19 7.500",
  foto: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15 8.500h.01",
  camera: "M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  voltar: "M15 5l-7 7 7 7",
  entra: "M17 7 7 17M7 9v8h8",
  sai: "M7 17 17 7M9 7h8v8",
  ajuste: "M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4",
  relogio: "M12 5a7 7 0 1 1-6.500 4.500M5 5v4.500h4.500M12 8.500V12l2.500 2",
  lista: "M4 5h16v14H4zM4 10h16M4 14.500h16",
  sino: "M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10.500 20.500h3",
  etiqueta: "M4 4h8l8 8-8 8-8-8zM8 8h.01",
  impressora: "M7 9V4h10v5M7 16H4V9h16v7h-3M7 13h10v7H7z",
  pix: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 19h2M18 18h2v2",
  dinheiro: "M4 7h16v10H4zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  credito: "M4 6h16v12H4zM4 10.500h16",
  debito: "M4 7h14v3M4 7v12h16v-9H4M16 14.500h1",
  lixo: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5",
  cadeado: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
  conversa: "M4 5h16v11H11l-4 4v-4H4z",
  copia: "M8 8h11v12H8zM5 16V4h11",
  troca: "M4 9h15M15 5l4 4-4 4M20 15H5M9 11l-4 4 4 4",
  pessoa: "M12 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M5 20q1-6 7-6t7 6",
  loja: "M5 10v10h14V10M4 10l1.500-6h13L20 10zM10 20v-5h4v5",
  escudo: "M12 4l7 2.500V12q0 6-7 8-7-2-7-8V6.500zM9 12l2 2 4-4",
  entrega: "M3 7h11v10H3zM14 10.500h4l3 3V17h-7zM7 17v2M17.500 17v2",
  atualizar: "M19 12a7 7 0 0 1-12 4.900M5 12a7 7 0 0 1 12-4.900M17 3.500v3.600h-3.600M7 20.500v-3.600h3.600",
} as const;

export type NomeIcone = keyof typeof DESENHOS;

export function Icone({ nome, tamanho = 20 }: { nome: NomeIcone; tamanho?: number }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d={DESENHOS[nome]} />
    </svg>
  );
}
