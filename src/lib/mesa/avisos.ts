import type { AvisoMesa, CodigoAvisoMesa } from "./tipos-api";

/**
 * Avisos de la mesa (ficha 07j, §5.12) y los mensajes de error que ve el usuario (§3.5). Ningún texto lleva años ni nombres de tienda fijos:
 * `{Y}`, `{Y+1}` y `{apertura}` se rellenan al armar el texto (prueba estática). Puro.
 */

export type ContextoTexto = { anio: number; apertura?: string | null };

const NIVEL: Record<CodigoAvisoMesa, "info" | "atencion"> = {
  anualizada: "info",
  tienda_nueva: "info",
  ritmo_acotado: "info",
  sin_dato: "info",
  crecimiento_alto: "atencion",
  posible_quiebre: "atencion",
  temporadas_mezcladas: "info",
  sin_temporada: "info",
  mundos_mezclados: "atencion",
  gml_inactivo: "info",
  luis_grupo: "info",
  luis_no_consta_aperturas: "info",
  corrida_anterior: "info",
  ajustes_de_otra_corrida: "info",
  aperturas_cambiaron: "info",
  mix_no_suma: "atencion",
  otras_gml_grande: "info",
  lamina_chica: "info",
  bloques_distintos: "atencion",
  mix_normalizado: "info",
  cargas_cambiaron: "atencion",
  pesos_de_vector2: "info",
  tienda_cierra: "info",
  historia_incompleta: "info",
  grupo_gmle_por_definir: "info",
  lamina_por_resolver: "atencion",
  cambios_sin_aprobar: "atencion",
  sin_corrida_motor: "atencion",
  gml_sin_lamina: "atencion",
  gml_agregados_a_otras: "info",
  mesa_sin_laminas: "atencion",
  mes_nuevo: "atencion",
  ajustes_otra_composicion: "atencion",
  importada_claudio_prototipo: "info",
};

const ap = (c: ContextoTexto): string => c.apertura ?? "la apertura";

function textoBase(codigo: CodigoAvisoMesa, c: ContextoTexto, extra: string | undefined): string {
  const y = c.anio;
  const y1 = c.anio + 1;
  switch (codigo) {
    case "anualizada":
      return `Poca venta en la ventana de ${y - 1}: el ${y1} sale de la venta reciente anualizada con el peso de la red.`;
    case "tienda_nueva":
      return `Tienda nueva: sin ${y - 1} completo, su resto de año y su ${y1} salen de su venta reciente.`;
    case "ritmo_acotado":
      return "El ritmo quedó en el límite permitido (muy alto o muy bajo).";
    case "sin_dato":
      return "Sin venta suficiente para proyectar esta tienda.";
    case "crecimiento_alto":
      return `El ${y1} de tiendas crece más de 50 % sobre el cierre de ${y}: revisa si entró una marca nueva en ${y - 1}–${y}.`;
    case "posible_quiebre":
      return "La caída puede ser falta de stock: el motor no ve el stock.";
    case "temporadas_mezcladas":
      return "La línea mezcla equivalencias de varias temporadas: se proyecta con la de más venta.";
    case "sin_temporada":
      return "La línea no tiene temporada: se proyecta como todo el año.";
    case "mundos_mezclados":
      return "La lámina mezcla GML de dos mundos: se separan con «Dividir».";
    case "gml_inactivo":
      return `Un GML de la lámina está desactivado en el árbol: no suma${extra ? ` (${extra})` : ""}.`;
    case "luis_grupo":
      return `El plan comercial agrupa ${extra ?? "esta lámina junto con otras"}: su cifra es referencia del grupo.`;
    case "luis_no_consta_aperturas":
      return `No consta si el ${y1} del plan comercial trae ${ap(c)}: se compara tal cual.`;
    case "corrida_anterior":
      return `Esta lámina se aprobó con la corrida de ${extra ?? "otro mes"}.`;
    case "ajustes_de_otra_corrida":
      return `Los ajustes guardados son de la corrida de ${extra ?? "otro mes"}.`;
    case "aperturas_cambiaron":
      return `Vector2 de ${ap(c)} cambió desde la aprobación: la aprobación conserva su cifra.`;
    case "mix_no_suma":
      return `El mix suma ${extra ?? "distinto de 100"} %: se puede guardar, pero no aprobar.`;
    case "otras_gml_grande":
      return `Un GML de «Otras» vendió mucho en ${y - 1}${extra ? ` (${extra})` : ""}: quizá merece su propia lámina.`;
    case "lamina_chica":
      return `La lámina vendió poco en ${y - 1}: quizá va mejor en «Otras líneas menores».`;
    case "bloques_distintos":
      return "Las tiendas de la corrida y las de la proyección no coinciden: recalcula una u otra antes de escribir.";
    case "mix_normalizado":
      return `Las fijadas sumaban ${extra ?? "más de 100"} %: se normalizaron como en el prototipo.`;
    case "cargas_cambiaron":
      return `Se volvió a publicar ${extra ?? "un mes"}: recalcular el motor.`;
    case "pesos_de_vector2":
      return "Aprobación importada de varios GML: el reparto entre GML sale de Vector2 al importar.";
    case "tienda_cierra":
      return `${extra ?? "Una tienda"} cierra en ${y1}: se muestra aparte y no suma en tiendas actuales.`;
    case "historia_incompleta":
      return `Faltan meses publicados de ${extra ?? "años anteriores"}: esa historia sale «—».`;
    case "grupo_gmle_por_definir":
      return "Los grupos de GMLE importados están por definir: se definen y se editan en una entrega posterior.";
    case "lamina_por_resolver":
      return "Mezcla GML de dos mundos sin resolver: no se podrá escribir hasta dividirla o marcar el GML mal clasificado.";
    case "cambios_sin_aprobar":
      return "Hay ajustes guardados después de la aprobación: se escribe la aprobación vigente.";
    case "sin_corrida_motor":
      return `Todavía no hay una corrida del motor por tienda con la venta de Vector2 para ${y}.`;
    case "gml_sin_lamina":
      return `${extra ?? "Algunos"} GML con venta no están en ninguna lámina y no deberían: su «Otras líneas menores» está aprobada o siguen atados a una lámina retirada. Agrégalos a mano a una lámina activa.`;
    case "gml_agregados_a_otras":
      return extra === "1" ? "1 GML nuevo agregado a Otras líneas menores." : `${extra ?? "Algunos"} GML nuevos agregados a Otras líneas menores.`;
    case "mesa_sin_laminas":
      return "La mesa todavía no tiene láminas: el admin debe crearlas o importarlas.";
    case "mes_nuevo":
      return `Hay un mes nuevo publicado${extra ? ` (${extra})` : ""}: recalcular el motor.`;
    case "ajustes_otra_composicion":
      return `Los ajustes${extra ? ` ${extra}` : ""} se guardaron con otros GML: revísalos antes de aprobar.`;
    case "importada_claudio_prototipo":
      return `Se aprobó con el motor del prototipo; las tiendas que no se ajustaron se repartieron con el de Vector2${extra ? ` de ${extra}` : ""} para cuadrar con lo aprobado.`;
  }
}

export function aviso(codigo: CodigoAvisoMesa, c: ContextoTexto, extra?: string): AvisoMesa {
  return { codigo, texto: textoBase(codigo, c, extra), nivel: NIVEL[codigo] };
}

/** Avisos únicos por código (el primero manda). */
export function unicos(avisos: readonly AvisoMesa[]): AvisoMesa[] {
  const vistos = new Set<string>();
  return avisos.filter((a) => (vistos.has(a.codigo) ? false : (vistos.add(a.codigo), true)));
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** `aaaa-mm` → «nov-26». */
export function mesCorto(periodo: string): string {
  const m = Number(periodo.slice(5, 7));
  return `${MESES[m - 1] ?? periodo.slice(5, 7)}-${periodo.slice(2, 4)}`;
}

// ─── Errores (§3.5) ───

export const MENSAJES = {
  fuente_requerida: (c: ContextoTexto) => `Elige de dónde sale la cifra de ${c.anio} y la de ${c.anio + 1}.`,
  apertura_requerida: (c: ContextoTexto) => `Escribe la cifra de ${ap(c)} ${c.anio + 1}: no hay Vector2 de donde tomarla.`,
  anio_solo_lectura: (c: ContextoTexto) => `La mesa de ${c.anio} quedó cerrada al publicarse enero de ${c.anio + 1}: solo se puede consultar y escribir lo aprobado.`,
  parametros_solo_admin: "Solo un admin puede recalcular el motor con otros parámetros. Puedes recalcular con los vigentes.",
  valor_manual_requerido: "Escribe la otra cifra.",
  nota_requerida: "Con otra cifra (o al retirar) la nota es obligatoria: al menos 10 caracteres.",
  mix_invalido: (suma: number, fijadas: number) =>
    `El mix suma ${suma.toLocaleString("es-PE", { maximumFractionDigits: 1 })} %: debe sumar 100 %. Las agrupaciones que fijaste suman ${fijadas.toLocaleString("es-PE", { maximumFractionDigits: 1 })} %.`,
  lamina_cambio: (nombre: string | null, hora: string | null) =>
    `${nombre ?? "Otra persona"} guardó esta lámina${hora ? ` a las ${hora}` : ""}. Recarga para ver sus cambios (perderás los tuyos).`,
  fuentes_cambiaron: "Las cifras cambiaron mientras mirabas (otra corrida del motor o un cambio en Vector2). Revisa y vuelve a aprobar.",
  luis_no_elegible: (otras: string) => `El plan comercial agrupa esta lámina con ${otras}: su cifra es referencia del grupo, no se puede elegir.`,
  sin_corrida: "No hay corrida del motor por tienda para el último mes publicado: pulsa “Recalcular el motor”.",
  corrida_distinta: "El motor cambió de corrida mientras mirabas: se recargó la lámina con la corrida vigente. Revisa las cifras y vuelve a guardar.",
  sin_aprobacion: "Esta lámina no tiene una aprobación vigente que retirar.",
  tienda_no_editable: "Esa tienda no se puede ajustar en esta lámina (el cierre de una apertura o una tienda fuera de los bloques).",
  valor_invalido: "Algún valor no es válido para esta lámina.",
  lamina_no_encontrada: "Esa lámina no existe o está retirada.",
  proyeccion_no_encontrada: "La proyección elegida no existe.",
  proyeccion_no_editable: "Solo se mira el Vector2 de una proyección en trabajo; el de una cerrada se consulta en Proyección.",
  sin_mes: "Todavía no hay meses publicados en Venta y stock.",
  mes_faltante: (meses: string) => `Faltan meses publicados en Venta y stock (${meses}): publícalos antes de recalcular el motor.`,
  ventana_incompleta: "Todavía no hay meses suficientes en el año para las ventanas del motor: espera a que se publique el mes que falta.",
  sin_venta: "No hay venta publicada de tiendas para correr el motor.",
  calculo_en_curso: "Hay otro cálculo de la mesa en marcha (motor, catálogo, importación, una lámina propia o la aprobación de una «Otras»): espera unos segundos y vuelve a intentarlo.",
  vista_previa_distinta: "Los datos cambiaron desde la vista previa: vuelve a revisarla antes de importar.",
  usuarios_sin_perfil: "Asigna un perfil a cada usuario del prototipo antes de importar.",
  destino_invalido: (gml: string) => `El destino del GML mal clasificado «${gml}» debe ser otro GML de la misma lámina.`,
  solo_admin_activo: "Solo un admin puede retirar o reactivar una lámina.",
  lamina_en_uso: "Ya hay una lámina activa con ese título (o una «Otras líneas menores» activa del mismo género): retírala antes de reactivar esta.",
  nada_nuevo: "No había nada nuevo que importar.",
  perfil_no_valido: "Tu usuario no puede decidir en la mesa (perfil inactivo o sin rol admin o planner). Pide a un admin que lo revise.",
  composicion_cambio: "Los GML de la lámina cambiaron mientras la mirabas. Recarga para ver su composición actual.",
  // ─── E1c · catálogo, «Darle lámina propia» e importación de decisiones ───
  sin_corrida_catalogo: "Recalcula el motor antes de crear las láminas: el catálogo usa la venta de la corrida vigente.",
  sin_corrida_importar: "Recalcula el motor antes de importar: las tiendas no ajustadas se reparten con la corrida vigente.",
  vista_previa_distinta_catalogo: "La venta, el árbol o las láminas cambiaron desde la vista previa: vuelve a revisarla.",
  conflicto_reintentar: "Otra persona cambió las láminas a la vez: vuelve a intentarlo.",
  demasiado_grande_catalogo: (n: number) => `El catálogo crearía ${n} láminas propias de una vez (máximo 2 000): sube el umbral para crear menos.`,
  catalogo_repetido: "No había láminas nuevas que crear.",
  deshacer_repetido: "No había láminas del catálogo que deshacer.",
  sin_catalogo: "Crea las láminas desde Vector2 primero.",
  archivo_datos_json: "Este archivo es el datos.json del prototipo: ya no se importa. Sube el archivo de decisiones.",
  archivo_sin_anio: "El archivo no dice de qué año son las decisiones.",
  archivo_anios_mezclados: "Las decisiones del archivo son de años distintos: sube un archivo de un solo año.",
  corrida_cambio_importar: "El motor se recalculó desde la vista previa: vuelve a previsualizar antes de importar (las tiendas no ajustadas se reparten con la corrida vigente).",
  mal_clasificado_no_movible: (gml: string) =>
    `«${gml}» no se puede mover como mal clasificado: está en una lámina con versiones (o es el GML de otra decisión). Quítalo de la asignación o resuélvelo en la mesa.`,
  perfil_importado_no_valido: "El perfil asignado a ese usuario del prototipo no puede decidir en la mesa (inactivo o sin rol admin o planner).",
  importacion_error_base: "No se pudo registrar por un error de la base: vuelve a importar el mismo archivo para completar lo que falta.",
  no_es_otras: "Solo se le da lámina propia a un GML de una Otras líneas menores: para mover GML entre láminas usa la composición (E3a).",
  gml_no_esta: "Ese GML ya no está en esta Otras líneas menores: recarga la lámina.",
  otras_aprobada: (otras: string) => `Retira primero la aprobación de ${otras}: si no, se escribirían dos veces las unidades de este GML.`,
  ajustes_sin_confirmar: (otras: string) =>
    `${otras} tiene ajustes por tienda guardados: son cifras absolutas y, sin este GML, quedarán repartidas entre los GML que siguen. Confirma que los revisarás antes de aprobarla.`,
  composicion_sin_confirmar: "Los ajustes de esta lámina se guardaron con otros GML: confirma que los revisaste antes de aprobarla.",
  /** El importador recibe un archivo de un año que no es el de la mesa abierta. */
  anio_archivo: (archivo: number, abierta: number): string =>
    archivo < abierta
      ? `El archivo es del año ${archivo} y la mesa abierta es la de ${abierta}: la mesa de ${archivo} quedó cerrada y ya no se importa en ella.`
      : `El archivo es del año ${archivo} y la mesa abierta es la de ${abierta}: se podrá importar cuando se publique enero de ${archivo}.`,
  /** `decision_invalida` de `registrar_decision_lamina` (0044), según su `detalle`. */
  decision_invalida: (detalle: string | null): string =>
    detalle !== null && Object.prototype.hasOwnProperty.call(MENSAJES_DECISION_INVALIDA, detalle) ? MENSAJES_DECISION_INVALIDA[detalle] : "La decisión no es válida para esta lámina. Recarga y vuelve a intentarlo.",
} as const;

/** Detalles conocidos de `decision_invalida` (contrato de la 0044): son esperables y no se registran como error. */
export const MENSAJES_DECISION_INVALIDA: Readonly<Record<string, string>> = {
  gml_ids: "Los GML de la decisión no son válidos (vacíos, repetidos o demasiados). Recarga la lámina y vuelve a intentarlo.",
  valores: "Alguna cifra de la decisión está fuera de rango: deben ser enteros de 0 a 100 000 000.",
  fuente: "La fuente elegida para el cierre o para el año siguiente no es válida. Elígela de nuevo.",
  aprobacion_incompleta: "A la aprobación le faltan datos (cierre, año siguiente o foto). Recarga la lámina y vuelve a aprobar.",
  d_siguiente_valor: "El total del año siguiente no cuadra con tiendas actuales + aperturas. Recarga la lámina y vuelve a aprobar.",
  origen: "El origen de la decisión no es válido. Recarga la lámina y vuelve a intentarlo.",
  payload: "La decisión llegó incompleta o con un formato que no se reconoce. Recarga la lámina y vuelve a intentarlo.",
};
