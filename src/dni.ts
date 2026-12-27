import { calcularDigitoRuc, limpiarNumero, validarRuc } from "./ruc.js";

export type MotivoDniInvalido =
  | "vacio"
  | "caracteres_invalidos"
  | "longitud"
  | "digito_verificador";

export type ResultadoDni =
  | {
      valido: true;
      /** Los 8 dígitos del DNI. */
      dni: string;
      /** `true` si venía con el carácter verificador y se comprobó. */
      digitoComprobado: boolean;
    }
  | {
      valido: false;
      motivo: MotivoDniInvalido;
      mensaje: string;
    };

const PESOS_DNI = [3, 2, 7, 6, 5, 4, 3, 2] as const;
const NUMEROS = ["6", "7", "8", "9", "0", "1", "1", "2", "3", "4", "5"] as const;
const LETRAS = ["K", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J"] as const;

/**
 * Calcula el carácter verificador que aparece en la tarjeta del DNI, junto al número.
 * Según la tarjeta es un número o una letra; por eso devuelve las dos formas.
 *
 * Experimental: el algoritmo es el que circula públicamente, RENIEC no lo publica.
 */
export function calcularDigitoDni(dni: string): { numero: string; letra: string } {
  if (!/^\d{8}$/.test(dni)) {
    throw new TypeError("calcularDigitoDni espera exactamente 8 dígitos");
  }
  let suma = 0;
  for (let i = 0; i < 8; i++) {
    suma += Number(dni[i]) * PESOS_DNI[i]!;
  }
  const clave = 11 - (suma % 11);
  const indice = clave === 11 ? 0 : clave;
  return { numero: NUMEROS[indice]!, letra: LETRAS[indice]! };
}

/**
 * Valida un DNI: 8 dígitos. Si viene con el carácter verificador separado por guion o espacio
 * (`"12345678-9"`, `"12345678 K"`), también lo comprueba.
 * No confirma que el DNI exista: eso solo lo sabe RENIEC.
 */
export function validarDni(valor: unknown): ResultadoDni {
  const texto = String(valor ?? "").trim().toUpperCase();
  const conVerificador = /^(\d{8})[\s-]([0-9A-K])$/.exec(texto);

  if (conVerificador) {
    const dni = conVerificador[1]!;
    const dado = conVerificador[2]!;
    const { numero, letra } = calcularDigitoDni(dni);
    if (dado !== numero && dado !== letra) {
      return {
        valido: false,
        motivo: "digito_verificador",
        mensaje: `El carácter verificador no cuadra: para ${dni} debería ser ${numero} o ${letra}.`,
      };
    }
    return { valido: true, dni, digitoComprobado: true };
  }

  const dni = limpiarNumero(texto);
  if (dni === "") {
    return { valido: false, motivo: "vacio", mensaje: "El DNI está vacío." };
  }
  if (!/^\d+$/.test(dni)) {
    return {
      valido: false,
      motivo: "caracteres_invalidos",
      mensaje: "El DNI solo puede tener números (y, si quieres, su carácter verificador separado por un guion).",
    };
  }
  if (dni.length !== 8) {
    return {
      valido: false,
      motivo: "longitud",
      mensaje: `El DNI tiene 8 dígitos y este tiene ${dni.length}.`,
    };
  }
  return { valido: true, dni, digitoComprobado: false };
}

/** Atajo: `true` si el DNI pasa `validarDni`. */
export function esDniValido(valor: unknown): boolean {
  return validarDni(valor).valido;
}

/**
 * Arma el RUC 10 que corresponde a un DNI (persona natural con negocio).
 * Devuelve `null` si el DNI no es válido. Que el RUC exista depende de que la persona se haya inscrito.
 */
export function rucDesdeDni(valor: unknown): string | null {
  const resultado = validarDni(valor);
  if (!resultado.valido) return null;
  const base = `10${resultado.dni}`;
  return `${base}${calcularDigitoRuc(base)}`;
}

/** Saca el DNI de un RUC 10 válido. Devuelve `null` para cualquier otro RUC. */
export function dniDesdeRuc(valor: unknown): string | null {
  const resultado = validarRuc(valor);
  return resultado.valido && resultado.dni ? resultado.dni : null;
}
