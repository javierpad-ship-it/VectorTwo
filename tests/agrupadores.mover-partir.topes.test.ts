import { describe, expect, it, vi } from "vitest";

// El tope de asignaciones por movimiento (2000) se baja a 1 SOLO en este archivo: armar 2001 asignaciones reales no prueba nada más que la
// comparación, y el resto de la regla es la misma. El valor real se comprueba abajo con el módulo sin tocar (`importActual`).
vi.mock("@/lib/compras/agrupadores/tipos", async (original) => ({ ...(await original<typeof import("@/lib/compras/agrupadores/tipos")>()), MAX_ITEMS_MOVIMIENTO: 1 }));

const { planMoverOc } = await import("@/lib/compras/agrupadores/mover-partir");
const { moverOcSchema } = await import("@/lib/compras/agrupadores/esquemas");
const { ESTADO_HTTP_ERROR_AGRUPADOR, MENSAJE_ERROR_AGRUPADOR } = await import("@/lib/compras/agrupadores/tipos-api");
const { COMPRA_M, EMBARQUE_M, ctxM } = await import("./agrupadores.mover-partir.fixture");

/**
 * 08m · topes de «Mover OC» (QA): `MAX_OCS_MOVER` = 200 OCs por pedido (zod, `400`) y `demasiadas_asignaciones` cuando las asignaciones que
 * derivan de las OCs pasan de `MAX_ITEMS_MOVIMIENTO` (2000; `409` con su texto). Casos sintéticos de §5.1.
 */

const uuid = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const cuerpo = (compras: string[]) => ({ revision: 3, compras, embarque_destino_id: EMBARQUE_M.e270201, revision_destino: 3, paquete_destino_id: null, causa: "naviera", motivo: "La naviera cambió el buque" });

describe("topes de Mover OC", () => {
  it("los valores reales: 200 OCs por vez y 2000 asignaciones por movimiento", async () => {
    const real = await vi.importActual<typeof import("@/lib/compras/agrupadores/tipos")>("@/lib/compras/agrupadores/tipos");
    expect(real.MAX_OCS_MOVER).toBe(200);
    expect(real.MAX_ITEMS_MOVIMIENTO).toBe(2000);
  });

  it("MAX_OCS_MOVER · 200 OCs pasan el esquema; 201 dan 400 con «Se admiten hasta 200 OC por vez.»", () => {
    const doscientas = Array.from({ length: 200 }, (_, i) => uuid(i + 1));
    expect(moverOcSchema.safeParse(cuerpo(doscientas)).success).toBe(true);
    const r = moverOcSchema.safeParse(cuerpo([...doscientas, uuid(201)]));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toContain("Se admiten hasta 200 OC por vez.");
  });

  it("demasiadas_asignaciones · si las asignaciones derivadas de las OCs pasan del tope, se rechaza antes de planificar (409 con su texto)", () => {
    // La OC 4501 tiene tres asignaciones con pendiente en 270101 (l1 sin paquete, l1 en P270101 y l2): con el tope en 1, se pasa.
    const r = planMoverOc({ ...cuerpo([COMPRA_M.c201]), embarque_id: EMBARQUE_M.e270101, causa: "naviera", validaciones_abiertas: [], puede_cancelar: false }, ctxM());
    expect(r).toMatchObject({ ok: false, motivo: "demasiadas_asignaciones" });
    expect(ESTADO_HTTP_ERROR_AGRUPADOR.demasiadas_asignaciones).toBe(409);
    expect(MENSAJE_ERROR_AGRUPADOR.demasiadas_asignaciones).toBe("Son más de 2000 líneas por mover: hazlo en dos tandas.");
  });
});
