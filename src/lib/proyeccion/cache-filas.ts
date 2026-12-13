import type { PostgrestError } from "@supabase/supabase-js";
import { anotarCacheRend1 } from "@/lib/api/epoca-maestros";
import { CacheDireccion } from "@/lib/direccion/cache";
import { leerFilasConAnios, type ProyeccionDb } from "./consultas";
import type { FilaConAnios } from "./persistencia";
import { falla, fallaDb, fallaMensaje, listo, type Db, type Salida } from "./servicio-base";
import { leerRevision } from "./viva";

/**
 * REND 1 (§2.2): las filas de una proyección para las LECTURAS, una sola lectura por revisión. Se guardan CRUDAS (columnas `ligeras`, todas las
 * filas activas, base y de tienda, en el orden de siempre: `clave, id`), sin nombres: quien las usa las mapea con el catálogo en cada petición.
 * Por eso la clave no lleva la época de los maestros, sino `proyeccion_id | revision | updated_at`:
 *   - `proyeccion_revision` la sube el trigger `tg_proyeccion_hija_guardia` (0055) una vez por transacción que escribe en las filas, sus años, las
 *     tiendas o los crecimientos de una proyección que no es foto, venga de la app, de una función SQL o del MCP;
 *   - `updated_at` cubre `hasta_periodo`, `parametros` y `anio_en_curso` (no se mueve con `calculo_avance`, decisión 492).
 * Al terminar la carga se vuelve a leer la revisión: si cambió, las filas se devuelven pero no se guardan (R2). 5 min de vida y como mucho dos
 * entradas (una entrada pesa de 10 a 20 MB de heap). Las columnas `cerrada` y `completas` no se cachean. Solo GET (R4). Una sola instancia (R9).
 */

export const TTL_FILAS_MS = 300_000;
const MAX_ENTRADAS_FILAS = 2;

const cacheFilas = new CacheDireccion<FilaConAnios[]>(TTL_FILAS_MS, MAX_ENTRADAS_FILAS);

/** Solo para pruebas (también lo hace `vaciarCachesRend1`). */
export const vaciarCacheFilas = (): void => cacheFilas.vaciar();
anotarCacheRend1("proyeccion/cache-filas", vaciarCacheFilas);

/** Para P10: cuántas entradas hay guardadas. */
export const entradasCacheFilas = (): number => cacheFilas.tamanio;

/**
 * Todas las filas activas de `p` (base y de tienda) con columnas `ligeras`, como `leerFilasConAnios(d, p.id, { columnas: "ligeras", soloActivas:
 * true })`. `revision` es la ya leída en esta petición (si no viene, se lee); `contexto`, el del registro de un error de la base. La lectura en frío pide la cuenta con la primera página y las demás
 * de a 3.
 */
export async function filasLigerasCacheadas(
  db: Db,
  p: Pick<ProyeccionDb, "id" | "updated_at">,
  o: { revision?: number; contexto?: string } = {}
): Promise<Salida<readonly FilaConAnios[]>> {
  let revision = o.revision;
  if (revision === undefined) {
    const r = await leerRevision(db, p.id);
    if (r.respuesta) return falla(r.respuesta);
    revision = r.data.revision;
  }
  const leida = await cacheFilas.obtener<PostgrestError>(
    `filas|${p.id}|r${revision}|${p.updated_at}`,
    () => leerFilasConAnios(db, p.id, { columnas: "ligeras", soloActivas: true, paginasSimultaneas: 3 }),
    { vigente: async () => (await leerRevision(db, p.id)).data?.revision === revision }
  );
  if (leida.error) return fallaDb(leida.error, o.contexto ?? "proyección: leer filas");
  if (leida.data === null) return fallaMensaje("No se pudieron leer las filas de la proyección. Vuelve a intentarlo.", 500);
  // Congeladas en profundidad en tiempo de ejecución (un intento de mutarlas lanza `TypeError`: los módulos son estrictos). El tipo es `readonly`
  // solo en el primer nivel porque un `Json` readonly en profundidad no es asignable a `Json`, que es lo que piden `aFilaPlana` y compañía.
  return listo(leida.data as readonly FilaConAnios[]);
}
