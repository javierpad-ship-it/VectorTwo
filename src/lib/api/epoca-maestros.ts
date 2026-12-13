/**
 * REND 1 (§2.1, decisión 493): «época» de los maestros. Un contador en memoria que sube cada vez que una ruta de escritura de los maestros (§2.4)
 * termina. Las cachés en proceso de los maestros y del contexto de cálculo de las LECTURAS (`proyeccion/cache-contexto.ts`, `leerMaestros`, la
 * salud y los bloqueos) llevan la época en su clave: tras una escritura propia, la siguiente lectura ya no encuentra nada guardado y lee de nuevo.
 *
 * R9 · UNA SOLA INSTANCIA. Railway corre un solo proceso. Si algún día corre más de uno, una escritura en una instancia no sube la época de la
 * otra y esta caché deja de valer: habría que pasar a una huella de contenido en la base (la RPC `huella_maestros()`, fuera de alcance, §7).
 *
 * El contador vive en `globalThis` (bajo un `Symbol.for`) para que dos copias de este módulo (recarga en caliente o *bundles* distintos de Next)
 * compartan el mismo valor. No importa nada de `@supabase/*`.
 */

type EstadoEpoca = { epoca: number; caches: Map<string, () => void> };

const CLAVE = Symbol.for("vector2.epocaMaestros");

function estado(): EstadoEpoca {
  const g = globalThis as typeof globalThis & { [CLAVE]?: EstadoEpoca };
  g[CLAVE] ??= { epoca: 0, caches: new Map() };
  return g[CLAVE];
}

/** La época vigente (entra en la clave de las cachés de lectura). */
export function epocaMaestros(): number {
  return estado().epoca;
}

/** Sube la época: lo guardado con la anterior ya no se sirve, y una lectura en vuelo de la anterior no se guarda (R2). */
export function invalidarMaestros(): void {
  estado().epoca += 1;
}

/**
 * Las rutas (relativas a `src/app/api/`) cuyas exportaciones POST, PATCH, PUT y DELETE van envueltas en `conEpocaMaestros` (§2.4). Un prefijo que
 * termina en `/**` cubre todo lo que cuelga de él; uno sin `/**` es exactamente esa ruta. Si una tabla nueva entra en lo cacheado, su prefijo se
 * agrega aquí y en la ficha. La prueba estática P3a recorre esta lista.
 */
export const RUTAS_QUE_INVALIDAN: readonly string[] = [
  // `generos`, `mundos`, `lineas`, `genero_mundo_linea` (y el nivel) y `equivalencias`.
  "arbol/**",
  "generos/**",
  "mundos/**",
  "lineas/**",
  "equivalencias/**",
  // `agrupaciones_estacionalidad` y `equivalencias.agrupacion_estacionalidad_id`.
  "agrupaciones-estacionalidad/**",
  "estacionalidad/**",
  // `tiendas`.
  "tiendas/**",
  // `agrupaciones_marca`, `marcas`, conjuntos y `marca_gml_especial`.
  "agrupaciones-marca/**",
  "marcas/**",
  "ventas/marcas-nuevas",
  "marcas-barrer/**",
  // Curvas vigentes y crecimientos aprobados.
  "curvas/agrupaciones/[id]",
  "curvas/agrupaciones/[id]/composicion",
  "curvas/genero-mundo/**",
  // `periodos_atipicos` y `factores_volumen_atipico`.
  "periodos-atipicos/**",
  "proyeccion/factores/**",
  // Cargas publicadas.
  "ventas/cargas/[id]/publicar",
  "ventas/cargas/[id]",
  "ventas/cargas/limpiar",
];

/** Marca que deja `conEpocaMaestros` en la función que devuelve (P3a la busca en cada exportación de escritura). */
export const MARCA_EPOCA = Symbol.for("vector2.conEpocaMaestros");

/** Lo que devuelve `conEpocaMaestros`: el mismo handler, con la marca. */
export type ConEpoca<A extends unknown[]> = ((...args: A) => Promise<Response>) & { readonly [MARCA_EPOCA]: true };

/**
 * Envuelve un route handler de escritura de los maestros COMPLETO (guard incluido: en varias rutas el guard está dentro de un helper como
 * `editarEnCatalogo` o `crearAgrupacion`). Al terminar, en un `finally`, sube la época SALVO que la respuesta sea 401 o 403: ahí el guard rechazó
 * y no se escribió nada. Si el handler lanza, la época sube igual (no se sabe qué alcanzó a escribir).
 *
 * Regla (§2.1): un handler envuelto no deja escrituras corriendo después de responder (nada de `void tarea()`), porque la época subiría antes de
 * que esa escritura termine.
 */
export function conEpocaMaestros<A extends unknown[]>(handler: (...args: A) => Promise<Response>): ConEpoca<A> {
  const envuelto = async (...args: A): Promise<Response> => {
    let status: number | null = null;
    try {
      const respuesta = await handler(...args);
      status = respuesta.status;
      return respuesta;
    } finally {
      if (status !== 401 && status !== 403) invalidarMaestros();
    }
  };
  return Object.defineProperty(envuelto, MARCA_EPOCA, { value: true, enumerable: false }) as ConEpoca<A>;
}

/** Si `f` es un handler envuelto por `conEpocaMaestros` (para P3a). */
export function tieneEpoca(f: unknown): boolean {
  return typeof f === "function" && (f as unknown as Record<symbol, unknown>)[MARCA_EPOCA] === true;
}

/**
 * Registro de las cachés de REND 1 (cada una se registra al cargarse su módulo, por nombre: una recarga reemplaza la anterior). Lo usa
 * `vaciarCachesRend1`, solo para pruebas.
 */
export function anotarCacheRend1(nombre: string, vaciar: () => void): void {
  estado().caches.set(nombre, vaciar);
}

/** Solo para pruebas: vacía todas las cachés de REND 1 y reinicia la época (lo llama el `beforeEach` global de vitest). */
export function vaciarCachesRend1(): void {
  const e = estado();
  for (const vaciar of e.caches.values()) vaciar();
  e.epoca = 0;
}
