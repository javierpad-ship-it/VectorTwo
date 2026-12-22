import { celdaSegura } from "@/lib/mesa/excel";
import type { Celda, Hoja } from "@/lib/proyeccion/excel";
import { ETIQUETA_ETAPA } from "./etapas";
import { fechaPagoCorta } from "./pagos";
import { celdaReversible } from "./hoja-pagos-archivo";
import type { CeldasPorMes, HojaPagosAgregada } from "./pagos-hoja";
import { celdaDeColumna, clavesColumnas, estadoParteHoja, montoOriginal, rotuloParteHoja, textoAvisosParte, tituloColumna, type VistaHojaPagos } from "./pagos-vista";
import type { Moneda } from "./tipos";
import { ETIQUETA_TIPO_PAGO, type HojaPagosApi, type SinFormaPagoHojaApi } from "./tipos-api";

/**
 * Excel de «Pagos comprometidos» (ficha 08p §4.5, E1): la hoja `PAGOS`, una fila por parte SIN PAGAR que pasa los filtros de la pantalla (las
 * marcadas como pagadas en la visita ya no cuentan), en el orden del detalle (moneda › proveedor › compra › fecha). La primera fila dice la
 * fecha y los filtros; la segunda es la cabecera. PURO: el libro lo escribe `descargarLibro` en el navegador. Todo texto pasa por `celdaSegura`
 * (un proveedor que empieza por `=` no se vuelve fórmula). Los cuatro roles la descargan.
 *
 * E2: con «Mostrar pagados», las pagadas y sus columnas «Pagado el» y «Marcado por»; con «Todo en soles», el equivalente en su columna. Y dos
 * hojas más: `POR_MES` y `SIN_FORMA_DE_PAGO`.
 */

export const NOMBRE_HOJA_PAGOS = "PAGOS";

export const COLUMNAS_EXCEL_PAGOS = [
  "Proveedor",
  "Compra",
  "OC",
  "Etapa",
  "Firme o sin OC emitida",
  "Tipo",
  "Parte",
  "Fecha probable",
  "Mes",
  "Monto",
  "Moneda",
  "Pagos con IGV",
  "Estado",
  "Registrada por",
  "Avisos",
] as const;

/** E2: columnas que solo van si hacen falta: el equivalente en soles y, con «Mostrar pagados», cuándo se pagó y quién lo marcó. */
export const COLUMNA_EXCEL_EN_SOLES = "Monto en soles (referencial)";
export const COLUMNAS_EXCEL_PAGADO = ["Pagado el", "Marcado por"] as const;

type AgregadaExcel = Pick<HojaPagosAgregada, "hoy" | "bloques"> & Partial<Pick<VistaHojaPagos, "detalle" | "conPagados">>;

/** La primera fila (fecha y filtros) ocupa solo la celda A: las demás van vacías para que el ancho de cada columna se calcule igual. */
const filaTitulo = (texto: string, columnas: number): Celda[] => [texto, ...Array<null>(Math.max(0, columnas - 1)).fill(null)];

/** `PAGOS`: una fila por parte, con el monto y la moneda de la compra (también con «Todo en soles», que suma su columna aparte). */
export function hojaPagosExcel(agregada: AgregadaExcel, textoFiltros: string, opciones: { enSoles?: boolean } = {}): Hoja {
  const conPagados = agregada.conPagados === true;
  const enSoles = opciones.enSoles === true;
  const columnas = [...COLUMNAS_EXCEL_PAGOS, ...(enSoles ? [COLUMNA_EXCEL_EN_SOLES] : []), ...(conPagados ? COLUMNAS_EXCEL_PAGADO : [])];
  const filas: Celda[][] = [];
  for (const b of agregada.bloques)
    for (const pr of agregada.detalle?.get(b.moneda) ?? b.proveedores)
      for (const c of pr.compras)
        for (const p of c.partes) {
          if (p.pagado !== null && !conPagados) continue;
          const original = montoOriginal(p) ?? { moneda: b.moneda, monto: p.monto };
          filas.push([
            pr.proveedor.nombre,
            c.compra.numero,
            c.compra.numero_oc ?? "—",
            ETIQUETA_ETAPA[c.compra.etapa],
            c.compra.cancelada ? "Compra cancelada" : c.compra.firme ? "Firme" : "Sin OC emitida",
            ETIQUETA_TIPO_PAGO[p.tipo],
            rotuloParteHoja(p),
            p.fecha,
            p.fecha.slice(0, 7),
            original.monto,
            original.moneda,
            c.compra.con_igv ? "Sí" : "No",
            estadoParteHoja(p, agregada.hoy).texto,
            c.compra.registrada_por ?? "",
            textoAvisosParte(p.avisos),
            ...(enSoles ? [p.monto] : []),
            ...(conPagados ? [p.pagado?.el ?? "", p.pagado?.por_nombre ?? ""] : []),
          ]);
        }
  const titulo = `Pagos comprometidos al ${fechaPagoCorta(agregada.hoy)} · ${textoFiltros}`;
  return [filaTitulo(titulo, columnas.length), columnas, ...filas].map((f) => f.map(celdaSegura));
}

export const NOMBRE_HOJA_POR_MES = "POR_MES";

/**
 * E2 · `POR_MES`: el cuadro por proveedor y mes de cada moneda, con su fila de total. Las monedas van una debajo de la otra y NUNCA se suman
 * entre sí. Celdas numéricas (vacías si no hay nada). «Total» es lo comprometido; «Pagado», si va, queda fuera de esa suma.
 */
export function hojaPorMesExcel(agregada: AgregadaExcel & Pick<HojaPagosAgregada, "meses">, textoFiltros: string): Hoja {
  const claves = clavesColumnas(agregada.meses, agregada.conPagados === true);
  const columnas = ["Moneda", "Proveedor", ...claves.map((k) => (k === "vencido" || k === "mas_adelante" || k === "pagado" ? tituloColumna(k) : k)), "Total comprometido", "De ello, sin OC emitida"];
  const cifra = (c: { total: number; partes: number }): Celda => (c.partes === 0 ? null : c.total);
  const fila = (moneda: string, nombre: string, celdas: CeldasPorMes): Celda[] => [
    moneda,
    nombre,
    ...claves.map((k) => cifra(celdaDeColumna(celdas, k, agregada.meses))),
    celdas.total.total,
    celdas.total.partes_sin_oc === 0 ? null : celdas.total.sin_oc,
  ];
  const filas = agregada.bloques.flatMap((b) => [...(agregada.detalle?.get(b.moneda) ?? b.proveedores).map((pr) => fila(b.moneda, pr.proveedor.nombre, pr.celdas)), fila(b.moneda, `TOTAL ${b.moneda}`, b.total)]);
  const titulo = `Pagos por proveedor y mes al ${fechaPagoCorta(agregada.hoy)} · ${textoFiltros}`;
  return [filaTitulo(titulo, columnas.length), columnas, ...filas].map((f) => f.map(celdaSegura));
}

export const NOMBRE_HOJA_SIN_FORMA = "SIN_FORMA_DE_PAGO";
/** Las dos primeras se llaman igual que en la hoja `PAGOS` de la plantilla del importador: se copian y se pegan ahí. */
export const COLUMNAS_EXCEL_SIN_FORMA = ["PROVEEDOR", "REFERENCIA", "COMPRA", "N.º DE OC", "OC EMITIDA", "MONEDA", "VALOR SIN IGV", "CÓMO COMPLETARLA"] as const;

/** Cómo completar una compra: con el importador, salvo que su clave no alcance para encontrarla. */
export function textoComoCompletar(s: Pick<SinFormaPagoHojaApi, "referencia" | "referencia_repetida" | "moneda">): string {
  if ((s.referencia ?? "").trim() === "") return "En el detalle de la compra: no tiene referencia, así que el importador no la encuentra.";
  if (s.referencia_repetida) return "En el detalle de la compra: otra compra del mismo proveedor tiene la misma referencia.";
  return s.moneda === "PEN" ? "Copia PROVEEDOR y REFERENCIA en la hoja PAGOS de la plantilla. Si usas este valor como monto, pon CON_IGV = NO." : "Copia PROVEEDOR y REFERENCIA en la hoja PAGOS de la plantilla.";
}

/**
 * E2 · `SIN_FORMA_DE_PAGO`: las compras del aviso de la pantalla (mismos filtros: «Mis compras» y moneda), primero las de OC emitida. PROVEEDOR y
 * REFERENCIA van con `celdaReversible`: neutraliza una fórmula igual que `celdaSegura` y el importador lo deshace, así la clave no se rompe.
 */
export function hojaSinFormaExcel(lista: readonly SinFormaPagoHojaApi[], f: { hoy: string; mias: boolean; moneda: Moneda | null }): Hoja {
  const filas = lista
    .filter((s) => (!f.mias || s.mia) && (f.moneda === null || s.moneda === f.moneda))
    .sort((a, b) => Number(b.firme) - Number(a.firme))
    .map((s): Celda[] => [
      celdaReversible(s.proveedor),
      celdaReversible(s.referencia ?? ""),
      celdaSegura(s.numero),
      celdaSegura(s.numero_oc ?? "—"),
      s.firme ? "Sí" : "No",
      s.moneda,
      s.valor_para_pagar,
      textoComoCompletar(s),
    ]);
  const filtros = [f.mias ? "Mis compras" : "Todas las compras", `Moneda: ${f.moneda ?? "todas"}`].join(" · ");
  return [filaTitulo(`Compras sin forma de pago al ${fechaPagoCorta(f.hoy)} · ${filtros}`, COLUMNAS_EXCEL_SIN_FORMA.length), [...COLUMNAS_EXCEL_SIN_FORMA], ...filas];
}

/** E2: el libro completo de «Pagos comprometidos». `SIN_FORMA_DE_PAGO` va siempre: vacía dice que no falta ninguna. */
export function libroPagosExcel(e: { hoja: Pick<HojaPagosApi, "sin_forma_pago" | "hoy">; vista: VistaHojaPagos; textoFiltros: string; mias: boolean; moneda: Moneda | null; enSoles: boolean }): Record<string, Hoja> {
  return {
    [NOMBRE_HOJA_PAGOS]: hojaPagosExcel(e.vista, e.textoFiltros, { enSoles: e.enSoles }),
    [NOMBRE_HOJA_POR_MES]: hojaPorMesExcel(e.vista, e.textoFiltros),
    [NOMBRE_HOJA_SIN_FORMA]: hojaSinFormaExcel(e.hoja.sin_forma_pago, { hoy: e.hoja.hoy, mias: e.mias, moneda: e.moneda }),
  };
}

/** `pagos-comprometidos-2026-12-20.xlsx`. */
export const nombreArchivoPagos = (hoy: string): string => `pagos-comprometidos-${hoy}.xlsx`;
