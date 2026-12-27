import { validarDni, calcularDigitoDni, rucDesdeDni } from "./dni.js";
import { PeruKitError } from "./errores.js";
import { validarRuc } from "./ruc.js";
import { tipoCambio, tipoCambioSbs } from "./tipo-cambio.js";
import { VERSION } from "./version.js";

const AYUDA = `peru-kit ${VERSION}

Uso:
  peru-kit tc [AAAA-MM-DD] [--sbs] [--json]   Tipo de cambio del día (regla SUNAT). Sin fecha, hoy.
                                              --sbs muestra el cierre SBS de ese día en vez de la regla SUNAT.
  peru-kit ruc <número> [--json]              Valida un RUC y dice por qué falla.
  peru-kit dni <número> [--json]              Valida un DNI. Acepta 12345678 o 12345678-9.
  peru-kit --version
  peru-kit --help

Fuente del tipo de cambio: API pública del BCRP (serie del sistema bancario publicada por la SBS).`;

type Salida = { codigo: number; texto: string };

function etiquetaTipo(tipo: string): string {
  return tipo === "persona_juridica" ? "persona jurídica" : "persona natural";
}

export async function ejecutar(argv: string[]): Promise<Salida> {
  const banderas = new Set(argv.filter((a) => a.startsWith("--")));
  const args = argv.filter((a) => !a.startsWith("--"));
  const json = banderas.has("--json");
  const [comando, valor] = args;

  if (banderas.has("--version")) return { codigo: 0, texto: VERSION };
  if (!comando || banderas.has("--help") || comando === "ayuda") return { codigo: 0, texto: AYUDA };

  if (comando === "ruc") {
    if (valor === undefined) return { codigo: 2, texto: "Falta el número. Ejemplo: peru-kit ruc 20131312955" };
    const r = validarRuc(valor);
    if (json) return { codigo: r.valido ? 0 : 1, texto: JSON.stringify(r, null, 2) };
    if (!r.valido) return { codigo: 1, texto: `✗ RUC inválido: ${r.mensaje}` };
    const extra = r.dni ? ` · DNI ${r.dni}` : "";
    return { codigo: 0, texto: `✓ RUC válido · ${etiquetaTipo(r.tipo)}${extra}` };
  }

  if (comando === "dni") {
    if (valor === undefined) return { codigo: 2, texto: "Falta el número. Ejemplo: peru-kit dni 12345678" };
    const r = validarDni(valor);
    if (json) return { codigo: r.valido ? 0 : 1, texto: JSON.stringify(r, null, 2) };
    if (!r.valido) return { codigo: 1, texto: `✗ DNI inválido: ${r.mensaje}` };
    const { numero, letra } = calcularDigitoDni(r.dni);
    const lineas = [
      `✓ DNI con formato válido${r.digitoComprobado ? " y carácter verificador correcto" : ""}`,
      `  Carácter verificador: ${numero} o ${letra} (según la tarjeta)`,
      `  RUC 10 que le correspondería: ${rucDesdeDni(r.dni)}`,
    ];
    return { codigo: 0, texto: lineas.join("\n") };
  }

  if (comando === "tc") {
    try {
      const sbs = banderas.has("--sbs");
      const r = sbs ? await tipoCambioSbs(valor) : await tipoCambio(valor);
      if (json) return { codigo: 0, texto: JSON.stringify(r, null, 2) };
      const titulo = sbs ? `Cierre SBS ${r.fecha}` : `Tipo de cambio SUNAT ${r.fecha}`;
      const nota = r.fechaCierreSbs !== r.fecha ? ` (cierre SBS del ${r.fechaCierreSbs})` : "";
      return {
        codigo: 0,
        texto: `${titulo}${nota}\n  Compra: S/ ${r.compra.toFixed(3)}\n  Venta:  S/ ${r.venta.toFixed(3)}`,
      };
    } catch (error) {
      const mensaje = error instanceof PeruKitError ? error.message : String(error);
      return { codigo: 1, texto: `✗ ${mensaje}` };
    }
  }

  return { codigo: 2, texto: `No conozco el comando "${comando}".\n\n${AYUDA}` };
}
