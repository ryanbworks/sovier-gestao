"use client";

import { useState, useSyncExternalStore } from "react";
import { Icone } from "@/componentes/Icone";
import { reais } from "@/dominio/dinheiro";
import { COLUNAS, tracoDoEan } from "@/dominio/ean";
import { contar } from "@/dominio/texto";
import { Folhas, Frente, POR_FOLHA, Verso, type Contato } from "./Cartao";

export type Item = { id: number; nome: string; tamanho: string; cor: string; preco: number; ean: string; quantidade: number };

// A barra mais fina é múltiplo do ponto das impressoras térmicas (0,125 mm), para sair nítida.
const FORMATOS = {
  "50x30": { nome: "Rolo de 50 × 30 mm", largura: 50, altura: 30, barra: 0.375, folha: false },
  "40x25": { nome: "Rolo de 40 × 25 mm", largura: 40, altura: 25, barra: 0.25, folha: false },
  a4: { nome: "Folha A4, para cortar", largura: 50, altura: 30, barra: 0.375, folha: true },
  cartao: { nome: "Cartão da Sovier, frente e verso", largura: 50, altura: 90, barra: 0.25, folha: true },
};
type Formato = keyof typeof FORMATOS;
const LIMITE = 500;

const CHAVE = "sovier.etiqueta";
const CHAVE_DAS_PARCELAS = "sovier.etiqueta.parcelas";
const ouvintes = new Set<() => void>();
function lerFormato(): Formato {
  const salvo = localStorage.getItem(CHAVE);
  return salvo && salvo in FORMATOS ? (salvo as Formato) : "50x30";
}
/** Zero deixa o campo em branco, para escrever à mão. */
function lerParcelas() {
  const salvo = Number(localStorage.getItem(CHAVE_DAS_PARCELAS));
  return Number.isInteger(salvo) && salvo >= 2 && salvo <= 12 ? salvo : 0;
}
function guardar(chave: string, valor: string) {
  localStorage.setItem(chave, valor);
  ouvintes.forEach((avisar) => avisar());
}
function ouvir(avisar: () => void) {
  ouvintes.add(avisar);
  return () => void ouvintes.delete(avisar);
}

export function Etiquetas({ itens, contato }: { itens: Item[]; contato: Contato }) {
  const [quantas, setQuantas] = useState<Record<number, string>>(() =>
    Object.fromEntries(itens.map((i) => [i.id, i.quantidade ? String(i.quantidade) : ""])),
  );
  // Cada aparelho lembra o papel da própria impressora.
  const escolhido = useSyncExternalStore(ouvir, lerFormato, () => "50x30" as const);
  const vezes = useSyncExternalStore(ouvir, lerParcelas, () => 0);
  const formato = FORMATOS[escolhido];
  const cartao = escolhido === "cartao";
  const total = itens.reduce((n, i) => n + Number(quantas[i.id] || 0), 0);
  const passou = total > LIMITE;

  return (
    <>
      <style>{`@media print { @page { size: ${formato.folha ? "A4" : `${formato.largura}mm ${formato.altura}mm`}; margin: ${formato.folha && !cartao ? "10mm 5mm" : "0"}; } }`}</style>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5 print:hidden">
        <div>
          <h1 className="titulo text-[27px] md:text-[30px]">Etiquetas</h1>
          <p className="mt-1.5 text-cinza">Uma para cada peça. Mude a quantidade se precisar.</p>
        </div>
        <button type="button" disabled={!total || passou} onClick={() => window.print()} className="botao botao-cheio min-h-12 max-md:w-full">
          <Icone nome="impressora" tamanho={19} />
          Imprimir {contar(total, "etiqueta", "etiquetas")}
        </button>
      </div>

      <div className="mt-6 grid items-start gap-7 lg:grid-cols-[330px_minmax(0,1fr)] print:mt-0 print:block">
        <div className="grid gap-5 print:hidden">
          <label className="rotulo">
            Papel
            <select value={escolhido} onChange={(e) => guardar(CHAVE, e.target.value)} className="campo">
              {Object.entries(FORMATOS).map(([chave, f]) => (
                <option key={chave} value={chave}>
                  {f.nome}
                </option>
              ))}
            </select>
          </label>
          {cartao && (
            <>
              <label className="rotulo">
                Parcelado
                <select value={vezes} onChange={(e) => guardar(CHAVE_DAS_PARCELAS, e.target.value)} className="campo">
                  <option value={0}>Em branco, para escrever à mão</option>
                  {Array.from({ length: 11 }, (_, i) => i + 2).map((n) => (
                    <option key={n} value={n}>
                      Até {n}x sem juros
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-cinza">
                Cabem {POR_FOLHA} por folha A4. Na impressão, escolha 100%, frente e verso, virando pela borda longa. Depois corte pelos riscos e fure.
              </p>
            </>
          )}
          <div>
            {itens.map((i) => (
              <label key={i.id} className="flex min-h-15 items-center justify-between gap-3 border-b border-linha first:border-t">
                <b>
                  {i.tamanho} · {i.cor}
                </b>
                <input
                  aria-label={`Etiquetas de ${i.tamanho} ${i.cor}`}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={3}
                  placeholder="0"
                  value={quantas[i.id]}
                  onChange={(e) => setQuantas({ ...quantas, [i.id]: e.target.value.replace(/\D/g, "") })}
                  className="campo w-22 text-right font-bold"
                />
              </label>
            ))}
          </div>
        </div>

        {passou ? (
          <p role="alert" className="font-bold text-vermelho print:hidden">
            Imprima até {LIMITE} etiquetas por vez.
          </p>
        ) : cartao ? (
          <>
            <div aria-label="Prévia" role="group" className="flex flex-wrap items-start gap-5 overflow-x-auto bg-menu p-5 print:hidden">
              {total ? <Frente /> : <p className="text-cinza">Escolha quantas etiquetas de cada tamanho.</p>}
              {itens
                .filter((i) => Number(quantas[i.id]))
                .map((i) => (
                  <figure key={i.id} className="grid gap-2">
                    <Verso item={i} vezes={vezes} contato={contato} />
                    <figcaption className="text-cinza">
                      {contar(Number(quantas[i.id]), "etiqueta", "etiquetas")} {i.tamanho} {i.cor}
                    </figcaption>
                  </figure>
                ))}
            </div>
            <div className="hidden print:block">
              <Folhas itens={itens.flatMap((i) => Array<Item>(Number(quantas[i.id] || 0)).fill(i))} vezes={vezes} contato={contato} />
            </div>
          </>
        ) : (
          <div
            aria-label="Prévia"
            role="group"
            className={`flex flex-wrap content-start bg-menu p-5 print:bg-white print:p-0 ${formato.folha ? "print:flex" : "gap-3 print:block"}`}
          >
            {!total && <p className="text-cinza print:hidden">Escolha quantas etiquetas de cada tamanho.</p>}
            {itens.flatMap((i) =>
              Array.from({ length: Number(quantas[i.id] || 0) }, (_, n) => <Etiqueta key={`${i.id}-${n}`} item={i} formato={formato} />),
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Etiqueta({ item, formato }: { item: Item; formato: (typeof FORMATOS)[Formato] }) {
  const pequena = formato.altura < 30;
  return (
    <div
      data-etiqueta
      className={`flex flex-none break-inside-avoid flex-col justify-between overflow-hidden bg-white text-black ${
        formato.folha ? "border-[0.2mm] border-dashed border-[#9a978e]" : "not-last:break-after-page"
      }`}
      style={{
        width: `${formato.largura}mm`,
        height: `${formato.altura}mm`,
        padding: pequena ? "1.5mm 2mm" : "2mm 3mm",
        fontSize: pequena ? "2.6mm" : "3mm",
        lineHeight: 1.2,
      }}
    >
      <div>
        <div className="truncate font-semibold">{item.nome}</div>
        <div className="flex items-baseline justify-between gap-[2mm]">
          <span className="min-w-0 truncate">
            <b style={{ fontSize: "1.35em" }}>{item.tamanho}</b> {item.cor}
          </span>
          <b className="whitespace-nowrap" style={{ fontSize: "1.35em" }}>
            {reais(item.preco)}
          </b>
        </div>
      </div>
      <div className="text-center">
        <svg
          role="img"
          aria-label={`Código de barras ${item.ean}`}
          viewBox={`0 0 ${COLUNAS} 1`}
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className="mx-auto block max-w-none"
          style={{ width: `${COLUNAS * formato.barra}mm`, height: pequena ? "8.5mm" : "11mm" }}
        >
          <path d={tracoDoEan(item.ean)} />
        </svg>
        <span className="tracking-[0.12em]">{item.ean}</span>
      </div>
    </div>
  );
}
