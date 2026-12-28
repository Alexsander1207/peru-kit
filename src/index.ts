export { validarRuc, esRucValido, calcularDigitoRuc } from "./ruc.js";
export type { ResultadoRuc, MotivoRucInvalido, TipoContribuyente } from "./ruc.js";
export { validarDni, esDniValido, calcularDigitoDni, rucDesdeDni, dniDesdeRuc } from "./dni.js";
export type { ResultadoDni, MotivoDniInvalido } from "./dni.js";
export {
  tipoCambio,
  tipoCambioSbs,
  tipoCambioRango,
  cierresSbs,
  leerRespuestaBcrp,
  parsearJsonBcrp,
  fechaDePeriodoBcrp,
  URL_BCRP,
  SERIES_SBS,
  FUENTE,
} from "./tipo-cambio.js";
export type { TipoCambio, CierreSbs, OpcionesTipoCambio } from "./tipo-cambio.js";
export { hoyEnLima } from "./fechas.js";
export type { FechaEntrada } from "./fechas.js";
export { PeruKitError } from "./errores.js";
export type { CodigoError } from "./errores.js";
export { VERSION } from "./version.js";
