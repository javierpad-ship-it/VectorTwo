import { api, suscribirEscrituras } from "@/lib/api-client";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { catalogosInvalidadosPor, crearCacheCatalogos, type CacheCatalogos } from "./cache-catalogos";
import { vigilarSesion, type AuthSesion } from "./sesion";

/**
 * La instancia de la caché de catálogos de la app (ficha UX 6, §3.3.1). Sin React. Es el único módulo que une la caché con
 * `api-client.ts`, y lo hace en una sola dirección (`catalogos` → `api-client`): la caché recibe `leer` inyectado y `api-client.ts` no
 * importa nada de `src/lib/catalogos/`.
 *
 * - Al evaluarse se suscribe a las escrituras correctas de la pestaña: cada una deja vencidos los catálogos que toca
 *   (`catalogosInvalidadosPor`).
 * - La vigilancia de la sesión (`onAuthStateChange`: salir o entrar con otra cuenta vacía la caché) se engancha con la primera lectura
 *   en el navegador, así una pantalla que nunca usa la caché no crea el cliente de Supabase Auth por esto.
 */

export type DependenciasCatalogosApp = {
  leer: (url: string) => Promise<unknown>;
  ahora: () => number;
  enNavegador: boolean;
  suscribirEscrituras: (oyente: (metodo: string, url: string) => void) => () => void;
  /** El cliente de autenticación; solo se pide en el navegador y una vez. */
  auth: () => AuthSesion;
};

export type CatalogosApp = {
  cache: CacheCatalogos;
  vaciar: () => void;
  /** Suelta las suscripciones (escrituras y sesión). Solo lo usan las pruebas. */
  detener: () => void;
};

export function crearCatalogosApp(deps: DependenciasCatalogosApp): CatalogosApp {
  let soltarSesion: (() => void) | null = null;
  const asegurarVigilancia = () => {
    if (!deps.enNavegador || soltarSesion !== null) return;
    soltarSesion = vigilarSesion(deps.auth(), () => cache.dueno()?.perfilId ?? null, () => cache.vaciar());
  };

  const cache = crearCacheCatalogos({
    leer: (url) => {
      asegurarVigilancia();
      return deps.leer(url);
    },
    ahora: deps.ahora,
    enNavegador: deps.enNavegador,
  });

  const soltarEscrituras = deps.suscribirEscrituras((metodo, url) => cache.invalidar(catalogosInvalidadosPor(metodo, url)));

  return {
    cache,
    vaciar: () => cache.vaciar(),
    detener: () => {
      soltarEscrituras();
      soltarSesion?.();
      soltarSesion = null;
    },
  };
}

const app = crearCatalogosApp({
  leer: (url) => api.get<unknown>(url),
  ahora: () => Date.now(),
  enNavegador: typeof window !== "undefined",
  suscribirEscrituras,
  auth: () => supabaseBrowser().auth,
});

/** La caché de catálogos de esta pestaña. */
export const cacheCatalogos: CacheCatalogos = app.cache;

/**
 * Olvida todos los catálogos guardados y descarta las lecturas en vuelo. La llaman `BotonSalir` (antes de `signOut`) y el
 * «Reintentar» de las pantallas de error (`error.tsx` y `global-error.tsx`), antes de `retry()`.
 */
export function vaciarCatalogos(): void {
  app.vaciar();
}
