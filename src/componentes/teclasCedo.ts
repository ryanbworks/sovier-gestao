/** Uma tecla apertada antes de a página ligar. */
export type TeclaCedo = { key: string; timeStamp: number; target: EventTarget | null };

declare global {
  interface Window {
    teclasCedo?: { caminho: string; lista: TeclaCedo[]; parar: () => void };
  }
}

/**
 * Roda junto com o HTML, antes do React: em computador lento, ela já está bipando quando a tela de venda ainda está ligando.
 * Guarda as teclas para o useLeitor contar depois. Só nas telas que leem código, e nunca com a tela bloqueada.
 */
export const OUVIR_CEDO = `(function () {
  var caminho = location.pathname;
  if (caminho !== "/venda" && caminho !== "/venda/troca") return;
  var lista = [];
  function tecla(e) {
    if (document.querySelector("[data-bloqueio]")) return;
    if (e.key === "Enter" && /\\d{13}$/.test(lista.map(function (t) { return t.key.length === 1 ? t.key : " "; }).join(""))) e.preventDefault();
    lista.push({ key: e.key, timeStamp: e.timeStamp, target: e.target });
    if (lista.length > 300) lista.shift();
  }
  addEventListener("keydown", tecla, true);
  window.teclasCedo = { caminho: caminho, lista: lista, parar: function () { removeEventListener("keydown", tecla, true); delete window.teclasCedo; } };
})()`;
