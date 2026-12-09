import type { PostgrestError } from "@supabase/supabase-js";
import { cargarEstadoArbol } from "@/lib/arbol/consultas";
import { CacheDireccion } from "@/lib/direccion/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { leerTiendas } from "@/lib/tiendas/consultas";
import { esEnPreparacionDeCambioDeAnio } from "./cambio-de-anio-reglas";
import {
  agregarProyeccion,
  anioDeComparacion,
  aniosComunes,
  claveCacheComparar,
  compararAgregados,
  ladoDe,
  MENSAJES_COMPARAR,
  type AgregadoComparar,
  type ArbolComparar,
  type FilaParaComparar,
} from "./comparar";
import { leerAgrupacionesMarcaTodas, leerEstadoCopiaDb, leerFilasConAnios, leerFotoMasRecienteDeDb, type ProyeccionDb } from "./consultas";
import type { CompararQuery } from "./esquemas";
import { falla, fallaDb, fallaMensaje, listo, proyeccionOr404, type Db, type Salida } from "./servicio-base";
import type { ComparacionApi } from "./tipos-viva";
import { leerFotoReferencia, leerKPrima, leerRevision, leerViva } from "./viva";

/**
 * 07k E2a (§12.3.5): `GET /api/proyeccion/fotos/comparar`. Lee las dos proyecciones, su agregado (con caché) y el catálogo de hoy, y llama a la regla
 * pura (`comparar.ts`). Solo lectura: no escribe, no recalcula (R20) ni toma fotos.
 *
 * Caché del AGREGADO por proyección (no de la respuesta), con tope de 6 entradas y sin caducidad por tiempo: la clave dice si sirve (M6, R35).
 */

export const MAX_ENTRADAS_CACHE_COMPARAR = 6;
const cacheComparar = new CacheDireccion<AgregadoComparar>(Number.POSITIVE_INFINITY, MAX_ENTRADAS_CACHE_COMPARAR);

/** Solo para pruebas. */
export function vaciarCacheComparar(): void {
  cacheComparar.vaciar();
}

const noEncontrada = (): Salida<never> => fallaMensaje(MENSAJES_COMPARAR.no_encontrada, 404);

/** `409 en_preparacion` si `p` es la del año nuevo en preparación (la regla de E3; lee de cuál se copió solo si hace falta). */
async function rechazoEnPreparacion(d: Db, p: ProyeccionDb): Promise<Salida<null>> {
  if (!p.copiada_de_id || p.es_viva === true || p.estado !== "en_trabajo" || (p.foto_motivo ?? null) !== null) return listo(null);
  const o = await leerEstadoCopiaDb(d, p.copiada_de_id);
  if (o.error) return fallaDb(o.error, "comparar: leer de cuál se copió");
  return esEnPreparacionDeCambioDeAnio(p, o.data) ? fallaMensaje(MENSAJES_COMPARAR.en_preparacion, 409, "en_preparacion") : listo(null);
}

/** `a` por defecto: la foto de referencia de `(año de la viva, k')`; si no existe (R6), la foto más reciente de la viva; si no, `409 sin_fotos`. */
async function fotoPorDefecto(d: Db, viva: ProyeccionDb | null): Promise<Salida<ProyeccionDb>> {
  if (!viva) return fallaMensaje(MENSAJES_COMPARAR.sin_fotos, 409, "sin_fotos");
  const k = await leerKPrima(d);
  if (k.respuesta) return falla(k.respuesta);
  if (k.data !== null) {
    const ref = await leerFotoReferencia(d, viva.anio_en_curso, k.data);
    if (ref.respuesta) return falla(ref.respuesta);
    if (ref.data && ref.data.id !== viva.id) return listo(ref.data);
  }
  const ultima = await leerFotoMasRecienteDeDb(d, viva.id);
  if (ultima.error) return fallaDb(ultima.error, "comparar: leer la foto más reciente de la viva");
  return ultima.data ? listo(ultima.data) : fallaMensaje(MENSAJES_COMPARAR.sin_fotos, 409, "sin_fotos");
}

/** El agregado de una proyección (sus dos años), de la caché si la clave sirve. */
async function agregadoDe(d: Db, p: ProyeccionDb): Promise<Salida<AgregadoComparar>> {
  let revision = 0;
  if ((p.foto_motivo ?? null) === null) {
    const r = await leerRevision(d, p.id);
    if (r.respuesta) return falla(r.respuesta);
    revision = r.data.revision;
  }
  const leido = await cacheComparar.obtener<PostgrestError>(claveCacheComparar(p, revision), async () => {
    const filas = await leerFilasConAnios(d, p.id, { columnas: "comparar", soloActivas: true });
    if (filas.error) return { data: null, error: filas.error };
    return { data: agregarProyeccion(filas.data as unknown as FilaParaComparar[]), error: null };
  });
  if (leido.error) return fallaDb(leido.error, "comparar: leer las filas");
  if (!leido.data) return fallaMensaje("No se pudieron leer las filas de la proyección. Vuelve a intentarlo.", 500);
  return listo(leido.data);
}

/** El catálogo de hoy, con los nodos inactivos (I5): géneros, mundos, GML (con su línea), equivalencias, agrupaciones de marca y tiendas. */
async function arbolDeHoy(d: Db): Promise<Salida<ArbolComparar>> {
  const [arbol, marcas, tiendas] = await Promise.all([cargarEstadoArbol(d), leerAgrupacionesMarcaTodas(d), leerTiendas(d, { soloActivas: false })]);
  if (arbol.error || !arbol.estado) return fallaDb(arbol.error as PostgrestError, "comparar: leer el árbol");
  if (marcas.error) return fallaDb(marcas.error, "comparar: leer las agrupaciones de marca");
  if (tiendas.error) return fallaDb(tiendas.error, "comparar: leer las tiendas");
  const e = arbol.estado;
  const lineas = new Map(e.lineas.map((l) => [l.id, l]));
  return listo({
    generos: new Map(e.generos.map((g) => [g.id, { nombre: g.nombre, activo: g.activo }])),
    mundos: new Map(e.mundos.map((m) => [m.id, { nombre: m.nombre, activo: m.activo }])),
    gml: new Map(
      e.nodos.map((n) => {
        const l = lineas.get(n.linea_id);
        return [n.id, { genero_id: n.genero_id, mundo_id: n.mundo_id, linea: l?.nombre ?? "—", activo: n.activo && l?.activo !== false }];
      })
    ),
    equivalencias: new Map(e.equivalencias.map((q) => [q.id, { nombre: q.nombre, activo: q.activo }])),
    agrupaciones: new Map(marcas.data.map((m) => [m.id, { nombre: m.nombre, activo: m.activo }])),
    tiendas: new Map(tiendas.data.map((t) => [t.id, { codigo: t.codigo, activo: t.activo }])),
  });
}

/**
 * Defaults: `b` = la viva (`409 sin_viva` sin viva); `a` = la foto de referencia de la viva o su foto más reciente (`409 sin_fotos`). Las dos tienen que
 * existir (`404`) y no ser la en preparación (`409 en_preparacion`); el año, estar en las dos (`400 anio_no_comun`).
 */
export async function compararProyecciones(d: Db, q: CompararQuery): Promise<Salida<ComparacionApi>> {
  const vivaR = await leerViva(d);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  const viva = vivaR.data;

  let b: ProyeccionDb;
  if (q.b !== undefined) {
    const r = await proyeccionOr404(d, q.b);
    if (r.respuesta) return noEncontrada();
    b = r.data;
  } else {
    if (!viva) return fallaMensaje(MENSAJES_COMPARAR.sin_viva, 409, "sin_viva");
    b = viva;
  }
  let a: ProyeccionDb;
  if (q.a !== undefined) {
    const r = await proyeccionOr404(d, q.a);
    if (r.respuesta) return noEncontrada();
    a = r.data;
  } else {
    const r = await fotoPorDefecto(d, viva);
    if (r.respuesta) return falla(r.respuesta);
    a = r.data;
  }
  for (const p of a.id === b.id ? [a] : [a, b]) {
    const rechazo = await rechazoEnPreparacion(d, p);
    if (rechazo.respuesta) return falla(rechazo.respuesta);
  }

  const comunes = aniosComunes(a, b);
  const anio = anioDeComparacion(q.anio, comunes, viva?.anio_en_curso ?? null, b.anio_en_curso);
  if (anio === null) return fallaMensaje(MENSAJES_COMPARAR.anio_no_comun, 400, "anio_no_comun");

  const [agA, agBpropio, arbol] = await Promise.all([agregadoDe(d, a), a.id === b.id ? null : agregadoDe(d, b), arbolDeHoy(d)]);
  const agB = agBpropio ?? agA;
  if (agA.respuesta) return falla(agA.respuesta);
  if (agB.respuesta) return falla(agB.respuesta);
  if (arbol.respuesta) return falla(arbol.respuesta);

  const filtro = { genero_id: q.genero_id, mundo_id: q.mundo_id, gml_id: q.gml_id };
  const r = compararAgregados({ a: agA.data, b: agB.data, anio, nivel: q.nivel, filtro, soloCambios: q.solo_cambios, arbol: arbol.data });
  return listo({ a: ladoDe(a), b: ladoDe(b), anio, nivel: q.nivel, ruta: r.ruta, filas: r.filas, totales: r.totales, anios_comunes: comunes });
}

/** La ruta: los datos con `supabaseAdmin()`. */
export const leerComparacion = (q: CompararQuery): Promise<Salida<ComparacionApi>> => compararProyecciones(supabaseAdmin(), q);
