import type { AccionOcImportacion, MotivoOcImportacion, MotivoOmisionCompra } from "@/lib/compras/tipos-api";

/**
 * Motivos por los que el importador de compras omite una fila (ficha 08 §4.7 y §0.13), en castellano llano. El tipo `Record` obliga a
 * cubrir todos: si el contrato suma uno, la compilación avisa. El orden de las claves es el orden de los chips de filtro del reporte.
 */
export const ETIQUETA_MOTIVO_OMISION_COMPRA: Record<MotivoOmisionCompra, string> = {
  proveedor_requerido: "Falta el proveedor",
  proveedor_largo: "Proveedor demasiado largo",
  referencia_requerida: "Falta la referencia",
  referencia_larga: "Referencia demasiado larga",
  linea_requerida: "Falta el número de línea",
  linea_repetida: "Línea repetida en el archivo",
  cabecera_inconsistente: "Cabecera inconsistente",
  fecha_requerida: "Falta la fecha de la compra",
  fecha_invalida: "Fecha inválida",
  tipo_invalido: "Tipo inválido",
  tipo_no_disponible: "Tipo no disponible todavía",
  fila_total: "Fila de totales",
  genero_vacio: "Género vacío",
  genero_desconocido: "Género desconocido",
  genero_inactivo: "Género inactivo",
  mundo_vacio: "Mundo vacío",
  mundo_desconocido: "Mundo desconocido",
  mundo_inactivo: "Mundo inactivo",
  linea_vacia: "Línea vacía",
  linea_desconocida: "Línea desconocida",
  linea_inactiva: "Línea inactiva",
  gml_inexistente: "Género-mundo-línea inexistente",
  gml_inactivo: "Género-mundo-línea inactivo",
  gml_requerido: "Falta género, mundo y línea",
  equivalencia_desconocida: "Equivalencia desconocida",
  equivalencia_requiere_gmle: "La equivalencia exige un nodo abierto a equivalencias",
  equivalencia_de_otro_nodo: "La equivalencia es de otro nodo",
  marca_desconocida: "Marca desconocida",
  marca_inactiva: "Marca inactiva",
  marca_y_agrupacion: "Marca y agrupación a la vez",
  sin_marca_ni_agrupacion: "Falta la marca o la agrupación",
  agrupacion_desconocida: "Agrupación de marca desconocida",
  modalidad_no_barrer: "La marca no es al barrer",
  alcance_invalido: "Alcance inválido",
  alcance_vacio: "El alcance deja el lote sin GML",
  tallas_invalida: "Tallas inválidas",
  unidades_invalida: "Unidades inválidas",
  costo_invalido: "Costo inválido",
  moneda_invalida: "Moneda inválida",
  llegada_invalida: "Llegada inválida",
  entregas_invalidas: "Entregas inválidas",
  recibidas_invalida: "Unidades recibidas inválidas",
  destino_desconocido: "Destino desconocido",
  proveedor_inactivo: "Proveedor desactivado",
  cambiada_requiere_edicion: "Línea cambiada: hay que cancelar y reimportar",
  compra_no_borrador: "La compra ya está confirmada o es de otra persona",
  compra_con_oc: "La compra ya tiene la OC emitida: agrégala desde el detalle de la compra, con motivo",
  compra_en_aprobacion: "La compra está en aprobación: devuélvela a negociación para agregarle líneas",
  sin_reparto: "Lote sin reparto vigente",
  mezcla_sin_filas: "Lote de varias marcas sin filas",
  mezcla_no_suma_100: "La mezcla no suma 100 %",
  // Columnas VIAJE, EMBARQUE y PAQUETE (ficha 08b, §3.9): el importador no crea agrupadores.
  viaje_desconocido: "El viaje no existe",
  viaje_cancelado: "El viaje está cancelado",
  embarque_desconocido: "El embarque no existe",
  embarque_no_editable: "El embarque está cancelado o recibido",
  paquete_desconocido: "El paquete no existe o no es de ese embarque",
  paquete_sin_embarque: "Indicaste paquete pero no embarque",
  llegada_distinta_del_embarque: "La llegada cae en otro mes que el embarque",
  entregas_con_embarque: "Con embarque, la línea lleva una sola entrega",
};

/**
 * Por qué la OC de una compra del archivo no se aplicó (columna `OC`, ficha 08b-1b §3.7). La compra y sus líneas siguen su regla: solo la
 * OC queda fuera. El `Record` obliga a cubrir cada motivo del contrato.
 */
export const ETIQUETA_MOTIVO_OC: Record<MotivoOcImportacion, string> = {
  oc_repetida: "Esa OC ya está en otra compra de este proveedor",
  oc_distinta_en_compra: "Las filas de la compra traen OC distintas",
  oc_no_editable: "La compra está cancelada o no es tuya: su OC no se edita desde el archivo",
  oc_invalida: "La OC no tiene un formato válido",
  oc_cambio: "Otra persona cambió la OC mientras importabas",
  oc_no_aplicada: "La OC no se llegó a guardar: reimporta el archivo para completarla",
};

/** Qué pasó con la OC de una compra, antes y después de aplicar. */
export const ETIQUETA_ACCION_OC: Record<AccionOcImportacion, { previsto: string; aplicado: string; tono: "exito" | "neutro" | "alerta" }> = {
  registrada: { previsto: "Se registrará", aplicado: "Registrada", tono: "exito" },
  cambiada: { previsto: "Se cambiará", aplicado: "Cambiada", tono: "exito" },
  sin_cambio: { previsto: "Sin cambio", aplicado: "Sin cambio", tono: "neutro" },
  omitida: { previsto: "No se aplica", aplicado: "No se aplicó", tono: "alerta" },
};

/** Cuántas OC del reporte se aplican (registradas o cambiadas), no cambian o se omiten. `aplicables` suma registradas y cambiadas. */
export function totalesOc(filas: readonly { accion: AccionOcImportacion }[]): { registradas: number; cambiadas: number; sinCambio: number; omitidas: number; aplicables: number } {
  const n = (a: AccionOcImportacion) => filas.filter((f) => f.accion === a).length;
  return { registradas: n("registrada"), cambiadas: n("cambiada"), sinCambio: n("sin_cambio"), omitidas: n("omitida"), aplicables: n("registrada") + n("cambiada") };
}
