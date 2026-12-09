import { estaFresca, pasoEdadMaxima, type ClaveCatalogo, type DatosCatalogo, type Entrada } from "./cache-catalogos";

/**
 * Lo puro del gancho `useCatalogo` (ficha UX 6, §3.3.2): la decisión de edad al montar y el estado que ve la pantalla a partir de lo
 * guardado, del valor de su última lectura y de las lecturas en curso. Sin React, para probarlo sin DOM.
 */

export type Montaje<K extends ClaveCatalogo> = {
  /** `perfilId|rol|clave` (o `-|clave` fuera del proveedor); `null` sin clave. */
  llave: string | null;
  /** La entrada guardada que se vio al montar (o al cambiar de clave o de dueño). */
  inicial: Entrada<K> | undefined;
  /** Esa entrada estaba dentro de su frescura y no vencida. */
  inicialFresca: boolean;
  /** Esa entrada pasaba la edad máxima: no se usa hasta que llegue una lectura nueva, y se pide con `forzar`. */
  ignorar: Entrada<K> | null;
};

/** Se decide una vez por montaje y por clave: el reloj no vuelve a decidir mientras la pantalla está montada. */
export function decidirMontaje<K extends ClaveCatalogo>(llave: string | null, entrada: Entrada<K> | undefined, ahora: number): Montaje<K> {
  if (entrada === undefined) return { llave, inicial: undefined, inicialFresca: false, ignorar: null };
  return { llave, inicial: entrada, inicialFresca: estaFresca(entrada, ahora), ignorar: pasoEdadMaxima(entrada, ahora) ? entrada : null };
}

export type FalloCatalogo = {
  llave: string;
  mensaje: string;
  codigo: string | null;
  visible: boolean;
  /** La lectura terminó en 401 o 403: el efecto `falta` no vuelve a pedir esa llave (QA H3). */
  sinPermiso?: boolean;
};

export type EntradaEstado<K extends ClaveCatalogo> = {
  llave: string | null;
  /** Lo guardado para este dueño y clave (la instantánea). */
  entrada: Entrada<K> | undefined;
  montaje: Montaje<K>;
  /** El valor con que resolvió la última lectura del gancho. */
  resuelto: { llave: string; datos: DatosCatalogo[K] } | null;
  fallo: FalloCatalogo | null;
  /** La llave de la última lectura terminada (bien o mal). */
  terminado: string | null;
  /** Lecturas en curso de esta llave. */
  enCurso: number;
  /** `recargar()` en curso. */
  recargas: number;
};

export type EstadoDerivado<K extends ClaveCatalogo> = {
  datos: DatosCatalogo[K] | null;
  cargando: boolean;
  actualizando: boolean;
  alDia: boolean;
  error: string | null;
  codigo: string | null;
};

export function derivarEstadoCatalogo<K extends ClaveCatalogo>(e: EntradaEstado<K>): EstadoDerivado<K> {
  if (e.llave === null) return { datos: null, cargando: false, actualizando: false, alDia: false, error: null, codigo: null };
  const usable = e.entrada !== undefined && e.entrada !== e.montaje.ignorar ? e.entrada : undefined;
  const local = e.resuelto !== null && e.resuelto.llave === e.llave ? e.resuelto : null;
  const datos = usable?.datos ?? local?.datos ?? null;

  let alDia = false;
  if (datos !== null) {
    // Lo guardado: al día si no está vencido y, si es lo que ya estaba al montar, si entonces estaba fresco (lo que llegó después es de
    // una lectura que terminó con la pantalla montada). Sin nada guardado, el valor local es de una lectura de esta visita.
    if (usable !== undefined) alDia = !usable.vencida && (usable !== e.montaje.inicial || e.montaje.inicialFresca);
    else alDia = true;
  }

  const fallo = e.fallo !== null && e.fallo.llave === e.llave ? e.fallo : null;
  const error = fallo !== null && (datos === null || fallo.visible) ? fallo.mensaje : null;
  return {
    datos,
    cargando: (datos === null && (e.terminado !== e.llave || e.enCurso > 0)) || e.recargas > 0,
    actualizando: datos !== null && e.enCurso > 0,
    alDia,
    error,
    codigo: error !== null ? (fallo?.codigo ?? null) : null,
  };
}

/**
 * ¿Hay que volver a pedir con la pantalla montada? (la entrada desapareció o quedó vencida; solo dentro del proveedor). QA H3: no si la
 * última lectura de esa llave terminó en 401 o 403 (volvería a dar lo mismo: serían dos peticiones por cada rechazo).
 */
export const faltaEntrada = (
  conDueno: boolean,
  conClave: boolean,
  entrada: Pick<Entrada, "vencida"> | undefined,
  rechazada = false,
): boolean => conDueno && conClave && !rechazada && (entrada === undefined || entrada.vencida);
