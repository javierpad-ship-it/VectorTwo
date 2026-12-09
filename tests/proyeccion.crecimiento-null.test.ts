import { describe, expect, it } from "vitest";
import { aplicarDecision, registroDe } from "@/lib/proyeccion/decision";
import { CTX_MODELO, filaModelo, Y1 } from "./aprobacion.fixture";

/**
 * QA E2a (bug de antes de E2a, commit 00ad512c): un PUT con `crecimiento_pct: null` debe QUITAR el crecimiento propio de la fila en `Y+1`. Antes,
 * `aplicarDecision` ponía `previa.crecimiento_pct = null`, `armarRegistro` lo leía como «sin dato» (`previa?.crecimiento_pct ?? base.crecimiento_pct`) y
 * recuperaba el viejo, y `recalcularBaseSiguiente` rehacía la propuesta con él: `{ con20: { crec: 20, prop: 12000 }, trasNull: { crec: 20, prop: 12000 } }`.
 * Datos sintéticos (`aprobacion.fixture`: crecimiento por defecto 8 %).
 */
describe("aplicarDecision · crecimiento_pct: null quita el crecimiento propio", () => {
  const f0 = filaModelo({ clave: "x", propuestoY: 10000 });
  const defecto = registroDe(f0, Y1)!;
  const con20 = aplicarDecision(f0, [], Y1, { decidido: null, origen: "manual", crecimiento_pct: 20 }, CTX_MODELO);
  const r20 = registroDe(con20, Y1)!;

  it("punto de partida: sin crecimiento propio la propuesta usa el de la proyección; con 20 % sube", () => {
    expect(defecto.crecimiento_pct).toBeNull();
    expect(r20.crecimiento_pct).toBe(20);
    expect(r20.propuesto).toBe(12000);
    expect(r20.propuesto).toBeGreaterThan(defecto.propuesto ?? 0);
  });

  it("sin decidir: tras `null`, sin crecimiento propio y la propuesta vuelve a la del crecimiento de la proyección", () => {
    const r = registroDe(aplicarDecision(con20, [], Y1, { decidido: null, origen: "manual", crecimiento_pct: null }, CTX_MODELO), Y1)!;
    expect(r.crecimiento_pct).toBeNull();
    expect(r.propuesto).toBe(defecto.propuesto);
    expect(r.decidido).toBeNull();
    expect(r.vigente).toBe(defecto.propuesto);
  });

  it("decidida a mano: quitar el crecimiento conserva la decisión y rehace solo la propuesta", () => {
    const decidida = aplicarDecision(con20, [], Y1, { decidido: 11500, origen: "manual", crecimiento_pct: 20 }, CTX_MODELO);
    const r = registroDe(aplicarDecision(decidida, [], Y1, { decidido: 11500, origen: "manual", crecimiento_pct: null }, CTX_MODELO), Y1)!;
    expect(r.crecimiento_pct).toBeNull();
    expect(r.propuesto).toBe(defecto.propuesto);
    expect(r.decidido).toBe(11500);
    expect(r.vigente).toBe(11500);
  });

  it("`undefined` (no viene en el cuerpo) conserva el crecimiento propio", () => {
    const r = registroDe(aplicarDecision(con20, [], Y1, { decidido: null, origen: "manual" }, CTX_MODELO), Y1)!;
    expect(r.crecimiento_pct).toBe(20);
    expect(r.propuesto).toBe(12000);
  });
});
