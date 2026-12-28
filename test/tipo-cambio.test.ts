import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PeruKitError,
  URL_BCRP,
  cierresSbs,
  fechaDePeriodoBcrp,
  leerRespuestaBcrp,
  tipoCambio,
  tipoCambioRango,
  tipoCambioSbs,
} from "../src/index.js";
import { fetchFalso, fetchQueResponde, type Llamada } from "./ayuda.js";

// Fija "hoy" en Lima para que las fechas de diciembre 2026 no sean futuras.
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date("2026-12-28T15:00:00Z"));

afterEach(() => vi.unstubAllGlobals());

describe("fechaDePeriodoBcrp", () => {
  it.each([
    ["26.Dic.26", "2026-12-26"],
    ["04.Set.26", "2026-09-04"],
    ["04.Sep.26", "2026-09-04"],
    ["2.Ene.97", "1997-01-02"],
    ["15.Aug.25", "2025-08-15"],
  ])("%s → %s", (nombre, fecha) => {
    expect(fechaDePeriodoBcrp(nombre)).toBe(fecha);
  });

  it("devuelve null si no entiende el nombre", () => {
    expect(fechaDePeriodoBcrp("Dic.2026")).toBeNull();
    expect(fechaDePeriodoBcrp("01.Xyz.26")).toBeNull();
  });
});

describe("leerRespuestaBcrp", () => {
  it("salta los días con n.d. y ordena por fecha", () => {
    const cierres = leerRespuestaBcrp({
      periods: [
        { name: "25.Dic.26", values: ["n.d.", "n.d."] },
        { name: "24.Dic.26", values: ["3.369", "3.375"] },
        { name: "23.Dic.26", values: ["3.371", "3.378"] },
      ],
    });
    expect(cierres).toEqual([
      { fecha: "2026-12-23", compra: 3.371, venta: 3.378 },
      { fecha: "2026-12-24", compra: 3.369, venta: 3.375 },
    ]);
  });

  it("falla si no hay periodos", () => {
    expect(() => leerRespuestaBcrp({ hola: 1 })).toThrow(PeruKitError);
  });
});

describe("cierresSbs", () => {
  it("consulta las dos series SBS en la URL oficial", async () => {
    const llamadas: Llamada[] = [];
    await cierresSbs("2026-12-01", "2026-12-24", { fetch: fetchFalso(llamadas) });
    expect(llamadas[0]!.url).toBe(`${URL_BCRP}/PD04639PD-PD04640PD/json/2026-12-01/2026-12-24`);
  });

  it("convierte un estado HTTP malo en error_red", async () => {
    await expect(
      cierresSbs("2026-12-01", "2026-12-24", { fetch: fetchQueResponde("caído", 503), reintentos: 0 }),
    ).rejects.toMatchObject({ codigo: "error_red" });
  });

  it("convierte una respuesta que no es JSON en respuesta_invalida", async () => {
    await expect(
      cierresSbs("2026-12-01", "2026-12-24", { fetch: fetchQueResponde("<html><title>Error</title></html>"), reintentos: 0 }),
    ).rejects.toMatchObject({ codigo: "respuesta_invalida" });
  });

  it("tolera caracteres sueltos después del JSON, como hace a veces el BCRP", async () => {
    // Así llega a veces: el JSON y detrás un aviso HTML del servidor que incluye llaves.
    const cuerpo =
      '{"periods":[{"name":"23.Dic.26","values":["3.489","3.497"]}]}' +
      "<br />\n<table class='xdebug-error'><tr><td>{main}( )</td><td>getBrowser(  )</td></tr></table>";
    expect(await cierresSbs("2026-12-01", "2026-12-24", { fetch: fetchQueResponde(cuerpo) })).toEqual([
      { fecha: "2026-12-23", compra: 3.489, venta: 3.497 },
    ]);
  });

  it("reintenta cuando el BCRP responde una página en vez de datos", async () => {
    vi.useRealTimers();
    let llamadas = 0;
    const buenas = fetchFalso();
    const aVeces = (async (url: string, init?: RequestInit) => {
      llamadas++;
      if (llamadas === 1) return new Response("<!DOCTYPE html><title>Espere</title>", { status: 200 });
      return buenas(url, init);
    }) as typeof fetch;
    const cierres = await cierresSbs("2026-12-20", "2026-12-24", { fetch: aVeces });
    expect(llamadas).toBe(2);
    expect(cierres.at(-1)?.fecha).toBe("2026-12-24");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T15:00:00Z"));
  }, 10_000);

  it("no reintenta un error 404", async () => {
    let llamadas = 0;
    const f = (async () => {
      llamadas++;
      return new Response("no", { status: 404 });
    }) as typeof fetch;
    await expect(cierresSbs("2026-12-20", "2026-12-24", { fetch: f })).rejects.toMatchObject({ codigo: "error_red" });
    expect(llamadas).toBe(1);
  });

  it("trata una respuesta vacía como un rango sin datos", async () => {
    expect(await cierresSbs("2026-12-01", "2026-12-24", { fetch: fetchQueResponde("") })).toEqual([]);
  });

  it("corta por tiempo", async () => {
    vi.useRealTimers();
    const lento = ((_: unknown, init?: RequestInit) =>
      new Promise((_r, rechazar) => {
        init?.signal?.addEventListener("abort", () => rechazar(new Error("abortado")));
      })) as typeof fetch;
    await expect(
      cierresSbs("2026-12-01", "2026-12-24", { fetch: lento, timeoutMs: 20 }),
    ).rejects.toMatchObject({ codigo: "error_red", message: "El BCRP tardó demasiado en responder." });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T15:00:00Z"));
  });
});

describe("tipoCambio (regla SUNAT)", () => {
  const fetch = fetchFalso();

  it("un día hábil usa el cierre del día hábil anterior", async () => {
    expect(await tipoCambio("2026-12-24", { fetch })).toEqual({
      fecha: "2026-12-24",
      compra: 3.371,
      venta: 3.378,
      fechaCierreSbs: "2026-12-23",
      fuente: "BCRP, serie TC Sistema bancario SBS (S/ por US$)",
    });
  });

  it("tras feriado y fin de semana usa el último publicado", async () => {
    const lunes = await tipoCambio("2026-12-28", { fetch });
    expect(lunes).toMatchObject({ fechaCierreSbs: "2026-12-24", venta: 3.375 });
    const sabado = await tipoCambio("2026-12-26", { fetch });
    expect(sabado.fechaCierreSbs).toBe("2026-12-24");
  });

  it("después de dos feriados seguidos sigue buscando atrás", async () => {
    // 8 y 9 de diciembre son feriados: el 10 usa el cierre del 7.
    expect((await tipoCambio("2026-12-10", { fetch })).fechaCierreSbs).toBe("2026-12-07");
  });

  it("sin fecha usa hoy en Lima", async () => {
    expect((await tipoCambio(undefined, { fetch })).fecha).toBe("2026-12-28");
  });

  it("acepta un Date y toma su día en Lima", async () => {
    // 2026-12-29 02:00 UTC todavía es 28 en Lima.
    expect((await tipoCambio(new Date("2026-12-29T02:00:00Z"), { fetch })).fecha).toBe("2026-12-28");
  });

  it("rechaza fechas que no existen o futuras", async () => {
    await expect(tipoCambio("2026-02-30", { fetch })).rejects.toMatchObject({ codigo: "fecha_invalida" });
    await expect(tipoCambio("28/12/2026", { fetch })).rejects.toMatchObject({ codigo: "fecha_invalida" });
    await expect(tipoCambio("2099-01-01", { fetch })).rejects.toMatchObject({ codigo: "fecha_futura" });
  });

  it("avisa cuando no hay cierres en la ventana", async () => {
    await expect(tipoCambio("2026-12-24", { fetch: fetchQueResponde('{"periods":[]}'), reintentos: 0 })).rejects.toMatchObject({
      codigo: "sin_datos",
    });
  });
});

describe("tipoCambioSbs", () => {
  it("usa el cierre de ese mismo día si existe", async () => {
    expect(await tipoCambioSbs("2026-12-24", { fetch: fetchFalso() })).toMatchObject({
      fechaCierreSbs: "2026-12-24",
      venta: 3.375,
    });
  });

  it("si ese día no hubo cierre, usa el anterior", async () => {
    expect((await tipoCambioSbs("2026-12-25", { fetch: fetchFalso() })).fechaCierreSbs).toBe("2026-12-24");
  });
});

describe("tipoCambioRango", () => {
  it("da un valor por cada día con una sola consulta", async () => {
    const llamadas: Llamada[] = [];
    const rango = await tipoCambioRango("2026-12-23", "2026-12-28", { fetch: fetchFalso(llamadas) });
    expect(llamadas).toHaveLength(1);
    expect(rango.map((r) => [r.fecha, r.fechaCierreSbs])).toEqual([
      ["2026-12-23", "2026-12-22"],
      ["2026-12-24", "2026-12-23"],
      ["2026-12-25", "2026-12-24"],
      ["2026-12-26", "2026-12-24"],
      ["2026-12-27", "2026-12-24"],
      ["2026-12-28", "2026-12-24"],
    ]);
  });

  it("rechaza un rango al revés", async () => {
    await expect(tipoCambioRango("2026-12-28", "2026-12-01", { fetch: fetchFalso() })).rejects.toMatchObject({
      codigo: "fecha_invalida",
    });
  });
});
