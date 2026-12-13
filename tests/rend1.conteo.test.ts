import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteRend1 } = await import("./rend1.escenario");
  return { supabaseAdmin: () => clienteRend1() };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { reiniciarRegistro } from "./proyeccion.fake-db";
import { vaciarCachesExistentes } from "./rend1.caches";
import { AHORA, N_EQUIVALENCIAS, VIVA, base, conteo, estadoRol, get, grabar, montarRend1 } from "./rend1.escenario";
import { GRUPOS, PETICIONES, ROLES_MARCAS, goldenProyeccion as golden, pedir, rondas, rutaMarcas as marcas, type Conteo } from "./rend1.peticiones";

/**
 * REND 1 · P2 (conteo de llamadas), P8 (roles de `GET /api/marcas`) y P9 (pico de consultas en vuelo, R11), contra el «antes» de la 0.35.2 grabado
 * en P0 (`rend1.igualdad-proyeccion.golden.json`). Las cuentas salen del registro de la base falsa: una entrada por consulta ejecutada (una página
 * es una consulta; `tabla#conteo`, la cuenta `head` que acompaña a la primera página de una lectura en paralelo). Sintético.
 */

/** Las tablas de los maestros y de las filas: en caliente, ninguna se lee. */
const MAESTROS = [
  "generos",
  "mundos",
  "lineas",
  "genero_mundo_linea",
  "equivalencias",
  "agrupaciones_estacionalidad",
  "agrupaciones_marca",
  "marcas",
  "marca_gml_especial",
  "tiendas",
  "periodos_atipicos",
  "factores_volumen_atipico",
  "curvas_estacionalidad",
];

const paginas = (n: number) => Math.ceil(n / 1000);
const de = (c: Conteo, tabla: string) => c.porTabla[tabla] ?? 0;
const filasDeLaViva = () => (base.tablas.proyeccion_filas ?? []).filter((f) => f.proyeccion_id === VIVA && f.activo).length;

async function grupo(nombres: string[]): Promise<{ frio: Conteo; caliente: Conteo }> {
  vaciarCachesExistentes();
  montarRend1("planner");
  await Promise.all(nombres.map(pedir));
  const frio = conteo();
  reiniciarRegistro();
  await Promise.all(nombres.map(pedir));
  return { frio, caliente: conteo() };
}

beforeEach(() => {
  vaciarCachesExistentes();
  montarRend1("planner");
  vi.setSystemTime(AHORA);
});
afterEach(() => {
  base.demoraMs = 0;
  vi.useRealTimers();
});

describe("P2 · conteo de llamadas", () => {
  it("primera carga de Proyección (las 4 peticiones del panel a la vez): cada maestro una vez, las filas una vez, ≤ 50 % del antes", async () => {
    const antes = golden().antes.grupos.proyeccion;
    const { frio } = await grupo(GRUPOS.proyeccion);
    for (const t of ["generos", "mundos", "lineas", "genero_mundo_linea"]) expect(de(frio, t), t).toBe(1);
    // Una lectura completa de las equivalencias: sus páginas y una sola cuenta.
    expect(de(frio, "equivalencias")).toBe(paginas(N_EQUIVALENCIAS));
    expect(de(frio, "equivalencias#conteo")).toBeLessThanOrEqual(1);
    // Una lectura completa de las filas con sus años (las de la viva: base y de tienda, activas).
    expect(de(frio, "proyeccion_filas")).toBe(paginas(filasDeLaViva()));
    expect(de(frio, "proyeccion_filas#conteo")).toBeLessThanOrEqual(1);
    expect(frio.total).toBeLessThanOrEqual(antes.frio.total * 0.5);
  }, 60_000);

  it("Proyección en caliente: ninguna lectura de maestros ni de filas, ≤ 25 % del antes", async () => {
    const antes = golden().antes.grupos.proyeccion;
    const { caliente } = await grupo(GRUPOS.proyeccion);
    for (const t of [...MAESTROS, "proyeccion_filas"]) {
      expect(de(caliente, t), t).toBe(0);
      expect(de(caliente, `${t}#conteo`), `${t}#conteo`).toBe(0);
    }
    expect(caliente.total).toBeLessThanOrEqual(antes.caliente.total * 0.25);
    expect(caliente.total).toBeLessThanOrEqual(antes.frio.total * 0.25);
  }, 60_000);

  it("Seguimiento (sus 3 peticiones a la vez): el catálogo se lee una sola vez", async () => {
    const { frio, caliente } = await grupo(GRUPOS.seguimiento);
    // `cargarCatalogo` es lo único del seguimiento que lee las equivalencias y el nivel (`genero_mundo_linea`, `lineas`).
    expect(de(frio, "equivalencias")).toBe(paginas(N_EQUIVALENCIAS));
    expect(de(frio, "equivalencias#conteo")).toBeLessThanOrEqual(1);
    expect(de(frio, "genero_mundo_linea")).toBe(1);
    expect(de(frio, "lineas")).toBe(1);
    expect(frio.total).toBeLessThan(golden().antes.grupos.seguimiento.frio.total);
    for (const t of ["equivalencias", "genero_mundo_linea", "lineas"]) expect(de(caliente, t), t).toBe(0);
  }, 60_000);

  it("Maestros (árbol, marcas, agrupaciones de marca y tiendas): menos rondas que antes, y `/api/marcas` en caliente sin lecturas", async () => {
    const antes = golden().antes.grupos.maestros;
    expect(await rondas(GRUPOS.maestros)).toBeLessThan(antes.rondasFrio);
    vaciarCachesExistentes();
    montarRend1("planner");
    expect((await marcas(get("/api/marcas"))).status).toBe(200);
    reiniciarRegistro();
    expect((await marcas(get("/api/marcas"))).status).toBe(200);
    expect(conteo().total).toBe(0);
  }, 60_000);
});

describe("P8 · roles (R6): `GET /api/marcas` es una sola carga y cada rol recibe su respuesta de la 0.35.2", () => {
  it("admin, planner, gerente de compras y comprador", async () => {
    const g = golden();
    for (const rol of ROLES_MARCAS) {
      estadoRol.rol = rol;
      expect(await grabar(await marcas(get("/api/marcas"))), rol).toEqual(g.respuestas[`GET /api/marcas (${rol})`]);
    }
    // Una sola carga del estado GML para los cuatro: una lectura de las asignaciones y una del nivel.
    expect(de(conteo(), "marca_gml_especial")).toBe(1);
    expect(de(conteo(), "genero_mundo_linea")).toBe(1);
    // El comprador no ve la configuración de planificación (la misma caché, recortada después).
    expect(g.respuestas["GET /api/marcas (comprador)"].cuerpo).not.toEqual(g.respuestas["GET /api/marcas (planner)"].cuerpo);
  }, 60_000);
});

describe("P9 · concurrencia (R11): con 5 ms de demora, ninguna ruta sube su pico de consultas en vuelo en más de 3", () => {
  it("cada ruta de Proyección, Seguimiento, marcas y árbol, corrida sola", async () => {
    const antes = golden().antes.maxEnVuelo;
    for (const nombre of Object.keys(PETICIONES)) {
      vaciarCachesExistentes();
      montarRend1("planner");
      base.demoraMs = 5;
      expect((await pedir(nombre)).status, nombre).toBeLessThan(500);
      base.demoraMs = 0;
      expect(base.maxEnVuelo, nombre).toBeLessThanOrEqual(antes[nombre] + 3);
    }
  }, 120_000);
});
