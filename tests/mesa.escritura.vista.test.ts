import { describe, expect, it } from "vitest";
import {
  badgeEscritura,
  cuerpoAdoptar,
  cuerpoDeshacer,
  cuerpoSimular,
  etiquetaBloque,
  laminasPendientes,
  nombresTiendas,
  pideResimular,
  proyeccionPerdida,
  puedeDeshacer,
  puedeEscribirLamina,
  seccionesPlan,
  sobrescribirDe,
  tandasAEscribir,
  textoAdoptables,
  textoBotonEscribir,
  textoCasillaAjenas,
  textoEscrituraTerminada,
  textoLaminasLote,
  textoManual,
  textoNoCambio,
  textoNoSeToca,
  textoProgreso,
  textoResumen,
  textoVersiones,
  tituloDialogo,
  urlDeshacer,
  urlEscrituras,
  URL_ESCRIBIR,
  URL_SIMULAR,
} from "../src/app/(app)/planificacion/mesa/vista-escritura";
import { ID } from "./mesa.pantalla.fixture";
import { DEC, GML, laminaPlan, lotes, plan } from "./mesa.escritura.pantalla.fixture";

/** Ficha 07j E2 · helpers puros de la escritura en la proyección (§4.3 badges, §4.7 vista previa, tandas, adopción e historial). */

let n = 0;
const ids = () => ({ confirmacion: "c-1", nuevoId: () => `lote-${++n}` });

describe("rutas y cuerpos", () => {
  it("rutas de E2 bajo /api/mesa", () => {
    expect(URL_SIMULAR).toBe("/api/mesa/escritura/simular");
    expect(URL_ESCRIBIR).toBe("/api/mesa/escritura");
    expect(urlEscrituras(ID.PROY)).toBe(`/api/mesa/escrituras?proyeccion=${ID.PROY}`);
    expect(urlDeshacer("x/y")).toBe("/api/mesa/lotes/x%2Fy/deshacer");
  });
  it("simular: «pendientes» para todas o la lista de una lámina", () => {
    expect(cuerpoSimular(ID.PROY, { tipo: "pendientes" })).toEqual({ proyeccion_id: ID.PROY, laminas: "pendientes", incluir_deriva: [] });
    expect(cuerpoSimular(ID.PROY, { tipo: "lamina", laminaId: "h-a", titulo: "A" })).toEqual({ proyeccion_id: ID.PROY, laminas: ["h-a"], incluir_deriva: [] });
    expect(tituloDialogo({ tipo: "pendientes" })).toBe("Escribir todas las aprobadas pendientes");
    expect(tituloDialogo({ tipo: "lamina", laminaId: "h-a", titulo: "Polos" })).toBe("Escribir en Vector2 · Polos");
  });
  it("«Escribir en Vector2» solo con aprobación vigente y proyección en trabajo", () => {
    expect(puedeEscribirLamina({ aprobada: true, proyeccionId: ID.PROY })).toBe(true);
    expect(puedeEscribirLamina({ aprobada: false, proyeccionId: ID.PROY })).toBe(false);
    expect(puedeEscribirLamina({ aprobada: true, proyeccionId: null })).toBe(false);
  });
});

describe("badges de la lista (§4.3)", () => {
  it("Escrita, Adoptada y Escrita otra versión; nada sin escribir o sin proyección", () => {
    expect(badgeEscritura("escrita")).toEqual({ texto: "Escrita", tono: "exito" });
    expect(badgeEscritura("adoptada")).toEqual({ texto: "Adoptada", tono: "marca" });
    expect(badgeEscritura("escrita_otra_version")).toEqual({ texto: "Escrita otra versión", tono: "aviso" });
    expect(badgeEscritura("sin_escribir")).toBeNull();
    expect(badgeEscritura("sin_proyeccion")).toBeNull();
    expect(badgeEscritura(undefined)).toBeNull();
  });
});

describe("vista previa en el orden de §4.7", () => {
  const s = seccionesPlan(plan());
  it("reparte las láminas por clase; cifras fijadas a mano solo de las que se escriben; avisos con [D7]", () => {
    expect(s.sinCambios.map((l) => l.lamina_id)).toEqual(["h-ya-escrita", "h-v2"]);
    expect(s.deriva.map((l) => l.lamina_id)).toEqual(["h-deriva"]);
    expect(s.nuevas.map((l) => l.lamina_id)).toEqual(["h-urbano-polos", "h-urbano-jeans"]);
    expect(s.cambiadas.map((l) => l.lamina_id)).toEqual(["h-ri-camisas"]);
    expect(s.adoptables.map((l) => l.lamina_id)).toEqual(["h-adoptable"]);
    expect(s.conManual.map((l) => l.lamina_id)).toEqual(["h-ri-camisas", "h-urbano-jeans"]);
    expect(s.conAvisos.map((l) => l.lamina_id)).toEqual(["h-ri-camisas", "h-v2"]);
    expect(s.rechazadas.map((l) => l.lamina_id)).toEqual(["h-otras"]);
  });
  it("«No cambió nada»: verde con 0 filas distintas; con deriva, las filas que suma", () => {
    expect(textoNoCambio({ sinCambios: s.sinCambios, deriva: [] })).toEqual({ texto: "2 láminas ya escritas · 0 filas distintas", ok: true });
    expect(textoNoCambio(s)).toEqual({ texto: "3 láminas ya escritas · 5 filas distintas", ok: false });
    expect(textoAdoptables(1)).toBe("1 lámina ya está escrita a mano igual que lo aprobado (±1 u por fila).");
  });
  it("bloques: tiendas actuales y aperturas por separado; [D7] «no se toca»", () => {
    const t = nombresTiendas([{ tienda_id: ID.T5, codigo: "R512", nombre: "Tienda Cinco" }]);
    expect(etiquetaBloque({ anio: 2027, tienda_id: null, apertura: false }, t)).toBe("2027 · tiendas actuales");
    expect(etiquetaBloque({ anio: 2027, tienda_id: ID.T5, apertura: true }, t)).toBe("2027 · R512 Tienda Cinco");
    expect(etiquetaBloque({ anio: 2026, tienda_id: ID.T4, apertura: false }, t)).toBe("2026 · tienda nueva");
    expect(textoNoSeToca({ anio: 2026, tienda_id: null, apertura: false }, t)).toBe("2026: fuente Vector2 sin cambios, no se toca.");
    expect(textoVersiones(laminaPlan())).toBe("aprobación v2");
    expect(textoVersiones(laminaPlan({ escrita_con_version: 2, version: 3 }))).toBe("escrita con la v2 · ahora v3");
  });
  it("cifras fijadas a mano: propias, copiadas y ajenas por persona [D4]", () => {
    const l = laminaPlan({ manual: { propias: 1, mesa_copiada: 2, ajenas: [{ nombre: "Planner B", filas: 3, unidades: 41 }, { nombre: "Planner C", filas: 1, unidades: 5 }] } });
    expect(textoManual(l)).toEqual([
      "1 fila tuya (se sobrescriben con la confirmación general)",
      "2 filas escritas por la mesa en la proyección de origen (se sobrescriben con la confirmación general)",
      "3 filas de Planner B (41 u) · 1 fila de Planner C (5 u)",
    ]);
    expect(textoCasillaAjenas(l)).toBe("Sobrescribir las 4 filas de Planner B y Planner C");
  });
});

describe("tandas (§5.7 paso 7)", () => {
  it("sobrescribir_manual: ajenas solo admin con la casilla; propias con la general; omitidas del planner fuera", () => {
    const ajena = laminaPlan({ manual: { propias: 0, mesa_copiada: 0, ajenas: [{ nombre: "B", filas: 1, unidades: 1 }] } });
    expect(sobrescribirDe(ajena, true, new Set(["x"]), "x")).toBe("todas");
    expect(sobrescribirDe(ajena, true, new Set(), "x")).toBeNull();
    expect(sobrescribirDe(ajena, false, new Set(["x"]), "x")).toBeNull();
    expect(sobrescribirDe({ ...ajena, omitida_manual_ajeno: true }, true, new Set(["x"]), "x")).toBeNull();
    expect(sobrescribirDe(laminaPlan({ manual: { propias: 0, mesa_copiada: 1, ajenas: [] } }), false, new Set(), "x")).toBe("propias");
    expect(sobrescribirDe(laminaPlan(), false, new Set(), "x")).toBe("no");
  });
  it("una petición por tanda, mismo confirmacion_id y lote_id propio; la tanda con solo una ajena sin marcar no se manda", () => {
    const t = tandasAEscribir(plan(), new Set(), ids());
    expect(t).toHaveLength(1);
    expect(t[0].cuerpo).toMatchObject({
      confirmacion_id: "c-1",
      proyeccion_id: ID.PROY,
      huella_simulacion: "s".repeat(64),
      confirmo: true,
      nota: null,
      laminas: [
        { lamina_id: "h-urbano-polos", decision_id: DEC.L1, sobrescribir_manual: "no" },
        { lamina_id: "h-ri-camisas", decision_id: DEC.L2, sobrescribir_manual: "propias" },
      ],
    });
    expect(t[0].cuerpo.gml_ids).toEqual([GML.A, GML.B].sort());
    expect(t[0].registros).toBe(48);
    expect(t[0].titulos).toEqual(["Polos urbanos", "Camisas RI"]);
  });
  it("con la casilla del admin marcada, la lámina ajena va con «todas» en su tanda", () => {
    const t = tandasAEscribir(plan(), new Set(["h-urbano-jeans"]), ids());
    expect(t).toHaveLength(2);
    expect(t[1].cuerpo.laminas).toEqual([{ lamina_id: "h-urbano-jeans", decision_id: DEC.L3, sobrescribir_manual: "todas" }]);
    expect(t[1].cuerpo.gml_ids).toEqual([GML.C]);
    expect(t[0].cuerpo.confirmacion_id).toBe(t[1].cuerpo.confirmacion_id);
    expect(t[0].cuerpo.lote_id).not.toBe(t[1].cuerpo.lote_id);
    expect(textoBotonEscribir(t)).toBe("Escribir 3 láminas (72 registros en 2 tandas)");
  });
  it("el planner no puede marcar ajenas: aunque llegue la marca, la lámina no se manda", () => {
    expect(tandasAEscribir(plan({ puede_sobrescribir_ajeno: false }), new Set(["h-urbano-jeans"]), ids())).toHaveLength(1);
  });
  it("progreso y lo pendiente tras un fallo", () => {
    const t = tandasAEscribir(plan(), new Set(["h-urbano-jeans"]), ids());
    expect(textoProgreso(0, 2)).toBe("Tanda 1 de 2…");
    expect(textoProgreso(2, 2)).toBe("Tanda 2 de 2…");
    expect(laminasPendientes(t, 1)).toEqual(["Jeans"]);
    expect(textoBotonEscribir(t.slice(0, 1))).toBe("Escribir 2 láminas (48 registros)");
  });
  it("tras un error que invalida la vista previa se vuelve a simular; con la proyección cerrada no se reintenta", () => {
    for (const c of ["datos_cambiaron", "filas_cambiaron", "cambio_concurrente", "simulacion_distinta", "decision_no_vigente"]) expect(pideResimular(c)).toBe(true);
    expect(pideResimular("conflicto_reintentar")).toBe(false);
    expect(pideResimular(null)).toBe(false);
    expect(proyeccionPerdida("proyeccion_no_editable")).toBe(true);
  });
});

describe("adopción (§5.9)", () => {
  it("«Adoptar todas»: todas las adoptables con la huella de adopción", () => {
    expect(cuerpoAdoptar(plan(), { confirmacion: "c", lote: "l" })).toEqual({
      confirmacion_id: "c",
      lote_id: "l",
      proyeccion_id: ID.PROY,
      huella_simulacion: "a".repeat(64),
      laminas: [{ lamina_id: "h-adoptable", decision_id: DEC.L6 }],
    });
    expect(cuerpoAdoptar(plan({ huella_adopcion: null }), { confirmacion: "c", lote: "l" })).toBeNull();
  });
});

describe("historial y resumen", () => {
  const [revertir, escrito, deshecho] = lotes();
  it("solo se deshace un lote mesa no deshecho", () => {
    expect(puedeDeshacer(revertir)).toBe(false);
    expect(puedeDeshacer(escrito)).toBe(true);
    expect(puedeDeshacer(deshecho)).toBe(false);
    expect(cuerpoDeshacer({ lote: "l", confirmacion: "c" })).toEqual({ lote_id: "l", confirmacion_id: "c", simular: false });
  });
  it("textos de lote y resumen de la base", () => {
    expect(textoLaminasLote(escrito)).toBe("1 lámina escrita · 1 lámina adoptada");
    expect(textoLaminasLote({ laminas: [] })).toBe("sin láminas");
    expect(textoResumen({ registros: 48, laminas: 2, texto: "x" })).toBe("registros: 48 · láminas: 2");
    expect(textoResumen(null)).toBeNull();
    expect(textoEscrituraTerminada([{ resumen: { registros: 10 } }, { repetido: true, resumen: { registros: 5 } }])).toBe("Escritura terminada: 2 lotes (1 ya estaba aplicado). registros: 15.");
    expect(textoEscrituraTerminada([{}])).toBe("Escritura terminada: 1 lote.");
  });
});
