import { describe, expect, it } from "vitest";
import {
  ajustesDe,
  aprobacionVigente,
  claudioPorGmlTienda,
  clavesDeBloques,
  comoAprobacionVigente,
  dCierreDe,
  diferenciasEntreVersiones,
  dSiguienteDe,
  estadoDesdeResumen,
  estadoLamina,
  fotoAprobacion,
  fotoDe,
  limpiarAjustes,
  limpiarMix,
  pesosGml,
  pesosSiguienteDeFoto,
  tiendasNoEditables,
} from "@/lib/mesa/decisiones";
import { cifrasLamina } from "@/lib/mesa/fuentes";
import type { BloquesEscritura, VersionDecision } from "@/lib/mesa/tipos-api";
import { G1, GA, GB, T1, T2, T3, T4, T5, TIENDAS_POR_ANIO, VALORES_L1, valor, VALOR, Y } from "./mesa.fixture";

/** Ficha 07j §5.3, §5.7 (pesos, I5) y caso E de §6.1 (R12–R15, R33, R36 en su parte de E1). */

const BLOQUES: BloquesEscritura = { anio: Y, base_cierre: [T1, T2, T3], nuevas_cierre: [T4], base_siguiente: [T1, T2, T3, T4], aperturas_siguiente: [T5] };
const C = { fuente: "claudio" as const };

const version = (v: number, tipo: VersionDecision["tipo"], o: Partial<VersionDecision> = {}): VersionDecision => ({
  id: `d${v}`,
  version: v,
  tipo,
  origen: "mesa",
  corrida_id: "c1",
  gml_ids: [G1],
  tiendas: { cierre: {}, siguiente: {} },
  mix: {},
  eqmix: {},
  d_cierre: tipo === "aprobacion" ? { ...C, valor: 2577 } : null,
  d_siguiente: tipo === "aprobacion" ? { ...C, tiendas: 2497, aperturas: 300, valor: 2797 } : null,
  ...o,
});

describe("caso E · versiones y estados", () => {
  const v1 = version(1, "aprobacion", { origen: "prototipo" });
  const v2 = version(2, "ajustes", { tiendas: { cierre: {}, siguiente: { [T1]: 1100 } } });
  const v3 = version(3, "aprobacion", { tiendas: { cierre: {}, siguiente: { [T1]: 1100, [T5]: 360 } }, d_siguiente: { ...C, tiendas: 2300, aperturas: 360, valor: 2660 } });
  const v4 = version(4, "aprobacion", { tiendas: v3.tiendas, d_siguiente: v3.d_siguiente });
  const v5 = version(5, "retiro", { tiendas: v4.tiendas });
  const v6 = version(6, "ajustes", { tiendas: { cierre: {}, siguiente: { [T1]: 1000 } } });

  it("sin versiones: pendiente", () => {
    expect(estadoLamina([], [G1])).toBe("pendiente");
  });
  it("v1 importada aprobada: aprobada", () => {
    expect(estadoLamina([v1], [G1])).toBe("aprobada");
  });
  it("v2 ajustes sin aprobar: aprobada con cambios (la vigente sigue siendo v1)", () => {
    expect(estadoLamina([v1, v2], [G1])).toBe("aprobada_con_cambios");
    expect(aprobacionVigente([v1, v2])?.version).toBe(1);
  });
  it("v3 guardar y volver a aprobar: aprobada con 2 300 + 360", () => {
    expect(estadoLamina([v1, v2, v3], [G1])).toBe("aprobada");
    expect(aprobacionVigente([v1, v2, v3])?.d_siguiente).toEqual({ fuente: "claudio", tiendas: 2300, aperturas: 360, valor: 2660 });
  });
  it("retiro (I3): v5 sin aprobación vigente y con ajustes (copiados) → con_ajustes; v6 sigue con_ajustes", () => {
    expect(aprobacionVigente([v1, v2, v3, v4, v5])).toBeNull();
    expect(estadoLamina([v1, v2, v3, v4, v5], [G1])).toBe("con_ajustes");
    expect(estadoLamina([v1, v2, v3, v4, v5, v6], [G1])).toBe("con_ajustes");
  });
  it("un retiro sin ajustes deja la lámina pendiente", () => {
    expect(estadoLamina([version(1, "aprobacion"), version(2, "retiro")], [G1])).toBe("pendiente");
  });
  it("composición distinta de la aprobada: desactualizada", () => {
    expect(estadoLamina([v1], [G1, GA])).toBe("desactualizada");
  });
  it("estadoDesdeResumen da lo mismo que estadoLamina", () => {
    expect(estadoDesdeResumen(null, [G1])).toBe("pendiente");
    expect(estadoDesdeResumen({ ultima: v2, aprobacion: v1, ajustesPosteriores: true }, [G1])).toBe("aprobada_con_cambios");
    expect(estadoDesdeResumen({ ultima: v5, aprobacion: null, ajustesPosteriores: false }, [G1])).toBe("con_ajustes");
    expect(estadoDesdeResumen({ ultima: v1, aprobacion: v1, ajustesPosteriores: false }, [G1, GA])).toBe("desactualizada");
  });
  it("diferenciasEntreVersiones", () => {
    // Aprobación → ajustes (sin `d_*`): solo se compara lo comparable (hallazgo 5 de QA).
    expect(diferenciasEntreVersiones(v1, v2)).toEqual(["tiendas"]);
    expect(diferenciasEntreVersiones(v2, v3)).toEqual(["tiendas"]);
    expect(diferenciasEntreVersiones(v1, version(2, "ajustes"))).toEqual([]);
    expect(diferenciasEntreVersiones(v1, v3)).toEqual(["total_siguiente", "aperturas", "tiendas"]);
    expect(diferenciasEntreVersiones(v3, v4)).toEqual([]);
    expect(diferenciasEntreVersiones(v1, version(2, "aprobacion", { mix: { [VALOR]: 20 } }))).toEqual(["mix"]);
    expect(diferenciasEntreVersiones(v1, version(2, "aprobacion", { gml_ids: [G1, GA] }))).toEqual(["composicion"]);
  });
  it("comoAprobacionVigente toma lo aprobado por apertura de la foto", () => {
    const foto = fotoDe({ vector: { cierre: {}, siguiente: { [T5]: 360 } } });
    expect(comoAprobacionVigente(v3, foto, [T5])?.aperturas).toEqual({ [T5]: 360 });
    expect(comoAprobacionVigente(v2)).toBeNull();
  });
});

describe("lectura de jsonb", () => {
  it("ajustesDe descarta lo que no es entero ≥ 0", () => {
    expect(ajustesDe({ cierre: { a: 1, b: -1, c: 1.5, d: "x" }, siguiente: null })).toEqual({ cierre: { a: 1 }, siguiente: {} });
  });
  it("dCierreDe / dSiguienteDe", () => {
    expect(dCierreDe({ fuente: "luis", valor: 10 })).toEqual({ fuente: "luis", valor: 10 });
    expect(dCierreDe({ fuente: "otra", valor: 10 })).toBeNull();
    expect(dSiguienteDe({ fuente: "manual", tiendas: 1, aperturas: 2, valor: 3 })).toEqual({ fuente: "manual", tiendas: 1, aperturas: 2, valor: 3 });
    expect(dSiguienteDe({ fuente: "manual", tiendas: 1 })).toBeNull();
  });
  it("fotoDe: nula si no es objeto; lo que falte, vacío", () => {
    expect(fotoDe(null)).toBeNull();
    expect(fotoDe({})?.pesos_gml ?? null).toBeNull();
  });
});

describe("cuerpos", () => {
  it("limpiarAjustes: null vuelve a la propuesta (no se guarda)", () => {
    expect(limpiarAjustes({ cierre: { [T1]: null, [T2]: 5 }, siguiente: {} })).toEqual({ cierre: { [T2]: 5 }, siguiente: {} });
  });
  it("limpiarMix: redondea a 0,1 y quita los libres", () => {
    expect(limpiarMix({ a: 20.04, b: null })).toEqual({ a: 20 });
  });
  it("tiendasNoEditables: el cierre de una apertura y una tienda fuera de los bloques", () => {
    expect(tiendasNoEditables({ cierre: { [T5]: 1 }, siguiente: { [T5]: 2, x: 3 } }, TIENDAS_POR_ANIO)).toEqual([T5, "x"].sort());
    expect(tiendasNoEditables({ cierre: { [T1]: 1 }, siguiente: { [T5]: 2 } }, TIENDAS_POR_ANIO)).toEqual([]);
  });
});

describe("pesosGml · caso B (I5, por tienda)", () => {
  const valores = [valor(GA, T1, 300, 300), valor(GB, T1, 100, 100), valor(GA, T2, 0, 0), valor(GB, T2, 400, 400)];
  const bloques: BloquesEscritura = { anio: Y, base_cierre: [T1, T2], nuevas_cierre: [], base_siguiente: [T1, T2], aperturas_siguiente: [T5] };

  it("T1 ajustada a 500 y T2 en 400: base de Y+1 = Ga 375 · Gb 525", () => {
    const p = pesosGml({
      bloques,
      gmlIds: [GA, GB],
      final: { cierre: new Map([[T1, 400], [T2, 400]]), siguiente: new Map([[T1, 500], [T2, 400], [T5, 100]]) },
      claudio: { cierre: claudioPorGmlTienda(valores, "cierre"), siguiente: claudioPorGmlTienda(valores, "siguiente") },
      aperturasPorGml: new Map([[GA, new Map([[T5, 30]])], [GB, new Map([[T5, 10]])]]),
    });
    expect(p[`${Y + 1}:base`]).toEqual({ [GA]: 375, [GB]: 525 });
    // La apertura se reparte por d512 de cada GML.
    expect(p[`${Y + 1}:${T5}`]).toEqual({ [GA]: 75, [GB]: 25 });
  });

  it("una tienda sin Claudio en ningún GML se reparte por el Claudio del bloque", () => {
    const p = pesosGml({
      bloques: { ...bloques, base_siguiente: [T1, T3] },
      gmlIds: [GA, GB],
      final: { cierre: new Map(), siguiente: new Map([[T1, 400], [T3, 100]]) },
      claudio: { cierre: new Map(), siguiente: claudioPorGmlTienda(valores, "siguiente") },
      aperturasPorGml: new Map(),
    });
    expect(p[`${Y + 1}:base`]).toEqual({ [GA]: 375, [GB]: 125 });
  });

  it("claves de bloque: base e Y+1 y una por tienda de R511 y por apertura", () => {
    expect(clavesDeBloques(BLOQUES).map((b) => b.clave)).toEqual([`${Y}:base`, `${Y}:${T4}`, `${Y + 1}:base`, `${Y + 1}:${T5}`]);
  });
});

describe("fotoAprobacion [D2]", () => {
  const cifras = cifrasLamina({ valores: VALORES_L1, ajustes: { cierre: {}, siguiente: { [T1]: 1100, [T5]: 360 } }, vector2: null, luis: null, aperturas: [{ tienda_id: T5, codigo: "T5", nombre: "T5", abre: null, vector2: 300 }], tiendasActuales: TIENDAS_POR_ANIO });
  const foto = fotoAprobacion({
    valores: VALORES_L1,
    ajustes: { cierre: {}, siguiente: { [T1]: 1100, [T5]: 360 } },
    aperturas: [{ tienda_id: T5, codigo: "T5", nombre: "T5", abre: null, vector2: 300 }],
    tiendasActuales: TIENDAS_POR_ANIO,
    bloques: BLOQUES,
    gmlIds: [G1],
    mixEfectivo: new Map([[VALOR, 20]]),
    mixPorGml: null,
    pesosAnteriores: null,
    aperturasPorGml: new Map(),
    eqmixEfectivo: null,
    fuentes: { cierre: cifras.cierre, siguiente: cifras.siguiente },
    corrida: { k_prima: `${Y}-11`, huella: "h" },
  });
  it("vector final con ajustes y la apertura; un solo GML sin pesos", () => {
    expect(foto.vector.siguiente).toEqual({ [T1]: 1100, [T2]: 528, [T3]: 168, [T4]: 504, [T5]: 360 });
    expect(Object.values(foto.vector.cierre).reduce((s, x) => s + x, 0)).toBe(2577);
    expect(foto.pesos_gml).toBeNull();
    expect(foto.fuentes_vistas.siguiente.claudio).toBe(2300);
    expect(foto.fuentes_vistas.aperturas).toEqual({ [T5]: 300 });
    expect(foto.mix_origen).toBe("mesa");
  });
  it("con la corrida prototipo conserva los pesos de la foto anterior", () => {
    const f = fotoAprobacion({
      valores: VALORES_L1,
      ajustes: { cierre: {}, siguiente: {} },
      aperturas: [],
      tiendasActuales: TIENDAS_POR_ANIO,
      bloques: BLOQUES,
      gmlIds: [GA, GB],
      mixEfectivo: new Map(),
      mixPorGml: null,
      pesosAnteriores: { [`${Y + 1}:base`]: { [GA]: 1, [GB]: 2 } },
      aperturasPorGml: new Map(),
      eqmixEfectivo: null,
      fuentes: { cierre: cifras.cierre, siguiente: cifras.siguiente },
      corrida: { k_prima: `${Y}-11`, huella: "h" },
    });
    expect(f.pesos_origen).toBe("foto_anterior");
  });
});

describe("pesosSiguienteDeFoto (hallazgo 8 de QA)", () => {
  it("suma por GML los bloques de Y+1 (base y aperturas) e ignora los de Y", () => {
    const pesos = { [`${Y}:base`]: { [GA]: 900, [GB]: 100 }, [`${Y + 1}:base`]: { [GA]: 952.87, [GB]: 660.13 }, [`${Y + 1}:${T5}`]: { [GA]: 100, [GB]: 150 } };
    expect(pesosSiguienteDeFoto(pesos, Y, [GA, GB])).toEqual(new Map([[GA, 1052.87], [GB, 810.13]]));
  });
  it("sin pesos o todos en 0: null (se reparte en vivo); un GML que no está en la foto pesa 0", () => {
    expect(pesosSiguienteDeFoto(null, Y, [GA])).toBeNull();
    expect(pesosSiguienteDeFoto({ [`${Y + 1}:base`]: { [GA]: 0 } }, Y, [GA])).toBeNull();
    expect(pesosSiguienteDeFoto({ [`${Y + 1}:base`]: { [GA]: 10 } }, Y, [GA, GB])).toEqual(new Map([[GA, 10], [GB, 0]]));
  });
});
