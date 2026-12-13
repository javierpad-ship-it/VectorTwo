import { armarCobertura } from "@/lib/cobertura/insumos";
import type { CoberturaApi, LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import { entrada } from "./cobertura.fixture";

/**
 * Respuesta de `GET /api/cobertura` para las pruebas de la pantalla (T2), armada con la MISMA función del servidor sobre las láminas sintéticas A a F
 * de la ficha 16 §6.1 (`cobertura.fixture.ts`; cifras inventadas, sin datos reales). Dos ajustes de pantalla:
 *
 * - el `linea_id` de cada GML pasa a ser un UUID (el contrato de URL del Flujo, `consultaFlujo`, solo escribe ids del árbol);
 * - la línea A (Polos) suma 500 u de compras sin OC en ene-27, para probar el interruptor y el detalle de «Llega».
 *
 * Láminas: a Polos, d Shorts, b Casacas (Hombre · URBANO); e Faldas, c Blusas (Mujer · FEMENINO); f «Niñas urbano» (Infantil · NIÑAS · URBANO).
 */
export const POSIBLES_A = 500;

const comoUuid = (id: string): string => id.replace(/^l-/, "").replace("-8000-", "-9000-");

export function apiPantalla(o: { mias?: string[]; mis_gm?: boolean; extra?: Partial<CoberturaApi>; linea?: (l: LineaCoberturaApi) => LineaCoberturaApi } = {}): CoberturaApi {
  const { api } = armarCobertura(entrada());
  const mias = new Set(o.mias ?? []);
  const lineas = api.lineas.map((l) => {
    const posibles = l.lamina_id === "a" ? l.llegadas.posibles.map((x, i) => (i === 1 ? x + POSIBLES_A : x)) : l.llegadas.posibles;
    const base: LineaCoberturaApi = {
      ...l,
      mia: mias.has(l.lamina_id),
      gml: l.gml.map((g) => ({ ...g, linea_id: comoUuid(g.linea_id) })),
      llegadas: { firmes: l.llegadas.firmes, posibles },
    };
    return o.linea ? o.linea(base) : base;
  });
  return { ...api, lineas, mis_gm: o.mis_gm ?? mias.size > 0, ...o.extra };
}

/** La misma respuesta sin las cifras del plan (lo que daría `recortarParaRol` si Javier contesta «no» a la pregunta 3). */
export function sinCifrasPlan(api: CoberturaApi): CoberturaApi {
  const { infantil, ...resto } = api;
  void infantil;
  return {
    ...resto,
    lineas: api.lineas.map((l) => {
      const { aprobada, estado, fuente, cierre, vendido, total_siguiente, aperturas, ...queda } = l;
      void [aprobada, estado, fuente, cierre, vendido, total_siguiente, aperturas];
      return queda;
    }),
  };
}

export const linea = (api: CoberturaApi, id: string): LineaCoberturaApi => {
  const l = api.lineas.find((x) => x.lamina_id === id);
  if (!l) throw new Error(`no está la línea ${id}`);
  return l;
};

/**
 * UX 9 (§6.1): bordes de banda en `meses[0]` (dic-26). El fixture trae ∞ (B, Casacas) y «—» (C, Blusas); se suman copias de A (Polos) con otro
 * stock de partida. A cierra dic-26 con `stock_ini − 100` y su venta promedio de los tres meses siguientes es 500, así que el IMI de dic-26 es
 * `(stock_ini − 100) ÷ 500`: 1 095 → 1.99, 1 100 → 2, 4 100 → 8, 4 105 → 8.01. Mismo GML y mismo mundo que A; cifras inventadas. Una copia es
 * `mia` solo si su `lamina_id` va en `mias`.
 */
export const BORDES_IMI = [
  { lamina_id: "borde-199", titulo: "Borde 1.99", stock_ini: 1095, imi: 1.99 },
  { lamina_id: "borde-200", titulo: "Borde 2", stock_ini: 1100, imi: 2 },
  { lamina_id: "borde-800", titulo: "Borde 8", stock_ini: 4100, imi: 8 },
  { lamina_id: "borde-801", titulo: "Borde 8.01", stock_ini: 4105, imi: 8.01 },
] as const;

export function apiBordes(o: Parameters<typeof apiPantalla>[0] = {}): CoberturaApi {
  const api = apiPantalla(o);
  const a = linea(api, "a");
  const mias = new Set(o.mias ?? []);
  const bordes = BORDES_IMI.map((b) => ({ ...a, lamina_id: b.lamina_id, titulo: b.titulo, stock_ini: b.stock_ini, mia: mias.has(b.lamina_id) }));
  return { ...api, lineas: [...api.lineas, ...bordes] };
}
