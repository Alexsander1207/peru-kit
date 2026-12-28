export type CodigoError =
  | "fecha_invalida"
  | "fecha_futura"
  | "error_red"
  | "respuesta_invalida"
  | "sin_datos";

/** Error que lanzan las funciones de tipo de cambio. `codigo` sirve para decidir qué hacer sin leer el mensaje. */
export class PeruKitError extends Error {
  readonly codigo: CodigoError;
  /** Uso interno: si vale la pena reintentar la consulta. */
  reintentable = false;

  constructor(codigo: CodigoError, mensaje: string, opciones?: { cause?: unknown }) {
    super(mensaje, opciones);
    this.name = "PeruKitError";
    this.codigo = codigo;
  }
}
