import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { nombreBase } from "@/lib/arbol/leer-archivo";
import { PATRON_CODIGO_AGRUPADOR } from "@/lib/compras/agrupadores/tipos";
import { celdaReversible, COLUMNAS_PAGOS_ARCHIVO, ENCABEZADOS_PAGOS_ARCHIVO, HOJA_PAGOS_ARCHIVO, type HojaPagosLeida } from "@/lib/compras/hoja-pagos-archivo";
import { claveProveedor } from "@/lib/compras/proveedores";
import type { CampoArchivoCompra, CeldaCorregidaApi } from "@/lib/compras/tipos-api";
import { celdaSegura } from "@/lib/mesa/excel";
import type { Hoja } from "@/lib/proyeccion/excel";
import type { ArchivoImportacion, CampoImportador, Mapeo } from "@/components/importador/tipos";
import type { CampoCompra } from "./use-importar-compras";

/**
 * «Descargar archivo corregido» (ficha 08n §4.5, I7): el archivo subido con las celdas que el servidor dice que reescribió en la vista previa
 * vigente (`celdas_corregidas`), nunca con una corrección calculada en el cliente. Puro (`libroCorregido`) más la descarga con SheetJS bajo
 * demanda (`descargarArchivoCorregido`).
 *  - Mismas columnas del archivo; si una celda reescrita no tiene columna (unas entregas en varias partes sin ENTREGAS, un PAQUETE elegido, la
 *    MARCA de una línea vieja por agrupación), se agrega con el encabezado de la plantilla (salvo que el valor nuevo sea vacío: no hace falta).
 *  - Una columna final `CORRECCIONES` dice qué cambió en cada fila («MARCA: BRISA → BRISSA; ENTREGAS: 2026-12-01 → 2026-12:500»). El importador
 *    la ignora (no está en `CAMPOS_COMPRAS`). Si el archivo ya la traía (un archivo corregido que se vuelve a corregir), una fila con cambios
 *    nuevos la reemplaza y las demás la conservan.
 *  - Lo que viene de la base (los valores nuevos y el texto de CORRECCIONES) va con `celdaSegura` (B4): un nombre que empieza por `=`, `+`, `-`
 *    o `@` no se lee como fórmula. Salvo los códigos de VIAJE, EMBARQUE y PAQUETE que cumplen `^[A-Z0-9-]{1,30}$` (QA H6): un código que
 *    empieza por `-` no es una fórmula y, con el apóstrofo, no se reconocería al reimportar el archivo (R9).
 */

export const COLUMNA_CORRECCIONES = "CORRECCIONES";

const CAMPOS_CODIGO: readonly CampoArchivoCompra[] = ["viaje", "embarque", "paquete"];

/** El valor nuevo de una celda: con `celdaSegura`, salvo un código de agrupador válido (va tal cual: `-` no abre una fórmula sin `=`). */
export function valorCeldaCorregida(campo: CampoArchivoCompra, valor: string): string {
  if (CAMPOS_CODIGO.includes(campo) && PATRON_CODIGO_AGRUPADOR.test(valor)) return valor;
  return String(celdaSegura(valor));
}

/** `<archivo>-corregido.xlsx`. */
export const nombreArchivoCorregido = (nombre: string): string => `${nombreBase(nombre)}-corregido.xlsx`;

export function libroCorregido({
  archivo,
  mapeo,
  campos,
  celdas,
}: {
  archivo: Pick<ArchivoImportacion, "columnas" | "filas">;
  mapeo: Mapeo<CampoCompra>;
  campos: readonly CampoImportador<CampoCompra>[];
  celdas: readonly CeldaCorregidaApi[];
}): Hoja {
  const columnas = [...archivo.columnas];
  /** Campo → columna del archivo (la mapeada o la que se agrega). */
  const columnaDe = new Map<string, string>();
  for (const c of campos) if (mapeo[c.campo]) columnaDe.set(c.campo, mapeo[c.campo]);
  const porFila = new Map<number, CeldaCorregidaApi[]>();
  for (const c of celdas) {
    if (!columnaDe.has(c.campo)) {
      if (c.valor === "") continue;
      const encabezado = campos.find((x) => x.campo === c.campo)?.alias[0] ?? c.campo.toUpperCase();
      columnaDe.set(c.campo, encabezado);
      if (!columnas.includes(encabezado)) columnas.push(encabezado);
    }
    porFila.set(c.fila, [...(porFila.get(c.fila) ?? []), c]);
  }
  const traiaCorrecciones = columnas.includes(COLUMNA_CORRECCIONES);
  if (!traiaCorrecciones) columnas.push(COLUMNA_CORRECCIONES);

  const filas: Hoja = archivo.filas.map((original, i) => {
    const cambios = porFila.get(i + 1) ?? [];
    const fila: Record<string, string> = { ...original };
    const notas: string[] = [];
    for (const c of cambios) {
      const col = columnaDe.get(c.campo);
      if (!col) continue;
      const antes = original[col] ?? "";
      if (antes === c.valor) continue;
      fila[col] = valorCeldaCorregida(c.campo, c.valor);
      notas.push(`${col}: ${antes === "" ? "(vacía)" : antes} → ${c.valor === "" ? "(vacía)" : c.valor}`);
    }
    if (notas.length > 0) fila[COLUMNA_CORRECCIONES] = String(celdaSegura(notas.join("; ")));
    else if (!traiaCorrecciones) fila[COLUMNA_CORRECCIONES] = "";
    return columnas.map((col) => fila[col] ?? "");
  });
  return [columnas, ...filas];
}

/**
 * 08p E2: la hoja `PAGOS` del archivo, tal como se leyó, para el libro corregido (sin ella, al volver a subirlo se perdería la forma de pago). Un
 * proveedor resuelto en pantalla lleva su nombre nuevo, igual que en la hoja de compras: así las dos siguen siendo la misma compra. `null` si el
 * archivo no trae pagos.
 */
export function hojaPagosCorregida(pagos: HojaPagosLeida | null, resoluciones: readonly { nombre: string; proveedor: string }[]): Hoja | null {
  if (pagos === null || pagos.conDatos === 0) return null;
  const nuevo = new Map(resoluciones.map((r) => [claveProveedor(r.nombre), r.proveedor]));
  const filas = pagos.filas.filter((f) => Object.values(f).some((v) => v !== ""));
  return [
    [...ENCABEZADOS_PAGOS_ARCHIVO],
    ...filas.map((f) =>
      COLUMNAS_PAGOS_ARCHIVO.map(({ campo }) => {
        if (campo === "monto") return /^\d+(\.\d+)?$/.test(f.monto) ? Number(f.monto) : celdaReversible(f.monto);
        return celdaReversible(campo === "proveedor" ? (nuevo.get(claveProveedor(f.proveedor)) ?? f.proveedor) : f[campo]);
      }),
    ),
  ];
}

/** Arma el libro corregido y lo descarga (SheetJS se carga bajo demanda, como la plantilla). La hoja conserva el nombre de la del archivo. */
export async function descargarArchivoCorregido(args: {
  archivo: Pick<ArchivoImportacion, "nombre" | "columnas" | "filas" | "hoja">;
  mapeo: Mapeo<CampoCompra>;
  campos: readonly CampoImportador<CampoCompra>[];
  celdas: readonly CeldaCorregidaApi[];
  pagos?: HojaPagosLeida | null;
  resoluciones?: readonly { nombre: string; proveedor: string }[];
}): Promise<void> {
  const hoja = libroCorregido(args);
  const pagos = hojaPagosCorregida(args.pagos ?? null, args.resoluciones ?? []);
  await descargarLibro({ [args.archivo.hoja ?? "COMPRAS"]: hoja, ...(pagos ? { [HOJA_PAGOS_ARCHIVO]: pagos } : {}) }, nombreArchivoCorregido(args.archivo.nombre));
}
