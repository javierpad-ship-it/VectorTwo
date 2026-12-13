/**
 * Base falsa en memoria para probar los handlers de M7 sin red ni datos reales. Implementa lo que usan las consultas de M7:
 * `select` (con columnas y relaciones embebidas filas ↔ años), filtros (`eq`, `neq`, `is`, `in`, `not … is null`), `order`,
 * `range`, `limit`, `single`, `maybeSingle`, `insert`, `update`, `upsert` con `onConflict`, `delete` con `cascade` y el `rpc`
 * `venta_proyeccion`. Hace cumplir los `check` y únicos de la 0018 y de la 0027 (crecimientos globales: una sola vigente por GM y año) que importan (la decisión con su origen, doce meses, una
 * sola `cerrada` por año, nombre único por año, `unique (fila_id, anio)`), con los mismos nombres de restricción que Postgres.
 */

import { abortable, type Abortable } from "./rpc-abortable";
import { evaluarOr, parsearOr } from "./postgrest-or";
export type Fila = Record<string, unknown>;
export type ErrorFalso = { code: string; message: string; details: string | null; hint: null };

const COLUMNAS: Record<string, string[]> = {
  proyecciones: ["id", "anio_en_curso", "nombre", "estado", "hasta_periodo", "parametros", "resumen", "calculando_desde", "calculado_at", "cerrada_at", "cerrada_por_id", "cerrada_por_nombre", "nota", "perfil_id", "usuario_nombre", "activo", "created_at", "updated_at"],
  proyeccion_filas: ["id", "proyeccion_id", "tienda_id", "gml_id", "equivalencia_id", "agrupacion_marca_id", "clave", "nivel_proyectado", "agrupacion_estacionalidad_id", "temporada", "curva", "curva_origen", "factores_mes", "historico", "participaciones", "composicion", "avisos", "activo", "created_at", "updated_at"],
  proyeccion_fila_anios: ["id", "fila_id", "anio", "bloque", "subbloque", "vendido", "propuesto", "metodo", "referencia_alternativa", "referencia_tres_meses", "explicacion", "crecimiento_pct", "base_siguiente", "base_normalizada", "decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at", "decidido_por_id", "decidido_por_nombre", "decision_ia_fila_id", "meses", "origen_meses", "curva_origen_usada", "meses_propuestos", "curva_origen_propuesta", "avisos", "activo", "created_at", "updated_at"],
  // 0030 (07e): solo lo que lee M7 para mostrar la traza de «Aceptar IA» (las tablas reales las llena el motor de IA, que no corre en estas pruebas).
  ia_propuestas_gm: ["id", "proveedor", "modelo", "version_prompt", "created_at"],
  ia_propuestas_filas: ["id", "propuesta_gm_id", "fila_id", "fila_clave", "created_at"],
  proyeccion_tiendas: ["id", "proyeccion_id", "tienda_id", "anio", "bloque", "subbloque", "fecha_usada", "venta_esperada_usada", "referente_id_usado", "origen_composicion", "rampa", "unidades_maduras", "vendido", "propuesto", "metodo", "decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at", "decidido_por_id", "decidido_por_nombre", "explicacion", "referencia_alternativa", "referencia_tres_meses", "avisos", "activo", "created_at", "updated_at"],
  proyeccion_crecimientos: ["id", "proyeccion_id", "genero_id", "mundo_id", "pct", "sobre_base", "nota", "perfil_id", "usuario_nombre", "crecimiento_id", "version", "activo", "created_at", "updated_at"],
  crecimientos_genero_mundo: ["id", "anio_aplicacion", "alcance", "genero_id", "mundo_id", "version", "estado", "pct", "sobre_base", "nota", "base_tipo", "base_valor", "referencia", "proyeccion_referencia_id", "perfil_id", "usuario_nombre", "aprobada_at", "activo", "created_at", "updated_at"],
  factores_volumen_atipico: ["id", "anio", "temporada", "ratio_calculado", "ratio_aplicado", "formula", "ratio_volumen", "ratio_control", "huella_cargas", "huella_composicion", "aplicado_huella", "diagnostico", "calculado_at", "tiendas_comunes", "meses_comparados", "parcial", "nota", "perfil_id", "usuario_nombre", "activo", "created_at", "updated_at"],
};

const DEFECTOS: Record<string, Fila> = {
  proyecciones: { estado: "en_trabajo", activo: true },
  proyeccion_filas: { curva_origen: [], avisos: [], activo: true },
  proyeccion_fila_anios: { vendido: 0, metodo: "sin_propuesta", explicacion: "", curva_origen_usada: [], avisos: [], activo: true },
  proyeccion_tiendas: { rampa: [1, 1, 1], vendido: 0, metodo: "sin_propuesta", explicacion: "", avisos: [], activo: true },
  proyeccion_crecimientos: { activo: true },
  // 0029 (B1): `sobre_base` tiene default `bruta` para siempre; solo la API de 0.14.0 escribe `corregida`, siempre explícita.
  crecimientos_genero_mundo: { estado: "vigente", base_tipo: "ninguna", referencia: {}, sobre_base: "bruta", activo: true },
  factores_volumen_atipico: { parcial: false, activo: true },
};

const ONCONFLICT: Record<string, string[]> = {
  proyeccion_filas: ["proyeccion_id", "clave"],
  proyeccion_fila_anios: ["fila_id", "anio"],
  proyeccion_tiendas: ["proyeccion_id", "tienda_id", "anio"],
  proyeccion_crecimientos: ["proyeccion_id", "genero_id", "mundo_id"],
  crecimientos_genero_mundo: ["id"],
  factores_volumen_atipico: ["anio", "temporada"],
};

/** Relaciones embebidas: `padre.tabla → hijos` (por `fk`) y `hijo.tabla → padre`. */
const RELACIONES: Record<string, Record<string, { fk: string; tipo: "hijos" | "padre" }>> = {
  proyeccion_filas: { proyeccion_fila_anios: { fk: "fila_id", tipo: "hijos" } },
  proyeccion_fila_anios: { proyeccion_filas: { fk: "fila_id", tipo: "padre" } },
  ia_propuestas_filas: { ia_propuestas_gm: { fk: "propuesta_gm_id", tipo: "padre" } },
  // REND 1: `SELECT_MARCA_CON_AGRUPACION` (`agrupacion_marca:agrupaciones_marca(...)`), para leer marcas con su agrupación embebida.
  marcas: { agrupaciones_marca: { fk: "agrupacion_marca_id", tipo: "padre" } },
};

export type EstadoFalso = {
  tablas: Record<string, Fila[]>;
  siguienteId: number;
  /** Respuesta de `venta_proyeccion` por llamada (lo arma el test con el fixture). */
  venta: (args: { p_gml_ids: string[]; p_grupos: Record<string, string>; p_tiendas_detalle: string[]; p_desde: string; p_desde_w12: string }, llamada: number) => unknown;
  llamadasVenta: number;
  /** Hace fallar el próximo `rpc` con ese error. */
  errorVenta: { code: string; message: string } | null;
  /** Error de `venta_proyeccion` según la llamada (1, 2, …) y sus argumentos; `null` = esa llamada responde. Para probar el reintento de una tanda. */
  errorVentaEn: ((llamada: number, args: { p_gml_ids: string[] }) => { code: string; message: string } | null) | null;
  /** 07f: respuesta de `venta_tienda_nodos` por llamada (la arma el test con su fixture), los argumentos de cada llamada y un error que se devuelve en toda llamada. */
  ventaTienda: (args: { p_gml_ids: string[]; p_desde: string; p_hasta: string }, llamada: number) => unknown;
  llamadasVentaTienda: { p_gml_ids: string[]; p_desde: string; p_hasta: string }[];
  errorVentaTienda: { code: string; message: string } | null;
  /** Gancho de escritura: si devuelve un error, esa operación falla sin tocar nada (para probar reversiones). */
  falloDeEscritura: ((tabla: string, modo: "insert" | "update" | "delete" | "upsert", carga: Fila | Fila[]) => ErrorFalso | null) | null;
  /** Observador: se avisa de cada operación que se arma (`select`, `insert`, `update`, `upsert`, `delete`) para comprobar el orden de lecturas y escrituras. */
  alOperar: ((tabla: string, operacion: "select" | "insert" | "update" | "upsert" | "delete") => void) | null;
  /** 07k: respuesta de las funciones de la viva (`tomar_foto_proyeccion`, `aprobar_direccion_con_foto` y, E3, `registrar_herencia_anio`, `pasar_viva` y, E2b, `deshacer_evento_proyeccion`); sin gancho, `rpc inesperado`. */
  rpcViva: ((nombre: string, args: Record<string, unknown>) => { data: unknown; error: ErrorFalso | null }) | null;
  /**
   * 0058: cuelga esa operación (no responde) hasta que se corte su `.abortSignal(...)`; entonces devuelve el error que da supabase-js con un fetch
   * abortado. Sin señal, no responde nunca (así una prueba detecta una escritura sin plazo).
   */
  colgar: ((tabla: string, modo: "insert" | "update" | "delete" | "upsert" | "select", carga: Fila | Fila[]) => boolean) | null;
  /**
   * REND 1 (§6.1 c): registro de cada consulta ejecutada (`tabla`, o `rpc:nombre`), con su modo y si fue un conteo (`count: "exact", head: true`).
   * `enVuelo` y `maxEnVuelo` cuentan las consultas que esperan respuesta a la vez; con `demoraMs > 0` cada una tarda eso (con 0, responde en el
   * mismo turno y `maxEnVuelo` no mide nada).
   */
  registro: { tabla: string; modo: "select" | "insert" | "update" | "delete" | "upsert" | "rpc"; conteo: boolean }[];
  enVuelo: number;
  maxEnVuelo: number;
  demoraMs: number;
  /**
   * REND 1: el trigger de revisión emulado (encendido por defecto, como en Postgres). Solo lo apagan las suites anteriores a la 0.35.3 cuyas
   * expectativas suponen la base falsa sin trigger (la revisión en 0 después de escribir por las rutas).
   */
  triggerRevision: boolean;
};

export const estado: EstadoFalso = {
  tablas: {},
  siguienteId: 1,
  venta: () => ({}),
  llamadasVenta: 0,
  errorVenta: null,
  errorVentaEn: null,
  ventaTienda: () => ({ series: [], cargas: {} }),
  llamadasVentaTienda: [],
  errorVentaTienda: null,
  falloDeEscritura: null,
  alOperar: null,
  rpcViva: null,
  colgar: null,
  registro: [],
  enVuelo: 0,
  maxEnVuelo: 0,
  demoraMs: 0,
  triggerRevision: true,
};

export function reiniciar() {
  reloj = 0;
  estado.tablas = {};
  estado.siguienteId = 1;
  estado.llamadasVenta = 0;
  estado.errorVenta = null;
  estado.errorVentaEn = null;
  estado.ventaTienda = () => ({ series: [], cargas: {} });
  estado.llamadasVentaTienda = [];
  estado.errorVentaTienda = null;
  estado.falloDeEscritura = null;
  estado.alOperar = null;
  estado.rpcViva = null;
  estado.colgar = null;
  estado.registro = [];
  estado.enVuelo = 0;
  estado.maxEnVuelo = 0;
  estado.demoraMs = 0;
  estado.triggerRevision = true;
}

/** REND 1: deja el registro de consultas y el pico de consultas en vuelo en cero (las tablas no se tocan). */
export function reiniciarRegistro(): void {
  estado.registro = [];
  estado.enVuelo = 0;
  estado.maxEnVuelo = 0;
}

/** REND 1: cuenta una consulta en vuelo mientras `ejecutar` (tras la demora, si hay) responde. */
export function enVuelo<T>(entrada: EstadoFalso["registro"][number], ejecutar: () => T | PromiseLike<T>): Promise<T> {
  estado.registro.push(entrada);
  estado.enVuelo += 1;
  estado.maxEnVuelo = Math.max(estado.maxEnVuelo, estado.enVuelo);
  const demora = estado.demoraMs;
  const espera = demora > 0 ? new Promise<void>((r) => setTimeout(r, demora)) : Promise.resolve();
  return espera
    .then(ejecutar)
    .finally(() => {
      estado.enVuelo -= 1;
    });
}

/**
 * REND 1 (§6.1 a): el trigger `tg_proyeccion_hija_guardia` (0055) sube `proyeccion_revision` una vez por transacción que escribe en una tabla hija
 * de una proyección que no es foto. Cada llamada del cliente falso es una transacción; `sembrar` no pasa por aquí (siembra el estado inicial).
 */
const TABLAS_HIJAS = new Set(["proyeccion_filas", "proyeccion_fila_anios", "proyeccion_tiendas", "proyeccion_crecimientos"]);
function subirRevision(tabla: string, filas: readonly Fila[]): void {
  if (!estado.triggerRevision || !TABLAS_HIJAS.has(tabla) || filas.length === 0) return;
  const ids = new Set<string>();
  for (const f of filas) {
    if (tabla === "proyeccion_fila_anios") {
      const padre = (estado.tablas.proyeccion_filas ?? []).find((x) => x.id === f.fila_id);
      if (padre) ids.add(String(padre.proyeccion_id));
    } else if (f.proyeccion_id !== null && f.proyeccion_id !== undefined) ids.add(String(f.proyeccion_id));
  }
  const revisiones = (estado.tablas.proyeccion_revision ??= []);
  for (const id of ids) {
    const p = (estado.tablas.proyecciones ?? []).find((x) => x.id === id);
    if (p && p.foto_motivo !== null && p.foto_motivo !== undefined) continue;
    const r = revisiones.find((x) => x.proyeccion_id === id);
    const cambiada_at = new Date(Date.UTC(2026, 9, 15, 15, 0, 0) + reloj * 1000).toISOString();
    if (r) {
      r.revision = Number(r.revision) + 1;
      r.cambiada_at = cambiada_at;
    } else revisiones.push({ proyeccion_id: id, revision: 1, cambiada_at });
  }
}

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/**
 * Reloj de la base falsa: cada escritura avanza un segundo, como el trigger `tg_set_updated_at` real mueve `updated_at` en cada UPDATE
 * (así una escritura condicional por `updated_at` detecta de verdad que la fila cambió entre la lectura y la escritura).
 */
let reloj = 0;
const ahora = () => new Date(Date.UTC(2026, 9, 15, 15, 0, 0) + reloj++ * 1000).toISOString();

const err = (code: string, message: string): ErrorFalso => ({ code, message, details: null, hint: null });

const igualJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Como el `when` del trigger de la 0058: en `proyecciones`, cambia `calculo_avance` y nada más de la fila. */
function soloCambiaAvance(tabla: string, fila: Fila, carga: Fila): boolean {
  if (tabla !== "proyecciones" || !("calculo_avance" in carga)) return false;
  if (igualJson(fila.calculo_avance, carga.calculo_avance)) return false;
  return Object.keys(carga).every((k) => k === "calculo_avance" || k === "updated_at" || igualJson(fila[k], carga[k]));
}

function dividir(columnas: string): string[] {
  const partes: string[] = [];
  let nivel = 0;
  let actual = "";
  for (const c of columnas) {
    if (c === "(") nivel += 1;
    if (c === ")") nivel -= 1;
    if (c === "," && nivel === 0) {
      partes.push(actual.trim());
      actual = "";
    } else actual += c;
  }
  if (actual.trim()) partes.push(actual.trim());
  return partes;
}

type Resultado = { data: unknown; count?: number | null; error: ErrorFalso | null };

class Consulta implements PromiseLike<Resultado> {
  private modo: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private filtros: Array<(f: Fila) => boolean> = [];
  private filtrosEmbebidos: Array<{ relacion: string; columna: string; valor: unknown }> = [];
  private ordenes: Array<[string, boolean]> = [];
  private carga: Fila | Fila[] = {};
  private una: "single" | "maybeSingle" | null = null;
  private senal: AbortSignal | null = null;
  private desde = 0;
  private hasta = Infinity;
  private tope = Infinity;
  private seleccion: string | null = null;
  private onConflict: string[] | null = null;
  private pidioSelect = false;
  private soloConteo = false;

  constructor(private readonly tabla: string) {}

  select(columnas = "*", opciones?: { count?: string; head?: boolean }) {
    if (this.modo === "select") estado.alOperar?.(this.tabla, "select");
    this.pidioSelect = true;
    this.seleccion = columnas;
    // REND 1 (§6.1 b): `count: "exact", head: true` devuelve solo la cuenta (como `tests/curvas.fake-db.ts`).
    this.soloConteo = opciones?.head === true && opciones.count === "exact";
    return this;
  }
  insert(f: Fila | Fila[]) {
    estado.alOperar?.(this.tabla, "insert");
    this.modo = "insert";
    this.carga = f;
    return this;
  }
  update(f: Fila) {
    estado.alOperar?.(this.tabla, "update");
    this.modo = "update";
    this.carga = f;
    return this;
  }
  upsert(f: Fila | Fila[], opciones?: { onConflict?: string }) {
    estado.alOperar?.(this.tabla, "upsert");
    this.modo = "upsert";
    this.carga = f;
    this.onConflict = opciones?.onConflict ? opciones.onConflict.split(",").map((c) => c.trim()) : null;
    return this;
  }
  delete() {
    estado.alOperar?.(this.tabla, "delete");
    this.modo = "delete";
    return this;
  }
  eq(c: string, v: unknown) {
    // `relacion.columna`: filtro del recurso embebido de PostgREST (sin `!inner`): no quita filas padre, solo los hijos que no cumplen.
    const punto = c.indexOf(".");
    if (punto > 0) {
      this.filtrosEmbebidos.push({ relacion: c.slice(0, punto), columna: c.slice(punto + 1), valor: v });
      return this;
    }
    this.filtros.push((f) => f[c] === v);
    return this;
  }
  neq(c: string, v: unknown) {
    this.filtros.push((f) => f[c] !== v);
    return this;
  }
  in(c: string, v: unknown[]) {
    this.filtros.push((f) => v.includes(f[c]));
    return this;
  }
  is(c: string, v: unknown) {
    this.filtros.push((f) => (v === null ? f[c] === null || f[c] === undefined : f[c] === v));
    return this;
  }
  gt(c: string, v: unknown) {
    this.filtros.push((f) => f[c] !== null && f[c] !== undefined && (f[c] as string | number) > (v as string | number));
    return this;
  }
  lt(c: string, v: unknown) {
    this.filtros.push((f) => f[c] !== null && f[c] !== undefined && (f[c] as string | number) < (v as string | number));
    return this;
  }
  /** El árbol lógico de PostgREST (`col.is.null,col.lt.valor`, `and(...)`, `or(...)`, `in.(…)`, `not.is.null`): `tests/postgrest-or.ts`. */
  or(expresion: string) {
    const arbol = parsearOr(expresion);
    this.filtros.push((f) => evaluarOr(arbol, f));
    return this;
  }
  gte(c: string, v: unknown) {
    this.filtros.push((f) => f[c] !== null && f[c] !== undefined && (f[c] as string | number) >= (v as string | number));
    return this;
  }
  not(c: string, op: string, v: unknown) {
    if (op === "is" && v === null) this.filtros.push((f) => f[c] !== null && f[c] !== undefined);
    return this;
  }
  order(c: string, o?: { ascending?: boolean }) {
    this.ordenes.push([c, o?.ascending !== false]);
    return this;
  }
  limit(n: number) {
    this.tope = n;
    return this;
  }
  range(d: number, h: number) {
    this.desde = d;
    this.hasta = h;
    return this;
  }
  single() {
    this.una = "single";
    return this;
  }
  maybeSingle() {
    this.una = "maybeSingle";
    return this;
  }
  /** `.abortSignal(senal)` del constructor de PostgREST: solo importa a una operación colgada (`estado.colgar`). */
  abortSignal(senal: AbortSignal) {
    this.senal = senal;
    return this;
  }

  then<A, B>(ok?: ((v: Resultado) => A | PromiseLike<A>) | null, ko?: ((r: unknown) => B | PromiseLike<B>) | null) {
    if (estado.colgar?.(this.tabla, this.modo, this.carga)) {
      const senal = this.senal;
      const colgada = new Promise<Resultado>((resolver) => {
        const cortar = () => resolver({ data: null, error: err("", `${String((senal?.reason as Error | undefined)?.name ?? "AbortError")}: The operation was aborted due to timeout`) });
        if (senal?.aborted) cortar();
        else senal?.addEventListener("abort", cortar, { once: true });
      });
      return colgada.then(ok, ko);
    }
    return enVuelo({ tabla: this.tabla, modo: this.modo, conteo: this.soloConteo }, () => this.ejecutar(true)).then(ok, ko);
  }

  // ─── restricciones de la 0018 ───

  private validar(fila: Fila, filas: Fila[], previa: Fila | null): ErrorFalso | null {
    const t = this.tabla;
    const nulo = (v: unknown) => v === null || v === undefined;
    if (t === "proyecciones") {
      if (fila.estado === "cerrada" && filas.some((f) => f !== previa && f !== fila && f.estado === "cerrada" && f.anio_en_curso === fila.anio_en_curso)) {
        return err("23505", 'duplicate key value violates unique constraint "proyecciones_cerrada_anio_uniq"');
      }
      if (filas.some((f) => f !== previa && f !== fila && f.anio_en_curso === fila.anio_en_curso && String(f.nombre).toUpperCase() === String(fila.nombre).toUpperCase())) {
        return err("23505", 'duplicate key value violates unique constraint "proyecciones_nombre_anio_uniq"');
      }
      if (!["en_trabajo", "cerrada", "archivada"].includes(String(fila.estado))) return err("23514", 'violates check constraint "proyecciones_estado_check"');
    }
    if (t === "proyeccion_fila_anios") {
      if (nulo(fila.decidido) !== nulo(fila.origen)) return err("23514", 'new row for relation "proyeccion_fila_anios" violates check constraint "proyeccion_fila_anios_decision_check"');
      // 0030 (§2.9): la traza de IA solo con cifra manual (`decision_ia_fila_id is null or coalesce(origen = 'manual', false)`) y apuntando a una propuesta que existe.
      if (!nulo(fila.decision_ia_fila_id)) {
        if (fila.origen !== "manual") return err("23514", 'new row for relation "proyeccion_fila_anios" violates check constraint "proyeccion_fila_anios_decision_ia_origen_check"');
        if (!(estado.tablas.ia_propuestas_filas ?? []).some((x) => x.id === fila.decision_ia_fila_id)) return err("23503", 'insert or update on table "proyeccion_fila_anios" violates foreign key constraint "proyeccion_fila_anios_decision_ia_fila_id_fkey"');
      }
      for (const c of ["meses", "meses_propuestos", "origen_meses"]) {
        const v = fila[c];
        if (!nulo(v) && (!Array.isArray(v) || v.length !== 12)) return err("23514", `violates check constraint "proyeccion_fila_anios_${c}_check"`);
      }
      if (Array.isArray(fila.origen_meses) && fila.origen_meses.some((o) => o !== "real" && o !== "proyectado")) return err("23514", 'violates check constraint "proyeccion_fila_anios_origen_meses_check"');
      if ((fila.vendido as number) < 0) return err("23514", 'violates check constraint "proyeccion_fila_anios_vendido_check"');
      if (!nulo(fila.propuesto) && (fila.propuesto as number) < 0) return err("23514", 'violates check constraint "proyeccion_fila_anios_propuesto_check"');
      if (!nulo(fila.decidido) && (fila.decidido as number) < 0) return err("23514", 'violates check constraint "proyeccion_fila_anios_decidido_check"');
      if (!nulo(fila.subbloque) && fila.bloque !== "nuevas") return err("23514", 'violates check constraint "proyeccion_fila_anios_subbloque_bloque_check"');
      for (const c of ["decidido", "propuesto", "vendido", "referencia_alternativa", "referencia_tres_meses", "propuesta_al_decidir", "base_siguiente"]) {
        const v = fila[c];
        if (!nulo(v) && !Number.isInteger(v)) return err("22P02", `invalid input syntax for type integer: "${String(v)}" (${c})`);
      }
      if (!nulo(fila.base_siguiente) && (fila.base_siguiente as number) < 0) return err("23514", 'violates check constraint "proyeccion_fila_anios_base_siguiente_check"');
      if (!nulo(fila.base_normalizada) && (fila.base_normalizada as number) < 0) return err("23514", 'violates check constraint "proyeccion_fila_anios_base_normalizada_check"');
      for (const c of ["meses", "meses_propuestos"]) {
        const v = fila[c];
        if (Array.isArray(v) && v.some((x) => !Number.isInteger(x))) return err("22P02", `invalid input syntax for type integer (${c})`);
      }
    }
    if (t === "proyeccion_crecimientos") {
      const pct = Number(fila.pct);
      if (nulo(fila.pct) || !(pct >= -95 && pct <= 500)) return err("23514", 'new row for relation "proyeccion_crecimientos" violates check constraint "proyeccion_crecimientos_pct_check"');
      if (!nulo(fila.nota) && String(fila.nota).length > 300) return err("23514", 'violates check constraint "proyeccion_crecimientos_nota_len_check"');
      if (filas.some((f) => f !== previa && f !== fila && f.proyeccion_id === fila.proyeccion_id && f.genero_id === fila.genero_id && f.mundo_id === fila.mundo_id)) {
        return err("23505", 'duplicate key value violates unique constraint "proyeccion_crecimientos_celda_key"');
      }
      if (!nulo(fila.version) && !((fila.version as number) >= 1)) return err("23514", 'violates check constraint "proyeccion_crecimientos_version_check"');
    }
    if (t === "crecimientos_genero_mundo") {
      const pct = Number(fila.pct);
      if (nulo(fila.pct) || !(pct >= -95 && pct <= 500)) return err("23514", 'violates check constraint "crecimientos_genero_mundo_pct_check"');
      if (!nulo(fila.nota) && String(fila.nota).length > 300) return err("23514", 'violates check constraint "crecimientos_genero_mundo_nota_len_check"');
      if (!["vigente", "reemplazada", "retirada"].includes(String(fila.estado))) return err("23514", 'violates check constraint "crecimientos_genero_mundo_estado_check"');
      if (!((fila.version as number) >= 1)) return err("23514", 'violates check constraint "crecimientos_genero_mundo_version_check"');
      if (fila.alcance === "gm" && (nulo(fila.genero_id) || nulo(fila.mundo_id))) return err("23514", 'violates check constraint "crecimientos_genero_mundo_gm_check"');
      if (fila.alcance === "resto" && !(nulo(fila.genero_id) && nulo(fila.mundo_id))) return err("23514", 'violates check constraint "crecimientos_genero_mundo_resto_check"');
      const mismaClave = (f: Fila) => f !== previa && f !== fila && f.anio_aplicacion === fila.anio_aplicacion && f.alcance === fila.alcance && (f.genero_id ?? null) === (fila.genero_id ?? null) && (f.mundo_id ?? null) === (fila.mundo_id ?? null);
      if (filas.some((f) => mismaClave(f) && f.version === fila.version)) return err("23505", 'duplicate key value violates unique constraint "crecimientos_genero_mundo_version_uniq"');
      if (fila.estado === "vigente" && filas.some((f) => mismaClave(f) && f.estado === "vigente")) return err("23505", 'duplicate key value violates unique constraint "crecimientos_genero_mundo_vigente_uniq"');
    }
    if (t === "proyeccion_tiendas") {
      if (nulo(fila.decidido) !== nulo(fila.origen)) return err("23514", 'violates check constraint "proyeccion_tiendas_decision_check"');
      if (!nulo(fila.origen) && fila.origen !== "propuesta" && fila.origen !== "manual") return err("23514", 'violates check constraint "proyeccion_tiendas_origen_check"');
      if (!Array.isArray(fila.rampa) || fila.rampa.length < 1 || fila.rampa.length > 6) return err("23514", 'violates check constraint "proyeccion_tiendas_rampa_check"');
      for (const c of ["decidido", "propuesto", "vendido", "unidades_maduras", "referencia_alternativa", "referencia_tres_meses", "propuesta_al_decidir"]) {
        const v = fila[c];
        if (!nulo(v) && !Number.isInteger(v)) return err("22P02", `invalid input syntax for type integer: "${String(v)}" (${c})`);
      }
    }
    if (t === "tiendas" && nulo(fila.tienda_referencia_id) === false && fila.tienda_referencia_id === fila.id) {
      return err("23514", 'new row for relation "tiendas" violates check constraint "tiendas_referencia_no_propia_check"');
    }
    if (t === "proyeccion_filas") {
      if ((fila.nivel_proyectado === "GMLE") !== !nulo(fila.equivalencia_id)) return err("23514", 'violates check constraint "proyeccion_filas_nivel_equivalencia_check"');
    }
    if (t === "factores_volumen_atipico") {
      const r = fila.ratio_aplicado;
      if (!nulo(r) && !((r as number) > 0.05 && (r as number) <= 3)) return err("23514", 'violates check constraint "factores_volumen_atipico_ratio_aplicado_check"');
    }
    return null;
  }

  private completa(f: Fila): Fila {
    const base: Fila = {};
    for (const c of COLUMNAS[this.tabla] ?? []) base[c] = null;
    return {
      ...base,
      id: uuid(estado.siguienteId++),
      created_at: ahora(),
      updated_at: ahora(),
      ...(DEFECTOS[this.tabla] ?? {}),
      ...f,
    };
  }

  private cascada(tabla: string, ids: string[]) {
    if (tabla === "proyecciones") {
      const filas = (estado.tablas.proyeccion_filas ?? []).filter((f) => ids.includes(f.proyeccion_id as string));
      this.cascada("proyeccion_filas", filas.map((f) => f.id as string));
      estado.tablas.proyeccion_filas = (estado.tablas.proyeccion_filas ?? []).filter((f) => !ids.includes(f.proyeccion_id as string));
      estado.tablas.proyeccion_tiendas = (estado.tablas.proyeccion_tiendas ?? []).filter((f) => !ids.includes(f.proyeccion_id as string));
      estado.tablas.proyeccion_crecimientos = (estado.tablas.proyeccion_crecimientos ?? []).filter((f) => !ids.includes(f.proyeccion_id as string));
      // `on delete set null` de `proyeccion_referencia_id`: la versión aprobada sobrevive a la proyección de referencia.
      for (const v of estado.tablas.crecimientos_genero_mundo ?? []) if (ids.includes(v.proyeccion_referencia_id as string)) v.proyeccion_referencia_id = null;
    }
    if (tabla === "proyeccion_filas") {
      estado.tablas.proyeccion_fila_anios = (estado.tablas.proyeccion_fila_anios ?? []).filter((a) => !ids.includes(a.fila_id as string));
    }
  }

  private proyectar(f: Fila, seleccion: string): Fila {
    if (seleccion.trim() === "*") return { ...f };
    const salida: Fila = {};
    for (const parte of dividir(seleccion)) {
      // `relacion(...)` o, con alias, `alias:relacion(...)`.
      const conAlias = /^(\w+):(\w+)\((.*)\)$/.exec(parte);
      const m = conAlias ? ([conAlias[0], conAlias[2], conAlias[3]] as unknown as RegExpExecArray) : /^(\w+)\((.*)\)$/.exec(parte);
      const clave = conAlias ? conAlias[1] : m?.[1];
      const ruta = /^(\w+):(\w+)->(\w+)$/.exec(parte);
      if (ruta) {
        // `alias:columna->clave` de PostgREST sobre un jsonb.
        const json = f[ruta[2]];
        salida[ruta[1]] = json !== null && typeof json === "object" ? ((json as Fila)[ruta[3]] ?? null) : null;
      } else if (m) {
        const rel = RELACIONES[this.tabla]?.[m[1]];
        if (!rel) throw new Error(`relación no soportada: ${this.tabla} → ${m[1]}`);
        const tablaRel = estado.tablas[m[1]] ?? [];
        if (rel.tipo === "hijos") {
          const embebidos = this.filtrosEmbebidos.filter((x) => x.relacion === m[1]);
          salida[clave as string] = tablaRel.filter((h) => h[rel.fk] === f.id && embebidos.every((x) => h[x.columna] === x.valor)).map((h) => new Consulta(m[1]).proyectar(h, m[2]));
        } else {
          const padre = tablaRel.find((p) => p.id === f[rel.fk]);
          salida[clave as string] = padre ? new Consulta(m[1]).proyectar(padre, m[2]) : null;
        }
      } else if (parte === "*") {
        Object.assign(salida, f);
      } else if (parte in f) {
        salida[parte] = f[parte];
      }
    }
    return salida;
  }

  ejecutarAhora(): Resultado {
    return this.ejecutar(false);
  }

  private ejecutar(conTrigger: boolean): Resultado {
    if (estado.falloDeEscritura && this.modo !== "select") {
      const e = estado.falloDeEscritura(this.tabla, this.modo, this.carga);
      if (e) return { data: null, error: e };
    }
    const filas = (estado.tablas[this.tabla] ??= []);
    const coincide = (f: Fila) => this.filtros.every((p) => p(f));
    let afectadas: Fila[] = [];

    const guardar = (nueva: Fila): ErrorFalso | null => {
      const e = this.validar(nueva, filas, null);
      if (e) return e;
      filas.push(nueva);
      afectadas.push(nueva);
      return null;
    };

    if (this.modo === "insert") {
      const lista = Array.isArray(this.carga) ? this.carga : [this.carga];
      for (const l of lista) {
        const e = guardar(this.completa(l));
        if (e) return { data: null, error: e };
      }
    } else if (this.modo === "upsert") {
      const clave = this.onConflict ?? ONCONFLICT[this.tabla] ?? ["id"];
      const lista = Array.isArray(this.carga) ? this.carga : [this.carga];
      for (const l of lista) {
        const existente = filas.find((f) => clave.every((c) => f[c] === l[c]));
        if (existente) {
          const antes = { ...existente };
          Object.assign(existente, l, { updated_at: ahora() });
          const e = this.validar(existente, filas, existente);
          if (e) {
            Object.assign(existente, antes);
            return { data: null, error: e };
          }
          afectadas.push(existente);
        } else {
          const e = guardar(this.completa(l));
          if (e) return { data: null, error: e };
        }
      }
    } else if (this.modo === "update") {
      afectadas = filas.filter(coincide);
      for (const f of afectadas) {
        const antes = { ...f };
        // 0058: el trigger `set_updated_at` de `proyecciones` no mueve `updated_at` si el `update` solo cambió `calculo_avance` (el avance del cálculo).
        Object.assign(f, this.carga, soloCambiaAvance(this.tabla, f, this.carga as Fila) ? {} : { updated_at: ahora() });
        const e = this.validar(f, filas, f);
        if (e) {
          Object.assign(f, antes);
          return { data: null, error: e };
        }
      }
    } else if (this.modo === "delete") {
      afectadas = filas.filter(coincide);
      // `restrict` de la 0018: una tienda referente de otra o presente en una proyección no se elimina.
      if (this.tabla === "tiendas") {
        for (const f of afectadas) {
          const quien = (estado.tablas.tiendas ?? []).some((t) => t.tienda_referencia_id === f.id && !afectadas.includes(t))
            ? ["tiendas_tienda_referencia_id_fkey", "tiendas"]
            : (estado.tablas.proyeccion_filas ?? []).some((t) => t.tienda_id === f.id)
              ? ["proyeccion_filas_tienda_id_fkey", "proyeccion_filas"]
              : (estado.tablas.proyeccion_tiendas ?? []).some((t) => t.tienda_id === f.id)
                ? ["proyeccion_tiendas_tienda_id_fkey", "proyeccion_tiendas"]
                : null;
          if (quien) return { data: null, error: err("23503", `update or delete on table "tiendas" violates foreign key constraint "${quien[0]}" on table "${quien[1]}"`) };
        }
      }
      estado.tablas[this.tabla] = filas.filter((f) => !coincide(f));
      this.cascada(this.tabla, afectadas.map((f) => f.id as string));
    } else {
      afectadas = filas.filter(coincide);
      for (const [c, asc] of [...this.ordenes].reverse()) {
        afectadas = [...afectadas].sort((a, b) => {
          const x = a[c] as string | number;
          const y = b[c] as string | number;
          return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
        });
      }
      if (this.soloConteo) return { data: null, count: afectadas.length, error: null };
      afectadas = afectadas.slice(this.desde, this.hasta === Infinity ? undefined : this.hasta + 1);
      if (this.tope !== Infinity) afectadas = afectadas.slice(0, this.tope);
    }

    if (conTrigger && this.modo !== "select") subirRevision(this.tabla, afectadas);
    const devuelve = this.modo === "select" || this.pidioSelect;
    const datos = devuelve ? afectadas.map((f) => this.proyectar(f, this.seleccion ?? "*")) : null;
    if (this.una) return { data: datos?.[0] ?? null, error: null };
    return { data: datos, error: null };
  }
}

/** Inserta filas directamente (síncrono, con las mismas restricciones que la base); lanza si alguna falla. Para sembrar datos que no vienen de una ruta. */
export function sembrar(tabla: string, filas: Fila[]): Fila[] {
  const c = new Consulta(tabla).insert(filas).select("*");
  const r = c.ejecutarAhora();
  if (r.error) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.data as Fila[];
}

/** REND 1: una llamada `rpc` cuenta en el registro y en vuelo como cualquier consulta (`rpc:nombre`). */
export function medirRpc<T>(nombre: string, respuesta: PromiseLike<T>): Abortable<T> {
  return abortable(enVuelo({ tabla: `rpc:${nombre}`, modo: "rpc", conteo: false }, () => respuesta));
}

export function clienteFalso() {
  return {
    from: (t: string) => new Consulta(t),
    rpc: (nombre: string, args: Record<string, unknown>) => medirRpc(nombre, rpcM7(nombre, args)),
  };
}

function rpcM7(nombre: string, args: Record<string, unknown>) {
  if (nombre === "venta_tienda_nodos") {
    // 07f: el constructor real de PostgREST encadena `.abortSignal(...)`; la base falsa lo acepta y devuelve lo mismo.
    const pedido = args as { p_gml_ids: string[]; p_desde: string; p_hasta: string };
    estado.llamadasVentaTienda.push(pedido);
    const resultado = estado.errorVentaTienda
      ? { data: null, error: { ...estado.errorVentaTienda, details: null, hint: null } }
      : { data: estado.ventaTienda(pedido, estado.llamadasVentaTienda.length), error: null };
    return Promise.resolve(resultado);
  }
  if (estado.rpcViva && ["tomar_foto_proyeccion", "aprobar_direccion_con_foto", "registrar_herencia_anio", "pasar_viva", "deshacer_evento_proyeccion"].includes(nombre)) return Promise.resolve(estado.rpcViva(nombre, args));
  if (nombre !== "venta_proyeccion") throw new Error(`rpc inesperado: ${nombre}`);
  estado.llamadasVenta += 1;
  const errorVenta = estado.errorVenta ?? estado.errorVentaEn?.(estado.llamadasVenta, args as { p_gml_ids: string[] }) ?? null;
  if (errorVenta) return Promise.resolve({ data: null, error: { ...errorVenta, details: null, hint: null } });
  return Promise.resolve({ data: estado.venta(args as never, estado.llamadasVenta), error: null });
}
