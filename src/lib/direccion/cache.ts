/**
 * Caché en proceso del tablero de dirección (ficha 14, §2.4; patrón de `src/lib/curvas/cache-venta-tienda.ts`). Railway corre UNA instancia: la
 * caché vive en el proceso y se pierde en cada despliegue.
 *
 * Se cachea por CLAVE DE CONTENIDO, no por tiempo: quien llama arma la clave con la huella de lo que determina el resultado (cargas publicadas y
 * maestros para la venta; huella de cifras para la proyección) más los filtros en forma canónica. Reglas:
 *   - solo se guarda un resultado sin error;
 *   - `vigente()` (opcional) se consulta DESPUÉS de cargar: si la huella cambió en medio, el dato se devuelve pero no se guarda;
 *   - las lecturas en curso de la misma clave se juntan en una sola llamada (*single-flight*);
 *   - un TTL de seguridad (5 min) cubre lo que la clave no ve; a lo sumo 24 entradas por caché (se descarta la menos usada recientemente).
 * Lo guardado se congela en profundidad: quien lo recibe no puede alterar lo que ve el siguiente. No importa nada de `@supabase/*`.
 */

import { NextResponse } from "next/server";

export const TTL_CACHE_DIRECCION_MS = 300_000;
export const MAX_ENTRADAS_CACHE_DIRECCION = 24;

type Lectura<T, E> = { data: T | null; error: E | null };
/** Lo que devuelve una carga: además del dato, el `expira` de la más vieja de sus fuentes (REND 1, TTL anidados). */
type Cargada<T, E> = Lectura<T, E> & { expira?: number | null };

/**
 * REND 1 (§2.2): un valor guardado, `readonly` en profundidad (también lo que hay dentro de `Map` y `Set`), para que el compilador rechace
 * cualquier mutación de lo que comparten todas las peticiones.
 */
export type Congelado<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends ReadonlyMap<infer K, infer V>
    ? ReadonlyMap<K, Congelado<V>>
    : T extends ReadonlySet<infer V>
      ? ReadonlySet<Congelado<V>>
      : T extends readonly (infer V)[]
        ? readonly Congelado<V>[]
        : T extends object
          ? { readonly [K in keyof T]: Congelado<T[K]> }
          : T;

/** Congela en profundidad, también los valores de un `Map` y los elementos de un `Set` (un `Map.set` sigue funcionando: lo vigila P5). */
export function congelar<T>(valor: T): T {
  if (valor !== null && typeof valor === "object" && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    if (valor instanceof Map) {
      for (const hijo of valor.values()) congelar(hijo);
    } else if (valor instanceof Set) {
      for (const hijo of valor) congelar(hijo);
    } else {
      for (const hijo of Object.values(valor as Record<string, unknown>)) congelar(hijo);
    }
  }
  return valor;
}

/**
 * REND 1 (§2.2): un error que viaja a TODOS los que esperan una misma carga (el que la lanzó y los que se sumaron), sin compartir un `Response`
 * (su cuerpo se lee una sola vez): el estado, el cuerpo tal cual y las cabeceras (p. ej. el `Retry-After` de un `503`). No se guarda.
 */
export type FalloSerializable = { status: number; cuerpo: string; cabeceras: Record<string, string> };

/** El fallo de una respuesta de error (lee su cuerpo de una copia). */
export async function falloDe(respuesta: Response): Promise<FalloSerializable> {
  const cabeceras: Record<string, string> = {};
  respuesta.headers.forEach((v, k) => {
    cabeceras[k] = v;
  });
  return { status: respuesta.status, cuerpo: await respuesta.clone().text(), cabeceras };
}

/** Una respuesta nueva, idéntica a la original, para cada llamador. */
export function respuestaDeFallo(f: FalloSerializable): NextResponse {
  return new NextResponse(f.cuerpo, { status: f.status, headers: f.cabeceras });
}

export class CacheDireccion<T> {
  private readonly guardado = new Map<string, { valor: T; expira: number }>();
  private readonly enCurso = new Map<string, Promise<Lectura<T, unknown> & { expira: number | null }>>();

  constructor(
    private readonly ttlMs = TTL_CACHE_DIRECCION_MS,
    private readonly maximo = MAX_ENTRADAS_CACHE_DIRECCION
  ) {}

  /** Solo para pruebas y para forzar lecturas nuevas. */
  vaciar(): void {
    this.guardado.clear();
    this.enCurso.clear();
  }

  get tamanio(): number {
    return this.guardado.size;
  }

  /**
   * El valor de `clave`: de la memoria si está y no caducó; si no, `cargar()` y lo guarda (si no hubo error y `vigente()` no dice lo contrario).
   * `cacheada` dice si salió de la memoria; `expira`, cuándo caduca lo guardado (`null` si no se guardó).
   *
   * REND 1 (TTL anidados, R12): lo guardado caduca en `min(ahora + ttl, opciones.expiraAntesDe, expira que devuelve la carga)`: un valor armado
   * con otros guardados no vive más que la más vieja de sus fuentes.
   */
  async obtener<E>(
    clave: string,
    cargar: () => PromiseLike<Cargada<T, E>>,
    opciones: { vigente?: (valor: T) => boolean | PromiseLike<boolean>; ahora?: () => number; expiraAntesDe?: number } = {}
  ): Promise<Lectura<T, E> & { cacheada: boolean; expira: number | null }> {
    const ahora = opciones.ahora ?? Date.now;
    const hay = this.guardado.get(clave);
    if (hay && hay.expira > ahora()) {
      // Reinsertar la deja como la más reciente.
      this.guardado.delete(clave);
      this.guardado.set(clave, hay);
      return { data: hay.valor, error: null, cacheada: true, expira: hay.expira };
    }
    if (hay) this.guardado.delete(clave);

    const pendiente = this.enCurso.get(clave) as Promise<Lectura<T, E> & { expira: number | null }> | undefined;
    if (pendiente) return { ...(await pendiente), cacheada: false };

    const lectura = (async (): Promise<Lectura<T, E> & { expira: number | null }> => {
      const leida = await cargar();
      if (leida.error || leida.data === null) return { data: leida.data, error: leida.error, expira: null };
      const valor = congelar(leida.data);
      const sirve = opciones.vigente ? await opciones.vigente(valor) : true;
      let expira: number | null = null;
      if (sirve) {
        expira = Math.min(ahora() + this.ttlMs, opciones.expiraAntesDe ?? Number.POSITIVE_INFINITY, leida.expira ?? Number.POSITIVE_INFINITY);
        this.guardar(clave, valor, expira);
      }
      return { data: valor, error: null, expira };
    })();
    this.enCurso.set(clave, lectura);
    try {
      return { ...(await lectura), cacheada: false };
    } finally {
      if (this.enCurso.get(clave) === lectura) this.enCurso.delete(clave);
    }
  }

  /**
   * 07i §3.4: el valor guardado de `clave` si está y no caducó, o `null`. No carga nada, no se suma a una lectura en curso y no cambia el orden de
   * descarte (mirar no es usar): lo usa el tablero de dirección para pintar la alerta del seguimiento sin disparar nunca una lectura de venta.
   */
  consultar(clave: string, ahora: () => number = Date.now): T | null {
    const hay = this.guardado.get(clave);
    return hay && hay.expira > ahora() ? hay.valor : null;
  }

  private guardar(clave: string, valor: T, expira: number): void {
    this.guardado.delete(clave);
    this.guardado.set(clave, { valor, expira });
    while (this.guardado.size > this.maximo) {
      const masAntigua = this.guardado.keys().next().value;
      if (masAntigua === undefined) break;
      this.guardado.delete(masAntigua);
    }
  }
}

/**
 * Texto canónico de unos filtros para usarlo de clave: claves ordenadas, listas ordenadas y sin repetidos, lo ausente fuera. Una lista VACÍA no es
 * lo mismo que una ausente (para las funciones SQL, vacía = nada coincide y ausente = sin filtro): se escribe como `clave=[]`.
 */
export function claveCanonica(filtros: Readonly<Record<string, unknown>>): string {
  const partes: string[] = [];
  for (const k of Object.keys(filtros).sort()) {
    const v = filtros[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) partes.push(`${k}=[${[...new Set(v.map(String))].sort().join(",")}]`);
    else partes.push(`${k}=${String(v)}`);
  }
  return partes.join("&");
}
