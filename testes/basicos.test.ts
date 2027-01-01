import { expect, it } from "vitest";
import { tomDaCor } from "@/dominio/catalogo";
import { lerReais, paraCampo, reais } from "@/dominio/dinheiro";
import { digito, eanDaVariante } from "@/dominio/ean";

it.each([
  ["189,90", 18990], ["189.90", 18990], ["1.500", 150000], ["1.234,5", 123450], ["R$ 20", 2000],
  ["", null], ["abc", null], ["-5", null], ["1,234", null], ["12.34,50", null],
])("lê %s", (texto, centavos) => expect(lerReais(texto)).toBe(centavos));

it("escreve em reais", () => {
  expect(reais(123456789)).toBe("R$ 1.234.567,89");
  expect(reais(-500)).toBe("− R$ 5,00");
  expect(lerReais(paraCampo(18990))).toBe(18990);
});

it("calcula o EAN-13", () => {
  expect(digito("400638133393")).toBe(1); // exemplo conhecido: 4006381333931
  expect(eanDaVariante(1)).toMatch(/^2\d{12}$/);
});

it("acha o tom pelo nome da cor", () => {
  expect(tomDaCor("Azul marinho")).toBe("#23306E");
  expect(tomDaCor("Lilás")).toBe("#C9C0EC");
  expect(tomDaCor("Poá")).toBe("#E1E1D5");
});
