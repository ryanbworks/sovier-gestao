"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useAviso } from "@/componentes/Avisos";
import { LerComCamera } from "@/componentes/Camera";
import { useEnviar } from "@/componentes/enviar";
import { Icone } from "@/componentes/Icone";
import { useLeitor } from "@/componentes/leitor";
import { Foto } from "@/componentes/Peca";
import { FORMAS, type Forma } from "@/dominio/conta";
import { reais } from "@/dominio/dinheiro";
import { novoLote } from "@/dominio/lote";
import { combina } from "@/dominio/texto";
import type { ItemDaCompra } from "@/dominio/trocas";
import { Escolha, type PecaDaVenda } from "../Escolha";
import { concluirTroca } from "./acoes";

type Compra = { id: number; resumo: string; itens: Omit<ItemDaCompra, "custo">[] };

const somar = (valores: number[]) => valores.reduce((t, v) => t + v, 0);

export function Trocar({ compra, pecas }: { compra: Compra; pecas: PecaDaVenda[] }) {
  const router = useRouter();
  const avisar = useAviso();
  const { erro, setErro, enviando, enviar } = useEnviar("Sem conexão com o sistema. Tente de novo, não vai contar duas vezes.");
  const unidades = compra.itens.flatMap((item) => item.valores.map((valor, u) => ({ chave: `${item.origem}.${item.varianteId}.${u}`, valor, item })));
  // Compra de uma peça só já vem marcada.
  const [volta, setVolta] = useState<string[]>(unidades.length === 1 ? [unidades[0].chave] : []);
  const [leva, setLeva] = useState<{ id: number; q: number }[]>([]);
  const [defeito, setDefeito] = useState(false);
  const [forma, setForma] = useState<Forma | null>(null);
  const [busca, setBusca] = useState("");
  const [fotos, setFotos] = useState(false);
  /** O mesmo até o servidor responder: repetir depois de uma queda não conta duas vezes. */
  const lote = useRef<string>(null);

  const variantes = new Map(pecas.flatMap((p) => p.variantes.map((v) => [v.id, { ...v, peca: p }] as const)));
  const devolvidos = compra.itens
    .map((item) => ({ item, quantidade: unidades.filter((u) => u.item === item && volta.includes(u.chave)).length }))
    .filter((d) => d.quantidade);
  const levados = leva.flatMap((l) => {
    const v = variantes.get(l.id);
    return v ? [{ ...v, q: l.q }] : [];
  });
  const vale = somar(devolvidos.flatMap((d) => d.item.valores.slice(0, d.quantidade)));
  const custa = somar(levados.map((l) => l.peca.preco * l.q));
  const diferenca = custa - vale;
  const primeira = devolvidos[0]?.item;
  const outros = primeira ? (pecas.find((p) => p.id === primeira.produtoId)?.variantes ?? []).filter((v) => v.id !== primeira.varianteId || defeito) : [];

  function por(id: number) {
    const v = variantes.get(id)!;
    const nome = `${v.peca.nome} ${v.tamanho} ${v.cor}`;
    const q = leva.find((l) => l.id === id)?.q ?? 0;
    if (q >= v.quantidade) {
      const texto = v.quantidade ? `Só tem ${v.quantidade} de ${nome}` : `${nome} está esgotado`;
      avisar({ texto, erro: true });
      return texto;
    }
    setErro("");
    setBusca("");
    setFotos(false);
    setLeva(q ? leva.map((l) => (l.id === id ? { id, q: q + 1 } : l)) : [...leva, { id, q: 1 }]);
    return `${nome}: ela vai levar${q ? ` ${q + 1}` : ""}`;
  }
  function lerCodigo(codigo: string) {
    const v = [...variantes.values()].find((x) => x.ean === codigo || x.sku.toLowerCase() === codigo.toLowerCase());
    if (v) return por(v.id);
    const texto = `Nenhuma peça à venda com o código ${codigo}`;
    avisar({ texto, erro: true });
    return texto;
  }
  useLeitor((texto) => {
    if (/^\d{13}$/.test(texto)) lerCodigo(texto);
    else {
      setBusca(texto);
      setFotos(true);
    }
    return true;
  });

  function concluir() {
    if (!devolvidos.length) return setErro("Marque a peça que ela devolveu.");
    if (diferenca > 0 && !forma) return setErro("Escolha como ela paga a diferença.");
    enviar(
      async () => {
        const r = await concluirTroca({
          lote: (lote.current ??= novoLote()),
          vendaId: compra.id,
          volta: devolvidos.map((d) => ({ origem: d.item.origem, varianteId: d.item.varianteId, quantidade: d.quantidade })),
          leva: levados.map((l) => ({ varianteId: l.id, quantidade: l.q })),
          defeito,
          forma: diferenca > 0 ? forma : null,
          diferenca,
        });
        lote.current = null;
        return r;
      },
      (r) => {
        router.replace(`/venda/troca?feita=${r.id}`);
        router.refresh();
      },
    );
  }

  const alerta = erro && (
    <p role="alert" className="font-bold text-vermelho">
      {erro}
    </p>
  );
  const botao = leva.length ? "Concluir troca" : "Concluir devolução";
  const acerto = (
    <>
      <dl className="grid gap-1.5 text-cinza">
        <div className="flex justify-between">
          <dt>Devolveu</dt>
          <dd>{reais(vale)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Vai levar</dt>
          <dd>{reais(custa)}</dd>
        </div>
      </dl>
      <div className="flex items-baseline justify-between gap-3">
        <b>{diferenca > 0 ? "Cliente paga" : diferenca < 0 ? "Loja devolve" : "Sem diferença"}</b>
        <span key={diferenca} className="mudou titulo text-[34px]">
          {reais(Math.abs(diferenca))}
        </span>
      </div>
      {diferenca > 0 && (
        <div role="group" aria-labelledby="como-paga" className="surge grid gap-1.75">
          <span id="como-paga" className="text-sm font-semibold">Como ela paga</span>
          <div className="grid grid-cols-4 gap-1.5">
            {FORMAS.map((f) => (
              <button
                key={f.forma}
                type="button"
                aria-pressed={forma === f.forma}
                onClick={() => {
                  setForma(f.forma);
                  setErro("");
                }}
                className={`grid min-h-16 content-center justify-items-center gap-1 rounded-2xl border text-sm font-bold ${forma === f.forma ? "border-tinta bg-tinta text-white" : "border-borda bg-white hover:border-tinta"}`}
              >
                <Icone nome={f.forma} tamanho={19} />
                {f.nome}
              </button>
            ))}
          </div>
        </div>
      )}
      {diferenca < 0 && (
        <p className="flex items-center gap-2.5 font-semibold">
          <Icone nome="pix" tamanho={19} />
          Devolução em Pix
        </p>
      )}
    </>
  );

  return (
    <div className="grid lg:min-h-[calc(100dvh-61px)] lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
      <main className="flex min-w-0 flex-col gap-6 md:px-7 md:pt-6.5 md:pb-10">
        <header className="border-b border-linha px-2.5 py-2 md:hidden">
          <Link href="/venda" className="botao botao-limpo gap-2 pr-3.5 pl-2">
            <Icone nome="voltar" />
            Venda
          </Link>
        </header>
        <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2.5 max-md:-mt-2 max-md:px-4">
          <div>
            <h1 className="titulo text-[27px] md:text-[30px]">Troca ou devolução</h1>
            <p className="mt-1.5 text-cinza max-md:hidden">Vale o preço que a cliente pagou, já com o desconto daquele dia.</p>
          </div>
          <Link href="/venda" className="botao botao-linha max-md:hidden">
            <Icone nome="voltar" tamanho={18} />
            Voltar para a venda
          </Link>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-menu py-3 pr-3.5 pl-5 max-md:mx-4">
          <div>
            <b>Venda nº {compra.id}</b>
            <div className="text-sm text-cinza">{compra.resumo}</div>
          </div>
          <Link href="/venda/troca" className="botao botao-linha px-4">
            Outra venda
          </Link>
        </div>

        <section className="grid gap-3 max-md:px-4">
          <h2 className="text-[17px] font-bold">O que ela devolveu</h2>
          <div className="border-t border-linha">
            {unidades.map(({ chave, valor, item }) => {
              const marcada = volta.includes(chave);
              return (
                <button
                  key={chave}
                  type="button"
                  role="checkbox"
                  aria-checked={marcada}
                  aria-label={`Devolveu ${item.nome} ${item.tamanho} ${item.cor}`}
                  onClick={() => {
                    setVolta(marcada ? volta.filter((c) => c !== chave) : [...volta, chave]);
                    setErro("");
                  }}
                  className="flex w-full items-center gap-3.5 border-b border-linha px-1 py-2.75 text-left hover:bg-painel"
                >
                  <span aria-hidden="true" className={`grid size-6.5 flex-none place-items-center rounded-full border ${marcada ? "border-tinta bg-tinta text-white" : "border-[#8a877e] bg-white text-transparent"}`}>
                    <Icone nome="certo" tamanho={16} />
                  </span>
                  <Foto id={item.foto} tamanho="p" className="h-15.5 w-12.5" />
                  <span className="min-w-0 flex-1">
                    <b className="block leading-tight">{item.nome}</b>
                    <span className="text-sm text-cinza">
                      {item.tamanho} · {item.cor}
                    </span>
                  </span>
                  <span className="text-right whitespace-nowrap">
                    <b className="block">{reais(valor)}</b>
                    <span className="text-sm text-cinza">valor pago</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div role="group" aria-label="Estado da peça devolvida" className="flex flex-wrap gap-1.5">
            {[false, true].map((d) => (
              <button key={String(d)} type="button" aria-pressed={defeito === d} onClick={() => setDefeito(d)} className="chip min-h-11">
                {d ? "Tem defeito" : "Volta para a arara"}
              </button>
            ))}
          </div>
          {defeito && <p className="text-sm text-ambar">A peça fica fora da venda e não volta para o estoque.</p>}
        </section>

        {devolvidos.length > 0 && (
          <section className="grid gap-3 max-md:px-4">
            <h2 className="text-[17px] font-bold">O que ela vai levar</h2>
            {levados.length ? (
              <ul aria-label="Peças que ela vai levar" className="border-t border-linha">
                {levados.map((l) => (
                  <li key={l.id} className="flex items-center gap-3.5 border-b border-linha py-2.75 pl-1">
                    <Foto id={l.peca.foto} tamanho="p" className="h-15.5 w-12.5" />
                    <span className="min-w-0 flex-1">
                      <b className="block leading-tight">{l.peca.nome}</b>
                      <span className="text-sm text-cinza">
                        {l.tamanho} · {l.cor}
                        {l.q > 1 && <b className="text-tinta"> · {l.q} peças</b>}
                      </span>
                    </span>
                    <b className="whitespace-nowrap">{reais(l.peca.preco * l.q)}</b>
                    <button
                      type="button"
                      aria-label={`Tirar ${l.peca.nome} ${l.tamanho} ${l.cor}`}
                      onClick={() => setLeva(l.q > 1 ? leva.map((x) => (x.id === l.id ? { ...x, q: x.q - 1 } : x)) : leva.filter((x) => x.id !== l.id))}
                      className="grid size-11 flex-none place-items-center rounded-full text-cinza hover:bg-menu"
                    >
                      <Icone nome="lixo" tamanho={19} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-cinza">Escolha a peça nova. Se ela não levar nada, é só concluir como devolução.</p>
            )}
            {outros.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
                <span className="basis-full text-sm text-cinza">{primeira!.nome} em outro tamanho{pecas.find((p) => p.id === primeira!.produtoId)!.cores.length > 1 ? " ou cor" : ""}</span>
                {outros.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!v.quantidade}
                    aria-label={`Levar ${primeira!.nome} ${v.tamanho} ${v.cor}, ${v.quantidade} em estoque`}
                    onClick={() => por(v.id)}
                    className="min-h-11 min-w-15.5 rounded-full border border-borda bg-white px-3.5 hover:border-tinta disabled:border-linha disabled:opacity-45"
                  >
                    <b>{v.tamanho}</b>
                    {v.cor !== primeira!.cor && ` ${v.cor}`} <span className="text-cinza">{v.quantidade}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" aria-expanded={fotos} onClick={() => setFotos(!fotos)} className="botao botao-linha min-h-12 flex-1 md:flex-none">
                {fotos ? "Fechar as fotos" : "Escolher outra peça"}
              </button>
              <span className="md:hidden">
                <LerComCamera aoLer={lerCodigo} className="size-12" />
              </span>
            </div>
            {fotos && (
              <div className="grid gap-4 max-md:-mx-4">
                <input type="search" aria-label="Buscar peça para levar" placeholder="Nome, cor ou código" value={busca} onChange={(e) => setBusca(e.target.value)} className="campo max-md:mx-4 max-md:w-auto md:max-w-90" />
                <Escolha
                  pecas={busca ? pecas.filter((p) => combina([p.nome, p.categoria, ...p.cores.map((c) => c.nome), ...p.variantes.flatMap((v) => [v.sku, v.ean])], busca)) : pecas}
                  busca={busca}
                  limpar={() => setBusca("")}
                  pedida={null}
                  por={por}
                />
              </div>
            )}
          </section>
        )}
        {devolvidos.length > 0 && <section aria-label="Acerto" className="mx-4 grid gap-3.5 border-t border-linha-forte pt-4 md:mx-0 lg:hidden">{acerto}</section>}
        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 mt-auto grid gap-2 border-t border-linha bg-white px-4 py-3 md:bottom-0 lg:hidden">
          {alerta}
          <button type="button" disabled={enviando} onClick={concluir} className="botao botao-cheio min-h-13.5 justify-between px-6 text-base">
            <span>{enviando ? "Registrando" : botao}</span>
            {diferenca !== 0 && <span>{diferenca > 0 ? `+ ${reais(diferenca)}` : reais(diferenca)}</span>}
          </button>
        </div>
      </main>

      <aside aria-label="Acerto" className="border-l border-linha bg-painel max-lg:hidden">
        <div className="sticky top-15.25 grid gap-4.5 p-6.5">
          <h2 className="text-[17px] font-bold">Acerto</h2>
          {acerto}
          {alerta}
          <button type="button" disabled={enviando} onClick={concluir} className="botao botao-cheio min-h-13.5 text-base">
            {enviando ? "Registrando" : botao}
          </button>
        </div>
      </aside>
    </div>
  );
}
