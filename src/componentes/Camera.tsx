"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Icone } from "./Icone";

type AoLer = (codigo: string) => string;

/** `aoLer` devolve o texto a mostrar e a câmera continua. Texto vazio fecha a câmera. */
export function LerComCamera({ aoLer, className = "" }: { aoLer: AoLer; className?: string }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Ler etiqueta com a câmera"
        onClick={() => setAberta(true)}
        className={`grid flex-none place-items-center rounded-full bg-tinta text-white ${className}`}
      >
        <Icone nome="camera" tamanho={22} />
      </button>
      {aberta && <Camera aoLer={aoLer} fechar={() => setAberta(false)} />}
    </>
  );
}

function explicar(erro: unknown) {
  const nome = erro instanceof DOMException ? erro.name : "";
  if (nome === "NotAllowedError") return "O navegador bloqueou a câmera. Libere nas permissões do site e tente de novo.";
  if (nome === "NotFoundError") return "Não achei câmera neste aparelho.";
  if (nome === "NotReadableError") return "Outro aplicativo está usando a câmera. Feche e tente de novo.";
  return "Não deu para abrir a câmera. Digite o código da etiqueta.";
}

function bip() {
  navigator.vibrate?.(60);
  try {
    const som = new AudioContext();
    const nota = som.createOscillator();
    const volume = som.createGain();
    nota.frequency.value = 1100;
    volume.gain.value = 0.08;
    nota.connect(volume).connect(som.destination);
    nota.start();
    nota.stop(som.currentTime + 0.09);
    nota.onended = () => void som.close();
  } catch {
    // Sem som, a leitura vale do mesmo jeito.
  }
}

function Camera({ aoLer, fechar }: { aoLer: AoLer; fechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState("");
  const [lido, setLido] = useState("");
  const [lidas, setLidas] = useState(0);
  const tratar = useEffectEvent((codigo: string) => {
    bip();
    setLidas((n) => n + 1);
    const texto = aoLer(codigo);
    if (texto) setLido(texto);
    else fechar();
  });

  useEffect(() => {
    janela.current?.showModal();
    let parou = false;
    let imagem: MediaStream | undefined;
    let espera: ReturnType<typeof setTimeout>;

    async function ligar() {
      if (!navigator.mediaDevices) {
        return setErro("A câmera só funciona no endereço seguro do sistema, que começa com https.");
      }
      try {
        const leitor = import("zxing-wasm/reader");
        imagem = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (parou) return imagem.getTracks().forEach((t) => t.stop());
        // Uma ligação ou outro aplicativo pode tomar a câmera no meio.
        imagem.getVideoTracks()[0].onended = () => {
          parou = true;
          setErro("A câmera parou. Feche e abra de novo.");
        };
        const tela = video.current!;
        tela.srcObject = imagem;
        await tela.play();
        const { prepareZXingModule, readBarcodes } = await leitor;
        prepareZXingModule({
          overrides: { locateFile: (arquivo: string, pasta: string) => (arquivo.endsWith(".wasm") ? `/leitor/${arquivo}` : pasta + arquivo) },
        });

        const quadro = document.createElement("canvas");
        const pincel = quadro.getContext("2d", { willReadFrequently: true })!;
        let ultimo = "";
        let vistoEm = 0;
        const olhar = async () => {
          if (parou) return;
          if (tela.videoWidth) {
            quadro.width = tela.videoWidth;
            quadro.height = tela.videoHeight;
            pincel.drawImage(tela, 0, 0);
            const [achado] = await readBarcodes(pincel.getImageData(0, 0, quadro.width, quadro.height), {
              formats: ["EAN13"],
              maxNumberOfSymbols: 1,
            });
            if (parou) return;
            if (achado?.isValid) {
              // A mesma etiqueta parada na frente conta uma vez. Afastou e voltou, conta de novo.
              const agora = performance.now();
              const nova = achado.text !== ultimo || agora - vistoEm > 1500;
              ultimo = achado.text;
              vistoEm = agora;
              if (nova) tratar(achado.text);
            }
          }
          espera = setTimeout(() => olhar().catch(falhar), 100);
        };
        await olhar();
      } catch (e) {
        falhar(e);
      }
    }
    const falhar = (e: unknown) => {
      if (!parou) setErro(explicar(e));
    };
    void ligar();
    return () => {
      parou = true;
      clearTimeout(espera);
      imagem?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <dialog
      ref={janela}
      aria-label="Ler etiqueta"
      onCancel={(e) => {
        e.preventDefault();
        fechar();
      }}
      className="janela fixed m-0 h-dvh max-h-none w-full max-w-none bg-tinta text-white open:flex open:flex-col md:m-auto md:h-160 md:w-120"
    >
      <header className="flex items-center justify-between py-2 pr-2 pl-4">
        <h2 className="font-bold">Aponte para o código de barras</h2>
        <button type="button" aria-label="Fechar câmera" onClick={fechar} className="grid size-12 place-items-center rounded-full">
          <Icone nome="fechar" tamanho={22} />
        </button>
      </header>
      <div className="relative min-h-0 flex-1">
        {erro ? (
          <p role="alert" className="grid h-full place-content-center px-8 text-center font-semibold">
            {erro}
          </p>
        ) : (
          <>
            <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />
            <span key={lidas} aria-hidden="true" className={`absolute inset-x-[12%] top-[38%] h-[24%] rounded-2xl border-2 border-white ${lidas ? "leu" : ""}`} />
          </>
        )}
      </div>
      <footer className="flex min-h-21 items-center justify-between gap-4 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <p role="status" className="font-semibold">
          {lido}
        </p>
        <button type="button" onClick={fechar} className="botao min-h-12 bg-white text-tinta">
          Pronto
        </button>
      </footer>
    </dialog>
  );
}
