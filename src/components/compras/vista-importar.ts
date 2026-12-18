import { claveProveedor } from "@/lib/compras/proveedores";
import type { AccionOcImportacion, MotivoOcImportacion, MotivoOmisionCompra, ProveedorPorResolverApi, ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { textoParecido } from "@/components/proveedores/vista-proveedores";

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
  proveedor_sin_contacto: "El proveedor no tiene un contacto con teléfono y correo",
  proveedor_no_registrado: "El proveedor no está en Proveedores",
  resolucion_invalida: "El proveedor elegido ya no existe o está inactivo",
  correccion_invalida: "La corrección hecha aquí ya no vale: vuelve a corregir",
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

// ─── 08k (§3.4 y §4.6): proveedores por resolver ───

/** Una resolución de la pantalla: para este nombre del archivo, usar este proveedor (elegido entre los parecidos, otro activo o creado ahí). */
export type ResolucionImportacion = { nombre: string; proveedor: { id: string; nombre: string } };

/** Motivos de omisión que se resuelven en el bloque «Proveedores por resolver». */
export const MOTIVOS_PROVEEDOR_POR_RESOLVER: ReadonlySet<MotivoOmisionCompra> = new Set(["proveedor_no_registrado", "proveedor_sin_contacto", "resolucion_invalida"]);

/** La lista con la resolución de `nombre` puesta (o reemplazada), comparando como la API (`claveProveedor`). */
export function conResolucion(lista: readonly ResolucionImportacion[], nombre: string, proveedor: { id: string; nombre: string }): ResolucionImportacion[] {
  const clave = claveProveedor(nombre);
  return [...lista.filter((r) => claveProveedor(r.nombre) !== clave), { nombre, proveedor: { id: proveedor.id, nombre: proveedor.nombre } }];
}

/** La lista sin la resolución de `nombre` («Cambiar»). */
export const sinResolucion = (lista: readonly ResolucionImportacion[], nombre: string): ResolucionImportacion[] => lista.filter((r) => claveProveedor(r.nombre) !== claveProveedor(nombre));

/** Lo que viaja en el cuerpo (`resoluciones_proveedor`); sin resoluciones no viaja. */
export const cuerpoResoluciones = (lista: readonly ResolucionImportacion[]): { nombre: string; proveedor_id: string }[] | undefined =>
  lista.length === 0 ? undefined : lista.map((r) => ({ nombre: r.nombre, proveedor_id: r.proveedor.id }));

/** Las resoluciones entran en la firma de la previsualización: cambiarlas obliga a previsualizar de nuevo antes de aplicar. */
export const firmaResoluciones = (lista: readonly ResolucionImportacion[]): string =>
  lista
    .map((r) => `${claveProveedor(r.nombre)}=${r.proveedor.id}`)
    .sort()
    .join(";");

/** Las resoluciones cuyo nombre ya no está por resolver: «Se usará Proveedor Norte», con [Cambiar]. */
export function resolucionesHechas(lista: readonly ResolucionImportacion[], porResolver: readonly Pick<ProveedorPorResolverApi, "nombre">[]): ResolucionImportacion[] {
  const pendientes = new Set(porResolver.map((p) => claveProveedor(p.nombre)));
  return lista.filter((r) => !pendientes.has(claveProveedor(r.nombre)));
}

/** Filas que quedan fuera por proveedores sin resolver. */
export const filasPorResolver = (porResolver: readonly Pick<ProveedorPorResolverApi, "filas">[]): number => porResolver.reduce((a, p) => a + p.filas, 0);

/** «Hay 3 proveedores por resolver: sus 18 filas no se importan todavía.» (o en singular). */
export function textoPorResolver(porResolver: readonly Pick<ProveedorPorResolverApi, "filas">[]): string {
  const n = porResolver.length;
  const filas = filasPorResolver(porResolver);
  const sujeto = n === 1 ? "Hay 1 proveedor por resolver" : `Hay ${n} proveedores por resolver`;
  const filasTxt = filas === 1 ? "su fila no se importa todavía" : `sus ${filas} filas no se importan todavía`;
  return `${sujeto}: ${filasTxt}.`;
}

export const TEXTO_TODOS_RESUELTOS = "Todos los proveedores están resueltos.";

/** El rótulo de «Aplicar» con filas pendientes por proveedor: «Aplicar · 18 filas quedan fuera por proveedores sin resolver». */
export function textoAplicar(porResolver: readonly Pick<ProveedorPorResolverApi, "filas">[]): string {
  const filas = filasPorResolver(porResolver);
  if (filas === 0) return "Aplicar";
  return `Aplicar · ${filas === 1 ? "1 fila queda fuera" : `${filas} filas quedan fuera`} por proveedores sin resolver`;
}

/** El título de cada tarjeta. */
export function tituloPorResolver(p: Pick<ProveedorPorResolverApi, "nombre" | "filas" | "motivo" | "proveedor">): string {
  const filas = p.filas === 1 ? "1 fila" : `${p.filas} filas`;
  if (p.motivo === "no_registrado") return `«${p.nombre}» no existe en Proveedores · ${filas}`;
  const nombre = p.proveedor?.nombre ?? p.nombre;
  const desde = p.proveedor && claveProveedor(p.proveedor.nombre) !== claveProveedor(p.nombre) ? `«${p.nombre}» → ` : "";
  return `${desde}${nombre} no tiene un contacto con teléfono y correo · ${filas}`;
}

/** Una opción de «¿Quisiste decir…?»: el texto del parecido y «sin contacto» si no sirve para compras. */
export const textoOpcionParecido = (p: ProveedorPorResolverApi["parecidos"][number]): string => `${textoParecido(p)}${p.contacto_compras ? "" : " · sin contacto"}`;

// ─── Foco tras una resolución (§4.1, QA 08k) ───

/**
 * La tarjeta adonde va el foco cuando vuelve la vista previa tras resolver `resuelto` (`null`: «Volver a previsualizar», sin tarjeta). Es la
 * siguiente por resolver en el orden que tenía la lista antes (`antes`): la primera de `ahora` cuya posición anterior es igual o posterior a
 * la de la resuelta (si la misma tarjeta sigue, p. ej. tras «Cambiar», es ella); si no hay ninguna después, la primera de `ahora`. Compara
 * como la API (`claveProveedor`). Devuelve el nombre tal como viene en `ahora`, o `null` si no queda nada por resolver.
 */
export function siguientePorResolver(antes: readonly string[], resuelto: string | null, ahora: readonly string[]): string | null {
  if (ahora.length === 0) return null;
  const posicionAntes = new Map(antes.map((n, i) => [claveProveedor(n), i]));
  const desde = resuelto === null ? -1 : (posicionAntes.get(claveProveedor(resuelto)) ?? -1);
  return ahora.find((n) => (posicionAntes.get(claveProveedor(n)) ?? Number.POSITIVE_INFINITY) >= desde) ?? ahora[0];
}

/**
 * Qué hacer con el foco tras una resolución, en cada pintada (`ImportarCompras`):
 *  - `contenedor`: mientras recalcula (o si falló y no hay vista previa), si el foco se perdió (cayó a `<body>`, a un nodo desmontado o a un
 *    botón deshabilitado), va al contenedor estable de la vista previa (`tabIndex=-1`, `aria-busy`);
 *  - `destino`: volvió la vista previa y el foco sigue en el contenedor o perdido: va a la tarjeta siguiente, al encabezado del bloque o al
 *    resumen de la vista previa (lo elige `siguientePorResolver` y lo que haya en pantalla);
 *  - `nada`: no hay una resolución pendiente o la persona ya movió el foco a otra parte.
 */
export function accionFocoImportador(e: { pendiente: boolean; ocupado: boolean; hayVistaPrevia: boolean; focoPerdido: boolean; focoEnContenedor: boolean }): "contenedor" | "destino" | "nada" {
  if (!e.pendiente) return "nada";
  if (e.ocupado || !e.hayVistaPrevia) return e.focoPerdido ? "contenedor" : "nada";
  return e.focoPerdido || e.focoEnContenedor ? "destino" : "nada";
}

/**
 * R9 (pantalla) y R18 de la 08n: compara lo aplicado con lo que mostraba la vista previa. Aplicar vuelve a evaluar con el estado fresco, en
 * los dos sentidos:
 *  - filas que la vista previa dejaba fuera y que entraron. Si su motivo era de proveedor (alguien completó el contacto entretanto), «Se
 *    importaron 4 filas más de las que mostraba la vista previa: el proveedor completó su contacto entretanto.»; si era cualquier otro (08n:
 *    alguien creó la marca, el viaje o el embarque, o activó lo que faltaba), «Se importaron 2 filas más de las que mostraba la vista previa:
 *    lo que les faltaba se creó o se corrigió entretanto.»;
 *  - filas que la vista previa dejaba entrar y quedaron fuera: «Quedaron fuera 2 filas que la vista previa dejaba entrar: <motivo> (2).»
 * Vacío si coinciden.
 */
export function compararAplicadoConPrevisto(previsto: Pick<ReporteImportacionComprasApi, "omitidas">, aplicado: Pick<ReporteImportacionComprasApi, "omitidas">): string[] {
  const antes = new Map(previsto.omitidas.map((o) => [o.fila, o.motivo]));
  const despues = new Map(aplicado.omitidas.map((o) => [o.fila, o.motivo]));
  const entraron = [...antes].filter(([fila]) => !despues.has(fila));
  const mas = entraron.filter(([, motivo]) => MOTIVOS_PROVEEDOR_POR_RESOLVER.has(motivo)).length;
  const masOtras = entraron.length - mas;
  const menos = [...despues].filter(([fila]) => !antes.has(fila));
  const textos: string[] = [];
  if (mas > 0) textos.push(`Se importaron ${mas === 1 ? "1 fila más" : `${mas} filas más`} de las que mostraba la vista previa: el proveedor completó su contacto entretanto.`);
  if (masOtras > 0) textos.push(`Se importaron ${masOtras === 1 ? "1 fila más" : `${masOtras} filas más`} de las que mostraba la vista previa: lo que les faltaba se creó o se corrigió entretanto.`);
  if (menos.length > 0) {
    const porMotivo = new Map<MotivoOmisionCompra, number>();
    for (const [, motivo] of menos) porMotivo.set(motivo, (porMotivo.get(motivo) ?? 0) + 1);
    const detalle = [...porMotivo].map(([m, n]) => `${ETIQUETA_MOTIVO_OMISION_COMPRA[m]} (${n})`).join("; ");
    textos.push(`Quedaron fuera ${menos.length === 1 ? "1 fila" : `${menos.length} filas`} que la vista previa dejaba entrar: ${detalle}.`);
  }
  return textos;
}
