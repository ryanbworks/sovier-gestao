const L = 700;
const A = 228;
const ESQ = 52;
const DIR = 12;
const TOPO = 20;
const BASE = 196;

/** Marcas redondas que cabem o maior valor: 0, 20 mil, 40 mil, 60 mil. */
function marcas(maior: number) {
  const alvo = Math.max(maior, 1) / 3;
  const base = 10 ** Math.floor(Math.log10(alvo));
  const passo = [1, 2, 2.5, 4, 5, 6, 8, 10].map((n) => n * base).find((n) => n >= alvo)!;
  return [0, 1, 2, 3].map((n) => n * passo);
}

const curto = (reais: number) => (reais >= 1000 ? `${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : reais.toLocaleString("pt-BR", { maximumFractionDigits: 0 }));

/** Faturamento somado dia a dia, em centavos. A linha tracejada é o mês anterior inteiro. */
export function Grafico({ atual, anterior, dias, descricao }: { atual: number[]; anterior: number[]; dias: number; descricao: string }) {
  const linhas = marcas(Math.max(...atual, ...anterior, 100_00) / 100);
  const teto = linhas[3] * 100;
  const x = (dia: number) => ESQ + ((dia - 1) * (L - ESQ - DIR)) / (dias - 1);
  // Mês que começou devolvendo mais do que vendeu fica na linha de baixo.
  const y = (valor: number) => BASE - (Math.max(0, valor) * (BASE - TOPO)) / teto;
  const caminho = (valores: number[]) => valores.map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const datas = [1, 6, 11, 16, 21, 26, dias];
  return (
    <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={descricao} className="block h-auto w-full">
      {linhas.map((v) => (
        <g key={v}>
          <path d={`M${ESQ} ${y(v * 100)}H${L - DIR}`} stroke="var(--color-linha)" />
          <text x={ESQ - 10} y={y(v * 100) + 4} textAnchor="end" fontSize="12" fill="var(--color-cinza)">
            {curto(v)}
          </text>
        </g>
      ))}
      {datas.map((d) => (
        <text key={d} x={x(d)} y={A - 10} textAnchor="middle" fontSize="12" fill="var(--color-cinza)">
          {String(d).padStart(2, "0")}
        </text>
      ))}
      <path d={caminho(anterior.slice(0, dias))} fill="none" stroke="#7d7a72" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d={caminho(atual)} pathLength={1} className="linha-do-mes" fill="none" stroke="var(--color-tinta)" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx={x(atual.length)} cy={y(atual.at(-1)!)} r="4.5" className="hoje" fill="var(--color-tinta)" />
    </svg>
  );
}
