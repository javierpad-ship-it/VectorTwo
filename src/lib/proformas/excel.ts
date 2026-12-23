import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";
import { celdaSegura } from "@/lib/mesa/excel";
import type { Celda, Hoja } from "@/lib/proyeccion/excel";
import {
  ETIQUETA_TALLAS_PROFORMA,
  hayLineasEnSoles,
  rotuloViaje,
  textoAvisoCosto,
  textoConteoLineas,
  textoFuente,
  textoLlegada,
  type VistaProformas,
} from "@/components/proformas/vista-proformas";
import type { Cifras, FilaProformaApi, ProformaAgregada } from "./tipos-api";

/**
 * Excel de Compras por viaje y de la Proforma interna (ficha 08q §6.1). PURO: lo escribe `descargarLibro` en el navegador. Lleva TODAS las
 * líneas filtradas y los totales que ya trae `agregarProforma`: aquí no se suma nada. Los importes van en dos columnas, una por moneda, para que
 * sumar una columna nunca mezcle soles y dólares, y las columnas vacías no se ocultan (el formato no cambia entre descargas). Todo texto pasa
 * por `celdaSegura` (R-20) y cada hoja empieza con su encabezado.
 */

export const COLUMNAS_COMPRAS = [
  "Viaje",
  "Proveedor",
  "País",
  "Compra",
  "OC",
  "Etapa",
  "Fecha",
  "Género",
  "Mundo",
  "Línea",
  "Agrupación",
  "Marca",
  "Descripción",
  "Modelo",
  "Tallas",
  "Llegada",
  "Unidades",
  "Moneda",
  "Costo registrado",
  "Total US$",
  "Total S/",
] as const;

const COLUMNAS_CIFRAS = ["Compras", "Líneas", "Unidades", "Total US$", "Total S/", "Unidades sin OC", "Líneas sin costo"] as const;
export const COLUMNAS_POR_VIAJE = ["Viaje", "Proveedor", ...COLUMNAS_CIFRAS] as const;
export const COLUMNAS_POR_PROVEEDOR = ["Proveedor", "País", ...COLUMNAS_CIFRAS] as const;

const hoja = (encabezado: readonly string[], filas: Celda[][]): Hoja => [[...encabezado], ...filas].map((f) => f.map(celdaSegura));

const filaCompra = (f: FilaProformaApi): Celda[] => [
  rotuloViaje(f.viaje),
  f.proveedor.nombre,
  f.proveedor.pais,
  f.compra.numero,
  f.compra.numero_oc,
  ETIQUETA_ETAPA[f.compra.etapa],
  f.compra.fecha_compra,
  f.genero,
  f.mundo,
  f.linea,
  f.agrupacion_marca,
  f.marca,
  f.descripcion,
  f.modelo,
  ETIQUETA_TALLAS_PROFORMA[f.tallas],
  textoLlegada(f),
  f.unidades,
  f.moneda,
  f.costo_unitario,
  f.moneda === "USD" ? f.total : null,
  f.moneda === "PEN" ? f.total : null,
];

const celdasCifras = (c: Cifras): Celda[] => [c.compras, c.lineas, c.unidades, c.importe.USD, c.importe.PEN, c.sin_oc.unidades, c.lineas_sin_costo];

export function libroProformas(e: { agregada: ProformaAgregada; hoy: string; vista: VistaProformas; filtros: readonly (readonly [string, string])[] }): Record<string, Hoja> {
  const { agregada: a } = e;
  const notas: [string, string | null][] = [
    ["De dónde salen las compras", textoFuente(a.avisos, a.total.compras)],
    ["Costo registrado", textoAvisoCosto(a.avisos, hayLineasEnSoles(a.filas))],
  ];
  return {
    COMPRAS: hoja(COLUMNAS_COMPRAS, a.filas.map(filaCompra)),
    POR_VIAJE: hoja(COLUMNAS_POR_VIAJE, a.por_viaje.flatMap((g) => g.proveedores.map((p) => [rotuloViaje(g.viaje), p.proveedor.nombre, ...celdasCifras(p.cifras)]))),
    POR_PROVEEDOR: hoja(COLUMNAS_POR_PROVEEDOR, a.por_proveedor.map((g) => [g.proveedor.nombre, g.proveedor.pais, ...celdasCifras(g.cifras)])),
    FILTROS: hoja(
      ["Dato", "Valor"],
      [
        ["Fecha", e.hoy],
        ["Pantalla", e.vista === "interna" ? "Proforma interna" : "Compras por viaje"],
        ...e.filtros.map(([dato, valor]): Celda[] => [dato, valor]),
        ["Líneas", textoConteoLineas(a.filas.length, a.lineas_en_total)],
        ...notas.filter(([, texto]) => texto !== null),
      ],
    ),
  };
}

/** `compras-por-viaje-2026-12-23.xlsx` o `proforma-interna-2026-12-23.xlsx`. */
export const nombreArchivoProformas = (vista: VistaProformas, hoy: string): string => `${vista === "interna" ? "proforma-interna" : "compras-por-viaje"}-${hoy}.xlsx`;
