"use client";

import { useEffect, useRef } from "react";

/** Pontos de cada fio, do franzido de cima até a barra. */
const PASSOS = 64;

/**
 * Uma saia franzida de linhas finas, como os vestidos da loja, que balança devagar e abre onde o mouse passa.
 * Desenho à mão no canvas: é só enfeite, então para quando a aba some e fica parado para quem pede menos movimento.
 */
export function Tecido() {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = tela.current!;
    const c = canvas.getContext("2d")!;
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
    let largura = 0;
    let altura = 0;
    let quadro = 0;
    let inicio = 0;
    // Posição do vento que o mouse faz, de 0 a 1, e a força dele, que some sozinha.
    const vento = { x: 0.5, y: 0.6, alvoX: 0.5, alvoY: 0.6, forca: 0, alvo: 0 };

    function desenhar(t: number, aberto: number) {
      c.clearRect(0, 0, largura, altura);
      c.lineWidth = 1;
      const fios = Math.round(Math.min(112, Math.max(56, largura / 7)));
      let vizinho: number[] = [];
      for (let i = 0; i <= fios; i++) {
        const u = i / fios;
        const fio: number[] = [];
        // Cada dobra tem um lado claro e um escuro, e a luz corre junto com o balanço.
        const luz = 0.5 + 0.5 * Math.sin(u * 46 + Math.sin(t * 0.35 + u * 5) * 1.3);
        for (let j = 0; j <= PASSOS; j++) {
          // Mais pontos no alto, onde as pregas são miúdas.
          const v = Math.pow(j / PASSOS, 1.7) * aberto;
          const solto = v * v;
          // O franzido: pregas miúdas no alto, que somem conforme o pano cai.
          const franzido = Math.sin(v * 110 + i * 0.9) * 2.4 * Math.max(0, 1 - v * 5);
          const roda = (u - 0.5) * (0.62 + 0.75 * Math.pow(v, 0.8));
          const onda = Math.sin(u * 9 + v * 3.4 - t * 0.62) * 0.022 + Math.sin(u * 21 - v * 2.2 + t * 0.41) * 0.011;
          const dx = u + roda * 0.28 - vento.x;
          const dy = v - vento.y;
          const sopro = vento.forca * dx * 0.55 * Math.exp(-(dx * dx * 26 + dy * dy * 9));
          const x = (0.5 + roda + onda * solto * 2.4 + sopro) * largura + franzido;
          const y = v * altura * 1.04 + Math.sin(u * 13 + t * 0.5) * 7 * solto;
          fio.push(x, y);
        }
        // O pano entre um fio e outro, para a dobra ter volume.
        if (i) {
          c.fillStyle = `rgba(236, 234, 227, ${0.13 * luz * luz})`;
          c.beginPath();
          c.moveTo(fio[0], fio[1]);
          for (let k = 2; k < fio.length; k += 2) c.lineTo(fio[k], fio[k + 1]);
          for (let k = vizinho.length - 2; k >= 0; k -= 2) c.lineTo(vizinho[k], vizinho[k + 1]);
          c.fill();
        }
        c.strokeStyle = `rgba(236, 234, 227, ${0.07 + 0.43 * luz * luz})`;
        c.beginPath();
        c.moveTo(fio[0], fio[1]);
        for (let k = 2; k < fio.length; k += 2) c.lineTo(fio[k], fio[k + 1]);
        c.stroke();
        vizinho = fio;
      }
    }

    function medir() {
      const nitidez = Math.min(window.devicePixelRatio || 1, 2);
      largura = canvas.clientWidth;
      altura = canvas.clientHeight;
      canvas.width = largura * nitidez;
      canvas.height = altura * nitidez;
      c.setTransform(nitidez, 0, 0, nitidez, 0, 0);
      if (calmo.matches) desenhar(4, 1);
    }

    function andar(agora: number) {
      inicio ||= agora;
      const s = (agora - inicio) / 1000;
      vento.x += (vento.alvoX - vento.x) * 0.06;
      vento.y += (vento.alvoY - vento.y) * 0.06;
      vento.forca += (vento.alvo - vento.forca) * 0.05;
      // O pano desce uma vez ao abrir a página.
      desenhar(s + 4, 1 - Math.pow(1 - Math.min(s / 1.4, 1), 4));
      quadro = requestAnimationFrame(andar);
    }
    function ligar() {
      cancelAnimationFrame(quadro);
      if (calmo.matches) desenhar(4, 1);
      else if (!document.hidden) quadro = requestAnimationFrame(andar);
    }
    function mexer(e: PointerEvent) {
      const r = canvas.getBoundingClientRect();
      vento.alvoX = (e.clientX - r.left) / r.width;
      vento.alvoY = (e.clientY - r.top) / r.height;
      vento.alvo = vento.alvoX >= 0 && vento.alvoX <= 1 && vento.alvoY >= 0 && vento.alvoY <= 1 ? 1 : 0;
    }

    const tamanho = new ResizeObserver(medir);
    tamanho.observe(canvas);
    medir();
    ligar();
    window.addEventListener("pointermove", mexer, { passive: true });
    document.addEventListener("visibilitychange", ligar);
    calmo.addEventListener("change", ligar);
    return () => {
      cancelAnimationFrame(quadro);
      tamanho.disconnect();
      window.removeEventListener("pointermove", mexer);
      document.removeEventListener("visibilitychange", ligar);
      calmo.removeEventListener("change", ligar);
    };
  }, []);

  return <canvas ref={tela} className="absolute inset-0 size-full" />;
}
