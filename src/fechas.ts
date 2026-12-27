import { PeruKitError } from "./errores.js";

/** Una fecha como texto `"AAAA-MM-DD"` o un `Date` (se toma su día en hora de Lima). */
export type FechaEntrada = string | Date;

const DIA_MS = 86_400_000;

/** El día de hoy en Lima, como `"AAAA-MM-DD"`. */
export function hoyEnLima(ahora: Date = new Date()): string {
  return fechaEnLima(ahora);
}

function fechaEnLima(fecha: Date): string {
  // en-CA da el formato AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

/** Convierte la entrada a `"AAAA-MM-DD"` y comprueba que sea un día que existe. */
export function normalizarFecha(entrada: FechaEntrada): string {
  if (entrada instanceof Date) {
    if (Number.isNaN(entrada.getTime())) {
      throw new PeruKitError("fecha_invalida", "La fecha no es válida.");
    }
    return fechaEnLima(entrada);
  }
  const texto = String(entrada).trim();
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) {
    throw new PeruKitError(
      "fecha_invalida",
      `"${texto}" no es una fecha AAAA-MM-DD (por ejemplo 2026-12-28).`,
    );
  }
  const [, a, m, d] = partes;
  const utc = new Date(Date.UTC(Number(a), Number(m) - 1, Number(d)));
  if (utc.getUTCMonth() !== Number(m) - 1 || utc.getUTCDate() !== Number(d)) {
    throw new PeruKitError("fecha_invalida", `El día ${texto} no existe.`);
  }
  return texto;
}

export function sumarDias(fecha: string, dias: number): string {
  const ms = Date.parse(`${fecha}T00:00:00Z`) + dias * DIA_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Todos los días entre `desde` y `hasta`, ambos incluidos. */
export function diasEntre(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) dias.push(f);
  return dias;
}
