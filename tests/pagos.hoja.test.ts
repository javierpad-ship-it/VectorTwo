import { describe, expect, it } from "vitest";
import {
  agregarHojaPagos,
  armarHojaPagos,
  columnaDePago,
  FILTROS_HOJA_PAGOS_DEFECTO,
  mesesDeVentana,
  resumenSinFormaPago,
  sumarMeses,
  type CompraParaHoja,
  type FiltrosHojaPagos,
} from "@/lib/compras/pagos-hoja";
import type { ParteGuardada } from "@/lib/compras/pagos";

/**
 * Ficha 08p, hoja «Pagos comprometidos» (R-20 a R-24): armar la respuesta de `GET /api/compras/pagos` y la agregación por moneda, tipo y mes.
 * Hoy 2026-12-18, IGV 18 %. Datos inventados:
 *  - C-000201: Proveedor Norte, USD, negociación (sin OC emitida), adelanto 01-dic-26 de 3,600 (vencido) y crédito 30-abr-27 de 8,400.
 *  - C-000202: Taller Sur, PEN, OC 4601, confirmada (firme): crédito 20-dic-26 de 4,000 y crédito 15-feb-27 de 5,440; contado pagado.
 *  - C-000203: confirmada, sin número de OC, sin partes (costo 2,000).
 *  - C-000206: cancelada con partes (no aparece).
 */

const HOY = "2026-12-18";
let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const parte = (tipo: string, fecha: string, monto: number, o: Partial<ParteGuardada> = {}): ParteGuardada => ({
  id: uid(),
  tipo,
  fecha,
  monto,
  nota: null,
  pagado_el: null,
  pagado_por_nombre: null,
  pagado_registrado_at: null,
  created_at: "2026-12-01T10:00:00.000Z",
  ...o,
});

const NORTE = { id: "50000000-0000-4000-8000-000000000001", nombre: "Proveedor Norte", es_intercompany: false };
const SUR = { id: "50000000-0000-4000-8000-000000000002", nombre: "Taller Sur", es_intercompany: false };
const CD = { id: "50000000-0000-4000-8000-000000000003", nombre: "CD Intercompany", es_intercompany: true };

const compra = (o: Partial<CompraParaHoja["compra"]> & { numero: string }, resto: Partial<Omit<CompraParaHoja, "compra">> = {}): CompraParaHoja => ({
  compra: { id: uid(), numero_oc: null, estado: "borrador", etapa: "negociacion", confirmada_at: null, origen: "comprador", moneda: "PEN", pagos_con_igv: false, usuario_nombre: "C1", ...o },
  proveedor: NORTE,
  lineas: [{ activo: true, unidades: 1000, unidades_canceladas: 0, costo_unitario: 12 }],
  pagos: [],
  mia: false,
  ...resto,
});

const c201 = compra({ numero: "C-000201", moneda: "USD" }, { pagos: [parte("adelanto", "2026-12-01", 3600), parte("credito", "2027-04-30", 8400)], mia: true });
const c202 = compra(
  { numero: "C-000202", numero_oc: "4601", estado: "confirmada", etapa: "oc_emitida", confirmada_at: "2026-11-01T10:00:00Z", pagos_con_igv: true },
  {
    proveedor: SUR,
    lineas: [{ activo: true, unidades: 400, unidades_canceladas: 0, costo_unitario: 20 }],
    pagos: [parte("credito", "2026-12-20", 4000), parte("credito", "2027-02-15", 5440), parte("contado", "2026-12-05", 999, { pagado_el: "2026-12-06", pagado_por_nombre: "C1", pagado_registrado_at: "2026-12-06T10:00:00Z" })],
  },
);
const c203 = compra({ numero: "C-000203", estado: "confirmada", etapa: "oc_emitida", confirmada_at: "2026-11-01T10:00:00Z" }, { proveedor: SUR, lineas: [{ activo: true, unidades: 100, unidades_canceladas: 0, costo_unitario: 20 }] });
const c206 = compra({ numero: "C-000206", estado: "cancelada", etapa: "oc_emitida" }, { pagos: [parte("credito", "2027-01-15", 777)] });
const c207 = compra({ numero: "C-000207", estado: "confirmada", etapa: "oc_emitida", confirmada_at: "2026-11-01T10:00:00Z" }, { proveedor: CD, pagos: [parte("contado", "2027-01-10", 1500)] });

const hojaDe = (rol: "comprador" | "planner") => armarHojaPagos([c201, c202, c203, c206, c207], { hoy: HOY, igv_pct: 18, usuario: { rol } });
const filtros = (o: Partial<FiltrosHojaPagos> = {}): FiltrosHojaPagos => ({ ...FILTROS_HOJA_PAGOS_DEFECTO, ...o });

describe("meses y columnas", () => {
  it("la ventana empieza en el mes actual; sumarMeses cruza años", () => {
    expect(sumarMeses("2026-12", 1)).toBe("2027-01");
    expect(sumarMeses("2026-01", -1)).toBe("2025-12");
    expect(mesesDeVentana(HOY, 12)).toHaveLength(12);
    expect(mesesDeVentana(HOY, 12)[0]).toBe("2026-12");
    expect(mesesDeVentana(HOY, 12)[11]).toBe("2027-11");
  });
});

describe("R-20 · firme y sin OC emitida separados", () => {
  it("el crédito de C-000202 es firme y las partes de C-000201 son sin OC emitida", () => {
    const hoja = hojaDe("planner");
    expect(hoja.pagos.filter((p) => p.compra.numero === "C-000202").every((p) => p.compra.firme)).toBe(true);
    expect(hoja.pagos.filter((p) => p.compra.numero === "C-000201").every((p) => !p.compra.firme)).toBe(true);
    const ag = agregarHojaPagos(hoja);
    const usd = ag.bloques.find((b) => b.moneda === "USD");
    expect(usd?.kpis.total_comprometido).toEqual({ total: 12000, sin_oc: 12000, partes: 2, partes_sin_oc: 2 });
  });

  it("con el interruptor apagado, C-000201 desaparece de KPIs y cuadro", () => {
    const ag = agregarHojaPagos(hojaDe("planner"), filtros({ incluir_sin_oc: false }));
    expect(ag.bloques.map((b) => b.moneda)).toEqual(["PEN"]);
    expect(ag.partes.some((p) => p.compra.numero === "C-000201")).toBe(false);
  });
});

describe("R-21 · vencido", () => {
  it("01-dic-2026 sin pagar va a «Vencido» y no a dic-26; 20-dic-2026 va a dic-26 y suma en «Este mes»; la pagada no suma", () => {
    const hoja = hojaDe("planner");
    const meses = mesesDeVentana(HOY, 12);
    const adelanto = hoja.pagos.find((p) => p.compra.numero === "C-000201" && p.tipo === "adelanto");
    expect(adelanto && columnaDePago(adelanto, HOY, meses)).toBe("vencido");
    expect(adelanto?.estado).toBe("vencido");
    expect(adelanto?.avisos).toContain("pago_en_pasado");
    const ag = agregarHojaPagos(hoja);
    const usd = ag.bloques.find((b) => b.moneda === "USD");
    const adelantoFila = usd?.filas.find((f) => f.tipo === "adelanto");
    expect(adelantoFila?.vencido.total).toBe(3600);
    expect(adelantoFila?.meses[0].total).toBe(0);
    expect(usd?.kpis.vencido.total).toBe(3600);
    const pen = ag.bloques.find((b) => b.moneda === "PEN");
    expect(pen?.kpis.este_mes.total).toBe(4000);
    expect(pen?.filas.find((f) => f.tipo === "credito")?.meses[0]).toEqual({ total: 4000, sin_oc: 0, partes: 1, partes_sin_oc: 0 });
    // La parte pagada (contado de 999) no llega a la hoja ni suma en ningún lado.
    expect(hoja.pagos.some((p) => p.monto === 999)).toBe(false);
    expect(pen?.filas.find((f) => f.tipo === "contado")?.total.total).toBe(1500);
    expect(columnaDePago({ fecha: "2026-12-01", pagado: { el: "2026-12-02", por_nombre: null, registrado_at: "" } }, HOY, meses)).toBeNull();
  });

  it("próximos 3 meses = los tres siguientes al actual; lo de fuera de la ventana va a «Más adelante» y al total", () => {
    const ag = agregarHojaPagos(hojaDe("planner"), filtros({ ventana: 6 }));
    const pen = ag.bloques.find((b) => b.moneda === "PEN");
    expect(pen?.kpis.proximos_3_meses.total).toBe(5440 + 1500);
    const usd = ag.bloques.find((b) => b.moneda === "USD");
    expect(usd?.kpis.proximos_3_meses.total).toBe(0);
    expect(usd?.filas.find((f) => f.tipo === "credito")?.meses[4].total).toBe(8400);
    const corto = agregarHojaPagos({ hoy: HOY, pagos: hojaDe("planner").pagos }, filtros({ ventana: 6 }));
    expect(corto.meses).toHaveLength(6);
    const muyLejos = agregarHojaPagos({ hoy: "2026-06-01", pagos: hojaDe("planner").pagos.filter((p) => p.compra.numero === "C-000201" && p.tipo === "credito") }, filtros({ ventana: 6 }));
    expect(muyLejos.bloques[0].total.mas_adelante.total).toBe(8400);
    expect(muyLejos.bloques[0].total.total.total).toBe(8400);
  });
});

describe("R-22 · monedas", () => {
  it("USD y PEN van en bloques distintos y no se suman; el filtro de moneda deja uno solo", () => {
    const ag = agregarHojaPagos(hojaDe("planner"));
    expect(ag.bloques.map((b) => b.moneda).sort()).toEqual(["PEN", "USD"]);
    expect(ag.bloques.find((b) => b.moneda === "USD")?.total.total.total).toBe(12000);
    expect(ag.bloques.find((b) => b.moneda === "PEN")?.total.total.total).toBe(4000 + 5440 + 1500);
    // QA 9: orden fijo de monedas (PEN y luego USD), aunque USD tenga más monto.
    expect(ag.bloques.map((b) => b.moneda)).toEqual(["PEN", "USD"]);
    expect(agregarHojaPagos(hojaDe("planner"), filtros({ moneda: "PEN" })).bloques.map((b) => b.moneda)).toEqual(["PEN"]);
  });

  it("filtros de tipo, «Mis compras», intercompany y búsqueda", () => {
    const hoja = hojaDe("planner");
    const soloCredito = agregarHojaPagos(hoja, filtros({ tipos: ["credito"] }));
    expect(soloCredito.partes.every((p) => p.tipo === "credito")).toBe(true);
    expect(soloCredito.bloques.find((b) => b.moneda === "PEN")?.filas.map((f) => f.tipo)).toEqual(["credito"]);
    expect(agregarHojaPagos(hoja, filtros({ mias: true })).partes.map((p) => p.compra.numero)).toEqual(["C-000201", "C-000201"]);
    expect(agregarHojaPagos(hoja, filtros({ incluir_intercompany: false })).partes.some((p) => p.compra.proveedor.es_intercompany)).toBe(false);
    expect(agregarHojaPagos(hoja, filtros({ q: "4601" })).partes.every((p) => p.compra.numero === "C-000202")).toBe(true);
    expect(agregarHojaPagos(hoja, filtros({ q: "taller" })).partes.length).toBe(2);
  });

  it("detalle por proveedor › compra › parte, de más a menos comprometido", () => {
    const pen = agregarHojaPagos(hojaDe("planner")).bloques.find((b) => b.moneda === "PEN");
    expect(pen?.proveedores.map((p) => p.proveedor.nombre)).toEqual(["Taller Sur", "CD Intercompany"]);
    expect(pen?.proveedores[0].celdas.total.total).toBe(9440);
    expect(pen?.proveedores[0].compras[0].partes.map((p) => p.fecha)).toEqual(["2026-12-20", "2027-02-15"]);
  });
});

describe("R-23 · sin forma de pago", () => {
  it("C-000203 no aparece en el cuadro y sí en sin_forma_pago, con su valor (costo sin IGV), numero_oc nulo y firme", () => {
    const hoja = hojaDe("planner");
    expect(hoja.pagos.some((p) => p.compra.numero === "C-000203")).toBe(false);
    expect(hoja.sin_forma_pago).toEqual([
      { compra_id: c203.compra.id, numero: "C-000203", numero_oc: null, etapa: "oc_emitida", firme: true, proveedor: "Taller Sur", referencia: null, referencia_repetida: false, moneda: "PEN", valor_para_pagar: 2000, mia: false },
    ]);
    expect(resumenSinFormaPago(hoja.sin_forma_pago)).toEqual({ total: 1, firmes: 1, sin_oc: 0, valor_firmes: [{ moneda: "PEN", valor: 2000 }] });
    expect(resumenSinFormaPago(hoja.sin_forma_pago, { mias: true, moneda: null }).total).toBe(0);
  });
});

describe("R-24 · canceladas y permisos en la hoja", () => {
  it("una compra cancelada no aparece en la hoja básica", () => {
    const hoja = hojaDe("planner");
    expect(hoja.pagos.some((p) => p.compra.numero === "C-000206")).toBe(false);
    expect(hoja.sin_forma_pago.some((s) => s.numero === "C-000206")).toBe(false);
    expect(hoja.pagos.every((p) => p.compra.cancelada === false)).toBe(true);
  });

  it("puede_marcar: C1 sí en C-000202 y no en C-000201; puede_desmarcar: C1 no, P sí", () => {
    const c1 = hojaDe("comprador");
    expect(c1.pagos.find((p) => p.compra.numero === "C-000202")?.compra.puede_marcar).toBe(true);
    expect(c1.pagos.find((p) => p.compra.numero === "C-000201")?.compra.puede_marcar).toBe(false);
    expect(c1.pagos.every((p) => !p.compra.puede_desmarcar)).toBe(true);
    expect(hojaDe("planner").pagos.every((p) => p.compra.puede_desmarcar)).toBe(true);
  });

  it("cada parte trae su compra con registrada_por, cuadre y mes; los avisos de compra viajan en cada parte", () => {
    const hoja = hojaDe("planner");
    const p = hoja.pagos.find((x) => x.compra.numero === "C-000202");
    expect(p?.compra).toMatchObject({ registrada_por: "C1", con_igv: true, numero_oc: "4601", moneda: "PEN", etapa: "oc_emitida" });
    // 4,000 + 5,440 + 999 (pagado) = 10,439 frente a 9,440: no cuadra.
    expect(p?.compra.cuadre).toBe("no_cuadra");
    expect(p?.avisos).toContain("pagos_no_cuadran");
    expect(p?.mes).toBe(p?.fecha.slice(0, 7));
    // Orden por fecha.
    expect(hoja.pagos.map((x) => x.fecha)).toEqual([...hoja.pagos.map((x) => x.fecha)].sort());
  });
});

describe("E2 · avisos de fecha y pagados de los últimos 12 meses (R-28 y R-35)", () => {
  const pagada = (fecha: string, el: string) => parte("contado", fecha, 500, { pagado_el: el, pagado_por_nombre: "C1", pagado_registrado_at: `${el}T10:00:00Z` });
  const emitida = { estado: "confirmada", etapa: "oc_emitida", confirmada_at: "2026-11-01T10:00:00Z" };
  const c210 = compra({ numero: "C-000210", ...emitida }, { pagos: [pagada("2027-02-10", "2026-12-05"), pagada("2025-11-10", "2025-11-18"), pagada("2025-12-10", "2025-12-18"), parte("contado", "2027-01-20", 300)] });
  const c211 = compra({ numero: "C-000211", estado: "cancelada", etapa: "oc_emitida" }, { pagos: [pagada("2026-11-10", "2026-11-12"), parte("credito", "2027-01-15", 777)] });
  const c212 = compra({ numero: "C-000212", estado: "cancelada", etapa: "desestimada" });
  const armar = (desde: string | null) => armarHojaPagos([c210, c211, c212], { hoy: HOY, igv_pct: 18, usuario: { rol: "planner" }, pagados_desde: desde });

  it("con pagados: lo pagado desde esa fecha REAL (el mismo día cuenta), también de canceladas; lo de hace 13 meses no", () => {
    const h = armar("2025-12-18");
    expect(h.pagados_desde).toBe("2025-12-18");
    expect(h.pagos.filter((p) => p.pagado).map((p) => [p.compra.numero, p.pagado?.el, p.mes, p.compra.cancelada, p.avisos])).toEqual([
      ["C-000210", "2025-12-18", "2025-12", false, []],
      ["C-000211", "2026-11-12", "2026-11", true, []],
      ["C-000210", "2026-12-05", "2026-12", false, []],
    ]);
    // De una cancelada nunca sale lo que falta pagar, ni va a «sin forma de pago».
    expect(h.pagos.filter((p) => !p.pagado).map((p) => p.monto)).toEqual([300]);
    expect(h.sin_forma_pago).toEqual([]);
  });

  it("sin pagados, como en la E1; y los KPIs son los mismos con y sin ellos", () => {
    const sin = armar(null);
    expect(sin.pagos.map((p) => p.monto)).toEqual([300]);
    expect("pagados_desde" in sin).toBe(false);
    const kpis = (h: ReturnType<typeof armar>) => agregarHojaPagos(h, filtros()).bloques.map((b) => b.kpis);
    expect(kpis(armar("2025-12-18"))).toEqual(kpis(sin));
  });

  it("cada parte lleva sus avisos de fecha y los de su compra", () => {
    const c = compra({ numero: "C-000213", fecha_compra: "2026-12-10" }, { pagos: [parte("adelanto", "2027-04-15", 6000), parte("credito", "2027-04-10", 6000)], llegadas: { desde: "2027-03", hasta: "2027-03" } });
    const h = armarHojaPagos([c], { hoy: HOY, igv_pct: 18, usuario: { rol: "planner" } });
    expect(h.pagos.map((p) => [p.tipo, p.avisos])).toEqual([
      ["credito", ["adelanto_despues_de_credito"]],
      ["adelanto", ["adelanto_despues_de_llegada", "adelanto_despues_de_credito"]],
    ]);
  });
});
