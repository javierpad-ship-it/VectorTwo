import { describe, expect, it } from "vitest";
import {
  antesDespues,
  armarPayload,
  comoResultadoDeshacer,
  huellaDePlan,
  jsonEstable,
  lotesDeCambios,
  microsDe,
  motivoDePieza,
  propuestasIaDeRehacer,
  rampaCambiada,
  rechazoDeshacer,
  resumenDelDeshacer,
  unidadesDeEvento,
  type CambioDeshacer,
  type PlanDeshacer,
  type UnidadPlan,
} from "@/lib/proyeccion/deshacer-reglas";
import type { Json } from "@/lib/supabase/database.types";

/**
 * 07k E2b, el plan PURO del deshacer (`deshacer-reglas.ts`): unidades y formas (§12.4.2), «antes» del primer cambio y «después» del último (M2), motivos
 * por pieza (R23: `cambiado_despues`, también A → B → A, el `evento_id` pisado sin cambio de valor —hallazgo 425— y la escalada reescrita por el cálculo
 * —I1—; `bajo_vendido` solo al restaurar una cifra del año en curso —M4—; `regla`), el criterio de la rampa (el de `cambioLaRampa`, QA E2a H3), la huella,
 * el payload de la 0057 y la traducción de sus códigos. Lo que se escribe (R17) lo prueban las rutas (`proyeccion.deshacer-rutas.test.ts`). Datos inventados.
 */

const EV = "e0000000-0000-4000-8000-000000000001";
const OTRO = "e0000000-0000-4000-8000-000000000002";
let n = 0;
const lado = (o: Record<string, Json>): Json => ({ decidido: null, origen: null, nota: null, crecimiento_pct: null, vigente: null, propuesta_al_decidir: null, decidido_por_id: null, decidido_por_nombre: null, decision_lote_id: null, ...o });
function cambio(o: Partial<CambioDeshacer> & { antes?: Json; despues?: Json }): CambioDeshacer {
  n += 1;
  return {
    id: `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    evento_id: EV,
    objetivo: "registro",
    fila_anio_id: "r1",
    proyeccion_tienda_id: null,
    anio: 2027,
    created_at: "2026-12-01T10:00:00.000001+00:00",
    clave: "|g||am",
    tienda_id: null,
    activo: true,
    ...o,
    antes: o.antes ?? lado({}),
    despues: o.despues ?? lado({}),
  };
}

describe("utilidades", () => {
  it("microsDe conserva los microsegundos (Date los corta) y ordena dentro del mismo milisegundo", () => {
    const a = microsDe("2026-12-01T10:00:00.123456+00:00");
    const b = microsDe("2026-12-01T10:00:00.123457+00:00");
    expect(b - a).toBe(1);
    expect(microsDe("2026-12-01T10:00:00Z")).toBe(Date.parse("2026-12-01T10:00:00Z") * 1000);
    expect(microsDe("2026-12-01T05:00:00.5-05:00")).toBe(Date.parse("2026-12-01T10:00:00Z") * 1000 + 500_000);
  });

  it("jsonEstable no depende del orden de las claves ni de las claves undefined", () => {
    expect(jsonEstable({ b: 1, a: [2, { d: null, c: 3 }], x: undefined })).toBe(jsonEstable({ a: [2, { c: 3, d: null }], b: 1 }));
  });

  it("M2: «antes» es el del primer cambio del evento y «después» el del último, por created_at con microsegundos", () => {
    const r = antesDespues([
      cambio({ created_at: "2026-12-01T10:00:00.000003+00:00", antes: lado({ decidido: 200 }), despues: lado({ decidido: 300, origen: "manual" }) }),
      cambio({ created_at: "2026-12-01T10:00:00.000001+00:00", antes: lado({ decidido: 100, origen: "manual" }), despues: lado({ decidido: 200, origen: "manual" }) }),
    ]);
    expect(r?.antes.decidido).toBe(100);
    expect(r?.despues.decidido).toBe(300);
    expect(r?.ultimo).toBe("2026-12-01T10:00:00.000003+00:00");
    expect(antesDespues([])).toBeNull();
  });

  it("lotes de «antes» y trazas guardadas de un deshacer (lo que el servicio lee antes de planificar)", () => {
    expect(lotesDeCambios([cambio({ antes: lado({ decision_lote_id: "L2" }) }), cambio({ antes: lado({ decision_lote_id: "L1" }) }), cambio({ antes: lado({ decision_lote_id: "L2" }) }), cambio({})])).toEqual(["L1", "L2"]);
    expect(propuestasIaDeRehacer({ tipo: "deshacer", resumen: { trazas: [{ fila_anio_id: "r1", decision_ia_fila_id: "ia1" }, { fila_anio_id: "r2" }] } })).toEqual(["ia1"]);
    expect(propuestasIaDeRehacer({ tipo: "decision", resumen: { trazas: [{ fila_anio_id: "r1", decision_ia_fila_id: "ia1" }] } })).toEqual([]);
  });
});

describe("§12.4.2: unidades y formas", () => {
  const ev = (tipo: string, resumen: Json = {}) => ({ id: EV, tipo, lote_id: null, resumen });

  it("base: una unidad por registro de fila base", () => {
    const u = unidadesDeEvento(ev("decision"), [cambio({ fila_anio_id: "r1", anio: 2026 }), cambio({ fila_anio_id: "r2", anio: 2027 })]);
    expect(u.map((x) => [x.forma, x.registros, x.anio])).toEqual([
      ["base", ["r1"], 2026],
      ["base", ["r2"], 2027],
    ]);
  });

  it("decision_tienda → reescalar, con el año menor que toca", () => {
    const u = unidadesDeEvento(ev("decision_tienda"), [
      cambio({ objetivo: "total_tienda", fila_anio_id: null, proyeccion_tienda_id: "t27", anio: 2027, tienda_id: "T1", antes: lado({ decidido: 500, origen: "manual" }) }),
      cambio({ objetivo: "total_tienda", fila_anio_id: null, proyeccion_tienda_id: "t26", anio: 2026, tienda_id: "T1" }),
    ]);
    expect(u).toEqual([{ forma: "reescalar", clave: null, tienda_id: "T1", anio: 2026, registros: [], totales: ["t27", "t26"] }]);
  });

  it("fila de tienda: mover si el total cambió y tenía cifra; reescalar si no la tenía; fila_tienda si el total no cambió", () => {
    const fila = cambio({ fila_anio_id: "f1", tienda_id: "T1", anio: 2027 });
    const total = (antes: number | null) => cambio({ objetivo: "total_tienda", fila_anio_id: null, proyeccion_tienda_id: "t27", tienda_id: "T1", anio: 2027, antes: lado({ decidido: antes, origen: antes === null ? null : "manual" }) });
    expect(unidadesDeEvento(ev("decision"), [fila, total(900)])[0].forma).toBe("mover");
    expect(unidadesDeEvento(ev("decision"), [fila, total(null)])[0].forma).toBe("reescalar");
    expect(unidadesDeEvento(ev("decision"), [fila])[0]).toMatchObject({ forma: "fila_tienda", registros: ["f1"], totales: [] });
  });

  it("un rehacer usa la forma guardada en el resumen del deshacer, no la vuelve a adivinar", () => {
    const fila = cambio({ fila_anio_id: "f1", tienda_id: "T1", anio: 2027 });
    const total = cambio({ objetivo: "total_tienda", fila_anio_id: null, proyeccion_tienda_id: "t27", tienda_id: "T1", anio: 2027, antes: lado({ decidido: null }) });
    const u = unidadesDeEvento(ev("deshacer", { unidades: [{ forma: "mover", anio: 2027, clave: null, tienda_id: "T1" }] }), [fila, total]);
    // Con «mover» guardado pero sin cifra de antes en el total, no puede moverse: queda reescalar (defensivo).
    expect(u[0].forma).toBe("reescalar");
    const total2 = cambio({ objetivo: "total_tienda", fila_anio_id: null, proyeccion_tienda_id: "t27", tienda_id: "T1", anio: 2027, antes: lado({ decidido: 700, origen: "manual" }) });
    expect(unidadesDeEvento(ev("deshacer", { unidades: [{ forma: "reescalar", anio: 2027, clave: null, tienda_id: "T1" }] }), [fila, total2])[0].forma).toBe("reescalar");
  });
});

describe("R23: motivos por pieza", () => {
  const actual = (o: Partial<Parameters<typeof motivoDePieza>[0]["actual"]> = {}) => ({
    decidido: 300,
    origen: "manual",
    nota: null,
    crecimiento_pct: null,
    vendido: 0,
    decidido_por_nombre: "Ana",
    decidido_at: "2026-12-01T10:00:00Z",
    ...o,
  });
  const propio = cambio({ created_at: "2026-12-01T10:00:00.000005+00:00", antes: lado({ decidido: 100, origen: "manual" }), despues: lado({ decidido: 300, origen: "manual" }) });
  const ladoPropio = antesDespues([propio]) as NonNullable<ReturnType<typeof antesDespues>>;
  const motivo = (o: Partial<Parameters<typeof motivoDePieza>[0]> = {}) =>
    motivoDePieza({
      objetivo: "registro",
      actual: actual(),
      lado: ladoPropio,
      historial: [propio],
      eventoId: EV,
      anio: 2027,
      anioEnCurso: 2026,
      cifraRestaurada: 100,
      regla: null,
      nombreDeEvento: (id) => (id === OTRO ? "Luis" : null),
      ...o,
    });

  it("sigue como lo dejó el evento y sin cambio posterior: se restaura", () => {
    expect(motivo()).toBeNull();
  });

  it("cambio posterior de otro evento (por created_at con microsegundos): cambiado_despues con quién y cuándo", () => {
    const despues = cambio({ evento_id: OTRO, created_at: "2026-12-01T10:00:00.000006+00:00" });
    expect(motivo({ historial: [propio, despues] })).toMatchObject({ motivo: "cambiado_despues", por: "Luis", cuando: despues.created_at });
    // Un cambio de otro evento ANTERIOR al último del evento no cuenta.
    expect(motivo({ historial: [propio, cambio({ evento_id: OTRO, created_at: "2026-12-01T10:00:00.000004+00:00" })] })).toBeNull();
  });

  it("A → B → A: la decisión de hoy es la que dejó el evento, pero hubo cambios después → no se restaura", () => {
    const b = cambio({ evento_id: OTRO, created_at: "2026-12-01T10:00:01+00:00", antes: lado({ decidido: 300, origen: "manual" }), despues: lado({ decidido: 400, origen: "manual" }) });
    const a = cambio({ evento_id: null, created_at: "2026-12-01T10:00:02+00:00", antes: lado({ decidido: 400, origen: "manual" }), despues: lado({ decidido: 300, origen: "manual" }) });
    expect(motivo({ historial: [propio, b, a] })).toMatchObject({ motivo: "cambiado_despues", por: null, cuando: a.created_at });
  });

  it("hallazgo 425: otra decisión de la tienda pisó el evento_id sin cambiar el valor (no deja cambio): se restaura", () => {
    expect(motivo({ actual: actual({ decidido_por_nombre: "Luis" }) })).toBeNull();
  });

  it("sin cambio registrado pero la decisión de hoy es otra: cambiado_despues («ya no es la que dejó este cambio»)", () => {
    expect(motivo({ actual: actual({ decidido: 350 }) })).toMatchObject({ motivo: "cambiado_despues", texto: "Su decisión ya no es la que dejó este cambio." });
    expect(motivo({ actual: actual({ nota: "otra" }) })?.motivo).toBe("cambiado_despues");
  });

  it("I1: si el evento la dejó escalada, el cálculo puede reescribir la cifra sin cambiar el origen: se restaura", () => {
    const escalada = cambio({ created_at: "2026-12-01T10:00:00.000005+00:00", antes: lado({ decidido: 100, origen: "manual" }), despues: lado({ decidido: 300, origen: "escalada" }) });
    const l = antesDespues([escalada]) as NonNullable<ReturnType<typeof antesDespues>>;
    expect(motivo({ lado: l, historial: [escalada], actual: actual({ decidido: 333, origen: "escalada" }) })).toBeNull();
    expect(motivo({ lado: l, historial: [escalada], actual: actual({ decidido: 333, origen: "manual" }) })?.motivo).toBe("cambiado_despues");
  });

  it("M4: bajo_vendido solo al restaurar una cifra del año en curso por debajo de lo vendido de hoy; no al volver a «sin decidir»", () => {
    expect(motivo({ anio: 2026, cifraRestaurada: 100, actual: actual({ vendido: 150 }) })).toMatchObject({ motivo: "bajo_vendido" });
    expect(motivo({ anio: 2026, cifraRestaurada: null, actual: actual({ vendido: 150 }) })).toBeNull();
    expect(motivo({ anio: 2027, cifraRestaurada: 100, actual: actual({ vendido: 150 }) })).toBeNull();
  });

  it("regla: el rechazo de M7 que calcula quien llama, después de los demás motivos", () => {
    expect(motivo({ regla: { status: 409, codigo: "x", mensaje: "No se puede." } })).toEqual({ motivo: "regla", texto: "No se puede.", por: null, cuando: null });
  });
});

describe("la rampa (decisión 428 con el criterio de cambioLaRampa, QA E2a H3)", () => {
  it("con rampa_antes en el resumen: cambió solo si rampa_despues no es null; sin esas claves (E1): rampa: true", () => {
    expect(rampaCambiada({ tipo: "decision_tienda", resumen: { rampa: true, rampa_antes: [1], rampa_despues: [0.5, 1] } })).toBe(true);
    expect(rampaCambiada({ tipo: "decision_tienda", resumen: { rampa: true, rampa_antes: [1], rampa_despues: null } })).toBe(false);
    expect(rampaCambiada({ tipo: "decision_tienda", resumen: { rampa: true, rampa_antes: null } })).toBe(false);
    expect(rampaCambiada({ tipo: "decision_tienda", resumen: { rampa: true } })).toBe(true);
    expect(rampaCambiada({ tipo: "decision_tienda", resumen: { rampa: false } })).toBe(false);
    expect(rampaCambiada({ tipo: "decision", resumen: { rampa: true } })).toBe(false);
  });
});

describe("huella, resumen y payload de la 0057", () => {
  const unidad = (decidido_at: string): UnidadPlan => ({
    forma: "base",
    clave: "|g||am",
    tienda_id: null,
    anio: 2027,
    registros: ["r1"],
    totales: [],
    nombre: "DENIM · 2027",
    api: { forma: "base", clave: "|g||am", tienda_id: null, anio: 2027, nombre: "DENIM · 2027", registros: [], total_tienda: null, reescala_filas: 0 },
    no: null,
    registrosPayload: [
      {
        id: "r1",
        restaura: true,
        esperado: { updated_at: "2026-12-01T10:00:00.123456+00:00", decision: { decidido: 300, origen: "manual", nota: null, crecimiento_pct: null, compara_decidido: true } },
        set: { decidido: 100, origen: "manual", decidido_at },
      },
      { id: "r0", restaura: false, esperado: { updated_at: "2026-12-01T10:00:00.1+00:00" }, set: { propuesto: 50 } },
    ],
    tiendasPayload: [],
    finales: [],
    trazas: [],
    delta: new Map([[2027, -200]]),
  });

  it("la huella no depende de decidido_at (la hora del deshacer) y sí de lo demás", () => {
    const base = { eventoId: EV, calculado_at: "2026-11-01T09:00:00.654321+00:00", hasta_periodo: "2026-09-01" };
    const h1 = huellaDePlan({ ...base, unidades: [unidad("2026-12-09T10:00:00Z")] });
    expect(huellaDePlan({ ...base, unidades: [unidad("2026-12-09T10:05:00Z")] })).toBe(h1);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaDePlan({ ...base, calculado_at: "2026-11-01T09:00:00.654322+00:00", unidades: [unidad("x")] })).not.toBe(h1);
  });

  const plan = (trazas: number): PlanDeshacer => {
    const u = unidad("2026-12-09T10:00:00Z");
    return {
      sin_cambios: false,
      rampa_cambiada: false,
      es_rehacer: false,
      unidades: [u],
      restaurables: [u.api as NonNullable<UnidadPlan["api"]>],
      no_restaurables: [],
      registros: u.registrosPayload,
      tiendas: [],
      finales: [{ tienda_id: "T1", anio: 2027, forma: "reescalar", decidido: null, suma_fijadas: 0, suma_vigente: 10 }],
      trazas: Array.from({ length: trazas }, (_, i) => ({ fila_anio_id: `r${i}-0000-4000-8000-000000000000`, decision_ia_fila_id: `ia${i}-0000-4000-8000-000000000000` })),
      resumen: { registros: 1, tiendas: 0, delta_por_anio: [{ anio: 2027, delta_u: -200 }] },
      huella: "a".repeat(64),
    };
  };

  it("payload: evento con resumen.huella y unidades; calculado_at siempre presente; decision solo en lo que se restaura; set en toda pieza", () => {
    const p = armarPayload(plan(1), { proyeccion_id: "P", evento_id: EV, perfil_id: "U", nota: null, calculado_at: null, hasta_periodo: "2026-09-01" }) as Record<string, Record<string, Json>>;
    expect(p.evento).toMatchObject({ proyeccion_id: "P", deshace_evento_id: EV, perfil_id: "U", nota: null });
    expect(p.evento.resumen).toMatchObject({ huella: "a".repeat(64), unidades: [{ forma: "base", anio: 2027, clave: "|g||am", tienda_id: null }], trazas: [{ fila_anio_id: "r0-0000-4000-8000-000000000000" }] });
    expect(p.esperado_proyeccion).toEqual({ calculado_at: null, hasta_periodo: "2026-09-01" });
    expect("calculado_at" in p.esperado_proyeccion).toBe(true);
    const regs = p.registros as unknown as { id: string; restaura: boolean; esperado: Record<string, Json>; set: Record<string, Json> }[];
    expect(regs[0].esperado).toHaveProperty("decision");
    expect(regs[1].esperado).not.toHaveProperty("decision");
    expect(regs[1].esperado.updated_at).toBe("2026-12-01T10:00:00.1+00:00");
    expect(regs.every((r) => typeof r.set === "object")).toBe(true);
    expect(p.finales).toEqual([{ tienda_id: "T1", anio: 2027, forma: "reescalar", decidido: null, suma_fijadas: 0, suma_vigente: 10 }]);
  });

  it("el resumen cabe en los 12 KB del check: si las trazas no caben, se guarda sin ellas", () => {
    expect(resumenDelDeshacer(plan(3)).trazas).toHaveLength(3);
    const grande = resumenDelDeshacer(plan(400));
    expect(grande.trazas).toBeUndefined();
    expect(Buffer.byteLength(JSON.stringify(grande), "utf8")).toBeLessThan(12_000);
  });
});

describe("§12.2.1: los códigos de la función", () => {
  it("DE001 a DE009, 40P01 y 55P03 → respuesta; el resto, null (lo traduce traducirErrorDb)", () => {
    const t = (c: string) => {
      const r = rechazoDeshacer(c);
      return r ? [r.status, r.codigo, r.registrar] : null;
    };
    expect(t("DE001")).toEqual([500, "payload_invalido", true]);
    expect(t("DE002")).toEqual([409, "no_es_viva", false]);
    expect(t("DE003")).toEqual([409, "calculo_en_curso", false]);
    expect(t("DE004")).toEqual([409, "no_deshacible", false]);
    expect(t("DE005")).toEqual([409, "ya_deshecho", false]);
    expect(t("DE006")).toEqual([409, "datos_cambiaron", false]);
    expect(t("DE007")).toEqual([500, "meses_descuadrados", true]);
    expect(t("DE008")).toEqual([403, "perfil_no_valido", false]);
    expect(t("DE009")).toEqual([500, "tienda_descuadrada", true]);
    expect(t("40P01")).toEqual([409, "operacion_cruzada", false]);
    expect(t("55P03")).toEqual([409, "operacion_cruzada", false]);
    expect(t("23505")).toBeNull();
  });

  it("la salida { evento_id, repetida, registros, tiendas }", () => {
    expect(comoResultadoDeshacer({ evento_id: EV, repetida: false, registros: 3, tiendas: 1 })).toEqual({ evento_id: EV, repetida: false, registros: 3, tiendas: 1 });
    expect(comoResultadoDeshacer({ evento_id: EV })).toBeNull();
    expect(comoResultadoDeshacer(null)).toBeNull();
  });
});
