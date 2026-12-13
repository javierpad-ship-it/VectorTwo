import type { PostgrestError } from "@supabase/supabase-js";
import { cargarEstadoNivel } from "@/lib/arbol/nivel/consultas";
import { epocaMaestros, anotarCacheRend1 } from "@/lib/api/epoca-maestros";
import { CacheDireccion, falloDe, respuestaDeFallo, type Congelado, type FalloSerializable } from "@/lib/direccion/cache";
import { cargarEstadoGml, type EstadoGmlCargado, type ResultadoEstadoGml } from "@/lib/marcas/gml/estado";
import { cargarCatalogo, cargarContextoCalculo, type CatalogoCargado, type ContextoCalculo, type ContextoLectura, type FuentesContexto, type Leido, type ResultadoNivel } from "./contexto";
import type { NextResponse } from "next/server";
import { error } from "@/lib/api/respuestas";

/**
 * REND 1 (§2.2, decisión 493): cachés en proceso de los maestros y del contexto de cálculo de las LECTURAS. Solo las usan los GET (lista de §2.3);
 * todo lo que calcula y guarda cifras, o decide si se puede escribir, lee fresco (R4) y nunca importa este módulo.
 *
 *   - La clave lleva la época de los maestros (`epoca-maestros.ts`): una escritura propia por una ruta de §2.4 la sube y lo guardado deja de
 *     servirse. `vigente()` comprueba al terminar la carga que la época no cambió: si cambió, el dato se devuelve pero no se guarda (R2).
 *   - TTL de 60 s, anidado (R12): un valor armado con otros guardados caduca con la más vieja de sus fuentes. Un cambio hecho fuera de la app
 *     (MCP, panel, scripts) se ve en ~1 min como mucho.
 *   - Single-flight: N lecturas simultáneas de una clave hacen UNA carga; si falla, las N reciben el mismo estado, cuerpo y cabeceras (R3).
 *   - Lo guardado se congela en profundidad (R5) y no depende del usuario ni del rol (R6): el guard corre antes y el recorte por rol, después.
 *
 * Llama a las EXPORTACIONES `cargarContextoCalculo` y `cargarCatalogo` de `contexto.ts` (y a `cargarEstadoGml` de 02b), así que las pruebas que
 * simulan esos módulos con `vi.mock` siguen aplicando. Una sola instancia (R9).
 */

export const TTL_CONTEXTO_MS = 60_000;
const MAX_ENTRADAS = 2;

type Nivel = NonNullable<ResultadoNivel["estado"]>;
const cacheNivel = new CacheDireccion<Nivel>(TTL_CONTEXTO_MS, MAX_ENTRADAS);
const cacheCatalogo = new CacheDireccion<CatalogoCargado>(TTL_CONTEXTO_MS, MAX_ENTRADAS);
const cacheEstadoGml = new CacheDireccion<EstadoGmlCargado>(TTL_CONTEXTO_MS, MAX_ENTRADAS);
const cacheContexto = new CacheDireccion<ContextoCalculo>(TTL_CONTEXTO_MS, MAX_ENTRADAS);

/** Solo para pruebas (también lo hace `vaciarCachesRend1`). */
export function vaciarCachesContexto(): void {
  cacheNivel.vaciar();
  cacheCatalogo.vaciar();
  cacheEstadoGml.vaciar();
  cacheContexto.vaciar();
}
anotarCacheRend1("proyeccion/cache-contexto", vaciarCachesContexto);

/** Solo para pruebas (P4): cuántas entradas guarda cada caché. */
export function tamaniosCachesContexto(): { nivel: number; catalogo: number; estadoGml: number; contexto: number } {
  return { nivel: cacheNivel.tamanio, catalogo: cacheCatalogo.tamanio, estadoGml: cacheEstadoGml.tamanio, contexto: cacheContexto.tamanio };
}

/** Un 500 genérico (no debería pasar: una carga sin error siempre trae datos). */
const respuestaGenerica = (mensaje: string): NextResponse => error(mensaje, 500);

const minimo = (...xs: (number | null | undefined)[]): number => Math.min(...xs.map((x) => (x === null || x === undefined ? Number.POSITIVE_INFINITY : x)));

/** Con la época de ahora: la carga solo se guarda si al terminar sigue siendo la misma. */
const deEstaEpoca = (): { epoca: number; vigente: () => boolean } => {
  const epoca = epocaMaestros();
  return { epoca, vigente: () => epocaMaestros() === epoca };
};

/** El nivel (géneros, mundos, líneas y nodos), como `cargarEstadoNivel`, cacheado por época. */
async function nivelCacheado(db: Parameters<typeof cargarEstadoNivel>[0]): Promise<{ resultado: ResultadoNivel; expira: number | null }> {
  const { epoca, vigente } = deEstaEpoca();
  const r = await cacheNivel.obtener<PostgrestError>(
    `nivel|e${epoca}`,
    async () => {
      const n = await cargarEstadoNivel(db);
      return n.error ? { data: null, error: n.error } : { data: n.estado, error: null };
    },
    { vigente }
  );
  const resultado = (r.error ? { estado: null, error: r.error } : { estado: r.data as Nivel, error: null }) as ResultadoNivel;
  return { resultado, expira: r.expira };
}

/**
 * El nivel cacheado (géneros, mundos, líneas y nodos) para las lecturas que solo necesitan los géneros de la matriz (la foto de los crecimientos
 * de «Por línea» y la Matriz): es la misma lectura que comparte el catálogo, así que no suma consultas.
 */
export async function nivelDeLectura(db: Parameters<typeof cargarEstadoNivel>[0]): Promise<ResultadoNivel> {
  return (await nivelCacheado(db)).resultado;
}

/** El catálogo con su `expira` (para anidar el TTL de quien lo use). */
export async function catalogoConExpira(db: Parameters<typeof cargarCatalogo>[0]): Promise<{ leido: Leido<Congelado<CatalogoCargado>>; expira: number | null }> {
  const { epoca, vigente } = deEstaEpoca();
  let expiraNivel: number | null = null;
  const r = await cacheCatalogo.obtener<FalloSerializable>(
    `catalogo|e${epoca}`,
    async () => {
      const nivel = nivelCacheado(db).then((n) => {
        expiraNivel = n.expira;
        return n.resultado;
      });
      const c = await cargarCatalogo(db, { nivel });
      if (c.respuesta) return { data: null, error: await falloDe(c.respuesta) };
      return { data: c.data, error: null, expira: expiraNivel };
    },
    { vigente }
  );
  if (r.error) return { leido: { data: null, respuesta: respuestaDeFallo(r.error) }, expira: null };
  if (r.data === null) return { leido: { data: null, respuesta: respuestaGenerica("No se pudieron leer los catálogos. Vuelve a intentarlo.") }, expira: null };
  return { leido: { data: r.data, respuesta: null }, expira: r.expira };
}

/** `cargarCatalogo` cacheado por época (solo lecturas). */
export async function catalogoCacheado(db: Parameters<typeof cargarCatalogo>[0]): Promise<Leido<Congelado<CatalogoCargado>>> {
  return (await catalogoConExpira(db)).leido;
}

/**
 * El estado GML (`cargarEstadoGml`) con su `expira`. `trasNivel`: las tres lecturas propias salen cuando llega el nivel (dentro del contexto, para
 * no subir el pico de consultas en vuelo, R11); sin la opción, todo a la vez (los GET de marcas, una sola ronda como en la 0.35.2).
 */
async function estadoGmlConExpira(db: Parameters<typeof cargarEstadoGml>[0], trasNivel: boolean): Promise<{ resultado: Congelado<ResultadoEstadoGml>; expira: number | null }> {
  const { epoca, vigente } = deEstaEpoca();
  let expiraNivel: number | null = null;
  const r = await cacheEstadoGml.obtener<PostgrestError>(
    `gml|e${epoca}`,
    async () => {
      const pedirNivel = () =>
        nivelCacheado(db).then((n) => {
          expiraNivel = n.expira;
          return n.resultado;
        });
      const g = trasNivel ? await pedirNivel().then((nivel) => cargarEstadoGml(db, { nivel })) : await cargarEstadoGml(db, { nivel: pedirNivel() });
      if (g.error || !g.estado) return { data: null, error: g.error as PostgrestError };
      return { data: { estado: g.estado, marcas: g.marcas, arbol: g.arbol } as EstadoGmlCargado, error: null, expira: expiraNivel };
    },
    { vigente }
  );
  if (r.error || r.data === null) return { resultado: { error: r.error as PostgrestError }, expira: null };
  return { resultado: Object.freeze({ error: null, ...(r.data as Congelado<EstadoGmlCargado>) }), expira: r.expira };
}

/**
 * `cargarEstadoGml` cacheado por época (los tres GET de marcas). Misma forma que `cargarEstadoGml`, congelada en profundidad en ejecución (una
 * mutación lanzaría `TypeError`). El tipo se entrega como el de siempre porque `filasDeMarcas`, `armarVistaGml` y `armarVigentes` reciben los
 * tipos mutables de 02b (`Map`, listas) y solo leen; reescribir esas firmas en `readonly` no cambia el comportamiento.
 */
export async function estadoGmlCacheado(db: Parameters<typeof cargarEstadoGml>[0]): Promise<ResultadoEstadoGml> {
  return (await estadoGmlConExpira(db, false)).resultado as ResultadoEstadoGml;
}

/**
 * El contexto de cálculo de las LECTURAS: `cargarContextoCalculo(db, { conEat: false, conFlujo: true, fuentes: cacheadas, hoy })`, cacheado por
 * época y por día de Lima (`hoy`, el de la petición). Lo usan `leerEstadoInicial`, `leerProyeccion` y `argumentosDeCierre` (salud y bloqueos).
 */
export async function contextoLectura(db: Parameters<typeof cargarContextoCalculo>[0], hoy: string): Promise<Leido<ContextoLectura>> {
  const { epoca, vigente } = deEstaEpoca();
  const r = await cacheContexto.obtener<FalloSerializable>(
    `ctx|e${epoca}|${hoy}|v1`,
    async () => {
      let expiraCatalogo: number | null = null;
      let expiraGml: number | null = null;
      const fuentes: FuentesContexto = {
        catalogo: async () => {
          const c = await catalogoConExpira(db);
          expiraCatalogo = c.expira;
          return c.leido;
        },
        estadoGml: async () => {
          const g = await estadoGmlConExpira(db, true);
          expiraGml = g.expira;
          return g.resultado;
        },
      };
      const c = await cargarContextoCalculo(db, { conEat: false, conFlujo: true, fuentes, hoy });
      if (c.respuesta) return { data: null, error: await falloDe(c.respuesta) };
      return { data: c.data, error: null, expira: minimo(expiraCatalogo, expiraGml) };
    },
    { vigente }
  );
  if (r.error) return { data: null, respuesta: respuestaDeFallo(r.error) };
  if (r.data === null) return { data: null, respuesta: respuestaGenerica("No se pudo leer el contexto de la proyección. Vuelve a intentarlo.") };
  return { data: r.data, respuesta: null };
}
