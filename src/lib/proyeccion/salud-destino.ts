/**
 * 07k §3.2 y §4.1: A DÓNDE LLEVA cada chip de salud de la proyección viva. Una sola verdad, pura y sin dependencias de servidor ni de React:
 *   - el servidor (`armarSalud`, salud.ts) arma con ella el `enlace` de cada chip (lo leen Inicio, M14 «Bloqueos» y cualquier pantalla que no sea
 *     la de Proyección);
 *   - la pantalla de Proyección usa el mismo `destinoChipSalud` para quedarse en la misma página (cambiar de pestaña o abrir «Actualizar con la
 *     venta hasta …» sin navegar).
 * Si cambia un destino, cambia aquí y cambian los dos.
 */

export type GrupoSaludDestino = "sin_decidir" | "meses" | "aprobaciones" | "mesa" | "al_dia";

export type DestinoChip =
  | { tipo: "pestana"; pestana: "aprobacion" | "mensual" | "crecimientos" | "factores" }
  | { tipo: "enlace"; href: string }
  | { tipo: "accion"; accion: "avanzar_corte" | "recalcular" };

export const RUTA_PROYECCION = "/planificacion/proyeccion";
export const RUTA_MESA = "/planificacion/mesa";
/** `?accion=avanzar_corte` abre el modal «Actualizar con la venta hasta …» al entrar (el modal pide confirmar: un enlace nunca escribe solo). */
export const ACCION_URL_AVANZAR_CORTE = "avanzar_corte";

/**
 * El destino de un chip según sus códigos: filas sin decidir → Aprobación; meses que no suman → Mensual (o recalcular si el último cálculo no
 * terminó); crecimientos → Crecimientos; factor del Niño → Factores (método viejo sin crecimientos → recalcular); láminas → la Mesa; al día →
 * avanzar el corte (o recalcular si solo está desactualizada).
 */
export function destinoChipSalud(s: { grupo: GrupoSaludDestino; codigos: readonly string[] }): DestinoChip {
  switch (s.grupo) {
    case "sin_decidir":
      return { tipo: "pestana", pestana: "aprobacion" };
    case "meses":
      return s.codigos.includes("calculo_incompleto") ? { tipo: "accion", accion: "recalcular" } : { tipo: "pestana", pestana: "mensual" };
    case "aprobaciones":
      if (s.codigos.includes("bloqueos_nino")) return { tipo: "pestana", pestana: "factores" };
      if (s.codigos.includes("metodo_viejo") && !s.codigos.some((c) => c.startsWith("crecimientos_"))) return { tipo: "accion", accion: "recalcular" };
      return { tipo: "pestana", pestana: "crecimientos" };
    case "mesa":
      return { tipo: "enlace", href: RUTA_MESA };
    case "al_dia":
      return s.codigos.includes("corte_atrasado") ? { tipo: "accion", accion: "avanzar_corte" } : { tipo: "accion", accion: "recalcular" };
  }
}

/**
 * El mismo destino como URL, para quien llega desde otra pantalla. Recalcular NO va en la URL (un enlace no lanza un cálculo): lleva a la
 * Proyección, donde la cabecera ofrece «Recalcular».
 */
export function enlaceDeDestino(d: DestinoChip): string {
  switch (d.tipo) {
    case "pestana":
      return `${RUTA_PROYECCION}?pestana=${d.pestana}`;
    case "enlace":
      return d.href;
    case "accion":
      return d.accion === "avanzar_corte" ? `${RUTA_PROYECCION}?accion=${ACCION_URL_AVANZAR_CORTE}` : RUTA_PROYECCION;
  }
}

/** `enlace` de un chip (lo que responde la API). */
export const enlaceChipSalud = (s: { grupo: GrupoSaludDestino; codigos: readonly string[] }): string => enlaceDeDestino(destinoChipSalud(s));
