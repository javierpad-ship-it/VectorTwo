import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estadoFalso } from "./curvas.fake-db";
import { estado as base, reiniciar, type Fila } from "./proyeccion.fake-db";
import { aprobarCrecimientosFalsos, contexto, reiniciarContexto } from "./proyeccion.contexto-falso";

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

import { POST as calcular } from "@/app/api/proyeccion/proyecciones/[id]/calcular/route";
import { GET as leerUna } from "@/app/api/proyeccion/proyecciones/[id]/route";
import { GET as leerAvance } from "@/app/api/proyeccion/proyecciones/[id]/avance/route";
import { COLUMNAS_AVANCE_PROYECCION } from "@/lib/proyeccion/consultas";
import { PLAZO_AVANCE_MS } from "@/lib/api/plazos";
import { POST as crear } from "@/app/api/proyeccion/proyecciones/route";
import { construirVenta, tiendas as tiendasFixture } from "./proyeccion.fixture";
import { ETAPAS_CALCULO } from "@/lib/proyeccion/avance";
import type { AvanceCalculo, AvanceProyeccionApi, ProyeccionApi } from "@/lib/proyeccion/tipos-api";

/**
 * 0058: el avance del cálculo (`proyecciones.calculo_avance`) para la barra de «Recalcular». Se escribe en orden mientras se tiene el candado, se
 * borra al soltarlo, nunca hace fallar el cálculo y nunca toca una proyección cuyo candado cambió. La API lo entrega solo mientras se calcula.
 */

const URL_BASE = "http://localhost/api/proyeccion";
const enviar = (metodo: string, ruta: string, cuerpo: unknown = {}) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const pedir = (ruta: string) => new NextRequest(`${URL_BASE}${ruta}`);
const leer = async <T = unknown>(r: Response) => (await r.json()) as { data: T; error?: string; codigo?: string } & Record<string, unknown>;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const fila = (id: string) => (base.tablas.proyecciones ?? []).find((x) => x.id === id) as Fila;

/** Lo que se intentó escribir en `calculo_avance` (en orden), con el id de la proyección; `null` = se borró. */
type Escritura = { avance: AvanceCalculo | null; carga: Fila };
let escrituras: Escritura[] = [];
/** Operaciones de escritura sobre las tablas hijas que guarda el cálculo, contadas desde que se escribió la etapa «guardado». */
let escriturasGuardado = 0;
let enGuardado = false;
const HIJAS = new Set(["proyeccion_filas", "proyeccion_fila_anios", "proyeccion_tiendas", "proyeccion_crecimientos"]);

/** Observa las escrituras (sin hacerlas fallar salvo que `fallar` lo pida). */
function observar(fallar: (carga: Fila) => boolean = () => false, ademas?: (tabla: string, modo: string, carga: Fila | Fila[]) => void) {
  base.falloDeEscritura = (tabla, modo, carga) => {
    ademas?.(tabla, modo, carga);
    if (tabla === "proyecciones" && modo === "update" && !Array.isArray(carga) && "calculo_avance" in carga) {
      const avance = (carga.calculo_avance ?? null) as AvanceCalculo | null;
      escrituras.push({ avance, carga });
      if (avance?.etapa === "guardado" && avance.hecho === 0) enGuardado = true;
      if (avance === null) enGuardado = false;
      if (avance !== null && fallar(carga)) return { code: "08006", message: "connection failure", details: null, hint: null };
    }
    if (enGuardado && HIJAS.has(tabla) && (modo === "upsert" || modo === "update")) escriturasGuardado += 1;
    return null;
  };
}

/** Un `Date.now` que avanza 2 s en cada llamada: así el freno de 1 s deja pasar cada avance y se ven todos. */
function relojRapido() {
  let t = Date.parse("2026-12-12T15:00:00Z");
  vi.spyOn(Date, "now").mockImplementation(() => (t += 2000));
}

async function nueva(cuerpo: Record<string, unknown> = {}): Promise<string> {
  const r = await crear(enviar("POST", "/proyecciones", { nombre: "Proyección 2026–2027", parametros: { crecimiento_pct_defecto: 5 }, ...cuerpo }));
  expect(r.status).toBe(201);
  return (await leer<ProyeccionApi>(r)).data.id;
}

const avances = () => escrituras.map((e) => e.avance).filter((a): a is AvanceCalculo => a !== null);
const indiceEtapa = (a: AvanceCalculo) => ETAPAS_CALCULO.indexOf(a.etapa);

/** Las comprobaciones de orden de un cálculo completo a partir de la escritura `desde` del registro. */
function comprobarOrden(lista: AvanceCalculo[]) {
  expect(lista.length).toBeGreaterThan(0);
  expect(lista[0]).toMatchObject({ etapa: "preparando", hecho: 0, total: 1 });
  expect(new Set(lista.map((a) => a.etapa))).toEqual(new Set(ETAPAS_CALCULO));
  for (let i = 1; i < lista.length; i++) {
    const [x, y] = [lista[i - 1], lista[i]];
    expect(indiceEtapa(y), `etapa ${i}`).toBeGreaterThanOrEqual(indiceEtapa(x));
    if (x.etapa === y.etapa) expect(y.hecho, `hecho ${i}`).toBeGreaterThanOrEqual(x.hecho);
    expect(y.hecho).toBeLessThanOrEqual(y.total);
  }
  // Un solo `desde` por cálculo: el valor del candado.
  expect(new Set(lista.map((a) => a.desde)).size).toBe(1);
}

beforeEach(() => {
  reiniciar();
  reiniciarContexto();
  aprobarCrecimientosFalsos(2027, { pct: 5, resto: 5 });
  estadoFalso.rol = "planner";
  escrituras = [];
  escriturasGuardado = 0;
  enGuardado = false;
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

describe("calcular escribe el avance en orden y lo borra al terminar", () => {
  it("Recalcular: preparando → venta (por tanda) → calculo → guardado (por tanda) y, al final, null; la fila queda sin candado ni avance", async () => {
    const id = await nueva();
    escrituras = [];
    observar();
    relojRapido();
    const ventaAntes = base.llamadasVenta;
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(201);
    const lista = avances();
    comprobarOrden(lista);
    // Venta: empieza en 0 y llega a todas las tandas leídas.
    const venta = lista.filter((a) => a.etapa === "venta");
    const tandasVenta = base.llamadasVenta - ventaAntes;
    expect(venta[0]).toMatchObject({ hecho: 0, total: tandasVenta });
    expect(venta[venta.length - 1]).toMatchObject({ hecho: tandasVenta, total: tandasVenta });
    // Guardado: el total contado ANTES de escribir es exactamente el número de tandas que se escribieron.
    const guardado = lista.filter((a) => a.etapa === "guardado");
    expect(guardado[0].hecho).toBe(0);
    expect(escriturasGuardado).toBeGreaterThan(0);
    expect(guardado[0].total).toBe(escriturasGuardado);
    expect(guardado.length).toBeGreaterThan(1);
    expect(guardado.every((a) => a.total === guardado[0].total)).toBe(true);
    // La última escritura de la columna la borra, y la fila queda limpia.
    expect(escrituras[escrituras.length - 1].avance).toBeNull();
    expect(fila(id).calculo_avance).toBeNull();
    expect(fila(id).calculando_desde).toBeNull();
    // Y la respuesta no lleva avance.
    const p = (await leer<ProyeccionApi>(r)).data;
    expect(p.calculando).toBe(false);
    expect(p.avance).toBeNull();
  });

  it("con el reloj real el freno deja solo los cambios de etapa (los avances dentro del segundo no se escriben)", async () => {
    const id = await nueva();
    escrituras = [];
    observar();
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(201);
    const lista = avances();
    comprobarOrden(lista);
    expect(lista.map((a) => `${a.etapa} ${a.hecho}`)).toEqual(["preparando 0", "venta 0", "calculo 0", "guardado 0"]);
    expect(fila(id).calculo_avance).toBeNull();
  });

  it("también al crear (y al crear copiando): cualquier ejecutarCalculo escribe su avance y lo borra", async () => {
    observar();
    relojRapido();
    const origen = await nueva();
    comprobarOrden(avances());
    expect(fila(origen).calculo_avance).toBeNull();
    escrituras = [];
    escriturasGuardado = 0;
    const copia = await nueva({ nombre: "Copia", copiar_de: origen });
    const lista = avances();
    comprobarOrden(lista);
    expect(lista.filter((a) => a.etapa === "guardado")[0].total).toBe(escriturasGuardado);
    expect(fila(copia).calculo_avance).toBeNull();
  });

  it("el avance no mueve updated_at (como el when del trigger de la 0058); el candado sí", async () => {
    const id = await nueva();
    const original = fila(id).updated_at;
    let enVenta: unknown = null;
    let alMarcar: unknown = null;
    const ventaReal = base.venta;
    base.venta = (args, n) => {
      enVenta ??= fila(id).updated_at;
      return ventaReal(args, n);
    };
    observar(undefined, (tabla, modo, carga) => {
      if (tabla === "proyecciones" && modo === "update" && !Array.isArray(carga) && carga.calculo_incompleto === true) alMarcar = fila(id).updated_at;
    });
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(201);
    // Tomar el candado movió `updated_at`; entre la lectura de la venta y `marcarCalculoIncompleto` se escribió «Calculando» y no lo movió.
    expect(enVenta).not.toBe(original);
    expect(avances().map((a) => a.etapa)).toContain("calculo");
    expect(alMarcar).toBe(enVenta);
  });
});

describe("el avance nunca hace fallar el cálculo", () => {
  it("si TODAS las escrituras de avance fallan, el cálculo responde 201, guarda y suelta el candado", async () => {
    const id = await nueva();
    escrituras = [];
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    observar(() => true);
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(201);
    const p = (await leer<ProyeccionApi>(r)).data;
    expect(p.calculado_at).not.toBeNull();
    expect(avances().length).toBeGreaterThan(0);
    expect(consola).toHaveBeenCalled();
    expect(String(consola.mock.calls[0][0])).toMatch(/avance del cálculo/);
    expect(fila(id).calculando_desde).toBeNull();
    expect(fila(id).calculo_avance ?? null).toBeNull();
    expect((base.tablas.proyeccion_filas ?? []).some((f) => f.proyeccion_id === id)).toBe(true);
  });
});

describe("una escritura de avance colgada no retiene el cálculo más que su plazo (3 s)", () => {
  /** Cuelga las escrituras de avance (no el borrado final) hasta que se corte su `.abortSignal`. */
  const colgarAvance = (cual: (a: AvanceCalculo) => boolean = () => true) => {
    base.colgar = (tabla, modo, carga) =>
      tabla === "proyecciones" && modo === "update" && !Array.isArray(carga) && carga.calculo_avance != null && cual(carga.calculo_avance as AvanceCalculo);
  };

  it("todas colgadas: cada una se corta por su plazo, se registra y el cálculo termina (201) y suelta el candado", async () => {
    const id = await nueva();
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    // El plazo pedido es el de 3 s; en la prueba se acorta a 40 ms para no esperar 4 × 3 s.
    const pedidos: number[] = [];
    const real = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
      pedidos.push(ms);
      return real(ms === PLAZO_AVANCE_MS ? 40 : ms);
    });
    colgarAvance();
    const inicio = performance.now();
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    const ms = performance.now() - inicio;
    expect(r.status).toBe(201);
    expect(pedidos.filter((x) => x === PLAZO_AVANCE_MS).length).toBeGreaterThanOrEqual(4);
    expect(ms).toBeLessThan(2000);
    const cortes = consola.mock.calls.filter((c) => /avance del cálculo/.test(String(c[0])));
    expect(cortes.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(cortes[0][1])).toMatch(/aborted/);
    expect(fila(id).calculando_desde).toBeNull();
    expect(fila(id).calculo_avance ?? null).toBeNull();
    expect(fila(id).calculado_at).not.toBeNull();
  });

  it("con el plazo real: una escritura colgada («Calculando») retiene el cálculo unos 3 s y no más", { timeout: 15_000 }, async () => {
    const id = await nueva();
    vi.spyOn(console, "error").mockImplementation(() => {});
    colgarAvance((a) => a.etapa === "calculo");
    const inicio = performance.now();
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    const ms = performance.now() - inicio;
    expect(r.status).toBe(201);
    expect(ms).toBeGreaterThanOrEqual(PLAZO_AVANCE_MS - 100);
    expect(ms).toBeLessThan(PLAZO_AVANCE_MS + 2000);
    expect(fila(id).calculando_desde).toBeNull();
  });
});

describe("cada escritura de avance es condicional al candado", () => {
  it("si el candado cambia a mitad del cálculo, ni el avance ni el soltar tocan la fila", async () => {
    const id = await nueva();
    escrituras = [];
    observar();
    const otroCandado = new Date(Date.now() + 1000).toISOString();
    const marca = { etapa: "venta", hecho: 1, total: 9, desde: otroCandado };
    const ventaReal = base.venta;
    base.venta = (args, n) => {
      // Otro cálculo tomó el candado (el nuestro caducó) y escribió su avance.
      fila(id).calculando_desde = otroCandado;
      fila(id).calculo_avance = marca;
      return ventaReal(args, n);
    };
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("estado_cambiado");
    // Nuestro cálculo sí intentó escribir «Calculando» (y soltar con null), pero con la condición del candado no tocó nada.
    expect(avances().some((a) => a.etapa === "calculo")).toBe(true);
    expect(escrituras.some((e) => e.avance === null)).toBe(true);
    expect(fila(id).calculo_avance).toEqual(marca);
    expect(fila(id).calculando_desde).toBe(otroCandado);
  });

  it("filtra por id: otra proyección con el mismo valor de candado no recibe el avance ni se suelta", async () => {
    const id = await nueva();
    const otra = await nueva({ nombre: "Otra" });
    escrituras = [];
    observar();
    const ventaReal = base.venta;
    base.venta = (args, n) => {
      // Después de las comprobaciones de «otro cálculo en curso»: la otra fila pasa a tener exactamente nuestro candado.
      fila(otra).calculando_desde = fila(id).calculando_desde;
      return ventaReal(args, n);
    };
    const r = await calcular(enviar("POST", `/proyecciones/${id}/calcular`), ctx(id));
    expect(r.status).toBe(201);
    expect(avances().some((a) => a.etapa === "guardado")).toBe(true);
    expect(fila(otra).calculo_avance ?? null).toBeNull();
    expect(fila(otra).calculando_desde).not.toBeNull();
  });
});

describe("ProyeccionApi.avance", () => {
  it("null sin cálculo en curso, aunque la columna tenga un resto (o el candado haya caducado)", async () => {
    const id = await nueva();
    const p0 = (await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data;
    expect(p0.calculando).toBe(false);
    expect(p0.avance).toBeNull();

    fila(id).calculo_avance = { etapa: "venta", hecho: 3, total: 20, desde: "2026-12-12T15:00:00Z" };
    const p1 = (await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data;
    expect(p1.avance).toBeNull();

    fila(id).calculando_desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const p2 = (await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data;
    expect(p2.calculando).toBe(false);
    expect(p2.avance).toBeNull();
  });

  it("con cálculo en curso: el avance guardado; con una forma inválida, null", async () => {
    const id = await nueva();
    const desde = new Date().toISOString();
    fila(id).calculando_desde = desde;
    fila(id).calculo_avance = { etapa: "guardado", hecho: 3, total: 12, desde };
    const p = (await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data;
    expect(p.calculando).toBe(true);
    expect(p.avance).toEqual({ etapa: "guardado", hecho: 3, total: 12, desde });

    fila(id).calculo_avance = { etapa: "guardado", hecho: "tres", total: 12, desde };
    expect((await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data.avance).toBeNull();
    fila(id).calculo_avance = "venta";
    expect((await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data.avance).toBeNull();
  });
});

describe("GET …/[id]/avance (sondeo ligero de la barra)", () => {
  const RUTA = (id: string) => `/proyecciones/${id}/avance`;
  /** Las operaciones sobre la base durante `f` (tabla y operación). */
  async function operaciones<T>(f: () => Promise<T>): Promise<{ r: T; ops: string[] }> {
    const ops: string[] = [];
    base.alOperar = (tabla, op) => ops.push(`${op} ${tabla}`);
    const r = await f();
    base.alOperar = null;
    return { r, ops };
  }

  it("guard primero: sin sesión 401 y comprador 403, sin tocar la base", async () => {
    const id = await nueva();
    for (const rol of ["sin_sesion", "comprador"] as const) {
      estadoFalso.rol = rol;
      const { r, ops } = await operaciones(() => leerAvance(pedir(RUTA(id)), ctx(id)));
      expect(r.status, rol).toBe(rol === "sin_sesion" ? 401 : 403);
      expect(ops, rol).toEqual([]);
    }
  });

  it("404 con un id que no es uuid (sin tocar la base) o con una proyección que no existe", async () => {
    const malo = await operaciones(() => leerAvance(pedir(RUTA("no-es-uuid")), ctx("no-es-uuid")));
    expect(malo.r.status).toBe(404);
    expect(malo.ops).toEqual([]);
    const otro = "00000000-0000-4000-8000-999999999999";
    const r = await leerAvance(pedir(RUTA(otro)), ctx(otro));
    expect(r.status).toBe(404);
    expect((await leer(r)).error).toBe("Proyección no encontrada.");
  });

  it("sin cálculo: calculando false y avance null (aunque la columna tenga un resto); UNA sola consulta y sin caché", async () => {
    const id = await nueva();
    fila(id).calculo_avance = { etapa: "venta", hecho: 3, total: 20, desde: "2026-12-12T15:00:00Z" };
    const { r, ops } = await operaciones(() => leerAvance(pedir(RUTA(id)), ctx(id)));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(ops).toEqual(["select proyecciones"]);
    const d = (await leer<AvanceProyeccionApi>(r)).data;
    expect(d).toEqual({ calculando: false, calculando_desde: null, calculado_at: fila(id).calculado_at, avance: null });
    expect(d.calculado_at).not.toBeNull();
  });

  it("con cálculo vivo: el avance guardado; con forma inválida o candado caducado, null", async () => {
    const id = await nueva();
    const desde = new Date().toISOString();
    fila(id).calculando_desde = desde;
    fila(id).calculo_avance = { etapa: "venta", hecho: 7, total: 20, desde };
    const d = (await leer<AvanceProyeccionApi>(await leerAvance(pedir(RUTA(id)), ctx(id)))).data;
    expect(d).toEqual({ calculando: true, calculando_desde: desde, calculado_at: fila(id).calculado_at, avance: { etapa: "venta", hecho: 7, total: 20, desde } });

    fila(id).calculo_avance = { etapa: "venta", hecho: 7 };
    const invalido = (await leer<AvanceProyeccionApi>(await leerAvance(pedir(RUTA(id)), ctx(id)))).data;
    expect(invalido.calculando).toBe(true);
    expect(invalido.avance).toBeNull();

    fila(id).calculo_avance = { etapa: "venta", hecho: 7, total: 20, desde };
    fila(id).calculando_desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const caducado = (await leer<AvanceProyeccionApi>(await leerAvance(pedir(RUTA(id)), ctx(id)))).data;
    expect(caducado.calculando).toBe(false);
    expect(caducado.avance).toBeNull();
  });

  it("dice lo mismo que el GET completo de la proyección (mismas reglas)", async () => {
    const id = await nueva();
    const desde = new Date().toISOString();
    fila(id).calculando_desde = desde;
    fila(id).calculo_avance = { etapa: "guardado", hecho: 2, total: 9, desde };
    const ligero = (await leer<AvanceProyeccionApi>(await leerAvance(pedir(RUTA(id)), ctx(id)))).data;
    const completo = (await leer<ProyeccionApi>(await leerUna(pedir(`/proyecciones/${id}`), ctx(id)))).data;
    expect(ligero).toEqual({ calculando: completo.calculando, calculando_desde: completo.calculando_desde, calculado_at: completo.calculado_at, avance: completo.avance });
  });

  it("estático: la ruta solo llama a leerAvanceProyeccion, que hace UN select de exactamente esas columnas", () => {
    const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const fuente = (r: string) => sinComentarios(readFileSync(path.join(process.cwd(), r), "utf8"));
    expect(COLUMNAS_AVANCE_PROYECCION).toBe("id, estado, calculando_desde, calculado_at, calculo_avance");

    const ruta = fuente("src/app/api/proyeccion/proyecciones/[id]/avance/route.ts");
    expect(ruta).toMatch(/await requirePlanner\(\)/);
    expect(ruta).toMatch(/leerAvanceProyeccion\(id\)/);
    expect(ruta).not.toMatch(/supabaseAdmin|\.from\(|leerProyeccion\(|cargarContexto|desactualizadaDe/);

    const servicio = fuente("src/lib/proyeccion/servicio-avance.ts");
    expect(servicio.match(/\bawait\b/g) ?? []).toHaveLength(1);
    expect(servicio).toMatch(/await leerAvanceProyeccionDb\(/);
    expect(servicio).not.toMatch(/\.from\(|\.rpc\(|cargarContexto|desactualizadaDe|leerProyeccion(Db)?\(/);

    const consultas = fuente("src/lib/proyeccion/consultas.ts");
    const i = consultas.indexOf("export async function leerAvanceProyeccionDb(");
    expect(i).toBeGreaterThan(-1);
    const cuerpo = consultas.slice(i, consultas.indexOf("\n}", i));
    expect(cuerpo.match(/\.from\(/g)).toHaveLength(1);
    expect(cuerpo).toMatch(/\.from\("proyecciones"\)\.select\(COLUMNAS_AVANCE_PROYECCION\)\.eq\("id", id\)\.maybeSingle\(\)/);
  });
});

describe("migración 0058", () => {
  const sql = readFileSync(path.join(process.cwd(), "supabase/migrations/0058_proyeccion_calculo_avance.sql"), "utf8");
  it("idempotente: agrega la columna con if not exists y recrea el trigger con create or replace", () => {
    expect(sql).toMatch(/alter table public\.proyecciones\s+add column if not exists calculo_avance jsonb;/);
    expect(sql).toMatch(/create or replace trigger set_updated_at before update on public\.proyecciones/);
    expect(sql).toMatch(/comment on column public\.proyecciones\.calculo_avance/);
  });
  it("el trigger excluye solo calculo_avance (y updated_at) de la comparación", () => {
    expect(sql).toMatch(/old\.calculo_avance is not distinct from new\.calculo_avance/);
    expect(sql).toMatch(/\(to_jsonb\(old\) - 'updated_at' - 'calculo_avance'\) is distinct from \(to_jsonb\(new\) - 'updated_at' - 'calculo_avance'\)/);
  });
  it("no toca RLS, políticas ni privilegios", () => {
    const sinComentarios = sql
      .split("\n")
      .map((l) => l.replace(/--.*$/, ""))
      .join("\n");
    expect(sinComentarios).not.toMatch(/\b(create|drop|alter)\s+policy\b/i);
    expect(sinComentarios).not.toMatch(/\b(grant|revoke)\b/i);
    expect(sinComentarios).not.toMatch(/disable row level security/i);
  });
});
