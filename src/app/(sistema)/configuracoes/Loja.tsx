"use client";

import { useState } from "react";
import { useAviso } from "@/componentes/Avisos";
import { Chave } from "@/componentes/Chave";
import { useEnviar } from "@/componentes/enviar";
import { Logo } from "@/componentes/Logo";
import type { Loja } from "@/dominio/loja";
import { salvarConfiguracao } from "./acoes";

type Campo = "nome" | "cnpj" | "whatsapp" | "endereco" | "cidade" | "instagram";
const CAMPOS: { campo: Campo; nome: string; dica?: string; tipo?: "numeric" | "tel"; largo?: boolean }[] = [
  { campo: "nome", nome: "Nome da loja" },
  { campo: "cnpj", nome: "CNPJ", dica: "00.000.000/0000-00", tipo: "numeric" },
  { campo: "whatsapp", nome: "WhatsApp", dica: "(81) 00000-0000", tipo: "tel" },
  { campo: "endereco", nome: "Endereço", largo: true },
  { campo: "cidade", nome: "Cidade" },
  { campo: "instagram", nome: "Instagram" },
];

export function DadosDaLoja({ loja }: { loja: Loja }) {
  const avisar = useAviso();
  const { erro, enviando, enviar } = useEnviar();
  const [dados, setDados] = useState<Record<Campo, string>>(() => ({
    nome: loja.nome, cnpj: loja.cnpj, whatsapp: loja.whatsapp, endereco: loja.endereco, cidade: loja.cidade, instagram: loja.instagram,
  }));
  return (
    <form
      aria-label="Informações da loja"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        enviar(() => salvarConfiguracao(dados), () => avisar({ texto: "Dados da loja salvos" }));
      }}
      className="grid gap-5"
    >
      <div>
        <h2 className="text-[17px] font-bold">Informações da loja</h2>
        <p className="mt-0.75 text-cinza">Aparecem no comprovante de venda.</p>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <div className="grid h-19.5 w-43 place-items-center bg-menu">
          <Logo largura={116} />
        </div>
        <div>
          <b>Logotipo</b>
          <p className="mt-0.5 max-w-[42ch] text-cinza">Aparece no menu, no celular e no comprovante de venda.</p>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {CAMPOS.map((c) => (
          <label key={c.campo} className={`rotulo ${c.largo ? "md:col-span-2" : ""}`}>
            {c.nome}
            <input value={dados[c.campo]} maxLength={120} inputMode={c.tipo} autoComplete="off" placeholder={c.dica} onChange={(e) => setDados({ ...dados, [c.campo]: e.target.value })} className="campo" />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3.5">
        {erro && (
          <p role="alert" className="font-bold text-vermelho">
            {erro}
          </p>
        )}
        <button type="submit" disabled={enviando} className="botao botao-cheio max-md:min-h-13 max-md:w-full">
          {enviando ? "Salvando" : "Salvar alterações"}
        </button>
      </div>
    </form>
  );
}

export function Interruptor({ campo, ligado, titulo, texto }: { campo: "avisarMinimo" | "etiquetas" | "bloquear"; ligado: boolean; titulo: string; texto: string }) {
  const { erro, enviando, enviar } = useEnviar();
  return (
    <div className="flex items-center justify-between gap-5 border-b border-linha py-3.75">
      <div>
        <b className="block">{titulo}</b>
        <span className="text-cinza">{texto}</span>
        {erro && (
          <p role="alert" className="font-bold text-vermelho">
            {erro}
          </p>
        )}
      </div>
      <Chave ligada={ligado} nome={titulo} parada={enviando} mudar={() => enviar(() => salvarConfiguracao({ [campo]: !ligado }))} />
    </div>
  );
}

export function Minimo({ atual }: { atual: number }) {
  const avisar = useAviso();
  const { erro, setErro, enviando, enviar } = useEnviar();
  const [valor, setValor] = useState(String(atual));
  return (
    <form
      aria-label="Estoque mínimo padrão"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!valor) return setErro("Digite o estoque mínimo.");
        enviar(() => salvarConfiguracao({ minimo: Number(valor) }), () => avisar({ texto: "Estoque mínimo salvo" }));
      }}
      className="mt-4.5 grid justify-items-start gap-2"
    >
      <label className="rotulo">
        Estoque mínimo padrão
        <span className="flex gap-2">
          <input inputMode="numeric" maxLength={3} autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ""))} className="campo w-28" />
          <button type="submit" disabled={enviando || valor === String(atual)} className="botao botao-linha disabled:opacity-45">
            Salvar
          </button>
        </span>
      </label>
      <p className="text-sm text-cinza">Já vem preenchido nas peças novas e vale para cada tamanho e cor. As que já existem não mudam.</p>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
    </form>
  );
}
