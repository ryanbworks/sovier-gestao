import { describe, expect, it } from "vitest";
import { lerRajada } from "@/componentes/rajada";
import { eanDaVariante } from "@/dominio/ean";

const CODIGO = eanDaVariante(7);
/** Digita o texto e aperta Enter. `pausas` diz quanto esperar antes de cada posição. */
function digitar(ler: ReturnType<typeof lerRajada>, texto: string, ritmo: number, pausas: Record<number, number> = {}, inicio = 1000) {
  let hora = inicio;
  [...texto].forEach((t, i) => ler(t, (hora += pausas[i] ?? ritmo)));
  return ler("Enter", hora + (pausas[texto.length] ?? ritmo));
}

describe("leitor de código de barras", () => {
  it("lê a rajada do leitor", () => expect(digitar(lerRajada(), CODIGO, 5)).toBe(CODIGO));
  it("lê de novo em seguida", () => {
    const ler = lerRajada();
    expect(digitar(ler, CODIGO, 5)).toBe(CODIGO);
    expect(digitar(ler, CODIGO, 5, {}, 1100)).toBe(CODIGO);
  });
  it("aguenta um engasgo no meio ou antes do Enter", () => {
    expect(digitar(lerRajada(), CODIGO, 5, { 6: 200 })).toBe(CODIGO);
    expect(digitar(lerRajada(), CODIGO, 5, { 13: 200 })).toBe(CODIGO);
  });
  it("ignora o que foi digitado antes do bipe", () => expect(digitar(lerRajada(), `Gabi${CODIGO}`, 5, { 4: 200 })).toBe(CODIGO));
  it("avisa código desconhecido quando vem em rajada", () => expect(digitar(lerRajada(), "2000000000000", 5)).toBe("2000000000000"));
  it("não confunde telefone digitado com código", () => expect(digitar(lerRajada(), "5581988887777", 150)).toBeNull());
  it("não lê código digitado devagar nem incompleto", () => {
    expect(digitar(lerRajada(), CODIGO, 400)).toBeNull();
    expect(digitar(lerRajada(), CODIGO.slice(1), 5)).toBeNull();
  });
});
