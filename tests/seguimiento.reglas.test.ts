import { describe, expect, it } from "vitest";
import { revisarSchema, revisionesQuerySchema, seguimientoQuerySchema, detalleQuerySchema, MENSAJE_NOTA_CORTA } from "@/lib/seguimiento/esquemas";
import { enlaceAjustar, MENSAJE_SIN_LINEA_ENLACE, motivoSinEnlaceAjustar } from "@/lib/seguimiento/enlaces";
import {
  alertaDe,
  cierreEstimado,
  claveDeNodo,
  cuantizar,
  desvioPct,
  diagnosticoDe,
  generaAlerta,
  nodoDeClave,
  planVentana,
  revisionVigente,
  semaforoDe,
  UMBRALES_DEFECTO,
  ventanaSeguimiento,
  ancestrosDe,
  notaSuficiente,
  referenciaElegible,
} from "@/lib/seguimiento/reglas";
import type { Ambito, DiagnosticoRevisable } from "@/lib/seguimiento/tipos-api";
import { EN_TRABAJO, GEN_H, LINEA_POLOS, POLOS, publicadosHasta, URB } from "./seguimiento.fixture";

/** Ficha 07i · reglas puras (§5): SG3 a SG6, SG8, SG9, SG11, SG19 y SG21 con el caso SG-A y sus bordes. Sintético. */

describe("SG3 · ventana", () => {
  it("SG-A: k = 9 y publicados hasta noviembre → W = {oct, nov}, hasta_ventana 2026-11", () => {
    const v = ventanaSeguimiento({ anio: 2026, k: 9, kPrima: "2026-11", publicados: publicadosHasta("2026-11") });
    expect(v).toEqual({ meses: ["2026-10", "2026-11"], mesesIdx: [10, 11], faltantes: [], hueco: null, hastaVentana: "2026-11", anioTerminado: false });
  });

  it("se corta en el primer mes sin carga: lo publicado después va en `faltantes` y no se usa", () => {
    const publicados = publicadosHasta("2026-12");
    publicados.delete("2026-11");
    const v = ventanaSeguimiento({ anio: 2026, k: 9, kPrima: "2026-12", publicados });
    expect(v.meses).toEqual(["2026-10"]);
    expect(v.faltantes).toEqual(["2026-12"]);
    expect(v.hueco).toBe("2026-11");
    expect(v.hastaVentana).toBe("2026-10");
  });

  it("vacía si k ≥ k' o k = 12; nunca pasa de diciembre de Y", () => {
    expect(ventanaSeguimiento({ anio: 2026, k: 11, kPrima: "2026-11", publicados: publicadosHasta("2026-11") }).meses).toEqual([]);
    expect(ventanaSeguimiento({ anio: 2026, k: 12, kPrima: "2027-01", publicados: publicadosHasta("2027-01") }).meses).toEqual([]);
    const v = ventanaSeguimiento({ anio: 2026, k: 9, kPrima: "2027-02", publicados: publicadosHasta("2027-02") });
    expect(v.meses).toEqual(["2026-10", "2026-11", "2026-12"]);
  });

  it("año terminado solo con max(W) = 12 y k' > diciembre de Y (I1); con k' = diciembre, no", () => {
    expect(ventanaSeguimiento({ anio: 2026, k: 9, kPrima: "2026-12", publicados: publicadosHasta("2026-12") }).anioTerminado).toBe(false);
    const enero = ventanaSeguimiento({ anio: 2026, k: 9, kPrima: "2027-01", publicados: publicadosHasta("2027-01") });
    expect(enero.anioTerminado).toBe(true);
    expect(enero.hastaVentana).toBe("2026-12");
    // Con un hueco en noviembre la ventana no llega a diciembre: no está terminado (todavía falta publicar).
    const p = publicadosHasta("2027-01");
    p.delete("2026-11");
    expect(ventanaSeguimiento({ anio: 2026, k: 9, kPrima: "2027-01", publicados: p }).anioTerminado).toBe(false);
  });

  it("planVentana: Σ meses de la ventana; sin meses, null", () => {
    expect(planVentana([1, 2, 3, 4, 5, 6, 7, 8, 9, 207, 186, 207], [10, 11])).toBe(393);
    expect(planVentana(null, [10, 11])).toBeNull();
  });
});

describe("SG4 · semáforo entero y simétrico", () => {
  it("plan 1 000: 1 050 verde, 1 051 ámbar, 1 100 ámbar, 1 101 rojo; 950 / 949 / 900 / 899 igual; plan 0 → gris", () => {
    expect([1050, 1051, 1100, 1101].map((r) => semaforoDe(r, 1000))).toEqual(["verde", "ambar", "ambar", "rojo"]);
    expect([950, 949, 900, 899].map((r) => semaforoDe(r, 1000))).toEqual(["verde", "ambar", "ambar", "rojo"]);
    expect(semaforoDe(10, 0)).toBe("gris");
  });

  it("SG-A, Polos: 100·|366 − 518| = 15 200 > 5 180 → rojo; desvío −29,3 %", () => {
    expect(semaforoDe(366, 518)).toBe("rojo");
    expect(desvioPct(366, 518)).toBeCloseTo(-29.34, 2);
    expect(desvioPct(5, 0)).toBeNull();
  });
});

describe("SG5 y SG6 · diagnóstico y alerta", () => {
  const d = (ambito: Ambito, plan: number, real: number, ritmo: number) => diagnosticoDe({ ambito, plan, real, ritmo });

  it("tabla de verdad (§5.4) en su orden", () => {
    expect(d("gml", 0, 10, 10)).toBe("sin_plan");
    expect(d("gml", 299, 400, 400)).toBe("poco_volumen");
    expect(d("genero_mundo", 299, 400, 400)).toBe("plan_corto");
    expect(d("gml", 1000, 1050, 900)).toBe("en_linea");
    expect(d("gml", 1000, 1200, 1100)).toBe("venta_fuerte");
    expect(d("gml", 2000, 2180, 2150)).toBe("plan_corto");
    expect(d("gml", 518, 366, 363.94)).toBe("plan_inalcanzable");
    expect(d("gml", 1000, 800, 900)).toBe("venta_floja");
  });

  it("bordes del 5 % frente al ritmo: 100·real = 105·ritmo → plan corto; un poco más, venta fuerte; 95 % del ritmo → inalcanzable; menos, floja", () => {
    expect(d("total", 1000, 2100, 2000)).toBe("plan_corto");
    expect(d("total", 1000, 2101, 2000)).toBe("venta_fuerte");
    expect(d("total", 2000, 950, 1000)).toBe("plan_inalcanzable");
    expect(d("total", 2000, 949, 1000)).toBe("venta_floja");
  });

  it("SG-A: Casacas (282 < 300) es poco volumen y nunca alerta; sin el mínimo habría sido plan corto", () => {
    expect(d("gml", 282, 300, 290)).toBe("poco_volumen");
    expect(d("genero_mundo", 282, 300, 290)).toBe("plan_corto");
    expect(generaAlerta("poco_volumen")).toBe(false);
  });

  it("mínimo de u en GML [P4]: Polos con Δ u = −150 alerta; con −149 queda `bajo_minimo_u`; GM, género y total sin mínimos", () => {
    const base = { esPorDefecto: true, segmento: "red", anioTerminado: false };
    expect(alertaDe({ ...base, ambito: "gml", diagnostico: "plan_inalcanzable", desvioU: -150 })).toEqual({ alerta: true, bajoMinimoU: false });
    expect(alertaDe({ ...base, ambito: "gml", diagnostico: "plan_inalcanzable", desvioU: -149 })).toEqual({ alerta: false, bajoMinimoU: true });
    for (const ambito of ["genero_mundo", "genero", "total"] as const) expect(alertaDe({ ...base, ambito, diagnostico: "plan_corto", desvioU: 3 }).alerta).toBe(true);
    expect(alertaDe({ ...base, ambito: "gml", diagnostico: "en_linea", desvioU: -500 })).toEqual({ alerta: false, bajoMinimoU: false });
  });

  it("SG10 (puro): solo la referencia por defecto, en «red» y con el año abierto, alerta", () => {
    const n = { ambito: "genero" as const, diagnostico: "venta_floja" as const, desvioU: -400 };
    expect(alertaDe({ ...n, esPorDefecto: false, segmento: "red", anioTerminado: false }).alerta).toBe(false);
    expect(alertaDe({ ...n, esPorDefecto: true, segmento: "mismas", anioTerminado: false }).alerta).toBe(false);
    expect(alertaDe({ ...n, esPorDefecto: true, segmento: "red", anioTerminado: true }).alerta).toBe(false);
    expect(alertaDe({ ...n, esPorDefecto: true, segmento: "red", anioTerminado: false }).alerta).toBe(true);
  });
});

describe("SG8 · cierre estimado", () => {
  it("SG-A, Polos: 1 360 + 366 + 191,55 × 1,0057 = 1 919", () => {
    expect(cierreEstimado({ vendidoK: 1360, real: 366, ritmo: 363.943, resto: 191.549 })).toBe(1919);
  });

  it("factor acotado a [0,5; 1,5]; Σ ritmo ≤ 0 → 1; con la ventana hasta diciembre (resto 0) es el real del año", () => {
    expect(cierreEstimado({ vendidoK: 100, real: 1000, ritmo: 100, resto: 100 })).toBe(100 + 1000 + 150);
    expect(cierreEstimado({ vendidoK: 100, real: 10, ritmo: 100, resto: 100 })).toBe(100 + 10 + 50);
    expect(cierreEstimado({ vendidoK: 100, real: 10, ritmo: 0, resto: 100 })).toBe(210);
    expect(cierreEstimado({ vendidoK: 1360, real: 600, ritmo: 550, resto: 0 })).toBe(1960);
    expect(UMBRALES_DEFECTO.factor_min).toBe(0.5);
    expect(UMBRALES_DEFECTO.factor_max).toBe(1.5);
  });
});

describe("SG21 · partición del Δ u", () => {
  it("con el ritmo en la rejilla de `cuantizar`, por el plan + por la venta = Δ u bit a bit", () => {
    let semilla = 3;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2000; i++) {
      const plan = Math.round(azar() * 100000);
      const real = Math.round(azar() * 100000);
      const ritmo = cuantizar(azar() * 100000);
      expect(ritmo - plan + (real - ritmo)).toBe(real - plan);
    }
  });
});

describe("SG9 y SG19 · revisión vigente y cobertura", () => {
  const REF = "ref";
  const GM = `${GEN_H}.${URB}`;
  const rev = (o: Partial<{ id: string; ambito: Ambito; clave: string; hasta_ventana: string; huella_cargas: string; diagnostico: DiagnosticoRevisable; created_at: string; proyeccion_id: string }>) => ({
    id: "r",
    proyeccion_id: REF,
    ambito: "gml" as Ambito,
    clave: POLOS,
    hasta_ventana: "2026-11",
    huella_cargas: "h1",
    diagnostico: "plan_inalcanzable" as DiagnosticoRevisable,
    created_at: "2026-12-01T10:00:00Z",
    ...o,
  });
  const polos = { referenciaId: REF, ambito: "gml" as const, clave: POLOS, diagnostico: "plan_inalcanzable" as const, ancestros: [{ ambito: "genero_mundo" as const, clave: GM }, { ambito: "genero" as const, clave: GEN_H }] };

  it("SG9: propia solo con la misma referencia, nodo, hasta_ventana y huella; manda la más reciente; otra ventana u otra huella reabren", () => {
    const a = rev({ id: "a" });
    const b = rev({ id: "b", created_at: "2026-12-02T10:00:00Z" });
    expect(revisionVigente([a, b], polos, "2026-11", "h1")?.revision.id).toBe("b");
    expect(revisionVigente([a], polos, "2026-12", "h1")).toBeNull();
    expect(revisionVigente([a], polos, "2026-11", "h2")).toBeNull();
    expect(revisionVigente([rev({ proyeccion_id: "otra" })], polos, "2026-11", "h1")).toBeNull();
    // Enero de Y+1 cambia k' pero no la ventana (hasta_ventana sigue en diciembre) ni la huella: no reabre.
    const dic = rev({ id: "d", hasta_ventana: "2026-12" });
    expect(revisionVigente([dic], polos, "2026-12", "h1")?.revision.id).toBe("d");
  });

  it("SG19: la del GM cubre a sus GML con el mismo diagnóstico, no a los de otro; la del género cubre a GM y GML; la del total no cubre", () => {
    const delGm = rev({ id: "gm", ambito: "genero_mundo", clave: GM });
    expect(revisionVigente([delGm], polos, "2026-11", "h1")).toEqual({ revision: delGm, heredada: true });
    expect(revisionVigente([delGm], { ...polos, diagnostico: "venta_floja" }, "2026-11", "h1")).toBeNull();
    const delGenero = rev({ id: "g", ambito: "genero", clave: GEN_H });
    expect(revisionVigente([delGenero], polos, "2026-11", "h1")?.revision.id).toBe("g");
    expect(revisionVigente([delGenero], { referenciaId: REF, ambito: "genero_mundo", clave: GM, diagnostico: "plan_inalcanzable", ancestros: [{ ambito: "genero", clave: GEN_H }] }, "2026-11", "h1")?.revision.id).toBe("g");
    const delTotal = rev({ id: "t", ambito: "total", clave: "total" });
    expect(revisionVigente([delTotal], polos, "2026-11", "h1")).toBeNull();
    // Otra ventana u otra huella en la del padre deja de cubrir.
    expect(revisionVigente([rev({ ambito: "genero_mundo", clave: GM, huella_cargas: "h2" })], polos, "2026-11", "h1")).toBeNull();
    // La propia manda sobre la heredada, aunque sea más antigua; empate de fecha entre padres: el nivel más cercano.
    const propia = rev({ id: "p", created_at: "2026-11-30T10:00:00Z" });
    expect(revisionVigente([delGm, propia], polos, "2026-11", "h1")).toEqual({ revision: propia, heredada: false });
    expect(revisionVigente([delGenero, delGm], polos, "2026-11", "h1")?.revision.id).toBe("gm");
    // Un nodo sin diagnóstico revisable no hereda.
    expect(revisionVigente([delGm], { ...polos, diagnostico: "en_linea" }, "2026-11", "h1")).toBeNull();
  });
});

describe("claves de nodo y enlace «Ajustar»", () => {
  it("claveDeNodo y nodoDeClave son inversas y validan la forma", () => {
    expect(claveDeNodo({ ambito: "total" })).toBe("total");
    expect(claveDeNodo({ ambito: "genero_mundo", genero_id: GEN_H, mundo_id: URB })).toBe(`${GEN_H}.${URB}`);
    expect(nodoDeClave("genero_mundo", `${GEN_H}.${URB}`)).toEqual({ genero_id: GEN_H, mundo_id: URB, gml_id: null });
    expect(nodoDeClave("gml", POLOS)).toEqual({ genero_id: null, mundo_id: null, gml_id: POLOS });
    expect(nodoDeClave("total", "otro")).toBeNull();
    expect(nodoDeClave("genero", "no-uuid")).toBeNull();
    expect(nodoDeClave("genero_mundo", GEN_H)).toBeNull();
  });

  it("§5.8: proyección en trabajo, pestaña línea y filtros según el ámbito; sin proyección en trabajo, null", () => {
    const nodo = { ambito: "gml" as const, genero_id: GEN_H, mundo_id: URB, gml_id: POLOS };
    const lineaId = LINEA_POLOS;
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId })).toBe(`/planificacion/proyeccion?proyeccion=${EN_TRABAJO}&pestana=linea&genero=${GEN_H}&mundo=${URB}&linea=${LINEA_POLOS}`);
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId, agrupacionMarcaId: "am" })).toContain("&agrupacion_marca=am");
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo: { ...nodo, ambito: "genero_mundo", gml_id: null }, lineaId: null })).toBe(`/planificacion/proyeccion?proyeccion=${EN_TRABAJO}&pestana=linea&genero=${GEN_H}&mundo=${URB}`);
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo: { ambito: "genero", genero_id: GEN_H, mundo_id: null, gml_id: null }, lineaId: null })).toBe(`/planificacion/proyeccion?proyeccion=${EN_TRABAJO}&pestana=linea&genero=${GEN_H}`);
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo: { ambito: "total", genero_id: null, mundo_id: null, gml_id: null }, lineaId: null })).toBe(`/planificacion/proyeccion?proyeccion=${EN_TRABAJO}&pestana=linea`);
    expect(enlaceAjustar({ proyeccionEnTrabajoId: null, nodo, lineaId })).toBeNull();
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId })).not.toContain("fila=");
  });

  it("§5.8: `linea=` es el linea_id del catálogo, nunca el id del GML; sin linea_id no hay enlace (con motivo)", () => {
    const nodo = { ambito: "gml" as const, genero_id: GEN_H, mundo_id: URB, gml_id: POLOS };
    expect(LINEA_POLOS).not.toBe(POLOS);
    const url = enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId: LINEA_POLOS }) ?? "";
    const q = new URL(url, "http://x").searchParams;
    expect(q.get("linea")).toBe(LINEA_POLOS);
    expect(url).not.toContain(POLOS);
    // Sin linea_id: ni un id falso (el del GML) ni un enlace a toda la familia; null y el motivo para el botón deshabilitado.
    expect(enlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId: null })).toBeNull();
    expect(motivoSinEnlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId: null, anio: 2026 })).toBe(MENSAJE_SIN_LINEA_ENLACE);
    expect(motivoSinEnlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo, lineaId: LINEA_POLOS, anio: 2026 })).toBeNull();
    expect(motivoSinEnlaceAjustar({ proyeccionEnTrabajoId: null, nodo, lineaId: LINEA_POLOS, anio: 2026 })).toBe("No hay una proyección en trabajo de 2026: crea una copia de la cerrada en Proyección para ajustar el plan.");
    // Los ámbitos de arriba no necesitan línea.
    expect(motivoSinEnlaceAjustar({ proyeccionEnTrabajoId: EN_TRABAJO, nodo: { ...nodo, ambito: "genero_mundo", gml_id: null }, lineaId: null, anio: 2026 })).toBeNull();
  });
});

describe("SG11 · esquemas", () => {
  const cuerpo = { referencia_id: "60000000-0000-4000-8000-000000000001", ambito: "gml", clave: POLOS, accion: "confirmar", nota: "El anual salió del crecimiento viejo", hasta_ventana: "2026-11", huella_cargas: "a".repeat(32) };

  it("confirmar exige nota de 10 caracteres o más (sin contar espacios de los bordes); ajustar no", () => {
    expect(revisarSchema.safeParse(cuerpo).success).toBe(true);
    const corta = revisarSchema.safeParse({ ...cuerpo, nota: "   corta    " });
    expect(corta.success).toBe(false);
    expect(corta.error?.issues[0].message).toBe(MENSAJE_NOTA_CORTA);
    expect(revisarSchema.safeParse({ ...cuerpo, nota: undefined }).success).toBe(false);
    expect(revisarSchema.safeParse({ ...cuerpo, accion: "ajustar", nota: undefined }).success).toBe(true);
  });

  it("el cuerpo no admite foto ni autor; mes y huella con su forma", () => {
    expect(revisarSchema.safeParse({ ...cuerpo, foto: {} }).success).toBe(false);
    expect(revisarSchema.safeParse({ ...cuerpo, usuario_nombre: "x" }).success).toBe(false);
    expect(revisarSchema.safeParse({ ...cuerpo, hasta_ventana: "2026-13" }).success).toBe(false);
    expect(revisarSchema.safeParse({ ...cuerpo, huella_cargas: "XYZ" }).success).toBe(false);
    expect(revisarSchema.safeParse({ ...cuerpo, nota: "x".repeat(501) }).success).toBe(false);
  });

  it("query: segmento red por defecto, mismas o un uuid; parámetros desconocidos rechazados; clave exige ámbito", () => {
    expect(seguimientoQuerySchema.parse({})).toEqual({ segmento: "red" });
    expect(seguimientoQuerySchema.safeParse({ segmento: "mismas" }).success).toBe(true);
    expect(seguimientoQuerySchema.safeParse({ segmento: "R511" }).success).toBe(false);
    expect(seguimientoQuerySchema.safeParse({ ref: "x" }).success).toBe(false);
    expect(detalleQuerySchema.safeParse({}).success).toBe(false);
    expect(revisionesQuerySchema.safeParse({ referencia: cuerpo.referencia_id, clave: POLOS }).success).toBe(false);
    expect(revisionesQuerySchema.safeParse({ referencia: cuerpo.referencia_id, ambito: "gml", clave: POLOS }).success).toBe(true);
  });
});

describe("§3.3 · referencia elegible, nota y ancestros", () => {
  const base = { estado: "archivada", cerrada_at: "2026-09-05T15:00:00.000Z", activo: true, anio: 2026, hastaPeriodo: "2026-08-01" };
  const a = { anioDefecto: 2026, kPrima: "2026-11" };

  it("cerrada o archivada, cerrada alguna vez, activa, del año de la por defecto y con ventana no vacía", () => {
    expect(referenciaElegible(base, a)).toBe(true);
    expect(referenciaElegible({ ...base, estado: "cerrada" }, a)).toBe(true);
    expect(referenciaElegible({ ...base, estado: "en_trabajo" }, a)).toBe(false);
    expect(referenciaElegible({ ...base, cerrada_at: null }, a)).toBe(false);
    expect(referenciaElegible({ ...base, activo: false }, a)).toBe(false);
    expect(referenciaElegible({ ...base, anio: 2025, hastaPeriodo: "2025-08-01" }, a)).toBe(false);
    // Ventana vacía: corte en k' o después.
    expect(referenciaElegible({ ...base, hastaPeriodo: "2026-11-01" }, a)).toBe(false);
    // Sin por defecto, el año de k'; el tope es diciembre de su año.
    expect(referenciaElegible(base, { anioDefecto: null, kPrima: "2026-11" })).toBe(true);
    expect(referenciaElegible({ ...base, hastaPeriodo: "2026-12-01" }, { anioDefecto: 2026, kPrima: "2027-02" })).toBe(false);
    expect(referenciaElegible({ ...base, hastaPeriodo: "2026-11-01" }, { anioDefecto: 2026, kPrima: "2027-02" })).toBe(true);
  });

  it("07k: una foto (archivada con `foto_motivo`) es elegible aunque nunca se haya cerrado; la viva no", () => {
    expect(referenciaElegible({ ...base, cerrada_at: null, foto_motivo: "mensual" }, a)).toBe(true);
    expect(referenciaElegible({ ...base, cerrada_at: null, foto_motivo: "aprobacion" }, a)).toBe(true);
    expect(referenciaElegible({ ...base, cerrada_at: null, foto_motivo: null }, a)).toBe(false);
    expect(referenciaElegible({ ...base, estado: "en_trabajo", cerrada_at: null, foto_motivo: null }, a)).toBe(false);
    // La ventana de una foto sigue la misma regla: corte en k' o después, no elegible.
    expect(referenciaElegible({ ...base, cerrada_at: null, foto_motivo: "mensual", hastaPeriodo: "2026-11-01" }, a)).toBe(false);
  });

  it("confirmar exige 10 caracteres sin contar los bordes; ajustar no", () => {
    expect(notaSuficiente("confirmar", "  123456789  ")).toBe(false);
    expect(notaSuficiente("confirmar", " 1234567890 ")).toBe(true);
    expect(notaSuficiente("confirmar", undefined)).toBe(false);
    expect(notaSuficiente("ajustar", null)).toBe(true);
  });

  it("ancestros (I7): GML → GM y género; GM → género; género y total, ninguno", () => {
    expect(ancestrosDe({ ambito: "gml", genero_id: GEN_H, mundo_id: URB })).toEqual([{ ambito: "genero_mundo", clave: `${GEN_H}.${URB}` }, { ambito: "genero", clave: GEN_H }]);
    expect(ancestrosDe({ ambito: "genero_mundo", genero_id: GEN_H, mundo_id: URB })).toEqual([{ ambito: "genero", clave: GEN_H }]);
    expect(ancestrosDe({ ambito: "genero", genero_id: GEN_H, mundo_id: null })).toEqual([]);
    expect(ancestrosDe({ ambito: "total", genero_id: null, mundo_id: null })).toEqual([]);
  });
});
