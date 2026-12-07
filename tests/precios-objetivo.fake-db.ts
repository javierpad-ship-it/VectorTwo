/**
 * Base falsa en memoria para los handlers y el servicio de M15 · Precios objetivo, sin red ni datos reales (GML sintéticos HOMBRE · URBANO ·
 * DENIM y MUJER · CASUAL · BLUSAS, agrupaciones de la semilla de M2, planner P, comprador C, admin A).
 *
 * Imita lo que usan `src/lib/precios-objetivo/consultas.ts`, el guard real (tabla `perfiles`) y la búsqueda de la cerrada de M7:
 *   - `from(t).select(...)` con un embebido `proyeccion_fila_anios(...)` en `proyeccion_filas`; filtros `eq`, `lt`, `in` (también sobre el
 *     embebido, que filtra los hijos y no la fila, como PostgREST); `order` (asc/desc, varios), `range`, `limit`, `maybeSingle`;
 *   - el tope de PostgREST: ninguna respuesta pasa de 1 000 filas (`max-rows`), así que una lectura sin paginar se corta como en producción;
 *   - las escrituras directas (`insert`, `update`, `upsert`, `delete`) FALLAN: M15 solo escribe por `.rpc(` (R19);
 *   - `rpc` con un ESPEJO en memoria de las cuatro funciones de la `0052` (mismos motivos, mismo orden de comprobaciones) y de
 *     `flujo_huella_base` (lo que diga `bd.huella`).
 *
 * Anota las tablas tocadas (un `401`/`403` no llega a la base), las páginas leídas y las llamadas a funciones.
 */

export type Fila = Record<string, unknown>;
export type ErrorFalso = { code: string; message: string; details: null; hint: null };
type Resultado = { data: unknown; error: ErrorFalso | null };

export const MAX_FILAS_POSTGREST = 1000;

export const IDS = {
  admin: "00000000-0000-4000-8000-0000000000a1",
  planner: "00000000-0000-4000-8000-0000000000a2",
  comprador: "00000000-0000-4000-8000-0000000000a3",
  hombre: "00000000-0000-4000-8000-000000000101",
  mujer: "00000000-0000-4000-8000-000000000102",
  urbano: "00000000-0000-4000-8000-000000000201",
  casual: "00000000-0000-4000-8000-000000000202",
  denim: "00000000-0000-4000-8000-000000000301",
  blusas: "00000000-0000-4000-8000-000000000302",
  polos: "00000000-0000-4000-8000-000000000303",
  /** HOMBRE · URBANO · DENIM (vigente). */
  gmlDenim: "00000000-0000-4000-8000-000000000401",
  /** MUJER · CASUAL · BLUSAS (vigente). */
  gmlBlusas: "00000000-0000-4000-8000-000000000402",
  /** HOMBRE · URBANO · POLOS (la línea está inactiva: no vigente). */
  gmlPolos: "00000000-0000-4000-8000-000000000403",
  ultraLow: "00000000-0000-4000-8000-000000000501",
  midValue: "00000000-0000-4000-8000-000000000502",
  reconocido: "00000000-0000-4000-8000-000000000503",
  cerrada2025: "00000000-0000-4000-8000-000000000601",
  cerrada2026: "00000000-0000-4000-8000-000000000602",
} as const;

export const PERFILES = {
  admin: { id: IDS.admin, email: "a@example.invalid", nombre: "Admin A", rol: "admin", activo: true },
  planner: { id: IDS.planner, email: "p@example.invalid", nombre: "Planner P", rol: "planner", activo: true },
  comprador: { id: IDS.comprador, email: "c@example.invalid", nombre: "Comprador C", rol: "comprador", activo: true },
};

export const PARAMETROS_V1: Fila = {
  id: "00000000-0000-4000-8000-000000000701",
  version: 1,
  factor_peru: 1,
  factor_panama: 1.25,
  factor_usa: 1.35,
  factor_europa: 1.3,
  factor_asia: 1.3,
  tipo_cambio_usd: 3.5,
  tipo_cambio_eur: 4.1,
  igv_pct: 18,
  nota: "Valores de Javier (2026-12-05)",
  perfil_id: null,
  usuario_nombre: "Sistema",
  created_at: "2026-12-05T10:00:00.000000+00:00",
};

/** El estado de la prueba: tablas, sesión, huella del flujo y anotaciones. */
export const bd = {
  tablas: {} as Record<string, Fila[]>,
  usuario: null as { id: string; email: string } | null,
  huella: null as unknown,
  tablasTocadas: [] as string[],
  paginas: [] as { tabla: string; desde: number | null; hasta: number | null; devueltas: number }[],
  rpcs: [] as { nombre: string; args: Record<string, unknown> }[],
  /** Hace fallar una función (el test decide cuál) con un error de Postgres. */
  falloRpc: null as ((nombre: string) => ErrorFalso | null) | null,
  /** Hace fallar la lectura de una tabla (el test decide cuál) con un error de Postgres. */
  falloTabla: null as ((tabla: string) => ErrorFalso | null) | null,
  /** Sustituye la respuesta de una función (para probar respuestas que el espejo no da). */
  respuestaRpc: null as ((nombre: string, args: Record<string, unknown>) => unknown) | null,
};

let reloj = 0;
let siguiente = 1;
const uuid = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
/** Marcas de tiempo con microsegundos, como las da PostgREST. */
export const marca = (n: number) => `${new Date(Date.UTC(2026, 11, 7, 12, 0, 0) + n * 1000).toISOString().slice(0, 19)}.000000+00:00`;
const ahora = () => marca(reloj++);

export function fixtureBase(): Record<string, Fila[]> {
  const t = "2026-01-01T00:00:00.000000+00:00";
  return {
    perfiles: Object.values(PERFILES).map((p) => ({ ...p, created_at: t, updated_at: t })),
    generos: [
      { id: IDS.hombre, codigo: "H", nombre: "HOMBRE", orden: 1, activo: true },
      { id: IDS.mujer, codigo: "M", nombre: "MUJER", orden: 2, activo: true },
    ],
    mundos: [
      { id: IDS.urbano, codigo: "URB", nombre: "URBANO", orden: 1, activo: true },
      { id: IDS.casual, codigo: "CAS", nombre: "CASUAL", orden: 2, activo: true },
    ],
    lineas: [
      { id: IDS.denim, codigo: "DEN", nombre: "DENIM", temporada: "Todo el año", activo: true },
      { id: IDS.blusas, codigo: "BLU", nombre: "BLUSAS", temporada: "Todo el año", activo: true },
      { id: IDS.polos, codigo: "POL", nombre: "POLOS", temporada: "Todo el año", activo: false },
    ],
    genero_mundo_linea: [
      { id: IDS.gmlDenim, genero_id: IDS.hombre, mundo_id: IDS.urbano, linea_id: IDS.denim, activo: true, nivel_planificacion: "GML" },
      { id: IDS.gmlBlusas, genero_id: IDS.mujer, mundo_id: IDS.casual, linea_id: IDS.blusas, activo: true, nivel_planificacion: "GML" },
      { id: IDS.gmlPolos, genero_id: IDS.hombre, mundo_id: IDS.urbano, linea_id: IDS.polos, activo: true, nivel_planificacion: "GML" },
    ],
    agrupaciones_marca: [
      { id: IDS.ultraLow, codigo: "ULTRA_LOW", nombre: "ULTRA LOW", orden: 1, activo: true },
      { id: IDS.midValue, codigo: "MID_VALUE", nombre: "MID VALUE", orden: 2, activo: false },
      { id: IDS.reconocido, codigo: "RECONOCIDO", nombre: "RECONOCIDO", orden: 4, activo: true },
    ],
    parametros_teoricos: [{ ...PARAMETROS_V1 }],
    precios_objetivo: [],
    precio_objetivo_eventos: [],
    proveedores: [
      { id: "00000000-0000-4000-8000-000000000801", nombre: "Proveedor Norte", pais: "China", activo: true },
      { id: "00000000-0000-4000-8000-000000000802", nombre: "Taller Lima Centro", pais: null, activo: true },
      { id: "00000000-0000-4000-8000-000000000803", nombre: "Feria Sur", pais: "  ", activo: true },
      { id: "00000000-0000-4000-8000-000000000804", nombre: "Viejo", pais: null, activo: false },
    ],
    proyecciones: [],
    proyeccion_filas: [],
    proyeccion_fila_anios: [],
  };
}

export function reiniciar(tablas: Record<string, Fila[]> = fixtureBase()) {
  bd.tablas = Object.fromEntries(Object.entries(tablas).map(([k, v]) => [k, v.map((f) => ({ ...f }))]));
  bd.usuario = null;
  bd.huella = null;
  bd.tablasTocadas = [];
  bd.paginas = [];
  bd.rpcs = [];
  bd.falloRpc = null;
  bd.falloTabla = null;
  bd.respuestaRpc = null;
  reloj = 0;
  siguiente = 1;
}

export function comoRol(rol: "admin" | "planner" | "comprador" | null) {
  bd.usuario = rol === null ? null : { id: PERFILES[rol].id, email: PERFILES[rol].email };
}

const compara = (a: unknown, b: unknown): number => {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) < String(b) ? -1 : 1;
};

type Filtro = { col: string; prueba: (v: unknown) => boolean };

class Consulta implements PromiseLike<Resultado> {
  private filtros: Filtro[] = [];
  private ordenes: [string, boolean][] = [];
  private desde: number | null = null;
  private hasta: number | null = null;
  private tope: number | null = null;
  private una = false;
  private embebido: string | null = null;
  private escritura: string | null = null;

  constructor(private readonly tabla: string) {
    bd.tablasTocadas.push(tabla);
  }
  select(sel = "*") {
    const m = /(\w+)\(/.exec(sel);
    this.embebido = m ? m[1] : null;
    return this;
  }
  insert() {
    this.escritura = "insert";
    return this;
  }
  update() {
    this.escritura = "update";
    return this;
  }
  upsert() {
    this.escritura = "upsert";
    return this;
  }
  delete() {
    this.escritura = "delete";
    return this;
  }
  eq(col: string, v: unknown) {
    this.filtros.push({ col, prueba: (x) => x === v });
    return this;
  }
  lt(col: string, v: unknown) {
    this.filtros.push({ col, prueba: (x) => compara(x, v) < 0 });
    return this;
  }
  in(col: string, vs: readonly unknown[]) {
    this.filtros.push({ col, prueba: (x) => vs.includes(x) });
    return this;
  }
  order(col: string, o?: { ascending?: boolean }) {
    this.ordenes.push([col, o?.ascending !== false]);
    return this;
  }
  range(d: number, h: number) {
    this.desde = d;
    this.hasta = h;
    return this;
  }
  limit(n: number) {
    this.tope = n;
    return this;
  }
  maybeSingle() {
    this.una = true;
    return this;
  }
  abortSignal() {
    return this;
  }
  then<A = Resultado, B = never>(ok?: ((v: Resultado) => A | PromiseLike<A>) | null, ko?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return Promise.resolve(this.ejecutar()).then(ok, ko);
  }

  private ejecutar(): Resultado {
    if (this.escritura) {
      return { data: null, error: { code: "42501", message: `escritura directa (${this.escritura}) sobre ${this.tabla}: M15 solo escribe por rpc`, details: null, hint: null } };
    }
    const fallo = bd.falloTabla?.(this.tabla);
    if (fallo) return { data: null, error: fallo };
    const propios = this.filtros.filter((f) => !f.col.includes("."));
    const deHijos = this.filtros.filter((f) => f.col.includes("."));
    let filas = (bd.tablas[this.tabla] ?? []).filter((f) => propios.every((p) => p.prueba(f[p.col])));
    if (this.ordenes.length > 0) {
      filas = [...filas].sort((a, b) => {
        for (const [col, asc] of this.ordenes) {
          const c = compara(a[col], b[col]);
          if (c !== 0) return asc ? c : -c;
        }
        return 0;
      });
    }
    if (this.desde !== null && this.hasta !== null) filas = filas.slice(this.desde, this.hasta + 1);
    if (this.tope !== null) filas = filas.slice(0, this.tope);
    filas = filas.slice(0, MAX_FILAS_POSTGREST);
    bd.paginas.push({ tabla: this.tabla, desde: this.desde, hasta: this.hasta, devueltas: filas.length });

    let salida = filas.map((f) => ({ ...f }));
    if (this.embebido === "proyeccion_fila_anios") {
      const hijos = bd.tablas.proyeccion_fila_anios ?? [];
      salida = salida.map((f) => ({
        ...f,
        proyeccion_fila_anios: hijos
          .filter((h) => h.fila_id === f.id)
          .filter((h) => deHijos.every((p) => p.prueba(h[p.col.slice(p.col.indexOf(".") + 1)])))
          .map((h) => ({ ...h })),
      }));
    }
    if (this.una) {
      if (salida.length > 1) return { data: null, error: { code: "PGRST116", message: "más de una fila", details: null, hint: null } };
      return { data: salida[0] ?? null, error: null };
    }
    return { data: salida, error: null };
  }
}

// ─── Espejo de las funciones de la 0052 ───

type Actor = { perfil_id?: string; usuario_nombre?: string | null };
const redondear = (v: unknown, d: number) => Math.round(Number(v) * 10 ** d) / 10 ** d;
const versionVigente = () => Math.max(...(bd.tablas.parametros_teoricos ?? []).map((p) => Number(p.version)));

function vigenciaGml(gmlId: string): { existe: boolean; vigente: boolean; nombre: string } {
  const n = (bd.tablas.genero_mundo_linea ?? []).find((x) => x.id === gmlId);
  if (!n) return { existe: false, vigente: false, nombre: "" };
  const g = bd.tablas.generos.find((x) => x.id === n.genero_id) as Fila;
  const m = bd.tablas.mundos.find((x) => x.id === n.mundo_id) as Fila;
  const l = bd.tablas.lineas.find((x) => x.id === n.linea_id) as Fila;
  return { existe: true, vigente: Boolean(n.activo && g.activo && m.activo && l.activo), nombre: `${g.nombre} · ${m.nombre} · ${l.nombre}` };
}

const fotoValores = (f: Fila) => ({ pvp_maximo: f.pvp_maximo, pvp_minimo: f.pvp_minimo, marcaje: f.marcaje, nota: f.nota, activo: f.activo });

function evento(fila: Fila, accion: string, antes: Fila | null, actor: Actor, lote: string | null = null, archivo: string | null = null) {
  const agr = bd.tablas.agrupaciones_marca.find((a) => a.id === fila.agrupacion_marca_id) as Fila;
  bd.tablas.precio_objetivo_eventos.push({
    id: uuid(siguiente++),
    precio_objetivo_id: fila.id,
    combinacion: `${vigenciaGml(String(fila.genero_mundo_linea_id)).nombre} × ${agr.nombre}`,
    accion,
    origen: lote ? "importacion" : "pantalla",
    lote_id: lote,
    archivo_nombre: archivo,
    antes,
    despues: fotoValores(fila),
    resumen: accion,
    parametros_version: versionVigente(),
    perfil_id: actor.perfil_id ?? null,
    usuario_nombre: actor.usuario_nombre ?? null,
    created_at: ahora(),
  });
}

function escribirPrecio(existente: Fila | undefined, gml: string, agr: string, v: Fila, actor: Actor): { fila: Fila; accion: string; antes: Fila | null } {
  const valores = { pvp_maximo: redondear(v.pvp_maximo, 2), pvp_minimo: redondear(v.pvp_minimo, 2), marcaje: redondear(v.marcaje, 3), nota: (String(v.nota ?? "").trim() || null) as string | null };
  if (!existente) {
    const t = ahora();
    const fila: Fila = { id: uuid(siguiente++), genero_mundo_linea_id: gml, agrupacion_marca_id: agr, ...valores, revision: 1, activo: true, updated_by_id: actor.perfil_id ?? null, updated_by_nombre: actor.usuario_nombre ?? null, created_at: t, updated_at: t };
    bd.tablas.precios_objetivo.push(fila);
    return { fila, accion: "crear", antes: null };
  }
  const antes = fotoValores(existente);
  const accion = existente.activo ? "editar" : "reactivar";
  Object.assign(existente, valores, { activo: true, revision: Number(existente.revision) + 1, updated_by_id: actor.perfil_id ?? null, updated_by_nombre: actor.usuario_nombre ?? null, updated_at: ahora() });
  return { fila: existente, accion, antes };
}

const iguales = (f: Fila, v: Fila) =>
  f.activo === true &&
  f.pvp_maximo === redondear(v.pvp_maximo, 2) &&
  f.pvp_minimo === redondear(v.pvp_minimo, 2) &&
  f.marcaje === redondear(v.marcaje, 3) &&
  (f.nota ?? null) === (String(v.nota ?? "").trim() || null);

const ESPEJO: Record<string, (a: Record<string, unknown>) => unknown> = {
  flujo_huella_base: () => bd.huella,

  guardar_precio_objetivo: (a) => {
    const gml = String(a.p_gml);
    const agr = String(a.p_agrupacion);
    const v = a.p_valores as Fila;
    const actor = a.p_actor as Actor;
    const g = vigenciaGml(gml);
    if (!g.existe) return { ok: false, motivo: "gml_no_encontrado" };
    const agrupacion = bd.tablas.agrupaciones_marca.find((x) => x.id === agr);
    if (!agrupacion) return { ok: false, motivo: "agrupacion_no_encontrada" };
    if (!g.vigente || !agrupacion.activo) return { ok: false, motivo: "combinacion_no_vigente" };
    const fila = bd.tablas.precios_objetivo.find((p) => p.genero_mundo_linea_id === gml && p.agrupacion_marca_id === agr);
    if (!fila && a.p_revision !== null) return { ok: false, motivo: "precio_cambio", revision: null };
    if (fila && (a.p_revision === null || a.p_revision !== fila.revision)) return { ok: false, motivo: "precio_cambio", revision: fila.revision };
    if (fila && iguales(fila, v)) return { ok: true, accion: "sin_cambios", definicion: { ...fila }, parametros_version: versionVigente() };
    const r = escribirPrecio(fila, gml, agr, v, actor);
    evento(r.fila, r.accion, r.antes, actor);
    return { ok: true, accion: r.accion, definicion: { ...r.fila }, parametros_version: versionVigente() };
  },

  quitar_precio_objetivo: (a) => {
    const fila = bd.tablas.precios_objetivo.find((p) => p.id === a.p_id);
    if (!fila) return { ok: false, motivo: "no_encontrado" };
    if (!fila.activo) return { ok: false, motivo: "ya_quitado", revision: fila.revision };
    if (a.p_revision !== fila.revision) return { ok: false, motivo: "precio_cambio", revision: fila.revision };
    const antes = fotoValores(fila);
    const actor = a.p_actor as Actor;
    Object.assign(fila, { activo: false, revision: Number(fila.revision) + 1, updated_by_id: actor.perfil_id ?? null, updated_by_nombre: actor.usuario_nombre ?? null, updated_at: ahora() });
    evento(fila, "quitar", antes, actor);
    return { ok: true, definicion: { ...fila }, parametros_version: versionVigente() };
  },

  importar_precios_objetivo: (a) => {
    const filas = a.p_filas as Fila[];
    if (filas.length > 5000) return { ok: false, motivo: "demasiadas_filas" };
    const actor = a.p_actor as Actor;
    const clave = (f: Fila) => ({ gml_id: f.gml_id, agrupacion_marca_id: f.agrupacion_marca_id });
    const orden = (x: { gml_id: unknown; agrupacion_marca_id: unknown }, y: { gml_id: unknown; agrupacion_marca_id: unknown }) =>
      compara(x.gml_id, y.gml_id) || compara(x.agrupacion_marca_id, y.agrupacion_marca_id);
    const noVigentes = filas
      .filter((f) => !vigenciaGml(String(f.gml_id)).vigente || !bd.tablas.agrupaciones_marca.find((x) => x.id === f.agrupacion_marca_id)?.activo)
      .map(clave)
      .sort(orden);
    if (noVigentes.length > 0) return { ok: false, motivo: "combinacion_no_vigente", claves: noVigentes };
    const existente = (f: Fila) => bd.tablas.precios_objetivo.find((p) => p.genero_mundo_linea_id === f.gml_id && p.agrupacion_marca_id === f.agrupacion_marca_id);
    const cambiaron = filas
      .filter((f) => {
        const e = existente(f);
        return e ? f.revision_esperada !== e.revision : f.revision_esperada !== null;
      })
      .map(clave)
      .sort(orden);
    if (cambiaron.length > 0) return { ok: false, motivo: "precios_cambiaron", claves: cambiaron };
    const lote = uuid(siguiente++);
    const conteos = { crear: 0, editar: 0, reactivar: 0, sin_cambios: 0 };
    for (const f of [...filas].sort((x, y) => orden(clave(x), clave(y)))) {
      const e = existente(f);
      if (e && iguales(e, f)) {
        conteos.sin_cambios++;
        continue;
      }
      const r = escribirPrecio(e, String(f.gml_id), String(f.agrupacion_marca_id), f, actor);
      conteos[r.accion as "crear" | "editar" | "reactivar"]++;
      evento(r.fila, r.accion, r.antes, actor, lote, String(a.p_archivo));
    }
    return { ok: true, lote_id: lote, parametros_version: versionVigente(), conteos };
  },

  guardar_parametros_teoricos: (a) => {
    const vig = [...bd.tablas.parametros_teoricos].sort((x, y) => Number(y.version) - Number(x.version))[0];
    if (a.p_base_version !== vig.version) return { ok: false, motivo: "parametros_cambiaron", version: vig.version };
    const p = a.p_parametros as Fila;
    const valores = {
      factor_peru: redondear(p.factor_peru, 3),
      factor_panama: redondear(p.factor_panama, 3),
      factor_usa: redondear(p.factor_usa, 3),
      factor_europa: redondear(p.factor_europa, 3),
      factor_asia: redondear(p.factor_asia, 3),
      tipo_cambio_usd: redondear(p.tipo_cambio_usd, 4),
      tipo_cambio_eur: redondear(p.tipo_cambio_eur, 4),
      igv_pct: redondear(p.igv_pct, 2),
    };
    if (Object.entries(valores).every(([k, v]) => vig[k] === v)) return { ok: true, accion: "sin_cambios", vigente: { ...vig } };
    const actor = a.p_actor as Actor;
    const nueva = { id: uuid(siguiente++), version: Number(vig.version) + 1, ...valores, nota: String(p.nota ?? "").trim() || null, perfil_id: actor.perfil_id ?? null, usuario_nombre: actor.usuario_nombre ?? null, created_at: ahora() };
    bd.tablas.parametros_teoricos.push(nueva);
    return { ok: true, accion: "guardada", vigente: { ...nueva } };
  },
};

export function clienteFalso() {
  return {
    from: (tabla: string) => new Consulta(tabla),
    rpc: async (nombre: string, args: Record<string, unknown> = {}) => {
      bd.rpcs.push({ nombre, args: JSON.parse(JSON.stringify(args)) as Record<string, unknown> });
      const fallo = bd.falloRpc?.(nombre);
      if (fallo) return { data: null, error: fallo };
      if (bd.respuestaRpc) {
        const r = bd.respuestaRpc(nombre, args);
        if (r !== undefined) return { data: r, error: null };
      }
      const f = ESPEJO[nombre];
      if (!f) return { data: null, error: { code: "42883", message: `función desconocida ${nombre}`, details: null, hint: null } };
      return { data: f(JSON.parse(JSON.stringify(args)) as Record<string, unknown>), error: null };
    },
  };
}

/** Cliente de sesión falso para el guard real (`supabaseServer`). */
export function servidorFalso() {
  return { auth: { getUser: async () => ({ data: { user: bd.usuario } }) } };
}
