import type { Json, Tables, TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import { avanceAcumulado } from "./cierre";
import type { CrecimientoDeFila } from "./crecimientos";
import type { FilaPlana } from "./matriz";
import { leerParticipaciones } from "./participaciones";
import {
  vigenteDe,
  type AnioFilaApi,
  type AvisoFila,
  type CurvaOrigen,
  type DecisionIaApi,
  type DecisionLoteApi,
  type DecisionMesaApi,
  type DecisionPrevia,
  type DecisionTiendaPrevia,
  type FilaApi,
  type FilaModelo,
  type HistoricoFila,
  type Metodo,
  type OrigenComposicion,
  type OrigenDecision,
  type OrigenMes,
  type PreviasCalculo,
  type RegistroModelo,
  type Subbloque,
  claveBaseDe,
  type TiendaModelo,
} from "./tipos";

/**
 * Del modelo a las filas de la base y de vuelta (ficha 07, sección 6). Puro: sin cliente de Supabase; solo los tipos de las
 * tablas. Es el único lugar donde se afirma la forma de los `jsonb` (`como…`), porque los escribe este mismo código.
 */

export type FilaDb = Tables<"proyeccion_filas">;
export type AnioDb = Tables<"proyeccion_fila_anios">;
export type TiendaPyDb = Tables<"proyeccion_tiendas">;
export type FilaConAnios = FilaDb & { proyeccion_fila_anios: AnioDb[] };

export const comoJson = (v: unknown): Json => v as Json;
const comoLista = <T>(json: Json | null | undefined): T[] => (Array.isArray(json) ? (json as unknown as T[]) : []);
/** `avisos` guardados → códigos (los desconocidos, p. ej. el aviso por zona de la `0.10.0`, se descartan al leer). */
export function comoAvisos(json: Json | null | undefined): AvisoFila[] {
  return comoLista<string>(json).filter((a): a is AvisoFila => (AVISOS_CONOCIDOS as readonly string[]).includes(a));
}

const AVISOS_CONOCIDOS: readonly AvisoFila[] = [
  "sin_curva", "curva_incompleta", "curva_cambio", "propuesta_cambio", "avance_bajo", "plan_anterior", "sin_venta_anio", "sin_base", "sin_factor",
  "objetivo_atipico", "temporadas_mezcladas", "mes_negativo", "quiebre", "cola_larga", "nivel_cambiado", "bloque_cambiado", "sin_venta_esperada",
  "sin_referente", "referente_sin_historia", "fijadas_exceden", "cierre_no_proyectado", "apertura_dudosa", "cierre_dudoso",
  "cola_larga_con_quiebres", "revision_cola_larga", "sin_stock_historico", "apertura_tardia", "cifra_excesiva",
  "apertura_y_cierre", "venta_esperada_fuera_de_rango", "disponibilidad_bajo_minimo",
];

const METODOS: readonly Metodo[] = ["avance", "plan_anterior", "crecimiento", "apertura", "avance_propio", "maduro_propio", "cierre", "sin_propuesta"];
const metodoDe = (v: string): Metodo => ((METODOS as readonly string[]).includes(v) ? (v as Metodo) : "sin_propuesta");
const origenDe = (v: string | null): OrigenDecision | null => (v === "propuesta" || v === "manual" || v === "escalada" ? v : null);
const subbloqueDe = (v: string | null): Subbloque | null => (v === "nuevas_anterior" || v === "aperturas" ? v : null);
const bloqueDe = (v: string): "mismas" | "nuevas" | "cierres" => (v === "nuevas" || v === "cierres" ? v : "mismas");
const num = (v: number | string | null): number | null => (v === null ? null : Number(v));

// ─── Registro por año ───

/** `proyeccion_fila_anios` → registro (con `vigente` y `avance` derivados). `k` es el último mes cerrado de la proyección. */
export function aRegistro(a: AnioDb, curva: readonly number[] | null, k: number, anioEnCurso: number): RegistroModelo {
  const decidido = a.decidido;
  const vigente = vigenteDe(decidido, a.propuesto);
  const avance = a.bloque === "mismas" && a.anio === anioEnCurso && curva ? avanceAcumulado(curva, k) : null;
  return {
    anio: a.anio,
    bloque: bloqueDe(a.bloque),
    subbloque: subbloqueDe(a.subbloque),
    vendido: a.vendido,
    propuesto: a.propuesto,
    metodo: metodoDe(a.metodo),
    referencia_alternativa: a.referencia_alternativa,
    referencia_tres_meses: a.referencia_tres_meses,
    explicacion: a.explicacion,
    crecimiento_pct: num(a.crecimiento_pct),
    // `0.10.8`: `B` y `B'` (0.14.0: la base corregida del Niño; antes `B''`), solo las filas base de `Y+1`; una lectura que no los pidió los deja en `null`.
    base_siguiente: a.base_siguiente ?? null,
    base_normalizada: num(a.base_normalizada ?? null),
    decidido,
    origen: origenDe(a.origen),
    propuesta_al_decidir: a.propuesta_al_decidir,
    vigente,
    nota: a.nota,
    decidido_por_nombre: a.decidido_por_nombre,
    decidido_at: a.decidido_at,
    meses: a.meses,
    meses_propuestos: a.meses_propuestos,
    origen_meses: a.origen_meses === null ? null : a.origen_meses.map((o): OrigenMes => (o === "real" ? "real" : "proyectado")),
    avance,
    avisos: comoAvisos(a.avisos),
    id: a.id,
    curva_origen_usada: comoLista<CurvaOrigen>(a.curva_origen_usada),
    curva_origen_propuesta: a.curva_origen_propuesta === null ? null : comoLista<CurvaOrigen>(a.curva_origen_propuesta),
  };
}

/** `proyeccion_filas` + sus años → fila del modelo. */
export function aFilaModelo(f: FilaConAnios, k: number, anioEnCurso: number): FilaModelo {
  const curva = f.curva === null ? null : comoLista<number>(f.curva).map(Number);
  return {
    clave: f.clave,
    tienda_id: f.tienda_id,
    gml_id: f.gml_id,
    equivalencia_id: f.equivalencia_id,
    agrupacion_marca_id: f.agrupacion_marca_id,
    nivel: f.nivel_proyectado === "GMLE" ? "GMLE" : "GML",
    agrupacion_estacionalidad_id: f.agrupacion_estacionalidad_id,
    temporada: f.temporada,
    curva,
    curva_origen: comoLista<CurvaOrigen>(f.curva_origen),
    factores_mes: f.factores_mes === null ? null : (f.factores_mes as unknown as Record<number, number[]>),
    historico: f.historico === null || typeof f.historico !== "object" ? null : (f.historico as unknown as HistoricoFila),
    participaciones: leerParticipaciones(f.participaciones),
    composicion: f.composicion === null ? null : (f.composicion as unknown as { origen: OrigenComposicion; s: number; p: number; unidades_maduras: number }),
    avisos: comoAvisos(f.avisos),
    activo: f.activo,
    registros: [...f.proyeccion_fila_anios]
      .sort((x, y) => x.anio - y.anio)
      .map((a) => aRegistro(a, curva, k, anioEnCurso)),
  };
}

/** Fila nueva o actualizada del cálculo (sin tocar nada de las decisiones: viven en `proyeccion_fila_anios`). */
export function payloadFila(proyeccionId: string, f: FilaModelo): TablesInsert<"proyeccion_filas"> {
  return {
    proyeccion_id: proyeccionId,
    clave: f.clave,
    tienda_id: f.tienda_id,
    gml_id: f.gml_id,
    equivalencia_id: f.equivalencia_id,
    agrupacion_marca_id: f.agrupacion_marca_id,
    nivel_proyectado: f.nivel,
    agrupacion_estacionalidad_id: f.agrupacion_estacionalidad_id,
    temporada: f.temporada,
    curva: f.curva === null ? null : comoJson(f.curva),
    curva_origen: comoJson(f.curva_origen),
    factores_mes: f.factores_mes === null ? null : comoJson(f.factores_mes),
    historico: comoJson(f.historico ?? {}),
    participaciones: f.participaciones === null ? null : comoJson(f.participaciones),
    composicion: f.composicion === null ? null : comoJson(f.composicion),
    avisos: comoJson(f.avisos),
    activo: true,
  };
}

/**
 * Registro del cálculo para `upsert`: NUNCA incluye `decidido`, `origen`, `nota`, `propuesta_al_decidir`, `decidido_*` ni
 * `crecimiento_pct` (lo decidido por el planner sobrevive a cualquier recálculo; el `upsert` solo escribe las columnas que
 * recibe). Sí lleva `meses`, `meses_propuestos` y las versiones de curva, que `armarRegistro` ya dejó conciliadas.
 */
export function payloadAnioCalculo(filaId: string, r: RegistroModelo, avisosExtra: AvisoFila[] = []): TablesInsert<"proyeccion_fila_anios"> {
  const avisos = [...new Set([...r.avisos, ...avisosExtra])];
  return {
    fila_id: filaId,
    anio: r.anio,
    bloque: r.bloque,
    subbloque: r.subbloque,
    vendido: r.vendido,
    propuesto: r.propuesto,
    metodo: r.metodo,
    referencia_alternativa: r.referencia_alternativa,
    referencia_tres_meses: r.referencia_tres_meses,
    explicacion: r.explicacion,
    // `0.10.8` (07c): `B` y `B'` (corregida del Niño, 0.14.0) los escribe el cálculo y cada recálculo en el acto de una fila base de `Y+1` (nulos sin base o sin curva).
    base_siguiente: r.base_siguiente ?? null,
    base_normalizada: r.base_normalizada ?? null,
    meses: r.meses,
    origen_meses: r.origen_meses,
    curva_origen_usada: comoJson(r.curva_origen_usada),
    meses_propuestos: r.meses_propuestos,
    curva_origen_propuesta: r.curva_origen_propuesta === null ? null : comoJson(r.curva_origen_propuesta),
    avisos: comoJson(avisos),
    activo: true,
  };
}

/**
 * Registro de una fila de TIENDA cuya cifra es `escalada` (o lo era y ya no): lo que escribe el cálculo. La cifra escalada no es una decisión del
 * planner sino el reparto del total decidido de la tienda (regla 23), y el cálculo la rehace con las propuestas nuevas; `meses` sale de esa cifra
 * nueva. Escribir `meses` sin `decidido` (como hace `payloadAnioCalculo`) dejaba el total viejo con el reparto nuevo: `Σ meses ≠ decidido`.
 *
 * Escribe `decidido`, `origen` y `propuesta_al_decidir` con lo que salió del cálculo. La firma (`decidido_at`, `decidido_por_*`) y la `nota` solo se tocan
 * si el registro no tenía decisión (se firma con la del total de la tienda) o si se suelta (todo a `null`, como pide la base). Nunca escribe las trazas de
 * IA ni de lote (una escalada no las lleva).
 */
export function payloadAnioEscalada(
  filaId: string,
  r: RegistroModelo,
  avisosExtra: AvisoFila[] = [],
  teniaDecision: boolean
): TablesInsert<"proyeccion_fila_anios"> {
  const firma =
    r.decidido === null
      ? { decidido_at: null, decidido_por_id: null, decidido_por_nombre: null, nota: null }
      : teniaDecision
        ? {}
        : { decidido_at: r.decidido_at, decidido_por_nombre: r.decidido_por_nombre };
  return {
    ...payloadAnioCalculo(filaId, r, avisosExtra),
    decidido: r.decidido,
    origen: r.decidido === null ? null : r.origen,
    propuesta_al_decidir: r.decidido === null ? null : r.propuesta_al_decidir,
    ...firma,
  };
}

/** ¿El cálculo debe escribir la decisión de este registro (`payloadAnioEscalada`)? Solo filas de tienda cuya cifra es o era `escalada`. */
export function esRegistroEscalado(tiendaId: string | null, r: Pick<RegistroModelo, "origen">, antes: { origen: string | null } | undefined): boolean {
  return tiendaId !== null && (r.origen === "escalada" || antes?.origen === "escalada");
}

/**
 * Registro completo (con decisión) para las decisiones en vivo.
 *
 * `decisionIaFilaId` (07e, `decision_ia_fila_id`): `undefined` NO escribe la columna (conserva lo que había; la mayoría de los registros que se
 * reescriben no cambian de decisión); `null` la limpia; un id la escribe. Solo vale con una cifra decidida a mano (`origen = manual`): la base
 * lo exige con un `check`, así que cualquier otro registro la lleva `null` aunque se pida un id (nunca se manda una combinación que la base rechace).
 *
 * `decisionLoteId` (07g, `decision_lote_id`): igual que la traza: `undefined` NO escribe la columna (conserva lo que había), `null` la limpia y un id la escribe.
 * La base exige una cifra decidida (`check decision_lote_id is null or decidido is not null`): sin `decidido` siempre va `null`. Toda decisión individual la
 * pasa en `null` (una decisión a mano deja de ser «aprobada en bloque»); los lotes la escriben en SQL (`aplicar_lote_proyeccion`).
 */
export function payloadAnioDecision(
  filaId: string,
  r: RegistroModelo,
  decididoPorId: string | null | undefined,
  decisionIaFilaId?: string | null,
  decisionLoteId?: string | null,
  /** 07k (R8): el evento del acto; `undefined` no escribe la columna (la guardia la anula si la decisión cambia sin evento nuevo). */
  eventoId?: string | null
): TablesInsert<"proyeccion_fila_anios"> {
  const trazaValida = r.decidido !== null && r.origen === "manual";
  return {
    ...payloadAnioCalculo(filaId, r),
    crecimiento_pct: r.crecimiento_pct,
    decidido: r.decidido,
    origen: r.origen,
    propuesta_al_decidir: r.propuesta_al_decidir,
    nota: r.nota,
    decidido_at: r.decidido_at,
    // `undefined` deja la columna como está (el registro lo decidió otra persona antes).
    ...(r.decidido === null ? { decidido_por_id: null } : decididoPorId === undefined ? {} : { decidido_por_id: decididoPorId }),
    decidido_por_nombre: r.decidido_por_nombre,
    ...(decisionIaFilaId === undefined ? {} : { decision_ia_fila_id: trazaValida ? decisionIaFilaId : null }),
    ...(decisionLoteId === undefined ? {} : { decision_lote_id: r.decidido !== null ? decisionLoteId : null }),
    ...(eventoId === undefined ? {} : { evento_id: eventoId }),
  };
}

/**
 * 07g (§3.6). Lo que se escribe de un registro que SOLO se recalcula (la base de `Y+1` que B2 reescribe tras decidir `Y` o mover una tienda): las columnas del
 * cálculo, sin decisión (`decidido`, `origen`, `nota`, `decidido_*`, trazas de IA y de lote: conserva las que tenga) y sin `activo` (nunca reactiva un registro).
 * Es `payloadAnioCalculo` sin `fila_id`, `anio` ni `activo`: el `update` condicional va por `id`.
 */
export function payloadAnioRecalculo(filaId: string, r: RegistroModelo): TablesUpdate<"proyeccion_fila_anios"> {
  const { fila_id: _f, anio: _a, activo: _act, ...cambio } = payloadAnioCalculo(filaId, r);
  void _f;
  void _a;
  void _act;
  return cambio;
}

/** El lote que dejó cada registro decidido en bloque: `proyeccion_fila_anios.id` → su `DecisionLoteApi`. Un lote que no se encontró deja el registro fuera. */
export type LoteDeDecision = { id: string; tipo: string; created_at: string; usuario_nombre: string | null };

/** Lo que dejó el `decidido` de un registro: un lote de aprobación en bloque (07g) o una escritura de la mesa (07j E2, `lamina_id`). */
export type DecisionDeLote = DecisionLoteApi | DecisionMesaApi;
export const esDecisionMesa = (d: DecisionDeLote): d is DecisionMesaApi => "lamina_id" in d;

/** La lámina y la versión de cada aprobación escrita por la mesa (`decision_lamina_id` → …). */
export type LaminaDeDecision = { lamina_id: string; titulo: string | null; version: number };

export function decisionesLoteDeFilas(
  filas: readonly FilaConAnios[],
  lotes: ReadonlyMap<string, LoteDeDecision>,
  /** `${lote_id}#${fila_id}#${anio}` → la línea aplicada del lote (su `fuente` y, en la mesa, su `decision_lamina_id`). */
  lineas: ReadonlyMap<string, { fuente: string; decision_lamina_id: string | null }>,
  laminas: ReadonlyMap<string, LaminaDeDecision> = new Map()
): Map<string, DecisionDeLote> {
  const m = new Map<string, DecisionDeLote>();
  for (const f of filas) {
    for (const a of f.proyeccion_fila_anios ?? []) {
      const loteId = a.decision_lote_id;
      const lote = loteId ? lotes.get(loteId) : undefined;
      if (!loteId || !lote) continue;
      const linea = lineas.get(`${loteId}#${a.fila_id}#${a.anio}`);
      if (lote.tipo === "mesa") {
        const lam = linea?.decision_lamina_id ? laminas.get(linea.decision_lamina_id) : undefined;
        if (!lam) continue;
        m.set(a.id, { lote_id: loteId, created_at: lote.created_at, usuario_nombre: lote.usuario_nombre, lamina_id: lam.lamina_id, lamina_titulo: lam.titulo, version: lam.version });
        continue;
      }
      const fuente = linea?.fuente;
      m.set(a.id, {
        lote_id: loteId,
        tipo: lote.tipo === "reaprobar" || lote.tipo === "revertir" ? lote.tipo : "aprobar",
        created_at: lote.created_at,
        usuario_nombre: lote.usuario_nombre,
        fuente: fuente === "ia" || fuente === "metodo" ? fuente : null,
      });
    }
  }
  return m;
}

/** Las `decision_lamina_id` de las líneas de los lotes `mesa` que dejaron alguna cifra vigente (para leer su lámina). */
export function decisionesMesaDeFilas(filas: readonly FilaConAnios[], lotes: ReadonlyMap<string, LoteDeDecision>, lineas: ReadonlyMap<string, { decision_lamina_id: string | null }>): string[] {
  const ids = new Set<string>();
  for (const f of filas)
    for (const a of f.proyeccion_fila_anios ?? []) {
      const loteId = a.decision_lote_id;
      if (!loteId || lotes.get(loteId)?.tipo !== "mesa") continue;
      const d = lineas.get(`${loteId}#${a.fila_id}#${a.anio}`)?.decision_lamina_id;
      if (d) ids.add(d);
    }
  return [...ids].sort();
}

/** Los ids de lote (`decision_lote_id`) que llevan las filas, sin repetir: lo único que se le pide a las tablas de lotes. */
export function lotesDeDecisiones(filas: readonly FilaConAnios[]): string[] {
  return [...new Set(filas.flatMap((f) => (f.proyeccion_fila_anios ?? []).flatMap((a) => (a.decision_lote_id ? [a.decision_lote_id] : []))))];
}

/**
 * Las trazas de «Aceptar IA» de una proyección (`${clave}#${anio}` → `decision_ia_fila_id`): lo que `copiar_de` lleva a la proyección nueva. Solo
 * los registros con traza; la traza apunta a la propuesta original (`ia_propuestas_filas`, que no pertenece a ninguna proyección).
 */
/**
 * 07j E2 (recheck de QA, H1): al copiar las decisiones (`copiar_de`), quién firmó cada una en la proyección de origen: `${clave}#${anio}` →
 * `decidido_por_id` de los registros decididos, y `${tienda_id}#${anio}` → el de los totales de tienda decididos. La copia conserva la firma completa
 * (`decidido_por_id` con `decidido_por_nombre` y `decidido_at`); sin ella, lo que la mesa escribió en el origen no se reconoce como `mesa_copiada`.
 */
export function autoresDecisionDe(filas: readonly FilaConAnios[], tiendas: readonly Pick<TiendaPyDb, "tienda_id" | "anio" | "decidido" | "decidido_por_id">[]): { filas: Map<string, string>; tiendas: Map<string, string> } {
  const f = new Map<string, string>();
  for (const x of filas) for (const a of x.proyeccion_fila_anios ?? []) if (a.decidido !== null && a.decidido_por_id) f.set(`${x.clave}#${a.anio}`, a.decidido_por_id);
  const t = new Map<string, string>();
  for (const x of tiendas) if (x.decidido !== null && x.decidido_por_id) t.set(`${x.tienda_id}#${x.anio}`, x.decidido_por_id);
  return { filas: f, tiendas: t };
}

export function trazasIaDe(filas: readonly FilaConAnios[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of filas) for (const a of f.proyeccion_fila_anios ?? []) if (a.decision_ia_fila_id) m.set(`${f.clave}#${a.anio}`, a.decision_ia_fila_id);
  return m;
}

/**
 * Registro (`proyeccion_fila_anios.id`) → su `DecisionIaApi`, uniendo la traza guardada con lo que se leyó de la propuesta (`porPropuestaFila`:
 * `ia_propuestas_filas.id` → datos de la propuesta). Una traza cuya propuesta no se encontró queda fuera (se muestra como sin traza).
 */
export function decisionesIaDeFilas(filas: readonly FilaConAnios[], porPropuestaFila: ReadonlyMap<string, DecisionIaApi>): Map<string, DecisionIaApi> {
  const m = new Map<string, DecisionIaApi>();
  for (const f of filas) {
    for (const a of f.proyeccion_fila_anios ?? []) {
      const d = a.decision_ia_fila_id ? porPropuestaFila.get(a.decision_ia_fila_id) : undefined;
      if (d) m.set(a.id, d);
    }
  }
  return m;
}

/** Los ids de propuesta de fila (`decision_ia_fila_id`) que llevan las filas, sin repetir: lo único que se le pide a las tablas `ia_*`. */
export function propuestasFilaDeTrazas(filas: readonly FilaConAnios[]): string[] {
  return [...new Set(filas.flatMap((f) => (f.proyeccion_fila_anios ?? []).flatMap((a) => (a.decision_ia_fila_id ? [a.decision_ia_fila_id] : []))))];
}

// ─── Tiendas ───

export function aTiendaModelo(t: TiendaPyDb): TiendaModelo {
  return {
    tienda_id: t.tienda_id,
    anio: t.anio,
    bloque: t.bloque === "cierres" ? "cierres" : "nuevas",
    subbloque: subbloqueDe(t.subbloque),
    fecha_usada: t.fecha_usada,
    venta_esperada_usada: num(t.venta_esperada_usada),
    referente_id_usado: t.referente_id_usado,
    origen_composicion: t.origen_composicion === "referente" || t.origen_composicion === "propia" ? t.origen_composicion : "red",
    rampa: comoLista<number>(t.rampa).map(Number),
    unidades_maduras: t.unidades_maduras,
    vendido: t.vendido,
    propuesto: t.propuesto,
    metodo: metodoDe(t.metodo),
    decidido: t.decidido,
    origen: t.origen === "propuesta" || t.origen === "manual" ? t.origen : null,
    propuesta_al_decidir: t.propuesta_al_decidir,
    nota: t.nota,
    decidido_por_nombre: t.decidido_por_nombre,
    decidido_at: t.decidido_at,
    explicacion: t.explicacion,
    referencia_alternativa: t.referencia_alternativa,
    referencia_tres_meses: t.referencia_tres_meses,
    avisos: comoAvisos(t.avisos),
  };
}

/** Para `upsert` del cálculo: sin las columnas de decisión (sobreviven). */
export function payloadTiendaCalculo(proyeccionId: string, t: TiendaModelo, soloRampaPrevia: boolean): TablesInsert<"proyeccion_tiendas"> {
  return {
    proyeccion_id: proyeccionId,
    tienda_id: t.tienda_id,
    anio: t.anio,
    bloque: t.bloque,
    subbloque: t.subbloque,
    fecha_usada: t.fecha_usada,
    venta_esperada_usada: t.venta_esperada_usada,
    referente_id_usado: t.referente_id_usado,
    origen_composicion: t.origen_composicion,
    ...(soloRampaPrevia ? {} : { rampa: comoJson(t.rampa) }),
    unidades_maduras: t.unidades_maduras,
    vendido: t.vendido,
    propuesto: t.propuesto,
    metodo: t.metodo,
    explicacion: t.explicacion,
    referencia_alternativa: t.referencia_alternativa,
    referencia_tres_meses: t.referencia_tres_meses,
    avisos: comoJson(t.avisos),
    activo: true,
  };
}

/** Tienda con su decisión y su rampa (al copiar las decisiones de otra proyección). */
/** `decididoPorId`: `undefined` no escribe la columna; con una cifra decidida, el id (o `null`); sin cifra decidida siempre `null`. */
export function payloadTiendaDecision(proyeccionId: string, t: TiendaModelo, decididoPorId?: string | null): TablesInsert<"proyeccion_tiendas"> {
  return {
    ...payloadTiendaCalculo(proyeccionId, t, false),
    decidido: t.decidido,
    origen: t.origen,
    propuesta_al_decidir: t.propuesta_al_decidir,
    nota: t.nota,
    decidido_at: t.decidido_at,
    decidido_por_nombre: t.decidido_por_nombre,
    ...(decididoPorId === undefined ? {} : { decidido_por_id: t.decidido === null ? null : decididoPorId }),
  };
}

// ─── Decisiones previas ───

/**
 * Las decisiones guardadas, listas para `calcularProyeccion`: de las filas base cualquier registro con decisión o con
 * crecimiento propio; de las filas de tienda, las cifras fijadas a mano; de las tiendas, el total decidido y la rampa.
 */
export function aPrevias(filas: readonly FilaConAnios[], tiendas: readonly TiendaPyDb[]): PreviasCalculo {
  const f = new Map<string, DecisionPrevia>();
  for (const fila of filas) {
    for (const a of fila.proyeccion_fila_anios) {
      const decidido = a.decidido !== null;
      const crecimiento = num(a.crecimiento_pct);
      if (!decidido && crecimiento === null) continue;
      if (fila.tienda_id !== null && !(decidido && a.origen === "manual")) continue;
      f.set(`${fila.clave}#${a.anio}`, {
        decidido: a.decidido,
        origen: origenDe(a.origen),
        nota: a.nota,
        propuesta_al_decidir: a.propuesta_al_decidir,
        crecimiento_pct: crecimiento,
        decidido_por_nombre: a.decidido_por_nombre,
        decidido_at: a.decidido_at,
        meses: a.meses,
        curva_origen_usada: comoLista<CurvaOrigen>(a.curva_origen_usada),
      });
    }
  }
  const t = new Map<string, DecisionTiendaPrevia>();
  for (const x of tiendas) {
    t.set(`${x.tienda_id}#${x.anio}`, {
      decidido: x.decidido,
      origen: x.origen === "propuesta" || x.origen === "manual" ? x.origen : null,
      nota: x.nota,
      propuesta_al_decidir: x.propuesta_al_decidir,
      rampa: comoLista<number>(x.rampa).map(Number),
      decidido_por_nombre: x.decidido_por_nombre,
      decidido_at: x.decidido_at,
    });
  }
  return { filas: f, tiendas: t };
}

// ─── A la API ───

export type NombresNodo = { genero_id: string; mundo_id: string; linea_id: string; genero: string; mundo: string; linea: string; equivalencias: ReadonlyMap<string, string> };

export type Catalogo = {
  nodos: ReadonlyMap<string, NombresNodo>;
  agrupacionesMarca: ReadonlyMap<string, string>;
  /** `orden` de la agrupación de marca (PREMIUM → ULTRA LOW): ordena las filas por agrupación. */
  ordenAgrupacionesMarca?: ReadonlyMap<string, number>;
  agrupacionesEstacionalidad: ReadonlyMap<string, { nombre: string; temporada: string }>;
};

export const aAnioApi = (r: RegistroModelo): AnioFilaApi => {
  const { curva_origen_usada: _usada, curva_origen_propuesta: _propuesta, ...api } = r;
  void _usada;
  void _propuesta;
  return api;
};

/** El % efectivo de una fila base de `Y+1` (fila > celda > Resto): lo arma el servicio con la matriz guardada y el catálogo. */
export type CrecimientoDeApi = (claveBase: string, pctFila: number | null) => CrecimientoDeFila;

/**
 * `0.10.8` (07c): en el registro de `Y+1` de una fila base añade `crecimiento_efectivo`, `pct_bruto` (`vigente ÷ B − 1`, «sobre 2026 real») y, desde
 * 0.14.0, `pct_sobre_normalizada` (`vigente ÷ B' − 1`, «sobre 2026 corregido»). `crecimiento_efectivo` lleva el `sobre_base` del % aplicado. El resto de
 * los registros queda igual.
 */
export function conCamposBrutos(api: AnioFilaApi, fila: Pick<FilaModelo, "tienda_id" | "clave">, anioEnCurso: number, crecimientoDe?: CrecimientoDeApi): AnioFilaApi {
  if (fila.tienda_id !== null || api.anio !== anioEnCurso + 1 || api.bloque !== "mismas") return api;
  const e = crecimientoDe ? crecimientoDe(claveBaseDe(fila.clave), api.crecimiento_pct) : null;
  const b = api.base_siguiente ?? null;
  const bn = api.base_normalizada ?? null;
  const v = api.vigente;
  return {
    ...api,
    crecimiento_efectivo: e
      ? {
          pct: e.pct,
          origen: e.origen,
          celda: e.celda,
          ...(e.version !== undefined ? { version: e.version } : {}),
          ...(e.sobre_base !== undefined ? { sobre_base: e.sobre_base } : {}),
          ...(e.provisional !== undefined ? { provisional: e.provisional } : {}),
        }
      : null,
    pct_bruto: b !== null && b > 0 && v !== null ? (v / b - 1) * 100 : null,
    pct_sobre_normalizada: bn !== null && bn > 0 && v !== null ? (v / bn - 1) * 100 : null,
  };
}

/**
 * Los registros de una fila a la API. `cola_larga` (la validación de disponibilidad, que vive en `historico`) solo se pone en el
 * registro de `Y` de una fila base; en el resto `null`.
 */
export function aAniosApi(
  modelo: FilaModelo,
  anioEnCurso: number,
  crecimientoDe?: CrecimientoDeApi,
  decisionesIa?: ReadonlyMap<string, DecisionIaApi>,
  decisionesLote?: ReadonlyMap<string, DecisionDeLote>
): AnioFilaApi[] {
  return modelo.registros.map((r) => {
    const deLote = decisionesLote && r.id !== undefined ? decisionesLote.get(r.id) : undefined;
    return conCamposBrutos(
      {
        ...aAnioApi(r),
        cola_larga: modelo.tienda_id === null && r.anio === anioEnCurso ? (modelo.historico?.cola_larga ?? null) : null,
        // 07e: con las decisiones de IA leídas (aunque sea un mapa vacío) cada registro dice si salió de «Aceptar IA»; sin ellas el campo no existe.
        ...(decisionesIa ? { decision_ia: (r.id !== undefined ? decisionesIa.get(r.id) : undefined) ?? null } : {}),
        // 07g: igual con el lote de aprobación en bloque que dejó la cifra decidida; 07j E2: o con la escritura de la mesa (`decision_mesa`).
        ...(decisionesLote
          ? { decision_lote: deLote && !esDecisionMesa(deLote) ? deLote : null, decision_mesa: deLote && esDecisionMesa(deLote) ? deLote : null }
          : {}),
      },
      modelo,
      anioEnCurso,
      crecimientoDe
    );
  });
}

/** Posición de la agrupación de marca en el catálogo (las que no están, al final). */
export function ordenMarcaDe(agrupacionMarcaId: string, c: Pick<Catalogo, "ordenAgrupacionesMarca">): number {
  return c.ordenAgrupacionesMarca?.get(agrupacionMarcaId) ?? Number.MAX_SAFE_INTEGER;
}

function agrupacionDeFila(f: Pick<FilaDb, "agrupacion_estacionalidad_id">, c: Catalogo) {
  if (!f.agrupacion_estacionalidad_id) return null;
  const a = c.agrupacionesEstacionalidad.get(f.agrupacion_estacionalidad_id);
  return a ? { id: f.agrupacion_estacionalidad_id, nombre: a.nombre, temporada: a.temporada } : null;
}

type DatosNodo = NombresNodo & { nivel: "GML" | "GMLE" };

function nombresDe(f: Pick<FilaDb, "gml_id" | "equivalencia_id" | "agrupacion_marca_id" | "nivel_proyectado">, c: Catalogo): (DatosNodo & { equivalencia: string | null; agrupacion_marca: string }) | null {
  const n = c.nodos.get(f.gml_id);
  if (!n) return null;
  return {
    ...n,
    nivel: f.nivel_proyectado === "GMLE" ? "GMLE" : "GML",
    equivalencia: f.equivalencia_id ? (n.equivalencias.get(f.equivalencia_id) ?? null) : null,
    agrupacion_marca: c.agrupacionesMarca.get(f.agrupacion_marca_id) ?? "—",
  };
}

/** Fila aplanada para la matriz, la mensual y el contrato de M8 (sin `historico`). */
export function aFilaPlana(f: FilaConAnios, c: Catalogo, k: number, anioEnCurso: number, conParticipaciones = false): FilaPlana | null {
  const n = nombresDe(f, c);
  if (!n) return null;
  return {
    id: f.id,
    tienda_id: f.tienda_id,
    gml_id: f.gml_id,
    equivalencia_id: f.equivalencia_id,
    agrupacion_marca_id: f.agrupacion_marca_id,
    nivel: n.nivel,
    genero: n.genero,
    mundo: n.mundo,
    linea: n.linea,
    genero_id: n.genero_id,
    mundo_id: n.mundo_id,
    linea_id: n.linea_id,
    equivalencia: n.equivalencia,
    agrupacion_marca: n.agrupacion_marca,
    agrupacion_marca_orden: ordenMarcaDe(f.agrupacion_marca_id, c),
    agrupacion_estacionalidad: agrupacionDeFila(f, c),
    avisos: comoAvisos(f.avisos),
    activo: f.activo,
    participaciones: conParticipaciones ? leerParticipaciones(f.participaciones) : null,
    anios: f.proyeccion_fila_anios
      .filter((a) => a.activo)
      .sort((x, y) => x.anio - y.anio)
      .map((a) => {
        const r = aRegistro(a, null, k, anioEnCurso);
        return { ...aAnioApi(r), curva_origen_usada: r.curva_origen_usada };
      }),
  };
}

/** Fila de la API con sus años (`historico_anual` solo si se pide con `historico`). */
export function aFilaApi(
  f: FilaConAnios,
  c: Catalogo,
  k: number,
  anioEnCurso: number,
  crecimientoDe?: CrecimientoDeApi,
  decisionesIa?: ReadonlyMap<string, DecisionIaApi>,
  decisionesLote?: ReadonlyMap<string, DecisionDeLote>
): FilaApi | null {
  const n = nombresDe(f, c);
  if (!n) return null;
  const modelo = aFilaModelo(f, k, anioEnCurso);
  return {
    id: f.id,
    tienda_id: f.tienda_id,
    gml_id: f.gml_id,
    equivalencia_id: f.equivalencia_id,
    agrupacion_marca_id: f.agrupacion_marca_id,
    nivel: n.nivel,
    genero: n.genero,
    mundo: n.mundo,
    linea: n.linea,
    equivalencia: n.equivalencia,
    agrupacion_marca: n.agrupacion_marca,
    agrupacion_estacionalidad: agrupacionDeFila(f, c),
    historico_anual: (modelo.historico?.anios ?? []).map((a) => ({
      anio: a.anio,
      unidades: a.total,
      clase: a.clase,
      completo: a.anio < anioEnCurso || k === 12,
      tiendas: a.tiendas.length,
    })),
    anios: aAniosApi(modelo, anioEnCurso, crecimientoDe, decisionesIa, decisionesLote).filter((r) => f.proyeccion_fila_anios.find((a) => a.anio === r.anio)?.activo !== false),
    avisos: modelo.avisos,
    activo: f.activo,
  };
}
