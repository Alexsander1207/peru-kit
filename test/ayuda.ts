import { readFileSync } from "node:fs";
import { fechaDePeriodoBcrp } from "../src/tipo-cambio.js";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/bcrp-diciembre.json", import.meta.url), "utf8"),
) as { periods: { name: string; values: string[] }[] };

export interface Llamada {
  url: string;
}

/** Un fetch falso que responde como el BCRP, recortando la respuesta al rango pedido en la URL. */
export function fetchFalso(llamadas: Llamada[] = []): typeof fetch {
  return (async (entrada: string | URL | Request) => {
    const url = String(entrada);
    llamadas.push({ url });
    const [, desde, hasta] = /\/json\/(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})$/.exec(url) ?? [];
    const periods = fixture.periods.filter((p) => {
      const f = fechaDePeriodoBcrp(p.name)!;
      return f >= desde! && f <= hasta!;
    });
    return new Response(JSON.stringify({ ...fixture, periods }), { status: 200 });
  }) as typeof fetch;
}

export function fetchQueResponde(cuerpo: string, status = 200): typeof fetch {
  return (async () => new Response(cuerpo, { status })) as typeof fetch;
}
