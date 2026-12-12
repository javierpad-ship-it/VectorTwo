import type { CandidataCobertura, EntradaCobertura, LaminaInsumo } from "@/lib/cobertura/insumos";
import { COBERTURA_POR_DEFECTO } from "@/lib/cobertura/parametros";
import type { AgrupacionMaestro } from "@/lib/cobertura/reparto";
import type { GmlLineaApi } from "@/lib/cobertura/tipos-api";
import { GENEROS, K, MUNDOS, Y } from "./cobertura.fixture";

/**
 * Escenario de QA del tamaño de `GET /api/cobertura` (ficha 16 §13 punto 30 y ficha 16c §3.3, A-9): `laminas` láminas de `gmlPorLamina` GML, con
 * cifras inventadas pero de la forma real (ids UUID, títulos y nombres de GML de largo normal, venta con decimales, llegadas en pocos meses, cuatro
 * agrupaciones por lámina con stock, llegadas y proyección por GML × agrupación). Determinista (generador lineal congruente): siempre la misma
 * respuesta. Sin datos de Lukers.
 */

/** Generador lineal congruente (determinista). */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const uuid = (prefijo: number, n: number) => `${String(prefijo).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const AGRUPACIONES_QA: AgrupacionMaestro[] = [
  { id: uuid(70, 1), nombre: "PRUEBA PREMIUM", orden: 10, activa: true },
  { id: uuid(70, 2), nombre: "PRUEBA RECONOCIDO", orden: 20, activa: true },
  { id: uuid(70, 3), nombre: "PRUEBA VALOR", orden: 30, activa: true },
  { id: uuid(70, 4), nombre: "PRUEBA MID VALUE", orden: 40, activa: true },
  { id: uuid(70, 5), nombre: "PRUEBA ULTRA LOW", orden: 50, activa: true },
];

/** Cuatro compradores inventados y sus combinaciones (cada género × mundo tiene uno). */
export const PERFILES_QA = [1, 2, 3, 4].map((i) => ({ id: uuid(60, i), nombre: `Comprador de prueba ${i}` }));

export function escenarioTamano(laminas: number, gmlPorLamina: number, agrupacionesPorLamina = 4): { entrada: EntradaCobertura; asignaciones: { genero_id: string; mundo_id: string; perfil_id: string; activo: boolean }[] } {
  const r = azar(laminas * 1000 + gmlPorLamina);
  const conGrupo = GENEROS.filter((g) => g.grupo !== null);
  const nodos: GmlLineaApi[] = [];
  const lams: LaminaInsumo[] = [];
  const stock = new Map<string, number>();
  const stockAg = new Map<string, Map<string, number>>();
  const candidatas: CandidataCobertura[] = [];
  const vendido = new Map<string, number>();
  const y = new Map<string, number[]>();
  const y1 = new Map<string, number[]>();
  const yAg = new Map<string, Map<string, number[]>>();
  const y1Ag = new Map<string, Map<string, number[]>>();
  const meses = ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08", "2027-09", "2027-10", "2027-11", "2027-12"];
  let gml = 0;
  for (let k = 0; k < laminas; k++) {
    const genero = conGrupo[k % conGrupo.length];
    const mundo = MUNDOS[k % MUNDOS.length];
    // Las agrupaciones de la lámina: `agrupacionesPorLamina` de las cinco, con pesos desparejos (la principal pesa más).
    const inicio = k % AGRUPACIONES_QA.length;
    const ags = Array.from({ length: agrupacionesPorLamina }, (_, i) => AGRUPACIONES_QA[(inicio + i) % AGRUPACIONES_QA.length].id);
    const pesos = ags.map((_, i) => (i === 0 ? 4 : 1) * (0.5 + r()));
    const ids: string[] = [];
    for (let j = 0; j < gmlPorLamina; j++) {
      const id = uuid(10, ++gml);
      ids.push(id);
      nodos.push({ id, genero_id: genero.id, mundo_id: mundo.id, linea_id: uuid(20, gml), nombre: `Línea de prueba ${gml}`, activo: true });
      const sAg = new Map<string, number>();
      const mY = new Map<string, number[]>();
      const mY1 = new Map<string, number[]>();
      ags.forEach((ag, i) => {
        // Stock: casi todas las agrupaciones con algo; alguna en 0 (parte con solo venta).
        const s = r() < 0.15 ? 0 : Math.round(pesos[i] * 300 * r());
        sAg.set(ag, s);
        mY.set(ag, Array.from({ length: 12 }, () => pesos[i] * 40 * (0.3 + r())));
        mY1.set(ag, Array.from({ length: 12 }, () => pesos[i] * 50 * (0.3 + r())));
        // Llegadas: pocas, en uno o dos meses.
        if (r() < 0.35) candidatas.push({ gml_id: id, periodo: meses[Math.floor(r() * meses.length)], vencida: false, pendiente: Math.round(100 + 900 * r()), estado_compra: r() < 0.3 ? "borrador" : "confirmada", agrupacion_marca_id: ag });
      });
      stockAg.set(id, sAg);
      stock.set(id, [...sAg.values()].reduce((a, b) => a + b, 0));
      yAg.set(id, mY);
      y1Ag.set(id, mY1);
      y.set(id, Array.from({ length: 12 }, (_, i) => [...mY.values()].reduce((a, m) => a + m[i], 0)));
      y1.set(id, Array.from({ length: 12 }, (_, i) => [...mY1.values()].reduce((a, m) => a + m[i], 0)));
      vendido.set(id, Math.round(2000 * r()));
    }
    const aprobada = r() < 0.4;
    const cierre = Math.round(3000 + 30000 * r());
    const siguiente = Math.round(5000 + 40000 * r());
    lams.push({
      id: uuid(30, k + 1),
      titulo: `Lámina de prueba ${k + 1}`,
      genero_id: genero.id,
      mundo_id: mundo.id,
      es_otras: false,
      vinculos: ids.map((g) => ({ gml_id: g, rol: "propio" as const })),
      estado: aprobada ? "aprobada" : "pendiente",
      aprobacion: aprobada ? { cierre, siguiente, siguiente_aperturas: 0 } : null,
      claudio: { cierre: cierre + 100, siguiente: siguiente + 100 },
      aperturas: [],
    });
  }
  const asignaciones = conGrupo.flatMap((g, i) => MUNDOS.map((m, j) => ({ genero_id: g.id, mundo_id: m.id, perfil_id: PERFILES_QA[(i + j) % PERFILES_QA.length].id, activo: true })));
  return {
    entrada: {
      kPrima: K,
      anio: { anio: Y, origen: "derivado" },
      parametros: COBERTURA_POR_DEFECTO,
      generos: GENEROS,
      mundos: MUNDOS,
      nodos,
      laminas: lams,
      vendidoPorGml: vendido,
      stock: { porGml: stock, candidatas, recepciones: [], sinReparto: { lineas: 0, unidades: 0 }, sinClave: { lineas: 0, unidades: 0, stock: 0 }, porGmlAgrupacion: stockAg },
      proyeccion: { mesesY: y, mesesSiguiente: y1, porAgrupacion: { mesesY: yAg, mesesSiguiente: y1Ag } },
      agrupacionesMaestro: AGRUPACIONES_QA,
      hayCorrida: true,
      corridaDesactualizada: false,
      vendidoDeSeguimiento: false,
      corrida: { id: uuid(40, 1), k_prima: K, vigente: true },
      proyeccionApi: { id: uuid(50, 1), nombre: "Proyección de prueba 2026–2027" },
      calculadoAt: "2026-12-12T15:00:00.000Z",
    },
    asignaciones,
  };
}
