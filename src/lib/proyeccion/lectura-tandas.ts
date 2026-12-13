import type { PostgrestError } from "@supabase/supabase-js";
import { conReintentoLecturaLenta, PAUSA_REINTENTO_MS } from "@/lib/api/plazos";

/**
 * Lectura de la venta del cálculo por tandas de nodos (cálculo de M7 y evaluación de la IA). Pura salvo por `leer`, que recibe inyectado.
 *
 * - A lo sumo `paralelo` tandas a la vez (pool de trabajadores, no rondas: la siguiente tanda arranca en cuanto termina una).
 * - Cada tanda que falla por tiempo (`lectura_lenta`) se repite UNA vez (`conReintentoLecturaLenta`); es una lectura pura, así que repetirla no
 *   tiene efectos. Otro error, datos inválidos o un segundo corte la dan por fallida.
 * - Al primer fallo definitivo ya no se empieza ninguna tanda nueva (las que estaban en curso terminan y se descartan): con la base lenta el
 *   cálculo falla en lo que tardan dos lecturas, no en lo que tardarían todas con su reintento.
 * - Con éxito, `data[i]` es la lectura de `tandas[i]` (el orden de entrada, sea cual sea el orden en que terminaron), incluidas las que se
 *   reintentaron: quien llama compara las `cargas` de TODAS (I7, `cargasIguales`) sobre este arreglo.
 * - `alAvanzar(hechas, total)` (0058, la barra de «Recalcular»): se avisa al terminar cada tanda (con su reintento), con cuántas van terminadas. Es
 *   solo informativo: se llama sin esperar y, si lanza, se ignora (nunca cambia el resultado de la lectura).
 */
export type FalloTandas = { tipo: "db"; error: PostgrestError } | { tipo: "invalida" };

export type LecturaTandas<T> = { data: T[]; fallo: null } | { data: null; fallo: FalloTandas };

export async function leerPorTandas<A, T>(
  tandas: readonly A[],
  paralelo: number,
  leer: (tanda: A) => Promise<{ data: T | null; error: PostgrestError | null }>,
  opciones: { pausaMs?: number; esperar?: (ms: number) => Promise<void>; alAvanzar?: (hechas: number, total: number) => void } = {}
): Promise<LecturaTandas<T>> {
  const salida: ({ data: T | null; error: PostgrestError | null } | undefined)[] = new Array(tandas.length);
  let siguiente = 0;
  let detener = false;
  let hechas = 0;
  const trabajadores = Array.from({ length: Math.min(Math.max(1, paralelo), tandas.length) }, async () => {
    while (!detener) {
      const i = siguiente++;
      if (i >= tandas.length) return;
      const r = await conReintentoLecturaLenta(() => leer(tandas[i]), { pausaMs: opciones.pausaMs ?? PAUSA_REINTENTO_MS, esperar: opciones.esperar });
      salida[i] = r;
      if (r.error || r.data === null) detener = true;
      hechas += 1;
      try {
        opciones.alAvanzar?.(hechas, tandas.length);
      } catch {
        // El aviso de avance nunca hace fallar la lectura.
      }
    }
  });
  await Promise.all(trabajadores);
  // El fallo que se informa es el de la primera tanda (por orden de entrada) que falló entre las que llegaron a leerse.
  for (const r of salida) {
    if (!r) continue;
    if (r.error) return { data: null, fallo: { tipo: "db", error: r.error } };
    if (r.data === null) return { data: null, fallo: { tipo: "invalida" } };
  }
  return { data: salida.map((r) => (r as { data: T }).data), fallo: null };
}
