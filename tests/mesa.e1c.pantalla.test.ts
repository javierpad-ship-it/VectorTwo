import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DesgloseGml, DialogoLaminaPropia } from "../src/app/(app)/planificacion/mesa/desglose-gml";
import { Lamina } from "../src/app/(app)/planificacion/mesa/lamina";
import { ListaLaminas } from "../src/app/(app)/planificacion/mesa/lista-laminas";
import { PestanaLaminas } from "../src/app/(app)/planificacion/mesa/pestana-laminas";
import { aplicarCambio, calcularLamina, consultaPagina, eleccionInicial, FILTROS_DEFECTO, leerFiltrosUrl, SIN_EDICIONES } from "../src/app/(app)/planificacion/mesa/vista";
import {
  agrupar,
  bloqueoCatalogo,
  catalogoSinCambios,
  cuerpoCrearCatalogo,
  cuerpoDeshacer,
  cuerpoLaminaPropia,
  cuerpoPreviaCatalogo,
  esIncompleta,
  filasDesglose,
  filtrarDesglose,
  gmlCoincidentes,
  grupoDeId,
  leerUmbral,
  mismaSeleccion,
  muestraDesglose,
  ORDEN_DESGLOSE_DEFECTO,
  ordenarDesglose,
  pideConfirmarComposicion,
  resumenCrecimiento,
  textoMasContiene,
  textoMotivoLaminaPropia,
  textoResultadoCatalogo,
  textoResultadoDeshacer,
  textosDialogoLaminaPropia,
  totalDesglose,
  UMBRAL_LAMINA_PROPIA,
} from "../src/app/(app)/planificacion/mesa/vista-composicion";
import { NAV_SECTIONS, puedeVerRuta } from "@/lib/nav";
import type { DesgloseGmlApi, LaminaDetalleApi, LaminaResumenApi } from "@/lib/mesa/tipos-api";
import { detalle, ID, lista, mesa, opciones, resumen, Y } from "./mesa.pantalla.fixture";

/**
 * 07j E1c · pantallas de «Láminas desde Vector2» (ficha §4.1, §4.3, §4.4): lógica pura de `vista-composicion.ts`, la URL `&gml=` y
 * `&accion=lamina-propia`, y el render de servidor (como un teléfono de 390 px) de la pestaña Láminas, la lista con «contiene: …», el desglose y el
 * diálogo «Darle lámina propia». Cifras inventadas.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const G2 = "00000000-0000-4000-8000-0000000000b2";
const G3 = "00000000-0000-4000-8000-0000000000b3";
const G4 = "00000000-0000-4000-8000-0000000000b4";

const LP = (id: string, titulo: string): DesgloseGmlApi["lamina_propia"] => ({ puede: true, id_propuesto: id, titulo, mundo: "Urbano", motivo: null });
const fila = (gml_id: string, nombre: string, venta: [number, number], extra: Partial<DesgloseGmlApi> = {}): DesgloseGmlApi => ({
  gml_id,
  nombre,
  mundo: "Urbano",
  linea: nombre.split(" · ")[1] ?? nombre,
  rol: "propio",
  activo: true,
  venta,
  claudio_siguiente: Math.round(venta[0] * 1.1),
  vector2_siguiente: Math.round(venta[0] * 1.05),
  vector2_aperturas: 0,
  parte: 0,
  unidades_siguiente: 0,
  parte_origen: "vivo",
  lamina_propia: LP(`h-urbano-${nombre.split(" · ")[1]?.toLowerCase() ?? "x"}`, "Beta"),
  ...extra,
});

/** El desglose que manda el servidor (R-P8): venta de la corrida, Claudio, Vector2 y la parte (suma 1) con sus u (suman el total). */
function desglose(motivo: DesgloseGmlApi["lamina_propia"]["motivo"] = null): DesgloseGmlApi[] {
  const lp = (id: string, t: string): DesgloseGmlApi["lamina_propia"] => (motivo ? { puede: false, id_propuesto: id, titulo: t, mundo: "Urbano", motivo } : LP(id, t));
  return [
    fila(G2, "URBANO · BETA", [620, 350], { parte: 0.7, unidades_siguiente: 700, lamina_propia: lp("h-urbano-beta", "Beta") }),
    fila(G3, "URBANO · GAMA", [120, 40], { parte: 0.25, unidades_siguiente: 250, lamina_propia: lp("h-urbano-gama", "Gama") }),
    fila(G4, "RI · DELTA", [40, 30], { mundo: "Ropa interior", rol: "mal_clasificado", parte: 0.05, unidades_siguiente: 50, lamina_propia: { puede: false, id_propuesto: "", titulo: "", mundo: "", motivo: "gml_inactivo" } }),
  ];
}

function otras(extra: Partial<LaminaDetalleApi> = {}): LaminaDetalleApi {
  return detalle({
    id: "h-otras",
    titulo: "Otras líneas menores",
    mundo: null,
    mundo_id: null,
    es_otras: true,
    gml_nombres: ["URBANO · BETA", "URBANO · GAMA", "RI · DELTA"],
    gml_ids: [G2, G3, G4],
    gml: [
      { id: G2, nombre: "URBANO · BETA", rol: "propio", destino_gml_id: null, activo: true, temporada_motor: null },
      { id: G3, nombre: "URBANO · GAMA", rol: "propio", destino_gml_id: null, activo: true, temporada_motor: null },
      { id: G4, nombre: "RI · DELTA", rol: "mal_clasificado", destino_gml_id: G2, activo: true, temporada_motor: null },
    ],
    venta_por_gml: [
      { gml_id: G2, agrupaciones: { a: [10, 300, 250], b: [5, 320, 100] } },
      { gml_id: G3, agrupaciones: { a: [1, 120, 40] } },
      { gml_id: G4, agrupaciones: { a: [0, 40, 30] } },
    ],
    desglose_gml: desglose(),
    ...extra,
  });
}

describe("catálogo desde Vector2 (§4.1)", () => {
  it("el umbral arranca en 500 y solo admite enteros de 100 a 100 000", () => {
    expect(UMBRAL_LAMINA_PROPIA).toBe(500);
    expect(leerUmbral("500")).toEqual({ valor: 500, error: null });
    expect(leerUmbral("1.500").valor).toBe(1500);
    expect(leerUmbral("50").error).toBe("Escribe un número entero de 100 en adelante.");
    expect(leerUmbral("abc").valor).toBeNull();
    expect(leerUmbral("12,5").valor).toBe(125);
    expect(leerUmbral("200000").error).toMatch(/máximo/);
  });
  it("botones deshabilitados sin corrida vigente, con mes nuevo o en solo lectura", () => {
    const o = opciones();
    expect(bloqueoCatalogo(o)).toBeNull();
    expect(bloqueoCatalogo({ ...o, corrida_vigente: null })).toBe("Recalcula el motor primero");
    expect(bloqueoCatalogo({ ...o, mes_nuevo: true })).toBe("Recalcula el motor primero");
    expect(bloqueoCatalogo({ ...o, solo_lectura: true })).toMatch(/solo lectura/);
  });
  it("cuerpos: las exclusiones van ordenadas (la huella del servidor las cuenta) y crear lleva huella y confirmo", () => {
    expect(cuerpoPreviaCatalogo(Y, 500, [G3, G2])).toEqual({ anio: Y, umbral: 500, excluir_crecimiento: [G2, G3] });
    expect(cuerpoCrearCatalogo(Y, 700, [], "h".repeat(64))).toEqual({ anio: Y, umbral: 700, excluir_crecimiento: [], huella_previa: "h".repeat(64), confirmo: true });
  });
  it("agrupa por grupo de pantalla según el id (h-, m-, i-{subgénero}-, {subgénero}-otras)", () => {
    expect(grupoDeId("h-urbano-polos")).toBe("Hombre");
    expect(grupoDeId("m-otras")).toBe("Mujer");
    expect(grupoDeId("i-ninas-urbano-polos")).toBe("Infantil · Ninas");
    expect(grupoDeId("ninas-otras")).toBe("Infantil · Ninas");
    expect(agrupar(["h-a", "m-b", "h-c"], grupoDeId)).toEqual([
      { grupo: "Hombre", filas: ["h-a", "h-c"] },
      { grupo: "Mujer", filas: ["m-b"] },
    ]);
  });
  it("textos de crecimiento y resultado", () => {
    const c = (marcado: boolean) => ({ gml_id: G2, nombre: "x", id_propuesto: "h-x", venta_anterior: 120, venta_anio: 520, otras_id: null, marcado });
    expect(resumenCrecimiento({ crecimiento: [c(true), c(true), c(false)] })).toBe("2 láminas por crecimiento (1 desmarcada)");
    expect(textoResultadoCatalogo({ repetida: false, laminas_creadas: 3, vinculos: 5, promovidos: 1, por_crecimiento: 1, a_otras: 2, otras_desactivadas: 0, bloqueados: 0 }, Y)).toBe(
      `Se crearon 3 láminas (1 por crecimiento en ${Y}), se promovieron 1 GML de Otras, 2 GML fueron a Otras.`
    );
    expect(textoResultadoCatalogo({ repetida: true, laminas_creadas: 0, vinculos: 0, promovidos: 0, por_crecimiento: 0, a_otras: 0, otras_desactivadas: 0, bloqueados: 0 }, Y)).toBe("No había láminas nuevas que crear.");
    expect(catalogoSinCambios({ repetida: false, propias: [], a_otras: [], otras_vacias: [] })).toBe(true);
    // Solo quedan «Otras» vacías por desactivar (un intento cortado): el botón sigue habilitado (QA E1c).
    expect(catalogoSinCambios({ repetida: false, propias: [], a_otras: [], otras_vacias: ["h-otras"] })).toBe(false);
  });
  it("deshacer: con todas, sin lamina_ids; con una parte, la simulación debe traer exactamente esas", () => {
    expect(cuerpoDeshacer(Y, null, true, null)).toEqual({ anio: Y, simular: true });
    expect(cuerpoDeshacer(Y, ["h-a"], false, "x".repeat(64))).toEqual({ anio: Y, simular: false, lamina_ids: ["h-a"], huella_previa: "x".repeat(64) });
    const v = { deshacibles: [{ id: "h-a", titulo: "A", gml: "g", otras_destino: "h-otras" }] };
    expect(mismaSeleccion(v, ["h-a"])).toBe(true);
    expect(mismaSeleccion(v, ["h-a", "h-b"])).toBe(false);
    expect(textoResultadoDeshacer({ repetida: false, deshechas: 2, gml_a_otras: 2 })).toBe("Se deshicieron 2 láminas; sus GML volvieron a Otras.");
  });
});

describe("lista: «contiene: …» e «incompleta» (§4.3, §4.4 punto 1)", () => {
  const o = resumen({ id: "h-otras", titulo: "Otras líneas menores", es_otras: true, mundo: null, mundo_id: null, gml_nombres: ["URBANO · BETA", "RI · Bermuda", "URBANO · GAMA"], gml_ids: [G2, G3, G4] });
  it("deriva los GML coincidentes sin tildes ni mayúsculas, solo en una «Otras»", () => {
    expect(gmlCoincidentes(o, "urbano", false).map((g) => g.gml_id)).toEqual([G2, G4]);
    expect(gmlCoincidentes(o, "bermudá", false).map((g) => g.nombre)).toEqual(["RI · Bermuda"]);
    expect(gmlCoincidentes(o, "", false)).toEqual([]);
    expect(gmlCoincidentes({ ...o, es_otras: false }, "urbano", false)).toEqual([]);
    expect(gmlCoincidentes({ ...o, gml_ids: undefined }, "urbano", false)).toEqual([]);
  });
  it("con la «Otras» aprobada o en solo lectura, la acción sale deshabilitada con su motivo; manda gml_coincidentes si llega de la API", () => {
    expect(gmlCoincidentes({ ...o, estado: "aprobada" }, "beta", false)[0].lamina_propia).toMatchObject({ puede: false, motivo: "otras_aprobada" });
    expect(gmlCoincidentes(o, "beta", true)[0].lamina_propia.motivo).toBe("solo_lectura");
    const api = [{ gml_id: G3, nombre: "X", lamina_propia: { puede: true, id_propuesto: "h-ri-x", motivo: null } }];
    expect(gmlCoincidentes({ ...o, gml_coincidentes: api }, "beta", false)).toBe(api);
    expect(textoMotivoLaminaPropia({ puede: false, id_propuesto: "", motivo: "otras_aprobada" }, "Otras líneas menores")).toBe(
      "Retira primero la aprobación de Otras líneas menores: si no, se escribirían dos veces las unidades de este GML."
    );
    expect(textoMasContiene(5)).toBe("+2");
    expect(textoMasContiene(3)).toBeNull();
  });
  it("incompleta = la API lo dice, o lámina sin GML", () => {
    expect(esIncompleta(resumen({ gml_nombres: [] }))).toBe(true);
    expect(esIncompleta(resumen())).toBe(false);
    expect(esIncompleta(resumen({ incompleta: true }))).toBe(true);
  });
  it("render: la «Otras» que casa por un GML muestra «contiene: …» y «Darle lámina propia»; la incompleta, su badge sin cifras", () => {
    const laminas = [...lista().slice(0, 3), o, resumen({ id: "h-urbano-vacia", titulo: "Vacía", gml_nombres: [] })];
    const s = html(
      createElement(ListaLaminas, {
        laminas,
        total: laminas.length,
        mundos: mesa().mundos,
        filtros: { ...FILTROS_DEFECTO, q: "urbano" },
        texto: "urbano",
        anio: Y,
        cargando: false,
        onTexto: noop,
        onCambiar: noop,
        onLimpiar: noop,
        onElegir: noop,
      })
    );
    expect(s).toContain("contiene: URBANO · BETA, URBANO · GAMA");
    expect(s).toContain('aria-label="Darle lámina propia a URBANO · BETA"');
    expect(s).toContain("incompleta: repite la acción");
    // Botones del «contiene» de 44 px en el teléfono.
    expect(s).toMatch(/<button[^>]*class="[^"]*h-11! md:h-8![^"]*"[^>]*aria-label="Darle lámina propia a URBANO · GAMA"/);
  });
});

describe("URL: &gml= y &accion=lamina-propia (§4.4)", () => {
  it("ida y vuelta, y solo con lámina abierta y un uuid", () => {
    const q = `lamina=h-otras&gml=${G2}&accion=lamina-propia`;
    const f = leerFiltrosUrl(new URLSearchParams(q));
    expect(f).toMatchObject({ lamina: "h-otras", gml: G2, accion: "lamina-propia" });
    expect(consultaPagina(f)).toBe(q);
    expect(leerFiltrosUrl(new URLSearchParams(`gml=${G2}&accion=lamina-propia`))).toMatchObject({ gml: null, accion: null });
    expect(leerFiltrosUrl(new URLSearchParams("lamina=h-otras&gml=nada&accion=lamina-propia"))).toMatchObject({ gml: null, accion: null });
    expect(leerFiltrosUrl(new URLSearchParams(`lamina=h-otras&gml=${G2}&accion=otra`))).toMatchObject({ gml: G2, accion: null });
  });
  it("cambiar de lámina quita el GML y la acción; quitar la acción conserva el GML", () => {
    const f = { ...FILTROS_DEFECTO, lamina: "h-otras", gml: G2, accion: "lamina-propia" as const };
    expect(aplicarCambio(f, { lamina: "h-urbano-polos" })).toMatchObject({ gml: null, accion: null });
    expect(aplicarCambio(f, { accion: null })).toMatchObject({ gml: G2, accion: null });
    expect(aplicarCambio(f, { lamina: "m-otras", gml: G3 })).toMatchObject({ lamina: "m-otras", gml: G3, accion: "lamina-propia" });
  });
});

describe("desglose por GML y «Darle lámina propia» (§4.4 puntos 2 y 3)", () => {
  it("las filas son las del servidor (sin desglose reducido de la pantalla); orden por venta Y−1 descendente", () => {
    const filas = ordenarDesglose(filasDesglose({ desglose_gml: [...desglose()].reverse() }), ORDEN_DESGLOSE_DEFECTO);
    expect(filas.map((f) => [f.nombre, f.venta])).toEqual([
      ["URBANO · BETA", [620, 350]],
      ["URBANO · GAMA", [120, 40]],
      ["RI · DELTA", [40, 30]],
    ]);
    expect(filas[0]).toMatchObject({ claudio_siguiente: 682, parte: 0.7, lamina_propia: { puede: true, motivo: null } });
    // Sin desglose del servidor no hay filas (E1c retiró el desglose reducido).
    expect(filasDesglose({ desglose_gml: null })).toEqual([]);
    expect(filasDesglose({})).toEqual([]);
    // Un mal clasificado no ofrece la acción.
    expect(filas[2].lamina_propia).toMatchObject({ puede: false, motivo: "gml_inactivo" });
    expect(totalDesglose(filas).venta).toEqual([780, 420]);
    expect(totalDesglose(filas).unidades_siguiente).toBe(1000);
  });
  it("con aprobación vigente, bloqueada (otras_aprobada); en solo lectura, solo_lectura; en una propia de un GML no hay desglose", () => {
    const aprobada = otras({ aprobacion_vigente: { version: 1, origen: "mesa", importada: false, por: "Ana", rol: "planner", at: "2026-11-20T10:00:00Z", fecha_origen: null, corrida_id: ID.CORRIDA, cierre: { fuente: "claudio", valor: 1 }, siguiente: { fuente: "claudio", tiendas: 1, aperturas: 0, valor: 1 } } });
    expect(filasDesglose({ ...aprobada, desglose_gml: desglose("otras_aprobada") })[0].lamina_propia.motivo).toBe("otras_aprobada");
    expect(filasDesglose(otras({ solo_lectura: true, desglose_gml: desglose("solo_lectura") }))[0].lamina_propia.motivo).toBe("solo_lectura");
    expect(muestraDesglose(detalle())).toBe(false);
    expect(muestraDesglose(otras())).toBe(true);
  });
  it("filtro de texto y «≥ 500 u» (en Y−1 o en Y); el resaltado siempre queda", () => {
    const filas = filasDesglose(otras());
    expect(filtrarDesglose(filas, "gama", false).map((f) => f.gml_id)).toEqual([G3]);
    expect(filtrarDesglose(filas, "", true).map((f) => f.gml_id)).toEqual([G2]);
    expect(filtrarDesglose(filas, "", true, new Set([G4])).map((f) => f.gml_id)).toEqual([G2, G4]);
  });
  it("cuerpo y textos: version_vista = versión de la «Otras»; con versiones en el año, el diálogo habla de los ajustes", () => {
    const d = otras({ version: 3, decision: null });
    expect(cuerpoLaminaPropia(d, G2, true)).toEqual({ anio: Y, gml_id: G2, version_vista: 3, confirmo_ajustes: true });
    const t = textosDialogoLaminaPropia(d, filasDesglose(d)[0]);
    // §4.4.3 con el título y el mundo que manda el servidor.
    expect(t[0]).toBe("Se crea la lámina h-urbano-beta («Beta», Urbano) con este GML y se quita de Otras líneas menores. La nueva lámina queda pendiente: decide su objetivo en la mesa.");
    expect(t[1]).toMatch(/tiene ajustes por tienda guardados: son cifras absolutas y, sin URBANO · BETA, quedarán repartidas/);
    expect(textosDialogoLaminaPropia(otras(), filasDesglose(otras())[0])).toHaveLength(1);
    // Sin título ni mundo del servidor (GML fuera del árbol), se nombra el GML.
    const sin = { nombre: "X", lamina_propia: { puede: true, id_propuesto: "", titulo: "", mundo: "", motivo: null } };
    expect(textosDialogoLaminaPropia(otras(), sin)[0]).toBe("Se crea una lámina propia («X») con este GML y se quita de Otras líneas menores. La nueva lámina queda pendiente: decide su objetivo en la mesa.");
  });
  it("render del desglose: la fila de la búsqueda resaltada con aria-current, columna GML fija y botón por fila", () => {
    const s = html(createElement(DesgloseGml, { d: otras(), anio: Y, kPrima: "2026-11", resaltados: new Set([G3]), ocupado: false, onLaminaPropia: noop }));
    expect(s).toContain('aria-label="Desglose por GML"');
    expect(s).toMatch(/<tr class="bg-marca-suave" aria-current="true">/);
    expect(s).toContain("sticky left-0");
    expect(s).toContain('aria-label="Darle lámina propia a URBANO · BETA"');
    expect(s).toContain(`Solo los que venden ≥ 500 u`);
    expect(s).toContain(`${Y} ene–nov`);
  });
  it("la lámina «Otras» muestra la sección antes de «Por agrupación de marca»", () => {
    const d = otras();
    const c = calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), { anio: Y, apertura: "Tienda Cinco" });
    const props = { d, c, anio: Y, apertura: "Tienda Cinco", kPrima: "2026-11", eleccion: eleccionInicial(d), comparar: false, anterior: null, siguientePendiente: null, ocupado: false, error: null, aviso: null, mensaje: null };
    const fns = Object.fromEntries(["onCelda", "onMix", "onEleccion", "onVolverPropuesta", "onVolverMixBase", "onGuardar", "onAprobar", "onRetirar", "onVersiones", "onComparar", "onIr", "onVolver", "onRecargar", "onCerrarError", "onCerrarMensaje"].map((k) => [k, noop]));
    const s = html(createElement(Lamina, { ...props, ...fns, onRecalcular: null } as Parameters<typeof Lamina>[0]));
    expect(s.indexOf("Desglose por GML")).toBeGreaterThan(-1);
    expect(s.indexOf("Desglose por GML")).toBeLessThan(s.indexOf("Por agrupación de marca"));
  });
  it("diálogo: con ajustes avisa; con la «Otras» aprobada, deshabilitado con «Retirar aprobación»", () => {
    const d = otras({ version: 2 });
    const fila = filasDesglose(d)[0];
    const s = html(createElement(DialogoLaminaPropia, { d, fila, ocupado: false, error: null, onConfirmar: noop, onCancelar: noop, onRetirarAprobacion: null }));
    expect(s).toContain("quedarán repartidas entre los GML que siguen");
    expect(s).toContain('Se crea la lámina <strong class="font-mono">h-urbano-beta</strong> («Beta», Urbano) con este GML y se quita de Otras líneas menores. La nueva lámina queda <strong>pendiente</strong>');
    const bloqueada = { ...fila, lamina_propia: { puede: false, id_propuesto: "", motivo: "otras_aprobada" as const } };
    const b = html(createElement(DialogoLaminaPropia, { d, fila: bloqueada, ocupado: false, error: null, onConfirmar: noop, onCancelar: noop, onRetirarAprobacion: noop }));
    expect(b).toContain("Retira primero la aprobación de Otras líneas menores");
    expect(b).toContain("Retirar aprobación");
  });
  it("aprobar pide confirmar la composición con el aviso ajustes_otra_composicion", () => {
    expect(pideConfirmarComposicion(otras())).toBe(false);
    expect(pideConfirmarComposicion(otras({ avisos: [{ codigo: "ajustes_otra_composicion", texto: "x", nivel: "atencion" }] }))).toBe(true);
  });
});

describe("pestaña Láminas: botones de admin (§4.1, R52)", () => {
  const props = (extra: Partial<Parameters<typeof PestanaLaminas>[0]["opciones"]> = {}) => ({
    laminas: [] as LaminaResumenApi[],
    sinLamina: [],
    opciones: { ...opciones(), ...extra },
    onAbrir: noop,
    onCatalogoCambiado: noop,
  });
  it("el admin ve «Crear láminas desde Vector2» y «Deshacer catálogo»; el planner no", () => {
    const admin = html(createElement(PestanaLaminas, props({ puede_cambiar_parametros: true })));
    expect(admin).toContain("Crear láminas desde Vector2");
    expect(admin).toContain("Deshacer catálogo");
    const planner = html(createElement(PestanaLaminas, props({ puede_cambiar_parametros: false })));
    expect(planner).not.toContain("Crear láminas desde Vector2");
    expect(planner).not.toContain("Deshacer catálogo");
  });
  it("UX 3 (§5.2, decisión 416): el admin ve el enlace «Migración del prototipo (una vez)» a /administracion/mesa-importar, nunca deshabilitado; el planner, el gerente o sin `verMigracion`, no", () => {
    const admin = html(createElement(PestanaLaminas, { ...props({ puede_cambiar_parametros: true, corrida_vigente: null }), verMigracion: true }));
    expect(admin).toMatch(/<a[^>]*href="\/administracion\/mesa-importar"[^>]*>Migración del prototipo \(una vez\)<\/a>/);
    expect(admin).toContain("Importa las decisiones del prototipo a la mesa. Se usa una sola vez");
    expect(admin).toContain('aria-describedby="ayuda-migracion-prototipo"');
    for (const otro of [html(createElement(PestanaLaminas, props({ puede_cambiar_parametros: false }))), html(createElement(PestanaLaminas, { ...props({ puede_cambiar_parametros: true }), verMigracion: false }))]) {
      expect(otro).not.toContain("mesa-importar");
      expect(otro).not.toContain("Migración del prototipo");
    }
    // La página calcula `verMigracion` con `esAdmin` en el servidor; el guard de /administracion/mesa-importar no cambia.
    const pagina = readFileSync(path.join(process.cwd(), "src/app/(app)/planificacion/mesa/page.tsx"), "utf8");
    expect(pagina).toContain("<MesaPanel esAdmin={esAdmin(r.rol)} />");
    expect(readFileSync(path.join(process.cwd(), "src/app/(app)/planificacion/mesa/mesa-panel.tsx"), "utf8")).toContain("verMigracion={esAdmin}");
  });
  it("sin corrida vigente, deshabilitados con «Recalcula el motor primero»", () => {
    const s = html(createElement(PestanaLaminas, props({ puede_cambiar_parametros: true, corrida_vigente: null })));
    expect(s).toContain("Recalcula el motor primero");
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Crear láminas desde Vector2<\/button>/);
  });
});

describe("estático (E1c)", () => {
  const leer = (r: string) => readFileSync(path.join(process.cwd(), r), "utf8");
  it("menú «Migración del prototipo (una vez)», solo admin", () => {
    const admin = NAV_SECTIONS.find((s) => s.title === "Administración");
    expect(admin?.links.find((l) => l.href === "/administracion/mesa-importar")?.label).toBe("Migración del prototipo (una vez)");
    expect(puedeVerRuta("planner", "/administracion/mesa-importar")).toBe(false);
  });
  it("las pantallas nuevas llaman a la API con api-client, nunca a Supabase", () => {
    for (const f of ["dialogos-catalogo.tsx", "desglose-gml.tsx", "vista-composicion.ts", "pestana-laminas.tsx", "lista-laminas.tsx"]) {
      const s = leer(`src/app/(app)/planificacion/mesa/${f}`);
      expect(s, f).not.toMatch(/supabase/i);
    }
    const dlg = leer("src/app/(app)/planificacion/mesa/dialogos-catalogo.tsx");
    expect(dlg).toContain("URL_CATALOGO_PREVIA");
    expect(dlg).toContain("URL_CATALOGO_DESHACER");
    expect(dlg).toContain("Revisé la vista previa");
    // Deshacer es destructivo: botón en rojo y casilla de revisión.
    expect(dlg).toMatch(/variante="peligro"[^>]*onClick=\{\(\) => void deshacer\(\)\}/);
    const panel = leer("src/app/(app)/planificacion/mesa/mesa-panel.tsx");
    expect(panel).toContain("confirmo_composicion: true");
    expect(panel).toContain('urlAccionLamina(d.id, "lamina-propia")');
  });
});
