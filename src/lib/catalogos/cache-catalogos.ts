import type { ArbolRespuesta } from "@/lib/arbol/tipos";
import type { Rol } from "@/lib/auth/roles";
import type { AgrupacionMarcaFila, MarcaFila } from "@/lib/marcas/tipos-api";
import type { TiendaFila } from "@/lib/tiendas/tipos-api";

/**
 * Caché de los catálogos de maestros en la memoria de la pestaña (ficha `docs/modulos/ux6-carga-celular-maestros.md`, §3.3.1,
 * decisiones 455 y 456 propuestas). Sin React y sin importar `api-client.ts`: la lectura llega inyectada (`leer`) y la instancia de
 * la app (`instancia.ts`) es la que une los dos módulos, en una sola dirección.
 *
 * - **Lista cerrada.** Solo los cinco catálogos de `CATALOGOS`; nada más se guarda.
 * - **Dueño.** Cada entrada vive bajo `perfilId|rol|clave`. La caché recuerda el último dueño que pidió: un `obtener` con otro dueño
 *   borra todo y sube la generación (las respuestas en vuelo del anterior ya no se guardan). Del estado sin dueño al primero no borra
 *   nada: la primera respuesta de la primera pantalla siempre se guarda (B2, sin `fijarDueno`).
 * - **Versión por clave.** Sube con `invalidar` (una escritura) y con cada `obtener` con `forzar` (un «recargar»). Una lectura en vuelo
 *   solo se reutiliza si empezó con la versión vigente; una respuesta que empezó con una versión vieja se guarda vencida (B3).
 * - **Nunca fuera del navegador.** Con `enNavegador` falso, `obtener` lee y devuelve sin guardar e `instantanea` da `undefined`.
 * - **Instantánea sin reloj.** Devuelve la entrada tal cual, el mismo objeto mientras nadie la cambie (regla de `useSyncExternalStore`).
 *   La edad la juzga el gancho al montar (`pasoEdadMaxima`).
 * - Fuera de producción, lo guardado se congela a fondo: una pantalla que lo mute rompe en desarrollo y en las pruebas.
 *
 * Nada de esto persiste: no usa `localStorage`, `sessionStorage`, IndexedDB ni la Cache API; recargar la pestaña la vacía.
 */

/** Los cinco catálogos que se guardan, con la URL exacta de su lectura. */
export const CATALOGOS = {
  arbol: "/api/arbol",
  arbol_inactivos: "/api/arbol?incluir_inactivos=1",
  marcas: "/api/marcas",
  agrupaciones_marca: "/api/agrupaciones-marca",
  tiendas_destino: "/api/tiendas?tipo=Tienda",
} as const;

export type ClaveCatalogo = keyof typeof CATALOGOS;

/** El tipo de los datos de cada catálogo (la forma de `{ data }` de su ruta). */
export type DatosCatalogo = {
  arbol: ArbolRespuesta;
  arbol_inactivos: ArbolRespuesta;
  marcas: MarcaFila[];
  agrupaciones_marca: AgrupacionMarcaFila[];
  tiendas_destino: TiendaFila[];
};

export const CLAVES_CATALOGO = Object.keys(CATALOGOS) as readonly ClaveCatalogo[];

/** Dentro de este plazo desde la lectura no se vuelve a pedir. */
export const FRESCURA_MS = 2 * 60 * 1000;
/** Más vieja que esto, una pantalla que monta no usa la entrada: pide de nuevo (lo decide el gancho al montar). */
export const EDAD_MAXIMA_MS = 30 * 60 * 1000;

/** A quién pertenece lo guardado: la API recorta campos según el rol (`/api/marcas`, `/api/tiendas`). */
export type Dueno = { perfilId: string; rol: Rol };

export type Entrada<K extends ClaveCatalogo = ClaveCatalogo> = {
  readonly datos: DatosCatalogo[K];
  /** `ahora()` al llegar la respuesta. */
  readonly leidoEn: number;
  /** La versión de la clave con la que empezó la lectura. */
  readonly version: number;
  /** Hubo una escritura o un «recargar» después de que empezara la lectura: la próxima pantalla la vuelve a pedir. */
  readonly vencida: boolean;
};

export type OpcionesObtener = {
  /** Siempre a la red; sube la versión de la clave y nunca reutiliza una lectura en vuelo empezada antes. */
  forzar?: boolean;
};

export type CacheCatalogos = {
  /** La entrada guardada para ese dueño y catálogo, tal cual (misma identidad mientras no cambie), o `undefined`. No mira el reloj. */
  instantanea<K extends ClaveCatalogo>(dueno: Dueno, clave: K): Entrada<K> | undefined;
  /** Resuelve con lo guardado si sigue fresco; si no, lee (o reutiliza la lectura en vuelo de la versión vigente). */
  obtener<K extends ClaveCatalogo>(dueno: Dueno, clave: K, opciones?: OpcionesObtener): Promise<DatosCatalogo[K]>;
  /** Sube la versión de esas claves para todo dueño y marca vencidas sus entradas (no borra datos). */
  invalidar(claves: readonly ClaveCatalogo[]): void;
  /** Quita la entrada de ese dueño y catálogo (ante un 401 o 403); una lectura de esa entrada que estaba en vuelo ya no se guarda. */
  borrar(dueno: Dueno, clave: ClaveCatalogo): void;
  /** Olvida todo (cambio de sesión, «Reintentar» de la pantalla de error, un 401/403) y descarta las respuestas en vuelo. */
  vaciar(): void;
  /**
   * Seguridad M1: como `vaciar` y además **cierra** la caché para el último dueño (salir): hasta que pida un dueño distinto o se llame a
   * `abrir` (el próximo `SIGNED_IN`), un `obtener` de ese dueño lee y devuelve sin guardar. Así un `obtener` tardío con la sesión que se
   * cerró no vuelve a llenarla.
   */
  cerrar(): void;
  /** Vuelve a abrir la caché cerrada (lo llama la vigilancia de la sesión con `SIGNED_IN`). */
  abrir(): void;
  /** ¿Está cerrada para algún dueño? */
  cerrada(): boolean;
  /** Avisa de cada cambio de lo guardado (forma de `useSyncExternalStore`). */
  suscribir(aviso: () => void): () => void;
  /** El último dueño que pidió, o `null` (estado inicial o tras `vaciar`). Lo usa la vigilancia de la sesión. */
  dueno(): Dueno | null;
};

export type DependenciasCache = {
  /** Lee una URL de la API y devuelve su `data` (en la app, `api.get`). */
  leer: (url: string) => Promise<unknown>;
  ahora: () => number;
  /** `typeof window !== "undefined"` en la app: fuera del navegador no se guarda nada. */
  enNavegador: boolean;
};

const claveInterna = (dueno: Dueno, clave: ClaveCatalogo) => `${dueno.perfilId}|${dueno.rol}|${clave}`;
const mismoDueno = (a: Dueno, b: Dueno) => a.perfilId === b.perfilId && a.rol === b.rol;

/** ¿La respuesta tiene la forma mínima de su catálogo? Una forma inesperada no se guarda (y la pantalla ve el error). */
export function formaValida(clave: ClaveCatalogo, datos: unknown): boolean {
  if (clave === "arbol" || clave === "arbol_inactivos") {
    return typeof datos === "object" && datos !== null && Array.isArray((datos as { generos?: unknown }).generos);
  }
  return Array.isArray(datos);
}

/** Congela a fondo (objetos y listas anidados). Solo fuera de producción. */
export function congelarAFondo<T>(valor: T): T {
  if (typeof valor !== "object" || valor === null || Object.isFrozen(valor)) return valor;
  Object.freeze(valor);
  for (const hijo of Object.values(valor as object)) congelarAFondo(hijo);
  return valor;
}

/** ¿Está dentro de su frescura y no vencida? (es lo que el gancho llama «al día» para lo guardado). */
export function estaFresca(entrada: Pick<Entrada, "leidoEn" | "vencida">, ahora: number): boolean {
  const edad = ahora - entrada.leidoEn;
  return !entrada.vencida && edad >= 0 && edad < FRESCURA_MS;
}

/** ¿Pasó la edad máxima? El gancho la ignora al montar y pide con `forzar`. Un reloj que retrocede la da por vieja. */
export function pasoEdadMaxima(entrada: Pick<Entrada, "leidoEn">, ahora: number): boolean {
  const edad = ahora - entrada.leidoEn;
  return edad < 0 || edad > EDAD_MAXIMA_MS;
}

type Guardada = { clave: ClaveCatalogo; entrada: Entrada };
type Vuelo = { version: number; generacion: number; corte: number; promesa: Promise<unknown> };

export function crearCacheCatalogos({ leer, ahora, enNavegador }: DependenciasCache): CacheCatalogos {
  const entradas = new Map<string, Guardada>();
  const enVuelo = new Map<string, Vuelo>();
  /** Versión vigente de cada catálogo; común a todos los dueños (solo uno vive a la vez) y nunca baja. */
  const versiones = new Map<ClaveCatalogo, number>();
  /** Sube con cada `borrar` de una clave interna: la lectura en vuelo de esa entrada ya no se guarda. */
  const cortes = new Map<string, number>();
  /** Sube con `vaciar` y con cada cambio de dueño: ninguna respuesta en vuelo de antes se guarda. */
  let generacion = 0;
  let ultimoDueno: Dueno | null = null;
  /** El último dueño que pidió algo, aunque después se haya vaciado (para saber a quién cierra `cerrar`). */
  let duenoAnterior: Dueno | null = null;
  /** M1: la caché está cerrada para este dueño (salió): sus `obtener` no guardan. `undefined` = abierta. */
  let cerradaPara: Dueno | null | undefined = undefined;
  const avisos = new Set<() => void>();
  const avisar = () => {
    for (const a of [...avisos]) a();
  };

  const versionDe = (clave: ClaveCatalogo) => versiones.get(clave) ?? 0;

  /** Lee (en el acto, para que la lectura en vuelo quede registrada) y valida la forma, sin tocar el estado. */
  const leerCatalogo = <K extends ClaveCatalogo>(clave: K): Promise<DatosCatalogo[K]> => {
    let lectura: Promise<unknown>;
    try {
      lectura = Promise.resolve(leer(CATALOGOS[clave]));
    } catch (e) {
      lectura = Promise.reject(e);
    }
    return lectura.then((datos) => {
      if (!formaValida(clave, datos)) throw new Error("La respuesta del catálogo no tiene la forma esperada.");
      return datos as DatosCatalogo[K];
    });
  };

  const olvidarTodo = (): boolean => {
    generacion++;
    enVuelo.clear();
    const habia = entradas.size > 0;
    entradas.clear();
    return habia;
  };

  return {
    instantanea<K extends ClaveCatalogo>(dueno: Dueno, clave: K): Entrada<K> | undefined {
      if (!enNavegador) return undefined;
      return entradas.get(claveInterna(dueno, clave))?.entrada as Entrada<K> | undefined;
    },

    obtener<K extends ClaveCatalogo>(dueno: Dueno, clave: K, opciones?: OpcionesObtener): Promise<DatosCatalogo[K]> {
      if (!enNavegador) return leerCatalogo(clave);

      // M1: cerrada tras salir. El dueño que salió lee sin guardar; otro dueño la abre (y sigue como siempre).
      if (cerradaPara !== undefined) {
        if (cerradaPara === null || mismoDueno(cerradaPara, dueno)) return leerCatalogo(clave);
        cerradaPara = undefined;
      }

      if (ultimoDueno !== null && !mismoDueno(ultimoDueno, dueno)) {
        if (olvidarTodo()) avisar();
      }
      ultimoDueno = { perfilId: dueno.perfilId, rol: dueno.rol };
      duenoAnterior = ultimoDueno;

      const k = claveInterna(dueno, clave);
      const forzar = opciones?.forzar === true;
      // La lectura en vuelo de la versión vigente se reutiliza también con `forzar` (QA H2): empezó después de la última invalidación y
      // del último `forzar`, así que ya trae lo más nuevo que se puede pedir. Una empezada antes de una invalidación tiene una versión
      // menor y nunca se reutiliza (B3).
      const vuelo = enVuelo.get(k);
      if (vuelo && vuelo.version === versionDe(clave) && vuelo.generacion === generacion && vuelo.corte === (cortes.get(k) ?? 0)) {
        return vuelo.promesa as Promise<DatosCatalogo[K]>;
      }
      if (forzar) versiones.set(clave, versionDe(clave) + 1);
      const version = versionDe(clave);

      if (!forzar) {
        const guardada = entradas.get(k)?.entrada;
        if (guardada && guardada.version >= version && estaFresca(guardada, ahora())) {
          return Promise.resolve(guardada.datos as DatosCatalogo[K]);
        }
      }

      const mio = { version, generacion, corte: cortes.get(k) ?? 0 };
      const soltar = () => {
        if (enVuelo.get(k)?.promesa === promesa) enVuelo.delete(k);
      };
      const promesa: Promise<DatosCatalogo[K]> = leerCatalogo(clave).then(
        (datos) => {
          soltar();
          if (mio.generacion !== generacion || mio.corte !== (cortes.get(k) ?? 0)) return datos;
          const previa = entradas.get(k)?.entrada;
          // Una lectura más nueva ya guardó (p. ej. la del `forzar` llegó antes que esta): no se pisa con datos más viejos.
          if (previa && previa.version > mio.version) return datos;
          const guardados = process.env.NODE_ENV !== "production" ? congelarAFondo(datos) : datos;
          entradas.set(k, { clave, entrada: { datos: guardados, leidoEn: ahora(), version: mio.version, vencida: mio.version < versionDe(clave) } });
          avisar();
          return guardados;
        },
        (e: unknown) => {
          soltar();
          throw e;
        }
      );
      enVuelo.set(k, { ...mio, promesa });
      return promesa;
    },

    invalidar(claves) {
      if (claves.length === 0) return;
      const afectadas = new Set(claves);
      for (const c of afectadas) versiones.set(c, versionDe(c) + 1);
      let cambio = false;
      for (const [k, g] of entradas) {
        if (!afectadas.has(g.clave) || g.entrada.vencida) continue;
        entradas.set(k, { clave: g.clave, entrada: { ...g.entrada, vencida: true } });
        cambio = true;
      }
      if (cambio) avisar();
    },

    borrar(dueno, clave) {
      const k = claveInterna(dueno, clave);
      cortes.set(k, (cortes.get(k) ?? 0) + 1);
      enVuelo.delete(k);
      if (entradas.delete(k)) avisar();
    },

    vaciar() {
      ultimoDueno = null;
      if (olvidarTodo()) avisar();
    },

    cerrar() {
      cerradaPara = duenoAnterior;
      ultimoDueno = null;
      if (olvidarTodo()) avisar();
    },

    abrir() {
      cerradaPara = undefined;
    },

    cerrada() {
      return cerradaPara !== undefined;
    },

    suscribir(aviso) {
      avisos.add(aviso);
      return () => {
        avisos.delete(aviso);
      };
    },

    dueno() {
      return ultimoDueno;
    },
  };
}

// ─── Invalidación al escribir ───

/**
 * Qué catálogos deja vencidos una escritura correcta, por prefijo de la ruta (con límite `/`, `?`, `#` o fin). Una ruta de escritura
 * nueva debe caer aquí o en `RUTAS_SIN_CATALOGO`: la prueba `tests/ux6.cache-catalogos.test.ts` recorre todo `src/app/api`.
 */
export const INVALIDACIONES: readonly { prefijo: string; claves: readonly ClaveCatalogo[]; motivo: string }[] = [
  { prefijo: "/api/arbol", claves: ["arbol", "arbol_inactivos"], motivo: "Nodos, niveles de planificación e importación del árbol." },
  { prefijo: "/api/generos", claves: ["arbol", "arbol_inactivos"], motivo: "Catálogo de géneros (el árbol trae todos)." },
  { prefijo: "/api/mundos", claves: ["arbol", "arbol_inactivos"], motivo: "Catálogo de mundos (el árbol trae todos)." },
  { prefijo: "/api/lineas", claves: ["arbol", "arbol_inactivos"], motivo: "Catálogo de líneas (nombre, código, activo)." },
  { prefijo: "/api/equivalencias", claves: ["arbol", "arbol_inactivos"], motivo: "Equivalencias de cada nodo del árbol." },
  {
    prefijo: "/api/agrupaciones-estacionalidad",
    claves: ["arbol", "arbol_inactivos"],
    motivo: "Cada equivalencia del árbol trae su agrupación de estacionalidad (nombre y activo).",
  },
  { prefijo: "/api/estacionalidad", claves: ["arbol", "arbol_inactivos"], motivo: "Asignar e importar cambian la agrupación de cada equivalencia." },
  {
    prefijo: "/api/marcas",
    claves: ["marcas", "agrupaciones_marca"],
    motivo: "Marcas, conjuntos y GML especiales (la marca trae sus GML y su conjunto); la agrupación cuenta sus marcas.",
  },
  { prefijo: "/api/agrupaciones-marca", claves: ["marcas", "agrupaciones_marca"], motivo: "La marca trae su agrupación embebida." },
  { prefijo: "/api/ventas/marcas-nuevas", claves: ["marcas", "agrupaciones_marca"], motivo: "La carga de venta da de alta marcas." },
  { prefijo: "/api/tiendas", claves: ["tiendas_destino"], motivo: "Tiendas y ubicaciones ignoradas." },
];

/**
 * Prefijos de escritura que **no** cambian ningún catálogo guardado, cada uno con su motivo. Obligan a decidir: una ruta de escritura
 * que no esté ni aquí ni en `INVALIDACIONES` hace fallar la prueba exhaustiva.
 */
export const RUTAS_SIN_CATALOGO: readonly { prefijo: string; motivo: string }[] = [
  {
    prefijo: "/api/compras",
    motivo: "Compras, entregas, embarques, viajes, paquetes, llegadas, aprobadores, fotos y proveedores: no escriben árbol, marcas ni tiendas (proveedores y viajes no están en la caché).",
  },
  { prefijo: "/api/cuenta", motivo: "«Mi cuenta» (SEG 1): cambiar la propia contraseña no toca árbol, marcas ni tiendas." },
  { prefijo: "/api/curvas", motivo: "Curvas de estacionalidad por agrupación y por género y mundo: tablas propias, fuera de los catálogos." },
  { prefijo: "/api/direccion", motivo: "Aprobaciones de dirección de la proyección." },
  { prefijo: "/api/flujo", motivo: "Parámetros del flujo mensual." },
  { prefijo: "/api/ia", motivo: "Configuración y evaluaciones del motor de IA." },
  { prefijo: "/api/intercompany", motivo: "Reglas intercompany: referencian marcas y nodos, no los cambian." },
  { prefijo: "/api/marcas-barrer", motivo: "Repartos de las marcas al barrer: tablas propias; la marca no cambia." },
  { prefijo: "/api/mesa", motivo: "Mesa de láminas: corridas, láminas, lotes e importación." },
  { prefijo: "/api/necesidades", motivo: "Predeterminados de Necesidades de compra (08l): tabla propia, fuera de los catálogos." },
  { prefijo: "/api/periodos-atipicos", motivo: "Periodos atípicos de la venta." },
  { prefijo: "/api/precios-objetivo", motivo: "Precios objetivo y sus parámetros." },
  { prefijo: "/api/proyeccion", motivo: "Proyecciones, factores, eventos, fotos y cambio de año." },
  { prefijo: "/api/reportes", motivo: "Lectura por POST (unidades mensuales del reporte GMLE): no escribe." },
  { prefijo: "/api/responsables", motivo: "Responsables por género y mundo: el árbol no los trae." },
  { prefijo: "/api/seguimiento", motivo: "Revisiones del seguimiento." },
  { prefijo: "/api/usuarios", motivo: "Usuarios y perfiles: el rol propio cambia la clave de la caché al volver a pintar el layout." },
  { prefijo: "/api/ventas/cargas", motivo: "Cargas de venta y stock: escriben venta y stock, no las tablas del árbol ni marcas." },
  { prefijo: "/api/ventas/mapeos", motivo: "Mapeos de combinaciones de origen: tabla propia; no crean equivalencias." },
  { prefijo: "/api/ventas/previsualizar", motivo: "Lectura por POST del archivo de venta: no escribe." },
];

/** La ruta sin origen, búsqueda ni ancla. */
function rutaDe(url: string): string {
  let ruta = url;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(ruta)) {
    try {
      ruta = new URL(ruta).pathname;
    } catch {
      return "";
    }
  }
  const corte = ruta.search(/[?#]/);
  return corte === -1 ? ruta : ruta.slice(0, corte);
}

/** ¿`url` está bajo `prefijo` con límite de segmento? (`/api/marcas-barrer/x` no está bajo `/api/marcas`). */
export function coincidePrefijo(url: string, prefijo: string): boolean {
  const ruta = rutaDe(url);
  return ruta === prefijo || ruta.startsWith(`${prefijo}/`);
}

/** Los catálogos que deja vencidos una escritura correcta a `url`. `GET` (y `HEAD`, `OPTIONS`) nunca invalidan. */
export function catalogosInvalidadosPor(metodo: string, url: string): ClaveCatalogo[] {
  const m = metodo.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return [];
  const claves = new Set<ClaveCatalogo>();
  for (const { prefijo, claves: cs } of INVALIDACIONES) {
    if (coincidePrefijo(url, prefijo)) for (const c of cs) claves.add(c);
  }
  return CLAVES_CATALOGO.filter((c) => claves.has(c));
}
