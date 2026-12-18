import type { CatalogoAgrupadoresCompra } from "@/lib/compras/agrupadores/importar";
import type { FilaCorregible } from "@/lib/compras/correcciones-importar";
import type { EstadoImportacionCompras } from "@/lib/compras/importar";
import { AGR_M8 } from "../compras.fixture";
import { estadoImportacionBase } from "../compras.estado.fixture";

/**
 * 08n · Datos de prueba de §5.0 (docs/modulos/08n-importador-corrige-en-pantalla.md). Todo inventado: marcas parecidas a «BRISA» (BRISSA,
 * BRISA KIDS, BRISOL desactivada) y CORAL MODA con un código que no sale de su nombre; el viaje 261201, los embarques EMB-261201 (entra al
 * stock en 2026-12) y EMB-261101 (2026-11) y el paquete abierto PQ-2701 de EMB-261201 con ingreso propio en 2027-01; y el archivo de 55 filas.
 * No se agrega a la siembra base: los conteos de las pruebas que ya existen no cambian.
 */

const uuid = (grupo: string, n: number) => `${grupo}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const AGR_08N = { ...AGR_M8, midValue: uuid("9", 4) };
export const MARCA_08N = { brissa: uuid("b", 81), brisaKids: uuid("b", 82), brisol: uuid("b", 83), coralModa: uuid("b", 84) };
export const PROVEEDOR_08N = { taller: uuid("5", 8) };
export const AGRUPADOR_08N = {
  viaje261201: uuid("a", 81),
  viajeCancelado: uuid("a", 82),
  emb261201: uuid("a", 91),
  emb261101: uuid("a", 92),
  embCancelado: uuid("a", 93),
  embRecibido: uuid("a", 94),
  pq2701: uuid("a", 95),
  pqCancelado: uuid("a", 96),
  pqOtro: uuid("a", 97),
};

/** Las marcas de §5.0 con la forma del estado del importador (`MarcaCompra`). */
export const marcasParecidas08n = (): EstadoImportacionCompras["marcas"] => [
  { id: MARCA_08N.brissa, codigo: "BRISSA", nombre: "BRISSA", activo: true, agrupacion_marca_id: AGR_08N.valor, conjunto_marca_id: null, modalidad_efectiva: null },
  { id: MARCA_08N.brisaKids, codigo: "BRISA_KIDS", nombre: "BRISA KIDS", activo: true, agrupacion_marca_id: AGR_08N.midValue, conjunto_marca_id: null, modalidad_efectiva: null },
  { id: MARCA_08N.brisol, codigo: "BRISOL", nombre: "BRISOL", activo: false, agrupacion_marca_id: AGR_08N.valor, conjunto_marca_id: null, modalidad_efectiva: null },
  { id: MARCA_08N.coralModa, codigo: "CORAL", nombre: "CORAL MODA", activo: true, agrupacion_marca_id: AGR_08N.valor, conjunto_marca_id: null, modalidad_efectiva: null },
];

/** El estado del importador de M8 más lo de §5.0 (marcas parecidas, MID VALUE y «Taller Lima Centro» con contacto). */
export function estado08n(): EstadoImportacionCompras {
  const base = estadoImportacionBase();
  return {
    ...base,
    marcas: [...base.marcas, ...marcasParecidas08n()],
    agrupaciones: [...base.agrupaciones, { id: AGR_08N.midValue, codigo: "MID_VALUE", nombre: "MID VALUE", activo: true }],
    proveedores: [...base.proveedores, { id: PROVEEDOR_08N.taller, nombre: "Taller Lima Centro", codigo: null, activo: true, es_intercompany: false, contacto_compras: true }],
  };
}

/** Los agrupadores de §5.0. */
export function catalogoAgrupadores08n(): CatalogoAgrupadoresCompra {
  return {
    viajes: [
      { id: AGRUPADOR_08N.viaje261201, codigo: "261201", estado: "abierto", nombre: "Viaje diciembre", fecha_inicio: "2026-12-01" },
      { id: AGRUPADOR_08N.viajeCancelado, codigo: "261202", estado: "cancelado", nombre: "Viaje cancelado", fecha_inicio: "2026-12-02" },
    ],
    embarques: [
      { id: AGRUPADOR_08N.emb261201, codigo: "EMB-261201", estado: "planificado", viaje_id: AGRUPADOR_08N.viaje261201, periodo_llegada: "2026-12", nombre: "Embarque diciembre" },
      { id: AGRUPADOR_08N.emb261101, codigo: "EMB-261101", estado: "planificado", viaje_id: null, periodo_llegada: "2026-11", nombre: "Embarque noviembre" },
      { id: AGRUPADOR_08N.embCancelado, codigo: "EMB-CANCELADO", estado: "cancelado", viaje_id: null, periodo_llegada: "2026-12", nombre: "Cancelado" },
      { id: AGRUPADOR_08N.embRecibido, codigo: "EMB-RECIBIDO", estado: "recibido", viaje_id: null, periodo_llegada: "2026-12", nombre: "Recibido" },
    ],
    paquetes: [
      { id: AGRUPADOR_08N.pq2701, codigo: "PQ-2701", embarque_id: AGRUPADOR_08N.emb261201, estado: "abierto", periodo_ingreso: "2027-01" },
      { id: AGRUPADOR_08N.pqCancelado, codigo: "PQ-CANCELADO", embarque_id: AGRUPADOR_08N.emb261201, estado: "cancelado", periodo_ingreso: null },
      { id: AGRUPADOR_08N.pqOtro, codigo: "PQ-OTRO", embarque_id: AGRUPADOR_08N.emb261101, estado: "abierto", periodo_ingreso: null },
    ],
  };
}

/** Una fila del archivo: «Proveedor Norte», ESPECIFICA, HOMBRE · URBANO · DENIM, ALFA, 500 u que llegan en 2026-12. */
export const fila08n = (p: Partial<FilaCorregible>): FilaCorregible => ({
  proveedor: "Proveedor Norte",
  fecha_compra: "2026-10-14",
  referencia: "PO-5000",
  linea_ordinal: "1",
  tipo: "ESPECIFICA",
  genero: "HOMBRE",
  mundo: "URBANO",
  linea: "DENIM",
  equivalencia: "",
  marca: "ALFA",
  agrupacion_marca: "",
  tallas: "centrales",
  unidades: "500",
  costo_unitario: "38",
  moneda: "PEN",
  llegada: "2026-12",
  entregas: "",
  recibidas: "",
  destino: "CD",
  alcance: "",
  nota: "",
  viaje: "",
  embarque: "",
  paquete: "",
  ...p,
});

/** El archivo de ejemplo de §5.0 (55 filas; la fila N es el índice N − 1). */
export function filas08n(): FilaCorregible[] {
  const filas: FilaCorregible[] = [];
  filas.push(fila08n({ referencia: "PO-5001", marca: "BRISA" })); // 1
  filas.push(fila08n({ proveedor: "Feria Sur", referencia: "PO-5002", llegada: "", entregas: "2026-12-01" })); // 2
  for (let l = 1; l <= 30; l++) filas.push(fila08n({ referencia: "PO-5003", linea_ordinal: String(l), marca: "BRISA" })); // 3 a 32
  filas.push(fila08n({ referencia: "PO-5007", mundo: "URBNO" })); // 33
  filas.push(fila08n({ referencia: "PO-5008", embarque: "EMB-NUEVO", paquete: "PQ-X", llegada: "2026-12" })); // 34
  filas.push(fila08n({ referencia: "PO-5009", llegada: "diciembre" })); // 35
  filas.push(fila08n({ referencia: "PO-5010", llegada: "", entregas: "2026-11-15;2026-12-01" })); // 36
  filas.push(fila08n({ referencia: "PO-5011", marca: "BRISSA", agrupacion_marca: "MID VALUE" })); // 37
  for (let l = 1; l <= 10; l++) filas.push(fila08n({ proveedor: "Taller Lima Centro", referencia: "PO-5004", linea_ordinal: String(l), embarque: "EMB-261201", llegada: "2026-12" })); // 38 a 47
  filas.push(fila08n({ proveedor: "Taller Lima Centro", referencia: "PO-5006", linea_ordinal: "1", embarque: "EMB-261201", llegada: "2026-11" })); // 48
  filas.push(fila08n({ proveedor: "Taller Lima Centro", referencia: "PO-5006", linea_ordinal: "2", embarque: "EMB-261201", llegada: "2026-11" })); // 49
  filas.push(fila08n({ proveedor: "Taller Lima Centro", referencia: "PO-5006", linea_ordinal: "3", embarque: "EMB-261201", llegada: "2027-01" })); // 50
  for (let l = 1; l <= 3; l++) filas.push(fila08n({ proveedor: "Feria Sur", referencia: "PO-5005", linea_ordinal: String(l), marca: "" })); // 51 a 53
  filas.push(fila08n({ referencia: "PO-5012", marca: "BRISAA", embarque: "EMB-NADA" })); // 54
  filas.push(fila08n({ referencia: "PO-5013", fecha_compra: "2026-12-10", llegada: "2026-01-27" })); // 55
  return filas;
}
