import { describe, expect, it } from "vitest";
import {
  calcularObjetivos,
  cvEsperadoPct,
  marcajeBajo,
  objetivoSinRedondear,
  objetivoUnitario,
  redondearMitadArriba,
  tipoCambioDe,
  type ObjetivoOrigen,
  type ParametrosCalculo,
} from "@/lib/precios-objetivo/calculo";
import { CLAVES_ORIGEN, ORIGENES, SIMBOLO_MONEDA, esClaveOrigen, origenPorClave } from "@/lib/precios-objetivo/origenes";

/** Parámetros v1 de la semilla (§2.3): Perú 1 · Panamá 1,25 · USA 1,35 · Europa 1,30 · Asia 1,30 · USD 3,5 · EUR 4,1 · IGV 18 %. */
const V1: ParametrosCalculo = {
  factor_peru: 1,
  factor_panama: 1.25,
  factor_usa: 1.35,
  factor_europa: 1.3,
  factor_asia: 1.3,
  tipo_cambio_usd: 3.5,
  tipo_cambio_eur: 4.1,
  igv_pct: 18,
};

/** `{ clave: [max, min] }` para comparar de un vistazo. */
const porClave = (objetivos: ObjetivoOrigen[]) => Object.fromEntries(objetivos.map((o) => [o.clave, [o.max, o.min]]));

describe("origenes", () => {
  it("R2 · cinco orígenes en orden, con la moneda fija de cada uno", () => {
    expect(ORIGENES.map((o) => [o.clave, o.nombre, o.moneda])).toEqual([
      ["peru", "Perú", "PEN"],
      ["panama", "Panamá", "USD"],
      ["usa", "USA", "USD"],
      ["europa", "Europa", "EUR"],
      ["asia", "Asia", "USD"],
    ]);
    expect(CLAVES_ORIGEN).toEqual(["peru", "panama", "usa", "europa", "asia"]);
    expect(ORIGENES.map((o) => o.columnaFactor)).toEqual(["factor_peru", "factor_panama", "factor_usa", "factor_europa", "factor_asia"]);
  });

  it("los prefijos del Excel dan las diez columnas calculadas de §4.2", () => {
    const columnas = ORIGENES.flatMap((o) => [`${o.prefijoExcel}_MAX`, `${o.prefijoExcel}_MIN`]);
    expect(columnas).toEqual([
      "PERU_PEN_MAX",
      "PERU_PEN_MIN",
      "PANAMA_USD_MAX",
      "PANAMA_USD_MIN",
      "USA_USD_MAX",
      "USA_USD_MIN",
      "EUROPA_EUR_MAX",
      "EUROPA_EUR_MIN",
      "ASIA_USD_MAX",
      "ASIA_USD_MIN",
    ]);
  });

  it("símbolos, búsqueda por clave y guarda de tipo", () => {
    expect(SIMBOLO_MONEDA).toEqual({ PEN: "S/", USD: "US$", EUR: "€" });
    expect(origenPorClave("europa").moneda).toBe("EUR");
    expect(esClaveOrigen("asia")).toBe(true);
    expect(esClaveOrigen("china")).toBe(false);
    expect(esClaveOrigen(3)).toBe(false);
  });
});

describe("redondearMitadArriba", () => {
  it("R3 · seguro ante coma flotante: 1.005 → 1.01 y 2.4999999 → 2.5 (3 decimales)", () => {
    expect(1.005 * 100).toBeLessThan(100.5); // por eso `Math.round(n × 100) ÷ 100` da 1.00
    expect(Math.round(1.005 * 100) / 100).toBe(1);
    expect(redondearMitadArriba(1.005, 2)).toBe(1.01);
    expect(redondearMitadArriba(2.4999999, 3)).toBe(2.5);
  });

  it("mitad hacia arriba en otros bordes", () => {
    expect(redondearMitadArriba(0.125, 2)).toBe(0.13);
    expect(redondearMitadArriba(8.345, 2)).toBe(8.35);
    expect(redondearMitadArriba(1.0049, 2)).toBe(1);
    expect(redondearMitadArriba(2.5, 0)).toBe(3);
    expect(redondearMitadArriba(99_999.994, 2)).toBe(99_999.99);
    expect(redondearMitadArriba(99_999.995, 2)).toBe(100_000);
    expect(redondearMitadArriba(13.4, 3)).toBe(13.4);
  });

  it("números en notación exponencial, enteros grandes, negativos y cero", () => {
    expect(redondearMitadArriba(1e-7, 2)).toBe(0);
    expect(Object.is(redondearMitadArriba(-1e-7, 2), 0)).toBe(true); // nunca -0
    expect(redondearMitadArriba(1e21, 2)).toBe(1e21);
    expect(redondearMitadArriba(-1.005, 2)).toBe(-1.01);
    expect(redondearMitadArriba(0, 3)).toBe(0);
  });

  it("valores no finitos pasan tal cual; decimales inválidos lanzan", () => {
    expect(redondearMitadArriba(Number.POSITIVE_INFINITY, 2)).toBe(Number.POSITIVE_INFINITY);
    expect(Number.isNaN(redondearMitadArriba(Number.NaN, 2))).toBe(true);
    expect(() => redondearMitadArriba(1, -1)).toThrow(RangeError);
    expect(() => redondearMitadArriba(1, 1.5)).toThrow(RangeError);
    expect(() => redondearMitadArriba(1, 16)).toThrow(RangeError);
  });
});

describe("calcularObjetivos", () => {
  it("R1 · 99.90 (máx) / 49.90 (mín) con marcaje 2.5 y parámetros v1 (tabla de §2.4, filas 1 y 2)", () => {
    const r = calcularObjetivos({ pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5 }, V1);
    expect(r.map((o) => o.clave)).toEqual(CLAVES_ORIGEN);
    expect(porClave(r)).toEqual({
      peru: [33.86, 16.92],
      panama: [7.74, 3.87],
      usa: [7.17, 3.58],
      europa: [6.35, 3.17],
      asia: [7.44, 3.72],
    });
    const peru = r[0]!;
    expect(peru).toMatchObject({ moneda: "PEN", max_con_igv: 39.96, min_con_igv: 19.96 });
  });

  it("R1 · 129.90 (máx) / 39.90 (mín) con marcaje 2.6 (tabla de §2.4, filas 3 y 4)", () => {
    const r = calcularObjetivos({ pvp_maximo: 129.9, pvp_minimo: 39.9, marcaje: 2.6 }, V1);
    expect(porClave(r)).toEqual({
      peru: [42.34, 13.01],
      panama: [9.68, 2.97],
      usa: [8.96, 2.75],
      europa: [7.94, 2.44],
      asia: [9.31, 2.86],
    });
  });

  it("R2 · con TC USD 3.60 (v2) bajan Panamá, USA y Asia; Perú y Europa no cambian (tabla de §2.4, fila 5)", () => {
    const def = { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5 };
    const v1 = porClave(calcularObjetivos(def, V1));
    const v2 = porClave(calcularObjetivos(def, { ...V1, tipo_cambio_usd: 3.6 }));
    expect(v2.panama![0]).toBe(7.53);
    expect(v2.usa![0]).toBe(6.97);
    expect(v2.asia![0]).toBe(7.24);
    expect(v2.peru).toEqual(v1.peru);
    expect(v2.europa).toEqual(v1.europa);
  });

  it("R2 · cambiar el TC EUR solo mueve Europa", () => {
    const def = { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5 };
    const v1 = porClave(calcularObjetivos(def, V1));
    const conEur = porClave(calcularObjetivos(def, { ...V1, tipo_cambio_eur: 4.5 }));
    for (const clave of ["peru", "panama", "usa", "asia"]) expect(conEur[clave], clave).toEqual(v1[clave]);
    expect(conEur.europa).not.toEqual(v1.europa);
  });

  it("R2 · el factor de cada origen solo mueve su origen", () => {
    const def = { pvp_maximo: 99.9, pvp_minimo: 49.9, marcaje: 2.5 };
    const v1 = porClave(calcularObjetivos(def, V1));
    for (const o of ORIGENES) {
      const otro = porClave(calcularObjetivos(def, { ...V1, [o.columnaFactor]: 2 }));
      for (const clave of CLAVES_ORIGEN) {
        if (clave === o.clave) expect(otro[clave], clave).not.toEqual(v1[clave]);
        else expect(otro[clave], `${o.clave} → ${clave}`).toEqual(v1[clave]);
      }
    }
  });

  it("R1 · comprobación contra COTV con parámetros a mano: PVP 75, marcaje 2.5, factor 1.3, TC 3.4, IGV 18 % → 5.75", () => {
    expect(objetivoUnitario(75, 2.5, 1.3, 3.4, 18)).toBe(5.75);
    const r = calcularObjetivos({ pvp_maximo: 75, pvp_minimo: 75, marcaje: 2.5 }, { ...V1, factor_usa: 1.3, tipo_cambio_usd: 3.4 });
    expect(porClave(r).usa).toEqual([5.75, 5.75]);
    // Los otros datos de ejemplo de COTV (FOB objetivo = PVP ÷ 1,18 ÷ 2,5 ÷ 1,3 ÷ TC).
    expect(objetivoUnitario(129.9, 2.5, 1.3, 3.4, 18)).toBe(9.96);
    expect(objetivoUnitario(99.9, 2.5, 1.3, 3.45, 18)).toBe(7.55);
    expect(objetivoUnitario(49.9, 2.5, 1.3, 3.45, 18)).toBe(3.77);
  });

  it("R3 · ningún paso intermedio se redondea: redondear antes el costo puesto en soles cambiaría el centavo", () => {
    // PVP 69.90, marcaje 2.5 → costo puesto sin IGV 23.6949… S/. Panamá (1,25 · 3,5): 5.4159… → 5.42.
    // Si se redondeara el costo puesto a 23.69 antes de dividir, daría 5.41.
    const puesto = 69.9 / 1.18 / 2.5;
    expect(redondearMitadArriba(redondearMitadArriba(puesto, 2) / 1.25 / 3.5, 2)).toBe(5.41);
    const r = calcularObjetivos({ pvp_maximo: 69.9, pvp_minimo: 69.9, marcaje: 2.5 }, V1);
    expect(porClave(r).panama).toEqual([5.42, 5.42]);
  });

  it("Perú con IGV = objetivo sin redondear × g; los demás orígenes no lo llevan", () => {
    const r = calcularObjetivos({ pvp_maximo: 129.9, pvp_minimo: 39.9, marcaje: 2.6 }, V1);
    expect(r[0]).toMatchObject({ max_con_igv: 49.96, min_con_igv: 15.35 });
    for (const o of r.slice(1)) {
      expect(o.max_con_igv, o.clave).toBeNull();
      expect(o.min_con_igv, o.clave).toBeNull();
    }
    // Con IGV 0 no hay diferencia.
    const sinIgv = calcularObjetivos({ pvp_maximo: 100, pvp_minimo: 50, marcaje: 2 }, { ...V1, igv_pct: 0 });
    expect(sinIgv[0]).toMatchObject({ max: 50, min: 25, max_con_igv: 50, min_con_igv: 25 });
  });

  it("R4 · objetivo máximo ≥ mínimo en los cinco orígenes para definiciones válidas aleatorias", () => {
    // Generador determinista (mulberry32): la prueba es reproducible.
    let semilla = 0x15_2026;
    const azar = () => {
      semilla = (semilla + 0x6d2b79f5) | 0;
      let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const entre = (min: number, max: number, dec: number) => redondearMitadArriba(min + azar() * (max - min), dec);
    for (let i = 0; i < 2_000; i++) {
      const a = entre(0.01, 99_999.99, 2);
      const b = entre(0.01, 99_999.99, 2);
      const def = { pvp_maximo: Math.max(a, b), pvp_minimo: Math.min(a, b), marcaje: Math.max(0.001, entre(0, 20, 3)) };
      const p: ParametrosCalculo = {
        factor_peru: entre(0.5, 5, 3),
        factor_panama: entre(0.5, 5, 3),
        factor_usa: entre(0.5, 5, 3),
        factor_europa: entre(0.5, 5, 3),
        factor_asia: entre(0.5, 5, 3),
        tipo_cambio_usd: entre(0.5, 20, 4),
        tipo_cambio_eur: entre(0.5, 20, 4),
        igv_pct: entre(0, 100, 2),
      };
      for (const o of calcularObjetivos(def, p)) {
        expect(o.max, `${o.clave} ${JSON.stringify({ def, p })}`).toBeGreaterThanOrEqual(o.min);
        expect(Number.isFinite(o.max)).toBe(true);
        if (o.max_con_igv !== null && o.min_con_igv !== null) expect(o.max_con_igv).toBeGreaterThanOrEqual(o.min_con_igv);
      }
    }
  });

  it("precio único: con mínimo igual al máximo, los dos objetivos coinciden", () => {
    for (const o of calcularObjetivos({ pvp_maximo: 59.9, pvp_minimo: 59.9, marcaje: 2.569 }, V1)) expect(o.max).toBe(o.min);
  });
});

describe("piezas sueltas", () => {
  it("tipoCambioDe: PEN 1, USD y EUR de los parámetros", () => {
    expect(tipoCambioDe("PEN", V1)).toBe(1);
    expect(tipoCambioDe("USD", V1)).toBe(3.5);
    expect(tipoCambioDe("EUR", V1)).toBe(4.1);
  });

  it("objetivoSinRedondear no redondea", () => {
    expect(objetivoSinRedondear(99.9, 2.5, 1.35, 3.5, 18)).toBeCloseTo(7.16707, 5);
    expect(objetivoUnitario(99.9, 2.5, 1.35, 3.5, 18)).toBe(7.17);
  });

  it("CV esperado = 1 ÷ marcaje en %: marcaje 2.5 → 40 %", () => {
    expect(cvEsperadoPct(2.5)).toBe(40);
    expect(cvEsperadoPct(2)).toBe(50);
  });

  it("R5 · aviso de marcaje bajo (no bloquea): solo por debajo de 1", () => {
    expect(marcajeBajo(0.8)).toBe(true);
    expect(marcajeBajo(1)).toBe(false);
    expect(marcajeBajo(2.5)).toBe(false);
  });
});
