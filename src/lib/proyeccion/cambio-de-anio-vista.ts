import type { BajoVendidoApi, CambioDeAnioApi, MotivoNoHeredada, NoHeredadaApi } from "./tipos-viva";
import { mesCorto, nombreMesLargo } from "./viva-vista";

/**
 * 07k E3 (T2'): lo que las pantallas dicen del cambio de año (§4.1 barra «Año nuevo», §4.5 modal «Abrir Y–Y+1», §4.6 Inicio). PURO y sin React:
 * lo usan la Proyección, Inicio y sus pruebas. Ninguna regla vive aquí: si el año se puede abrir lo decide el servidor (`cambio_de_anio` de
 * `GET /api/proyeccion`, o la misma regla con `k_prima` de la viva en Inicio); aquí solo se traduce a texto.
 */

/** `?accion=abrir_anio` abre el modal «Abrir Y–Y+1» al entrar a la Proyección (el modal pide ver la vista previa y confirmar: un enlace no escribe). */
export const ACCION_URL_ABRIR_ANIO = "abrir_anio";

/** `2027` → «2027–2028». */
export const rangoAnios = (anio: number): string => `${anio}–${anio + 1}`;

/** El botón: «Abrir 2027–2028». */
export const etiquetaAbrirAnio = (anioNuevo: number): string => `Abrir ${rangoAnios(anioNuevo)}`;

/** La barra (§4.1): «Ya se publicó enero de 2027: abre la proyección 2027–2028.» */
export const textoBarraAnioNuevo = (anioNuevo: number): string => `Ya se publicó enero de ${anioNuevo}: abre la proyección ${rangoAnios(anioNuevo)}.`;

/** Lo que aclara la barra: mientras no se abra, Compras sigue con la de siempre. */
export const textoBarraAnioNuevoDetalle = (anioNuevo: number): string =>
  `Mientras no la abras, Compras, Huecos y la Mesa siguen leyendo la ${rangoAnios(anioNuevo - 1)}.`;

/** El nombre que tendrá la foto de la viva saliente (lo pone la base, `pasar_viva`: «Cierre 2026–2027», con cuatro caracteres del id si choca). */
export const nombreFotoCierre = (anioSaliente: number): string => `Cierre ${rangoAnios(anioSaliente)}`;

/** La casilla obligatoria antes de abrir (el servidor la exige como `confirmacion: true`). */
export const textoCasillaCambioDeAnio = (anioNuevo: number): string => `Entiendo que Compras pasará a la proyección nueva (${rangoAnios(anioNuevo)}).`;

/**
 * ¿Se muestra la barra? Solo con el año disponible y su año nuevo. En Inicio no hay `GET /api/proyeccion` (es pesado): se arma con la misma regla
 * del servidor (`disponibilidadCambioDeAnio(viva, viva.k_prima)`), que es pura.
 */
export function anioNuevoDisponible(c: Pick<CambioDeAnioApi, "disponible" | "anio_nuevo"> | null | undefined): number | null {
  return c && c.disponible && c.anio_nuevo !== null ? c.anio_nuevo : null;
}

/** Cada motivo de `registrar_herencia_anio` en palabras (en el orden en que la base los decide). */
export const ETIQUETA_MOTIVO_NO_HEREDADA: Record<MotivoNoHeredada, string> = {
  sin_fila: "La fila ya no está en la proyección nueva",
  fila_inactiva: "La fila quedó inactiva en la proyección nueva",
  sin_registro: "La proyección nueva no tiene esa cifra",
  registro_inactivo: "La cifra quedó inactiva en la proyección nueva",
  sin_decidir: "Quedó sin decidir en la proyección nueva",
  escalada: "Ahora sale escalada (tienda nueva) y no se decide a mano",
  decidido_distinto: "Quedó con otra cifra en la proyección nueva",
};

const ORDEN_MOTIVOS: readonly MotivoNoHeredada[] = ["sin_fila", "fila_inactiva", "sin_registro", "registro_inactivo", "sin_decidir", "escalada", "decidido_distinto"];

export type GrupoNoHeredadas = { motivo: MotivoNoHeredada; etiqueta: string; items: NoHeredadaApi[] };

/** Las no heredadas agrupadas por motivo, en el orden de la base y, dentro de cada grupo, por nombre. Sin grupos vacíos. */
export function agruparNoHeredadas(xs: readonly NoHeredadaApi[]): GrupoNoHeredadas[] {
  const grupos: GrupoNoHeredadas[] = [];
  for (const motivo of ORDEN_MOTIVOS) {
    const items = xs.filter((x) => x.motivo === motivo).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    if (items.length > 0) grupos.push({ motivo, etiqueta: ETIQUETA_MOTIVO_NO_HEREDADA[motivo], items });
  }
  return grupos;
}

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-PE")} ${n === 1 ? uno : varios}`;

/** «Se heredan 120 decisiones de 2027.» (o ninguna). */
export function textoHeredadas(n: number, anioNuevo: number): string {
  if (n === 0) return `No hay decisiones de ${anioNuevo} que heredar: la proyección nueva parte de las propuestas.`;
  return `Se ${n === 1 ? "hereda" : "heredan"} ${plural(n, "decisión", "decisiones")} de ${anioNuevo}, con la misma cifra.`;
}

/** «3 decisiones no se heredan:» (o `null` si todas se heredaron). */
export function textoNoHeredadas(n: number): string | null {
  if (n === 0) return null;
  return `${plural(n, "decisión no se hereda", "decisiones no se heredan")} igual: revísalas después de abrir.`;
}

/** El aviso de bajo lo vendido (no bloquea). */
export function textoBajoVendido(xs: readonly Pick<BajoVendidoApi, "nombre">[], k: string): string | null {
  if (xs.length === 0) return null;
  return `${plural(xs.length, "decisión heredada queda", "decisiones heredadas quedan")} por debajo de lo ya vendido hasta ${mesCorto(k)}. Se heredan igual; conviene revisarlas.`;
}

/** «Se calcula con la venta hasta ene-27 (enero ya es real).» */
export function textoCalculoConVenta(k: string): string {
  return `La proyección nueva se calcula con la venta hasta ${mesCorto(k)} (${nombreMesLargo(k)} ya es real).`;
}

/** Lo que pasa con la saliente y con Compras mientras tanto. */
export function textoSaliente(anioSaliente: number): string {
  return `Al abrir, la proyección viva de hoy pasa a foto de solo lectura «${nombreFotoCierre(anioSaliente)}» (queda en Fotos). Hasta que confirmes, Compras sigue con la ${rangoAnios(anioSaliente)}.`;
}

/** Tras un fallo al abrir: nada cambió para Compras (§4.5). */
export const textoFalloAbrir = (anioSaliente: number): string => `Compras sigue con la ${rangoAnios(anioSaliente)}.`;

/** El aviso de éxito del panel (con el nombre real de la foto de cierre que devolvió el servidor). */
export function textoExitoCambioDeAnio(r: { anioNuevo: number; fotoCierre: string; repetida: boolean }): string {
  if (r.repetida) return `La proyección ${rangoAnios(r.anioNuevo)} ya estaba abierta: no cambió nada. La anterior está en Fotos como «${r.fotoCierre}».`;
  return `Listo: la proyección ${rangoAnios(r.anioNuevo)} es la viva y Compras ya la lee. La anterior quedó en Fotos como «${r.fotoCierre}».`;
}

/** Códigos con «Reintentar» (alguien cambió algo durante el cálculo: repetir hereda también ese cambio). */
export const esReintentableCambioDeAnio = (codigo: string | null): boolean => codigo === "viva_cambio" || codigo === "datos_cambiaron" || codigo === "operacion_cruzada";

/** Códigos tras los que conviene volver a leer la pantalla (el año ya no está disponible, otra persona lo está abriendo o no hay viva). */
export const pideRecargarCambioDeAnio = (codigo: string | null): boolean => codigo === "anio_no_disponible" || codigo === "en_preparacion" || codigo === "sin_viva";

/** El texto del pie mientras calcula (no se puede cerrar ni cancelar). */
export function textoCalculandoCambioDeAnio(paso: "simular" | "abrir", segundos: number): string {
  const que = paso === "simular" ? "Preparando la vista previa de la proyección nueva…" : "Abriendo el año nuevo…";
  const s = Math.max(0, Math.floor(segundos));
  return `${que} Lleva ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}. Suele tardar más de un minuto; no cierres la ventana.`;
}

/**
 * QA de E3: qué abre `?proyeccion=<id>`. Sin viva (antes del paso), cualquiera de la lista, como siempre. Con viva, solo la viva o una del archivo
 * anterior (cerrada o archivada): la del año nuevo en preparación (en trabajo y sin `es_viva`) NO se abre por URL y la pantalla vuelve a la viva.
 * Es de solo lectura (las rutas de escritura la rechazan con `409 en_preparacion`) y lo que hay que ver de ella está en la vista previa del modal
 * «Abrir …»; así la pantalla nunca ofrece decidir ni recalcular sobre ella. `null` = la URL no elige (se abre la de siempre).
 */
export function proyeccionDeUrl(
  idUrl: string | null,
  lista: readonly { id: string; estado: string; es_viva?: boolean | null }[],
  viva: { id: string } | null
): string | null {
  if (idUrl === null) return null;
  const p = lista.find((x) => x.id === idUrl);
  if (!p) return null;
  if (viva === null || p.id === viva.id) return p.id;
  return p.estado === "en_trabajo" ? null : p.id;
}
