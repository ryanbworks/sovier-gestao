import { Jost } from "next/font/google";
import { Fragment, type ReactNode } from "react";
import { reais } from "@/dominio/dinheiro";
import { COLUNAS, tracoDoEan } from "@/dominio/ean";
import type { Item } from "./Etiquetas";

const jost = Jost({ subsets: ["latin"], weight: ["400", "500", "700"] });

export type Contato = { instagram: string; whatsapp: string };

const COLUNAS_DA_FOLHA = 4;
const LINHAS_DA_FOLHA = 3;
export const POR_FOLHA = COLUNAS_DA_FOLHA * LINHAS_DA_FOLHA;

const PRETO = "bg-[#131210] text-white";
const Furo = ({ lugar }: { lugar: string }) => <span className={`absolute size-[4.4mm] rounded-full bg-[#e7e3e0] ${lugar}`} />;

/** A frente é deitada, com o furo do lado: 90 × 50 mm. */
export function Frente() {
  return (
    <div className={`relative h-[50mm] w-[90mm] flex-none overflow-hidden ${PRETO} [print-color-adjust:exact]`}>
      <Furo lugar="top-[22.8mm] left-[3.4mm]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- desenho em traço, não passa pelo otimizador */}
      <img src="/etiqueta/beijo.svg" alt="" className="absolute top-[4.8mm] right-[4.2mm] w-[20mm] max-w-none rotate-10" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/etiqueta/logo.svg" alt="Sovier" className="absolute bottom-[3.4mm] left-[4mm] w-[82mm] max-w-none" />
    </div>
  );
}

/** Quanto fica cada parcela. Os centavos que sobram da divisão ficam de fora, para a etiqueta nunca cobrar a mais. */
export const parcela = (preco: number, vezes: number) => Math.floor(preco / vezes);

function Campo({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="flex h-[11.2mm] items-end justify-between gap-[2mm] border-b-[0.2mm] border-[#131210] pb-[1.4mm] whitespace-nowrap">
      <span>{nome}</span>
      {children}
    </div>
  );
}

/** O verso é em pé, com o furo em cima: 50 × 90 mm. */
export function Verso({ item, vezes, contato }: { item: Item; vezes: number; contato: Contato }) {
  return (
    <div
      data-etiqueta
      className={`${jost.className} relative flex h-[90mm] w-[50mm] flex-none flex-col justify-between overflow-hidden bg-white text-[3mm] leading-none font-medium text-[#131210] [print-color-adjust:exact]`}
    >
      <Furo lugar="top-[3.4mm] left-[22.8mm]" />
      <div className="px-[4mm] pt-[9.2mm]">
        <Campo nome="Código">
          {/* As margens brancas do código fazem parte dele: sem elas o leitor não lê. */}
          <span className="-mr-[1.7mm] -mb-[0.8mm] grid justify-items-center gap-[0.5mm]">
            <svg
              role="img"
              aria-label={`Código de barras ${item.ean}`}
              viewBox={`0 0 ${COLUNAS} 1`}
              preserveAspectRatio="none"
              shapeRendering="crispEdges"
              className="block h-[7.2mm] max-w-none"
              style={{ width: `${COLUNAS * 0.25}mm` }}
            >
              <path d={tracoDoEan(item.ean)} />
            </svg>
            <span className="text-[2.2mm] tracking-[0.1em]">{item.ean}</span>
          </span>
        </Campo>
        <Campo nome="Tamanho">
          <b className="text-[4.6mm]">{item.tamanho}</b>
        </Campo>
        <Campo nome="Parcelado">
          {vezes ? (
            <span className="text-[3.4mm]">
              {vezes} x {reais(parcela(item.preco, vezes))}
            </span>
          ) : (
            <span className="w-[20.4mm] text-[3.2mm]">x</span>
          )}
        </Campo>
        <Campo nome="À vista">
          <b className="text-[4.6mm]">{reais(item.preco)}</b>
        </Campo>
      </div>
      <div className={`flex h-[30.4mm] flex-col justify-between px-[4mm] pt-[4mm] pb-[4.2mm] ${PRETO}`}>
        <div className="text-[3.3mm]">Obrigada pela preferência!</div>
        <div className="text-[2.8mm] leading-[1.32] font-normal">
          Troca somente com <b>etiqueta</b> até <b className="whitespace-nowrap">3 dias</b> após a compra.
        </div>
        <div className="flex justify-between text-[2.6mm]">
          <span>{contato.instagram}</span>
          <span>{contato.whatsapp.replace(/[()]/g, "")}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Folhas A4 para imprimir dos dois lados e cortar: uma de frentes, uma de versos.
 * A folha vira como página de livro, então a frente de cada cartão fica na coluna espelhada do verso.
 */
export function Folhas({ itens, vezes, contato }: { itens: Item[]; vezes: number; contato: Contato }) {
  const folhas = Array.from({ length: Math.ceil(itens.length / POR_FOLHA) }, (_, n) => itens.slice(n * POR_FOLHA, (n + 1) * POR_FOLHA));
  const lugar = (i: number, espelhado: boolean) => {
    const coluna = i % COLUNAS_DA_FOLHA;
    return { gridColumn: (espelhado ? COLUNAS_DA_FOLHA - 1 - coluna : coluna) + 1, gridRow: Math.floor(i / COLUNAS_DA_FOLHA) + 1 };
  };
  return folhas.map((folha, n) => (
    <Fragment key={n}>
      <Folha>
        {folha.map((_, i) => (
          <div key={i} data-lado="frente" style={lugar(i, true)} className="relative overflow-hidden">
            <div className="absolute top-0 left-[50mm] origin-top-left rotate-90">
              <Frente />
            </div>
          </div>
        ))}
      </Folha>
      <Folha>
        {folha.map((item, i) => (
          <div key={i} data-lado="verso" style={lugar(i, false)}>
            <Verso item={item} vezes={vezes} contato={contato} />
          </div>
        ))}
      </Folha>
    </Fragment>
  ));
}

function Folha({ children }: { children: ReactNode }) {
  const risco = "absolute bg-black [print-color-adjust:exact]";
  return (
    <div data-folha className="relative h-[296.5mm] w-[210mm] break-inside-avoid overflow-hidden bg-white not-last:break-after-page">
      {/* Riscos de corte, só na margem: as etiquetas encostam uma na outra, então cada corte serve para duas. */}
      {Array.from({ length: COLUNAS_DA_FOLHA + 1 }, (_, i) =>
        ["top-[7.5mm]", "top-[284.5mm]"].map((y) => <i key={`${i}${y}`} className={`${risco} ${y} h-[5mm] w-[0.15mm]`} style={{ left: `${5 + i * 50}mm` }} />),
      )}
      {Array.from({ length: LINHAS_DA_FOLHA + 1 }, (_, i) =>
        ["left-[1mm]", "left-[206mm]"].map((x) => <i key={`${i}${x}`} className={`${risco} ${x} h-[0.15mm] w-[3mm]`} style={{ top: `${13.5 + i * 90}mm` }} />),
      )}
      <div className="absolute top-[13.5mm] left-[5mm] grid grid-cols-[repeat(4,50mm)] grid-rows-[repeat(3,90mm)]">{children}</div>
    </div>
  );
}
