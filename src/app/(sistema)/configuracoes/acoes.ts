"use server";

import { cookies } from "next/headers";
import * as z from "zod";
import { banco } from "@/db/conexao";
import { ErroDaLoja } from "@/dominio/erro";
import { salvarLoja } from "@/dominio/loja";
import { tentar } from "@/servidor/acao";
import { pedirAtualizacao } from "@/servidor/atualizacao";
import { conferirCodigo, desligarCodigo, prepararCodigo, RECADO_DO_CODIGO, temCodigo } from "@/servidor/codigo";
import { cadastrarPessoa, mudarAcesso, resetarAcesso, trocarAcesso } from "@/servidor/pessoas";
import { acharAparelho, conferirPin, COOKIE_DO_APARELHO } from "@/servidor/pin";

const Texto = z.string().max(200);
const Loja = z
  .object({ nome: Texto, cnpj: Texto, whatsapp: Texto, endereco: Texto, cidade: Texto, instagram: Texto, minimo: z.number(), avisarMinimo: z.boolean(), etiquetas: z.boolean(), bloquear: z.boolean() })
  .partial();
const Pin = z.string().max(10);
const Id = z.string().max(64);

const chave = () => process.env.BETTER_AUTH_SECRET!;

/** Mexer no acesso das pessoas pede o PIN de quem está mexendo. Tela esquecida aberta não basta. */
async function confirmar(pessoaId: string, pin: string) {
  const aparelho = acharAparelho(banco(), (await cookies()).get(COOKIE_DO_APARELHO)?.value);
  if (!aparelho) throw new ErroDaLoja("Saia e entre de novo com e-mail e senha.");
  if (!/^\d{4}$/.test(pin)) throw new ErroDaLoja("Digite o seu PIN para confirmar.");
  const problema = await conferirPin(banco(), aparelho.id, pessoaId, pin, chave());
  if (problema) throw new ErroDaLoja(problema.code === "PIN_BLOQUEADO" ? "Seu PIN foi bloqueado neste aparelho. Saia e entre com e-mail e senha." : `Confira o campo Seu PIN. ${problema.message}`);
}

export async function salvarConfiguracao(mudanca: z.infer<typeof Loja>) {
  return tentar((quem) => {
    salvarLoja(banco(), Loja.parse(mudanca), quem.id);
    return {};
  });
}

/** Qualquer pessoa pode pedir: só entra versão assinada por quem cuida do sistema. */
export async function atualizarAgora() {
  return tentar(() => {
    pedirAtualizacao();
    return {};
  });
}

const Nova = z.object({ nome: Texto, email: Texto, meuPin: Pin });
export async function novaPessoa(dados: z.infer<typeof Nova>) {
  return tentar(async (quem) => {
    const { meuPin, ...pessoa } = Nova.parse(dados);
    await confirmar(quem.id, meuPin);
    return { link: cadastrarPessoa(banco(), pessoa, quem.id) };
  });
}

export async function novoLink(pessoaId: string, meuPin: string) {
  return tentar(async (quem) => {
    await confirmar(quem.id, Pin.parse(meuPin));
    return { link: resetarAcesso(banco(), Id.parse(pessoaId), quem.id) };
  });
}

const Acesso = z.object({ senha: Texto, pin: Pin, meuPin: Pin });
export async function mudarSenhaOuPin(dados: z.infer<typeof Acesso>) {
  return tentar(async (quem) => {
    const { meuPin, ...d } = Acesso.parse(dados);
    await confirmar(quem.id, meuPin);
    await trocarAcesso(banco(), quem.id, d, chave());
    return {};
  });
}

const Situacao = z.object({ pessoaId: Id, ativo: z.boolean(), meuPin: Pin });
export async function ligarOuDesligar(dados: z.infer<typeof Situacao>) {
  return tentar(async (quem) => {
    const d = Situacao.parse(dados);
    await confirmar(quem.id, d.meuPin);
    mudarAcesso(banco(), d.pessoaId, d.ativo, quem.id);
    return {};
  });
}

export async function comecarCodigo() {
  return tentar(
    async (quem) => {
      const novo = await prepararCodigo(banco(), quem, chave());
      if (!novo) throw new ErroDaLoja("O código já está ligado.");
      return novo;
    },
    { atualizar: false },
  );
}

export async function ligarCodigo(codigo: string) {
  return tentar(async (quem) => {
    if (temCodigo(banco(), quem.id)) return {};
    const r = await conferirCodigo(banco(), quem.id, Pin.parse(codigo), chave());
    if (r !== "certo") throw new ErroDaLoja(RECADO_DO_CODIGO[r]);
    return {};
  });
}

/** Também serve para a outra pessoa, quando ela perde o celular. */
export async function desligarCodigoDe(pessoaId: string, meuPin: string) {
  return tentar(async (quem) => {
    await confirmar(quem.id, Pin.parse(meuPin));
    desligarCodigo(banco(), Id.parse(pessoaId));
    return {};
  });
}
