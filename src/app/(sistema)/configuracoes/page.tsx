import type { Metadata } from "next";
import Link from "next/link";
import { banco } from "@/db/conexao";
import { Avatar } from "@/componentes/Avatar";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { quando } from "@/dominio/data";
import { verLoja } from "@/dominio/loja";
import { verAtualizacao } from "@/servidor/atualizacao";
import { temCodigo } from "@/servidor/codigo";
import { DIAS_DO_CONVITE, listarPessoas } from "@/servidor/pessoas";
import { exigirPessoa } from "@/servidor/sessao";
import { Atualizacoes } from "./Atualizacoes";
import { Codigo } from "./Codigo";
import { DadosDaLoja, Interruptor, Minimo } from "./Loja";
import { Pessoas } from "./Pessoas";

export const metadata: Metadata = { title: "Configurações" };

const SECOES: { chave: string; nome: string; curto: string; icone: NomeIcone }[] = [
  { chave: "loja", nome: "Informações da loja", curto: "Loja", icone: "loja" },
  { chave: "pessoas", nome: "Usuários e permissões", curto: "Pessoas", icone: "pessoa" },
  { chave: "estoque", nome: "Estoque", curto: "Estoque", icone: "cubo" },
  { chave: "seguranca", nome: "Segurança", curto: "Segurança", icone: "escudo" },
  { chave: "atualizacoes", nome: "Atualizações", curto: "Atualizações", icone: "atualizar" },
];

export default async function Configuracoes({ searchParams }: PageProps<"/configuracoes">) {
  const pessoa = await exigirPessoa();
  const pedida = (await searchParams).secao;
  const secao = SECOES.find((s) => s.chave === pedida)?.chave ?? "loja";
  const loja = verLoja(banco());

  return (
    <main className="mx-auto flex w-full max-w-310 flex-col gap-5 px-4 pt-4 pb-6 md:gap-7 md:px-8 md:pt-7.5 md:pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="titulo text-[27px] md:text-[30px]">Configurações</h1>
          <p className="mt-1.5 text-cinza">Dados da loja, equipe e regras do sistema.</p>
        </div>
        <Avatar nome={pessoa.nome} />
      </div>
      <div className="grid items-start gap-x-11 gap-y-6 lg:grid-cols-[236px_minmax(0,780px)]">
        <nav aria-label="Seções" className="flex lg:gap-1 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-2 max-lg:[scrollbar-width:none] lg:grid">
          {SECOES.map((s) => (
            <Link
              key={s.chave}
              href={`/configuracoes?secao=${s.chave}`}
              scroll={false}
              aria-current={s.chave === secao ? "true" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-full px-3.5 whitespace-nowrap lg:px-4 ${s.chave === secao ? "bg-areia font-bold" : "font-semibold hover:bg-painel"}`}
            >
              <span className="max-lg:hidden">
                <Icone nome={s.icone} tamanho={19} />
              </span>
              <span className="max-lg:hidden">{s.nome}</span>
              <span className="lg:hidden">{s.curto}</span>
            </Link>
          ))}
        </nav>

        {secao === "loja" && <DadosDaLoja loja={loja} />}

        {secao === "pessoas" && (
          <section className="grid gap-2">
            <h2 className="text-[17px] font-bold">Usuários e permissões</h2>
            <p className="mb-1.5 text-cinza">Cada pessoa entra com o próprio acesso e vê tudo, com custo e lucro. O nome dela fica em toda venda e movimentação.</p>
            <Pessoas
              eu={pessoa.id}
              dias={DIAS_DO_CONVITE}
              pessoas={listarPessoas(banco()).map(({ vistoEm, ...p }) => ({ ...p, visto: p.id === pessoa.id ? "Neste aparelho agora" : p.semAcesso ? "Falta criar a senha e o PIN" : vistoEm ? `Última entrada ${quando(vistoEm)}` : "Ainda não entrou" }))}
            />
          </section>
        )}

        {secao === "estoque" && (
          <section>
            <h2 className="mb-2 text-[17px] font-bold">Estoque</h2>
            <div className="border-t border-linha">
              <Interruptor campo="avisarMinimo" ligado={loja.avisarMinimo} titulo="Avisar quando chegar no mínimo" texto="Mostra a peça em Alertas de mínimo, no menu e na Visão geral." />
              <Interruptor campo="etiquetas" ligado={loja.etiquetas} titulo="Imprimir etiquetas na entrada" texto="Já deixa marcado para imprimir uma etiqueta por peça que chegar." />
            </div>
            <Minimo atual={loja.minimo} />
          </section>
        )}

        {secao === "atualizacoes" && <Atualizacoes dados={verAtualizacao()} />}

        {secao === "seguranca" && (
          <section>
            <h2 className="mb-2 text-[17px] font-bold">Segurança</h2>
            <div className="border-t border-linha">
              <Codigo ligado={temCodigo(banco(), pessoa.id)} eu={pessoa.id} />
              <Interruptor campo="bloquear" ligado={loja.bloquear} titulo="Bloquear a tela parada" texto="Depois de 10 minutos sem uso, volta com o PIN. A venda pela metade continua lá." />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
