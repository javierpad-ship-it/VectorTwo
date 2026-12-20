import { celdaSegura } from "@/lib/mesa/excel";
import type { Celda, Hoja } from "@/lib/proyeccion/excel";
import { ETIQUETA_ETAPA } from "./etapas";
import { fechaPagoCorta } from "./pagos";
import type { HojaPagosAgregada } from "./pagos-hoja";
import { estadoParteHoja, rotuloParteHoja, textoAvisosParte } from "./pagos-vista";
import { ETIQUETA_TIPO_PAGO } from "./tipos-api";

/**
 * Excel de «Pagos comprometidos» (ficha 08p §4.5, E1): la hoja `PAGOS`, una fila por parte SIN PAGAR que pasa los filtros de la pantalla (las
 * marcadas como pagadas en la visita ya no cuentan), en el orden del detalle (moneda › proveedor › compra › fecha). La primera fila dice la
 * fecha y los filtros; la segunda es la cabecera. PURO: el libro lo escribe `descargarLibro` en el navegador. Todo texto pasa por `celdaSegura`
 * (un proveedor que empieza por `=` no se vuelve fórmula). Los cuatro roles la descargan.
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

export function hojaPagosExcel(agregada: Pick<HojaPagosAgregada, "hoy" | "bloques">, textoFiltros: string): Hoja {
  const filas: Celda[][] = [];
  for (const b of agregada.bloques)
    for (const pr of b.proveedores)
      for (const c of pr.compras)
        for (const p of c.partes) {
          if (p.pagado !== null) continue;
          filas.push([
            pr.proveedor.nombre,
            c.compra.numero,
            c.compra.numero_oc ?? "—",
            ETIQUETA_ETAPA[c.compra.etapa],
            c.compra.firme ? "Firme" : "Sin OC emitida",
            ETIQUETA_TIPO_PAGO[p.tipo],
            rotuloParteHoja(p),
            p.fecha,
            p.fecha.slice(0, 7),
            p.monto,
            b.moneda,
            c.compra.con_igv ? "Sí" : "No",
            estadoParteHoja(p, agregada.hoy).texto,
            c.compra.registrada_por ?? "",
            textoAvisosParte(p.avisos),
          ]);
        }
  const titulo = `Pagos comprometidos al ${fechaPagoCorta(agregada.hoy)} · ${textoFiltros}`;
  return [[titulo], [...COLUMNAS_EXCEL_PAGOS], ...filas].map((f) => f.map(celdaSegura));
}

/** `pagos-comprometidos-2026-12-20.xlsx`. */
export const nombreArchivoPagos = (hoy: string): string => `pagos-comprometidos-${hoy}.xlsx`;
