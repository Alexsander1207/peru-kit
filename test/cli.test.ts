import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ejecutar } from "../src/comandos.js";
import { VERSION } from "../src/index.js";
import { fetchFalso } from "./ayuda.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("CLI", () => {
  it("la versión coincide con package.json", async () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(VERSION).toBe(pkg.version);
    expect((await ejecutar(["--version"])).texto).toBe(pkg.version);
  });

  it("muestra la ayuda sin argumentos", async () => {
    const r = await ejecutar([]);
    expect(r.codigo).toBe(0);
    expect(r.texto).toContain("peru-kit tc");
  });

  it("valida un RUC y sale con 1 si falla", async () => {
    expect(await ejecutar(["ruc", "20131312955"])).toEqual({
      codigo: 0,
      texto: "✓ RUC válido · persona jurídica",
    });
    const malo = await ejecutar(["ruc", "20131312956"]);
    expect(malo.codigo).toBe(1);
    expect(malo.texto).toContain("debería ser 5");
  });

  it("valida un DNI y muestra su RUC 10", async () => {
    const r = await ejecutar(["dni", "12345678"]);
    expect(r.codigo).toBe(0);
    expect(r.texto).toContain("RUC 10");
  });

  it("da JSON con --json", async () => {
    const r = await ejecutar(["ruc", "20131312955", "--json"]);
    expect(JSON.parse(r.texto)).toMatchObject({ valido: true });
  });

  it("muestra el tipo de cambio de un día", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T15:00:00Z"));
    vi.stubGlobal("fetch", fetchFalso());
    const r = await ejecutar(["tc", "2026-12-28"]);
    expect(r.codigo).toBe(0);
    expect(r.texto).toBe(
      "Tipo de cambio SUNAT 2026-12-28 (cierre SBS del 2026-12-24)\n  Compra: S/ 3.369\n  Venta:  S/ 3.375",
    );
  });

  it("explica el error si la fecha es mala", async () => {
    const r = await ejecutar(["tc", "mañana"]);
    expect(r.codigo).toBe(1);
    expect(r.texto).toContain("no es una fecha");
  });

  it("avisa de comandos desconocidos", async () => {
    expect((await ejecutar(["hola"])).codigo).toBe(2);
  });
});
