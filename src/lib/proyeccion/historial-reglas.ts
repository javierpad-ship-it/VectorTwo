import { esRol, puedeEditarMaestros } from "@/lib/auth/roles";
import { formatearNumero } from "@/lib/formato";
import type { Json, Tables } from "@/lib/supabase/database.types";
import type {
  CambioApi,
  EstadoDecisionApi,
  EventoApi,
  FilaEnFotoApi,
  GrupoEventoApi,
  LoteEventoApi,
  MotivoNoDeshacible,
  TipoEventoApi,
  TipoFotoApi,
  TipoLoteHistorial,
} from "./tipos-viva";
import { mesCorto } from "./viva-vista";

/**
 * 07k E2a (§12.3.1, §12.3.2, §12.4.1): las reglas PURAS del Historial. Sin base ni React: las usan `servicio-historial.ts` (servidor) y las pruebas
 * (R19, R27). Qué se puede deshacer a nivel de evento, a qué grupo va cada evento, el enlace al lote concreto, la línea que describe cada evento, la
 * cuenta de cambios de un lote, el cursor estricto de la lista y el ÚNICO `.or()` de su consulta.
 */

export const TIPOS_EVENTO: readonly TipoEventoApi[] = [
  "decision",
  "decision_tienda",
  "ia",
  "aplicar_curva",
  "parametros",
  "recalcular",
  "avanzar_corte",
  "lote_aprobacion",
  "lote_cola_larga",
  "lote_mesa",
  "deshacer",
  "foto",
  "cambio_de_anio",
  "paso_a_viva",
];

export const esTipoEvento = (t: string): t is TipoEventoApi => (TIPOS_EVENTO as readonly string[]).includes(t);

/** Los tipos de lote (07g, cola larga y mesa). */
export const TIPOS_LOTE: readonly TipoEventoApi[] = ["lote_aprobacion", "lote_cola_larga", "lote_mesa"];
/** Los que no cambian decisiones (R19, «No se deshace: no cambia decisiones»). */
const TIPOS_CALCULO: readonly TipoEventoApi[] = ["recalcular", "avanzar_corte", "aplicar_curva", "parametros"];
/** Los registros del sistema (R19, «Es un registro del sistema»). */
const TIPOS_SISTEMA: readonly TipoEventoApi[] = ["foto", "cambio_de_anio", "paso_a_viva"];
/** Grupo `decisiones` sin `.or()`: estos tipos con `lote_id is null` (un deshacer de E2 nunca lleva `lote_id`). */
const TIPOS_DECISIONES: readonly TipoEventoApi[] = ["decision", "decision_tienda", "ia", "deshacer"];

/** La fila de `proyeccion_eventos` que leen las reglas (las columnas que pide la lista). */
export type EventoFila = Pick<
  Tables<"proyeccion_eventos">,
  "id" | "proyeccion_id" | "tipo" | "lote_id" | "deshace_evento_id" | "foto_id" | "resumen" | "nota" | "usuario_nombre" | "rol" | "created_at"
>;

const objeto = (v: Json | null | undefined): Record<string, Json | undefined> => (v !== null && v !== undefined && typeof v === "object" && !Array.isArray(v) ? v : {});
const numero = (v: Json | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const texto = (v: Json | undefined): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const listaNumeros = (v: Json | undefined): number[] | null => (Array.isArray(v) && v.length > 0 && v.every((x) => numero(x) !== null) ? v.map((x) => numero(x) as number) : null);

/** ¿Es un evento de lote (07g, cola larga, mesa) o el deshacer de uno? Los dos se gestionan en su módulo. */
export const esDeLote = (e: Pick<EventoFila, "tipo" | "lote_id">): boolean => (TIPOS_LOTE as readonly string[]).includes(e.tipo) || (e.tipo === "deshacer" && e.lote_id !== null);

/** §12.3.1: a qué grupo del filtro va un evento. Un tipo desconocido (no debería haber: lo impide el `check`) cae en `calculo`. */
export function grupoDeEvento(e: Pick<EventoFila, "tipo" | "lote_id">): GrupoEventoApi {
  if (esDeLote(e)) return "lotes";
  if ((TIPOS_DECISIONES as readonly string[]).includes(e.tipo)) return "decisiones";
  if ((TIPOS_SISTEMA as readonly string[]).includes(e.tipo)) return "fotos";
  return "calculo";
}

// ─── Lotes: de qué módulo es y a dónde lleva «Ir a su deshacer» (decisión 439) ───

/**
 * El módulo del lote de un evento: `lote_aprobacion` y su deshacer (`resumen.tipo_lote = 'revertir'`) son de 07g; `lote_cola_larga` y su deshacer
 * (`revertir_cola_larga`), de la cola larga; `lote_mesa` y su deshacer (que guarda `deshace_lote_id`), de la Mesa. `null` si no es de lote.
 */
export function tipoLoteDeEvento(e: Pick<EventoFila, "tipo" | "lote_id" | "resumen">): TipoLoteHistorial | null {
  if (!esDeLote(e)) return null;
  if (e.tipo === "lote_aprobacion") return "aprobacion";
  if (e.tipo === "lote_cola_larga") return "cola_larga";
  if (e.tipo === "lote_mesa") return "mesa";
  const r = objeto(e.resumen);
  if (r.tipo_lote === "revertir_cola_larga") return "cola_larga";
  if (r.tipo_lote === "revertir") return "aprobacion";
  return r.deshace_lote_id !== undefined ? "mesa" : "aprobacion";
}

/**
 * «Ir a su deshacer» abre el lote concreto (decisión 439): 07g y la cola larga, «Ver lote» del historial de lotes de Proyección; la Mesa, el historial
 * de escrituras con esa escritura resaltada. Un id que no exista lo ignora la pantalla en silencio.
 */
export function enlaceDeshacerLote(tipoLote: TipoLoteHistorial, loteId: string): string {
  const id = encodeURIComponent(loteId);
  return tipoLote === "mesa" ? `/planificacion/mesa?pestana=mesa&escritura=${id}` : `/planificacion/proyeccion?pestana=aprobacion&lote=${id}`;
}

export function loteDeEvento(e: Pick<EventoFila, "tipo" | "lote_id" | "resumen">): LoteEventoApi | null {
  const tipo = tipoLoteDeEvento(e);
  if (tipo === null || e.lote_id === null) return null;
  return { id: e.lote_id, tipo, enlace: enlaceDeshacerLote(tipo, e.lote_id) };
}

/** I4: los cambios de un lote salen de su `resumen` (`filas` en 07g y cola larga; `registros + tiendas` en la mesa), sin leer `proyeccion_cambios`. */
export function cambiosDeResumen(e: Pick<EventoFila, "resumen">): number | null {
  const r = objeto(e.resumen);
  const filas = numero(r.filas);
  if (filas !== null) return filas;
  const registros = numero(r.registros);
  const tiendas = numero(r.tiendas);
  return registros === null && tiendas === null ? null : (registros ?? 0) + (tiendas ?? 0);
}

/** Decisión 438: la rampa de antes y la de después de una decisión de tienda, si su resumen las guarda (los de E1 no: `null`). */
export function rampaDeEvento(e: Pick<EventoFila, "tipo" | "resumen">): { antes: number[] | null; despues: number[] | null } | null {
  if (e.tipo !== "decision_tienda") return null;
  const r = objeto(e.resumen);
  if (!("rampa_antes" in r) && !("rampa_despues" in r)) return null;
  return { antes: listaNumeros(r.rampa_antes), despues: listaNumeros(r.rampa_despues) };
}

/**
 * Si una decisión de tienda cambió la rampa (QA E2a H3). Con las claves de la decisión 438 (`rampa_antes` en el resumen), solo si `rampa_despues`
 * no es `null`: `rampa: true` dice que el cuerpo TRAÍA rampa, no que cambiara (`rampasDelResumen` deja `rampa_despues = null` si era igual). Sin
 * esas claves (eventos de E1) no se sabe más que `rampa: true`, y se toma como cambiada.
 */
export function cambioLaRampa(e: Pick<EventoFila, "tipo" | "resumen">): boolean {
  if (e.tipo !== "decision_tienda") return false;
  const r = objeto(e.resumen);
  if ("rampa_antes" in r) return r.rampa_despues !== null && r.rampa_despues !== undefined;
  return r.rampa === true;
}

// ─── ¿Se puede deshacer? (§12.4.1, R19) ───

export type Deshacible = { deshacible: boolean; es_rehacer: boolean; motivo: MotivoNoDeshacible | null; texto: string | null };

export const TEXTOS_NO_DESHACIBLE = {
  tipo_calculo: "No se deshace: no cambia decisiones.",
  tipo_sistema: "Es un registro del sistema.",
  lote: "Se deshace desde su historial de lotes.",
  lote_deshacer: "Es el deshacer de un lote: se gestiona en su historial.",
  no_es_viva: "Es de una foto: solo lectura.",
  rampa: "Cambió la rampa de la tienda: se corrige a mano en Tiendas.",
  sin_cambios: "No cambió ninguna decisión.",
} as const;

const fechaCorta = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return `${Number(f.slice(8, 10))}-${mesCorto(f).slice(0, 3)}`;
};

/**
 * §12.4.1: si un evento es deshacible, a nivel de evento (barato; qué se restaura registro por registro lo dice la vista previa de E2b). En este orden:
 * `tipo` (cálculo o sistema) → `no_es_viva` → `lote` (07g, cola larga, mesa y sus deshacer) → `ya_deshecho` → `rampa` (si cambió: `cambioLaRampa`) →
 * `sin_cambios`. Si nada lo
 * impide, es deshacible solo con `deshacerDisponible` (E2a: `false`, y entonces sale sin motivo ni frase: la pantalla no muestra nada). En una cadena
 * deshacer → rehacer, solo el último eslabón queda deshacible (los anteriores llegan con `deshecho`).
 */
export function deshacibleEvento(
  e: Pick<EventoFila, "tipo" | "lote_id" | "resumen">,
  o: { viva: boolean; deshecho: { usuario_nombre: string; created_at: string } | null; cambios: number | null; deshacerDisponible: boolean }
): Deshacible {
  const no = (motivo: MotivoNoDeshacible, texto: string): Deshacible => ({ deshacible: false, es_rehacer: false, motivo, texto });
  if ((TIPOS_CALCULO as readonly string[]).includes(e.tipo)) return no("tipo", TEXTOS_NO_DESHACIBLE.tipo_calculo);
  if ((TIPOS_SISTEMA as readonly string[]).includes(e.tipo) || !esTipoEvento(e.tipo)) return no("tipo", TEXTOS_NO_DESHACIBLE.tipo_sistema);
  if (!o.viva) return no("no_es_viva", TEXTOS_NO_DESHACIBLE.no_es_viva);
  if (esDeLote(e)) return no("lote", e.tipo === "deshacer" ? TEXTOS_NO_DESHACIBLE.lote_deshacer : TEXTOS_NO_DESHACIBLE.lote);
  if (o.deshecho) return no("ya_deshecho", `Ya se deshizo el ${fechaCorta(o.deshecho.created_at)} por ${o.deshecho.usuario_nombre}.`);
  // `rampa` solo si la rampa cambió de verdad (`cambioLaRampa`); una rampa reenviada igual sigue como cualquier decisión de tienda (`sin_cambios` si
  // tampoco cambió el total). Ojo E2b: la función SQL de deshacer (§12.4, punto 5) debe usar el mismo criterio que esta lista.
  if (cambioLaRampa(e)) {
    const rampa = rampaDeEvento(e);
    const antes = rampa?.antes ? ` La rampa de antes era ${rampa.antes.map((n) => n.toLocaleString("es-PE", { maximumFractionDigits: 2 })).join(" · ")}.` : "";
    return no("rampa", `${TEXTOS_NO_DESHACIBLE.rampa}${antes}`);
  }
  if (o.cambios !== null && o.cambios <= 0) return no("sin_cambios", TEXTOS_NO_DESHACIBLE.sin_cambios);
  if (!o.deshacerDisponible) return { deshacible: false, es_rehacer: false, motivo: null, texto: null };
  return { deshacible: true, es_rehacer: e.tipo === "deshacer", motivo: null, texto: null };
}

// ─── La línea de cada evento (§12.3.2) ───

/** Lo que `describirEvento` necesita saber del catálogo y de la proyección (nombres); `null` si no lo sabe. */
export type NombresHistorial = {
  fila: (clave: string) => string | null;
  tienda: (tiendaId: string) => string | null;
  foto: (fotoId: string) => string | null;
};

const cifra = (v: number | null): string => (v === null ? "sin decidir" : formatearNumero(Math.round(v)));

const ETIQUETA_CAMPO: Record<string, string> = { nombre: "nombre", nota: "nota", hasta_periodo: "datos hasta", parametros: "parámetros" };

function deLote(e: EventoFila, r: Record<string, Json | undefined>): string {
  const anio = numero(r.anio);
  const n = cambiosDeResumen(e);
  const conAnio = anio !== null ? ` ${anio}` : "";
  const filas = n !== null ? ` · ${formatearNumero(n)} ${n === 1 ? "fila" : "filas"}` : "";
  const tipoLote = tipoLoteDeEvento(e);
  if (e.tipo === "deshacer") {
    const que = tipoLote === "mesa" ? "escritura de la mesa" : tipoLote === "cola_larga" ? "devolución de cola larga" : "aprobación en bloque";
    return `Deshacer ${que}${conAnio}${filas}`;
  }
  if (e.tipo === "lote_mesa") {
    const laminas = numero(r.laminas);
    return `Mesa de decisión${conAnio}${laminas !== null ? ` · ${formatearNumero(laminas)} ${laminas === 1 ? "lámina" : "láminas"}` : ""}${filas}`;
  }
  if (e.tipo === "lote_cola_larga") return `Cola larga${conAnio}${filas}`;
  return `${r.tipo_lote === "reaprobar" ? "Reaprobación" : "Aprobación"} en bloque${conAnio}${filas}`;
}

/**
 * §12.3.2: una línea por evento, armada en el servidor (sin el tipo: la pantalla lo antepone). Tolera los `resumen` de E1 a los que les falte una clave:
 * «decisión · 2027» si no hay nombre de fila, y una decisión de tienda sin `rampa_antes` no muestra rampa (esa va aparte, en `rampa`).
 */
export function describirEvento(e: EventoFila, n: NombresHistorial): string {
  const r = objeto(e.resumen);
  const anio = numero(r.anio);
  switch (e.tipo) {
    case "decision":
    case "ia": {
      const clave = texto(r.clave);
      const nombre = clave ? n.fila(clave) : null;
      const quien = nombre ?? (e.tipo === "ia" ? "propuesta IA aceptada" : "decisión");
      const cabeza = nombre ? `${quien}${anio !== null ? ` ${anio}` : ""}` : `${quien}${anio !== null ? ` · ${anio}` : ""}`;
      if (r.solo_crecimiento === true) return `${cabeza}: crecimiento propio`;
      if (!("decidido_antes" in r) && !("decidido_despues" in r)) return cabeza;
      return `${cabeza}: ${cifra(numero(r.decidido_antes))} → ${cifra(numero(r.decidido_despues))}`;
    }
    case "decision_tienda": {
      const tiendaId = texto(r.tienda_id);
      const codigo = tiendaId ? n.tienda(tiendaId) : null;
      const cabeza = `${codigo ? `Tienda ${codigo}` : "Tienda"}${anio !== null ? ` ${anio}` : ""}`;
      if (r.solo_rampa === true) return `${cabeza}: ${"rampa_antes" in r && !cambioLaRampa(e) ? "rampa sin cambio" : "cambió la rampa"}`;
      if (!("decidido_antes" in r) && !("decidido_despues" in r)) return cabeza;
      return `${cabeza}: total ${cifra(numero(r.decidido_antes))} → ${cifra(numero(r.decidido_despues))}`;
    }
    case "aplicar_curva": {
      const registros = numero(r.registros);
      return `Curva aplicada${registros !== null ? ` a ${formatearNumero(registros)} ${registros === 1 ? "registro" : "registros"}` : ""}${anio !== null ? ` · ${anio}` : ""}`;
    }
    case "parametros": {
      const antes = texto(r.hasta_antes);
      const despues = texto(r.hasta_despues);
      if (antes && despues && antes !== despues) return `Datos hasta ${mesCorto(antes)} → ${mesCorto(despues)}`;
      const campos = Array.isArray(r.campos) ? r.campos.filter((c): c is string => typeof c === "string").map((c) => ETIQUETA_CAMPO[c] ?? c.replace(/_/g, " ")) : [];
      return campos.length > 0 ? `Cambió ${campos.join(", ")}` : "Cambió la configuración";
    }
    case "recalcular": {
      const hasta = texto(r.hasta_despues);
      return hasta ? `Recálculo con datos hasta ${mesCorto(hasta)}` : "Recálculo";
    }
    case "avanzar_corte": {
      const antes = texto(r.hasta_antes);
      const despues = texto(r.hasta_despues);
      return antes && despues ? `Datos hasta ${mesCorto(antes)} → ${mesCorto(despues)}` : "Corte avanzado";
    }
    case "lote_aprobacion":
    case "lote_cola_larga":
    case "lote_mesa":
      return deLote(e, r);
    case "deshacer":
      if (e.lote_id !== null) return deLote(e, r);
      return "Deshacer de una decisión";
    case "foto": {
      const nombre = e.foto_id ? n.foto(e.foto_id) : null;
      const motivo = texto(r.motivo);
      const periodo = texto(r.periodo);
      const base =
        motivo === "mensual" && periodo
          ? `Foto de ${mesCorto(periodo)}`
          : motivo === "aprobacion"
            ? `Foto de la aprobación de dirección${nombre ? ` «${nombre}»` : ""}`
            : nombre
              ? `Foto «${nombre}»`
              : "Foto";
      return r.reutilizada === true ? `${base} (sin cambios: reutiliza la anterior)` : base;
    }
    case "cambio_de_anio": {
      if (r.accion === "heredar") {
        const nuevo = numero(r.anio_nuevo);
        const heredadas = numero(r.heredadas);
        return `Herencia del año ${nuevo ?? ""}`.trimEnd() + (heredadas !== null ? `: ${formatearNumero(heredadas)} decisiones` : "");
      }
      const nombre = e.foto_id ? n.foto(e.foto_id) : texto(r.nombre_saliente_antes);
      return nombre ? `Abrió el año nuevo: «${nombre}» pasó a foto` : "Abrió el año nuevo";
    }
    case "paso_a_viva":
      return r.accion === "revertir" ? "Vuelta atrás del paso a la proyección viva" : "Paso a la proyección viva";
    default:
      return e.tipo.replace(/_/g, " ");
  }
}

// ─── Cambios: antes → después, Δ por año y «último» (M2) ───

const ORIGENES = ["propuesta", "manual", "escalada"] as const;

/** `proyeccion_cambios.antes` / `despues` → `EstadoDecisionApi` (lo que falte, `null`). */
export function estadoDecisionDe(json: Json | null | undefined): EstadoDecisionApi {
  const o = objeto(json);
  const origen = texto(o.origen);
  return {
    decidido: numero(o.decidido),
    origen: origen !== null && (ORIGENES as readonly string[]).includes(origen) ? (origen as EstadoDecisionApi["origen"]) : null,
    vigente: numero(o.vigente),
    nota: texto(o.nota),
    crecimiento_pct: numero(o.crecimiento_pct),
    decidido_por_nombre: texto(o.decidido_por_nombre),
  };
}

/** Una fila mínima de `proyeccion_cambios` para la cuenta de la lista (`antes->vigente`, `despues->vigente`). */
export type CambioMinimo = { evento_id: string | null; anio: number; antes_vigente: Json | null; despues_vigente: Json | null };

/** Por evento: cuántos cambios y Σ (despues.vigente − antes.vigente) por año (ordenado por año; sin años con Δ 0 redondeado no se omite nada). */
export function resumenCambiosPorEvento(cambios: readonly CambioMinimo[]): Map<string, { cambios: number; delta_por_anio: { anio: number; delta_u: number }[] }> {
  const acc = new Map<string, { cambios: number; porAnio: Map<number, number> }>();
  for (const c of cambios) {
    if (c.evento_id === null) continue;
    const a = acc.get(c.evento_id) ?? { cambios: 0, porAnio: new Map<number, number>() };
    a.cambios += 1;
    const delta = (numero(c.despues_vigente ?? undefined) ?? 0) - (numero(c.antes_vigente ?? undefined) ?? 0);
    a.porAnio.set(c.anio, (a.porAnio.get(c.anio) ?? 0) + delta);
    acc.set(c.evento_id, a);
  }
  const salida = new Map<string, { cambios: number; delta_por_anio: { anio: number; delta_u: number }[] }>();
  for (const [id, a] of acc) {
    salida.set(id, {
      cambios: a.cambios,
      delta_por_anio: [...a.porAnio].sort(([x], [y]) => x - y).map(([anio, delta_u]) => ({ anio, delta_u })),
    });
  }
  return salida;
}

/** Una fila de `proyeccion_cambios` del historial de un registro. */
export type CambioFila = Pick<Tables<"proyeccion_cambios">, "id" | "evento_id" | "objetivo" | "fila_anio_id" | "proyeccion_tienda_id" | "anio" | "created_at" | "antes" | "despues">;

/** Orden del historial: `created_at desc, id desc` (los cambios de una transacción comparten `created_at`, M2). */
export const ordenCambios = (x: Pick<CambioFila, "created_at" | "id">, y: Pick<CambioFila, "created_at" | "id">): number =>
  x.created_at < y.created_at ? 1 : x.created_at > y.created_at ? -1 : x.id < y.id ? 1 : x.id > y.id ? -1 : 0;

/**
 * M2: `es_ultimo` de cada cambio. Un cambio `c` del evento `X` sobre el registro `R` es el último si es el más nuevo de `X` sobre `R` (orden `created_at
 * desc, id desc`) y NO hay ningún cambio posterior sobre `R` de otro evento: `evento_id is distinct from X` y `created_at >` el del último cambio de `X`
 * sobre `R` (un evento de TypeScript puede escribir el mismo registro en varias transacciones; un camino sin evento cuenta como «otro»).
 */
export function marcarUltimos<T extends CambioFila>(cambios: readonly T[]): Map<string, boolean> {
  const porRegistro = new Map<string, T[]>();
  for (const c of cambios) {
    const r = c.fila_anio_id ?? `t:${c.proyeccion_tienda_id ?? ""}`;
    const l = porRegistro.get(r) ?? [];
    l.push(c);
    porRegistro.set(r, l);
  }
  const salida = new Map<string, boolean>();
  for (const lista of porRegistro.values()) {
    const ordenada = [...lista].sort(ordenCambios);
    const primeroDe = new Map<string, T>();
    for (const c of ordenada) {
      const ev = c.evento_id ?? "";
      if (!primeroDe.has(ev)) primeroDe.set(ev, c);
    }
    for (const c of ordenada) {
      const ultimoDeX = primeroDe.get(c.evento_id ?? "");
      const esPrimero = ultimoDeX === c;
      const hayPosterior = ordenada.some((d) => d.evento_id !== c.evento_id && d.created_at > (ultimoDeX?.created_at ?? c.created_at));
      salida.set(c.id, esPrimero && !hayPosterior);
    }
  }
  return salida;
}

/** El cambio en la API, con su evento ya resuelto (o `null`: camino sin evento) y su `es_ultimo`. */
export function aCambioApi(c: CambioFila, evento: CambioApi["evento"], esUltimo: boolean): CambioApi {
  return {
    id: c.id,
    evento,
    objetivo: c.objetivo === "total_tienda" ? "total_tienda" : "registro",
    anio: c.anio,
    created_at: c.created_at,
    antes: estadoDecisionDe(c.antes),
    despues: estadoDecisionDe(c.despues),
    es_ultimo: esUltimo,
  };
}

/** «Automática» para lo que firma el sistema; si no, el nombre guardado. */
export const nombreDeQuien = (e: Pick<EventoFila, "rol" | "usuario_nombre">): string => (e.rol === "sistema" ? "Automática" : e.usuario_nombre || "Usuario");

/** El rol guardado en el evento → el de la API: los de planificación tal cual; cualquier otro (o `sistema`), `sistema` (el comprador nunca firma eventos). */
export const rolDeFila = (rol: string): EventoApi["rol"] => (esRol(rol) && puedeEditarMaestros(rol) ? rol : "sistema");

// ─── El cursor y el único `.or()` de la consulta (M5, R27) ───

/**
 * Cursor de la lista de eventos: `created_at|id` del último de la página.
 *
 * SEGURIDAD: NO relajar esta expresión. Sus dos partes se interpolan tal cual dentro del `.or()` de PostgREST, que no las escapa: una coma, un
 * paréntesis, un espacio o un punto de más permitirían inyectar condiciones al filtro (p. ej. leer eventos de otra proyección). Fecha ISO completa con
 * a lo sumo seis decimales y zona `Z` o `±hh:mm`; id uuid con guiones en su lugar; ancla `^…$` obligatoria (M5: más estricta que `CURSOR` de `viva.ts`).
 */
export const CURSOR_EVENTOS = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2}))\|([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function leerCursorEventos(cursor: string): { created_at: string; id: string } | null {
  const m = CURSOR_EVENTOS.exec(cursor);
  return m ? { created_at: m[1], id: m[2] } : null;
}

export const cursorDeEvento = (e: Pick<EventoFila, "created_at" | "id">): string => `${e.created_at}|${e.id}`;

/** Lo que pide la consulta de la lista: los tipos (`in`), si exige `lote_id is null` y el ÚNICO `.or()` (o ninguno). */
export type FiltroEventos = { tipos: readonly TipoEventoApi[] | null; loteNulo: boolean; or: string | null };

const GRUPO_LOTES = `tipo.in.(${TIPOS_LOTE.join(",")}),and(tipo.eq.deshacer,lote_id.not.is.null)`;

/**
 * M5: arma el filtro de la lista con UN SOLO `.or()` por consulta. `decisiones`, `calculo` y `fotos` van sin `.or()` (`in` + `lote_id is null` en
 * decisiones). `lotes` necesita una disyunción: sin cursor es el `.or()`; con cursor, las dos van en una sola rama `and(or(grupo),or(cursor))`. Así no se
 * depende de cómo combina PostgREST dos parámetros `or`. El cursor ya llega validado por `CURSOR_EVENTOS`.
 */
export function filtroEventos(q: { grupo?: GrupoEventoApi; tipo?: TipoEventoApi; cursor?: { created_at: string; id: string } | null }): FiltroEventos {
  const cursor = q.cursor ? `created_at.lt.${q.cursor.created_at},and(created_at.eq.${q.cursor.created_at},id.lt.${q.cursor.id})` : null;
  if (q.tipo) return { tipos: [q.tipo], loteNulo: false, or: cursor };
  switch (q.grupo) {
    case "decisiones":
      return { tipos: TIPOS_DECISIONES, loteNulo: true, or: cursor };
    case "calculo":
      return { tipos: TIPOS_CALCULO, loteNulo: false, or: cursor };
    case "fotos":
      return { tipos: TIPOS_SISTEMA, loteNulo: false, or: cursor };
    case "lotes":
      return { tipos: null, loteNulo: false, or: cursor ? `and(or(${GRUPO_LOTES}),or(${cursor}))` : GRUPO_LOTES };
    default:
      return { tipos: null, loteNulo: false, or: cursor };
  }
}

/** `desde` (`aaaa-mm-dd`, día de Lima) → el instante desde el que se listan los eventos (medianoche de Lima, UTC−5 todo el año). */
export const instanteDesde = (desde: string): string => `${desde}T00:00:00-05:00`;

/**
 * Decisión 438 (R36): lo que suma al `resumen` del evento `decision_tienda` cuando el cuerpo trae `rampa`: `rampa_antes` (la guardada en
 * `proyeccion_tiendas` antes de escribir; `null` si no había) y `rampa_despues` (la del cuerpo, o `null` si es igual a la de antes). Sin `rampa` en el
 * cuerpo no suma nada (el resumen queda como en E1). La respuesta de la ruta no cambia.
 */
export function rampasDelResumen(guardada: Json | null | undefined, pedida: readonly number[] | undefined): { rampa_antes: number[] | null; rampa_despues: number[] | null } | Record<string, never> {
  if (pedida === undefined) return {};
  const antes = Array.isArray(guardada) && guardada.length > 0 && guardada.every((x) => numero(x) !== null) ? guardada.map((x) => numero(x) as number) : null;
  const igual = antes !== null && antes.length === pedida.length && antes.every((v, i) => v === pedida[i]);
  return { rampa_antes: antes, rampa_despues: igual ? null : [...pedida] };
}

// ─── «En las fotos» del historial de una fila (§12.3.3) ───

export const MAX_REFERENCIAS_EN_FOTOS = 6;

export type FotoBreve = { id: string; nombre: string; foto_motivo: string | null; foto_tomada_at: string | null; created_at: string };
export type ReferenciaBreve = { foto_id: string; periodo: string };
export type FilaEnFoto = { proyeccion_id: string; activo: boolean; proyeccion_fila_anios: { anio: number; decidido: number | null; propuesto: number | null; origen: string | null; activo: boolean }[] };

/**
 * Qué fotos mira el historial de una fila: las `MAX_REFERENCIAS_EN_FOTOS` referencias más recientes del año (por mes, sin repetir foto) y las manuales
 * del año. Devuelve sus ids sin repetir.
 */
export function fotosParaHistorial(referencias: readonly ReferenciaBreve[], manuales: readonly { id: string }[]): string[] {
  const ids: string[] = [];
  for (const r of [...referencias].sort((a, b) => (a.periodo < b.periodo ? 1 : a.periodo > b.periodo ? -1 : 0))) {
    if (ids.length >= MAX_REFERENCIAS_EN_FOTOS) break;
    if (!ids.includes(r.foto_id)) ids.push(r.foto_id);
  }
  for (const m of manuales) if (!ids.includes(m.id)) ids.push(m.id);
  return ids;
}

/**
 * Arma `en_fotos`: por foto (de la más reciente a la más vieja por `foto_tomada_at`), sus meses de referencia y, por año, el vigente y cómo estaba
 * decidido el registro activo de la fila con esa clave. Una foto sin la fila (o con la fila inactiva) sale con `por_anio = []` («no estaba»).
 */
export function armarEnFotos(
  fotos: readonly FotoBreve[],
  referencias: readonly ReferenciaBreve[],
  filas: readonly FilaEnFoto[],
  tipoDe: (motivo: string | null) => TipoFotoApi | null
): FilaEnFotoApi[] {
  const porFoto = new Map(filas.filter((f) => f.activo).map((f) => [f.proyeccion_id, f]));
  return [...fotos]
    .sort((a, b) => {
      const fa = a.foto_tomada_at ?? a.created_at;
      const fb = b.foto_tomada_at ?? b.created_at;
      return fa < fb ? 1 : fa > fb ? -1 : a.id < b.id ? 1 : -1;
    })
    .map((f) => ({
      foto_id: f.id,
      nombre: f.nombre,
      tipo: tipoDe(f.foto_motivo) ?? "manual",
      meses_referencia: referencias
        .filter((r) => r.foto_id === f.id)
        .map((r) => r.periodo.slice(0, 7))
        .sort(),
      foto_tomada_at: f.foto_tomada_at ?? f.created_at,
      por_anio: (porFoto.get(f.id)?.proyeccion_fila_anios ?? [])
        .filter((a) => a.activo)
        .sort((x, y) => x.anio - y.anio)
        .map((a) => ({ anio: a.anio, vigente: a.decidido ?? a.propuesto, decidido: a.decidido, origen: a.origen })),
    }));
}
