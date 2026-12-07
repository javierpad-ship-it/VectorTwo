import { compararNombre, compararOrdenNombre, nodoVigente } from "@/lib/arbol/armar-arbol";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { ACCIONES_EVENTO_PRECIO, ORIGENES_EVENTO_PRECIO } from "./tipos-api";
import type {
  AccionEventoPrecio,
  AccionGuardarPrecio,
  CatalogoPrecioApi,
  CodigoErrorPrecios,
  DefinicionApi,
  EventoPrecioApi,
  FilaPrecioObjetivoApi,
  OrigenEventoPrecio,
  ParametrosTeoricosApi,
  PlanPreciosApi,
  TablaPreciosObjetivoApi,
  ValoresPrecioApi,
} from "./tipos-api";

/**
 * Reglas puras de M15 · Precios objetivo (docs/modulos/15-precios-objetivo.md, §2.5, §2.7, §3 y R6, R7, R13, R16). Sin acceso a
 * datos: el servicio lee, llama aquí y responde. Cubre:
 *
 *   - el mapa de los `motivo` de las funciones SQL de la `0052` a HTTP (`errorDeMotivo`, como el de compras);
 *   - la lectura defensiva de lo que devuelven esas funciones (jsonb) y de las filas de la base a las formas de `tipos-api.ts`;
 *   - «Del plan» (`paresConUnidades`, R13) y el armado de la tabla (`armarTabla`, R6);
 *   - el aviso de versión de parámetros vista (`avisoParametros`, I10 / R16).
 */

// ─── Claves ───

/** Clave de una combinación: `<gml_id>|<agrupacion_marca_id>` (la de `clave` en el reporte de importación y en los `claves` de los 409). */
export const clavePar = (gmlId: string, agrupacionId: string): string => `${gmlId}|${agrupacionId}`;

// ─── Motivos de las funciones → HTTP ───

/** Los `motivo` que devuelven `guardar_precio_objetivo`, `quitar_precio_objetivo`, `importar_precios_objetivo` y `guardar_parametros_teoricos`. */
export const MOTIVOS_RPC_PRECIOS = [
  "gml_no_encontrado",
  "agrupacion_no_encontrada",
  "combinacion_no_vigente",
  "precio_cambio",
  "no_encontrado",
  "ya_quitado",
  "precios_cambiaron",
  "parametros_cambiaron",
  "demasiadas_filas",
] as const;
export type MotivoRpcPrecios = (typeof MOTIVOS_RPC_PRECIOS)[number];

export type ErrorDeMotivoPrecios = { status: number; codigo: CodigoErrorPrecios | "demasiadas_filas" | "error_interno"; mensaje: string };

export const MENSAJES_ERROR_PRECIOS: Record<MotivoRpcPrecios, string> = {
  gml_no_encontrado: "No existe ese GML. Recarga la página.",
  agrupacion_no_encontrada: "No existe esa agrupación de marca. Recarga la página.",
  combinacion_no_vigente: "Este GML o esta agrupación ya no están vigentes.",
  precio_cambio: "Alguien guardó este precio mientras lo editabas. Recarga para ver lo último.",
  no_encontrado: "Precio objetivo no encontrado.",
  ya_quitado: "Este precio objetivo ya estaba quitado. Recarga para ver lo último.",
  precios_cambiaron: "Alguien cambió precios desde la vista previa. Vuelve a previsualizar.",
  parametros_cambiaron: "Alguien guardó otra versión de los parámetros mientras editabas. Recarga para ver la vigente.",
  demasiadas_filas: "Se admiten hasta 5 000 filas por importación.",
};

const ESTADO_HTTP: Record<MotivoRpcPrecios, number> = {
  gml_no_encontrado: 404,
  agrupacion_no_encontrada: 404,
  combinacion_no_vigente: 409,
  precio_cambio: 409,
  no_encontrado: 404,
  ya_quitado: 409,
  precios_cambiaron: 409,
  parametros_cambiaron: 409,
  demasiadas_filas: 400,
};

export const MENSAJE_ERROR_INTERNO_PRECIOS = "No se pudo completar la operación. Inténtalo de nuevo.";

export function esMotivoRpcPrecios(valor: unknown): valor is MotivoRpcPrecios {
  return typeof valor === "string" && (MOTIVOS_RPC_PRECIOS as readonly string[]).includes(valor);
}

/** Status, `codigo` y mensaje de pantalla de un `motivo`. Un motivo desconocido es un `500` genérico (nunca el texto de la base). */
export function errorDeMotivo(motivo: unknown): ErrorDeMotivoPrecios {
  if (!esMotivoRpcPrecios(motivo)) return { status: 500, codigo: "error_interno", mensaje: MENSAJE_ERROR_INTERNO_PRECIOS };
  return { status: ESTADO_HTTP[motivo], codigo: motivo, mensaje: MENSAJES_ERROR_PRECIOS[motivo] };
}

// ─── Lectura defensiva de jsonb ───

type Objeto = { [clave: string]: Json | undefined };

export const esObjetoJson = (v: unknown): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v);

/** Número de un `numeric` (PostgREST y `to_jsonb` lo dan como número; se acepta también texto numérico). `null` si no lo es. */
export function numeroDe(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

const textoDe = (v: unknown): string | null => (typeof v === "string" ? v : null);

// ─── Filas de la base → API ───

export type FilaPrecioDb = Tables<"precios_objetivo">;
export type FilaParametrosDb = Tables<"parametros_teoricos">;
export type FilaEventoDb = Tables<"precio_objetivo_eventos">;

export function aDefinicionApi(f: FilaPrecioDb): DefinicionApi {
  return {
    id: f.id,
    pvp_maximo: Number(f.pvp_maximo),
    pvp_minimo: Number(f.pvp_minimo),
    marcaje: Number(f.marcaje),
    nota: f.nota,
    activo: f.activo,
    revision: f.revision,
    updated_at: f.updated_at,
    updated_by_nombre: f.updated_by_nombre,
  };
}

export function aParametrosApi(f: FilaParametrosDb): ParametrosTeoricosApi {
  return {
    version: f.version,
    factor_peru: Number(f.factor_peru),
    factor_panama: Number(f.factor_panama),
    factor_usa: Number(f.factor_usa),
    factor_europa: Number(f.factor_europa),
    factor_asia: Number(f.factor_asia),
    tipo_cambio_usd: Number(f.tipo_cambio_usd),
    tipo_cambio_eur: Number(f.tipo_cambio_eur),
    igv_pct: Number(f.igv_pct),
    nota: f.nota,
    usuario_nombre: f.usuario_nombre,
    created_at: f.created_at,
  };
}

/** `antes` / `despues` de un evento (`{ pvp_maximo, pvp_minimo, marcaje, nota, activo }`); `null` si falta o no tiene esa forma. */
export function valoresDe(j: Json | null | undefined): ValoresPrecioApi | null {
  if (!esObjetoJson(j)) return null;
  const pvpMaximo = numeroDe(j.pvp_maximo);
  const pvpMinimo = numeroDe(j.pvp_minimo);
  const marcaje = numeroDe(j.marcaje);
  if (pvpMaximo === null || pvpMinimo === null || marcaje === null) return null;
  return { pvp_maximo: pvpMaximo, pvp_minimo: pvpMinimo, marcaje, nota: textoDe(j.nota), activo: j.activo !== false };
}

const esAccionEvento = (v: string): v is AccionEventoPrecio => (ACCIONES_EVENTO_PRECIO as readonly string[]).includes(v);
const esOrigenEvento = (v: string): v is OrigenEventoPrecio => (ORIGENES_EVENTO_PRECIO as readonly string[]).includes(v);

export function aEventoApi(f: FilaEventoDb): EventoPrecioApi {
  return {
    id: f.id,
    precio_objetivo_id: f.precio_objetivo_id,
    combinacion: f.combinacion,
    // Los `check` de la base garantizan los dos catálogos; el respaldo solo cubre una fila imposible.
    accion: esAccionEvento(f.accion) ? f.accion : "editar",
    origen: esOrigenEvento(f.origen) ? f.origen : "pantalla",
    lote_id: f.lote_id,
    archivo_nombre: f.archivo_nombre,
    antes: valoresDe(f.antes),
    despues: valoresDe(f.despues),
    resumen: f.resumen,
    parametros_version: f.parametros_version,
    usuario_nombre: f.usuario_nombre,
    created_at: f.created_at,
  };
}

/** La fila de `precios_objetivo` que devuelven las funciones (`to_jsonb(v_fila)`); `null` si no tiene esa forma. */
export function filaPrecioDeJson(j: Json | undefined): FilaPrecioDb | null {
  if (!esObjetoJson(j)) return null;
  const id = textoDe(j.id);
  const gml = textoDe(j.genero_mundo_linea_id);
  const agr = textoDe(j.agrupacion_marca_id);
  const pvpMaximo = numeroDe(j.pvp_maximo);
  const pvpMinimo = numeroDe(j.pvp_minimo);
  const marcaje = numeroDe(j.marcaje);
  const revision = numeroDe(j.revision);
  if (!id || !gml || !agr || pvpMaximo === null || pvpMinimo === null || marcaje === null || revision === null || typeof j.activo !== "boolean") return null;
  return {
    id,
    genero_mundo_linea_id: gml,
    agrupacion_marca_id: agr,
    pvp_maximo: pvpMaximo,
    pvp_minimo: pvpMinimo,
    marcaje,
    nota: textoDe(j.nota),
    revision,
    activo: j.activo,
    updated_by_id: textoDe(j.updated_by_id),
    updated_by_nombre: textoDe(j.updated_by_nombre),
    created_at: textoDe(j.created_at) ?? "",
    updated_at: textoDe(j.updated_at) ?? "",
  };
}

/** La fila de `parametros_teoricos` que devuelve `guardar_parametros_teoricos` (`vigente`); `null` si no tiene esa forma. */
export function filaParametrosDeJson(j: Json | undefined): FilaParametrosDb | null {
  if (!esObjetoJson(j)) return null;
  const version = numeroDe(j.version);
  const n = (k: string) => numeroDe(j[k]);
  const valores = [n("factor_peru"), n("factor_panama"), n("factor_usa"), n("factor_europa"), n("factor_asia"), n("tipo_cambio_usd"), n("tipo_cambio_eur"), n("igv_pct")];
  const id = textoDe(j.id);
  if (!id || version === null || valores.some((v) => v === null)) return null;
  const [peru, panama, usa, europa, asia, usd, eur, igv] = valores as number[];
  return {
    id,
    version,
    factor_peru: peru,
    factor_panama: panama,
    factor_usa: usa,
    factor_europa: europa,
    factor_asia: asia,
    tipo_cambio_usd: usd,
    tipo_cambio_eur: eur,
    igv_pct: igv,
    nota: textoDe(j.nota),
    perfil_id: textoDe(j.perfil_id),
    usuario_nombre: textoDe(j.usuario_nombre),
    created_at: textoDe(j.created_at) ?? "",
  };
}

// ─── Respuestas de las funciones ───

export type RechazoRpc = { ok: false; motivo: unknown; claves: string[] };

/** `claves` de `precios_cambiaron` y `combinacion_no_vigente`: arreglo de `{ gml_id, agrupacion_marca_id }` → `<gml>|<agrupación>`. */
export function clavesDeJson(j: Json | undefined): string[] {
  if (!Array.isArray(j)) return [];
  const salida: string[] = [];
  for (const x of j) {
    if (!esObjetoJson(x)) continue;
    const g = textoDe(x.gml_id);
    const a = textoDe(x.agrupacion_marca_id);
    if (g && a) salida.push(clavePar(g, a));
  }
  return salida;
}

const rechazo = (j: Objeto): RechazoRpc => ({ ok: false, motivo: j.motivo, claves: clavesDeJson(j.claves) });

export type RespuestaGuardarRpc =
  | { ok: true; accion: AccionGuardarPrecio; fila: FilaPrecioDb; parametros_version: number }
  | RechazoRpc;

const ACCIONES_GUARDAR: readonly AccionGuardarPrecio[] = ["crear", "editar", "reactivar", "sin_cambios"];

/** Lo que devuelve `guardar_precio_objetivo`; una forma inesperada es un rechazo con motivo desconocido (`500`). */
export function leerRespuestaGuardar(j: Json | null): RespuestaGuardarRpc {
  if (!esObjetoJson(j)) return { ok: false, motivo: null, claves: [] };
  if (j.ok !== true) return rechazo(j);
  const fila = filaPrecioDeJson(j.definicion);
  const version = numeroDe(j.parametros_version);
  const accion = ACCIONES_GUARDAR.find((a) => a === j.accion);
  if (!fila || version === null || !accion) return { ok: false, motivo: null, claves: [] };
  return { ok: true, accion, fila, parametros_version: version };
}

export type RespuestaQuitarRpc = { ok: true; fila: FilaPrecioDb; parametros_version: number } | RechazoRpc;

export function leerRespuestaQuitar(j: Json | null): RespuestaQuitarRpc {
  if (!esObjetoJson(j)) return { ok: false, motivo: null, claves: [] };
  if (j.ok !== true) return rechazo(j);
  const fila = filaPrecioDeJson(j.definicion);
  const version = numeroDe(j.parametros_version);
  if (!fila || version === null) return { ok: false, motivo: null, claves: [] };
  return { ok: true, fila, parametros_version: version };
}

export type ConteosImportacionRpc = { crear: number; editar: number; reactivar: number; sin_cambios: number };
export type RespuestaImportarRpc = { ok: true; lote_id: string | null; parametros_version: number; conteos: ConteosImportacionRpc } | RechazoRpc;

export function leerRespuestaImportar(j: Json | null): RespuestaImportarRpc {
  if (!esObjetoJson(j)) return { ok: false, motivo: null, claves: [] };
  if (j.ok !== true) return rechazo(j);
  const version = numeroDe(j.parametros_version);
  const c = esObjetoJson(j.conteos) ? j.conteos : {};
  if (version === null) return { ok: false, motivo: null, claves: [] };
  return {
    ok: true,
    lote_id: textoDe(j.lote_id),
    parametros_version: version,
    conteos: { crear: numeroDe(c.crear) ?? 0, editar: numeroDe(c.editar) ?? 0, reactivar: numeroDe(c.reactivar) ?? 0, sin_cambios: numeroDe(c.sin_cambios) ?? 0 },
  };
}

export type RespuestaParametrosRpc = { ok: true; accion: "guardada" | "sin_cambios"; fila: FilaParametrosDb } | RechazoRpc;

export function leerRespuestaParametros(j: Json | null): RespuestaParametrosRpc {
  if (!esObjetoJson(j)) return { ok: false, motivo: null, claves: [] };
  if (j.ok !== true) return rechazo(j);
  const fila = filaParametrosDeJson(j.vigente);
  const accion = j.accion === "guardada" || j.accion === "sin_cambios" ? j.accion : null;
  if (!fila || !accion) return { ok: false, motivo: null, claves: [] };
  return { ok: true, accion, fila };
}

// ─── Versión de parámetros vista (I10 / R16) ───

/** La vigente si la pantalla trabajó con otra versión; `null` si coincide (o si no se informó la vista). */
export function avisoParametros(versionVista: number | undefined, vigente: ParametrosTeoricosApi): ParametrosTeoricosApi | null {
  return versionVista === undefined || versionVista === vigente.version ? null : vigente;
}

// ─── «Del plan» (§2.7, R13) ───

/** Una fila de la cerrada como la lee `paresDelPlan`: su par y los registros de los años pedidos (`meses`: enero a diciembre). */
export type FilaPlan = {
  gml_id: string;
  agrupacion_marca_id: string;
  anios: { anio: number; meses: readonly (number | null)[] | null }[];
};

const mesDe = (anio: number, i: number): string => `${String(anio).padStart(4, "0")}-${String(i + 1).padStart(2, "0")}`;

/**
 * Pares `<gml>|<agrupación>` que suman unidades > 0 en algún mes del horizonte `[desde, hasta]` (`aaaa-mm`), sumando todas las filas del par
 * (bloques, equivalencias y tiendas, como la demanda de Flujo). `meses` nulo cuenta 0; un mes fuera del horizonte no cuenta.
 */
export function paresConUnidades(filas: readonly FilaPlan[], horizonte: { desde: string; hasta: string }): Set<string> {
  const porPar = new Map<string, Map<string, number>>();
  for (const f of filas) {
    const clave = clavePar(f.gml_id, f.agrupacion_marca_id);
    for (const a of f.anios) {
      if (!a.meses) continue;
      for (let i = 0; i < 12; i++) {
        const mes = mesDe(a.anio, i);
        if (mes < horizonte.desde || mes > horizonte.hasta) continue;
        const v = a.meses[i];
        if (typeof v !== "number" || !Number.isFinite(v) || v === 0) continue;
        let meses = porPar.get(clave);
        if (!meses) porPar.set(clave, (meses = new Map()));
        meses.set(mes, (meses.get(mes) ?? 0) + v);
      }
    }
  }
  const salida = new Set<string>();
  for (const [clave, meses] of porPar) if ([...meses.values()].some((u) => u > 0)) salida.add(clave);
  return salida;
}

// ─── Tabla (§3.4, R6) ───

type PiezaCatalogo = { id: string; codigo: string; nombre: string; activo: boolean };
type PiezaOrdenada = PiezaCatalogo & { orden: number };

export type EntradaTabla = {
  parametros: ParametrosTeoricosApi;
  generos: readonly PiezaOrdenada[];
  mundos: readonly PiezaOrdenada[];
  lineas: readonly PiezaCatalogo[];
  nodos: readonly Pick<Tables<"genero_mundo_linea">, "id" | "genero_id" | "mundo_id" | "linea_id" | "activo">[];
  agrupaciones: readonly PiezaOrdenada[];
  definiciones: readonly FilaPrecioDb[];
  plan: PlanPreciosApi | null;
  paresEnPlan: ReadonlySet<string>;
};

const aCatalogo = (p: PiezaCatalogo): CatalogoPrecioApi => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, activo: p.activo });

/**
 * La tabla de `GET /api/precios-objetivo`: el producto GML vigentes × agrupaciones activas (con su definición, activa o quitada, o sin ella),
 * más las definiciones ACTIVAS cuya combinación ya no es vigente («Fuera de vigencia»). Las quitadas de una combinación no vigente no salen.
 * Orden estable: género y mundo por `orden` y nombre, línea por nombre, agrupación por `orden` y nombre. Los catálogos traen solo lo que las
 * filas usan. Totales: `combinaciones` y `definidas` cuentan solo las vigentes (R6).
 */
export function armarTabla(e: EntradaTabla): TablaPreciosObjetivoApi {
  const generos = new Map(e.generos.map((g) => [g.id, g]));
  const mundos = new Map(e.mundos.map((m) => [m.id, m]));
  const lineas = new Map(e.lineas.map((l) => [l.id, l]));
  const agrupaciones = new Map(e.agrupaciones.map((a) => [a.id, a]));
  const definicionDe = new Map(e.definiciones.map((d) => [clavePar(d.genero_mundo_linea_id, d.agrupacion_marca_id), d]));

  const nodoInfo = new Map<string, { genero: PiezaOrdenada; mundo: PiezaOrdenada; linea: PiezaCatalogo; vigente: boolean }>();
  for (const n of e.nodos) {
    const genero = generos.get(n.genero_id);
    const mundo = mundos.get(n.mundo_id);
    const linea = lineas.get(n.linea_id);
    if (!genero || !mundo || !linea) continue;
    nodoInfo.set(n.id, { genero, mundo, linea, vigente: nodoVigente(n, genero, mundo, linea) });
  }

  const filas: FilaPrecioObjetivoApi[] = [];
  const agregar = (gmlId: string, agrupacion: PiezaOrdenada, vigente: boolean) => {
    const info = nodoInfo.get(gmlId);
    if (!info) return;
    const clave = clavePar(gmlId, agrupacion.id);
    const d = definicionDe.get(clave);
    filas.push({
      gml_id: gmlId,
      genero_id: info.genero.id,
      mundo_id: info.mundo.id,
      linea_id: info.linea.id,
      agrupacion_marca_id: agrupacion.id,
      vigente,
      en_plan: e.paresEnPlan.has(clave),
      definicion: d ? aDefinicionApi(d) : null,
    });
  };

  const activas = e.agrupaciones.filter((a) => a.activo);
  for (const [gmlId, info] of nodoInfo) {
    if (!info.vigente) continue;
    for (const a of activas) agregar(gmlId, a, true);
  }
  for (const d of e.definiciones) {
    if (!d.activo) continue;
    const info = nodoInfo.get(d.genero_mundo_linea_id);
    const agrupacion = agrupaciones.get(d.agrupacion_marca_id);
    if (!info || !agrupacion || (info.vigente && agrupacion.activo)) continue;
    agregar(d.genero_mundo_linea_id, agrupacion, false);
  }

  const ordenGenero = new Map([...e.generos].sort(compararOrdenNombre).map((g, i) => [g.id, i]));
  const ordenMundo = new Map([...e.mundos].sort(compararOrdenNombre).map((m, i) => [m.id, i]));
  const ordenLinea = new Map([...e.lineas].sort((a, b) => compararNombre(a.nombre, b.nombre) || (a.id < b.id ? -1 : 1)).map((l, i) => [l.id, i]));
  const ordenAgrupacion = new Map([...e.agrupaciones].sort(compararOrdenNombre).map((a, i) => [a.id, i]));
  const pos = (m: Map<string, number>, id: string) => m.get(id) ?? Number.MAX_SAFE_INTEGER;
  filas.sort(
    (a, b) =>
      pos(ordenGenero, a.genero_id) - pos(ordenGenero, b.genero_id) ||
      pos(ordenMundo, a.mundo_id) - pos(ordenMundo, b.mundo_id) ||
      pos(ordenLinea, a.linea_id) - pos(ordenLinea, b.linea_id) ||
      (a.gml_id < b.gml_id ? -1 : a.gml_id > b.gml_id ? 1 : 0) ||
      pos(ordenAgrupacion, a.agrupacion_marca_id) - pos(ordenAgrupacion, b.agrupacion_marca_id)
  );

  const usados = { generos: new Set<string>(), mundos: new Set<string>(), lineas: new Set<string>(), agrupaciones: new Set<string>() };
  let definidas = 0;
  let combinaciones = 0;
  let enPlanSinDefinir = 0;
  for (const f of filas) {
    usados.generos.add(f.genero_id);
    usados.mundos.add(f.mundo_id);
    usados.lineas.add(f.linea_id);
    usados.agrupaciones.add(f.agrupacion_marca_id);
    if (!f.vigente) continue;
    combinaciones++;
    const definida = f.definicion !== null && f.definicion.activo;
    if (definida) definidas++;
    else if (f.en_plan) enPlanSinDefinir++;
  }

  return {
    parametros: e.parametros,
    catalogos: {
      generos: [...e.generos].sort(compararOrdenNombre).filter((g) => usados.generos.has(g.id)).map(aCatalogo),
      mundos: [...e.mundos].sort(compararOrdenNombre).filter((m) => usados.mundos.has(m.id)).map(aCatalogo),
      lineas: [...e.lineas].sort((a, b) => compararNombre(a.nombre, b.nombre)).filter((l) => usados.lineas.has(l.id)).map(aCatalogo),
      agrupaciones: [...e.agrupaciones]
        .sort(compararOrdenNombre)
        .filter((a) => a.activo || usados.agrupaciones.has(a.id))
        .map((a) => ({ ...aCatalogo(a), orden: a.orden })),
    },
    filas,
    plan: e.plan,
    totales: {
      combinaciones,
      definidas,
      sin_definir: combinaciones - definidas,
      en_plan_sin_definir: enPlanSinDefinir,
      no_vigentes: filas.length - combinaciones,
    },
  };
}
