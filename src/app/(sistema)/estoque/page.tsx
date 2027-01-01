import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Avatar } from "@/componentes/Avatar";
import { Busca } from "@/componentes/Busca";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { corDaQuantidade, Foto } from "@/componentes/Peca";
import { Selo } from "@/componentes/Selo";
import { diaEHora } from "@/dominio/data";
import { reais } from "@/dominio/dinheiro";
import { acharVariantes, historico, type LinhaDoHistorico } from "@/dominio/estoque";
import { verLoja } from "@/dominio/loja";
import { TIPOS, type Tipo } from "@/dominio/motivos";
import { listarProdutos } from "@/dominio/produtos";
import { combina, contar } from "@/dominio/texto";
import { exigirPessoa } from "@/servidor/sessao";
import { EscolhaDaPeca, Registrar, Repor } from "./Registrar";

export const metadata: Metadata = { title: "Estoque" };

const PASSO = 50;
const um = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor) ?? "";

export default async function Estoque({ searchParams }: PageProps<"/estoque">) {
  const pessoa = await exigirPessoa();
  const p = await searchParams;
  const loja = verLoja(banco());
  const aba = ["variantes", loja.avisarMinimo && "alertas"].includes(um(p.aba)) ? um(p.aba) : "historico";
  const tipo = TIPOS.find((t) => t.tipo === um(p.tipo))?.tipo;
  const busca = um(p.q).trim();
  const ver = Math.min(Math.max(Number(um(p.ver)) || PASSO, PASSO), 2000);

  const produtos = listarProdutos(banco()).filter((x) => !x.fora);
  const variantes = produtos.flatMap((x) => x.variantes.map((v) => ({ ...v, peca: x })));
  const alertas = variantes.filter((v) => v.quantidade <= v.peca.minimo);
  const pecas = variantes.reduce((n, v) => n + v.quantidade, 0);
  const custo = variantes.reduce((n, v) => n + v.quantidade * v.peca.custo, 0);

  const endereco = (mudanca: Record<string, string | undefined>) => {
    const partes = { aba: aba === "historico" ? undefined : aba, tipo, q: busca, ...mudanca };
    const texto = new URLSearchParams(Object.entries(partes).filter((x): x is [string, string] => !!x[1])).toString();
    return texto ? `/estoque?${texto}` : "/estoque";
  };
  const abrirAba = (chave: string, nome: string, icone: NomeIcone, n = 0) => (
    <Link
      href={endereco({ aba: chave === "historico" ? undefined : chave, tipo: undefined, q: undefined })}
      scroll={false}
      aria-current={aba === chave ? "true" : undefined}
      className={`-mb-px flex min-h-11.5 items-center gap-2.25 border-b-2 px-3 font-bold whitespace-nowrap ${aba === chave ? "border-tinta" : "border-transparent text-cinza hover:text-tinta"}`}
    >
      <span className="max-md:hidden">
        <Icone nome={icone} tamanho={18} />
      </span>
      {nome}
      {n > 0 && <Selo n={n} rotulo={n === 1 ? "variante" : "variantes"} />}
    </Link>
  );

  let conteudo;
  if (aba === "historico") {
    const { linhas, total } = historico(banco(), {
      tipo,
      varianteIds: busca ? acharVariantes(banco(), busca) : undefined,
      limite: ver,
    });
    conteudo = (
      <>
        {linhas.length ? <Historico linhas={linhas} /> : <Vazio filtrando={!!busca || !!tipo} texto="As entradas e saídas aparecem aqui." />}
        {total > linhas.length && (
          <div className="flex flex-wrap items-center justify-center gap-4 py-4 text-cinza">
            {linhas.length} de {total}
            <Link href={endereco({ ver: String(ver + PASSO) })} scroll={false} className="botao botao-linha text-tinta">
              Ver mais
            </Link>
          </div>
        )}
      </>
    );
  } else {
    const lista = (aba === "alertas" ? alertas.toSorted((a, b) => a.quantidade - b.quantidade) : variantes).filter((v) =>
      combina([v.peca.nome, v.cor, v.sku, v.ean], busca),
    );
    conteudo = lista.length ? (
      <Variantes linhas={lista} />
    ) : (
      <Vazio filtrando={!!busca} texto="Nenhum tamanho chegou no estoque mínimo." />
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-310 flex-col md:gap-6 md:px-8 md:pt-7.5 md:pb-12">
      <div className="flex items-center justify-between max-md:px-4 max-md:pt-4">
        <div>
          <h1 className="titulo text-[27px] md:text-[30px]">Estoque</h1>
          <p className="mt-1.5 text-cinza max-md:hidden">
            {contar(pecas, "peça", "peças")} em {contar(variantes.length, "variante", "variantes")} · {reais(custo)} a preço de custo
          </p>
        </div>
        <Avatar nome={pessoa.nome} />
      </div>

      {produtos.length ? (
        <EscolhaDaPeca inicial={Number(um(p.peca)) || produtos[0].id}>
          <Registrar
            imprimir={loja.etiquetas}
            pecas={produtos
              .map((x) => ({
                id: x.id,
                nome: x.nome,
                foto: x.foto,
                cores: x.cores,
                variantes: x.variantes.map((v) => ({ id: v.id, cor: v.cor, tamanho: v.tamanho, quantidade: v.quantidade })),
              }))
              .toSorted((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))}
          />
          <section aria-label="Listas do estoque" className="grid grid-cols-[minmax(0,1fr)] gap-3 max-md:px-4 max-md:pt-6">
            <nav aria-label="Listas" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-linha-forte">
              {abrirAba("historico", "Histórico", "relogio")}
              {abrirAba("variantes", "Por variante", "lista")}
              {loja.avisarMinimo && abrirAba("alertas", "Alertas de mínimo", "sino", alertas.length)}
            </nav>
            <div className="flex flex-wrap items-center gap-2">
              {aba === "historico" && (
                <div role="group" aria-label="Filtrar por tipo" className="flex flex-wrap gap-1.5">
                  {[{ tipo: undefined, nome: "Todos" }, ...TIPOS].map((t) => (
                    <Link key={t.nome} href={endereco({ tipo: t.tipo })} scroll={false} aria-current={t.tipo === tipo ? "true" : undefined} className="chip">
                      {t.nome}
                    </Link>
                  ))}
                </div>
              )}
              <Busca key={aba} />
            </div>
            {conteudo}
          </section>
        </EscolhaDaPeca>
      ) : (
        <div className="grid justify-items-center gap-3 px-5 py-14 text-center">
          <h2 className="text-[17px] font-bold">Nenhuma peça para movimentar</h2>
          <p className="text-cinza">Cadastre a primeira peça. A quantidade que chegou já entra no estoque.</p>
          <Link href="/produtos?novo=1" className="botao botao-cheio">
            Cadastrar peça
          </Link>
        </div>
      )}
    </main>
  );
}

function Vazio({ filtrando, texto }: { filtrando: boolean; texto: string }) {
  return (
    <div className="grid gap-1.5 px-5 py-12 text-center">
      <h3 className="text-[17px] font-bold">{filtrando ? "Nada encontrado" : "Tudo certo por aqui"}</h3>
      <p className="text-cinza">{filtrando ? "Confira o nome da peça ou troque o filtro." : texto}</p>
    </div>
  );
}

const TH = "border-b border-linha-forte px-3 py-2.5 text-left text-sm font-semibold whitespace-nowrap text-cinza first:pl-0";
const TD = "border-b border-linha px-3 py-2.25 first:pl-0";
const VISUAL: Record<Tipo, { icone: NomeIcone; cor: string; fundo: string }> = {
  entrada: { icone: "entra", cor: "text-verde", fundo: "bg-[#dff0e5]" },
  saida: { icone: "sai", cor: "text-[#45433d]", fundo: "bg-menu" },
  ajuste: { icone: "ajuste", cor: "text-ambar", fundo: "bg-ambar-fundo" },
};
const comSinal = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

function Historico({ linhas }: { linhas: LinhaDoHistorico[] }) {
  return (
    <>
      <ul className="md:hidden">
        {linhas.map((m) => {
          const { dia, hora } = diaEHora(m.criadoEm);
          return (
            <li key={m.id} className="flex items-center gap-3 border-b border-linha py-2.5">
              <Foto id={m.foto} tamanho="p" className="h-13 w-10.5" />
              <span className="min-w-0 flex-1">
                <b>{m.nome}</b> <span className="text-cinza">{m.tamanho} · {m.cor}</span>
                <span className="block text-sm text-cinza">
                  {m.motivo}. {m.pessoa}, {dia} às {hora}
                </span>
              </span>
              <b className={`text-[17px] ${VISUAL[m.tipo].cor}`}>{comSinal(m.quantidade)}</b>
            </li>
          );
        })}
      </ul>
      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full min-w-215 border-separate border-spacing-0">
          <thead>
            <tr>
              <th scope="col" className={TH}>Data</th>
              <th scope="col" className={TH}>Tipo</th>
              <th scope="col" className={TH}>Peça</th>
              <th scope="col" className={`${TH} text-right`}>Qtd.</th>
              <th scope="col" className={`${TH} text-right`}>Saldo</th>
              <th scope="col" className={TH}>Motivo</th>
              <th scope="col" className={TH}>Responsável</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((m) => {
              const { dia, hora } = diaEHora(m.criadoEm);
              const { icone, cor, fundo } = VISUAL[m.tipo];
              return (
                <tr key={m.id} className="hover:bg-painel">
                  <td className={`${TD} whitespace-nowrap`}>
                    {dia} <span className="text-cinza">{hora}</span>
                  </td>
                  <td className={TD}>
                    <span className={`flex items-center gap-2.5 font-bold ${cor}`}>
                      <span className={`grid size-7 flex-none place-items-center rounded-full ${fundo}`}>
                        <Icone nome={icone} tamanho={15} />
                      </span>
                      {TIPOS.find((t) => t.tipo === m.tipo)!.nome}
                    </span>
                  </td>
                  <td className={TD}>
                    <span className="flex items-center gap-3">
                      <Foto id={m.foto} tamanho="p" className="h-9 w-7" />
                      <span>
                        <b>{m.nome}</b> <span className="text-cinza">{m.tamanho} · {m.cor}</span>
                      </span>
                    </span>
                  </td>
                  <td className={`${TD} text-right font-bold`}>{comSinal(m.quantidade)}</td>
                  <td className={`${TD} text-right text-cinza`}>{m.saldo}</td>
                  <td className={`${TD} text-cinza`}>{m.motivo}</td>
                  <td className={TD}>{m.pessoa}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

type LinhaDeVariante = {
  id: number;
  cor: string;
  tamanho: string;
  quantidade: number;
  peca: { id: number; nome: string; foto: string | null; minimo: number };
};

function Variantes({ linhas }: { linhas: LinhaDeVariante[] }) {
  return (
    <table className="relative w-full border-separate border-spacing-0">
      <thead className="max-md:sr-only">
        <tr>
          <th scope="col" className={TH}>Peça</th>
          <th scope="col" className={TH}>Variante</th>
          <th scope="col" className={`${TH} text-right`}>Disponível</th>
          <th scope="col" className={TH}>Situação</th>
          <th scope="col" className={TH}>
            <span className="sr-only">Ação</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((v) => {
          const [texto, ponto, cor] =
            v.quantidade === 0
              ? ["Esgotado", "bg-vermelho-ponto", "text-vermelho"]
              : v.quantidade <= v.peca.minimo
                ? ["Estoque baixo", "bg-ambar-ponto", "text-ambar"]
                : ["Em estoque", "bg-verde-ponto", "text-[#45433d]"];
          return (
            <tr key={v.id} className="hover:bg-painel">
              <td className={TD}>
                <span className="flex items-center gap-3">
                  <Foto id={v.peca.foto} tamanho="p" className="h-13 w-10.5 md:h-9 md:w-7" />
                  <span>
                    <b>{v.peca.nome}</b>
                    <span className="block text-sm text-cinza md:hidden">
                      {v.tamanho} · {v.cor}
                    </span>
                  </span>
                </span>
              </td>
              <td className={`${TD} text-cinza max-md:hidden`}>
                {v.tamanho} · {v.cor}
              </td>
              <td className={`${TD} text-right font-bold max-md:text-[17px] ${corDaQuantidade(v.quantidade, v.peca.minimo)} md:text-tinta`}>{v.quantidade}</td>
              <td className={`${TD} max-md:hidden`}>
                <span className={`flex items-center gap-2 font-semibold ${cor}`}>
                  <span aria-hidden="true" className={`size-1.75 flex-none rounded-full ${ponto}`} />
                  {texto}
                </span>
              </td>
              <td className={`${TD} pr-0 text-right`}>
                <Repor peca={v.peca.id} variante={v.id} nome={`${v.peca.nome} ${v.tamanho} ${v.cor}`} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
