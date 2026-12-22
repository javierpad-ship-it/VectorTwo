import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/compras/pagos",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

import { EditorPagos } from "@/components/compras/editor-pagos";
import { TarjetaFormaPago } from "@/components/compras/tarjeta-forma-pago";
import {
  borradorInicial,
  calcularPie,
  cambiarFila,
  cambiarModo,
  elegirModalidad,
  leerMontoPago,
  MENSAJE_SIN_PAGOS,
  montoDeFila,
  partesPieCompacto,
  textoPie,
  textoPieCompacto,
  validarPagos,
  type BorradorPagos,
  type ValorCompra,
} from "@/components/compras/vista-pagos";
import { leerNumero, validarNuevaCompra } from "@/components/compras/vista-captura";
import { crearCompraCuerpoSchema, crearCompraSchema, montoPagoSchema, partesSchema } from "@/lib/compras/esquemas";
import { armarHojaPagos, agregarHojaPagos, compararMonedas, resumenSinFormaPago, type CompraParaHoja } from "@/lib/compras/pagos-hoja";
import type { ParteGuardada } from "@/lib/compras/pagos";
import { filtrosDeParametros, hojaConMarcadas, PARAMETROS_HOJA_PAGOS_VACIOS, parteActualizada, vistaHojaPagos } from "@/lib/compras/pagos-vista";
import { celdaSegura } from "@/lib/mesa/excel";
import { CuadroPorMes, DetallePorProveedor } from "@/app/(app)/compras/pagos/cuadro-pagos";
import { DetalleProveedorModal } from "@/app/(app)/compras/pagos/tarjetas-pagos";
import { DataTable } from "@/components/ui/data-table";
import type { CompraApi, FormaPagoApi, HojaPagosApi, PagoApi } from "@/lib/compras/tipos-api";
import { compraApiC12 } from "./compras.fixture";

/**
 * Ficha 08p E1: correcciones de QA (1 a 5 y 7 a 10) y de seguridad (1) sobre la forma de pago y la hoja «Pagos comprometidos». Funciones
 * puras y render estático. Hoy 2026-12-18. Datos inventados.
 */

const HOY = "2026-12-18";
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const fuente = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
const VALOR: ValorCompra = { costo: 8000, igvPct: 18, lineasActivas: 2, lineasSinCosto: 0 };
const editor = (b: BorradorPagos) =>
  html(createElement(EditorPagos, { base: "nc", borrador: b, onCambiar: () => {}, moneda: "PEN", valor: VALOR, hoy: HOY, errores: null, confirmar: async () => true }));
const contado = (monto: string): BorradorPagos => {
  const b = elegirModalidad(borradorInicial("PEN"), "contado");
  return cambiarFila(b, b.filas[0].clave, { fecha: "2027-01-15", monto });
};

// ─── QA 1: la coma es separador de miles en los montos del editor ───

describe("QA 1 · montos del editor de pagos con coma de miles", () => {
  it("«9,440», «9,440.00», «9440», «1,234,567.89» y « 9 440 » valen lo que dicen", () => {
    expect(leerMontoPago("9,440")).toEqual({ valor: 9440 });
    expect(leerMontoPago("9,440.00")).toEqual({ valor: 9440 });
    expect(leerMontoPago("9440")).toEqual({ valor: 9440 });
    expect(leerMontoPago("9440.5")).toEqual({ valor: 9440.5 });
    expect(leerMontoPago("1,234,567.89")).toEqual({ valor: 1234567.89 });
    expect(leerMontoPago(" 9 440 ")).toEqual({ valor: 9440 });
    expect(leerMontoPago("")).toEqual({ valor: null });
    expect(leerMontoPago("   ")).toEqual({ valor: null });
  });

  it("lo ambiguo o mal formado se rechaza con un mensaje y nunca se reinterpreta", () => {
    for (const t of ["9,44", "94,40", "9,4400", "1,2,3", ",440", "9,440,", "9.440,00", "9,440.00.1", "abc", "9440S/"]) {
      const r = leerMontoPago(t);
      expect("error" in r, t).toBe(true);
    }
    const r = leerMontoPago("9,44");
    expect("error" in r && r.error).toContain("usa punto para los decimales y coma solo para los miles");
  });

  it("`montoDeFila` y el cuerpo que va a la API: «9,440» → 9440 (no 9.44)", () => {
    expect(montoDeFila({ modo: "monto", monto: "9,440", pct: "" }, 9440)).toBe(9440);
    expect(montoDeFila({ modo: "monto", monto: "9,44", pct: "" }, 9440)).toBeNull();
    const v = validarPagos(contado("9,440"), 9440, HOY);
    expect(v.primerError).toBeNull();
    expect(v.cuerpo?.pagos[0].monto).toBe(9440);
    expect(calcularPie(contado("9,440.00"), VALOR)).toMatchObject({ total: 9440, cuadra: true });
  });

  it("«9,44» bloquea el guardado con el mensaje en la fila (no se guarda como 9.44)", () => {
    const b = contado("9,44");
    const v = validarPagos(b, 9440, HOY);
    expect(v.cuerpo).toBeNull();
    expect(v.errores.filas[b.filas[0].clave]?.monto).toContain("no es un monto claro");
    expect(v.primerError).toContain("no es un monto claro");
  });

  it("el % no lleva miles: ahí la coma sigue siendo decimal; pasar de monto a % entiende la coma de miles", () => {
    let b = elegirModalidad(borradorInicial("PEN"), "contado");
    const k = b.filas[0].clave;
    b = cambiarFila(b, k, { fecha: "2027-01-15", monto: "4,720" });
    b = cambiarModo(b, k, "pct", 9440);
    expect(b.filas[0].pct).toBe("50");
    expect(montoDeFila({ modo: "pct", monto: "", pct: "12,5" }, 1000)).toBe(125);
  });

  it("`leerNumero` de la captura de líneas NO cambia: ahí la coma sigue siendo decimal (costos de línea)", () => {
    expect(leerNumero("9,44")).toBe(9.44);
    expect(leerNumero("12,5")).toBe(12.5);
    expect(leerNumero("1 000")).toBe(1000);
    expect(leerNumero("")).toBeNull();
    // `vista-pagos.ts` ya no la usa para los montos.
    expect(fuente("src/components/compras/vista-pagos.ts")).not.toMatch(/leerNumero\(f\.monto\)/);
  });
});

// ─── QA 2 y QA 3: el pie del editor ───

describe("QA 2 · el pie queda fijo abajo también en el celular, compacto", () => {
  it("`sticky bottom-0` sin prefijo `sm:` y una línea compacta que abre el detalle (objetivo de 44 px)", () => {
    let b = elegirModalidad(borradorInicial("PEN"), "contado");
    b = cambiarFila(b, b.filas[0].clave, { fecha: "2027-01-15", monto: "9,440" });
    const h = editor(b);
    expect(h).toMatch(/data-pie-pagos="" class="sticky bottom-0 /);
    expect(h).not.toMatch(/data-pie-pagos="" class="[^"]*sm:sticky/);
    expect(h).toMatch(/<button type="button" data-pie-compacto="" aria-expanded="false" aria-controls="[^"]+" class="[^"]*min-h-11[^"]*sm:hidden/);
    // Una sola línea (`whitespace-nowrap`): los pagos se acortan si no caben; la diferencia nunca (`shrink-0`).
    expect(h).toMatch(/class="num flex min-w-0 flex-1 items-baseline gap-1.5 whitespace-nowrap text-xs font-medium"><span class="min-w-0 truncate">Pagos S\/ 9,440.00 de 9,440.00<\/span><span class="shrink-0"><span aria-hidden="true">· <\/span>Dif 0.00<\/span>/);
    // El detalle se oculta solo en el celular (desde 640 px se ve siempre).
    expect(h).toMatch(/class="space-y-1 max-sm:hidden"/);
    // Sin anchos fijos que obliguen a desplazar en horizontal.
    expect(fuente("src/components/compras/editor-pagos.tsx")).not.toMatch(/\bw-\[\d{3,}px\]/);
  });

  it("textos del pie compacto", () => {
    const pie = calcularPie(contado("5000"), VALOR);
    expect(textoPieCompacto(pie, "PEN")).toBe("Pagos S/ 5,000.00 de 9,440.00 · Dif -4,440.00");
    expect(partesPieCompacto(pie, "PEN")).toEqual({ pagos: "Pagos S/ 5,000.00 de 9,440.00", dif: "Dif -4,440.00" });
    expect(textoPieCompacto(calcularPie(contado("5000"), { ...VALOR, lineasSinCosto: 1 }), "USD")).toBe("Pagos US$ 5,000.00 · valor sin calcular");
    expect(partesPieCompacto(calcularPie(borradorInicial("PEN"), VALOR), "PEN")).toEqual({ pagos: MENSAJE_SIN_PAGOS, dif: null });
  });
});

describe("QA 3 · con cero partes el pie pide la forma de pago, sin aviso de cuadre", () => {
  it("«Indica la forma de pago.» en el pie (completo y compacto), sin «no cuadran» ni diferencia", () => {
    const b = borradorInicial("PEN");
    const pie = calcularPie(b, VALOR);
    expect(pie).toMatchObject({ sinPartes: true, cuadra: null, diferencia: null, total: 0 });
    expect(textoPie(pie, "PEN")).toBe(MENSAJE_SIN_PAGOS);
    expect(textoPieCompacto(pie, "PEN")).toBe(MENSAJE_SIN_PAGOS);
    const h = editor(b);
    expect(h).toContain(MENSAJE_SIN_PAGOS);
    expect(h).not.toContain("no cuadran");
    expect(h).not.toContain("Diferencia:");
    expect(h).not.toContain("bg-aviso-suave");
  });
});

// ─── QA 7: la columna «Acciones» de la tarjeta ───

const pago = (o: Partial<PagoApi> & Pick<PagoApi, "id" | "tipo" | "fecha" | "monto">): PagoApi => ({
  parte: 1,
  partes_del_tipo: 1,
  nota: null,
  pagado: null,
  estado: o.fecha < HOY ? "vencido" : "por_pagar",
  ...o,
});
const forma: FormaPagoApi = {
  modalidad: "credito",
  partes: { adelanto: 0, contado: 0, credito: 2 },
  con_igv: true,
  igv_pct: 18,
  total_pagos: 9440,
  costo_vigente: 8000,
  valor_para_pagar: 9440,
  valor_completo: true,
  lineas_sin_costo: 0,
  cuadre: "cuadra",
  diferencia: 0,
  diferencia_pct: 0,
  avisos: [],
};
const PAGADA = { el: "2026-12-15", por_nombre: "Comprador Uno", registrado_at: "2026-12-15T10:00:00Z" };
const tarjeta = (pagos: PagoApi[], puede: Partial<CompraApi["puede"]>) => {
  const c = compraApiC12();
  const compra: CompraApi = { ...c, forma_pago: forma, pagos, pagos_revision: 1, puede: { ...c.puede, editar_pagos: false, marcar_pagado: false, desmarcar_pagado: false, ...puede } };
  return html(createElement(TarjetaFormaPago, { compra, acciones: { onMarcar: () => {}, onDesmarcar: () => {} } }));
};

describe("QA 7 · la columna «Acciones» sale solo si alguna parte tiene una acción", () => {
  const todasPagadas = [
    pago({ id: "a", tipo: "credito", fecha: "2026-12-01", monto: 4720, parte: 1, partes_del_tipo: 2, pagado: PAGADA, estado: "pagado" }),
    pago({ id: "b", tipo: "credito", fecha: "2026-12-10", monto: 4720, parte: 2, partes_del_tipo: 2, pagado: PAGADA, estado: "pagado" }),
  ];

  it("comprador con todo pagado (puede marcar, no desmarcar): sin columna ni botones", () => {
    const h = tarjeta(todasPagadas, { marcar_pagado: true });
    expect(h).not.toContain(">Acciones<");
    expect(h).not.toContain("Marcar pagado");
    expect(h).not.toContain(">Desmarcar<");
  });

  it("sin permisos: sin columna", () => {
    expect(tarjeta([pago({ id: "c", tipo: "credito", fecha: "2027-01-10", monto: 9440 })], {})).not.toContain(">Acciones<");
  });

  it("con una parte por marcar, o una pagada que se puede desmarcar: la columna aparece", () => {
    expect(tarjeta([pago({ id: "c", tipo: "credito", fecha: "2027-01-10", monto: 9440 })], { marcar_pagado: true })).toContain(">Acciones<");
    expect(tarjeta(todasPagadas, { desmarcar_pagado: true })).toContain(">Acciones<");
  });
});

// ─── QA 8, 9 y 10: la hoja ───

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const parte = (tipo: string, fecha: string, monto: number): ParteGuardada => ({
  id: uid(),
  tipo,
  fecha,
  monto,
  nota: null,
  pagado_el: null,
  pagado_por_nombre: null,
  pagado_registrado_at: null,
  created_at: "2026-12-01T10:00:00.000Z",
});
const NORTE = { id: "50000000-0000-4000-8000-000000000001", nombre: "Proveedor Norte", es_intercompany: false };
const firme = { estado: "confirmada", etapa: "oc_emitida", confirmada_at: "2026-11-01T10:00:00Z" };
const compra = (numero: string, moneda: "PEN" | "USD", pagos: ParteGuardada[], o: { valor_lineas?: number } = {}): CompraParaHoja => ({
  compra: { id: uid(), numero, numero_oc: "4601", origen: "comprador", moneda, pagos_con_igv: false, usuario_nombre: "Comprador Uno", ...firme },
  proveedor: NORTE,
  lineas: [{ activo: true, unidades: 1, unidades_canceladas: 0, costo_unitario: o.valor_lineas ?? 1000 }],
  pagos,
  mia: false,
});
// USD con mucho más monto que PEN: aun así PEN va primero. La parte de PEN está vencida (aviso `pago_en_pasado`).
const hoja: HojaPagosApi = armarHojaPagos(
  [compra("C-000301", "PEN", [parte("contado", "2026-12-01", 1000)]), compra("C-000302", "USD", [parte("credito", "2027-01-10", 50000)], { valor_lineas: 50000 })],
  { hoy: HOY, igv_pct: 18, usuario: { rol: "planner" } },
);
const F = filtrosDeParametros(PARAMETROS_HOJA_PAGOS_VACIOS, false);

describe("QA 8 · una parte recién marcada como pagada ya no muestra avisos de parte sin pagar", () => {
  const vencida = hoja.pagos.find((p) => p.compra.numero === "C-000301")!;
  const marcada: PagoApi = { ...vencida, pagado: { el: HOY, por_nombre: "Planner Uno", registrado_at: `${HOY}T10:00:00Z` }, estado: "pagado" };

  it("sin pagar trae `pago_en_pasado`; marcada, ningún aviso; desmarcada, vuelve con los de la lectura", () => {
    expect(vencida.avisos).toContain("pago_en_pasado");
    expect(parteActualizada(vencida, marcada).avisos).toEqual([]);
    expect(hojaConMarcadas(hoja, new Map([[vencida.id, marcada]])).pagos.find((p) => p.id === vencida.id)?.avisos).toEqual([]);
    const desmarcada: PagoApi = { ...marcada, pagado: null, estado: "vencido" };
    expect(parteActualizada(vencida, desmarcada).avisos).toEqual(vencida.avisos);
  });

  it("el detalle (PC y celular) no pinta «Fecha ya pasada» en la parte marcada", () => {
    const v = vistaHojaPagos(hoja, new Map([[vencida.id, marcada]]), F);
    const proveedores = v.detalle.get("PEN")!;
    const modal = html(createElement(DetalleProveedorModal, { proveedor: proveedores[0], moneda: "PEN", hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} }, onCerrar: () => {} }));
    expect(modal).toContain("Pagado el");
    expect(modal).not.toContain("Fecha ya pasada");
    const antes = vistaHojaPagos(hoja, new Map(), F);
    const modalAntes = html(createElement(DetalleProveedorModal, { proveedor: antes.detalle.get("PEN")![0], moneda: "PEN", hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} }, onCerrar: () => {} }));
    expect(modalAntes).toContain("Fecha ya pasada");
  });
});

describe("QA 9 · los bloques de moneda van en orden fijo: PEN, USD y luego las demás alfabéticamente", () => {
  it("PEN primero aunque USD tenga más monto, también con marcas de la visita", () => {
    expect(agregarHojaPagos(hoja).bloques.map((b) => b.moneda)).toEqual(["PEN", "USD"]);
    const pen = hoja.pagos.find((p) => p.compra.moneda === "PEN")!;
    const v = vistaHojaPagos(hoja, new Map([[pen.id, { ...pen, pagado: { el: HOY, por_nombre: "X", registrado_at: `${HOY}T10:00:00Z` }, estado: "pagado" as const }]]), F);
    expect(v.bloques.map((b) => b.moneda)).toEqual(["PEN", "USD"]);
  });

  it("`compararMonedas`: PEN, USD y luego alfabético", () => {
    expect(["EUR", "USD", "CLP", "PEN"].sort(compararMonedas)).toEqual(["PEN", "USD", "CLP", "EUR"]);
  });

  it("el valor del aviso «sin forma de pago» también va PEN y luego USD", () => {
    const r = resumenSinFormaPago([
      { firme: true, moneda: "USD", valor_para_pagar: 90000, mia: false },
      { firme: true, moneda: "PEN", valor_para_pagar: 100, mia: false },
    ]);
    expect(r.valor_firmes.map((x) => x.moneda)).toEqual(["PEN", "USD"]);
  });

  it("la ficha lo dice en §4.5", () => {
    expect(fuente("docs/modulos/08p-forma-de-pago.md")).toContain("en orden fijo (PEN, luego USD y luego las demás alfabéticamente; nunca por monto)");
  });
});

describe("QA 10 · «Total» fija a la derecha con sombra en el borde", () => {
  const v = vistaHojaPagos(hoja, new Map(), F);
  const STICKY = /sticky right-0 z-(?:10|30) shadow-\[inset_1px_0_0_var\(--color-borde\)[^\]]*-6px_0_6px_-4px_var\(--sombra-columna-fija\)\]/;

  it("en el cuadro: encabezado, celdas y pie de «Total» llevan `sticky right-0` con la sombra", () => {
    const h = html(createElement(CuadroPorMes, { bloque: v.bloques[0], meses: v.meses }));
    // Encabezado, una celda por tipo (3) y el pie.
    expect(h.match(new RegExp(STICKY.source, "g"))?.length).toBe(1 + 3 + 1);
  });

  it("en el detalle: «Total» fija y, en las partes, con [Marcar pagado] dentro (sin columna «Acciones» que quedaría debajo)", () => {
    const proveedores = v.detalle.get("PEN")!;
    const pen = v.bloques[0];
    const h = html(createElement(DetallePorProveedor, { bloque: pen, proveedores, meses: v.meses, hoy: HOY, acciones: { onMarcar: () => {}, onDesmarcar: () => {} } }));
    expect(h).toMatch(STICKY);
    expect(h).not.toContain(">Acciones<");
    expect(fuente("src/app/(app)/compras/pagos/cuadro-pagos.tsx")).toMatch(/<MontoParte p=\{f\.p\}[^>]*clave="total" \/>\}?\s*<AccionesParte p=\{f\.p\} acciones=\{acciones\} \/>/);
  });

  it("el kit: `fijaDerecha` en `DataTable` con fondo opaco; sin la prop, el marcado no cambia", () => {
    const filas = [{ id: "1", a: "x", b: 1 }];
    const con = html(createElement(DataTable<(typeof filas)[number]>, { columnas: [{ clave: "a", titulo: "A", render: (f) => f.a }, { clave: "b", titulo: "Total", fijaDerecha: true, render: (f) => f.b }], filas, claveFila: (f) => f.id }));
    expect(con).toMatch(/<td class="px-3 py-2 align-middle sticky right-0 z-10 [^"]*bg-superficie/);
    expect(con).toMatch(/<th scope="col" class="px-3 py-2 font-medium sticky right-0 z-10 [^"]*bg-neutro-suave/);
    const sin = html(createElement(DataTable<(typeof filas)[number]>, { columnas: [{ clave: "a", titulo: "A", render: (f) => f.a }, { clave: "b", titulo: "Total", render: (f) => f.b }], filas, claveFila: (f) => f.id }));
    expect(sin).not.toContain("sticky");
    expect(fuente("src/app/globals.css")).toMatch(/--sombra-columna-fija: #[0-9a-f]{8};/);
  });
});

// ─── QA 4 y QA 5: esquemas ───

describe("QA 4 · `montoPagoSchema` redondea a 2 decimales lo que acepta", () => {
  it("0.1 + 0.2 → 0.3; 12.3400000001 → 12.34; 9440 queda igual", () => {
    expect(montoPagoSchema.parse(0.1 + 0.2)).toBe(0.3);
    expect(montoPagoSchema.parse(12.3400000001)).toBe(12.34);
    expect(montoPagoSchema.parse(9440)).toBe(9440);
    const r = partesSchema.parse([{ tipo: "contado", fecha: "2027-01-10", monto: 1.0000000001 }]);
    expect(r[0].monto).toBe(1);
  });

  it("10.005 sigue rechazado; un monto que redondeado queda en 0 se rechaza con el mensaje de zod", () => {
    const r1 = montoPagoSchema.safeParse(10.005);
    expect(r1.success).toBe(false);
    if (!r1.success) expect(r1.error.issues[0].message).toBe("El monto admite hasta dos decimales.");
    const r2 = montoPagoSchema.safeParse(0.000000001);
    expect(r2.success).toBe(false);
    if (!r2.success) expect(r2.error.issues[0].message).toBe("El monto debe ser mayor que 0.");
  });
});

describe("QA 5 · `POST /api/compras` sin forma de pago responde «Indica la forma de pago.»", () => {
  const base = { proveedor_id: "00000000-0000-4000-8000-000000000001", fecha_compra: "2026-12-10", lineas: [] };

  it("sin `pagos` ni `pagos_con_igv`, sin `pagos`, o con `pagos: []`: un solo error, sin ruta", () => {
    for (const cuerpo of [base, { ...base, pagos_con_igv: true }, { ...base, pagos_con_igv: false, pagos: [] }, { ...base, pagos: null }]) {
      const r = crearCompraCuerpoSchema.safeParse(cuerpo);
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues[0].message).toBe("Indica la forma de pago.");
        expect(r.error.issues[0].path).toEqual([]);
      }
    }
  });

  it("con `pagos` y sin la casilla falla por la casilla; lo que no es un objeto falla con el mensaje de zod", () => {
    const r = crearCompraCuerpoSchema.safeParse({ ...base, pagos: [{ tipo: "contado", fecha: "2027-01-10", monto: 10 }] });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("pagos_con_igv");
    expect(crearCompraCuerpoSchema.safeParse("x").success).toBe(false);
    expect(crearCompraCuerpoSchema.safeParse([]).success).toBe(false);
  });

  it("la ruta lee el cuerpo con `crearCompraCuerpoSchema`; la pantalla sigue con `crearCompraSchema`", () => {
    expect(fuente("src/app/api/compras/route.ts")).toContain("leerCuerpo(request, crearCompraCuerpoSchema)");
    expect(typeof validarNuevaCompra).toBe("function");
    expect(crearCompraSchema).toBeDefined();
  });
});

// ─── Seguridad 1: `celdaSegura` y el salto de línea ───

describe("seguridad 1 · `celdaSegura` neutraliza también un texto que empieza por salto de línea", () => {
  it("«\\n=…» lleva el apóstrofo; el texto no se recorta; lo demás no cambia", () => {
    expect(celdaSegura("\n=HYPERLINK(\"x\")")).toBe("'\n=HYPERLINK(\"x\")");
    expect(celdaSegura("\nProveedor Norte")).toBe("'\nProveedor Norte");
    expect(celdaSegura("Proveedor\nNorte")).toBe("Proveedor\nNorte");
    for (const t of ["=1", "+1", "-1", "@A1", "\tx", "\rx"]) expect(celdaSegura(t)).toBe(`'${t}`);
    expect(celdaSegura(12)).toBe(12);
  });
});
