import { describe, expect, it } from "vitest";
import {
  calcularDigitoDni,
  dniDesdeRuc,
  esDniValido,
  rucDesdeDni,
  validarDni,
  validarRuc,
} from "../src/index.js";

describe("validarDni", () => {
  it("acepta 8 dígitos", () => {
    expect(validarDni("12345678")).toEqual({ valido: true, dni: "12345678", digitoComprobado: false });
  });

  it("acepta y comprueba el carácter verificador en número o letra", () => {
    // 12345678: suma ponderada 138, 138 % 11 = 6, clave 5 → número 1, letra E.
    expect(calcularDigitoDni("12345678")).toEqual({ numero: "1", letra: "E" });
    expect(validarDni("12345678-1")).toMatchObject({ valido: true, digitoComprobado: true });
    expect(validarDni("12345678 e")).toMatchObject({ valido: true, digitoComprobado: true });
  });

  it("usa K y 6 cuando el resto es 0", () => {
    // 00000000 → suma 0 → clave 11 → índice 0.
    expect(calcularDigitoDni("00000000")).toEqual({ numero: "6", letra: "K" });
  });

  it.each([
    ["", "vacio"],
    ["1234567A", "caracteres_invalidos"],
    ["1234567", "longitud"],
    ["123456789", "longitud"],
    ["12345678-2", "digito_verificador"],
  ])("rechaza %j por %s", (valor, motivo) => {
    expect(validarDni(valor)).toMatchObject({ valido: false, motivo });
  });

  it("esDniValido es el atajo booleano", () => {
    expect(esDniValido("12345678")).toBe(true);
    expect(esDniValido("1234")).toBe(false);
  });
});

describe("RUC 10 y DNI", () => {
  it("rucDesdeDni arma un RUC 10 válido y dniDesdeRuc lo deshace", () => {
    for (const dni of ["12345678", "00000001", "47382910", "99999999"]) {
      const ruc = rucDesdeDni(dni)!;
      expect(ruc).toMatch(/^10\d{9}$/);
      expect(validarRuc(ruc).valido).toBe(true);
      expect(dniDesdeRuc(ruc)).toBe(dni);
    }
  });

  it("devuelve null cuando no aplica", () => {
    expect(rucDesdeDni("123")).toBeNull();
    expect(dniDesdeRuc("20131312955")).toBeNull();
    expect(dniDesdeRuc("10123456780")).toBeNull();
  });
});
