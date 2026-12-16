// Lógica de vista de la pantalla de M7 (proyección anual). Pura, sin React: la prueban vitest con datos sintéticos.
// Aquí viven los textos, el estado en la URL, la lectura de lo que escribe el planner, la geometría del gráfico de
// barras, la jerarquía de la matriz y las celdas de la vista mensual. Nada de esto calcula cifras de negocio: las
// cifras vienen del servidor (la lógica de `src/lib/proyeccion/`).

import { formatearDecimal, formatearNumero, plural } from "@/lib/formato";
import { esEnlaceInterno } from "@/lib/seguridad/enlaces";
import { colorAnio, escalaBonita, MESES_CORTOS } from "@/lib/reportes/histograma";
import type { SerieGrafico } from "@/lib/curvas/grafico";
import {
  CODIGOS_CIERRE_BLOQUEADO_NINO,
  DISPONIBILIDAD_MINIMA,
  RAMPA_MAX,
  RATIO_MAX,
  RATIO_MIN,
  SOLO_MATRIZ,
  VERSION_METODO,
  type AnioFilaApi,
  type AvisoFila,
  type BloquesAnioApi,
  type BloquesApi,
  type ClaseAnioFila,
  type ColaLargaApi,
  type CrecimientosSinAprobarApi,
  type EstadoLinea,
  type FilaApi,
  type FilaDetalleApi,
  type FilaMensualApi,
  type FilaTiendaLineaApi,
  type MarcasDeFilaApi,
  type NodoMatrizApi,
  type OrigenMes,
  type ProyeccionApi,
  type ReaprobarCierreApi,
  type RespuestaLineasApi,
  type RespuestaDecidirFilaApi,
  type SoloMatriz,
  type Subbloque,
  type TiendaBloqueApi,
  type TiendaLineaApi,
  type TiendaProyeccionApi,
  type VeredictoColaLarga,
} from "@/lib/proyeccion/tipos-api";
import type {
  CambioApi,
  DeshacerCuerpo,
  EstadoDecisionApi,
  EventoApi,
  FilaEnFotoApi,
  FotoReferenciaApi,
  GrupoEventoApi,
  HistorialFilaApi,
  MotivoNoRestaurable,
  NoRestaurableApi,
  ResumenDeshacerApi,
  SimulacionDeshacerApi,
  UnidadDeshacerApi,
} from "@/lib/proyeccion/tipos-viva";
import { diaMesCorto as diaMesCortoLima } from "@/lib/proyeccion/comparar-excel";
import { comoDecidido, conSigno, ETIQUETA_GRUPO_EVENTO, mesCorto, momentoCorto } from "@/lib/proyeccion/viva-vista";

// ─── Pestañas y estado en la URL ───

export type Pestana = "factores" | "tiendas" | "crecimientos" | "ia" | "linea" | "aprobacion" | "matriz" | "mensual";

/** En el orden de trabajo de la ficha: primero los factores, después las tiendas (alimentan la base de cada línea). */
export const PESTANAS: readonly { id: Pestana; etiqueta: string }[] = [
  { id: "factores", etiqueta: "Factores del Niño" },
  { id: "tiendas", etiqueta: "Tiendas nuevas y cierres" },
  // 0.10.8 (07c): los crecimientos por género × mundo van entre las tiendas (mueven la base B) y las líneas (que ellos alimentan).
  { id: "crecimientos", etiqueta: "Crecimientos" },
  // 0.15.0 (07e): la propuesta de la IA por género × mundo va entre los crecimientos (la meta) y las líneas (donde se decide). Solo admin y planner (la página ya excluye al comprador).
  { id: "ia", etiqueta: "Propuesta IA" },
  { id: "linea", etiqueta: "Por línea" },
  // 0.15.0 · M7 c (07g): la aprobación en bloque de las filas que bloquean el cierre va entre «Por línea» (donde se decide una a una) y «Matriz» (donde se ve el cuadre).
  { id: "aprobacion", etiqueta: "Aprobación" },
  { id: "matriz", etiqueta: "Matriz" },
  { id: "mensual", etiqueta: "Mensual" },
];

/**
 * Decisión de Javier (2026-11-26): la «Propuesta con IA» (07e) se descarta y sale de la vista SIN borrar código, rutas ni tablas. Esta es la ÚNICA
 * constante que lo controla: con `false` se ocultan la pestaña «Propuesta IA» (y con ella todo lo que genera una propuesta), las columnas y el
 * interruptor «Ver IA» de Por línea y, en Aprobación, los filtros, columnas y cabecera de la fuente «IA» (las filas que el servidor sugiere con IA no se
 * marcan: se deciden en Por línea). Con `true` todo vuelve a verse como antes. Las rutas de `/api` no cambian.
 */
export const PROPUESTA_IA_VISIBLE: boolean = false;

/** Las pestañas que se muestran: sin «Propuesta IA» mientras `PROPUESTA_IA_VISIBLE` sea `false`. `PESTANAS` sigue entera (las pruebas de 07e la miran). */
export function pestanasVisibles(iaVisible: boolean = PROPUESTA_IA_VISIBLE): readonly { id: Pestana; etiqueta: string }[] {
  return iaVisible ? PESTANAS : PESTANAS.filter((p) => p.id !== "ia");
}

/** La pestaña que se abre: la de la URL si se ve; si no (o si es «Propuesta IA» oculta), «Por línea». */
export function pestanaVisibleDe(valor: unknown, iaVisible: boolean = PROPUESTA_IA_VISIBLE): Pestana {
  return esPestana(valor) && pestanasVisibles(iaVisible).some((p) => p.id === valor) ? valor : "linea";
}

export function esPestana(valor: unknown): valor is Pestana {
  return typeof valor === "string" && PESTANAS.some((p) => p.id === valor);
}

/** Los filtros que comparten Por línea (los tres primeros), Matriz y Mensual. Cadena vacía = sin filtro. */
export type FiltroVista = {
  genero: string;
  mundo: string;
  linea: string;
  temporada: string;
  agrupacion_estacionalidad: string;
  agrupacion_marca: string;
  solo: string;
};

export const FILTRO_VISTA_VACIO: FiltroVista = {
  genero: "",
  mundo: "",
  linea: "",
  temporada: "",
  agrupacion_estacionalidad: "",
  agrupacion_marca: "",
  solo: "",
};

export const CLAVES_FILTRO: readonly (keyof FiltroVista)[] = ["genero", "mundo", "linea", "temporada", "agrupacion_estacionalidad", "agrupacion_marca", "solo"];

const TEMPORADAS_FILTRO = ["invierno", "verano", "todo_el_ano"] as const;
const ID_VALIDO = /^[0-9A-Za-z-]{1,64}$/;

/** Lee los filtros de la URL; un valor que no corresponde (id raro, `solo` desconocido) se descarta. */
export function leerFiltro(params: { get: (k: string) => string | null }): FiltroVista {
  const id = (k: string) => {
    const v = params.get(k);
    return v !== null && ID_VALIDO.test(v) ? v : "";
  };
  const temporada = params.get("temporada");
  const solo = params.get("solo");
  return {
    genero: id("genero"),
    mundo: id("mundo"),
    linea: id("linea"),
    temporada: temporada !== null && (TEMPORADAS_FILTRO as readonly string[]).includes(temporada) ? temporada : "",
    agrupacion_estacionalidad: id("agrupacion_estacionalidad"),
    agrupacion_marca: id("agrupacion_marca"),
    solo: solo !== null && (SOLO_MATRIZ as readonly string[]).includes(solo) ? solo : "",
  };
}

/** Los filtros como query de la API (`genero` → `genero_id`…); lo vacío no se manda. */
export function filtroAQuery(f: FiltroVista, solo: readonly (keyof FiltroVista)[] = CLAVES_FILTRO): URLSearchParams {
  const q = new URLSearchParams();
  const mapa: Record<keyof FiltroVista, string> = {
    genero: "genero_id",
    mundo: "mundo_id",
    linea: "linea_id",
    temporada: "temporada",
    agrupacion_estacionalidad: "agrupacion_estacionalidad_id",
    agrupacion_marca: "agrupacion_marca_id",
    solo: "solo",
  };
  for (const k of solo) if (f[k] !== "") q.set(mapa[k], f[k]);
  return q;
}

/** ¿Hay algún filtro puesto? */
export function hayFiltro(f: FiltroVista): boolean {
  return CLAVES_FILTRO.some((k) => f[k] !== "");
}

/**
 * Aplica cambios a una query string de la URL: `null` o `""` quita el parámetro, un valor lo pone. Conserva el
 * resto y el orden en que ya estaban. Devuelve la query sin `?` (vacía si no queda nada).
 */
export function aplicarCambiosUrl(search: string, cambios: Record<string, string | null>): string {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  for (const [k, v] of Object.entries(cambios)) {
    if (v === null || v === "") q.delete(k);
    else q.set(k, v);
  }
  return q.toString();
}

/** Los cambios de URL que quitan todo lo que depende de la proyección abierta (al cambiar de proyección). */
export const CAMBIOS_AL_CAMBIAR_PROYECCION: Record<string, string | null> = { fila: null, tienda: null };

// ─── Fechas y formatos ───

const MESES_TEXTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;

/** `2026-09-01` o `2026-09` → `2026-09`. */
export function mesAaaaMm(periodo: string): string {
  return periodo.slice(0, 7);
}

/** `2026-09-01` → 9 (el último mes cerrado `k`). */
export function indiceMes(periodo: string): number {
  return Number(periodo.slice(5, 7));
}

/** 1 a 12 → `ene` … `dic`. */
export function nombreMes(mes: number): string {
  return MESES_TEXTO[mes - 1] ?? "?";
}

/** `2026-09-01` → `set-2026`. */
export function mesAnioTexto(periodo: string): string {
  return `${nombreMes(indiceMes(periodo))}-${periodo.slice(0, 4)}`;
}

export const unidades = (n: number | null | undefined): string => (n === null || n === undefined ? "—" : formatearNumero(Math.round(n)));

/** `+4.9 %`, `-1.9 %`, `0.0 %`; `—` si no hay valor. Siempre con punto decimal (formato compartido). */
export function formatearPct(n: number | null | undefined, decimales = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const r = Math.round(n * 10 ** decimales) / 10 ** decimales;
  const texto = formatearDecimal(Math.abs(r), decimales);
  if (r === 0) return `${texto} %`;
  return `${r > 0 ? "+" : "-"}${texto} %`;
}

/** Fracción (0 a 1) como `71.3 %`. */
export function formatearAvance(fraccion: number | null | undefined): string {
  return fraccion === null || fraccion === undefined ? "—" : `${formatearDecimal(fraccion * 100, 1)} %`;
}

/** `2026-10-15T12:00:00Z` → `15/10/2026 07:00` en Lima. */
export function formatearMomento(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

// ─── Avisos ───

export type TonoAviso = "alerta" | "info";

export const TEXTO_AVISO: Record<AvisoFila, { texto: string; tono: TonoAviso }> = {
  sin_curva: { texto: "Sin curva de estacionalidad vigente: no hay propuesta ni reparto mensual. Escribe el total si lo conoces.", tono: "alerta" },
  curva_incompleta: { texto: "La curva de la agrupación está incompleta.", tono: "alerta" },
  curva_cambio: { texto: "La curva cambió: el reparto guardado usó otra versión. Revisa y aplica la curva nueva si corresponde.", tono: "alerta" },
  propuesta_cambio: { texto: "La propuesta cambió desde que decidiste; tu cifra se conservó.", tono: "alerta" },
  avance_bajo: { texto: "Con poco avance de la curva la extrapolación se desvía mucho y no hay una proyección cerrada previa que sirva de punto de partida.", tono: "alerta" },
  plan_anterior: { texto: "Con poco avance se propone el total de la última proyección cerrada; el cálculo por avance va al lado.", tono: "info" },
  sin_venta_anio: { texto: "Sin venta en el año en curso, aunque hubo venta el año anterior.", tono: "alerta" },
  sin_base: { texto: "Sin total vigente en el año en curso: no hay base para el año siguiente.", tono: "alerta" },
  sin_factor: { texto: "Falta el factor del Niño de esta temporada: la base del año siguiente no se corrigió (se usó 1.00) y no podrás cerrar. Escríbelo en Factores del Niño (1.00 si no hubo efecto) y recalcula.", tono: "alerta" },
  objetivo_atipico: { texto: "El año siguiente está marcado como Niño en Curvas: se puede calcular, pero no aprobar su crecimiento ni cerrar hasta quitar la marca o decidir cómo modelarlo.", tono: "alerta" },
  temporadas_mezcladas: { texto: "El GML mezcla temporadas: el factor del Niño se pondera mes a mes.", tono: "info" },
  mes_negativo: { texto: "Un mes tenía venta neta negativa; se truncó a 0.", tono: "info" },
  quiebre: { texto: "Hay meses con quiebre de stock: la venta pudo quedar por debajo de la demanda.", tono: "info" },
  cola_larga: { texto: "Cola larga: si no la decides, se cierra con la propuesta.", tono: "info" },
  nivel_cambiado: { texto: "El nivel del nodo (GML o GMLE) cambió desde el cálculo: recalcula.", tono: "alerta" },
  bloque_cambiado: { texto: "La tienda cambió de bloque (una fecha de Tiendas); la decisión se conservó.", tono: "alerta" },
  sin_venta_esperada: { texto: "La tienda no tiene venta esperada: escribe el total o cárgala en Tiendas.", tono: "alerta" },
  sin_referente: { texto: "Sin tienda de referencia: se usa la composición promedio de las mismas tiendas.", tono: "info" },
  referente_sin_historia: { texto: "El referente no tiene doce meses cerrados: se usó el promedio de las mismas tiendas.", tono: "alerta" },
  fijadas_exceden: { texto: "Las filas fijadas a mano suman más que el total de la tienda: el resto quedó en 0.", tono: "alerta" },
  cierre_no_proyectado: { texto: "Tienda que cierra: por ahora solo se muestra su venta real; la proyección de sus meses restantes llega en una versión próxima.", tono: "info" },
  revision_cola_larga: {
    texto:
      "Cola larga con quiebres de stock: la venta pudo quedar muy por debajo de la demanda. La propuesta corrige solo los meses que faltan del año con la demanda corregida por disponibilidad (nunca menos que el avance normal, que va al lado) y hay que decidirla para poder cerrar.",
    tono: "alerta",
  },
  cola_larga_con_quiebres: { texto: "Cola larga con quiebres de stock, pero la demanda corregida no supera el umbral: se cierra con la propuesta.", tono: "info" },
  sin_stock_historico: { texto: "No hay stock cargado de esta fila en los últimos doce meses: no se pudo medir la disponibilidad y se trata como cola larga normal.", tono: "info" },
  // 0.20.0 · M7 i (método 6, ficha 07h §8.1 a). Con las cifras de la fila, `textoAvisoBajoMinimo`; este es el texto sin cifras (la insignia y el respaldo).
  disponibilidad_bajo_minimo: {
    texto: "Disponibilidad bajo el mínimo: no se corrige por quiebres; la propuesta es la del avance normal y la demanda corregida queda solo como referencia. No bloquea el cierre por sí sola.",
    tono: "alerta",
  },
  apertura_tardia: { texto: "Abre tarde (o tiene una rampa muy baja): en su primer año vende menos de un cuarto de un año maduro. La cifra es baja porque la tienda vende pocos meses; revisa la fecha de apertura si no es lo esperado.", tono: "info" },
  cifra_excesiva: { texto: "Una cifra del método salió fuera de rango (por ejemplo, una venta mensual esperada desproporcionada): no se propone nada; escribe el total o revisa la venta mensual promedio esperada y la fecha de apertura en Tiendas.", tono: "alerta" },
  apertura_y_cierre: { texto: "Abre y cierra en el año siguiente: no se proyecta y un total que escribas no llega a la Matriz ni a Flujo. Si es real, avísalo para especificarlo.", tono: "alerta" },
  venta_esperada_fuera_de_rango: { texto: "La venta mensual esperada, por 12, queda fuera de entre 0.3 y 3 veces la venta anual media de una tienda de la red: revisa que sea mensual y sin IGV.", tono: "info" },
  apertura_dudosa: { texto: "La tienda no vendió en un mes en que debía estar abierta: si abrió después, corrige la fecha de apertura en Tiendas.", tono: "alerta" },
  cierre_dudoso: { texto: "La tienda vendió después de su fecha de cierre o dejó de vender antes: revisa la fecha de cierre en Tiendas.", tono: "alerta" },
};

export function textoAviso(a: AvisoFila): string {
  return TEXTO_AVISO[a]?.texto ?? a;
}

export function tonoAviso(a: AvisoFila): TonoAviso {
  return TEXTO_AVISO[a]?.tono ?? "info";
}

/** La disponibilidad mínima de una proyección (las anteriores a `0.20.0` no la traen: 25 %). */
export const disponibilidadMinimaDe = (p: Pick<ProyeccionApi, "parametros"> | null | undefined): number => p?.parametros.disponibilidad_minima ?? DISPONIBILIDAD_MINIMA;

/**
 * Ficha 07h §8.1 a: «Disponibilidad 18.0 %, bajo el mínimo de 25.0 %: no se corrige por quiebres; la demanda corregida sería 240». Sin disponibilidad o sin
 * demanda medidas cae al texto general del aviso.
 */
export function textoAvisoBajoMinimo(c: Pick<ColaLargaApi, "disponibilidad" | "demanda_corregida"> | null | undefined, minima: number): string {
  if (!c || c.disponibilidad === null || c.demanda_corregida === null) return TEXTO_AVISO.disponibilidad_bajo_minimo.texto;
  return `Disponibilidad ${formatearAvance(c.disponibilidad)}, bajo el mínimo de ${formatearAvance(minima)}: no se corrige por quiebres; la demanda corregida sería ${unidades(c.demanda_corregida)}`;
}

/** Los textos con cifras de los avisos de cola larga de una fila (para `Avisos textos=`): hoy solo `disponibilidad_bajo_minimo`. */
export function textosAvisoColaLarga(c: ColaLargaApi | null | undefined, minima: number): Partial<Record<AvisoFila, string>> {
  return { disponibilidad_bajo_minimo: textoAvisoBajoMinimo(c, minima) };
}

/** Avisos únicos de una fila y sus registros, los de alerta primero. */
export function avisosDeFila(f: Pick<FilaApi, "avisos" | "anios">): AvisoFila[] {
  const todos = [...new Set<AvisoFila>([...f.avisos, ...f.anios.flatMap((a) => a.avisos)])];
  return todos.sort((a, b) => (tonoAviso(a) === tonoAviso(b) ? 0 : tonoAviso(a) === "alerta" ? -1 : 1));
}

// ─── Errores de la API: qué acción ofrecer ───

export type AccionError = "recalcular" | "recargar" | null;

/**
 * Los `409` con código de M7 y lo que se puede hacer: si se publicó un mes a mitad del cálculo, volver a calcular;
 * si hay un cálculo en marcha o la proyección cambió de estado, volver a leer.
 */
export function accionParaCodigo(codigo: string | null): AccionError {
  switch (codigo) {
    case "datos_cambiaron":
      return "recalcular";
    case "crecimientos_cambiados":
    case "version_metodo":
    // 0.14.0 (06e): cambió el factor de `Y` o la agrupación de una línea con Niño después de calcular: se resuelve recalculando.
    case "factores_cambiados":
    case "temporada_cambiada":
      return "recalcular";
    case "calculo_en_curso":
    case "conflicto":
    case "celdas_incompletas":
    case "estado_cambiado":
    case "archivada":
    case "cerrada":
    case "ya_cerrada":
    case "fila_inactiva":
      return "recargar";
    default:
      return null;
  }
}

export const ETIQUETA_ACCION: Record<Exclude<AccionError, null>, string> = {
  recalcular: "Calcular de nuevo",
  recargar: "Actualizar pantalla",
};

// ─── Estado de la línea ───

export const ETIQUETA_ESTADO_LINEA: Record<EstadoLinea, string> = {
  sin_proyectar: "Sin proyectar",
  parcial: "Parcial",
  proyectada: "Proyectada",
  curva_cambio: "La curva cambió",
  propuesta_cambio: "La propuesta cambió",
};

export const TONO_ESTADO_LINEA: Record<EstadoLinea, "neutro" | "marca" | "exito" | "alerta"> = {
  sin_proyectar: "neutro",
  parcial: "marca",
  proyectada: "exito",
  curva_cambio: "alerta",
  propuesta_cambio: "alerta",
};

export const ETIQUETA_SOLO: Record<SoloMatriz, string> = {
  con_tiendas_nuevas: "Con tiendas nuevas",
  sin_proyectar: "Sin proyectar",
  parciales: "Parciales",
  curva_cambio: "La curva cambió",
  propuesta_cambio: "La propuesta cambió",
  cola_larga: "Cola larga",
  para_revision: "Para revisión",
};

export const ETIQUETA_TEMPORADA_FILTRO: Record<string, string> = { invierno: "Invierno", verano: "Verano", todo_el_ano: "Toda temporada" };

// ─── Cabecera de la proyección ───

const codigos = (ts: readonly TiendaBloqueApi[], max = 6): string => {
  if (ts.length === 0) return "—";
  const c = ts.map((t) => t.codigo);
  return c.length <= max ? c.join(", ") : `${c[0]} … ${c[c.length - 1]}`;
};

/** Los bloques de un año como frases: `{ mismas: "9 mismas tiendas", nuevas…: "1 nueva del año anterior (T10)" … }`. */
export function resumenBloquesAnio(b: BloquesAnioApi | undefined) {
  const mismas = b?.mismas ?? [];
  const nuevas = b?.nuevas ?? [];
  const cierres = b?.cierres ?? [];
  const anterior = nuevas.filter((t) => t.subbloque === "nuevas_anterior");
  const aperturas = nuevas.filter((t) => t.subbloque !== "nuevas_anterior");
  return {
    mismas,
    anterior,
    aperturas,
    cierres,
    texto: {
      mismas: `${plural(mismas.length, "misma tienda", "mismas tiendas")}`,
      anterior: anterior.length > 0 ? `${plural(anterior.length, "nueva del año anterior", "nuevas del año anterior")} (${codigos(anterior)})` : null,
      aperturas: aperturas.length > 0 ? `${plural(aperturas.length, "apertura", "aperturas")} (${codigos(aperturas)})` : null,
      cierres: cierres.length > 0 ? `${plural(cierres.length, "cierre", "cierres")} (${codigos(cierres)})` : null,
    },
  };
}

/** Las piezas de la línea de cabecera del Paso 0 (se unen con " · "). */
export function resumenCabecera(p: ProyeccionApi): string[] {
  const y = p.anio_en_curso;
  const piezas: string[] = [p.nombre, `datos hasta ${mesAaaaMm(p.hasta_periodo)}`];
  for (const anio of [y, y + 1]) {
    const r = resumenBloquesAnio(p.bloques?.[anio]);
    const partes = [r.texto.mismas, r.texto.anterior, r.texto.aperturas, r.texto.cierres].filter((x): x is string => x !== null);
    piezas.push(`${anio}: ${partes.join(", ")}`);
  }
  const res = p.resumen;
  if (res) {
    piezas.push(`${plural(res.filas, "fila", "filas")}: ${formatearNumero(res.decididas?.[y] ?? 0)} decididas en ${y}, ${formatearNumero(res.decididas?.[y + 1] ?? 0)} en ${y + 1}`);
    if ((res.filas_para_revision ?? 0) > 0) piezas.push(textoParaRevision(res.filas_para_revision ?? 0));
    if (res.desvio_prueba_anterior_pct !== null && res.desvio_prueba_anterior_pct !== undefined) {
      piezas.push(`en ${y - 1} el método se desvió ${formatearPct(res.desvio_prueba_anterior_pct)} (dentro de muestra)`);
    }
  }
  return piezas;
}

/** ¿La pantalla puede editar? Solo una proyección en trabajo, y no mientras se calcula. */
export function puedeEditar(p: Pick<ProyeccionApi, "estado" | "calculando"> | null, calculandoLocal = false): boolean {
  return p !== null && p.estado === "en_trabajo" && !p.calculando && !calculandoLocal;
}

/** Todas las tiendas de todos los bloques de un año (para la hoja de composición). */
export function tiendasDeBloques(b: BloquesApi, anio: number): { bloque: "mismas" | "nuevas" | "cierres" | "fuera"; tienda: TiendaBloqueApi }[] {
  const x = b[anio];
  if (!x) return [];
  return (["mismas", "nuevas", "cierres", "fuera"] as const).flatMap((bloque) => x[bloque].map((tienda) => ({ bloque, tienda })));
}

// ─── Lo que escribe el planner ───

export type LecturaNumero = { ok: true; valor: number } | { ok: false; motivo: string };

/** ¿El texto es un número negativo (`-5`, `- 5`, `-0.5`, `−5` con el signo tipográfico)? Para decir «no puede ser negativo» y no «sin decimales». */
export function esNumeroNegativo(texto: string): boolean {
  return /^[-−]\s*\d+([.,]\d+)*$/.test(texto.trim());
}

/**
 * Entero no negativo. Acepta espacios y comas de miles bien puestas (`17,504`); rechaza decimales. `que` nombra el campo en el
 * mensaje («El total», «El umbral de cola larga»…). Un negativo dice que no puede ser negativo; un decimal, que va sin decimales.
 */
export function leerEntero(texto: string, que = "El total"): LecturaNumero {
  const t = texto.trim().replace(/\s+/g, "");
  if (t === "") return { ok: false, motivo: "Escribe un número." };
  if (esNumeroNegativo(t)) return { ok: false, motivo: `${que} no puede ser negativo.` };
  const limpio = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : t;
  if (/^\d+[.,]\d+$/.test(limpio)) return { ok: false, motivo: `${que} debe ser un número entero, sin decimales.` };
  if (!/^\d+$/.test(limpio)) return { ok: false, motivo: `${que} debe ser un número entero.` };
  const n = Number(limpio);
  if (!Number.isSafeInteger(n)) return { ok: false, motivo: "El número es demasiado grande." };
  return { ok: true, valor: n };
}

/** Porcentaje de crecimiento entre -95 y 500; acepta coma o punto decimal. */
export function leerPorcentaje(texto: string): LecturaNumero {
  const t = texto.trim().replace(",", ".");
  if (t === "") return { ok: false, motivo: "Escribe un porcentaje." };
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return { ok: false, motivo: "El crecimiento debe ser un número." };
  const n = Number(t);
  if (n < -95) return { ok: false, motivo: "El crecimiento no puede ser menor que -95 %." };
  if (n > 500) return { ok: false, motivo: "El crecimiento no puede ser mayor que 500 %." };
  return { ok: true, valor: n };
}

/** Factor del Niño: mayor que 0.05 y como máximo 3; coma o punto decimal. Vacío = «usar el calculado» (`null`). */
export function leerFactor(texto: string): { ok: true; valor: number | null } | { ok: false; motivo: string } {
  const t = texto.trim().replace(",", ".");
  if (t === "") return { ok: true, valor: null };
  if (esNumeroNegativo(t)) return { ok: false, motivo: `El factor no puede ser negativo: debe ser mayor que ${RATIO_MIN}.` };
  if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, motivo: "El factor debe ser un número." };
  const n = Number(t);
  if (n <= RATIO_MIN) return { ok: false, motivo: `El factor debe ser mayor que ${RATIO_MIN}.` };
  if (n > RATIO_MAX) return { ok: false, motivo: `El factor no puede superar ${RATIO_MAX}.` };
  return { ok: true, valor: n };
}

/** Rampa de maduración: de 1 a 6 valores en (0, 5]. Las casillas vacías se ignoran (de derecha a izquierda). */
export function leerRampa(textos: readonly string[]): { ok: true; valor: number[] } | { ok: false; motivo: string } {
  const valores: number[] = [];
  for (const t of textos.map((x) => x.trim().replace(",", "."))) {
    if (t === "") continue;
    if (esNumeroNegativo(t)) return { ok: false, motivo: "Un valor de la rampa no puede ser negativo: cada valor debe ser mayor que 0." };
    if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, motivo: "Cada valor de la rampa debe ser un número." };
    const n = Number(t);
    if (n <= 0) return { ok: false, motivo: "Cada valor de la rampa debe ser mayor que 0." };
    if (n > RAMPA_MAX) return { ok: false, motivo: `Cada valor de la rampa debe ser como máximo ${RAMPA_MAX}.` };
    valores.push(n);
  }
  if (valores.length === 0) return { ok: false, motivo: "La rampa necesita al menos un valor." };
  return { ok: true, valor: valores };
}

/** `[1, 1, 1]` → `1 · 1 · 1`; `[0.7, 0.85, 1]` → `0.7 · 0.85 · 1`. */
export function textoRampa(rampa: readonly number[]): string {
  return rampa.map((v) => formatearDecimal(v, Number.isInteger(v) ? 0 : 2).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")).join(" · ");
}

/** El mínimo que se puede decidir: en el año en curso, lo ya vendido; en el siguiente, 0. */
export function minimoDecision(anio: number, anioEnCurso: number, vendido: number): number {
  return anio === anioEnCurso ? vendido : 0;
}

/** Motivo por el que una cifra no se puede enviar (antes de llamar a la API), o `null`. */
export function motivoCifraInvalida(texto: string, minimo: number): string | null {
  const l = leerEntero(texto);
  if (!l.ok) return l.motivo;
  if (l.valor < minimo) return `En el año en curso el mínimo es lo ya vendido (${formatearNumero(minimo)}).`;
  return null;
}

// ─── Matriz: «Var.», «Crec. sobre 2026 corregido» y «Crec. sobre 2026 real» (06e) ───

/**
 * Los títulos de las columnas de variación de la Matriz. `Var.` compara los totales (con tiendas nuevas, aperturas y cierres). Desde
 * `0.14.0` (06e §4.2) el crecimiento de las mismas tiendas se parte en dos: «sobre 2026 corregido» es el % que se aprueba en Curvas →
 * Crecimiento por género × mundo (o el % propio de la fila) y «sobre 2026 real» compara con lo vendido.
 */
export function textoColumnasVariacion(anioEnCurso: number): { var: string; crec: string; real: string; nota: string } {
  const s = anioEnCurso + 1;
  const v = `Var. = Total ${s} ÷ Total ${anioEnCurso} (incluye tiendas nuevas, aperturas y cierres).`;
  const c = `Crec. sobre ${anioEnCurso} corregido = ${s} de las mismas tiendas ÷ su ${anioEnCurso} corregido del Niño: es el % que apruebas en Curvas → Crecimiento por género × mundo (o el % propio de la fila). Sin Niño, corregido = real.`;
  const r = `Crec. sobre ${anioEnCurso} real = ${s} de las mismas tiendas ÷ lo que vendieron en ${anioEnCurso}. Compara con lo vendido; no es el % que apruebas.`;
  return { var: v, crec: c, real: r, nota: `El % que apruebas se aplica sobre ${anioEnCurso} corregido del Niño; «real» compara con lo vendido. Var. incluye además tiendas nuevas, aperturas y cierres.` };
}

/** `15,300 u real · 19,125 u corregida (+25.0 %)` para el título de la celda de la Matriz; `null` si el nodo no trae la base corregida. */
export function textoBasesNodo(n: Pick<NodoMatrizApi["siguiente"], "base_siguiente" | "base_corregida">): string | null {
  if (n.base_corregida === undefined || n.base_corregida === null || !(n.base_siguiente > 0)) return null;
  const corr = (n.base_corregida / n.base_siguiente - 1) * 100;
  const sufijo = Math.round(n.base_corregida) === Math.round(n.base_siguiente) ? "" : ` (${formatearPct(corr)})`;
  return `Base ${unidades(n.base_siguiente)} u real · ${unidades(n.base_corregida)} u corregida${sufijo}`;
}

// ─── Cerrar ───

/** Lo que resume el diálogo de cierre: filas decididas y sin decidir por año, cola larga, cambios pendientes y motivos. */
export function lineasDeCierre(p: Pick<ProyeccionApi, "anio_en_curso" | "resumen" | "desactualizada">): string[] {
  const y = p.anio_en_curso;
  const r = p.resumen;
  const lineas: string[] = [];
  if (r) {
    for (const anio of [y, y + 1]) {
      const total = r.filas_por_anio?.[anio] ?? r.filas;
      const dec = r.decididas?.[anio] ?? 0;
      lineas.push(`${anio}: ${plural(dec, "fila decidida", "filas decididas")} y ${plural(Math.max(0, total - dec), "sin decidir", "sin decidir")}`);
    }
    if ((r.filas_para_revision ?? 0) > 0) lineas.push(`${textoParaRevision(r.filas_para_revision ?? 0)}: cola larga con quiebres de stock; hay que decidirlas para cerrar`);
    const cola = r.avisos?.cola_larga ?? 0;
    if (cola > 0) lineas.push(cola === 1 ? "1 registro de cola larga se cerrará con la propuesta" : `${formatearNumero(cola)} registros de cola larga se cerrarán con la propuesta`);
    const curva = r.avisos?.curva_cambio ?? 0;
    if (curva > 0) lineas.push(curva === 1 ? "1 registro con la curva nueva sin aplicar (se cierra con el reparto guardado)" : `${formatearNumero(curva)} registros con la curva nueva sin aplicar (se cierran con el reparto guardado)`);
    const cambio = r.avisos?.propuesta_cambio ?? 0;
    if (cambio > 0) lineas.push(cambio === 1 ? "1 decisión con la propuesta distinta (se cierra con tu cifra)" : `${formatearNumero(cambio)} decisiones con la propuesta distinta (se cierran con tu cifra)`);
  }
  if (p.desactualizada.length > 0) lineas.push(`Desactualizada: ${p.desactualizada.map((m) => textoMotivoDesactualizada(m, y)).join("; ")}`);
  return lineas;
}

/**
 * Los motivos que `cerrar?forzar=1` NO salta: el método viejo, los crecimientos aprobados que cambiaron después de calcular (0.10.8 /
 * 0.12.1), los crecimientos sin aprobar (0.12.1, decisión de Javier: se bloquea sin excepción) y, desde 0.14.0 (06e §3.3 y §4.2), todo lo
 * que toca el Niño de `Y`: 2027 marcado como atípico, factor faltante, desfasado o sin confirmar, y la agrupación de una línea con Niño
 * que cambió (`temporada_cambiada`). `factores_cambiados` solo es no forzable cuando es un factor de `Y` (el de otro año sí se fuerza):
 * eso lo decide `factoresCambiadosDeAnioEnCurso`.
 */
export const MOTIVOS_NO_FORZABLES: readonly string[] = [
  "version_metodo",
  "crecimientos_cambiados",
  "crecimientos_sin_aprobar",
  "temporada_cambiada",
  "anio_siguiente_atipico",
  "factor_faltante",
  "factor_desfasado",
  "factor_sin_confirmar",
  "reaprobar",
];

type ParaCierre = Pick<ProyeccionApi, "desactualizada"> & Partial<Pick<ProyeccionApi, "anio_en_curso" | "cierre_bloqueado_por">>;

/**
 * ¿Cambió un factor del Niño del año en curso (el que corrige la base del siguiente)? Lo dice el servidor en `cierre_bloqueado_por` o, sin
 * él, el detalle del motivo `factores_cambiados` («invierno 2026»). El de otro año no cuenta: ese sí se puede forzar.
 */
export function factoresCambiadosDeAnioEnCurso(p: ParaCierre): boolean {
  if (p.cierre_bloqueado_por?.some((m) => m.codigo === "factores_cambiados")) return true;
  if (p.anio_en_curso === undefined) return false;
  const y = String(p.anio_en_curso);
  return p.desactualizada.some((m) => m.codigo === "factores_cambiados" && (m.detalle ?? []).some((d) => d.trim().endsWith(y)));
}

/** ¿Hay un motivo de desactualización que obliga a recalcular antes de cerrar (no se puede forzar)? */
export function cierreExigeRecalcular(p: ParaCierre): boolean {
  return p.desactualizada.some((m) => MOTIVOS_NO_FORZABLES.includes(m.codigo)) || factoresCambiadosDeAnioEnCurso(p);
}

/** Dónde se arregla cada motivo del Niño que bloquea el cierre (`null` = se arregla recalculando). */
export type EnlaceMotivo = { href: string; texto: string };

/** Pestaña «Factores del Niño» de la proyección (la pantalla lee `proyeccion` y `pestana` de la URL). */
export const enlaceFactoresNino = (proyeccionId: string): string => `/planificacion/proyeccion?proyeccion=${encodeURIComponent(proyeccionId)}&pestana=factores`;

/** Curvas de estacionalidad (la pestaña «Periodos atípicos» es local de esa pantalla, no tiene URL propia). */
export const RUTA_PERIODOS_ATIPICOS = "/planificacion/curvas-estacionalidad";

export function enlaceDeMotivoNino(codigo: string, proyeccionId: string): EnlaceMotivo | null {
  switch (codigo) {
    case "anio_siguiente_atipico":
      return { href: RUTA_PERIODOS_ATIPICOS, texto: "Curvas → Periodos atípicos" };
    case "factor_faltante":
    case "factor_desfasado":
    case "factor_sin_confirmar":
      return { href: enlaceFactoresNino(proyeccionId), texto: "Ir a Factores del Niño" };
    default:
      return null;
  }
}

/**
 * «Antes de proyectar» (06e §3.3, prerrequisitos): los avisos del Niño que no bloquean el cálculo pero sí el cierre. Se muestran con tono de
 * alerta y con el enlace de dónde se arreglan (sin id de proyección: todavía puede no haber ninguna abierta).
 */
export const CODIGOS_AVISO_NINO: readonly string[] = ["factor_sin_calcular", "factor_desfasado", "factor_sin_confirmar", "anio_siguiente_atipico"];

export function enlaceDeAvisoNino(codigo: string): EnlaceMotivo | null {
  if (codigo === "anio_siguiente_atipico") return { href: RUTA_PERIODOS_ATIPICOS, texto: "Curvas → Periodos atípicos" };
  if (CODIGOS_AVISO_NINO.includes(codigo)) return { href: "/planificacion/proyeccion?pestana=factores", texto: "Ir a Factores del Niño" };
  return null;
}

export type MotivoCierreNino = { codigo: string; mensaje: string; enlace: EnlaceMotivo | null; recalcular: boolean };

const CODIGOS_NINO: readonly string[] = CODIGOS_CIERRE_BLOQUEADO_NINO;

/**
 * Lo que impide cerrar por el Niño (06e §3.3): la lista que trae la proyección (`cierre_bloqueado_por`, solo en trabajo) y, si el servidor
 * acaba de rechazar el cierre con uno de esos códigos, ese rechazo. Cada uno con su enlace (Factores del Niño o Curvas) o, si se arregla
 * recalculando (`factores_cambiados` de `Y`, `temporada_cambiada`), con `recalcular`. Ninguno se puede forzar.
 */
export function motivosCierreBloqueado(
  p: Pick<ProyeccionApi, "id" | "estado" | "cierre_bloqueado_por">,
  rechazo?: { codigo: string | null; mensaje: string } | null
): MotivoCierreNino[] {
  const lista = p.estado === "en_trabajo" ? (p.cierre_bloqueado_por ?? []) : [];
  const out: MotivoCierreNino[] = lista.map((m) => ({ codigo: m.codigo, mensaje: m.mensaje, enlace: enlaceDeMotivoNino(m.codigo, p.id), recalcular: m.codigo === "factores_cambiados" || m.codigo === "temporada_cambiada" }));
  if (rechazo?.codigo && CODIGOS_NINO.includes(rechazo.codigo) && !out.some((m) => m.codigo === rechazo.codigo)) {
    out.push({ codigo: rechazo.codigo, mensaje: rechazo.mensaje, enlace: enlaceDeMotivoNino(rechazo.codigo, p.id), recalcular: rechazo.codigo === "factores_cambiados" || rechazo.codigo === "temporada_cambiada" });
  }
  return out;
}

/** Máximo de filas sin decidir que lista el diálogo de cierre (el resto se cuenta). */
export const MAX_SIN_DECIDIR = 50;

export type ItemSinDecidir = { clave?: string; anio?: number; propuesto?: number | null; motivo?: "umbral" | "revision_cola_larga"; demanda_corregida?: number | null; disponibilidad?: number | null; genero?: string | null; mundo?: string | null; linea?: string | null; agrupacion_marca?: string | null; equivalencia?: string | null; nombre?: string };

/** `1 fila para revisión` / `12 filas para revisión`. */
export function textoParaRevision(n: number): string {
  return plural(n, "fila para revisión", "filas para revisión");
}

/** `0.12.1` (06d): los crecimientos aprobados no son los que aplicó el último cálculo (o un nodo cambió de mundo). No se puede forzar al cerrar. */
export const TEXTO_CRECIMIENTOS_CAMBIADOS = "Los crecimientos aprobados cambiaron después de calcular (o un nodo cambió de mundo): recalcula. No se puede cerrar hasta entonces.";

/** Dónde se aprueban los crecimientos desde `0.12.1` (06d). */
export const RUTA_APROBAR_CRECIMIENTOS = "Curvas de estacionalidad → Crecimiento por género × mundo";

/** Enlace a la pestaña «Crecimiento por género × mundo» de Curvas, con el año y la proyección de referencia (06d §4.1, M10). */
export function enlaceCrecimientoGeneroMundo(anioSiguiente: number, proyeccionId: string): string {
  return `/planificacion/curvas-estacionalidad?pestana=genero-mundo&anio=${anioSiguiente}&proyeccion=${encodeURIComponent(proyeccionId)}`;
}

/** Enlace al detalle de un GM en Curvas (`?gm=<género>.<mundo>|resto`), con el año y la proyección de referencia; acepta la clave `genero|mundo` de la API. */
export function enlaceDetalleGeneroMundo(anioSiguiente: number, proyeccionId: string, clave: string): string {
  return `/planificacion/curvas-estacionalidad?gm=${encodeURIComponent(clave.replace("|", "."))}&anio=${anioSiguiente}&proyeccion=${encodeURIComponent(proyeccionId)}`;
}

/**
 * Lo que falta aprobar para cerrar, solo en una proyección en trabajo; `null` si no falta nada (o si no está en trabajo). Desde 0.14.0 también
 * cuenta lo que hay que reaprobar: una versión de antes de `0.14.0` (sobre 2026 real) de un GM con Niño material.
 */
export function crecimientosSinAprobarDe(p: Pick<ProyeccionApi, "estado" | "crecimientos_sin_aprobar">): CrecimientosSinAprobarApi | null {
  if (p.estado !== "en_trabajo") return null;
  const s = p.crecimientos_sin_aprobar;
  return s && (s.faltan.length > 0 || s.resto_provisional || (s.reaprobar?.length ?? 0) > 0) ? s : null;
}

/** Cuántos crecimientos faltan, contando el Resto si es provisional. */
export function cuantosFaltanCrecimientos(s: CrecimientosSinAprobarApi): number {
  return s.faltan.length + (s.resto_provisional ? 1 : 0);
}

/**
 * «Faltan 3 crecimientos aprobados para 2027 (HOMBRE · URBANO, MUJER · RI, MUJER · DEPORTIVO) y el Resto es provisional». Con `lista = false`
 * omite los nombres (para la alerta corta de la pestaña y la cabecera). Solo habla de lo que falta; lo de reaprobar va en `textoReaprobarCierre`.
 */
export function textoFaltanCrecimientos(s: CrecimientosSinAprobarApi, anioSiguiente: number, lista = true): string {
  const n = s.faltan.length;
  const nombres = lista && n > 0 ? ` (${s.faltan.map((f) => f.nombre).join(", ")})` : "";
  const gm = n > 0 ? `${n === 1 ? "Falta 1 crecimiento aprobado" : `Faltan ${formatearNumero(n)} crecimientos aprobados`} para ${anioSiguiente}${nombres}` : "";
  const resto = s.resto_provisional ? (gm ? "el Resto es provisional" : `el Resto de ${anioSiguiente} es provisional`) : "";
  if (gm && resto) return `${gm} y ${resto}`;
  return gm || (resto ? resto.charAt(0).toUpperCase() + resto.slice(1) : "");
}

/** «HOMBRE · URBANO v1 se aprobó sobre 2026 real antes de 0.14.0 y este GM tuvo Niño en 2026 (+6.8 %): reapruébalo». */
export function textoReaprobarUno(r: ReaprobarCierreApi, anioEnCurso: number): string {
  const resto = r.clave === "resto";
  return `${r.nombre} v${r.version} se aprobó sobre ${anioEnCurso} real antes de 0.14.0 y ${resto ? "tuvo" : "este GM tuvo"} Niño en ${anioEnCurso} (${formatearPct(r.correccion_pct)}): reapruébalo`;
}

/**
 * Lo que hay que reaprobar para cerrar (06e §3.3 punto 9), en una frase: con uno, el texto completo; con varios, cuántos y la lista.
 * Cadena vacía si no hay ninguno.
 */
export function textoReaprobarCierre(rs: readonly ReaprobarCierreApi[] | undefined, anioEnCurso: number): string {
  if (!rs || rs.length === 0) return "";
  if (rs.length === 1) return textoReaprobarUno(rs[0], anioEnCurso);
  const lista = rs.map((r) => `${r.nombre} v${r.version} ${formatearPct(r.correccion_pct)}`).join(", ");
  return `${formatearNumero(rs.length)} crecimientos se aprobaron sobre ${anioEnCurso} real antes de 0.14.0 y esos GM tuvieron Niño en ${anioEnCurso} (${lista}): reapruébalos`;
}

/** El título del botón «Cerrar proyección» deshabilitado y el aviso de la cabecera. */
export function textoNoSePuedeCerrarPorCrecimientos(s: CrecimientosSinAprobarApi, anioSiguiente: number): string {
  const partes: string[] = [];
  const falta = textoFaltanCrecimientos(s, anioSiguiente, false);
  if (falta) partes.push(`${falta.replace(/^[A-Z]/, (c) => c.toLowerCase())}. Apruébalos en ${RUTA_APROBAR_CRECIMIENTOS}.`);
  const rea = textoReaprobarCierre(s.reaprobar, anioSiguiente - 1);
  if (rea) partes.push(`${rea}. Reaprueba en ${RUTA_APROBAR_CRECIMIENTOS} (un clic: «Reaprobar»).`);
  return `No se puede cerrar: ${partes.join(" ")}`;
}

/**
 * Lee del cuerpo del `409 crecimientos_sin_aprobar` lo que falta (`detalle = { faltan, resto_provisional, reaprobar }`, que puede venir en la
 * raíz del cuerpo o dentro de `detalle`). `null` si no trae la forma esperada.
 */
export function leerCrecimientosSinAprobar(cuerpo: Record<string, unknown> | null | undefined): CrecimientosSinAprobarApi | null {
  if (!cuerpo) return null;
  const candidato = (typeof cuerpo.detalle === "object" && cuerpo.detalle !== null ? cuerpo.detalle : cuerpo) as Record<string, unknown>;
  const faltan = candidato.faltan;
  if (!Array.isArray(faltan)) return null;
  const lista = faltan
    .filter((f): f is { clave: string; nombre: string } => typeof f === "object" && f !== null && typeof (f as { nombre?: unknown }).nombre === "string")
    .map((f) => ({ clave: String((f as { clave?: unknown }).clave ?? f.nombre), nombre: f.nombre }));
  const crudas = Array.isArray(candidato.reaprobar) ? candidato.reaprobar : [];
  const reaprobar: ReaprobarCierreApi[] = crudas
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null && typeof (r as { nombre?: unknown }).nombre === "string")
    .map((r) => ({ clave: String(r.clave ?? r.nombre), nombre: String(r.nombre), version: Number(r.version), correccion_pct: Number(r.correccion_pct) }));
  return { faltan: lista, resto_provisional: candidato.resto_provisional === true, ...(reaprobar.length > 0 ? { reaprobar } : {}) };
}

/** `0.11.0` (M12): cambió la configuración de marcas (modalidad, GML relevantes o conjuntos) después de calcular. Se puede forzar al cerrar solo si el servidor lo permite. */
export const TEXTO_CONFIG_CAMBIADA =
  "Cambió la configuración de marcas (modalidades, GML relevantes o conjuntos) después de calcular: recalcula para que las marcas al barrer, mixtas y relevantes se cuenten como están hoy. Tus decisiones se conservan.";

/** «invierno 2026» y «verano 2026» → «invierno 2026 y verano 2026». */
const unirConY = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/**
 * Motivo de «desactualizada» en palabras: el del método nuevo se explica aparte; el resto, tal como lo dice el servidor. Con el año en curso,
 * `factores_cambiados` distingue el factor de `Y` (corrige la base del año siguiente y no se puede forzar) de los de otros años.
 */
export function textoMotivoDesactualizada(m: { codigo: string; mensaje: string; detalle?: string[] }, anioEnCurso?: number): string {
  if (m.codigo === "version_metodo")
    return `El método de cálculo cambió (método nuevo (${VERSION_METODO}): la corrección de cola larga tiene mínimo de disponibilidad y solo corrige el resto del año): recalcula para aplicarlo. Tus decisiones se conservan.`;
  if (m.codigo === "crecimientos_cambiados") return TEXTO_CRECIMIENTOS_CAMBIADOS;
  if (m.codigo === "crecimientos_sin_aprobar") return m.mensaje;
  if (m.codigo === "config_cambiada") return TEXTO_CONFIG_CAMBIADA;
  if (m.codigo === "temporada_cambiada") return "Cambió la agrupación de alguna línea con Niño y con ella su factor: recalcula. No se puede cerrar hasta entonces.";
  if (m.codigo === "factores_cambiados" && anioEnCurso !== undefined) {
    const deY = (m.detalle ?? []).filter((d) => d.trim().endsWith(String(anioEnCurso)));
    if (deY.length > 0) return `Cambió el factor del Niño de ${unirConY(deY)}, que corrige la base de ${anioEnCurso + 1}: recalcula (no se puede cerrar forzando).`;
  }
  return m.mensaje;
}

// ─── Venta esperada de una tienda nueva (07d) ───

/** «15-mar» desde `2027-03-15`. */
export function diaMesCorto(fecha: string): string {
  return `${Number(fecha.slice(8, 10))}-${nombreMes(Number(fecha.slice(5, 7)))}`;
}

/**
 * La venta esperada de la tarjeta de una tienda nueva. `principal`: «S/ 85,000 al mes (sin IGV, en régimen) · año maduro S/ 1,020,000»;
 * `escala`: sin meses reales, «en 2027 abre el 15-mar y vende el 83.7 % del año → S/ 853,597»; con meses reales es solo una referencia
 * («la propuesta sale de lo vendido»). `null` en `escala` si la API no la entrega (cierres, proyección anterior al método 4).
 */
export function textoVentaEsperadaTienda(t: Pick<TiendaProyeccionApi, "venta_esperada" | "escala" | "fecha_usada" | "anio">): { principal: string; escala: string | null } | null {
  if (t.venta_esperada === null) return null;
  const e = t.escala;
  const principal = `S/ ${formatearNumero(t.venta_esperada)} al mes (sin IGV, en régimen)${e ? ` · año maduro S/ ${formatearNumero(Math.round(e.anio_maduro))}` : ""}`;
  if (!e || e.fraccion === null || e.venta_anio_apertura === null) return { principal, escala: null };
  const parte = `${formatearAvance(e.fraccion)} del año → S/ ${formatearNumero(Math.round(e.venta_anio_apertura))}`;
  return {
    principal,
    escala: e.con_meses_reales ? `referencia: con la venta esperada vendería el ${parte}; la propuesta sale de lo vendido` : `en ${t.anio} abre el ${diaMesCorto(t.fecha_usada)} y vende el ${parte}`,
  };
}

/**
 * El aviso `apertura_tardia` con las cifras de la tienda: «Abre tarde: en 2027 vende el 12.9 % de un año maduro (S/ 131,240 de
 * S/ 1,020,000). En 2028 pasará a nueva del año anterior.» `null` si la API no trae la `escala`.
 */
export function textoAperturaTardia(t: Pick<TiendaProyeccionApi, "escala" | "anio">): string | null {
  const e = t.escala;
  if (!e || e.fraccion === null || e.venta_anio_apertura === null) return null;
  return `Abre tarde: en ${t.anio} vende el ${formatearAvance(e.fraccion)} de un año maduro (S/ ${formatearNumero(Math.round(e.venta_anio_apertura))} de S/ ${formatearNumero(Math.round(e.anio_maduro))}). En ${t.anio + 1} pasará a nueva del año anterior.`;
}

/** Nombre legible de una fila sin decidir: el que mande el servidor o, si solo hay `clave`, una forma corta para no dejar la fila anónima. */
export function nombreFilaSinDecidir(i: ItemSinDecidir): string {
  if (i.nombre) return i.nombre;
  const arbol = [i.genero, i.mundo, i.linea].filter(Boolean).join(" · ");
  if (arbol) return [arbol, i.equivalencia, i.agrupacion_marca].filter(Boolean).join(" · ");
  const partes = (i.clave ?? "").split("|");
  return partes.length >= 2 && partes[1] ? `Fila ${partes[1].slice(0, 8)}${partes[3] ? ` · ${partes[3].slice(0, 8)}` : ""}` : "Fila sin nombre";
}

export type GrupoSinDecidir = { lineas: string[]; total: number };

/**
 * Las filas sin decidir de un `409 filas_sin_decidir`, legibles y separadas por motivo: las de propuesta mayor o igual al
 * umbral de cola larga y las «para revisión» (cola larga con quiebres), estas con su demanda corregida y disponibilidad. Cada
 * grupo lista hasta `MAX_SIN_DECIDIR` (las de mayor propuesta) y lleva su total.
 */
export function listaSinDecidir(detalle: Record<string, unknown> | null | undefined): { umbral: GrupoSinDecidir; revision: GrupoSinDecidir } | null {
  const crudo = detalle?.filas_sin_decidir;
  if (!Array.isArray(crudo) || crudo.length === 0) return null;
  const items = crudo as ItemSinDecidir[];
  const esRevision = (i: ItemSinDecidir) => i.motivo === "revision_cola_larga";
  /** Una línea por FILA (no por año): sus años van juntos, para que el conteo sea de filas. */
  const porFila = (xs: ItemSinDecidir[]): { propuesta: number; texto: string }[] => {
    const grupos = new Map<string, ItemSinDecidir[]>();
    xs.forEach((i, n) => grupos.set(i.clave ?? `#${n}`, [...(grupos.get(i.clave ?? `#${n}`) ?? []), i]));
    return [...grupos.values()].map((g) => {
      const ordenados = g.slice().sort((a, b) => (a.anio ?? 0) - (b.anio ?? 0));
      const anios = ordenados.map((i) => `${i.anio ?? "—"}: ${unidades(i.propuesto)}`).join(" · ");
      const rev = ordenados.find((i) => esRevision(i) && (i.demanda_corregida != null || i.disponibilidad != null));
      const extra = rev ? [rev.demanda_corregida == null ? null : `demanda corregida ${unidades(rev.demanda_corregida)}`, rev.disponibilidad == null ? null : `disponibilidad ${formatearAvance(rev.disponibilidad)}`].filter(Boolean) : [];
      return { propuesta: Math.max(...ordenados.map((i) => i.propuesto ?? 0)), texto: `${nombreFilaSinDecidir(ordenados[0])} · propuesta ${anios}${extra.length > 0 ? ` (${extra.join(" · ")})` : ""}` };
    });
  };
  const deRevision = porFila(items.filter(esRevision)).sort((a, b) => b.propuesta - a.propuesta);
  const deUmbral = porFila(items.filter((i) => !esRevision(i))).sort((a, b) => b.propuesta - a.propuesta);
  const totalRevision = typeof detalle?.total_filas_para_revision === "number" ? detalle.total_filas_para_revision : 0;
  const totalTodas = typeof detalle?.total_filas_sin_decidir === "number" ? detalle.total_filas_sin_decidir : 0;
  return {
    umbral: { total: Math.max(deUmbral.length, totalTodas - totalRevision), lineas: deUmbral.slice(0, MAX_SIN_DECIDIR).map((x) => x.texto) },
    revision: { total: Math.max(deRevision.length, totalRevision), lineas: deRevision.slice(0, MAX_SIN_DECIDIR).map((x) => x.texto) },
  };
}

/** Las tiendas nuevas sin decidir de un `409 tiendas_sin_decidir`, con su código de los bloques de la proyección. */
export function listaTiendasSinDecidir(detalle: Record<string, unknown> | null | undefined, bloques: BloquesApi): string[] | null {
  const crudo = detalle?.tiendas_sin_decidir;
  if (!Array.isArray(crudo) || crudo.length === 0) return null;
  return (crudo as { tienda_id: string; anio: number }[]).map((t) => {
    const hallada = (["nuevas", "mismas", "cierres"] as const).flatMap((b) => bloques[t.anio]?.[b] ?? []).find((x) => x.tienda_id === t.tienda_id);
    return `${hallada ? `${hallada.codigo} · ${hallada.nombre}` : "Tienda nueva"} · ${t.anio}`;
  });
}

/** La tendencia del último año completo como referencia del crecimiento; `null` si el dato no está disponible. */
export function textoTendencia(pct: number | null | undefined, anioEnCurso: number): string | null {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return null;
  return `Referencia: la tendencia de ${anioEnCurso - 1} frente a ${anioEnCurso - 2} fue ${formatearPct(pct)}.`;
}

// ─── Cola larga con disponibilidad (0.10.1) ───

export const ETIQUETA_VEREDICTO: Record<VeredictoColaLarga, string> = {
  cierra: "Sin quiebre relevante: se cierra con la propuesta",
  cierra_con_quiebres: "Con quiebres, pero la demanda corregida no supera el umbral: se cierra con la propuesta",
  revision: "Para revisión: hay que decidirla para cerrar",
  // 0.20.0 · M7 i (método 6): no bloquea el cierre salvo por el umbral de cola larga.
  bajo_minimo: "Disponibilidad bajo el mínimo: no se corrige por quiebres, se propone el avance",
  sin_dato: "Sin stock cargado: no se pudo medir la disponibilidad",
};

/** El aviso que acompaña a una fila de cola larga: una línea que solo llevan algunas tiendas sale con disponibilidad baja y `A_f` inflada. */
export const ADVERTENCIA_SURTIDO_PARCIAL =
  "Ojo: si esta línea la llevan solo algunas tiendas, la disponibilidad sale baja (una tienda sin stock no siempre es un quiebre) y la demanda corregida queda inflada. Contrástala con el avance normal antes de decidir.";

/** Texto corto de la validación de una fila para la tabla; `null` si no hay nada que decir (cierra sin quiebres o sin dato). */
export function resumenColaLarga(c: ColaLargaApi | null | undefined): string | null {
  if (!c || c.veredicto === "cierra" || c.veredicto === "sin_dato") return null;
  const partes = [c.veredicto === "revision" ? "Para revisión" : c.veredicto === "bajo_minimo" ? "Bajo el mínimo de disponibilidad" : "Cola larga con quiebres"];
  if (c.disponibilidad !== null) partes.push(`disponibilidad ${formatearAvance(c.disponibilidad)}`);
  // Bajo el mínimo la corrección no se aplica: la cifra es solo lo que habría propuesto.
  if (c.demanda_corregida !== null) partes.push(c.veredicto === "bajo_minimo" ? `la corrección habría dado ${unidades(c.demanda_corregida)}` : `corregida ${unidades(c.demanda_corregida)}`);
  return partes.join(" · ");
}

/** Rótulo de `referencia_alternativa` en «Tu decisión» (ficha 07h §8.1 a): en `bajo_minimo` es `round(A_f)`, lo que habría propuesto la corrección. */
export const ROTULO_REFERENCIA_BAJO_MINIMO = "Lo que habría propuesto la corrección";

/** ¿El registro está bajo el mínimo de disponibilidad? (aviso del registro o veredicto de su validación). */
export const estaBajoMinimo = (r: Pick<AnioFilaApi, "avisos" | "cola_larga">): boolean => r.avisos.includes("disponibilidad_bajo_minimo") || r.cola_larga?.veredicto === "bajo_minimo";

/** Las cifras de la validación de disponibilidad, rotuladas, para el detalle. */
export function datosColaLarga(c: ColaLargaApi): { rotulo: string; valor: string }[] {
  return [
    { rotulo: "Disponibilidad", valor: formatearAvance(c.disponibilidad) },
    { rotulo: "Tienda-meses con stock", valor: `${formatearNumero(c.tienda_meses_con_stock)} de ${formatearNumero(c.tienda_meses)}` },
    { rotulo: "Ritmo (u por tienda-mes con stock)", valor: c.ritmo === null ? "—" : formatearDecimal(c.ritmo, 1) },
    { rotulo: "Meses sin stock en ninguna tienda", valor: formatearNumero(c.meses_tiendas_sin_stock) },
    { rotulo: "Venta corregida (A_f)", valor: c.demanda_corregida === null ? "—" : formatearDecimal(c.demanda_corregida, 1) },
  ];
}

/** ¿La fila está para revisión? (aviso del registro o de la fila). */
export function esParaRevision(f: Pick<FilaApi, "avisos" | "anios">): boolean {
  return f.avisos.includes("revision_cola_larga") || f.anios.some((a) => a.avisos.includes("revision_cola_larga"));
}

/**
 * Disponibilidad mínima (`0.20.0 · M7 i`): número de 0 al umbral de disponibilidad (coma o punto decimal). El servidor lo vuelve a comprobar
 * (`400 disponibilidad_minima_fuera_de_rango`) con los dos valores ya unidos.
 */
export function leerDisponibilidadMinima(texto: string, umbral: number | null): LecturaNumero {
  const t = texto.trim().replace(",", ".");
  if (t === "") return { ok: false, motivo: "Escribe la disponibilidad mínima (entre 0 y el umbral de disponibilidad)." };
  if (esNumeroNegativo(t)) return { ok: false, motivo: "La disponibilidad mínima no puede ser negativa: debe estar entre 0 y el umbral de disponibilidad." };
  if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, motivo: "La disponibilidad mínima debe ser un número." };
  const n = Number(t);
  if (n > 1) return { ok: false, motivo: "La disponibilidad mínima debe estar entre 0 y 1." };
  if (umbral !== null && n > umbral) {
    return { ok: false, motivo: `La disponibilidad mínima (${formatearAvance(n)}) no puede superar el umbral de disponibilidad (${formatearAvance(umbral)}): baja la mínima o sube el umbral.` };
  }
  return { ok: true, valor: n };
}

/** Umbral de disponibilidad: número de 0 a 1 (coma o punto decimal). */
export function leerUmbralDisponibilidad(texto: string): LecturaNumero {
  const t = texto.trim().replace(",", ".");
  if (t === "") return { ok: false, motivo: "Escribe el umbral de disponibilidad (entre 0 y 1)." };
  if (esNumeroNegativo(t)) return { ok: false, motivo: "El umbral de disponibilidad no puede ser negativo: debe estar entre 0 y 1." };
  if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, motivo: "El umbral de disponibilidad debe ser un número." };
  const n = Number(t);
  if (n > 1) return { ok: false, motivo: "El umbral de disponibilidad debe estar entre 0 y 1." };
  return { ok: true, valor: n };
}

// ─── Gráfico de barras por año (Parte 1) ───

export type BarraAnual = {
  anio: number;
  tipo: "historico" | "en_curso" | "siguiente";
  /** Unidades reales (el vendido a la fecha en el año en curso). */
  real: number;
  /** Resto proyectado del año en curso (vigente − vendido). */
  resto: number;
  /** Total del año siguiente. */
  siguiente: number;
  /** Tiendas nuevas del año (aperturas, o las del año anterior en el año en curso) con su cifra vigente en la línea; no están en `M(año)`. */
  nuevas?: number;
  total: number;
  /** Tiendas de `M(año)`; `null` si no se sabe. */
  tiendas: number | null;
  clase: ClaseAnioFila | null;
};

export const vigenteDeRegistro = (a: AnioFilaApi | undefined): number => a?.vigente ?? a?.decidido ?? a?.propuesto ?? 0;

/**
 * Una barra por año: histórico real de `M(año)`, el año en curso (vendido + resto) y el siguiente. Cada año con su
 * propia red de mismas tiendas (la cuenta sale de `historico_linea` o, para el año siguiente, de los bloques).
 */
export function construirBarras(args: {
  anioEnCurso: number;
  lineas: Pick<RespuestaLineasApi, "filas" | "historico_linea" | "totales_por_anio"> & Partial<Pick<RespuestaLineasApi, "tiendas_linea">>;
  bloques?: BloquesApi;
}): BarraAnual[] {
  const y = args.anioEnCurso;
  const { filas, historico_linea: hist, totales_por_anio: tot } = args.lineas;
  const base = filas.filter((f) => f.tienda_id === null && f.activo);
  const nuevasDe = (anio: number) => (args.lineas.tiendas_linea ?? []).filter((t) => t.anio === anio && t.bloque === "nuevas").reduce((acc, t) => acc + (t.vigente ?? 0), 0);
  const tiendasDe = (anio: number) => hist.find((h) => h.anio === anio)?.tiendas ?? args.bloques?.[anio]?.mismas.length ?? null;
  const barras: BarraAnual[] = [];

  for (const h of [...hist].filter((x) => x.anio < y).sort((a, b) => a.anio - b.anio)) {
    barras.push({ anio: h.anio, tipo: "historico", real: h.unidades, resto: 0, siguiente: 0, total: h.unidades, tiendas: h.tiendas, clase: h.clase });
  }

  const vendido = base.length > 0 ? base.reduce((s, f) => s + (f.anios.find((a) => a.anio === y)?.vendido ?? 0), 0) : (hist.find((h) => h.anio === y)?.unidades ?? 0);
  const totalY = tot.find((t) => t.anio === y)?.vigente ?? base.reduce((s, f) => s + vigenteDeRegistro(f.anios.find((a) => a.anio === y)), 0);
  const resto = Math.max(0, totalY - vendido);
  const nuevasY = nuevasDe(y);
  barras.push({ anio: y, tipo: "en_curso", real: vendido, resto, siguiente: 0, nuevas: nuevasY, total: vendido + resto + nuevasY, tiendas: tiendasDe(y), clase: hist.find((h) => h.anio === y)?.clase ?? null });

  const totalSig = tot.find((t) => t.anio === y + 1)?.vigente ?? base.reduce((s, f) => s + vigenteDeRegistro(f.anios.find((a) => a.anio === y + 1)), 0);
  const nuevasSig = nuevasDe(y + 1);
  barras.push({ anio: y + 1, tipo: "siguiente", real: 0, resto: 0, siguiente: totalSig, nuevas: nuevasSig, total: totalSig + nuevasSig, tiendas: tiendasDe(y + 1), clase: null });
  return barras;
}

export type SegmentoBarra = { tipo: "real" | "resto" | "siguiente" | "nuevas"; x: number; y: number; ancho: number; alto: number; valor: number };
export type BarraGeom = {
  anio: number;
  tipo: BarraAnual["tipo"];
  x: number;
  ancho: number;
  segmentos: SegmentoBarra[];
  total: number;
  yTotal: number;
  /** `34,100` o `31,980 + 12,874` en el año en curso. */
  etiquetaTotal: string;
  tiendas: number | null;
  clase: ClaseAnioFila | null;
  aria: string;
};
export type GeometriaBarras = {
  ancho: number;
  alto: number;
  area: { x: number; y: number; ancho: number; alto: number };
  ticksY: { valor: number; y: number; etiqueta: string }[];
  barras: BarraGeom[];
  /** Franja de fondo en los años atípicos (Niño). */
  bandasNino: { anio: number; x: number; ancho: number }[];
};

/** Posiciones del gráfico de barras en un `viewBox`. Pura. */
export function geometriaBarras(barras: readonly BarraAnual[], dim: { ancho?: number; alto?: number } = {}): GeometriaBarras {
  const ancho = dim.ancho ?? 720;
  const alto = dim.alto ?? 300;
  const margen = { sup: 26, der: 16, inf: 52, izq: 60 };
  const area = { x: margen.izq, y: margen.sup, ancho: ancho - margen.izq - margen.der, alto: alto - margen.sup - margen.inf };
  const escala = escalaBonita(0, Math.max(0, ...barras.map((b) => b.total)), 5, true);
  const rango = escala.max - escala.min || 1;
  const yDe = (v: number) => area.y + area.alto - ((v - escala.min) / rango) * area.alto;
  const banda = barras.length > 0 ? area.ancho / barras.length : area.ancho;
  const anchoBarra = Math.min(72, banda * 0.6);

  const geoms: BarraGeom[] = barras.map((b, i) => {
    const x = area.x + banda * i + (banda - anchoBarra) / 2;
    const segmentos: SegmentoBarra[] = [];
    let acumulado = 0;
    const partes: { tipo: SegmentoBarra["tipo"]; valor: number }[] = [
      { tipo: "real", valor: b.real },
      { tipo: "resto", valor: b.resto },
      { tipo: "siguiente", valor: b.siguiente },
      { tipo: "nuevas", valor: b.nuevas ?? 0 },
    ];
    for (const p of partes) {
      if (p.valor <= 0) continue;
      const yArriba = yDe(acumulado + p.valor);
      const yAbajo = yDe(acumulado);
      segmentos.push({ tipo: p.tipo, x, y: yArriba, ancho: anchoBarra, alto: Math.max(0, yAbajo - yArriba), valor: p.valor });
      acumulado += p.valor;
    }
    const nuevas = b.nuevas ?? 0;
    const cuerpo = b.tipo === "en_curso" && b.resto > 0 ? `${unidades(b.real)} + ${unidades(b.resto)}` : unidades(b.total - nuevas);
    const etiquetaTotal = nuevas > 0 ? `${cuerpo} + ${unidades(nuevas)}` : cuerpo;
    const que = b.tipo === "historico" ? "real" : b.tipo === "en_curso" ? `vendido ${unidades(b.real)} más resto proyectado ${unidades(b.resto)}` : "proyección del año siguiente";
    const conNuevas = nuevas > 0 ? `, de ellas ${unidades(nuevas)} de tiendas nuevas` : "";
    return {
      anio: b.anio,
      tipo: b.tipo,
      x,
      ancho: anchoBarra,
      segmentos,
      total: b.total,
      yTotal: yDe(b.total),
      etiquetaTotal,
      tiendas: b.tiendas,
      clase: b.clase,
      aria: `${b.anio}: ${unidades(b.total)} unidades (${que})${conNuevas}${b.tiendas !== null ? `, ${plural(b.tiendas, "tienda", "tiendas")} en la base` : ""}${b.clase === "atipico" ? ", año del Niño" : ""}`,
    };
  });

  return {
    ancho,
    alto,
    area,
    ticksY: escala.ticks.map((valor) => ({ valor, y: yDe(valor), etiqueta: formatearNumero(valor) })),
    barras: geoms,
    bandasNino: barras.flatMap((b, i) => (b.clase === "atipico" ? [{ anio: b.anio, x: area.x + banda * i, ancho: banda }] : [])),
  };
}

// ─── Parte 1: tabla y línea ───

/** Línea elegida: los tres ids del filtro coinciden con una entrada del índice. */
export function lineaElegida<T extends { genero_id: string; mundo_id: string; linea_id: string }>(indice: readonly T[], f: FiltroVista): T | null {
  if (f.genero === "" || f.mundo === "" || f.linea === "") return null;
  return indice.find((i) => i.genero_id === f.genero && i.mundo_id === f.mundo && i.linea_id === f.linea) ?? null;
}

/** El índice recortado por género, mundo y texto (el buscador acepta "DENIM"). */
export function filtrarIndice<T extends { genero_id: string; mundo_id: string; genero: string; mundo: string; linea: string }>(indice: readonly T[], f: Pick<FiltroVista, "genero" | "mundo">, q: string): T[] {
  const consulta = q.trim().toUpperCase();
  return indice.filter((i) => {
    if (f.genero !== "" && i.genero_id !== f.genero) return false;
    if (f.mundo !== "" && i.mundo_id !== f.mundo) return false;
    if (consulta !== "" && !`${i.genero} ${i.mundo} ${i.linea}`.toUpperCase().includes(consulta)) return false;
    return true;
  });
}

/** Opciones de los tres `Select` en cascada, sacadas del índice de líneas. */
export function opcionesLineas<T extends { genero_id: string; mundo_id: string; linea_id: string; genero: string; mundo: string; linea: string }>(indice: readonly T[], f: Pick<FiltroVista, "genero" | "mundo">) {
  const ordenar = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, "es");
  const generos = new Map<string, string>();
  const mundos = new Map<string, string>();
  const lineas: { clave: string; genero_id: string; mundo_id: string; linea_id: string; nombre: string; completo: string }[] = [];
  for (const i of indice) {
    generos.set(i.genero_id, i.genero);
    if (f.genero !== "" && i.genero_id !== f.genero) continue;
    mundos.set(i.mundo_id, i.mundo);
    if (f.mundo !== "" && i.mundo_id !== f.mundo) continue;
    lineas.push({ clave: `${i.genero_id}|${i.mundo_id}|${i.linea_id}`, genero_id: i.genero_id, mundo_id: i.mundo_id, linea_id: i.linea_id, nombre: i.linea, completo: `${i.genero} · ${i.mundo} · ${i.linea}` });
  }
  return {
    generos: [...generos].map(([id, nombre]) => ({ id, nombre })).sort(ordenar),
    mundos: [...mundos].map(([id, nombre]) => ({ id, nombre })).sort(ordenar),
    lineas: lineas.sort((a, b) => a.completo.localeCompare(b.completo, "es")),
  };
}

/** La línea anterior y la siguiente en el orden del índice visible (para avanzar en orden). */
export function vecinas<T extends { genero_id: string; mundo_id: string; linea_id: string }>(visibles: readonly T[], actual: T | null): { anterior: T | null; siguiente: T | null } {
  if (!actual) return { anterior: null, siguiente: null };
  const i = visibles.findIndex((x) => x.genero_id === actual.genero_id && x.mundo_id === actual.mundo_id && x.linea_id === actual.linea_id);
  if (i < 0) return { anterior: null, siguiente: null };
  return { anterior: visibles[i - 1] ?? null, siguiente: visibles[i + 1] ?? null };
}

export const registroDe = (f: Pick<FilaApi, "anios">, anio: number): AnioFilaApi | undefined => f.anios.find((a) => a.anio === anio);

/** Unidades históricas de la fila en un año (`historico_anual`), sin los años desde el año en curso. */
export function historicoDe(f: Pick<FilaApi, "historico_anual">, anio: number): number | null {
  return f.historico_anual.find((h) => h.anio === anio)?.unidades ?? null;
}

/** Años históricos que muestra la tabla de la línea (los tres anteriores al año en curso). */
export function aniosHistoricos(anioEnCurso: number): number[] {
  return [anioEnCurso - 3, anioEnCurso - 2, anioEnCurso - 1];
}

export type TotalesLinea = { vendido: number; propuesto: number; vigente: number; decididas: number; filas: number };

/** Totales de la línea para un año: salen del servidor (`totales_por_anio`) y el vendido, de las filas. */
export function totalesDeLinea(lineas: Pick<RespuestaLineasApi, "filas" | "totales_por_anio">, anio: number): TotalesLinea {
  const t = lineas.totales_por_anio.find((x) => x.anio === anio);
  const base = lineas.filas.filter((f) => f.tienda_id === null && f.activo);
  return {
    vendido: base.reduce((s, f) => s + (registroDe(f, anio)?.vendido ?? 0), 0),
    propuesto: t?.propuesto ?? base.reduce((s, f) => s + (registroDe(f, anio)?.propuesto ?? 0), 0),
    vigente: t?.vigente ?? base.reduce((s, f) => s + vigenteDeRegistro(registroDe(f, anio)), 0),
    decididas: t?.decididas ?? base.filter((f) => registroDe(f, anio)?.decidido != null).length,
    filas: t?.filas ?? base.length,
  };
}

/** Las tiendas nuevas del año en curso que pasan a mismas tiendas del siguiente y siguen sin decidir (B2). */
export function tiendasSinDecidirQueAlimentan(lineas: Pick<RespuestaLineasApi, "tiendas_linea">, anioEnCurso: number): string[] {
  return [...new Set(lineas.tiendas_linea.filter((t) => t.anio === anioEnCurso && t.bloque === "nuevas" && t.subbloque === "nuevas_anterior" && !t.decidida).map((t) => t.tienda))];
}

/** Resumen de las tiendas de la línea para un año, en una frase corta. */
export function resumenTiendasLinea(lineas: Pick<RespuestaLineasApi, "tiendas_linea">, anio: number): string[] {
  const partes: string[] = [];
  const delAnio = lineas.tiendas_linea.filter((t) => t.anio === anio);
  const nuevas = delAnio.filter((t) => t.bloque === "nuevas" && t.subbloque === "nuevas_anterior");
  const aperturas = delAnio.filter((t) => t.bloque === "nuevas" && t.subbloque !== "nuevas_anterior");
  const cierres = delAnio.filter((t) => t.bloque === "cierres");
  const texto = (rotulo: string, ts: typeof delAnio) => {
    if (ts.length === 0) return `${rotulo}: —`;
    return `${rotulo} (${ts.map((t) => t.tienda).join(", ")}): ${ts.some((t) => t.vendido > 0) ? `vendido ${unidades(ts.reduce((s, t) => s + t.vendido, 0))} · ` : ""}vigente ${unidades(ts.reduce((s, t) => s + (t.vigente ?? 0), 0))}${ts.every((t) => t.decidida) ? " (decidida)" : ""}`;
  };
  partes.push(texto(`Nuevas del año anterior ${anio}`, nuevas), texto(`Aperturas ${anio}`, aperturas), texto(`Cierres ${anio}`, cierres));
  return partes;
}

// ─── 07b: apertura en la línea y marcas de más peso ───

/**
 * Reparte `total` (entero) en enteros proporcionales a `pesos` con el método del mayor resto (empate: el primero), de modo que la suma
 * es exactamente `total`. Con `total = 0`, sin pesos o con todos los pesos en 0, todo es 0. Pura.
 */
export function repartirEntero(total: number, pesos: readonly number[]): number[] {
  const limpios = pesos.map((p) => (Number.isFinite(p) && p > 0 ? p : 0));
  const suma = limpios.reduce((s, p) => s + p, 0);
  const t = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
  if (limpios.length === 0 || t === 0 || suma <= 0) return limpios.map(() => 0);
  const cuotas = limpios.map((p) => (t * p) / suma);
  const partes = cuotas.map((c) => Math.floor(c));
  let faltan = t - partes.reduce((s, x) => s + x, 0);
  const porResto = cuotas.map((c, i) => ({ i, resto: c - partes[i] })).sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of porResto) {
    if (faltan <= 0) break;
    partes[i] += 1;
    faltan -= 1;
  }
  return partes;
}

type ConClaveBase = { equivalencia_id: string | null; agrupacion_marca_id: string };

/** Identifica la agrupación de marca (y la equivalencia en un nodo GMLE): la fila base y la de apertura la comparten. */
export const claveFilaBase = (f: ConClaveBase): string => `${f.equivalencia_id ?? ""}|${f.agrupacion_marca_id}`;

const nombreFilaBase = (f: Pick<FilaApi, "equivalencia" | "agrupacion_marca">): string => (f.equivalencia ? `${f.equivalencia} · ${f.agrupacion_marca}` : f.agrupacion_marca);

export type FilaApertura = {
  clave: string;
  nombre: string;
  /** `null` si la tienda no tiene fila de esta agrupación (el referente no la vende). */
  fila: FilaTiendaLineaApi | null;
  /** Registro del año de la sección (solo con `fila`). */
  registro: AnioFilaApi | undefined;
};

export type SeccionApertura = {
  clave: string;
  anio: number;
  tienda_id: string;
  codigo: string;
  nombre: string | null;
  subbloque: Subbloque | null;
  fecha_apertura: string | null;
  referente: string | null;
  origen_composicion: TiendaLineaApi["origen_composicion"];
  total_tienda: TiendaLineaApi["total_tienda"];
  /** Lo que la tienda aporta a la línea en el año (`tiendas_linea.vigente`). */
  vigente_en_linea: number | null;
  filas: FilaApertura[];
};

const esRegistroNuevas = (r: AnioFilaApi | undefined): r is AnioFilaApi => r !== undefined && r.bloque === "nuevas";

/**
 * Las secciones de apertura de la tabla de la línea: una por tienda nueva y año (aperturas y nuevas del año anterior), con una fila por
 * agrupación de marca en el orden de las filas base (el del catálogo). Una agrupación con fila base y sin fila de tienda sale con
 * `fila = null`. Los nombres de tienda (`nombres`: id → nombre) son opcionales.
 */
export function seccionesApertura(
  lineas: Pick<RespuestaLineasApi, "filas" | "tiendas_linea" | "filas_tienda">,
  anios: readonly number[],
  nombres: ReadonlyMap<string, string> = new Map()
): SeccionApertura[] {
  const base = lineas.filas.filter((f) => f.tienda_id === null && f.activo);
  const deTienda = (lineas.filas_tienda ?? []).filter((f) => f.tienda_id !== null && f.activo);
  const secciones: SeccionApertura[] = [];
  for (const anio of anios) {
    const vistas = new Set<string>();
    const tiendas = lineas.tiendas_linea
      .filter((t) => t.anio === anio && t.bloque === "nuevas")
      .filter((t) => {
        if (vistas.has(t.tienda_id)) return false;
        vistas.add(t.tienda_id);
        return true;
      })
      .sort((a, b) => a.tienda.localeCompare(b.tienda, "es"));
    for (const t of tiendas) {
      const propias = deTienda.filter((f) => f.tienda_id === t.tienda_id && esRegistroNuevas(registroDe(f, anio)));
      const porClave = new Map(propias.map((f) => [claveFilaBase(f), f] as const));
      const filas: FilaApertura[] = base.map((b) => {
        const clave = claveFilaBase(b);
        const fila = porClave.get(clave) ?? null;
        return { clave, nombre: nombreFilaBase(b), fila, registro: fila ? registroDe(fila, anio) : undefined };
      });
      const claves = new Set(filas.map((x) => x.clave));
      for (const f of propias) {
        const clave = claveFilaBase(f);
        if (!claves.has(clave)) filas.push({ clave, nombre: nombreFilaBase(f), fila: f, registro: registroDe(f, anio) });
      }
      secciones.push({
        clave: `${t.tienda_id}-${anio}`,
        anio,
        tienda_id: t.tienda_id,
        codigo: t.tienda,
        nombre: nombres.get(t.tienda_id) ?? null,
        subbloque: t.subbloque,
        fecha_apertura: t.fecha_apertura,
        referente: t.referente,
        origen_composicion: t.origen_composicion,
        total_tienda: t.total_tienda,
        vigente_en_linea: t.vigente,
        filas,
      });
    }
  }
  return secciones;
}

/** id de tienda → nombre, de los bloques de la proyección (las tiendas nuevas de cada año). */
export function nombresDeTiendas(bloques: BloquesApi): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of Object.values(bloques)) for (const t of b.nuevas) m.set(t.tienda_id, t.nombre);
  return m;
}

/** Suma del `vigente` de las filas de apertura de la línea en un año (el «Tiendas nuevas» del pie). */
export function sumaApertura(lineas: Pick<RespuestaLineasApi, "filas_tienda">, anio: number): number {
  let s = 0;
  for (const f of lineas.filas_tienda ?? []) {
    if (f.tienda_id === null || !f.activo) continue;
    const r = registroDe(f, anio);
    if (esRegistroNuevas(r)) s += vigenteDeRegistro(r);
  }
  return s;
}

/** Total de la línea en un año: filas base + filas de apertura (la misma cifra de la barra anual y de la Matriz). */
export function totalLinea(lineas: Pick<RespuestaLineasApi, "filas" | "totales_por_anio" | "filas_tienda">, anio: number): number {
  return totalesDeLinea(lineas, anio).vigente + sumaApertura(lineas, anio);
}

/** Título de la sección: `Aperturas 2027 · T12 · Tienda nueva B · abre 2027-03-15 · referente T03`. */
export function tituloSeccionApertura(s: Pick<SeccionApertura, "anio" | "subbloque" | "codigo" | "nombre" | "fecha_apertura" | "origen_composicion" | "referente">): string {
  const rotulo = s.subbloque === "nuevas_anterior" ? `Nueva del año anterior ${s.anio}` : `Aperturas ${s.anio}`;
  const composicion = s.origen_composicion === "referente" && s.referente ? `referente ${s.referente}` : s.origen_composicion === "propia" ? "composición propia" : "composición de la red";
  return [rotulo, s.codigo, s.nombre, s.fecha_apertura ? `abre ${s.fecha_apertura}` : null, composicion].filter((x): x is string => x !== null && x !== "").join(" · ");
}

/** El total de la tienda (toda la tienda, todas las líneas): decidido, o «sin decidir: propuesta N». */
export function textoTotalTienda(t: TiendaLineaApi["total_tienda"]): string {
  if (t.decidido !== null) return `total de la tienda: ${unidades(t.decidido)} decididas`;
  if (t.propuesto !== null) return `total de la tienda: sin decidir, propuesta ${unidades(t.propuesto)}`;
  return "total de la tienda: sin propuesta";
}

/**
 * Nota junto al campo de una fila de apertura mientras se escribe («solo se mueve lo modificado»): si la tienda ya tiene total decidido
 * `D`, pasa a `D + Δ` y las demás filas no se tocan; sin total decidido solo se fija la fila y la tienda sigue sin decidir. `null` si no hay
 * cifra válida o no cambia nada. Es una estimación: el total real se muestra tras guardar (el servidor no lo baja de lo fijado a mano).
 */
export function notaMoverTienda(args: { vigenteFila: number | null; nueva: number | null; total: TiendaLineaApi["total_tienda"] }): string | null {
  const { vigenteFila, nueva, total } = args;
  if (nueva === null || vigenteFila === null || nueva === vigenteFila) return null;
  if (total.decidido === null) return "Cambia solo esta fila; la tienda aún no tiene total decidido y las demás filas no se tocan.";
  return `Cambia solo esta fila; el total de la tienda pasa a ${unidades(Math.max(0, total.decidido + (nueva - vigenteFila)))}.`;
}

/** Aviso tras guardar una fila de apertura: el total de la tienda ya actualizado (de la respuesta del `PUT`). */
export function textoTotalTiendaTras(codigo: string, r: Pick<NonNullable<RespuestaDecidirFilaApi["tienda"]>, "anio" | "decidido" | "suma_filas">): string {
  const suma = `suma de sus filas: ${unidades(r.suma_filas)}`;
  if (r.decidido === null) return `${codigo} en ${r.anio} sigue sin total decidido (${suma}).`;
  return `El total de ${codigo} en ${r.anio} queda en ${unidades(r.decidido)} (${suma}).`;
}

// ─── Marcas de más peso por agrupación ───

export type SegmentoMarca = {
  clave: string;
  tipo: "marca" | "otras";
  /** 0 a 3: el color del segmento. */
  indice: number;
  nombre: string;
  participacion: number;
  /** En un `viewBox` de ancho 100. */
  x: number;
  ancho: number;
  pct: string;
};

export type BarraMarcas = {
  clave: string;
  fila_id: string;
  etiqueta: string;
  sinDatos: boolean;
  segmentos: SegmentoMarca[];
  aria: string;
};

export const TEXTO_SIN_DATOS_MARCA = "Sin datos de marca en los últimos 12 meses (o recalcula la proyección).";

/** Las marcas de la fila con la misma agrupación de marca (y equivalencia) que `f`. */
export function marcasDeClave(marcas: readonly MarcasDeFilaApi[], f: ConClaveBase): MarcasDeFilaApi | undefined {
  const clave = claveFilaBase(f);
  return marcas.find((m) => claveFilaBase(m) === clave);
}

/** Porcentajes de 1 decimal que suman exactamente 100 % cuando las participaciones suman 1 (si no suman 1, el real de cada una). */
export function porcentajesQueSuman100(participaciones: readonly number[]): string[] {
  const suma = participaciones.reduce((s, p) => s + p, 0);
  if (Math.abs(suma - 1) > 0.01) return participaciones.map((p) => formatearAvance(p));
  return repartirEntero(1000, participaciones).map((m) => `${formatearDecimal(m / 10, 1)} %`);
}

/** Una barra al 100 % por fila base: las 3 marcas de más peso y «Otras (N)» con su % real. Sin composición, `sinDatos`. */
export function barrasMarcas(base: readonly FilaApi[], marcas: readonly MarcasDeFilaApi[]): BarraMarcas[] {
  return base
    .filter((f) => f.tienda_id === null && f.activo)
    .map((f) => {
      const etiqueta = nombreFilaBase(f);
      const m = marcasDeClave(marcas, f);
      const partes: { tipo: SegmentoMarca["tipo"]; nombre: string; participacion: number }[] = [
        ...(m?.top ?? []).map((t) => ({ tipo: "marca" as const, nombre: t.marca, participacion: t.participacion })),
        ...(m?.otras ? [{ tipo: "otras" as const, nombre: `Otras (${formatearNumero(m.otras.marcas)})`, participacion: m.otras.participacion }] : []),
      ];
      if (!m || partes.length === 0) {
        return { clave: claveFilaBase(f), fila_id: f.id, etiqueta, sinDatos: true, segmentos: [], aria: `${etiqueta}: ${TEXTO_SIN_DATOS_MARCA}` };
      }
      const pcts = porcentajesQueSuman100(partes.map((p) => p.participacion));
      let acumulado = 0;
      const segmentos = partes.map((p, i): SegmentoMarca => {
        const ancho = Math.max(0, p.participacion) * 100;
        const s: SegmentoMarca = { clave: `${claveFilaBase(f)}-${i}`, tipo: p.tipo, indice: p.tipo === "otras" ? 3 : i, nombre: p.nombre, participacion: p.participacion, x: acumulado, ancho, pct: pcts[i] };
        acumulado += ancho;
        return s;
      });
      return { clave: claveFilaBase(f), fila_id: f.id, etiqueta, sinDatos: false, segmentos, aria: `${etiqueta}: ${segmentos.map((s) => `${s.nombre} ${s.pct}`).join(", ")}` };
    });
}

/** El pie del gráfico: sobre qué unidades y tiendas se midieron las marcas, o `null` si ninguna fila trae periodo. */
export function textoPeriodoMarcas(marcas: readonly MarcasDeFilaApi[]): string | null {
  const p = marcas.find((m) => m.periodo !== null)?.periodo;
  if (!p) return null;
  return `Unidades de los últimos 12 meses de las mismas tiendas (${mesAaaaMm(p.desde)} a ${mesAaaaMm(p.hasta)}, ${plural(p.tiendas, "tienda", "tiendas")}), sin normalizar por el Niño.`;
}

export type ParteReparto = { nombre: string; unidades: number; otras: boolean };

/**
 * Reparto en pantalla de las unidades de una fila de apertura entre las marcas de la agrupación (3 marcas + otras, con su % real):
 * enteros que suman la cifra de la fila. `null` si la agrupación no trae composición por marca. Solo dato: no se guarda.
 */
export function repartoPorMarca(vigente: number | null | undefined, marcas: MarcasDeFilaApi | undefined): ParteReparto[] | null {
  if (!marcas || marcas.top.length === 0) return null;
  const partes = [...marcas.top.map((t) => ({ nombre: t.marca, p: t.participacion, otras: false })), ...(marcas.otras ? [{ nombre: "otras", p: marcas.otras.participacion, otras: true }] : [])];
  const enteros = repartirEntero(vigente ?? 0, partes.map((x) => x.p));
  return partes.map((x, i) => ({ nombre: x.nombre, unidades: enteros[i], otras: x.otras }));
}

/** `MARCA A 88 · MARCA B 40 · MARCA C 30 · otras 52`. */
export function textoReparto(partes: readonly ParteReparto[]): string {
  return partes.map((p) => `${p.nombre} ${unidades(p.unidades)}`).join(" · ");
}

export type FilaRepartoApertura = {
  clave: string;
  seccion: string;
  anio: number;
  codigo: string;
  agrupacion: string;
  vigente: number | null;
  estado: "ok" | "sin_fila" | "sin_marcas";
  partes: ParteReparto[] | null;
};

/** La tabla alternativa del gráfico: una línea por fila de apertura con su reparto por marca. Las filas sin fila de tienda quedan marcadas. */
export function tablaRepartoApertura(secciones: readonly SeccionApertura[], marcas: readonly MarcasDeFilaApi[]): FilaRepartoApertura[] {
  return secciones.flatMap((s) =>
    s.filas.map((x): FilaRepartoApertura => {
      const vigente = x.registro ? vigenteDeRegistro(x.registro) : null;
      const partes = x.fila && x.registro ? repartoPorMarca(vigente, marcasDeClave(marcas, x.fila)) : null;
      return {
        clave: `${s.clave}-${x.clave}`,
        seccion: `${s.codigo} · ${s.anio}`,
        anio: s.anio,
        codigo: s.codigo,
        agrupacion: x.nombre,
        vigente,
        estado: !x.fila ? "sin_fila" : partes ? "ok" : "sin_marcas",
        partes,
      };
    })
  );
}

// ─── Tarjeta de la tienda: filas fijadas y suma de filas ───

/** «2 filas fijadas a mano (también desde Por línea) · suma de filas 7,940»; `null` si no hay filas fijadas. */
export function textoFilasFijadas(t: Pick<TiendaProyeccionApi, "filas_fijadas" | "suma_filas">): string | null {
  if (!(t.filas_fijadas > 0)) return null;
  const suma = t.suma_filas === null ? "" : ` · suma de filas ${unidades(t.suma_filas)}`;
  return `${plural(t.filas_fijadas, "fila fijada", "filas fijadas")} a mano (también desde Por línea)${suma}`;
}

/** ¿Se ofrece «Usar la suma de filas»? Solo con filas fijadas y una suma conocida. */
export function ofreceUsarSumaFilas(t: Pick<TiendaProyeccionApi, "bloque" | "filas_fijadas" | "suma_filas">): boolean {
  return t.bloque === "nuevas" && t.filas_fijadas > 0 && t.suma_filas !== null;
}

/** ¿La suma de filas ya es el total decidido de la tienda? (entonces el botón no hace nada). */
export function sumaFilasYaDecidida(t: Pick<TiendaProyeccionApi, "decidido" | "suma_filas">): boolean {
  return t.suma_filas !== null && t.decidido === t.suma_filas;
}

/** Cabecera del CSV de la línea. */
export function cabeceraCsvLinea(anioEnCurso: number): string[] {
  return [
    "AGRUPACION_MARCA",
    "EQUIVALENCIA",
    ...aniosHistoricos(anioEnCurso).map(String),
    `VENDIDO_${anioEnCurso}`,
    "AVANCE_%",
    `PROPUESTO_${anioEnCurso}`,
    `DECIDIDO_${anioEnCurso}`,
    "CRECIMIENTO_%",
    `PROPUESTO_${anioEnCurso + 1}`,
    `DECIDIDO_${anioEnCurso + 1}`,
  ];
}

/** Una fila de CSV por fila base de la línea (lo que se ve en la tabla); lo no decidido va vacío. */
export function filasCsvLinea(filas: readonly FilaApi[], anioEnCurso: number): (string | number)[][] {
  const y = anioEnCurso;
  return filas
    .filter((f) => f.tienda_id === null && f.activo)
    .map((f) => {
      const rY = registroDe(f, y);
      const rS = registroDe(f, y + 1);
      return [
        f.agrupacion_marca,
        f.equivalencia ?? "",
        ...aniosHistoricos(y).map((h) => historicoDe(f, h) ?? ""),
        rY?.vendido ?? "",
        rY?.avance === null || rY?.avance === undefined ? "" : Math.round(rY.avance * 1000) / 10,
        rY?.propuesto ?? "",
        rY?.decidido ?? "",
        rS?.crecimiento_pct ?? "",
        rS?.propuesto ?? "",
        rS?.decidido ?? "",
      ];
    });
}

// ─── Detalle de una fila ───

/** "set 1.24, oct 1.24 …" para los meses con factor distinto de 1; `null` si todos son 1. */
export function textoFactoresMes(phi: readonly number[] | undefined | null): string | null {
  if (!phi) return null;
  const meses = phi.map((f, i) => ({ f, i })).filter((x) => Math.abs(x.f - 1) > 1e-9);
  if (meses.length === 0) return null;
  return meses.map((x) => `${nombreMes(x.i + 1)} ${formatearDecimal(x.f, 2)}`).join(", ");
}

/**
 * La EAT de M6 de la prueba, o por qué no hay (06c): `eat_m6 = null` con cobertura parcial (0 a 1: el peso de la unidad
 * cuyas agrupaciones traen backtesting) dice «sin backtesting de las curvas (cubre 70 %: una agrupación tiene curva del usuario
 * o F sin backtesting honesto)»; sin cobertura o sin el dato (filas anteriores a la 06c), «sin backtesting de las curvas».
 */
export function textoEatM6(eat: number | null, cobertura: number | undefined, anio: number): string {
  if (eat !== null) return `Curvas dejando ${anio} fuera: EAT ${formatearDecimal(eat, 1)} pp`;
  if (cobertura === undefined || !(cobertura > 0)) return "sin backtesting de las curvas";
  return `sin backtesting de las curvas (cubre ${formatearDecimal(Math.round(cobertura * 100), 0)} %: una agrupación tiene curva del usuario o una candidata sin backtesting)`;
}

/** La prueba con el año anterior, rotulada «dentro de muestra» y con la EAT de M6 al lado. */
export function textoPruebaAnterior(
  pa: { anio: number; propuesto: number; real: number; desvio_pct: number | null; eat_m6: number | null; eat_m6_cobertura?: number },
  hastaPeriodo: string
): string {
  const mes = nombreMes(indiceMes(hastaPeriodo));
  const desvio = pa.desvio_pct === null ? "" : ` (${formatearPct(pa.desvio_pct)})`;
  const eat = textoEatM6(pa.eat_m6, pa.eat_m6_cobertura, pa.anio);
  return `A ${mes}-${pa.anio} el método habría dado ${unidades(pa.propuesto)}; el real fue ${unidades(pa.real)}${desvio} · dentro de muestra · ${eat}`;
}

/** Series del gráfico mensual de una fila: un trazo por año histórico y, discontinuos, el año en curso y el siguiente. */
export function seriesMensualesDeFila(d: Pick<FilaDetalleApi, "historico" | "anios">, anioEnCurso: number): SerieGrafico[] {
  const series: SerieGrafico[] = [];
  const meses = (valores: readonly number[]) => Array.from({ length: 12 }, (_, i) => valores[i] ?? null);
  for (const a of d.historico?.anios ?? []) {
    if (a.anio >= anioEnCurso) continue;
    const valores: (number | null)[] = Array<number | null>(12).fill(null);
    for (const m of a.meses) valores[Number(m.periodo.slice(5, 7)) - 1] = m.unidades;
    series.push({ clave: `anio-${a.anio}`, etiqueta: a.clase === "atipico" ? `${a.anio} (Niño)` : String(a.anio), valores, color: colorAnio(a.anio), trazo: a.clase === "atipico" ? "punteado" : "continuo", grosor: 1.75 });
  }
  for (const anio of [anioEnCurso, anioEnCurso + 1]) {
    const r = d.anios.find((x) => x.anio === anio);
    if (!r?.meses) continue;
    series.push({ clave: `proyectado-${anio}`, etiqueta: anio === anioEnCurso ? `${anio} (real + proyectado)` : `${anio} (proyectado)`, valores: meses(r.meses), color: colorAnio(anio), trazo: "discontinuo", grosor: 2.5 });
  }
  return series;
}

export type CeldaHistorico = { unidades: number; stock: number; quiebre: boolean; atipico: boolean; cobertura: number | null };

/** La tabla año × mes del histórico de la fila (cada año con las tiendas de su `M(Z)`); un mes sin dato queda `null`. */
export function tablaAnioMes(d: Pick<FilaDetalleApi, "historico">): { anio: number; clase: ClaseAnioFila; total: number; tiendas: string[]; meses: (CeldaHistorico | null)[] }[] {
  return (d.historico?.anios ?? []).map((a) => {
    const meses: (CeldaHistorico | null)[] = Array(12).fill(null);
    for (const m of a.meses) meses[Number(m.periodo.slice(5, 7)) - 1] = { unidades: m.unidades, stock: m.stock_fin, quiebre: m.quiebre, atipico: m.atipico, cobertura: m.cobertura };
    return { anio: a.anio, clase: a.clase, total: a.total, tiendas: a.tiendas, meses };
  });
}

export const ETIQUETA_CLASE: Record<ClaseAnioFila, string> = { normal: "Normal", atipico: "Niño", en_curso: "En curso" };

export const ETIQUETA_METODO: Record<AnioFilaApi["metodo"], string> = {
  avance: "Por avance de la curva",
  plan_anterior: "Total de la proyección cerrada anterior",
  crecimiento: "Base × crecimiento",
  apertura: "Por venta esperada y referente",
  avance_propio: "Por su propio avance",
  maduro_propio: "Total maduro × crecimiento",
  cierre: "Cierre de tienda",
  sin_propuesta: "Sin propuesta",
};

/** ¿Algún registro de la fila tiene un reparto con otra versión de curva (hay `meses_propuestos`)? */
export function hayCurvaNueva(f: Pick<FilaApi, "anios">): boolean {
  return f.anios.some((a) => a.meses_propuestos !== null && a.meses_propuestos !== undefined);
}

/** Cuántas filas de la línea tienen una curva nueva por aplicar. */
export function filasConCurvaNueva(filas: readonly Pick<FilaApi, "anios" | "tienda_id">[]): number {
  return filas.filter((f) => hayCurvaNueva(f)).length;
}

/** `curva_origen`: "DENIM HO v2 (100 %)" con los nombres que se conozcan. */
export function textoCurvaOrigen(origen: readonly { agrupacion_id: string; version: number; peso: number }[], nombres: ReadonlyMap<string, string>): string {
  if (origen.length === 0) return "sin curva vigente";
  return origen.map((o) => `${nombres.get(o.agrupacion_id) ?? "agrupación"} v${o.version} (${formatearDecimal(o.peso * 100, 0)} %)`).join(" + ");
}

// ─── Tiendas nuevas y cierres ───

/** De dónde sale la composición de una tienda nueva, en una frase. */
export function textoComposicion(t: Pick<TiendaProyeccionApi, "origen_composicion" | "referente">): string {
  if (t.origen_composicion === "referente" && t.referente) return `Composición de ${t.referente.codigo} · ${t.referente.nombre}`;
  if (t.origen_composicion === "propia") return "Composición propia de la tienda";
  return "Composición promedio de las mismas tiendas (sin referente)";
}

/** Qué es la «otra cifra» de una tienda según el método con que se propuso. */
export function etiquetaReferenciaAlternativa(metodo: AnioFilaApi["metodo"]): string {
  switch (metodo) {
    case "avance_propio":
    case "maduro_propio":
      return "Por venta esperada y referente";
    case "apertura":
      return "Por su propio avance";
    case "plan_anterior":
      return "Por avance de la curva";
    default:
      return "Cifra alternativa";
  }
}

/** Etiqueta del bloque de una tienda en un año. */
export function etiquetaBloqueTienda(t: Pick<TiendaProyeccionApi, "bloque" | "subbloque" | "anio">): string {
  if (t.bloque === "cierres") return `Cierre en ${t.anio}`;
  return t.subbloque === "nuevas_anterior" ? `Nueva del año anterior en ${t.anio}` : `Apertura en ${t.anio}`;
}

/** Los ratios del perfil de una apertura histórica: `×2.9 · ×1.4 · …` (el ritmo de cada mes frente al total maduro). */
export function textoPerfilApertura(ratios: readonly number[]): string {
  return ratios.map((r) => `×${formatearDecimal(r, 1)}`).join(" · ");
}

/** ¿La cifra de una fila de tienda fue fijada a mano? (las demás se escalan con el total de la tienda). */
export function filaFijada(r: Pick<AnioFilaApi, "decidido" | "origen"> | undefined): boolean {
  return r !== undefined && r.decidido !== null && r.origen === "manual";
}

/** Tiendas del bloque del año ordenadas: primero las que faltan por decidir. */
export function ordenarTiendas<T extends Pick<TiendaProyeccionApi, "anio" | "bloque" | "decidido" | "codigo">>(ts: readonly T[]): T[] {
  return [...ts].sort((a, b) => a.anio - b.anio || (a.bloque === b.bloque ? 0 : a.bloque === "nuevas" ? -1 : 1) || Number(a.decidido !== null) - Number(b.decidido !== null) || a.codigo.localeCompare(b.codigo));
}

// ─── Matriz ───

export const claveGenero = (n: NodoMatrizApi) => `g:${n.ids.genero_id ?? ""}`;
export const claveMundo = (n: NodoMatrizApi) => `m:${n.ids.genero_id ?? ""}:${n.ids.mundo_id ?? ""}`;

export function claveNodo(n: NodoMatrizApi): string {
  switch (n.nivel) {
    case "compania":
      return "c";
    case "genero":
      return claveGenero(n);
    case "mundo":
      return claveMundo(n);
    case "linea":
      return `l:${n.ids.genero_id ?? ""}:${n.ids.mundo_id ?? ""}:${n.ids.linea_id ?? ""}`;
    case "agrupacion_marca":
      return `a:${n.ids.genero_id ?? ""}:${n.ids.agrupacion_marca_id ?? ""}`;
  }
}

/** ¿Se ve el nodo con estos géneros y mundos plegados? Los desplegables son género y mundo. */
export function nodoVisible(n: NodoMatrizApi, plegados: ReadonlySet<string>): boolean {
  const g = `g:${n.ids.genero_id ?? ""}`;
  switch (n.nivel) {
    case "compania":
    case "genero":
      return true;
    case "mundo":
    case "agrupacion_marca":
      return !plegados.has(g);
    case "linea":
      return !plegados.has(g) && !plegados.has(`m:${n.ids.genero_id ?? ""}:${n.ids.mundo_id ?? ""}`);
  }
}

/** ¿El nodo se puede plegar? (los géneros y los mundos que tienen hijos). */
export function esPlegable(n: NodoMatrizApi): boolean {
  return n.nivel === "genero" || n.nivel === "mundo";
}

/** Las columnas de cierres se ocultan si son 0 en toda la matriz (ficha 07, paso 5). */
export function hayCierres(nodos: readonly NodoMatrizApi[], bloque: "en_curso" | "siguiente"): boolean {
  return nodos.some((n) => n[bloque].cierres > 0);
}

/** Pie de la matriz: «3 líneas de 41 · 6.4 % del total de 2026». */
export function textoPieMatriz(r: { lineas: number; lineas_total: number; porcentaje_total: number | null }, anioEnCurso: number): string {
  const pct = r.porcentaje_total === null ? "" : ` · ${formatearDecimal(r.porcentaje_total, 1)} % del total de ${anioEnCurso}`;
  return `${formatearNumero(r.lineas)} líneas de ${formatearNumero(r.lineas_total)}${pct}`;
}

// ─── Mensual ───

export type CeldaMes = { mes: number; valor: number | null; origen: OrigenMes };

/** Las doce celdas de un año de la vista mensual; un mes sin curva queda `null` (no 0). */
export function celdasDeAnio(a: FilaMensualApi["anios"][number]): CeldaMes[] {
  return Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, valor: a.meses[i] ?? null, origen: a.origen_meses[i] ?? "proyectado" }));
}

/** `real:9/proy:3`; `null` si el año no tiene meses (sin curva). */
export function textoOrigenMeses(a: FilaMensualApi["anios"][number]): string | null {
  if (a.meses.every((m) => m === null)) return null;
  const reales = a.origen_meses.filter((o) => o === "real").length;
  return `real:${reales}/proy:${12 - reales}`;
}

export const BLOQUES_MENSUAL = ["todas", "mismas", "nuevas", "cierres"] as const;
export type BloqueMensual = (typeof BLOQUES_MENSUAL)[number];
export const ETIQUETA_BLOQUE: Record<BloqueMensual, string> = { todas: "Todas", mismas: "Mismas tiendas", nuevas: "Tiendas nuevas", cierres: "Cierres" };

export function esBloqueMensual(v: unknown): v is BloqueMensual {
  return typeof v === "string" && (BLOQUES_MENSUAL as readonly string[]).includes(v);
}

/** Nombre del archivo de Excel: `proyeccion-2026-2027-matriz.xlsx`. */
export function nombreArchivoProyeccion(anioEnCurso: number, vista: "matriz" | "mensual" | "por-tienda"): string {
  return `proyeccion-${anioEnCurso}-${anioEnCurso + 1}-${vista}.xlsx`;
}

/** Nombre por defecto de una proyección nueva: «Proyección 2026–2027». */
export function nombrePorDefecto(anioEnCurso: number): string {
  return `Proyección ${anioEnCurso}–${anioEnCurso + 1}`;
}

/** Meses del año de `hasta` (enero hasta `hasta`), para elegir «Datos hasta»: solo se puede retroceder dentro del año en curso. */
export function mesesElegibles(ultimoMesCerrado: string): string[] {
  const anio = ultimoMesCerrado.slice(0, 4);
  const k = indiceMes(ultimoMesCerrado);
  return Array.from({ length: k }, (_, i) => `${anio}-${String(i + 1).padStart(2, "0")}`);
}

export { MESES_CORTOS };

// ─── 07k E2a: Historial, «Ir a su deshacer», «Ver cambios» y chip «Cambió desde…» (§12.4.1, §12.5) ───

const UUID_URL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `?lote=<id>` (decisión 439): el lote que «Ir a su deshacer» del Historial abre en «Ver lote» de la pestaña Aprobación. Solo un uuid; cualquier otra
 * cosa se ignora en silencio (`null`), igual que un id que no exista.
 */
export function leerLoteUrl(params: { get: (k: string) => string | null }): string | null {
  const v = params.get("lote");
  return v !== null && UUID_URL.test(v) ? v : null;
}

/** La página de Comparar (A5): subruta de Fotos, hereda el permiso del menú. */
export const RUTA_COMPARAR = "/planificacion/proyeccion/fotos/comparar";

/**
 * «Ver cambios» de la cabecera de la viva (§12.5.1): Comparar con `a` = la foto de referencia, `b` = la viva, `nivel = total` y solo lo que cambió.
 * `null` sin foto de referencia o si la foto de referencia es la viva (R6: no hay nada que comparar).
 */
export function enlaceVerCambios(viva: { id: string; foto_referencia: Pick<FotoReferenciaApi, "id" | "es_la_viva"> | null }): string | null {
  const f = viva.foto_referencia;
  if (f === null || f.es_la_viva) return null;
  const q = new URLSearchParams({ a: f.id, b: viva.id, nivel: "total", solo_cambios: "1" });
  return `${RUTA_COMPARAR}?${q.toString()}`;
}

/** El filtro del Historial: «Todos» (sin grupo) o uno de los cuatro grupos. */
export type FiltroHistorial = "todos" | GrupoEventoApi;

/** Los chips del filtro del Historial (§12.5.2), en este orden: Todos · Decisiones · Lotes · Cálculo · Fotos. */
export const FILTROS_HISTORIAL: readonly { id: FiltroHistorial; label: string }[] = [
  { id: "todos", label: "Todos" },
  ...(Object.keys(ETIQUETA_GRUPO_EVENTO) as GrupoEventoApi[]).map((g) => ({ id: g, label: ETIQUETA_GRUPO_EVENTO[g] })),
];

/** `GET …/eventos` de una página: con grupo (salvo «Todos») y con el cursor de la página anterior. */
export function urlEventos(proyeccionId: string, filtro: FiltroHistorial, cursor: string | null = null): string {
  const q = new URLSearchParams();
  if (filtro !== "todos") q.set("grupo", filtro);
  if (cursor) q.set("cursor", cursor);
  const consulta = q.toString();
  return `/api/proyeccion/proyecciones/${encodeURIComponent(proyeccionId)}/eventos${consulta ? `?${consulta}` : ""}`;
}

/** `GET …/filas/[filaId]/historial` (§12.3.3). */
export const urlHistorialFila = (proyeccionId: string, filaId: string): string =>
  `/api/proyeccion/proyecciones/${encodeURIComponent(proyeccionId)}/filas/${encodeURIComponent(filaId)}/historial`;

export const TEXTO_HISTORIAL_VACIO = "Todavía no hay cambios registrados en esta proyección.";

/**
 * Lo que movió un evento, en una línea: «2026 +350 u · 2027 −120 u» (Δ por año, sin los años en cero); en un lote, «1,840 filas · se ve en su lote»
 * (I4: el Δ no se suma en la lista). `null` si no hay nada que decir.
 */
export function textoMovimientoEvento(e: Pick<EventoApi, "cambios" | "delta_por_anio" | "lote">): string | null {
  if (e.delta_por_anio === null) {
    if (e.lote === null && e.cambios === null) return null;
    return e.cambios === null ? "Se ve en su lote" : `${plural(e.cambios, "fila", "filas")} · se ve en su lote`;
  }
  const conDelta = e.delta_por_anio.filter((d) => Math.round(d.delta_u) !== 0);
  if (conDelta.length === 0) return null;
  return conDelta.map((d) => `${d.anio} ${conSigno(d.delta_u)} u`).join(" · ");
}

/**
 * «Ir a su deshacer» (decisión 439). El servidor arma el enlace al lote de la viva; si el Historial es de una foto o del archivo anterior, el enlace a
 * Proyección conserva cuál (`foto=` o `proyeccion=`) para abrir el lote ahí. Los de la Mesa no cambian (la Mesa trabaja sobre la viva). Seguridad H1:
 * `null` si el enlace no es una ruta interna (`esEnlaceInterno`): entonces no se pinta.
 */
export function enlaceLoteEnContexto(enlace: string | null | undefined, contexto: { foto: string | null; proyeccion: string | null }): string | null {
  if (!esEnlaceInterno(enlace)) return null;
  if (!enlace.startsWith("/planificacion/proyeccion?")) return enlace;
  const [ruta, consulta] = enlace.split("?", 2);
  const q = new URLSearchParams(consulta);
  if (contexto.foto) q.set("foto", contexto.foto);
  else if (contexto.proyeccion) q.set("proyeccion", contexto.proyeccion);
  return `${ruta}?${q.toString()}`;
}

/**
 * El rótulo del enlace a un lote en el Historial (QA E2a H4): en la viva, «Ir a su deshacer» (decisión 439: el lote se deshace desde su historial de
 * lotes); en una foto o en el archivo anterior (`viva = false`) no hay nada que deshacer, solo «Ver su lote».
 */
export function textoEnlaceLote(viva: boolean): string {
  return viva ? "Ir a su deshacer" : "Ver su lote";
}

/** Un lado de un cambio del historial de una fila: «4,650 · A mano», «4,100 · Sin decidir» (vigente y cómo, §12.5.4). */
export function textoEstadoCambio(e: Pick<EstadoDecisionApi, "vigente" | "decidido" | "origen">): string {
  return `${unidades(e.vigente)} · ${comoDecidido(e)}`;
}

/**
 * Una celda de «En las fotos» (§12.5.4): el vigente y cómo estaba decidido ese año en la foto; «no estaba» si la foto no tenía la fila (`por_anio = []`);
 * «—» si la tenía pero no ese año.
 */
export function celdaEnFoto(f: Pick<FilaEnFotoApi, "por_anio">, anio: number): string {
  if (f.por_anio.length === 0) return "no estaba";
  const a = f.por_anio.find((x) => x.anio === anio);
  if (!a) return "—";
  const origen = a.origen === "propuesta" || a.origen === "manual" || a.origen === "escalada" ? a.origen : null;
  return `${unidades(a.vigente)} · ${comoDecidido({ origen, decidido: a.decidido })}`;
}

/** El chip «Cambió desde nov-26» / «Nueva desde nov-26» de una fila de Por línea (§12.5.4, decisión 435) y lo que dice su `Ayuda`. */
export type ChipCambioFila = { tipo: "cambio" | "nueva"; texto: string; lineas: string[] };

/**
 * El chip de una fila a partir de sus registros (`vigente_foto` de `GET …/lineas`, R30). Sin foto (`foto = null`) o sin ningún registro con
 * `vigente_foto` (la foto es la viva, o no es la viva): nada. Si la clave no estaba en la foto en ningún año: «Nueva desde nov-26». Si en algún año el
 * vigente de hoy difiere (redondeado) del de la foto: «Cambió desde nov-26», con una línea por año que cambió («2026 · nov-26: 4,300 → hoy 4,650 (+350
 * u)»; «2027 · no estaba en nov-26 → hoy 1,200» si ese año no estaba). Si nada cambió, nada.
 */
export function chipCambioFila(registros: readonly Pick<AnioFilaApi, "anio" | "vigente" | "decidido" | "propuesto" | "vigente_foto">[], foto: { periodo: string } | null): ChipCambioFila | null {
  if (foto === null) return null;
  const comparables = registros.filter((r) => r.vigente_foto !== undefined).sort((a, b) => a.anio - b.anio);
  if (comparables.length === 0) return null;
  const mes = mesCorto(foto.periodo);
  const hoyDe = (r: (typeof comparables)[number]) => Math.round(r.vigente ?? r.decidido ?? r.propuesto ?? 0);
  if (comparables.every((r) => r.vigente_foto === null)) {
    return { tipo: "nueva", texto: `Nueva desde ${mes}`, lineas: [`No estaba en la foto de ${mes}.`, ...comparables.map((r) => `${r.anio} · hoy ${formatearNumero(hoyDe(r))}`)] };
  }
  const lineas: string[] = [];
  for (const r of comparables) {
    const hoy = hoyDe(r);
    if (r.vigente_foto === null || r.vigente_foto === undefined) {
      lineas.push(`${r.anio} · no estaba en ${mes} → hoy ${formatearNumero(hoy)}`);
      continue;
    }
    const antes = Math.round(r.vigente_foto);
    if (antes !== hoy) lineas.push(`${r.anio} · ${mes}: ${formatearNumero(antes)} → hoy ${formatearNumero(hoy)} (${conSigno(hoy - antes)} u)`);
  }
  return lineas.length === 0 ? null : { tipo: "cambio", texto: `Cambió desde ${mes}`, lineas };
}

// ─── 07k E2b: Deshacer y Rehacer (§12.4, §12.5.2 a §12.5.4) ───

/** `POST /api/proyeccion/eventos/[eventoId]/deshacer` (§12.3.4). */
export const urlDeshacer = (eventoId: string): string => `/api/proyeccion/eventos/${encodeURIComponent(eventoId)}/deshacer`;

/** Tope de la nota del deshacer (el servidor lo valida igual). */
export const MAX_NOTA_DESHACER = 300;

/**
 * El cuerpo de `POST …/deshacer`: la simulación sin huella ni nota; la confirmación con la huella de la vista previa y la nota recortada (sin nota si
 * quedó vacía). Nunca manda más de `MAX_NOTA_DESHACER` caracteres.
 */
export function cuerpoDeshacer(simular: boolean, huella?: string | null, nota?: string | null): DeshacerCuerpo {
  if (simular) return { simular: true };
  const n = (nota ?? "").trim().slice(0, MAX_NOTA_DESHACER);
  return { simular: false, ...(huella ? { huella } : {}), ...(n ? { nota: n } : {}) };
}

/** «Deshacer» o «Rehacer» (rehacer = deshacer un deshacer, §12.4.1). */
export const verboDeshacer = (esRehacer: boolean): "Deshacer" | "Rehacer" => (esRehacer ? "Rehacer" : "Deshacer");

/**
 * El botón de un evento en el Historial (§12.5.2): «Deshacer» o «Rehacer» si es deshacible y se mira la viva; `null` si no (una foto, E2a o un evento
 * que no se deshace: ahí va la frase del porqué en gris).
 */
export function botonDeshacerEvento(e: Pick<EventoApi, "deshacible" | "es_rehacer">, viva: boolean): "Deshacer" | "Rehacer" | null {
  return viva && e.deshacible ? verboDeshacer(e.es_rehacer) : null;
}

/** La insignia de un evento deshecho (§12.5.2): «Deshecho por Ana el 5-dic». */
export function textoDeshechoPor(d: { usuario_nombre: string; created_at: string } | null): string | null {
  if (d === null) return null;
  const dia = diaMesCortoLima(d.created_at);
  return `Deshecho por ${d.usuario_nombre || "Automática"}${dia ? ` el ${dia}` : ""}`;
}

/**
 * Un lado de la vista previa (§12.5.3): «4,300 · A mano» o, si vuelve a quedar sin decidir, «sin decidir (propuesta de hoy: 4,100)» (la propuesta es la
 * de hoy, que puede no ser la que había: riesgo 5 de §12.8).
 */
export function textoEstadoDeshacer(e: Pick<EstadoDecisionApi, "vigente" | "decidido" | "origen">): string {
  if (e.decidido === null || e.origen === null) return e.vigente === null ? "sin decidir" : `sin decidir (propuesta de hoy: ${unidades(e.vigente)})`;
  return textoEstadoCambio(e);
}

/** Una línea «ahora → vuelve a» de una unidad; `etiqueta` es el nombre de la fila en las unidades de tienda (en una base, el nombre ya va arriba). */
export type LineaDeshacer = { etiqueta: string | null; ahora: string; vuelve: string };

/**
 * Lo que dice una unidad restaurable (§12.5.3): una línea por registro y, si la hay, la del total de la tienda; `extra` dice qué más pasa en la tienda:
 * «y se reescalan 4 filas de la tienda» (`reescalar`) o «el total de la tienda vuelve a 1,200; las demás filas no cambian» (`mover`).
 */
export function lineasUnidadDeshacer(u: UnidadDeshacerApi): { lineas: LineaDeshacer[]; extra: string | null } {
  const deTienda = u.forma !== "base";
  const lineas: LineaDeshacer[] = u.registros.map((r) => ({ etiqueta: deTienda ? r.nombre : null, ahora: textoEstadoDeshacer(r.ahora), vuelve: textoEstadoDeshacer(r.vuelve_a) }));
  if (u.total_tienda && u.forma !== "mover") lineas.push({ etiqueta: "Total de la tienda", ahora: textoEstadoDeshacer(u.total_tienda.ahora), vuelve: textoEstadoDeshacer(u.total_tienda.vuelve_a) });
  let extra: string | null = null;
  if (u.forma === "mover" && u.total_tienda) {
    const v = u.total_tienda.vuelve_a;
    extra = `el total de la tienda vuelve a ${v.decidido === null ? textoEstadoDeshacer(v) : unidades(v.vigente)}; las demás filas no cambian`;
  } else if (u.forma === "reescalar" && u.reescala_filas > 0) {
    extra = `y se ${u.reescala_filas === 1 ? "reescala" : "reescalan"} ${plural(u.reescala_filas, "fila", "filas")} de la tienda`;
  }
  return { lineas, extra };
}

/** Cuántas decisiones vuelven atrás: cada registro listado y cada total de tienda (las escaladas que se reescalan no cuentan, no se listan). */
export function decisionesQueSeRestauran(restaurables: readonly UnidadDeshacerApi[]): number {
  return restaurables.reduce((n, u) => n + u.registros.length + (u.total_tienda ? 1 : 0), 0);
}

/** «Se restauran 3 decisiones» / «Se restaura 1 decisión». */
export function tituloRestaurables(n: number): string {
  return n === 1 ? "Se restaura 1 decisión" : `Se restauran ${formatearNumero(n)} decisiones`;
}

/** «No se pueden restaurar 2» / «No se puede restaurar 1». */
export function tituloNoRestaurables(k: number): string {
  return k === 1 ? "No se puede restaurar 1" : `No se pueden restaurar ${formatearNumero(k)}`;
}

/** El motivo de una pieza que no vuelve (§12.4.3), en pocas palabras; la frase completa la pone el servidor en `texto`. */
export const ETIQUETA_MOTIVO_NO_RESTAURABLE: Record<MotivoNoRestaurable, string> = {
  cambiado_despues: "Cambió después",
  inactivo: "Ya no está activo",
  bajo_vendido: "Quedaría bajo lo vendido",
  regla: "Lo impide una regla",
};

/**
 * Quién y cuándo lo cambió después, si la frase del servidor no lo dice ya: «Lo dejó así Ana · hoy 20:12». `null` sin nombre o si `texto` ya lo
 * nombra (el servidor lo incluye cuando hubo un cambio posterior con evento).
 */
export function quienCuandoNoRestaurable(n: Pick<NoRestaurableApi, "texto" | "por" | "cuando">, hoy: string): string | null {
  if (!n.por || n.texto.includes(n.por)) return null;
  return `Lo dejó así ${n.por}${n.cuando ? ` · ${momentoCorto(n.cuando, hoy)}` : ""}`;
}

/** El Δ por año de lo que se restaura: «2026 −350 u · 2027 +120 u»; «Los totales no cambian» si todo es 0 o no hay años. */
export function textoDeltaDeshacer(delta: ResumenDeshacerApi["delta_por_anio"]): string {
  const con = delta.filter((d) => Math.round(d.delta_u) !== 0);
  if (con.length === 0) return "Los totales no cambian";
  return con.map((d) => `${d.anio} ${conSigno(d.delta_u)} u`).join(" · ");
}

/** La frase con cero restaurables (§12.5.3, paso 4); el botón queda deshabilitado. */
export const TEXTO_NADA_QUE_DESHACER = "Nada que deshacer: todo cambió después.";

/**
 * QA E2b N2: el aviso cuando, al confirmar, llega `nada_que_deshacer` y el modal vuelve a simular solo. El mensaje del servidor es el mismo que el
 * cuerpo (`TEXTO_NADA_QUE_DESHACER`) y saldría dos veces: en su lugar se dice que la proyección cambió.
 */
export function textoCambioMientrasMirabas(esRehacer: boolean): string {
  return `La proyección cambió mientras mirabas: esto es lo que se puede ${esRehacer ? "rehacer" : "deshacer"} ahora.`;
}

/**
 * El aviso al volver a simular sola tras un error al confirmar (`vista_previa_vieja`, `datos_cambiaron`, `nada_que_deshacer`): el mensaje del
 * servidor, salvo que repita la frase de «nada que deshacer» (QA E2b N2).
 */
export function avisoTrasResimularDeshacer(codigo: string | null, mensaje: string, esRehacer: boolean): string {
  return codigo === "nada_que_deshacer" || mensaje.trim() === TEXTO_NADA_QUE_DESHACER ? textoCambioMientrasMirabas(esRehacer) : mensaje;
}

/** Seguridad H3: la vista previa de un cambio que pasa de los topes de la función (`demasiado_grande`). */
export const TEXTO_DEMASIADO_GRANDE = "Este cambio es demasiado grande para deshacerlo de una vez. Corrige las cifras a mano o pide ayuda a soporte.";

/**
 * ¿Se puede confirmar? Hay vista previa con algo que restaurar, no es demasiado grande (Seguridad H3), no se está enviando ni simulando y el último
 * error al confirmar no lo impide (`bloqueado`: p. ej. `ya_deshecho`, QA H4).
 */
export function puedeConfirmarDeshacer(sim: Pick<SimulacionDeshacerApi, "restaurables"> & Partial<Pick<SimulacionDeshacerApi, "demasiado_grande">> | null, ocupado: boolean, bloqueado = false): boolean {
  return sim !== null && sim.restaurables.length > 0 && sim.demasiado_grande !== true && !ocupado && !bloqueado;
}

/** Tras escribir (también con `repetida`, §12.5.3 paso 5). */
export function textoListoDeshacer(esRehacer: boolean): string {
  return `Listo: se ${esRehacer ? "rehízo" : "deshizo"}. El Flujo y las compras ya leen estas cifras.`;
}

/** Con `repetida` (un reintento del mismo usuario con la misma huella, I3): lo escribió el intento anterior, no se escribió dos veces. */
export const TEXTO_DESHACER_REPETIDA = "Ya se había guardado en tu intento anterior: no se escribió dos veces.";

/** Qué ofrece la pantalla ante un error de `POST …/deshacer`. */
export type AccionErrorDeshacer = "resimular" | "reintentar" | "ir_al_lote" | "ninguna";

/**
 * La reacción a un código de error de `POST …/deshacer` (§12.5.3, paso 6). `auto`: se vuelve a simular sola y lo explica (`vista_previa_vieja`,
 * `datos_cambiaron`: riesgo 4; y, al confirmar, `nada_que_deshacer`: algo cambió entre la vista previa y la confirmación, QA H4); `refrescar`: el
 * historial de abajo quedó viejo (`ya_deshecho`); `bloquea`: volver a confirmar no puede salir bien (ya deshecho, no deshacible, foto, perfil, demasiado
 * grande) y el botón queda deshabilitado. `reintentar` solo al confirmar, y solo cuando es seguro: `operacion_cruzada` no escribió nada y un corte de
 * red se reintenta con la MISMA huella (si el primero escribió, el servidor responde `repetida`).
 */
export function accionErrorDeshacer(codigo: string | null, alConfirmar: boolean): { accion: AccionErrorDeshacer; auto: boolean; refrescar: boolean; bloquea: boolean } {
  switch (codigo) {
    case "vista_previa_vieja":
    case "datos_cambiaron":
      return { accion: "resimular", auto: true, refrescar: false, bloquea: false };
    case "nada_que_deshacer":
      return alConfirmar ? { accion: "resimular", auto: true, refrescar: false, bloquea: false } : { accion: "ninguna", auto: false, refrescar: false, bloquea: false };
    case "operacion_cruzada":
      return { accion: alConfirmar ? "reintentar" : "resimular", auto: false, refrescar: false, bloquea: false };
    case "usar_deshacer_del_lote":
      return { accion: "ir_al_lote", auto: false, refrescar: false, bloquea: true };
    case "ya_deshecho":
      return { accion: "ninguna", auto: false, refrescar: true, bloquea: true };
    case "perfil_no_valido":
    case "no_es_viva":
    case "no_deshacible":
    case "demasiado_grande":
    case "evento_no_encontrado":
      return { accion: "ninguna", auto: false, refrescar: false, bloquea: true };
    case "calculo_en_curso":
    case "payload_invalido":
    case "meses_descuadrados":
    case "tienda_descuadrada":
      return { accion: "resimular", auto: false, refrescar: false, bloquea: false };
    default:
      // Sin conexión, tiempo agotado u otro error sin código: al confirmar, reintentar con la misma huella es seguro (idempotencia, I3).
      return { accion: alConfirmar ? "reintentar" : "resimular", auto: false, refrescar: false, bloquea: false };
  }
}

/**
 * QA H6: los códigos que, al simular, no son un fallo sino información (no hay nada que deshacer, o es de una foto): se muestran tal cual, en tono
 * informativo y sin «No se pudo ver qué se puede deshacer:».
 */
export function esInformativoDeshacer(codigo: string | null): boolean {
  return codigo === "nada_que_deshacer" || codigo === "no_es_viva";
}

/** El rótulo del botón de cada acción de error. */
export const ETIQUETA_ACCION_ERROR_DESHACER: Record<Exclude<AccionErrorDeshacer, "ninguna">, string> = {
  resimular: "Volver a simular",
  reintentar: "Reintentar",
  ir_al_lote: "Ir a su deshacer",
};

/** El `enlace` del cuerpo de `409 usar_deshacer_del_lote` (decisión 439), solo si es una ruta interna; `null` si no viene o no lo es. */
export function enlaceLoteDeError(detalle: Record<string, unknown> | null | undefined): string | null {
  const e = detalle?.enlace;
  return typeof e === "string" && esEnlaceInterno(e) ? e : null;
}

/**
 * En el detalle de la fila (§12.5.4), los cambios que llevan el botón «Deshacer» / «Rehacer»: el último cambio (`es_ultimo`) cuyo evento es deshacible,
 * uno solo por evento (el más nuevo, mirando primero los de la fila y después los del total de su tienda), y nada si no se puede (`permitido = false`:
 * una foto, el archivo anterior o la proyección bloqueada).
 */
export function cambiosConDeshacer(h: Pick<HistorialFilaApi, "cambios" | "cambios_tienda">, permitido: boolean): Set<string> {
  const ids = new Set<string>();
  if (!permitido) return ids;
  const vistos = new Set<string>();
  for (const c of [...h.cambios, ...h.cambios_tienda]) {
    if (!c.es_ultimo || !c.evento?.deshacible || vistos.has(c.evento.id)) continue;
    vistos.add(c.evento.id);
    ids.add(c.id);
  }
  return ids;
}

/** El evento a deshacer desde un cambio de la fila: su id y si es un rehacer. `null` sin evento. */
export function eventoDeCambio(c: Pick<CambioApi, "evento">): { id: string; esRehacer: boolean } | null {
  return c.evento ? { id: c.evento.id, esRehacer: c.evento.es_rehacer } : null;
}

/** Lo que se escribió, tras confirmar: «Volvieron 3 registros y 1 total de tienda · 2026 −350 u». */
export function textoResumenDeshecho(r: ResumenDeshacerApi): string {
  const partes = [plural(r.registros, "registro", "registros"), ...(r.tiendas > 0 ? [plural(r.tiendas, "total de tienda", "totales de tienda")] : [])];
  const verbo = r.registros + r.tiendas === 1 ? "Volvió" : "Volvieron";
  return `${verbo} ${partes.join(" y ")} · ${textoDeltaDeshacer(r.delta_por_anio)}`;
}
