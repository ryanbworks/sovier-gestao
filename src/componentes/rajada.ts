import { ean13Valido } from "@/dominio/ean";

/** O leitor manda as teclas em rajada. Ninguém digita 13 números tão rápido. */
const RAJADA = 100;
/** Computador ocupado atrasa uma tecla no meio. Aí só vale se o código for mesmo de etiqueta, para não engolir um telefone. */
const ENGASGO = 350;
/** Nenhum fabricante tem código com 55 na frente, mas todo telefone daqui tem. */
const deEtiqueta = (codigo: string) => ean13Valido(codigo) && !codigo.startsWith("55");

/** Recebe tecla por tecla e devolve o código quando o Enter fecha uma leitura. */
export function lerRajada() {
  let teclas: { tecla: string; pausa: number }[] = [];
  let ultima = -Infinity;

  return (tecla: string, hora: number): string | null => {
    const pausa = hora - ultima;
    if (tecla.length === 1) {
      if (pausa >= ENGASGO) teclas = [];
      teclas = [...teclas.slice(-12), { tecla, pausa: teclas.length ? pausa : 0 }];
      ultima = hora;
      return null;
    }
    if (tecla !== "Enter") return null;
    const codigo = teclas.map((t) => t.tecla).join("");
    const maior = Math.max(pausa, ...teclas.slice(1).map((t) => t.pausa));
    teclas = [];
    if (!/^\d{13}$/.test(codigo)) return null;
    return maior < RAJADA || (maior < ENGASGO && deEtiqueta(codigo)) ? codigo : null;
  };
}
