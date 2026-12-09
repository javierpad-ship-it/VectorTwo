"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";
import { puedeSerResponsableGm, type Rol } from "@/lib/auth/roles";
import { crearCacheMisCombinaciones } from "./mis-combinaciones";
import type { CombinacionRef, MisCombinacionesApi } from "./tipos-api";

/**
 * La única caché del módulo: vive mientras la pestaña no recarga y se indexa por `perfil.id` (ver `crearCacheMisCombinaciones`). Se
 * exporta solo para las pruebas (R-15: dos perfiles seguidos en la misma pestaña); las pantallas usan el hook.
 */
export const cacheMisCombinaciones = crearCacheMisCombinaciones(async () => (await api.get<MisCombinacionesApi>("/api/responsables/mias")).combinaciones);

/** Olvida las combinaciones guardadas: tras cambiar responsables, la próxima pantalla las vuelve a leer. */
export function descartarMisCombinaciones(): void {
  cacheMisCombinaciones.descartar();
}

export type MisCombinaciones = {
  /** Las combinaciones género × mundo activas del perfil (`[]` mientras carga, si la lectura falló o si el rol no puede tener GM). */
  combinaciones: readonly CombinacionRef[];
  /** Verdadero solo mientras se espera la primera respuesta para este perfil. Admin y planner nunca esperan. */
  cargando: boolean;
};

const NINGUNA: readonly CombinacionRef[] = Object.freeze([]);
const sinInstantanea = () => undefined;

/**
 * «Mis combinaciones» de quien tiene la sesión (UX 3 §3.4.1, decisión 409), para que Flujo y Registro de compras decidan si abren en
 * «Mis…» antes de pedir su lectura (`alcanceInicial`, `necesitaCombinaciones`). Huecos sigue con el `mis_combinaciones` de su respuesta.
 *
 * - Un rol que no puede tener GM (admin, planner) no pide nada: `{ combinaciones: [], cargando: false }`.
 * - La respuesta se guarda en memoria del módulo indexada por `perfil.id`: otra pantalla del mismo perfil no vuelve a pedirla, y un
 *   cambio de sesión en la misma pestaña descarta lo del perfil anterior y lee lo del nuevo.
 * - Si la lectura falla, se comporta como «sin combinaciones» (abre en «Todas»); la próxima pantalla que monte lo reintenta.
 * - En el servidor (y en la hidratación) cuenta como «cargando» para el rol con GM: no hay desajuste entre el HTML y el primer pintado.
 */
export function useMisCombinaciones(perfil: { id: string; rol: Rol } | null): MisCombinaciones {
  const perfilId = perfil && puedeSerResponsableGm(perfil.rol) ? perfil.id : null;

  const instantanea = useCallback(() => (perfilId === null ? undefined : cacheMisCombinaciones.instantanea(perfilId)), [perfilId]);
  const guardado = useSyncExternalStore(cacheMisCombinaciones.suscribir, instantanea, sinInstantanea);

  // Al montar y al cambiar de perfil: `obtener` no pide nada si ya está guardado, reutiliza la lectura en vuelo y reintenta tras un fallo
  // de otra pantalla (en esta, el fallo queda como `[]` y no se insiste).
  useEffect(() => {
    if (perfilId === null) return;
    void cacheMisCombinaciones.obtener(perfilId);
  }, [perfilId]);
  // Con la pantalla montada, si lo guardado se descarta (`descartarMisCombinaciones`), se vuelve a leer.
  const falta = guardado === undefined;
  useEffect(() => {
    if (perfilId === null || !falta) return;
    void cacheMisCombinaciones.obtener(perfilId);
  }, [perfilId, falta]);

  if (perfilId === null) return { combinaciones: NINGUNA, cargando: false };
  return { combinaciones: guardado ?? NINGUNA, cargando: guardado === undefined };
}
