/**
 * Almacén de texto en `localStorage` para preferencias de presentación del navegador (UX 7, §3.3.2; extraído de `crearAlmacenMenu`, decisión 417).
 *
 * - Todo acceso va en `try/catch`: si `localStorage` no existe, está bloqueado (modo privado), lleno o lanza al pedirlo, nada lanza; leer da `""`
 *   y lo escrito queda en `memoria` hasta recargar, así que la preferencia sigue funcionando en la sesión.
 * - Avisa a los suscriptores en cada escritura: es la fuente de `useSyncExternalStore` del menú y de `IntroPantalla`.
 * - Solo guarda texto de presentación (qué bloques del menú o qué explicaciones están abiertos); nada de negocio, nada llega al servidor.
 */
export type AlmacenLocal = {
  suscribir: (alCambiar: () => void) => () => void;
  /** Texto guardado para la clave, o "" si no hay nada o el navegador no deja leer. Nunca lanza. */
  leer: (clave: string) => string;
  /** Guarda el texto y avisa a los suscriptores. Nunca lanza. */
  escribir: (clave: string, texto: string) => void;
};

export function crearAlmacenLocal(obtener: () => Storage | null | undefined): AlmacenLocal {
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
    escribir(clave, texto) {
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

/** El `localStorage` del navegador, o nada en el servidor. Para pasar a `crearAlmacenLocal`. */
export function localStorageDelNavegador(): Storage | undefined {
  return typeof window === "undefined" ? undefined : window.localStorage;
}
