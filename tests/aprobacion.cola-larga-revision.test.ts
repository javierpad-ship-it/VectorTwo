import { describe, expect, it } from "vitest";
import { fuentePermitida, MOTIVOS_EXCLUSION, planificarLote, type FilaPlan } from "@/lib/aprobacion/plan";
import type { ItemLote } from "@/lib/aprobacion/esquemas";
import { CLAVE, con, escenarioA2027, F, filaPlan, GM_A, itemIa, itemMetodo, LOTE, registro, Y, Y1 } from "./aprobacion.fixture";

/**
 * RP8 (ficha 07h §8.1 c y g, `0.20.0 · M7 i`): ningún registro con `revision_cola_larga` (en `Y` o en `Y+1`) entra en «Aprobar» ni en «Reaprobar» de 07g
 * (código `cola_larga_revision`); los `bajo_minimo` (aviso `disponibilidad_bajo_minimo`, sin `revision_cola_larga`) sí, si bloquean por umbral. La marca se lee de
 * los `avisos` del registro del año del lote (`FilaPlan.revision_cola_larga`), no de `motivo_cierre` (nulo en una fila decidida). Cifras inventadas.
 */

const codigos = (filas: { codigo: string | null }[]) => filas.map((f) => f.codigo);

/** Una fila base de 2026 en revisión (`revision_cola_larga`) o bajo el mínimo (sin la marca), con lo que el servicio calcula de su registro. */
function fila2026(o: { revision: boolean; propuesto: number; decidido?: number | null; decision_lote_id?: string | null }): Map<string, FilaPlan> {
  const reg = registro("f1", Y, { propuesto: o.propuesto, decidido: o.decidido ?? null, decision_lote_id: o.decision_lote_id ?? null, vendido: 40 });
  const motivo = reg.decidido !== null ? null : o.revision ? ("revision_cola_larga" as const) : o.propuesto >= 100 ? ("umbral" as const) : null;
  return new Map([[F.f1, filaPlan(F.f1, CLAVE.f1, GM_A, reg, { motivo_cierre: motivo, revision_cola_larga: o.revision }, Y)]]);
}

const lote = (tipo: "aprobar" | "reaprobar", anio: number, items: ItemLote[], filas: Map<string, FilaPlan>) => {
  const e = escenarioA2027({ modo: "sin_ia" });
  return planificarLote({ tipo, anio, anioEnCurso: Y, items, filas, gms: e.gms, propuestasFila: e.propuestasFila });
};

describe("RP8 · la cola larga en revisión queda fuera de los lotes de 07g", () => {
  it("«Aprobar» de 2026: una fila en revisión sin decidir se rechaza con cola_larga_revision (antes entraba por motivo_cierre = revision_cola_larga)", () => {
    const p = lote("aprobar", Y, [itemMetodo(F.f1, 180)], fila2026({ revision: true, propuesto: 180 }));
    expect(p.filas[0]).toMatchObject({ resultado: "rechazada", codigo: "cola_larga_revision", valor: null, decision: null });
  });

  it("«Aprobar» de 2026: una bajo el mínimo que bloquea por umbral sí se aprueba (con su propuesta, origen propuesta)", () => {
    const p = lote("aprobar", Y, [itemMetodo(F.f1, 120)], fila2026({ revision: false, propuesto: 120 }));
    expect(p.filas[0]).toMatchObject({ resultado: "aplicada", codigo: null, valor: 120, decision: { decidido: 120, origen: "propuesta" } });
  });

  it("«Aprobar» de 2027 (Y+1 hereda la marca): tampoco entra, ni por el método ni por la IA", () => {
    const e = con(escenarioA2027(), "f1", { plan: { revision_cola_larga: true, motivo_cierre: "revision_cola_larga" } });
    const metodo = planificarLote({ tipo: "aprobar", anio: Y1, anioEnCurso: Y, items: [itemMetodo(F.f1, 10800)], filas: e.filas, gms: e.gms, propuestasFila: e.propuestasFila });
    expect(codigos(metodo.filas)).toEqual(["cola_larga_revision"]);
    const valorIa = e.filas.get(F.f1)?.ia?.valor as number;
    const ia = planificarLote({ tipo: "aprobar", anio: Y1, anioEnCurso: Y, items: [itemIa("f1", valorIa), itemIa("f2", e.filas.get(F.f2)?.ia?.valor as number), itemIa("f3", e.filas.get(F.f3)?.ia?.valor as number)], filas: e.filas, gms: e.gms, propuestasFila: e.propuestasFila });
    // La fila en revisión se rechaza por su código y, como la IA de un GM va entera (D7), sus hermanas quedan `grupo_rechazado`.
    expect(codigos(ia.filas)).toEqual(["cola_larga_revision", "grupo_rechazado", "grupo_rechazado"]);
  });

  it("«Reaprobar»: una fila aprobada en bloque que hoy está en revisión no se reaprueba (se mira el aviso, no motivo_cierre, que es nulo al estar decidida)", () => {
    const filas = fila2026({ revision: true, propuesto: 150, decidido: 400, decision_lote_id: LOTE(7) });
    expect(filas.get(F.f1)?.motivo_cierre).toBeNull();
    const p = lote("reaprobar", Y, [itemMetodo(F.f1, 150, { decidido_esperado: 400 })], filas);
    expect(p.filas[0]).toMatchObject({ resultado: "rechazada", codigo: "cola_larga_revision", valor_actual: 400 });
    // La misma fila sin la marca (bajo el mínimo) sí se reaprueba con la propuesta de hoy.
    const q = lote("reaprobar", Y, [itemMetodo(F.f1, 150, { decidido_esperado: 400 })], fila2026({ revision: false, propuesto: 150, decidido: 400, decision_lote_id: LOTE(7) }));
    expect(q.filas[0]).toMatchObject({ resultado: "aplicada", valor: 150 });
  });

  it("las comprobaciones previas mandan: una decidida en «Aprobar» sigue siendo ya_decidida y una cambiada en «Reaprobar», cambiada_despues", () => {
    expect(codigos(lote("aprobar", Y, [itemMetodo(F.f1, 180)], fila2026({ revision: true, propuesto: 180, decidido: 300 })).filas)).toEqual(["ya_decidida"]);
    expect(codigos(lote("reaprobar", Y, [itemMetodo(F.f1, 150, { decidido_esperado: 999 })], fila2026({ revision: true, propuesto: 150, decidido: 400, decision_lote_id: LOTE(7) })).filas)).toEqual(["cambiada_despues"]);
  });

  it("fuentePermitida la excluye en los dos años con el motivo «decídela en Por línea» (lo que lee el GET: fuente nula, sin contar en «Reaprobar»)", () => {
    const e = con(escenarioA2027(), "f1", { plan: { revision_cola_larga: true } });
    const f = e.filas.get(F.f1) as FilaPlan;
    for (const anio of [Y, Y1]) {
      expect(fuentePermitida(f, e.gms.get(GM_A), anio, Y)).toEqual({ fuente: null, badge: null, excluida: "cola_larga_revision", motivo: MOTIVOS_EXCLUSION.cola_larga_revision, codigo_rechazo: "cola_larga_revision" });
    }
    expect(MOTIVOS_EXCLUSION.cola_larga_revision).toContain("Por línea");
    // Sin la marca, la fila del ejemplo A sigue con su fuente de siempre.
    expect(fuentePermitida({ ...f, revision_cola_larga: false }, e.gms.get(GM_A), Y1, Y).fuente).toBe("ia");
  });
});
