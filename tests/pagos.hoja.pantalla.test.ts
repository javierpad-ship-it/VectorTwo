import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { armarHojaPagos, FILTROS_HOJA_PAGOS_DEFECTO, resumenSinFormaPago, type CompraParaHoja } from "@/lib/compras/pagos-hoja";
import type { ParteGuardada } from "@/lib/compras/pagos";
import {
  consultaHojaPagos,
  filtrosDeParametros,
  hayFiltrosHojaPagos,
  leerParametrosHojaPagos,
  MAX_PROVEEDORES_TARJETA,
  PARAMETROS_HOJA_PAGOS_VACIOS,
  quitarFiltrosHojaPagos,
  rotuloCompraHoja,
  tarjetasMesPagos,
  textoAvisoSinFormaPago,
  textoCelda,
  textoFiltrosHojaPagos,
  textoKpi,
  vistaHojaPagos,
  montoOriginal,
  parteOriginal,
  textoTc,
  type PartesMarcadas,
} from "@/lib/compras/pagos-vista";
import { COLUMNA_EXCEL_EN_SOLES, COLUMNAS_EXCEL_PAGOS, COLUMNAS_EXCEL_SIN_FORMA, hojaPagosExcel, libroPagosExcel, nombreArchivoPagos } from "@/lib/compras/pagos-excel";
import { NAV_SECTIONS, puedeVerRuta } from "@/lib/nav";
import type { HojaPagosApi, PagoApi } from "@/lib/compras/tipos-api";
import { AccionesParte, CuadroPorMes, DetallePorProveedor, filasDetalle } from "@/app/(app)/compras/pagos/cuadro-pagos";
import { KpisPagos } from "@/app/(app)/compras/pagos/celdas-pagos";
import { DetalleProveedorModal, TarjetasPorMes } from "@/app/(app)/compras/pagos/tarjetas-pagos";

/**
 * Ficha 08p E1, hoja «Pagos comprometidos» (`/compras/pagos`, §4.5): filtros en la URL, celdas con lo sin OC emitida en el tono claro del mes,
 * «OC —», partes marcadas en la visita (dejan de sumar al instante y siguen a la vista), tarjetas del celular, aviso de compras sin forma de
 * pago, Excel `PAGOS` y menú. Render estático y funciones puras. Hoy 2026-12-18. Datos inventados.
 */

const HOY = "2026-12-18";
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const fuente = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");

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
const prov = (i: number, nombre: string, es_intercompany = false) => ({ id: `50000000-0000-4000-8000-${String(i).padStart(12, "0")}`, nombre, es_intercompany });
const NORTE = prov(1, "Proveedor Norte");
const SUR = prov(2, "Taller Sur");
const MALO = prov(3, "=HIPERVINCULO(\"x\")");
const CD = prov(4, "CD Intercompany", true);

const compra = (o: Partial<CompraParaHoja["compra"]> & { numero: string }, resto: Partial<Omit<CompraParaHoja, "compra">> = {}): CompraParaHoja => ({
  compra: { id: uid(), numero_oc: null, estado: "borrador", etapa: "negociacion", confirmada_at: null, origen: "comprador", moneda: "PEN", pagos_con_igv: false, usuario_nombre: "Comprador Uno", ...o },
  proveedor: NORTE,
  lineas: [{ activo: true, unidades: 1000, unidades_canceladas: 0, costo_unitario: 12 }],
  pagos: [],
  mia: false,
  ...resto,
});
const firme = { estado: "confirmada", etapa: "oc_emitida", confirmada_at: "2026-11-01T10:00:00Z" };

// C-000201: sin OC emitida (negociación), PEN: adelanto vencido 4,000 y crédito dic de 8,000.
const c201 = compra({ numero: "C-000201" }, { pagos: [parte("adelanto", "2026-12-01", 4000), parte("credito", "2026-12-28", 8000)], mia: true });
// C-000202: OC 4601, firme, PEN: crédito dic 12,000 y crédito feb 5,000.
const c202 = compra({ numero: "C-000202", numero_oc: "4601", pagos_con_igv: true, ...firme }, { proveedor: SUR, pagos: [parte("credito", "2026-12-20", 12000), parte("credito", "2027-02-15", 5000)] });
// C-000203: firme SIN número de OC («OC —»), USD.
const c203 = compra({ numero: "C-000203", moneda: "USD", ...firme }, { proveedor: SUR, pagos: [parte("contado", "2027-01-10", 2500)] });
// C-000204: proveedor con nombre que empieza por «=» (Excel).
const c204 = compra({ numero: "C-000204", numero_oc: "4700", ...firme }, { proveedor: MALO, pagos: [parte("contado", "2027-03-01", 100)] });
// C-000205: intercompany.
const c205 = compra({ numero: "C-000205", numero_oc: "4800", ...firme }, { proveedor: CD, pagos: [parte("contado", "2027-01-05", 1500)] });
// C-000206: firme sin forma de pago; C-000207: sin OC emitida sin forma de pago.
const c206 = compra({ numero: "C-000206", numero_oc: "4900", ...firme }, { lineas: [{ activo: true, unidades: 100, unidades_canceladas: 0, costo_unitario: 20 }] });
const c207 = compra({ numero: "C-000207" });

const hojaDe = (rol: "comprador" | "planner" = "planner"): HojaPagosApi => armarHojaPagos([c201, c202, c203, c204, c205, c206, c207], { hoy: HOY, igv_pct: 18, usuario: { rol } });
const SIN: PartesMarcadas = new Map();
const filtros = (q = "") => leerParametrosHojaPagos((k) => new URLSearchParams(q).get(k));

describe("filtros en la URL", () => {
  it("se leen y se escriben (solo lo que no es el valor por defecto)", () => {
    expect(filtros("")).toEqual(PARAMETROS_HOJA_PAGOS_VACIOS);
    const p = filtros("q=norte&moneda=USD&tipo=credito,adelanto&sin_oc=0&intercompany=0&ventana=6&mio=1");
    expect(p).toEqual({ q: "norte", moneda: "USD", tipos: ["adelanto", "credito"], incluirSinOc: false, mio: true, incluirIntercompany: false, ventana: 6, enSoles: false, pagados: false });
    expect(consultaHojaPagos(p)).toBe("mio=1&q=norte&moneda=USD&tipo=adelanto%2Ccredito&sin_oc=0&intercompany=0&ventana=6");
    expect(consultaHojaPagos(PARAMETROS_HOJA_PAGOS_VACIOS)).toBe("");
    expect(filtros("moneda=EUR&ventana=7&tipo=otro")).toEqual(PARAMETROS_HOJA_PAGOS_VACIOS);
  });

  it("«Quitar filtros» conserva la búsqueda y el alcance", () => {
    const p = filtros("q=norte&moneda=USD&sin_oc=0&mio=0");
    expect(hayFiltrosHojaPagos(p)).toBe(true);
    expect(quitarFiltrosHojaPagos(p)).toEqual({ ...PARAMETROS_HOJA_PAGOS_VACIOS, q: "norte", mio: false });
    expect(hayFiltrosHojaPagos(filtros("q=norte&mio=1"))).toBe(false);
  });

  it("la primera fila del Excel dice los filtros", () => {
    expect(textoFiltrosHojaPagos(filtros("moneda=PEN&sin_oc=0&ventana=18"), true)).toBe("Mis compras · Moneda: PEN · Tipo: todos · Solo con OC emitida · Con intercompany · Ventana: 18 meses");
  });
});

describe("celdas, KPIs y rótulos", () => {
  it("lo sin OC emitida va entre paréntesis dentro de la celda", () => {
    expect(textoCelda({ total: 12000, sin_oc: 4000, partes: 3, partes_sin_oc: 1 })?.completo).toBe("12,000 (4,000 sin OC emitida)");
    expect(textoCelda({ total: 12000, sin_oc: 0, partes: 1, partes_sin_oc: 0 })?.completo).toBe("12,000");
    expect(textoCelda({ total: 0, sin_oc: 0, partes: 0, partes_sin_oc: 0 })).toBeNull();
  });

  it("los KPIs dicen «de ellas N sin OC emitida»", () => {
    expect(textoKpi({ total: 24000, sin_oc: 8000, partes: 3, partes_sin_oc: 1 }, "PEN")).toEqual({ cifra: "S/ 24,000.00", nota: "3 partes, de ellas 1 sin OC emitida (S/ 8,000.00)" });
    expect(textoKpi({ total: 2500, sin_oc: 0, partes: 1, partes_sin_oc: 0 }, "USD")).toEqual({ cifra: "US$ 2,500.00", nota: "1 parte" });
  });

  it("una compra sin número de OC se rotula «OC —»; las sin OC emitida lo dicen con su etapa", () => {
    expect(rotuloCompraHoja({ numero: "C-000202", numero_oc: "4601", firme: true, etapa: "oc_emitida" })).toBe("C-000202 · OC 4601");
    expect(rotuloCompraHoja({ numero: "C-000203", numero_oc: null, firme: true, etapa: "oc_emitida" })).toBe("C-000203 · OC —");
    expect(rotuloCompraHoja({ numero: "C-000201", numero_oc: null, firme: false, etapa: "negociacion" })).toBe("C-000201 · sin OC emitida · negociación");
  });
});

describe("la hoja agregada: monedas separadas, Vencido, sin OC en tono claro", () => {
  const hoja = hojaDe();
  const v = vistaHojaPagos(hoja, SIN, filtrosDeParametros(PARAMETROS_HOJA_PAGOS_VACIOS, false));

  it("un bloque por moneda, en orden fijo (PEN y luego USD; QA 9)", () => {
    expect(v.bloques.map((b) => b.moneda)).toEqual(["PEN", "USD"]);
    const pen = v.bloques[0];
    expect(pen.kpis.vencido.total).toBe(4000);
    expect(pen.kpis.vencido.partes_sin_oc).toBe(1);
  });

  it("el cuadro (PC) pinta Vencido en ámbar, lo sin OC emitida con `data-color-mes` y `bg-mes-claro`, y el pie Total", () => {
    const h = html(createElement(CuadroPorMes, { bloque: v.bloques[0], meses: v.meses }));
    expect(h).toContain("bg-aviso-suave");
    expect(h).toMatch(/data-color-mes="\d"[^>]*data-sin-oc-emitida=""[^>]*class="[^"]*bg-mes-claro[^"]*text-tinta/);
    expect(h).toContain("(8,000 sin OC emitida)");
    expect(h).toContain("dic-26");
    expect(h).toContain("Más adelante");
    expect(h).toContain("<tfoot");
  });

  it("el detalle por proveedor abre compras y partes; «Registrada por» y [Marcar pagado] según `puede_marcar`", () => {
    const pen = v.bloques[0];
    const proveedores = v.detalle.get("PEN")!;
    const abiertos = new Set(proveedores.flatMap((p) => [`p:${p.proveedor.id}`, ...p.compras.map((c) => `c:${c.compra.id}`)]));
    const filas = filasDetalle(proveedores, abiertos);
    expect(filas.filter((f) => f.tipo === "parte")).toHaveLength(pen.kpis.total_comprometido.partes);
    expect(filasDetalle(proveedores, new Set()).every((f) => f.tipo === "proveedor")).toBe(true);
    const h = html(createElement(DetallePorProveedor, { bloque: pen, proveedores, meses: v.meses, hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} } }));
    expect(h).toContain("Proveedor › compra › parte");
    expect(h).toContain("Desplegar todo");
    expect(h).toContain("aria-expanded=\"false\"");
  });

  it("[Marcar pagado] y [Desmarcar] no se parten: en una columna «Total» angosta el segundo renglón se salía del botón", () => {
    const p = v.detalle.get("PEN")![0].compras[0].partes[0];
    const boton = (extra: Partial<typeof p>) => html(createElement(AccionesParte, { p: { ...p, compra: { ...p.compra, puede_marcar: true, puede_desmarcar: true }, ...extra }, acciones: { onMarcar: () => {}, onDesmarcar: () => {} } }));
    expect(boton({ pagado: null })).toMatch(/^<button[^>]*whitespace-nowrap[^>]*>Marcar pagado</);
    expect(boton({ pagado: { el: "2026-12-10", por_nombre: "Planner Uno", registrado_at: "" } })).toMatch(/^<button[^>]*whitespace-nowrap[^>]*>Desmarcar</);
  });

  it("los KPIs se apilan en el celular y «Vencido sin marcar como pagado» va en ámbar", () => {
    const h = html(createElement(KpisPagos, { bloque: v.bloques[0] }));
    expect(h).toContain("grid-cols-1");
    expect(h).toContain("Vencido sin marcar como pagado");
    expect(h).toMatch(/data-kpi-pagos="vencido" class="[^"]*bg-aviso-suave/);
    expect(h).toContain("de ellas 1 sin OC emitida");
  });
});

describe("marcar desde la hoja: deja de sumar al instante y sigue a la vista hasta recargar", () => {
  const hoja = hojaDe();
  const f = filtrosDeParametros(PARAMETROS_HOJA_PAGOS_VACIOS, false);
  const credito = hoja.pagos.find((p) => p.compra.numero === "C-000202" && p.fecha === "2026-12-20")!;
  const marcada: PagoApi = { ...credito, pagado: { el: "2026-12-18", por_nombre: "Planner Uno", registrado_at: "2026-12-18T15:00:00Z" }, estado: "pagado" };

  it("no suma en KPIs ni cuadro, pero queda en su compra como «Pagado el …» con [Desmarcar] si se puede", () => {
    const antes = vistaHojaPagos(hoja, SIN, f);
    const despues = vistaHojaPagos(hoja, new Map([[credito.id, marcada]]), f);
    const pen = (x: typeof antes) => x.bloques.find((b) => b.moneda === "PEN")!;
    expect(pen(antes).kpis.total_comprometido.total - pen(despues).kpis.total_comprometido.total).toBe(12000);
    const compra = despues.detalle.get("PEN")!.flatMap((p) => p.compras).find((c) => c.compra.numero === "C-000202")!;
    expect(compra.partes.map((p) => p.pagado?.el ?? null)).toEqual(["2026-12-18", null]);
    const proveedor = despues.detalle.get("PEN")!.find((p) => p.proveedor.id === SUR.id)!;
    const h = html(createElement(DetalleProveedorModal, { proveedor, moneda: "PEN", hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} }, onCerrar: () => {} }));
    expect(h).toContain("Pagado el 18-dic-26");
    expect(h).toContain(">Desmarcar<");
    expect(h).toContain("C-000202 · OC 4601");
    expect(h).toContain("Registrada por Comprador Uno");
  });

  it("si en una moneda todo quedó pagado en la visita, el bloque sigue con su detalle y los KPIs en cero", () => {
    const usd = hoja.pagos.find((p) => p.compra.moneda === "USD")!;
    const v = vistaHojaPagos(hoja, new Map([[usd.id, { ...usd, pagado: { el: HOY, por_nombre: "X", registrado_at: `${HOY}T10:00:00Z` }, estado: "pagado" as const }]]), f);
    const b = v.bloques.find((x) => x.moneda === "USD")!;
    expect(b.kpis.total_comprometido.total).toBe(0);
    expect(v.detalle.get("USD")!.flatMap((p) => p.compras).map((c) => c.compra.numero)).toEqual(["C-000203"]);
  });

  it("el comprador no ve [Desmarcar]", () => {
    const h = hojaDe("comprador");
    const p = h.pagos.find((x) => x.id === credito.id) ?? h.pagos.find((x) => x.compra.numero === "C-000202")!;
    expect(p.compra.puede_desmarcar).toBe(false);
  });
});

describe("celular: una tarjeta por mes", () => {
  const hoja = hojaDe();
  const v = vistaHojaPagos(hoja, SIN, filtrosDeParametros(PARAMETROS_HOJA_PAGOS_VACIOS, false));

  it("primero «Vencido», luego los meses con algo; desglose por tipo y proveedores por monto", () => {
    const t = tarjetasMesPagos(v.bloques[0], v.meses);
    expect(t[0].clave).toBe("vencido");
    expect(t.map((x) => x.titulo).slice(0, 2)).toEqual(["Vencido", "dic-26"]);
    const dic = t[1];
    expect(dic.proveedores.map((p) => p.proveedor.nombre)).toEqual(["Taller Sur", "Proveedor Norte"]);
    expect(dic.porTipo.map((x) => x.tipo)).toEqual(["credito"]);
  });

  it("hasta 5 proveedores y «+N»", () => {
    const muchos = [...Array(7).keys()].map((i) => compra({ numero: `C-0004${i}`, numero_oc: `5${i}`, ...firme }, { proveedor: prov(10 + i, `Proveedor ${i}`), pagos: [parte("contado", "2027-01-10", 100 * (i + 1))] }));
    const h = armarHojaPagos(muchos, { hoy: HOY, igv_pct: 18, usuario: { rol: "planner" } });
    const vv = vistaHojaPagos(h, SIN, FILTROS_HOJA_PAGOS_DEFECTO);
    const ene = tarjetasMesPagos(vv.bloques[0], vv.meses).find((x) => x.clave === "2027-01")!;
    expect(ene.proveedores).toHaveLength(MAX_PROVEEDORES_TARJETA);
    expect(ene.mas).toBe(2);
    expect(ene.proveedores[0].proveedor.nombre).toBe("Proveedor 6");
    const html1 = html(createElement(TarjetasPorMes, { bloque: vv.bloques[0], meses: vv.meses, onAbrirProveedor: () => {} }));
    expect(html1).toContain("+2 proveedores más");
    expect(html1).toContain("min-h-11");
  });

  it("el panel pinta las tarjetas solo en el celular y el cuadro solo desde 768 px; los KPIs se apilan", () => {
    const c = fuente("src/app/(app)/compras/pagos/pagos-panel.tsx");
    expect(c).toMatch(/className="md:hidden" data-vista-celular/);
    expect(c).toMatch(/className="hidden space-y-4 md:block" data-vista-pc/);
    const t = fuente("src/app/(app)/compras/pagos/tarjetas-pagos.tsx");
    expect(t).not.toMatch(/\bmin-w-\[(?:[4-9]\d{2}|\d{4,})px\]/);
  });
});

describe("aviso de compras sin forma de pago", () => {
  it("cuenta las firmes (con su valor, costo sin IGV) y las sin OC emitida, con enlace al Registro", () => {
    const hoja = hojaDe();
    const r = resumenSinFormaPago(hoja.sin_forma_pago);
    expect(textoAvisoSinFormaPago(r)).toBe("2 compras no tienen forma de pago y no están en este cuadro: 1 con OC emitida (S/ 2,000.00, costo sin IGV) y 1 sin OC emitida.");
    expect(textoAvisoSinFormaPago({ total: 0, firmes: 0, sin_oc: 0, valor_firmes: [] })).toBeNull();
    const c = fuente("src/app/(app)/compras/pagos/pagos-panel.tsx");
    expect(c).toContain("HREF_REGISTRO_SIN_FORMA_PAGO");
    expect(fuente("src/lib/compras/pagos-vista.ts")).toContain('"/compras/registro?forma_pago=sin"');
  });
});

describe("Excel `PAGOS`", () => {
  const hoja = hojaDe();
  const p = PARAMETROS_HOJA_PAGOS_VACIOS;
  const v = vistaHojaPagos(hoja, SIN, filtrosDeParametros(p, false));
  const filas = hojaPagosExcel(v, textoFiltrosHojaPagos(p, false));

  it("primera fila con la fecha y los filtros, luego la cabecera con «Registrada por»", () => {
    expect(String(filas[0][0])).toBe("Pagos comprometidos al 18-dic-26 · Moneda: todas · Tipo: todos · Con compras sin OC emitida · Con intercompany · Ventana: 12 meses");
    expect(filas[1]).toEqual([...COLUMNAS_EXCEL_PAGOS]);
    expect(COLUMNAS_EXCEL_PAGOS).toContain("Registrada por");
    expect(filas.length - 2).toBe(v.partes.length);
    expect(nombreArchivoPagos(HOY)).toBe("pagos-comprometidos-2026-12-18.xlsx");
  });

  it("«OC —», firme o sin OC emitida, y los textos neutralizados con `celdaSegura`", () => {
    const col = (nombre: (typeof COLUMNAS_EXCEL_PAGOS)[number]) => COLUMNAS_EXCEL_PAGOS.indexOf(nombre);
    const c203 = filas.find((f) => f[col("Compra")] === "C-000203")!;
    expect(c203[col("OC")]).toBe("—");
    expect(c203[col("Moneda")]).toBe("USD");
    expect(filas.find((f) => f[col("Compra")] === "C-000201")![col("Firme o sin OC emitida")]).toBe("Sin OC emitida");
    const malo = filas.find((f) => f[col("Compra")] === "C-000204")!;
    expect(malo[col("Proveedor")]).toBe("'=HIPERVINCULO(\"x\")");
    expect(filas.find((f) => f[col("Compra")] === "C-000202")![col("Registrada por")]).toBe("Comprador Uno");
  });

  it("respeta los filtros: sin intercompany no sale C-000205", () => {
    const sinIc = { ...p, incluirIntercompany: false };
    const vv = vistaHojaPagos(hoja, SIN, filtrosDeParametros(sinIc, false));
    const xs = hojaPagosExcel(vv, textoFiltrosHojaPagos(sinIc, false));
    expect(xs.some((f) => f[1] === "C-000205")).toBe(false);
    expect(String(xs[0][0])).toContain("Sin intercompany");
  });
});

describe("menú y acceso", () => {
  it("«Pagos comprometidos» va después de «Registro de compras», amplia y para los cuatro roles", () => {
    const compras = NAV_SECTIONS.find((s) => s.title === "Compras")!;
    const i = compras.links.findIndex((l) => l.href === "/compras/registro");
    expect(compras.links[i + 1]).toMatchObject({ href: "/compras/pagos", label: "Pagos comprometidos", ancho: "amplio" });
    expect(compras.links[i + 1].pendiente).toBeUndefined();
    for (const rol of ["admin", "planner", "comprador", "gerente_compras"] as const) expect(puedeVerRuta(rol, "/compras/pagos")).toBe(true);
  });

  it("la página valida la sesión con `perfilActual` y pinta el panel en Suspense; la carga usa la pantalla común", () => {
    const page = fuente("src/app/(app)/compras/pagos/page.tsx");
    expect(page).toContain("await perfilActual()");
    expect(page).toContain("<Suspense");
    expect(fuente("src/app/(app)/compras/pagos/loading.tsx")).toContain("@/components/layout/carga-pantalla");
    expect(fuente("src/app/(app)/compras/pagos/pagos-panel.tsx")).toContain('"use client"');
  });
});

// ─── 08p E2: R-34 a R-36 ───

const TC = { valor: 3.5, version: 4 };
const NORTE_E2 = prov(11, "Proveedor Norte");
const SUR_E2 = prov(12, "Taller Sur");
// 12,000 en dólares y 9,440 en soles, sin pagar.
const usd = compra({ numero: "C-000301", numero_oc: "5001", moneda: "USD", ...firme }, { proveedor: NORTE_E2, pagos: [parte("credito", "2027-01-20", 12000)] });
const pen = compra({ numero: "C-000302", numero_oc: "5002", ...firme }, { proveedor: SUR_E2, pagos: [parte("contado", "2027-01-15", 9440)] });
const pagada = (el: string) => ({ pagado_el: el, pagado_por_nombre: "Planner Uno", pagado_registrado_at: `${el}T15:00:00Z` });
// Pagada el 5-dic (700) y por pagar 300; cancelada con una pagada; pagada entera; pagada hace 13 meses.
const mixta = compra({ numero: "C-000303", numero_oc: "5003", ...firme }, { proveedor: NORTE_E2, pagos: [parte("adelanto", "2026-12-01", 700, pagada("2026-12-05")), parte("contado", "2027-01-10", 300)] });
const cancelada = compra({ numero: "C-000304", numero_oc: "5004", estado: "cancelada", etapa: "desestimada", confirmada_at: "2026-10-01T10:00:00Z" }, { proveedor: SUR_E2, pagos: [parte("adelanto", "2026-11-01", 250, pagada("2026-11-03")), parte("credito", "2027-03-01", 999)] });
const entera = compra({ numero: "C-000305", numero_oc: "5005", ...firme }, { proveedor: prov(13, "Feria Sur"), pagos: [parte("contado", "2026-10-10", 400, pagada("2026-10-12"))] });
const vieja = compra({ numero: "C-000306", ...firme }, { proveedor: NORTE_E2, pagos: [parte("contado", "2025-11-10", 5000, pagada("2025-11-18"))] });
const armar = (cs: CompraParaHoja[], pagados = false): HojaPagosApi => ({ ...armarHojaPagos(cs, { hoy: HOY, igv_pct: 18, usuario: { rol: "planner" }, pagados_desde: pagados ? "2025-12-18" : null }), tc_usd: TC });
const defecto = filtrosDeParametros(filtros(""), false);

describe("R-34 · Todo en soles (referencial)", () => {
  const hoja = armar([usd, pen]);

  it("con TC 3.5 da un solo bloque de 12,000 × 3.5 + 9,440; sin pedirlo, las monedas siguen separadas", () => {
    const v = vistaHojaPagos(hoja, SIN, defecto, { enSoles: TC });
    expect(v.bloques.map((b) => [b.moneda, b.kpis.total_comprometido.total])).toEqual([["PEN", 12000 * 3.5 + 9440]]);
    expect(vistaHojaPagos(hoja, SIN, defecto).bloques.map((b) => [b.moneda, b.total.total.total])).toEqual([["PEN", 9440], ["USD", 12000]]);
    // La hoja leída no cambia.
    expect(hoja.pagos.map((p) => p.monto).sort()).toEqual([12000, 9440]);
  });

  it("dice el TC, su versión y que es referencial, y cada parte convertida muestra lo que se gira en dólares", () => {
    expect(textoTc(TC)).toBe("al TC teórico S/ 3.50 por US$ (versión 4), referencial");
    const v = vistaHojaPagos(hoja, SIN, defecto, { enSoles: TC });
    const pr = v.detalle.get("PEN")!.find((x) => x.proveedor.nombre === "Proveedor Norte")!;
    expect(montoOriginal(pr.compras[0].partes[0])).toEqual({ moneda: "USD", monto: 12000 });
    const h = html(createElement(DetalleProveedorModal, { proveedor: pr, moneda: "PEN", hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} }, onCerrar: () => {} }));
    expect(h).toContain("S/ 42,000.00");
    expect(h).toContain("US$ 12,000.00");
  });

  it("marcar pagado usa la parte original, nunca la convertida", () => {
    const id = hoja.pagos.find((p) => p.compra.moneda === "USD")!.id;
    expect(parteOriginal(hoja, SIN, id)).toMatchObject({ monto: 12000, compra: { moneda: "USD" } });
    const panel = fuente("src/app/(app)/compras/pagos/pagos-panel.tsx");
    expect(panel).toContain('{ tipo: "marcar", parte: original(parte)');
    expect(panel).toContain('{ tipo: "desmarcar", parte: original(parte)');
    // Marcada en la visita, deja de sumar también en soles.
    const marcada = new Map([[id, { ...hoja.pagos.find((p) => p.id === id)!, pagado: { el: HOY, por_nombre: "Planner Uno", registrado_at: `${HOY}T12:00:00Z` } } as PagoApi]]);
    expect(vistaHojaPagos(hoja, marcada, defecto, { enSoles: TC }).bloques[0].kpis.total_comprometido.total).toBe(9440);
  });

  it("vive en la URL (`moneda=soles`), se quita con «Quitar filtros» y sin TC la opción no está", () => {
    const p = filtros("moneda=soles");
    expect(p).toMatchObject({ enSoles: true, moneda: null });
    expect(consultaHojaPagos(p)).toBe("moneda=soles");
    expect(hayFiltrosHojaPagos(p)).toBe(true);
    expect(quitarFiltrosHojaPagos(p).enSoles).toBe(false);
    const panel = fuente("src/app/(app)/compras/pagos/pagos-panel.tsx");
    expect(panel).toMatch(/\(tc !== null \|\| p\.enSoles\) && <option value=\{MONEDA_EN_SOLES\}>/);
    expect(panel).toContain("leidos.enSoles && hoja !== null && tc === null ? { ...leidos, enSoles: false }");
  });
});

describe("R-35 · Mostrar pagados", () => {
  const compras = [mixta, cancelada, entera, vieja];
  const hoja = armar(compras, true);
  const v = vistaHojaPagos(hoja, SIN, defecto, { pagados: true });
  const b = v.bloques[0];

  it("lo pagado va a su columna y no a los KPIs, al total ni a lo de hace 13 meses", () => {
    expect(b.total.pagado).toMatchObject({ total: 700 + 250 + 400, partes: 3, partes_sin_oc: 0 });
    expect(b.kpis.total_comprometido).toMatchObject({ total: 300, partes: 1 });
    expect(b.total.total.total).toBe(300);
    expect(b.filas.map((f) => [f.tipo, f.pagado?.total ?? 0])).toEqual([["adelanto", 950], ["contado", 400], ["credito", 0]]);
    const h = html(createElement(CuadroPorMes, { bloque: b, meses: v.meses, conPagados: true }));
    expect(h.indexOf("Pagado (últimos 12 meses)")).toBeGreaterThan(0);
    expect(h.indexOf("Pagado (últimos 12 meses)")).toBeLessThan(h.indexOf("Vencido"));
    // Sin el interruptor, ni la columna ni las partes pagadas.
    const sin = vistaHojaPagos(armar(compras), SIN, defecto);
    expect(sin.bloques[0].total.pagado).toBeUndefined();
    expect(html(createElement(CuadroPorMes, { bloque: sin.bloques[0], meses: sin.meses }))).not.toContain("Pagado (últimos");
  });

  it("el detalle trae la fecha, quién la marcó y «Compra cancelada» (también apagando «sin OC emitida»)", () => {
    const sur = v.detalle.get("PEN")!.find((p) => p.proveedor.nombre === "Taller Sur")!;
    const h = html(createElement(DetalleProveedorModal, { proveedor: sur, moneda: "PEN", hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} }, onCerrar: () => {} }));
    expect(h).toContain("C-000304 · OC 5004 · Compra cancelada");
    expect(h).toContain("Pagado el 03-nov-26");
    expect(h).toContain("Marcó Planner Uno");
    expect(h).not.toContain("Sin OC emitida");
    expect(h).not.toContain("999");
    const firmes = vistaHojaPagos(hoja, SIN, { ...defecto, incluir_sin_oc: false }, { pagados: true });
    expect(firmes.bloques[0].total.pagado?.total).toBe(1350);
  });

  it("desmarcar una parte de una compra cancelada no la vuelve a sumar: ya no se debe", () => {
    const p = hoja.pagos.find((x) => x.compra.cancelada)!;
    const marcada = new Map([[p.id, { ...p, pagado: null, estado: "vencido" } as PagoApi]]);
    const vv = vistaHojaPagos(hoja, marcada, defecto, { pagados: true });
    expect(vv.bloques[0].kpis.total_comprometido.total).toBe(300);
    expect(vv.bloques[0].total.pagado?.total).toBe(1100);
  });

  it("en el celular, «Pagado» es la última tarjeta, con los proveedores que ya no deben nada", () => {
    const ts = tarjetasMesPagos(b, v.meses, v.detalle.get("PEN"));
    expect(ts.map((t) => t.clave)).toEqual(["2027-01", "pagado"]);
    expect(ts[1].proveedores.map((p) => p.proveedor.nombre)).toEqual(["Proveedor Norte", "Feria Sur", "Taller Sur"]);
    expect(filtros("pagados=1").pagados).toBe(true);
    expect(consultaHojaPagos(filtros("pagados=1"))).toBe("pagados=1");
  });
});

describe("R-36 · Excel completo", () => {
  const sinRef = { lineas: [{ activo: true, unidades: 100, unidades_canceladas: 0, costo_unitario: 20 }] };
  const faltantes = [
    compra({ numero: "C-000401", referencia: "PO-1", etapa: "negociacion" }, { ...sinRef, proveedor: NORTE_E2 }),
    compra({ numero: "C-000402", referencia: "PO-2", moneda: "USD", numero_oc: "6002", ...firme }, { ...sinRef, proveedor: MALO, mia: true }),
    compra({ numero: "C-000403", referencia: null, ...firme }, { ...sinRef, proveedor: SUR_E2 }),
    compra({ numero: "C-000404", referencia: "PO-9", ...firme }, { ...sinRef, proveedor: SUR_E2 }),
    compra({ numero: "C-000405", referencia: "po-9 ", ...firme }, { ...sinRef, proveedor: SUR_E2 }),
  ];
  const hoja = armar([usd, pen, mixta, ...faltantes], true);
  const libro = (q = "", op: { enSoles?: boolean; pagados?: boolean; mias?: boolean } = {}) => {
    const p = filtros(q);
    const mias = op.mias === true;
    const f = filtrosDeParametros(p, mias);
    const vista = vistaHojaPagos(hoja, SIN, f, { enSoles: op.enSoles ? TC : null, pagados: op.pagados });
    return libroPagosExcel({ hoja, vista, textoFiltros: textoFiltrosHojaPagos(p, mias, op.enSoles ? TC : null), mias, moneda: f.moneda, enSoles: op.enSoles === true });
  };

  it("trae las tres hojas, con los filtros en la primera fila de cada una", () => {
    const l = libro("moneda=PEN");
    expect(Object.keys(l)).toEqual(["PAGOS", "POR_MES", "SIN_FORMA_DE_PAGO"]);
    for (const h of Object.values(l)) expect(String(h[0][0])).toContain("Moneda: PEN");
  });

  it("POR_MES: una fila por proveedor y el total de cada moneda, sin mezclarlas", () => {
    const h = libro().POR_MES;
    const col = (c: string) => h[1].indexOf(c);
    expect(h.slice(2).map((f) => [f[0], f[1], f[col("2027-01")], f[col("Total comprometido")]])).toEqual([
      ["PEN", "Taller Sur", 9440, 9440],
      ["PEN", "Proveedor Norte", 300, 300],
      ["PEN", "TOTAL PEN", 9740, 9740],
      ["USD", "Proveedor Norte", 12000, 12000],
      ["USD", "TOTAL USD", 12000, 12000],
    ]);
  });

  it("PAGOS suma «Pagado el» solo con «Mostrar pagados» y el equivalente solo en soles, sin perder el monto original", () => {
    expect(libro().PAGOS[1]).toEqual([...COLUMNAS_EXCEL_PAGOS]);
    const h = libro("pagados=1&moneda=soles", { enSoles: true, pagados: true }).PAGOS;
    const col = (c: string) => h[1].indexOf(c);
    expect(String(h[0][0])).toContain("al TC teórico S/ 3.50 por US$ (versión 4), referencial");
    const fila = (n: string, tipo: string) => h.find((f) => f[col("Compra")] === n && f[col("Tipo")] === tipo)!;
    expect([col("Monto"), col("Moneda"), col(COLUMNA_EXCEL_EN_SOLES)].map((i) => fila("C-000301", "Crédito")[i])).toEqual([12000, "USD", 42000]);
    expect(fila("C-000303", "Adelanto")[col("Pagado el")]).toBe("2026-12-05");
    expect(fila("C-000303", "Adelanto")[col("Marcado por")]).toBe("Planner Uno");
    expect(fila("C-000303", "Contado")[col("Pagado el")]).toBe("");
  });

  it("SIN_FORMA_DE_PAGO: las columnas de la hoja PAGOS del importador delante, primero las de OC emitida, y qué hacer con cada una", () => {
    const h = libro().SIN_FORMA_DE_PAGO;
    expect(h[1]).toEqual([...COLUMNAS_EXCEL_SIN_FORMA]);
    expect(COLUMNAS_EXCEL_SIN_FORMA.slice(0, 2)).toEqual(["PROVEEDOR", "REFERENCIA"]);
    const porCompra = new Map(h.slice(2).map((f) => [f[2], f]));
    expect(h.slice(2).at(-1)?.[2]).toBe("C-000401");
    expect(porCompra.get("C-000402")).toEqual([`'${MALO.nombre}`, "PO-2", "C-000402", "6002", "Sí", "USD", 2000, "Copia PROVEEDOR y REFERENCIA en la hoja PAGOS de la plantilla."]);
    expect(porCompra.get("C-000401")?.[7]).toContain("CON_IGV = NO");
    expect(porCompra.get("C-000403")?.[7]).toContain("no tiene referencia");
    for (const n of ["C-000404", "C-000405"]) expect(porCompra.get(n)?.[7]).toContain("la misma referencia");
    // Los mismos filtros del aviso de la pantalla.
    expect(libro("moneda=USD").SIN_FORMA_DE_PAGO.slice(2).map((f) => f[2])).toEqual(["C-000402"]);
    expect(libro("", { mias: true }).SIN_FORMA_DE_PAGO.slice(2).map((f) => f[2])).toEqual(["C-000402"]);
  });
});
