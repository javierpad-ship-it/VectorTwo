import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { crearCompraSchema, desmarcarPagoSchema, guardarPagosSchema, marcarPagoSchema, partesSchema } from "@/lib/compras/esquemas";
import { errorDeEtapa, puedeCambiarEtapa, type CompraParaEtapa } from "@/lib/compras/etapas";
import {
  avisosDeFechaPago,
  calcularFormaPago,
  conAvisosDeFecha,
  costoVigente,
  errorDeMotivoPago,
  errorDePagoDb,
  fechaPagoCorta,
  interpretarResultadoPago,
  llegadasDeCompra,
  modalidadDeTipos,
  pagosApi,
  resumenEdicionPagos,
  valorParaPagar,
  type EntradaFormaPago,
  type LineaParaValor,
  type ParteGuardada,
} from "@/lib/compras/pagos";
import { puede, puedeDesmarcarPagado, puedeEditarPagos, puedeMarcarPagado, rechazoEditarPagos } from "@/lib/compras/permisos";
import { ETIQUETA_ACCION_EVENTO, ESTADO_HTTP_ERROR_PAGO, MENSAJE_ERROR_PAGO, type CodigoErrorPago } from "@/lib/compras/tipos-api";

/**
 * Ficha 08p, reglas puras de la forma de pago (R-1 a R-12 y R-26; E2: R-28 y R-29). Hoy 2026-12-18 e IGV vigente 18 %. Datos inventados:
 *  - C-000201: USD, negociación, creada por C1; dos líneas de 500 u a US$ 12.00 (costo vigente 12,000.00), sin IGV.
 *  - C-000202: PEN, confirmada (OC emitida), costo vigente S/ 8,000.00; con IGV, valor para pagar S/ 9,440.00.
 */

const HOY = "2026-12-18";
const C1 = "00000000-0000-4000-8000-0000000000c1";
const C2 = "00000000-0000-4000-8000-0000000000c2";
const P = "00000000-0000-4000-8000-0000000000a1";

let n = 0;
const parte = (tipo: string, fecha: string, monto: number, o: Partial<ParteGuardada> = {}): ParteGuardada => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  tipo,
  fecha,
  monto,
  nota: null,
  pagado_el: null,
  pagado_por_nombre: null,
  pagado_registrado_at: null,
  created_at: `2026-12-0${(n % 9) + 1}T10:00:00.000Z`,
  ...o,
});
const linea = (unidades: number, costo: number | null, o: Partial<LineaParaValor> = {}): LineaParaValor => ({ activo: true, unidades, unidades_canceladas: 0, costo_unitario: costo, ...o });
const lineas201 = () => [linea(500, 12), linea(500, 12)];
const lineas202 = () => [linea(400, 20)];

const c201 = (partes: ParteGuardada[], o: Partial<EntradaFormaPago> = {}): EntradaFormaPago => ({ partes, con_igv: false, igv_pct: 18, lineas: lineas201(), etapa: "negociacion", moneda: "USD", hoy: HOY, ...o });
const c202 = (partes: ParteGuardada[], o: Partial<EntradaFormaPago> = {}): EntradaFormaPago => ({ partes, con_igv: true, igv_pct: 18, lineas: lineas202(), etapa: "oc_emitida", moneda: "PEN", hoy: HOY, ...o });

const FP = { pagos_con_igv: false, pagos: [{ tipo: "contado", fecha: "2027-01-15", monto: 100 }] };
const cuerpoCompra = (o: Record<string, unknown> = {}) => ({
  proveedor_id: "50000000-0000-4000-8000-000000000001",
  fecha_compra: "2026-12-10",
  lineas: [{ tipo: "especifica", genero_mundo_linea_id: "40000000-0000-4000-8000-000000000001", marca_id: "30000000-0000-4000-8000-000000000001", unidades: 10, entregas: [{ periodo: "2027-03", unidades: 10 }] }],
  ...FP,
  ...o,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-18T15:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("R-1 · modalidad derivada", () => {
  it("de los tipos presentes: cinco modalidades, contado + crédito no admitida, sin partes null", () => {
    expect(modalidadDeTipos(["adelanto"])).toBe("adelanto");
    expect(modalidadDeTipos(["credito", "credito", "credito"])).toBe("credito");
    expect(modalidadDeTipos(["contado"])).toBe("contado");
    expect(modalidadDeTipos(["adelanto", "contado"])).toBe("adelanto_contado");
    expect(modalidadDeTipos(["adelanto", "credito", "credito"])).toBe("adelanto_credito");
    expect(modalidadDeTipos(["contado", "credito"])).toBe("no_admitida");
    expect(modalidadDeTipos(["adelanto", "contado", "credito"])).toBe("no_admitida");
    expect(modalidadDeTipos(["otro"])).toBe("no_admitida");
    expect(modalidadDeTipos([])).toBeNull();
    const f = calcularFormaPago(c201([parte("credito", "2027-03-31", 4000), parte("credito", "2027-04-30", 4000), parte("credito", "2027-05-31", 4000)]));
    expect(f.modalidad).toBe("credito");
    expect(f.partes).toEqual({ adelanto: 0, contado: 0, credito: 3 });
  });

  it("zod: contado + crédito responde el código modalidad_no_admitida; una parte repetida falla", () => {
    const r = partesSchema.safeParse([
      { tipo: "contado", fecha: "2027-01-10", monto: 10 },
      { tipo: "credito", fecha: "2027-02-10", monto: 10 },
    ]);
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0].message).toMatch(/combinación de pagos no está admitida/);
      expect(r.error.issues[0]).toMatchObject({ code: "custom", params: { codigo: "modalidad_no_admitida" } });
    }
    const id = "00000000-0000-4000-8000-000000000099";
    expect(partesSchema.safeParse([{ id, tipo: "credito", fecha: "2027-01-10", monto: 10 }, { id, tipo: "credito", fecha: "2027-02-10", monto: 10 }]).success).toBe(false);
    expect(partesSchema.safeParse([{ tipo: "adelanto", fecha: "2027-01-10", monto: 10 }, { tipo: "contado", fecha: "2027-02-10", monto: 10 }]).success).toBe(true);
  });
});

describe("R-2 · al menos una parte al crear", () => {
  it("sin pagos o con [] falla con «Indica la forma de pago.»; sin pagos_con_igv falla; con 25 partes falla", () => {
    expect(crearCompraSchema.safeParse(cuerpoCompra()).success).toBe(true);
    const { pagos: _p, ...sinPagos } = cuerpoCompra();
    void _p;
    const r1 = crearCompraSchema.safeParse(sinPagos);
    expect(r1.success).toBe(false);
    if (!r1.success) expect(r1.error.issues[0].message).toBe("Indica la forma de pago.");
    const r2 = crearCompraSchema.safeParse(cuerpoCompra({ pagos: [] }));
    expect(r2.success).toBe(false);
    if (!r2.success) expect(r2.error.issues[0].message).toBe("Indica la forma de pago.");
    const { pagos_con_igv: _c, ...sinCasilla } = cuerpoCompra();
    void _c;
    expect(crearCompraSchema.safeParse(sinCasilla).success).toBe(false);
    const muchas = Array.from({ length: 25 }, (_, i) => ({ tipo: "credito", fecha: `2027-01-${String((i % 28) + 1).padStart(2, "0")}`, monto: 1 }));
    expect(crearCompraSchema.safeParse(cuerpoCompra({ pagos: muchas })).success).toBe(false);
    expect(crearCompraSchema.safeParse(cuerpoCompra({ pagos: muchas.slice(0, 24) })).success).toBe(true);
  });
});

describe("R-3 · monto > 0 con dos decimales; fechas acotadas", () => {
  it("0, −5 y 10.005 fallan; 0.01 pasa", () => {
    const con = (monto: number) => partesSchema.safeParse([{ tipo: "contado", fecha: "2027-01-10", monto }]).success;
    expect(con(0)).toBe(false);
    expect(con(-5)).toBe(false);
    expect(con(10.005)).toBe(false);
    expect(con(0.01)).toBe(true);
    expect(con(12345.67)).toBe(true);
  });

  it("la fecha probable va de 2020 a hoy + 5 años (en el pasado se admite: es un aviso, no un error)", () => {
    const con = (fecha: string) => partesSchema.safeParse([{ tipo: "contado", fecha, monto: 1 }]).success;
    expect(con("2019-12-31")).toBe(false);
    expect(con("2026-12-01")).toBe(true);
    expect(con("2031-12-18")).toBe(true);
    expect(con("2031-12-19")).toBe(false);
    expect(con("2027-02-30")).toBe(false);
  });
});

describe("R-4 · orden estable", () => {
  it("[crédito 30-abr, adelanto 15-ene, crédito 31-mar] se lee [adelanto (1/1), crédito 31-mar (1/2), crédito 30-abr (2/2)]", () => {
    const lista = pagosApi([parte("credito", "2027-04-30", 1), parte("adelanto", "2027-01-15", 1), parte("credito", "2027-03-31", 1)], HOY);
    expect(lista.map((p) => [p.tipo, p.fecha, p.parte, p.partes_del_tipo])).toEqual([
      ["adelanto", "2027-01-15", 1, 1],
      ["credito", "2027-03-31", 1, 2],
      ["credito", "2027-04-30", 2, 2],
    ]);
  });

  it("con la misma fecha, por tipo y después por alta", () => {
    const tarde = parte("credito", "2027-03-31", 1, { created_at: "2026-12-10T10:00:00.000Z" });
    const temprano = parte("credito", "2027-03-31", 2, { created_at: "2026-12-01T10:00:00.000Z" });
    const adelanto = parte("adelanto", "2027-03-31", 3, { created_at: "2026-12-20T10:00:00.000Z" });
    expect(pagosApi([tarde, temprano, adelanto], HOY).map((p) => p.monto)).toEqual([3, 2, 1]);
  });
});

describe("R-5 · valor para pagar y cuadre (solo aviso, tolerancia ±1.00)", () => {
  it("C-000201 (USD, sin IGV): 3,600 + 8,400 cuadra; 3,600 + 8,399.50 cuadra; 3,600 + 8,000 no cuadra (−400, −3.3 %)", () => {
    const a = calcularFormaPago(c201([parte("adelanto", "2027-01-15", 3600), parte("credito", "2027-04-30", 8400)]));
    expect(a).toMatchObject({ modalidad: "adelanto_credito", costo_vigente: 12000, valor_para_pagar: 12000, total_pagos: 12000, cuadre: "cuadra", diferencia: 0, valor_completo: true });
    expect(a.avisos).toEqual([]);
    const b = calcularFormaPago(c201([parte("adelanto", "2027-01-15", 3600), parte("credito", "2027-04-30", 8399.5)]));
    expect(b).toMatchObject({ cuadre: "cuadra", diferencia: -0.5 });
    const c = calcularFormaPago(c201([parte("adelanto", "2027-01-15", 3600), parte("credito", "2027-04-30", 8000)]));
    expect(c).toMatchObject({ cuadre: "no_cuadra", diferencia: -400, diferencia_pct: -3.3 });
    expect(c.avisos.map((x) => x.codigo)).toEqual(["pagos_no_cuadran"]);
    expect(c.avisos[0].texto).toContain("US$ 11,600.00");
    expect(c.avisos[0].texto).toContain("US$ 12,000.00");
    expect(c.avisos[0].texto).toContain("sin IGV");
  });

  it("C-000202 (PEN, con IGV 18 %): 9,440 cuadra; 8,000 no cuadra (−1,440, −15.3 %); sin la casilla, 8,000 cuadra", () => {
    expect(calcularFormaPago(c202([parte("credito", "2027-02-15", 9440)]))).toMatchObject({ costo_vigente: 8000, valor_para_pagar: 9440, cuadre: "cuadra" });
    expect(calcularFormaPago(c202([parte("credito", "2027-02-15", 8000)]))).toMatchObject({ cuadre: "no_cuadra", diferencia: -1440, diferencia_pct: -15.3 });
    expect(calcularFormaPago(c202([parte("credito", "2027-02-15", 8000)], { con_igv: false }))).toMatchObject({ valor_para_pagar: 8000, cuadre: "cuadra" });
  });

  it("una línea sin costo → sin_costo y costo_incompleto; sin líneas activas → sin_lineas; sin IGV vigente con casilla → sin_igv", () => {
    const sinCosto = calcularFormaPago(c201([parte("contado", "2027-01-15", 12000)], { lineas: [linea(500, 12), linea(500, null)] }));
    expect(sinCosto).toMatchObject({ cuadre: "sin_costo", lineas_sin_costo: 1, valor_completo: false, diferencia: null });
    expect(sinCosto.avisos.map((x) => x.codigo)).toEqual(["costo_incompleto"]);
    expect(calcularFormaPago(c201([parte("contado", "2027-01-15", 1)], { lineas: [linea(500, 12, { activo: false })] }))).toMatchObject({ cuadre: "sin_lineas", costo_vigente: null });
    const sinIgv = calcularFormaPago(c202([parte("credito", "2027-02-15", 9440)], { igv_pct: null }));
    expect(sinIgv).toMatchObject({ cuadre: "sin_igv", valor_para_pagar: null });
    expect(sinIgv.avisos.map((x) => x.codigo)).toEqual(["igv_no_disponible"]);
  });

  it("con saldo cerrado de 200 u el costo vigente de C-000201 baja a 9,600; sin partes, sin_forma_pago (el valor igual se calcula)", () => {
    expect(costoVigente([linea(500, 12, { unidades_canceladas: 200 }), linea(500, 12)]).costo).toBe(9600);
    expect(calcularFormaPago(c201([]))).toMatchObject({ cuadre: "sin_forma_pago", modalidad: null, valor_para_pagar: 12000, total_pagos: 0 });
    expect(valorParaPagar(8000, true, 18)).toBe(9440);
    expect(valorParaPagar(8000, true, null)).toBeNull();
    expect(valorParaPagar(null, false, 18)).toBeNull();
  });
});

describe("R-6 · permisos de edición", () => {
  const negociacion201 = { estado: "borrador" as const, etapa: "negociacion", perfil_id: C1 };
  it("C1 edita los pagos de su borrador; C2 no (solo_borrador_propio)", () => {
    expect(puedeEditarPagos("comprador", negociacion201, C1, true)).toBe(true);
    expect(puedeEditarPagos("comprador", negociacion201, C2, true)).toBe(false);
    expect(rechazoEditarPagos("comprador", negociacion201, C2, true)).toBe("solo_borrador_propio");
  });

  it("en aprobación: sin partes P puede completar; con partes ya guardadas, en_aprobacion", () => {
    const jpa = { estado: "borrador" as const, etapa: "aprobacion_jpa", perfil_id: C1 };
    expect(puedeEditarPagos("planner", jpa, P, false)).toBe(true);
    expect(rechazoEditarPagos("planner", jpa, P, false)).toBeNull();
    expect(puedeEditarPagos("planner", jpa, P, true)).toBe(false);
    expect(rechazoEditarPagos("planner", jpa, P, true)).toBe("en_aprobacion");
  });

  it("una cancelada: nadie; en C-000202 (OC emitida) P sí y C1 no", () => {
    const cancelada = { estado: "cancelada" as const, etapa: "oc_emitida", perfil_id: C1 };
    for (const rol of ["admin", "planner", "gerente_compras", "comprador"] as const) expect(rechazoEditarPagos(rol, cancelada, C1, true), rol).toBe("compra_cancelada");
    const c202 = { estado: "confirmada" as const, etapa: "oc_emitida", perfil_id: C1 };
    expect(puedeEditarPagos("planner", c202, P, true)).toBe(true);
    expect(puedeEditarPagos("gerente_compras", c202, P, true)).toBe(true);
    expect(puedeEditarPagos("comprador", c202, C1, true)).toBe(false);
  });

  it("puede() trae editar_pagos, marcar_pagado y desmarcar_pagado", () => {
    expect(puede({ estado: "borrador", etapa: "negociacion", perfil_id: C1, cancelada_at: null }, { rol: "comprador", id: C1 })).toMatchObject({ editar_pagos: true, marcar_pagado: false, desmarcar_pagado: false });
    expect(puede({ estado: "confirmada", etapa: "oc_emitida", perfil_id: C1, cancelada_at: null, partes_pago: 2 }, { rol: "comprador", id: C1 })).toMatchObject({ editar_pagos: false, marcar_pagado: true, desmarcar_pagado: false });
    expect(puede({ estado: "confirmada", etapa: "oc_emitida", perfil_id: C1, cancelada_at: null, partes_pago: 2 }, { rol: "planner", id: P })).toMatchObject({ editar_pagos: true, marcar_pagado: true, desmarcar_pagado: true });
    expect(puede({ estado: "borrador", etapa: "aprobacion_sa", perfil_id: C1, cancelada_at: null, partes_pago: 1 }, { rol: "planner", id: P }).editar_pagos).toBe(false);
    expect(puede({ estado: "borrador", etapa: "aprobacion_sa", perfil_id: C1, cancelada_at: null, partes_pago: 0 }, { rol: "planner", id: P }).editar_pagos).toBe(true);
  });
});

describe("R-7 · marcar pagado (la parte pura y el cuerpo)", () => {
  it("cualquiera de los cuatro roles en una compra con OC emitida (también cancelada después de la OC); nunca en borrador ni desestimada", () => {
    for (const rol of ["admin", "planner", "gerente_compras", "comprador"] as const) {
      expect(puedeMarcarPagado(rol, { estado: "confirmada", etapa: "oc_emitida" }), rol).toBe(true);
      expect(puedeMarcarPagado(rol, { estado: "recibida", etapa: "oc_emitida" }), rol).toBe(true);
      expect(puedeMarcarPagado(rol, { estado: "cancelada", etapa: "oc_emitida" }), rol).toBe(true);
      expect(puedeMarcarPagado(rol, { estado: "borrador", etapa: "negociacion" }), rol).toBe(false);
      expect(puedeMarcarPagado(rol, { estado: "cancelada", etapa: "desestimada" }), rol).toBe(false);
    }
  });

  it("la fecha real: hoy pasa; futura o anterior a 2020 → fecha_invalida", () => {
    const esperado = { fecha: "2027-02-15", monto: 9440 };
    expect(marcarPagoSchema.safeParse({ fecha: HOY, esperado }).success).toBe(true);
    const futura = marcarPagoSchema.safeParse({ fecha: "2026-12-19", esperado });
    expect(futura.success).toBe(false);
    if (!futura.success) expect(futura.error.issues[0]).toMatchObject({ params: { codigo: "fecha_invalida" } });
    expect(marcarPagoSchema.safeParse({ fecha: "2019-12-31", esperado }).success).toBe(false);
    expect(marcarPagoSchema.safeParse({ fecha: HOY }).success).toBe(false);
    expect(marcarPagoSchema.safeParse({ fecha: HOY, esperado, pagado_por: P }).success).toBe(false);
  });
});

describe("R-8 · desmarcar", () => {
  it("solo admin, planner y gerente de compras; el motivo es obligatorio (1 a 300)", () => {
    expect(puedeDesmarcarPagado("comprador")).toBe(false);
    for (const rol of ["admin", "planner", "gerente_compras"] as const) expect(puedeDesmarcarPagado(rol), rol).toBe(true);
    const esperado = { fecha: "2027-02-15", monto: 9440 };
    expect(desmarcarPagoSchema.safeParse({ motivo: "   ", esperado }).success).toBe(false);
    expect(desmarcarPagoSchema.safeParse({ motivo: "x".repeat(301), esperado }).success).toBe(false);
    expect(desmarcarPagoSchema.safeParse({ motivo: "Se registró por error", esperado }).success).toBe(true);
  });
});

describe("R-9 · parte pagada inmutable (errores de compra_escribir_pagos)", () => {
  it("CP001 → 409 pago_pagado con pago_id; CP002 → 400 pagado_no_admitido; CP003 → 400 pagos_invalidos con su mensaje propio; otro → null", () => {
    expect(errorDePagoDb("CP001", "abc")).toMatchObject({ status: 409, codigo: "pago_pagado", detalle: { detalle: { pago_id: "abc" } } });
    expect(errorDePagoDb("CP002", "2")).toMatchObject({ status: 400, codigo: "pagado_no_admitido" });
    const cp3 = errorDePagoDb("CP003", "monto con más de 2 decimales");
    expect(cp3).toMatchObject({ status: 400, codigo: "pagos_invalidos" });
    // QA 4: el `detail` de la base nunca se pega al mensaje: la API responde su texto propio.
    expect(cp3?.mensaje).toBe(MENSAJE_ERROR_PAGO.pagos_invalidos);
    expect(cp3?.mensaje).not.toContain("decimales)");
    expect(errorDePagoDb("CP001", "abc")?.mensaje).toBe(MENSAJE_ERROR_PAGO.pago_pagado);
    expect(errorDePagoDb("CP002", "2")?.mensaje).toBe(MENSAJE_ERROR_PAGO.pagado_no_admitido);
    expect(errorDePagoDb("23505", null)).toBeNull();
  });

  it("los motivos de la base se traducen (no_encontrada → compra_no_encontrada) y todos los códigos tienen estado y mensaje", () => {
    expect(errorDeMotivoPago("no_encontrada")).toMatchObject({ status: 404, codigo: "compra_no_encontrada" });
    expect(errorDeMotivoPago("pagos_cambio")).toMatchObject({ status: 409 });
    expect(errorDeMotivoPago("en_aprobacion")).toMatchObject({ status: 409 });
    expect(errorDeMotivoPago("inventado")).toBeNull();
    for (const c of Object.keys(ESTADO_HTTP_ERROR_PAGO) as CodigoErrorPago[]) expect(MENSAJE_ERROR_PAGO[c].length, c).toBeGreaterThan(10);
  });

  it("interpretarResultadoPago no confía en la forma del jsonb", () => {
    expect(interpretarResultadoPago({ ok: true, compra_id: "c", pagos_revision: 3, accion: "editar_pagos" })).toEqual({ ok: true, compra_id: "c", pagos_revision: 3, accion: "editar_pagos", pago_id: null });
    expect(interpretarResultadoPago({ ok: false, motivo: "en_aprobacion", detalle: { etapa: "propuesta" } })).toMatchObject({ ok: false, motivo: "en_aprobacion", detalle: { etapa: "propuesta" } });
    expect(interpretarResultadoPago(null)).toMatchObject({ ok: false, motivo: "desconocido" });
    expect(interpretarResultadoPago({ ok: true })).toMatchObject({ ok: false });
  });
});

describe("R-10 · proponer exige forma de pago y nada más", () => {
  const compra = (o: Partial<CompraParaEtapa> = {}): CompraParaEtapa => ({ estado: "borrador", etapa: "negociacion", perfil_id: C1, revision: 1, lineas_activas: 1, entregas: [{ linea_id: "l", periodo: "2027-03" }], partes_pago: 0, ...o });
  const usuario = { id: C1, rol: "comprador" as const, activo: true };
  const pedido = { accion: "proponer" as const, revision: 1, motivo: null, sustitucion: false };
  const ctx = { aprobadores: [], ultima_aprobacion_jpa: null, k_prima: "2026-11" };

  it("sin partes → 409 sin_forma_de_pago; con partes (aunque no cuadren) pasa; sin_lineas tiene precedencia", () => {
    expect(puedeCambiarEtapa(compra(), usuario, pedido, ctx)).toMatchObject({ ok: false, motivo: "sin_forma_de_pago" });
    expect(puedeCambiarEtapa(compra({ partes_pago: 1 }), usuario, pedido, ctx)).toMatchObject({ ok: true });
    expect(puedeCambiarEtapa(compra({ lineas_activas: 0 }), usuario, pedido, ctx)).toMatchObject({ ok: false, motivo: "sin_lineas" });
    expect(errorDeEtapa("sin_forma_de_pago")).toMatchObject({ status: 409, codigo: "sin_forma_de_pago" });
    expect(errorDeEtapa("sin_forma_de_pago").mensaje).toContain("forma de pago");
  });
});

describe("R-12 · avisos de la E1", () => {
  it("un adelanto de C-000201 del 01-dic-2026 sin pagar → pago_en_pasado con el texto de sin OC emitida", () => {
    const adelanto = parte("adelanto", "2026-12-01", 3600);
    const f = calcularFormaPago(c201([adelanto, parte("credito", "2027-04-30", 8400)]));
    expect(f.avisos).toEqual([{ codigo: "pago_en_pasado", pago_id: adelanto.id, texto: expect.stringContaining("aún no tiene OC emitida") }]);
    expect(f.avisos[0].texto).toContain(fechaPagoCorta("2026-12-01"));
  });

  it("un crédito de C-000202 del 10-dic-2026 → pago_en_pasado con el texto de OC emitida; marcado pagado, sin aviso", () => {
    const credito = parte("credito", "2026-12-10", 9440);
    expect(calcularFormaPago(c202([credito])).avisos).toEqual([{ codigo: "pago_en_pasado", pago_id: credito.id, texto: "La fecha probable ya pasó: márcala como pagada o cámbiala." }]);
    const pagado = parte("credito", "2026-12-10", 9440, { pagado_el: "2026-12-12", pagado_por_nombre: "C1", pagado_registrado_at: "2026-12-12T10:00:00Z" });
    expect(calcularFormaPago(c202([pagado])).avisos).toEqual([]);
    expect(pagosApi([pagado], HOY)[0]).toMatchObject({ estado: "pagado", pagado: { el: "2026-12-12", por_nombre: "C1" } });
    expect(pagosApi([credito], HOY)[0].estado).toBe("vencido");
    expect(pagosApi([parte("credito", HOY, 1)], HOY)[0].estado).toBe("por_pagar");
  });

  it("una compra desestimada no avisa de pagos pasados", () => {
    expect(calcularFormaPago(c201([parte("adelanto", "2026-12-01", 12000)], { etapa: "desestimada" })).avisos).toEqual([]);
  });

  it("los cuatro eventos tienen nombre en el historial", () => {
    expect(ETIQUETA_ACCION_EVENTO.definir_pagos).toBe("Definió la forma de pago");
    expect(ETIQUETA_ACCION_EVENTO.editar_pagos).toBe("Editó la forma de pago");
    expect(ETIQUETA_ACCION_EVENTO.marcar_pago).toBe("Marcó un pago como pagado");
    expect(ETIQUETA_ACCION_EVENTO.desmarcar_pago).toBe("Quitó la marca de pagado");
  });
});

describe("R-26 · casilla «Pagos con IGV» y resumen del evento editar_pagos", () => {
  it("cambiar solo la casilla: el resumen dice solo eso", () => {
    const a = parte("credito", "2027-02-15", 9440);
    const antes = { con_igv: false, partes: [a] };
    expect(resumenEdicionPagos(antes, { con_igv: true, partes: [{ id: a.id, tipo: "credito", fecha: "2027-02-15", monto: 9440 }] })).toBe("Pagos: Pagos con IGV: no → sí");
  });

  it("antes sin partes → null (la base escribe «Forma de pago definida»); fecha cambiada, alta y baja", () => {
    expect(resumenEdicionPagos({ con_igv: false, partes: [] }, { con_igv: false, partes: [{ tipo: "contado", fecha: "2027-01-10", monto: 5 }] })).toBeNull();
    const c1 = parte("credito", "2027-03-15", 4000);
    const c2 = parte("credito", "2027-04-15", 4000);
    const texto = resumenEdicionPagos(
      { con_igv: false, partes: [c1, c2] },
      { con_igv: false, partes: [{ id: c1.id, tipo: "credito", fecha: "2027-03-30", monto: 4000 }, { tipo: "credito", fecha: "2027-05-15", monto: 4000 }] },
    );
    expect(texto).toContain("Crédito 1 de 2 · 15-mar-27 → 30-mar-27");
    expect(texto).toContain("+ Crédito 2 de 2 · 15-may-27");
    expect(texto).toContain("− Crédito 2 de 2 · 15-abr-27");
  });

  it("guardarPagosSchema exige la casilla y la revisión; el motivo es opcional (lo exige la base con la OC emitida)", () => {
    const pagos = [{ tipo: "credito", fecha: "2027-02-15", monto: 9440 }];
    expect(guardarPagosSchema.safeParse({ pagos_revision: 2, pagos_con_igv: true, pagos }).success).toBe(true);
    expect(guardarPagosSchema.parse({ pagos_revision: 2, pagos_con_igv: true, pagos }).motivo).toBeNull();
    expect(guardarPagosSchema.safeParse({ pagos_revision: 2, pagos }).success).toBe(false);
    expect(guardarPagosSchema.safeParse({ pagos_con_igv: true, pagos }).success).toBe(false);
    expect(guardarPagosSchema.safeParse({ pagos_revision: -1, pagos_con_igv: true, pagos }).success).toBe(false);
  });
});

describe("R-28 · avisos de fecha contra la compra y las llegadas (E2, §5.3)", () => {
  // C-000201: compra del 10-dic-26, entregas en mar-2027.
  const mar = { desde: "2027-03", hasta: "2027-03" };
  const f = (partes: ParteGuardada[], o: Partial<EntradaFormaPago> = {}) => calcularFormaPago(c201(partes, { fecha_compra: "2026-12-10", llegadas: mar, ...o }));
  const deFecha = (partes: ParteGuardada[], o: Partial<EntradaFormaPago> = {}) => f(partes, o).avisos.filter((a) => a.codigo !== "pagos_no_cuadran").map((a) => a.codigo);

  it("adelanto del 15-abr-27, contado del 10-may-27 y crédito del 30-nov-27 avisan; crédito del 30-abr-27, no", () => {
    expect(deFecha([parte("adelanto", "2027-04-15", 12000)])).toEqual(["adelanto_despues_de_llegada"]);
    expect(deFecha([parte("contado", "2027-05-10", 12000)])).toEqual(["contado_lejos_de_llegada"]);
    expect(deFecha([parte("credito", "2027-11-30", 12000)])).toEqual(["credito_lejos_de_llegada"]);
    expect(deFecha([parte("credito", "2027-04-30", 12000)])).toEqual([]);
  });

  it("textos con los meses de llegada; con una sola llegada no dice «entre»", () => {
    const texto = (tipo: string, fecha: string, llegadas = mar) => avisosDeFechaPago({ tipo, fecha }, { llegadas }).map((a) => a.texto);
    expect(texto("adelanto", "2027-04-15")).toEqual(["Un adelanto se paga antes de que llegue la mercadería (llega en mar-27)."]);
    expect(texto("contado", "2027-05-10")).toEqual(["El contado se paga al recibir: la mercadería llega en mar-27."]);
    expect(texto("contado", "2027-09-10", { desde: "2027-03", hasta: "2027-06" })).toEqual(["El contado se paga al recibir: la mercadería llega entre mar-27 y jun-27."]);
    expect(texto("credito", "2027-11-30")).toEqual(["Queda a más de 180 días de la última llegada."]);
    expect(avisosDeFechaPago({ tipo: "credito", fecha: "2026-12-09" }, { fecha_compra: "2026-12-10" })).toEqual([{ codigo: "pago_antes_de_compra", texto: "Es anterior a la fecha de la compra." }]);
  });

  it("los bordes no avisan: último día de L1, 1.º del mes anterior, último del siguiente y 180 días justos", () => {
    const ok = (tipo: string, fecha: string) => avisosDeFechaPago({ tipo, fecha }, { llegadas: mar }).length === 0;
    expect([ok("adelanto", "2027-03-31"), ok("adelanto", "2027-04-01")]).toEqual([true, false]);
    expect([ok("contado", "2027-01-31"), ok("contado", "2027-02-01"), ok("contado", "2027-04-30"), ok("contado", "2027-05-01")]).toEqual([false, true, true, false]);
    // 31-mar-27 + 180 días = 27-set-27.
    expect([ok("credito", "2027-09-27"), ok("credito", "2027-09-28")]).toEqual([true, false]);
    // El cruce de año: llegada en ene-2027, contado desde el 1-dic-26.
    expect(avisosDeFechaPago({ tipo: "contado", fecha: "2026-12-01" }, { llegadas: { desde: "2027-01", hasta: "2027-01" } })).toEqual([]);
  });

  it("un adelanto posterior a un contado avisa una vez, para la compra; anterior a la compra, por parte", () => {
    const a = f([parte("adelanto", "2027-03-20", 6000), parte("contado", "2027-03-10", 6000)]).avisos;
    expect(a).toEqual([{ codigo: "adelanto_despues_de_credito", pago_id: null, texto: "Hay un adelanto después de un pago de contado o de crédito." }]);
    const previa = parte("adelanto", "2026-12-01", 12000);
    expect(f([previa]).avisos.map((x) => [x.codigo, x.pago_id])).toEqual([["pago_en_pasado", previa.id], ["pago_antes_de_compra", previa.id]]);
  });

  it("sin entregas no hay avisos de llegada; una parte pagada y una compra desestimada, tampoco", () => {
    expect(deFecha([parte("adelanto", "2027-04-15", 12000)], { llegadas: null })).toEqual([]);
    expect(deFecha([parte("adelanto", "2027-04-15", 12000, { pagado_el: "2026-12-15" })])).toEqual([]);
    expect(deFecha([parte("adelanto", "2027-04-15", 12000)], { etapa: "desestimada" })).toEqual([]);
  });

  it("conAvisosDeFecha: los de fecha sí, el cuadre solo no", () => {
    expect(conAvisosDeFecha(f([parte("adelanto", "2027-04-15", 12000)]))).toBe(true);
    const soloCuadre = f([parte("adelanto", "2027-02-15", 100)]);
    expect(soloCuadre.cuadre).toBe("no_cuadra");
    expect(conAvisosDeFecha(soloCuadre)).toBe(false);
  });

  it("llegadasDeCompra: primer y último mes de las entregas activas", () => {
    expect(llegadasDeCompra([{ periodo: "2027-05-01" }, { periodo: "2027-03-01", activo: true }, { periodo: "2027-01-01", activo: false }])).toEqual({ desde: "2027-03", hasta: "2027-05" });
    expect(llegadasDeCompra([])).toBeNull();
  });
});

describe("R-29 · mover el embarque no mueve los pagos: el aviso aparece solo", () => {
  it("de mar a jun-2027, el contado del 20-mar-27 conserva su fecha y gana contado_lejos_de_llegada", () => {
    const partes = [parte("contado", "2027-03-20", 12000)];
    const con = (mes: string) => calcularFormaPago(c201(partes, { fecha_compra: "2026-12-10", llegadas: { desde: mes, hasta: mes } })).avisos.map((a) => a.codigo);
    expect(con("2027-03")).toEqual([]);
    expect(con("2027-06")).toEqual(["contado_lejos_de_llegada"]);
    expect(partes[0].fecha).toBe("2027-03-20");
  });
});
