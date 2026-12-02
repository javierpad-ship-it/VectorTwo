import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  autoresMesaCopiada,
  clasificarManual,
  escritoresMesaEnOrigen,
  escriturasPosterioresQueBloquean,
  esMesaCopiada,
  MENSAJES_ESCRITURA,
  traducirCodigoMesa,
  type EscriturasOrigen,
  type RegistroEscritura,
} from "../src/lib/mesa/escritura";
import { autoresDecisionDe, payloadTiendaDecision, type FilaConAnios } from "../src/lib/proyeccion/persistencia";
import type { TiendaModelo } from "../src/lib/proyeccion/tipos";

/**
 * Recheck de QA de 07j E2: H1 (`mesa_copiada` alcanzable con una copia real: la copia conserva la firma y cuenta quien escribió la lámina en el
 * origen), H2 (no se deshace una escritura vieja con otra posterior viva sobre la misma lámina), H3 (la nota de la mesa en los totales de tienda) y
 * H4 (lo verifica la integración). Cifras e ids inventados.
 */

const NOTA = "Mesa de decisión 2027 · Polos · escrita por Planner";
const COPIA = { creada_at: "2026-12-02T10:00:00.000000+00:00" };

describe("H1 · escritoresMesaEnOrigen", () => {
  const e: EscriturasOrigen = {
    lotes: [
      { id: "m1", tipo: "mesa", deshace_lote_id: null, created_at: "2026-12-01T09:00:00.000000+00:00", perfil_id: "planner" },
      { id: "m2", tipo: "mesa", deshace_lote_id: null, created_at: "2026-12-01T09:30:00.000000+00:00", perfil_id: "otro" },
      { id: "r2", tipo: "revertir_mesa", deshace_lote_id: "m2", created_at: "2026-12-01T09:40:00.000000+00:00", perfil_id: "otro" },
      { id: "m3", tipo: "mesa", deshace_lote_id: null, created_at: "2026-12-02T11:00:00.000000+00:00", perfil_id: "tarde" },
      { id: "m4", tipo: "mesa", deshace_lote_id: null, created_at: "2026-12-01T08:00:00.000000+00:00", perfil_id: "adopta" },
      { id: "m5", tipo: "mesa", deshace_lote_id: null, created_at: "2026-12-01T08:30:00.000000+00:00", perfil_id: "deshecho_despues" },
      { id: "r5", tipo: "revertir_mesa", deshace_lote_id: "m5", created_at: "2026-12-02T12:00:00.000000+00:00", perfil_id: "x" },
    ],
    lineas: [
      { lote_id: "m1", resultado: "escrita", decisiones_lamina: { lamina_id: "L1", anio: 2026 } },
      { lote_id: "m1", resultado: "escrita_parcial", decisiones_lamina: { lamina_id: "L2", anio: 2026 } },
      { lote_id: "m1", resultado: "escrita", decisiones_lamina: { lamina_id: "L9", anio: 2025 } },
      { lote_id: "m2", resultado: "escrita", decisiones_lamina: { lamina_id: "L1", anio: 2026 } },
      { lote_id: "m3", resultado: "escrita", decisiones_lamina: { lamina_id: "L1", anio: 2026 } },
      { lote_id: "m4", resultado: "adoptada", decisiones_lamina: { lamina_id: "L1", anio: 2026 } },
      { lote_id: "m5", resultado: "escrita", decisiones_lamina: { lamina_id: "L3", anio: 2026 } },
    ],
  };
  const m = escritoresMesaEnOrigen(e, 2026, COPIA.creada_at);
  it("cuenta lo escrito (también a medias) antes de la copia, del año, no deshecho antes de copiar", () => {
    expect([...(m.get("L1") ?? [])]).toEqual(["planner"]);
    expect([...(m.get("L2") ?? [])]).toEqual(["planner"]);
    // Deshecho DESPUÉS de copiar: lo copiado sí era lo de la mesa.
    expect([...(m.get("L3") ?? [])]).toEqual(["deshecho_despues"]);
  });
  it("no cuenta un lote deshecho antes de la copia, uno posterior a la copia, una adopción ni otro año", () => {
    expect(m.get("L1")?.has("otro")).toBe(false);
    expect(m.get("L1")?.has("tarde")).toBe(false);
    expect(m.get("L1")?.has("adopta")).toBe(false);
    expect(m.has("L9")).toBe(false);
  });
  it("autoresMesaCopiada une aprobaciones y escritores", () => {
    expect([...autoresMesaCopiada(["admin"], m.get("L1"))].sort()).toEqual(["admin", "planner"]);
    expect([...autoresMesaCopiada(["admin"], undefined)]).toEqual(["admin"]);
  });
});

describe("H1 · esMesaCopiada y clasificarManual con un planner que escribió una lámina que aprobó otra persona", () => {
  const base: RegistroEscritura = {
    id: "r1",
    fila_id: "f1",
    clave: "|g1||a1",
    gml_id: "g1",
    agrupacion_marca_id: "a1",
    tienda_id: null,
    anio: 2027,
    vendido: 0,
    propuesto: 100,
    decidido: 120,
    vigente: 120,
    origen: "manual",
    decision_lote_id: null,
    decision_ia_fila_id: null,
    decidido_por_id: "planner",
    decidido_por_nombre: "Planner",
    decidido_at: "2026-12-01T09:00:00.000000+00:00",
    nota: NOTA,
    updated_at: "2026-12-02T10:00:01.000000+00:00",
  };
  it("autor = escritor del origen: copiada; solo con aprobaciones de otra persona: no", () => {
    expect(esMesaCopiada(base, new Set(["admin", "planner"]), COPIA)).toBe(true);
    expect(esMesaCopiada(base, new Set(["admin"]), COPIA)).toBe(false);
  });
  it("sin firma (lo que dejaba la copia antes del arreglo), decidido después de copiar o sin la nota: no", () => {
    expect(esMesaCopiada({ ...base, decidido_por_id: null }, new Set(["planner"]), COPIA)).toBe(false);
    expect(esMesaCopiada({ ...base, decidido_at: "2026-12-02T10:30:00.000000+00:00" }, new Set(["planner"]), COPIA)).toBe(false);
    expect(esMesaCopiada({ ...base, nota: "a mano" }, new Set(["planner"]), COPIA)).toBe(false);
    expect(esMesaCopiada(base, new Set(["planner"]), null)).toBe(false);
  });
  it("clasificarManual: otro planner que simula ve la fila como mesa_copiada, no ajena", () => {
    const m = clasificarManual([base], new Map([["r1", 150]]), "otro-planner", new Set(["admin", "planner"]), COPIA);
    expect(m).toMatchObject({ propias: 0, mesa_copiada: 1, ajenas: [] });
  });
});

describe("H1 · la copia conserva la firma de la decisión", () => {
  const fila = (clave: string, anios: { anio: number; decidido: number | null; decidido_por_id: string | null }[]) =>
    ({ clave, proyeccion_fila_anios: anios }) as unknown as FilaConAnios;
  it("autoresDecisionDe: registros y totales de tienda decididos con firma", () => {
    const a = autoresDecisionDe(
      [fila("k1", [{ anio: 2026, decidido: 10, decidido_por_id: "p1" }, { anio: 2027, decidido: null, decidido_por_id: null }]), fila("k2", [{ anio: 2027, decidido: 5, decidido_por_id: null }])],
      [
        { tienda_id: "T1", anio: 2027, decidido: 300, decidido_por_id: "p2" },
        { tienda_id: "T2", anio: 2027, decidido: null, decidido_por_id: "p3" },
      ]
    );
    expect([...a.filas]).toEqual([["k1#2026", "p1"]]);
    expect([...a.tiendas]).toEqual([["T1#2027", "p2"]]);
  });
  it("payloadTiendaDecision: con autor lo escribe; sin cifra decidida, null; sin pasarlo, no toca la columna", () => {
    const t = { tienda_id: "T1", anio: 2027, decidido: 300, origen: "manual", nota: NOTA, decidido_por_nombre: "Planner", decidido_at: "2026-12-01T09:00:00Z" } as unknown as TiendaModelo;
    expect(payloadTiendaDecision("p", t, "planner")).toMatchObject({ decidido_por_id: "planner" });
    expect(payloadTiendaDecision("p", { ...t, decidido: null } as TiendaModelo, "planner")).toMatchObject({ decidido_por_id: null });
    expect("decidido_por_id" in payloadTiendaDecision("p", t)).toBe(false);
  });
  it("crearProyeccion({copiar_de}) pasa la firma del origen (servicio.ts)", () => {
    const s = readFileSync("src/lib/proyeccion/servicio.ts", "utf8");
    expect(s).toMatch(/autores = autoresDecisionDe\(f\.data, t\.data\)/);
    expect(s).toMatch(/payloadTiendaDecision\(proyeccionId, t, autoresCopiados\?\.tiendas\.get/);
  });
});

describe("H2 · escriturasPosterioresQueBloquean", () => {
  const lotes = [
    { id: "a1", tipo: "mesa", confirmacion_id: "A", created_at: "2026-12-01T09:00:00.000000+00:00" },
    { id: "b1", tipo: "mesa", confirmacion_id: "B", created_at: "2026-12-01T10:00:00.000000+00:00" },
    { id: "c1", tipo: "mesa", confirmacion_id: "C", created_at: "2026-12-01T08:00:00.000000+00:00" },
  ];
  const lineas = [
    { lote_id: "a1", resultado: "escrita_parcial", decisiones_lamina: { lamina_id: "L1" } },
    { lote_id: "a1", resultado: "escrita", decisiones_lamina: { lamina_id: "L2" } },
    { lote_id: "b1", resultado: "escrita", decisiones_lamina: { lamina_id: "L1" } },
    { lote_id: "c1", resultado: "escrita", decisiones_lamina: { lamina_id: "L2" } },
  ];
  it("una escritura posterior viva que completó una lámina bloquea; la anterior no", () => {
    expect(escriturasPosterioresQueBloquean({ lotes, lineas, deshechos: new Set() }, ["a1"], "A")).toEqual(["L1"]);
  });
  it("si la posterior ya se deshizo, se puede; la propia confirmación no cuenta; otra lámina no cuenta", () => {
    expect(escriturasPosterioresQueBloquean({ lotes, lineas, deshechos: new Set(["b1"]) }, ["a1"], "A")).toEqual([]);
    expect(escriturasPosterioresQueBloquean({ lotes, lineas, deshechos: new Set() }, ["a1"], "B")).toEqual([]);
    expect(escriturasPosterioresQueBloquean({ lotes, lineas: lineas.filter((l) => l.lote_id !== "b1"), deshechos: new Set() }, ["a1"], "A")).toEqual([]);
  });
  it("una adopción posterior también bloquea; una línea sin_cambios no", () => {
    const adop = [...lineas.filter((l) => l.lote_id !== "b1"), { lote_id: "b1", resultado: "adoptada", decisiones_lamina: { lamina_id: "L2" } }];
    expect(escriturasPosterioresQueBloquean({ lotes, lineas: adop, deshechos: new Set() }, ["a1"], "A")).toEqual(["L2"]);
    const sc = [...lineas.filter((l) => l.lote_id !== "b1"), { lote_id: "b1", resultado: "sin_cambios", decisiones_lamina: { lamina_id: "L2" } }];
    expect(escriturasPosterioresQueBloquean({ lotes, lineas: sc, deshechos: new Set() }, ["a1"], "A")).toEqual([]);
  });
  it("MD005 escritura_posterior_sin_deshacer → 409 con mensaje claro; las demás MD005 siguen en no_revertible", () => {
    expect(traducirCodigoMesa("MD005", "no_revertible: escritura_posterior_sin_deshacer", { rol: "planner" })).toEqual({
      status: 409,
      codigo: "escritura_posterior_sin_deshacer",
      mensaje: MENSAJES_ESCRITURA.escritura_posterior_sin_deshacer,
    });
    expect(traducirCodigoMesa("MD005", "no_revertible: tanda_posterior_sin_deshacer", { rol: "planner" })?.codigo).toBe("no_revertible");
    expect(MENSAJES_ESCRITURA.escritura_posterior_sin_deshacer).toMatch(/Deshaz primero la escritura más reciente/);
  });
});

describe("H3 · el total de tienda editado a mano no conserva la nota de la mesa", () => {
  it("servicio-edicion aplica notaTrasEdicionManual al total y no arrastra la nota de la mesa al moverlo desde una fila", () => {
    const s = readFileSync("src/lib/proyeccion/servicio-edicion.ts", "utf8");
    expect(s).toMatch(/nota: notaTrasEdicionManual\(\{ anterior: fila\.nota, pedida: cuerpo\.nota, volver, soloCrecimiento: soloRampa \}\)/);
    expect(s).toMatch(/notaMoverTotal\(esNotaMesa\(filaTienda\.nota\) \? null : filaTienda\.nota, linea\)/);
    expect(s).not.toMatch(/nota: cuerpo\.nota === undefined \? fila\.nota : cuerpo\.nota/);
  });
});
