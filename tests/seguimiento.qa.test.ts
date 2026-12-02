import { describe, expect, it } from "vitest";
import { proponerCierre } from "@/lib/proyeccion/cierre";
import { repartirResto } from "@/lib/proyeccion/reparto";
import { mesesCompletos, proponerFilaTienda, rampaMensual } from "@/lib/proyeccion/tiendas-nuevas";
import { agregarNodos } from "@/lib/seguimiento/arbol";
import { armarFilas } from "@/lib/seguimiento/filas";
import { ventanaSeguimiento } from "@/lib/seguimiento/reglas";
import { conRitmo, rampaDeFila, ritmoFila } from "@/lib/seguimiento/ritmo";
import type { BloquesAnioApi } from "@/lib/proyeccion/tipos-api";
import type { ReferenciaPlan } from "@/lib/seguimiento/tipos-api";
import { ALFA, APERTURA_B2, BETA, CATALOGO, CURVA, fila, K, PHI_INVIERNO, POLOS, publicadosHasta, RAMPA_B2, REF, SERIE_B1, SERIE_B2, TB, UNOS, Y } from "./seguimiento.fixture";

/**
 * Ficha 07i · pruebas que añade QA (T4). Sintético.
 *
 * SG18 con rampa: el barrido de `seguimiento.ritmo.test.ts` solo arma filas base (`proponerCierre`, rampa plana). Aquí se arman filas de TIENDA con
 * `proponerFilaTienda` + `repartirResto` (pesos `curva × φ × r`, como `calcularProyeccion`) con aperturas, rampas y φ al azar, y se comprueba la
 * tolerancia de SG18. Además, que `armarFilas` toma la rampa de `proyeccion_tiendas` de la REFERENCIA (no la plana) para una fila de tienda, y que SG18
 * se sostiene en el nodo GML que suma una fila base y una de tienda (SG-B, §6.2).
 */

const tolerancia = (mesesIdx: readonly number[]) => 0.5 + Math.min(mesesIdx.length, 12 - Math.max(...mesesIdx));
const sumaMeses = (meses: readonly number[], idx: readonly number[]) => idx.reduce((s, m) => s + meses[m - 1], 0);
const dos = (n: number) => String(n).padStart(2, "0");

describe("SG18 · filas de tienda con rampa (barrido)", () => {
  it("con cualquier apertura (de Y−1 o de Y con 3 o más meses completos), rampa y φ, |plan − ritmo| queda dentro de la tolerancia", () => {
    let semilla = 11;
    const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    let probadas = 0;
    for (let i = 0; i < 400; i++) {
      const k = 4 + Math.floor(azar() * 7); // 4..10
      const anioApertura = azar() < 0.5 ? Y - 1 : Y;
      const mesApertura = 1 + Math.floor(azar() * (anioApertura === Y ? Math.max(1, k - 3) : 12));
      const dia = azar() < 0.4 ? 1 : 2 + Math.floor(azar() * 26);
      const apertura = `${anioApertura}-${dos(mesApertura)}-${dos(dia)}`;
      const rampaBase = Array.from({ length: 1 + Math.floor(azar() * 6) }, () => 0.8 + azar() * 1.7);
      const r = rampaMensual(apertura, rampaBase, Y);
      const nCompletos = mesesCompletos(apertura, Y, k);
      const phi = UNOS.map(() => 0.6 + azar() * 0.8);
      const real = UNOS.map((_, m) => (m < k && r[m] > 0 ? Math.round((20 + azar() * 200) * r[m]) : 0));
      const subbloque = anioApertura === Y ? "aperturas" : "nuevas_anterior";
      const p = proponerFilaTienda({ esAnioEnCurso: true, k, subbloque, nCompletos, real, curva: CURVA, rampa: r, phi, maduras: 100, maduroPrevio: null, crecimiento: 0 });
      if (p.metodo !== "avance_propio" || p.propuesto === null) continue;
      const meses = repartirResto(p.propuesto, real, k, CURVA, phi, r).meses;
      if (meses === null) continue;
      const tieneRitmo = conRitmo({ tienda_id: TB, bloque: "nuevas", curva: CURVA, k, umbralAvance: 0.3, fechaUsada: apertura, rampa: rampaDeFila({ tienda_id: TB }, { fecha_usada: apertura, rampa: rampaBase }, Y), anio: Y });
      expect(tieneRitmo, `apertura ${apertura}, k=${k}`).toBe(true);
      const mesesIdx = Array.from({ length: 1 + Math.floor(azar() * (12 - k)) }, (_, j) => k + 1 + j);
      const x = ritmoFila({ meses, k, curva: CURVA, rampa: rampaDeFila({ tienda_id: TB }, { fecha_usada: apertura, rampa: rampaBase }, Y), phi, mesesIdx });
      expect(Math.abs(sumaMeses(meses, mesesIdx) - x.ritmo), `apertura ${apertura}, rampa ${rampaBase.map((v) => v.toFixed(2)).join("·")}, k=${k}, W=${mesesIdx.join(",")}`).toBeLessThanOrEqual(tolerancia(mesesIdx) + 1e-9);
      probadas += 1;
    }
    expect(probadas).toBeGreaterThan(100);
  });
});

describe("SG18 de punta a punta en `armarFilas` (SG-B, §6.2)", () => {
  // B1 (fila base de invierno) y B2 (tienda T-B con apertura en febrero y rampa 2 · 1,5 · 1,2) en el mismo GML, armadas con las funciones de M7.
  const cierre = proponerCierre({ serie: SERIE_B1, k: K, curva: CURVA, factoresMes: PHI_INVIERNO, umbralAvance: 0.3, planAnterior: null });
  const r = rampaMensual(APERTURA_B2, RAMPA_B2, Y);
  const pB2 = proponerFilaTienda({ esAnioEnCurso: true, k: K, subbloque: "aperturas", nCompletos: mesesCompletos(APERTURA_B2, Y, K), real: SERIE_B2, curva: CURVA, rampa: r, phi: UNOS, maduras: 100, maduroPrevio: null, crecimiento: 0 });
  const mesesB2 = repartirResto(pB2.propuesto as number, SERIE_B2, K, CURVA, UNOS, r).meses as number[];
  const b1 = fila({ n: 21, gml: POLOS, am: ALFA, meses: cierre.meses as number[], propuesto: cierre.propuesto as number, phi: PHI_INVIERNO });
  const b2 = fila({ n: 22, gml: POLOS, am: BETA, tienda: TB, meses: mesesB2, propuesto: pB2.propuesto as number, subbloque: "aperturas" });
  const bloques: BloquesAnioApi = { mismas: [], nuevas: [{ tienda_id: TB, codigo: "T-B", nombre: "Tienda B", fecha_apertura: APERTURA_B2, fecha_cierre: null, motivo: "sintético", clave: "T-B", subbloque: "aperturas" }], cierres: [], fuera: [] };
  const ventana = ventanaSeguimiento({ anio: Y, k: K, kPrima: "2026-11", publicados: publicadosHasta("2026-11") });
  const referencia = (rampaTienda: number[]): ReferenciaPlan => ({
    id: REF,
    anio: Y,
    k: K,
    umbralAvance: 0.3,
    bloques,
    filas: [b1, b2],
    tiendas: [{ tienda_id: TB, bloque: "nuevas", subbloque: "aperturas", fecha_usada: APERTURA_B2, rampa: rampaTienda }],
  });
  const vacia = { cargas: {}, claves: [], grupos: [], u: [] };

  it("la fila de tienda usa la rampa de `proyeccion_tiendas` de la referencia: ritmo 190,25 (con rampa plana saldría ≈ 203)", () => {
    const { filas } = armarFilas({ referencia: referencia(RAMPA_B2), venta: vacia, ventana, comparables: new Set() });
    const fB2 = filas.find((f) => f.segmento === TB);
    const fB1 = filas.find((f) => f.segmento === "mismas");
    expect(fB2?.plan).toBe(190);
    expect(fB2?.ritmo).toBeCloseTo(190.25, 1);
    expect(fB1?.plan).toBe(209);
    expect(fB1?.ritmo).toBeCloseTo(208.06, 1);
    // Con otra rampa en la referencia, el ritmo cambia: no se toma la de hoy ni la plana por defecto.
    const plana = armarFilas({ referencia: referencia([1]), venta: vacia, ventana, comparables: new Set() }).filas.find((f) => f.segmento === TB);
    expect(Math.abs((plana?.ritmo ?? 0) - 190.25)).toBeGreaterThan(5);
  });

  it("en el nodo GML (B1 + B2) |plan − ritmo| ≤ suma de las tolerancias de sus filas, y la partición suma exacto (SG21)", () => {
    const { filas } = armarFilas({ referencia: referencia(RAMPA_B2), venta: vacia, ventana, comparables: new Set() });
    const nodos = agregarNodos(filas, CATALOGO, "red", { esPorDefecto: true, anioTerminado: false, segmentos: [{ clave: "mismas", nombre: "Mismas tiendas" }, { clave: TB, nombre: "T-B · nueva" }] });
    const gml = nodos.find((n) => n.ambito === "gml" && n.clave === POLOS);
    expect(gml).toBeDefined();
    expect(gml?.plan_ventana).toBe(399);
    expect(Math.abs((gml?.plan_ventana ?? 0) - (gml?.ritmo_ventana ?? 0))).toBeLessThanOrEqual(2 * tolerancia(ventana.mesesIdx));
    expect((gml?.desvio_por_plan_u ?? NaN) + (gml?.desvio_por_venta_u ?? NaN)).toBe(gml?.desvio_u);
    expect(gml?.filas_sin_ritmo).toBe(0);
  });
});
