import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  actorCaptura,
  argsConfirmarCompra,
  argsGuardarLinea,
  avisosApi,
  avisosDeEstado,
  cambiosDeCabecera,
  debeRehacerReparto,
  decidirExceso,
  errorDeCaptura,
  interpretarResultadoCaptura,
  mensajeDeRechazo,
  MOTIVOS_CAPTURA,
  prepararLinea,
  recepcionesReclasificadas,
  repartosParaConfirmar,
  respuestaEdicion,
  resumenLinea,
  validarAcceso,
  catalogoParaValidar,
  errorDeAcceso,
  MENSAJE_YA_NO_ES_BORRADOR,
  validarEdicionLinea,
  validarMotivo,
  validarQuitarLinea,
  type CompraParaCabecera,
  type LineaActual,
  type LineaEntrada,
  type OpcionesLinea,
  type PayloadLineaCaptura,
} from "@/lib/compras/captura";
import {
  confirmarSchema,
  crearCompraSchema,
  editarCompraSchema,
  guardarLineaSchema,
  lineaCapturaSchema,
  previsualizarQuerySchema,
  quitarLineaSchema,
} from "@/lib/compras/esquemas";
import { ESTADO_HTTP_ERROR_COMPRA, MENSAJE_ERROR_COMPRA } from "@/lib/compras/tipos-api";
import { MAX_ENTREGAS, MAX_LINEAS_COMPRA } from "@/lib/compras/tipos";
import { AGR_M8, MARCA_M8, NODO_M8, PROVEEDOR, TIENDA } from "./compras.fixture";
import { BETA_V2, EQ_M8, estadoImportacionBase } from "./compras.estado.fixture";

/** 08p: la forma de pago es obligatoria al crear (R-2); estas pruebas no la miran. */
const FORMA_PAGO = { pagos_con_igv: false, pagos: [{ tipo: "contado" as const, fecha: "2026-12-30", monto: 100 }] };

/**
 * Captura manual de compras (ficha 08g §5, R1–R20): las funciones puras de `src/lib/compras/captura.ts`, los esquemas de las cinco rutas
 * y la independencia de compras frente al flujo. Las reglas que solo puede garantizar la base bajo candado (R4 a mitad de función, R7
 * evento único, R11 embarques, R12 OC) se prueban aquí en su traducción (código, estado HTTP y texto) y en
 * `compras.captura.handlers.test.ts` con el doble de las funciones. Todo inventado (marcas ALFA, BETA, …).
 */

const cat = () => estadoImportacionBase();
const OP: OpcionesLinea = { fecha_compra: "2026-10-10", k_prima: "2026-09", reparto_obligatorio: false, con_ficha: true };

const especifica = (p: Partial<LineaEntrada> = {}): LineaEntrada => ({
  tipo: "especifica",
  genero_mundo_linea_id: NODO_M8.urbano,
  marca_id: MARCA_M8.alfa,
  tallas: "ambas",
  unidades: 500,
  costo_unitario: 38,
  entregas: [{ periodo: "2026-11", unidades: 500 }],
  destino: "cd",
  nota: null,
  ...p,
});

const lote = (p: Partial<LineaEntrada> = {}): LineaEntrada => ({
  tipo: "barrer_marca",
  marca_id: MARCA_M8.beta,
  alcance: null,
  tallas: "ambas",
  unidades: 1000,
  entregas: [
    { periodo: "2026-12", unidades: 400 },
    { periodo: "2027-01", unidades: 600 },
  ],
  destino: "cd",
  nota: null,
  ...p,
});

const preparar = (l: LineaEntrada, op: Partial<OpcionesLinea> = {}, rehacer = true) => prepararLinea(l, cat(), { ...OP, ...op }, rehacer);
const ok = (r: ReturnType<typeof preparar>) => {
  if (!r.ok) throw new Error(`rechazo inesperado: ${r.rechazo.motivo} · ${r.rechazo.mensaje}`);
  return r;
};
const rechazo = (r: ReturnType<typeof preparar>) => (r.ok ? null : r.rechazo.motivo);

const actual = (p: Partial<LineaActual> = {}): LineaActual => ({
  id: "linea-1",
  activo: true,
  tipo: "barrer_marca",
  genero_mundo_linea_id: null,
  equivalencia_id: null,
  marca_id: MARCA_M8.beta,
  agrupacion_marca_id: null,
  tallas: "ambas",
  unidades: 1000,
  unidades_recibidas: 0,
  costo_unitario: 22.5,
  destino: "cd",
  tienda_id: null,
  alcance: { generos: [], mundos: [], lineas: [] },
  nota: null,
  clave_importacion: null,
  entregas: [
    { periodo: "2026-12", unidades: 400 },
    { periodo: "2027-01", unidades: 600 },
  ],
  recepciones: [],
  reparto_version: 2,
  ...p,
});

const payloadDe = (l: LineaEntrada, rehacer = false): PayloadLineaCaptura => ok(preparar(l, { con_ficha: false }, rehacer)).payload;

// ─── R1 · Nace en borrador ───

describe("R1 · la compra nace en borrador a nombre de quien la crea", () => {
  it("el actor de la captura: el comprador va restringido (la base lo frena fuera de sus borradores); planner y admin no", () => {
    expect(actorCaptura({ id: "p1", nombre: "Comprador Uno", rol: "comprador" })).toEqual({ perfil_id: "p1", nombre: "Comprador Uno", restringido: true });
    expect(actorCaptura({ id: "p2", nombre: "Planner Uno", rol: "planner" })).toEqual({ perfil_id: "p2", nombre: "Planner Uno" });
    expect(actorCaptura({ id: "p3", nombre: "Admin", rol: "admin" })).not.toHaveProperty("restringido");
  });

  it("crearCompraSchema no deja elegir estado, origen ni dueño (el estado lo pone la base: borrador)", () => {
    const base = { proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [{ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 10, entregas: [{ periodo: "2026-11", unidades: 10 }] }], ...FORMA_PAGO };
    expect(crearCompraSchema.safeParse(base).success).toBe(true);
    for (const extra of [{ estado: "confirmada" }, { origen: "carga_inicial" }, { perfil_id: PROVEEDOR.norte }]) {
      const r = crearCompraSchema.safeParse({ ...base, ...extra });
      expect(r.success, JSON.stringify(extra)).toBe(false);
      if (!r.success) expect(r.error.issues[0].message).toMatch(/Dato desconocido/);
    }
  });
});

// ─── R2 · Línea válida (regla 15) ───

describe("R2 · línea válida: la misma regla 15 que el importador", () => {
  it("una específica con GML y marca pasa; con agrupación también", () => {
    expect(ok(preparar(especifica())).payload).toMatchObject({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, agrupacion_marca_id: null, repartos: [] });
    expect(ok(preparar(especifica({ marca_id: null, agrupacion_marca_id: AGR_M8.reconocido }))).payload.agrupacion_marca_id).toBe(AGR_M8.reconocido);
  });

  it("rechaza GML inactivo, marca inactiva, equivalencia de otro nodo, tienda cerrada y un lote de una marca que no es al barrer", () => {
    expect(rechazo(preparar(especifica({ genero_mundo_linea_id: NODO_M8.inactivo })))).toBe("gml_inactivo");
    const inactiva = preparar(especifica({ marca_id: MARCA_M8.inactiva }));
    expect(rechazo(inactiva)).toBe("marca_inactiva");
    if (!inactiva.ok) expect(inactiva.rechazo.mensaje).toMatch(/desactivada/);
    expect(rechazo(preparar(especifica({ equivalencia_id: EQ_M8.ternoX })))).not.toBeNull();
    expect(rechazo(preparar(especifica({ destino: "tienda", tienda_id: "70000000-0000-4000-8000-000000000004" })))).not.toBeNull();
    expect(rechazo(preparar(lote({ marca_id: MARCA_M8.alfa })))).not.toBeNull();
  });

  it("el esquema: específica con exactamente una de marca o agrupación; barrer_mezcla no entra (M9a); tienda ⇔ destino tienda", () => {
    const linea = { tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, unidades: 10, entregas: [{ periodo: "2026-11", unidades: 10 }] };
    expect(lineaCapturaSchema.safeParse({ ...linea, marca_id: MARCA_M8.alfa }).success).toBe(true);
    expect(lineaCapturaSchema.safeParse({ ...linea }).success).toBe(false);
    expect(lineaCapturaSchema.safeParse({ ...linea, marca_id: MARCA_M8.alfa, agrupacion_marca_id: AGR_M8.reconocido }).success).toBe(false);
    const mezcla = lineaCapturaSchema.safeParse({ ...linea, tipo: "barrer_mezcla", marca_id: MARCA_M8.alfa });
    expect(mezcla.success).toBe(false);
    if (!mezcla.success) expect(mezcla.error.issues[0].message).toMatch(/M9a/);
    expect(lineaCapturaSchema.safeParse({ ...linea, marca_id: MARCA_M8.alfa, destino: "tienda" }).success).toBe(false);
    expect(lineaCapturaSchema.safeParse({ ...linea, marca_id: MARCA_M8.alfa, destino: "tienda", tienda_id: TIENDA.t01 }).success).toBe(true);
    expect(lineaCapturaSchema.safeParse({ ...linea, marca_id: MARCA_M8.alfa, tienda_id: TIENDA.t01 }).success).toBe(false);
    // Un lote no lleva GML ni agrupación (strictObject).
    expect(lineaCapturaSchema.safeParse({ tipo: "barrer_marca", marca_id: MARCA_M8.beta, genero_mundo_linea_id: NODO_M8.urbano, unidades: 10, entregas: [{ periodo: "2026-11", unidades: 10 }] }).success).toBe(false);
  });

  it("los motivos de defensa de la base tienen su código y texto (tipo_no_disponible, linea_invalida, max_lineas)", () => {
    expect(errorDeCaptura("tipo_no_disponible")).toMatchObject({ status: 409, codigo: "tipo_no_disponible" });
    expect(errorDeCaptura("linea_invalida")).toMatchObject({ status: 409, codigo: "linea_invalida" });
    expect(errorDeCaptura("max_lineas")).toMatchObject({ status: 400, codigo: "max_lineas" });
  });
});

describe("R2 al editar: lo que la línea ya tenía se acepta aunque hoy esté desactivado; lo que cambia debe estar activo", () => {
  const guardadaEn = (p: Partial<LineaActual>) => actual({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 500, entregas: [{ periodo: "2026-11", unidades: 500 }], reparto_version: null, ...p });
  const editar = (l: LineaEntrada, guardada: LineaActual | undefined, c = cat()) => prepararLinea(l, c, { ...OP, con_ficha: false, guardado: guardada }, false);

  it("un GML desactivado que la línea ya tenía: cambiar solo el costo pasa; en una línea nueva, gml_inactivo", () => {
    const vieja = guardadaEn({ genero_mundo_linea_id: NODO_M8.inactivo });
    const l = especifica({ genero_mundo_linea_id: NODO_M8.inactivo, costo_unitario: 41 });
    expect(rechazo(editar(l, vieja))).toBeNull();
    expect(rechazo(editar(l, undefined))).toBe("gml_inactivo");
  });

  it("cambiar a un GML desactivado distinto del guardado → gml_inactivo", () => {
    expect(rechazo(editar(especifica({ genero_mundo_linea_id: NODO_M8.inactivo }), guardadaEn({})))).toBe("gml_inactivo");
  });

  it("marca desactivada guardada: se conserva; elegir otra desactivada → marca_inactiva", () => {
    const vieja = guardadaEn({ marca_id: MARCA_M8.inactiva });
    expect(rechazo(editar(especifica({ marca_id: MARCA_M8.inactiva }), vieja))).toBeNull();
    expect(rechazo(editar(especifica({ marca_id: MARCA_M8.inactiva }), guardadaEn({})))).toBe("marca_inactiva");
  });

  it("equivalencia y agrupación desactivadas que la línea ya tenía también se aceptan (solo esas)", () => {
    const e = estadoImportacionBase();
    const c = {
      ...e,
      equivalencias: e.equivalencias.map((x) => (x.id === EQ_M8.larga ? { ...x, activo: false } : x)),
      agrupaciones: e.agrupaciones.map((x) => (x.id === AGR_M8.valor ? { ...x, activo: false } : x)),
    };
    const vieja = guardadaEn({ genero_mundo_linea_id: NODO_M8.camisa, equivalencia_id: EQ_M8.larga, marca_id: null, agrupacion_marca_id: AGR_M8.valor });
    const l = especifica({ genero_mundo_linea_id: NODO_M8.camisa, equivalencia_id: EQ_M8.larga, marca_id: null, agrupacion_marca_id: AGR_M8.valor, costo_unitario: 1 });
    expect(rechazo(editar(l, vieja, c))).toBeNull();
    expect(rechazo(editar(l, undefined, c))).toBe("equivalencia_desconocida");
    // Cambia la equivalencia por otra desactivada que la línea no tenía: se valida contra el catálogo de hoy.
    const c2 = { ...c, equivalencias: c.equivalencias.map((x) => (x.id === EQ_M8.corta ? { ...x, activo: false } : x)) };
    expect(rechazo(editar({ ...l, equivalencia_id: EQ_M8.corta }, vieja, c2))).toBe("equivalencia_desconocida");
  });

  it("catalogoParaValidar no toca el catálogo original ni activa ids que la línea no tenía", () => {
    const c = cat();
    const v = catalogoParaValidar(c, guardadaEn({ genero_mundo_linea_id: NODO_M8.inactivo }));
    expect(v.nodos.find((n) => n.id === NODO_M8.inactivo)?.activo).toBe(true);
    expect(c.nodos.find((n) => n.id === NODO_M8.inactivo)?.activo).toBe(false);
    expect(v.marcas.find((m) => m.id === MARCA_M8.inactiva)?.activo).toBe(false);
    expect(catalogoParaValidar(c, undefined)).toBe(c);
  });
});

// ─── R3 · Entregas ───

describe("R3 · entregas: 1 a 24, se funden por mes, suman las unidades, primer día del mes en la base", () => {
  it("dos entregas del mismo mes se funden y viajan como aaaa-mm-01; la primera es la llegada", () => {
    const r = ok(preparar(especifica({ entregas: [{ periodo: "2026-12", unidades: 200 }, { periodo: "2026-11", unidades: 100 }, { periodo: "2026-11-01", unidades: 200 }] })));
    expect(r.payload.entregas).toEqual([
      { periodo: "2026-11-01", unidades: 300 },
      { periodo: "2026-12-01", unidades: 200 },
    ]);
  });

  it("el esquema exige Σ entregas = unidades y entre 1 y 24 entregas", () => {
    const base = { tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 10 };
    const r = lineaCapturaSchema.safeParse({ ...base, entregas: [{ periodo: "2026-11", unidades: 9 }] });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe("Las entregas suman 9 y la línea es de 10.");
    expect(lineaCapturaSchema.safeParse({ ...base, entregas: [] }).success).toBe(false);
    const muchas = Array.from({ length: MAX_ENTREGAS + 1 }, (_, i) => ({ periodo: `20${27 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, unidades: 1 }));
    expect(lineaCapturaSchema.safeParse({ ...base, unidades: muchas.length, entregas: muchas }).success).toBe(false);
  });

  it("más de 24 meses distintos tras fundir → max_entregas", () => {
    const muchas = Array.from({ length: MAX_ENTREGAS + 1 }, (_, i) => ({ periodo: `20${27 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, unidades: 1 }));
    expect(rechazo(preparar(especifica({ unidades: muchas.length, entregas: muchas })))).toBe("max_entregas");
  });

  it("una compra admite de 1 a 50 líneas", () => {
    const linea = { tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 1, entregas: [{ periodo: "2026-11", unidades: 1 }] };
    const cuerpo = (n: number) => ({ proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: Array.from({ length: n }, () => linea), ...FORMA_PAGO });
    expect(crearCompraSchema.safeParse(cuerpo(0)).success).toBe(false);
    expect(crearCompraSchema.safeParse(cuerpo(MAX_LINEAS_COMPRA)).success).toBe(true);
    expect(crearCompraSchema.safeParse(cuerpo(MAX_LINEAS_COMPRA + 1)).success).toBe(false);
  });
});

// ─── R4 · Concurrencia ───

describe("R4 · toda escritura sobre una compra existente lleva revision", () => {
  const compra = { estado: "borrador" as const, revision: 4, perfil_id: "c1" };
  it("revisión distinta → compra_cambio (409)", () => {
    expect(validarAcceso(compra, { rol: "planner", id: "p" }, 3)).toEqual({ motivo: "compra_cambio" });
    expect(validarAcceso(compra, { rol: "comprador", id: "c1" }, 3)).toEqual({ motivo: "compra_cambio" });
    expect(validarAcceso(compra, { rol: "planner", id: "p" }, 4)).toBeNull();
    expect(errorDeCaptura("compra_cambio").status).toBe(409);
  });
  it("los cuatro esquemas de edición exigen revision", () => {
    expect(editarCompraSchema.safeParse({ nota: "x" }).success).toBe(false);
    expect(guardarLineaSchema.safeParse({ linea: {} }).success).toBe(false);
    expect(quitarLineaSchema.safeParse({}).success).toBe(false);
    expect(quitarLineaSchema.parse({ revision: "3" }).revision).toBe(3);
    expect(confirmarSchema.safeParse({}).success).toBe(false);
  });
});

// ─── R5 · Cancelada es inmutable ───

describe("R5 · una cancelada no se edita (ni por el admin)", () => {
  it("no_editable antes que cualquier otra cosa", () => {
    for (const rol of ["admin", "planner", "comprador"] as const) expect(validarAcceso({ estado: "cancelada", revision: 1, perfil_id: "yo" }, { rol, id: "yo" }, 0), rol).toEqual({ motivo: "no_editable" });
    expect(errorDeCaptura("no_editable").status).toBe(409);
  });
});

// ─── R6 · Motivo ───

describe("R6 · motivo obligatorio fuera del borrador", () => {
  it("borrador: opcional; confirmada y recibida: obligatorio (vacío o espacios no vale)", () => {
    expect(validarMotivo("borrador", null)).toBeNull();
    expect(validarMotivo("confirmada", null)).toBe("motivo_requerido");
    expect(validarMotivo("recibida", "   ")).toBe("motivo_requerido");
    expect(validarMotivo("confirmada", "El proveedor corrigió la factura")).toBeNull();
    expect(errorDeCaptura("motivo_requerido")).toMatchObject({ status: 409, codigo: "motivo_requerido" });
  });
});

// ─── R7 · Auditoría ───

describe("R7 · cada escritura deja un evento con su resumen legible", () => {
  it("agregar, quitar y editar una línea tienen texto con nombres (no ids)", () => {
    const nueva = ok(preparar(especifica())).payload;
    expect(resumenLinea(null, nueva, cat())).toMatch(/^Agregó específica · HOMBRE · URBANO · DENIM · ALFA · 500 u/);
    const guardada = actual({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 500, entregas: [{ periodo: "2026-11", unidades: 500 }], reparto_version: null });
    expect(resumenLinea(guardada, null, cat())).toMatch(/^Quitó específica/);
    const editada = payloadDe(especifica({ unidades: 400, entregas: [{ periodo: "2026-11", unidades: 400 }] }));
    expect(resumenLinea(guardada, editada, cat())).toMatch(/unidades.*500.*400/);
  });

  it("p_resumen viaja como último argumento de guardar_linea y confirmar_compra", () => {
    const actor = { perfil_id: "p", nombre: "P" };
    expect(argsGuardarLinea("c", 1, payloadDe(especifica()), null, actor, "texto")).toMatchObject({ p_compra: "c", p_revision: 1, p_motivo: null, p_actor: actor, p_resumen: "texto" });
    const conf = argsConfirmarCompra("c", 2, [{ linea_id: "l1", repartos: [{ entrega_periodo: "2026-12-01", marca_id: "m", genero_mundo_linea_id: "g", equivalencia_id: null, unidades: 5, reparto_id: "r", reparto_version: 2, temporada: "verano", error_reparto_pp: 8 }] }], null, [], actor, "Confirmó");
    expect(conf.p_resumen).toBe("Confirmó");
    expect(conf.p_repartos).toEqual([expect.objectContaining({ linea_id: "l1", unidades: 5 })]);
  });
});

// ─── R8 · Lo recibido manda ───

describe("R8 · lo recibido manda", () => {
  const conRecibidas = actual({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 500, unidades_recibidas: 200, entregas: [{ periodo: "2026-11", unidades: 500 }], recepciones: [{ recibida_periodo: "2026-09", unidades: 200 }], reparto_version: null });

  it("no baja de lo recibido; en saldo cerrado no cambian unidades ni entregas (sí el costo)", () => {
    expect(validarEdicionLinea(conRecibidas, payloadDe(especifica({ unidades: 150, entregas: [{ periodo: "2026-11", unidades: 150 }] })), false)).toBe("unidades_menores_que_recibidas");
    expect(validarEdicionLinea(conRecibidas, payloadDe(especifica({ unidades: 300, entregas: [{ periodo: "2026-11", unidades: 300 }] })), false)).toBeNull();
    expect(validarEdicionLinea(conRecibidas, payloadDe(especifica({ unidades: 300, entregas: [{ periodo: "2026-11", unidades: 300 }] })), true)).toBe("saldo_cerrado");
    expect(validarEdicionLinea(conRecibidas, payloadDe(especifica({ costo_unitario: 40 })), true)).toBeNull();
    expect(validarEdicionLinea({ ...conRecibidas, activo: false }, payloadDe(especifica()), false)).toBe("linea_inactiva");
  });

  it("una línea con recepciones no se quita", () => {
    expect(validarQuitarLinea(conRecibidas, { estado: "confirmada", lineas_activas: 3 })).toBe("linea_con_recepciones");
  });

  it("una recibida que queda con pendiente vuelve a confirmada (aviso vuelve_a_confirmada)", () => {
    expect(avisosDeEstado("recibida", "confirmada")).toEqual(["vuelve_a_confirmada"]);
    expect(avisosDeEstado("confirmada", "recibida")).toEqual([]);
    expect(avisosDeEstado("borrador", "borrador")).toEqual([]);
  });

  it("si la línea cambia de fila con recepciones de meses publicados, avisa cuáles se reclasifican", () => {
    const otra = payloadDe(especifica({ genero_mundo_linea_id: NODO_M8.polo }));
    expect(recepcionesReclasificadas(conRecibidas, otra, "2026-09")).toEqual([{ periodo: "2026-09", unidades: 200 }]);
    expect(recepcionesReclasificadas(conRecibidas, payloadDe(especifica({ costo_unitario: 1 })), "2026-09")).toEqual([]);
    expect(recepcionesReclasificadas(conRecibidas, otra, "2026-08")).toEqual([]);
    const r = respuestaEdicion({ avisos_edicion: ["recepciones_reclasificadas", "recepciones_reclasificadas"], reclasificadas: [{ periodo: "2026-09", unidades: 200 }] });
    expect(r).toEqual({ avisos_edicion: ["recepciones_reclasificadas"], detalle_avisos: { recepciones_reclasificadas: [{ periodo: "2026-09", unidades: 200 }] }, avisos: [] });
  });
});

// ─── R9 · Lote y reparto vigente ───

describe("R9 · un lote se reparte por entrega con el reparto vigente", () => {
  it("con vigente: repartos por entrega que suman cada entrega, con la versión del reparto", () => {
    const r = ok(preparar(lote()));
    expect(r.reparto).toEqual({ reparto_id: BETA_V2.reparto_id, version: 2 });
    const repartos = r.payload.repartos ?? [];
    for (const e of r.payload.entregas) expect(repartos.filter((x) => x.entrega_periodo === e.periodo).reduce((a, x) => a + x.unidades, 0), e.periodo).toBe(e.unidades);
    expect(new Set(repartos.map((x) => x.reparto_version))).toEqual(new Set([2]));
  });

  it("sin vigente: el borrador se guarda con aviso sin_reparto y repartos vacíos; en una compra que cuenta, 409 sin_reparto", () => {
    const sin = ok(preparar(lote({ marca_id: MARCA_M8.delta })));
    expect(sin.payload.repartos).toEqual([]);
    expect(sin.avisos.map((a) => a.aviso)).toContain("sin_reparto");
    expect(sin.payload.avisos).not.toContain("sin_reparto");
    expect(rechazo(preparar(lote({ marca_id: MARCA_M8.delta }), { reparto_obligatorio: true }))).toBe("sin_reparto");
  });

  it("un alcance que deja al reparto sin GML → alcance_vacio; un id de alcance desactivado → alcance_invalido", () => {
    const e = estadoImportacionBase();
    const formal = e.mundos.find((m) => m.codigo === "FORMAL")?.id as string;
    expect(rechazo(preparar(lote({ alcance: { mundos: [formal] } })))).toBe("alcance_vacio");
    expect(rechazo(preparar(lote({ alcance: { lineas: ["c0000000-0000-4000-8000-000000009999"] } })))).toBe("alcance_invalido");
  });

  it("al confirmar se reparten TODOS los lotes con el vigente de hoy; sin vigente van a sin_reparto; si la versión cambia, reparto_actualizado", () => {
    const r = repartosParaConfirmar(
      [
        actual({ id: "l1", reparto_version: 1 }),
        actual({ id: "l2", marca_id: MARCA_M8.delta, reparto_version: null }),
        actual({ id: "l3", tipo: "especifica", marca_id: MARCA_M8.alfa }),
        actual({ id: "l4", activo: false }),
      ],
      cat(),
    );
    expect(r.repartos.map((x) => x.linea_id)).toEqual(["l1"]);
    expect(r.sin_reparto).toEqual([{ linea_id: "l2", marca: "DELTA" }]);
    expect(r.reparto_actualizado).toEqual([{ linea_id: "l1", de: 1, a: 2 }]);
  });
});

// ─── R10 · Cuándo se rehace el reparto ───

describe("R10 · cuándo se rehace el reparto de un lote al editar", () => {
  const guardado = actual();
  const editar = (p: Partial<LineaEntrada>) => payloadDe(lote(p));
  it("cambian marca, unidades, alcance o entregas → se rehace", () => {
    expect(debeRehacerReparto(guardado, editar({ unidades: 900, entregas: [{ periodo: "2026-12", unidades: 300 }, { periodo: "2027-01", unidades: 600 }] }))).toBe(true);
    expect(debeRehacerReparto(guardado, editar({ entregas: [{ periodo: "2026-12", unidades: 500 }, { periodo: "2027-01", unidades: 500 }] }))).toBe(true);
    expect(debeRehacerReparto(guardado, editar({ alcance: { generos: [estadoImportacionBase().generos[0].id] } }))).toBe(true);
    expect(debeRehacerReparto({ ...guardado, marca_id: MARCA_M8.gamma }, editar({}))).toBe(true);
  });
  it("solo costo, tallas, destino, tienda o nota → se conservan los repartos (repartos = null)", () => {
    expect(debeRehacerReparto(guardado, editar({ costo_unitario: 30, tallas: "centrales", nota: "x" }))).toBe(false);
    expect(payloadDe(lote({ costo_unitario: 30 })).repartos).toBeNull();
  });
  it("un lote intercompany_directo que conserva sus repartos calcula directo_* con los GML guardados (no pasa a sin_regla)", () => {
    const e = estadoImportacionBase();
    const conRegla = { ...e, reglas: [...e.reglas, { id: "r-beta", marca_id: MARCA_M8.beta, genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null, vigente_desde: "2026-01" }] };
    const l = lote({ destino: "intercompany_directo", costo_unitario: 30 });
    const op = { ...OP, con_ficha: false };
    const conservando = prepararLinea(l, conRegla, { ...op, gmls_guardados: [NODO_M8.urbano, NODO_M8.polo] }, false);
    if (!conservando.ok) throw new Error("debía pasar");
    expect(conservando.payload.repartos).toBeNull();
    expect(conservando.payload.avisos).toContain("directo_con_regla");
    const sinGuardados = prepararLinea(l, conRegla, { ...op, gmls_guardados: [NODO_M8.polo] }, false);
    if (!sinGuardados.ok) throw new Error("debía pasar");
    expect(sinGuardados.payload.avisos).toContain("directo_sin_regla");
  });

  it("un lote que no tenía repartos (borrador sin vigente) siempre intenta repartirse; una específica nunca", () => {
    expect(debeRehacerReparto({ ...guardado, reparto_version: null }, editar({}))).toBe(true);
    expect(debeRehacerReparto(guardado, payloadDe(especifica()))).toBe(false);
  });
});

// ─── R11 · Embarques ───

describe("R11 · una entrega con embarque no se mueve ni baja (lo decide la base): el texto nombra mes, unidades y embarque", () => {
  it("entrega_asignada con detalle → mensaje concreto; sin detalle → el genérico", () => {
    const r = interpretarResultadoCaptura({ ok: false, motivo: "entrega_asignada", detalle: { periodo: "2026-12-01", asignadas: 300, embarque: "E-0004" } });
    if (r.ok) throw new Error("debía fallar");
    expect(mensajeDeRechazo(r, null)).toMatch(/300 u en el embarque E-0004/);
    expect(errorDeCaptura("entrega_asignada").status).toBe(409);
    const sin = interpretarResultadoCaptura({ ok: false, motivo: "entrega_asignada" });
    if (sin.ok) throw new Error("debía fallar");
    expect(mensajeDeRechazo(sin, null)).toBe(MENSAJE_ERROR_COMPRA.entrega_asignada);
  });
});

// ─── R12 · OC única por proveedor ───

describe("R12 · OC única por proveedor (la decide la base)", () => {
  it("oc_repetida trae el número de la otra compra (suelto o en detalle) y el mensaje lo nombra", () => {
    for (const data of [{ ok: false, motivo: "oc_repetida", compra: "C-000044" }, { ok: false, motivo: "oc_repetida", detalle: { compra: "C-000044" } }]) {
      const r = interpretarResultadoCaptura(data);
      if (r.ok) throw new Error("debía fallar");
      expect(r.compra).toBe("C-000044");
      expect(mensajeDeRechazo(r, "OC-77")).toMatch(/C-000044/);
    }
  });
  it("la OC del cuerpo: vacía = sin OC; con caracteres raros, 400", () => {
    const base = { proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", lineas: [{ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 1, entregas: [{ periodo: "2026-11", unidades: 1 }] }], ...FORMA_PAGO };
    expect(crearCompraSchema.parse({ ...base, numero_oc: "  " }).numero_oc).toBeNull();
    expect(crearCompraSchema.parse({ ...base, numero_oc: " OC-77 " }).numero_oc).toBe("OC-77");
    expect(crearCompraSchema.safeParse({ ...base, numero_oc: "OC#77" }).success).toBe(false);
  });
});

// ─── R13 · Exceso al confirmar ───

describe("R13 · exceso al confirmar (decisión 26): pide justificación, nunca bloquea una justificada", () => {
  const fila = { linea_id: "l1", fila: "HOMBRE · URBANO · DENIM × RECONOCIDO", periodo: "2026-12", imi: 3.4, exceso: 120 };
  it("con exceso y sin justificación → exceso_sin_justificar con las filas", () => {
    expect(decidirExceso({ evaluado: true, filas: [fila] }, "  ")).toEqual({ ok: false, motivo: "exceso_sin_justificar", excede_tope: [fila] });
    expect(errorDeCaptura("exceso_sin_justificar").status).toBe(409);
  });
  it("con justificación → confirma y guarda la foto; sin exceso → no guarda la justificación", () => {
    expect(decidirExceso({ evaluado: true, filas: [fila] }, " Temporada alta ")).toEqual({ ok: true, justificacion: "Temporada alta", excede: [fila], avisos: [] });
    expect(decidirExceso({ evaluado: true, filas: [] }, "por si acaso")).toEqual({ ok: true, justificacion: null, excede: [], avisos: [] });
  });
  it("sin proyección cerrada no se evalúa: confirma con aviso exceso_no_evaluado y foto vacía", () => {
    const r = decidirExceso({ evaluado: false, filas: [] }, null);
    expect(r).toMatchObject({ ok: true, justificacion: null, excede: [] });
    if (r.ok) expect(r.avisos.map((a) => a.aviso)).toEqual(["exceso_no_evaluado"]);
  });
  it("previsualizar: solo 1/0/true/false", () => {
    expect(previsualizarQuerySchema.parse({ previsualizar: "1" }).previsualizar).toBe(true);
    expect(previsualizarQuerySchema.parse({}).previsualizar).toBe(false);
    expect(previsualizarQuerySchema.safeParse({ previsualizar: "si" }).success).toBe(false);
  });
});

// ─── R14 · Fechas ───

describe("R14 · fechas", () => {
  const cabecera = (p: Partial<CompraParaCabecera> = {}): CompraParaCabecera => ({
    proveedor_id: PROVEEDOR.norte,
    fecha_compra: "2026-08-10",
    moneda: "PEN",
    referencia: null,
    nota: null,
    recepciones: ["2026-09"],
    entregas: ["2026-11"],
    tiene_importadas: false,
    ...p,
  });
  const proveedores = [
    { id: PROVEEDOR.norte, nombre: "Proveedor Norte", activo: true },
    { id: PROVEEDOR.feria, nombre: "Feria Sur", activo: false },
    { id: PROVEEDOR.cdJh, nombre: "CD Intercompany JH", activo: true },
  ];
  it("la fecha no puede quedar después del mes de una recepción ni de una entrega", () => {
    expect(cambiosDeCabecera(cabecera(), { fecha_compra: "2026-10-01" }, proveedores)).toEqual({ ok: false, motivo: "fecha_posterior_a_recepcion" });
    expect(cambiosDeCabecera(cabecera({ recepciones: [] }), { fecha_compra: "2026-12-01" }, proveedores)).toEqual({ ok: false, motivo: "entrega_antes_de_compra" });
    expect(cambiosDeCabecera(cabecera(), { fecha_compra: "2026-09-30" }, proveedores)).toMatchObject({ ok: true, cambios: { fecha_compra: "2026-09-30" } });
  });
  it("una entrega antes del mes de la compra se rechaza; una en mes cerrado (≤ k') solo avisa entrega_pasada", () => {
    expect(rechazo(preparar(especifica(), { fecha_compra: "2026-12-05" }))).toBe("entrega_antes_de_compra");
    const pasada = ok(preparar(especifica({ entregas: [{ periodo: "2026-09", unidades: 500 }] }), { fecha_compra: "2026-08-01" }));
    expect(pasada.payload.avisos).toContain("entrega_pasada");
    expect(avisosApi(pasada.avisos, 2)[0]).toMatchObject({ aviso: "entrega_pasada", linea: 2 });
  });
  it("nada que cambie → sin_cambios; la moneda avisa moneda_sin_conversion", () => {
    expect(cambiosDeCabecera(cabecera(), { fecha_compra: "2026-08-10", nota: null }, proveedores)).toEqual({ ok: false, motivo: "sin_cambios" });
    expect(errorDeCaptura("sin_cambios").mensaje).toMatch(/No cambiaste nada/);
    expect(cambiosDeCabecera(cabecera(), { moneda: "USD" }, proveedores)).toMatchObject({ ok: true, avisos: ["moneda_sin_conversion"] });
  });
});

// ─── R15 · Roles ───

describe("R15 · roles: el comprador crea y edita solo sus borradores; no confirma", () => {
  it("validarAcceso: comprador en borrador ajeno → solo_borrador_propio (403); su compra que ya no es borrador → compra_cambio (409)", () => {
    expect(validarAcceso({ estado: "borrador", revision: 0, perfil_id: "c1" }, { rol: "comprador", id: "c1" }, 0)).toBeNull();
    expect(validarAcceso({ estado: "borrador", revision: 0, perfil_id: "c2" }, { rol: "comprador", id: "c1" }, 0)).toEqual({ motivo: "solo_borrador_propio" });
    expect(validarAcceso({ estado: "confirmada", revision: 0, perfil_id: "c2" }, { rol: "comprador", id: "c1" }, 0)).toEqual({ motivo: "solo_borrador_propio" });
    expect(validarAcceso({ estado: "borrador", revision: 0, perfil_id: null }, { rol: "comprador", id: "c1" }, 0)).toEqual({ motivo: "solo_borrador_propio" });
    // Su propia compra, confirmada mientras la tenía abierta (con su revisión vieja o la vigente): 409 con texto propio, no 403.
    const suya = validarAcceso({ estado: "confirmada", revision: 1, perfil_id: "c1" }, { rol: "comprador", id: "c1" }, 0);
    expect(suya).toEqual({ motivo: "compra_cambio", mensaje: MENSAJE_YA_NO_ES_BORRADOR });
    expect(validarAcceso({ estado: "recibida", revision: 0, perfil_id: "c1" }, { rol: "comprador", id: "c1" }, 0)?.motivo).toBe("compra_cambio");
    expect(errorDeAcceso(suya ?? { motivo: "no_editable" })).toEqual({ status: 409, codigo: "compra_cambio", mensaje: "La compra cambió (ya fue confirmada): recarga para ver la versión actual." });
    expect(errorDeAcceso({ motivo: "compra_cambio" }).mensaje).toBe(MENSAJE_ERROR_COMPRA.compra_cambio);
    expect(validarAcceso({ estado: "confirmada", revision: 0, perfil_id: "c1" }, { rol: "planner", id: "p" }, 0)).toBeNull();
    // El rol manda antes que la revisión: el comprador no se entera de que la compra ajena cambió.
    expect(validarAcceso({ estado: "borrador", revision: 5, perfil_id: "c2" }, { rol: "comprador", id: "c1" }, 0)).toEqual({ motivo: "solo_borrador_propio" });
    expect(errorDeCaptura("solo_borrador_propio")).toMatchObject({ status: 403, codigo: "solo_borrador_propio" });
    expect(errorDeCaptura("sin_permiso").status).toBe(403);
  });
});

// ─── R16 · Quitar línea ───

describe("R16 · quitar línea: desactiva; fuera del borrador no se quita la única activa", () => {
  it("ultima_linea solo fuera del borrador; una inactiva no se vuelve a quitar", () => {
    const l = actual({ tipo: "especifica", reparto_version: null });
    expect(validarQuitarLinea(l, { estado: "confirmada", lineas_activas: 1 })).toBe("ultima_linea");
    expect(validarQuitarLinea(l, { estado: "borrador", lineas_activas: 1 })).toBeNull();
    expect(validarQuitarLinea(l, { estado: "confirmada", lineas_activas: 2 })).toBeNull();
    expect(validarQuitarLinea({ ...l, activo: false }, { estado: "borrador", lineas_activas: 2 })).toBe("linea_inactiva");
  });
});

// ─── R17 · Proveedor ───

describe("R17 · proveedor", () => {
  const compra: CompraParaCabecera = { proveedor_id: PROVEEDOR.norte, fecha_compra: "2026-10-10", moneda: "PEN", referencia: null, nota: null, recepciones: [], entregas: [], tiene_importadas: true };
  const proveedores = [
    { id: PROVEEDOR.norte, nombre: "Proveedor Norte", activo: true },
    { id: PROVEEDOR.feria, nombre: "Feria Sur", activo: false },
    { id: PROVEEDOR.cdJh, nombre: "CD Intercompany JH", activo: true },
  ];
  it("inexistente → 404; inactivo → 409; cambiarlo con líneas importadas avisa clave_otro_proveedor y deja resumen legible", () => {
    expect(cambiosDeCabecera(compra, { proveedor_id: "50000000-0000-4000-8000-000000000999" }, proveedores)).toEqual({ ok: false, motivo: "proveedor_inexistente" });
    expect(errorDeCaptura("proveedor_inexistente").status).toBe(404);
    expect(cambiosDeCabecera(compra, { proveedor_id: PROVEEDOR.feria }, proveedores)).toEqual({ ok: false, motivo: "proveedor_inactivo" });
    const r = cambiosDeCabecera(compra, { proveedor_id: PROVEEDOR.cdJh }, proveedores);
    expect(r).toMatchObject({ ok: true, avisos: ["clave_otro_proveedor"] });
    if (r.ok) expect(r.resumen).toMatch(/Proveedor Norte.*CD Intercompany JH/);
  });
});

// ─── R18 · Miembro de conjunto ───

describe("R18 · una marca miembro se guarda como su cabeza", () => {
  it("JOHN → JOHN HOLDEN con aviso miembro_resuelto", () => {
    const r = ok(preparar(especifica({ genero_mundo_linea_id: NODO_M8.camisa, equivalencia_id: EQ_M8.larga, marca_id: MARCA_M8.john })));
    expect(r.payload.marca_id).toBe(MARCA_M8.jh);
    expect(r.payload.avisos).toContain("miembro_resuelto");
    expect(r.avisos.find((a) => a.aviso === "miembro_resuelto")?.detalle).toMatch(/JOHN cuenta como JOHN HOLDEN/);
  });
});

// ─── R19 · Borradores del importador ───

describe("R19 · los borradores del importador se editan igual (la clave de importación se conserva)", () => {
  it("una línea importada en borrador pasa las mismas validaciones y la edición no lleva clave (la conserva la base)", () => {
    const importada = actual({ tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, marca_id: MARCA_M8.alfa, unidades: 500, entregas: [{ periodo: "2026-11", unidades: 500 }], clave_importacion: "PN|PO-1|1", reparto_version: null });
    const p = payloadDe(especifica({ costo_unitario: 40 }));
    expect(validarEdicionLinea(importada, p, false)).toBeNull();
    expect(p).not.toHaveProperty("clave_importacion");
    expect(p).not.toHaveProperty("descripcion");
  });
});

// ─── R20 · Independencia y escritura ───

const RAIZ = path.resolve(__dirname, "..");
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : p.endsWith(".ts") ? [p] : [];
  });
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("R20 · independencia y escritura", () => {
  it("src/lib/compras/** no importa src/lib/flujo/** (el exceso se inyecta desde el handler)", () => {
    for (const f of archivos(path.join(RAIZ, "src/lib/compras"))) {
      const texto = sinComentarios(readFileSync(f, "utf8"));
      expect(texto, path.relative(RAIZ, f)).not.toMatch(/from\s+["'](@\/lib\/flujo|\.\.\/flujo)/);
    }
  });

  it("captura.ts es pura: no habla con la base", () => {
    const texto = sinComentarios(readFileSync(path.join(RAIZ, "src/lib/compras/captura.ts"), "utf8"));
    expect(texto).not.toMatch(/\.(from|rpc)\s*\(/);
    expect(texto).not.toMatch(/supabase/);
  });

  it("las rutas de la captura no escriben tablas: ni .from( ni .rpc(", () => {
    for (const r of ["compras/route.ts", "compras/[id]/route.ts", "compras/[id]/lineas/route.ts", "compras/[id]/lineas/[lineaId]/route.ts", "compras/[id]/confirmar/route.ts"]) {
      const texto = sinComentarios(readFileSync(path.join(RAIZ, "src/app/api", r), "utf8"));
      expect(texto, r).not.toMatch(/\.(from|rpc|insert|update|upsert|delete)\s*\(/);
    }
  });
});

// ─── Traducción de motivos y lectura del resultado ───

describe("motivos de la 0049: todos tienen código, estado y texto", () => {
  it("cada motivo conocido se traduce sin caer en «desconocido»", () => {
    for (const m of MOTIVOS_CAPTURA) {
      const e = errorDeCaptura(m);
      expect(e.status, m).toBeGreaterThanOrEqual(400);
      expect(e.status, m).toBeLessThan(500);
      expect(e.mensaje.length, m).toBeGreaterThan(10);
    }
    for (const [codigo, status] of Object.entries(ESTADO_HTTP_ERROR_COMPRA)) {
      expect(MENSAJE_ERROR_COMPRA[codigo as keyof typeof MENSAJE_ERROR_COMPRA], codigo).toBeTruthy();
      expect(status, codigo).toBeGreaterThanOrEqual(400);
    }
  });

  it("interpretarResultadoCaptura: ok con estado_anterior, linea_id y lineas; motivo raro → desconocido (500)", () => {
    expect(interpretarResultadoCaptura({ ok: true, compra_id: "c", revision: 2, estado: "confirmada", estado_anterior: "recibida", numero: "C-000001", linea_id: "l", lineas: ["a", 1, "b"] })).toEqual({
      ok: true,
      compra_id: "c",
      revision: 2,
      estado: "confirmada",
      estado_anterior: "recibida",
      numero: "C-000001",
      linea_id: "l",
      lineas: ["a", "b"],
    });
    expect(interpretarResultadoCaptura({ ok: false, motivo: "cosa_rara" })).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoCaptura(null)).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(errorDeCaptura("desconocido").status).toBe(500);
  });
});

describe("esquemas de cabecera, línea y quitar", () => {
  it("editar la cabecera: al menos un campo; las claves ausentes no viajan; null vacía referencia o nota", () => {
    expect(editarCompraSchema.safeParse({ revision: 1 }).success).toBe(false);
    expect(editarCompraSchema.parse({ revision: 1, nota: "x" })).toEqual({ revision: 1, nota: "x", motivo: null });
    expect(editarCompraSchema.parse({ revision: 1, referencia: null })).toMatchObject({ referencia: null });
    expect(editarCompraSchema.safeParse({ revision: 1, numero_oc: "OC-1" }).success).toBe(false);
  });
  it("guardar línea: la línea entera con su revisión; el motivo vacío es null", () => {
    const r = guardarLineaSchema.parse({ revision: 0, motivo: "  ", linea: { tipo: "barrer_marca", marca_id: MARCA_M8.beta, unidades: 5, entregas: [{ periodo: "2026-12", unidades: 5 }] } });
    expect(r.motivo).toBeNull();
    expect(r.linea).toMatchObject({ tipo: "barrer_marca", destino: "cd", tallas: "ambas" });
  });
  it("quitar línea (query string): revision numérica, motivo opcional", () => {
    expect(quitarLineaSchema.parse({ revision: "2", motivo: "duplicada" })).toEqual({ revision: 2, motivo: "duplicada" });
    expect(quitarLineaSchema.safeParse({ revision: "x" }).success).toBe(false);
  });
});
