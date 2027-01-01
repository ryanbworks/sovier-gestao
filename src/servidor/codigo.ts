import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { APIError } from "better-auth/api";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import type { Banco } from "@/db/conexao";
import { codigos } from "@/db/schema";

/** Códigos de 6 números que mudam a cada 30 segundos (RFC 6238), como nos aplicativos do Google e da Microsoft. */
const PASSO = 30;
const TENTATIVAS = 5;
const ESPERA = 15 * 60 * 1000;
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function gerarCodigo(segredo: Buffer, passo: number) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(passo));
  const resumo = createHmac("sha1", segredo).update(contador).digest();
  const inicio = resumo[resumo.length - 1] & 15;
  return String((resumo.readUInt32BE(inicio) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export function emTexto(segredo: Buffer) {
  let bits = 0;
  let valor = 0;
  let texto = "";
  for (const byte of segredo) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      texto += LETRAS[(valor >>> bits) & 31];
    }
    valor &= (1 << bits) - 1;
  }
  return texto;
}

export const passoDe = (agora: Date) => Math.floor(agora.getTime() / 1000 / PASSO);

/** Prepara o aplicativo de códigos. Só passa a valer depois do primeiro código certo. */
export async function prepararCodigo(banco: Banco, pessoa: { id: string; nome: string }, chave: string) {
  if (temCodigo(banco, pessoa.id)) return null;
  const segredo = randomBytes(20);
  const novo = { segredo: await symmetricEncrypt({ key: chave, data: segredo.toString("hex") }), ligadoEm: null, ultimoUsado: 0, erros: 0, esperarAte: null };
  banco.insert(codigos).values({ pessoaId: pessoa.id, ...novo }).onConflictDoUpdate({ target: codigos.pessoaId, set: novo }).run();
  const texto = emTexto(segredo);
  return { texto, endereco: `otpauth://totp/Sovier:${encodeURIComponent(pessoa.nome)}?secret=${texto}&issuer=Sovier` };
}

export const temCodigo = (banco: Banco, pessoaId: string) =>
  !!banco.select().from(codigos).where(eq(codigos.pessoaId, pessoaId)).get()?.ligadoEm;

export const desligarCodigo = (banco: Banco, pessoaId: string) => banco.delete(codigos).where(eq(codigos.pessoaId, pessoaId)).run();

/** Aceita o código atual, o anterior e o próximo, porque o relógio do celular pode estar um pouco fora. */
export async function conferirCodigo(banco: Banco, pessoaId: string, codigo: string, chave: string, agora = new Date()) {
  const linha = banco.select().from(codigos).where(eq(codigos.pessoaId, pessoaId)).get();
  if (!linha) return "errado";
  const segredo = Buffer.from(await symmetricDecrypt({ key: chave, data: linha.segredo }), "hex");
  // Daqui para baixo não espera nada: duas tentativas juntas não passam do limite nem usam o mesmo código.
  const atual = banco.select().from(codigos).where(eq(codigos.pessoaId, pessoaId)).get()!;
  if (atual.esperarAte && atual.esperarAte > agora) return "espere";
  const certo = [-1, 0, 1]
    .map((d) => passoDe(agora) + d)
    .find((passo) => passo > atual.ultimoUsado && /^\d{6}$/.test(codigo) && timingSafeEqual(Buffer.from(gerarCodigo(segredo, passo)), Buffer.from(codigo)));
  if (certo === undefined) {
    const cheio = atual.erros + 1 >= TENTATIVAS;
    banco
      .update(codigos)
      .set(cheio ? { erros: 0, esperarAte: new Date(agora.getTime() + ESPERA) } : { erros: atual.erros + 1 })
      .where(eq(codigos.pessoaId, pessoaId))
      .run();
    return cheio ? "espere" : "errado";
  }
  banco.update(codigos).set({ ultimoUsado: certo, erros: 0, esperarAte: null, ligadoEm: atual.ligadoEm ?? agora }).where(eq(codigos.pessoaId, pessoaId)).run();
  return "certo";
}

export const RECADO_DO_CODIGO = {
  errado: "Código errado ou vencido. Digite o que está aparecendo agora.",
  espere: "Muitos códigos errados. Espere 15 minutos e tente de novo.",
};

/** Senha certa em aparelho novo não basta para quem ligou o código. */
export async function exigirCodigo(banco: Banco, pessoaId: string, codigo: string | null | undefined, chave: string) {
  if (!temCodigo(banco, pessoaId)) return;
  if (!codigo) throw new APIError("UNAUTHORIZED", { code: "PEDE_CODIGO", message: "Digite o código do aplicativo." });
  const r = await conferirCodigo(banco, pessoaId, codigo, chave);
  if (r !== "certo") throw new APIError("UNAUTHORIZED", { code: "CODIGO_ERRADO", message: RECADO_DO_CODIGO[r] });
}
