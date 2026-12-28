// Prueba contra la API real del BCRP. Corre primero `npm run build`.
// Uso: npm run prueba:real
import { cierresSbs, hoyEnLima, tipoCambio, tipoCambioRango } from "../dist/index.js";

const hoy = hoyEnLima();
const restar = (fecha, dias) =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);

let fallas = 0;
const revisar = (ok, texto) => {
  console.log(`${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) fallas++;
};

const cierres = await cierresSbs(restar(hoy, 20), hoy);
revisar(cierres.length >= 5, `El BCRP devolvió ${cierres.length} cierres SBS en los últimos 20 días`);
for (const c of cierres) {
  const sano = c.compra > 2.5 && c.venta < 5 && c.compra <= c.venta;
  revisar(sano, `${c.fecha}  compra ${c.compra.toFixed(3)}  venta ${c.venta.toFixed(3)}`);
}

// Una pausa entre consultas para no saturar al BCRP.
const pausa = () => new Promise((r) => setTimeout(r, 2000));
await pausa();
const rango = await tipoCambioRango(restar(hoy, 7), hoy);
console.log("\nRegla SUNAT, últimos 7 días (compara con la tabla de tipo de cambio de SUNAT):");
for (const r of rango) {
  console.log(`  ${r.fecha}  compra ${r.compra.toFixed(3)}  venta ${r.venta.toFixed(3)}  (cierre SBS ${r.fechaCierreSbs})`);
}

await pausa();
const deHoy = await tipoCambio();
revisar(deHoy.fecha === hoy, `tipoCambio() sin fecha usa hoy en Lima (${hoy})`);

// Valores que SUNAT publicó para esos días, según notas de prensa (América TV) que citan a SUNAT.
// Si coinciden, la regla "cierre SBS del día hábil anterior" está bien aplicada.
const publicadosSunat = [
  { fecha: "2025-12-23", compra: 3.36, venta: 3.372 },
  { fecha: "2025-12-26", compra: 3.359, venta: 3.369 }, // viernes después de Navidad
  { fecha: "2025-12-30", compra: 3.361, venta: 3.372 },
];
console.log("\nComparación con valores publicados por SUNAT:");
for (const esperado of publicadosSunat) {
  await pausa();
  const r = await tipoCambio(esperado.fecha);
  const igual = r.compra === esperado.compra && r.venta === esperado.venta;
  revisar(
    igual,
    `${esperado.fecha}: peru-kit ${r.compra}/${r.venta} (cierre SBS ${r.fechaCierreSbs}), SUNAT ${esperado.compra}/${esperado.venta}`,
  );
}

if (fallas > 0) {
  console.error(`\n${fallas} comprobaciones fallaron.`);
  process.exit(1);
}
console.log("\nTodo bien con la API real del BCRP.");
