import { CODIGO_PLAZO_AGOTADO, type ErrorAccion } from "./use-proyeccion";
import { CODIGO_SIN_CONEXION } from "@/lib/api-client";
import { porcentajeAvance, textoAvance } from "@/lib/proyeccion/avance";
import type { AvanceCalculo, AvanceProyeccionApi, ProyeccionApi } from "@/lib/proyeccion/tipos-api";

/**
 * Reglas puras de la barra de avance del recálculo (pedido de Javier, 2026-12-12: «le falta una barra que vaya midiendo el avance»). Recalcula
 * desde el celular, se apaga la pantalla y no sabía qué estaba pasando. Aquí: qué muestra la barra, cada cuánto se relee la proyección y qué se
 * hace cuando el `POST /calcular` falla mientras el servidor sigue calculando.
 */

/** Cada cuánto se relee la proyección mientras corre un cálculo propio (la barra se mueve) o uno propio que siguió en el servidor. */
export const SONDEO_CALCULO_PROPIO_MS = 2000;
/** Cada cuánto se relee mientras calcula otra sesión (como antes de la barra). */
export const SONDEO_CALCULO_AJENO_MS = 5000;

/** Lo que pinta la barra: indeterminada («Preparando…») mientras el servidor todavía no informa avance; si no, porcentaje y etapa. */
export type BarraCalculo = { indeterminada: true; texto: string; porcentaje: null } | { indeterminada: false; texto: string; porcentaje: number };

export const TEXTO_PREPARANDO = "Preparando…";

export function barraCalculo(avance: AvanceCalculo | null | undefined): BarraCalculo {
  if (!avance) return { indeterminada: true, texto: TEXTO_PREPARANDO, porcentaje: null };
  const pct = Math.max(0, Math.min(100, Math.round(porcentajeAvance(avance))));
  // La etapa «preparando» ya viene del servidor: se muestra con su porcentaje (0–5 %), pero con los puntos suspensivos de la indeterminada.
  const texto = avance.etapa === "preparando" ? TEXTO_PREPARANDO : textoAvance(avance);
  return { indeterminada: false, texto, porcentaje: pct };
}

/**
 * «hace 25 s», «hace 2 min 5 s», «hace 1 h 3 min» desde `desde` (ISO o milisegundos) hasta `ahora` (ms). El reloj del teléfono puede ir un poco
 * por detrás del servidor: lo negativo cuenta como 0. Sin fecha válida, `null` (no se muestra).
 */
export function textoTranscurrido(desde: string | number | null | undefined, ahora: number): string | null {
  if (desde === null || desde === undefined) return null;
  const inicio = typeof desde === "number" ? desde : Date.parse(desde);
  if (!Number.isFinite(inicio) || !Number.isFinite(ahora)) return null;
  const s = Math.max(0, Math.floor((ahora - inicio) / 1000));
  if (s < 60) return `hace ${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `hace ${min} min ${s % 60} s`;
  return `hace ${Math.floor(min / 60)} h ${min % 60} min`;
}

/**
 * Seguimiento de un recálculo pedido desde ESTA pantalla: de qué proyección, su `calculado_at` antes de pedirlo (si cambia, el cálculo terminó y
 * se guardó) y la fase: `enviando` mientras el `POST` sigue abierto; `en_servidor` cuando el `POST` se cortó (pantalla apagada, red) pero la
 * relectura dijo que el servidor sigue calculando; `sin_confirmar` cuando el `POST` se cortó y la relectura TAMBIÉN falló (el teléfono volvió
 * sin red todavía): el sondeo sigue y decide en cuanto una lectura ligera responda.
 */
export type SeguimientoCalculo = { proyeccionId: string; calculadoAtAntes: string | null; fase: "enviando" | "en_servidor" | "sin_confirmar" };

export type EstadoSeguimiento = "enviando" | "en_servidor" | "sin_confirmar" | "termino_bien" | "termino_sin_guardar";

/**
 * En qué va el recálculo propio según la última lectura de la proyección. `termino_bien` en cuanto `calculado_at` cambió y ya no calcula (aunque el
 * `POST` todavía no haya respondido: con la pantalla apagada puede tardar en enterarse). `termino_sin_guardar` solo después de un corte: el servidor
 * dejó de calcular sin cambiar `calculado_at` (falló o lo soltó el candado). Otra proyección o sin lectura: `null`.
 */
export function estadoSeguimiento(seg: SeguimientoCalculo | null, p: Pick<ProyeccionApi, "id" | "calculando" | "calculado_at"> | null): EstadoSeguimiento | null {
  if (seg === null || p === null || p.id !== seg.proyeccionId) return null;
  if (!p.calculando && p.calculado_at !== null && p.calculado_at !== seg.calculadoAtAntes) return "termino_bien";
  if (seg.fase === "enviando" || seg.fase === "sin_confirmar") return seg.fase;
  return p.calculando ? "en_servidor" : "termino_sin_guardar";
}

/**
 * Cada cuánto releer la proyección (ms), o `null` para no releer. Cálculo propio en curso (el `POST` abierto), propio que siguió en el servidor o
 * propio sin confirmar (el `POST` y la relectura fallaron): cada 2 s, así la barra se mueve. Otra sesión calculando: cada 5 s, como siempre.
 */
export function intervaloSondeo(c: { calculandoLocal: boolean; calculandoServidor: boolean; siguePorServidor: boolean; verificando?: boolean }): number | null {
  if (c.calculandoLocal || c.verificando) return SONDEO_CALCULO_PROPIO_MS;
  if (c.calculandoServidor) return c.siguePorServidor ? SONDEO_CALCULO_PROPIO_MS : SONDEO_CALCULO_AJENO_MS;
  return null;
}

/**
 * ¿La lectura del sondeo muestra que el cálculo terminó? (Entonces se relee también la lista y las líneas, no solo la cabecera.) Con el `POST`
 * propio abierto, las primeras lecturas todavía no ven `calculando` (el servidor aún no puso el candado): solo cuenta si `calculado_at` cambió.
 */
export function terminoSegunSondeo(p: Pick<ProyeccionApi, "id" | "calculando" | "calculado_at"> | null, c: { calculandoLocal: boolean; seguimiento: SeguimientoCalculo | null }): boolean {
  if (p === null || p.calculando) return false;
  if (!c.calculandoLocal) return true;
  return estadoSeguimiento(c.seguimiento, p) === "termino_bien";
}

/**
 * ¿La lectura ligera del sondeo pide UNA recarga completa? Si muestra que el cálculo terminó (`terminoSegunSondeo`) y la proyección MOSTRADA
 * (`mostrada`: la última lectura completa con la ligera anterior montada encima, `conAvance`) todavía no lo refleja: seguía calculando o tiene
 * otro `calculado_at`. Se compara con la mostrada y no con la completa sola: tras un `POST` cortado, la completa es la de antes del cálculo
 * (`calculando: false`, mismo `calculado_at`) y un cálculo que se detuvo sin guardar no se distinguiría de ella. Con el `POST` propio aún
 * abierto tras terminar en el servidor, el sondeo no recarga todo cada 2 s: recarga una vez y las siguientes lecturas ya coinciden.
 */
export function recargarTrasSondeo(
  ligera: Pick<ProyeccionApi, "id" | "calculando" | "calculado_at">,
  mostrada: Pick<ProyeccionApi, "id" | "calculando" | "calculado_at"> | null,
  c: { calculandoLocal: boolean; seguimiento: SeguimientoCalculo | null }
): boolean {
  if (!terminoSegunSondeo(ligera, c)) return false;
  return mostrada === null || mostrada.id !== ligera.id || mostrada.calculando || mostrada.calculado_at !== ligera.calculado_at;
}

/** Lecturas ligeras fallidas seguidas tras las que el sondeo relee la proyección completa (que muestra el error con «Reintentar»). */
export const FALLOS_LIGERA_ANTES_DE_COMPLETA = 3;

/**
 * Tras `fallosSeguidos` lecturas ligeras fallidas, ¿se relee la proyección completa? Solo a la 3.ª, 6.ª, 9.ª…: una falla suelta no lanza la
 * lectura pesada (compite con el cálculo) y, sin red, la pesada no se repite en cada vuelta.
 */
export function releerCompletaTrasFallos(fallosSeguidos: number): boolean {
  return fallosSeguidos >= FALLOS_LIGERA_ANTES_DE_COMPLETA && fallosSeguidos % FALLOS_LIGERA_ANTES_DE_COMPLETA === 0;
}

/**
 * ¿El error del `POST /calcular` puede ser solo del camino y no del cálculo? Sin conexión (pantalla apagada, pestaña suspendida, red caída),
 * plazo agotado o una respuesta sin código de negocio (un 502/504 del proxy, una página de error). Un error con código (`409 calculo_en_curso`,
 * `409 prerrequisitos`, `409 datos_cambiaron`…) es del servidor y se muestra tal cual.
 */
export function errorDeTransporte(e: Pick<ErrorAccion, "codigo">): boolean {
  return e.codigo === null || e.codigo === CODIGO_SIN_CONEXION || e.codigo === CODIGO_PLAZO_AGOTADO;
}

export type DecisionTrasError = "sigue_en_servidor" | "termino_bien" | "sin_confirmar" | "error";

/**
 * Qué hacer cuando el `POST /calcular` falla, después de volver a leer la proyección (`releida`; `null` si la relectura también falló):
 * - error de negocio: `error` (se muestra);
 * - error del camino y la proyección sigue calculando: `sigue_en_servidor` (sin error: barra por el sondeo y la nota «sigue en el servidor»);
 * - error del camino y `calculado_at` cambió (terminó mientras no mirábamos): `termino_bien` (el aviso de éxito, sin error falso);
 * - error del camino y la relectura también falló (el teléfono volvió sin red todavía): `sin_confirmar` (el error se ve, pero el seguimiento
 *   sigue y el sondeo decide en cuanto responda: `confirmarTrasCorte`);
 * - si no: `error`.
 */
export function decidirTrasError(e: Pick<ErrorAccion, "codigo">, releida: Pick<ProyeccionApi, "calculando" | "calculado_at"> | null, calculadoAtAntes: string | null): DecisionTrasError {
  if (!errorDeTransporte(e)) return "error";
  if (releida === null) return "sin_confirmar";
  if (releida.calculando) return "sigue_en_servidor";
  if (releida.calculado_at !== null && releida.calculado_at !== calculadoAtAntes) return "termino_bien";
  return "error";
}

/**
 * Con el seguimiento `sin_confirmar`, la primera lectura ligera que responde decide: sigue calculando (`sigue_en_servidor`: se borra el error y
 * sigue la barra), terminó y guardó (`termino_bien`: se borra el error y sale el éxito) o no calcula ni cambió nada (`no_calculo`: el error del
 * `POST` era cierto y se queda).
 */
export function confirmarTrasCorte(ligera: Pick<ProyeccionApi, "calculando" | "calculado_at">, calculadoAtAntes: string | null): "sigue_en_servidor" | "termino_bien" | "no_calculo" {
  const d = decidirTrasError({ codigo: CODIGO_SIN_CONEXION }, ligera, calculadoAtAntes);
  return d === "sigue_en_servidor" || d === "termino_bien" ? d : "no_calculo";
}

/** Sin cambios en el avance (etapa, hecho, total) durante este tiempo, la barra avisa que el cálculo parece detenido. */
export const AVANCE_DETENIDO_MS = 90_000;

/** Lo que cuenta como «avanzó»: la etapa y su conteo. Sin avance (todavía «Preparando…»), `"sin_avance"`. */
export function claveAvance(a: AvanceCalculo | null | undefined): string {
  return a ? `${a.etapa}:${a.hecho}:${a.total}` : "sin_avance";
}

/**
 * La nota bajo la barra: si el avance no cambió en `AVANCE_DETENIDO_MS` (el cálculo pudo morir en el servidor; el candado tarda hasta 15 min en
 * caducar), el aviso de detenido, que reemplaza a cualquier otra nota; si no, la nota que haya (p. ej. «sigue en el servidor»).
 */
export function notaBarraCalculo(nota: string | null | undefined, ultimoCambio: number | null | undefined, ahora: number): string | null {
  if (ultimoCambio !== null && ultimoCambio !== undefined && Number.isFinite(ultimoCambio) && ahora - ultimoCambio >= AVANCE_DETENIDO_MS) {
    return `El cálculo parece detenido: no avanza ${textoTranscurrido(ultimoCambio, ahora)}. Si no avanza en unos minutos, vuelve a recalcular.`;
  }
  return nota ?? null;
}

/**
 * Lo último que dijo la lectura ligera del avance (`GET …/[id]/avance`) de una proyección. Mientras se calcula, el sondeo lee solo eso (no la
 * proyección completa) y se monta sobre la última lectura completa con `conAvance`.
 */
export type AvanceVivo = { proyeccionId: string; datos: AvanceProyeccionApi };

/**
 * La proyección con los campos del cálculo (`calculando`, `calculando_desde`, `calculado_at`, `avance`) de la lectura ligera, si es de la misma
 * proyección. Sin lectura ligera, o de otra, la proyección tal cual (mismo objeto).
 */
export function conAvance<P extends Pick<ProyeccionApi, "id">>(p: P | null, vivo: AvanceVivo | null): (P & Partial<AvanceProyeccionApi>) | null {
  if (p === null || vivo === null || vivo.proyeccionId !== p.id) return p;
  return { ...p, ...vivo.datos };
}

export const TEXTO_RECALCULADA = "Proyección recalculada. Tus decisiones se conservaron; las que cambiaron de propuesta o de curva quedaron marcadas.";
export const TEXTO_SIGUE_EN_SERVIDOR = "Se perdió la conexión con esta pantalla, pero el cálculo sigue en el servidor. La barra se actualiza sola.";
export const TEXTO_TERMINO_SIN_GUARDAR = "El cálculo se detuvo en el servidor sin guardar el resultado (se perdió la conexión mientras corría). Vuelve a recalcular.";
