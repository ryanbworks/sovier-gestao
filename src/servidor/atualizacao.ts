import "server-only";
import fs from "node:fs";
import path from "node:path";
import { pastaDeDados } from "@/db/conexao";

const SITUACOES = ["em-dia", "procurando", "baixando", "pronta", "trocando", "falhou", "recusada", "sem-resposta"] as const;
export type Situacao = (typeof SITUACOES)[number];
type Versao = { versao: string; novidades: string[] };

/** Quem escreve aqui é o sovier-atualizar (infra/servidor), que roda fora do sistema. O sistema só lê. */
const pasta = () => path.resolve(/* turbopackIgnore: true */ process.env.ATUALIZACAO_DIR ?? "/var/lib/sovier-atualizacao");
const pedido = () => path.join(/* turbopackIgnore: true */ pastaDeDados(), "atualizar-agora");

function ler(arquivo: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ arquivo, "utf8"));
  } catch {
    return null;
  }
}

function lerVersao(arquivo: string): Versao | null {
  const v = ler(arquivo);
  if (typeof v?.versao !== "string") return null;
  return { versao: v.versao, novidades: Array.isArray(v.novidades) ? v.novidades.map(String) : [] };
}

export function verAtualizacao() {
  // Versão publicada direto do PC não traz o versao.json.
  const atual = lerVersao(path.resolve(/* turbopackIgnore: true */ "versao.json")) ?? { versao: String(ler(path.resolve(/* turbopackIgnore: true */ "package.json"))?.version ?? ""), novidades: [] };
  const estado = ler(path.join(/* turbopackIgnore: true */ pasta(), "estado.json"));
  const lida = SITUACOES.find((s) => s === estado?.situacao);
  if (!estado || !lida) return { atual, situacao: null };
  const proxima = lerVersao(path.join(/* turbopackIgnore: true */ pasta(), "proxima.json"));
  const versao = String(estado.versao ?? "");
  return {
    atual,
    situacao: fs.existsSync(/* turbopackIgnore: true */ pedido()) ? ("procurando" as const) : lida,
    versao,
    novidades: proxima?.versao === versao ? proxima.novidades : [],
    em: new Date(Number(estado.em) * 1000),
  };
}

/** Deixa um recado para o sovier-atualizar. O sistema não tem poder de trocar a si mesmo. */
export function pedirAtualizacao() {
  fs.writeFileSync(/* turbopackIgnore: true */ pedido(), "");
}

let marcado = 0;
/** A atualização espera 15 minutos sem ninguém usar. Este arquivo diz quando foi a última vez. */
export function marcarUso(agora = Date.now()) {
  if (agora - marcado < 60_000) return;
  marcado = agora;
  // Não poder marcar não é motivo para a tela não abrir.
  fs.writeFile(/* turbopackIgnore: true */ path.join(pastaDeDados(), "em-uso"), "", (erro) => erro && console.error(erro));
}
