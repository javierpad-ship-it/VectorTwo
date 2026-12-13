import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso, PERFIL_FALSO } from "./curvas.fake-db";
import { estado as base, reiniciar, sembrar, type Fila } from "./proyeccion.fake-db";
import { contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./curvas.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./proyeccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/proyeccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/proyeccion/contexto")>();
  const falso = await import("./proyeccion.contexto-falso");
  return {
    ...real,
    cargarContextoCalculo: async () => ({ data: falso.contextoFalso(), respuesta: null }),
    cargarCatalogo: async () => ({ data: { catalogo: falso.catalogoFalso(), equivalencias: [], nodosDb: [], generos: [], agrupacionesEstacionalidad: [] }, respuesta: null }),
    contarCurvasObsoletas: async () => ({ data: falso.contexto.obsoletas, respuesta: null }),
    leerVentaTiendaMeses: async () => ({ data: falso.ventaTiendaFalsa(), respuesta: null }),
  };
});
vi.mock("@/lib/curvas/lectura", async (original) => {
  const real = await original<typeof import("@/lib/curvas/lectura")>();
  const falso = await import("./proyeccion.contexto-falso");
  return { ...real, calcularEfectoNino: async () => ({ data: falso.contexto.efectoNino, respuesta: null }) };
});

import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { PUT as decidirFilaRuta } from "@/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/anios/[anio]/route";
import { PUT as decidirTiendaRuta } from "@/app/api/proyeccion/proyecciones/[id]/tiendas/[tiendaId]/anios/[anio]/route";
import { GET as listarEventos } from "@/app/api/proyeccion/proyecciones/[id]/eventos/route";
import { POST as deshacerRuta } from "@/app/api/proyeccion/eventos/[eventoId]/deshacer/route";
import { construirVenta, AM, N, tiendas as tiendasFixture } from "./proyeccion.fixture";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { ListaEventosApi, ResultadoDeshacerApi, SimulacionDeshacerApi } from "@/lib/proyeccion/tipos-viva";
import { COLUMNAS_SET_REGISTRO, COLUMNAS_SET_TIENDA, TOPE_REGISTROS_DESHACER, TOPE_RESUMEN_BYTES } from "@/lib/proyeccion/deshacer-reglas";
import { limitadorDeshacer, TOPE_DESHACER_POR_MINUTO, VENTANA_DESHACER_MS } from "@/lib/proyeccion/limite-deshacer";

/**
 * 07k E2b por las rutas, con la base falsa en memoria: `POST /api/proyeccion/eventos/[eventoId]/deshacer`. La base falsa no tiene triggers: la prueba
 * escribe a mano los `proyeccion_cambios` que dejaría `historial_cambios` (0055) tras cada decisión, y `deshacer_evento_proyeccion` (0057) es un espejo
 * en memoria que comprueba lo mismo que la función (updated_at y decisión esperada → DE006, Σ meses → DE007, estado final por (tienda, año) → DE009),
 * aplica los `set` e inserta el evento. R17 (base con la base de `Y+1`, `reescalar`, `mover` sin tocar las demás filas), R19 por la ruta (tipo, lote con
 * su enlace, rampa con el criterio de `cambioLaRampa`, no_es_viva), R24 (vista_previa_vieja, repetida, ya_deshecho, códigos), R27 (`deshecho_por` y
 * `deshace` en la lista), rehacer y R31 (guard). Cifras inventadas.
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string, extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, ...extra }) }) as never;
const filasDe = (tabla: string): Fila[] => base.tablas[tabla] ?? [];
const INEXISTENTE = "00000000-0000-4000-8000-999999999999";
const DENIM_REC = `|${N.denim}||${AM.rec}`;

async function nuevaViva(): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección 2026–2027", parametros: { crecimiento_pct_defecto: 5 } }));
  expect(r.status).toBe(201);
  const id = (await leer<ProyeccionApi>(r)).data.id;
  (filasDe("proyecciones").find((p) => p.id === id) as Fila).es_viva = true;
  return id;
}

// ─── El trigger `historial_cambios` (0055) a mano ───

const CAMPOS = ["decidido", "origen", "nota", "crecimiento_pct"] as const;
const fija = (o: unknown) => o === "manual" || o === "propuesta";
let micro = 0;
const instante = () => `2026-12-01T10:00:00.${String(++micro).padStart(6, "0")}+00:00`;
type Foto = Map<string, Fila>;
const foto = (tabla: string): Foto => new Map(filasDe(tabla).map((f) => [f.id as string, { ...f }]));
const lado = (f: Fila, total: boolean) => ({
  decidido: f.decidido ?? null,
  origen: f.origen ?? null,
  nota: f.nota ?? null,
  crecimiento_pct: total ? null : (f.crecimiento_pct ?? null),
  propuesta_al_decidir: f.propuesta_al_decidir ?? null,
  vigente: (f.decidido ?? f.propuesto ?? null) as number | null,
  decidido_por_id: f.decidido_por_id ?? null,
  decidido_por_nombre: f.decidido_por_nombre ?? null,
  decision_lote_id: total ? null : (f.decision_lote_id ?? null),
});
/** Los cambios que dejaría el trigger entre dos fotos de registros y totales (con `evento_id` = `eventoId`). */
function historial(antesReg: Foto, antesTot: Foto, proyeccionId: string, eventoId: string | null) {
  const filas = new Map(filasDe("proyeccion_filas").map((f) => [f.id as string, f]));
  const creados: Fila[] = [];
  const cuando = instante();
  for (const [tabla, antes, total] of [
    ["proyeccion_fila_anios", antesReg, false],
    ["proyeccion_tiendas", antesTot, true],
  ] as const) {
    for (const ahora of filasDe(tabla)) {
      const prev = antes.get(ahora.id as string);
      if (!prev) continue;
      const cambia = CAMPOS.some((c) => (total && c === "crecimiento_pct" ? false : JSON.stringify(prev[c] ?? null) !== JSON.stringify(ahora[c] ?? null)));
      if (!cambia) continue;
      const otros = JSON.stringify(prev.nota ?? null) !== JSON.stringify(ahora.nota ?? null) || (!total && JSON.stringify(prev.crecimiento_pct ?? null) !== JSON.stringify(ahora.crecimiento_pct ?? null));
      if (!fija(prev.origen) && !fija(ahora.origen) && !otros) continue;
      const fila = total ? null : filas.get(ahora.fila_id as string);
      creados.push(
        ...sembrar("proyeccion_cambios", [
          {
            proyeccion_id: proyeccionId,
            evento_id: eventoId,
            objetivo: total ? "total_tienda" : "registro",
            fila_anio_id: total ? null : ahora.id,
            proyeccion_tienda_id: total ? ahora.id : null,
            clave: total ? null : (fila?.clave ?? null),
            tienda_id: total ? ahora.tienda_id : (fila?.tienda_id ?? null),
            anio: ahora.anio,
            antes: lado(prev, total),
            despues: lado(ahora, total),
            activo: true,
            created_at: cuando,
          },
        ])
      );
    }
  }
  return creados;
}

/** Una decisión por su ruta, con los cambios que dejaría el trigger; devuelve el evento. */
async function conHistorial(id: string, tipo: string, accion: () => Promise<Response>): Promise<Fila> {
  const reg = foto("proyeccion_fila_anios");
  const tot = foto("proyeccion_tiendas");
  const r = await accion();
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  const ev = filasDe("proyeccion_eventos").filter((e) => e.tipo === tipo).at(-1) as Fila;
  historial(reg, tot, id, ev.id as string);
  return ev;
}

// ─── El espejo de `deshacer_evento_proyeccion` (0057) ───

type Pieza = { id: string; restaura: boolean; esperado: { updated_at: string; decision?: Record<string, unknown> }; set: Record<string, unknown> };
type Payload = {
  evento: { proyeccion_id: string; deshace_evento_id: string; perfil_id: string; nota: string | null; resumen: Record<string, unknown> };
  esperado_proyeccion: { calculado_at: string | null; hasta_periodo: string };
  registros: Pieza[];
  tiendas: Pieza[];
  finales: { tienda_id: string; anio: number; forma: string; decidido: number | null; suma_fijadas: number; suma_vigente: number }[];
};
const errorDe = (code: string) => ({ data: null, error: { code, message: code, details: null, hint: null } });
const llamadas: Payload[] = [];
let reloj = 0;

function espejoDeshacer(nombre: string, args: Record<string, unknown>) {
  if (nombre !== "deshacer_evento_proyeccion") return errorDe("XX000");
  const p = args.p as Payload;
  llamadas.push(p);
  expect(Object.keys(p.esperado_proyeccion).sort()).toEqual(["calculado_at", "hasta_periodo"]);
  const proy = filasDe("proyecciones").find((x) => x.id === p.evento.proyeccion_id) as Fila;
  if (proy.calculado_at !== p.esperado_proyeccion.calculado_at || String(proy.hasta_periodo).slice(0, 10) !== p.esperado_proyeccion.hasta_periodo) return errorDe("DE006");
  const ex = filasDe("proyeccion_eventos").find((e) => e.deshace_evento_id === p.evento.deshace_evento_id);
  if (ex) return ex.perfil_id === p.evento.perfil_id && (ex.resumen as Record<string, unknown>).huella === p.evento.resumen.huella ? { data: { evento_id: ex.id, repetida: true, registros: 0, tiendas: 0 }, error: null } : errorDe("DE005");
  const tablas = [
    ["proyeccion_fila_anios", p.registros, false],
    ["proyeccion_tiendas", p.tiendas, true],
  ] as const;
  // Condiciones (paso 7): updated_at de toda pieza y, en lo que se restaura, la decisión esperada; `decision` si y solo si `restaura`.
  for (const [tabla, piezas, total] of tablas) {
    for (const x of piezas) {
      // Paso 1 (DE001): `set` dentro de la lista fija (la del contrato de la 0057, con `meses_propuestos` y `curva_origen_propuesta`).
      const lista: readonly string[] = total ? COLUMNAS_SET_TIENDA : COLUMNAS_SET_REGISTRO;
      if (Object.keys(x.set).some((k) => !lista.includes(k))) return errorDe("DE001");
      const fila = filasDe(tabla).find((f) => f.id === x.id);
      if (!fila || fila.updated_at !== x.esperado.updated_at) return errorDe("DE006");
      if (x.restaura !== (x.esperado.decision !== undefined)) return errorDe("DE001");
      if (x.restaura && Object.keys(x.set).length === 0) return errorDe("DE001");
      const d = x.esperado.decision;
      if (d) {
        if ((fila.origen ?? null) !== d.origen || (fila.nota ?? null) !== d.nota) return errorDe("DE006");
        if (!total && Number(fila.crecimiento_pct ?? NaN) !== Number(d.crecimiento_pct ?? NaN) && !(fila.crecimiento_pct == null && d.crecimiento_pct == null)) return errorDe("DE006");
        if (d.compara_decidido && (fila.decidido ?? null) !== d.decidido) return errorDe("DE006");
      }
    }
  }
  // Las (tienda, año) de las piezas de tienda = las de `finales` (I6).
  const filas = new Map(filasDe("proyeccion_filas").map((f) => [f.id as string, f]));
  const pares = new Set<string>();
  for (const x of p.registros) {
    const a = filasDe("proyeccion_fila_anios").find((f) => f.id === x.id) as Fila;
    const t = filas.get(a.fila_id as string)?.tienda_id;
    if (t) pares.add(`${t}#${a.anio}`);
  }
  for (const x of p.tiendas) {
    const t = filasDe("proyeccion_tiendas").find((f) => f.id === x.id) as Fila;
    pares.add(`${t.tienda_id}#${t.anio}`);
  }
  if ([...pares].sort().join() !== p.finales.map((f) => `${f.tienda_id}#${f.anio}`).sort().join()) return errorDe("DE001");
  // Todo registro activo de esas (tienda, año) viene en el payload.
  for (const f of p.finales) {
    for (const a of filasDe("proyeccion_fila_anios")) {
      const fila = filas.get(a.fila_id as string);
      if (fila?.tienda_id === f.tienda_id && a.anio === f.anio && a.activo && fila.activo && !p.registros.some((x) => x.id === a.id)) return errorDe("DE001");
    }
  }
  const reg = foto("proyeccion_fila_anios");
  const tot = foto("proyeccion_tiendas");
  const [nuevo] = sembrar("proyeccion_eventos", [
    { proyeccion_id: p.evento.proyeccion_id, tipo: "deshacer", deshace_evento_id: p.evento.deshace_evento_id, lote_id: null, foto_id: null, resumen: p.evento.resumen, nota: p.evento.nota, perfil_id: p.evento.perfil_id, usuario_nombre: "Javier", rol: "planner" },
  ]);
  let escritos = 0;
  for (const [tabla, piezas] of tablas) {
    for (const x of piezas) {
      if (Object.keys(x.set).length === 0) continue;
      const fila = filasDe(tabla).find((f) => f.id === x.id) as Fila;
      Object.assign(fila, x.set, x.restaura ? { evento_id: nuevo.id } : {});
      fila.updated_at = `2026-12-02T10:00:${String(++reloj).padStart(2, "0")}.000001+00:00`;
      escritos += 1;
      if (tabla === "proyeccion_fila_anios" && Array.isArray(fila.meses)) {
        const suma = (fila.meses as number[]).reduce((s, m) => s + Number(m), 0);
        if (Math.round(suma) !== Number(fila.decidido ?? fila.propuesto ?? 0)) {
          Object.assign(fila, reg.get(x.id));
          return errorDe("DE007");
        }
      }
    }
  }
  // Poscondición (paso 11): el estado final de cada (tienda, año).
  for (const f of p.finales) {
    const total = filasDe("proyeccion_tiendas").find((t) => t.tienda_id === f.tienda_id && t.anio === f.anio && t.activo);
    let fijadas = 0;
    let vigente = 0;
    for (const a of filasDe("proyeccion_fila_anios")) {
      const fila = filas.get(a.fila_id as string);
      if (fila?.tienda_id !== f.tienda_id || a.anio !== f.anio || !a.activo || !fila.activo) continue;
      if (a.origen === "manual" && a.decidido != null) fijadas += Number(a.decidido);
      vigente += Number(a.decidido ?? a.propuesto ?? 0);
    }
    if ((total?.decidido ?? null) !== f.decidido || fijadas !== f.suma_fijadas || vigente !== f.suma_vigente || (f.forma === "mover" && f.decidido !== null && fijadas > f.decidido)) {
      throw new Error(`DE009 ${f.tienda_id}#${f.anio}: total ${total?.decidido} fijadas ${fijadas} vigente ${vigente} · plan ${JSON.stringify(f)}`);
    }
  }
  historial(reg, tot, p.evento.proyeccion_id, nuevo.id as string);
  return { data: { evento_id: nuevo.id, repetida: false, registros: escritos, tiendas: 0 }, error: null };
}

const deshacer = (eventoId: string, cuerpo: unknown) => deshacerRuta(enviar("POST", `/eventos/${eventoId}/deshacer`, cuerpo), { params: Promise.resolve({ eventoId }) } as never);
async function simular(eventoId: string) {
  const r = await deshacer(eventoId, { simular: true });
  const c = await leer<SimulacionDeshacerApi>(r);
  expect(r.status, JSON.stringify(c)).toBe(200);
  return c.data;
}
async function escribir(eventoId: string, huella: string, nota?: string) {
  const r = await deshacer(eventoId, { simular: false, huella, ...(nota ? { nota } : {}) });
  const c = await leer<ResultadoDeshacerApi>(r);
  expect(r.status, JSON.stringify(c)).toBe(201);
  return c.data;
}
const registro = (clave: string, anio: number) => {
  const fila = filasDe("proyeccion_filas").find((f) => f.clave === clave && f.activo) as Fila;
  return filasDe("proyeccion_fila_anios").find((a) => a.fila_id === fila.id && a.anio === anio && a.activo) as Fila;
};
const putFila = (id: string, clave: string, anio: number, cuerpo: unknown) => {
  const fila = filasDe("proyeccion_filas").find((f) => f.clave === clave && f.activo) as Fila;
  return decidirFilaRuta(enviar("PUT", "/x", cuerpo), ctx(id, { filaId: fila.id as string, anio: String(anio) }));
};
const putTienda = (id: string, tienda: string, anio: number, cuerpo: unknown) => decidirTiendaRuta(enviar("PUT", "/x", cuerpo), ctx(id, { tiendaId: tienda, anio: String(anio) }));
const decisionDe = (a: Fila) => ({ decidido: a.decidido ?? null, origen: a.origen ?? null, propuesto: a.propuesto ?? null, nota: a.nota ?? null });

beforeEach(() => {
  limitadorDeshacer.reiniciar();
  reiniciar();
  reiniciarContexto();
  estadoFalso.rol = "planner";
  llamadas.length = 0;
  micro = 0;
  base.rpcViva = espejoDeshacer;
  base.venta = (args) => {
    const v = construirVenta(contexto.hechos, tiendasFixture(), { detalle: args.p_tiendas_detalle, hasta: "2026-09", desdeW12: args.p_desde_w12.slice(0, 7) });
    const nodos = new Set(args.p_gml_ids);
    return {
      filas: v.filas.filter((f) => nodos.has(f.gml_id)),
      por_tienda: v.por_tienda.filter((f) => nodos.has(f.gml_id)),
      equivalencias: v.equivalencias.filter((f) => nodos.has(f.gml_id)),
      detalle_w12: v.detalle_w12.filter((f) => nodos.has(f.gml_id)),
      disponibilidad: v.disponibilidad.filter((f) => nodos.has(f.gml_id)),
      cargas: v.cargas,
    };
  };
});
afterEach(() => vi.restoreAllMocks());

describe("R17: deshacer una decisión de fila base", () => {
  it("simular → vuelve a «sin decidir»; escribir → restaura «antes» exacto; la lista muestra deshecho_por y deshace; el reintento es repetida", async () => {
    const id = await nuevaViva();
    const antes = decisionDe(registro(DENIM_REC, 2027));
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual", nota: "a mano" }));
    expect(registro(DENIM_REC, 2027).decidido).toBe(5000);

    const sim = await simular(ev.id as string);
    expect(sim.es_rehacer).toBe(false);
    expect(sim.no_restaurables).toEqual([]);
    expect(sim.restaurables).toHaveLength(1);
    const u = sim.restaurables[0];
    expect(u).toMatchObject({ forma: "base", clave: DENIM_REC, tienda_id: null, anio: 2027, total_tienda: null, reescala_filas: 0 });
    expect(u.registros[0].ahora).toMatchObject({ decidido: 5000, origen: "manual", nota: "a mano" });
    expect(u.registros[0].vuelve_a).toMatchObject({ decidido: null, origen: null, nota: null, vigente: antes.propuesto });
    expect(sim.resumen).toEqual({ registros: 1, tiendas: 0, delta_por_anio: [{ anio: 2027, delta_u: Number(antes.propuesto) - 5000 }] });
    expect(sim.huella).toMatch(/^[0-9a-f]{64}$/);
    expect(sim.evento).toMatchObject({ id: ev.id, deshacible: true, es_rehacer: false });
    expect(llamadas).toHaveLength(0);

    const res = await escribir(ev.id as string, sim.huella, "me equivoqué");
    expect(res.repetida).toBe(false);
    expect(decisionDe(registro(DENIM_REC, 2027))).toEqual(antes);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].evento).toMatchObject({ deshace_evento_id: ev.id, perfil_id: "99999999-9999-4999-8999-999999999999", nota: "me equivoqué" });
    expect(llamadas[0].evento.resumen).toMatchObject({ huella: sim.huella, unidades: [{ forma: "base", anio: 2027, clave: DENIM_REC, tienda_id: null }] });
    expect(res.evento).toMatchObject({ tipo: "deshacer", deshace: { id: ev.id, tipo: "decision" }, deshacible: true, es_rehacer: true });
    expect(res.deshecho).toMatchObject({ id: ev.id, deshacible: false, motivo_no_deshacible: "ya_deshecho", deshecho_por: { id: res.evento.id, usuario_nombre: "Javier" } });
    expect(res.resumen).toEqual(sim.resumen);

    // R27: la lista de eventos con deshecho_por y deshace.
    const lista = (await leer<ListaEventosApi>(await listarEventos(new NextRequest(`${URL_BASE}/x?grupo=decisiones`), ctx(id)))).data.eventos;
    expect(lista.find((e) => e.id === ev.id)).toMatchObject({ deshecho_por: { id: res.evento.id }, deshacible: false });
    expect(lista.find((e) => e.id === res.evento.id)).toMatchObject({ deshace: { id: ev.id }, es_rehacer: true, deshacible: true });

    // I3: el reintento de red del mismo usuario con la misma huella → 201 repetida, sin llamar otra vez a la función.
    const otra = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect(otra.status).toBe(201);
    expect((await leer<ResultadoDeshacerApi>(otra)).data).toMatchObject({ repetida: true, evento: { id: res.evento.id } });
    expect(llamadas).toHaveLength(1);
    // Otra huella, o simular: 409 ya_deshecho con quién lo deshizo.
    const ya = await deshacer(ev.id as string, { simular: false, huella: "0".repeat(64) });
    expect(ya.status).toBe(409);
    expect(await leer(ya)).toMatchObject({ codigo: "ya_deshecho", deshecho_por: { id: res.evento.id, usuario_nombre: "Javier" } });
    expect((await deshacer(ev.id as string, { simular: true })).status).toBe(409);
    // Otro usuario con la misma huella: 409 ya_deshecho.
    (filasDe("proyeccion_eventos").find((e) => e.id === res.evento.id) as Fila).perfil_id = INEXISTENTE;
    const otroUsuario = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect(otroUsuario.status).toBe(409);
    expect((await leer(otroUsuario)).codigo).toBe("ya_deshecho");
  });

  it("rehacer = deshacer el deshacer: vuelve la decisión y el rehacer queda como el último deshacible de la cadena", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const d1 = await escribir(ev.id as string, (await simular(ev.id as string)).huella);
    const sim = await simular(d1.evento.id);
    expect(sim.es_rehacer).toBe(true);
    expect(sim.restaurables[0].registros[0].vuelve_a).toMatchObject({ decidido: 5000, origen: "manual", decidido_por_nombre: "Javier" });
    const d2 = await escribir(d1.evento.id, sim.huella);
    expect(decisionDe(registro(DENIM_REC, 2027))).toMatchObject({ decidido: 5000, origen: "manual" });
    expect(d2.deshecho).toMatchObject({ id: d1.evento.id, deshacible: false, motivo_no_deshacible: "ya_deshecho" });
    expect(d2.evento).toMatchObject({ deshacible: true, es_rehacer: true, deshace: { id: d1.evento.id, tipo: "deshacer" } });
  });

  it("una decisión del año en curso: al deshacerla se rehace también la propuesta de Y+1 de la fila (B2)", async () => {
    const id = await nuevaViva();
    const y = registro(DENIM_REC, 2026);
    const antesY1 = decisionDe(registro(DENIM_REC, 2027));
    const cifra = Number(y.propuesto) + 400;
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2026, { decidido: cifra, origen: "manual" }));
    expect(registro(DENIM_REC, 2027).propuesto).not.toBe(antesY1.propuesto);
    const sim = await simular(ev.id as string);
    expect(sim.restaurables[0]).toMatchObject({ forma: "base", anio: 2026 });
    expect(sim.resumen.delta_por_anio.map((d) => d.anio)).toEqual([2026, 2027]);
    await escribir(ev.id as string, sim.huella);
    expect(decisionDe(registro(DENIM_REC, 2026))).toMatchObject({ decidido: null, origen: null });
    expect(registro(DENIM_REC, 2027).propuesto).toBe(antesY1.propuesto);
    const pieza = llamadas[0].registros.find((x) => x.id === registro(DENIM_REC, 2027).id);
    expect(pieza).toMatchObject({ restaura: false });
    expect(pieza?.esperado).not.toHaveProperty("decision");
  });

  it("R23: cambiado después por otra decisión → no restaurable con quién; escribir responde nada_que_deshacer", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5200, origen: "manual" }));
    const sim = await simular(ev.id as string);
    expect(sim.restaurables).toEqual([]);
    expect(sim.no_restaurables).toEqual([expect.objectContaining({ objetivo: "registro", clave: DENIM_REC, anio: 2027, motivo: "cambiado_despues", por: "Javier" })]);
    const r = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("nada_que_deshacer");
  });
});

describe("R17: deshacer una decisión de tienda", () => {
  it("reescalar: el total vuelve a «sin decidir» y sus filas se reescalan; finales cuadran con el espejo de la función (DE009)", async () => {
    const id = await nuevaViva();
    const antesTot = { ...(filasDe("proyeccion_tiendas").find((t) => t.tienda_id === "T4" && t.anio === 2027 && t.activo) as Fila) };
    const filasT4 = filasDe("proyeccion_filas").filter((f) => f.tienda_id === "T4" && f.activo).map((f) => f.id);
    const antesRegs = new Map(filasDe("proyeccion_fila_anios").filter((a) => filasT4.includes(a.fila_id) && a.activo).map((a) => [a.id, decisionDe(a)]));
    expect(antesRegs.size).toBeGreaterThan(0);
    const ev = await conHistorial(id, "decision_tienda", () => putTienda(id, "T4", 2027, { decidido: 9000, origen: "manual" }));
    const sim = await simular(ev.id as string);
    expect(sim.restaurables).toHaveLength(1);
    const u = sim.restaurables[0];
    expect(u).toMatchObject({ forma: "reescalar", tienda_id: "T4", anio: 2027, clave: null });
    expect(u.total_tienda?.ahora.decidido).toBe(9000);
    expect(u.total_tienda?.vuelve_a).toMatchObject({ decidido: antesTot.decidido ?? null, origen: antesTot.origen ?? null });
    expect(sim.resumen.tiendas).toBe(1);
    await escribir(ev.id as string, sim.huella);
    expect(llamadas[0].finales.map((f) => [f.tienda_id, f.anio, f.forma])).toEqual([["T4", 2027, "reescalar"]]);
    const tot = filasDe("proyeccion_tiendas").find((t) => t.id === antesTot.id) as Fila;
    expect(decisionDe(tot)).toEqual(decisionDe(antesTot));
    for (const [rid, d] of antesRegs) expect(decisionDe(filasDe("proyeccion_fila_anios").find((a) => a.id === rid) as Fila), String(rid)).toEqual(d);
  });

  it("mover: deshacer una fila de tienda que movió el total devuelve fila y total sin tocar las demás filas", async () => {
    const id = await nuevaViva();
    await conHistorial(id, "decision_tienda", () => putTienda(id, "T4", 2027, { decidido: 9000, origen: "manual" }));
    const filasT4 = filasDe("proyeccion_filas").filter((f) => f.tienda_id === "T4" && f.activo);
    expect(filasT4.length).toBeGreaterThan(1);
    const [objetivo, ...resto] = filasT4;
    const antesObj = decisionDe(registro(objetivo.clave as string, 2027));
    const antesResto = resto.map((f) => decisionDe(registro(f.clave as string, 2027)));
    const totalId = (filasDe("proyeccion_tiendas").find((t) => t.tienda_id === "T4" && t.anio === 2027 && t.activo) as Fila).id;
    const ev = await conHistorial(id, "decision", () => putFila(id, objetivo.clave as string, 2027, { decidido: Number(antesObj.decidido ?? 0) + 300, origen: "manual" }));
    expect((filasDe("proyeccion_tiendas").find((t) => t.id === totalId) as Fila).decidido).toBe(9300);
    const sim = await simular(ev.id as string);
    expect(sim.restaurables[0]).toMatchObject({ forma: "mover", tienda_id: "T4", reescala_filas: 0 });
    expect(sim.restaurables[0].total_tienda?.vuelve_a.decidido).toBe(9000);
    await escribir(ev.id as string, sim.huella);
    expect((filasDe("proyeccion_tiendas").find((t) => t.id === totalId) as Fila).decidido).toBe(9000);
    expect(decisionDe(registro(objetivo.clave as string, 2027))).toEqual(antesObj);
    expect(resto.map((f) => decisionDe(registro(f.clave as string, 2027)))).toEqual(antesResto);
    // Las demás filas van en el payload (bloquean y comparan, I6) sin decisión que escribir.
    for (const f of resto) {
      const pieza = llamadas[0].registros.find((x) => x.id === registro(f.clave as string, 2027).id);
      expect(pieza?.restaura).toBe(false);
      expect(pieza?.set).not.toHaveProperty("decidido");
    }
  });
});

describe("R19 y R31 por la ruta: qué no se deshace", () => {
  const evento = (id: string, o: Record<string, unknown>) =>
    sembrar("proyeccion_eventos", [{ proyeccion_id: id, usuario_nombre: "Javier", rol: "planner", nota: null, lote_id: null, deshace_evento_id: null, foto_id: null, resumen: {}, ...o }])[0].id as string;

  it("guard: sin sesión 401 y comprador 403 antes de nada; 404 con un id que no existe o no es uuid", async () => {
    estadoFalso.rol = "sin_sesion";
    expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(401);
    estadoFalso.rol = "comprador";
    expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(403);
    estadoFalso.rol = "planner";
    const r = await deshacer(INEXISTENTE, { simular: true });
    expect(r.status).toBe(404);
    expect((await leer(r)).codigo).toBe("evento_no_encontrado");
    const r2 = await deshacer("no-uuid", { simular: true });
    expect(r2.status).toBe(404);
    expect((await leer(r2)).codigo).toBe("evento_no_encontrado");
  });

  it("cuerpo: sin huella al escribir 400; campos de más 400", async () => {
    const id = await nuevaViva();
    const ev = evento(id, { tipo: "decision" });
    expect((await deshacer(ev, { simular: false })).status).toBe(400);
    expect((await deshacer(ev, { simular: true, otro: 1 })).status).toBe(400);
    expect((await deshacer(ev, { simular: false, huella: "corta" })).status).toBe(400);
  });

  it("no_es_viva (foto, en preparación) antes que el tipo; tipo de cálculo → no_deshacible; lote → usar_deshacer_del_lote con su enlace", async () => {
    const id = await nuevaViva();
    const calc = evento(id, { tipo: "recalcular" });
    const r = await deshacer(calc, { simular: true });
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "no_deshacible", motivo: "tipo" });
    const lote = evento(id, { tipo: "lote_aprobacion", lote_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", resumen: { tipo_lote: "aprobar", anio: 2027, filas: 3 } });
    const rl = await deshacer(lote, { simular: true });
    expect(rl.status).toBe(409);
    expect(await leer(rl)).toMatchObject({ codigo: "usar_deshacer_del_lote", enlace: "/planificacion/proyeccion?pestana=aprobacion&lote=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" });
    (filasDe("proyecciones").find((p) => p.id === id) as Fila).es_viva = false;
    const rv = await deshacer(calc, { simular: true });
    expect(rv.status).toBe(409);
    expect((await leer(rv)).codigo).toBe("no_es_viva");
  });

  it("rampa con el criterio de cambioLaRampa: cambió → no_deshacible (rampa); reenviada igual (rampa_despues null) no lo impide", async () => {
    const id = await nuevaViva();
    const cambio = evento(id, { tipo: "decision_tienda", resumen: { tienda_id: "T4", anio: 2027, rampa: true, solo_rampa: true, rampa_antes: [1], rampa_despues: [0.5, 1] } });
    const r = await deshacer(cambio, { simular: true });
    expect(r.status).toBe(409);
    expect(await leer(r)).toMatchObject({ codigo: "no_deshacible", motivo: "rampa" });
    const igual = evento(id, { tipo: "decision_tienda", resumen: { tienda_id: "T4", anio: 2027, rampa: true, solo_rampa: true, rampa_antes: [1], rampa_despues: null } });
    const ri = await deshacer(igual, { simular: true });
    expect(ri.status).toBe(409);
    expect((await leer(ri)).codigo).toBe("nada_que_deshacer");
  });

  it("cálculo en curso → 409 calculo_en_curso; un evento sin cambios → 409 nada_que_deshacer", async () => {
    const id = await nuevaViva();
    const ev = evento(id, { tipo: "decision" });
    expect((await leer(await deshacer(ev, { simular: true }))).codigo).toBe("nada_que_deshacer");
    (filasDe("proyecciones").find((p) => p.id === id) as Fila).calculando_desde = new Date().toISOString();
    const r = await deshacer(ev, { simular: true });
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("calculo_en_curso");
  });
});

describe("R24: la escritura", () => {
  it("vista_previa_vieja si la huella no es la del plan de ahora; nada se escribe", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const r = await deshacer(ev.id as string, { simular: false, huella: "f".repeat(64) });
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("vista_previa_vieja");
    expect(llamadas).toHaveLength(0);
    expect(registro(DENIM_REC, 2027).decidido).toBe(5000);
  });

  it("la huella cambia si algo cambió entre la vista previa y la confirmación (aplicar curva: updated_at)", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const sim = await simular(ev.id as string);
    registro(DENIM_REC, 2027).updated_at = "2026-12-03T00:00:00.000001+00:00";
    const r = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect((await leer(r)).codigo).toBe("vista_previa_vieja");
  });

  it("códigos de la función: DE006 → 409 datos_cambiaron, 40P01/55P03 → 409 operacion_cruzada, DE008 → 403, DE009/DE001/DE007 → 500", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const { huella } = await simular(ev.id as string);
    const errores = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const [code, status, codigo] of [
      ["DE006", 409, "datos_cambiaron"],
      ["40P01", 409, "operacion_cruzada"],
      ["55P03", 409, "operacion_cruzada"],
      ["DE008", 403, "perfil_no_valido"],
      ["DE005", 409, "ya_deshecho"],
      ["DE002", 409, "no_es_viva"],
      ["DE009", 500, "tienda_descuadrada"],
      ["DE001", 500, "payload_invalido"],
      ["DE007", 500, "meses_descuadrados"],
    ] as const) {
      base.rpcViva = () => errorDe(code);
      const r = await deshacer(ev.id as string, { simular: false, huella });
      expect(r.status, code).toBe(status);
      const c = await leer(r);
      expect(c.codigo, code).toBe(codigo);
      expect(c.error, code).toBeTruthy();
    }
    // Solo los errores del planificador van al log.
    expect(errores.mock.calls.filter((x) => String(x[0]).includes("deshacer"))).toHaveLength(3);
    expect(registro(DENIM_REC, 2027).decidido).toBe(5000);
  });
});

describe("QA E2b: arreglos del plan por la ruta", () => {
  const reparto = (t: number) => Array.from({ length: 12 }, (_, i) => Math.floor(t / 12) + (i < t % 12 ? 1 : 0));
  const suma = (m: unknown) => (m as number[]).reduce((a, b) => a + Number(b), 0);
  const filaDeTienda = (tienda: string, anio: number, conPropuesta: boolean) =>
    filasDe("proyeccion_filas")
      .filter((f) => f.tienda_id === tienda && f.activo)
      .find((f) => {
        const a = filasDe("proyeccion_fila_anios").find((x) => x.fila_id === f.id && x.anio === anio && x.activo);
        return a !== undefined && (Number(a.propuesto ?? 0) > 0) === conPropuesta;
      }) as Fila;
  const totalDe = (tienda: string, anio: number) => filasDe("proyeccion_tiendas").find((t) => t.tienda_id === tienda && t.anio === anio && t.activo) as Fila;

  it("H1: un recálculo dejó meses_propuestos (curva nueva) entre el evento y el deshacer → al reescribir meses quedan nulos y Σ meses = lo vigente", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    // El recálculo con otra curva no cambia la decisión (no deja cambio) pero guarda el reparto nuevo de 5 000 en meses_propuestos (regla 41 / I8).
    const r = registro(DENIM_REC, 2027);
    Object.assign(r, { meses_propuestos: [900, 900, 900, 300, 300, 300, 200, 200, 250, 250, 250, 250], curva_origen_propuesta: [], avisos: ["curva_cambio"] });
    expect(suma(r.meses_propuestos)).toBe(5000);
    const sim = await simular(ev.id as string);
    await escribir(ev.id as string, sim.huella);
    const pieza = llamadas[0].registros.find((x) => x.id === r.id);
    expect(pieza?.set).toHaveProperty("meses");
    expect(pieza?.set).toMatchObject({ meses_propuestos: null, curva_origen_propuesta: null });
    expect(pieza?.set.avisos).not.toContain("curva_cambio");
    const tras = registro(DENIM_REC, 2027);
    expect(tras.meses_propuestos).toBeNull();
    expect(tras.curva_origen_propuesta).toBeNull();
    expect(tras.avisos).not.toContain("curva_cambio");
    expect(suma(tras.meses)).toBe(Number(tras.decidido ?? tras.propuesto));
  });

  it("H1: sin meses reescritos (solo cambia el crecimiento) no se tocan meses_propuestos", async () => {
    const id = await nuevaViva();
    await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual", crecimiento_pct: 7 }));
    const r = registro(DENIM_REC, 2027);
    Object.assign(r, { meses_propuestos: reparto(5000).reverse(), curva_origen_propuesta: [], avisos: ["curva_cambio"] });
    const sim = await simular(ev.id as string);
    expect(sim.restaurables).toHaveLength(1);
    await escribir(ev.id as string, sim.huella);
    const pieza = llamadas[0].registros.find((x) => x.id === r.id);
    expect(pieza?.set).not.toHaveProperty("meses");
    expect(pieza?.set).not.toHaveProperty("meses_propuestos");
    expect(registro(DENIM_REC, 2027).meses_propuestos).toEqual(reparto(5000).reverse());
  });

  it("H2: «mover» en Y con el total de Y+1 decidido y sus fijadas por encima: se restaura y solo el final de Y lleva forma mover", async () => {
    const id = await nuevaViva();
    await conHistorial(id, "decision_tienda", () => putTienda(id, "T9", 2027, { decidido: 500, origen: "manual" }));
    await conHistorial(id, "decision_tienda", () => putTienda(id, "T9", 2026, { decidido: 1000, origen: "manual" }));
    // Estado legítimo que el deshacer no crea: una fila de T9 fijada a mano en 2027 por encima del total de 2027.
    const fijada = registro(filaDeTienda("T9", 2027, false).clave as string, 2027);
    Object.assign(fijada, { decidido: 700, origen: "manual", propuesta_al_decidir: 0, meses: reparto(700), decidido_at: "2026-12-01T09:00:00Z", decidido_por_nombre: "Javier" });
    expect(Number(totalDe("T9", 2027).decidido)).toBe(500);
    const objetivo = filaDeTienda("T9", 2026, true);
    const antes = decisionDe(registro(objetivo.clave as string, 2026));
    const ev = await conHistorial(id, "decision", () => putFila(id, objetivo.clave as string, 2026, { decidido: Number(antes.decidido ?? 0) + 300, origen: "manual" }));
    expect(Number(totalDe("T9", 2026).decidido)).toBe(1300);
    const sim = await simular(ev.id as string);
    expect(sim.no_restaurables).toEqual([]);
    expect(sim.restaurables[0]).toMatchObject({ forma: "mover", tienda_id: "T9", anio: 2026 });
    await escribir(ev.id as string, sim.huella);
    expect(llamadas[0].finales.map((f) => [f.tienda_id, f.anio, f.forma])).toEqual([
      ["T9", 2026, "mover"],
      ["T9", 2027, "reescalar"],
    ]);
    expect(Number(totalDe("T9", 2026).decidido)).toBe(1000);
    expect(decisionDe(registro(objetivo.clave as string, 2026))).toEqual(antes);
    expect(registro(fijada_clave(), 2027)).toMatchObject({ decidido: 700, origen: "manual" });
    function fijada_clave() {
      return (filasDe("proyeccion_filas").find((f) => f.id === fijada.fila_id) as Fila).clave as string;
    }
  });

  it("H2: «mover» sigue sin restaurarse si las fijadas pasan del total del año que se mueve", async () => {
    const id = await nuevaViva();
    await conHistorial(id, "decision_tienda", () => putTienda(id, "T4", 2027, { decidido: 9000, origen: "manual" }));
    const [objetivo, otra] = filasDe("proyeccion_filas").filter((f) => f.tienda_id === "T4" && f.activo);
    const antesObj = decisionDe(registro(objetivo.clave as string, 2027));
    const ev = await conHistorial(id, "decision", () => putFila(id, objetivo.clave as string, 2027, { decidido: Number(antesObj.decidido ?? 0) + 300, origen: "manual" }));
    // Después (sin cambio registrado, a mano en la base): otra fila fijada por encima del total al que volvería.
    Object.assign(registro(otra.clave as string, 2027), { decidido: 9500, origen: "manual", meses: reparto(9500) });
    const sim = await simular(ev.id as string);
    expect(sim.restaurables).toEqual([]);
    expect(sim.no_restaurables[0]).toMatchObject({ objetivo: "total_tienda", motivo: "regla" });
  });

  it("H8 / R23: un registro inactivo (base y de tienda) → motivo inactivo; cambios inactivos → no cuentan", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    registro(DENIM_REC, 2027).activo = false;
    const sim = await simular(ev.id as string);
    expect(sim.restaurables).toEqual([]);
    expect(sim.no_restaurables).toEqual([expect.objectContaining({ objetivo: "registro", clave: DENIM_REC, anio: 2027, motivo: "inactivo" })]);

    await conHistorial(id, "decision_tienda", () => putTienda(id, "T4", 2027, { decidido: 9000, origen: "manual" }));
    const [objetivo] = filasDe("proyeccion_filas").filter((f) => f.tienda_id === "T4" && f.activo);
    const reg = registro(objetivo.clave as string, 2027);
    const evT = await conHistorial(id, "decision", () => putFila(id, objetivo.clave as string, 2027, { decidido: Number(reg.decidido ?? 0) + 300, origen: "manual" }));
    reg.activo = false;
    const simT = await simular(evT.id as string);
    expect(simT.restaurables).toEqual([]);
    expect(simT.no_restaurables).toEqual([expect.objectContaining({ objetivo: "registro", tienda_id: "T4", anio: 2027, motivo: "inactivo" })]);
    reg.activo = true;

    // Los cambios del evento desactivados (un recálculo): el evento ya no tiene nada que deshacer.
    for (const c of filasDe("proyeccion_cambios").filter((x) => x.evento_id === evT.id)) c.activo = false;
    const r = await deshacer(evT.id as string, { simular: true });
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("nada_que_deshacer");
  });

  it("R17: «solo crecimiento» repone el crecimiento nulo y rehace la propuesta de Y+1, sin tocar la decisión", async () => {
    const id = await nuevaViva();
    const antes = { ...registro(DENIM_REC, 2027) };
    expect(antes.crecimiento_pct ?? null).toBeNull();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { crecimiento_pct: 30 }));
    expect(Number(registro(DENIM_REC, 2027).crecimiento_pct)).toBe(30);
    expect(registro(DENIM_REC, 2027).propuesto).not.toBe(antes.propuesto);
    const sim = await simular(ev.id as string);
    expect(sim.restaurables[0].registros[0].vuelve_a).toMatchObject({ crecimiento_pct: null, decidido: null, vigente: antes.propuesto });
    await escribir(ev.id as string, sim.huella);
    const tras = registro(DENIM_REC, 2027);
    expect(tras.crecimiento_pct ?? null).toBeNull();
    expect(tras.propuesto).toBe(antes.propuesto);
    expect(decisionDe(tras)).toEqual(decisionDe(antes));
    expect(suma(tras.meses)).toBe(Number(tras.propuesto));
  });

  it("R17: una propuesta aceptada vuelve con SU cifra aunque hoy la propuesta sea otra", async () => {
    const id = await nuevaViva();
    await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { origen: "propuesta" }));
    const aceptada = decisionDe(registro(DENIM_REC, 2027));
    expect(aceptada.origen).toBe("propuesta");
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    // Un recálculo cambió la propuesta de hoy (sin cambiar la decisión: no deja cambio).
    registro(DENIM_REC, 2027).propuesto = Number(aceptada.decidido) + 123;
    const sim = await simular(ev.id as string);
    expect(sim.restaurables[0].registros[0].vuelve_a).toMatchObject({ decidido: aceptada.decidido, origen: "propuesta" });
    await escribir(ev.id as string, sim.huella);
    const tras = registro(DENIM_REC, 2027);
    expect(tras).toMatchObject({ decidido: aceptada.decidido, origen: "propuesta", propuesto: Number(aceptada.decidido) + 123 });
    expect(suma(tras.meses)).toBe(Number(aceptada.decidido));
  });

  it("R19: una foto (foto_motivo) o la cierre_anio → no_es_viva; un deshacer con lote_id → usar_deshacer_del_lote", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const p = filasDe("proyecciones").find((x) => x.id === id) as Fila;
    for (const cambio of [{ foto_motivo: "mensual" }, { foto_motivo: "cierre_anio" }, { estado: "cerrada" }]) {
      const guardado = { foto_motivo: p.foto_motivo, estado: p.estado };
      Object.assign(p, cambio);
      for (const simular of [true, false]) {
        const r = await deshacer(ev.id as string, simular ? { simular } : { simular, huella: "a".repeat(64) });
        expect(r.status, JSON.stringify(cambio)).toBe(409);
        expect((await leer(r)).codigo, JSON.stringify(cambio)).toBe("no_es_viva");
      }
      Object.assign(p, guardado);
    }
    expect(llamadas).toHaveLength(0);
    const lote = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const [deLote] = sembrar("proyeccion_eventos", [
      { proyeccion_id: id, tipo: "deshacer", deshace_evento_id: null, lote_id: lote, foto_id: null, resumen: { tipo_lote: "aprobar" }, nota: null, usuario_nombre: "Javier", rol: "planner" },
    ]);
    const r = await deshacer(deLote.id as string, { simular: true });
    expect(r.status).toBe(409);
    const c = await leer(r);
    expect(c.codigo).toBe("usar_deshacer_del_lote");
    expect(String(c.enlace)).toMatch(new RegExp(`^/planificacion/proyeccion\\?pestana=aprobacion&lote=${lote}$`));
  });
});

describe("Seguridad H3 por la ruta", () => {
  it("el DE001 de los topes de la función → 409 demasiado_grande con su frase (no 500) y sin ir al log", async () => {
    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const sim = await simular(ev.id as string);
    expect(sim.demasiado_grande).toBe(false);
    const errores = vi.spyOn(console, "error").mockImplementation(() => undefined);
    base.rpcViva = () => ({ data: null, error: { code: "DE001", message: "payload_invalido: demasiado_grande: el resumen pasa de 12 KB", details: "demasiado_grande", hint: null } });
    const r = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect(r.status).toBe(409);
    const c = await leer(r);
    expect(c.codigo).toBe("demasiado_grande");
    expect(c.error).toContain("Este cambio es demasiado grande para deshacerlo de una vez");
    expect(errores.mock.calls.filter((x) => String(x[0]).includes("deshacer"))).toHaveLength(0);
    expect(registro(DENIM_REC, 2027).decidido).toBe(5000);
  });

  it("QA E2b N3: un plan por encima del tope del resumen → la vista previa dice demasiado_grande y confirmar responde 409 sin llamar a la función", async () => {
    const id = await nuevaViva();
    // La base falsa solo tiene 5 filas base: se clonan las de DENIM_REC (otra clave cada una) hasta pasar del tope del resumen (~10 000 bytes de
    // `unidades`, unos 74 registros base), muy por debajo del de registros: así se prueba `excedeTopes` por la ruta sin armar 2 000 registros.
    const original = filasDe("proyeccion_filas").find((f) => f.clave === DENIM_REC && f.activo) as Fila;
    const anioOriginal = registro(DENIM_REC, 2027);
    const CLONES = 90;
    const sinId = (f: Fila): Fila => Object.fromEntries(Object.entries(f).filter(([k]) => k !== "id"));
    for (let i = 0; i < CLONES; i++) {
      const [clon] = sembrar("proyeccion_filas", [{ ...sinId(original), clave: `${DENIM_REC}#${i}` }]);
      sembrar("proyeccion_fila_anios", [{ ...sinId(anioOriginal), fila_id: clon.id }]);
    }
    expect(CLONES * 2).toBeLessThan(TOPE_REGISTROS_DESHACER);
    // Un solo evento «decision» que fijó a mano todas las clonadas (los cambios, como los dejaría el trigger).
    const reg = foto("proyeccion_fila_anios");
    const tot = foto("proyeccion_tiendas");
    const [ev] = sembrar("proyeccion_eventos", [
      { proyeccion_id: id, tipo: "decision", usuario_nombre: "Javier", rol: "planner", nota: null, lote_id: null, deshace_evento_id: null, foto_id: null, resumen: {} },
    ]);
    const clonadas = new Set(filasDe("proyeccion_filas").filter((f) => String(f.clave).startsWith(`${DENIM_REC}#`)).map((f) => f.id));
    for (const a of filasDe("proyeccion_fila_anios").filter((x) => clonadas.has(x.fila_id))) {
      Object.assign(a, { decidido: 1200, origen: "manual", meses: Array.from({ length: 12 }, () => 100), decidido_por_nombre: "Javier", updated_at: instante() });
    }
    expect(historial(reg, tot, id, ev.id as string)).toHaveLength(CLONES);

    const sim = await simular(ev.id as string);
    expect(sim.restaurables).toHaveLength(CLONES);
    expect(sim.demasiado_grande).toBe(true);
    const unidades = sim.restaurables.map((u) => ({ forma: u.forma, anio: u.anio, clave: u.clave, tienda_id: u.tienda_id }));
    expect(Buffer.byteLength(JSON.stringify(unidades), "utf8")).toBeGreaterThan(TOPE_RESUMEN_BYTES);

    const llamadasFuncion = vi.fn(espejoDeshacer);
    base.rpcViva = llamadasFuncion;
    const r = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect(r.status).toBe(409);
    const c = await leer(r);
    expect(c.codigo).toBe("demasiado_grande");
    expect(c.error).toContain("Este cambio es demasiado grande para deshacerlo de una vez");
    expect(llamadasFuncion).not.toHaveBeenCalled();
    expect(llamadas).toHaveLength(0);
    for (const a of filasDe("proyeccion_fila_anios").filter((x) => clonadas.has(x.fila_id))) expect(a).toMatchObject({ decidido: 1200, origen: "manual" });
  });
});

describe("Seguridad H2 por la ruta: tope de solicitudes por perfil", () => {
  it("el guard va antes (401/403 no cuentan); simular y confirmar suman al mismo tope; al pasarlo 429 demasiadas_solicitudes con Retry-After, antes del cuerpo y de la base", async () => {
    estadoFalso.rol = "sin_sesion";
    for (let i = 0; i < TOPE_DESHACER_POR_MINUTO + 5; i++) expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(401);
    estadoFalso.rol = "comprador";
    expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(403);
    estadoFalso.rol = "planner";
    expect(limitadorDeshacer.claves).toBe(0);

    const id = await nuevaViva();
    const ev = await conHistorial(id, "decision", () => putFila(id, DENIM_REC, 2027, { decidido: 5000, origen: "manual" }));
    const sim = await simular(ev.id as string); // 1
    for (let i = 1; i < TOPE_DESHACER_POR_MINUTO - 1; i++) expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(404);
    expect((await deshacer(ev.id as string, { simular: false })).status).toBe(400); // el 30.º, confirmar sin huella: también cuenta

    const eventosAntes = filasDe("proyeccion_eventos").length;
    const avisos = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await deshacer(ev.id as string, { simular: false, huella: sim.huella });
    expect(r.status).toBe(429);
    // Rastro del freno: el id del perfil y el código, sin nombre ni correo.
    expect(avisos).toHaveBeenCalledTimes(1);
    expect(avisos.mock.calls[0]).toEqual(["[deshacer] 429 demasiadas_solicitudes", { perfil_id: PERFIL_FALSO.id }]);
    expect(JSON.stringify(avisos.mock.calls)).not.toMatch(new RegExp(`${PERFIL_FALSO.nombre}|${PERFIL_FALSO.email}`));
    const c = await leer(r);
    expect(c.codigo).toBe("demasiadas_solicitudes");
    expect(c.error).toMatch(/^Has hecho demasiadas solicitudes de deshacer en poco tiempo\. Espera \d+ segundos? y vuelve a intentarlo\.$/);
    const espera = Number(r.headers.get("retry-after"));
    expect(Number.isInteger(espera)).toBe(true);
    expect(espera).toBeGreaterThanOrEqual(1);
    expect(espera).toBeLessThanOrEqual(VENTANA_DESHACER_MS / 1000);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(llamadas).toHaveLength(0);
    expect(filasDe("proyeccion_eventos")).toHaveLength(eventosAntes);
    expect(registro(DENIM_REC, 2027).decidido).toBe(5000);
    expect((await deshacer(ev.id as string, { simular: true })).status).toBe(429);
    // Antes del cuerpo y de la base: un cuerpo inválido o un evento inexistente también dan 429 (no 400 ni 404).
    expect((await deshacer(ev.id as string, { simular: true, otro: 1 })).status).toBe(429);
    expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(429);

    // Otro perfil no se ve afectado.
    expect(limitadorDeshacer.intentar("otro-perfil").permitido).toBe(true);
    expect(limitadorDeshacer.claves).toBe(2);
  });

  it("pasada la ventana vuelve a dejar pasar (reloj monótono: se falsea `performance`; la hora del sistema no cuenta)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    // Solo se falsean `performance` y `Date`: los temporizadores reales siguen, así que las promesas de la ruta no se cuelgan.
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    try {
      limitadorDeshacer.reiniciar();
      for (let i = 0; i < TOPE_DESHACER_POR_MINUTO; i++) limitadorDeshacer.intentar(PERFIL_FALSO.id);
      const r = await deshacer(INEXISTENTE, { simular: true });
      expect(r.status).toBe(429);
      expect(r.headers.get("retry-after")).toBe(String(VENTANA_DESHACER_MS / 1000));
      // Atrasar o adelantar la hora del sistema no abre la ventana: el limitador no mira `Date`.
      vi.setSystemTime(new Date(Date.now() + 10 * VENTANA_DESHACER_MS));
      expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(429);
      vi.advanceTimersByTime(VENTANA_DESHACER_MS - 1);
      expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(429);
      vi.advanceTimersByTime(1);
      expect((await deshacer(INEXISTENTE, { simular: true })).status).toBe(404);
    } finally {
      vi.useRealTimers();
    }
  });
});
