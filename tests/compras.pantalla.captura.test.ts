import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DetalleCompra } from "../src/components/compras/detalle-compra";
import { CuerpoConfirmar, vistaConRechazo } from "../src/components/compras/dialogo-confirmar-compra";
import { DialogoQuitarLinea } from "../src/components/compras/dialogos-linea-compra";
import { CamposCabecera, DialogoCabecera } from "../src/components/compras/formulario-cabecera";
import { FormularioLinea } from "../src/components/compras/formulario-linea";
import { NuevaCompra } from "../src/components/compras/nueva-compra";
import { consultaCompras, leerParametrosCompras, PARAMETROS_COMPRAS_VACIOS } from "../src/components/compras/vista-compras";
import {
  borradorDeLinea,
  cabeceraVacia,
  nodosCaptura,
  cascadaNodos,
  cuadreEntregas,
  entregasDeBorrador,
  errorMotivo,
  estadoConfirmar,
  leerNumero,
  lineaDelError,
  lineaVacia,
  marcaAdmiteLote,
  mesesLlegada,
  mesPorDefecto,
  partirEntregas,
  razonNoQuitar,
  resumenLinea,
  textoAvisoCaptura,
  textoCompraCreada,
  textoConfirmarQuitarLinea,
  textoEntraAlFlujo,
  textoExcesoFila,
  textoRepartoActualizado,
  textosRespuestaEdicion,
  textoSinReparto,
  totalesCaptura,
  unidadDeMarca,
  unirEntregas,
  validarEdicionCabecera,
  validarLinea,
  validarNuevaCompra,
  type BorradorLinea,
} from "../src/components/compras/vista-captura";
import { dinero, imi, unidades } from "../src/components/compras/formato";
import { compraApiC12, compraApiCancelada, EQ, GEN, LINEA, MARCA_M8, MUN, NODO_M8, PROVEEDOR, TIENDA } from "./compras.fixture";
import { arbolConNodoNoVigente, borradorC12, borradorC20, c12ConEmbarque, catalogoCaptura, vistaPreviaConExceso } from "./compras.captura.pantalla.fixture";
import { destinoInterceptable, type ClicEnlace } from "../src/components/compras/use-guardia-salida";

/** 08p: la forma de pago de «Guardar» (obligatoria desde el borrador). */
const FORMA_PAGO = { pagos_con_igv: false, pagos: [{ tipo: "contado" as const, fecha: "2026-12-30", monto: 100 }] };

/** Captura manual, edición y confirmación de compras (ficha 08g §4): lógica pura de la pantalla, render de sus piezas y su estructura. */

/** UX 10 · A5: un rótulo obligatorio lleva el «*» aparte, en un `<span aria-hidden>` (antes iba escrito en el rótulo). */
const obligatorio = (rotulo: string) => `${rotulo}<span aria-hidden="true" class="ml-0.5 text-alerta">*</span>`;
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const cat = catalogoCaptura();
const VIAJE = "80000000-0000-4000-8000-000000000001";
const u1200 = unidades(1200);

/** ALFA · HOMBRE · URBANO · DENIM · 600 u en nov-2026 (la línea del hito 2 de Javier). */
const lineaAlfa = (extra: Partial<BorradorLinea> = {}): BorradorLinea => ({
  ...lineaVacia("2026-11"),
  genero: GEN.hombre,
  mundo: MUN.urbano,
  nodo: NODO_M8.urbano,
  marca: MARCA_M8.alfa,
  unidades: "600",
  costo: "12,5",
  ...extra,
});

describe("catálogo del formulario", () => {
  it("cascada género → mundo → línea con los nodos vigentes; CAMISA es GMLE con sus dos equivalencias", () => {
    const c = cascadaNodos(cat.nodos, GEN.hombre, MUN.formal);
    expect(c.generos.map((g) => g.nombre)).toEqual(["HOMBRE", "MUJER"]);
    expect(c.mundos.map((m) => m.nombre)).toEqual(["CASUAL", "FORMAL", "URBANO"]);
    expect(c.lineas).toEqual([{ id: NODO_M8.camisa, nombre: "CAMISA" }]);
    const camisa = cat.nodos.find((n) => n.nodoId === NODO_M8.camisa);
    expect(camisa?.gmle).toBe(true);
    expect(camisa?.equivalencias.map((e) => e.nombre)).toEqual(["MANGA LARGA", "MANGA CORTA"]);
  });

  it("un miembro de conjunto cuenta como su cabeza; solo las marcas al barrer o mixtas admiten lote", () => {
    expect(unidadDeMarca(MARCA_M8.john, cat.marcas)?.nombre).toBe("JOHN HOLDEN");
    expect(marcaAdmiteLote(MARCA_M8.beta, cat.marcas)).toBe(true);
    expect(marcaAdmiteLote(MARCA_M8.delta, cat.marcas)).toBe(true);
    expect(marcaAdmiteLote(MARCA_M8.alfa, cat.marcas)).toBe(false);
  });

  it("los meses de llegada empiezan en el de la compra (nunca antes) y suman los que ya trae la línea", () => {
    const m = mesesLlegada("2026-10-14", ["2026-09"]);
    expect(m[0]).toBe("2026-09");
    expect(m[1]).toBe("2026-10");
    expect(m).toContain("2029-10");
    expect(mesPorDefecto("2026-12-04")).toBe("2027-01");
    expect(leerNumero(" 1 250,5 ")).toBe(1250.5);
    expect(leerNumero("abc")).toBeNull();
  });
});

describe("validar una línea (R2, R3)", () => {
  it("específica con una sola entrega: viaja con el mes de llegada, sin agrupación y con el costo con coma", () => {
    const v = validarLinea(lineaAlfa({ descripcion: " Jean slim ", modelo: "" }), cat, { nueva: true });
    expect(v.errores).toEqual({});
    expect(v.cuerpo).toEqual({
      tipo: "especifica",
      genero_mundo_linea_id: NODO_M8.urbano,
      equivalencia_id: null,
      marca_id: MARCA_M8.alfa,
      agrupacion_marca_id: null,
      tallas: "ambas",
      unidades: 600,
      costo_unitario: 12.5,
      entregas: [{ periodo: "2026-11", unidades: 600 }],
      destino: "cd",
      tienda_id: null,
      nota: null,
      descripcion: "Jean slim",
      modelo: null,
    });
  });

  it("al editar (no nueva) no manda descripción ni modelo: siguen por su propio editor (D-08g-6)", () => {
    const v = validarLinea(lineaAlfa({ descripcion: "x" }), cat, { nueva: false });
    expect(v.cuerpo && "descripcion" in v.cuerpo).toBe(false);
  });

  it("campos obligatorios: producto, marca, unidades enteras y mes; en un nodo GMLE, la equivalencia", () => {
    const vacia = validarLinea(lineaVacia(""), cat, { nueva: true });
    expect(vacia.cuerpo).toBeNull();
    expect(vacia.errores).toMatchObject({ nodo: "Elige el género, el mundo y la línea.", marca: "Elige la marca.", mes: "Elige la llegada esperada." });
    expect(vacia.errores.unidades).toContain("número entero");
    const camisa = validarLinea(lineaAlfa({ mundo: MUN.formal, nodo: NODO_M8.camisa }), cat, { nueva: true });
    expect(camisa.errores.equivalencia).toBe("CAMISA se planifica por equivalencia: elige una.");
    const conEq = validarLinea(lineaAlfa({ mundo: MUN.formal, nodo: NODO_M8.camisa, equivalencia: EQ.corta }), cat, { nueva: true });
    expect(conEq.cuerpo).toMatchObject({ equivalencia_id: EQ.corta });
    expect(validarLinea(lineaAlfa({ unidades: "1,5" }), cat, { nueva: true }).errores.unidades).toBeDefined();
    expect(validarLinea(lineaAlfa({ costo: "-1" }), cat, { nueva: true }).errores.costo).toBeDefined();
  });

  it("agrupación en vez de marca: exactamente una de las dos viaja", () => {
    const { cuerpo } = validarLinea(lineaAlfa({ quien: "agrupacion", agrupacion: cat.agrupaciones[0].id }), cat, { nueva: true });
    expect(cuerpo).toMatchObject({ marca_id: null, agrupacion_marca_id: cat.agrupaciones[0].id });
    expect(validarLinea(lineaAlfa({ quien: "agrupacion" }), cat, { nueva: true }).errores.agrupacion).toBe("Elige la agrupación de marcas.");
  });

  it("lote al barrer: solo marcas al barrer o mixtas («ALFA no se trabaja al barrer»), con el alcance opcional", () => {
    const alfa = validarLinea(lineaAlfa({ tipo: "barrer_marca" }), cat, { nueva: true });
    expect(alfa.errores.marca).toBe("ALFA no se trabaja al barrer: usa una línea específica.");
    const beta = validarLinea(lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.beta, alcanceGeneros: [GEN.hombre] }), cat, { nueva: true });
    expect(beta.cuerpo).toMatchObject({ tipo: "barrer_marca", marca_id: MARCA_M8.beta, alcance: { generos: [GEN.hombre], mundos: [], lineas: [] } });
    expect(beta.cuerpo && "genero_mundo_linea_id" in beta.cuerpo).toBe(false);
    const sinAlcance = validarLinea(lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.beta }), cat, { nueva: true });
    expect(sinAlcance.cuerpo).toMatchObject({ alcance: null });
  });

  it("destino tienda pide la tienda y solo él la lleva", () => {
    expect(validarLinea(lineaAlfa({ destino: "tienda" }), cat, { nueva: true }).errores.tienda).toBe("Elige la tienda de destino.");
    expect(validarLinea(lineaAlfa({ destino: "tienda", tienda: TIENDA.t01 }), cat, { nueva: true }).cuerpo).toMatchObject({ destino: "tienda", tienda_id: TIENDA.t01 });
    expect(validarLinea(lineaAlfa({ destino: "cd", tienda: TIENDA.t01 }), cat, { nueva: true }).cuerpo).toMatchObject({ tienda_id: null });
  });

  it("partir en dos entregas (300 nov + 300 dic): suma en vivo «Faltan» / «Sobran» / «Asignadas 600 de 600»", () => {
    const partida = partirEntregas(lineaAlfa());
    expect(partida.entregas.map((e) => [e.mes, e.unidades])).toEqual([
      ["2026-11", "600"],
      ["2026-12", ""],
    ]);
    const faltan = { ...partida, entregas: [{ ...partida.entregas[0], unidades: "300" }, { ...partida.entregas[1], unidades: "200" }] };
    expect(cuadreEntregas(faltan)).toMatchObject({ cuadra: false, texto: "Faltan 100 u" });
    expect(validarLinea(faltan, cat, { nueva: true }).errores.entregas).toBe("Faltan 100 u");
    const sobran = { ...faltan, entregas: [faltan.entregas[0], { ...faltan.entregas[1], unidades: "400" }] };
    expect(cuadreEntregas(sobran).texto).toBe("Sobran 100 u");
    const cuadra = { ...faltan, entregas: [faltan.entregas[0], { ...faltan.entregas[1], unidades: "300" }] };
    expect(cuadreEntregas(cuadra)).toMatchObject({ cuadra: true, texto: "Asignadas 600 de 600" });
    expect(validarLinea(cuadra, cat, { nueva: true }).cuerpo?.entregas).toEqual([
      { periodo: "2026-11", unidades: 300 },
      { periodo: "2026-12", unidades: 300 },
    ]);
    expect(unirEntregas(cuadra)).toMatchObject({ partir: false, mes: "2026-11", entregas: [] });
  });

  it("dos entregas del mismo mes se funden (R3) y una fila vacía se señala", () => {
    const b = { ...lineaAlfa(), partir: true, entregas: [{ mes: "2026-12", unidades: "100", asignadas: 0, embarques: [] }, { mes: "2026-11", unidades: "200", asignadas: 0, embarques: [] }, { mes: "2026-12", unidades: "300", asignadas: 0, embarques: [] }] };
    expect(entregasDeBorrador(b)).toEqual([
      { periodo: "2026-11", unidades: 200 },
      { periodo: "2026-12", unidades: 400 },
    ]);
    const vacia = { ...b, entregas: [...b.entregas, { mes: "", unidades: "", asignadas: 0, embarques: [] }] };
    expect(validarLinea(vacia, cat, { nueva: true }).errores.entregas).toBe("Entrega 4: elige el mes y escribe unidades enteras mayores que cero.");
  });

  it("lo recibido manda (R8) y una entrega en un embarque no baja de lo asignado (R11)", () => {
    const c = c12ConEmbarque();
    const b = borradorDeLinea(c.lineas[0], cat.nodos);
    if (!b) throw new Error("la línea específica se edita");
    expect(b.partir).toBe(true);
    expect(b.entregas[0]).toMatchObject({ mes: "2026-11", unidades: "500", asignadas: 300, embarques: ["261101"] });
    expect(validarLinea({ ...b, unidades: "150", entregas: [{ ...b.entregas[0], unidades: "150" }] }, cat, { nueva: false, limites: { recibidas: 200, saldoCerrado: false } }).errores.unidades).toBe(
      "200 u ya recibidas: no puede quedar por debajo.",
    );
    const bajo = validarLinea({ ...b, unidades: "250", entregas: [{ ...b.entregas[0], unidades: "250" }] }, cat, { nueva: false, limites: { recibidas: 200, saldoCerrado: false } });
    expect(bajo.errores.entregas).toBe("La entrega de nov-2026 va en el embarque 261101 con 300 u: no puede bajar de eso. Para moverla, usa el embarque.");
    expect(unirEntregas(b)).toBe(b);
  });
});

describe("línea guardada → formulario y resumen", () => {
  it("C-000012 (ALFA · DENIM · centrales · 500 · S/ 38) se abre con su producto en cascada y una sola entrega", () => {
    const b = borradorDeLinea(compraApiC12().lineas[0], cat.nodos);
    expect(b).toMatchObject({ tipo: "especifica", genero: GEN.hombre, mundo: MUN.urbano, nodo: NODO_M8.urbano, marca: MARCA_M8.alfa, tallas: "centrales", unidades: "500", costo: "38", mes: "2026-11", partir: false });
  });

  it("el lote BETA de C-000020 se abre con sus tres entregas partidas", () => {
    const b = borradorDeLinea(borradorC20().lineas[0], cat.nodos);
    expect(b?.tipo).toBe("barrer_marca");
    expect(b?.entregas.map((e) => [e.mes, e.unidades])).toEqual([
      ["2026-12", "400"],
      ["2027-01", "350"],
      ["2027-02", "250"],
    ]);
  });

  it("resumen en dos renglones y totales de la compra nueva", () => {
    const [uno, dos] = resumenLinea(1, lineaAlfa(), cat, "PEN");
    expect(uno).toBe(`1 · Específica · HOMBRE · URBANO · DENIM · ALFA · ambas · 600 u · ${dinero("PEN", 12.5)} · llega nov-2026 · CD`);
    expect(dos).toBe("Entregas: nov 600");
    const lote = { ...lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.beta, unidades: "1000", costo: "" }), partir: true, entregas: [{ mes: "2026-11", unidades: "500", asignadas: 0, embarques: [] }, { mes: "2026-12", unidades: "500", asignadas: 0, embarques: [] }] };
    expect(resumenLinea(2, lote, cat, "USD")).toEqual([`2 · Lote al barrer · BETA · ambas · ${unidades(1000)} u · llega nov-2026 · CD`, "Entregas: nov 500 · dic 500"]);
    expect(totalesCaptura([lineaAlfa(), lote])).toEqual({ unidades: 1600, costo: 7500 });
    expect(totalesCaptura([lote])).toEqual({ unidades: 1000, costo: null });
  });

  it("quitar: el texto de la ficha y la razón cuando no se puede (ingresos, embarque, única línea de una confirmada)", () => {
    expect(textoConfirmarQuitarLinea(2, { unidades: 600 })).toBe("¿Quitar la línea 2 · 600 u? Deja de contar en el flujo. Queda en el historial.");
    const conEmbarque = c12ConEmbarque();
    expect(razonNoQuitar({ ...conEmbarque.lineas[0], unidades_recibidas: 0 }, conEmbarque)).toBe("Va en el embarque 261101: sácala primero del embarque.");
    expect(razonNoQuitar(conEmbarque.lineas[0], conEmbarque)).toBe("Tiene ingresos registrados: no se puede quitar.");
    const c = compraApiC12();
    expect(razonNoQuitar(c.lineas[0], c)).toBe("Es la única línea: para dejar la compra sin líneas, cancélala.");
    const b = borradorC12();
    expect(razonNoQuitar(b.lineas[0], b)).toBeNull();
  });
});

describe("cabecera", () => {
  const cab = { ...cabeceraVacia("2026-12-04", ""), proveedorId: PROVEEDOR.norte };
  const cuerpoAlfa = validarLinea(lineaAlfa(), cat, { nueva: true }).cuerpo;
  if (!cuerpoAlfa) throw new Error("la línea de ejemplo es válida");

  it("compra nueva: proveedor, al menos una línea y la OC con el patrón de siempre", () => {
    expect(validarNuevaCompra(cabeceraVacia("2026-12-04", ""), []).errores).toMatchObject({ proveedor: "Elige el proveedor o créalo.", lineas: "Agrega al menos una línea." });
    expect(validarNuevaCompra({ ...cab, oc: "#4500" }, [cuerpoAlfa]).errores.oc).toContain("La OC admite");
    // 08p (R-2): sin forma de pago no hay cuerpo.
    expect(validarNuevaCompra({ ...cab, oc: " 4500123 " }, [cuerpoAlfa])).toEqual({ errores: { pagos: "Indica la forma de pago." }, cuerpo: null });
    expect(validarNuevaCompra({ ...cab, oc: " 4500123 " }, [cuerpoAlfa], { ...FORMA_PAGO, pagos: [] }).errores.pagos).toBe("Indica la forma de pago.");
    const ok = validarNuevaCompra({ ...cab, oc: " 4500123 ", referencia: "PO-77", viaje: VIAJE }, [cuerpoAlfa], FORMA_PAGO);
    expect(ok.cuerpo).toMatchObject({ proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-12-04", moneda: "PEN", numero_oc: "4500123", referencia: "PO-77", nota: null, viaje_id: VIAJE, ...FORMA_PAGO });
  });

  it("editar cabecera: solo viaja lo que cambió, con la revisión; motivo obligatorio en una confirmada (R6)", () => {
    const c = compraApiC12();
    const base = { proveedorId: c.proveedor.id, fecha: c.fecha_compra, moneda: c.moneda, oc: "", referencia: c.referencia ?? "", nota: "", viaje: "" };
    expect(validarEdicionCabecera(c, base, "x").errores.general).toBe("No cambiaste nada de la cabecera.");
    expect(validarEdicionCabecera(c, { ...base, moneda: "USD" }, "").errores.motivo).toBe("Escribe el motivo del cambio: la compra ya está confirmada.");
    expect(validarEdicionCabecera(c, { ...base, moneda: "USD", referencia: "" }, " Error de tipeo ").cuerpo).toEqual({ revision: c.revision, moneda: "USD", referencia: null, motivo: "Error de tipeo" });
    const b = borradorC12();
    expect(validarEdicionCabecera(b, { ...base, fecha: "2026-10-01" }, "").cuerpo).toEqual({ revision: b.revision, fecha_compra: "2026-10-01" });
    expect(errorMotivo("borrador", "")).toBeNull();
    expect(errorMotivo("recibida", " ")).not.toBeNull();
  });

  it("`?nueva=1` vive en la URL de Compras y vuelve igual", () => {
    const p = leerParametrosCompras((k) => new URLSearchParams("nueva=1").get(k));
    expect(p).toEqual({ ...PARAMETROS_COMPRAS_VACIOS, nueva: true });
    expect(consultaCompras(p)).toBe("nueva=1");
  });
});

describe("avisos, errores y confirmar", () => {
  const c = borradorC12();

  it("mensajes de la compra creada y de los avisos (con el número de línea desde 1)", () => {
    expect(textoCompraCreada("C-000123")).toBe("C-000123 quedó en Negociación. Cuando esté lista, envíala a aprobación: hasta que se emita su OC, suma en el flujo como compra sin OC.");
    expect(textoAvisoCaptura({ aviso: "sin_reparto", linea: 1, detalle: "DELTA no tiene reparto aprobado." })).toBe("Línea 2: DELTA no tiene reparto aprobado.");
    expect(textoAvisoCaptura({ aviso: "viaje_no_asignado", linea: null })).toContain("asígnalo desde el detalle");
    expect(lineaDelError({ error: "x", codigo: "gml_inactivo", detalle: { linea: 2 } })).toBe(2);
    expect(lineaDelError({ error: "x", codigo: "oc_repetida", compra: "C-000101" })).toBeNull();
    expect(textosRespuestaEdicion({ avisos_edicion: ["reparto_actualizado", "vuelve_a_confirmada"], detalle_avisos: { reparto_actualizado: { de: 2, a: 3 } }, avisos: [{ aviso: "entrega_pasada", linea: 0 }] })).toEqual([
      "El lote se repartió con la versión 3 (antes tenía la 2).",
      "La compra tenía todo recibido y ahora queda saldo pendiente: vuelve a «Confirmada».",
      "Alguna entrega es de un mes ya cerrado: quedará vencida hasta confirmar su ingreso.",
    ]);
  });

  it("vista previa: lo que entra al flujo, el exceso por fila y mes, el lote sin reparto y el reparto que cambia", () => {
    expect(textoEntraAlFlujo("C-000123", { unidades: 1200, llegadas: { desde: "2026-11", hasta: "2027-01" } })).toBe(`Al confirmar, C-000123 entra al flujo: ${u1200} u entre nov-2026 y ene-2027.`);
    expect(textoEntraAlFlujo("C-000123", { unidades: 600, llegadas: { desde: "2026-11", hasta: "2026-11" } })).toBe("Al confirmar, C-000123 entra al flujo: 600 u en nov-2026.");
    expect(textoExcesoFila(vistaPreviaConExceso().excede_tope[0])).toBe(`HOMBRE · URBANO · DENIM × RECONOCIDO · nov-2026 · IMI ${imi(15.1)} · ${unidades(1127)} u sobre el tope`);
    expect(textoSinReparto(c, { linea_id: LINEA.c12, marca: "BETA" })).toBe("La línea 1 (BETA al barrer) no tiene reparto aprobado en Marcas al barrer: apruébalo o cámbiala a específica.");
    expect(textoRepartoActualizado(c, { linea_id: LINEA.c12, de: 2, a: 3 })).toBe("La línea 1 se repartirá con la versión 3 (el borrador tenía la 2).");
  });

  it("confirmar: con exceso exige justificación (1 a 300); un lote sin reparto lo bloquea; sin exceso, directo (R13, R9)", () => {
    const v = vistaPreviaConExceso();
    expect(estadoConfirmar(null, "")).toMatchObject({ habilitado: false });
    expect(estadoConfirmar(v, "")).toEqual({ habilitado: false, pideJustificacion: true, error: null });
    expect(estadoConfirmar(v, "Feria con descuento")).toEqual({ habilitado: true, pideJustificacion: true, error: null });
    expect(estadoConfirmar(v, "x".repeat(301)).habilitado).toBe(false);
    expect(estadoConfirmar({ ...v, excede_tope: [] }, "")).toEqual({ habilitado: true, pideJustificacion: false, error: null });
    expect(estadoConfirmar({ ...v, sin_reparto: [{ linea_id: LINEA.c12, marca: "BETA" }] }, "x").habilitado).toBe(false);
  });

  it("si confirmar responde `exceso_sin_justificar`, la vista toma el exceso que mandó la API (nunca decide la pantalla)", () => {
    const sin = { ...vistaPreviaConExceso(), excede_tope: [], exceso_evaluado: false };
    const ex = vistaPreviaConExceso().excede_tope;
    expect(vistaConRechazo(sin, "exceso_sin_justificar", { excede_tope: ex })).toMatchObject({ excede_tope: ex, exceso_evaluado: true });
    expect(vistaConRechazo(sin, "compra_cambio", { error: "x" })).toBe(sin);
  });
});

describe("render", () => {
  const acciones = { onEditarCabecera: noop, onAgregarLinea: noop, onEditarLinea: noop, onQuitarLinea: noop };
  const detalle = (compra: ReturnType<typeof borradorC12>, puedeEscribir: boolean) =>
    html(createElement(DetalleCompra, { compra, puedeEscribir, captura: acciones, onConfirmarCompra: puedeEscribir ? noop : undefined, onEtapa: noop, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));

  it("planner en Negociación (08h): «Enviar a aprobación», «Editar cabecera», «+ Agregar línea», «Editar» y «Quitar»; ya no «Confirmar compra»", () => {
    const h = detalle(borradorC12({ confirmar: false, emitir_oc: false, proponer: true, desestimar: true, mover_llegada: true }), true);
    for (const t of ["Enviar a aprobación", "Desestimar", "Mover llegada esperada…", "Editar cabecera", "+ Agregar línea", "Editar", "Quitar", "Negociación: suma en el flujo como compra sin OC. Cuando esté lista, envíala a aprobación."]) expect(h, t).toContain(t);
    expect(h).not.toContain("Confirmar compra");
    expect(h).not.toContain("Emitir OC");
  });

  it("en Aprobación SA el gestor ve «Emitir OC» (con `confirmar` como alias en la ventana de despliegue)", () => {
    const sa = { ...borradorC12({ editar: false, confirmar: true }), etapa: "aprobacion_sa" as const };
    expect(detalle(sa, true)).toContain("Emitir OC");
    // Sin `puedeEscribir` (o sin `onConfirmarCompra`), no.
    expect(detalle(sa, false)).not.toContain("Emitir OC");
    // `confirmar` en una compra que todavía está en Negociación no ofrece «Emitir OC».
    expect(detalle(borradorC12({ confirmar: true }), true)).not.toContain("Emitir OC");
  });

  it("comprador en un borrador ajeno: edita, sin enviar a aprobación: dice quién la envía", () => {
    const h = detalle(borradorC12({ confirmar: false, proponer: false }), false);
    expect(h).toContain("Editar cabecera");
    expect(h).toContain("+ Agregar línea");
    expect(h).not.toContain("Confirmar compra");
    expect(h).not.toContain("Enviar a aprobación");
    expect(h).toContain("La envía a aprobación quien la creó, el gerente de compras, el planner o el administrador.");
  });

  it("comprador en el borrador de otro o en una confirmada, y cualquiera en una cancelada: nada nuevo", () => {
    for (const compra of [borradorC12({ editar: false, confirmar: false }), { ...compraApiCancelada(), puede: { ...compraApiCancelada().puede, editar: false } }]) {
      const h = detalle(compra, false);
      expect(h).not.toContain("Editar cabecera");
      expect(h).not.toContain("+ Agregar línea");
      expect(h).not.toContain("Confirmar compra");
    }
  });

  it("una línea con ingresos o en un embarque muestra «Quitar» deshabilitado con la razón", () => {
    const c = { ...c12ConEmbarque(), puede: { ...c12ConEmbarque().puede, editar: true } };
    const h = detalle(c, true);
    expect(h).toContain("Tiene ingresos registrados: no se puede quitar.");
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*title="Tiene ingresos registrados: no se puede quitar\."[^>]*>Quitar<\/button>/);
  });

  it("Nueva compra: cabecera con «Llegada esperada», líneas vacías con «+ Agregar línea», total y «Guardar compra»", () => {
    const h = html(createElement(NuevaCompra, { catalogo: cat, proveedores: [{ id: PROVEEDOR.norte, nombre: "Proveedor Norte", moneda: "USD", contacto_compras: true }], viajes: [{ id: "v-1", codigo: "261101", nombre: "Feria Sur", estado: "abierto", fecha_inicio: "2026-11-01" }], viajeInicial: "v-1", hoy: "2026-12-04", onCreada: noop, onSalir: noop }));
    for (const t of ["Nueva compra", '<span aria-hidden="true">←</span>Volver a Compras', obligatorio("Proveedor"), obligatorio("Fecha de compra"), obligatorio("Moneda"), "OC", "Referencia", "Viaje", "Sin viaje", "261101 · Feria Sur", "Todavía no hay líneas", "+ Agregar línea", "Total:", "0 u", "Guardar compra", "Llegada esperada (todas las líneas)", 'value="2026-12-04"'])
      expect(h, t).toContain(t);
    // UX 10 · A5: sin «*» escrito en los rótulos; los controles obligatorios lo dicen con `aria-required`.
    expect(h).not.toMatch(/(Proveedor|Fecha de compra|Moneda)\*/);
    expect(h).toMatch(/<input[^>]*role="combobox"[^>]*aria-required="true"/);
    expect(h).toMatch(/<input[^>]*type="date"[^>]*aria-required="true"|<input[^>]*aria-required="true"[^>]*type="date"/);
    expect(h).toContain("Los campos con * son obligatorios.");
  });

  it("formulario de línea: tipo, cascada, marca o agrupación, tallas, llegada esperada y «Partir en varias entregas»; descripción y modelo solo si es nueva", () => {
    const props = { valor: lineaAlfa(), onCambiar: noop, catalogo: cat, moneda: "PEN" as const, fechaCompra: "2026-10-14", errores: {} };
    const h = html(createElement(FormularioLinea, { ...props, nueva: true }));
    for (const t of ["Específica", "Lote al barrer de una marca", obligatorio("Género"), obligatorio("Mundo"), obligatorio("Línea"), obligatorio("Marca o agrupación"), "Agrupación de marcas", "Centrales", "Extremas", "Ambas", obligatorio("Unidades"), "Costo unitario (S/)", obligatorio("Llegada esperada"), "nov-2026", "Partir en varias entregas", "Destino", "Intercompany directo", "Descripción", "Modelo", "Guarda la compra para agregar fotos."])
      expect(h, t).toContain(t);
    expect(h).toContain('inputMode="numeric"');
    expect(h).toContain('inputMode="decimal"');
    expect(h).not.toMatch(/(Género|Mundo|Línea|Marca o agrupación|Unidades|Llegada esperada)\*/);
    expect(h.match(/aria-required="true"/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    expect(html(createElement(FormularioLinea, { ...props, nueva: false }))).not.toContain("Guarda la compra para agregar fotos.");
  });

  it("formulario de un lote: solo marcas al barrer, aviso de marca sin reparto (planner) y alcance opcional", () => {
    const props = { onCambiar: noop, catalogo: cat, moneda: "PEN" as const, fechaCompra: "2026-10-14", errores: {}, nueva: true };
    const delta = html(createElement(FormularioLinea, { ...props, valor: lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.delta }) }));
    expect(delta).toContain("DELTA no tiene reparto aprobado: el borrador se guarda, pero no se podrá confirmar hasta aprobarlo en Marcas al barrer.");
    expect(delta).toContain("Alcance (opcional): todos los GML de la marca");
    expect(delta).not.toContain(">ALFA<");
    const beta = html(createElement(FormularioLinea, { ...props, valor: lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.beta }) }));
    expect(beta).not.toContain("no tiene reparto aprobado");
    const comprador = html(createElement(FormularioLinea, { ...props, catalogo: catalogoCaptura(false), valor: lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.delta }) }));
    expect(comprador).not.toContain("no tiene reparto aprobado");
  });

  it("entregas partidas: la suma en vivo y el chip del embarque con el mes fijo", () => {
    const b = borradorDeLinea(c12ConEmbarque().lineas[0], cat.nodos);
    if (!b) throw new Error("la línea se edita");
    const h = html(createElement(FormularioLinea, { valor: { ...b, entregas: [...b.entregas, { mes: "2026-12", unidades: "", asignadas: 0, embarques: [] }] }, onCambiar: noop, catalogo: cat, moneda: "PEN", fechaCompra: "2026-10-14", nueva: false, limites: { recibidas: 200, saldoCerrado: false }, errores: {} }));
    for (const t of ["Llegada esperada por entrega", "Asignadas 500 de 500", "Embarque 261101", "300 u en embarque: el mes no cambia y no puede bajar de eso. Para moverla, usa el embarque.", "+ Entrega", "200 u ya recibidas: no puede quedar por debajo."]) expect(h, t).toContain(t);
    expect(h).not.toContain("Una sola entrega");
  });

  it("cabecera: proveedor con el autocompletado de 08c; la OC y el viaje solo en la compra nueva", () => {
    const props = { valor: cabeceraVacia("2026-12-04", ""), onCambiar: noop, proveedores: [], errores: { proveedor: "Elige el proveedor o créalo." } };
    const nueva = html(createElement(CamposCabecera, { ...props, conOc: true, viajes: [] }));
    expect(nueva).toContain('role="combobox"');
    expect(nueva).toContain("Elige el proveedor o créalo.");
    expect(nueva).toContain(">OC<");
    const edicion = html(createElement(CamposCabecera, { ...props, conOc: false, viajes: null }));
    expect(edicion).not.toContain(">OC<");
    expect(edicion).not.toContain("Sin viaje");
  });

  it("vista previa de confirmar: entra al flujo, exceso por fila y mes, sin reparto, sin evaluar y reparto que cambia", () => {
    const c = borradorC12();
    const h = html(createElement(CuerpoConfirmar, { compra: c, vista: vistaPreviaConExceso(), cargando: false }));
    expect(h).toContain(`Al confirmar, C-000012 entra al flujo: ${u1200} u entre nov-2026 y ene-2027.`);
    expect(h).toContain(`HOMBRE · URBANO · DENIM × RECONOCIDO · nov-2026 · IMI ${imi(15.1)} · ${unidades(1127)} u sobre el tope`);
    const otra = html(
      createElement(CuerpoConfirmar, {
        compra: c,
        vista: { ...vistaPreviaConExceso(), excede_tope: [], exceso_evaluado: false, sin_reparto: [{ linea_id: LINEA.c12, marca: "BETA" }], reparto_actualizado: [{ linea_id: LINEA.c12, de: 2, a: 3 }] },
        cargando: false,
      }),
    );
    expect(otra).toContain("No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual.");
    expect(otra).toContain("La línea 1 (BETA al barrer) no tiene reparto aprobado en Marcas al barrer");
    expect(otra).toContain("La línea 1 se repartirá con la versión 3 (el borrador tenía la 2).");
    expect(html(createElement(CuerpoConfirmar, { compra: c, vista: null, cargando: true }))).toContain("Calculando qué pasa al emitir la OC…");
  });

  it("quitar y editar cabecera piden «Motivo*» en una confirmada y no en un borrador", () => {
    const conf = compraApiC12();
    const q = html(createElement(DialogoQuitarLinea, { compra: conf, linea: conf.lineas[0], numero: 1, onHecho: noop, onRecargar: noop, onCerrar: noop }));
    expect(q).toContain("¿Quitar la línea 1 · 500 u? Deja de contar en el flujo. Queda en el historial.");
    expect(q).toContain("Motivo*");
    const borr = borradorC12();
    expect(html(createElement(DialogoQuitarLinea, { compra: borr, linea: borr.lineas[0], numero: 1, onHecho: noop, onRecargar: noop, onCerrar: noop }))).not.toContain("Motivo*");
    const cab = html(createElement(DialogoCabecera, { compra: conf, proveedores: [], onHecho: noop, onRecargar: noop, onCerrar: noop }));
    expect(cab).toContain("Editar cabecera de C-000012");
    // UX 10 · A5: «Motivo» con el «*» aparte (`aria-hidden`) y `aria-required` en su campo.
    expect(cab).toContain(obligatorio("Motivo"));
    expect(cab).not.toContain("Motivo*");
    expect(cab).toContain('value="Proveedor Norte"');
  });
});

describe("línea vieja con un nodo que ya no está vigente (QA 08g)", () => {
  const catViejo = { ...cat, nodos: nodosCaptura(arbolConNodoNoVigente()) };
  const lineaVieja = { ...compraApiC12().lineas[0], gml_id: NODO_M8.terno, equivalencia_id: EQ.ternoX, ruta: "HOMBRE · FORMAL · TERNO › TERNO SLIM" };

  it("la cascada no lo ofrece a una línea nueva, pero sí a la línea que ya lo tiene, marcado «(no vigente)»", () => {
    expect(cascadaNodos(catViejo.nodos, GEN.hombre, MUN.formal).lineas.map((l) => l.nombre)).toEqual(["CAMISA"]);
    expect(cascadaNodos(catViejo.nodos, GEN.hombre, MUN.formal, NODO_M8.terno).lineas).toEqual([
      { id: NODO_M8.camisa, nombre: "CAMISA" },
      { id: NODO_M8.terno, nombre: "TERNO (no vigente)" },
    ]);
  });

  it("se abre con su producto y se guarda cambiando solo el costo: la validación no exige cambiar el nodo ni la equivalencia", () => {
    const b = borradorDeLinea(lineaVieja, catViejo.nodos);
    if (!b) throw new Error("la línea se edita");
    expect(b).toMatchObject({ genero: GEN.hombre, mundo: MUN.formal, nodo: NODO_M8.terno, equivalencia: EQ.ternoX });
    const v = validarLinea({ ...b, costo: "41" }, catViejo, { nueva: false });
    expect(v.errores).toEqual({});
    expect(v.cuerpo).toMatchObject({ genero_mundo_linea_id: NODO_M8.terno, equivalencia_id: EQ.ternoX, costo_unitario: 41 });
  });

  it("el formulario lo muestra elegido y avisa; el alcance de un lote no ofrece nodos que no están vigentes", () => {
    const b = borradorDeLinea(lineaVieja, catViejo.nodos);
    if (!b) throw new Error("la línea se edita");
    const props = { onCambiar: noop, catalogo: catViejo, moneda: "PEN" as const, fechaCompra: "2026-10-14", nueva: false, errores: {} };
    const h = html(createElement(FormularioLinea, { ...props, valor: b, original: { nodo: b.nodo, equivalencia: b.equivalencia } }));
    expect(h).toMatch(/<option value="[^"]+" selected="">TERNO \(no vigente\)<\/option>/);
    expect(h).toMatch(/<option value="[^"]+" selected="">TERNO SLIM \(no vigente\)<\/option>/);
    expect(h).toContain("Ya no está vigente: puedes dejarla así o elegir otra.");
    const lote = html(createElement(FormularioLinea, { ...props, nueva: true, valor: lineaAlfa({ tipo: "barrer_marca", marca: MARCA_M8.beta }) }));
    expect(lote).not.toContain("TERNO");
  });
});

describe("guardia de salida de «Nueva compra» (QA 08g)", () => {
  const AQUI = "https://vector.example/compras/registro?nueva=1";
  const clic = (extra: Partial<ClicEnlace>): ClicEnlace => ({ href: "/compras/flujo", target: null, descarga: false, boton: 0, modificadores: false, yaCancelado: false, ...extra });

  it("frena los enlaces internos que salen de la pantalla (el menú) y deja pasar los que no salen", () => {
    expect(destinoInterceptable(clic({}), AQUI)).toBe("/compras/flujo");
    expect(destinoInterceptable(clic({ href: "/compras/registro" }), AQUI)).toBe("/compras/registro");
    expect(destinoInterceptable(clic({ href: "/compras/registro?nueva=1#lineas" }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ target: "_blank" }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ modificadores: true }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ boton: 1 }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ descarga: true }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ href: "https://otro.example/x" }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ href: "mailto:a@b.c" }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ yaCancelado: true }), AQUI)).toBeNull();
    expect(destinoInterceptable(clic({ href: null }), AQUI)).toBeNull();
  });

  it("la pantalla usa la guardia (Atrás, enlaces y cerrar la pestaña) y quita su entrada del historial antes de navegar ella misma", () => {
    const RAIZ = path.resolve(__dirname, "..");
    const guardia = readFileSync(path.join(RAIZ, "src/components/compras/use-guardia-salida.ts"), "utf8");
    for (const t of ['addEventListener("popstate"', 'addEventListener("click", alClic, true)', 'addEventListener("beforeunload"', "window.history.pushState({ [MARCA]: true }"]) expect(guardia, t).toContain(t);
    const nueva = readFileSync(path.join(RAIZ, "src/components/compras/nueva-compra.tsx"), "utf8");
    expect(nueva).toContain("useGuardiaSalida(hayCambios)");
    expect(nueva).toMatch(/await guardia\.retirar\(\);\s*await onCreada/);
    expect(nueva).toContain("guardia.pedido ? guardia.salir() : volver()");
  });
});

describe("estructura", () => {
  const RAIZ = path.resolve(__dirname, "..");
  const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");

  it("«Nueva compra» está en la lista para los tres roles (no depende de `puedeEscribir`) y abre `?nueva=1`", () => {
    const panel = fuente("src/app/(app)/compras/registro/registro-panel.tsx");
    expect(panel).toMatch(/\{\/\*[^*]*\*\/\}\s*<Button className="order-first w-full sm:order-none sm:w-auto" onClick=\{\(\) => irA\(\{ \.\.\.parametros, nueva: true/);
    expect(panel).toContain("if (parametros.nueva) {");
    expect(fuente("src/app/(app)/compras/registro/nueva/page.tsx")).toContain('redirect("/compras/registro?nueva=1")');
  });

  it("las llamadas nuevas van por `api` a las rutas del contrato de 08g", () => {
    const h = fuente("src/lib/compras/use-compras.ts");
    for (const t of ['api.post<RespuestaCrearCompraApi>("/api/compras"', "api.patch<RespuestaEdicionApi>(urlCompra(compraId)", "/lineas`, cuerpo)", "/lineas/${lineaId}`, cuerpo)", "api.delete<RespuestaEdicionApi>(", "/confirmar`, cuerpo)", "/confirmar?previsualizar=1`"])
      expect(h, t).toContain(t);
  });

  it("los formularios se deshabilitan mientras envían, no se cierran a medias y muestran el error de la API con «Recargar»", () => {
    for (const f of ["formulario-cabecera", "dialogos-linea-compra", "dialogo-confirmar-compra"]) {
      const c = fuente(`src/components/compras/${f}.tsx`);
      expect(c, f).toContain("cerrable={!accion.ocupado}");
      expect(c, f).toMatch(/disabled=\{accion\.ocupado/);
      expect(c, f).toContain("<AlertaErrorCompra");
    }
    expect(fuente("src/components/compras/alerta-error-compra.tsx")).toContain('"compra_cambio"');
    expect(fuente("src/components/compras/nueva-compra.tsx")).toContain("disabled={accion.ocupado}");
    expect(fuente("src/components/compras/nueva-compra.tsx")).toContain("<DialogoConfirmar");
  });
});
