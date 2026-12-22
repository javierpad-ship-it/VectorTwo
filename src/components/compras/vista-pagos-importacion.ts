import { montoTexto, simboloMoneda } from "@/lib/compras/pagos";
import type { CodigoAvisoPagosImportacion, PagosCompraImportacionApi, PagosImportacionApi, ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { formatearNumero, plural } from "@/lib/formato";

/**
 * Qué dice el importador de la hoja `PAGOS` (ficha 08p §4.4, E2). PURO: el bloque de la vista previa y del resultado (`pagos-importacion.tsx`),
 * el botón de aplicar, el diálogo de confirmar y las pruebas usan estas funciones. El servidor ya decidió compra por compra; aquí se cuenta y se
 * redacta. Los textos hablan de compras que «se completan» (ya existían) y de compras nuevas que entran con su forma de pago.
 */

/** ¿La forma de pago de esta compra se escribe (o se escribió)? */
export const entraFormaDePago = (c: Pick<PagosCompraImportacionApi, "resultado">): boolean => c.resultado === "pagos_definidos" || c.resultado === "pagos_completados";

export type ResumenPagosImportacion = {
  /** Compras que ya existían y quedan con forma de pago. */
  completadas: number;
  /** Compras nuevas del archivo que entran con ella. */
  nuevas: number;
  /** Partes de esas compras: cuántas entran ya pagadas y cuántas por pagar. */
  partesPagadas: number;
  partesPorPagar: number;
  /** Compras que ya tenían exactamente esa forma de pago. */
  sinCambios: number;
  /** Compras de la hoja cuya forma de pago no entra. */
  comprasFuera: number;
  /** Filas de la hoja que no entran (`filasPagosRechazadas`). */
  filasFuera: number;
};

export function resumenPagosImportacion(p: PagosImportacionApi): ResumenPagosImportacion {
  const entran = p.compras.filter(entraFormaDePago);
  const pagadas = entran.reduce((a, c) => a + c.partes_pagadas, 0);
  const rechazadas = filasPagosRechazadas(p);
  return {
    completadas: p.totales.pagos_completados,
    nuevas: p.totales.pagos_definidos,
    partesPagadas: pagadas,
    partesPorPagar: entran.reduce((a, c) => a + c.filas.length, 0) - pagadas,
    sinCambios: p.totales.pagos_sin_cambios,
    comprasFuera: new Set(rechazadas.map((f) => `${f.proveedor}|${f.referencia}`.toUpperCase())).size,
    filasFuera: rechazadas.length,
  };
}

/** Cuántas formas de pago escribe (o escribió) la hoja: lo que habilita [Aplicar] en un archivo solo con `PAGOS`. */
export const formasDePagoQueEntran = (p: PagosImportacionApi | undefined): number => (p ? p.totales.pagos_definidos + p.totales.pagos_completados : 0);

// ─── Filas que no entran ───

export type MotivoFilaPago = CodigoAvisoPagosImportacion | "otra_fila";

export const ETIQUETA_MOTIVO_PAGO: Record<MotivoFilaPago, string> = {
  pago_invalido: "Dato por corregir",
  modalidad_no_admitida: "Mezcla contado y crédito",
  pagado_no_admitido: "No admite pagos ya hechos",
  pago_sin_compra: "No se encontró la compra",
  compra_ambigua: "Hay más de una compra",
  pagos_sin_permiso: "No puedes editar esa compra",
  pagos_distintos: "Ya tiene otra forma de pago",
  pagos_no_cuadran: "No cuadra con el valor",
  pago_no_aplicado: "No se pudo guardar",
  otra_fila: "Por otra fila de su compra",
};

/** Una fila de la hoja `PAGOS` que no entra: qué pasó (`motivo`) y por qué (`detalle`). `fila` es la fila de Excel. */
export type FilaPagoRechazada = { fila: number; motivo: MotivoFilaPago; detalle: string; proveedor: string; referencia: string };

/**
 * Todas las filas que no entran, en orden, cada una con su porqué. Un problema en una fila deja fuera toda la forma de pago de su compra: las
 * demás filas de esa compra también se listan y dicen cuál es la que hay que corregir (si no, la persona las daría por buenas).
 */
export function filasPagosRechazadas(p: PagosImportacionApi): FilaPagoRechazada[] {
  const propias = p.avisos.filter((a) => a.codigo !== "pagos_no_cuadran").map((a): FilaPagoRechazada => ({ fila: a.fila, motivo: a.codigo, detalle: a.texto, proveedor: a.proveedor, referencia: a.referencia }));
  const conAviso = new Map(propias.map((f) => [f.fila, f]));
  const demas: FilaPagoRechazada[] = [];
  for (const c of p.compras) {
    if (entraFormaDePago(c) || c.resultado === "pagos_sin_cambios") continue;
    const culpables = c.filas.filter((f) => conAviso.has(f));
    for (const fila of c.filas) {
      if (conAviso.has(fila)) continue;
      const primera = conAviso.get(culpables[0]);
      // Lo que vale para toda la compra (ya tiene otra, hay dos, no es tuya…) se repite; un dato malo, no: se dice en qué fila está.
      const deFila = primera?.motivo === "pago_invalido" || primera?.motivo === "pagado_no_admitido";
      demas.push(
        primera && !deFila
          ? { ...primera, fila }
          : { fila, motivo: "otra_fila", detalle: culpables.length === 0 ? "La forma de pago de su compra no entra." : `Entra cuando corrijas ${culpables.length === 1 ? "la fila" : "las filas"} ${culpables.join(", ")}: la forma de pago de una compra se importa completa.`, proveedor: c.proveedor, referencia: c.referencia },
      );
    }
  }
  return [...propias, ...demas].sort((a, b) => a.fila - b.fila);
}

/** Las que entran, pero cuyos pagos no suman el valor para pagar: solo un aviso. */
export const pagosQueNoCuadran = (p: PagosImportacionApi) => p.avisos.filter((a) => a.codigo === "pagos_no_cuadran");

// ─── Textos ───

/** «Entran 34 partes: 21 ya pagadas y 13 por pagar.» */
export function textoPartes(r: Pick<ResumenPagosImportacion, "partesPagadas" | "partesPorPagar">, aplicado: boolean): string | null {
  const total = r.partesPagadas + r.partesPorPagar;
  if (total === 0) return null;
  const verbo = aplicado ? (total === 1 ? "Entró" : "Entraron") : total === 1 ? "Entra" : "Entran";
  const cabeza = `${verbo} ${plural(total, "parte de pago", "partes de pago")}`;
  if (r.partesPagadas === 0) return `${cabeza}, ${total === 1 ? "por pagar" : "todas por pagar"}.`;
  if (r.partesPorPagar === 0) return `${cabeza}, ${total === 1 ? "ya pagada" : "todas ya pagadas"}.`;
  return `${cabeza}: ${formatearNumero(r.partesPagadas)} ya ${r.partesPagadas === 1 ? "pagada" : "pagadas"} y ${formatearNumero(r.partesPorPagar)} por pagar.`;
}

/** «Se completará la forma de pago de 12 compras.»; con compras nuevas, también cuántas de ellas entran con la suya. */
export function textoResumenPagos(p: PagosImportacionApi, aplicado: boolean): string {
  const r = resumenPagosImportacion(p);
  const frases: string[] = [];
  if (r.completadas > 0) frases.push(`Se ${aplicado ? "completó" : "completará"} la forma de pago de ${plural(r.completadas, "compra", "compras")}.`);
  if (r.nuevas > 0) frases.push(r.nuevas === 1 ? `1 compra nueva ${aplicado ? "entró" : "entra"} con su forma de pago.` : `${formatearNumero(r.nuevas)} compras nuevas ${aplicado ? "entraron" : "entran"} con su forma de pago.`);
  const partes = textoPartes(r, aplicado);
  if (partes) frases.push(partes);
  if (frases.length === 0) {
    frases.push(
      r.sinCambios > 0 && r.filasFuera === 0
        ? `Nada que ${aplicado ? "cambiar" : "completar"}: ${r.sinCambios === 1 ? "la compra de la hoja PAGOS ya tiene" : "las compras de la hoja PAGOS ya tienen"} esa misma forma de pago.`
        : `${aplicado ? "No se completó" : "No se completará"} la forma de pago de ninguna compra.`,
    );
  }
  return frases.join(" ");
}

/** Lo que queda fuera, para la línea bajo el resumen: «No entran 5 filas de la hoja PAGOS (de 3 compras)». `null` si entra todo. */
export function textoPagosFuera(r: Pick<ResumenPagosImportacion, "filasFuera" | "comprasFuera">, aplicado: boolean): string | null {
  if (r.filasFuera === 0) return null;
  const uno = r.filasFuera === 1;
  return `${aplicado ? (uno ? "No entró" : "No entraron") : uno ? "No entra" : "No entran"} ${plural(r.filasFuera, "fila", "filas")} de la hoja PAGOS (de ${plural(r.comprasFuera, "compra", "compras")}).`;
}

/** El botón de aplicar de un archivo solo con `PAGOS`: «Aplicar · completa 12 compras». */
export function textoAplicarPagos(p: PagosImportacionApi | undefined): string {
  const n = formasDePagoQueEntran(p);
  return n === 0 ? "Aplicar · nada que completar" : `Aplicar · completa ${plural(n, "compra", "compras")}`;
}

/** El diálogo de confirmar de un archivo solo con `PAGOS`. */
export function mensajeConfirmarPagos(nombre: string, p: PagosImportacionApi): string {
  const r = resumenPagosImportacion(p);
  const partes = [`¿Aplicar la forma de pago de ${nombre}? ${textoResumenPagos(p, false)}`];
  if (r.partesPagadas > 0) partes.push("Las partes ya pagadas quedan marcadas a tu nombre, con la fecha de PAGADO_EL. No cuentan en lo comprometido.");
  const fuera = textoPagosFuera(r, false);
  if (fuera) partes.push(`${fuera} Las puedes corregir y volver a subir después: lo que ya entró no se repite.`);
  partes.push("No se crea ni se cambia ninguna compra: solo su forma de pago.");
  return partes.join("\n");
}

/** Lo que el diálogo de confirmar suma en un archivo con compras Y pagos; `[]` si el archivo no trae `PAGOS`. */
export function lineasConfirmarPagos(p: PagosImportacionApi | undefined): string[] {
  if (!p || p.filas === 0) return [];
  const fuera = textoPagosFuera(resumenPagosImportacion(p), false);
  return [`Forma de pago: ${textoResumenPagos(p, false)}`, ...(fuera ? [fuera] : [])];
}

/** Antes de aplicar: cuántas compras del archivo quedarán sin forma de pago; `null` si ninguna. */
export function textoSinFormaDePagoPrevista(r: Pick<ReporteImportacionComprasApi, "compras_a_crear">, traeHojaPagos: boolean): string | null {
  const n = r.compras_a_crear.filter((c) => c.forma_pago === null).length;
  if (n === 0) return null;
  const cuantas = r.compras_a_crear.length === n ? (n === 1 ? "La compra del archivo se importará" : `Las ${formatearNumero(n)} compras del archivo se importarán`) : n === 1 ? "1 compra se importará" : `${formatearNumero(n)} compras se importarán`;
  return traeHojaPagos
    ? `${cuantas} sin forma de pago: agrégala en la hoja PAGOS o complétala después en su detalle.`
    : `${cuantas} sin forma de pago: el archivo no trae la hoja PAGOS. Puedes agregarla (está en la plantilla) o completarla después.`;
}

/** Los montos de una compra: «US$ 19,000.00 de US$ 19,000.00» (los pagos contra el valor para pagar). */
export function textoTotalPagos(c: Pick<PagosCompraImportacionApi, "forma_pago" | "moneda">): { total: string; valor: string | null; cuadra: boolean } | null {
  if (c.forma_pago === null) return null;
  const s = c.moneda ? `${simboloMoneda(c.moneda)} ` : "";
  const { total, valor_para_pagar: valor, cuadre } = c.forma_pago;
  return { total: `${s}${montoTexto(total)}`, valor: valor === null ? null : `${s}${montoTexto(valor)}`, cuadra: cuadre !== "no_cuadra" };
}

/** Lo que lo aplicado difiere de la vista previa en la hoja `PAGOS` (alguien tocó una compra entretanto o la base falló). */
export function compararPagosAplicados(previsto: PagosImportacionApi | undefined, aplicado: PagosImportacionApi | undefined): string[] {
  if (!previsto || !aplicado) return [];
  const antes = new Map(previsto.compras.map((c) => [c.clave, c]));
  const menos = aplicado.compras.filter((c) => !entraFormaDePago(c) && antes.has(c.clave) && entraFormaDePago(antes.get(c.clave)!));
  if (menos.length === 0) return [];
  const nombre = (c: PagosCompraImportacionApi) => c.compra?.numero ?? `${c.proveedor} · ${c.referencia}`;
  const lista = `${menos.slice(0, 5).map(nombre).join(", ")}${menos.length > 5 ? ` y ${formatearNumero(menos.length - 5)} más` : ""}`;
  return [`La forma de pago de ${plural(menos.length, "compra no entró", "compras no entró")} aunque la vista previa la daba por buena (${lista}): alguien la cambió entretanto o no se pudo guardar. Abajo está el motivo.`];
}
