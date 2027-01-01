"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icone } from "./Icone";
import { Logo } from "./Logo";

const PARADA = 10 * 60 * 1000;
const CHAVE = "sovier-uso";

/** Tela parada pede o PIN. Encerra a sessão no servidor, mas guarda o que estava na tela. */
export function Bloqueio({ pessoa }: { pessoa: { id: string; nome: string } }) {
  const router = useRouter();
  const [bloqueada, setBloqueada] = useState(false);
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [entrando, setEntrando] = useState(false);
  const janela = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (bloqueada) return;
    // As abas dividem o relógio: usar uma mantém as outras acordadas.
    let guardado = Date.now();
    localStorage.setItem(CHAVE, String(guardado));
    const conferir = () => {
      if (Date.now() - Math.max(guardado, Number(localStorage.getItem(CHAVE)) || 0) < PARADA) return;
      setBloqueada(true);
      setPin("");
      setErro("");
      void fetch("/sair", { method: "POST", redirect: "manual" }).catch(() => {});
    };
    const usou = () => {
      const agora = Date.now();
      if (agora - guardado < 5000) return;
      // O aparelho pode ter dormido: o toque que acorda não vale como uso.
      if (agora - guardado >= PARADA) conferir();
      guardado = agora;
      localStorage.setItem(CHAVE, String(agora));
    };
    const eventos = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    for (const e of eventos) window.addEventListener(e, usou, { capture: true, passive: true });
    document.addEventListener("visibilitychange", conferir);
    const tempo = setInterval(conferir, 10_000);
    return () => {
      for (const e of eventos) window.removeEventListener(e, usou, { capture: true });
      document.removeEventListener("visibilitychange", conferir);
      clearInterval(tempo);
    };
  }, [bloqueada]);

  useEffect(() => {
    if (!bloqueada) return;
    janela.current?.showModal();
    campo.current?.focus();
  }, [bloqueada]);

  if (!bloqueada) return null;

  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a recarga completa é de propósito
  const outraPessoa = () => window.location.assign("/entrar");

  async function entrar(e: FormEvent) {
    e.preventDefault();
    if (entrando) return;
    if (pin.length < 4) return setErro("Digite os 4 números do PIN.");
    setEntrando(true);
    try {
      const r = await fetch("/api/auth/sign-in/pin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pessoaId: pessoa.id, pin }),
      });
      if (r.ok) {
        janela.current?.close();
        setBloqueada(false);
        router.refresh();
      } else {
        const corpo = await r.json().catch(() => null);
        if (corpo?.code === "PIN_BLOQUEADO" || corpo?.code === "APARELHO_NOVO") return outraPessoa();
        setErro(r.status === 429 ? "Muitas tentativas. Espere um minuto e tente de novo." : (corpo?.message ?? "Não deu para entrar agora. Tente de novo."));
      }
    } catch {
      setErro("Sem conexão com o sistema. Confira a internet e tente de novo.");
    }
    setEntrando(false);
    setPin("");
    campo.current?.focus();
  }

  return (
    <dialog ref={janela} data-bloqueio aria-labelledby="tela-parada" onCancel={(e) => e.preventDefault()} onKeyDown={(e) => e.key === "Escape" && e.preventDefault()} className="m-0 h-dvh max-h-none w-full max-w-none bg-white p-5 print:hidden">
      <form onSubmit={(e) => void entrar(e)} noValidate className="mx-auto grid h-full w-full max-w-90 content-center gap-5">
        <Logo largura={120} />
        <div className="grid gap-1.5">
          <h2 id="tela-parada" className="titulo text-[28px]">
            Tela bloqueada
          </h2>
          <p className="text-cinza">Ela ficou parada. O que você estava fazendo continua aqui.</p>
        </div>
        <label className="rotulo">
          PIN de {pessoa.nome}
          <input
            ref={campo}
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
        {erro && (
          <p role="alert" className="font-bold text-vermelho">
            {erro}
          </p>
        )}
        <button type="submit" disabled={entrando} className="botao botao-cheio min-h-13.5 text-base">
          <Icone nome="cadeado" tamanho={18} />
          {entrando ? "Entrando" : "Desbloquear"}
        </button>
        <button type="button" onClick={outraPessoa} className="min-h-11 justify-self-start font-bold hover:underline">
          Entrar com outra pessoa
        </button>
      </form>
    </dialog>
  );
}
