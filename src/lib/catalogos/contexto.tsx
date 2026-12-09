"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Rol } from "@/lib/auth/roles";
import type { Dueno } from "./cache-catalogos";

/**
 * A quién pertenecen los catálogos que lee esta pestaña (ficha UX 6, §3.3.2). `AppShell` pone el proveedor con el perfil y el rol que
 * pinta el layout del servidor; el dueño viaja en cada `obtener` de la caché (sin `fijarDueno`). Fuera del proveedor (pruebas, `/login`),
 * `useCatalogo` lee de la red y no guarda nada.
 *
 * La vigilancia de la sesión (`onAuthStateChange`: salir o entrar con otra cuenta vacía la caché) la engancha la instancia de la caché
 * con la primera lectura en el navegador (`instancia.ts`); el proveedor no se suscribe por su cuenta para no duplicarla.
 */
const ContextoCatalogos = createContext<Dueno | null>(null);

export function ProveedorCatalogos({ perfil, children }: { perfil: { id: string; rol: Rol }; children: ReactNode }) {
  const dueno = useMemo<Dueno>(() => ({ perfilId: perfil.id, rol: perfil.rol }), [perfil.id, perfil.rol]);
  return <ContextoCatalogos.Provider value={dueno}>{children}</ContextoCatalogos.Provider>;
}

/** El dueño de los catálogos (perfil y rol), o `null` fuera del proveedor. */
export function useDuenoCatalogos(): Dueno | null {
  return useContext(ContextoCatalogos);
}
