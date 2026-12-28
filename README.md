# peru-kit

[![CI](https://github.com/Alexsander1207/peru-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/Alexsander1207/peru-kit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/peru-kit.svg)](https://www.npmjs.com/package/peru-kit)
[![Licencia MIT](https://img.shields.io/npm/l/peru-kit.svg)](LICENSE)

El tipo de cambio que corresponde a cada fecha según SUNAT, sacado de la API oficial del BCRP, y validación de RUC y DNI que te dice **por qué** falla. En TypeScript, sin dependencias.

```ts
import { tipoCambio, validarRuc } from "peru-kit";

await tipoCambio("2026-12-28");
// { fecha: "2026-12-28", compra: 3.369, venta: 3.375, fechaCierreSbs: "2026-12-24", fuente: "BCRP, ..." }

validarRuc("20131312956");
// { valido: false, motivo: "digito_verificador",
//   mensaje: "El último dígito no cuadra: con estos números debería ser 5. Revisa si hay un dígito mal escrito." }
```

> Los valores de los ejemplos son ilustrativos.

## Por qué existe

Para convertir dólares a soles en un comprobante o en la contabilidad, SUNAT pide el tipo de cambio promedio ponderado publicado por la SBS, y **en los días sin publicación se usa el último publicado**. Calcular eso a mano para un sábado, un lunes o después de un feriado es donde la gente se equivoca. `peru-kit` lo hace por ti y te dice de qué día es el cierre que usó.

Los datos vienen de la [API pública del BCRP](https://estadisticas.bcrp.gob.pe/estadisticas/series/ayuda/api) (series `PD04639PD` y `PD04640PD`, tipo de cambio del sistema bancario publicado por la SBS), no de una API comercial ni de raspar páginas.

## Instalación

```bash
npm install peru-kit
```

Necesita Node 18 o superior (usa el `fetch` de Node). La validación de RUC y DNI funciona también en el navegador; el tipo de cambio depende de que el BCRP permita llamadas desde el navegador, cosa que no está comprobada, así que úsalo desde tu servidor.

## Tipo de cambio

```ts
import { tipoCambio, tipoCambioSbs, tipoCambioRango } from "peru-kit";

// El que corresponde usar ese día (regla SUNAT). Sin fecha, hoy en Lima.
const tc = await tipoCambio("2026-12-28");
tc.venta;          // 3.375
tc.fechaCierreSbs; // "2026-12-24": el 25 fue feriado y el 26 y 27 fin de semana

// El cierre SBS de ese mismo día (o el anterior si no hubo).
await tipoCambioSbs("2026-12-24");

// Un valor por cada día del rango, con una sola consulta. Útil para un registro de compras o ventas.
const diciembre = await tipoCambioRango("2026-12-01", "2026-12-31");
```

| Función | Qué devuelve |
|---|---|
| `tipoCambio(fecha?, opciones?)` | El cierre SBS del último día hábil **anterior** a la fecha: lo que SUNAT publica para ese día. |
| `tipoCambioSbs(fecha?, opciones?)` | El cierre SBS de ese día, o del último anterior si no hubo. |
| `tipoCambioRango(desde, hasta, opciones?)` | Un `TipoCambio` por cada día del rango, con la regla SUNAT. |
| `cierresSbs(desde, hasta, opciones?)` | Los cierres tal como los publica el BCRP, sin rellenar días. |

La fecha puede ser `"AAAA-MM-DD"` o un `Date` (se toma su día en hora de Lima).

Opciones: `timeoutMs` (10 000 por defecto), `signal`, `fetch` (para pruebas o proxies), `diasAtras` (cuánto buscar hacia atrás, 15 por defecto), `reintentos` (2 por defecto, por si el BCRP responde una página de error cuando recibe varias consultas seguidas) y `urlBase`.

### Errores

Las funciones de tipo de cambio lanzan `PeruKitError` con un `codigo` para que decidas qué hacer sin leer el mensaje:

```ts
import { PeruKitError, tipoCambio } from "peru-kit";

try {
  await tipoCambio("2026-12-28");
} catch (error) {
  if (error instanceof PeruKitError && error.codigo === "error_red") {
    // El BCRP no respondió: reintenta o usa tu último valor guardado.
  }
}
```

Códigos: `fecha_invalida`, `fecha_futura`, `error_red`, `respuesta_invalida`, `sin_datos`.

## RUC y DNI

Se valida sin conectarse a nada. Eso comprueba que el número esté bien formado, **no** que exista o esté activo.

```ts
import { validarRuc, validarDni, rucDesdeDni, dniDesdeRuc } from "peru-kit";

validarRuc("20131312955");
// { valido: true, ruc: "20131312955", tipo: "persona_juridica" }

validarRuc("10123456781");
// { valido: true, ruc: "10123456781", tipo: "persona_natural", dni: "12345678" }

validarDni("12345678");      // { valido: true, dni: "12345678", digitoComprobado: false }
validarDni("12345678-1");    // también comprueba el carácter verificador de la tarjeta

rucDesdeDni("12345678");     // "10123456781"
dniDesdeRuc("10123456781");  // "12345678"
```

Cuando algo falla, `motivo` te dice qué y `mensaje` lo explica en español, listo para mostrar en un formulario:

| `motivo` | Cuándo |
|---|---|
| `vacio` | No hay número. |
| `caracteres_invalidos` | Tiene letras u otros símbolos. |
| `longitud` | No tiene 11 dígitos (RUC) u 8 (DNI). |
| `prefijo` | El RUC no empieza con 10, 15, 16, 17 o 20. |
| `digito_verificador` | El último dígito no cuadra; el mensaje dice cuál debería ser. |

También están `esRucValido`, `esDniValido`, `calcularDigitoRuc` y `calcularDigitoDni` si solo quieres un `boolean` o el dígito.

> El carácter verificador del DNI usa el algoritmo que circula públicamente; RENIEC no lo publica. Trátalo como experimental.

## Desde la terminal

```bash
npx peru-kit tc              # tipo de cambio de hoy (regla SUNAT)
npx peru-kit tc 2026-12-28
npx peru-kit tc 2026-12-24 --sbs
npx peru-kit ruc 20131312955
npx peru-kit dni 12345678
```

Agrega `--json` a cualquiera para obtener la salida en JSON. Sale con código 1 si el número no es válido, para usarlo en scripts.

## Lo que no hace

- No busca nombres de personas por DNI. Esos datos son de RENIEC y son personales.
- No consulta el estado de un RUC en SUNAT (activo, habido). Podría llegar en una versión futura usando el padrón que SUNAT publica.

## Desarrollo

```bash
npm install
npm test            # pruebas con datos guardados
npm run build
npm run prueba:real # prueba contra la API real del BCRP
```

`peru-kit` no está afiliado a SUNAT, la SBS ni el BCRP. Revisa siempre el valor oficial antes de usarlo en algo que se declare.

## Licencia

MIT
