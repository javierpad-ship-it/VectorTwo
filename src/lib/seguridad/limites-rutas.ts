import type { NextResponse } from "next/server";
import { errorConCodigo } from "@/lib/api/respuestas";
import { crearLimitadorFrecuencia, segundosDeEspera, type LimitadorFrecuencia } from "./frecuencia";

/**
 * SEG 1 (D-09, decisión 509): límite de frecuencia por perfil en las rutas costosas (recálculos, IA e importadores) y en el cambio de la
 * propia contraseña. Freno contra un bucle o un abuso de alguien con sesión, no cuota exacta: es por proceso (Railway corre una sola
 * réplica, como las cachés de REND 1).
 *
 * Los limitadores viven en `globalThis[Symbol.for("vector2.limites")]` (hallazgo I3), un `Map<GrupoLimite, LimitadorFrecuencia>` que se
 * crea la primera vez, con el patrón de `src/lib/api/epoca-maestros.ts`: dos copias de este módulo (recarga en caliente o *bundles*
 * distintos de Next para cada ruta) comparten el mismo contador y el tope de un grupo no se multiplica por el número de sus rutas.
 *
 * Se llama justo después del guard y antes de leer el cuerpo o la base:
 *
 *   const { perfil, response } = await requirePlanner();
 *   if (response) return response;
 *   const freno = frenoDeFrecuencia("recalculo", perfil.id);
 *   if (freno) return freno;
 */

export type GrupoLimite = "recalculo" | "calculo_agrupacion" | "importacion" | "ia" | "ia_paso" | "clave_propia";

const MINUTO = 60_000;

/**
 * Topes por perfil y grupo (§3.7). Cada uno es al menos el triple del máximo de llamadas del flujo normal de su pantalla; si un tope estorba
 * un flujo real, se sube aquí sin migración.
 */
export const LIMITES: Readonly<Record<GrupoLimite, { maximo: number; ventanaMs: number }>> = {
  recalculo: { maximo: 12, ventanaMs: 10 * MINUTO },
  calculo_agrupacion: { maximo: 60, ventanaMs: 10 * MINUTO },
  // 120 y no 40 (desvío de la ficha §3.7): el diálogo del catálogo de la Mesa pide una vista previa (`mesa/catalogo/previsualizar`) por
  // cada GML de crecimiento que se marca o desmarca; una sesión normal puede pasar de 30, y el tope tiene que ser al menos el triple.
  importacion: { maximo: 120, ventanaMs: 10 * MINUTO },
  ia: { maximo: 10, ventanaMs: 10 * MINUTO },
  ia_paso: { maximo: 600, ventanaMs: 10 * MINUTO },
  clave_propia: { maximo: 5, ventanaMs: 15 * MINUTO },
};

const CLAVE = Symbol.for("vector2.limites");

/** El mapa compartido de limitadores (uno por grupo), creado la primera vez. */
function limitadores(): Map<GrupoLimite, LimitadorFrecuencia> {
  const g = globalThis as typeof globalThis & { [CLAVE]?: Map<GrupoLimite, LimitadorFrecuencia> };
  g[CLAVE] ??= new Map();
  return g[CLAVE];
}

function limitador(grupo: GrupoLimite): LimitadorFrecuencia {
  const mapa = limitadores();
  let l = mapa.get(grupo);
  if (!l) {
    l = crearLimitadorFrecuencia(LIMITES[grupo]);
    mapa.set(grupo, l);
  }
  return l;
}

/** La frase del `429 demasiadas_solicitudes`, con la espera en segundos. */
export function mensajeDemasiadasSolicitudes(reintentarEnMs: number): string {
  const s = segundosDeEspera(reintentarEnMs);
  return `Hiciste muchas solicitudes de este tipo en poco tiempo. Espera ${s} ${s === 1 ? "segundo" : "segundos"} y vuelve a intentarlo.`;
}

/**
 * `null` = pasa (y la solicitud cuenta); si no, la respuesta `429` lista: `{ error, codigo: "demasiadas_solicitudes" }` con `Retry-After`,
 * y un `console.warn` con el id del perfil y el grupo (sin nombre ni correo).
 */
export function frenoDeFrecuencia(grupo: GrupoLimite, perfilId: string): NextResponse | null {
  const r = limitador(grupo).intentar(perfilId);
  if (r.permitido) return null;
  console.warn("[limites] 429 demasiadas_solicitudes", { perfil_id: perfilId, grupo });
  const respuesta = errorConCodigo(mensajeDemasiadasSolicitudes(r.reintentarEnMs), 429, "demasiadas_solicitudes");
  respuesta.headers.set("Retry-After", String(segundosDeEspera(r.reintentarEnMs)));
  return respuesta;
}

/** Olvida todos los contadores (pruebas). */
export function reiniciarLimites(): void {
  for (const l of limitadores().values()) l.reiniciar();
}
