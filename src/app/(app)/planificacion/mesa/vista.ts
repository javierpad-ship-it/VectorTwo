import type { TonoBadge } from "@/components/ui/badge";
import { fechaCorta, fechaHora, MESES, porcentaje, unidades } from "@/components/direccion/formato";
import { formatearDecimal } from "@/lib/formato";
import { mixEfectivo, unidadesPorMix } from "@/lib/mesa/mix";
import { escalaBonita } from "@/lib/reportes/histograma";
import type {
  AgrupacionLaminaApi,
  AperturaApi,
  AvisoMesa,
  EstadoLamina,
  Fuente,
  GrupoPantalla,
  LaminaDetalleApi,
  LaminaResumenApi,
  MesaApi,
  CorridaResumenApi,
  OpcionesMesaApi,
  TiendaLaminaApi,
} from "@/lib/mesa/tipos-api";

/**
 * Vista pura de la «Mesa de decisión anual» (ficha 07j, §4.1 a §4.5): filtros en la URL, lista, KPIs, la lámina con sus ajustes en vivo (tabla por
 * tienda, bloque de decisión, mix por agrupación), los cuerpos de ajustar / aprobar / retirar y los errores con su acción. Sin React ni red.
 *
 * Ningún texto fija años ni nombres de tienda: `{Y}`, `{Y+1}` y el nombre de la apertura salen de los datos (§3.5). El stock, las llegadas con
 * su ventana flotante y la ruta del Excel (E1b) tienen su vista en `vista-stock.ts`; las hojas del libro, en `src/lib/mesa/excel.ts`.
 */

// ─── Rutas ───

export const RUTA_MESA = "/planificacion/mesa";
export const RUTA_API_MESA = "/api/mesa";
export const URL_CORRIDAS = `${RUTA_API_MESA}/corridas`;
export const SIN_DATO = "—";

const MAX_Q = 80;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ─── Filtros (URL) ───

export const GRUPOS: readonly { id: GrupoPantalla; label: string }[] = [
  { id: "hombre", label: "Hombre" },
  { id: "mujer", label: "Mujer" },
  { id: "infantil", label: "Infantil" },
];

export const ESTADOS_FILTRO = ["todas", "pendientes", "aprobadas", "con_luis"] as const;
export type EstadoFiltro = (typeof ESTADOS_FILTRO)[number];
export const ETIQUETA_ESTADO_FILTRO: Record<EstadoFiltro, string> = { todas: "Todas", pendientes: "Pendientes", aprobadas: "Aprobadas", con_luis: "Con plan comercial" };

export const PESTANAS = ["mesa", "laminas", "corridas"] as const;
export type PestanaMesa = (typeof PESTANAS)[number];

export type FiltrosMesa = {
  /** `null` = el año de `k'` (lo decide el servidor). */
  anio: number | null;
  grupo: GrupoPantalla;
  estado: EstadoFiltro;
  mundo: string | null;
  q: string;
  /** Slug de la lámina abierta. */
  lamina: string | null;
  /** Proyección en trabajo mirada; `null` = la más reciente (la del servidor). */
  proyeccion: string | null;
  pestana: PestanaMesa;
  /** E1c (§4.4): GML resaltado en el desglose de la lámina abierta (viene de la búsqueda). */
  gml: string | null;
  /** E1c (§4.4): `lamina-propia` abre directamente el diálogo «Darle lámina propia» del GML de `gml`. */
  accion: AccionUrlMesa | null;
  /**
   * 07k E2a (decisión 439): `escritura=<lote_id>` abre el historial de escrituras con esa escritura resaltada (es a donde lleva «Ir a su deshacer» del
   * Historial de Proyección). Solo un uuid; un id que no esté en el historial se ignora en silencio.
   */
  escritura: string | null;
};

export const ACCIONES_URL = ["lamina-propia"] as const;
export type AccionUrlMesa = (typeof ACCIONES_URL)[number];

export const FILTROS_DEFECTO: FiltrosMesa = { anio: null, grupo: "hombre", estado: "todas", mundo: null, q: "", lamina: null, proyeccion: null, pestana: "mesa", gml: null, accion: null, escritura: null };

const esUno = <T extends string>(lista: readonly T[], v: string | null): v is T => v !== null && (lista as readonly string[]).includes(v);

function anioDe(v: string | null): number | null {
  if (v === null || !/^\d{4}$/.test(v)) return null;
  const n = Number(v);
  return n >= 2024 && n <= 2100 ? n : null;
}

export function leerFiltrosUrl(params: { get: (k: string) => string | null }): FiltrosMesa {
  const grupo = params.get("grupo");
  const estado = params.get("estado");
  const pestana = params.get("pestana");
  const lamina = params.get("lamina");
  const mundo = params.get("mundo");
  const proyeccion = params.get("proyeccion");
  const gml = params.get("gml");
  const accion = params.get("accion");
  const escritura = params.get("escritura");
  const gmlValido = lamina !== null && gml !== null && UUID.test(gml) ? gml : null;
  return {
    anio: anioDe(params.get("anio")),
    grupo: esUno(GRUPOS.map((g) => g.id), grupo) ? grupo : "hombre",
    estado: esUno(ESTADOS_FILTRO, estado) ? estado : "todas",
    mundo: mundo !== null && mundo.trim() !== "" && mundo.length <= 80 ? mundo : null,
    q: (params.get("q") ?? "").slice(0, MAX_Q),
    lamina: lamina !== null && lamina.length <= 80 && SLUG.test(lamina) ? lamina : null,
    proyeccion: proyeccion !== null && UUID.test(proyeccion) ? proyeccion : null,
    pestana: esUno(PESTANAS, pestana) ? pestana : "mesa",
    gml: gmlValido,
    accion: gmlValido !== null && esUno(ACCIONES_URL, accion) ? accion : null,
    escritura: escritura !== null && UUID.test(escritura) ? escritura : null,
  };
}

/** La query de la página (sin `?`), en orden fijo y sin los valores por defecto: así un enlace a una lámina se comparte tal cual. */
export function consultaPagina(f: FiltrosMesa): string {
  const q = new URLSearchParams();
  if (f.anio !== null) q.set("anio", String(f.anio));
  if (f.grupo !== "hombre") q.set("grupo", f.grupo);
  if (f.estado !== "todas") q.set("estado", f.estado);
  if (f.mundo) q.set("mundo", f.mundo);
  if (f.q.trim() !== "") q.set("q", f.q);
  if (f.lamina) q.set("lamina", f.lamina);
  if (f.proyeccion) q.set("proyeccion", f.proyeccion);
  if (f.pestana !== "mesa") q.set("pestana", f.pestana);
  if (f.lamina && f.gml) {
    q.set("gml", f.gml);
    if (f.accion) q.set("accion", f.accion);
  }
  if (f.escritura) q.set("escritura", f.escritura);
  return q.toString();
}

/**
 * Aplica un cambio y deja los filtros coherentes: al cambiar de grupo se quitan el mundo y la lámina (son de otro grupo); al cambiar de año, también
 * la proyección (las proyecciones en trabajo son de cada año). El año de `k'` no se escribe en la URL.
 */
export function aplicarCambio(f: FiltrosMesa, cambio: Partial<FiltrosMesa>, anioActual: number | null = null): FiltrosMesa {
  const n: FiltrosMesa = { ...f, ...cambio };
  if ("grupo" in cambio && n.grupo !== f.grupo) {
    n.mundo = null;
    n.lamina = null;
  }
  if ("anio" in cambio && n.anio !== f.anio) {
    n.lamina = null;
    n.proyeccion = null;
    n.mundo = null;
  }
  if (n.anio !== null && n.anio === anioActual) n.anio = null;
  // El GML resaltado y la acción son de la lámina abierta: al cambiar de lámina (sin decir otro GML) se quitan.
  if (n.lamina !== f.lamina && !("gml" in cambio)) {
    n.gml = null;
    n.accion = null;
  }
  if (n.lamina === null || n.gml === null) n.accion = null;
  if (n.lamina === null) n.gml = null;
  n.q = n.q.slice(0, MAX_Q);
  return n;
}

export const hayFiltrosLista = (f: FiltrosMesa): boolean => f.estado !== "todas" || f.mundo !== null || f.q.trim() !== "";
export const limpiarFiltrosLista = (f: FiltrosMesa): FiltrosMesa => ({ ...f, estado: "todas", mundo: null, q: "" });

// ─── URLs de la API ───

function conConsulta(base: string, q: URLSearchParams): string {
  const s = q.toString();
  return s === "" ? base : `${base}?${s}`;
}

export function urlOpciones(f: Pick<FiltrosMesa, "anio">): string {
  const q = new URLSearchParams();
  if (f.anio !== null) q.set("anio", String(f.anio));
  return conConsulta(`${RUTA_API_MESA}/opciones`, q);
}

/**
 * La lista y los KPIs del grupo. Los filtros de la lista (estado, mundo, búsqueda) NO van a la API: se aplican en el navegador sobre la lista del
 * grupo (`filtrarLista`), así los KPIs son siempre los del grupo, la búsqueda responde al escribir y no se relee nada al filtrar.
 */
export function urlMesa(f: Pick<FiltrosMesa, "anio" | "grupo" | "proyeccion">): string {
  const p = new URLSearchParams();
  if (f.anio !== null) p.set("anio", String(f.anio));
  p.set("grupo", f.grupo);
  if (f.proyeccion) p.set("proyeccion", f.proyeccion);
  return conConsulta(RUTA_API_MESA, p);
}

export function urlLamina(f: Pick<FiltrosMesa, "anio" | "lamina" | "proyeccion">, comparar = false): string | null {
  if (!f.lamina) return null;
  const p = new URLSearchParams();
  if (f.anio !== null) p.set("anio", String(f.anio));
  if (f.proyeccion) p.set("proyeccion", f.proyeccion);
  if (comparar) p.set("comparar", "vigente");
  return conConsulta(`${RUTA_API_MESA}/laminas/${encodeURIComponent(f.lamina)}`, p);
}

export function urlEstado(f: Pick<FiltrosMesa, "anio" | "grupo">): string {
  const p = new URLSearchParams();
  if (f.anio !== null) p.set("anio", String(f.anio));
  p.set("grupo", f.grupo);
  return conConsulta(`${RUTA_API_MESA}/estado`, p);
}

export function urlVersiones(laminaId: string, anio: number | null): string {
  const p = new URLSearchParams();
  if (anio !== null) p.set("anio", String(anio));
  return conConsulta(`${RUTA_API_MESA}/laminas/${encodeURIComponent(laminaId)}/versiones`, p);
}

export const urlAccionLamina = (laminaId: string, accion: "ajustes" | "aprobar" | "retirar" | "lamina-propia"): string => `${RUTA_API_MESA}/laminas/${encodeURIComponent(laminaId)}/${accion}`;

// ─── Formato ───

/** `2026-11-01` → `nov-26`. */
export function mesCorto(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return SIN_DATO;
  return `${MESES[Number(iso.slice(5, 7)) - 1] ?? "?"}-${iso.slice(2, 4)}`;
}

export const u = (n: number | null | undefined): string => unidades(n);

/** Variación relativa en % (`valor ÷ base − 1`); `null` si no hay base. */
export function variacion(valor: number | null | undefined, base: number | null | undefined): number | null {
  if (valor === null || valor === undefined || base === null || base === undefined || base <= 0) return null;
  return (valor / base - 1) * 100;
}

export const pctVar = (valor: number | null | undefined, base: number | null | undefined): string => porcentaje(variacion(valor, base));

/** Fracción del servidor (0,12 = +12 %) a % para `porcentaje`. */
export function fraccionAPorcentaje(n: number | null | undefined): number | null {
  return n === null || n === undefined || !Number.isFinite(n) ? null : n * 100;
}

export const textoMix = (n: number | null | undefined): string => (n === null || n === undefined || !Number.isFinite(n) ? SIN_DATO : `${formatearDecimal(n, 1)} %`);

// ─── Lista ───

export type Chip = { texto: string; tono: TonoBadge };

/** Pendiente / Aprobada en texto (la spec solo distingue esas dos), con sufijo «con cambios» o «desactualizada» (§4.3, §5.3). */
export function chipEstado(e: EstadoLamina): Chip {
  switch (e) {
    case "pendiente":
      return { texto: "Pendiente", tono: "neutro" };
    case "con_ajustes":
      return { texto: "Pendiente · con ajustes", tono: "neutro" };
    case "aprobada":
      return { texto: "Aprobada", tono: "exito" };
    case "aprobada_con_cambios":
      return { texto: "Aprobada · con cambios sin aprobar", tono: "aviso" };
    case "desactualizada":
      return { texto: "Aprobada · desactualizada", tono: "alerta" };
  }
}

export const esAprobada = (e: EstadoLamina): boolean => e === "aprobada" || e === "aprobada_con_cambios" || e === "desactualizada";
export const esPendiente = (e: EstadoLamina): boolean => !esAprobada(e);

/** Minúsculas y sin tildes, para buscar «niñas» con «ninas». */
export const normalizarBusqueda = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Filtros de la lista (§4.3) sobre la lista del grupo, sin cambiar su orden (el de `ordenarLista` del servidor): estado, mundo y texto (título, mundo, GML). */
export function filtrarLista<T extends Pick<LaminaResumenApi, "estado" | "tiene_luis" | "mundo_id" | "titulo" | "mundo" | "gml_nombres">>(laminas: readonly T[], f: Pick<FiltrosMesa, "estado" | "mundo" | "q">): T[] {
  const q = normalizarBusqueda(f.q);
  return laminas.filter((l) => {
    if (f.estado === "pendientes" && !esPendiente(l.estado)) return false;
    if (f.estado === "aprobadas" && !esAprobada(l.estado)) return false;
    if (f.estado === "con_luis" && !l.tiene_luis) return false;
    if (f.mundo !== null && l.mundo_id !== f.mundo) return false;
    if (q !== "") {
      const textos = [l.titulo, l.mundo ?? "", ...l.gml_nombres].map(normalizarBusqueda);
      if (!textos.some((t) => t.includes(q))) return false;
    }
    return true;
  });
}

/** «2027 tiendas: C 2,497 · V 2,400 · L 2,300» (L solo si hay plan de Luis). */
export function lineaCifrasItem(l: Pick<LaminaResumenApi, "siguiente" | "tiene_luis">, anio: number): string {
  const partes = [`C ${u(l.siguiente.claudio)}`, `V ${u(l.siguiente.vector2)}`];
  if (l.tiene_luis) partes.push(`L ${u(l.siguiente.luis)}`);
  return `${anio + 1} tiendas: ${partes.join(" · ")}`;
}

/** La anterior de la lista y la siguiente pendiente (recorre la lista filtrada; vuelve al principio si no hay más abajo). */
export function vecinos(lista: readonly Pick<LaminaResumenApi, "id" | "estado">[], actual: string | null): { anterior: string | null; siguientePendiente: string | null } {
  const i = actual === null ? -1 : lista.findIndex((l) => l.id === actual);
  const anterior = i > 0 ? lista[i - 1].id : null;
  const orden = [...lista.slice(i + 1), ...lista.slice(0, Math.max(0, i))];
  const siguientePendiente = orden.find((l) => l.id !== actual && esPendiente(l.estado))?.id ?? null;
  return { anterior, siguientePendiente };
}

// ─── Aperturas y KPIs ───

/** El nombre de la apertura para los textos: el de la única apertura, varios unidos con « + », o «aperturas» si no hay ninguna. */
export function nombreApertura(aperturas: readonly Pick<AperturaApi, "tienda_id" | "nombre">[]): string {
  const nombres = [...new Map(aperturas.map((a) => [a.tienda_id, a.nombre])).values()];
  if (nombres.length === 0) return "aperturas";
  return nombres.join(" + ");
}


export type Kpi = { clave: string; titulo: string; valor: string };

/** KPIs del grupo (§4.2): aprobadas y las tres cifras de `Y+1` (tiendas actuales + apertura, siempre por separado). */
export function kpisMesa(m: Pick<MesaApi, "kpis">, anio: number, apertura: string): Kpi[] {
  const par = (p: [number, number]) => `${u(p[0])} + ${u(p[1])}`;
  return [
    { clave: "aprobadas", titulo: "Aprobadas", valor: `${m.kpis.aprobadas} / ${m.kpis.total}` },
    { clave: "claudio", titulo: `${anio + 1} motor · tiendas + ${apertura}`, valor: par(m.kpis.siguiente.claudio) },
    { clave: "vector2", titulo: `${anio + 1} Vector2 · tiendas + ${apertura}`, valor: par(m.kpis.siguiente.vector2) },
    { clave: "aprobado", titulo: `${anio + 1} aprobado · tiendas + ${apertura}`, valor: par(m.kpis.siguiente.aprobado) },
  ];
}

// ─── Fuentes ───

export const ETIQUETA_FUENTE: Record<Fuente, string> = { claudio: "Motor", vector2: "Vector2", luis: "Plan comercial", manual: "Otra cifra" };

// ─── La lámina: ediciones en vivo ───

/**
 * Lo escrito en pantalla y todavía no guardado. Una clave presente es una celda tocada: el texto vacío = «vuelve a la propuesta»; si falta, vale lo
 * guardado (`ajustado` del servidor). `siguiente` incluye las aperturas (por su `tienda_id`).
 */
export type Ediciones = {
  cierre: Readonly<Record<string, string>>;
  siguiente: Readonly<Record<string, string>>;
  mix: Readonly<Record<string, string>>;
};
export const SIN_EDICIONES: Ediciones = { cierre: {}, siguiente: {}, mix: {} };

/** Lo elegido en el bloque de decisión. */
export type Eleccion = { cierre: Fuente; siguiente: Fuente; manualCierre: string; manualSiguiente: string; nota: string };

export const MENSAJE_ENTERO = "Escribe un número entero de 0 en adelante.";
export const MENSAJE_PCT = "Escribe un porcentaje de 0 a 100 (un decimal).";
const MAX_TOTAL = 100_000_000;

/** Una celda de unidades: vacía = `null` (vuelve a la propuesta); admite separador de miles con coma o espacio. */
export function leerEntero(texto: string): { valor: number | null; error: string | null } {
  const t = texto.trim().replace(/[\s,]/g, "");
  if (t === "") return { valor: null, error: null };
  if (!/^\d+$/.test(t)) return { valor: null, error: MENSAJE_ENTERO };
  const n = Number(t);
  if (!Number.isSafeInteger(n) || n > MAX_TOTAL) return { valor: null, error: MENSAJE_ENTERO };
  return { valor: n, error: null };
}

/** Una celda del mix: vacía = `null` (se ajusta sola); admite coma o punto decimal; redondea a 0,1. */
export function leerPct(texto: string): { valor: number | null; error: string | null } {
  const t = texto.trim().replace(",", ".").replace(/\s*%$/, "");
  if (t === "") return { valor: null, error: null };
  if (!/^\d+(\.\d+)?$/.test(t)) return { valor: null, error: MENSAJE_PCT };
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 100) return { valor: null, error: MENSAJE_PCT };
  return { valor: Math.round(n * 10) / 10, error: null };
}

/** Elección inicial: la fuente aprobada o, si no hay, Claudio (§4.4). «Otra cifra» aprobada trae su valor. */
export function eleccionInicial(d: Pick<LaminaDetalleApi, "cierre" | "siguiente">): Eleccion {
  const fc = d.cierre.fuente_aprobada ?? "claudio";
  const fs = d.siguiente.fuente_aprobada ?? "claudio";
  return {
    cierre: fc,
    siguiente: fs,
    manualCierre: fc === "manual" && d.cierre.aprobado !== null ? String(d.cierre.aprobado) : "",
    manualSiguiente: fs === "manual" && d.siguiente.aprobado !== null ? String(d.siguiente.aprobado) : "",
    nota: "",
  };
}


export type CeldaViva = { propuesto: number | null; guardado: number | null; ajustado: number | null; final: number | null; texto: string; editada: boolean; cambiada: boolean; error: string | null };

function celda(propuesto: number | null, guardado: number | null, edicion: string | undefined): CeldaViva {
  if (edicion === undefined) {
    return { propuesto, guardado, ajustado: guardado, final: guardado ?? propuesto, texto: guardado === null ? "" : String(guardado), editada: false, cambiada: guardado !== null, error: null };
  }
  const { valor, error } = leerEntero(edicion);
  const ajustado = error ? guardado : valor;
  return { propuesto, guardado, ajustado, final: ajustado ?? propuesto, texto: edicion, editada: true, cambiada: ajustado !== null, error };
}

export type TiendaViva = {
  t: TiendaLaminaApi;
  /** Cierra en `Y`: suma en el cierre de `Y`, pero no en tiendas actuales de `Y+1` (su celda de `Y+1` no se edita). */
  cierraEnY: boolean;
  cierre: CeldaViva;
  siguiente: CeldaViva;
  /** `Y+1` frente al cierre de `Y` y frente al real de `Y−1`, en %, con lo que hay en pantalla. */
  vsCierre: number | null;
  vsAnterior: number | null;
};

export type AperturaViva = { a: AperturaApi; siguiente: CeldaViva; falta: boolean };

export type LaminaViva = {
  tiendas: TiendaViva[];
  aperturas: AperturaViva[];
  totales: {
    /** Σ de las tiendas actuales (sin aperturas; en `Y` cuentan las que cierran en `Y`, en `Y+1` no). */
    cierre: number;
    siguiente: number;
    /** Σ de los finales de las aperturas. */
    aperturas: number;
    /** Real de `Y−1` de las tiendas actuales (Σ de la historia). */
    anterior: number | null;
    /** Real de `Y` al corte de las tiendas actuales. */
    alCorte: number | null;
    /** «vs `Y−1`» del total, mismo periodo, sin la tienda nueva (fracción); `null` si no se puede calcular. */
    vsMismoPeriodo: number | null;
    totalSiguiente: number;
  };
  /** La opción Claudio de cada año (Σ por tienda con ajustes); `null` sin corrida (todas las tiendas sin propuesta ni ajuste). */
  claudio: { cierre: number | null; siguiente: number | null };
  /** Hay alguna celda con error de validación. */
  errores: boolean;
  /** Hay ajustes de tienda distintos de lo guardado. */
  tiendasSinGuardar: boolean;
  /** Alguna apertura no tiene cifra (ni ajuste ni Vector2): no se puede aprobar (I7). */
  faltaApertura: AperturaViva | null;
};

const IDX_ANTERIOR = 2; // historia = [Y−3, Y−2, Y−1, Y al corte]
const IDX_CORTE = 3;

function sumar(valores: readonly (number | null)[]): number | null {
  const v = valores.filter((x): x is number => x !== null);
  return v.length === 0 ? null : v.reduce((a, b) => a + b, 0);
}

/** Recalcula la tabla por tienda, sus totales y la opción Claudio con lo escrito en pantalla (§4.4.3: todo se recalcula en el navegador). */
export function laminaViva(d: Pick<LaminaDetalleApi, "tiendas" | "aperturas">, ed: Ediciones): LaminaViva {
  const todas: TiendaViva[] = d.tiendas.map((t) => {
    const cierre = celda(t.cierre.propuesto, t.cierre.ajustado, ed.cierre[t.tienda_id]);
    const siguiente = t.cierra_en_y ? celda(null, null, undefined) : celda(t.siguiente.propuesto, t.siguiente.ajustado, ed.siguiente[t.tienda_id]);
    return { t, cierraEnY: t.cierra_en_y, cierre, siguiente, vsCierre: variacion(siguiente.final, cierre.final), vsAnterior: variacion(siguiente.final, t.historia[IDX_ANTERIOR] ?? null) };
  });
  const tiendas = todas;
  const aperturas: AperturaViva[] = d.aperturas.map((a) => {
    const c = celda(a.vector2, a.ajustado, ed.siguiente[a.tienda_id]);
    return { a, siguiente: c, falta: c.final === null };
  });
  const sCierre = sumar(tiendas.map((x) => x.cierre.final));
  const sSiguiente = sumar(tiendas.filter((x) => !x.cierraEnY).map((x) => x.siguiente.final));
  // «vs Y−1» del total: Σ real al corte ÷ Σ mismo periodo de Y−1 (deducido de cada `vs_mismo_periodo`), solo tiendas con dato (sin la nueva).
  const conVs = tiendas.filter((x) => x.t.vs_mismo_periodo !== null && x.t.historia[IDX_CORTE] !== null && x.t.historia[IDX_CORTE] !== undefined && 1 + (x.t.vs_mismo_periodo ?? 0) > 0);
  const corteVs = conVs.reduce((s, x) => s + (x.t.historia[IDX_CORTE] ?? 0), 0);
  const antVs = conVs.reduce((s, x) => s + (x.t.historia[IDX_CORTE] ?? 0) / (1 + (x.t.vs_mismo_periodo ?? 0)), 0);
  const sAperturas = aperturas.reduce((s, x) => s + (x.siguiente.final ?? 0), 0);
  const errores = [...todas.flatMap((x) => [x.cierre, x.siguiente]), ...aperturas.map((x) => x.siguiente)].some((c) => c.error !== null);
  const tiendasSinGuardar = [...todas.flatMap((x) => [x.cierre, x.siguiente]), ...aperturas.map((x) => x.siguiente)].some((c) => c.editada && c.ajustado !== c.guardado);
  return {
    tiendas,
    aperturas,
    totales: {
      cierre: sCierre ?? 0,
      siguiente: sSiguiente ?? 0,
      aperturas: sAperturas,
      anterior: sumar(tiendas.filter((x) => !x.cierraEnY).map((x) => x.t.historia[IDX_ANTERIOR] ?? null)),
      alCorte: sumar(tiendas.map((x) => x.t.historia[IDX_CORTE] ?? null)),
      vsMismoPeriodo: antVs > 0 ? corteVs / antVs - 1 : null,
      totalSiguiente: (sSiguiente ?? 0) + sAperturas,
    },
    claudio: { cierre: sCierre, siguiente: sSiguiente },
    errores,
    tiendasSinGuardar,
    faltaApertura: aperturas.find((x) => x.falta) ?? null,
  };
}

/** «Volver a la propuesta»: vacía todas las celdas con ajuste (guardado o escrito); el mix no se toca. */
export function volverAPropuesta(d: Pick<LaminaDetalleApi, "tiendas" | "aperturas">, ed: Ediciones): Ediciones {
  const cierre: Record<string, string> = {};
  const siguiente: Record<string, string> = {};
  for (const t of d.tiendas) {
    if (t.cierre.ajustado !== null) cierre[t.tienda_id] = "";
    if (t.siguiente.ajustado !== null) siguiente[t.tienda_id] = "";
  }
  for (const a of d.aperturas) if (a.ajustado !== null) siguiente[a.tienda_id] = "";
  return { ...ed, cierre, siguiente };
}

/** «Volver al mix {Y}»: borra todas las fijadas. */
export function volverAlMixBase(d: Pick<LaminaDetalleApi, "agrupaciones">, ed: Ediciones): Ediciones {
  const mix: Record<string, string> = {};
  for (const a of d.agrupaciones) if (a.fijada) mix[a.agrupacion_marca_id] = "";
  return { ...ed, mix };
}

// ─── Mix por agrupación en vivo (§5.5) ───

/** Las fijadas efectivas (lo guardado con lo escrito encima). */
export function fijadasVivas(d: Pick<LaminaDetalleApi, "agrupaciones">, ed: Ediciones): { fijadas: Record<string, number>; errores: Record<string, string>; sinGuardar: boolean } {
  const fijadas: Record<string, number> = {};
  const errores: Record<string, string> = {};
  let sinGuardar = false;
  for (const a of d.agrupaciones) {
    const guardada = a.fijada ? a.mix : null;
    const e = ed.mix[a.agrupacion_marca_id];
    if (e === undefined) {
      if (guardada !== null) fijadas[a.agrupacion_marca_id] = guardada;
      continue;
    }
    const { valor, error } = leerPct(e);
    if (error) {
      errores[a.agrupacion_marca_id] = error;
      if (guardada !== null) fijadas[a.agrupacion_marca_id] = guardada;
      continue;
    }
    if (valor !== null) fijadas[a.agrupacion_marca_id] = valor;
    if (valor !== guardada) sinGuardar = true;
  }
  return { fijadas, errores, sinGuardar };
}

// La regla de mix y el reparto en enteros son los de `src/lib/mesa/mix.ts` (el mismo código que usa el servidor al aprobar, §3.6):
// `mixEfectivo` (fijadas quedan, libres escaladas a su base, libres de base 0 en 0; válido si suma 100 ± 0,05) y `unidadesPorMix` (mayor resto).

export type FilaAgrupacionViva = {
  a: AgrupacionLaminaApi;
  fijada: boolean;
  mix: number;
  unidades: number;
  texto: string;
  editada: boolean;
  error: string | null;
};

export type AgrupacionesVivas = {
  filas: FilaAgrupacionViva[];
  suma: number;
  valido: boolean;
  origen: "foto" | "vivo";
  totalUnidades: number;
  hayErrores: boolean;
  sinGuardar: boolean;
  /** Lámina de varios GML sin fijadas: cada GML con su propia composición [D6]. */
  porGml: boolean;
};

/**
 * La tabla de agrupaciones con lo que hay en pantalla. Sin nada editado se muestra lo del servidor (con aprobación vigente, el mix y las u de la
 * foto, I8); al editar algo pasa a «en vivo»: mix con la regla de §5.5 sobre la base de hoy y u por mayor resto sobre el total vigente en pantalla.
 * En una lámina de varios GML sin fijadas, el servidor reparte cada GML con su base [D6]: en vivo se escalan sus u al total nuevo.
 */
export function agrupacionesVivas(d: Pick<LaminaDetalleApi, "agrupaciones" | "venta_por_gml">, ed: Ediciones, total: number, enVivo: boolean): AgrupacionesVivas {
  const { fijadas, errores, sinGuardar } = fijadasVivas(d, ed);
  const hayFijadas = Object.keys(fijadas).length > 0;
  const porGml = d.venta_por_gml !== null && d.venta_por_gml.length > 1 && !hayFijadas;
  const texto = (a: AgrupacionLaminaApi) => ed.mix[a.agrupacion_marca_id] ?? (a.fijada ? formatearDecimal(a.mix, 1) : "");
  const editada = (a: AgrupacionLaminaApi) => ed.mix[a.agrupacion_marca_id] !== undefined;
  if (!enVivo) {
    const filas = d.agrupaciones.map((a) => ({ a, fijada: a.fijada, mix: a.mix, unidades: a.unidades_siguiente, texto: texto(a), editada: false, error: null }));
    const suma = filas.reduce((s, f) => s + f.mix, 0);
    const origen = d.agrupaciones.some((a) => a.origen_mix === "foto") ? "foto" : "vivo";
    return { filas, suma, valido: Math.abs(suma - 100) <= 0.05, origen, totalUnidades: filas.reduce((s, f) => s + f.unidades, 0), hayErrores: false, sinGuardar: false, porGml };
  }
  const base = new Map(d.agrupaciones.map((a) => [a.agrupacion_marca_id, a.mix_base]));
  const { mix, suma, valido } = mixEfectivo(base, fijadas);
  let uds: Map<string, number>;
  if (porGml) {
    const servidor = new Map(d.agrupaciones.map((a) => [a.agrupacion_marca_id, a.unidades_siguiente]));
    const sumaServidor = [...servidor.values()].reduce((a, b) => a + b, 0);
    uds = unidadesPorMix(total, sumaServidor > 0 ? servidor : mix);
  } else {
    uds = unidadesPorMix(total, mix);
  }
  const filas = d.agrupaciones.map((a) => ({
    a,
    fijada: a.agrupacion_marca_id in fijadas,
    mix: porGml && !hayFijadas && total > 0 ? ((uds.get(a.agrupacion_marca_id) ?? 0) / total) * 100 : (mix.get(a.agrupacion_marca_id) ?? 0),
    unidades: uds.get(a.agrupacion_marca_id) ?? 0,
    texto: texto(a),
    editada: editada(a),
    error: errores[a.agrupacion_marca_id] ?? null,
  }));
  return {
    filas,
    suma: porGml ? (total > 0 ? 100 : suma) : suma,
    valido: porGml ? true : valido,
    origen: "vivo",
    totalUnidades: filas.reduce((s, f) => s + f.unidades, 0),
    hayErrores: Object.keys(errores).length > 0,
    sinGuardar,
    porGml,
  };
}

// ─── Bloque de decisión (§4.4.2) ───

export type OpcionFuente = {
  fuente: Fuente;
  etiqueta: string;
  valor: number | null;
  habilitada: boolean;
  /** Por qué está deshabilitada o qué hay que saber de ella. */
  nota: string | null;
  /** % frente a la base (cierre: real de `Y−1`; `Y+1`: cierre Claudio). */
  pct: string;
  /** Solo en `Y+1`: % frente al real de `Y−1`. */
  pct2: string | null;
  /** Largo de la barra (0 a 1) frente a la mayor de las opciones. */
  barra: number;
};

export type ContextoTextos = { anio: number; apertura: string };

function notaLuis(d: Pick<LaminaDetalleApi, "luis">, clave: "cierre" | "siguiente", cifras: LaminaDetalleApi["cierre"], ctx: ContextoTextos): { habilitada: boolean; nota: string | null } {
  if (d.luis === null) return { habilitada: false, nota: "sin plan" };
  if (!d.luis.elegible) return { habilitada: false, nota: "referencia del grupo" };
  if (cifras.luis === null) return { habilitada: false, nota: "sin dato" };
  if (clave === "siguiente" && cifras.luis_nota === "no_consta_aperturas") return { habilitada: true, nota: `no consta si trae ${ctx.apertura}` };
  if (clave === "siguiente" && cifras.luis_nota === "incluye_aperturas_restadas") return { habilitada: true, nota: `se le restó ${ctx.apertura}` };
  return { habilitada: true, nota: null };
}

/** Las cuatro opciones de un año con su valor en pantalla, su % y si se pueden elegir. */
export function opcionesFuente(
  d: Pick<LaminaDetalleApi, "cierre" | "siguiente" | "luis">,
  viva: Pick<LaminaViva, "claudio" | "totales">,
  eleccion: Eleccion,
  clave: "cierre" | "siguiente",
  ctx: ContextoTextos
): OpcionFuente[] {
  const cifras = d[clave];
  const claudio = viva.claudio[clave];
  const manual = leerEntero(clave === "cierre" ? eleccion.manualCierre : eleccion.manualSiguiente).valor;
  const luis = notaLuis(d, clave, cifras, ctx);
  // Bases (unidades) del servidor; en `Y+1` la base es el cierre Claudio EN PANTALLA (con los ajustes que se escriben).
  const base = clave === "cierre" ? cifras.base_pct : viva.claudio.cierre;
  const anterior = clave === "siguiente" ? cifras.base_pct_anterior : null;
  const crudas: Omit<OpcionFuente, "pct" | "pct2" | "barra">[] = [
    { fuente: "claudio", etiqueta: "Motor", valor: claudio, habilitada: claudio !== null, nota: claudio === null ? "sin corrida" : "suma de tiendas con ajustes" },
    {
      fuente: "vector2",
      etiqueta: "Vector2",
      valor: cifras.vector2,
      habilitada: cifras.vector2 !== null,
      nota: cifras.vector2 === null ? "sin proyección en trabajo" : clave === "siguiente" ? `sin ${ctx.apertura}` : null,
    },
    { fuente: "luis", etiqueta: "Plan comercial", valor: luis.habilitada || d.luis !== null ? cifras.luis : null, habilitada: luis.habilitada, nota: luis.nota },
    { fuente: "manual", etiqueta: "Otra cifra", valor: manual, habilitada: true, nota: null },
  ];
  const mayor = Math.max(1, ...crudas.map((o) => o.valor ?? 0));
  return crudas.map((o) => ({
    ...o,
    pct: pctVar(o.valor, base),
    pct2: clave === "siguiente" ? pctVar(o.valor, anterior) : null,
    barra: o.valor === null ? 0 : Math.min(1, o.valor / mayor),
  }));
}

/** El valor de la fuente elegida en un año, con lo que hay en pantalla. */
export function valorElegido(opciones: readonly OpcionFuente[], fuente: Fuente): number | null {
  const o = opciones.find((x) => x.fuente === fuente);
  return o && o.habilitada ? o.valor : null;
}

/** ¿Lo elegido difiere de lo que trajo el servidor? (fuente u «otra cifra»): la base del mix pasa a «en vivo». */
export function eleccionCambio(inicial: Eleccion, e: Eleccion): boolean {
  return inicial.cierre !== e.cierre || inicial.siguiente !== e.siguiente || inicial.manualCierre !== e.manualCierre || inicial.manualSiguiente !== e.manualSiguiente;
}

/**
 * Total vigente de `Y+1` (base del mix, §5.3 y §5.5). Sin nada editado, el del servidor (con aprobación vigente, `d_siguiente.valor`); en vivo, la
 * fuente marcada (por defecto Claudio con ajustes) + las aperturas en pantalla.
 */
export function totalVigenteVivo(
  d: Pick<LaminaDetalleApi, "total_vigente_siguiente">,
  viva: Pick<LaminaViva, "claudio" | "totales">,
  opcionesSiguiente: readonly OpcionFuente[],
  eleccion: Eleccion,
  enVivo: boolean,
  ctx: ContextoTextos
): { valor: number; rotulo: string } {
  if (!enVivo) return d.total_vigente_siguiente;
  const elegido = valorElegido(opcionesSiguiente, eleccion.siguiente);
  const fuente = elegido === null ? "claudio" : eleccion.siguiente;
  const tiendas = elegido ?? viva.claudio.siguiente ?? 0;
  return { valor: tiendas + viva.totales.aperturas, rotulo: `${ETIQUETA_FUENTE[fuente]} ${ctx.anio + 1} tiendas + ${ctx.apertura} (en pantalla, sin guardar)` };
}

// ─── Validaciones y cuerpos ───

export const textoFuenteRequerida = (anio: number): string => `Elige de dónde sale la cifra de ${anio} y la de ${anio + 1}.`;
export const textoAperturaRequerida = (apertura: string, anio: number): string => `Escribe la cifra de ${apertura} ${anio + 1}: no hay Vector2 de donde tomarla.`;
export const TEXTO_VALOR_MANUAL = "Escribe la otra cifra.";
export const TEXTO_NOTA_REQUERIDA = "Con otra cifra (o al retirar) la nota es obligatoria: al menos 10 caracteres.";
export const textoMixInvalido = (suma: number, fijadas: number): string =>
  `El mix suma ${formatearDecimal(suma, 1)} %: debe sumar 100 %. Las agrupaciones que fijaste suman ${formatearDecimal(fijadas, 1)} %.`;
export const TEXTO_CELDAS_CON_ERROR = "Corrige las celdas marcadas antes de guardar.";

/** Por qué no se puede aprobar todavía (vacío = se puede). Los mismos textos que da el servidor (§3.5). */
export function motivosNoAprobar(a: {
  puedeEditar: boolean;
  viva: Pick<LaminaViva, "errores" | "faltaApertura">;
  mix: Pick<AgrupacionesVivas, "valido" | "suma" | "hayErrores" | "filas">;
  opcionesCierre: readonly OpcionFuente[];
  opcionesSiguiente: readonly OpcionFuente[];
  eleccion: Eleccion;
  ctx: ContextoTextos;
}): string[] {
  if (!a.puedeEditar) return ["Esta mesa es de solo lectura."];
  const m: string[] = [];
  if (a.viva.errores || a.mix.hayErrores) m.push(TEXTO_CELDAS_CON_ERROR);
  const manual = a.eleccion.cierre === "manual" || a.eleccion.siguiente === "manual";
  const faltaManual =
    (a.eleccion.cierre === "manual" && leerEntero(a.eleccion.manualCierre).valor === null) || (a.eleccion.siguiente === "manual" && leerEntero(a.eleccion.manualSiguiente).valor === null);
  if (faltaManual) m.push(TEXTO_VALOR_MANUAL);
  else if (valorElegido(a.opcionesCierre, a.eleccion.cierre) === null || valorElegido(a.opcionesSiguiente, a.eleccion.siguiente) === null) m.push(textoFuenteRequerida(a.ctx.anio));
  if (manual && a.eleccion.nota.trim().length < 10) m.push(TEXTO_NOTA_REQUERIDA);
  if (a.viva.faltaApertura) m.push(textoAperturaRequerida(a.viva.faltaApertura.a.nombre, a.ctx.anio));
  if (!a.mix.valido) m.push(textoMixInvalido(a.mix.suma, a.mix.filas.filter((f) => f.fijada).reduce((s, f) => s + f.mix, 0)));
  return m;
}

/**
 * Los ajustes por tienda que se mandan: todo ajuste vigente en pantalla y `null` para lo que tenía ajuste guardado y se vació (vuelve a la
 * propuesta). Así vale tanto si el servidor reemplaza como si combina. La apertura va en `siguiente`.
 */
export function ajustesTiendas(viva: Pick<LaminaViva, "tiendas" | "aperturas">): { cierre: Record<string, number | null>; siguiente: Record<string, number | null> } {
  const cierre: Record<string, number | null> = {};
  const siguiente: Record<string, number | null> = {};
  const poner = (dest: Record<string, number | null>, id: string, c: CeldaViva) => {
    if (c.ajustado !== null) dest[id] = c.ajustado;
    else if (c.guardado !== null) dest[id] = null;
  };
  for (const x of viva.tiendas) {
    poner(cierre, x.t.tienda_id, x.cierre);
    if (!x.cierraEnY) poner(siguiente, x.t.tienda_id, x.siguiente);
  }
  for (const x of viva.aperturas) poner(siguiente, x.a.tienda_id, x.siguiente);
  return { cierre, siguiente };
}

/** El mix que se manda: las fijadas en pantalla y `null` para las que estaban fijadas y se vaciaron. */
export function mixAEnviar(d: Pick<LaminaDetalleApi, "agrupaciones">, ed: Ediciones): Record<string, number | null> {
  const { fijadas } = fijadasVivas(d, ed);
  const r: Record<string, number | null> = { ...fijadas };
  for (const a of d.agrupaciones) if (a.fijada && !(a.agrupacion_marca_id in fijadas)) r[a.agrupacion_marca_id] = null;
  return r;
}

/** El mix por grupo de GMLE no se edita en E1 (llega en E3, 0.22.3): se reenvía lo guardado para que el estado completo no lo borre. */
export const eqmixGuardado = (d: Pick<LaminaDetalleApi, "decision">): Record<string, number> => ({ ...(d.decision?.eqmix ?? {}) });

export type ContextoEnvio = { anio: number; proyeccionId: string | null };

const notaONula = (nota: string): string | null => (nota.trim() === "" ? null : nota.trim());

/**
 * Corrida con la que se guardan ajustes y aprobaciones (QA 07j E1a #1): la que da el servidor en `corrida_guardado` (siempre motor y del último mes),
 * no la mostrada. `null` si no hay: los botones quedan deshabilitados con `TEXTO_SIN_CORRIDA_GUARDADO`.
 */
export const corridaParaGuardar = (d: Pick<LaminaDetalleApi, "corrida_guardado">): string | null => d.corrida_guardado?.id ?? null;

export function cuerpoAjustes(d: Pick<LaminaDetalleApi, "version" | "corrida_guardado" | "agrupaciones" | "decision">, viva: LaminaViva, ed: Ediciones, eleccion: Eleccion, ctx: ContextoEnvio, modo: "borrador" | "reaprobar") {
  return {
    anio: ctx.anio,
    version_vista: d.version,
    corrida_id: corridaParaGuardar(d),
    proyeccion_id: ctx.proyeccionId,
    tiendas: ajustesTiendas(viva),
    mix: mixAEnviar(d, ed),
    eqmix: eqmixGuardado(d),
    nota: notaONula(eleccion.nota),
    modo,
  };
}

export function cuerpoAprobar(d: Pick<LaminaDetalleApi, "version" | "corrida_guardado" | "agrupaciones" | "cierre" | "siguiente" | "decision">, viva: LaminaViva, ed: Ediciones, eleccion: Eleccion, ctx: ContextoEnvio) {
  const aperturas: Record<string, number | null> = {};
  for (const x of viva.aperturas) aperturas[x.a.tienda_id] = x.a.vector2;
  return {
    anio: ctx.anio,
    version_vista: d.version,
    corrida_id: corridaParaGuardar(d),
    proyeccion_id: ctx.proyeccionId,
    tiendas: ajustesTiendas(viva),
    mix: mixAEnviar(d, ed),
    eqmix: eqmixGuardado(d),
    cierre: { fuente: eleccion.cierre, valor_manual: eleccion.cierre === "manual" ? leerEntero(eleccion.manualCierre).valor : null },
    siguiente: { fuente: eleccion.siguiente, valor_manual: eleccion.siguiente === "manual" ? leerEntero(eleccion.manualSiguiente).valor : null },
    visto: {
      cierre: { claudio: viva.claudio.cierre, vector2: d.cierre.vector2, luis: d.cierre.luis },
      siguiente: { claudio: viva.claudio.siguiente, vector2: d.siguiente.vector2, luis: d.siguiente.luis },
      aperturas,
    },
    nota: notaONula(eleccion.nota),
  };
}

export const cuerpoRetirar = (anio: number, versionVista: number, nota: string) => ({ anio, version_vista: versionVista, nota: nota.trim() });

/** ¿«Guardar ajustes» abre el diálogo «Guardar y volver a aprobar / Guardar sin aprobar»? Solo con aprobación vigente (§5.3). */
export const guardarPideDialogo = (d: Pick<LaminaDetalleApi, "aprobacion_vigente">): boolean => d.aprobacion_vigente !== null;

// ─── Textos de la lámina ───

/**
 * «Aprobada por *nombre* (*rol*) el *fecha*» / importada del prototipo / «Sin aprobar todavía» (§4.4.2). «Importada» es la regla de E1c (§2, I4):
 * `origen = 'prototipo'`, o `origen = 'mesa'` (o `division`) con `fecha_origen`; la calcula el servidor (`importada`).
 */
export function textoAprobacion(d: Pick<LaminaDetalleApi, "aprobacion_vigente">): string {
  const a = d.aprobacion_vigente;
  if (a === null) return "Sin aprobar todavía.";
  if (a.importada) return `Aprobada por ${a.por} en el prototipo${a.fecha_origen ? ` el ${fechaCorta(a.fecha_origen)}` : ""}, importada el ${fechaCorta(a.at)}.`;
  return `Aprobada por ${a.por} (${a.rol}) el ${fechaHora(a.at)}.`;
}

/** Cabecera de la tabla por tienda: de qué corrida sale «propuesto» (§4.4.3, I8). */
export function textoCorridaTabla(c: LaminaDetalleApi["corrida"]): string {
  if (c === null) return "Sin corrida del motor";
  if (c.de_la_foto && !c.vigente) return `Motor de la corrida de ${mesCorto(c.k_prima)} (la de la aprobación)`;
  return `Motor con venta hasta ${mesCorto(c.k_prima)}`;
}

/** Lo que llega en 0.22.3 (E3) se nombra igual que el aviso del servidor (`grupo_gmle_por_definir`: «una entrega posterior»), con la versión entre paréntesis (QA #12). */
export const ENTREGA_POSTERIOR = "una entrega posterior (0.22.3)";
export const TEXTO_GRUPOS_GMLE = `Los grupos de GMLE se definen y se editan en ${ENTREGA_POSTERIOR}.`;

/** Sin corrida motor con la que guardar (`corrida_guardado = null`): «Guardar ajustes», «Aprobar» y los botones del diálogo se deshabilitan. */
export const TEXTO_SIN_CORRIDA_GUARDADO = "Para ajustar o aprobar esta lámina hace falta una corrida del motor por tienda del último mes publicado: pulsa «Recalcular el motor».";

/**
 * Aviso informativo cuando la lámina se ve con una corrida distinta de la que se usará al guardar (`corrida_guardado.es_la_mostrada = false`): típicamente
 * una aprobada que se ve con la corrida de su foto. `null` si se guarda con la mostrada o no hay con qué guardar (eso lo dice `TEXTO_SIN_CORRIDA_GUARDADO`).
 */
export function textoCorridaGuardado(d: Pick<LaminaDetalleApi, "corrida" | "corrida_guardado">): string | null {
  const g = d.corrida_guardado;
  if (g === null || g.es_la_mostrada) return null;
  const vista = d.corrida === null ? "otra corrida del motor" : `el motor de la corrida de ${mesCorto(d.corrida.k_prima)}`;
  return `Esta lámina se ve con ${vista}. Al guardar o aprobar se usa la corrida vigente del motor (${mesCorto(g.k_prima)}); las cifras pueden cambiar.`;
}

export const tonoAviso = (a: Pick<AvisoMesa, "nivel">): "aviso" | "neutro" => (a.nivel === "atencion" ? "aviso" : "neutro");

// ─── Errores de la API con su acción ───

/** Forma mínima del error de una acción (la de `useAccion`, sin importar el hook en un módulo puro). */
export type ErrorAccionMesa = { codigo: string | null; detalle?: Record<string, unknown> | null };

export type AccionError = "recargar_lamina" | "recalcular" | "proyeccion_defecto" | "cerrar_lamina" | "reintentar" | "ninguna";

/**
 * `409 sin_corrida` que trae `corrida_id` (no nulo): sí hay una corrida vigente de Claudio, pero la lámina se envió con otra. No hace falta recalcular:
 * se recarga la lámina (trae la `corrida_guardado` buena) y se muestra el mensaje del servidor.
 */
export function sinCorridaConVigente(e: Pick<ErrorAccionMesa, "codigo" | "detalle">): boolean {
  return e.codigo === "sin_corrida" && typeof e.detalle?.corrida_id === "string" && e.detalle.corrida_id !== "";
}

/** La acción del error de una acción de la lámina: como `accionDeError`, salvo `sin_corrida` con corrida vigente (recarga, no recalcular). */
export const accionDeErrorLamina = (e: ErrorAccionMesa): AccionError => (sinCorridaConVigente(e) ? "ninguna" : accionDeError(e.codigo));

export function accionDeError(codigo: string | null): AccionError {
  switch (codigo) {
    case "lamina_cambio":
    case "fuentes_cambiaron":
      return "recargar_lamina";
    case "sin_corrida":
      return "recalcular";
    case "proyeccion_no_encontrada":
    case "proyeccion_no_editable":
      return "proyeccion_defecto";
    case "lamina_no_encontrada":
      return "cerrar_lamina";
    case "anio_solo_lectura":
    case "parametros_solo_admin":
    case "mix_invalido":
    case "fuente_requerida":
    case "valor_manual_requerido":
    case "nota_requerida":
    case "apertura_requerida":
    case "luis_no_elegible":
    case "valor_invalido":
    case "tienda_no_editable":
    case "sin_aprobacion":
    case "mes_faltante":
    case "ventana_incompleta":
    case "sin_venta":
    case "calculo_en_curso":
      return "ninguna";
    default:
      return "reintentar";
  }
}

/** Texto cuando, al volver a la pestaña, otra persona guardó la lámina abierta y aquí hay cambios sin guardar (§4.5). */
export const TEXTO_CAMBIO_AL_VOLVER = "Otra persona guardó esta lámina mientras la mirabas. Recarga para ver sus cambios (perderás los tuyos).";

/** Versiones que cambiaron entre dos lecturas (`/api/mesa/estado` frente a la lista). */
export function versionesCambiadas(antes: Readonly<Record<string, number>>, ahora: Readonly<Record<string, number>>): string[] {
  const ids = new Set([...Object.keys(antes), ...Object.keys(ahora)]);
  return [...ids].filter((id) => (antes[id] ?? 0) !== (ahora[id] ?? 0)).sort();
}

export const versionesDeLista = (laminas: readonly Pick<LaminaResumenApi, "id" | "version">[]): Record<string, number> => Object.fromEntries(laminas.map((l) => [l.id, l.version]));

// ─── Gráfico por tienda (§4.4.4) ───

export type BarraGrafico = { serie: "anterior" | "cierre" | "siguiente"; x: number; y: number; alto: number; ancho: number; valor: number };
export type GrupoGrafico = { clave: string; rotulo: string; x: number; ancho: number; barras: BarraGrafico[]; apertura: boolean };
export type GeometriaTiendas = { ancho: number; alto: number; base: number; ticks: { valor: number; y: number }[]; grupos: GrupoGrafico[] };

/** Barras `Y−1` real / cierre `Y` / `Y+1` por tienda y la apertura solo con `Y+1`, con los ajustes en vivo. */
export function geometriaTiendas(viva: Pick<LaminaViva, "tiendas" | "aperturas">, opciones: { ancho?: number; alto?: number } = {}): GeometriaTiendas {
  const ancho = opciones.ancho ?? 640;
  const alto = opciones.alto ?? 220;
  const margen = { izq: 48, der: 8, arr: 8, abajo: 28 };
  const datos = [
    ...viva.tiendas.map((x) => ({ clave: x.t.tienda_id, rotulo: x.t.codigo, apertura: false, valores: { anterior: x.t.historia[IDX_ANTERIOR] ?? null, cierre: x.cierre.final, siguiente: x.siguiente.final } })),
    ...viva.aperturas.map((x) => ({ clave: x.a.tienda_id, rotulo: x.a.codigo, apertura: true, valores: { anterior: null, cierre: null, siguiente: x.siguiente.final } })),
  ];
  const maximo = Math.max(0, ...datos.flatMap((d) => [d.valores.anterior ?? 0, d.valores.cierre ?? 0, d.valores.siguiente ?? 0]));
  const escala = escalaBonita(0, maximo, 4);
  const base = alto - margen.abajo;
  const altoUtil = base - margen.arr;
  const yDe = (v: number) => base - (escala.max > 0 ? (v / escala.max) * altoUtil : 0);
  const anchoGrupo = datos.length === 0 ? 0 : (ancho - margen.izq - margen.der) / datos.length;
  const anchoBarra = Math.max(2, Math.min(18, (anchoGrupo - 6) / 3));
  const grupos = datos.map((d, i) => {
    const x0 = margen.izq + i * anchoGrupo;
    const series: BarraGrafico["serie"][] = ["anterior", "cierre", "siguiente"];
    const usado = anchoBarra * 3;
    const inicio = x0 + (anchoGrupo - usado) / 2;
    const barras = series.flatMap((s, j) => {
      const v = d.valores[s];
      if (v === null) return [];
      const y = yDe(v);
      return [{ serie: s, x: inicio + j * anchoBarra, y, alto: base - y, ancho: anchoBarra - 1, valor: v }];
    });
    return { clave: d.clave, rotulo: d.rotulo, x: x0 + anchoGrupo / 2, ancho: anchoGrupo, barras, apertura: d.apertura };
  });
  return { ancho, alto, base, ticks: escala.ticks.map((t) => ({ valor: t, y: yDe(t) })), grupos };
}

// ─── Corridas ───

/** Igualdad de parámetros sin depender del orden de las claves. */
export function parametrosIguales(a: unknown, b: unknown): boolean {
  const normal = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(normal);
    if (v !== null && typeof v === "object")
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((k) => [k, normal((v as Record<string, unknown>)[k])])
      );
    return v;
  };
  return JSON.stringify(normal(a)) === JSON.stringify(normal(b));
}

/** Lee el JSON de parámetros que escribe el admin; devuelve un objeto o el error para mostrar. */
export function leerParametrosJson(texto: string): { valor: Record<string, unknown> | null; error: string | null } {
  try {
    const v: unknown = JSON.parse(texto);
    if (v === null || typeof v !== "object" || Array.isArray(v)) return { valor: null, error: "Los parámetros deben ser un objeto JSON ({ … })." };
    return { valor: v as Record<string, unknown>, error: null };
  } catch {
    return { valor: null, error: "El texto no es un JSON válido." };
  }
}

/** Solo las claves que cambian frente a los vigentes (la API recibe parámetros parciales). */
export function parametrosCambiados(vigentes: Readonly<Record<string, unknown>>, nuevos: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(nuevos)) if (!parametrosIguales(v, vigentes[k])) r[k] = v;
  return r;
}

/** Una línea legible de los parámetros (`K 500 · k 150 · …`). */
export function textoParametros(p: Readonly<Record<string, unknown>> | null): string {
  if (p === null) return SIN_DATO;
  return Object.entries(p)
    .map(([k, v]) => `${k} ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

// ─── Barra superior (§4.2) ───

/** Línea de contexto: de dónde sale Claudio y de dónde sale Vector2. */
export function textoContexto(o: Pick<OpcionesMesaApi, "corridas" | "version_motor">, m: Pick<MesaApi, "corrida" | "proyeccion">): string {
  const c = m.corrida;
  const detalle = c ? o.corridas.find((x) => x.id === c.id) : undefined;
  let claudio: string;
  if (c === null) claudio = "Sin corrida del motor";
  else claudio = `Motor con venta hasta ${mesCorto(c.k_prima)}${detalle ? ` (corrida del ${fechaCorta(detalle.created_at)}, motor v${detalle.version_motor})` : ""}`;
  const v2 = m.proyeccion ? `Vector2: ${m.proyeccion.nombre}${m.proyeccion.calculado_at ? ` (calculada el ${fechaHora(m.proyeccion.calculado_at)})` : ""}` : "Vector2: sin proyección en trabajo del año";
  return `${claudio} · ${v2}`;
}

/** Lo que se agrega al mensaje de «Recalcular Claudio» cuando se agregaron GML a «Otras líneas menores» (regla de 2026-12-02). */
export function textoGmlAOtras(x: { agregados: number; sin_lamina: number } | undefined): string {
  if (!x) return "";
  const partes: string[] = [];
  if (x.agregados > 0) partes.push(x.agregados === 1 ? " 1 GML nuevo agregado a Otras líneas menores." : ` ${x.agregados} GML nuevos agregados a Otras líneas menores.`);
  if (x.sin_lamina > 0) partes.push(` ${x.sin_lamina} GML siguen sin lámina porque su «Otras» está aprobada: revísalos en la pestaña Láminas.`);
  return partes.join("");
}

export type AvisoBarra = { codigo: string; texto: string; tono: "aviso" | "info"; accion: "recalcular" | "ver_laminas" | null };

export const textoSinProyeccion = "No hay proyección en trabajo del año: la columna Vector2 sale «—», cada apertura necesita su cifra escrita y no se puede escribir.";

/** Los `Alert` ámbar de la barra, sin bloquear (§4.2). «Recalcular» solo si la mesa del año se puede editar. */
/** Sin láminas en el grupo (catálogo sin crear): lo que hay que hacer, según quién mira (0.26.1, pedido de Javier: «la mesa no funciona»). */
export const textoCatalogoVacio = (puedeCrear: boolean): string =>
  puedeCrear
    ? "La mesa todavía no tiene láminas en este grupo, por eso no muestra nada. Créalas una sola vez con «Crear láminas desde Vector2» en la pestaña Láminas; después se decide lámina por lámina."
    : "La mesa todavía no tiene láminas en este grupo, por eso no muestra nada. Un admin tiene que crearlas con «Crear láminas desde Vector2» en la pestaña Láminas.";

/**
 * `laminasDelGrupo`: cuántas láminas trajo la mesa del grupo; con 0 (y una corrida de Claudio ya hecha) el primer aviso explica que falta el catálogo.
 */
export function avisosBarra(
  o: Pick<OpcionesMesaApi, "avisos" | "proyecciones" | "solo_lectura" | "gml_sin_lamina"> & Partial<Pick<OpcionesMesaApi, "puede_cambiar_parametros">>,
  laminasDelGrupo?: number,
): AvisoBarra[] {
  const r: AvisoBarra[] = [];
  const sinCorrida = o.avisos.some((a) => a.codigo === "sin_corrida_motor");
  if (laminasDelGrupo === 0 && !sinCorrida) r.push({ codigo: "catalogo_vacio", texto: textoCatalogoVacio(o.puede_cambiar_parametros === true), tono: "aviso", accion: "ver_laminas" });
  for (const a of o.avisos) {
    if (a.codigo === "sin_corrida_motor") continue; // es el estado vacío, no un aviso
    const accion = a.codigo === "mes_nuevo" || a.codigo === "cargas_cambiaron" ? (o.solo_lectura ? null : "recalcular") : a.codigo === "gml_sin_lamina" ? "ver_laminas" : null;
    r.push({ codigo: a.codigo, texto: a.texto, tono: a.nivel === "atencion" ? "aviso" : "info", accion });
  }
  if (o.gml_sin_lamina.length > 0 && !r.some((a) => a.codigo === "gml_sin_lamina"))
    r.push({ codigo: "gml_sin_lamina", texto: `${o.gml_sin_lamina.length} GML con venta no están en ninguna lámina y no deberían.`, tono: "aviso", accion: "ver_laminas" });
  if (o.proyecciones.length === 0) r.push({ codigo: "sin_proyeccion", texto: textoSinProyeccion, tono: "aviso", accion: null });
  return r;
}

/** Sin ninguna corrida `motor` del año: estado vacío con «Recalcular Claudio» (§4.2). */
export const sinCorridaMotor = (o: Pick<OpcionesMesaApi, "avisos" | "corridas">): boolean =>
  o.avisos.some((a) => a.codigo === "sin_corrida_motor") || !o.corridas.some((c) => c.origen === "motor");

export const textoSoloLectura = (anio: number): string => `La mesa de ${anio} quedó cerrada al publicarse enero de ${anio + 1}: solo se puede consultar y escribir lo aprobado.`;

/** El selector de año solo aparece con más de un año (§4.2). */
export const muestraSelectorAnio = (o: Pick<OpcionesMesaApi, "anios">): boolean => o.anios.length > 1;

/** ¿Este rol puede repetir esta corrida? Con los parámetros vigentes, cualquiera; con otros, solo el admin [D8]. Solo corridas del motor. */
export function puedeRepetir(c: Pick<CorridaResumenApi, "origen" | "parametros">, o: Pick<OpcionesMesaApi, "parametros_vigentes" | "puede_cambiar_parametros" | "solo_lectura">): boolean {
  if (o.solo_lectura || c.origen !== "motor" || c.parametros === null) return false;
  return o.puede_cambiar_parametros || parametrosIguales(c.parametros, o.parametros_vigentes);
}

/** Totales por grupo de una corrida: «Hombre 12,000 / 12,500 · …» (cierre / siguiente, tiendas actuales). */
export function textoTotalesCorrida(c: Pick<CorridaResumenApi, "resumen">): string {
  const t = c.resumen?.totales;
  if (!t) return SIN_DATO;
  const partes = GRUPOS.filter((g) => t[g.id]).map((g) => `${g.label} ${u(t[g.id]?.cierre)} / ${u(t[g.id]?.siguiente)}`);
  return partes.length === 0 ? SIN_DATO : partes.join(" · ");
}

/**
 * Las corridas que muestra la pestaña Corridas: solo las del motor (E1c §3.4: ya no se crean corridas del prototipo ni se comparan con Claudio; una
 * que quedara de antes no se lista).
 */
export const corridasDelMotor = <T extends Pick<CorridaResumenApi, "origen">>(cs: readonly T[]): T[] => cs.filter((c) => c.origen === "motor");

// ─── Versiones ───

export const ETIQUETA_TIPO_DECISION: Record<"ajustes" | "aprobacion" | "retiro", string> = { ajustes: "Ajustes guardados", aprobacion: "Aprobación", retiro: "Retiro de la aprobación" };
export const ETIQUETA_CAMBIO: Record<string, string> = {
  total_cierre: "total del cierre",
  total_siguiente: "total del año siguiente",
  aperturas: "aperturas",
  mix: "mix",
  tiendas: "tiendas",
  composicion: "composición",
};

// ─── Todo lo de la lámina abierta, en un paso ───

export type LaminaCalculada = {
  viva: LaminaViva;
  inicial: Eleccion;
  opcionesCierre: OpcionFuente[];
  opcionesSiguiente: OpcionFuente[];
  /** Se editó algo (tiendas, mix, fuente u otra cifra): la tabla de agrupaciones pasa a «en vivo». */
  enVivo: boolean;
  total: { valor: number; rotulo: string };
  agrupaciones: AgrupacionesVivas;
  motivos: string[];
  /** Hay ajustes de tienda o de mix distintos de lo guardado: «Guardar ajustes» se habilita. */
  ajustesSinGuardar: boolean;
  /** Hay algo en pantalla que se perdería al salir (ajustes, fuente, otra cifra, nota o celdas con error). */
  sucia: boolean;
  /** Se puede editar: el servidor lo permite (rol y año) y hay corrida. */
  editable: boolean;
  /** Se puede guardar o aprobar: editable y hay corrida motor con la que guardar (`corrida_guardado`). */
  guardable: boolean;
  /** Aviso informativo: se ve con una corrida y se guarda con otra (solo si editable). */
  avisoGuardado: string | null;
};

export function calcularLamina(d: LaminaDetalleApi, ed: Ediciones, eleccion: Eleccion, ctx: ContextoTextos): LaminaCalculada {
  const inicial = eleccionInicial(d);
  const viva = laminaViva(d, ed);
  const mix = fijadasVivas(d, ed);
  const cambioEleccion = eleccionCambio(inicial, eleccion);
  const enVivo = viva.tiendasSinGuardar || mix.sinGuardar || Object.keys(mix.errores).length > 0 || cambioEleccion;
  const opcionesCierre = opcionesFuente(d, viva, eleccion, "cierre", ctx);
  const opcionesSiguiente = opcionesFuente(d, viva, eleccion, "siguiente", ctx);
  const total = totalVigenteVivo(d, viva, opcionesSiguiente, eleccion, enVivo, ctx);
  const agrupaciones = agrupacionesVivas(d, ed, total.valor, enVivo);
  const editable = d.puede_editar && !d.solo_lectura && d.corrida !== null;
  const guardable = editable && d.corrida_guardado !== null;
  const motivos = motivosNoAprobar({ puedeEditar: editable, viva, mix: agrupaciones, opcionesCierre, opcionesSiguiente, eleccion, ctx });
  if (editable && !guardable) motivos.unshift(TEXTO_SIN_CORRIDA_GUARDADO);
  const avisoGuardado = editable ? textoCorridaGuardado(d) : null;
  const ajustesSinGuardar = viva.tiendasSinGuardar || agrupaciones.sinGuardar;
  const sucia = ajustesSinGuardar || cambioEleccion || eleccion.nota.trim() !== "" || viva.errores || agrupaciones.hayErrores;
  return { viva, inicial, opcionesCierre, opcionesSiguiente, enVivo, total, agrupaciones, motivos, ajustesSinGuardar, sucia, editable, guardable, avisoGuardado };
}
