import { AVISOS_COLA_LARGA_DEVOLVIBLE } from "@/lib/proyeccion/cola-larga";
import type { OrigenDecision } from "@/lib/proyeccion/tipos-api";
import type { FilaPlanificada } from "./plan";
import type { AvisoColaLargaDevolvible, CodigoRechazoFila, NoSeTocaColaLargaApi } from "./tipos-api";

/**
 * Devolver a la propuesta la cola larga decidida «tal cual» y deshacerlo (ficha 07h §8.1 b, RP5–RP7; `0.20.0 · M7 i`). Puro, sin I/O: el servicio le entrega
 * los registros que leyó (en `Y+1`, con la propuesta que queda tras devolver `Y` en memoria) y recibe qué se devuelve, qué no se toca y, por ítem, si se aplica o
 * por qué se rechaza. La función SQL `devolver_cola_larga` repite las comprobaciones del registro objetivo con el registro bloqueado.
 */

// ─── Qué registro es candidato (RP5) ───

/** Lo que hace falta de un registro (`proyeccion_fila_anios`) para clasificarlo. `propuesto`: el de hoy (en `Y+1`, tras devolver `Y`). */
export type RegistroColaLarga = {
  activo: boolean;
  avisos: readonly string[];
  decidido: number | null;
  origen: OrigenDecision | null;
  propuesta_al_decidir: number | null;
  decision_ia_fila_id: string | null;
  propuesto: number | null;
};

export type ClaseColaLarga =
  /** Se devuelve: aviso de cola larga, `origen = propuesta`, `decidido = propuesta_al_decidir`, sin IA y `decidido ≠ propuesto`. */
  | { clase: "candidata"; aviso: AvisoColaLargaDevolvible }
  /** Decidida tal cual, pero su cifra ya es la propuesta de hoy: nada que devolver. */
  | { clase: "sin_cambio"; aviso: AvisoColaLargaDevolvible }
  /** Decidida de otro modo: «Fijadas a mano: no se tocan». */
  | { clase: "no_se_toca"; aviso: AvisoColaLargaDevolvible; motivo: NoSeTocaColaLargaApi["motivo"] };

/** El aviso de cola larga devolvible del registro (`revision_cola_larga` manda), o `null`. */
export function avisoColaLarga(avisos: readonly string[]): AvisoColaLargaDevolvible | null {
  for (const a of AVISOS_COLA_LARGA_DEVOLVIBLE) if (avisos.includes(a)) return a;
  return null;
}

/**
 * RP5. Un registro activo, decidido y con aviso de cola larga (`revision_cola_larga` o `disponibilidad_bajo_minimo`) es candidato si se aceptó TAL CUAL
 * (`origen = propuesta`, `decidido = propuesta_al_decidir`, sin traza de IA), con o sin `decision_lote_id`, y su cifra no es ya la propuesta de hoy. Uno sin
 * decidir, inactivo o sin aviso de cola larga no entra en ninguna lista (`null`).
 */
export function clasificarColaLarga(r: RegistroColaLarga): ClaseColaLarga | null {
  if (!r.activo || r.decidido === null) return null;
  const aviso = avisoColaLarga(r.avisos);
  if (aviso === null) return null;
  if (r.decision_ia_fila_id !== null) return { clase: "no_se_toca", aviso, motivo: "ia" };
  if (r.origen === "manual") return { clase: "no_se_toca", aviso, motivo: "manual" };
  if (r.origen === "escalada") return { clase: "no_se_toca", aviso, motivo: "escalada" };
  if (r.origen !== "propuesta" || r.decidido !== r.propuesta_al_decidir) return { clase: "no_se_toca", aviso, motivo: "editada" };
  if (r.decidido === r.propuesto) return { clase: "sin_cambio", aviso };
  return { clase: "candidata", aviso };
}

// ─── Plan de un lote `devolver_cola_larga` ───

/** Una fila base con su registro del año del lote (en `Y+1`, con la propuesta tras devolver `Y`). */
export type FilaColaLarga = {
  fila_id: string;
  clave: string;
  gm_clave: string;
  activa: boolean;
  es_base: boolean;
  registro: (RegistroColaLarga & { id: string; updated_at: string }) | null;
};

export type ItemDevolver = { fila_id: string; decidido_esperado: number };

function filaBase(fila_id: string, anio: number, f: FilaColaLarga | undefined, fuente: "devolver" | "revertir"): FilaPlanificada {
  const reg = f?.registro ?? null;
  return {
    fila_id,
    anio,
    fila_clave: f?.clave ?? fila_id,
    gm_clave: f?.gm_clave ?? "",
    fuente,
    resultado: "rechazada",
    codigo: null,
    valor: null,
    valor_esperado: null,
    valor_actual: null,
    decidido_anterior: reg?.decidido ?? null,
    decidido_esperado: null,
    propuesta_fila_id: null,
    propuesta_gm_id: null,
    decision: null,
    registro_id: reg?.id ?? null,
    updated_at: reg?.updated_at ?? null,
    brecha_u: null,
  };
}

/**
 * §8.1 b. Por ítem (`fila_id` + la cifra decidida que vio la persona): `aplicada` (se escribe `decidido = null`, `valor = null`) o el rechazo, en este orden:
 * fila desconocida o de tienda → `fila_no_encontrada`; inactiva → `fila_inactiva`; la cifra cambió → `cambiada_despues`; ya no es cola larga «tal cual» →
 * `no_devolvible`; su cifra ya es la propuesta de hoy → `sin_cambio`. En el orden del cuerpo.
 */
export function planificarDevolucion(a: { anio: number; items: readonly ItemDevolver[]; filas: ReadonlyMap<string, FilaColaLarga> }): FilaPlanificada[] {
  return a.items.map((it) => {
    const f = a.filas.get(it.fila_id);
    const reg = f?.registro ?? null;
    const base: FilaPlanificada = { ...filaBase(it.fila_id, a.anio, f, "devolver"), decidido_esperado: it.decidido_esperado };
    const rechazo = (codigo: CodigoRechazoFila): FilaPlanificada => ({ ...base, codigo, valor_actual: reg?.decidido ?? null });
    if (!f || !reg || !f.es_base) return rechazo("fila_no_encontrada");
    if (!f.activa || !reg.activo) return rechazo("fila_inactiva");
    if (reg.decidido !== it.decidido_esperado) return rechazo("cambiada_despues");
    const c = clasificarColaLarga(reg);
    if (c === null || c.clase === "no_se_toca") return rechazo("no_devolvible");
    if (c.clase === "sin_cambio") return rechazo("sin_cambio");
    return { ...base, resultado: "aplicada", decision: { decidido: null, origen: null, decision_ia_fila_id: null } };
  });
}

// ─── Deshacer (`revertir_cola_larga`, RP7) ───

/** La foto de las nueve columnas de decisión que guardó la línea aplicada (`proyeccion_lote_filas.anterior`). */
export type AnteriorDecision = {
  decidido: number | null;
  origen: OrigenDecision | null;
  nota: string | null;
  propuesta_al_decidir: number | null;
  decidido_por_id: string | null;
  decidido_por_nombre: string | null;
  decidido_at: string | null;
  decision_lote_id: string | null;
  decision_ia_fila_id: string | null;
};

const ORIGENES: readonly OrigenDecision[] = ["propuesta", "manual", "escalada"];

/** `anterior` tal como lo guardó la función SQL; `null` si falta o no tiene la forma esperada (la línea no se puede restaurar). */
export function anteriorDeJson(v: unknown): AnteriorDecision | null {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const texto = (x: unknown): string | null | undefined => (x === null ? null : typeof x === "string" ? x : undefined);
  const entero = (x: unknown): number | null | undefined => (x === null ? null : typeof x === "number" && Number.isInteger(x) ? x : undefined);
  const claves = ["decidido", "origen", "nota", "propuesta_al_decidir", "decidido_por_id", "decidido_por_nombre", "decidido_at", "decision_lote_id", "decision_ia_fila_id"];
  if (claves.some((k) => !(k in o))) return null;
  const origen = texto(o.origen);
  const r = {
    decidido: entero(o.decidido),
    origen: origen === null ? null : origen !== undefined && (ORIGENES as readonly string[]).includes(origen) ? (origen as OrigenDecision) : undefined,
    nota: texto(o.nota),
    propuesta_al_decidir: entero(o.propuesta_al_decidir),
    decidido_por_id: texto(o.decidido_por_id),
    decidido_por_nombre: texto(o.decidido_por_nombre),
    decidido_at: texto(o.decidido_at),
    decision_lote_id: texto(o.decision_lote_id),
    decision_ia_fila_id: texto(o.decision_ia_fila_id),
  };
  if (Object.values(r).some((x) => x === undefined)) return null;
  return r as AnteriorDecision;
}

/** Una línea aplicada del lote devuelto. */
export type LineaDevuelta = { fila_id: string | null; fila_clave: string; gm_clave: string; anio: number; anterior: AnteriorDecision | null };

/**
 * RP7. Por cada línea aplicada del lote devuelto (o las marcadas): se restaura `anterior` en el registro que SIGUE SIN DECIDIR; el que alguien decidió después queda
 * `cambiada_despues`, el que otro «Deshacer» ya restauró `ya_revertida`, el de una fila que un recálculo desactivó `fila_inactiva` y una fila marcada que no es del lote
 * (o sin foto) `fila_no_encontrada`. Las aplicadas llevan `valor` = el `decidido` que se restaura y `decision` = la de la foto.
 */
export function planificarDeshacerColaLarga(a: {
  anio: number;
  lineas: readonly LineaDevuelta[];
  /** `fila_id` marcados; `undefined` = el lote entero. */
  seleccion?: readonly string[];
  /** `fila_clave#anio` ya restaurados por otro `revertir_cola_larga` del mismo lote. */
  yaRevertidas: ReadonlySet<string>;
  filas: ReadonlyMap<string, FilaColaLarga>;
}): FilaPlanificada[] {
  const delLote = new Map<string, LineaDevuelta>();
  for (const l of a.lineas) if (l.fila_id !== null && l.anio === a.anio) delLote.set(l.fila_id, l);
  const ids = a.seleccion ?? [...delLote.keys()];
  return ids.map((id) => {
    const l = delLote.get(id);
    const f = a.filas.get(id);
    const reg = f?.registro ?? null;
    const base: FilaPlanificada = { ...filaBase(id, a.anio, f, "revertir"), fila_clave: l?.fila_clave ?? f?.clave ?? id, gm_clave: l?.gm_clave ?? f?.gm_clave ?? "" };
    const rechazo = (codigo: CodigoRechazoFila): FilaPlanificada => ({ ...base, codigo, valor_actual: reg?.decidido ?? null });
    if (!l || !l.anterior || !f || !reg || !f.es_base) return rechazo("fila_no_encontrada");
    if (a.yaRevertidas.has(`${l.fila_clave}#${l.anio}`)) return rechazo("ya_revertida");
    if (!f.activa || !reg.activo) return rechazo("fila_inactiva");
    if (reg.decidido !== null) return rechazo("cambiada_despues");
    const ant = l.anterior;
    return {
      ...base,
      resultado: "aplicada",
      valor: ant.decidido,
      decidido_esperado: null,
      decision: { decidido: ant.decidido, origen: ant.origen === "escalada" ? "manual" : ant.origen, decision_ia_fila_id: ant.decision_ia_fila_id },
    };
  });
}
