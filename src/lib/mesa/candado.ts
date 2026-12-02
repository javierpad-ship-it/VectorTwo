import { errorConCodigo } from "@/lib/api/respuestas";
import { falla, type Salida } from "@/lib/proyeccion/servicio-base";
import { MENSAJES } from "./avisos";

/**
 * Candado de la mesa por año y por proceso (ficha E1c, §3 y R-C8; vale con una sola instancia, decisión 197). Lo comparten «Recalcular Claudio»,
 * el catálogo y su deshacer, el importador, `moverGml` («Darle lámina propia»), el auto-agregado de E1b (que se SALTA si está tomado) y aprobar o
 * guardar ajustes de una «Otras». No se puede saltar desde el cuerpo de ninguna petición: solo lo toma el servidor.
 */

export const MENSAJE_CALCULO_EN_CURSO = MENSAJES.calculo_en_curso;

const enCurso = new Set<number>();

/** ¿Hay un proceso de la mesa en marcha para ese año? */
export const candadoTomado = (anio: number): boolean => enCurso.has(anio);

/** `409 calculo_en_curso`. */
export const ocupado = (): Salida<never> => falla(errorConCodigo(MENSAJE_CALCULO_EN_CURSO, 409, "calculo_en_curso"));

/** Corre `fn` con el candado del año; si está tomado responde `409 calculo_en_curso` sin correrla. */
export async function conCandadoMesa<T>(anio: number, fn: () => Promise<Salida<T>>): Promise<Salida<T>> {
  if (enCurso.has(anio)) return ocupado();
  enCurso.add(anio);
  try {
    return await fn();
  } finally {
    enCurso.delete(anio);
  }
}

/** Como `conCandadoMesa`, pero si está tomado devuelve `null` sin error (el auto-agregado de E1b se salta y lo hará en la siguiente lectura). */
export async function siCandadoLibre<T>(anio: number, fn: () => Promise<T>): Promise<T | null> {
  if (enCurso.has(anio)) return null;
  enCurso.add(anio);
  try {
    return await fn();
  } finally {
    enCurso.delete(anio);
  }
}

/** Solo pruebas y `vaciarCachesMesa`. */
export function liberarCandados(): void {
  enCurso.clear();
}
