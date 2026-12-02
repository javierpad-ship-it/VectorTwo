// «Devolver a la propuesta la cola larga heredada» en la pestaña Aprobación (ficha 07h §8.1 b, `0.20.0 · M7 i`). Puro, sin React: el plan de llamadas a la API
// (simular cada año, trocear, simular cada tanda, aplicar en orden), los totales por año y los textos. El servidor decide qué registros son candidatos y escribe
// con su función hermana; aquí solo se arma lo que se manda y se cuenta lo que vuelve. La prueban vitest con una API de mentira.

import type { DevolverColaLargaCuerpo } from "@/lib/aprobacion/esquemas";
import {
  MAX_FILAS_LOTE,
  type AvisoColaLargaDevolvible,
  type CandidataColaLargaApi,
  type CodigoRechazoFila,
  type ColaLargaDevolverApi,
  type NoSeTocaColaLargaApi,
  type ResultadoDevolverApi,
  type ResultadoFilaLoteApi,
} from "@/lib/aprobacion/tipos-api";
import { trocear } from "@/lib/aprobacion/trocear";
import { codigoDeError, ErrorApi } from "@/lib/api-client";
import { formatearNumero, mensajeError, plural } from "@/lib/formato";
import type { ErrorAccion } from "./use-proyeccion";
import { textoRechazo } from "./aprobacion-vista";
import { unidades } from "./vista";

// ─── Rutas y cuerpos ───

export const urlDevolverColaLarga = (proyeccionId: string): string => `/api/proyeccion/proyecciones/${proyeccionId}/aprobacion/devolver-cola-larga`;

export type ItemDevolverVista = { fila_id: string; gm_clave: string; decidido_esperado: number };
export type TandaDevolver = { lote_id: string; anio: number; items: ItemDevolverVista[] };

/** El cuerpo de `POST …/devolver-cola-larga` (`devolverColaLargaSchema`): sin `items` en la simulación de todo el año; con ellos (y la huella al aplicar) por tanda. */
export function cuerpoDevolver(a: { loteId: string; confirmacionId: string; anio: number; simular: boolean; huella?: string; items?: readonly ItemDevolverVista[] }): DevolverColaLargaCuerpo {
  const c: DevolverColaLargaCuerpo = { lote_id: a.loteId, confirmacion_id: a.confirmacionId, anio: a.anio, simular: a.simular };
  if (a.huella !== undefined) c.huella_simulacion = a.huella;
  if (a.items !== undefined) c.items = a.items.map((i) => ({ fila_id: i.fila_id, decidido_esperado: i.decidido_esperado }));
  return c;
}

/** Las candidatas de un año en tandas de ≤ `MAX_FILAS_LOTE` (D17 de 07g, `trocear`: sin partir un GM), cada una con su `lote_id`. */
export function tandasDeAnio(anio: number, candidatas: readonly Pick<CandidataColaLargaApi, "fila_id" | "gm_clave" | "decidido">[], nuevoId: () => string, max: number = MAX_FILAS_LOTE): TandaDevolver[] {
  const items: ItemDevolverVista[] = candidatas.map((c) => ({ fila_id: c.fila_id, gm_clave: c.gm_clave, decidido_esperado: c.decidido }));
  return trocear(items, (i) => i.gm_clave, max).tandas.map((t) => ({ lote_id: nuevoId(), anio, items: t }));
}

// ─── Errores ───

export function errorDeApi(e: unknown): ErrorAccion {
  return { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null };
}

export type Post = <T>(url: string, body: unknown) => Promise<T>;

/** `409 conflicto_reintentar`: se reenvía una vez, con el mismo `lote_id`, tras esta espera. */
export const ESPERA_REINTENTO_DEVOLVER_MS = 700;

// ─── Simular (vista previa) ───

/** Un año de la vista previa: lo que dijo la simulación del año entero y sus tandas, cada una con la huella de SU simulación. */
export type AnioDevolver = { anio: number; vista: ColaLargaDevolverApi; tandas: TandaDevolver[]; huellas: string[]; simulaciones: ResultadoDevolverApi[] };
export type SimulacionDevolver = { anios: AnioDevolver[] };

export type ResultadoSimularDevolver = { ok: true; sim: SimulacionDevolver } | { ok: false; error: ErrorAccion };

const vistaVacia = (anio: number): ColaLargaDevolverApi => ({ anio, candidatas: [], no_se_tocan: [], sin_cambio: 0 });

/**
 * El plan de llamadas de la vista previa (§8.1 b): (1) simular `Y` sin ítems y después `Y+1` sin ítems (la de `Y+1` ya cuenta con `Y` devuelto); (2) trocear
 * las candidatas de cada año en tandas de ≤ 300 y simular cada tanda con sus ítems para tener su huella. Se detiene en el primer error y lo devuelve tal cual.
 */
export async function simularDevolucion(a: { proyeccionId: string; anioEnCurso: number; confirmacionId: string; post: Post; nuevoId: () => string }): Promise<ResultadoSimularDevolver> {
  const url = urlDevolverColaLarga(a.proyeccionId);
  const anios = [a.anioEnCurso, a.anioEnCurso + 1];
  try {
    const vistas: ColaLargaDevolverApi[] = [];
    for (const anio of anios) {
      const r = await a.post<ResultadoDevolverApi>(url, cuerpoDevolver({ loteId: a.nuevoId(), confirmacionId: a.confirmacionId, anio, simular: true }));
      vistas.push(r.cola_larga ?? vistaVacia(anio));
    }
    const out: AnioDevolver[] = [];
    for (const vista of vistas) {
      const tandas = tandasDeAnio(vista.anio, vista.candidatas, a.nuevoId);
      const huellas: string[] = [];
      const simulaciones: ResultadoDevolverApi[] = [];
      for (const t of tandas) {
        const r = await a.post<ResultadoDevolverApi>(url, cuerpoDevolver({ loteId: t.lote_id, confirmacionId: a.confirmacionId, anio: t.anio, simular: true, items: t.items }));
        huellas.push(r.huella_simulacion);
        simulaciones.push(r);
      }
      out.push({ anio: vista.anio, vista, tandas, huellas, simulaciones });
    }
    return { ok: true, sim: { anios: out } };
  } catch (e) {
    return { ok: false, error: errorDeApi(e) };
  }
}

/** Todas las tandas en el orden en que se aplican: primero las de `Y` y después las de `Y+1` (aplicar `Y+1` antes da `simulacion_distinta`). */
export function tandasEnOrden(sim: SimulacionDevolver): { tanda: TandaDevolver; huella: string }[] {
  return [...sim.anios].sort((x, y) => x.anio - y.anio).flatMap((a) => a.tandas.map((t, i) => ({ tanda: t, huella: a.huellas[i] })));
}

// ─── Aplicar ───

export type ResultadoAplicarDevolver = { ok: true } | { ok: false; error: ErrorAccion; tanda: number };

/**
 * Aplica las tandas que faltan, en orden (todas las de `Y`, después las de `Y+1`), con el mismo `confirmacion_id` y la huella de cada simulación. `hechas`
 * (por índice global) se va llenando con `alTanda`: un reintento retoma en la primera que falta con el mismo `lote_id`. Un `409 conflicto_reintentar` se
 * reintenta una vez solo; cualquier otro error se detiene y se devuelve.
 */
export async function aplicarDevolucion(a: {
  proyeccionId: string;
  confirmacionId: string;
  sim: SimulacionDevolver;
  hechas: Readonly<Record<number, ResultadoDevolverApi>>;
  alTanda: (indice: number, r: ResultadoDevolverApi) => void;
  alEmpezar?: (indice: number) => void;
  post: Post;
  esperar: (ms: number) => Promise<void>;
}): Promise<ResultadoAplicarDevolver> {
  const url = urlDevolverColaLarga(a.proyeccionId);
  const orden = tandasEnOrden(a.sim);
  for (let i = 0; i < orden.length; i++) {
    if (a.hechas[i]) continue;
    a.alEmpezar?.(i);
    const { tanda, huella } = orden[i];
    const cuerpo = cuerpoDevolver({ loteId: tanda.lote_id, confirmacionId: a.confirmacionId, anio: tanda.anio, simular: false, huella, items: tanda.items });
    for (let intento = 0; ; intento++) {
      try {
        const r = await a.post<ResultadoDevolverApi>(url, cuerpo);
        a.alTanda(i, r);
        break;
      } catch (e) {
        const err = errorDeApi(e);
        if (err.codigo === "conflicto_reintentar" && intento === 0) {
          await a.esperar(ESPERA_REINTENTO_DEVOLVER_MS);
          continue;
        }
        return { ok: false, error: err, tanda: i };
      }
    }
  }
  return { ok: true };
}

/** Cuántos lotes se escribieron (los que traen `lote`): un «Deshacer» de la confirmación manda un `lote_id` por cada uno. */
export const lotesEscritos = (hechas: Readonly<Record<number, ResultadoDevolverApi>>): number => Object.values(hechas).filter((r) => r.lote !== null && r.totales.aplicadas > 0).length;

// ─── Totales y textos ───

export type TotalesAnioDevolver = { anio: number; registros: number; decidido: number; propuesto: number; diferencia: number; noSeTocan: number; sinCambio: number };

/** Por año: cuántos registros vuelven, lo decidido hoy, la propuesta a la que vuelven y la diferencia (propuesta − decidido; negativa = baja). */
export function totalesPorAnio(sim: SimulacionDevolver): TotalesAnioDevolver[] {
  return [...sim.anios]
    .sort((x, y) => x.anio - y.anio)
    .map((a) => {
      const decidido = a.vista.candidatas.reduce((s, c) => s + c.decidido, 0);
      const propuesto = a.vista.candidatas.reduce((s, c) => s + (c.propuesto ?? 0), 0);
      return { anio: a.anio, registros: a.vista.candidatas.length, decidido, propuesto, diferencia: propuesto - decidido, noSeTocan: a.vista.no_se_tocan.length, sinCambio: a.vista.sin_cambio };
    });
}

export const totalCandidatas = (sim: SimulacionDevolver): number => sim.anios.reduce((s, a) => s + a.vista.candidatas.length, 0);
export const totalTandas = (sim: SimulacionDevolver): number => sim.anios.reduce((s, a) => s + a.tandas.length, 0);

/** Las «Fijadas a mano: no se tocan» de los dos años, en el orden del servidor (por año). */
export const noSeTocanDe = (sim: SimulacionDevolver): NoSeTocaColaLargaApi[] => [...sim.anios].sort((x, y) => x.anio - y.anio).flatMap((a) => a.vista.no_se_tocan);

export const ETIQUETA_AVISO_COLA_LARGA: Record<AvisoColaLargaDevolvible, string> = {
  revision_cola_larga: "para revisión (corregida)",
  disponibilidad_bajo_minimo: "bajo el mínimo",
};

/** Qué pasa con el registro después de devolverlo, según su aviso del método 6. */
export const TEXTO_DESPUES_DEVOLVER: Record<AvisoColaLargaDevolvible, string> = {
  revision_cola_larga: "vuelve a pedir decisión en Por línea",
  disponibilidad_bajo_minimo: "se cierra con su propuesta (o entra en Aprobar si supera el umbral)",
};

export const ETIQUETA_MOTIVO_NO_SE_TOCA: Record<NoSeTocaColaLargaApi["motivo"], string> = {
  manual: "cifra escrita a mano",
  ia: "decidida con la IA",
  escalada: "reparto de un total de tienda",
  editada: "aceptada y después cambiada",
};

/** «Arena · Hombre · Polo» y «Marca Uno · equivalencia» (los dos nombres de la tabla). */
export const nombreGml = (r: Pick<CandidataColaLargaApi, "genero" | "mundo" | "linea">): string => `${r.genero} · ${r.mundo} · ${r.linea}`;
export const nombreAm = (r: Pick<CandidataColaLargaApi, "agrupacion_marca" | "equivalencia">): string => (r.equivalencia ? `${r.agrupacion_marca} · ${r.equivalencia}` : r.agrupacion_marca);

/** «2026: 120 registros · decidido 9 400 → propuesta 6 100 (−3 300)». */
export function textoTotalAnio(t: TotalesAnioDevolver): string {
  if (t.registros === 0) return `${t.anio}: nada que devolver`;
  const signo = t.diferencia > 0 ? "+" : t.diferencia < 0 ? "−" : "";
  return `${t.anio}: ${plural(t.registros, "registro", "registros")} · decidido ${unidades(t.decidido)} → propuesta ${unidades(t.propuesto)} (${signo}${unidades(Math.abs(t.diferencia))})`;
}

/** La frase del aviso de la pestaña: «Hay 120 registros de 2026 y 80 de 2027 de cola larga aceptados tal cual que se pueden devolver a la propuesta». */
export function textoAvisoHeredada(c: { y: number; y1: number }, anioEnCurso: number): string {
  const partes: string[] = [];
  if (c.y > 0) partes.push(`${formatearNumero(c.y)} de ${anioEnCurso}`);
  if (c.y1 > 0) partes.push(`${formatearNumero(c.y1)} de ${anioEnCurso + 1}`);
  const total = c.y + c.y1;
  return `${total === 1 ? "Hay 1 registro" : `Hay ${formatearNumero(total)} registros`} de cola larga aceptados tal cual (${partes.join(" y ")}) cuya cifra ya no es la propuesta del método vigente: se pueden devolver a la propuesta. Lo fijado a mano no se toca.`;
}

export const hayColaLargaHeredada = (c: { y: number; y1: number } | null | undefined): boolean => c !== null && c !== undefined && c.y + c.y1 > 0;

/** El texto de la confirmación (`confirm`). */
export function textoConfirmarDevolver(sim: SimulacionDevolver): string {
  const tot = totalesPorAnio(sim).filter((t) => t.registros > 0);
  return `¿Devolver a la propuesta ${plural(totalCandidatas(sim), "registro", "registros")} de cola larga (${tot.map((t) => `${t.anio}: ${formatearNumero(t.registros)}`).join(" · ")})? Se borra su decisión «tal cual» y toman la propuesta de hoy. Se puede deshacer desde el historial.`;
}

/** Lo que pasó al aplicar, por año: «2026: 118 devueltos · 2 no». */
export function textoResultadoDevolver(rs: readonly ResultadoDevolverApi[]): string {
  const porAnio = new Map<number, { aplicadas: number; rechazadas: number }>();
  for (const r of rs) {
    const anio = r.lote?.anio ?? r.filas[0]?.anio;
    if (anio === undefined) continue;
    const t = porAnio.get(anio) ?? { aplicadas: 0, rechazadas: 0 };
    t.aplicadas += r.totales.aplicadas;
    t.rechazadas += r.totales.rechazadas;
    porAnio.set(anio, t);
  }
  return [...porAnio.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([anio, t]) => `${anio}: ${plural(t.aplicadas, "registro devuelto", "registros devueltos")}${t.rechazadas > 0 ? ` · ${plural(t.rechazadas, "no se tocó", "no se tocaron")}` : ""}`)
    .join(" · ");
}

/** Motivos de rechazo con texto propio al devolver (el resto, el de 07g). `sin_cambio` de 07g dice «ya es la aprobada», que aquí no aplica. */
export const TEXTO_RECHAZO_DEVOLVER: Partial<Record<CodigoRechazoFila, string>> = {
  sin_cambio: "La cifra decidida ya coincide con la propuesta de hoy: no hay nada que devolver.",
};

export const textoRechazoDevolver = (c: CodigoRechazoFila | null): string => (c !== null && TEXTO_RECHAZO_DEVOLVER[c]) || textoRechazo(c);

/** Las filas que la simulación de las tandas no devolvería (para la vista previa). */
export const filasDeSimulacion = (sim: SimulacionDevolver): ResultadoFilaLoteApi[] => sim.anios.flatMap((a) => a.simulaciones.flatMap((r) => r.filas));

/** Las filas rechazadas de lo aplicado (para `ListaRechazos`). */
export const filasDeResultados = (rs: readonly ResultadoDevolverApi[]): ResultadoFilaLoteApi[] => rs.flatMap((r) => r.filas);

/** `fila_id → «GML · AM»` de las candidatas (para nombrar los rechazos). */
export function nombresDeCandidatas(sim: SimulacionDevolver): Map<string, string> {
  return new Map(sim.anios.flatMap((a) => a.vista.candidatas.map((c) => [c.fila_id, `${nombreGml(c)} · ${nombreAm(c)}`] as const)));
}
