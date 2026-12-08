import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListaLotes, TablaLaminasPlan } from "../src/app/(app)/planificacion/mesa/escritura-mesa";
import { agruparEscrituras, leerVistaPreviaDeshacer, puedeDeshacer, textoConfirmarDeshacer, textoVistaPreviaDeshacer } from "../src/app/(app)/planificacion/mesa/vista-escritura";
import { BloqueDecision } from "../src/app/(app)/planificacion/proyeccion/bloque-decision";
import { planDeshacerEscritura, sumarResumenes } from "../src/lib/mesa/escritura";
import { destinosDeEscritura } from "../src/lib/proyeccion/viva-reglas";
import type { LoteMesaApi } from "../src/lib/mesa/tipos-api";
import { esNotaMesa, notaParaEditar, notaTrasEdicionManual, PREFIJO_NOTA_MESA } from "../src/lib/proyeccion/nota-mesa";
import { laminaPlan, lotes } from "./mesa.escritura.pantalla.fixture";
import { registro, Y } from "./proyeccion.pantalla.fixture";

/**
 * Correcciones de la QA final de 07j E2: la nota «Mesa de decisión…» no sobrevive a una edición a mano en Por línea, «Deshacer» por escritura (todas
 * sus tandas juntas y en orden inverso), la proyección destino por defecto que comparten la mesa e Inicio, y la tabla «Antes → después» a 390 px.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");
const noop = () => {};
const sinAsync = async () => true;
const NOTA = `${PREFIJO_NOTA_MESA} 2027 · Polos · aprobada por Admin el 2026-11-28 · reparto por agrupación con el mix de la mesa · escrita por Admin`;

describe("Por línea no conserva la nota de la mesa al editar a mano", () => {
  it("esNotaMesa y lo que se precarga en el campo", () => {
    expect(esNotaMesa(NOTA)).toBe(true);
    expect(esNotaMesa("fijada a mano")).toBe(false);
    expect(esNotaMesa(null)).toBe(false);
    expect(notaParaEditar(NOTA)).toBe("");
    expect(notaParaEditar("revisar con Ana")).toBe("revisar con Ana");
    expect(notaParaEditar(null)).toBe("");
  });
  it("sin nota en el cuerpo: la de la mesa se borra; otra se conserva; volver la borra", () => {
    expect(notaTrasEdicionManual({ anterior: NOTA, pedida: undefined, volver: false, soloCrecimiento: false })).toBeNull();
    expect(notaTrasEdicionManual({ anterior: "mía", pedida: undefined, volver: false, soloCrecimiento: false })).toBe("mía");
    expect(notaTrasEdicionManual({ anterior: "mía", pedida: undefined, volver: true, soloCrecimiento: false })).toBeNull();
  });
  it("con nota: la que se escribe; la misma nota de la mesa (pantalla vieja que la precargó) se borra", () => {
    expect(notaTrasEdicionManual({ anterior: NOTA, pedida: "subo por el evento", volver: false, soloCrecimiento: false })).toBe("subo por el evento");
    expect(notaTrasEdicionManual({ anterior: NOTA, pedida: NOTA, volver: false, soloCrecimiento: false })).toBeNull();
    expect(notaTrasEdicionManual({ anterior: NOTA, pedida: null, volver: false, soloCrecimiento: false })).toBeNull();
  });
  it("solo crecimiento (la decisión no cambia): como antes", () => {
    expect(notaTrasEdicionManual({ anterior: NOTA, pedida: undefined, volver: false, soloCrecimiento: true })).toBe(NOTA);
  });
  it("el bloque «Tu decisión» no precarga la nota de la mesa (sí una nota propia)", () => {
    const base = { anio: Y + 1, anioEnCurso: Y, bloqueada: false, ocupado: false, factoresMes: undefined, onDecidir: sinAsync, onAplicarCurva: sinAsync };
    const deMesa = html(createElement(BloqueDecision, { ...base, registro: registro(Y + 1, { decidido: 500, origen: "manual", nota: NOTA }) }));
    expect(deMesa).not.toContain(`value="${NOTA}"`);
    const propia = html(createElement(BloqueDecision, { ...base, registro: registro(Y + 1, { decidido: 500, origen: "manual", nota: "revisar con Ana" }) }));
    expect(propia).toContain('value="revisar con Ana"');
  });
});

describe("«Deshacer» por escritura (todas sus tandas, en orden inverso)", () => {
  it("planDeshacerEscritura: las que faltan, de la más reciente a la más antigua, y las que ya deshizo este mismo cuerpo", () => {
    const idDe = (id: string) => `rev-${id}`;
    expect(planDeshacerEscritura([{ id: "t3", deshecho_por: null }, { id: "t2", deshecho_por: null }, { id: "t1", deshecho_por: null }], idDe)).toEqual({ pendientes: ["t3", "t2", "t1"], repetidas: [] });
    // Un deshacer anterior se cortó tras la tanda 3: el reintento con el mismo cuerpo la reconoce y sigue con la 2 y la 1.
    expect(planDeshacerEscritura([{ id: "t3", deshecho_por: "rev-t3" }, { id: "t2", deshecho_por: null }, { id: "t1", deshecho_por: null }], idDe)).toEqual({ pendientes: ["t2", "t1"], repetidas: ["t3"] });
    // Lo deshizo otra persona: nada pendiente y nada propio.
    expect(planDeshacerEscritura([{ id: "t1", deshecho_por: "otro" }], idDe)).toEqual({ pendientes: [], repetidas: [] });
  });
  it("sumarResumenes suma los conteos de primer nivel", () => {
    expect(sumarResumenes([{ aplicadas: 3, pedidas: 4, mesa: { x: 1 } }, null, { aplicadas: 2, otra: "x" }])).toEqual({ aplicadas: 5, pedidas: 4 });
  });

  const tanda = (id: string, created_at: string, extra: Partial<LoteMesaApi> = {}): LoteMesaApi => ({
    id,
    tipo: "mesa",
    deshace_lote_id: null,
    deshecho: false,
    confirmacion_id: "conf-1",
    created_at,
    usuario_nombre: "Planner A",
    anio: 2026,
    resumen: { registros: 300 },
    laminas: [],
    ...extra,
  });
  const dosTandas = [
    tanda("t2", "2026-12-02T15:00:05Z", { resumen: { registros: 120 }, laminas: [{ lamina_id: "h-b", version: 1, resultado: "escrita", valor: 800 }] }),
    tanda("t1", "2026-12-02T15:00:01Z", {
      laminas: [
        { lamina_id: "h-a", version: 2, resultado: "escrita", valor: 500 },
        { lamina_id: "h-b", version: 1, resultado: "escrita_parcial", valor: 800 },
      ],
    }),
  ];

  it("agruparEscrituras: una entrada por confirmación, la tanda más reciente manda, conteos sumados", () => {
    const [e, ...resto] = agruparEscrituras([...dosTandas, tanda("t0", "2026-12-01T10:00:00Z", { confirmacion_id: "conf-0" })]);
    expect(resto).toHaveLength(1);
    expect(e).toMatchObject({ tipo: "mesa", lote_id: "t2", tandas: 2, deshecho: false, deshecho_en_parte: false, resumen: { registros: 420 } });
    expect(e.laminas.map((l) => `${l.lamina_id}:${l.resultado}`)).toEqual(["h-a:escrita", "h-b:escrita"]);
    expect(puedeDeshacer(e)).toBe(true);
  });
  it("deshecha en parte: se puede terminar; deshecha entera: no", () => {
    const [parte] = agruparEscrituras([{ ...dosTandas[0], deshecho: true }, dosTandas[1]]);
    expect(parte).toMatchObject({ deshecho: false, deshecho_en_parte: true });
    expect(puedeDeshacer(parte)).toBe(true);
    const [entera] = agruparEscrituras(dosTandas.map((l) => ({ ...l, deshecho: true })));
    expect(puedeDeshacer(entera)).toBe(false);
  });
  it("el historial ofrece UN «Deshacer» por escritura aunque tenga dos tandas", () => {
    const s = html(createElement(ListaLotes, { lotes: [...dosTandas, ...lotes()], titulos: { "h-a": "Polos", "h-b": "Jeans" }, ocupado: false, onDeshacer: noop }));
    // Dos escrituras vivas (la de dos tandas y la del fixture): dos botones, no tres.
    expect(s.match(/>Deshacer<\/button>/g)).toHaveLength(2);
    expect(s).toContain("2 tandas");
    expect(s).toContain("Jeans v1 (escrita)");
    expect(s).not.toContain("escrita a medias");
    const parte = html(createElement(ListaLotes, { lotes: [{ ...dosTandas[0], deshecho: true }, dosTandas[1]], titulos: {}, ocupado: false, onDeshacer: noop }));
    expect(parte).toContain("deshecha en parte");
  });
  it("la confirmación y la vista previa dicen que las tandas se deshacen juntas", () => {
    const [e] = agruparEscrituras(dosTandas);
    expect(textoConfirmarDeshacer(e, "02/12/2026 15:00")).toContain("en 2 tandas que se deshacen juntas");
    const v = leerVistaPreviaDeshacer({ simulado: true, tandas: 2, registros: 420, cambiadas_despues: 0, filas_inactivas: 0, tiendas: 1 });
    expect(v).toEqual({ tandas: 2, registros: 420, cambiadas_despues: 0, filas_inactivas: 0, tiendas: 1 });
    expect(textoVistaPreviaDeshacer(v!)).toBe("Se deshacen juntas las 2 tandas de esta escritura, de la última a la primera. Se restauran 420 registros y 1 total de tienda.");
  });
});

describe("la proyección destino por defecto: la misma en la mesa y en Inicio", () => {
  const p = (id: string, anio: number, updated_at: string, extra: Partial<{ activo: boolean; estado: string }> = {}) => ({ id, anio_en_curso: anio, updated_at, activo: true, estado: "en_trabajo", ...extra });
  it("del año de k', en trabajo y activa, la modificada más recientemente primero (una de un año mayor no cuenta)", () => {
    const todas = [p("a", 2026, "2026-12-01T10:00:00Z"), p("b", 2027, "2026-12-02T10:00:00Z"), p("c", 2026, "2026-12-01T12:00:00Z"), p("d", 2026, "2026-12-02T12:00:00Z", { estado: "cerrada" }), p("e", 2026, "2026-12-03T12:00:00Z", { activo: false })];
    expect(destinosDeEscritura(todas, 2026).map((x) => x.id)).toEqual(["c", "a"]);
    expect(destinosDeEscritura(todas, 2025)).toEqual([]);
  });
});

describe("«Antes → después» a 390 px", () => {
  it("dos columnas sin anchos mínimos, cada bloque apilado y las filas a escribir bajo la lámina", () => {
    const s = html(createElement(TablaLaminasPlan, { laminas: [laminaPlan()], tiendas: {} }));
    expect(s).not.toMatch(/min-w-(40|52)/);
    expect(s).not.toContain("Filas a escribir</th>");
    expect(s).toMatch(/filas? a escribir/);
    expect(s).toContain("break-words");
  });
});
