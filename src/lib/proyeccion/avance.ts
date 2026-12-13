import type { AvanceCalculo, EtapaCalculo } from "./tipos-api";

/**
 * Avance del cálculo de una proyección (0058, `proyecciones.calculo_avance`): reglas puras que comparten el servidor (al leer la columna) y la
 * pantalla (la barra de «Recalcular»). Sin imports de `@supabase/*`, de React ni de Next.
 */

export const ETAPAS_CALCULO: readonly EtapaCalculo[] = ["preparando", "venta", "calculo", "guardado"];

/**
 * Tramo de la barra (en %) que ocupa cada etapa: preparar 0–5, leer la venta 5–65, calcular 65–70 y guardar 70–100. Son contiguos y crecientes, así
 * que el porcentaje nunca retrocede al pasar de una etapa a la siguiente.
 */
export const TRAMOS_AVANCE: Readonly<Record<EtapaCalculo, readonly [number, number]>> = {
  preparando: [0, 5],
  venta: [5, 65],
  calculo: [65, 70],
  guardado: [70, 100],
};

const esNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Lo hecho dentro de la etapa como fracción de 0 a 1 (sin total, o con valores raros, 0). */
function fraccion(a: Pick<AvanceCalculo, "hecho" | "total">): number {
  if (!esNumero(a.hecho) || !esNumero(a.total) || a.total <= 0) return 0;
  return Math.min(1, Math.max(0, a.hecho / a.total));
}

/** Porcentaje total del cálculo, de 0 a 100 (sin redondear: la pantalla decide cómo mostrarlo). Una etapa desconocida cuenta como 0. */
export function porcentajeAvance(a: AvanceCalculo): number {
  const tramo = TRAMOS_AVANCE[a.etapa];
  if (!tramo) return 0;
  const [desde, hasta] = tramo;
  return desde + (hasta - desde) * fraccion(a);
}

/** «Hecho de total» acotado y en enteros (lo que se lee en pantalla). */
function conteo(a: Pick<AvanceCalculo, "hecho" | "total">): string | null {
  if (!esNumero(a.hecho) || !esNumero(a.total) || a.total <= 0) return null;
  const total = Math.round(a.total);
  const hecho = Math.min(total, Math.max(0, Math.round(a.hecho)));
  return `${hecho} de ${total}`;
}

/** El texto de la etapa: «Preparando», «Leyendo la venta: 7 de 20», «Calculando», «Guardando: 3 de 12». */
export function textoAvance(a: AvanceCalculo): string {
  switch (a.etapa) {
    case "preparando":
      return "Preparando";
    case "venta": {
      const c = conteo(a);
      return c ? `Leyendo la venta: ${c}` : "Leyendo la venta";
    }
    case "calculo":
      return "Calculando";
    case "guardado": {
      const c = conteo(a);
      return c ? `Guardando: ${c}` : "Guardando";
    }
    default:
      return "Calculando";
  }
}

/**
 * Lee `calculo_avance` (jsonb) con desconfianza: lo que no tenga exactamente la forma esperada (etapa conocida, `hecho` y `total` números finitos
 * no negativos, `desde` fecha ISO válida) es `null`. `hecho` se acota a `total`.
 */
export function avanceDe(json: unknown): AvanceCalculo | null {
  if (json === null || typeof json !== "object" || Array.isArray(json)) return null;
  const x = json as Record<string, unknown>;
  const etapa = x.etapa;
  if (typeof etapa !== "string" || !(ETAPAS_CALCULO as readonly string[]).includes(etapa)) return null;
  if (!esNumero(x.hecho) || !esNumero(x.total) || x.hecho < 0 || x.total < 0) return null;
  if (typeof x.desde !== "string" || Number.isNaN(Date.parse(x.desde))) return null;
  return { etapa: etapa as EtapaCalculo, hecho: Math.min(x.hecho, x.total), total: x.total, desde: x.desde };
}
