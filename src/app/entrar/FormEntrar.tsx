"use client";

import { useRef, useState, type FormEvent } from "react";

type Pessoa = { id: string; nome: string; ultima: boolean };
type Modo = "pin" | "email";

const RECADOS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha errados. Confira e tente de novo.",
  INVALID_EMAIL: "Digite um e-mail completo.",
};

export function FormEntrar({ pessoas }: { pessoas: Pessoa[] }) {
  const [modo, setModo] = useState<Modo>(pessoas.length ? "pin" : "email");
  const [quem, setQuem] = useState((pessoas.find((p) => p.ultima) ?? pessoas[0])?.id);
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ajuda, setAjuda] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const campoPin = useRef<HTMLInputElement>(null);
  const pessoa = pessoas.find((p) => p.id === quem);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    if (entrando) return;
    if (modo === "pin" && pin.length < 4) return setErro("Digite os 4 números do PIN.");
    if (modo === "email" && !/^\S+@\S+\.\S+$/.test(email.trim())) return setErro("Digite um e-mail completo.");
    if (modo === "email" && !senha) return setErro("Digite a senha.");

    setEntrando(true);
    setErro("");
    try {
      const resposta = await fetch(`/api/auth/sign-in/${modo}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(modo === "pin" ? { pessoaId: quem, pin } : { email: email.trim(), password: senha }),
      });
      // Recarrega tudo: nada da pessoa anterior continua na tela.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a recarga completa é de propósito
      if (resposta.ok) return window.location.assign("/produtos");
      const corpo = await resposta.json().catch(() => null);
      setErro(
        resposta.status === 429
          ? "Muitas tentativas. Espere um minuto e tente de novo."
          : modo === "pin" && corpo?.code !== "VALIDATION_ERROR" && corpo?.message
            ? corpo.message
            : (RECADOS[corpo?.code] ?? "Não deu para entrar agora. Tente de novo."),
      );
      if (corpo?.code === "PIN_BLOQUEADO" || corpo?.code === "APARELHO_NOVO") setModo("email");
    } catch {
      setErro("Sem conexão com o sistema. Confira a internet e tente de novo.");
    }
    setEntrando(false);
    setPin("");
    campoPin.current?.focus();
  }

  function trocar() {
    setModo(modo === "pin" ? "email" : "pin");
    setErro("");
    setAjuda(false);
    setPin("");
    setSenha("");
  }

  return (
    <form onSubmit={entrar} noValidate className="flex flex-col gap-5">
      <div className="grid gap-1.5">
        <h1 className="titulo text-[28px] lg:text-[32px]">
          {modo === "pin" ? "Quem está entrando?" : "Entrar com e-mail"}
        </h1>
        <p className="text-cinza">
          {modo === "pin"
            ? "Seu nome fica em cada venda e movimentação."
            : "Só na primeira vez neste aparelho. Depois basta o PIN."}
        </p>
      </div>

      {modo === "pin" ? (
        <>
          <div role="group" aria-label="Pessoa" className="grid gap-2">
            {pessoas.map((p) => {
              const ligada = p.id === quem;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={ligada}
                  onClick={() => {
                    setQuem(p.id);
                    setPin("");
                    setErro("");
                    campoPin.current?.focus();
                  }}
                  className={`flex min-h-16 items-center gap-3.5 rounded-full border pr-5 pl-3 text-left hover:border-tinta ${
                    ligada ? "border-tinta bg-tinta text-white" : "border-borda bg-white"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid size-10.5 place-items-center rounded-full font-bold ${
                      ligada ? "bg-white text-tinta" : "bg-tinta text-white"
                    }`}
                  >
                    {p.nome[0]}
                  </span>
                  <b className="flex-1 text-[17px]">{p.nome}</b>
                  {p.ultima && <span className="text-sm">Última aqui</span>}
                </button>
              );
            })}
          </div>
          <label className="rotulo">
            PIN de {pessoa?.nome}
            <input
              ref={campoPin}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, ""));
                setErro("");
              }}
              aria-invalid={!!erro}
              className="campo min-h-14.5 pl-7 text-center text-[26px] font-bold tracking-[.4em]"
            />
          </label>
        </>
      ) : (
        <>
          <label className="rotulo">
            E-mail
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="campo min-h-12.5"
            />
          </label>
          <label className="rotulo">
            Senha
            <input
              type="password"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="campo min-h-12.5"
            />
          </label>
        </>
      )}

      {erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      <button type="submit" disabled={entrando} className="botao botao-cheio min-h-13.5 text-base">
        {entrando ? "Entrando" : modo === "pin" ? `Entrar como ${pessoa?.nome}` : "Entrar"}
      </button>

      <div className="flex flex-wrap justify-between gap-x-4">
        {pessoas.length > 0 && (
          <button type="button" onClick={trocar} className="min-h-11 font-bold hover:underline">
            {modo === "pin" ? "Entrar com e-mail e senha" : "Voltar para o PIN"}
          </button>
        )}
        <button
          type="button"
          aria-expanded={ajuda}
          onClick={() => setAjuda(!ajuda)}
          className="min-h-11 text-cinza hover:underline"
        >
          {modo === "pin" ? "Esqueci o PIN" : "Esqueci a senha"}
        </button>
      </div>
      {ajuda && (
        <p role="status" className="rounded-2xl bg-menu px-4.5 py-3.5">
          {modo === "pin"
            ? "Entre com e-mail e senha. Para criar outro PIN, fale com quem cuida do sistema."
            : "Fale com quem cuida do sistema para criar uma senha nova."}
        </p>
      )}
    </form>
  );
}
