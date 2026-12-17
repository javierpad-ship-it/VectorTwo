"use client";

import { useCallback, useDeferredValue, useMemo, useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";
import { crearAlmacenLocal } from "@/lib/almacen-local";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { BaseVenta, GuardarParametrosNecesidadesApi, Mes, NecesidadesApi, ParametrosNecesidadesApi } from "./tipos-api";
import type { TemporadaNecesidades } from "./temporada";
import {
  calcularFilas,
  claveAjustes,
  claveCorrecciones,
  conAjuste,
  conCorreccion,
  descartarAjustesVencidos,
  leerAjustes,
  leerCorrecciones,
  sinAjustes,
  sinCorreccion,
  URL_PARAMETROS_NECESIDADES,
  urlNecesidades,
  type AjustesSesion,
  type Calculada,
  type CorreccionesTemporada,
  type CuerpoPredeterminados,
  type ParametrosCalculoVista,
} from "./vista";

/**
 * Lecturas, cálculo y escritura de Necesidades de compra en el navegador (ficha 08l, §3 y §4; decisión 514). Nunca habla con Supabase: todo va
 * por `/api/necesidades/**`. Reutiliza `useLectura` de M7 (descarta respuestas fuera de orden y conserva la anterior mientras llega la nueva).
 */

/**
 * Las entradas por GMLam. Solo la base de venta viaja al servidor (V-8): cambiar objetivo, reposición, ventana, primer mes o el interruptor
 * no pide nada. Conserva la respuesta anterior mientras llega la de otra base (la tabla queda atenuada con «Recalculando…»).
 */
export function useNecesidades(base: BaseVenta | null) {
  return useLectura<NecesidadesApi>(urlNecesidades(base), true);
}

/** Los predeterminados vigentes y su historial (el diálogo «Guardar como predeterminados»); con `activo = false` no lee nada. */
export function useParametrosNecesidades(activo: boolean) {
  return useLectura<ParametrosNecesidadesApi>(activo ? URL_PARAMETROS_NECESIDADES : null);
}

/** `PUT /api/necesidades/parametros` (admin, planner y gerente de compras). El 409 llega como `ErrorApi` con `codigo` y `cuerpo.detalle.version`. */
export const guardarPredeterminados = (cuerpo: CuerpoPredeterminados) => api.put<GuardarParametrosNecesidadesApi>(URL_PARAMETROS_NECESIDADES, cuerpo);

/**
 * El cálculo de toda la tabla, sobre un valor DIFERIDO de los parámetros y los ajustes (§4.2): escribir en un campo no se traba aunque haya
 * miles de GMLam. Devuelve también los parámetros con que se calculó, para que la tabla use los índices de ESE cálculo. 08l2: con las
 * correcciones de temporada de la sesión (R41).
 */
export function useCalculoNecesidades(datos: NecesidadesApi | null, parametros: ParametrosCalculoVista | null, ajustes: AjustesSesion, correcciones: CorreccionesTemporada = SIN_CORRECCIONES) {
  const p = useDeferredValue(parametros);
  const a = useDeferredValue(ajustes);
  const c = useDeferredValue(correcciones);
  const calculadas = useMemo<Calculada[]>(() => (datos && p ? calcularFilas(datos, p, a, c) : []), [datos, p, a, c]);
  return { calculadas, parametros: p, ajustes: a };
}

const SIN_CORRECCIONES: CorreccionesTemporada = {};

// ─── Ajustes manuales de la sesión (R13, decisión 524) ───

const almacenSesion = crearAlmacenLocal(() => (typeof window === "undefined" ? undefined : window.sessionStorage));

/**
 * Los ajustes manuales de quien mira, en `sessionStorage` (`necesidades:ajustes:<perfil_id>`): siguen al recargar la pestaña, no pasan a otra
 * sesión y nunca viajan al servidor. Los de meses ≤ k′ se descartan al leer (corre el mes). Los escribe el panel del flujo de una GMLam.
 */
export function useAjustesNecesidades(perfilId: string, kPrima: Mes | null) {
  const clave = claveAjustes(perfilId);
  const texto = useSyncExternalStore(
    almacenSesion.suscribir,
    () => almacenSesion.leer(clave),
    () => ""
  );
  const ajustes = useMemo(() => {
    const leidos = leerAjustes(texto);
    return kPrima === null ? leidos : descartarAjustesVencidos(leidos, kPrima);
  }, [texto, kPrima]);
  // Escriben sobre lo guardado EN ESE MOMENTO (no sobre el render anterior): dos ajustes seguidos no se pisan.
  const vigentes = useCallback(() => {
    const leidos = leerAjustes(almacenSesion.leer(clave));
    return kPrima === null ? leidos : descartarAjustesVencidos(leidos, kPrima);
  }, [clave, kPrima]);
  const fijar = useCallback(
    (gmlam: string, mes: Mes, unidades: number) => almacenSesion.escribir(clave, JSON.stringify(conAjuste(vigentes(), gmlam, mes, unidades))),
    [clave, vigentes]
  );
  const quitar = useCallback((gmlam?: string) => almacenSesion.escribir(clave, JSON.stringify(sinAjustes(vigentes(), gmlam))), [clave, vigentes]);
  return { ajustes, fijar, quitar };
}

// ─── Corrección de temporada de la sesión (08l2, R41, decisión 555) ───

/**
 * «Tratar como» del panel: la temporada elegida para una GMLam, en `sessionStorage` (`necesidades:temporadas:<perfil_id>`), como los ajustes:
 * sigue al recargar la pestaña, no pasa a otra sesión y nunca viaja al servidor. «Quitar ajustes» la borra.
 */
export function useCorreccionesTemporada(perfilId: string) {
  const clave = claveCorrecciones(perfilId);
  const texto = useSyncExternalStore(
    almacenSesion.suscribir,
    () => almacenSesion.leer(clave),
    () => ""
  );
  const correcciones = useMemo(() => leerCorrecciones(texto), [texto]);
  const fijar = useCallback(
    (gmlam: string, t: TemporadaNecesidades | null) => almacenSesion.escribir(clave, JSON.stringify(conCorreccion(leerCorrecciones(almacenSesion.leer(clave)), gmlam, t))),
    [clave]
  );
  const quitar = useCallback((gmlam?: string) => almacenSesion.escribir(clave, JSON.stringify(sinCorreccion(leerCorrecciones(almacenSesion.leer(clave)), gmlam))), [clave]);
  return { correcciones, fijar, quitar };
}

// ─── Ancho de pantalla: tabla en escritorio, tarjetas en el celular (§4.8) ───

const CONSULTA_ANCHA = "(min-width: 768px)";

function suscribirAncho(alCambiar: () => void): () => void {
  const m = window.matchMedia(CONSULTA_ANCHA);
  m.addEventListener("change", alCambiar);
  return () => m.removeEventListener("change", alCambiar);
}

/** ¿768 px o más? En el servidor (y hasta hidratar) cuenta como angosta: el celular es el caso base. */
export function usePantallaAncha(): boolean {
  return useSyncExternalStore(
    suscribirAncho,
    () => window.matchMedia(CONSULTA_ANCHA).matches,
    () => false
  );
}
