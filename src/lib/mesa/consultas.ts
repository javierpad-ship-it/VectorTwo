import "server-only";
import { ROLES_EDITAN_MAESTROS } from "@/lib/auth/roles";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { conMensajeLecturaLenta, plazoLectura } from "@/lib/api/plazos";
import { leerTodo } from "@/lib/arbol/consultas";
import { leerNivelesProyectados } from "@/lib/proyeccion/consultas";
import type { Database, Json, Tables, TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import type { CodigoAvisoMesa, Temporada, ValorTienda } from "./tipos-api";

/**
 * Entrada y salida de datos de la mesa de decisión (ficha 07j, §3). ÚNICO archivo de `src/` que nombra las tablas de la `0044` (`laminas`,
 * `lamina_gml`, `lamina_grupos_gmle`, `lamina_grupo_equivalencias`, `plan_luis`, `mesa_corridas`, `mesa_valores_tienda`, `mesa_valores_prototipo`,
 * `decisiones_lamina`) y sus funciones (prueba estática). Solo servidor; lo llama `servicio.ts` con `supabaseAdmin()`.
 *
 * Lecturas grandes por RPC compacta (`mesa_leer_corrida`, `mesa_estado_laminas`) o `leerTodo` (I14): nada se corta en 1 000 filas. El listado
 * NUNCA selecciona `foto` (solo `leerFotoDecision`, de una decisión). Las escrituras son dos RPC (`guardar_corrida_mesa` y
 * `registrar_decision_lamina`; desde E1c nadie llama a la función de importación del prototipo de la 0044, que queda en la base sin uso), un `update` de `laminas` (nota,
 * orden y activo) y, por «todo GML en una lámina», el catálogo y la composición (E1c), los `insert` de láminas, vínculos y grupos de GMLE y el
 * `update` de `activo` de `lamina_gml`. Las lecturas pesadas llevan el plazo
 * de 7,5 s; las escrituras nunca.
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: PostgrestError | null };

const esObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const arreglo = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown): string | null => (typeof v === "string" ? v : null);
const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const enteroONulo = (v: unknown): number | null => {
  const n = numero(v);
  return n === null ? null : Math.round(n);
};

export const MENSAJE_MESA_LENTA = "La mesa tardó demasiado en leerse. Vuelve a intentarlo en un minuto (la segunda vez suele salir de la caché).";
export const MENSAJE_MOTOR_LENTO = "Leer la venta para el motor por tienda tardó demasiado y se canceló. No se guardó ninguna corrida: vuelve a intentarlo en un minuto.";

// ─── Tablas ───

export type LaminaDb = Pick<
  Tables<"laminas">,
  "id" | "genero_id" | "mundo_id" | "titulo" | "es_otras" | "nota" | "luis_grupo" | "orden" | "origen" | "dividida_de" | "version_composicion" | "activo"
>;
const COLUMNAS_LAMINA = "id, genero_id, mundo_id, titulo, es_otras, nota, luis_grupo, orden, origen, dividida_de, version_composicion, activo";

/** Todas las láminas (activas e inactivas), por id. */
export function leerLaminas(db: Db): Promise<Resultado<LaminaDb[]>> {
  return leerTodo<LaminaDb>((d, h) => db.from("laminas").select(COLUMNAS_LAMINA).order("id").range(d, h));
}

export async function leerLamina(db: Db, id: string): Promise<Resultado<LaminaDb | null>> {
  const { data, error } = await db.from("laminas").select(COLUMNAS_LAMINA).eq("id", id).maybeSingle();
  return { data: (data as LaminaDb | null) ?? null, error };
}

export async function actualizarLamina(db: Db, id: string, cambio: Pick<TablesUpdate<"laminas">, "nota" | "orden" | "activo">): Promise<Resultado<LaminaDb | null>> {
  const { data, error } = await db.from("laminas").update(cambio).eq("id", id).select(COLUMNAS_LAMINA).maybeSingle();
  return { data: (data as LaminaDb | null) ?? null, error };
}

/**
 * Crea la «Otras líneas menores» de un género (regla «todo GML en una lámina», 2026-12-02): `es_otras`, `mundo_id` nulo (la base admite una por
 * género), `origen = 'mesa'`, sin decisiones. Un `23505` (otra petición la creó a la vez, o el id ya existe) vuelve como error y el servicio relee.
 */
export async function crearLaminaOtras(db: Db, l: { id: string; genero_id: string; titulo: string }): Promise<Resultado<LaminaDb | null>> {
  const fila: TablesInsert<"laminas"> = { id: l.id, genero_id: l.genero_id, mundo_id: null, titulo: l.titulo, es_otras: true, origen: "mesa" };
  const { data, error } = await db.from("laminas").insert(fila).select(COLUMNAS_LAMINA).maybeSingle();
  return { data: (data as LaminaDb | null) ?? null, error };
}

/**
 * Agrega GML a láminas como `propio` (auto-agregado a «Otras»). Si el lote choca con el único «un GML en una sola lámina activa» (`23505`: otra
 * petición los agregó a la vez), se reintenta de a uno y los que ya están se saltan. Devuelve cuántos se insertaron.
 */
export async function agregarVinculos(db: Db, filas: readonly { lamina_id: string; gml_id: string }[]): Promise<Resultado<number>> {
  if (filas.length === 0) return { data: 0, error: null };
  const insertar = (f: readonly { lamina_id: string; gml_id: string }[]) =>
    db.from("lamina_gml").insert(f.map((x): TablesInsert<"lamina_gml"> => ({ lamina_id: x.lamina_id, gml_id: x.gml_id, rol: "propio" })));
  const lote = await insertar(filas);
  if (!lote.error) return { data: filas.length, error: null };
  if (lote.error.code !== "23505") return { data: 0, error: lote.error };
  let n = 0;
  for (const f of filas) {
    const r = await insertar([f]);
    if (!r.error) n += 1;
    else if (r.error.code !== "23505") return { data: n, error: r.error };
  }
  return { data: n, error: null };
}

/**
 * Activa o desactiva vínculos lámina × GML por id (la 0044 da `update` de `lamina_gml` a `service_role`). Lo usan: retirar una lámina (sus vínculos
 * se desactivan ANTES que la lámina, H1 de QA), reactivarla (vuelven los que se pueden), y el importador (saca GML de una «Otras» automática
 * antes de que la RPC los meta en una lámina del archivo). Lotes de 200. Devuelve cuántas filas cambiaron.
 */
export async function cambiarActivoVinculos(db: Db, ids: readonly string[], activo: boolean): Promise<Resultado<number>> {
  let n = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200);
    const { data, error } = await db.from("lamina_gml").update({ activo }).in("id", [...lote]).select("id");
    if (error) return { data: n, error };
    n += (data ?? []).length;
  }
  return { data: n, error: null };
}

/** Vínculos INACTIVOS de una lámina, el más reciente primero (para reactivarla: vuelve el último de cada GML). */
export function leerVinculosInactivos(db: Db, laminaId: string): Promise<Resultado<(VinculoDb & { updated_at: string })[]>> {
  return leerTodo<VinculoDb & { updated_at: string }>((d, h) =>
    db
      .from("lamina_gml")
      .select("id, lamina_id, gml_id, rol, destino_gml_id, activo, updated_at")
      .eq("lamina_id", laminaId)
      .eq("activo", false)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(d, h)
  );
}

/** Decisiones (de cualquier año) de unas láminas, sin documento: solo lo que hace falta para saber si tienen decisiones o aprobación vigente. */
export async function leerDecisionesDeLaminas(db: Db, laminaIds: readonly string[]): Promise<Resultado<{ lamina_id: string; anio: number; version: number; tipo: string }[]>> {
  if (laminaIds.length === 0) return { data: [], error: null };
  return leerTodo<{ lamina_id: string; anio: number; version: number; tipo: string }>((d, h) =>
    db.from("decisiones_lamina").select("lamina_id, anio, version, tipo").in("lamina_id", [...laminaIds]).order("id").range(d, h)
  );
}

/** GML con filas activas en las proyecciones dadas (las en trabajo del año): alcance de «todo GML en una lámina». Lee con la consulta de M7 (paginada). */
export async function leerGmlDeProyecciones(db: Db, proyeccionIds: readonly string[]): Promise<Resultado<Set<string>>> {
  const gml = new Set<string>();
  for (const id of proyeccionIds) {
    const r = await leerNivelesProyectados(db, id);
    if (r.error) return { data: gml, error: r.error };
    for (const f of r.data) gml.add(f.gml_id);
  }
  return { data: gml, error: null };
}

export type VinculoDb = Pick<Tables<"lamina_gml">, "id" | "lamina_id" | "gml_id" | "rol" | "destino_gml_id" | "activo">;

/** Vínculos ACTIVOS lámina × GML (paginados: pueden pasar de 1 000, R39). */
export function leerVinculos(db: Db, laminaIds?: readonly string[]): Promise<Resultado<VinculoDb[]>> {
  return leerTodo<VinculoDb>((d, h) => {
    let q = db.from("lamina_gml").select("id, lamina_id, gml_id, rol, destino_gml_id, activo").eq("activo", true);
    if (laminaIds) q = q.in("lamina_id", [...laminaIds]);
    return q.order("id").range(d, h);
  });
}

/**
 * 08l (Necesidades de compra, §2.2): `gml_id → lamina_id` de los vínculos ACTIVOS, en una sola lectura paginada (un GML tiene a lo sumo un
 * vínculo activo: `lamina_gml_gml_activo_uniq`). Con `gmlIds`, solo esos (en el servidor se filtra después: la lista puede ser larga para la URL).
 * Solo lectura; lo pide el servicio de Necesidades únicamente para los roles que ven la Mesa.
 */
export async function laminasDeGmls(db: Db, gmlIds?: ReadonlySet<string>): Promise<Resultado<Map<string, string>>> {
  const r = await leerTodo<Pick<Tables<"lamina_gml">, "id" | "lamina_id" | "gml_id">>((d, h) =>
    db.from("lamina_gml").select("id, lamina_id, gml_id").eq("activo", true).order("id").range(d, h)
  );
  const salida = new Map<string, string>();
  if (r.error) return { data: salida, error: r.error };
  for (const v of r.data) {
    if (gmlIds && !gmlIds.has(v.gml_id)) continue;
    if (!salida.has(v.gml_id)) salida.set(v.gml_id, v.lamina_id);
  }
  return { data: salida, error: null };
}

export type GrupoGmleDb = Pick<Tables<"lamina_grupos_gmle">, "id" | "lamina_id" | "grupo" | "es_resto" | "descripcion" | "orden">;

/** Grupos de GMLE activos de unas láminas, con cuántas equivalencias activas tiene cada uno (0 = «por definir»). */
export async function leerGruposGmle(db: Db, laminaIds: readonly string[]): Promise<Resultado<(GrupoGmleDb & { equivalencias: number })[]>> {
  if (laminaIds.length === 0) return { data: [], error: null };
  const grupos = await leerTodo<GrupoGmleDb>((d, h) =>
    db.from("lamina_grupos_gmle").select("id, lamina_id, grupo, es_resto, descripcion, orden").eq("activo", true).in("lamina_id", [...laminaIds]).order("id").range(d, h)
  );
  if (grupos.error) return { data: [], error: grupos.error };
  const ids = grupos.data.map((g) => g.id);
  const cuentas = new Map<string, number>();
  if (ids.length > 0) {
    const eqs = await leerTodo<{ grupo_id: string }>((d, h) => db.from("lamina_grupo_equivalencias").select("grupo_id").eq("activo", true).in("grupo_id", ids).order("id").range(d, h));
    if (eqs.error) return { data: [], error: eqs.error };
    for (const e of eqs.data) cuentas.set(e.grupo_id, (cuentas.get(e.grupo_id) ?? 0) + 1);
  }
  return { data: grupos.data.map((g) => ({ ...g, equivalencias: cuentas.get(g.id) ?? 0 })), error: null };
}

export type PlanLuisDb = Pick<Tables<"plan_luis">, "id" | "luis_grupo" | "anio" | "real_anterior" | "real_ytd" | "cierre" | "siguiente" | "incluye_aperturas" | "archivo">;

/** Plan de Luis activo de un año. */
export function leerPlanLuis(db: Db, anio: number): Promise<Resultado<PlanLuisDb[]>> {
  return leerTodo<PlanLuisDb>((d, h) =>
    db.from("plan_luis").select("id, luis_grupo, anio, real_anterior, real_ytd, cierre, siguiente, incluye_aperturas, archivo").eq("anio", anio).eq("activo", true).order("id").range(d, h)
  );
}

export type CorridaDb = Pick<
  Tables<"mesa_corridas">,
  | "id"
  | "anio"
  | "k_prima"
  | "parametros"
  | "version_motor"
  | "origen"
  | "archivo_prototipo"
  | "bloques"
  | "huella_cargas"
  | "huella_maestros"
  | "huella"
  | "resumen"
  | "usuario_nombre"
  | "activo"
  | "created_at"
>;
const COLUMNAS_CORRIDA = "id, anio, k_prima, parametros, version_motor, origen, archivo_prototipo, bloques, huella_cargas, huella_maestros, huella, resumen, usuario_nombre, activo, created_at";

/** Las corridas activas de un año, la más reciente primero (a lo sumo `limite`). */
export async function leerCorridasDelAnio(db: Db, anio: number, limite = 30): Promise<Resultado<CorridaDb[]>> {
  const { data, error } = await db
    .from("mesa_corridas")
    .select(COLUMNAS_CORRIDA)
    .eq("anio", anio)
    .eq("activo", true)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite);
  return { data: (data ?? []) as CorridaDb[], error };
}

export async function leerCorridaPorId(db: Db, id: string): Promise<Resultado<CorridaDb | null>> {
  const { data, error } = await db.from("mesa_corridas").select(COLUMNAS_CORRIDA).eq("id", id).maybeSingle();
  return { data: (data as CorridaDb | null) ?? null, error };
}

/** Años con alguna corrida activa (las decisiones exigen una corrida del mismo año, así que cubren también los años con decisiones). */
export async function leerAniosConCorridas(db: Db): Promise<Resultado<number[]>> {
  const r = await leerTodo<{ anio: number }>((d, h) => db.from("mesa_corridas").select("anio").eq("activo", true).order("anio").range(d, h));
  return { data: [...new Set(r.data.map((x) => x.anio))].sort((a, b) => b - a), error: r.error };
}

export type DecisionDb = Pick<
  Tables<"decisiones_lamina">,
  | "id"
  | "lamina_id"
  | "anio"
  | "version"
  | "tipo"
  | "origen"
  | "corrida_id"
  | "proyeccion_id"
  | "gml_ids"
  | "tiendas"
  | "mix"
  | "eqmix"
  | "d_cierre"
  | "d_siguiente"
  | "nota"
  | "perfil_id"
  | "usuario_nombre"
  | "rol"
  | "fecha_origen"
  | "created_at"
>;
/** SIN `foto` (R39: el listado nunca la trae). */
const COLUMNAS_DECISION =
  "id, lamina_id, anio, version, tipo, origen, corrida_id, proyeccion_id, gml_ids, tiendas, mix, eqmix, d_cierre, d_siguiente, nota, perfil_id, usuario_nombre, rol, fecha_origen, created_at";

/** Las versiones de una lámina en un año, la más reciente primero (sin `foto`). */
export function leerVersionesLamina(db: Db, laminaId: string, anio: number): Promise<Resultado<DecisionDb[]>> {
  return leerTodo<DecisionDb>((d, h) =>
    db.from("decisiones_lamina").select(COLUMNAS_DECISION).eq("lamina_id", laminaId).eq("anio", anio).order("version", { ascending: false }).range(d, h)
  );
}

/** La foto de UNA decisión (la lámina abierta). */
export async function leerFotoDecision(db: Db, decisionId: string): Promise<Resultado<Json | null>> {
  const { data, error } = await db.from("decisiones_lamina").select("foto").eq("id", decisionId).maybeSingle();
  return { data: (data as { foto: Json | null } | null)?.foto ?? null, error };
}

/** Perfiles activos que deciden en la mesa (admin, planner y gerente de compras: `ROLES_EDITAN_MAESTROS`), a quienes se asignan las decisiones importadas. */
export async function leerPerfilesAsignables(db: Db): Promise<Resultado<{ id: string; nombre: string | null; email: string; rol: string }[]>> {
  const { data, error } = await db.from("perfiles").select("id, nombre, email, rol").eq("activo", true).in("rol", [...ROLES_EDITAN_MAESTROS]).order("nombre").limit(500);
  return { data: (data ?? []) as { id: string; nombre: string | null; email: string; rol: string }[], error };
}

/** Géneros con su código (para el grupo de pantalla, S2). */
export async function leerGenerosConCodigo(db: Db): Promise<Resultado<{ id: string; codigo: string; nombre: string; activo: boolean }[]>> {
  const { data, error } = await db.from("generos").select("id, codigo, nombre, activo").order("orden").order("nombre");
  return { data: (data ?? []) as { id: string; codigo: string; nombre: string; activo: boolean }[], error };
}

/** Agrupaciones de marca ACTIVAS en su orden (§5.5: todas, siempre). */
export async function leerAgrupacionesActivas(db: Db): Promise<Resultado<{ id: string; codigo: string; nombre: string }[]>> {
  const { data, error } = await db.from("agrupaciones_marca").select("id, codigo, nombre").eq("activo", true).order("orden").order("nombre");
  return { data: (data ?? []) as { id: string; codigo: string; nombre: string }[], error };
}

// ─── Funciones de lectura (con plazo) ───

export type VentaMotorLeida = {
  cargas: Record<string, string>;
  /** `gml → tienda → { u por cubeta, soles, costo, stock }`. */
  v: Map<string, Map<string, { u: Record<string, number>; soles: number; costo: number; stock: number }>>;
  temporadas: Map<string, { temporada: Temporada | null; pct_minoritaria: number }>;
};

const TEMPORADAS: readonly string[] = ["invierno", "verano", "todo_el_ano"];

/** `mesa_venta_motor(p)`: agregados de venta por GML × tienda en cubetas (§2.3). `null` si la respuesta no tiene la forma del contrato. */
export async function leerVentaMotor(db: Db, p: { anio: number; k_prima: string; cubetas: { c: string; desde: string; hasta: string }[] }): Promise<Resultado<VentaMotorLeida | null>> {
  const { data, error } = await db.rpc("mesa_venta_motor", { p: p as unknown as Json }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJE_MOTOR_LENTO) };
  if (!esObjeto(data) || !Array.isArray(data.cubetas) || !Array.isArray(data.gml) || !Array.isArray(data.tiendas) || !Array.isArray(data.v)) return { data: null, error: null };
  const cubetas = data.cubetas.map(String);
  const gml = data.gml.map(String);
  const tiendas = data.tiendas.map(String);
  const v: VentaMotorLeida["v"] = new Map();
  for (const t of data.v) {
    const x = arreglo(t);
    const g = gml[Number(x[0])];
    const ti = tiendas[Number(x[1])];
    if (g === undefined || ti === undefined) continue;
    const u: Record<string, number> = {};
    arreglo(x[2]).forEach((n, i) => {
      const c = cubetas[i];
      if (c !== undefined) u[c] = numero(n) ?? 0;
    });
    const porT = v.get(g) ?? new Map();
    porT.set(ti, { u, soles: numero(x[3]) ?? 0, costo: numero(x[4]) ?? 0, stock: numero(x[5]) ?? 0 });
    v.set(g, porT);
  }
  const temporadas: VentaMotorLeida["temporadas"] = new Map();
  for (const t of arreglo(data.temporadas)) {
    const x = arreglo(t);
    const g = gml[Number(x[0])];
    if (g === undefined) continue;
    const temp = texto(x[1]);
    temporadas.set(g, { temporada: temp && TEMPORADAS.includes(temp) ? (temp as Temporada) : null, pct_minoritaria: numero(x[2]) ?? 0 });
  }
  const cargas: Record<string, string> = {};
  if (esObjeto(data.cargas)) for (const [k, c] of Object.entries(data.cargas)) if (typeof c === "string") cargas[k] = c;
  return { data: { cargas, v, temporadas }, error: null };
}

export type FilaVector2 = { gml_id: string; anio: number; tienda_id: string | null; bloque: string; subbloque: string | null; u: number };
export type Vector2Leido = {
  proyeccion: { id: string; anio: number; estado: string; calculado_at: string | null } | null;
  filas: FilaVector2[];
  q_sin_stock: Map<string, number>;
  /** Venta proyectada de los meses puente por GML × agrupación (Σ `meses`; vacío si no se pidió `puente`), §5.6. */
  puente: { gml_id: string; agrupacion_marca_id: string; u: number }[];
};

/** `mesa_vector2(p)`: lo vigente de una proyección por GML, año, tienda y bloque (§2.3). */
export async function leerVector2(db: Db, p: { proyeccion_id: string; gml_ids: string[] | null; puente: { desde: string; hasta: string } | null }): Promise<Resultado<Vector2Leido | null>> {
  const { data, error } = await db.rpc("mesa_vector2", { p: p as unknown as Json }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJE_MESA_LENTA) };
  if (!esObjeto(data) || !Array.isArray(data.gml) || !Array.isArray(data.filas)) return { data: null, error: null };
  const gml = data.gml.map(String);
  const tiendas = arreglo(data.tiendas).map(String);
  const filas: FilaVector2[] = [];
  for (const f of data.filas) {
    const x = arreglo(f);
    const g = gml[Number(x[0])];
    if (g === undefined) continue;
    filas.push({ gml_id: g, anio: Number(x[1]), tienda_id: x[2] === null || x[2] === undefined ? null : (tiendas[Number(x[2])] ?? null), bloque: String(x[3] ?? ""), subbloque: texto(x[4]), u: numero(x[5]) ?? 0 });
  }
  const q = new Map<string, number>();
  for (const f of arreglo(data.q_sin_stock)) {
    const x = arreglo(f);
    const g = gml[Number(x[0])];
    if (g !== undefined) q.set(g, numero(x[1]) ?? 0);
  }
  const puente: Vector2Leido["puente"] = [];
  for (const f of arreglo(data.puente)) {
    const x = arreglo(f);
    const g = gml[Number(x[0])];
    const am = texto(x[2]);
    if (g !== undefined && am) puente.push({ gml_id: g, agrupacion_marca_id: am, u: numero(x[3]) ?? 0 });
  }
  const pr = esObjeto(data.proyeccion) ? data.proyeccion : null;
  return {
    data: {
      proyeccion: pr ? { id: String(pr.id), anio: Number(pr.anio), estado: String(pr.estado), calculado_at: texto(pr.calculado_at) } : null,
      filas,
      q_sin_stock: q,
      puente,
    },
    error: null,
  };
}

export type ValorPrototipoLeido = {
  lamina_id: string;
  tienda_id: string;
  historia: (number | null)[];
  real_corte: number | null;
  mismo_periodo_ant: number | null;
  cierre: number | null;
  siguiente: number | null;
  venta_soles: number | null;
  margen: number | null;
};
export type CorridaLeida = { corrida: CorridaDb | null; motor: ValorTienda[]; prototipo: ValorPrototipoLeido[] };

const historiaDe = (v: unknown): (number | null)[] => {
  const h = arreglo(v).map(enteroONulo);
  while (h.length < 4) h.push(null);
  return h.slice(0, 4);
};

/** `mesa_leer_corrida(p)`: los valores de una corrida en forma compacta (I14). */
export async function leerValoresCorrida(db: Db, p: { corrida_id: string; gml_ids: string[] | null; lamina_ids: string[] | null }): Promise<Resultado<CorridaLeida | null>> {
  const { data, error } = await db.rpc("mesa_leer_corrida", { p: p as unknown as Json }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJE_MESA_LENTA) };
  if (!esObjeto(data)) return { data: null, error: null };
  const corrida = esObjeto(data.corrida) ? (data.corrida as unknown as CorridaDb) : null;
  const tiendas = arreglo(data.tiendas).map(String);
  const motor: ValorTienda[] = [];
  const prototipo: ValorPrototipoLeido[] = [];
  if (corrida?.origen === "prototipo") {
    const laminas = arreglo(data.laminas).map(String);
    for (const f of arreglo(data.v)) {
      const x = arreglo(f);
      const l = laminas[Number(x[0])];
      const t = tiendas[Number(x[1])];
      if (l === undefined || t === undefined) continue;
      prototipo.push({
        lamina_id: l,
        tienda_id: t,
        historia: historiaDe(x[2]),
        real_corte: enteroONulo(x[3]),
        mismo_periodo_ant: enteroONulo(x[4]),
        cierre: enteroONulo(x[5]),
        siguiente: enteroONulo(x[6]),
        venta_soles: numero(x[7]),
        margen: numero(x[8]),
      });
    }
  } else {
    const gml = arreglo(data.gml).map(String);
    for (const f of arreglo(data.v)) {
      const x = arreglo(f);
      const g = gml[Number(x[0])];
      const t = tiendas[Number(x[1])];
      if (g === undefined || t === undefined) continue;
      const temp = texto(x[3]);
      motor.push({
        gml_id: g,
        tienda_id: t,
        tratamiento: x[2] === "nueva" ? "nueva" : "antigua",
        temporada: temp && TEMPORADAS.includes(temp) ? (temp as Temporada) : null,
        historia: historiaDe(x[4]),
        real_corte: enteroONulo(x[5]),
        mismo_periodo_ant: enteroONulo(x[6]),
        ritmo: numero(x[7]),
        ritmo_siguiente: numero(x[8]),
        cierre: enteroONulo(x[9]),
        siguiente: enteroONulo(x[10]),
        venta_soles: numero(x[11]),
        costo: numero(x[12]),
        avisos: arreglo(x[13]).map(String) as CodigoAvisoMesa[],
      });
    }
  }
  return { data: { corrida, motor, prototipo }, error: null };
}

export type UltimaVersionDb = {
  id: string;
  version: number;
  tipo: string;
  origen: string;
  corrida_id: string;
  proyeccion_id: string | null;
  gml_ids: string[];
  tiendas: Json;
  mix: Json;
  eqmix: Json;
  perfil_id: string | null;
  usuario_nombre: string;
  rol: string;
  created_at: string;
  fecha_origen: string | null;
};
export type AprobacionEstadoDb = {
  id: string;
  version: number;
  origen: string;
  corrida_id: string;
  proyeccion_id: string | null;
  gml_ids: string[];
  d_cierre: Json;
  d_siguiente: Json;
  nota: string | null;
  perfil_id: string | null;
  usuario_nombre: string;
  rol: string;
  created_at: string;
  fecha_origen: string | null;
};
export type EstadoLaminaDb = {
  lamina_id: string;
  ultima: UltimaVersionDb;
  aprobacion: AprobacionEstadoDb | null;
  ultimo_ajuste: { version: number; perfil_id: string | null; usuario_nombre: string; rol: string; created_at: string; fecha_origen: string | null } | null;
  ajustes_posteriores: boolean;
};

/** `mesa_estado_laminas(p)`: por lámina, la última versión, la aprobación vigente y si hay ajustes posteriores (sin `foto`). */
export async function leerEstadoLaminas(db: Db, p: { anio: number; lamina_ids: string[] | null }): Promise<Resultado<EstadoLaminaDb[] | null>> {
  const { data, error } = await db.rpc("mesa_estado_laminas", { p: p as unknown as Json }).abortSignal(plazoLectura());
  if (error) return { data: null, error: conMensajeLecturaLenta(error, MENSAJE_MESA_LENTA) };
  if (!esObjeto(data) || !Array.isArray(data.laminas)) return { data: null, error: null };
  return { data: data.laminas.filter(esObjeto) as unknown as EstadoLaminaDb[], error: null };
}

// ─── Huella (M16 §5.10) ───

export type HuellaMesaDb = {
  /** Última decisión (solo inserción: cualquier decisión nueva la cambia) y cuántas hay. */
  decisiones: { n: number; id: string | null; created_at: string | null };
  laminas: { n: number; ultima: string | null };
  vinculos: { n: number; ultima: string | null };
  corridas: { n: number; ultima: string | null };
};

/**
 * La huella barata de la mesa para la clave de caché de Inicio (M16 §5.10): cuatro lecturas mínimas en paralelo (una fila y el conteo exacto de cada
 * tabla). Tablas chicas (cientos de filas). Cualquier error vuelve como error: sin huella no se cachea.
 */
export async function leerHuellaMesa(db: Db): Promise<Resultado<HuellaMesaDb | null>> {
  const [dec, lam, vin, cor] = await Promise.all([
    db.from("decisiones_lamina").select("id, created_at", { count: "exact" }).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1),
    db.from("laminas").select("updated_at", { count: "exact" }).order("updated_at", { ascending: false }).limit(1),
    db.from("lamina_gml").select("updated_at", { count: "exact" }).order("updated_at", { ascending: false }).limit(1),
    db.from("mesa_corridas").select("updated_at", { count: "exact" }).order("updated_at", { ascending: false }).limit(1),
  ]);
  const error = dec.error ?? lam.error ?? vin.error ?? cor.error;
  if (error) return { data: null, error };
  const ultima = (r: { data: { updated_at: string }[] | null }) => r.data?.[0]?.updated_at ?? null;
  return {
    data: {
      decisiones: { n: dec.count ?? 0, id: dec.data?.[0]?.id ?? null, created_at: dec.data?.[0]?.created_at ?? null },
      laminas: { n: lam.count ?? 0, ultima: ultima(lam) },
      vinculos: { n: vin.count ?? 0, ultima: ultima(vin) },
      corridas: { n: cor.count ?? 0, ultima: ultima(cor) },
    },
    error: null,
  };
}

// ─── Escrituras (sin plazo) ───

/** `guardar_corrida_mesa(p)`: la única escritura de corridas motor y de sus valores. Los errores de regla vuelven en `codigo`. */
export async function guardarCorrida(db: Db, p: Record<string, unknown>): Promise<Resultado<Record<string, unknown> | null>> {
  const { data, error } = await db.rpc("guardar_corrida_mesa", { p: p as unknown as Json });
  return { data: esObjeto(data) ? data : null, error };
}

/** `registrar_decision_lamina(p)`: la ÚNICA escritura de `decisiones_lamina` (la mesa y, desde E1c, el importador de decisiones; prueba estática). */
export async function registrarDecision(db: Db, p: Record<string, unknown>): Promise<Resultado<Record<string, unknown> | null>> {
  const { data, error } = await db.rpc("registrar_decision_lamina", { p: p as unknown as Json });
  return { data: esObjeto(data) ? data : null, error };
}

// ─── Escrituras de la mesa en una proyección (07j E2, `0046`) ───

export type LoteMesaDb = Pick<Tables<"proyeccion_lotes">, "id" | "tipo" | "deshace_lote_id" | "confirmacion_id" | "created_at" | "usuario_nombre" | "resumen" | "anio" | "perfil_id">;
export type LineaLaminaDb = Pick<Tables<"proyeccion_lote_filas">, "lote_id" | "decision_lamina_id" | "resultado" | "created_at" | "fila_clave" | "valor"> & {
  decisiones_lamina: { lamina_id: string; version: number; anio: number } | null;
};

/** Lotes `mesa` y `revertir_mesa` de una proyección (más reciente primero), paginados. */
export function leerLotesMesa(db: Db, proyeccionId: string) {
  return leerTodo<LoteMesaDb>((d, h) =>
    db
      .from("proyeccion_lotes")
      .select("id, tipo, deshace_lote_id, confirmacion_id, created_at, usuario_nombre, resumen, anio, perfil_id")
      .eq("proyeccion_id", proyeccionId)
      .in("tipo", ["mesa", "revertir_mesa"])
      .order("created_at", { ascending: false })
      .order("id")
      .range(d, h)
  );
}

/** Líneas de lámina (`objetivo = 'lamina'`) de unos lotes, con la versión de su decisión; paginadas (más de 1 000 filas). */
export async function leerLineasLaminaMesa(db: Db, loteIds: readonly string[]): Promise<Resultado<LineaLaminaDb[]>> {
  const todo: LineaLaminaDb[] = [];
  for (let i = 0; i < loteIds.length; i += 200) {
    const parte = loteIds.slice(i, i + 200);
    const r = await leerTodo<LineaLaminaDb>((d, h) =>
      db
        .from("proyeccion_lote_filas")
        .select("lote_id, decision_lamina_id, resultado, created_at, fila_clave, valor, decisiones_lamina(lamina_id, version, anio)")
        .in("lote_id", parte)
        .eq("objetivo", "lamina")
        .order("id")
        .range(d, h)
        .returns<LineaLaminaDb[]>()
    );
    if (r.error) return { data: todo, error: r.error };
    todo.push(...r.data);
  }
  return { data: todo, error: null };
}

/** `aplicar_decision_mesa(p)` (0046): la ÚNICA escritura de la mesa en la proyección (lotes `mesa` y `revertir_mesa`). Errores MD001–MD012 con `raise`. */
export async function aplicarDecisionMesa(db: Db, p: Record<string, unknown>): Promise<Resultado<Record<string, unknown> | null>> {
  const { data, error } = await db.rpc("aplicar_decision_mesa", { p: p as unknown as Json });
  return { data: esObjeto(data) ? data : null, error };
}

// ─── Escritura (07j E2): lecturas en bloque y lotes ───

/** Versiones de VARIAS láminas en un año (sin `foto`), por tandas de 100 láminas y paginadas: una ida por tanda en vez de una por lámina. */
export async function leerVersionesLaminas(db: Db, laminaIds: readonly string[], anio: number): Promise<Resultado<DecisionDb[]>> {
  const todo: DecisionDb[] = [];
  for (let i = 0; i < laminaIds.length; i += 100) {
    const parte = laminaIds.slice(i, i + 100);
    const r = await leerTodo<DecisionDb>((d, h) =>
      db.from("decisiones_lamina").select(COLUMNAS_DECISION).in("lamina_id", parte).eq("anio", anio).order("lamina_id").order("version", { ascending: false }).range(d, h)
    );
    if (r.error) return { data: todo, error: r.error };
    for (const x of r.data) todo.push(x);
  }
  return { data: todo, error: null };
}

/** Las fotos de VARIAS decisiones (cada una ≤ 256 KB): tandas de 20 ids, para no traer respuestas enormes de una vez. */
export async function leerFotosDecisiones(db: Db, decisionIds: readonly string[]): Promise<Resultado<Map<string, Json | null>>> {
  const salida = new Map<string, Json | null>();
  for (let i = 0; i < decisionIds.length; i += 20) {
    const parte = decisionIds.slice(i, i + 20);
    const { data, error } = await db.from("decisiones_lamina").select("id, foto").in("id", parte).order("id");
    if (error) return { data: salida, error };
    for (const x of (data ?? []) as { id: string; foto: Json | null }[]) salida.set(x.id, x.foto);
  }
  return { data: salida, error: null };
}

export type LoteMesaCabeceraDb = Pick<Tables<"proyeccion_lotes">, "id" | "proyeccion_id" | "tipo" | "anio" | "huella_cuerpo" | "confirmacion_id" | "deshace_lote_id">;

/** La cabecera de un lote por id (idempotencia de escribir, adoptar y deshacer). */
export async function leerLoteMesa(db: Db, id: string): Promise<Resultado<LoteMesaCabeceraDb | null>> {
  const { data, error } = await db.from("proyeccion_lotes").select("id, proyeccion_id, tipo, anio, huella_cuerpo, confirmacion_id, deshace_lote_id").eq("id", id).maybeSingle();
  return { data: (data as LoteMesaCabeceraDb | null) ?? null, error };
}

/**
 * Los lotes `mesa` de UNA escritura: las tandas que mandó una misma confirmación (mismo `confirmacion_id`) en la proyección, de la más reciente a la
 * más antigua (`created_at` y `id` descendentes: el mismo orden que exige `aplicar_decision_mesa` para deshacerlas). Paginado.
 */
export function leerLotesDeEscritura(db: Db, proyeccionId: string, confirmacionId: string) {
  return leerTodo<LoteMesaCabeceraDb>((d, h) =>
    db
      .from("proyeccion_lotes")
      .select("id, proyeccion_id, tipo, anio, huella_cuerpo, confirmacion_id, deshace_lote_id")
      .eq("proyeccion_id", proyeccionId)
      .eq("confirmacion_id", confirmacionId)
      .eq("tipo", "mesa")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(d, h)
  );
}

/** Los lotes `revertir_mesa` que deshicieron alguno de estos lotes (`deshace_lote_id` → id del que lo deshizo). Paginado. */
export async function leerDeshechosDe(db: Db, loteIds: readonly string[]): Promise<Resultado<Map<string, string>>> {
  if (loteIds.length === 0) return { data: new Map(), error: null };
  const r = await leerTodo<{ id: string; deshace_lote_id: string | null }>((d, h) =>
    db.from("proyeccion_lotes").select("id, deshace_lote_id").in("deshace_lote_id", [...loteIds]).order("id").range(d, h)
  );
  if (r.error) return { data: new Map(), error: r.error };
  return { data: new Map(r.data.filter((x) => x.deshace_lote_id !== null).map((x) => [x.deshace_lote_id as string, x.id])), error: null };
}

/** ¿Ya hay un lote que deshizo este? */
export async function leerDeshechoPor(db: Db, loteId: string): Promise<Resultado<boolean>> {
  const { data, error } = await db.from("proyeccion_lotes").select("id").eq("deshace_lote_id", loteId).limit(1);
  return { data: (data ?? []).length > 0, error };
}

export type LineaLoteMesaDb = Pick<
  Tables<"proyeccion_lote_filas">,
  "fila_id" | "fila_clave" | "gm_clave" | "anio" | "resultado" | "valor" | "valor_esperado" | "objetivo" | "tienda_id" | "anterior" | "decision_lamina_id"
>;

/** Las líneas de un lote `mesa` (registros, totales de tienda y láminas), paginadas. */
export function leerLineasLoteMesa(db: Db, loteId: string) {
  return leerTodo<LineaLoteMesaDb>((d, h) =>
    db
      .from("proyeccion_lote_filas")
      .select("fila_id, fila_clave, gm_clave, anio, resultado, valor, valor_esperado, objetivo, tienda_id, anterior, decision_lamina_id")
      .eq("lote_id", loteId)
      .order("id")
      .range(d, h)
  );
}

/**
 * La lámina (id y título) y la versión de unas aprobaciones (`decisiones_lamina.id`), en tandas de 100: lo que M7 pide para el Badge «Mesa · lámina»
 * de Por línea (07j E2). Solo lectura, sin `foto`.
 */
export async function leerLaminasDeDecisiones(db: Db, decisionIds: readonly string[]): Promise<Resultado<Map<string, { lamina_id: string; titulo: string | null; version: number }>>> {
  const salida = new Map<string, { lamina_id: string; titulo: string | null; version: number }>();
  for (let i = 0; i < decisionIds.length; i += 100) {
    const parte = decisionIds.slice(i, i + 100);
    const dec = await db.from("decisiones_lamina").select("id, lamina_id, version").in("id", parte).order("id");
    if (dec.error) return { data: salida, error: dec.error };
    const filas = (dec.data ?? []) as { id: string; lamina_id: string; version: number }[];
    const laminaIds = [...new Set(filas.map((x) => x.lamina_id))].sort();
    const lam = laminaIds.length > 0 ? await db.from("laminas").select("id, titulo").in("id", laminaIds).order("id") : { data: [] as { id: string; titulo: string }[], error: null };
    if (lam.error) return { data: salida, error: lam.error };
    const titulos = new Map(((lam.data ?? []) as { id: string; titulo: string }[]).map((x) => [x.id, x.titulo]));
    for (const x of filas) salida.set(x.id, { lamina_id: x.lamina_id, titulo: titulos.get(x.lamina_id) ?? null, version: x.version });
  }
  return { data: salida, error: null };
}

/** Título de unas láminas (activas o no) por id, en tandas de 100: el historial de escrituras las nombra aunque no sean del grupo mirado. */
export async function leerTitulosLaminas(db: Db, laminaIds: readonly string[]): Promise<Resultado<Map<string, string>>> {
  const salida = new Map<string, string>();
  const ids = [...new Set(laminaIds)].sort();
  for (let i = 0; i < ids.length; i += 100) {
    const r = await db.from("laminas").select("id, titulo").in("id", ids.slice(i, i + 100)).order("id");
    if (r.error) return { data: salida, error: r.error };
    for (const x of (r.data ?? []) as { id: string; titulo: string }[]) salida.set(x.id, x.titulo);
  }
  return { data: salida, error: null };
}

/** La respuesta guardada de un lote de la mesa (reintento con el mismo `lote_id` y el mismo cuerpo). */
export async function respuestaDecisionMesa(db: Db, loteId: string): Promise<Resultado<Record<string, unknown> | null>> {
  const { data, error } = await db.rpc("respuesta_decision_mesa", { p_lote_id: loteId, p_repetido: true });
  return { data: esObjeto(data) ? data : null, error };
}

// ─── Llegadas (E1b, §5.6): número de OC de las compras ───

/**
 * `id → numero_oc` de las compras en los estados que ve la mesa (borrador, confirmada y recibida). `leerRegistrosCompras` no trae el número de OC
 * (08c): se lee aparte, paginado y con orden estable. Solo lectura.
 */
export async function leerNumerosOc(db: Db, estados: readonly string[]): Promise<Resultado<Map<string, string | null>>> {
  const r = await leerTodo<Pick<Tables<"compras">, "id" | "numero_oc">>((d, h) => db.from("compras").select("id, numero_oc").in("estado", [...estados]).order("id").range(d, h));
  return { data: new Map(r.data.map((c) => [c.id, c.numero_oc])), error: r.error };
}

// ─── E1c · catálogo, composición e importación de decisiones (sin migración) ───

export type LaminaNueva = { id: string; genero_id: string; mundo_id: string | null; titulo: string; es_otras: boolean; nota: string | null };

/** Inserta láminas (propias o «Otras») en UN `insert`, con `origen = 'mesa'`. Un `23505` (id, título o «Otras» por género) vuelve como error. */
export async function crearLaminas(db: Db, filas: readonly LaminaNueva[]): Promise<Resultado<LaminaDb[]>> {
  if (filas.length === 0) return { data: [], error: null };
  const f = filas.map((l): TablesInsert<"laminas"> => ({ id: l.id, genero_id: l.genero_id, mundo_id: l.mundo_id, titulo: l.titulo, es_otras: l.es_otras, nota: l.nota, origen: "mesa" }));
  const { data, error } = await db.from("laminas").insert(f).select(COLUMNAS_LAMINA);
  return { data: (data ?? []) as LaminaDb[], error };
}

export type VinculoNuevo = { lamina_id: string; gml_id: string; rol: "propio" | "mal_clasificado"; destino_gml_id: string | null };

/**
 * Inserta vínculos lámina × GML (con rol). Si el lote choca con «un GML en una sola lámina activa» (`23505`), se reintenta de a uno. Devuelve los
 * `gml_id` que SÍ se insertaron (los demás se compensan en `moverGml`).
 */
export async function insertarVinculos(db: Db, filas: readonly VinculoNuevo[]): Promise<Resultado<string[]>> {
  if (filas.length === 0) return { data: [], error: null };
  const insertar = (f: readonly VinculoNuevo[]) =>
    db.from("lamina_gml").insert(f.map((x): TablesInsert<"lamina_gml"> => ({ lamina_id: x.lamina_id, gml_id: x.gml_id, rol: x.rol, destino_gml_id: x.destino_gml_id })));
  const hechos: string[] = [];
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    const r = await insertar(lote);
    if (!r.error) {
      hechos.push(...lote.map((x) => x.gml_id));
      continue;
    }
    if (r.error.code !== "23505") return { data: hechos, error: r.error };
    for (const f of lote) {
      const u = await insertar([f]);
      if (!u.error) hechos.push(f.gml_id);
      else if (u.error.code !== "23505") return { data: hechos, error: u.error };
    }
  }
  return { data: hechos, error: null };
}

/** Un GML como `mal_clasificado` de una lámina, con su destino ([D9]). */
export const agregarVinculoMalClasificado = (db: Db, v: { lamina_id: string; gml_id: string; destino_gml_id: string }) =>
  insertarVinculos(db, [{ lamina_id: v.lamina_id, gml_id: v.gml_id, rol: "mal_clasificado", destino_gml_id: v.destino_gml_id }]);

/** Desactiva vínculos por id. SOLO la llama `moverGml` (`servicio-composicion.ts`, prueba estática R57). */
export const desactivarVinculos = (db: Db, ids: readonly string[]) => cambiarActivoVinculos(db, ids, false);

/** Reactiva UN vínculo (compensación de `moverGml`). */
export const reactivarVinculo = (db: Db, id: string) => cambiarActivoVinculos(db, [id], true);

/** Desactiva una lámina («Otras» vacía, deshacer catálogo). */
export async function desactivarLamina(db: Db, id: string): Promise<Resultado<number>> {
  const { data, error } = await db.from("laminas").update({ activo: false }).eq("id", id).select("id");
  return { data: (data ?? []).length, error };
}

/** Sube `version_composicion` de unas láminas (lee y escribe +1; corre dentro del candado de la mesa). */
export async function subirVersionComposicion(db: Db, ids: readonly string[]): Promise<Resultado<number>> {
  let n = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const lote = [...ids.slice(i, i + 200)];
    const { data, error } = await db.from("laminas").select("id, version_composicion").in("id", lote);
    if (error) return { data: n, error };
    for (const l of (data ?? []) as Pick<Tables<"laminas">, "id" | "version_composicion">[]) {
      const cambio: TablesUpdate<"laminas"> = { version_composicion: l.version_composicion + 1 };
      const u = await db.from("laminas").update(cambio).eq("id", l.id);
      if (u.error) return { data: n, error: u.error };
      n += 1;
    }
  }
  return { data: n, error: null };
}

/**
 * Grupos de GMLE «por definir» de una lámina (R-I7): reutiliza el activo con el mismo `upper(grupo)` e inserta los que faltan. Devuelve
 * `upper(grupo) → id` y cuántos se crearon.
 */
export async function crearGruposGmle(db: Db, laminaId: string, grupos: readonly { grupo: string; es_resto: boolean; orden: number }[]): Promise<Resultado<{ ids: Map<string, string>; creados: number }>> {
  const clave = (g: string) => g.toLocaleUpperCase("es");
  const { data, error } = await db.from("lamina_grupos_gmle").select("id, grupo").eq("lamina_id", laminaId).eq("activo", true).order("id");
  if (error) return { data: { ids: new Map(), creados: 0 }, error };
  const ids = new Map(((data ?? []) as { id: string; grupo: string }[]).map((g) => [clave(g.grupo), g.id]));
  const faltan = grupos.filter((g) => !ids.has(clave(g.grupo)));
  if (faltan.length === 0) return { data: { ids, creados: 0 }, error: null };
  const filas = faltan.map((g): TablesInsert<"lamina_grupos_gmle"> => ({ lamina_id: laminaId, grupo: g.grupo, es_resto: g.es_resto, orden: g.orden }));
  const ins = await db.from("lamina_grupos_gmle").insert(filas).select("id, grupo");
  if (ins.error) return { data: { ids, creados: 0 }, error: ins.error };
  for (const g of (ins.data ?? []) as { id: string; grupo: string }[]) ids.set(clave(g.grupo), g.id);
  return { data: { ids, creados: faltan.length }, error: null };
}

export type DecisionResumenDb = Pick<Tables<"decisiones_lamina">, "lamina_id" | "anio" | "version" | "tipo" | "origen" | "fecha_origen">;

/** Todas las decisiones, sin documento (catálogo e importador: versiones por año, aprobaciones y la regla de «importada»). Paginado. */
export function leerDecisionesResumen(db: Db): Promise<Resultado<DecisionResumenDb[]>> {
  return leerTodo<DecisionResumenDb>((d, h) => db.from("decisiones_lamina").select("lamina_id, anio, version, tipo, origen, fecha_origen").order("id").range(d, h));
}
