import type { CombinacionRef } from "./tipos-api";

/**
 * Caché en memoria de «mis combinaciones» (UX 3 §3.4.1, decisión 409), sin React para poder probarla sola. La usa
 * `useMisCombinaciones`.
 *
 * - **Indexada por perfil.** Guarda un solo hueco con el `perfil.id` al que pertenece. Pedir otro perfil (cerrar sesión y entrar con
 *   otra en la misma pestaña, que no recarga) descarta lo guardado y vuelve a leer; `instantanea` de un perfil distinto del guardado da
 *   siempre `undefined`, así que nunca se entrega lo de otro usuario. Una lectura en vuelo de un perfil anterior que responde tarde no
 *   escribe en el hueco del nuevo.
 * - **Fallo = sin combinaciones.** Si la lectura falla, la instantánea es `[]` (la pantalla abre en «Todas»: es un filtro, y la vista
 *   amplia no expone nada que el rol no vea ya). El fallo no queda fijo: la siguiente pantalla que monte vuelve a intentarlo.
 * - Al recargar la pestaña el módulo se vuelve a evaluar y la caché se renueva.
 */

/** Lee las combinaciones de quien tiene la sesión (en la app, `GET /api/responsables/mias`). */
export type LectorMisCombinaciones = () => Promise<CombinacionRef[]>;

export type CacheMisCombinaciones = {
  /** Lo guardado para `perfilId`: la lista (estable por referencia) o `undefined` si aún no hay respuesta o el hueco es de otro perfil. */
  instantanea(perfilId: string): readonly CombinacionRef[] | undefined;
  /** Pide la lectura para `perfilId` si hace falta (nueva, de otro perfil o tras un fallo); reutiliza la que ya está en vuelo. */
  obtener(perfilId: string): Promise<readonly CombinacionRef[]>;
  /** Olvida lo guardado (p. ej. tras cambiar responsables): la próxima pantalla vuelve a leer. */
  descartar(): void;
  /** Avisa de cada cambio de la instantánea (forma de `useSyncExternalStore`). */
  suscribir(aviso: () => void): () => void;
};

/** Constante para que la instantánea de un fallo sea la misma referencia en cada lectura. */
const SIN_COMBINACIONES: readonly CombinacionRef[] = Object.freeze([]);

type Hueco =
  | { perfilId: string; estado: "cargando"; promesa: Promise<readonly CombinacionRef[]> }
  | { perfilId: string; estado: "listo"; valor: readonly CombinacionRef[] }
  | { perfilId: string; estado: "fallido" };

const esCombinacion = (x: unknown): x is CombinacionRef =>
  typeof x === "object" && x !== null && typeof (x as CombinacionRef).genero_id === "string" && typeof (x as CombinacionRef).mundo_id === "string";

export function crearCacheMisCombinaciones(leer: LectorMisCombinaciones): CacheMisCombinaciones {
  let hueco: Hueco | null = null;
  /** Sube con cada lectura nueva y con cada `descartar`: una respuesta de una generación vieja no toca el hueco. */
  let generacion = 0;
  const avisos = new Set<() => void>();
  const avisar = () => {
    for (const a of [...avisos]) a();
  };

  return {
    instantanea(perfilId) {
      if (!hueco || hueco.perfilId !== perfilId) return undefined;
      if (hueco.estado === "listo") return hueco.valor;
      if (hueco.estado === "fallido") return SIN_COMBINACIONES;
      return undefined;
    },

    obtener(perfilId) {
      if (hueco && hueco.perfilId === perfilId) {
        if (hueco.estado === "listo") return Promise.resolve(hueco.valor);
        if (hueco.estado === "cargando") return hueco.promesa;
      }
      const mia = ++generacion;
      const promesa: Promise<readonly CombinacionRef[]> = Promise.resolve()
        .then(leer)
        .then((datos) => {
          if (!Array.isArray(datos) || !datos.every(esCombinacion)) throw new Error("Respuesta inesperada de mis combinaciones");
          const valor: readonly CombinacionRef[] = Object.freeze(datos.map((c) => ({ genero_id: c.genero_id, mundo_id: c.mundo_id })));
          if (generacion === mia) {
            hueco = { perfilId, estado: "listo", valor };
            avisar();
          }
          return valor;
        })
        .catch(() => {
          if (generacion === mia) {
            hueco = { perfilId, estado: "fallido" };
            avisar();
          }
          return SIN_COMBINACIONES;
        });
      hueco = { perfilId, estado: "cargando", promesa };
      avisar();
      return promesa;
    },

    descartar() {
      generacion++;
      if (hueco === null) return;
      hueco = null;
      avisar();
    },

    suscribir(aviso) {
      avisos.add(aviso);
      return () => {
        avisos.delete(aviso);
      };
    },
  };
}
