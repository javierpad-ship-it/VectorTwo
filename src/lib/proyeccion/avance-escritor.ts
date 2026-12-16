import type { AvanceCalculo, EtapaCalculo } from "./tipos-api";
import { datosParaLogError, sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Escritor del avance del cálculo (0058, `proyecciones.calculo_avance`). Puro salvo por `escribir`, que recibe inyectado (en el servidor,
 * `escribirAvanceCalculo`, condicional al candado). Reglas:
 *
 * - **Nunca hace fallar el cálculo.** Un error de `escribir` (devuelto o lanzado) se registra con `console.error` y se sigue.
 * - **En orden.** Las escrituras se encadenan una detrás de otra (una sola en vuelo): no pueden llegar desordenadas a la base.
 * - **Con freno.** `avanzar` escribe a lo sumo una vez cada `intervaloMs` (por defecto 1 s); lo que cae dentro del intervalo se descarta (la
 *   siguiente escritura lleva el valor más nuevo). `etapa` escribe SIEMPRE (un cambio de etapa no se pierde). Un avance igual al último encolado no
 *   se repite.
 * - **`cerrar`** deja de escribir (lo encolado que aún no salió se descarta) y espera la escritura en vuelo: después de `cerrar` nada pisa el
 *   `null` con que se suelta el candado.
 */
export type EscritorAvance = {
  /** Cambio de etapa: se escribe siempre. Esperarlo garantiza que todo lo anterior ya salió. */
  etapa(etapa: EtapaCalculo, hecho?: number, total?: number): Promise<void>;
  /** Avance dentro de la etapa actual (sin esperar; con freno). `total` por defecto, el de la etapa. */
  avanzar(hecho: number, total?: number): void;
  /** Deja de escribir y espera lo que esté en vuelo. Idempotente. */
  cerrar(): Promise<void>;
};

export type OpcionesEscritorAvance = {
  /** Mínimo entre dos escrituras de `avanzar` (ms). */
  intervaloMs?: number;
  /** Reloj en ms (inyectable en pruebas). */
  reloj?: () => number;
};

export const INTERVALO_AVANCE_MS = 1000;

export function crearEscritorAvance(
  escribir: (a: AvanceCalculo) => PromiseLike<{ error: unknown }>,
  desde: string,
  o: OpcionesEscritorAvance = {}
): EscritorAvance {
  const intervalo = o.intervaloMs ?? INTERVALO_AVANCE_MS;
  const reloj = o.reloj ?? Date.now;
  let cola: Promise<void> = Promise.resolve();
  let actual: AvanceCalculo | null = null;
  let ultimaClave: string | null = null;
  let ultimaVez = Number.NEGATIVE_INFINITY;
  let cerrado = false;

  const encolar = (a: AvanceCalculo): Promise<void> => {
    if (cerrado) return cola;
    const clave = `${a.etapa}|${a.hecho}|${a.total}`;
    if (clave === ultimaClave) return cola;
    ultimaClave = clave;
    ultimaVez = reloj();
    cola = cola.then(async () => {
      if (cerrado) return;
      try {
        const r = await escribir(a);
        if (r.error) console.error("proyección: no se pudo guardar el avance del cálculo (se sigue calculando)", datosParaLogError(r.error));
      } catch (e) {
        console.error("proyección: no se pudo guardar el avance del cálculo (se sigue calculando)", e instanceof Error ? sanearMensajeDb(e.message) : e);
      }
    });
    return cola;
  };

  return {
    etapa(etapa, hecho = 0, total = 1) {
      actual = { etapa, hecho: Math.max(0, Math.min(hecho, total)), total: Math.max(0, total), desde };
      return encolar(actual);
    },
    avanzar(hecho, total) {
      if (actual === null || cerrado) return;
      const t = Math.max(0, total ?? actual.total);
      actual = { ...actual, hecho: Math.max(0, Math.min(hecho, t)), total: t };
      if (reloj() - ultimaVez < intervalo) return;
      void encolar(actual);
    },
    async cerrar() {
      cerrado = true;
      await cola;
    },
  };
}

/** Escritor que no escribe nada (cuando no hay candado del que colgar el avance). */
export const ESCRITOR_AVANCE_NULO: EscritorAvance = {
  etapa: async () => {},
  avanzar: () => {},
  cerrar: async () => {},
};
