import type { NextResponse } from "next/server";
import { errorConCodigo } from "@/lib/api/respuestas";
import { textoEspera } from "./espera";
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

export type GrupoLimite = "recalculo" | "calculo_agrupacion" | "calculo_curvas" | "importacion" | "ia" | "ia_paso" | "clave_propia" | "alta_rapida";

const MINUTO = 60_000;

/**
 * Topes por perfil y grupo (§3.7). Cada uno es al menos el triple del máximo de llamadas del flujo normal de su pantalla; si un tope estorba
 * un flujo real, se sube aquí sin migración.
 *
 * DESVÍOS DE LA FICHA §3.7 (que la documentación de SEG 1 tiene que recoger en «Desvíos»):
 *   1. `importacion` en 120 y no en 40 (ver el comentario del grupo).
 *   2. Grupo nuevo `calculo_curvas` (600 / 10 min) solo para `curvas/agrupaciones/[id]/calcular`, que la ficha ponía en `calculo_agrupacion`
 *      (60 / 10 min) junto con `aplicar-curva`. `calculo_agrupacion` se queda solo con `proyeccion/proyecciones/[id]/aplicar-curva`.
 */
export const LIMITES: Readonly<Record<GrupoLimite, { maximo: number; ventanaMs: number }>> = {
  recalculo: { maximo: 12, ventanaMs: 10 * MINUTO },
  // Solo `aplicar-curva` de Proyección («La curva cambió»): ESCRIBE, y cada llamada sale de un clic con confirmación (la línea entera, `gml_id`)
  // o del detalle de una fila (`fila_anio_ids`, un registro). Uso medido: aplicar fila por fila en una línea larga son unas 15 a 20 llamadas en
  // diez minutos; 60 es el triple y sigue siendo un freno para una escritura. No se mezcla con `calculo_curvas`: un rato largo en Curvas no
  // debe dejar sin «Aplicar curva» en Proyección.
  calculo_agrupacion: { maximo: 60, ventanaMs: 10 * MINUTO },
  // Solo `curvas/agrupaciones/[id]/calcular`: una LECTURA con cuerpo (nunca escribe), pero cara (corre el modelo de la agrupación). Desvío de la
  // ficha §3.7 (QA de SEG 1, hallazgo 2), que la ponía en `calculo_agrupacion` con 60 / 10 min. Uso medido en el cliente:
  //   * la vista de trabajo (`curvas-estacionalidad/use-trabajo.ts`) la llama al abrir cada agrupación, al navegar a otra, en cada cambio de
  //     parámetro con 300 ms de espera (un deslizador o un número que se ajusta deja una llamada por pausa: el `abort` del cliente no descuenta,
  //     la petición ya llegó), al cambiar «Calcular hasta», al restablecer y al recalcular tras `datos_cambiados`;
  //   * «Comparar con el sistema» y «Volver a comparar» de la lista (`curvas-tab.tsx`): una llamada por clic y por agrupación.
  //   Un planner afinando parámetros llega a una llamada cada 2 o 3 segundos sostenida: unas 200 en diez minutos (con 60 se frenaba a los
  //   pocos minutos). 600 / 10 min es el triple de ese uso intenso y sigue frenando un bucle o un script (una por segundo como mucho).
  calculo_curvas: { maximo: 600, ventanaMs: 10 * MINUTO },
  // 120 y no 40 (desvío de la ficha §3.7): el diálogo del catálogo de la Mesa pide una vista previa (`mesa/catalogo/previsualizar`) por
  // cada GML de crecimiento que se marca o desmarca; una sesión normal puede pasar de 30, y el tope tiene que ser al menos el triple.
  importacion: { maximo: 120, ventanaMs: 10 * MINUTO },
  ia: { maximo: 10, ventanaMs: 10 * MINUTO },
  ia_paso: { maximo: 600, ventanaMs: 10 * MINUTO },
  clave_propia: { maximo: 5, ventanaMs: 15 * MINUTO },
  // 08n (§3.3, M2): el alta rápida de marcas desde el importador de compras (los cuatro roles). Un archivo con diez marcas nuevas son diez
  // llamadas: 30 por perfil cada 10 minutos es el triple de una sesión cargada.
  alta_rapida: { maximo: 30, ventanaMs: 10 * MINUTO },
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

/**
 * La frase del `429 demasiadas_solicitudes`. La espera va en segundos hasta 90 y, por encima, en minutos redondeados hacia arriba («Espera
 * unos 13 minutos…», `textoEspera`; QA de SEG 1, hallazgo 5). `Retry-After` sigue en segundos exactos.
 */
export function mensajeDemasiadasSolicitudes(reintentarEnMs: number): string {
  return `Hiciste muchas solicitudes de este tipo en poco tiempo. Espera ${textoEspera(segundosDeEspera(reintentarEnMs))} y vuelve a intentarlo.`;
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
