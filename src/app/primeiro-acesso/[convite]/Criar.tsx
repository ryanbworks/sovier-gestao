"use client";

import { useState } from "react";
import { useEnviar } from "@/componentes/enviar";
import { criarMeuAcesso } from "../acoes";

export function Criar({ convite, nome, email }: { convite: string; nome: string; email: string }) {
  const { erro, setErro, enviando, enviar } = useEnviar();
  const [senha, setSenha] = useState("");
  const [pin, setPin] = useState("");
  const [ver, setVer] = useState(false);
  const [entrando, setEntrando] = useState(false);

  function criar() {
    if (enviando || entrando) return;
    if (senha.length < 10) return setErro("A senha precisa de 10 letras ou mais.");
    if (pin.length < 4) return setErro("O PIN tem 4 números.");
    enviar(
      () => criarMeuAcesso({ convite, senha, pin }),
      async (r) => {
        setEntrando(true);
        // Já entra com a senha nova, e este aparelho passa a aceitar o PIN. Se algo falhar, ela entra pela tela normal.
        const entrou = await fetch("/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: r.email, password: senha }),
        }).then(
          (x) => x.ok,
          () => false,
        );
        window.location.replace(entrou ? "/" : "/entrar");
      },
    );
  }

  const tipo = ver ? "text" : "password";
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        criar();
      }}
      className="flex flex-col gap-5"
    >
      <div className="grid gap-1.5">
        <h1 className="titulo text-[28px] lg:text-[32px]">Oi, {nome}</h1>
        <p className="text-cinza">Crie a sua senha e o seu PIN. Só você fica sabendo.</p>
      </div>
      <label className="rotulo">
        Seu e-mail de entrada
        <input type="email" name="email" autoComplete="username" readOnly value={email} className="campo min-h-12.5 bg-painel" />
      </label>
      <label className="rotulo">
        Crie uma senha
        <input type={tipo} name="senha" autoComplete="new-password" maxLength={128} value={senha} onChange={(e) => setSenha(e.target.value)} className="campo min-h-12.5" />
        <span className="font-normal text-cinza">10 letras ou mais. Você usa quando entrar em um aparelho novo.</span>
      </label>
      <label className="rotulo">
        Crie um PIN de 4 números
        <input type={tipo} inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="campo min-h-12.5" />
        <span className="font-normal text-cinza">É o que você digita no dia a dia. Evite 1234 e números repetidos.</span>
      </label>
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} className="size-5 accent-tinta" />
        Mostrar a senha e o PIN
      </label>
      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <button type="submit" disabled={enviando || entrando} className="botao botao-cheio min-h-13.5 text-base">
        {enviando || entrando ? "Criando" : "Criar e entrar"}
      </button>
    </form>
  );
}
