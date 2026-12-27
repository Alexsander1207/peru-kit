import { describe, expect, it } from "vitest";
import { calcularDigitoRuc, esRucValido, validarRuc } from "../src/index.js";

describe("validarRuc", () => {
  it("acepta el RUC de la propia SUNAT", () => {
    expect(validarRuc("20131312955")).toEqual({
      valido: true,
      ruc: "20131312955",
      tipo: "persona_juridica",
    });
  });

  it("limpia espacios, puntos y guiones", () => {
    expect(validarRuc(" 20-131.312 955 ")).toMatchObject({ valido: true, ruc: "20131312955" });
  });

  it("acepta un número en vez de texto", () => {
    expect(validarRuc(20131312955)).toMatchObject({ valido: true });
  });

  it("en un RUC 10 devuelve el DNI", () => {
    const ruc = `1012345678${calcularDigitoRuc("1012345678")}`;
    expect(validarRuc(ruc)).toEqual({ valido: true, ruc, tipo: "persona_natural", dni: "12345678" });
  });

  it.each([
    ["", "vacio"],
    [null, "vacio"],
    ["2013131295A", "caracteres_invalidos"],
    ["2013131295", "longitud"],
    ["201313129555", "longitud"],
    ["30131312955", "prefijo"],
    ["20131312956", "digito_verificador"],
  ])("rechaza %j por %s", (valor, motivo) => {
    const r = validarRuc(valor);
    expect(r.valido).toBe(false);
    expect(r).toMatchObject({ motivo });
    if (!r.valido) expect(r.mensaje.length).toBeGreaterThan(10);
  });

  it("dice cuál debería ser el dígito verificador", () => {
    const r = validarRuc("20131312950");
    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.mensaje).toContain("debería ser 5");
  });

  it("esRucValido es el atajo booleano", () => {
    expect(esRucValido("20131312955")).toBe(true);
    expect(esRucValido("20131312956")).toBe(false);
  });
});

describe("calcularDigitoRuc", () => {
  it("cubre los casos 10 → 0 y 11 → 1", () => {
    // Busca bases cuyo resto da 10 y 11 y comprueba la conversión.
    const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    const resto = (b: string) => 11 - ([...b].reduce((s, d, i) => s + Number(d) * pesos[i]!, 0) % 11);
    let base10: string | undefined;
    let base11: string | undefined;
    for (let n = 2000000000; (!base10 || !base11) && n < 2000001000; n++) {
      const b = String(n);
      if (resto(b) === 10) base10 ??= b;
      if (resto(b) === 11) base11 ??= b;
    }
    expect(calcularDigitoRuc(base10!)).toBe(0);
    expect(calcularDigitoRuc(base11!)).toBe(1);
  });

  it("exige 10 dígitos", () => {
    expect(() => calcularDigitoRuc("123")).toThrow(TypeError);
  });
});
