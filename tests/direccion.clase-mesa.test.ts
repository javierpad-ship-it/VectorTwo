import { describe, expect, it } from "vitest";
import { alertaOrigenDecisiones, CLASES_SIN_CAMBIAR } from "@/lib/direccion/alertas";
import { CLASES, decisionesDeAnio } from "@/lib/direccion/tablero";
import type { DecisionesSql } from "@/lib/direccion/tipos-api";

/** Ficha 07j E2 (I16, R30): la clase `mesa` de M14 en el código. */
const base = (extra: Partial<DecisionesSql> = {}): DecisionesSql => ({
  lote: { n: 0, u: 0 },
  ia: { n: 0, u: 0 },
  propuesta: { n: 0, u: 0 },
  manual: { n: 0, u: 0 },
  escalada: { n: 0, u: 0 },
  sin_decidir: { n: 0, u: 0 },
  autores: [{ nombre: "Planner P", n: 10, u: 1000, desde: "2026-12-02", hasta: "2026-12-02" }],
  dia_pico: { fecha: "2026-12-02", n: 10 },
  ...extra,
});

describe("clase mesa de M14", () => {
  it("está en CLASES con su etiqueta y fuera de CLASES_SIN_CAMBIAR", () => {
    expect(CLASES).toContain("mesa");
    expect((CLASES_SIN_CAMBIAR as readonly string[]).includes("mesa")).toBe(false);
    const d = decisionesDeAnio(2027, base({ mesa: { n: 3, u: 900 }, manual: { n: 1, u: 100 } }));
    expect(d.por_origen.find((x) => x.clave === "mesa")).toMatchObject({ etiqueta: "Mesa de decisión", n: 3, u: 900, pct_u: 90 });
  });
  it("sin la clave (base sin la 0046) se toma como 0", () => {
    const d = decisionesDeAnio(2027, base({ manual: { n: 1, u: 100 } }));
    expect(d.por_origen.find((x) => x.clave === "mesa")).toMatchObject({ n: 0, u: 0 });
    expect(alertaOrigenDecisiones(base({ manual: { n: 1, u: 100 } }), 2027)).toHaveLength(1);
  });
  it("todo escrito por la mesa en un día NO dispara la alerta de decisión masiva", () => {
    const a = alertaOrigenDecisiones(base({ mesa: { n: 10, u: 1000 } }), 2027);
    expect(a[0].nivel).toBe("info");
    expect(a[0].detalle).toContain("en la mesa de decisión");
  });
});
