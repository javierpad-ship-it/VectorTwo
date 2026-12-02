import { describe, expect, it } from "vitest";
import { avancePropio, mesesCompletos, proponerFilaTienda, RAMPA_PLANA, rampaMensual } from "@/lib/proyeccion/tiendas-nuevas";
import { proponerCierre } from "@/lib/proyeccion/cierre";
import { repartirResto } from "@/lib/proyeccion/reparto";
import { conRitmo, rampaDeFila, ritmoFila } from "@/lib/seguimiento/ritmo";
import { APERTURA_B2, CURVA, K, PHI_INVIERNO, RAMPA_B2, SERIE_B1, SERIE_B2, UNOS, Y } from "./seguimiento.fixture";

/**
 * Ficha 07i · ritmo por estacionalidad = la cuenta de M7 (B1, [P1]): SG7 (filas sin ritmo) y SG18 (con φ ≠ 1 y con rampa, plan ≈ ritmo si nadie cambió la
 * propuesta). La referencia se arma con las funciones de M7 (`proponerCierre`, `proponerFilaTienda` + `repartirResto`), como `calcularProyeccion`.
 * Cifras sintéticas (§6.2).
 */

const W = [10, 11];
const tolerancia = (mesesIdx: readonly number[]) => 0.5 + Math.min(mesesIdx.length, 12 - Math.max(...mesesIdx));
const sumaMeses = (meses: readonly number[], idx: readonly number[]) => idx.reduce((s, m) => s + meses[m - 1], 0);

describe("SG18 · ritmo = M7", () => {
  it("B1 · fila base de invierno (φ = 0,8 en jun–ago): ritmo 208,06, plan de M7 209 (110 / 99 / 109), a 0,94 u ≤ 1,5", () => {
    const cierre = proponerCierre({ serie: SERIE_B1, k: K, curva: CURVA, factoresMes: PHI_INVIERNO, umbralAvance: 0.3, planAnterior: null });
    expect(cierre.metodo).toBe("avance");
    expect(cierre.propuesto).toBe(1028);
    const meses = cierre.meses as number[];
    expect(meses.slice(9)).toEqual([110, 99, 109]);
    const r = ritmoFila({ meses, k: K, curva: CURVA, rampa: RAMPA_PLANA, phi: PHI_INVIERNO, mesesIdx: W });
    expect(r.ritmo).toBeCloseTo(208.06, 2);
    expect(r.resto).toBeCloseTo(109.51, 2);
    const plan = sumaMeses(meses, W);
    expect(plan).toBe(209);
    expect(Math.abs(plan - r.ritmo)).toBeLessThanOrEqual(tolerancia(W));
    // La fórmula descartada (vendido × peso de la ventana ÷ Σ c·φ hasta k) se aparta 2,4 u de lo que M7 repartió.
    const cphi = CURVA.slice(0, K).reduce((s, c, i) => s + c * PHI_INVIERNO[i], 0);
    expect(Math.abs(710 * 0.19 / cphi - plan)).toBeGreaterThan(2);
  });

  it("B2 · tienda con apertura en febrero y rampa 2 · 1,5 · 1,2: ritmo 190,25, plan de M7 190 (100 / 90 / 100)", () => {
    const r = rampaMensual(APERTURA_B2, RAMPA_B2, Y);
    expect(r).toEqual([0, 2, 1.5, 1.2, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(mesesCompletos(APERTURA_B2, Y, K)).toBe(8);
    const p = proponerFilaTienda({ esAnioEnCurso: true, k: K, subbloque: "aperturas", nCompletos: 8, real: SERIE_B2, curva: CURVA, rampa: r, phi: UNOS, maduras: 100, maduroPrevio: null, crecimiento: 0 });
    expect(p.metodo).toBe("avance_propio");
    expect(p.propuesto).toBe(1050);
    const meses = repartirResto(p.propuesto as number, SERIE_B2, K, CURVA, UNOS, r).meses as number[];
    expect(meses.slice(9)).toEqual([100, 90, 100]);
    const x = ritmoFila({ meses, k: K, curva: CURVA, rampa: rampaDeFila({ tienda_id: "t" }, { fecha_usada: APERTURA_B2, rampa: RAMPA_B2 }, Y), phi: UNOS, mesesIdx: W });
    expect(x.ritmo).toBeCloseTo(190.25, 2);
    expect(x.resto).toBeCloseTo(100.13, 2);
    expect(Math.abs(sumaMeses(meses, W) - x.ritmo)).toBeLessThanOrEqual(tolerancia(W));
    // Sin la rampa en el denominador, 13 u de más.
    expect(760 * 0.19 / 0.71 - x.ritmo).toBeGreaterThan(12);
  });

  it("con la ventana hasta diciembre, el ritmo de la fila es el resto de M7 (`avancePropio`) y la tolerancia es 0,5", () => {
    const meses = proponerCierre({ serie: SERIE_B1, k: K, curva: CURVA, factoresMes: PHI_INVIERNO, umbralAvance: 0.3, planAnterior: null }).meses as number[];
    const hastaDic = [10, 11, 12];
    const r = ritmoFila({ meses, k: K, curva: CURVA, rampa: RAMPA_PLANA, phi: PHI_INVIERNO, mesesIdx: hastaDic });
    const propio = avancePropio({ serie: meses, k: K, curva: CURVA, rampa: RAMPA_PLANA, factoresMes: PHI_INVIERNO });
    expect(r.ritmo).toBeCloseTo(propio.resto as number, 9);
    expect(r.resto).toBe(0);
    expect(tolerancia(hastaDic)).toBe(0.5);
    expect(Math.abs(sumaMeses(meses, hastaDic) - r.ritmo)).toBeLessThanOrEqual(0.5);
  });

  it("barrido: con cualquier serie, φ y rampa, plan − ritmo queda dentro de la tolerancia (vigente = propuesto, sin descuadre)", () => {
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const k = 3 + Math.floor(azar() * 8);
      const phi = UNOS.map(() => 0.6 + azar() * 0.8);
      const serie = UNOS.map((_, m) => (m < k ? Math.round(20 + azar() * 300) : 0));
      const mesesIdx = Array.from({ length: 1 + Math.floor(azar() * (12 - k)) }, (_, j) => k + 1 + j);
      const cierre = proponerCierre({ serie, k, curva: CURVA, factoresMes: phi, umbralAvance: 0.3, planAnterior: null });
      if (cierre.metodo !== "avance" || cierre.meses === null) continue;
      const r = ritmoFila({ meses: cierre.meses, k, curva: CURVA, rampa: RAMPA_PLANA, phi, mesesIdx });
      expect(Math.abs(sumaMeses(cierre.meses, mesesIdx) - r.ritmo), `k=${k} W=${mesesIdx.join(",")}`).toBeLessThanOrEqual(tolerancia(mesesIdx) + 1e-9);
    }
  });
});

describe("SG7 · filas sin ritmo (`conRitmo`)", () => {
  const base = { tienda_id: null, bloque: "mismas", curva: CURVA, k: K, umbralAvance: 0.3, fechaUsada: null, rampa: RAMPA_PLANA, anio: Y };

  it("fila base: con curva y avance suficiente sí; sin curva o con C_k bajo el umbral de la referencia, no", () => {
    expect(conRitmo(base)).toBe(true);
    expect(conRitmo({ ...base, curva: null })).toBe(false);
    // C_2 = 0,12 < 0,3: es donde M7 dejó de usar el avance (plan_anterior o avance_bajo).
    expect(conRitmo({ ...base, k: 2 })).toBe(false);
    expect(conRitmo({ ...base, umbralAvance: 0.75 })).toBe(false);
  });

  it("filas de tienda: cierres nunca; nuevas con menos de 3 meses completos desde `fecha_usada`, no; una apertura con 3 o más, sí", () => {
    const t = { ...base, tienda_id: "t", bloque: "nuevas", rampa: rampaMensual(APERTURA_B2, RAMPA_B2, Y) };
    expect(conRitmo({ ...t, fechaUsada: APERTURA_B2 })).toBe(true);
    expect(conRitmo({ ...t, bloque: "cierres", fechaUsada: APERTURA_B2 })).toBe(false);
    expect(conRitmo({ ...t, fechaUsada: "2026-07-15", rampa: rampaMensual("2026-07-15", RAMPA_B2, Y) })).toBe(false);
    expect(conRitmo({ ...t, fechaUsada: "2026-06-01", rampa: rampaMensual("2026-06-01", RAMPA_B2, Y) })).toBe(true);
    expect(conRitmo({ ...t, fechaUsada: null })).toBe(false);
  });

  it("Σ_{m≤k} c·r = 0 (una tienda que abre después de k) no tiene ritmo", () => {
    const r = rampaMensual("2026-10-01", [1], Y);
    expect(conRitmo({ ...base, tienda_id: "t", bloque: "nuevas", fechaUsada: "2026-10-01", rampa: r })).toBe(false);
  });

  it("rampaDeFila: plana en las filas base y sin fecha; la de la referencia en las de tienda", () => {
    expect(rampaDeFila({ tienda_id: null }, { fecha_usada: APERTURA_B2, rampa: RAMPA_B2 }, Y)).toBe(RAMPA_PLANA);
    expect(rampaDeFila({ tienda_id: "t" }, null, Y)).toBe(RAMPA_PLANA);
    expect(rampaDeFila({ tienda_id: "t" }, { fecha_usada: "2025-10-15", rampa: [1, 1, 1] }, Y)).toEqual(UNOS);
  });
});
