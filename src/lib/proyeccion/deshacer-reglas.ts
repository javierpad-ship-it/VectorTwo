import { createHash } from "node:crypto";
import type { Json, Tables, TablesUpdate } from "@/lib/supabase/database.types";
import { registroDe, restaurarDecision, restaurarDecisionTienda, type ContextoModelo, type DecisionRestaurada } from "./decision";
import { basesSiguienteDeTienda, planTienda, type FirmaPlanTienda, type MoverTotalTienda, type DecisionTotalTienda } from "./tienda-plan";
import { aFilaModelo, payloadAnioDecision, payloadAnioRecalculo, type AnioDb, type FilaConAnios, type TiendaPyDb } from "./persistencia";
import { motivoRechazoDecision, motivoRechazoTotalTienda, type RechazoRegla } from "./reglas";
import { formatearNumero } from "@/lib/formato";
import type { CambioFila, EventoFila } from "./historial-reglas";
import type {
  EstadoDecisionApi,
  FormaUnidad,
  MotivoNoRestaurable,
  NoRestaurableApi,
  RegistroDeshacerApi,
  ResumenDeshacerApi,
  UnidadDeshacerApi,
} from "./tipos-viva";
import type { FilaModelo, OrigenDecision, RegistroModelo } from "./tipos";

/**
 * 07k E2b (§12.4, decisiones 425 a 431 y 437): el plan PURO del deshacer. Sin base ni HTTP: lo usan `servicio-deshacer.ts` (la vista previa y la escritura,
 * con la MISMA función, §12.4.3) y las pruebas (R17, R23). Agrupa los cambios del evento en unidades con forma (§12.4.2), decide qué unidades se pueden
 * restaurar y por qué no (§12.4.3), calcula qué se escribe con el motor de M7 (`restaurarDecision`, `restaurarDecisionTienda`, `planTienda` y
 * `basesSiguienteDeTienda`, §12.4.4), el estado final de cada `(tienda, año)` que la función SQL vuelve a sumar (`finales`, I6), la huella del plan (I3)
 * y el payload EXACTO de `deshacer_evento_proyeccion` (0057). Usa `node:crypto` (la huella): solo servidor; la pantalla importa los tipos de `tipos-viva.ts`.
 */

// ─── Lista fija de columnas de `set` (la de la 0057) ───

export const COLUMNAS_SET_REGISTRO = [
  "vendido",
  "propuesto",
  "meses",
  "meses_propuestos",
  "origen_meses",
  "curva_origen_usada",
  "curva_origen_propuesta",
  "base_siguiente",
  "base_normalizada",
  "avisos",
  "explicacion",
  "metodo",
  "crecimiento_pct",
  "decidido",
  "origen",
  "propuesta_al_decidir",
  "nota",
  "decidido_at",
  "decidido_por_id",
  "decidido_por_nombre",
  "decision_ia_fila_id",
  "decision_lote_id",
] as const;
export const COLUMNAS_SET_TIENDA = ["vendido", "propuesto", "decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at", "decidido_por_id", "decidido_por_nombre"] as const;

type ColumnaRegistro = (typeof COLUMNAS_SET_REGISTRO)[number];
type ColumnaTienda = (typeof COLUMNAS_SET_TIENDA)[number];
export type SetRegistro = Pick<TablesUpdate<"proyeccion_fila_anios">, ColumnaRegistro>;
export type SetTienda = Pick<TablesUpdate<"proyeccion_tiendas">, ColumnaTienda>;

/** Topes de la 0057 (DE001): a lo sumo 2 000 registros y 200 totales de tienda por llamada. */
export const TOPE_REGISTROS_DESHACER = 2000;
export const TOPE_TIENDAS_DESHACER = 200;
/**
 * Seguridad H3: la 0057 corta el `resumen` en 12 KB medidos con `pg_column_size` del jsonb, que puede pesar más que el texto. El servidor deja margen:
 * a partir de unos 10 000 bytes de texto se quitan las trazas y, si aun así no cabe, el cambio es demasiado grande para deshacerlo de una vez.
 */
export const TOPE_RESUMEN_BYTES = 10_000;

/** Las columnas de la decisión: una pieza que se restaura las lleva siempre (aunque alguna coincida con la de hoy). */
const DECISION_REGISTRO: readonly ColumnaRegistro[] = ["decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at", "decidido_por_id", "decidido_por_nombre", "crecimiento_pct"];
const DECISION_TIENDA: readonly ColumnaTienda[] = ["decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at", "decidido_por_id", "decidido_por_nombre"];
/** La firma de una decisión: en una derivada cuya decisión no cambia no se reescribe (no se re-firma lo que nadie tocó). */
const FIRMA: readonly string[] = ["decidido_at", "decidido_por_id", "decidido_por_nombre"];

// ─── Entradas ───

/** Una fila de `proyeccion_cambios` con lo que el plan necesita (clave y tienda para agrupar en unidades). */
export type CambioDeshacer = CambioFila & Pick<Tables<"proyeccion_cambios">, "clave" | "tienda_id" | "activo">;

/**
 * QA E2b H8: los cambios que cuentan para el deshacer. Un cambio inactivo (lo desactivó un recálculo) no forma unidades, no da «antes» ni «después», no
 * es «cambio posterior» y no entra en la huella; la 0057 lo ignora igual. El servicio y el plan usan este mismo filtro.
 */
export const cambiosActivos = <T extends Pick<CambioDeshacer, "activo">>(lista: readonly T[]): T[] => lista.filter((c) => c.activo !== false);

/** Lo que el plan lee del evento que se deshace. */
export type EventoDeshacer = Pick<EventoFila, "id" | "tipo" | "lote_id" | "resumen">;

/** Una unidad antes de planificar (de los cambios del evento): con ella el servicio sabe qué leer. */
export type UnidadBruta = {
  forma: FormaUnidad;
  /** Unidad base: la clave de su fila; de tienda: `null`. */
  clave: string | null;
  tienda_id: string | null;
  anio: number;
  /** `proyeccion_fila_anios.id` con cambios del evento (las piezas que se restauran). */
  registros: string[];
  /** `proyeccion_tiendas.id` con cambios del evento. */
  totales: string[];
};

export type EntradaPlanDeshacer = {
  evento: EventoDeshacer;
  /** Los cambios activos de ESE evento. */
  cambios: readonly CambioDeshacer[];
  /** Todos los cambios (de cualquier evento o sin evento) de los registros y totales que tocó el evento: «cambio posterior» (M2). */
  historial: readonly CambioDeshacer[];
  /** Quién firmó cada evento del historial (para «por»); `null` si no se sabe. */
  nombreDeEvento: (eventoId: string) => string | null;
  proyeccion: { anio_en_curso: number; calculado_at: string | null; hasta_periodo: string };
  ctx: ContextoModelo;
  /** Filas leídas con TODOS sus registros (también inactivos): las GML-AM de los registros base, las tiendas tocadas y las bases de B2. */
  filas: readonly FilaConAnios[];
  /** Todos los totales de tienda de la proyección. */
  totales: readonly TiendaPyDb[];
  /** Lotes (de `decision_lote_id`) que se revirtieron o deshicieron después: su traza no vuelve (§12.4.4). */
  lotesRevertidos: ReadonlySet<string>;
  /** Propuestas de IA que siguen existiendo: un rehacer repone las trazas que quitó el deshacer solo si su propuesta existe. */
  iaExistentes: ReadonlySet<string>;
  nombreFila: (clave: string) => string;
  codigoTienda: (tiendaId: string) => string;
  /** El instante del deshacer: `decidido_at` de lo que se restaura (P7). No entra en la huella. */
  ahora: string;
};

// ─── Salida ───

export type EsperadoDecisionRegistro = { decidido: number | null; origen: OrigenDecision | null; nota: string | null; crecimiento_pct: number | null; compara_decidido: boolean };
export type EsperadoDecisionTienda = Omit<EsperadoDecisionRegistro, "crecimiento_pct">;

export type PiezaRegistro = { id: string; restaura: boolean; esperado: { updated_at: string; decision?: EsperadoDecisionRegistro }; set: SetRegistro };
export type PiezaTienda = { id: string; restaura: boolean; esperado: { updated_at: string; decision?: EsperadoDecisionTienda }; set: SetTienda };
export type FinalTienda = { tienda_id: string; anio: number; forma: Exclude<FormaUnidad, "base">; decidido: number | null; suma_fijadas: number; suma_vigente: number };
export type TrazaQuitada = { fila_anio_id: string; decision_ia_fila_id: string };

export type UnidadPlan = UnidadBruta & {
  nombre: string;
  /** La unidad restaurable (lo que ve la pantalla) o `null`. */
  api: UnidadDeshacerApi | null;
  /** Por qué no se restaura, o `null`. */
  no: NoRestaurableApi | null;
  registrosPayload: PiezaRegistro[];
  tiendasPayload: PiezaTienda[];
  finales: FinalTienda[];
  trazas: TrazaQuitada[];
  delta: Map<number, number>;
};

export type PlanDeshacer = {
  sin_cambios: boolean;
  /** Una decisión de tienda que cambió la rampa (`rampaCambiada`): no se deshace (decisión 428) y el plan sale sin unidades. */
  rampa_cambiada: boolean;
  es_rehacer: boolean;
  unidades: UnidadPlan[];
  restaurables: UnidadDeshacerApi[];
  no_restaurables: NoRestaurableApi[];
  registros: PiezaRegistro[];
  tiendas: PiezaTienda[];
  finales: FinalTienda[];
  trazas: TrazaQuitada[];
  resumen: ResumenDeshacerApi;
  huella: string;
};

// ─── Utilidades ───

type ObjetoJson = Record<string, Json | undefined>;
const objeto = (v: Json | null | undefined): ObjetoJson => (v !== null && v !== undefined && typeof v === "object" && !Array.isArray(v) ? v : {});
const numero = (v: Json | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const texto = (v: Json | undefined): string | null => (typeof v === "string" ? v : null);
const ORIGENES: readonly OrigenDecision[] = ["propuesta", "manual", "escalada"];
const origenDe = (v: unknown): OrigenDecision | null => (typeof v === "string" && (ORIGENES as readonly string[]).includes(v) ? (v as OrigenDecision) : null);
const mismoNumero = (a: number | string | null | undefined, b: number | string | null | undefined): boolean =>
  a === null || a === undefined || b === null || b === undefined ? (a ?? null) === (b ?? null) : Number(a) === Number(b);
const fijaOPropuesta = (o: string | null | undefined): boolean => o === "manual" || o === "propuesta";

/** JSON con las claves ordenadas (la huella y las comparaciones no dependen del orden de las claves). */
export function jsonEstable(v: unknown): string {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(jsonEstable).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${jsonEstable(o[k])}`)
    .join(",")}}`;
}
const igual = (a: unknown, b: unknown): boolean => jsonEstable(a ?? null) === jsonEstable(b ?? null);

/**
 * Un `timestamptz` de PostgREST (`2026-12-09T10:00:00.123456+00:00`) en microsegundos desde 1970, sin perder los microsegundos (`Date` los corta a
 * milisegundos). M2: «posterior» se mide con `created_at` exacto.
 */
export function microsDe(iso: string): number {
  const m = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:?\d{2})?$/.exec(iso);
  if (!m) return Date.parse(iso) * 1000;
  const segundos = Date.parse(`${m[1]}${m[3] ?? "Z"}`);
  return segundos * 1000 + Number((m[2] ?? "").padEnd(6, "0") || "0");
}

const sha256 = (t: string): string => createHash("sha256").update(t).digest("hex");

/** Un lado de un cambio con lo que restaurar necesita (más que `EstadoDecisionApi`: la propuesta al decidir, la firma por id y el lote). */
export type LadoCambio = {
  decidido: number | null;
  origen: OrigenDecision | null;
  nota: string | null;
  crecimiento_pct: number | null;
  vigente: number | null;
  propuesta_al_decidir: number | null;
  decidido_por_id: string | null;
  decidido_por_nombre: string | null;
  decision_lote_id: string | null;
};

export function ladoDe(json: Json | null | undefined): LadoCambio {
  const o = objeto(json);
  return {
    decidido: numero(o.decidido),
    origen: origenDe(o.origen),
    nota: texto(o.nota),
    crecimiento_pct: numero(o.crecimiento_pct),
    vigente: numero(o.vigente),
    propuesta_al_decidir: numero(o.propuesta_al_decidir),
    decidido_por_id: texto(o.decidido_por_id),
    decidido_por_nombre: texto(o.decidido_por_nombre),
    decision_lote_id: texto(o.decision_lote_id),
  };
}

const ordenAsc = (x: CambioDeshacer, y: CambioDeshacer): number => {
  const a = microsDe(x.created_at);
  const b = microsDe(y.created_at);
  return a !== b ? a - b : x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
};

/** M2: el «antes» es el del PRIMER cambio del evento sobre el registro y el «después», el del ÚLTIMO (con su `created_at`). */
export function antesDespues(cambios: readonly CambioDeshacer[]): { antes: LadoCambio; despues: LadoCambio; ultimo: string } | null {
  if (cambios.length === 0) return null;
  const orden = [...cambios].sort(ordenAsc);
  const primero = orden[0];
  const ultimo = orden[orden.length - 1];
  return { antes: ladoDe(primero.antes), despues: ladoDe(ultimo.despues), ultimo: ultimo.created_at };
}

const estadoDeAnio = (a: Pick<AnioDb, "decidido" | "origen" | "propuesto" | "nota" | "crecimiento_pct" | "decidido_por_nombre">): EstadoDecisionApi => ({
  decidido: a.decidido,
  origen: origenDe(a.origen),
  vigente: a.decidido ?? a.propuesto,
  nota: a.nota,
  crecimiento_pct: a.crecimiento_pct === null || a.crecimiento_pct === undefined ? null : Number(a.crecimiento_pct),
  decidido_por_nombre: a.decidido_por_nombre,
});
const estadoDeTotal = (t: Pick<TiendaPyDb, "decidido" | "origen" | "propuesto" | "nota" | "decidido_por_nombre">): EstadoDecisionApi => ({
  decidido: t.decidido,
  origen: origenDe(t.origen),
  vigente: t.decidido ?? t.propuesto,
  nota: t.nota,
  crecimiento_pct: null,
  decidido_por_nombre: t.decidido_por_nombre,
});

// ─── La rampa (decisión 428) ───

/**
 * Si una decisión de tienda cambió la rampa: entonces no se deshace (decisión 428). El MISMO criterio que `cambioLaRampa` de `historial-reglas.ts`
 * (QA E2a H3), para que la lista y el deshacer digan lo mismo: con las claves de la decisión 438 (`rampa_antes` en el resumen), solo si `rampa_despues`
 * no es `null` (`rampa: true` solo dice que el cuerpo traía rampa); sin ellas (eventos de E1), `rampa: true`.
 */
export function rampaCambiada(e: Pick<EventoDeshacer, "tipo" | "resumen">): boolean {
  if (e.tipo !== "decision_tienda") return false;
  const r = objeto(e.resumen);
  if ("rampa_antes" in r) return r.rampa_despues !== null && r.rampa_despues !== undefined;
  return r.rampa === true;
}

// ─── Unidades (§12.4.2) ───

/** Las formas que guardó un deshacer (`resumen.unidades`): un rehacer usa la misma forma, no la vuelve a adivinar (§12.4.2). */
export function unidadesGuardadas(resumen: Json | null | undefined): { forma: FormaUnidad; clave: string | null; tienda_id: string | null; anio: number | null }[] {
  const lista = objeto(resumen).unidades;
  if (!Array.isArray(lista)) return [];
  const salida: { forma: FormaUnidad; clave: string | null; tienda_id: string | null; anio: number | null }[] = [];
  for (const u of lista) {
    const o = objeto(u);
    const forma = o.forma;
    if (forma !== "base" && forma !== "fila_tienda" && forma !== "mover" && forma !== "reescalar") continue;
    salida.push({ forma, clave: texto(o.clave), tienda_id: texto(o.tienda_id), anio: numero(o.anio) });
  }
  return salida;
}

/**
 * §12.4.2: los cambios del evento en unidades. `base`, una por registro de fila base. En una tienda, una unidad por tienda con el año menor que toca (y, si
 * es `Y`, también `Y+1`, como `propagarTienda`): `reescalar` para un `decision_tienda`; `mover` si el total cambió y tenía cifra antes (07b, «solo se mueve
 * lo modificado»); `fila_tienda` si el total no cambió. Un rehacer (`deshacer` con `deshace_evento_id`) usa las formas guardadas en su resumen.
 */
export function unidadesDeEvento(evento: EventoDeshacer, cambios: readonly CambioDeshacer[]): UnidadBruta[] {
  const guardadas = evento.tipo === "deshacer" ? unidadesGuardadas(evento.resumen) : [];
  const base = new Map<string, UnidadBruta>();
  const porTienda = new Map<string, CambioDeshacer[]>();
  for (const c of cambiosActivos(cambios)) {
    if (c.tienda_id === null) {
      if (c.objetivo !== "registro" || c.fila_anio_id === null) continue;
      if (!base.has(c.fila_anio_id)) {
        const g = guardadas.find((x) => x.forma === "base" && x.clave === c.clave && (x.anio === null || x.anio === c.anio));
        base.set(c.fila_anio_id, { forma: g?.forma ?? "base", clave: c.clave, tienda_id: null, anio: c.anio, registros: [c.fila_anio_id], totales: [] });
      }
      continue;
    }
    porTienda.set(c.tienda_id, [...(porTienda.get(c.tienda_id) ?? []), c]);
  }
  const tiendas: UnidadBruta[] = [];
  for (const [tiendaId, lista] of porTienda) {
    const anio = Math.min(...lista.map((c) => c.anio));
    const registros = [...new Set(lista.filter((c) => c.objetivo === "registro" && c.fila_anio_id !== null).map((c) => c.fila_anio_id as string))];
    const totales = [...new Set(lista.filter((c) => c.objetivo === "total_tienda" && c.proyeccion_tienda_id !== null).map((c) => c.proyeccion_tienda_id as string))];
    const delTotal = lista.filter((c) => c.objetivo === "total_tienda" && c.anio === anio);
    const totalAntes = antesDespues(delTotal)?.antes ?? null;
    const g = guardadas.find((x) => x.forma !== "base" && x.tienda_id === tiendaId && (x.anio === null || x.anio === anio));
    let forma: FormaUnidad =
      g?.forma ?? (evento.tipo === "decision_tienda" ? "reescalar" : delTotal.length === 0 ? "fila_tienda" : totalAntes?.decidido !== null ? "mover" : "reescalar");
    // Defensivo: «mover» necesita un total con cifra antes; sin cambio del total es una unidad de filas.
    if (forma === "mover" && (delTotal.length === 0 || totalAntes?.decidido === null)) forma = delTotal.length === 0 ? "fila_tienda" : "reescalar";
    if (forma === "base") forma = "fila_tienda";
    tiendas.push({ forma, clave: null, tienda_id: tiendaId, anio, registros, totales });
  }
  return [...base.values(), ...tiendas];
}

// ─── Motivos (§12.4.3) ───

export const TEXTOS_NO_RESTAURABLE = {
  inactivo: "Ya no está activo: lo desactivó un recálculo.",
  cambiado_sin_evento: "Su decisión ya no es la que dejó este cambio.",
  dos_anios: "Este cambio tocó el total de la tienda en dos años: se corrige a mano en Tiendas.",
  fijadas_exceden: "Con ese total las filas fijadas de la tienda quedarían por encima del total: se corrige a mano en Tiendas.",
} as const;

const fechaTexto = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
};

type Motivo = { motivo: MotivoNoRestaurable; texto: string; por: string | null; cuando: string | null };

/** Lo de hoy de una pieza que compara el plan (registro o total de tienda). */
type Actual = {
  decidido: number | null;
  origen: string | null;
  nota: string | null;
  crecimiento_pct: number | string | null;
  vendido: number;
  decidido_por_nombre: string | null;
  decidido_at: string | null;
};

/**
 * §12.4.3, puntos 2 a 4, para una pieza que se restaura (el punto 1, `inactivo`, lo mira quien llama): `cambiado_despues` (la decisión de hoy ya no es la que
 * dejó el evento —sin comparar la cifra si el evento la dejó escalada o sin decidir, I1— o hay un cambio de otro evento, o sin evento, con `created_at`
 * posterior al último del evento, M2), `bajo_vendido` (solo al restaurar una cifra decidida del año en curso, M4) y `regla` (el rechazo de M7 que calcula
 * quien llama). Devuelve el primero que falla, o `null`.
 */
export function motivoDePieza(o: {
  objetivo: "registro" | "total_tienda";
  actual: Actual;
  lado: { antes: LadoCambio; despues: LadoCambio; ultimo: string };
  historial: readonly CambioDeshacer[];
  eventoId: string;
  anio: number;
  anioEnCurso: number;
  /** La cifra que se restaura (`null`: vuelve a «sin decidir» o se suelta para reescalar). */
  cifraRestaurada: number | null;
  regla: RechazoRegla | null;
  nombreDeEvento: (eventoId: string) => string | null;
}): Motivo | null {
  const d = o.lado.despues;
  const ultimo = microsDe(o.lado.ultimo);
  const posteriores = o.historial.filter((c) => c.evento_id !== o.eventoId && microsDe(c.created_at) > ultimo).sort(ordenAsc);
  const posterior = posteriores[posteriores.length - 1];
  const distinto =
    (o.actual.origen ?? null) !== (d.origen ?? null) ||
    (o.actual.nota ?? null) !== (d.nota ?? null) ||
    (o.objetivo === "registro" && !mismoNumero(o.actual.crecimiento_pct, d.crecimiento_pct)) ||
    (fijaOPropuesta(d.origen) && (o.actual.decidido ?? null) !== (d.decidido ?? null));
  if (posterior) {
    const por = posterior.evento_id ? o.nombreDeEvento(posterior.evento_id) : null;
    return {
      motivo: "cambiado_despues",
      texto: `Cambió después${por ? `: lo cambió ${por}` : ""} el ${fechaTexto(posterior.created_at)}.`,
      por,
      cuando: posterior.created_at,
    };
  }
  if (distinto) {
    return { motivo: "cambiado_despues", texto: TEXTOS_NO_RESTAURABLE.cambiado_sin_evento, por: o.actual.decidido_por_nombre, cuando: o.actual.decidido_at };
  }
  if (o.cifraRestaurada !== null && o.anio === o.anioEnCurso && o.cifraRestaurada < o.actual.vendido) {
    return {
      motivo: "bajo_vendido",
      texto: `Volver a ${formatearNumero(o.cifraRestaurada)} quedaría por debajo de lo ya vendido (${formatearNumero(o.actual.vendido)}).`,
      por: null,
      cuando: null,
    };
  }
  if (o.regla) return { motivo: "regla", texto: o.regla.mensaje, por: null, cuando: null };
  return null;
}

// ─── Lo que se escribe (§12.4.4) ───

/** «antes» → lo que reciben `restaurarDecision` / `restaurarDecisionTienda`: la decisión tal cual, firmada con la fecha del deshacer (P7). */
const restauradaDe = (l: LadoCambio, ahora: string): DecisionRestaurada => ({
  decidido: l.decidido,
  origen: l.origen,
  nota: l.nota,
  propuesta_al_decidir: l.propuesta_al_decidir,
  decidido_por_nombre: l.decidido_por_nombre,
  decidido_at: l.decidido === null ? null : ahora,
});
/** Una fila de tienda que estaba escalada (o sin decidir) antes del evento: se suelta y la reescala el total (§12.4.4, `reescalar`). */
const SUELTA: DecisionRestaurada = { decidido: null, origen: null, nota: null, propuesta_al_decidir: null, decidido_por_nombre: null, decidido_at: null };

function elegir<K extends string>(origen: Record<string, unknown>, columnas: readonly K[]): Partial<Record<K, unknown>> {
  const salida: Partial<Record<K, unknown>> = {};
  for (const c of columnas) if (origen[c] !== undefined) salida[c] = origen[c];
  return salida;
}

/** Solo las columnas que cambian respecto de lo leído (salvo las `siempre`). */
function soloCambios<K extends string>(nuevo: Partial<Record<K, unknown>>, leido: Record<string, unknown>, siempre: readonly K[] = []): Partial<Record<K, unknown>> {
  const salida: Partial<Record<K, unknown>> = {};
  for (const k of Object.keys(nuevo) as K[]) {
    if (siempre.includes(k) || !igual(nuevo[k], leido[k])) salida[k] = nuevo[k];
  }
  return salida;
}

/** Quita la firma de una derivada cuya decisión (cifra, origen y nota) no cambia. */
function sinFirmaSiNoCambia<K extends string>(set: Partial<Record<K, unknown>>, leido: Pick<AnioDb, "decidido" | "origen" | "nota"> | Pick<TiendaPyDb, "decidido" | "origen" | "nota">): Partial<Record<K, unknown>> {
  const d = "decidido" in set ? set["decidido" as K] : leido.decidido;
  const o = "origen" in set ? set["origen" as K] : leido.origen;
  const n = "nota" in set ? set["nota" as K] : leido.nota;
  if (!igual(d, leido.decidido) || !igual(o, leido.origen) || !igual(n, leido.nota)) return set;
  const salida = { ...set };
  for (const k of FIRMA) delete salida[k as K];
  return salida;
}

/**
 * QA E2b H1: `meses_propuestos` y `curva_origen_propuesta` solo se tocan si el deshacer reescribe `meses`, y entonces quedan como los deja el modelo al
 * armar el registro sin meses previos: nulos (y sin el aviso `curva_cambio`, que solo dice que hay un reparto propuesto pendiente). Si quedaran los de
 * antes, «Aplicar curva» copiaría un reparto que suma otra cifra y `Σ meses` dejaría de ser lo vigente. Sin `meses` reescrito no se tocan.
 */
export function conciliarMesesPropuestos(
  set: Partial<Record<ColumnaRegistro, unknown>>,
  leido: Partial<Pick<AnioDb, "meses_propuestos" | "curva_origen_propuesta" | "avisos">>
): Partial<Record<ColumnaRegistro, unknown>> {
  const salida = { ...set };
  delete salida.meses_propuestos;
  delete salida.curva_origen_propuesta;
  if (!("meses" in salida)) return salida;
  // `undefined` (no leído) también se anula: nunca queda un reparto propuesto que no sume lo vigente.
  if (leido.meses_propuestos !== null) salida.meses_propuestos = null;
  if (leido.curva_origen_propuesta !== null) salida.curva_origen_propuesta = null;
  const avisos = "avisos" in salida ? salida.avisos : leido.avisos;
  if (Array.isArray(avisos) && avisos.includes("curva_cambio")) salida.avisos = avisos.filter((a) => a !== "curva_cambio");
  return salida;
}

const comoSetRegistro = (x: Partial<Record<ColumnaRegistro, unknown>>): SetRegistro => x as SetRegistro;
const comoSetTienda = (x: Partial<Record<ColumnaTienda, unknown>>): SetTienda => x as SetTienda;

/**
 * El `set` de un registro que se restaura: el registro del modelo con la decisión de «antes» (cifra, origen, propuesta al decidir, nota, firma por id y
 * nombre de quien la decidió, `decidido_at` = ahora), sus meses rehechos y las trazas. Las columnas de la decisión van siempre; las demás, si cambian.
 */
function setRestaurado(o: {
  leido: AnioDb;
  r: RegistroModelo;
  antes: LadoCambio;
  despues: LadoCambio;
  firmaId: string | null;
  lotesRevertidos: ReadonlySet<string>;
  /** La traza de IA que un rehacer repone, si la hay. */
  iaRehacer: string | null;
}): SetRegistro {
  const { leido, r, antes, despues } = o;
  // Si el evento no cambió la decisión (p. ej. solo el crecimiento propio), sus trazas tampoco: se conservan (como hace `decidirFila`).
  const decisionIgual = antes.decidido === despues.decidido && antes.origen === despues.origen;
  const lote = decisionIgual ? undefined : r.decidido !== null && antes.decision_lote_id !== null && !o.lotesRevertidos.has(antes.decision_lote_id) ? antes.decision_lote_id : null;
  const ia = decisionIgual ? undefined : r.decidido !== null && r.origen === "manual" ? o.iaRehacer : null;
  const completo = payloadAnioDecision(leido.fila_id, r, r.decidido === null ? null : o.firmaId, ia, lote);
  const elegido = elegir(completo as Record<string, unknown>, COLUMNAS_SET_REGISTRO);
  return comoSetRegistro(conciliarMesesPropuestos(soloCambios(elegido, leido as unknown as Record<string, unknown>, DECISION_REGISTRO), leido));
}

/** El `set` de un registro de tienda que solo se recalcula o reescala (derivado): solo lo que cambia, sin re-firmar lo que nadie tocó. */
function setDerivadoTienda(leido: AnioDb, r: RegistroModelo, firmaId: string | null): SetRegistro {
  const firmado = r.decidido !== null && r.decidido_at !== leido.decidido_at;
  const completo = payloadAnioDecision(leido.fila_id, r, r.decidido === null ? null : firmado ? firmaId : undefined);
  const elegido = elegir(completo as Record<string, unknown>, COLUMNAS_SET_REGISTRO);
  // Defensivo (checks de la base): sin cifra no hay lote ni IA; sin `manual`, tampoco IA.
  if (r.decidido === null && leido.decision_lote_id) elegido.decision_lote_id = null;
  if ((r.decidido === null || r.origen !== "manual") && leido.decision_ia_fila_id) elegido.decision_ia_fila_id = null;
  return comoSetRegistro(conciliarMesesPropuestos(sinFirmaSiNoCambia(soloCambios(elegido, leido as unknown as Record<string, unknown>), leido), leido));
}

/** El `set` de un registro base que solo se recalcula (la base de `Y+1` que rehace B2): las columnas del cálculo, sin decisión (`payloadAnioRecalculo`). */
function setRecalculado(leido: AnioDb, r: RegistroModelo): SetRegistro {
  const elegido = elegir(payloadAnioRecalculo(leido.fila_id, r) as Record<string, unknown>, COLUMNAS_SET_REGISTRO);
  return comoSetRegistro(conciliarMesesPropuestos(soloCambios(elegido, leido as unknown as Record<string, unknown>), leido));
}

const esperadoRegistro = (d: LadoCambio): EsperadoDecisionRegistro => ({
  decidido: d.decidido,
  origen: d.origen,
  nota: d.nota,
  crecimiento_pct: d.crecimiento_pct,
  compara_decidido: fijaOPropuesta(d.origen),
});
const esperadoTienda = (d: LadoCambio): EsperadoDecisionTienda => ({ decidido: d.decidido, origen: d.origen, nota: d.nota, compara_decidido: fijaOPropuesta(d.origen) });

const estadoDeModelo = (r: RegistroModelo, firma?: { decidido_por_nombre: string | null }): EstadoDecisionApi => ({
  decidido: r.decidido,
  origen: r.origen,
  vigente: r.decidido ?? r.propuesto,
  nota: r.nota,
  crecimiento_pct: r.crecimiento_pct,
  decidido_por_nombre: firma ? firma.decidido_por_nombre : r.decidido_por_nombre,
});
const vigenteDeSet = (leido: AnioDb, set: SetRegistro): number | null => {
  const d = "decidido" in set ? (set.decidido ?? null) : leido.decidido;
  const p = "propuesto" in set ? (set.propuesto ?? null) : leido.propuesto;
  return d ?? p;
};

// ─── El plan ───

type Contexto = {
  e: EntradaPlanDeshacer;
  Y: number;
  anios: Map<string, { a: AnioDb; f: FilaConAnios }>;
  filasPorId: Map<string, FilaConAnios>;
  totalPorId: Map<string, TiendaPyDb>;
  cambiosPorRegistro: Map<string, CambioDeshacer[]>;
  cambiosPorTotal: Map<string, CambioDeshacer[]>;
  historialPorRegistro: Map<string, CambioDeshacer[]>;
  historialPorTotal: Map<string, CambioDeshacer[]>;
  trazasRehacer: Map<string, string>;
};

const agrupar = (lista: readonly CambioDeshacer[], clave: (c: CambioDeshacer) => string | null): Map<string, CambioDeshacer[]> => {
  const m = new Map<string, CambioDeshacer[]>();
  for (const c of lista) {
    const k = clave(c);
    if (k === null) continue;
    m.set(k, [...(m.get(k) ?? []), c]);
  }
  return m;
};

/** La fila del modelo con SOLO sus registros activos (lo que cuenta en la tienda y en la poscondición de la función). */
const modeloActivo = (f: FilaConAnios, ctx: ContextoModelo): FilaModelo => aFilaModelo({ ...f, proyeccion_fila_anios: f.proyeccion_fila_anios.filter((a) => a.activo) }, ctx.k, ctx.anio);

function vacia(u: UnidadBruta, nombre: string): UnidadPlan {
  return { ...u, nombre, api: null, no: null, registrosPayload: [], tiendasPayload: [], finales: [], trazas: [], delta: new Map() };
}

function noRestaurable(u: UnidadPlan, pieza: { objetivo: "registro" | "total_tienda"; clave: string | null; anio: number; nombre: string }, m: Motivo): UnidadPlan {
  return { ...u, no: { objetivo: pieza.objetivo, clave: pieza.clave, tienda_id: u.tienda_id, anio: pieza.anio, nombre: pieza.nombre, motivo: m.motivo, texto: m.texto, por: m.por, cuando: m.cuando } };
}

const INACTIVO: Motivo = { motivo: "inactivo", texto: TEXTOS_NO_RESTAURABLE.inactivo, por: null, cuando: null };
const sumarDelta = (delta: Map<number, number>, anio: number, antes: number | null, despues: number | null) => {
  const d = (despues ?? 0) - (antes ?? 0);
  delta.set(anio, (delta.get(anio) ?? 0) + d);
};

/** Una unidad `base` (§12.4.4): `restaurarDecision` y, en `Y`, la base de `Y+1` de la fila (B2) como derivada. */
function planBase(c: Contexto, u: UnidadBruta): UnidadPlan {
  const { e, Y } = c;
  const regId = u.registros[0];
  const x = c.anios.get(regId);
  const nombreFila = e.nombreFila(u.clave ?? x?.f.clave ?? "");
  let plan = vacia(u, `${nombreFila} · ${u.anio}`);
  const pieza = { objetivo: "registro" as const, clave: u.clave, anio: u.anio, nombre: nombreFila };
  if (!x || !x.a.activo || !x.f.activo) return noRestaurable(plan, pieza, INACTIVO);
  const lado = antesDespues(c.cambiosPorRegistro.get(regId) ?? []);
  if (!lado) return noRestaurable(plan, pieza, INACTIVO);
  const { antes, despues } = lado;
  const regla = motivoRechazoDecision({
    estado: "en_trabajo",
    calculandoDesde: null,
    ahora: e.ahora,
    filaActiva: true,
    anio: x.a.anio,
    anioEnCurso: Y,
    vendido: x.a.vendido,
    propuesto: x.a.propuesto,
    decidido: antes.decidido,
    origen: antes.origen === "propuesta" ? "propuesta" : "manual",
  });
  const motivo = motivoDePieza({
    objetivo: "registro",
    actual: x.a,
    lado,
    historial: c.historialPorRegistro.get(regId) ?? [],
    eventoId: e.evento.id,
    anio: x.a.anio,
    anioEnCurso: Y,
    cifraRestaurada: antes.decidido,
    regla,
    nombreDeEvento: e.nombreDeEvento,
  });
  if (motivo) return noRestaurable(plan, pieza, motivo);

  const fila = modeloActivo(x.f, e.ctx);
  const tiendasDeLaFila = e.filas
    .filter((f) => f.activo && f.tienda_id !== null && f.gml_id === x.f.gml_id && f.agrupacion_marca_id === x.f.agrupacion_marca_id && (f.equivalencia_id ?? null) === (x.f.equivalencia_id ?? null))
    .map((f) => modeloActivo(f, e.ctx));
  const crecimiento = mismoNumero(antes.crecimiento_pct, despues.crecimiento_pct) ? undefined : antes.crecimiento_pct;
  const nuevo = restaurarDecision(fila, tiendasDeLaFila, x.a.anio, restauradaDe(antes, e.ahora), e.ctx, crecimiento);
  const r = registroDe(nuevo, x.a.anio);
  if (!r) return noRestaurable(plan, pieza, INACTIVO);
  const set = setRestaurado({ leido: x.a, r, antes, despues, firmaId: antes.decidido_por_id, lotesRevertidos: e.lotesRevertidos, iaRehacer: c.trazasRehacer.get(regId) ?? null });
  const registros: PiezaRegistro[] = [{ id: regId, restaura: true, esperado: { updated_at: x.a.updated_at, decision: esperadoRegistro(despues) }, set }];
  const delta = new Map<number, number>();
  sumarDelta(delta, x.a.anio, x.a.decidido ?? x.a.propuesto, r.vigente);
  if (x.a.anio === Y) {
    const sig = registroDe(nuevo, Y + 1);
    const leidoSig = x.f.proyeccion_fila_anios.find((a) => a.anio === Y + 1 && a.activo);
    if (sig && leidoSig) {
      const setSig = setRecalculado(leidoSig, sig);
      if (Object.keys(setSig).length > 0) {
        registros.push({ id: leidoSig.id, restaura: false, esperado: { updated_at: leidoSig.updated_at }, set: setSig });
        sumarDelta(delta, Y + 1, leidoSig.decidido ?? leidoSig.propuesto, vigenteDeSet(leidoSig, setSig));
      }
    }
  }
  const trazas = x.a.decision_ia_fila_id && set.decision_ia_fila_id === null ? [{ fila_anio_id: regId, decision_ia_fila_id: x.a.decision_ia_fila_id }] : [];
  const vuelveA = estadoDeModelo(r, { decidido_por_nombre: r.decidido === null ? null : antes.decidido_por_nombre });
  plan = {
    ...plan,
    registrosPayload: registros,
    trazas,
    delta,
    api: {
      forma: u.forma,
      clave: u.clave,
      tienda_id: null,
      anio: x.a.anio,
      nombre: plan.nombre,
      registros: [{ fila_anio_id: regId, nombre: nombreFila, ahora: estadoDeAnio(x.a), vuelve_a: vuelveA }],
      total_tienda: null,
      reescala_filas: 0,
    },
  };
  return plan;
}

/**
 * QA E2b H2: la forma del final de `(tienda, año)`. Solo el año de la unidad lleva su forma: en `mover` la función exige además fijadas <= total (D3 de
 * 07b), y eso vale para el año que se mueve. El año siguiente (`Y+1` tras una unidad en `Y`) no se mueve: `planTienda` lo vuelve a aplicar con su total
 * guardado, así que su final es `reescalar` si tiene total decidido y `fila_tienda` si no. Sus fijadas pueden quedar por encima de su total (un estado
 * legítimo que el deshacer no crea ni corrige), y la función no lo rechaza.
 */
export function formaDeFinal(u: Pick<UnidadBruta, "forma" | "anio">, anio: number, decidido: number | null): FinalTienda["forma"] {
  if (anio === u.anio) return u.forma === "base" ? "fila_tienda" : u.forma;
  return decidido !== null ? "reescalar" : "fila_tienda";
}

/** Una unidad de tienda (`fila_tienda`, `mover`, `reescalar`; §12.4.4) con la lógica de `propagarTienda` (`planTienda`) y la tienda entera en el payload (I6). */
function planDeTienda(c: Contexto, u: UnidadBruta): UnidadPlan {
  const { e, Y } = c;
  const tiendaId = u.tienda_id as string;
  const codigo = e.codigoTienda(tiendaId);
  let plan = vacia(u, `Tienda ${codigo} · ${u.anio}`);
  const anios = u.anio === Y ? [Y, Y + 1] : [u.anio];
  const nombreDe = (f: FilaConAnios, anio: number) => `${e.nombreFila(f.clave)}${anio !== u.anio ? ` · ${anio}` : ""}`;

  // 1. inactivo (§12.4.3, punto 1): un registro, su fila o el total que el evento tocó ya no está activo.
  const restaurados = u.registros.map((id) => ({ id, x: c.anios.get(id) }));
  for (const { x } of restaurados) {
    if (!x || !x.a.activo || !x.f.activo) {
      return noRestaurable(plan, { objetivo: "registro", clave: x?.f.clave ?? null, anio: x?.a.anio ?? u.anio, nombre: x ? nombreDe(x.f, x.a.anio) : plan.nombre }, INACTIVO);
    }
  }
  const totalesRest = u.totales.map((id) => ({ id, t: c.totalPorId.get(id) }));
  const piezaTotal = (anio: number) => ({ objetivo: "total_tienda" as const, clave: null, anio, nombre: `Total de la tienda ${codigo} · ${anio}` });
  for (const { t } of totalesRest) if (!t || !t.activo) return noRestaurable(plan, piezaTotal(t?.anio ?? u.anio), INACTIVO);
  if (totalesRest.some(({ t }) => t && t.anio !== u.anio)) return noRestaurable(plan, piezaTotal(u.anio), { motivo: "regla", texto: TEXTOS_NO_RESTAURABLE.dos_anios, por: null, cuando: null });

  // 2 a 4: cambiado después, bajo lo vendido y reglas, pieza por pieza (la primera que falla decide).
  const ladosReg = new Map<string, NonNullable<ReturnType<typeof antesDespues>>>();
  for (const { id, x } of restaurados) {
    if (!x) continue;
    const lado = antesDespues(c.cambiosPorRegistro.get(id) ?? []);
    if (!lado) return noRestaurable(plan, { objetivo: "registro", clave: x.f.clave, anio: x.a.anio, nombre: nombreDe(x.f, x.a.anio) }, INACTIVO);
    ladosReg.set(id, lado);
    const suelta = u.forma === "reescalar" && !fijaOPropuesta(lado.antes.origen);
    const cifra = suelta ? null : lado.antes.decidido;
    const regla = motivoRechazoDecision({
      estado: "en_trabajo",
      calculandoDesde: null,
      ahora: e.ahora,
      filaActiva: true,
      anio: x.a.anio,
      anioEnCurso: Y,
      vendido: x.a.vendido,
      propuesto: x.a.propuesto,
      decidido: cifra,
      origen: "manual",
    });
    const m = motivoDePieza({
      objetivo: "registro",
      actual: x.a,
      lado,
      historial: c.historialPorRegistro.get(id) ?? [],
      eventoId: e.evento.id,
      anio: x.a.anio,
      anioEnCurso: Y,
      cifraRestaurada: cifra,
      regla,
      nombreDeEvento: e.nombreDeEvento,
    });
    if (m) return noRestaurable(plan, { objetivo: "registro", clave: x.f.clave, anio: x.a.anio, nombre: nombreDe(x.f, x.a.anio) }, m);
  }
  let ladoTotal: NonNullable<ReturnType<typeof antesDespues>> | null = null;
  let totalRest: TiendaPyDb | null = null;
  for (const { id, t } of totalesRest) {
    if (!t) continue;
    const lado = antesDespues(c.cambiosPorTotal.get(id) ?? []);
    if (!lado) return noRestaurable(plan, piezaTotal(t.anio), INACTIVO);
    const regla = lado.antes.decidido === null ? null : motivoRechazoTotalTienda({ anio: t.anio, anioEnCurso: Y, nuevoTotal: lado.antes.decidido, vendidoTienda: t.vendido });
    const m = motivoDePieza({
      objetivo: "total_tienda",
      actual: { ...t, crecimiento_pct: null },
      lado,
      historial: c.historialPorTotal.get(id) ?? [],
      eventoId: e.evento.id,
      anio: t.anio,
      anioEnCurso: Y,
      cifraRestaurada: lado.antes.decidido,
      regla,
      nombreDeEvento: e.nombreDeEvento,
    });
    if (m) return noRestaurable(plan, piezaTotal(t.anio), m);
    ladoTotal = lado;
    totalRest = t;
  }

  // 3. Qué se escribe: restaurar las filas tocadas y aplicar la lógica de `propagarTienda` (la función pura común, riesgo 1 de §12.8).
  const filasTienda = [...new Map(e.filas.filter((f) => f.tienda_id === tiendaId).map((f) => [f.id, f])).values()];
  const totalesActivos = e.totales.filter((t) => t.activo);
  const totalAnio = totalesActivos.find((t) => t.tienda_id === tiendaId && t.anio === u.anio) ?? null;
  let modelos = filasTienda.filter((f) => f.activo).map((f) => modeloActivo(f, e.ctx));
  for (const { id, x } of restaurados) {
    const lado = ladosReg.get(id);
    if (!x || !lado) continue;
    const suelta = u.forma === "reescalar" && !fijaOPropuesta(lado.antes.origen);
    const crecimiento = mismoNumero(lado.antes.crecimiento_pct, lado.despues.crecimiento_pct) ? undefined : lado.antes.crecimiento_pct;
    modelos = modelos.map((m) => (m.clave === x.f.clave ? restaurarDecisionTienda(m, x.a.anio, suelta ? SUELTA : restauradaDe(lado.antes, e.ahora), e.ctx, crecimiento) : m));
  }
  const antesTotal = ladoTotal?.antes ?? null;
  let decision: DecisionTotalTienda | null = null;
  let mover: MoverTotalTienda | null = null;
  let firma: FirmaPlanTienda;
  if (u.forma === "mover" && antesTotal && antesTotal.decidido !== null) {
    mover = { decidido: antesTotal.decidido, nota: antesTotal.nota };
    firma = { id: antesTotal.decidido_por_id, nombre: antesTotal.decidido_por_nombre, at: e.ahora };
  } else if (u.forma === "reescalar" && antesTotal) {
    // `origen: manual` con la cifra de antes: «propuesta» haría que `aplicarDecisionTienda` tomara la propuesta de HOY. El origen de antes se repone abajo.
    decision = antesTotal.decidido === null ? { decidido: null, origen: "manual", nota: null } : { decidido: antesTotal.decidido, origen: "manual", nota: antesTotal.nota };
    firma = { id: antesTotal.decidido_por_id, nombre: antesTotal.decidido_por_nombre, at: e.ahora };
  } else {
    // Sin decisión de total: se conserva el total guardado (si lo hay) y se re-escala con él, firmado como hoy (así no se re-firma lo que no cambia).
    firma = { id: totalAnio?.decidido_por_id ?? null, nombre: totalAnio?.decidido_por_nombre ?? null, at: totalAnio?.decidido_at ?? e.ahora };
  }
  const pt = planTienda({ modelos, totales: totalesActivos, ctx: e.ctx, tiendaId, anio: u.anio, decision, mover, firma });
  const finalesModelo = new Map(pt.filas.map((f) => [f.clave, f]));

  // B2: la base de `Y+1` de las GML-AM de la tienda (derivada, sin decisión).
  const grupo = pt.clavesBase.length > 0 ? e.filas.filter((f) => f.activo && pt.gmlIdsBase.includes(f.gml_id)).map((f) => modeloActivo(f, e.ctx)) : [];
  const bases = pt.clavesBase.length > 0 ? basesSiguienteDeTienda([...new Map(grupo.map((g) => [g.clave, g])).values()], pt.filas, pt.clavesBase, e.ctx) : [];

  // 4. Las piezas: TODOS los registros activos de la tienda en los años que toca (I6) y sus totales activos; luego las bases de B2.
  const registros: PiezaRegistro[] = [];
  const tiendas: PiezaTienda[] = [];
  const apiRegistros: RegistroDeshacerApi[] = [];
  const delta = new Map<number, number>();
  const trazas: TrazaQuitada[] = [];
  let reescala = 0;
  const idsRestaura = new Set(u.registros);
  for (const f of filasTienda.filter((x) => x.activo)) {
    const m = finalesModelo.get(f.clave);
    for (const anio of anios) {
      const a = f.proyeccion_fila_anios.find((x) => x.anio === anio && x.activo);
      if (!a) continue;
      const r = m ? registroDe(m, anio) : undefined;
      if (!r) {
        registros.push({ id: a.id, restaura: false, esperado: { updated_at: a.updated_at }, set: {} });
        continue;
      }
      if (idsRestaura.has(a.id)) {
        const lado = ladosReg.get(a.id);
        if (!lado) continue;
        // La firma de lo restaurado es la de «antes» (quien decidió esa cifra); si quedó escalada (se soltó), la del total.
        const tal = fijaOPropuesta(r.origen) && r.decidido === lado.antes.decidido;
        const rFirmado: RegistroModelo = tal ? { ...r, decidido_por_nombre: lado.antes.decidido_por_nombre, decidido_at: e.ahora } : r;
        const set = setRestaurado({
          leido: a,
          r: rFirmado,
          antes: lado.antes,
          despues: lado.despues,
          firmaId: tal ? lado.antes.decidido_por_id : firma.id,
          lotesRevertidos: e.lotesRevertidos,
          iaRehacer: c.trazasRehacer.get(a.id) ?? null,
        });
        registros.push({ id: a.id, restaura: true, esperado: { updated_at: a.updated_at, decision: esperadoRegistro(lado.despues) }, set });
        if (a.decision_ia_fila_id && set.decision_ia_fila_id === null) trazas.push({ fila_anio_id: a.id, decision_ia_fila_id: a.decision_ia_fila_id });
        apiRegistros.push({ fila_anio_id: a.id, nombre: nombreDe(f, anio), ahora: estadoDeAnio(a), vuelve_a: estadoDeModelo(rFirmado) });
        sumarDelta(delta, anio, a.decidido ?? a.propuesto, rFirmado.vigente);
      } else {
        const set = setDerivadoTienda(a, r, firma.id);
        registros.push({ id: a.id, restaura: false, esperado: { updated_at: a.updated_at }, set });
        if (anio === u.anio && "decidido" in set) reescala += 1;
        sumarDelta(delta, anio, a.decidido ?? a.propuesto, vigenteDeSet(a, set));
      }
    }
  }
  let apiTotal: UnidadDeshacerApi["total_tienda"] = null;
  for (const anio of anios) {
    const t = totalesActivos.find((x) => x.tienda_id === tiendaId && x.anio === anio);
    if (!t) continue;
    const cambio = pt.totales.find((x) => x.id === t.id)?.cambio ?? {};
    if (totalRest && t.id === totalRest.id && ladoTotal) {
      const a = ladoTotal.antes;
      // Nota de B1: el total queda con el origen, la propuesta al decidir y la firma de «antes» (no los de `planTienda`).
      const restaurado = {
        ...elegir(cambio as Record<string, unknown>, COLUMNAS_SET_TIENDA),
        decidido: a.decidido === null ? null : (cambio.decidido ?? a.decidido),
        origen: a.decidido === null ? null : a.origen,
        propuesta_al_decidir: a.decidido === null ? null : a.propuesta_al_decidir,
        nota: a.decidido === null ? null : a.nota,
        decidido_at: a.decidido === null ? null : e.ahora,
        decidido_por_id: a.decidido === null ? null : a.decidido_por_id,
        decidido_por_nombre: a.decidido === null ? null : a.decidido_por_nombre,
      };
      const set = comoSetTienda(soloCambios(restaurado, t as unknown as Record<string, unknown>, DECISION_TIENDA));
      tiendas.push({ id: t.id, restaura: true, esperado: { updated_at: t.updated_at, decision: esperadoTienda(ladoTotal.despues) }, set });
      const vuelve: EstadoDecisionApi = {
        decidido: set.decidido ?? null,
        origen: origenDe(set.origen),
        vigente: set.decidido ?? ("propuesto" in set ? (set.propuesto ?? null) : t.propuesto),
        nota: set.nota ?? null,
        crecimiento_pct: null,
        decidido_por_nombre: set.decidido_por_nombre ?? null,
      };
      apiTotal = { ahora: estadoDeTotal(t), vuelve_a: vuelve };
    } else {
      const set = comoSetTienda(sinFirmaSiNoCambia(soloCambios(elegir(cambio as Record<string, unknown>, COLUMNAS_SET_TIENDA), t as unknown as Record<string, unknown>), t));
      tiendas.push({ id: t.id, restaura: false, esperado: { updated_at: t.updated_at }, set });
    }
  }
  for (const b of bases) {
    const fb = e.filas.find((f) => f.clave === b.clave && f.activo);
    const leidoSig = fb?.proyeccion_fila_anios.find((a) => a.anio === Y + 1 && a.activo);
    const sig = registroDe(b, Y + 1);
    if (!leidoSig || !sig || registros.some((x) => x.id === leidoSig.id)) continue;
    const set = setRecalculado(leidoSig, sig);
    if (Object.keys(set).length === 0) continue;
    registros.push({ id: leidoSig.id, restaura: false, esperado: { updated_at: leidoSig.updated_at }, set });
    sumarDelta(delta, Y + 1, leidoSig.decidido ?? leidoSig.propuesto, vigenteDeSet(leidoSig, set));
  }

  // 5. El estado final de cada (tienda, año) con piezas (I6, decisión 437): lo que la función vuelve a sumar después de escribir (DE009).
  const finales: FinalTienda[] = [];
  for (const anio of anios) {
    const hayRegistros = filasTienda.some((f) => f.activo && f.proyeccion_fila_anios.some((a) => a.anio === anio && a.activo));
    const t = totalesActivos.find((x) => x.tienda_id === tiendaId && x.anio === anio);
    if (!hayRegistros && !t) continue;
    const setTotal = t ? tiendas.find((x) => x.id === t.id)?.set : undefined;
    const decidido = t ? (setTotal && "decidido" in setTotal ? (setTotal.decidido ?? null) : t.decidido) : null;
    let suma_fijadas = 0;
    let suma_vigente = 0;
    for (const f of filasTienda.filter((x) => x.activo)) {
      const a = f.proyeccion_fila_anios.find((x) => x.anio === anio && x.activo);
      if (!a) continue;
      const set = registros.find((x) => x.id === a.id)?.set ?? {};
      const d = "decidido" in set ? (set.decidido ?? null) : a.decidido;
      const o = "origen" in set ? (set.origen ?? null) : a.origen;
      const p = "propuesto" in set ? (set.propuesto ?? null) : a.propuesto;
      if (o === "manual" && d !== null) suma_fijadas += d;
      suma_vigente += d ?? p ?? 0;
    }
    finales.push({ tienda_id: tiendaId, anio, forma: formaDeFinal(u, anio, decidido), decidido, suma_fijadas, suma_vigente });
  }
  // D3 de 07b: en «mover» las fijadas nunca pasan del total (la función lo exige: DE009). Si pasaría, no se restaura.
  const finalAnio = finales.find((f) => f.anio === u.anio);
  if (u.forma === "mover" && finalAnio && finalAnio.decidido !== null && finalAnio.suma_fijadas > finalAnio.decidido) {
    return noRestaurable(plan, piezaTotal(u.anio), { motivo: "regla", texto: TEXTOS_NO_RESTAURABLE.fijadas_exceden, por: null, cuando: null });
  }

  plan = {
    ...plan,
    registrosPayload: registros,
    tiendasPayload: tiendas,
    finales,
    trazas,
    delta,
    api: { forma: u.forma, clave: null, tienda_id: tiendaId, anio: u.anio, nombre: plan.nombre, registros: apiRegistros, total_tienda: apiTotal, reescala_filas: u.forma === "mover" ? 0 : reescala },
  };
  return plan;
}

/** Las trazas de IA que quitó el deshacer que ahora se rehace (`resumen.trazas`), solo las que todavía existen. */
function trazasDeRehacer(evento: EventoDeshacer, existentes: ReadonlySet<string>): Map<string, string> {
  const m = new Map<string, string>();
  if (evento.tipo !== "deshacer") return m;
  const lista = objeto(evento.resumen).trazas;
  if (!Array.isArray(lista)) return m;
  for (const t of lista) {
    const o = objeto(t);
    const reg = texto(o.fila_anio_id);
    const ia = texto(o.decision_ia_fila_id);
    if (reg && ia && existentes.has(ia)) m.set(reg, ia);
  }
  return m;
}

/**
 * §12.4.5: la huella del plan (sha-256): el evento, `calculado_at` y `hasta_periodo`, cada unidad restaurable con sus piezas (ids, `updated_at`, estado
 * esperado y `set`, sin `decidido_at`, que lleva la hora del deshacer) y sus finales, y cada no restaurable con su motivo. Si al confirmar el plan es otro,
 * la huella cambia (`409 vista_previa_vieja`).
 */
export function huellaDePlan(o: {
  eventoId: string;
  calculado_at: string | null;
  hasta_periodo: string;
  unidades: readonly UnidadPlan[];
}): string {
  const sinHora = (set: Record<string, unknown>) => {
    const s = { ...set };
    delete s.decidido_at;
    return s;
  };
  const cuerpo = {
    evento: o.eventoId,
    calculado_at: o.calculado_at,
    hasta_periodo: o.hasta_periodo,
    unidades: o.unidades.map((u) =>
      u.api
        ? {
            forma: u.forma,
            clave: u.clave,
            tienda_id: u.tienda_id,
            anio: u.anio,
            registros: [...u.registrosPayload].sort((a, b) => (a.id < b.id ? -1 : 1)).map((p) => ({ ...p, set: sinHora(p.set as Record<string, unknown>) })),
            tiendas: [...u.tiendasPayload].sort((a, b) => (a.id < b.id ? -1 : 1)).map((p) => ({ ...p, set: sinHora(p.set as Record<string, unknown>) })),
            finales: u.finales,
          }
        : { no: u.no ? { objetivo: u.no.objetivo, clave: u.no.clave, tienda_id: u.no.tienda_id, anio: u.no.anio, motivo: u.no.motivo } : null, forma: u.forma, clave: u.clave, tienda_id: u.tienda_id, anio: u.anio }
    ),
  };
  return sha256(jsonEstable(cuerpo));
}

/**
 * §12.4: el plan del deshacer (vista previa y escritura, la MISMA función). Unidades → por cada una, restaurable o no (con el motivo de su primera pieza que
 * falla) → piezas del payload (sin ids repetidos; una pieza que se restaura gana a una derivada), finales por `(tienda, año)`, trazas quitadas, resumen
 * (decisiones restauradas, totales restaurados y Δ por año de lo vigente de los registros) y huella.
 */
export function planDeshacer(e: EntradaPlanDeshacer): PlanDeshacer {
  const Y = e.ctx.anio;
  const cambios = cambiosActivos(e.cambios);
  const historial = cambiosActivos(e.historial);
  const anios = new Map<string, { a: AnioDb; f: FilaConAnios }>();
  for (const f of e.filas) for (const a of f.proyeccion_fila_anios) anios.set(a.id, { a, f });
  const c: Contexto = {
    e,
    Y,
    anios,
    filasPorId: new Map(e.filas.map((f) => [f.id, f])),
    totalPorId: new Map(e.totales.map((t) => [t.id, t])),
    cambiosPorRegistro: agrupar(cambios, (x) => (x.objetivo === "registro" ? x.fila_anio_id : null)),
    cambiosPorTotal: agrupar(cambios, (x) => (x.objetivo === "total_tienda" ? x.proyeccion_tienda_id : null)),
    historialPorRegistro: agrupar(historial, (x) => (x.objetivo === "registro" ? x.fila_anio_id : null)),
    historialPorTotal: agrupar(historial, (x) => (x.objetivo === "total_tienda" ? x.proyeccion_tienda_id : null)),
    trazasRehacer: trazasDeRehacer(e.evento, e.iaExistentes),
  };
  const rampa = rampaCambiada(e.evento);
  const brutas = rampa ? [] : unidadesDeEvento(e.evento, cambios);
  const unidades = brutas.map((u) => (u.tienda_id === null ? planBase(c, u) : planDeTienda(c, u))).sort((a, b) => a.anio - b.anio || (a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0));

  const restaurables = unidades.filter((u) => u.api !== null);
  const registros = new Map<string, PiezaRegistro>();
  const tiendas = new Map<string, PiezaTienda>();
  const finales = new Map<string, FinalTienda>();
  for (const u of restaurables) {
    for (const p of u.registrosPayload) {
      const previa = registros.get(p.id);
      if (!previa || (p.restaura && !previa.restaura)) registros.set(p.id, p);
    }
    for (const p of u.tiendasPayload) {
      const previa = tiendas.get(p.id);
      if (!previa || (p.restaura && !previa.restaura)) tiendas.set(p.id, p);
    }
    for (const f of u.finales) finales.set(`${f.tienda_id}#${f.anio}`, f);
  }
  const delta = new Map<number, number>();
  for (const u of restaurables) for (const [anio, d] of u.delta) delta.set(anio, (delta.get(anio) ?? 0) + d);
  const listaRegistros = [...registros.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const listaTiendas = [...tiendas.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    sin_cambios: cambios.length === 0,
    rampa_cambiada: rampa,
    es_rehacer: e.evento.tipo === "deshacer",
    unidades,
    restaurables: restaurables.map((u) => u.api as UnidadDeshacerApi),
    no_restaurables: unidades.filter((u) => u.no !== null).map((u) => u.no as NoRestaurableApi),
    registros: listaRegistros,
    tiendas: listaTiendas,
    finales: [...finales.values()].sort((a, b) => (a.tienda_id < b.tienda_id ? -1 : a.tienda_id > b.tienda_id ? 1 : a.anio - b.anio)),
    trazas: restaurables.flatMap((u) => u.trazas),
    resumen: {
      registros: listaRegistros.filter((p) => p.restaura).length,
      tiendas: listaTiendas.filter((p) => p.restaura).length,
      delta_por_anio: [...delta].sort(([a], [b]) => a - b).map(([anio, delta_u]) => ({ anio, delta_u: Math.round(delta_u) })),
    },
    huella: huellaDePlan({ eventoId: e.evento.id, calculado_at: e.proyeccion.calculado_at, hasta_periodo: e.proyeccion.hasta_periodo, unidades }),
  };
}

/** Las GML de las bases de `Y+1` que rehace B2 tras una unidad de tienda en `Y` (lo que el servicio lee antes de planificar), como `planTienda`. */
export function gmlsBaseDeTienda(filasTienda: readonly FilaConAnios[], tiendaId: string, anio: number, ctx: Pick<ContextoModelo, "anio" | "mismasSiguiente">): string[] {
  if (anio !== ctx.anio || !ctx.mismasSiguiente.has(tiendaId)) return [];
  const gmls = filasTienda.filter((f) => f.tienda_id === tiendaId && f.proyeccion_fila_anios.some((a) => a.anio === ctx.anio && a.bloque === "nuevas")).map((f) => f.gml_id);
  return [...new Set(gmls)].sort();
}

/** Los lotes (`decision_lote_id` de «antes») que el deshacer repondría: el servicio lee cuáles ya se revirtieron (`lotesRevertidos`). */
export function lotesDeCambios(cambios: readonly Pick<CambioDeshacer, "antes" | "activo">[]): string[] {
  return [...new Set(cambiosActivos(cambios).map((c) => ladoDe(c.antes).decision_lote_id).filter((x): x is string => x !== null))].sort();
}

/** En un rehacer, las propuestas de IA que quitó el deshacer (`resumen.trazas`): el servicio lee cuáles siguen existiendo (`iaExistentes`). */
export function propuestasIaDeRehacer(evento: Pick<EventoDeshacer, "tipo" | "resumen">): string[] {
  if (evento.tipo !== "deshacer") return [];
  const lista = objeto(evento.resumen).trazas;
  if (!Array.isArray(lista)) return [];
  return [...new Set(lista.map((t) => texto(objeto(t).decision_ia_fila_id)).filter((x): x is string => x !== null))].sort();
}

// ─── El payload de `deshacer_evento_proyeccion` (0057) ───

/** El `resumen` del evento `deshacer`: la huella (idempotencia por autor y huella, I3), las unidades con su forma (para el rehacer), lo restaurado y las trazas quitadas. */
export function resumenDelDeshacer(plan: Pick<PlanDeshacer, "huella" | "restaurables" | "resumen" | "trazas">): Record<string, Json> {
  const resumen: Record<string, Json> = {
    huella: plan.huella,
    unidades: plan.restaurables.map((u) => ({ forma: u.forma, anio: u.anio, clave: u.clave, tienda_id: u.tienda_id })),
    registros: plan.resumen.registros,
    tiendas: plan.resumen.tiendas,
    delta_por_anio: plan.resumen.delta_por_anio,
  };
  if (plan.trazas.length > 0) resumen.trazas = plan.trazas.map((t) => ({ fila_anio_id: t.fila_anio_id, decision_ia_fila_id: t.decision_ia_fila_id }));
  // `check` de la base: el resumen no pasa de 12 KB. Las trazas son lo primero que sobra: si no caben, se guardan sin ellas (un rehacer no las repone).
  // Si aun así pasa del tope, `excedeTopes` lo marca como demasiado grande y no se llama a la función.
  if (bytesDe(resumen) > TOPE_RESUMEN_BYTES) delete resumen.trazas;
  return resumen;
}

const bytesDe = (v: Json): number => Buffer.byteLength(JSON.stringify(v), "utf8");

/**
 * Seguridad H3: ¿el plan pasa de los topes de la 0057? Más de 2 000 registros, más de 200 totales de tienda o un `resumen` de más de ~10 000 bytes de
 * texto (ya sin trazas). La función lo rechazaría con DE001 (un 500); el servidor responde antes `409 demasiado_grande` y la vista previa lo marca como
 * no confirmable.
 */
export function excedeTopes(plan: Pick<PlanDeshacer, "registros" | "tiendas" | "huella" | "restaurables" | "resumen" | "trazas">): boolean {
  if (plan.registros.length > TOPE_REGISTROS_DESHACER || plan.tiendas.length > TOPE_TIENDAS_DESHACER) return true;
  return bytesDe(resumenDelDeshacer(plan)) > TOPE_RESUMEN_BYTES;
}

/** El `resumen` (lo que ve la pantalla) de un deshacer ya guardado: el de su evento (`registros`, `tiendas`, `delta_por_anio`). */
export function resumenGuardado(resumen: Json | null | undefined): ResumenDeshacerApi {
  const o = objeto(resumen);
  const lista = Array.isArray(o.delta_por_anio) ? o.delta_por_anio : [];
  return {
    registros: numero(o.registros) ?? 0,
    tiendas: numero(o.tiendas) ?? 0,
    delta_por_anio: lista.flatMap((x) => {
      const d = objeto(x);
      const anio = numero(d.anio);
      const delta = numero(d.delta_u);
      return anio === null || delta === null ? [] : [{ anio, delta_u: delta }];
    }),
  };
}

/** La huella guardada en el `resumen` de un deshacer (`null` si no la tiene). */
export const huellaGuardada = (resumen: Json | null | undefined): string | null => {
  const h = objeto(resumen).huella;
  return typeof h === "string" ? h : null;
};

/**
 * El payload EXACTO de `deshacer_evento_proyeccion` (contrato de la 0057): `evento` (con `resumen.huella` y `resumen.unidades`), `esperado_proyeccion`
 * (`calculado_at` como se leyó, clave obligatoria aunque sea `null`; `hasta_periodo` `aaaa-mm-dd`), `registros`, `tiendas` y `finales`. `decision` solo en las
 * piezas que se restauran; `set` en toda pieza (`{}` en una derivada que solo bloquea y compara).
 */
export function armarPayload(
  plan: PlanDeshacer,
  o: { proyeccion_id: string; evento_id: string; perfil_id: string; nota: string | null; calculado_at: string | null; hasta_periodo: string }
): Json {
  const pieza = (p: PiezaRegistro | PiezaTienda): Record<string, Json> => {
    const esperado: Record<string, Json> = { updated_at: p.esperado.updated_at };
    if (p.restaura && p.esperado.decision) esperado.decision = { ...p.esperado.decision };
    return { id: p.id, restaura: p.restaura, esperado, set: p.set as unknown as Json };
  };
  return {
    evento: {
      proyeccion_id: o.proyeccion_id,
      deshace_evento_id: o.evento_id,
      perfil_id: o.perfil_id,
      nota: o.nota,
      resumen: resumenDelDeshacer(plan),
    },
    esperado_proyeccion: { calculado_at: o.calculado_at, hasta_periodo: o.hasta_periodo.slice(0, 10) },
    registros: plan.registros.map(pieza),
    tiendas: plan.tiendas.map(pieza),
    finales: plan.finales.map((f) => ({ ...f })),
  };
}

// ─── Errores de la función (§12.2.1) ───

export const MENSAJES_DESHACER = {
  evento_no_encontrado: "Ese cambio no existe en la proyección. Recarga el historial.",
  no_es_viva: "Es de una foto: solo lectura. Solo se deshace en la proyección viva.",
  ya_deshecho: "Este cambio ya se deshizo. Recarga el historial.",
  nada_que_deshacer: "Nada que deshacer: todo cambió después.",
  sin_cambios: "No cambió ninguna decisión: no hay nada que deshacer.",
  calculo_en_curso: "La proyección se está calculando. Espera a que termine y vuelve a intentarlo.",
  vista_previa_vieja: "La proyección cambió mientras mirabas: esta es la vista previa de ahora.",
  datos_cambiaron: "La proyección cambió mientras se deshacía. No cambió nada: mira la vista previa de ahora.",
  operacion_cruzada: "Otra operación se cruzó con el deshacer. No cambió nada: vuelve a intentarlo.",
  perfil_no_valido: "Tu usuario no puede deshacer (perfil inactivo o sin rol). Pide a un admin que lo revise.",
  no_deshacible: "Este cambio no se puede deshacer.",
  rampa: "Cambió la rampa de la tienda: se corrige a mano en Tiendas.",
  demasiado_grande: "Este cambio es demasiado grande para deshacerlo de una vez. Corrige las cifras a mano o pide ayuda a soporte.",
  error_plan: "No se pudo deshacer: el plan no cuadró con la base. No cambió nada; vuelve a intentarlo y, si se repite, avisa a soporte.",
} as const;

export type RechazoDeshacer = { status: 403 | 409 | 500; codigo: string; mensaje: string; registrar: boolean };

/**
 * SQLSTATE de `deshacer_evento_proyeccion` → la respuesta: DE001 a DE009 (el mensaje de la base empieza por el nombre) y 40P01 / 55P03 →
 * `409 operacion_cruzada` (la transacción se deshizo entera; sin reintento automático, §12.4.5). DE001, DE007 y DE009 son errores del planificador:
 * `500` y al log. Salvo el DE001 de los topes (`details = 'demasiado_grande'`, o el mensaje `payload_invalido: demasiado_grande…`): es el mismo
 * `409 demasiado_grande` que da el servidor antes de llamar (Seguridad H3), por si el `pg_column_size` del resumen pesa más que su texto.
 * `null` = otro error (lo traduce `traducirErrorDb`).
 */
export function rechazoDeshacer(codigoSql: string | undefined, error?: { message?: string | null; details?: string | null } | null): RechazoDeshacer | null {
  const M = MENSAJES_DESHACER;
  switch (codigoSql) {
    case "DE001":
      if (error?.details === "demasiado_grande" || (error?.message ?? "").startsWith("payload_invalido: demasiado_grande")) {
        return { status: 409, codigo: "demasiado_grande", mensaje: M.demasiado_grande, registrar: false };
      }
      return { status: 500, codigo: "payload_invalido", mensaje: M.error_plan, registrar: true };
    case "DE002":
      return { status: 409, codigo: "no_es_viva", mensaje: M.no_es_viva, registrar: false };
    case "DE003":
      return { status: 409, codigo: "calculo_en_curso", mensaje: M.calculo_en_curso, registrar: false };
    case "DE004":
      return { status: 409, codigo: "no_deshacible", mensaje: M.no_deshacible, registrar: false };
    case "DE005":
      return { status: 409, codigo: "ya_deshecho", mensaje: M.ya_deshecho, registrar: false };
    case "DE006":
      return { status: 409, codigo: "datos_cambiaron", mensaje: M.datos_cambiaron, registrar: false };
    case "DE007":
      return { status: 500, codigo: "meses_descuadrados", mensaje: M.error_plan, registrar: true };
    case "DE008":
      return { status: 403, codigo: "perfil_no_valido", mensaje: M.perfil_no_valido, registrar: false };
    case "DE009":
      return { status: 500, codigo: "tienda_descuadrada", mensaje: M.error_plan, registrar: true };
    case "40P01":
    case "55P03":
      return { status: 409, codigo: "operacion_cruzada", mensaje: M.operacion_cruzada, registrar: false };
    default:
      return null;
  }
}

/** La salida de la función: `{ evento_id, repetida, registros, tiendas }`, o `null` si no tiene esa forma. */
export function comoResultadoDeshacer(data: unknown): { evento_id: string; repetida: boolean; registros: number; tiendas: number } | null {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;
  if (typeof o.evento_id !== "string" || typeof o.repetida !== "boolean") return null;
  return { evento_id: o.evento_id, repetida: o.repetida, registros: Number(o.registros ?? 0), tiendas: Number(o.tiendas ?? 0) };
}
