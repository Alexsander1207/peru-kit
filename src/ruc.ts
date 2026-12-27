export type TipoContribuyente = "persona_natural" | "persona_juridica";

export type MotivoRucInvalido =
  | "vacio"
  | "caracteres_invalidos"
  | "longitud"
  | "prefijo"
  | "digito_verificador";

export type ResultadoRuc =
  | {
      valido: true;
      /** El RUC limpio, solo con sus 11 dígitos. */
      ruc: string;
      tipo: TipoContribuyente;
      /** Solo en los RUC 10: el DNI que contiene. */
      dni?: string;
    }
  | {
      valido: false;
      motivo: MotivoRucInvalido;
      /** Explicación en español, lista para mostrar al usuario. */
      mensaje: string;
    };

const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

const PREFIJOS: Record<string, TipoContribuyente> = {
  "10": "persona_natural",
  "15": "persona_natural",
  "16": "persona_natural",
  "17": "persona_natural",
  "20": "persona_juridica",
};

/** Quita espacios, guiones y puntos que la gente suele escribir. */
export function limpiarNumero(valor: unknown): string {
  return String(valor ?? "").replace(/[\s.\-]/g, "");
}

/**
 * Calcula el dígito verificador (módulo 11 de SUNAT) para los 10 primeros dígitos de un RUC.
 */
export function calcularDigitoRuc(primeros10: string): number {
  if (!/^\d{10}$/.test(primeros10)) {
    throw new TypeError("calcularDigitoRuc espera exactamente 10 dígitos");
  }
  let suma = 0;
  for (let i = 0; i < 10; i++) {
    suma += Number(primeros10[i]) * PESOS_RUC[i]!;
  }
  const resto = 11 - (suma % 11);
  if (resto === 10) return 0;
  if (resto === 11) return 1;
  return resto;
}

/**
 * Valida un RUC sin conectarse a nada: formato, prefijo y dígito verificador.
 * No confirma que el RUC exista ni que esté activo en SUNAT.
 */
export function validarRuc(valor: unknown): ResultadoRuc {
  const ruc = limpiarNumero(valor);

  if (ruc === "") {
    return { valido: false, motivo: "vacio", mensaje: "El RUC está vacío." };
  }
  if (!/^\d+$/.test(ruc)) {
    return {
      valido: false,
      motivo: "caracteres_invalidos",
      mensaje: "El RUC solo puede tener números.",
    };
  }
  if (ruc.length !== 11) {
    return {
      valido: false,
      motivo: "longitud",
      mensaje: `El RUC tiene 11 dígitos y este tiene ${ruc.length}.`,
    };
  }

  const prefijo = ruc.slice(0, 2);
  const tipo = PREFIJOS[prefijo];
  if (!tipo) {
    return {
      valido: false,
      motivo: "prefijo",
      mensaje: `Un RUC empieza con 10, 15, 16, 17 o 20, y este empieza con ${prefijo}.`,
    };
  }

  const esperado = calcularDigitoRuc(ruc.slice(0, 10));
  if (Number(ruc[10]) !== esperado) {
    return {
      valido: false,
      motivo: "digito_verificador",
      mensaje: `El último dígito no cuadra: con estos números debería ser ${esperado}. Revisa si hay un dígito mal escrito.`,
    };
  }

  return prefijo === "10"
    ? { valido: true, ruc, tipo, dni: ruc.slice(2, 10) }
    : { valido: true, ruc, tipo };
}

/** Atajo: `true` si el RUC pasa todas las comprobaciones de `validarRuc`. */
export function esRucValido(valor: unknown): boolean {
  return validarRuc(valor).valido;
}
