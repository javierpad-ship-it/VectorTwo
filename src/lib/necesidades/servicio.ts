import "server-only";
import type { NextResponse } from "next/server";
import { error, errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import type { Mes } from "@/lib/compras/tipos";
import { sumarMes } from "@/lib/flujo/filas";
import { combinacionesDe, obtenerFlujo, type FlujoCalculado } from "@/lib/flujo/servicio";
import { grupoPantallaDe } from "@/lib/mesa/laminas";
import { laminasDeGmls } from "@/lib/mesa/consultas";
import { puedeVerRuta } from "@/lib/nav";
import { leerDecisionesCadena } from "@/lib/proyeccion/servicio";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { conSellosDeViva } from "@/lib/proyeccion/viva-reglas";
import type { Json } from "@/lib/supabase/database.types";
import { hoyLima } from "@/lib/tiendas/estado";
import { leerVersionesParametrosNecesidades, rpcGuardarParametrosNecesidades, type ActorNecesidades, type ParametrosNecesidadesLeidos } from "./consultas";
import type { GuardarParametrosNecesidadesCuerpo, NecesidadesQuery } from "./esquemas";
import { aniosDe, armarInsumos, dispersa, origenesPorGmlam, type AvisoInsumos, type GmlamEntradas, type ResultadoInsumos } from "./insumos";
import { SEMILLA_PREDETERMINADOS } from "./parametros";
import { temporadasPorGmlam, type TemporadaGmlam } from "./temporada";
import {
  BASES_VENTA,
  MENSAJE_ERROR_NECESIDADES,
  type AvisoNecesidades,
  type BaseVenta,
  type CatalogoNecesidadesApi,
  type DecisionAnioApi,
  type EntradaCatalogoNecesidadesApi,
  type FilaEntradaApi,
  type GrupoNecesidades,
  type GuardarParametrosNecesidadesApi,
  type NecesidadesApi,
  type ParametrosNecesidadesApi,
  type PredeterminadosApi,
  type VersionPredeterminadosApi,
} from "./tipos-api";

/**
 * Servicio de Necesidades de compra (solo servidor; ficha 08l, §2 y §3). Los handlers abren el cliente con `supabaseAdmin()` y lo pasan.
 *
 *   - `GET /api/necesidades`: parte del MISMO `FlujoCalculado` que `/api/flujo` (`obtenerFlujo`, modo por defecto, caché por huella), suma por
 *     GMLam (`armarInsumos`, puro) y entrega SOLO entradas: el cálculo corre en el navegador (decisión 514). Las entradas de cada base se guardan
 *     junto al `FlujoCalculado` (un `WeakMap`: se van con él cuando su caché lo suelta). Lo que depende del rol se pone por petición: «mis
 *     líneas», las láminas (quien ve la Mesa) y el origen, autor y fecha de la decisión (admin, planner y gerente; al comprador no le viajan).
 *   - `GET` y `PUT /api/necesidades/parametros`: los predeterminados versionados; la escritura es la función de la 0061.
 *
 * Nada aquí escribe compras, proyecciones ni stock (R26).
 */

const u3 = (x: number): number => Math.round(x * 1000) / 1000 || 0;
const NOMBRE_VACIO = "—";

// ─── Predeterminados ───

/** Un número finito, o el valor de reserva. */
const numeroO = (v: unknown, reserva: number): number => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : reserva;
};

const esBase = (v: unknown): v is BaseVenta => typeof v === "string" && (BASES_VENTA as readonly string[]).includes(v);

/** Quién ve autores (de la decisión y de los predeterminados): admin, planner y gerente de compras (Q2). */
export const veAutores = (rol: Rol): boolean => puedeEditarMaestros(rol);

/** Una versión leída en la forma de la API; `usuario_nombre` y `nota` solo para quien ve autores (Q2 y seguridad H2). */
export function aVersionApi(f: ParametrosNecesidadesLeidos, conAutor: boolean): VersionPredeterminadosApi {
  return {
    version: Number(f.version),
    objetivo: Number(f.objetivo),
    reposicion: Number(f.reposicion),
    desde_offset: Number(f.desde_offset),
    hasta_offset: Number(f.hasta_offset),
    lead_meses: Number(f.lead_meses),
    base_venta: esBase(f.base_venta) ? f.base_venta : "decidido_o_propuesto",
    // 08l2 (0063): las columnas nuevas; si una lectura no las trae (no debería pasar), los defaults de la migración.
    fin_verano: numeroO(f.fin_verano, SEMILLA_PREDETERMINADOS.fin_verano),
    fin_invierno: numeroO(f.fin_invierno, SEMILLA_PREDETERMINADOS.fin_invierno),
    objetivo_fuera: numeroO(f.objetivo_fuera, SEMILLA_PREDETERMINADOS.objetivo_fuera),
    created_at: f.created_at,
    ...(conAutor ? { nota: f.nota ?? null, usuario_nombre: f.usuario_nombre } : {}),
  };
}

/** La semilla de la 0061, por si la tabla todavía no tiene filas (no debería pasar: la migración la inserta). */
const SEMILLA_LEIDA: ParametrosNecesidadesLeidos = { ...SEMILLA_PREDETERMINADOS, version: 1, nota: null, usuario_nombre: "Sistema", created_at: "1970-01-01T00:00:00.000Z" };

async function versiones(d: Db, conAutor: boolean, contexto: string): Promise<Salida<VersionPredeterminadosApi[]>> {
  const r = await leerVersionesParametrosNecesidades(d);
  if (r.error) return fallaDb(r.error, `necesidades: ${contexto}`);
  const filas = r.data.length > 0 ? r.data : [SEMILLA_LEIDA];
  return listo(filas.map((f) => aVersionApi(f, conAutor)));
}

const sinNota = ({ nota: _nota, ...resto }: VersionPredeterminadosApi): PredeterminadosApi => {
  void _nota;
  return resto;
};

// ─── GET /api/necesidades/parametros ───

export async function leerParametrosNecesidades(d: Db, rol: Rol): Promise<Salida<ParametrosNecesidadesApi>> {
  const v = await versiones(d, veAutores(rol), "leer los predeterminados");
  if (v.respuesta) return v;
  return listo({ vigente: v.data[0], historial: v.data });
}

// ─── PUT /api/necesidades/parametros ───

type Objeto = { [clave: string]: Json | undefined };
const esObjeto = (v: unknown): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v);
const numero = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") return Number.isFinite(Number(v)) ? Number(v) : null;
  return null;
};
const textoO = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** La fila que devuelve la función (`to_jsonb` de `necesidades_parametros`); `null` si no tiene la forma esperada. */
export function filaDeJson(j: Json | undefined): ParametrosNecesidadesLeidos | null {
  if (!esObjeto(j)) return null;
  const version = numero(j.version);
  const objetivo = numero(j.objetivo);
  const reposicion = numero(j.reposicion);
  const desde = numero(j.desde_offset);
  const hasta = numero(j.hasta_offset);
  const lead = numero(j.lead_meses);
  const base = textoO(j.base_venta);
  const creada = textoO(j.created_at);
  if (version === null || objetivo === null || reposicion === null || desde === null || hasta === null || lead === null || base === null || creada === null) return null;
  return {
    version,
    objetivo,
    reposicion,
    desde_offset: desde,
    hasta_offset: hasta,
    lead_meses: lead,
    base_venta: base,
    fin_verano: numero(j.fin_verano) ?? SEMILLA_PREDETERMINADOS.fin_verano,
    fin_invierno: numero(j.fin_invierno) ?? SEMILLA_PREDETERMINADOS.fin_invierno,
    objetivo_fuera: numero(j.objetivo_fuera) ?? SEMILLA_PREDETERMINADOS.objetivo_fuera,
    nota: textoO(j.nota),
    usuario_nombre: textoO(j.usuario_nombre) ?? "",
    created_at: creada,
  };
}

export type RespuestaGuardarNecesidades =
  | { ok: true; accion: "guardada" | "sin_cambios"; fila: ParametrosNecesidadesLeidos }
  | { ok: false; motivo: string | null; version: number | null };

/** Lectura defensiva de lo que devuelve `guardar_parametros_necesidades`. */
export function leerRespuestaGuardar(j: Json | null): RespuestaGuardarNecesidades {
  if (!esObjeto(j)) return { ok: false, motivo: null, version: null };
  if (j.ok !== true) return { ok: false, motivo: textoO(j.motivo), version: numero(j.version) };
  const fila = filaDeJson(j.vigente);
  const accion = j.accion === "guardada" || j.accion === "sin_cambios" ? j.accion : null;
  if (!fila || !accion) return { ok: false, motivo: null, version: null };
  return { ok: true, accion, fila };
}

export const MENSAJE_ERROR_INTERNO_NECESIDADES = "No se pudieron guardar los predeterminados. Inténtalo de nuevo.";

/** `p_actor` desde el perfil del guard (nunca del cuerpo). */
export const actorDe = (perfil: { id: string; nombre: string | null; email: string }): ActorNecesidades => ({
  perfil_id: perfil.id,
  usuario_nombre: (perfil.nombre ?? "").trim() || perfil.email,
});

/** Guarda una versión nueva (R25): 409 `parametros_cambiaron` con `detalle.version` si la base era otra; `sin_cambios` si los valores son los vigentes. */
export async function guardarParametrosNecesidades(d: Db, cuerpo: GuardarParametrosNecesidadesCuerpo, actor: ActorNecesidades, rol: Rol): Promise<Salida<GuardarParametrosNecesidadesApi>> {
  const { base_version, ...parametros } = cuerpo;
  const r = await rpcGuardarParametrosNecesidades(d, base_version, parametros, actor);
  if (r.error) return fallaDb(r.error, "necesidades: guardar los predeterminados");
  const x = leerRespuestaGuardar(r.data);
  if (x.ok) return listo({ vigente: aVersionApi(x.fila, veAutores(rol)), accion: x.accion });
  if (x.motivo === "parametros_cambiaron") {
    return falla(errorConDetalle(MENSAJE_ERROR_NECESIDADES.parametros_cambiaron, 409, "parametros_cambiaron", { detalle: { version: x.version } }));
  }
  console.error("[necesidades] guardar los predeterminados: respuesta inesperada de la función", { motivo: x.motivo });
  return falla(error(MENSAJE_ERROR_INTERNO_NECESIDADES, 500));
}

/** Un 400 de `leerCuerpo` o de la consulta, con el código estable `parametros_invalidos` (los 413 y 415 pasan tal cual). */
export async function conCodigoInvalido(respuesta: NextResponse): Promise<NextResponse> {
  if (respuesta.status !== 400) return respuesta;
  const cuerpo: unknown = await respuesta
    .clone()
    .json()
    .catch(() => null);
  const mensaje = esObjeto(cuerpo) && typeof cuerpo.error === "string" ? cuerpo.error : MENSAJE_ERROR_NECESIDADES.parametros_invalidos;
  return errorConCodigo(mensaje, 400, "parametros_invalidos");
}

// ─── GET /api/necesidades ───

/** Las entradas de cada base, guardadas junto al `FlujoCalculado` que las originó (se liberan con él). */
const insumosPorFlujo = new WeakMap<FlujoCalculado, Map<BaseVenta, ResultadoInsumos>>();

/** 08l2 (R30): la temporada de cada GMLam, una vez por `FlujoCalculado` (no depende de la base: pesa con la demanda por defecto del Flujo). */
const temporadasPorFlujo = new WeakMap<FlujoCalculado, Map<string, TemporadaGmlam>>();

/** R30: la temporada por GMLam de un Flujo (cacheada junto a él). La marca sale de `FilaCerradaApi.temporada`; sin lecturas nuevas. */
export function temporadasDe(f: FlujoCalculado): Map<string, TemporadaGmlam> {
  const previo = temporadasPorFlujo.get(f);
  if (previo) return previo;
  const t = temporadasPorGmlam(f.resultado.filas, f.cerrada.filas);
  temporadasPorFlujo.set(f, t);
  return t;
}

/** R23: el grupo de pantalla de cada GML, con el código de género del árbol que ya cargó el Flujo. */
function grupoDeFlujo(f: FlujoCalculado): (gmlId: string) => GrupoNecesidades {
  const codigo = new Map(f.configuracion.gml.arbol.generos.map((g) => [g.id, g.codigo]));
  return (gmlId) => {
    const nodo = f.configuracion.nodos.get(gmlId);
    const c = nodo ? codigo.get(nodo.genero_id) : undefined;
    return (c === undefined ? null : grupoPantallaDe(c)) ?? "otros";
  };
}

/** Las entradas por GMLam de una base (cacheadas junto al flujo). Registra el cuadre con el Flujo en el log (R18) al calcularlas. */
export function insumosDe(f: FlujoCalculado, base: BaseVenta): ResultadoInsumos {
  let porBase = insumosPorFlujo.get(f);
  if (!porBase) {
    porBase = new Map();
    insumosPorFlujo.set(f, porBase);
  }
  const previo = porBase.get(base);
  if (previo) return previo;
  const r = armarInsumos({
    periodos: f.resultado.periodos.slice(1),
    filas: f.resultado.filas,
    registros: f.cerrada.filas,
    con_sellos: conSellosDeViva(f.cerrada.fuente),
    base,
    grupo_de: grupoDeFlujo(f),
    sin_fila: f.resultado.sin_fila,
    fuera_de_horizonte: f.resultado.fuera_de_horizonte,
    es_viva: f.cerrada.fuente === "viva",
  });
  const registro = { evento: "cuadre_flujo", huella: f.huella, base, gmlam: r.todas.length, ...r.cuadre };
  if (r.cuadre.cuadra) console.info("[necesidades]", JSON.stringify(registro));
  else console.error("[necesidades]", JSON.stringify(registro));
  porBase.set(base, r);
  return r;
}

const enMiles = (n: number) => Math.round(n).toLocaleString("en-US");

/** El texto de cada aviso, en castellano llano. */
export function aAvisoApi(a: AvisoInsumos): AvisoNecesidades {
  switch (a.codigo) {
    case "descuadre_flujo":
      return { codigo: a.codigo, mensaje: "Las entradas no cuadran con el Flujo mensual. Avisa al administrador: las cifras pueden estar incompletas." };
    case "proyeccion_no_viva":
      return { codigo: a.codigo, mensaje: "La venta sale de la foto de referencia o de la proyección cerrada, no de la proyección viva." };
    case "horizonte_corto":
      return { codigo: a.codigo, mensaje: "El Flujo tiene menos de 12 meses: la venta después del último mes repite los primeros meses." };
    case "sin_fila":
      return { codigo: a.codigo, n: a.n, mensaje: `${enMiles(a.n)} u de compras no tienen fila en el Flujo y no entran en la cuenta.` };
    case "fuera_de_horizonte":
      return { codigo: a.codigo, n: a.n, mensaje: `${enMiles(a.n)} u llegan después del último mes del Flujo y no entran en la cuenta.` };
    case "sin_curva":
      return { codigo: a.codigo, n: a.n, mensaje: `${enMiles(a.n)} líneas tienen proyección sin curva mensual: cuentan con venta 0 en esos registros.` };
    case "gmlam_vacias":
      return { codigo: a.codigo, n: a.n, mensaje: `${enMiles(a.n)} líneas sin stock, llegadas ni venta no se muestran.` };
  }
}

/** El catálogo de nombres por índice, solo con lo que aparece en las filas; y el índice de cada GMLam. */
function armarCatalogo(f: FlujoCalculado, filas: readonly GmlamEntradas[]): { catalogo: CatalogoNecesidadesApi; indice: (g: GmlamEntradas) => Pick<FilaEntradaApi, "g" | "m" | "l" | "a"> & { eqs: number[] } } {
  const n = f.configuracion.nombres;
  const catalogo: CatalogoNecesidadesApi = { generos: [], mundos: [], lineas: [], agrupaciones: [], equivalencias: [] };
  const posiciones = { generos: new Map<string, number>(), mundos: new Map<string, number>(), lineas: new Map<string, number>(), agrupaciones: new Map<string, number>(), equivalencias: new Map<string, number>() };
  const posicion = (lista: EntradaCatalogoNecesidadesApi[], mapa: Map<string, number>, id: string | null, nombre: string): number => {
    const llave = id ?? `sin-id|${nombre}`;
    const i = mapa.get(llave);
    if (i !== undefined) return i;
    lista.push({ id, nombre });
    mapa.set(llave, lista.length - 1);
    return lista.length - 1;
  };
  const cache = new Map<string, Pick<FilaEntradaApi, "g" | "m" | "l" | "a"> & { eqs: number[] }>();
  const indice = (g: GmlamEntradas) => {
    const previo = cache.get(g.clave);
    if (previo) return previo;
    const nodo = n.nodos[g.gml_id];
    const x = {
      g: posicion(catalogo.generos, posiciones.generos, nodo?.genero_id ?? null, nodo?.genero ?? NOMBRE_VACIO),
      m: posicion(catalogo.mundos, posiciones.mundos, nodo?.mundo_id ?? null, nodo?.mundo ?? NOMBRE_VACIO),
      l: posicion(catalogo.lineas, posiciones.lineas, nodo?.linea_id ?? null, nodo?.linea ?? NOMBRE_VACIO),
      a: posicion(catalogo.agrupaciones, posiciones.agrupaciones, g.agrupacion_marca_id, n.agrupaciones[g.agrupacion_marca_id] ?? NOMBRE_VACIO),
      eqs: g.equivalencias.map((eq) => {
        const i = posiciones.equivalencias.get(eq);
        if (i !== undefined) return i;
        catalogo.equivalencias.push({ id: eq, nombre: n.nodos[eq]?.equivalencia ?? NOMBRE_VACIO });
        posiciones.equivalencias.set(eq, catalogo.equivalencias.length - 1);
        return catalogo.equivalencias.length - 1;
      }),
    };
    cache.set(g.clave, x);
    return x;
  };
  for (const g of filas) indice(g);
  return { catalogo, indice };
}

/** Orden estable y humano: género, mundo, línea y agrupación (por nombre), y la clave. */
function ordenar(f: FlujoCalculado, filas: readonly GmlamEntradas[]): GmlamEntradas[] {
  const n = f.configuracion.nombres;
  const llave = (g: GmlamEntradas) => {
    const nodo = n.nodos[g.gml_id];
    return `${nodo?.genero ?? ""}|${nodo?.mundo ?? ""}|${nodo?.linea ?? ""}|${n.agrupaciones[g.agrupacion_marca_id] ?? ""}|${g.clave}`;
  };
  const conLlave = filas.map((g) => ({ g, k: llave(g) }));
  conLlave.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
  return conLlave.map((x) => x.g);
}

export type UsuarioNecesidades = { id: string; rol: Rol };

/** Los 3 meses posteriores a `H`. */
const extraDe = (h: Mes): [Mes, Mes, Mes] => [sumarMes(h, 1), sumarMes(h, 2), sumarMes(h, 3)];

export async function leerNecesidades(d: Db, usuario: UsuarioNecesidades, q: NecesidadesQuery, hoy: string = hoyLima()): Promise<Salida<NecesidadesApi>> {
  const conAutor = veAutores(usuario.rol);
  const [calculado, vers] = await Promise.all([obtenerFlujo(d), versiones(d, conAutor, "leer los predeterminados")]);
  if (calculado.respuesta) return falla(calculado.respuesta);
  if (vers.respuesta) return falla(vers.respuesta);
  const f = calculado.data;
  const vigente = vers.data[0];
  const base = q.base ?? vigente.base_venta;
  const insumos = insumosDe(f, base);
  const meses = f.resultado.periodos.slice(1);
  const filas = ordenar(f, insumos.filas);

  const veMesa = puedeVerRuta(usuario.rol, "/planificacion/mesa");
  const [origenes, laminas] = await Promise.all([
    conAutor
      ? leerDecisionesCadena({ id: f.cerrada.proyeccion.id, revision: f.cerrada.revision, updated_at: f.cerrada.proyeccion.updated_at }, aniosDe(meses))
      : Promise.resolve(null),
    veMesa ? laminasDeGmls(d, new Set(filas.map((g) => g.gml_id))) : Promise.resolve(null),
  ]);
  if (origenes?.respuesta) return falla(origenes.respuesta);
  if (laminas?.error) return fallaDb(laminas.error, "necesidades: leer las láminas");
  const origenPorGmlam = origenes ? origenesPorGmlam(origenes.data) : null;

  const { catalogo, indice } = armarCatalogo(f, filas);
  const temporadas = temporadasDe(f);
  const salidaFilas: FilaEntradaApi[] = filas.map((g) => {
    const { eqs, ...pos } = indice(g);
    const decision: Record<number, DecisionAnioApi> = {};
    const origenesDe = origenPorGmlam?.get(g.clave);
    for (const [anio, x] of g.decision) {
      const o = origenesDe?.get(anio);
      decision[anio] = { estado: x.estado, ...(x.estado === "sin_proyeccion" ? {} : (o ?? {})), venta_anio: u3(x.venta_anio) };
    }
    return {
      clave: g.clave,
      gml_id: g.gml_id,
      agrupacion_marca_id: g.agrupacion_marca_id,
      ...pos,
      ...(eqs.length > 0 ? { eqs } : {}),
      ...(eqs.length > 0 && g.con_fila_gml ? { con_fila_gml: true as const } : {}),
      grupo: g.grupo,
      decision,
      stock_ini: u3(g.stock_ini),
      venta: g.venta.map(u3),
      venta_extra: [u3(g.venta_extra[0]), u3(g.venta_extra[1]), u3(g.venta_extra[2])],
      con_oc: dispersa(g.con_oc, u3),
      posibles: dispersa(g.posibles, u3),
      reposicion_ic: dispersa(g.reposicion_ic, u3),
      ...(base === "solo_decididas" && g.sin_decidir.length > 0 ? { sin_decidir: g.sin_decidir } : {}),
      ...temporadaApi(temporadas.get(g.clave)),
    };
  });

  const c = f.cerrada;
  return listo({
    base,
    predeterminados: sinNota(vigente),
    mes_actual: hoy.slice(0, 7),
    k_prima: f.k_prima,
    meses,
    extra: extraDe(f.resultado.horizonte.hasta),
    horizonte_corto: insumos.horizonte_corto,
    proyeccion: { id: c.proyeccion.id, nombre: c.proyeccion.nombre, es_viva: c.fuente === "viva", revision: c.revision ?? 0 },
    catalogo,
    mis_combinaciones: combinacionesDe(f, usuario.id).map((x) => `${x.genero_id}|${x.mundo_id}`),
    ...(laminas ? { laminas: Object.fromEntries(laminas.data) } : {}),
    filas: salidaFilas,
    avisos: insumos.avisos.map(aAvisoApi),
    temporadas: f.parametros.temporadas,
  });
}

/** Los campos de temporada de una fila (R30): `temporada` solo si es verano o invierno; `temporada_mezcla` solo si sus filas mezclan marcas. */
function temporadaApi(t: TemporadaGmlam | undefined): Pick<FilaEntradaApi, "temporada" | "temporada_mezcla"> {
  if (!t) return {};
  return { ...(t.temporada !== "todo" ? { temporada: t.temporada } : {}), ...(t.mezcla ? { temporada_mezcla: t.mezcla } : {}) };
}
