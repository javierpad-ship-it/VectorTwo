"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Rol } from "@/lib/auth/roles";
import {
  alternarBloque,
  aperturaAlNavegar,
  bloqueDeRuta,
  claveMenu,
  estadoMenu,
  leerPlegado,
  navegacionDelMenu,
  type BloquePlegable,
  type EstadoMenu,
} from "@/lib/nav";

/**
 * Plegado del menú guardado en el navegador (UX 3, §5.3; decisión 417): `localStorage`, por perfil, sin servidor.
 *
 * - Todo acceso va en `try/catch`: si `localStorage` no existe, está bloqueado (modo privado), lleno o devuelve basura, el menú funciona con el
 *   defecto del rol y plegar sigue funcionando en memoria (lo escrito queda en `memoria` aunque `setItem` falle).
 * - Solo guarda qué bloques están abiertos; nada de negocio.
 */
export type AlmacenMenu = {
  suscribir: (alCambiar: () => void) => () => void;
  /** Texto guardado para la clave, o "" si no hay nada o el navegador no deja leer. Nunca lanza. */
  leer: (clave: string) => string;
  /** Guarda el estado y avisa a los suscriptores. Nunca lanza. */
  escribir: (clave: string, estado: EstadoMenu) => void;
};

export function crearAlmacenMenu(obtener: () => Storage | null | undefined): AlmacenMenu {
  const memoria = new Map<string, string>();
  const oyentes = new Set<() => void>();
  return {
    suscribir(alCambiar) {
      oyentes.add(alCambiar);
      return () => {
        oyentes.delete(alCambiar);
      };
    },
    leer(clave) {
      const enMemoria = memoria.get(clave);
      if (enMemoria !== undefined) return enMemoria;
      try {
        return obtener()?.getItem(clave) ?? "";
      } catch {
        return "";
      }
    },
    escribir(clave, estado) {
      const texto = JSON.stringify(estado);
      memoria.set(clave, texto);
      try {
        obtener()?.setItem(clave, texto);
      } catch {
        // Sin localStorage (bloqueado o lleno): queda en memoria hasta recargar.
      }
      for (const o of oyentes) o();
    },
  };
}

const almacen = crearAlmacenMenu(() => (typeof window === "undefined" ? undefined : window.localStorage));

/**
 * Qué bloques del menú están abiertos y cómo plegarlos (§5.3).
 *
 * - **Lectura tras montar.** `useSyncExternalStore` con `null` como foto del servidor: el primer pintado (y la hidratación) usa el defecto del rol,
 *   sin desajuste; justo después React vuelve a pintar con lo guardado. Es el parpadeo aceptado de §5.3, solo en cargas completas.
 * - **Nunca se escribe antes de leer** (invariante de §5.3, R-11): el efecto de abrir el bloque activo no hace nada mientras `leido` es falso, y
 *   cuando corre lo hace sobre lo guardado, no sobre el defecto.
 * - **Al navegar** (cambia `navegacionDelMenu`: el `pathname`, o la pestaña solo en curvas), si el bloque de la ruta activa está plegado se
 *   despliega y se guarda. Plegar a mano el bloque donde uno está se permite (`plegadoAMano`): queda plegado hasta la próxima navegación; cambiar
 *   de pestaña en la Mesa (Láminas) o en el Flujo (Conciliación) no lo reabre.
 */
export function useMenuPlegado(rol: Rol, perfilId: string, pathname: string, pestana: string | null, enDetalleGm: boolean) {
  const clave = claveMenu(perfilId);
  const bloqueActivo = bloqueDeRuta(rol, pathname, pestana, enDetalleGm);
  const navegacion = navegacionDelMenu(pathname, pestana, enDetalleGm);
  const crudo = useSyncExternalStore(
    almacen.suscribir,
    () => almacen.leer(clave),
    () => null
  );
  const leido = crudo !== null;
  const guardado = useMemo(() => leerPlegado(crudo), [crudo]);
  // ¿La persona plegó a mano el bloque activo en esta navegación? Entonces no se fuerza abierto. Se olvida al navegar (estado derivado de la
  // navegación anterior, el patrón de React para «ajustar estado cuando cambia una prop», sin efecto).
  const [plegadoAMano, setPlegadoAMano] = useState(false);
  const [navegacionPrevia, setNavegacionPrevia] = useState(navegacion);
  if (navegacionPrevia !== navegacion) {
    setNavegacionPrevia(navegacion);
    setPlegadoAMano(false);
  }
  const abiertos = estadoMenu(rol, guardado, plegadoAMano ? null : bloqueActivo);

  useEffect(() => {
    if (!leido || plegadoAMano) return;
    const nuevo = aperturaAlNavegar(rol, guardado, bloqueActivo);
    if (nuevo) almacen.escribir(clave, nuevo);
  }, [leido, plegadoAMano, rol, guardado, bloqueActivo, clave]);

  function alternar(bloque: BloquePlegable) {
    // Antes de leer no hay nada que guardar (no se pisa lo guardado); en la práctica el botón no responde hasta hidratar.
    if (!leido) return;
    const nuevo = alternarBloque(abiertos, bloque);
    if (bloque === bloqueActivo) setPlegadoAMano(!nuevo[bloque]);
    almacen.escribir(clave, nuevo);
  }

  return { abiertos, alternar };
}
