"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, codigoDeError, ErrorApi, esperaDeError } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import { textoEsperaMs } from "@/lib/seguridad/espera";
import type { CorridaApi, GMIaDetalleApi, PasoGMApi } from "@/lib/ia/tipos-api";
import { rutaProyeccion, useAccion, useLectura, type ErrorAccion, type ResultadoAccion } from "./use-proyeccion";
import {
  gmTerminado,
  textoResumenCorrida,
  type AvanceGm,
  type EstadoIaProyeccionApi,
  type PlanGmApi,
  type RespuestaIniciarCorridaApi,
  type SeleccionGms,
} from "./propuesta-ia-vista";

/**
 * Hooks de la pestaña «Propuesta IA» (ficha 07e, §3.1 y §4.1). Todo va por `/api` con `api`/`useLectura`; nunca Supabase.
 * El navegador CONDUCE la corrida: cada `POST …/paso` hace una sola llamada al proveedor y responde (D10), así que aquí vive el bucle
 * que repite el paso mientras el servidor dice `continuar`, espera cuando dice `esperar` (429/5xx: no es un error HTTP) y pasa al GM
 * siguiente cuando dice `hecho` o `fallido`. Desde SEG 1 también espera ante el `429 demasiadas_solicitudes` del límite de los pasos, con un
 * aviso visible (`esperaLimiteMs`) y esperas que «Detener» corta en el acto (`esperarMs` con `AbortSignal`). El estado solo se toca dentro de promesas (react-hooks/set-state-in-effect).
 */

export const rutaIa = (proyeccionId: string) => `${rutaProyeccion(proyeccionId)}/ia`;

/** `GET …/ia`: servicio, prerrequisitos, corrida en curso y un resumen por GM. */
export function useEstadoIa(proyeccionId: string) {
  return useLectura<EstadoIaProyeccionApi>(rutaIa(proyeccionId));
}

/** `GET …/ia/gm/[clave]`; con `clave = null` no lee nada. */
export function useDetalleGmIa(proyeccionId: string, clave: string | null) {
  return useLectura<GMIaDetalleApi>(clave === null ? null : `${rutaIa(proyeccionId)}/gm/${encodeURIComponent(clave)}`);
}

// ─── El bucle de pasos (compartido con la evaluación de Administración) ───

export const ESPERA_DEFECTO_MS = 2000;
export const ESPERA_MIN_MS = 500;
export const ESPERA_MAX_MS = 120_000;
export const MAX_PASOS_POR_GM = 300;
/** `409 gm_en_proceso`: otra petición tiene el paso (candado); se reintenta unas veces antes de rendirse. */
export const REINTENTOS_CANDADO = 5;
export const ESPERA_CANDADO_MS = 3000;
/**
 * SEG 1 (D-09): `429 demasiadas_solicitudes` del límite de frecuencia de los pasos (`ia_paso`). No es un fallo de la corrida: se espera lo que
 * pide `Retry-After` (acotado) y se vuelve a llamar, unas pocas veces seguidas antes de rendirse y mostrar el mensaje del servidor.
 */
export const REINTENTOS_LIMITE = 3;
export const ESPERA_LIMITE_DEFECTO_MS = 30_000;
export const ESPERA_LIMITE_MAX_MS = 600_000;
export const esperaPorLimite = (segundos: number | null): number =>
  segundos === null || !Number.isFinite(segundos) ? ESPERA_LIMITE_DEFECTO_MS : Math.min(ESPERA_LIMITE_MAX_MS, Math.max(ESPERA_MIN_MS, segundos * 1000));

/**
 * El aviso visible mientras el bucle espera por el límite de frecuencia (QA de SEG 1, hallazgo 7): cuánto y que se puede detener. La espera
 * puede llegar a diez minutos (`ESPERA_LIMITE_MAX_MS`): sin aviso, la corrida parecía colgada.
 */
export const textoEsperaLimite = (ms: number): string =>
  `Esperando ${textoEsperaMs(ms)} por el límite de solicitudes… se reintenta solo. «Detener» corta la espera.`;

/** Códigos con los que el servidor ya dejó la corrida en un estado terminal: no hay nada que cerrar. */
const CODIGOS_CORRIDA_TERMINADA = ["tope_corrida", "tope_mensual", "tope_dia", "datos_cambiaron", "corrida_terminada", "evaluacion_terminada", "ia_no_disponible", "cerrada", "tope"];
export const corridaTerminadaPorServidor = (codigo: string | null): boolean => codigo !== null && CODIGOS_CORRIDA_TERMINADA.includes(codigo);

export const esperaSegura = (ms: number | null | undefined): number => (ms === null || ms === undefined || !Number.isFinite(ms) ? ESPERA_DEFECTO_MS : Math.min(ESPERA_MAX_MS, Math.max(ESPERA_MIN_MS, ms)));

export function aErrorAccion(e: unknown): ErrorAccion {
  return { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null };
}

/** Un GM por visitar: en una propuesta `pliegue` no existe; en una evaluación, sí. */
export type ItemPaso = { gm_clave: string; pliegue?: string | null };

export type OpcionesConducir = {
  items: readonly ItemPaso[];
  urlPaso: (i: ItemPaso) => string;
  cuerpoPaso: (i: ItemPaso) => unknown;
  llamar: <T>(url: string, cuerpo: unknown) => Promise<T>;
  /** Espera `ms`. Debe poder cortarse al detener (`esperarMs` con la señal de «Detener»): al volver, el bucle mira `detenida()`. */
  esperar: (ms: number) => Promise<void>;
  /** ¿El usuario pidió detener? Se mira entre pasos y al volver de cada espera: el paso en vuelo termina. */
  detenida: () => boolean;
  /**
   * Se llama con los milisegundos al empezar a esperar por un `429 demasiadas_solicitudes` y con `null` al terminar esa espera (también si se
   * cortó con «Detener»), para mostrar «Esperando N min por el límite de solicitudes…».
   */
  alEsperarLimite?: (ms: number | null) => void;
  alPaso: (i: ItemPaso, p: PasoGMApi) => void;
  /** Se llama una vez al empezar cada GM (la evaluación prepara aquí su pliegue). */
  antesDeGm?: (i: ItemPaso) => Promise<void>;
};

export type ResultadoConducir = { fin: "completo" } | { fin: "detenido" } | { fin: "error"; error: ErrorAccion; item: ItemPaso };

/**
 * Recorre los GM del plan haciendo `POST` de pasos hasta que cada uno termina. Nunca lanza: devuelve cómo terminó. Un error de la API
 * detiene todo y se devuelve tal cual para mostrarlo con `Alert` (solo se reintentan `gm_en_proceso` y, desde SEG 1, el `429` del límite).
 */
export async function conducirPasos(o: OpcionesConducir): Promise<ResultadoConducir> {
  for (const item of o.items) {
    if (o.detenida()) return { fin: "detenido" };
    if (o.antesDeGm) {
      try {
        await o.antesDeGm(item);
      } catch (e) {
        return { fin: "error", error: aErrorAccion(e), item };
      }
    }
    let pasos = 0;
    let candado = 0;
    let limite = 0;
    for (;;) {
      if (o.detenida()) return { fin: "detenido" };
      if (++pasos > MAX_PASOS_POR_GM) return { fin: "error", error: { mensaje: "El GM no terminó tras demasiados pasos; se detuvo para no gastar de más.", codigo: "demasiados_pasos" }, item };
      let paso: PasoGMApi;
      try {
        paso = await o.llamar<PasoGMApi>(o.urlPaso(item), o.cuerpoPaso(item));
      } catch (e) {
        if (codigoDeError(e) === "gm_en_proceso" && candado < REINTENTOS_CANDADO) {
          candado += 1;
          await o.esperar(ESPERA_CANDADO_MS);
          continue;
        }
        if (codigoDeError(e) === "demasiadas_solicitudes" && limite < REINTENTOS_LIMITE) {
          limite += 1;
          const ms = esperaPorLimite(esperaDeError(e));
          o.alEsperarLimite?.(ms);
          try {
            await o.esperar(ms);
          } finally {
            o.alEsperarLimite?.(null);
          }
          continue;
        }
        return { fin: "error", error: aErrorAccion(e), item };
      }
      candado = 0;
      limite = 0;
      o.alPaso(item, paso);
      if (paso.siguiente === "esperar") {
        await o.esperar(esperaSegura(paso.esperar_ms));
        continue;
      }
      if (paso.siguiente === "hecho" || paso.siguiente === "fallido" || gmTerminado(paso.estado)) break;
    }
  }
  return { fin: "completo" };
}

/**
 * Espera `ms` milisegundos. Con `signal`, la espera se corta en cuanto se aborta (se limpia el temporizador y resuelve, no rechaza): así
 * «Detener» no tiene que aguardar los minutos de un `429` ni la espera del proveedor; el bucle mira `detenida()` al volver.
 */
export function esperarMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolver) => {
    if (signal?.aborted) {
      resolver();
      return;
    }
    const alAbortar = () => {
      clearTimeout(t);
      resolver();
    };
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", alAbortar);
      resolver();
    }, ms);
    signal?.addEventListener("abort", alAbortar, { once: true });
  });
}

// ─── Generar una propuesta ───

export type EstadoGeneracion = {
  fase: "inactiva" | "corriendo" | "terminada";
  corrida: CorridaApi | null;
  plan: PlanGmApi[];
  porGm: Record<string, AvanceGm>;
  actual: string | null;
  esperando: boolean;
  /** Milisegundos de la espera en curso por un `429` del límite de frecuencia (`null` si no se espera por eso). */
  esperaLimiteMs: number | null;
  deteniendo: boolean;
  resumen: string | null;
  error: ErrorAccion | null;
};

export const GENERACION_INACTIVA: EstadoGeneracion = {
  fase: "inactiva",
  corrida: null,
  plan: [],
  porGm: {},
  actual: null,
  esperando: false,
  esperaLimiteMs: null,
  deteniendo: false,
  resumen: null,
  error: null,
};

export type CuerpoCorrida = { gms: SeleccionGms; regenerar: boolean; costo_confirmado_usd: number };

/**
 * Pide una corrida (`POST …/ia/corridas`) y, si el servidor la crea, la conduce GM a GM. `iniciar` responde en cuanto el servidor
 * contesta el `POST` (con el error, p. ej. `costo_no_confirmado`, para que el modal lo trate); el resto sigue en segundo plano en la
 * página y se ve en `estado`. «Detener» termina el paso en vuelo y cancela la corrida (lo ya hecho se conserva).
 */
export function useGeneracionIa(proyeccionId: string, alTerminar?: () => void) {
  const [estado, setEstado] = useState<EstadoGeneracion>(GENERACION_INACTIVA);
  const inicio = useAccion();
  const detener = useRef(false);
  /** Corta las esperas del bucle (`esperarMs`) al pulsar «Detener» o al desmontar. */
  const corte = useRef<AbortController | null>(null);
  const montado = useRef(true);
  const alTerminarRef = useRef(alTerminar);
  const ultimo = useRef<{ corrida: CorridaApi | null; porGm: Record<string, AvanceGm> }>({ corrida: null, porGm: {} });

  useEffect(() => {
    montado.current = true;
    alTerminarRef.current = alTerminar;
    return () => {
      montado.current = false;
      corte.current?.abort();
    };
  }, [alTerminar]);

  const correr = useCallback(
    async (r: RespuestaIniciarCorridaApi) => {
      const base = `${rutaIa(proyeccionId)}/corridas/${r.corrida.id}`;
      const porGm: Record<string, AvanceGm> = Object.fromEntries(r.plan.map((p) => [p.gm_clave, { estado: "pendiente", pasos_hechos: 0, pasos_total: 0 } as AvanceGm]));
      ultimo.current = { corrida: r.corrida, porGm };
      detener.current = false;
      const control = new AbortController();
      corte.current = control;
      const poner = (f: (e: EstadoGeneracion) => EstadoGeneracion) => {
        if (montado.current) setEstado(f);
      };
      poner(() => ({ ...GENERACION_INACTIVA, fase: "corriendo", corrida: r.corrida, plan: r.plan, porGm }));

      const res = await conducirPasos({
        items: r.plan.map((p) => ({ gm_clave: p.gm_clave })),
        urlPaso: (i) => `${base}/gm/${encodeURIComponent(i.gm_clave)}/paso`,
        cuerpoPaso: () => ({}),
        llamar: (url, cuerpo) => api.post(url, cuerpo),
        esperar: (ms) => esperarMs(ms, control.signal),
        detenida: () => detener.current || !montado.current,
        alEsperarLimite: (ms) => poner((e) => ({ ...e, esperaLimiteMs: ms })),
        alPaso: (i, p) => {
          const avance: AvanceGm = { estado: p.estado, pasos_hechos: p.pasos_hechos, pasos_total: p.pasos_total };
          ultimo.current = { corrida: p.corrida, porGm: { ...ultimo.current.porGm, [i.gm_clave]: avance } };
          poner((e) => ({ ...e, corrida: p.corrida, porGm: ultimo.current.porGm, actual: i.gm_clave, esperando: p.siguiente === "esperar" }));
        },
      });

      // Cerrar la corrida: completa/parcial si se terminó; cancelada si se detuvo o falló algo que el servidor no cerró solo.
      let corridaFinal = ultimo.current.corrida;
      let error: ErrorAccion | null = res.fin === "error" ? res.error : null;
      const hayQueCerrar = res.fin !== "error" || !corridaTerminadaPorServidor(res.error.codigo);
      if (hayQueCerrar && montado.current) {
        try {
          corridaFinal = await api.post<CorridaApi>(`${base}/terminar`, { cancelar: res.fin !== "completo" });
        } catch (e) {
          const extra = `No se pudo cerrar la corrida: ${mensajeError(e)}`;
          error = error ? { ...error, mensaje: `${error.mensaje} ${extra}` } : { mensaje: extra, codigo: codigoDeError(e) };
        }
      }
      const resumen = textoResumenCorrida(ultimo.current.porGm, corridaFinal);
      if (corte.current === control) corte.current = null;
      poner((e) => ({ ...e, fase: "terminada", corrida: corridaFinal, actual: null, esperando: false, esperaLimiteMs: null, deteniendo: false, resumen, error }));
      alTerminarRef.current?.();
    },
    [proyeccionId]
  );

  const iniciar = useCallback(
    async (cuerpo: CuerpoCorrida): Promise<ResultadoAccion<RespuestaIniciarCorridaApi>> => {
      const r = await inicio.ejecutar(() => api.post<RespuestaIniciarCorridaApi>(`${rutaIa(proyeccionId)}/corridas`, cuerpo));
      if (r.ok) void correr(r.valor);
      return r;
    },
    [inicio, proyeccionId, correr]
  );

  const pedirDetener = useCallback(() => {
    detener.current = true;
    corte.current?.abort();
    setEstado((e) => ({ ...e, deteniendo: true }));
  }, []);

  const reiniciar = useCallback(() => {
    setEstado(GENERACION_INACTIVA);
    inicio.limpiar();
  }, [inicio]);

  return { estado, iniciar, detener: pedirDetener, reiniciar, iniciando: inicio.ocupado, errorInicio: inicio.error, limpiarErrorInicio: inicio.limpiar };
}
