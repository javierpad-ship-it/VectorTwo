import { writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { it } from "vitest";
// Solo fixtures sintéticos de tests/ (sin datos reales). Corre con `vitest.volcar.config.mjs`, no con la suite.
const RAIZ = path.resolve(__dirname, "..", "..");
const T = path.join(RAIZ, "tests");
const OUT = path.join(process.env.DIAG_DIR || path.join(os.tmpdir(), "diag-a11y"), "fix");
it("vuelca fixtures sintéticos de las pruebas como JSON", async () => {
  mkdirSync(OUT, { recursive: true });
  const w = (n: string, v: unknown) => writeFileSync(`${OUT}/${n}.json`, JSON.stringify({ data: v }));
  const intento = async (n: string, f: () => Promise<unknown>) => { try { w(n, await f()); } catch (e) { console.log("FALLO", n, String(e).slice(0, 300)); } };
  await intento("cobertura", async () => {
    const { armarCobertura } = await import("@/lib/cobertura/insumos");
    const a = await import(`${T}/cobertura.agrupacion.fixture`);
    return a.conCompradores(armarCobertura(a.entradaAg(a.OPCIONES_GHJ)).api);
  });
  await intento("cobertura-simple", async () => (await import(`${T}/cobertura.pantalla.fixture`)).apiBordes({ mias: ["a"] }));
  await intento("flujo", async () => (await import(`${T}/flujo.fixture`)).flujoEjemplo());
  await intento("huecos", async () => (await import(`${T}/flujo.fixture`)).huecosEjemplo());
  await intento("fila", async () => (await import(`${T}/flujo.fixture`)).filaDenimEjemplo());
  await intento("compras", async () => (await import(`${T}/compras.fixture`)).comprasApiEjemplo());
  await intento("mesa", async () => (await import(`${T}/mesa.pantalla.fixture`)).mesa());
  await intento("mesa-opciones", async () => (await import(`${T}/mesa.pantalla.fixture`)).opciones());
  await intento("mesa-detalle", async () => (await import(`${T}/mesa.stock.pantalla.fixture`)).detalleConStock());
  await intento("proyeccion", async () => (await import(`${T}/proyeccion.pantalla.fixture`)).respuestaProyeccion());
  await intento("proyeccion-filas", async () => (await import(`${T}/proyeccion.pantalla.fixture`)).filasDenim());
  await intento("precios", async () => (await import(`${T}/precios-objetivo.pantalla.fixture`)).tablaEjemplo());
  await intento("llegadas", async () => (await import(`${T}/llegadas.pantalla.fixture`)).llegadasEjemplo());
});
