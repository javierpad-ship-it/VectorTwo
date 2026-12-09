import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./seguimiento.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/direccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/direccion/contexto")>();
  const fx = await import("./seguimiento.fake-db");
  return { ...real, leerMaestros: async () => ({ data: fx.maestrosSeguimiento(fx.maestrosDePrueba.tiendas), respuesta: null }) };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { NextRequest } from "next/server";
import { GET as seguimientoGet } from "@/app/api/seguimiento/route";
import { vaciarCachesDireccion } from "@/lib/direccion/servicio";
import { vaciarCacheMaestros } from "@/lib/direccion/contexto";
import { conPlanVivo, planVivoPorNodo } from "@/lib/seguimiento/arbol";
import { vaciarCachesSeguimiento } from "@/lib/seguimiento/servicio";
import type { NodoSeguimientoApi, SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { estadoRol } from "./direccion.fake-db";
import { relojDePrueba } from "./direccion.soporte";
import { base, maestrosDePrueba, reiniciar, sembrar, sembrarCaso, type Fila } from "./seguimiento.fake-db";
import { CATALOGO, EN_TRABAJO, GEN_H, JEANS, POLOS, R511, REF, TIENDAS, URB } from "./seguimiento.fixture";

/**
 * 07k E2a · R29, «Plan vivo» en `GET /api/seguimiento` (§12.3.6): `plan_vivo` = Σ meses[1..12] del año de los registros activos de la viva en el nodo, con
 * la regla de segmento del plan; `delta_vivo_u = plan_vivo − plan_anual`. `null` con la referencia viva, con la viva de otro año o sin viva. Tras una
 * decisión en la viva, el Δ del nodo se mueve exactamente lo que se movieron los meses de ese registro. Base falsa del seguimiento; cifras sintéticas.
 */

const pedir = (q: Record<string, string> = {}) => new NextRequest(`http://localhost/api/seguimiento${Object.keys(q).length ? `?${new URLSearchParams(q).toString()}` : ""}`);
async function seguimiento(q: Record<string, string> = {}): Promise<SeguimientoApi> {
  const r = await seguimientoGet(pedir(q));
  const c = (await r.json()) as { data: SeguimientoApi };
  expect(r.status, JSON.stringify(c).slice(0, 300)).toBe(200);
  return c.data;
}
const nodo = (s: SeguimientoApi, ambito: NodoSeguimientoApi["ambito"], clave: string) => s.nodos.find((n) => n.ambito === ambito && n.clave === clave) as NodoSeguimientoApi;
const tabla = (t: string): Fila[] => base.tablas[t] ?? [];

/** La en trabajo pasa a ser la viva, con una copia de las filas y registros (de los dos años) de la cerrada `REF`. */
function vivaCopiaDeRef(anio = 2026): void {
  const p = tabla("proyecciones").find((x) => x.id === EN_TRABAJO) as Fila;
  Object.assign(p, { es_viva: true, anio_en_curso: anio });
  for (const f of tabla("proyeccion_filas").filter((x) => x.proyeccion_id === REF)) {
    const nuevoId = `${String(f.id).slice(0, -3)}9${String(f.id).slice(-2)}`;
    sembrar("proyeccion_filas", [{ ...f, id: nuevoId, proyeccion_id: EN_TRABAJO }]);
    const anios = tabla("proyeccion_fila_anios")
      .filter((a) => a.fila_id === f.id)
      .map((a) => ({ ...a, id: undefined, fila_id: nuevoId, anio: Number(a.anio) - 2026 + anio }));
    sembrar("proyeccion_fila_anios", anios.map(({ id: _id, ...resto }) => (void _id, resto)));
  }
}

/** Decide en la viva el registro de 2026 de la fila de Jeans: suma `mas` al último mes (y al decidido). Sube la revisión (lo que hace la guardia). */
function decidirJeansEnLaViva(mas: number): void {
  const fila = tabla("proyeccion_filas").find((f) => f.proyeccion_id === EN_TRABAJO && f.gml_id === JEANS) as Fila;
  const reg = tabla("proyeccion_fila_anios").find((a) => a.fila_id === fila.id && a.anio === 2026) as Fila;
  const meses = [...(reg.meses as number[])];
  meses[11] += mas;
  Object.assign(reg, { meses, decidido: Number(reg.decidido ?? reg.propuesto) + mas, origen: "manual" });
  const rev = tabla("proyeccion_revision").find((r) => r.proyeccion_id === EN_TRABAJO);
  if (rev) rev.revision = Number(rev.revision) + 1;
  else sembrar("proyeccion_revision", [{ proyeccion_id: EN_TRABAJO, revision: 1, cambiada_at: "2026-12-01T10:00:00.000Z" }]);
}

beforeEach(() => {
  reiniciar();
  vaciarCachesSeguimiento();
  vaciarCachesDireccion();
  vaciarCacheMaestros();
  maestrosDePrueba.tiendas = TIENDAS;
  relojDePrueba.hoy = "2026-12-05";
  estadoRol.rol = "planner";
  estadoRol.perfil = { id: "a0000008-0000-4000-8000-000000000002", email: "planner@example.com", nombre: "Planner P.", activo: true };
  sembrarCaso();
});

describe("R29: plan vivo en Seguimiento", () => {
  it("sin viva: plan_vivo y delta_vivo_u null en todos los nodos", async () => {
    const s = await seguimiento();
    expect(s.nodos.length).toBeGreaterThan(0);
    expect(s.nodos.every((n) => n.plan_vivo === null && n.delta_vivo_u === null)).toBe(true);
  });

  it("con viva del mismo año y la referencia elegida: Σ meses del año de la viva por nodo; tras una decisión, el Δ del nodo se mueve lo mismo que los meses", async () => {
    vivaCopiaDeRef();
    const antes = await seguimiento({ referencia: REF });
    expect(antes.referencia.es_viva).toBe(false);
    const jeans0 = nodo(antes, "gml", JEANS);
    const total0 = nodo(antes, "total", "total");
    expect(jeans0.plan_vivo).not.toBeNull();
    // La viva es una copia de la referencia: en un nodo cuyas filas entran todas al plan, el Δ es 0.
    expect(jeans0.delta_vivo_u).toBe(0);
    expect(total0.plan_vivo).toBe(antes.nodos.filter((n) => n.ambito === "genero").reduce((s, n) => s + (n.plan_vivo ?? 0), 0));

    decidirJeansEnLaViva(120);
    const despues = await seguimiento({ referencia: REF });
    expect(nodo(despues, "gml", JEANS).delta_vivo_u).toBe((jeans0.delta_vivo_u ?? 0) + 120);
    expect(nodo(despues, "total", "total").delta_vivo_u).toBe((total0.delta_vivo_u ?? 0) + 120);
    // Lo de otro nodo no se mueve, y el plan de la referencia tampoco.
    expect(nodo(despues, "gml", POLOS).delta_vivo_u).toBe(nodo(antes, "gml", POLOS).delta_vivo_u);
    expect(nodo(despues, "gml", JEANS).plan_anual).toBe(jeans0.plan_anual);
  });

  it("en el segmento de una tienda, solo las filas de la viva de esa tienda", async () => {
    vivaCopiaDeRef();
    const s = await seguimiento({ referencia: REF, segmento: R511 });
    const polos = nodo(s, "gml", POLOS);
    expect(polos.plan_vivo).toBe(polos.plan_anual);
    expect(nodo(s, "total", "total").plan_vivo).toBe(polos.plan_vivo);
  });

  it("con la referencia viva (la por defecto sin foto de referencia): null", async () => {
    vivaCopiaDeRef();
    const s = await seguimiento();
    expect(s.referencia.es_viva).toBe(true);
    expect(s.nodos.every((n) => n.plan_vivo === null && n.delta_vivo_u === null)).toBe(true);
  });
});

describe("R29 (regla pura): viva de otro año, segmento y nodos sin filas", () => {
  const nodoBase = (ambito: NodoSeguimientoApi["ambito"], clave: string, plan_anual: number) => ({ ambito, clave, plan_anual, plan_vivo: null, delta_vivo_u: null }) as unknown as NodoSeguimientoApi;

  it("sin mapa (la referencia es la viva, la viva es de otro año o no hay viva) → null; con mapa, un nodo sin filas en la viva vale 0", () => {
    const nodos = [nodoBase("gml", POLOS, 100), nodoBase("gml", JEANS, 50)];
    expect(conPlanVivo(nodos, null).map((n) => [n.plan_vivo, n.delta_vivo_u])).toEqual([
      [null, null],
      [null, null],
    ]);
    const vivo = planVivoPorNodo([{ gml_id: POLOS, segmento: "mismas", anual: 130 }, { gml_id: POLOS, segmento: R511, anual: 7 }, { gml_id: "fuera-del-catalogo", segmento: "mismas", anual: 999 }], CATALOGO, "red");
    expect(vivo.get(`gml|${POLOS}`)).toBe(137);
    expect(vivo.get(`genero_mundo|${GEN_H}.${URB}`)).toBe(137);
    expect(vivo.get("total|total")).toBe(137);
    expect(conPlanVivo(nodos, vivo).map((n) => [n.plan_vivo, n.delta_vivo_u])).toEqual([
      [137, 37],
      [0, -50],
    ]);
    expect(planVivoPorNodo([{ gml_id: POLOS, segmento: "mismas", anual: 130 }, { gml_id: POLOS, segmento: R511, anual: 7 }], CATALOGO, "mismas").get("total|total")).toBe(130);
  });
});
