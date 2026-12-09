"use client";

import { useState } from "react";
import { useDuenoCatalogos } from "@/lib/catalogos/contexto";
import { useCatalogo, type OpcionesCatalogo } from "@/lib/catalogos/use-catalogo";
import type { ArbolRespuesta } from "./tipos-api";

/**
 * El árbol (`GET /api/arbol`, con o sin inactivos) desde la caché de catálogos de la pestaña (UX 6 §3.3.3): otra pantalla del mismo
 * perfil que ya lo leyó hace menos de 2 min no lo vuelve a pedir, y una escritura del árbol en la pestaña lo deja vencido.
 *
 * Forma de siempre (`arbol`, `cargando`, `error`, `setError`, `recargar`) más `actualizando` y `alDia`. `cargando` es «sin datos de
 * esta clave o `recargar()` en curso»: verdadero mientras la clave pedida no tiene datos (también al cambiar el interruptor de
 * inactivos) y mientras corre un `recargar()` de la pantalla; una relectura en segundo plano no lo pone (eso es `actualizando`).
 * Las pantallas dueñas (Árbol, Catálogos) pasan `revalidarAlMontar`.
 */
export function useArbol(
  incluirInactivos: boolean,
  opciones?: OpcionesCatalogo,
): {
  arbol: ArbolRespuesta | null;
  cargando: boolean;
  actualizando: boolean;
  alDia: boolean;
  error: string | null;
  setError: (m: string | null) => void;
  recargar: () => Promise<void>;
} {
  const c = useCatalogo(incluirInactivos ? "arbol_inactivos" : "arbol", opciones);
  const dueno = useDuenoCatalogos();
  const duenoClave = dueno === null ? null : `${dueno.perfilId}|${dueno.rol}`;
  // QA de UX 6 (H1): el último árbol recibido, como estado derivado (sin efecto). Al cambiar de clave sin datos (alternar «Mostrar
  // inactivos» la primera vez) se sigue viendo con «Actualizando…» y no se pierde el desplazamiento. Nunca sobrevive a un cambio de dueño.
  const [previo, setPrevio] = useState<{ dueno: string | null; arbol: ArbolRespuesta } | null>(null);
  if (c.datos !== null && (previo === null || previo.arbol !== c.datos || previo.dueno !== duenoClave)) {
    setPrevio({ dueno: duenoClave, arbol: c.datos });
  }
  const arbol = arbolAMostrar(c, previo, duenoClave);
  return { arbol, cargando: c.cargando, actualizando: c.actualizando, alDia: c.alDia && arbol === c.datos, error: c.error, setError: c.setError, recargar: c.recargar };
}

/**
 * Qué árbol se muestra (puro): el de la clave pedida si ya está; si no, mientras se lee (`cargando`), el último recibido **del mismo
 * dueño**; tras un error o sin lectura en curso, ninguno.
 */
export function arbolAMostrar(
  c: { datos: ArbolRespuesta | null; cargando: boolean },
  previo: { dueno: string | null; arbol: ArbolRespuesta } | null,
  duenoClave: string | null,
): ArbolRespuesta | null {
  if (c.datos !== null) return c.datos;
  if (c.cargando && previo !== null && previo.dueno === duenoClave) return previo.arbol;
  return null;
}

/** Nodos vigentes por id de género, mundo y línea; sirve para los `confirm` de desactivar en Catálogos. */
export function contarNodosVigentes(arbol: ArbolRespuesta | null) {
  const porGenero = new Map<string, number>();
  const porMundo = new Map<string, number>();
  const porLinea = new Map<string, number>();
  if (!arbol) return { porGenero, porMundo, porLinea };
  for (const g of arbol.generos) {
    for (const m of g.mundos) {
      for (const l of m.lineas) {
        if (!l.vigente) continue;
        porGenero.set(g.id, (porGenero.get(g.id) ?? 0) + 1);
        porMundo.set(m.id, (porMundo.get(m.id) ?? 0) + 1);
        porLinea.set(l.linea_id, (porLinea.get(l.linea_id) ?? 0) + 1);
      }
    }
  }
  return { porGenero, porMundo, porLinea };
}
