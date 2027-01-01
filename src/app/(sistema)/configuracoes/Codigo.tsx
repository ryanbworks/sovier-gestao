"use client";

import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/Avisos";
import { Chave } from "@/componentes/Chave";
import { useEnviar } from "@/componentes/enviar";
import { comecarCodigo, desligarCodigoDe, ligarCodigo } from "./acoes";

export function Codigo({ ligado, eu }: { ligado: boolean; eu: string }) {
  const avisar = useAviso();
  const { erro, setErro, enviando, enviar } = useEnviar();
  const [novo, setNovo] = useState<{ texto: string; endereco: string } | null>(null);
  const [desligando, setDesligando] = useState(false);
  const [numero, setNumero] = useState("");
  const aberto = !!novo || desligando;

  function limpar() {
    setNovo(null);
    setDesligando(false);
    setNumero("");
    setErro("");
  }
  return (
    <div className="border-b border-linha py-3.75">
      <div className="flex items-center justify-between gap-5">
        <div>
          <b className="block">Verificação em duas etapas</b>
          <span className="text-cinza">Pede um código do seu celular quando você entra em um aparelho novo. Cada pessoa liga a sua.</span>
        </div>
        <Chave
          ligada={ligado}
          nome="Verificação em duas etapas"
          parada={enviando}
          mudar={() => {
            if (aberto) limpar();
            else if (ligado) setDesligando(true);
            else enviar(comecarCodigo, (r) => setNovo({ texto: r.texto, endereco: r.endereco }));
          }}
        />
      </div>
      {!aberto && erro && (
        <p role="alert" className="font-bold text-vermelho">
          {erro}
        </p>
      )}
      {aberto && (
        <form
          aria-label={novo ? "Ligar verificação" : "Desligar verificação"}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (novo && numero.length < 6) return setErro("Digite os 6 números que aparecem no aplicativo.");
            enviar<{ erro?: string }>(
              () => (novo ? ligarCodigo(numero) : desligarCodigoDe(eu, numero)),
              () => {
                avisar({ texto: novo ? "Verificação ligada" : "Verificação desligada" });
                limpar();
              },
            );
          }}
          className="surge mt-3 grid gap-4 bg-painel p-4.5"
        >
          {novo && (
            <div className="flex flex-wrap gap-x-6 gap-y-4">
              <Qr texto={novo.endereco} />
              <ol className="grid max-w-[46ch] flex-1 basis-70 list-decimal content-start gap-2 pl-5">
                <li>Abra um aplicativo de códigos no celular, como o Google Authenticator ou o Microsoft Authenticator.</li>
                <li>
                  Escolha adicionar conta e aponte para o desenho. Se estiver neste mesmo celular, copie esta chave: <b className="break-all select-all">{novo.texto.match(/.{1,4}/g)!.join(" ")}</b>
                </li>
                <li>Digite aqui os 6 números que aparecerem.</li>
              </ol>
            </div>
          )}
          <label className="rotulo md:w-60">
            {novo ? "Código de 6 números" : "Seu PIN"}
            <input
              type={novo ? "text" : "password"}
              inputMode="numeric"
              autoComplete={novo ? "one-time-code" : "off"}
              maxLength={novo ? 6 : 4}
              autoFocus
              value={numero}
              onChange={(e) => {
                setNumero(e.target.value.replace(/\D/g, ""));
                setErro("");
              }}
              className="campo"
            />
          </label>
          {erro && (
            <p role="alert" className="font-bold text-vermelho">
              {erro}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={enviando} className="botao botao-cheio">
              {enviando ? "Conferindo" : novo ? "Ligar" : "Desligar"}
            </button>
            <button type="button" onClick={limpar} className="botao botao-limpo">
              Voltar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Desenhado no próprio aparelho: a chave não passa por site de fora. */
function Qr({ texto }: { texto: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let vivo = true;
    void import("zxing-wasm/writer").then(async ({ prepareZXingModule, writeBarcode }) => {
      prepareZXingModule({ overrides: { locateFile: (arquivo: string, pasta: string) => (arquivo.endsWith(".wasm") ? `/leitor/${arquivo}` : pasta + arquivo) } });
      const r = await writeBarcode(texto, { format: "QRCode", scale: 4 });
      if (vivo) setSvg(r.svg);
    }).catch(() => {});
    return () => {
      vivo = false;
    };
  }, [texto]);
  return (
    <span className="grid size-46 flex-none place-items-center bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- desenho feito na hora, não é arquivo */}
      {svg ? <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt="Código para o aplicativo ler" className="size-44" /> : <span className="text-sm text-cinza">Desenhando</span>}
    </span>
  );
}
