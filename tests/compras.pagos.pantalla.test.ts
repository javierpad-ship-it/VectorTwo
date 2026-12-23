import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/compras/registro",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

import { EditorPagos } from "@/components/compras/editor-pagos";
import { TarjetaFormaPago } from "@/components/compras/tarjeta-forma-pago";
import { ListaCompras } from "@/components/compras/lista-compras";
import { DialogoCancelar } from "@/components/compras/dialogo-cancelar";
import { AvisoSinFormaPago, ResumenPagosEmitir } from "@/components/compras/dialogo-confirmar-compra";
import { hrefCompletarFormaPago, SinFormaPagoImportacion, tituloSinFormaPagoImportacion } from "@/components/compras/sin-forma-pago-importacion";
import {
  avisoAdelantoTarde,
  avisoPaisIgv,
  avisosFila,
  borradorInicial,
  calcularPie,
  chipsFormaPago,
  completarConSaldo,
  elegirModalidad,
  fijarCantidad,
  filaVacia,
  cambiarFila,
  MENSAJE_SIN_PAGOS,
  muestraChipSinFormaPago,
  pagosMarcados,
  propuestaConIgv,
  textoModalidad,
  textoModalidadCorta,
  textoPagosAlCancelar,
  textoPie,
  validarPagos,
  type BorradorPagos,
  type ValorCompra,
} from "@/components/compras/vista-pagos";
import { aplicadosMasFiltros, consultaCompras, filtrosCompras, hayFiltrosCompras, leerParametrosCompras, PARAMETROS_COMPRAS_VACIOS, quitarFiltrosCompras } from "@/components/compras/vista-compras";
import { etiquetasRegistro } from "@/components/compras/barra-filtros-compras";
import { urlCompras } from "@/lib/compras/use-compras";
import type { ModalidadPago, TipoPago } from "@/lib/compras/tipos";
import type { CompraApi, FormaPagoApi, PagoApi, VistaPreviaConfirmarApi } from "@/lib/compras/tipos-api";
import { compraApiC12 } from "./compras.fixture";

/**
 * Ficha 08p E1, pantallas de la forma de pago (R-25, R-26 en su parte de pantalla y R-27): el editor (Nueva compra y modal del detalle), la tarjeta
 * del detalle, el chip y el filtro «Sin forma de pago» del Registro, el aviso al cancelar, el resumen al emitir la OC y el bloque del importador.
 * Render estático (`renderToStaticMarkup`) y funciones puras. Datos inventados.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const fuente = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
const HOY = "2026-12-18";
const VALOR: ValorCompra = { costo: 8000, igvPct: 18, lineasActivas: 2, lineasSinCosto: 0 };
const noConfirma = async () => true;

const editor = (b: BorradorPagos, o: { moneda?: "PEN" | "USD"; pais?: string | null; valor?: ValorCompra } = {}) =>
  html(
    createElement(EditorPagos, {
      base: "nc",
      borrador: b,
      onCambiar: () => {},
      moneda: o.moneda ?? "PEN",
      valor: o.valor ?? VALOR,
      hoy: HOY,
      pais: o.pais ?? null,
      errores: null,
      confirmar: noConfirma,
    }),
  );

const pago = (o: Partial<PagoApi> & Pick<PagoApi, "id" | "tipo" | "fecha" | "monto">): PagoApi => ({
  parte: 1,
  partes_del_tipo: 1,
  nota: null,
  pagado: null,
  estado: o.fecha < HOY ? "vencido" : "por_pagar",
  ...o,
});

const forma = (o: Partial<FormaPagoApi> = {}): FormaPagoApi => ({
  modalidad: "credito",
  partes: { adelanto: 0, contado: 0, credito: 3 },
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
  ...o,
});

const SIN_FORMA = forma({ modalidad: null, partes: { adelanto: 0, contado: 0, credito: 0 }, total_pagos: 0, cuadre: "sin_forma_pago", diferencia: null, diferencia_pct: null });

const PAGOS_CREDITO: PagoApi[] = [
  pago({ id: "p1", tipo: "credito", fecha: "2026-12-20", monto: 3000, parte: 1, partes_del_tipo: 3 }),
  pago({ id: "p2", tipo: "credito", fecha: "2027-01-20", monto: 3000, parte: 2, partes_del_tipo: 3, pagado: { el: "2026-12-15", por_nombre: "Comprador Uno", registrado_at: "2026-12-15T10:00:00Z" }, estado: "pagado" }),
  pago({ id: "p3", tipo: "credito", fecha: "2027-02-20", monto: 3440, parte: 3, partes_del_tipo: 3 }),
];

const conPagos = (o: Partial<CompraApi> = {}, puede: Partial<CompraApi["puede"]> = {}): CompraApi => {
  const c = compraApiC12();
  return { ...c, forma_pago: forma(), pagos: PAGOS_CREDITO, pagos_revision: 2, ...o, puede: { ...c.puede, editar_pagos: true, marcar_pagado: true, desmarcar_pagado: false, ...puede } };
};

describe("R-26 · la casilla «Pagos con IGV» se propone por la moneda y avisa por el país", () => {
  it("PEN la propone marcada y USD desmarcada; el borrador nuevo empieza sin modalidad ni filas", () => {
    expect(propuestaConIgv("PEN")).toBe(true);
    expect(propuestaConIgv("USD")).toBe(false);
    expect(borradorInicial("PEN")).toMatchObject({ modalidad: null, conIgv: true, filas: [] });
    expect(borradorInicial("USD").conIgv).toBe(false);
  });

  it("el editor pinta la casilla marcada en PEN y desmarcada en USD", () => {
    expect(editor(borradorInicial("PEN"))).toMatch(/<input[^>]*type="checkbox"[^>]*checked=""[^>]*>[^]*?Pagos con IGV/);
    expect(editor(borradorInicial("USD"), { moneda: "USD" })).not.toMatch(/<input[^>]*type="checkbox"[^>]*checked=""/);
  });

  it("con PEN, la casilla marcada y un proveedor de fuera del Perú, avisa sin bloquear", () => {
    expect(avisoPaisIgv(true, "PEN", "Chile")).toBe("El proveedor es de Chile: revisa si lleva IGV.");
    expect(avisoPaisIgv(true, "PEN", "Perú")).toBeNull();
    expect(avisoPaisIgv(true, "PEN", "PERU")).toBeNull();
    expect(avisoPaisIgv(false, "PEN", "Chile")).toBeNull();
    expect(avisoPaisIgv(true, "USD", "Chile")).toBeNull();
    expect(editor(borradorInicial("PEN"), { pais: "Chile" })).toContain("El proveedor es de Chile: revisa si lleva IGV.");
  });
});

describe("R-25 · editor de la forma de pago", () => {
  it("ofrece las cinco modalidades y, sin elegir, dice que falta", () => {
    const h = editor(borradorInicial("PEN"));
    for (const m of ["Adelanto", "Contado", "Crédito", "Adelanto + contado", "Adelanto + crédito"]) expect(h).toContain(m);
    expect(validarPagos(borradorInicial("PEN"), 9440, HOY).primerError).toBe(MENSAJE_SIN_PAGOS);
  });

  it("crédito en 3 cuotas: una fila por cuota con fecha y monto (`inputMode=decimal`), el pie con valor para pagar y costo por separado", () => {
    let b = fijarCantidad(elegirModalidad(borradorInicial("PEN"), "credito"), "credito", 3);
    expect(b.filas.map((f) => f.tipo)).toEqual(["credito", "credito", "credito"]);
    const h = editor(b);
    expect(h).toContain("¿En cuántas cuotas?");
    expect(h.match(/inputMode="decimal"/g)?.length).toBe(3);
    expect(h.match(/type="date"/g)?.length).toBe(3);
    expect(h).toContain("data-pie-pagos");
    expect(h).toContain("Completar con el saldo");
    expect(h).toContain("Costo vigente S/ 8,000.00 + IGV 18 %");
    // Llenar dos cuotas y completar la tercera con el saldo.
    const [f1, f2, f3] = b.filas.map((f) => f.clave);
    b = cambiarFila(b, f1, { fecha: "2027-01-15", monto: "3000" });
    b = cambiarFila(b, f2, { fecha: "2027-02-15", monto: "3000" });
    b = cambiarFila(b, f3, { fecha: "2027-03-15" });
    const r = completarConSaldo(b, f3, 9440);
    if ("error" in r) throw new Error(r.error);
    expect(r.borrador.filas.find((f) => f.clave === f3)?.monto).toBe("3440");
    const pie = calcularPie(r.borrador, VALOR);
    expect(pie).toMatchObject({ valor: 9440, total: 9440, cuadra: true });
    expect(textoPie(pie, "PEN")).toBe("Valor para pagar: S/ 9,440.00 · Pagos: S/ 9,440.00 · Diferencia: 0.00 (0.0 %)");
    const v = validarPagos(r.borrador, 9440, HOY);
    expect(v.primerError).toBeNull();
    expect(v.cuerpo?.pagos).toHaveLength(3);
  });

  it("el cuadre solo avisa: unos pagos que no cuadran se pueden guardar", () => {
    let b = elegirModalidad(borradorInicial("PEN"), "contado");
    b = cambiarFila(b, b.filas[0].clave, { fecha: "2027-01-15", monto: "5000" });
    expect(calcularPie(b, VALOR).cuadra).toBe(false);
    expect(validarPagos(b, 9440, HOY).cuerpo).not.toBeNull();
  });

  it("la combinada sin uno de sus dos tipos no se puede guardar", () => {
    let b = elegirModalidad(borradorInicial("PEN"), "adelanto_credito");
    const credito = b.filas.find((f) => f.tipo === "credito")!;
    b = { ...b, filas: b.filas.filter((f) => f.clave !== credito.clave) };
    b = cambiarFila(b, b.filas[0].clave, { fecha: "2027-01-15", monto: "1000" });
    expect(validarPagos(b, 9440, HOY).primerError).toContain("Adelanto + crédito");
  });

  it("celular: sin anchos fijos que obliguen a desplazar en horizontal y objetivos de 44 px", () => {
    const c = fuente("src/components/compras/editor-pagos.tsx");
    expect(c).not.toMatch(/\bmin-w-\[(?:[4-9]\d{2}|\d{4,})px\]/);
    expect(c).not.toMatch(/\bw-\[(?:[4-9]\d{2}|\d{4,})px\]/);
    expect(c).toMatch(/min-h-11|tactil:min-h-11/);
    expect(c).toContain('inputMode="decimal"');
  });

  it("Nueva compra manda la forma de pago a `validarNuevaCompra` y pinta el editor", () => {
    const c = fuente("src/components/compras/nueva-compra.tsx");
    expect(c).toMatch(/validarNuevaCompra\(\s*cabecera,\s*lineas\.map\(\(l\) => l\.cuerpo\),\s*formaPago\.cuerpo,?\s*\)/);
    expect(c).toContain("<EditorPagos");
  });
});

describe("detalle: tarjeta de la forma de pago", () => {
  it("sin forma de pago: aviso con «Completar forma de pago» si se puede editar", () => {
    const h = html(createElement(TarjetaFormaPago, { compra: conPagos({ forma_pago: SIN_FORMA, pagos: [] }), acciones: { onEditar: () => {} } }));
    expect(h).toContain("Sin forma de pago");
    expect(h).toContain("Completar forma de pago");
    const sinPermiso = html(createElement(TarjetaFormaPago, { compra: conPagos({ forma_pago: SIN_FORMA, pagos: [] }, { editar_pagos: false }), acciones: { onEditar: () => {} } }));
    expect(sinPermiso).not.toContain("Completar forma de pago");
  });

  it("con partes: modalidad, estado por parte y [Marcar pagado] según `puede`; [Desmarcar] solo con `desmarcar_pagado`", () => {
    const acciones = { onEditar: () => {}, onMarcar: () => {}, onDesmarcar: () => {} };
    const comprador = html(createElement(TarjetaFormaPago, { compra: conPagos(), acciones }));
    expect(comprador).toContain("Crédito en 3 cuotas");
    expect(comprador).toContain("Editar forma de pago");
    expect(comprador).toContain("Marcar pagado");
    expect(comprador).toContain("Pagado el");
    expect(comprador).not.toContain(">Desmarcar<");
    const planner = html(createElement(TarjetaFormaPago, { compra: conPagos({}, { desmarcar_pagado: true }), acciones }));
    expect(planner).toContain("Desmarcar");
    const sinMarcar = html(createElement(TarjetaFormaPago, { compra: conPagos({}, { marcar_pagado: false }), acciones }));
    expect(sinMarcar).not.toContain("Marcar pagado");
    // El rótulo no se parte: en dos renglones se salía del botón cuando un aviso largo angosta la columna.
    for (const rotulo of ["Marcar pagado", "Desmarcar"]) {
      const botones = planner.match(new RegExp(`<button[^>]*>${rotulo}</button>`, "g")) ?? [];
      expect(botones.length, rotulo).toBeGreaterThan(0);
      for (const b of botones) expect(b, rotulo).toContain("whitespace-nowrap");
    }
  });

  it("textos de la modalidad", () => {
    expect(textoModalidad(forma())).toBe("Crédito en 3 cuotas");
    expect(textoModalidad(forma({ modalidad: "contado", partes: { adelanto: 0, contado: 1, credito: 0 } }))).toBe("Contado");
    expect(textoModalidad(forma({ modalidad: "adelanto_credito", partes: { adelanto: 1, contado: 0, credito: 2 } }))).toBe("Adelanto + crédito: 1 + 2");
    expect(textoModalidad(SIN_FORMA)).toBe("Sin forma de pago");
  });
});

describe("R-27 · cancelar una compra con pagos marcados avisa (no bloquea)", () => {
  it("el texto cuenta los pagos marcados", () => {
    expect(pagosMarcados(PAGOS_CREDITO)).toBe(1);
    expect(textoPagosAlCancelar(0)).toBeNull();
    expect(textoPagosAlCancelar(1)).toBe("Tiene 1 pago marcado como pagado: queda en el historial.");
    expect(textoPagosAlCancelar(2)).toBe("Tiene 2 pagos marcados como pagados: quedan en el historial.");
  });

  it("el diálogo de cancelar lo muestra", () => {
    const h = html(createElement(DialogoCancelar, { compra: conPagos(), onCancelada: () => {}, onRecargar: async () => {}, onCerrar: () => {} }));
    expect(h).toContain("Tiene 1 pago marcado como pagado: queda en el historial.");
    const sin = html(createElement(DialogoCancelar, { compra: conPagos({ pagos: [] }), onCancelada: () => {}, onRecargar: async () => {}, onCerrar: () => {} }));
    expect(sin).not.toContain("marcado como pagado");
  });
});

describe("emitir la OC: resumen de la forma de pago y `409 sin_forma_de_pago`", () => {
  it("el resumen lista las partes; sin forma de pago, el aviso ofrece completarla", () => {
    const vista = { forma_pago: forma(), pagos: PAGOS_CREDITO, sin_forma_de_pago: false } as unknown as VistaPreviaConfirmarApi;
    const h = html(createElement(ResumenPagosEmitir, { vista, moneda: "PEN" }));
    expect(h).toContain("data-resumen-pagos");
    expect(h).toContain("Forma de pago: Crédito en 3 cuotas");
    expect(html(createElement(ResumenPagosEmitir, { vista: { ...vista, sin_forma_de_pago: true }, moneda: "PEN" }))).toBe("");
    expect(html(createElement(AvisoSinFormaPago, { onCompletar: () => {} }))).toContain("Completar forma de pago");
  });

  it("proponer (diálogo de etapa) y emitir (confirmar) reconocen el código", () => {
    expect(fuente("src/components/compras/dialogo-etapa.tsx")).toContain('"sin_forma_de_pago"');
    expect(fuente("src/components/compras/dialogo-confirmar-compra.tsx")).toContain('"sin_forma_de_pago"');
    const registro = fuente("src/app/(app)/compras/registro/registro-panel.tsx");
    expect(registro).toContain("onCompletarFormaPago=");
    expect(registro).toContain("<DialogoFormaPago");
    expect(registro).toContain("<DialogoMarcarPago");
    expect(registro).toContain("<DialogoDesmarcarPago");
  });
});

describe("Registro: chip y filtro «Sin forma de pago»", () => {
  const sinForma = (o: Partial<CompraApi> = {}) => ({ ...compraApiC12(), forma_pago: SIN_FORMA, ...o });

  it("el chip sale en las no canceladas sin partes (tabla y tarjeta del celular)", () => {
    expect(muestraChipSinFormaPago(sinForma())).toBe(true);
    expect(muestraChipSinFormaPago(sinForma({ estado: "cancelada" }))).toBe(false);
    expect(muestraChipSinFormaPago(conPagos())).toBe(false);
    const h = html(createElement(ListaCompras, { compras: [sinForma()], enlace: () => "#" }));
    // Una vez en la fila de la tabla y otra en la tarjeta del celular.
    expect(h.match(/data-chip-sin-forma-pago/g)?.length).toBe(2);
    expect(h).toContain("Sin forma de pago");
    expect(html(createElement(ListaCompras, { compras: [conPagos()], enlace: () => "#" }))).not.toContain("data-chip-sin-forma-pago");
  });

  it("`?forma_pago=sin` se lee, se escribe, viaja a la API, cuenta en «Más filtros» y «Quitar filtros» lo suelta", () => {
    const p = leerParametrosCompras((k) => new URLSearchParams("forma_pago=sin").get(k));
    expect(p.formaPago).toBe("sin");
    expect(consultaCompras(p)).toBe("forma_pago=sin");
    expect(urlCompras(filtrosCompras(p))).toBe("/api/compras?forma_pago=sin");
    expect(aplicadosMasFiltros(p)).toBe(1);
    expect(hayFiltrosCompras(p)).toBe(true);
    expect(quitarFiltrosCompras(p).formaPago).toBeNull();
    expect(etiquetasRegistro(p, { marcas: [], embarques: [], generos: [], mundos: [], lineas: [] }).map((e) => e.texto)).toContain("Sin forma de pago");
    expect(leerParametrosCompras((k) => new URLSearchParams("forma_pago=otra").get(k)).formaPago).toBeNull();
    expect(PARAMETROS_COMPRAS_VACIOS.formaPago).toBeNull();
  });

  it("el filtro vive en «Más filtros» como «Forma de pago: Todas · Sin forma de pago»", () => {
    const c = fuente("src/components/compras/barra-filtros-compras.tsx");
    expect(c).toMatch(/<Field label="Forma de pago">[^]*?<option value="">Todas<\/option>[^]*?<option value="sin">Sin forma de pago<\/option>/);
  });
});

describe("08p E2 · Registro: los tres filtros, sus chips y la columna «Forma de pago»", () => {
  const avisoFecha = { codigo: "adelanto_despues_de_llegada" as const, pago_id: "p1", texto: "Un adelanto se paga antes de que llegue la mercadería (llega en dic-26)." };
  const noCuadra = { codigo: "pagos_no_cuadran" as const, pago_id: null, texto: "Los pagos suman S/ 100.00 y el valor para pagar es S/ 200.00." };

  it("`no_cuadra` y `con_avisos` se leen, viajan a la API y salen como etiqueta con el mismo texto del chip", () => {
    for (const [f, texto] of [["no_cuadra", "Pagos no cuadran"], ["con_avisos", "Revisar fechas de pago"]] as const) {
      const p = leerParametrosCompras((k) => new URLSearchParams(`forma_pago=${f}`).get(k));
      expect(p.formaPago).toBe(f);
      expect(consultaCompras(p)).toBe(`forma_pago=${f}`);
      expect(urlCompras(filtrosCompras(p))).toBe(`/api/compras?forma_pago=${f}`);
      expect(etiquetasRegistro(p, { marcas: [], embarques: [], generos: [], mundos: [], lineas: [] }).map((e) => e.texto)).toEqual([texto]);
    }
    const c = fuente("src/components/compras/barra-filtros-compras.tsx");
    expect(c).toContain('<option value="no_cuadra">Pagos no cuadran</option>');
    expect(c).toContain('<option value="con_avisos">Revisar fechas de pago</option>');
  });

  it("los chips salen en la tabla y en la tarjeta; una compra puede llevar los dos; nunca en una cancelada", () => {
    const f = forma({ cuadre: "no_cuadra", avisos: [avisoFecha, noCuadra] });
    expect(chipsFormaPago({ estado: "confirmada", forma_pago: f }).map((c) => c.id)).toEqual(["no_cuadra", "con_avisos"]);
    expect(chipsFormaPago({ estado: "confirmada", forma_pago: f })[1].ayuda).toContain("Un adelanto se paga antes");
    expect(chipsFormaPago({ estado: "cancelada", forma_pago: f })).toEqual([]);
    expect(chipsFormaPago({ estado: "confirmada", forma_pago: forma() })).toEqual([]);
    const h = html(createElement(ListaCompras, { compras: [conPagos({ forma_pago: f })], enlace: () => "#" }));
    expect(h.match(/data-chip-pagos-no-cuadran/g)?.length).toBe(2);
    expect(h.match(/data-chip-fechas-pago/g)?.length).toBe(2);
  });

  it("la modalidad corta: «Crédito 3», «Adel. + créd. 1+2», «Adel. + cont.», «Contado»", () => {
    const m = (modalidad: ModalidadPago, adelanto: number, contado: number, credito: number) => textoModalidadCorta({ modalidad, partes: { adelanto, contado, credito } });
    expect(m("credito", 0, 0, 3)).toBe("Crédito 3");
    expect(m("credito", 0, 0, 1)).toBe("Crédito");
    expect(m("adelanto_credito", 1, 0, 2)).toBe("Adel. + créd. 1+2");
    expect(m("adelanto_contado", 1, 1, 0)).toBe("Adel. + cont.");
    expect(m("contado", 0, 1, 0)).toBe("Contado");
    expect(textoModalidadCorta(null)).toBeNull();
    expect(html(createElement(ListaCompras, { compras: [conPagos()], enlace: () => "#" }))).toContain("Forma de pago");
  });
});

describe("08p E2 · avisos de fecha bajo cada parte (§5.3)", () => {
  const llegadas = { desde: "2026-12", hasta: "2026-12" };
  const fila = (tipo: TipoPago, fecha: string, pagada: { el: string; por: string | null } | null = null) => ({ tipo, fecha, pagada });

  it("el editor avisa contra la fecha de la compra y las llegadas, sin repetir en una parte pagada ni con la fecha a medio escribir", () => {
    const c = { fecha_compra: "2026-11-01", llegadas };
    expect(avisosFila(fila("adelanto", "2027-01-05"), "2026-11-10", c)).toEqual(["Un adelanto se paga antes de que llegue la mercadería (llega en dic-26)."]);
    expect(avisosFila(fila("credito", "2026-10-20"), "2026-10-01", c)).toEqual(["Es anterior a la fecha de la compra."]);
    expect(avisosFila(fila("adelanto", "2027-01-05", { el: "2027-01-05", por: null }), "2026-11-10", c)).toEqual([]);
    expect(avisosFila(fila("adelanto", ""), "2026-11-10", c)).toEqual([]);
    expect(avisosFila(fila("adelanto", "2027-01-05"), "2026-11-10", { fecha_compra: "", llegadas: null })).toEqual([]);
    // No bloquea: la fila con aviso se guarda igual.
    const b = { ...borradorInicial("USD"), modalidad: "adelanto" as const, filas: [{ ...filaVacia("adelanto", "a"), fecha: "2027-01-05", monto: "100" }] };
    expect(validarPagos(b, 100, "2026-11-10").cuerpo).not.toBeNull();
  });

  it("un adelanto posterior a un crédito avisa una vez, para toda la compra", () => {
    const con = (a: string, c: string) => ({ filas: [{ ...filaVacia("adelanto", "a"), fecha: a }, { ...filaVacia("credito", "c"), fecha: c }] });
    expect(avisoAdelantoTarde(con("2027-02-01", "2027-01-01"))).toContain("adelanto después");
    expect(avisoAdelantoTarde(con("2027-01-01", "2027-02-01"))).toBeNull();
    expect(avisoAdelantoTarde(con("", "2027-02-01"))).toBeNull();
  });

  it("en el detalle, cada aviso de parte va en su parte y abajo solo quedan los de la compra", () => {
    const id = PAGOS_CREDITO[0].id;
    const avisos = [
      { codigo: "credito_lejos_de_llegada" as const, pago_id: id, texto: "Queda a más de 180 días de la última llegada." },
      { codigo: "costo_incompleto" as const, pago_id: null, texto: "1 línea sin costo: no se puede comprobar que los pagos cuadren." },
    ];
    const h = html(createElement(TarjetaFormaPago, { compra: conPagos({ forma_pago: forma({ avisos }) }) }));
    // Tabla y tarjeta del celular.
    expect(h.match(/data-aviso-parte="credito_lejos_de_llegada"/g)?.length).toBe(2);
    expect(h.match(/Queda a más de 180 días/g)?.length).toBe(2);
    expect(h.match(/1 línea sin costo/g)?.length).toBe(1);
  });
});

describe("importador: compras que quedaron sin forma de pago", () => {
  const xs = [
    { compra_id: "a1", numero: "C-000301", proveedor: "Proveedor Norte", referencia: "PO-1", etapa: "negociacion" as const },
    { compra_id: "a2", numero: "C-000302", proveedor: "Feria Sur", referencia: "", etapa: "oc_emitida" as const },
  ];

  it("un renglón por compra con «Completar» al detalle del Registro; nada si son cero", () => {
    const h = html(createElement(SinFormaPagoImportacion, { compras: xs }));
    expect(h).toContain("2 compras quedaron sin forma de pago");
    expect(h).toContain(`href="${hrefCompletarFormaPago("a1")}"`);
    expect(hrefCompletarFormaPago("a1")).toBe("/compras/registro?compra=a1");
    expect(h.match(/>Completar</g)?.length).toBe(2);
    expect(html(createElement(SinFormaPagoImportacion, { compras: [] }))).toBe("");
    expect(html(createElement(SinFormaPagoImportacion, { compras: undefined }))).toBe("");
    expect(tituloSinFormaPagoImportacion(1)).toContain("1 compra quedó sin forma de pago");
  });

  it("el resultado de la importación lo pinta", () => {
    expect(fuente("src/components/compras/importar-compras.tsx")).toContain("<SinFormaPagoImportacion compras={final.sin_forma_de_pago} />");
  });
});
