import { fechaCorta } from "@/components/direccion/formato";
import { UMBRAL_LAMINA_PROPIA } from "@/lib/mesa/esquemas";
import type {
  DesgloseGmlApi,
  LaminaDetalleApi,
  LaminaPropiaPosibleApi,
  LaminaResumenApi,
  OpcionesMesaApi,
  ResultadoCatalogoApi,
  ResultadoDeshacerApi,
  VistaPreviaCatalogoApi,
  VistaPreviaDeshacerApi,
} from "@/lib/mesa/tipos-api";
import { esAprobada, mesCorto, normalizarBusqueda, u } from "./vista";

/**
 * Lógica pura de E1c en la mesa (ficha «Láminas desde Vector2», §4.1, §4.3 y §4.4): catálogo desde Vector2 y su deshacer, «contiene: …» e
 * «incompleta» en la lista, desglose por GML de una «Otras» y «Darle lámina propia». Sin React: se prueba con vitest.
 */

export { UMBRAL_LAMINA_PROPIA };

export const URL_CATALOGO = "/api/mesa/catalogo";
export const URL_CATALOGO_PREVIA = "/api/mesa/catalogo/previsualizar";
export const URL_CATALOGO_DESHACER = "/api/mesa/catalogo/deshacer";

export const TEXTO_RECALCULA_PRIMERO = "Recalcula el motor primero";
export const TEXTO_UMBRAL_INVALIDO = "Escribe un número entero de 100 en adelante.";
export const TEXTO_CATALOGO_REPETIDO = "No había láminas nuevas que crear.";
export const TEXTO_INCOMPLETA = "incompleta: repite la acción";

// ─── Catálogo (§4.1) ───

/**
 * Por qué los botones del catálogo están deshabilitados (o `null` si se pueden usar). Solo el admin los ve (`puede_cambiar_parametros`); sin
 * corrida vigente o en un año de solo lectura, se deshabilitan con «Recalcula el motor primero».
 */
export function bloqueoCatalogo(o: Pick<OpcionesMesaApi, "corrida_vigente" | "solo_lectura" | "mes_nuevo">): string | null {
  if (o.solo_lectura) return "El año es de solo lectura.";
  if (o.corrida_vigente === null || o.mes_nuevo) return TEXTO_RECALCULA_PRIMERO;
  return null;
}

/**
 * El umbral tecleado no es el de la vista previa (llega con retraso o el texto no es válido): «Crear láminas» queda deshabilitado y se dice por qué.
 * `null` si coinciden.
 */
export function umbralSinVistaPrevia(vista: Pick<VistaPreviaCatalogoApi, "umbral"> | null, tecleado: number | null): string | null {
  if (vista === null) return null;
  if (tecleado === null) return "Escribe un umbral válido para crear las láminas.";
  if (vista.umbral === tecleado) return null;
  return `La vista previa es de ${u(vista.umbral)} u: espera la de ${u(tecleado)} u antes de crear.`;
}

/** El campo del umbral: entero de 100 a 100 000 (el servidor lo valida igual). */
export function leerUmbral(texto: string): { valor: number | null; error: string | null } {
  const t = texto.trim().replace(/[.,\s]/g, "");
  if (!/^\d+$/.test(t)) return { valor: null, error: TEXTO_UMBRAL_INVALIDO };
  const n = Number(t);
  if (n < 100) return { valor: null, error: TEXTO_UMBRAL_INVALIDO };
  if (n > 100_000) return { valor: null, error: "El umbral máximo es 100 000 u." };
  return { valor: n, error: null };
}

export const cuerpoPreviaCatalogo = (anio: number, umbral: number, excluir: readonly string[]) => ({ anio, umbral, excluir_crecimiento: [...excluir].sort() });
export const cuerpoCrearCatalogo = (anio: number, umbral: number, excluir: readonly string[], huella: string) => ({
  ...cuerpoPreviaCatalogo(anio, umbral, excluir),
  huella_previa: huella,
  confirmo: true as const,
});

/** Grupo de pantalla de un id de lámina, para agrupar las tablas: `h-…` Hombre, `m-…` Mujer, `i-ninas-…` / `ninas-otras` Infantil · Niñas. */
export function grupoDeId(id: string): string {
  if (id.startsWith("h-")) return "Hombre";
  if (id.startsWith("m-")) return "Mujer";
  const sub = id.startsWith("i-") ? id.split("-")[1] : id.endsWith("-otras") ? id.slice(0, -"-otras".length) : null;
  if (sub) return `Infantil · ${sub.charAt(0).toLocaleUpperCase("es") + sub.slice(1)}`;
  return "Otros";
}

/** Agrupa filas por una clave conservando el orden de llegada de los grupos y de las filas. */
export function agrupar<T>(filas: readonly T[], clave: (f: T) => string): { grupo: string; filas: T[] }[] {
  const m = new Map<string, T[]>();
  for (const f of filas) {
    const k = clave(f);
    const l = m.get(k);
    if (l) l.push(f);
    else m.set(k, [f]);
  }
  return [...m.entries()].map(([grupo, f]) => ({ grupo, filas: f }));
}

export const ETIQUETA_GRUPO_PANTALLA: Record<string, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** Filas de la tabla de conteos por grupo (§4.1 punto 2). */
export function filasConteoCatalogo(v: Pick<VistaPreviaCatalogoApi, "grupos">) {
  return Object.entries(v.grupos).map(([grupo, c]) => ({ grupo, etiqueta: ETIQUETA_GRUPO_PANTALLA[grupo] ?? grupo, ...c }));
}

/** «*n* láminas por crecimiento (*m* desmarcadas)» (§4.1 punto 4). */
export function resumenCrecimiento(v: Pick<VistaPreviaCatalogoApi, "crecimiento">): string {
  const marcadas = v.crecimiento.filter((c) => c.marcado).length;
  const desmarcadas = v.crecimiento.length - marcadas;
  return `${marcadas === 1 ? "1 lámina" : `${marcadas} láminas`} por crecimiento (${desmarcadas === 1 ? "1 desmarcada" : `${desmarcadas} desmarcadas`})`;
}

/** ¿Hay algo que crear o mover? (si no, «Crear láminas» queda deshabilitado y se dice «No había láminas nuevas que crear»). */
export const catalogoSinCambios = (v: Pick<VistaPreviaCatalogoApi, "repetida" | "propias" | "a_otras" | "otras_vacias">): boolean =>
  v.repetida || (v.propias.length === 0 && v.a_otras.length === 0 && v.otras_vacias.length === 0);

export function textoResultadoCatalogo(r: ResultadoCatalogoApi, anio: number): string {
  if (r.repetida) return TEXTO_CATALOGO_REPETIDO;
  const partes = [
    `Se crearon ${r.laminas_creadas === 1 ? "1 lámina" : `${r.laminas_creadas} láminas`} (${r.por_crecimiento} por crecimiento en ${anio})`,
    `se promovieron ${r.promovidos} GML de Otras`,
    `${r.a_otras} GML fueron a Otras`,
  ];
  let t = `${partes.join(", ")}.`;
  if (r.otras_desactivadas > 0) t += ` ${r.otras_desactivadas === 1 ? "1 «Otras» quedó vacía y se desactivó" : `${r.otras_desactivadas} «Otras» quedaron vacías y se desactivaron`}.`;
  if (r.bloqueados > 0) t += ` ${r.bloqueados} GML no se movieron (su «Otras» tiene decisiones en ${anio}).`;
  return t;
}

export const ETIQUETA_BLOQUEO: Record<VistaPreviaCatalogoApi["bloqueados"][number]["motivo"], string> = {
  otras_con_versiones: "usa «Darle lámina propia» desde la Otras (pedirá confirmar sus ajustes)",
  otras_aprobada: "su «Otras» está aprobada: retira primero su aprobación",
};

export const textoOtrasGrande = (g: { id: string; gml: number }): string =>
  `${g.id} tendría ${g.gml} GML: no se podrá aprobar hasta bajar de 200 (da lámina propia a algunos o baja el umbral).`;

export const textoFueraDeMesa = (f: VistaPreviaCatalogoApi["fuera_de_mesa"]): string | null =>
  f.gml === 0 ? null : `${f.gml === 1 ? "1 GML" : `${f.gml} GML`} de OTROS con venta (${u(f.venta_anterior)} u) quedan fuera de la mesa: se proyectan en Proyección de unidades.`;

// ─── Deshacer catálogo (§4.1, R-C13) ───

export const ETIQUETA_NO_DESHACIBLE: Record<VistaPreviaDeshacerApi["no_deshacibles"][number]["motivo"], string> = {
  con_versiones: "ya tiene decisiones",
  otras_aprobada: "la «Otras» a la que volvería está aprobada",
  no_es_del_catalogo: "no la creó el catálogo",
};

/**
 * Cuerpo de «Deshacer». La huella del servidor depende de las láminas pedidas: con todas marcadas vale la de la vista previa; con una parte, la
 * pantalla vuelve a simular con esas (`simular: true`) y usa la huella de esa simulación.
 */
export const cuerpoDeshacer = (anio: number, ids: readonly string[] | null, simular: boolean, huella: string | null) => ({
  anio,
  simular,
  ...(ids === null ? {} : { lamina_ids: [...ids] }),
  ...(huella === null ? {} : { huella_previa: huella }),
});

/** ¿La simulación de la selección trae exactamente las láminas marcadas? Si no, algo cambió y hay que volver a revisar. */
export function mismaSeleccion(v: Pick<VistaPreviaDeshacerApi, "deshacibles">, ids: readonly string[]): boolean {
  const a = new Set(v.deshacibles.map((d) => d.id));
  return a.size === ids.length && ids.every((i) => a.has(i));
}

export const textoResultadoDeshacer = (r: ResultadoDeshacerApi): string =>
  r.repetida || r.deshechas === 0 ? "No había láminas del catálogo que deshacer." : `Se deshicieron ${r.deshechas === 1 ? "1 lámina" : `${r.deshechas} láminas`}; sus GML volvieron a Otras.`;

// ─── Lista (§4.3, §4.4 punto 1) ───

export const esIncompleta = (l: Pick<LaminaResumenApi, "incompleta" | "gml_nombres">): boolean => l.incompleta ?? l.gml_nombres.length === 0;

/** Si a un GML de esta lámina se le puede dar lámina propia (la regla de la API, para cuando el servidor no la manda). */
export function laminaPropiaPosible(l: { es_otras: boolean; estado: LaminaResumenApi["estado"]; aprobada?: boolean }, soloLectura: boolean, gmlActivo = true): LaminaPropiaPosibleApi {
  const motivo: LaminaPropiaPosibleApi["motivo"] = !l.es_otras ? "no_es_otras" : soloLectura ? "solo_lectura" : !gmlActivo ? "gml_inactivo" : (l.aprobada ?? esAprobada(l.estado)) ? "otras_aprobada" : null;
  return { puede: motivo === null, id_propuesto: "", titulo: "", mundo: "", motivo };
}

export type GmlCoincidente = { gml_id: string; nombre: string; lamina_propia: LaminaPropiaPosibleApi };

/**
 * GML de una «Otras» que casan con la búsqueda (§4.4 punto 1): los de `gml_coincidentes` si la API los manda; si no, los de `gml_nombres` (con su
 * id de `gml_ids`) que contienen el texto, sin tildes ni mayúsculas. Solo en «Otras»: una lámina propia que casa por su GML se abre normal.
 */
export function gmlCoincidentes(l: Pick<LaminaResumenApi, "es_otras" | "estado" | "gml_nombres" | "gml_ids" | "gml_coincidentes">, q: string, soloLectura: boolean): GmlCoincidente[] {
  if (!l.es_otras) return [];
  const aguja = normalizarBusqueda(q);
  if (aguja === "") return [];
  if (l.gml_coincidentes) return l.gml_coincidentes;
  const ids = l.gml_ids;
  if (!ids || ids.length !== l.gml_nombres.length) return [];
  const posible = laminaPropiaPosible(l, soloLectura);
  return l.gml_nombres.flatMap((n, i) => (normalizarBusqueda(n).includes(aguja) ? [{ gml_id: ids[i], nombre: n, lamina_propia: posible }] : []));
}

/** Cuántos GML de «contiene: …» se nombran antes del «+n». */
export const MAX_CONTIENE = 3;

export const textoMasContiene = (total: number): string | null => (total > MAX_CONTIENE ? `+${total - MAX_CONTIENE}` : null);

/** El texto de por qué no se puede dar lámina propia (botón deshabilitado), o `null` si se puede. */
export function textoMotivoLaminaPropia(m: LaminaPropiaPosibleApi, otras: string): string | null {
  switch (m.motivo) {
    case null:
      return null;
    case "otras_aprobada":
      return `Retira primero la aprobación de ${otras}: si no, se escribirían dos veces las unidades de este GML.`;
    case "no_es_otras":
      return "Solo se le da lámina propia a un GML de una «Otras líneas menores».";
    case "gml_inactivo":
      return "Este GML está inactivo o es un mal clasificado.";
    case "solo_lectura":
      return "El año es de solo lectura.";
  }
}

// ─── Desglose por GML (§4.4 punto 2, R-P8) ───

/** Una fila del desglose: la del servidor (`desglose_gml`, R-P8). */
export type FilaDesglose = DesgloseGmlApi;

/** ¿La lámina muestra el desglose? Una «Otras» siempre (también con un solo GML, para darle lámina propia); una propia, solo con varios GML. */
export const muestraDesglose = (d: Pick<LaminaDetalleApi, "es_otras" | "gml">): boolean => d.gml.length > 0 && (d.es_otras || d.gml.length > 1);

/**
 * Filas del desglose: las de `desglose_gml`, que el servidor manda siempre en una «Otras» y en una propia de varios GML (venta de la misma fuente que
 * el catálogo, Claudio, Vector2, parte y unidades). Sin desglose, ninguna fila (E1c retiró el desglose reducido que armaba la pantalla).
 */
export const filasDesglose = (d: Pick<LaminaDetalleApi, "desglose_gml">): FilaDesglose[] => (d.desglose_gml ?? []).map((g) => ({ ...g }));

export type ClaveOrdenDesglose = "nombre" | "venta_anterior" | "venta_anio" | "claudio" | "vector2" | "parte" | "unidades";
export type OrdenDesglose = { clave: ClaveOrdenDesglose; dir: "asc" | "desc" };
/** Por defecto, de mayor a menor venta de `Y−1` (R55). */
export const ORDEN_DESGLOSE_DEFECTO: OrdenDesglose = { clave: "venta_anterior", dir: "desc" };

function valorOrden(f: FilaDesglose, c: ClaveOrdenDesglose): number | string | null {
  switch (c) {
    case "nombre":
      return f.nombre;
    case "venta_anterior":
      return f.venta[0];
    case "venta_anio":
      return f.venta[1];
    case "claudio":
      return f.claudio_siguiente;
    case "vector2":
      return f.vector2_siguiente;
    case "parte":
      return f.parte;
    case "unidades":
      return f.unidades_siguiente;
  }
}

/** Ordena (los «—» al final en los dos sentidos; empate por nombre). */
export function ordenarDesglose(filas: readonly FilaDesglose[], o: OrdenDesglose): FilaDesglose[] {
  const s = o.dir === "asc" ? 1 : -1;
  return [...filas].sort((a, b) => {
    const va = valorOrden(a, o.clave);
    const vb = valorOrden(b, o.clave);
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    if (va !== null && vb !== null && va !== vb) return typeof va === "string" ? s * va.localeCompare(String(vb), "es") : s * ((va as number) - (vb as number));
    return a.nombre.localeCompare(b.nombre, "es");
  });
}

export const cambiarOrdenDesglose = (o: OrdenDesglose, clave: string): OrdenDesglose =>
  o.clave === clave ? { clave: o.clave, dir: o.dir === "asc" ? "desc" : "asc" } : { clave: clave as ClaveOrdenDesglose, dir: clave === "nombre" ? "asc" : "desc" };

/** Filtro de texto (mundo o línea, sin tildes) y «Solo los que venden ≥ 500 u» (en `Y−1` o en `Y` ene–`k'`, como el catálogo). Los resaltados siempre quedan. */
export function filtrarDesglose(filas: readonly FilaDesglose[], texto: string, soloUmbral: boolean, resaltados: ReadonlySet<string> = new Set()): FilaDesglose[] {
  const aguja = normalizarBusqueda(texto);
  return filas.filter((f) => {
    if (resaltados.has(f.gml_id)) return true;
    if (aguja !== "" && !normalizarBusqueda(f.nombre).includes(aguja)) return false;
    if (soloUmbral && !((f.venta[0] ?? 0) >= UMBRAL_LAMINA_PROPIA || (f.venta[1] ?? 0) >= UMBRAL_LAMINA_PROPIA)) return false;
    return true;
  });
}

const sumaONula = (xs: (number | null)[]): number | null => (xs.every((x) => x === null) ? null : xs.reduce<number>((s, x) => s + (x ?? 0), 0));

/** Fila Total del desglose (las `Y+1` u suman el total de la lámina). */
export function totalDesglose(filas: readonly FilaDesglose[]) {
  return {
    venta: [sumaONula(filas.map((f) => f.venta[0])), sumaONula(filas.map((f) => f.venta[1]))] as [number | null, number | null],
    claudio_siguiente: sumaONula(filas.map((f) => f.claudio_siguiente)),
    vector2_siguiente: sumaONula(filas.map((f) => f.vector2_siguiente)),
    parte: sumaONula(filas.map((f) => f.parte)),
    unidades_siguiente: sumaONula(filas.map((f) => f.unidades_siguiente)),
  };
}

/** Rótulo de la parte: «Parte según lo aprobado el *fecha*» o «Parte según Claudio con los ajustes de hoy» (sin desglose completo, nada). */
export function textoParteDesglose(d: Pick<LaminaDetalleApi, "aprobacion_vigente" | "desglose_gml">): string | null {
  const primera = d.desglose_gml?.[0];
  if (!primera) return null;
  if (primera.parte_origen === "foto" && d.aprobacion_vigente) return `Parte según lo aprobado el ${fechaCorta(d.aprobacion_vigente.fecha_origen ?? d.aprobacion_vigente.at)}.`;
  return "Parte según el motor por tienda con los ajustes de hoy.";
}

export const textoVentaAnio = (anio: number, kPrima: string | null): string => `${anio} ene–${kPrima ? mesCorto(kPrima).split("-")[0] : "corte"}`;

// ─── «Darle lámina propia» (§4.4 punto 3) ───

export const cuerpoLaminaPropia = (d: Pick<LaminaDetalleApi, "anio" | "version">, gmlId: string, confirmoAjustes: boolean) => ({
  anio: d.anio,
  gml_id: gmlId,
  version_vista: d.version,
  confirmo_ajustes: confirmoAjustes,
});

/** ¿La «Otras» tiene versiones (ajustes guardados) en el año? Entonces el diálogo lo dice y manda `confirmo_ajustes: true`. */
export const otrasConAjustes = (d: Pick<LaminaDetalleApi, "version">): boolean => d.version > 0;

/**
 * El primer párrafo del diálogo «Darle lámina propia» en partes (§4.4 punto 3): «Se crea la lámina **{id}** («{Título}», {mundo}) con este GML y se
 * quita de {Otras}. La nueva lámina queda **pendiente**: decide su objetivo en la mesa». Título y mundo vienen del servidor (`lamina_propia`); si no
 * llegan, se nombra el GML.
 */
export function partesDialogoLaminaPropia(d: Pick<LaminaDetalleApi, "titulo">, fila: Pick<FilaDesglose, "nombre" | "lamina_propia">): { id: string | null; detalle: string; otras: string } {
  const lp = fila.lamina_propia;
  const titulo = lp.titulo?.trim() ? lp.titulo.trim() : fila.nombre;
  const mundo = lp.mundo?.trim() ? lp.mundo.trim() : null;
  return { id: lp.id_propuesto || null, detalle: mundo ? `(«${titulo}», ${mundo})` : `(«${titulo}»)`, otras: d.titulo };
}

/** Los párrafos del diálogo de confirmación, en texto plano (el primero va con negritas en pantalla: `partesDialogoLaminaPropia`). */
export function textosDialogoLaminaPropia(d: Pick<LaminaDetalleApi, "titulo" | "version" | "decision">, fila: Pick<FilaDesglose, "nombre" | "lamina_propia">): string[] {
  const p = partesDialogoLaminaPropia(d, fila);
  const destino = p.id ? `la lámina ${p.id} ${p.detalle}` : `una lámina propia ${p.detalle}`;
  const t = [`Se crea ${destino} con este GML y se quita de ${p.otras}. La nueva lámina queda pendiente: decide su objetivo en la mesa.`];
  if (otrasConAjustes(d)) {
    const el = d.decision ? ` el ${fechaCorta(d.decision.fecha_origen ?? d.decision.at)}` : "";
    t.push(`${d.titulo} tiene ajustes por tienda guardados${el}: son cifras absolutas y, sin ${fila.nombre}, quedarán repartidas entre los GML que siguen. Revísalos antes de aprobarla.`);
  }
  return t;
}

// ─── Aprobar con la composición cambiada (R-P4) ───

/** La lámina tiene el aviso `ajustes_otra_composicion`: aprobar pide confirmar y manda `confirmo_composicion: true`. */
export const pideConfirmarComposicion = (d: Pick<LaminaDetalleApi, "avisos">): boolean => d.avisos.some((a) => a.codigo === "ajustes_otra_composicion");

export const TEXTO_CONFIRMAR_COMPOSICION =
  "Los ajustes por tienda de esta lámina se guardaron con otros GML (alguno salió con «Darle lámina propia»). Confirma que los revisaste antes de aprobarla.";
