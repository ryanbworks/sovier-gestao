"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useAviso } from "@/componentes/Avisos";
import { LerComCamera } from "@/componentes/Camera";
import { Icone } from "@/componentes/Icone";
import { useLeitor } from "@/componentes/leitor";
import { Foto } from "@/componentes/Peca";
import { Recibo, Saldo } from "@/componentes/Recibo";
import { semResposta } from "@/componentes/semResposta";
import { ENTREGAS, fecharConta, FORMAS, nomeDaForma, type Entrega, type Forma } from "@/dominio/conta";
import { lerReais, paraCampo, reais } from "@/dominio/dinheiro";
import { novoLote } from "@/dominio/lote";
import { combina, contar } from "@/dominio/texto";
import { concluirVenda, type VendaFeita } from "./acoes";
import { DesfazerVenda } from "./Desfazer";
import { Escolha, type PecaDaVenda } from "./Escolha";

type Carrinho = {
  itens: { id: number; q: number }[];
  cliente: string;
  entrega: Entrega;
  endereco: string;
  frete: string;
  descontoEm: "%" | "R$";
  desconto: string;
  pagamentos: { forma: Forma; texto: string }[];
};
const VAZIO: Carrinho = { itens: [], cliente: "", entrega: "loja", endereco: "", frete: "", descontoEm: "%", desconto: "", pagamentos: [] };

type VendaNaTela = { venda: VendaFeita; carrinho: Carrinho; em: number };

/** A venda pela metade espera enquanto ela olha outra tela. Trocar de pessoa limpa. */
let pelaMetade = VAZIO;
/** O mesmo até o servidor responder, mesmo saindo da tela: repetir depois de uma queda não cobra duas vezes. */
let lote: string | null = null;

/** Cópia na aba do navegador. Uma atualização do sistema recarrega a página sozinha, e a venda tem de continuar ali. */
const GAVETA = "sovier-venda";
/** A concluída só volta logo depois. Aba reaberta mais tarde começa uma venda nova. */
const RECENTE = 10 * 60 * 1000;
type Guardada = { pessoa: string; carrinho: Carrinho; lote: string | null; feita: VendaNaTela | null };

function guardar(g: Guardada) {
  try {
    sessionStorage.setItem(GAVETA, JSON.stringify(g));
  } catch {
    // Sem espaço ou sem permissão no navegador: a venda segue, só não sobrevive a uma recarga.
  }
}

/** Tira da gaveta ao ler: se o que estava ali travar a tela, recarregar de novo resolve. */
function buscarGuardada(pessoa: string): Guardada | null {
  try {
    const g = JSON.parse(sessionStorage.getItem(GAVETA) ?? "null") as Guardada | null;
    sessionStorage.removeItem(GAVETA);
    if (g?.pessoa !== pessoa) return null;
    return { ...g, carrinho: { ...VAZIO, ...g.carrinho }, feita: g.feita && Date.now() - g.feita.em < RECENTE ? g.feita : null };
  } catch {
    return null;
  }
}

/** Vazio vale zero. Texto que não é valor vira NaN, para avisar em vez de ignorar. */
const valorDe = (texto: string) => (texto.trim() ? (lerReais(texto) ?? NaN) : 0);

export function Vender({ pecas, pedida, resumo, pessoa }: { pecas: PecaDaVenda[]; pedida: number | null; resumo: string; pessoa: string }) {
  const router = useRouter();
  const avisar = useAviso();
  const [carrinho, setCarrinho] = useState(pelaMetade);
  /** A última peça que mudou, para acender só ela. */
  const [mexida, setMexida] = useState<number | null>(null);
  const [passo, setPasso] = useState<1 | 2>(1);
  const [busca, setBusca] = useState(() => pecas.find((p) => p.id === pedida)?.nome ?? "");
  const [erro, setErro] = useState("");
  const [feita, setFeita] = useState<VendaNaTela | null>(null);
  const [enviando, enviar] = useTransition();

  // O servidor não enxerga a aba, então a venda guardada só entra depois que a tela liga.
  useEffect(() => {
    const g = pelaMetade === VAZIO && buscarGuardada(pessoa);
    if (!g) return;
    lote = g.lote;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só o navegador sabe o que ficou guardado
    setCarrinho(g.carrinho);
    setFeita(g.feita);
  }, [pessoa]);
  useEffect(() => {
    pelaMetade = carrinho;
    guardar({ pessoa, carrinho, lote, feita });
  }, [pessoa, carrinho, feita]);
  // Sair para outra tela encerra a venda concluída. Recarregar não passa por aqui.
  useEffect(() => () => guardar({ pessoa, carrinho: pelaMetade, lote, feita: null }), [pessoa]);

  const variantes = new Map(pecas.flatMap((p) => p.variantes.map((v) => [v.id, { ...v, peca: p }] as const)));
  const itens = carrinho.itens.flatMap((i) => {
    const v = variantes.get(i.id);
    return v ? [{ ...v, q: i.q }] : [];
  });
  const quantas = itens.reduce((t, i) => t + i.q, 0);
  const subtotal = itens.reduce((t, i) => t + i.q * i.peca.preco, 0);
  const envia = carrinho.entrega !== "loja";

  const digitado = valorDe(carrinho.desconto);
  const desconto = Math.min(subtotal, carrinho.descontoEm === "%" ? Math.round((subtotal * digitado) / 10000) : digitado);
  const frete = envia ? valorDe(carrinho.frete) : 0;
  const valores = carrinho.pagamentos.map((p) => ({ forma: p.forma, valor: p.texto.trim() ? (lerReais(p.texto) ?? NaN) : null }));
  const invalido = Number.isNaN(digitado)
    ? "Confira o desconto."
    : Number.isNaN(frete)
      ? "Confira o frete."
      : valores.some((v) => Number.isNaN(v.valor))
        ? "Confira o valor do pagamento."
        : "";
  const conta = fecharConta(invalido ? { subtotal, desconto: 0, frete: 0, pagamentos: [] } : { subtotal, desconto, frete, pagamentos: valores });

  function mudar(mudanca: Partial<Carrinho>) {
    setCarrinho((c) => ({ ...c, ...mudanca }));
    setErro("");
  }

  /** Devolve o que aconteceu, para a câmera mostrar. */
  function por(id: number) {
    const v = variantes.get(id)!;
    const nome = `${v.peca.nome} ${v.tamanho} ${v.cor}`;
    // Bipou depois de concluir: começa a próxima venda.
    const atual = feita ? VAZIO : carrinho;
    const q = atual.itens.find((i) => i.id === id)?.q ?? 0;
    if (q >= v.quantidade) {
      const texto = v.quantidade ? `Só tem ${v.quantidade} de ${nome}` : `${nome} está esgotado`;
      avisar({ texto, erro: true });
      return texto;
    }
    setFeita(null);
    setErro("");
    setPasso(1);
    setMexida(id);
    setCarrinho({ ...atual, itens: q ? atual.itens.map((i) => (i.id === id ? { id, q: q + 1 } : i)) : [...atual.itens, { id, q: 1 }] });
    return `${nome} na venda${q ? `: ${q + 1}` : ""}`;
  }

  function lerCodigo(codigo: string) {
    const v = [...variantes.values()].find((x) => x.ean === codigo || x.sku.toLowerCase() === codigo.toLowerCase());
    if (v) return por(v.id);
    const texto = `Nenhuma peça à venda com o código ${codigo}`;
    avisar({ texto, erro: true });
    return texto;
  }

  useLeitor((texto) => {
    const codigo = /^\d{13}$/.test(texto) || [...variantes.values()].some((v) => v.sku.toLowerCase() === texto.toLowerCase());
    if (codigo) lerCodigo(texto);
    else setBusca(texto);
    return true;
  });

  function trocarQuantidade(id: number, q: number) {
    setMexida(id);
    mudar({ itens: q ? carrinho.itens.map((i) => (i.id === id ? { id, q } : i)) : carrinho.itens.filter((i) => i.id !== id) });
  }

  function limpar() {
    setCarrinho(VAZIO);
    setFeita(null);
    setErro("");
    setBusca("");
    setPasso(1);
  }

  function concluir() {
    if (enviando) return;
    if (!quantas) return setErro("Bipe pelo menos uma peça.");
    const falta = itens.find((i) => i.q > i.quantidade);
    if (falta) return setErro(`Só tem ${falta.quantidade} de ${falta.peca.nome} ${falta.tamanho} ${falta.cor}.`);
    if (invalido) return setErro(invalido);
    if (envia && !carrinho.cliente.trim()) return setErro("Para enviar, diga quem é a cliente.");
    if (envia && !carrinho.endereco.trim()) return setErro("Falta o endereço de quem vai receber.");
    if (conta.problema) return setErro(conta.problema);

    enviar(async () => {
      lote ??= novoLote();
      guardar({ pessoa, carrinho, lote, feita: null });
      const r = await concluirVenda({
        lote,
        itens: itens.map((i) => ({ varianteId: i.id, quantidade: i.q })),
        cliente: carrinho.cliente,
        entrega: carrinho.entrega,
        endereco: carrinho.endereco,
        desconto,
        frete,
        pagamentos: conta.pagos.map(({ forma, recebido }) => ({ forma, recebido })),
        total: conta.total,
      }).catch((e) => ({ falha: semResposta(e, "Sem conexão com o sistema. Tente de novo, não vai cobrar duas vezes.") }));
      if ("falha" in r) return setErro(r.falha);
      lote = null;
      // Guarda antes de mostrar: se a página for recarregar, a tela não chega a atualizar.
      if (r.erro !== undefined) {
        guardar({ pessoa, carrinho, lote, feita: null });
        setErro(r.erro);
        router.refresh();
        return;
      }
      const concluida = { venda: r.venda, carrinho, em: Date.now() };
      guardar({ pessoa, carrinho: VAZIO, lote, feita: concluida });
      setFeita(concluida);
      setCarrinho(VAZIO);
      setBusca("");
      window.scrollTo({ top: 0 });
    });
  }

  const alerta = erro && (
    <p role="alert" className="font-bold text-vermelho">
      {erro}
    </p>
  );
  const somas = (
    <div className="grid gap-1.25 text-cinza">
      <Soma nome={`Subtotal · ${contar(quantas, "peça", "peças")}`} valor={reais(subtotal)} />
      {desconto > 0 && <Soma nome="Desconto" valor={`− ${reais(desconto)}`} />}
      {envia && !Number.isNaN(frete) && <Soma nome="Frete" valor={reais(frete)} />}
    </div>
  );

  return (
    <div className="grid lg:min-h-[calc(100dvh-61px)] lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
      <main className={`flex min-w-0 flex-col gap-5 max-md:gap-4 md:px-7 md:pt-6.5 md:pb-10 ${feita || passo === 2 ? "max-lg:hidden" : ""}`}>
        <div className="flex items-end justify-between gap-5 max-md:items-center max-md:px-4 max-md:pt-4">
          <div>
            <h1 className="titulo text-[27px] whitespace-nowrap md:text-[30px]">{feita ? "Próxima venda" : "Nova venda"}</h1>
            <p className="mt-1.5 text-cinza max-md:hidden">{resumo}</p>
          </div>
          {quantas > 0 && (
            <button type="button" onClick={limpar} className="botao botao-limpo px-3.5">
              <Icone nome="lixo" tamanho={18} />
              <span>
                Cancelar<span className="max-md:hidden"> venda</span>
              </span>
            </button>
          )}
          {!quantas && (
            <div className="flex gap-1.5">
              <Link href="/venda/troca" className="botao botao-linha max-md:px-4">
                <span className="max-md:hidden">
                  <Icone nome="troca" tamanho={18} />
                </span>
                <span>
                  Troca<span className="max-md:hidden"> ou devolução</span>
                </span>
              </Link>
              <Link href="/caixa" className="botao botao-linha px-4 md:hidden">
                Caixa
              </Link>
            </div>
          )}
        </div>

        <div className="flex gap-2 border-b border-linha px-4 pb-3 max-md:sticky max-md:top-0 max-md:z-10 max-md:bg-white max-md:pt-1 md:hidden">
          <CampoDeBusca busca={busca} setBusca={setBusca} aoCodigo={lerCodigo} />
          <LerComCamera aoLer={lerCodigo} className="size-12" />
        </div>

        {quantas > 0 ? (
          <ul aria-label="Peças da venda" className="max-md:px-4 md:border-t md:border-linha">
            {itens.map((i) => {
              const nome = `${i.peca.nome} ${i.tamanho} ${i.cor}`;
              const resta = i.quantidade - i.q;
              const limite = resta > 0 ? "" : i.quantidade === 1 && !resta ? "É a última" : `Só tem ${i.quantidade}`;
              return (
                <li key={i.id} className="relative isolate flex items-center gap-3 border-b border-linha py-2.5 md:gap-4 md:py-3">
                  {mexida === i.id && <span key={i.q} aria-hidden="true" className="acende" />}
                  <Foto id={i.peca.foto} tamanho="p" className="h-15.5 w-12.5 md:h-17.5 md:w-14" />
                  <div className="min-w-0 flex-1">
                    <div className="leading-tight font-bold md:text-base">{i.peca.nome}</div>
                    <div className="text-cinza max-md:text-sm">
                      {i.tamanho} · {i.cor}
                      <span className="max-md:hidden"> · {reais(i.peca.preco)} cada</span>
                    </div>
                    <div className="text-sm font-bold">
                      <span className="md:hidden">{reais(i.peca.preco * i.q)} </span>
                      <span className={resta < 0 ? "text-vermelho" : "text-ambar"}>{limite}</span>
                    </div>
                  </div>
                  <div className="flex flex-none items-center rounded-full border border-borda bg-white">
                    <button
                      type="button"
                      aria-label={i.q === 1 ? `Tirar ${nome} da venda` : `Menos uma ${nome}`}
                      onClick={() => trocarQuantidade(i.id, i.q - 1)}
                      className="grid size-11 place-items-center rounded-full"
                    >
                      <Icone nome="menos" tamanho={17} />
                    </button>
                    <span aria-label={`Quantidade de ${nome}`} role="status" className="min-w-5 text-center font-bold">
                      <span key={i.q} className={mexida === i.id ? "mudou" : ""}>
                        {i.q}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Mais uma ${nome}`}
                      disabled={resta <= 0}
                      onClick={() => trocarQuantidade(i.id, i.q + 1)}
                      className="grid size-11 place-items-center rounded-full disabled:opacity-40"
                    >
                      <Icone nome="mais" tamanho={17} />
                    </button>
                  </div>
                  <b className="min-w-24 text-right text-base max-md:hidden">{reais(i.peca.preco * i.q)}</b>
                  <button
                    type="button"
                    aria-label={`Tirar todas de ${nome}`}
                    onClick={() => trocarQuantidade(i.id, 0)}
                    className="grid size-11 flex-none place-items-center rounded-full text-cinza hover:bg-menu max-md:hidden"
                  >
                    <Icone nome="lixo" tamanho={19} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="grid justify-items-center gap-2.5 border-y border-linha px-5 py-8.5 text-center max-md:hidden">
            <span className="grid size-9 place-items-center rounded-full bg-menu text-[#45433d]">
              <Icone nome="codigo" tamanho={18} />
            </span>
            <h2 className="text-[17px] font-bold">Bipe a etiqueta da peça</h2>
            <p className="max-w-[40ch] text-cinza">Use o leitor, digite no campo de busca ou toque na foto abaixo.</p>
          </div>
        )}

        <Escolha
          pecas={busca ? pecas.filter((p) => combina([p.nome, p.categoria, ...p.cores.map((c) => c.nome), ...p.variantes.flatMap((v) => [v.sku, v.ean])], busca)) : pecas}
          busca={busca}
          limpar={() => setBusca("")}
          pedida={pedida}
          por={por}
        />

        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 mt-auto grid gap-2 border-t border-linha bg-white px-4 py-3 md:bottom-0 lg:hidden">
          {passo === 1 && alerta}
          <div className="flex items-center justify-between gap-3.5">
            <div>
              <div className="text-sm text-cinza">{contar(quantas, "peça", "peças")}</div>
              <div className="titulo text-[25px]">
                <span key={subtotal} className="mudou">
                  {reais(subtotal)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!quantas) return setErro("Adicione pelo menos uma peça.");
                setErro("");
                setPasso(2);
                window.scrollTo({ top: 0 });
              }}
              className="botao botao-cheio min-h-13 px-6.5"
            >
              Ir para pagamento
            </button>
          </div>
        </div>
      </main>

      <aside aria-label="Pagamento" className={`bg-white lg:border-l lg:bg-painel lg:border-linha ${!feita && passo === 1 ? "max-lg:hidden" : ""}`}>
        {feita ? (
          <Feita
            venda={feita.venda}
            nova={limpar}
            desfeita={() => {
              // Volta tudo como estava, para corrigir e concluir de novo.
              setCarrinho(feita.carrinho);
              setFeita(null);
            }}
          />
        ) : (
          <form
            aria-label="Pagamento"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              concluir();
            }}
            className="grid content-start gap-4.5 lg:sticky lg:top-15.25 lg:px-6.5 lg:py-6"
          >
            <header className="flex items-center justify-between border-b border-linha py-2 pr-4 pl-2.5 lg:hidden">
              <button type="button" onClick={() => setPasso(1)} className="botao botao-limpo gap-2 pr-3.5 pl-2">
                <Icone nome="voltar" />
                Peças
              </button>
              <span className="text-cinza">{contar(quantas, "peça", "peças")}</span>
            </header>
            <div className="grid gap-4.5 max-lg:px-4 max-lg:pb-4">
              <h2 className="titulo text-[27px] lg:sr-only">Pagamento</h2>
              <label className="rotulo">
                <span>
                  Cliente {!envia && <span className="font-normal text-cinza">(opcional)</span>}
                </span>
                <input value={carrinho.cliente} maxLength={80} autoComplete="off" onChange={(e) => mudar({ cliente: e.target.value })} placeholder="Nome ou WhatsApp" className="campo" />
              </label>
              <div role="group" aria-labelledby="como-recebe" className="grid gap-1.75">
                <span id="como-recebe" className="text-sm font-semibold">Como a cliente recebe</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {ENTREGAS.map((e) => (
                    <button key={e.entrega} type="button" aria-pressed={carrinho.entrega === e.entrega} onClick={() => mudar({ entrega: e.entrega })} className="chip min-h-11 px-1 font-bold">
                      {e.nome}
                    </button>
                  ))}
                </div>
              </div>
              {envia && (
                <div className="surge grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-2">
                  <label className="rotulo">
                    {carrinho.entrega === "correios" ? "CEP e número" : "Endereço"}
                    <input
                      value={carrinho.endereco}
                      maxLength={200}
                      autoComplete="off"
                      onChange={(e) => mudar({ endereco: e.target.value })}
                      placeholder={carrinho.entrega === "correios" ? "00000-000, 10" : "Rua, número e bairro"}
                      className="campo"
                    />
                  </label>
                  <label className="rotulo">
                    Frete
                    <input inputMode="decimal" autoComplete="off" value={carrinho.frete} onChange={(e) => mudar({ frete: e.target.value })} placeholder="0,00" className="campo" />
                  </label>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="flex-1 text-sm font-semibold">Desconto</span>
                <div role="group" aria-label="Tipo de desconto" className="flex gap-0.5 rounded-full border border-borda bg-white p-0.5">
                  {(["%", "R$"] as const).map((tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      aria-pressed={carrinho.descontoEm === tipo}
                      onClick={() => mudar({ descontoEm: tipo })}
                      className={`min-h-10 min-w-10.5 rounded-full text-sm font-bold ${carrinho.descontoEm === tipo ? "bg-tinta text-white" : ""}`}
                    >
                      {tipo}
                    </button>
                  ))}
                </div>
                <input aria-label="Valor do desconto" inputMode="decimal" autoComplete="off" placeholder="0" value={carrinho.desconto} onChange={(e) => mudar({ desconto: e.target.value })} className="campo w-24 text-right" />
              </div>

              <div className="grid gap-3 border-t border-linha-forte pt-4 max-lg:hidden">
                {somas}
                <div className="flex items-baseline justify-between">
                  <b>Total</b>
                  <span key={conta.total} className="mudou titulo text-[34px]">
                    {reais(conta.total)}
                  </span>
                </div>
              </div>

              <div role="group" aria-label="Forma de pagamento" className="grid grid-cols-4 gap-1.5">
                {FORMAS.map(({ forma, nome }) => {
                  const ligada = carrinho.pagamentos.some((p) => p.forma === forma);
                  return (
                    <button
                      key={forma}
                      type="button"
                      aria-pressed={ligada}
                      onClick={() =>
                        mudar({
                          pagamentos: ligada ? carrinho.pagamentos.filter((p) => p.forma !== forma) : [...carrinho.pagamentos, { forma, texto: "" }],
                        })
                      }
                      className={`grid min-h-16 content-center justify-items-center gap-1 rounded-2xl border text-sm font-bold ${ligada ? "border-tinta bg-tinta text-white" : "border-borda bg-white hover:border-tinta"}`}
                    >
                      <Icone nome={forma} tamanho={19} />
                      {nome}
                    </button>
                  );
                })}
              </div>
              {carrinho.pagamentos.map(({ forma, texto }, i) => (
                <label key={forma} className="surge flex items-center gap-2.5 rounded-full bg-areia py-1.5 pr-1.5 pl-4 text-sm font-semibold">
                  <Icone nome={forma} tamanho={18} />
                  <span className="flex-1">{forma === "dinheiro" ? "Dinheiro recebido" : nomeDaForma(forma)}</span>
                  <span className="text-cinza">R$</span>
                  <input
                    aria-label={`Valor em ${nomeDaForma(forma)}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={paraCampo(conta.pagos[i]?.recebido ?? 0)}
                    value={texto}
                    onChange={(e) => mudar({ pagamentos: carrinho.pagamentos.map((p) => (p.forma === forma ? { forma, texto: e.target.value } : p)) })}
                    className="campo min-h-11 w-28 px-4 text-right"
                  />
                </label>
              ))}
              {quantas > 0 && carrinho.pagamentos.length > 0 && !invalido && (
                <Situacao falta={conta.falta} troco={conta.troco} passou={conta.passou ? conta.pagos.reduce((t, p) => t + p.recebido, 0) - conta.total : 0} />
              )}
            </div>
            <div className="grid gap-3 max-lg:sticky max-lg:bottom-[calc(76px+env(safe-area-inset-bottom))] max-lg:z-10 max-lg:border-t max-lg:border-linha max-lg:bg-white max-lg:px-4 max-lg:py-3 md:max-lg:bottom-0">
              {alerta}
              {(desconto > 0 || envia) && <div className="text-sm lg:hidden">{somas}</div>}
              <button type="submit" disabled={enviando} className="botao botao-cheio min-h-13.5 justify-between px-6.5 text-base">
                <span>{enviando ? "Registrando" : "Concluir venda"}</span>
                <span>{reais(conta.total)}</span>
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}

function CampoDeBusca({ busca, setBusca, aoCodigo }: { busca: string; setBusca: (b: string) => void; aoCodigo: (c: string) => void }) {
  return (
    <form
      role="search"
      className="relative min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^\d{13}$/.test(busca.trim())) return;
        aoCodigo(busca.trim());
        setBusca("");
      }}
    >
      <span className="pointer-events-none absolute top-3.5 left-3.75 text-cinza">
        <Icone nome="busca" />
      </span>
      <input type="search" aria-label="Buscar peça para vender" placeholder="Nome, cor ou código" value={busca} onChange={(e) => setBusca(e.target.value)} className="campo pl-11" />
    </form>
  );
}

function Soma({ nome, valor }: { nome: string; valor: string }) {
  return (
    <div className="flex justify-between">
      <span>{nome}</span>
      <span>{valor}</span>
    </div>
  );
}

function Situacao({ falta, troco, passou }: { falta: number; troco: number; passou: number }) {
  const [nome, valor, cor] = falta
    ? ["Falta receber", falta, "text-ambar"]
    : passou
      ? ["Passou do total", passou, "text-ambar"]
      : troco
        ? ["Troco", troco, "text-verde"]
        : ["Valor completo", 0, "text-verde"];
  return (
    <div role="status" className={`flex items-baseline justify-between font-bold ${cor}`}>
      <span>{nome}</span>
      {valor > 0 && <span className="titulo text-xl">{reais(valor)}</span>}
    </div>
  );
}

function Feita({ venda, nova, desfeita }: { venda: VendaFeita; nova: () => void; desfeita: () => void }) {
  return (
    <div>
      <Recibo aviso="Venda concluída">
        <p className="titulo mt-2 text-[34px]">{reais(venda.total)}</p>
        <p className="mt-1.5 text-linha-forte">
          Venda nº {venda.id} · {venda.hora} · {venda.pessoa}
        </p>
        {venda.troco > 0 && (
          <p className="mt-4 flex items-baseline justify-between border-t border-[#45433d] pt-3.5 font-bold">
            Troco <span className="titulo text-2xl">{reais(venda.troco)}</span>
          </p>
        )}
      </Recibo>
      <div className="grid gap-4.5 px-6.5 py-5.5">
        <div>
          <h2 className="mb-1 text-sm font-semibold text-cinza">Estoque atualizado</h2>
          {venda.itens.map((i) => (
            <div key={i.varianteId} className="flex items-center gap-3 border-b border-linha py-2.25">
              <Foto id={i.foto} tamanho="p" className="h-10.5 w-8.5" />
              <div className="min-w-0 flex-1">
                <div className="font-bold">{i.nome}</div>
                <div className="text-sm text-cinza">
                  {i.tamanho} · {i.cor}
                </div>
              </div>
              <Saldo antes={i.saldo + i.quantidade} depois={i.saldo} />
            </div>
          ))}
        </div>
        <div className="grid gap-1">
          {venda.pagamentos.map((p) => (
            <div key={p.forma} className="flex justify-between gap-3">
              <span className="text-cinza">Recebido em {nomeDaForma(p.forma)}</span>
              <b className="whitespace-nowrap">+ {reais(p.valor)}</b>
            </div>
          ))}
        </div>
        <div className="grid gap-2">
          <button type="button" onClick={nova} className="botao botao-cheio min-h-13">
            Nova venda
          </button>
          {venda.entrega !== "loja" && (
            <Link href={`/pedidos?pedido=${venda.id}`} className="botao botao-linha min-h-12">
              <Icone nome="entrega" tamanho={18} />
              Ver pedido
            </Link>
          )}
          <Link href={`/venda/${venda.id}`} className="botao botao-linha min-h-12">
            <Icone nome="impressora" tamanho={18} />
            Comprovante
          </Link>
          <DesfazerVenda id={venda.id} total={venda.total} depois={desfeita} />
        </div>
      </div>
    </div>
  );
}
