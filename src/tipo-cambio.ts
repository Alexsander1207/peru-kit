import { PeruKitError } from "./errores.js";
import { VERSION } from "./version.js";
import { diasEntre, hoyEnLima, normalizarFecha, sumarDias, type FechaEntrada } from "./fechas.js";

/** API pública de series estadísticas del BCRP (BCRPData). */
export const URL_BCRP = "https://estadisticas.bcrp.gob.pe/estadisticas/series/api";

/** Series diarias del BCRP: tipo de cambio del sistema bancario publicado por la SBS, compra y venta (S/ por US$). */
export const SERIES_SBS = { compra: "PD04639PD", venta: "PD04640PD" } as const;

export const FUENTE = "BCRP, serie TC Sistema bancario SBS (S/ por US$)";

/** Un cierre diario tal como lo publica el BCRP. */
export interface CierreSbs {
  /** Día del cierre, `"AAAA-MM-DD"`. */
  fecha: string;
  compra: number;
  venta: number;
}

export interface TipoCambio {
  /** El día que pediste. */
  fecha: string;
  compra: number;
  venta: number;
  /** De qué día es el cierre SBS que se usó. Puede ser anterior a `fecha` si ese día no hubo publicación. */
  fechaCierreSbs: string;
  fuente: typeof FUENTE;
}

export interface OpcionesTipoCambio {
  /** Para usar otro `fetch` (pruebas, proxies, Node antiguo). Por defecto, el `fetch` global. */
  fetch?: typeof fetch;
  /** Corta la consulta si tarda más que esto. Por defecto 10 000 ms. */
  timeoutMs?: number;
  /** Para cancelar la consulta desde fuera. */
  signal?: AbortSignal;
  /** Cuántos días hacia atrás buscar un cierre cuando no hay publicación (feriados largos). Por defecto 15. */
  diasAtras?: number;
  /** Otra URL base para la API (por ejemplo, un proxy propio). */
  urlBase?: string;
  /**
   * Cuántas veces reintentar si el BCRP responde con una página de error en vez de datos
   * (pasa cuando se le hacen varias consultas seguidas). Por defecto 2, con una espera creciente.
   */
  reintentos?: number;
}

const MESES: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7,
  ago: 8, aug: 8, set: 9, sep: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};

/** Convierte el nombre de periodo del BCRP (`"26.Dic.26"`) a `"2026-12-26"`. */
export function fechaDePeriodoBcrp(nombre: string): string | null {
  const partes = /^(\d{1,2})\.([A-Za-z]{3})\.(\d{2}|\d{4})$/.exec(nombre.trim());
  if (!partes) return null;
  const [, d, mes, a] = partes;
  const m = MESES[mes!.toLowerCase()];
  if (!m) return null;
  let anio = Number(a);
  if (a!.length === 2) anio += anio >= 90 ? 1900 : 2000;
  return `${anio}-${String(m).padStart(2, "0")}-${d!.padStart(2, "0")}`;
}

function numeroBcrp(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor !== "string") return null;
  const n = Number(valor.trim());
  return valor.trim() !== "" && Number.isFinite(n) ? n : null;
}

/** Lee la respuesta JSON del BCRP y deja solo los días con compra y venta publicadas. */
export function leerRespuestaBcrp(datos: unknown): CierreSbs[] {
  const periodos = (datos as { periods?: unknown })?.periods;
  if (!Array.isArray(periodos)) {
    throw new PeruKitError("respuesta_invalida", "La respuesta del BCRP no trae la lista de periodos.");
  }
  const cierres: CierreSbs[] = [];
  for (const periodo of periodos) {
    const nombre = (periodo as { name?: unknown })?.name;
    const valores = (periodo as { values?: unknown })?.values;
    if (typeof nombre !== "string" || !Array.isArray(valores)) continue;
    const fecha = fechaDePeriodoBcrp(nombre);
    const compra = numeroBcrp(valores[0]);
    const venta = numeroBcrp(valores[1]);
    // "n.d." = no disponible: fines de semana, feriados o días sin dato.
    if (fecha && compra !== null && venta !== null) cierres.push({ fecha, compra, venta });
  }
  return cierres.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Trae los cierres SBS publicados entre dos fechas (ambas incluidas). Los días sin dato no aparecen. */
export async function cierresSbs(
  desde: FechaEntrada,
  hasta: FechaEntrada,
  opciones: OpcionesTipoCambio = {},
): Promise<CierreSbs[]> {
  const inicio = normalizarFecha(desde);
  const fin = normalizarFecha(hasta);
  if (inicio > fin) {
    throw new PeruKitError("fecha_invalida", `La fecha inicial (${inicio}) es posterior a la final (${fin}).`);
  }

  const url = `${(opciones.urlBase ?? URL_BCRP).replace(/\/+$/, "")}/${SERIES_SBS.compra}-${SERIES_SBS.venta}/json/${inicio}/${fin}`;
  const reintentos = opciones.reintentos ?? 2;
  for (let intento = 0; ; intento++) {
    try {
      return await consultarUnaVez(url, opciones);
    } catch (error) {
      const reintentable =
        error instanceof PeruKitError &&
        (error.codigo === "respuesta_invalida" || (error.codigo === "error_red" && error.reintentable));
      if (!reintentable || intento >= reintentos || opciones.signal?.aborted) throw error;
      await esperar(1_500 * (intento + 1), opciones.signal);
    }
  }
}

function esperar(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolver) => {
    const reloj = setTimeout(resolver, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(reloj);
      resolver();
    }, { once: true });
  });
}

async function consultarUnaVez(url: string, opciones: OpcionesTipoCambio): Promise<CierreSbs[]> {
  const hacerFetch = opciones.fetch ?? globalThis.fetch;
  if (typeof hacerFetch !== "function") {
    throw new PeruKitError("error_red", "No hay fetch disponible. Usa Node 18 o superior, o pásalo en opciones.fetch.");
  }

  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), opciones.timeoutMs ?? 10_000);
  const cancelarDeFuera = () => control.abort();
  opciones.signal?.addEventListener("abort", cancelarDeFuera, { once: true });

  let texto: string;
  try {
    const respuesta = await hacerFetch(url, {
      signal: control.signal,
      headers: { accept: "application/json", "user-agent": `peru-kit/${VERSION} (+https://github.com/Alexsander1207/peru-kit)` },
    });
    if (!respuesta.ok) {
      const error = new PeruKitError("error_red", `El BCRP respondió con el estado ${respuesta.status}.`);
      error.reintentable = respuesta.status === 429 || respuesta.status >= 500;
      throw error;
    }
    texto = await respuesta.text();
  } catch (error) {
    if (error instanceof PeruKitError) throw error;
    const porTiempo = control.signal.aborted && !opciones.signal?.aborted;
    throw new PeruKitError(
      "error_red",
      porTiempo ? "El BCRP tardó demasiado en responder." : "No se pudo consultar al BCRP.",
      { cause: error },
    );
  } finally {
    clearTimeout(reloj);
    opciones.signal?.removeEventListener("abort", cancelarDeFuera);
  }

  // Sin datos en el rango, el BCRP a veces responde vacío o con una página en vez de JSON.
  if (texto.trim() === "") return [];
  return leerRespuestaBcrp(parsearJsonBcrp(texto));
}

/**
 * El BCRP a veces agrega después del JSON un aviso de su servidor en HTML.
 * Si el texto no se puede leer entero, se lee solo el primer objeto JSON completo.
 */
export function parsearJsonBcrp(texto: string): unknown {
  const limpio = texto.replace(/^\uFEFF/, "");
  try {
    return JSON.parse(limpio);
  } catch (primerError) {
    const objeto = primerObjetoJson(limpio);
    if (objeto !== null) {
      try {
        return JSON.parse(objeto);
      } catch {
        // Cae al error de abajo.
      }
    }
    const titulo = /<title>\s*([^<]{1,120})/i.exec(limpio)?.[1]?.trim();
    const detalle = titulo ? ` Respondió una página: "${titulo}".` : "";
    throw new PeruKitError("respuesta_invalida", `El BCRP no respondió con datos.${detalle}`, { cause: primerError });
  }
}

/** Devuelve el primer objeto `{...}` balanceado del texto, respetando las comillas. */
function primerObjetoJson(texto: string): string | null {
  const inicio = texto.indexOf("{");
  if (inicio === -1) return null;
  let profundidad = 0;
  let enTexto = false;
  let escapado = false;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    if (enTexto) {
      if (escapado) escapado = false;
      else if (c === "\\") escapado = true;
      else if (c === '"') enTexto = false;
      continue;
    }
    if (c === '"') enTexto = true;
    else if (c === "{") profundidad++;
    else if (c === "}") {
      profundidad--;
      if (profundidad === 0) return texto.slice(inicio, i + 1);
    }
  }
  return null;
}

function revisarNoFutura(fecha: string, hoy: string, permitirManiana: boolean): void {
  const limite = permitirManiana ? sumarDias(hoy, 1) : hoy;
  if (fecha > limite) {
    throw new PeruKitError("fecha_futura", `Todavía no hay tipo de cambio para ${fecha}.`);
  }
}

function elegir(
  cierres: CierreSbs[],
  fecha: string,
  regla: "sunat" | "sbs",
): CierreSbs | undefined {
  let elegido: CierreSbs | undefined;
  for (const c of cierres) {
    const sirve = regla === "sunat" ? c.fecha < fecha : c.fecha <= fecha;
    if (sirve) elegido = c;
  }
  return elegido;
}

function armar(fecha: string, cierre: CierreSbs): TipoCambio {
  return {
    fecha,
    compra: cierre.compra,
    venta: cierre.venta,
    fechaCierreSbs: cierre.fecha,
    fuente: FUENTE,
  };
}

/**
 * Tipo de cambio que corresponde usar en un día, con la regla de SUNAT:
 * el publicado ese día es el cierre SBS del día hábil anterior, y si ese día no hay publicación
 * se usa el último publicado. Sin fecha, usa el día de hoy en Lima.
 */
export async function tipoCambio(
  fecha?: FechaEntrada,
  opciones: OpcionesTipoCambio = {},
): Promise<TipoCambio> {
  const dia = fecha === undefined ? hoyEnLima() : normalizarFecha(fecha);
  revisarNoFutura(dia, hoyEnLima(), true);
  const diasAtras = opciones.diasAtras ?? 15;
  const cierres = await cierresSbs(sumarDias(dia, -diasAtras), sumarDias(dia, -1), opciones);
  const cierre = elegir(cierres, dia, "sunat");
  if (!cierre) {
    throw new PeruKitError("sin_datos", `El BCRP no tiene cierres SBS en los ${diasAtras} días antes de ${dia}.`);
  }
  return armar(dia, cierre);
}

/**
 * Cierre SBS de un día (o el último anterior si ese día no hubo). Es el dato "del día" que muestra el BCRP,
 * no el que corresponde usar en comprobantes: para eso usa `tipoCambio`.
 */
export async function tipoCambioSbs(
  fecha?: FechaEntrada,
  opciones: OpcionesTipoCambio = {},
): Promise<TipoCambio> {
  const dia = fecha === undefined ? hoyEnLima() : normalizarFecha(fecha);
  revisarNoFutura(dia, hoyEnLima(), false);
  const diasAtras = opciones.diasAtras ?? 15;
  const cierres = await cierresSbs(sumarDias(dia, -diasAtras), dia, opciones);
  const cierre = elegir(cierres, dia, "sbs");
  if (!cierre) {
    throw new PeruKitError("sin_datos", `El BCRP no tiene cierres SBS en los ${diasAtras} días hasta ${dia}.`);
  }
  return armar(dia, cierre);
}

/**
 * El tipo de cambio de cada día de un rango, con la regla de SUNAT, en una sola consulta.
 * Útil para llenar un registro de compras o ventas.
 */
export async function tipoCambioRango(
  desde: FechaEntrada,
  hasta: FechaEntrada,
  opciones: OpcionesTipoCambio = {},
): Promise<TipoCambio[]> {
  const inicio = normalizarFecha(desde);
  const fin = normalizarFecha(hasta);
  if (inicio > fin) {
    throw new PeruKitError("fecha_invalida", `La fecha inicial (${inicio}) es posterior a la final (${fin}).`);
  }
  revisarNoFutura(fin, hoyEnLima(), true);
  const diasAtras = opciones.diasAtras ?? 15;
  const cierres = await cierresSbs(sumarDias(inicio, -diasAtras), sumarDias(fin, -1), opciones);

  return diasEntre(inicio, fin).map((dia) => {
    const cierre = elegir(cierres, dia, "sunat");
    if (!cierre) {
      throw new PeruKitError("sin_datos", `El BCRP no tiene cierres SBS en los ${diasAtras} días antes de ${dia}.`);
    }
    return armar(dia, cierre);
  });
}
