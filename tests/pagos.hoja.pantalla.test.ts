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
  type PartesMarcadas,
} from "@/lib/compras/pagos-vista";
import { COLUMNAS_EXCEL_PAGOS, hojaPagosExcel, nombreArchivoPagos } from "@/lib/compras/pagos-excel";
import { NAV_SECTIONS, puedeVerRuta } from "@/lib/nav";
import type { HojaPagosApi, PagoApi } from "@/lib/compras/tipos-api";
import { CuadroPorMes, DetallePorProveedor, filasDetalle } from "@/app/(app)/compras/pagos/cuadro-pagos";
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
    expect(p).toEqual({ q: "norte", moneda: "USD", tipos: ["adelanto", "credito"], incluirSinOc: false, mio: true, incluirIntercompany: false, ventana: 6 });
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
