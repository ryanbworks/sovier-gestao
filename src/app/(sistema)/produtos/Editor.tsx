"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useAviso } from "@/componentes/Avisos";
import { Icone } from "@/componentes/Icone";
import { CATEGORIAS, gradeDa, gradeInicial, porTamanho } from "@/dominio/catalogo";
import { lerReais, paraCampo, reais } from "@/dominio/dinheiro";
import type { Produto } from "@/dominio/produtos";
import { contar, simples } from "@/dominio/texto";
import { salvarProduto } from "./acoes";
import { useTrocarLinha } from "./useTrocarLinha";

type Feito = { nome: string; preco: number; variantes: number; pecas: number };

export function Editor({ produto, volta, minimoPadrao }: { produto?: Produto; volta: string; minimoPadrao: number }) {
  const router = useRouter();
  const avisar = useAviso();
  const janela = useRef<HTMLDialogElement>(null);
  const [salvando, salvar] = useTransition();
  const { trocar, trocando } = useTrocarLinha();

  const [nome, setNome] = useState(produto?.nome ?? "");
  const [categoria, setCategoria] = useState<string>(produto?.categoria ?? "Vestidos");
  const [custo, setCusto] = useState(produto?.custo ? paraCampo(produto.custo) : "");
  const [preco, setPreco] = useState(produto ? paraCampo(produto.preco) : "");
  const [minimo, setMinimo] = useState(String(produto?.minimo ?? minimoPadrao));
  const [tamanhos, setTamanhos] = useState(produto?.tamanhos.map((t) => t.nome) ?? gradeInicial("Vestidos"));
  const [cores, setCores] = useState(produto?.cores.map((c) => c.nome) ?? []);
  const [novaCor, setNovaCor] = useState("");
  const [iniciais, setIniciais] = useState<Record<string, string>>({});
  const [foto, setFoto] = useState<{ arquivo: File; url: string } | null>(null);
  const [mexeu, setMexeu] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState<Feito | null>(null);

  useEffect(() => {
    janela.current?.showModal();
  }, []);
  useEffect(() => () => void (foto && URL.revokeObjectURL(foto.url)), [foto]);

  const fechar = () => router.push(volta, { scroll: false });
  const mudou = <T,>(por: (valor: T) => void) => (valor: T) => {
    por(valor);
    setErro("");
    setMexeu(true);
  };

  const ordenados = [...tamanhos].sort(porTamanho);
  const linhas = cores.flatMap((cor) =>
    ordenados.map((tamanho) => ({
      chave: `${simples(cor)}|${tamanho}`,
      cor,
      tamanho,
      existente: produto?.variantes.find((v) => v.tamanho === tamanho && simples(v.cor) === simples(cor)),
    })),
  );

  const valorCusto = custo.trim() ? lerReais(custo) : 0;
  const valorPreco = lerReais(preco);
  const lucro =
    valorCusto && valorPreco
      ? valorPreco > valorCusto
        ? `Lucro de ${reais(valorPreco - valorCusto)} por peça`
        : "Abaixo do custo"
      : "Mostra o lucro por peça";

  /** Cor digitada e não adicionada também conta, para ninguém perder o que escreveu. */
  function coresComADigitada() {
    const cor = novaCor.trim();
    return cor && !cores.some((c) => simples(c) === simples(cor)) ? [...cores, cor] : cores;
  }
  function juntarCor() {
    mudou(setCores)(coresComADigitada());
    setNovaCor("");
  }

  function enviar() {
    if (salvando) return;
    if (novaCor.trim()) return juntarCor();
    if (valorCusto === null) return setErro("Confira o preço de custo.");
    if (valorPreco === null) return setErro(preco.trim() ? "Confira o preço de venda." : "Informe o preço de venda.");

    const entradas = linhas
      .filter((l) => !l.existente)
      .map((l) => ({ cor: l.cor, tamanho: l.tamanho, quantidade: Number(iniciais[l.chave] || 0) }));
    const corpo = new FormData();
    corpo.set(
      "dados",
      JSON.stringify({
        id: produto?.id ?? null,
        nome,
        categoria,
        custo: valorCusto,
        preco: valorPreco,
        minimo: Number(minimo || 0),
        tamanhos: ordenados,
        cores,
        iniciais: entradas,
      }),
    );
    if (foto) corpo.set("foto", foto.arquivo);

    salvar(async () => {
      const resposta = await salvarProduto(corpo).catch(() => ({
        erro: "Sem conexão com o sistema. Nada foi perdido, tente de novo.",
      }));
      if (resposta.erro !== undefined) return setErro(resposta.erro);
      const pecas = entradas.reduce((n, e) => n + e.quantidade, 0) + (produto?.total ?? 0);
      if (!produto && window.matchMedia("(width < 48rem)").matches) {
        return setFeito({ nome: nome.trim(), preco: valorPreco, variantes: linhas.length, pecas });
      }
      avisar({
        texto: produto
          ? `${nome.trim()} atualizado`
          : `${nome.trim()} cadastrado com ${contar(linhas.length, "variante", "variantes")}`,
      });
      router.push(volta === "/produtos" ? `/produtos?aberto=${resposta.id}` : volta, { scroll: false });
    });
  }

  function limpar() {
    setNome("");
    setCusto("");
    setPreco("");
    setCores([]);
    setIniciais({});
    setFoto(null);
    setFeito(null);
    setMexeu(false);
  }

  const titulo = produto ? "Editar produto" : "Novo produto";
  const imagem = foto?.url ?? (produto?.foto ? `/fotos/${produto.foto}/m` : null);

  return (
    <dialog
      ref={janela}
      aria-label={titulo}
      onCancel={(e) => {
        // Esc com algo preenchido não joga o trabalho fora. O botão Cancelar fecha.
        e.preventDefault();
        if (!mexeu) fechar();
      }}
      className="fixed m-0 h-dvh max-h-none w-full max-w-none bg-white text-tinta open:flex open:flex-col md:mx-auto md:my-10 md:h-auto md:max-h-[calc(100dvh-80px)] md:max-w-195"
    >
      {feito ? (
        <div className="flex-1 overflow-y-auto">
          <div className="bg-tinta p-6.5 text-white">
            <p role="status" className="flex items-center gap-2.5 font-bold text-verde-claro">
              <Icone nome="certo" />
              Produto cadastrado
            </p>
            <h2 className="titulo mt-2 text-[27px]">{feito.nome}</h2>
            <p className="mt-2 text-linha-forte">
              {reais(feito.preco)} · {contar(feito.variantes, "variante", "variantes")} · {contar(feito.pecas, "peça", "peças")}
            </p>
          </div>
          <div className="grid gap-2 p-6.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- prévia que só existe neste aparelho */}
            {foto && <img src={foto.url} alt="" className="mb-2.5 h-45 w-36 object-cover" />}
            <button type="button" onClick={limpar} className="botao botao-cheio min-h-13">
              Cadastrar outro
            </button>
            <button type="button" onClick={fechar} className="botao botao-linha min-h-12">
              Ver produtos
            </button>
          </div>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <header className="flex items-start justify-between gap-4 border-b border-linha px-4 py-2 md:px-6.5 md:pt-5 md:pb-4">
            <div className="max-md:order-2 max-md:self-center">
              <h2 className="titulo text-[22px] md:text-2xl">{titulo}</h2>
              <p className="mt-1.5 text-cinza max-md:hidden">
                {produto
                  ? "As quantidades mudam no Estoque, com motivo e nome de quem mexeu."
                  : "Cada tamanho e cor vira uma variante com código de barras próprio."}
              </p>
            </div>
            <button type="button" aria-label="Fechar" onClick={fechar} className="botao botao-limpo -mr-2 size-11 flex-none p-0 max-md:order-3">
              <Icone nome="fechar" />
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4.5 overflow-y-auto px-4 py-4.5 md:flex-row md:gap-6 md:px-6.5 md:py-5.5">
            <div className="flex-none max-md:flex max-md:items-end max-md:gap-3.5">
              <span className="mb-1.75 block text-sm font-semibold max-md:hidden">Foto</span>
              <div className="relative grid h-38.75 w-31 flex-none place-content-center justify-items-center gap-1.5 overflow-hidden bg-menu text-cinza md:h-47 md:w-37.5">
                <Icone nome="roupa" tamanho={26} />
                <span className="text-sm">Sem foto</span>
                {/* eslint-disable-next-line @next/next/no-img-element -- pode ser a prévia de um arquivo do aparelho */}
                {imagem && <img src={imagem} alt="Foto da peça" className="absolute inset-0 size-full object-cover" />}
                <span className="absolute inset-x-2 bottom-2 max-md:hidden">
                  <EscolherFoto por={mudou(setFoto)} className="min-h-9 w-full border-0 bg-white px-0 text-sm text-tinta">
                    <Icone nome="foto" tamanho={17} />
                    {imagem ? "Trocar foto" : "Escolher"}
                  </EscolherFoto>
                </span>
              </div>
              <div className="grid flex-1 gap-2 md:hidden">
                <EscolherFoto camera por={mudou(setFoto)} className="botao-cheio min-h-12">
                  <Icone nome="camera" />
                  Tirar foto
                </EscolherFoto>
                <EscolherFoto por={mudou(setFoto)} className="botao-linha min-h-12">
                  <Icone nome="foto" tamanho={19} />
                  Da galeria
                </EscolherFoto>
              </div>
            </div>

            <div className="grid min-w-0 flex-1 content-start gap-4.5">
              <div className="grid gap-3.5 md:grid-cols-2">
                <label className="rotulo">
                  Nome da peça
                  <input value={nome} maxLength={80} onChange={(e) => mudou(setNome)(e.target.value)} placeholder="Vestido midi poá" className="campo" />
                </label>
                <label className="rotulo">
                  Categoria
                  <select
                    value={categoria}
                    onChange={(e) => {
                      mudou(setCategoria)(e.target.value);
                      if (gradeDa(e.target.value) !== gradeDa(categoria)) setTamanhos(gradeInicial(e.target.value));
                    }}
                    className="campo"
                  >
                    {CATEGORIAS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 md:grid-cols-3 md:gap-3.5">
                <label className="rotulo">
                  Preço de custo
                  <input inputMode="decimal" value={custo} onChange={(e) => mudou(setCusto)(e.target.value)} placeholder="0,00" className="campo" />
                </label>
                <label className="rotulo">
                  Preço de venda
                  <input inputMode="decimal" value={preco} onChange={(e) => mudou(setPreco)(e.target.value)} placeholder="0,00" className="campo" />
                  <span className="font-normal text-cinza">{lucro}</span>
                </label>
                <label className="rotulo max-md:col-span-2">
                  Estoque mínimo
                  <input inputMode="numeric" maxLength={3} value={minimo} onChange={(e) => mudou(setMinimo)(e.target.value.replace(/\D/g, ""))} className="campo" />
                  <span className="font-normal text-cinza">Avisa quando chegar nele</span>
                </label>
              </div>

              <fieldset>
                <legend className="pb-1.75 text-sm font-semibold">Tamanhos</legend>
                <div className="flex flex-wrap gap-1.5">
                  {gradeDa(categoria).map((t) => {
                    const ligado = tamanhos.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={ligado}
                        onClick={() => mudou(setTamanhos)(ligado ? tamanhos.filter((x) => x !== t) : [...tamanhos, t])}
                        className="chip"
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div role="group" aria-labelledby="rotulo-cores">
                <span id="rotulo-cores" className="mb-1.75 block text-sm font-semibold">Cores</span>
                <div className="flex flex-wrap items-center gap-2">
                  {cores.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Tirar a cor ${c}`}
                      onClick={() => mudou(setCores)(cores.filter((x) => x !== c))}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-areia bg-areia px-3.5 font-semibold hover:border-tinta"
                    >
                      {c}
                      <Icone nome="fechar" tamanho={14} />
                    </button>
                  ))}
                  <input
                    aria-label="Nova cor"
                    placeholder={cores.length ? "Outra cor" : "Azul-marinho"}
                    maxLength={30}
                    value={novaCor}
                    onChange={(e) => mudou(setNovaCor)(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      juntarCor();
                    }}
                    className="campo w-auto min-w-0 flex-[1_1_120px]"
                  />
                  <button type="button" onClick={juntarCor} className="botao botao-linha px-4">
                    Adicionar cor
                  </button>
                </div>
              </div>

              {linhas.length > 0 && (
                <section aria-label="Variantes">
                  <div className="flex items-end justify-between gap-3 border-b border-linha-forte pb-2 text-sm font-semibold">
                    <span>{contar(linhas.length, "variante", "variantes")}</span>
                    <span className="text-cinza">{produto ? "Em estoque" : "Quantas chegaram"}</span>
                  </div>
                  {linhas.map((l) => (
                    <div key={l.chave} className="flex min-h-15 items-center gap-3 border-b border-linha md:min-h-12.5">
                      <b className="flex-1">
                        {l.tamanho} · {l.cor}
                      </b>
                      <span className="flex-1 text-cinza max-md:hidden">{l.existente?.ean ?? "Código criado ao salvar"}</span>
                      {l.existente ? (
                        <b className="pr-4">{l.existente.quantidade}</b>
                      ) : (
                        <Quantidade
                          nome={`${l.tamanho} ${l.cor}`}
                          valor={iniciais[l.chave] ?? ""}
                          por={(v) => mudou(setIniciais)({ ...iniciais, [l.chave]: v })}
                        />
                      )}
                    </div>
                  ))}
                </section>
              )}
              {produto && !produto.fora && (
                <button
                  type="button"
                  disabled={trocando}
                  onClick={() => trocar(produto, true, () => router.push("/produtos", { scroll: false }))}
                  className="botao botao-limpo -ml-5 justify-self-start text-vermelho md:hidden"
                >
                  Tirar de linha
                </button>
              )}
            </div>
          </div>

          <footer className="grid gap-2 border-t border-linha px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:bg-painel md:px-6.5 md:py-3.5">
            {erro && (
              <p role="alert" className="font-bold text-vermelho">
                {erro}
              </p>
            )}
            <div className="flex gap-2">
              {produto && !produto.fora && (
                <button
                  type="button"
                  disabled={trocando}
                  onClick={() => trocar(produto, true, () => router.push("/produtos", { scroll: false }))}
                  className="botao botao-limpo -ml-5 text-vermelho max-md:hidden"
                >
                  Tirar de linha
                </button>
              )}
              <button type="button" onClick={fechar} className="botao botao-limpo ml-auto max-md:hidden">
                Cancelar
              </button>
              <button type="submit" disabled={salvando} className="botao botao-cheio max-md:min-h-13.5 max-md:flex-1">
                {!salvando && <Icone nome="certo" tamanho={18} />}
                {salvando ? "Salvando" : produto ? "Salvar alterações" : "Cadastrar produto"}
              </button>
            </div>
          </footer>
        </form>
      )}
    </dialog>
  );
}

function EscolherFoto({ camera, por, className, children }: {
  camera?: boolean;
  por: (foto: { arquivo: File; url: string }) => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <label className={`botao relative cursor-pointer overflow-hidden focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tinta ${className}`}>
      {children}
      <input
        type="file"
        // Lista curta de propósito: assim o iPhone converte a foto para JPG sozinho.
        accept="image/jpeg,image/png,image/webp"
        capture={camera ? "environment" : undefined}
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          if (arquivo) por({ arquivo, url: URL.createObjectURL(arquivo) });
          e.target.value = "";
        }}
        className="absolute inset-0 cursor-pointer text-[0] opacity-0"
      />
    </label>
  );
}

function Quantidade({ nome, valor, por }: { nome: string; valor: string; por: (valor: string) => void }) {
  const n = Number(valor || 0);
  const lado = "grid h-11 w-11.5 place-items-center rounded-full md:hidden";
  return (
    <span className="flex items-center rounded-full border border-borda bg-white">
      <button type="button" aria-label={`Menos uma ${nome}`} disabled={!n} onClick={() => por(String(n - 1))} className={`${lado} disabled:opacity-40`}>
        <Icone nome="menos" tamanho={17} />
      </button>
      <input
        aria-label={`Quantidade de ${nome}`}
        inputMode="numeric"
        placeholder="0"
        maxLength={3}
        value={valor}
        onChange={(e) => por(e.target.value.replace(/\D/g, ""))}
        className="min-h-9.5 w-9 rounded-full bg-transparent text-center font-bold max-md:text-base md:w-19 md:px-3.5 md:text-right"
      />
      <button type="button" aria-label={`Mais uma ${nome}`} disabled={n >= 999} onClick={() => por(String(n + 1))} className={lado}>
        <Icone nome="mais" tamanho={17} />
      </button>
    </span>
  );
}
