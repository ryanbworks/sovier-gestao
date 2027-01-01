"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState, useTransition, type ReactNode } from "react";
import { useAviso } from "@/componentes/Avisos";
import { Icone } from "@/componentes/Icone";
import { Foto } from "@/componentes/Peca";
import { novoLote } from "@/dominio/lote";
import { MOTIVOS, TIPOS, type Tipo } from "@/dominio/motivos";
import { contar } from "@/dominio/texto";
import { desfazerMovimento, registrarMovimento } from "./acoes";

export type PecaDoEstoque = {
  id: number;
  nome: string;
  foto: string | null;
  cores: { nome: string; hex: string }[];
  variantes: { id: number; cor: string; tamanho: string; quantidade: number }[];
};

type Escolha = { peca: number; tipo: Tipo; campos: Record<number, string> };
const Contexto = createContext<{ escolha: Escolha; escolher: (e: Escolha) => void } | null>(null);

/** Guarda a peça escolhida, para os botões "Repor" das listas levarem ao formulário. */
export function EscolhaDaPeca({ inicial, children }: { inicial: number; children: ReactNode }) {
  const [escolha, escolher] = useState<Escolha>({ peca: inicial, tipo: "entrada", campos: {} });
  return <Contexto value={{ escolha, escolher }}>{children}</Contexto>;
}

export function Repor({ peca, variante, nome }: { peca: number; variante: number; nome: string }) {
  const { escolher } = useContext(Contexto)!;
  return (
    <button
      type="button"
      aria-label={`Repor ${nome}`}
      onClick={() => {
        escolher({ peca, tipo: "entrada", campos: {} });
        // Espera a grade da peça nova aparecer.
        setTimeout(() => {
          const campo = document.getElementById(`v${variante}`);
          campo?.focus({ preventScroll: true });
          campo?.scrollIntoView({ block: "center" });
        });
      }}
      className="botao botao-linha px-4 text-sm md:min-h-9.5"
    >
      Repor
    </button>
  );
}

const PERGUNTA: Record<Tipo, string> = {
  entrada: "Quantas chegaram de cada",
  saida: "Quantas saíram de cada",
  ajuste: "Quantas você contou de cada",
};
const FEITO: Record<Tipo, string> = { entrada: "Entrada registrada", saida: "Saída registrada", ajuste: "Ajuste registrado" };

export function Registrar({ pecas, imprimir }: { pecas: PecaDoEstoque[]; imprimir: boolean }) {
  const { escolha, escolher } = useContext(Contexto)!;
  const router = useRouter();
  const avisar = useAviso();
  const [motivo, setMotivo] = useState("");
  const [etiquetas, setEtiquetas] = useState(imprimir);
  const [erro, setErro] = useState("");
  const [enviando, enviar] = useTransition();
  /** O mesmo até o servidor responder: repetir depois de uma queda não conta duas vezes. */
  const lote = useRef<string>(null);

  const { tipo, campos } = escolha;
  const peca = pecas.find((p) => p.id === escolha.peca) ?? pecas[0];
  const motivos = MOTIVOS[tipo];
  const motivoAtual = motivos.includes(motivo) ? motivo : motivos[0];

  const linhas = peca.variantes.map((v) => {
    const texto = campos[v.id] ?? "";
    const n = texto === "" ? null : Number(texto);
    const depois = n === null ? v.quantidade : { entrada: v.quantidade + n, saida: v.quantidade - n, ajuste: n }[tipo];
    return { ...v, texto, n, depois, muda: depois !== v.quantidade };
  });
  const mudancas = linhas.filter((l) => l.muda);
  const total = mudancas.reduce((t, l) => t + Math.abs(l.depois - l.quantidade), 0);

  function por(id: number, texto: string) {
    escolher({ ...escolha, campos: { ...campos, [id]: texto } });
    setErro("");
  }
  function trocar(mudanca: Partial<Escolha>) {
    escolher({ ...escolha, campos: {}, ...mudanca });
    setErro("");
  }

  async function desfazer(feito: string) {
    const r = await desfazerMovimento(feito).catch(() => ({ erro: "Sem conexão. Não deu para desfazer." }));
    avisar({ texto: r.erro ?? "Registro desfeito" });
  }

  function registrar() {
    if (enviando) return;
    if (!total) {
      const contou = tipo === "ajuste" && linhas.some((l) => l.n !== null);
      return setErro(contou ? "A contagem está igual ao estoque. Nada mudou." : "Preencha a quantidade de pelo menos um tamanho.");
    }
    const falta = mudancas.find((l) => l.depois < 0);
    if (falta) return setErro(`Só tem ${falta.quantidade} de ${falta.tamanho} ${falta.cor} para dar saída.`);

    const este = (lote.current ??= novoLote());
    enviar(async () => {
      const resposta = await registrarMovimento({
        lote: este,
        tipo,
        motivo: motivoAtual,
        itens: mudancas.map((l) => ({ varianteId: l.id, quantidade: l.n!, visto: l.quantidade })),
      }).catch(() => null);
      if (!resposta) return setErro("Sem conexão com o sistema. Tente de novo, não vai contar duas vezes.");
      lote.current = null;
      if (resposta.erro !== undefined) {
        setErro(resposta.erro);
        router.refresh();
        return;
      }
      escolher({ ...escolha, campos: {} });
      avisar({
        texto: `${FEITO[tipo]}: ${contar(resposta.pecas, "peça", "peças")}`,
        acao: { nome: "Desfazer", fazer: () => void desfazer(este) },
      });
      if (tipo === "entrada" && etiquetas) router.push(`/estoque/etiquetas?lote=${este}`);
    });
  }

  return (
    <form
      aria-label="Registrar movimentação"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        registrar();
      }}
      className="md:border md:border-linha md:bg-painel"
    >
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-3 border-b border-linha max-md:px-4 max-md:py-3 md:px-5 md:py-3.5">
        <h2 className="text-[17px] font-bold max-md:sr-only">Registrar movimentação</h2>
        <div role="group" aria-label="Tipo" className="flex gap-1.5 max-md:w-full">
          {TIPOS.map((t) => (
            <button key={t.tipo} type="button" aria-pressed={t.tipo === tipo} onClick={() => trocar({ tipo: t.tipo })} className="chip max-md:flex-1">
              {t.nome}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 max-md:p-4 md:gap-6 md:p-5 lg:grid-cols-[minmax(250px,1fr)_minmax(0,2fr)]">
        <div className="flex gap-3.5 md:gap-4">
          <Foto id={peca.foto} nome={peca.nome} tamanho="m" className="h-24.5 w-19.5 md:h-28.75 md:w-23" />
          <div className="grid min-w-0 flex-1 content-start gap-2 md:gap-3">
            <label className="rotulo max-md:gap-0">
              <span className="max-md:sr-only">Peça</span>
              <select value={peca.id} onChange={(e) => trocar({ peca: Number(e.target.value) })} className="campo">
                {pecas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="rotulo max-md:gap-0">
              <span className="max-md:sr-only">Motivo</span>
              <select value={motivoAtual} onChange={(e) => setMotivo(e.target.value)} className="campo">
                {motivos.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="min-w-0">
          <h3 className="mb-2 font-bold max-md:text-[17px] md:text-sm md:font-semibold">{PERGUNTA[tipo]}</h3>
          <div className="grid gap-4 md:gap-2.5">
            {peca.cores.map((c) => {
              const daCor = linhas.filter((l) => l.cor === c.nome);
              const soma = daCor.reduce((t, l) => t + Math.abs(l.depois - l.quantidade), 0);
              return (
                <div key={c.nome} role="group" aria-label={c.nome} className="md:flex md:gap-3">
                  <div className="flex items-center gap-2.5 font-bold max-md:border-b max-md:border-linha-forte max-md:pb-1.5 md:min-h-11 md:w-29.5 md:flex-none md:self-start">
                    <span aria-hidden="true" className="size-4.5 flex-none rounded-full border border-borda" style={{ background: c.hex }} />
                    <span className="min-w-0 flex-1 break-words">{c.nome}</span>
                    <span className="text-sm font-normal text-cinza md:hidden">{contar(soma, "peça", "peças")}</span>
                  </div>
                  <div className="md:flex md:flex-wrap md:gap-x-3 md:gap-y-2">
                    {daCor.map((l) => (
                      <Campo key={l.id} linha={l} contagem={tipo === "ajuste"} por={(texto) => por(l.id, texto)} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 max-md:sticky max-md:bottom-[calc(76px+env(safe-area-inset-bottom))] max-md:z-10 max-md:border-t max-md:border-linha max-md:bg-white max-md:px-4 max-md:py-3 md:justify-end md:px-5 md:pb-5">
        {erro && (
          <p role="alert" className="font-bold text-vermelho max-md:w-full">
            {erro}
          </p>
        )}
        {tipo === "entrada" && total > 0 && (
          <button
            type="button"
            role="switch"
            aria-checked={etiquetas}
            onClick={() => setEtiquetas(!etiquetas)}
            className="flex min-h-11 items-center justify-between gap-3 font-semibold max-md:w-full"
          >
            <span className="flex items-center gap-2.25">
              <Icone nome="etiqueta" tamanho={19} />
              Imprimir {contar(total, "etiqueta", "etiquetas")}
            </span>
            <span
              aria-hidden="true"
              className={`flex h-7 w-12 rounded-full border p-0.75 ${etiquetas ? "justify-end border-tinta bg-tinta" : "border-[#7d7a72] bg-white"}`}
            >
              <span className={`size-5 rounded-full ${etiquetas ? "bg-white" : "bg-[#7d7a72]"}`} />
            </span>
          </button>
        )}
        <button type="submit" disabled={enviando} className="botao botao-cheio max-md:min-h-13.5 max-md:w-full max-md:text-base md:min-h-12">
          {!enviando && <Icone nome="certo" tamanho={18} />}
          {enviando ? "Registrando" : `Registrar ${TIPOS.find((t) => t.tipo === tipo)!.nome.toLowerCase()}`}
          {!enviando && total > 0 && ` de ${contar(total, "peça", "peças")}`}
        </button>
      </div>
    </form>
  );
}

type Linha = { id: number; cor: string; tamanho: string; quantidade: number; texto: string; n: number | null; depois: number; muda: boolean };

function Campo({ linha: l, contagem, por }: { linha: Linha; contagem: boolean; por: (texto: string) => void }) {
  const nome = `${l.tamanho} ${l.cor}`;
  const atual = l.n ?? (contagem ? l.quantidade : 0);
  const lado = "grid h-11 w-11 flex-none place-items-center rounded-full md:hidden";
  return (
    <div className="flex items-center gap-3 py-1.75 max-md:border-b max-md:border-linha md:block md:w-26 md:py-0">
      <b className="min-w-8.5 text-lg md:hidden">{l.tamanho}</b>
      <span
        className={`order-3 flex items-center rounded-full border bg-white has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-tinta md:pl-3.75 ${l.muda ? "border-tinta" : "border-borda"}`}
      >
        <button type="button" aria-label={`Menos uma ${nome}`} disabled={!atual} onClick={() => por(String(atual - 1))} className={`${lado} disabled:opacity-40`}>
          <Icone nome="menos" tamanho={17} />
        </button>
        <label htmlFor={`v${l.id}`} className="font-bold text-cinza max-md:hidden">
          {l.tamanho}
        </label>
        <input
          id={`v${l.id}`}
          aria-label={`${nome}, tem ${l.quantidade}`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          placeholder={String(atual)}
          value={l.texto}
          onChange={(e) => por(e.target.value.replace(/\D/g, ""))}
          className="h-11 w-9 min-w-0 rounded-full bg-transparent text-center text-[17px] font-bold outline-none md:w-full md:pr-4 md:text-right md:placeholder:text-transparent"
        />
        <button type="button" aria-label={`Mais uma ${nome}`} disabled={atual >= 999} onClick={() => por(String(atual + 1))} className={lado}>
          <Icone nome="mais" tamanho={17} />
        </button>
      </span>
      <span
        className={`flex-1 md:mt-0.75 md:block md:text-center md:text-sm ${l.depois < 0 ? "font-bold text-vermelho" : l.muda ? "font-bold" : "text-cinza"}`}
      >
        {l.depois < 0 ? `só tem ${l.quantidade}` : l.muda ? `${l.quantidade} → ${l.depois}` : `tem ${l.quantidade}`}
      </span>
    </div>
  );
}
