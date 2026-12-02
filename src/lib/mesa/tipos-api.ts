/**
 * Tipos de la mesa de decisión del objetivo anual por lámina (ficha 07j, §3.3). AUTOCONTENIDO: no importa nada (ni zod ni otros módulos), para que la
 * pantalla, las funciones puras (`motor.ts`, `fuentes.ts`, `mix.ts`, `decisiones.ts`, `importar.ts`) y el servidor compartan el mismo contrato.
 *
 * Convenciones:
 *   - Los meses van como `aaaa-mm` y las fechas como `aaaa-mm-dd` (o ISO con hora en `*_at`).
 *   - Las cifras «de tiendas actuales» NUNCA incluyen aperturas (Benavides): van aparte y el total es tiendas actuales + aperturas (R8).
 *   - `null` es «—» (sin dato), nunca 0.
 *   - Stock y llegadas (E1b, `0.22.1 · M7 l`, §5.6): `null` solo cuando no se pudo calcular (sin mes publicado con stock) o, en las llegadas, con el
 *     aviso infantil (`stock.aviso_infantil`): entonces la pantalla muestra el aviso y no ceros.
 */

// ─── Catálogos ───

export type Fuente = "claudio" | "vector2" | "luis" | "manual";
export type GrupoPantalla = "hombre" | "mujer" | "infantil";
export type EstadoLamina = "pendiente" | "con_ajustes" | "aprobada" | "aprobada_con_cambios" | "desactualizada";
/** E1 solo da `sin_escribir` (hay proyección en trabajo) o `sin_proyeccion`; el resto llega con la escritura (E2). */
export type EstadoEscritura = "sin_escribir" | "escrita" | "adoptada" | "escrita_otra_version" | "deriva" | "sin_proyeccion";
export type TipoDecision = "ajustes" | "aprobacion" | "retiro";
export type OrigenDecision = "mesa" | "prototipo" | "division";
export type OrigenCorrida = "motor" | "prototipo";
export type Temporada = "invierno" | "verano" | "todo_el_ano";
export type Tratamiento = "antigua" | "nueva";
export type RolDecision = "admin" | "planner";

/** Filtro de estado de la lista (`?estado=`). */
export type FiltroEstadoMesa = "todas" | "pendientes" | "aprobadas" | "con_luis";

// ─── Parámetros del motor «Claudio» (§5.1.4) ───

/** `corr_inv`: corrección de invierno (spec: «÷ NL_inv»). `m6` usa el factor de M6 de `Y`; si no lo hay, el motor cae a `motor` (lo dice `corrInv.fuente`). */
export type CorrInvParametro = { fuente: "motor" } | { fuente: "m6" } | { fuente: "manual"; valor: number };

export type ParametrosMotorMesa = {
  /** Encogimiento del ritmo del GML hacia el de su temporada. */
  K: number;
  /** Encogimiento del ritmo de la tienda hacia el del GML. */
  k: number;
  /** Encogimiento del resto de año de la tienda nueva. */
  K_resto: number;
  ritmo_min: number;
  ritmo_max: number;
  /** Primer mes de la ventana `W` (hoy julio). */
  mes_inicio_ritmo: number;
  ts_ambito: "red" | "genero";
  umbral_anualizar: number;
  ventana_anualizar: "temporada" | "anual";
  peso_anualizar: "red_gml" | "red_temporada";
  anualizar_cierre: boolean;
  /** `[desde, hasta]` (meses 1 a 12) de la ventana de verano. */
  meses_verano: [number, number];
  corr_inv: CorrInvParametro;
  corr_inv_en_cierre: boolean;
  meses_ventana_corta: number;
  ritmo_nueva: "resto_red" | "ritmo_red";
  redondeo: "mitad_arriba" | "banquero";
  /** No es del motor: umbrales de los avisos de «Otras» (§5.4). */
  umbral_otras: { adultos: number; infantil: number };
};

// ─── Avisos ───

export type CodigoAvisoMesa =
  | "anualizada"
  | "tienda_nueva"
  | "ritmo_acotado"
  | "sin_dato"
  | "crecimiento_alto"
  | "posible_quiebre"
  | "temporadas_mezcladas"
  | "sin_temporada"
  | "mundos_mezclados"
  | "gml_inactivo"
  | "luis_grupo"
  | "luis_no_consta_aperturas"
  | "corrida_anterior"
  | "ajustes_de_otra_corrida"
  | "aperturas_cambiaron"
  | "compras_infantil_sin_subgenero"
  | "mix_no_suma"
  | "otras_gml_grande"
  | "lamina_chica"
  | "bloques_distintos"
  | "mix_normalizado"
  | "cargas_cambiaron"
  | "pesos_de_vector2"
  | "tienda_cierra"
  | "historia_incompleta"
  | "grupo_gmle_por_definir"
  | "lamina_por_resolver"
  | "cambios_sin_aprobar"
  | "sin_corrida_motor"
  // Globales de la barra (§3.1 opciones):
  | "gml_sin_lamina"
  | "gml_agregados_a_otras"
  | "mesa_sin_laminas"
  | "mes_nuevo"
  // E1c:
  | "ajustes_otra_composicion"
  | "importada_claudio_prototipo";

export type AvisoMesa = { codigo: CodigoAvisoMesa; texto: string; nivel: "info" | "atencion" };

// ─── Cifras de una lámina (§3.3) ───

export type CifrasAnioApi = {
  /** Suma de tiendas actuales con ajustes (SIEMPRE sin aperturas). */
  claudio: number | null;
  claudio_sin_ajustes: number | null;
  /** En `Y+1`, `d27 − d512` («sin aperturas»). */
  vector2: number | null;
  luis: number | null;
  luis_nota: "grupo_de_varias" | "no_consta_aperturas" | "incluye_aperturas_restadas" | null;
  /**
   * BASES (unidades) de los porcentajes de la pantalla, no porcentajes: en `Y`, `base_pct` = real de `Y−1` de las tiendas actuales; en `Y+1`,
   * `base_pct` = cierre Claudio con ajustes y `base_pct_anterior` = real de `Y−1`. La pantalla calcula `valor ÷ base − 1`.
   */
  base_pct: number | null;
  base_pct_anterior: number | null;
  /** De la aprobación vigente: en `Y`, `d_cierre.valor`; en `Y+1`, `d_siguiente.tiendas`. */
  aprobado: number | null;
  fuente_aprobada: Fuente | null;
};

export type AperturaApi = {
  tienda_id: string;
  codigo: string;
  nombre: string;
  /** Fecha de apertura (`aaaa-mm-dd`). */
  abre: string | null;
  /** Vigente de Vector2 HOY de las filas de la apertura de los GML de la lámina (`d512`); `null` sin proyección o sin filas. */
  vector2: number | null;
  ajustado: number | null;
  /** `ajustado ?? vector2`. */
  final: number | null;
  /** Lo aprobado (de la foto de la aprobación vigente). */
  aprobado: number | null;
};

export type LaminaResumenApi = {
  id: string;
  titulo: string;
  grupo: GrupoPantalla;
  /** Nombre del género (o subgénero infantil). */
  genero: string;
  /** Nombre del mundo (`null` en «Otras»). */
  mundo: string | null;
  mundo_id: string | null;
  es_otras: boolean;
  cierre: CifrasAnioApi;
  siguiente: CifrasAnioApi;
  aperturas: AperturaApi[];
  /** Aprobado de tiendas si hay; si no, Claudio de tiendas con ajustes. */
  orden_volumen: number;
  estado: EstadoLamina;
  escritura: EstadoEscritura;
  /** Versión máxima de la lámina en el año (0 = sin versiones): la `version_vista` de ajustar, aprobar y retirar. */
  version: number;
  tiene_luis: boolean;
  /** Nombres de los GML (para la búsqueda por texto). */
  gml_nombres: string[];
  /** E1c: ids de los GML, en el mismo orden que `gml_nombres` (la búsqueda los usa para «contiene: …» y `&gml=`). */
  gml_ids?: string[];
  /**
   * E1c (§4.4): los GML de la lámina que casan con la búsqueda, con si se les puede dar lámina propia. Opcional: si no llega, la pantalla los deriva
   * de `gml_nombres` y `gml_ids` con la misma regla de búsqueda.
   */
  gml_coincidentes?: { gml_id: string; nombre: string; lamina_propia: LaminaPropiaPosibleApi }[];
  /** E1c (R-C6): lámina activa sin GML (intento cortado). Opcional: si no llega, la pantalla usa `gml_nombres.length === 0`. */
  incompleta?: boolean;
  avisos: AvisoMesa[];
};

/** E1c (§3.3): si a un GML se le puede dar lámina propia y, si no, por qué. */
export type LaminaPropiaPosibleApi = { puede: boolean; id_propuesto: string; motivo: "otras_aprobada" | "no_es_otras" | "gml_inactivo" | "solo_lectura" | null };

/** E1c (§3.3, R-P8): desglose por GML de una lámina de varios GML (siempre una «Otras»). */
export type DesgloseGmlApi = {
  gml_id: string;
  nombre: string;
  mundo: string;
  linea: string;
  rol: "propio" | "mal_clasificado";
  activo: boolean;
  /** `[Y−1, Y ene–k']` de tiendas, de la misma fuente que el catálogo. */
  venta: [number | null, number | null];
  claudio_siguiente: number | null;
  vector2_siguiente: number | null;
  vector2_aperturas: number | null;
  /** Fracción del total de tiendas actuales de `Y+1` de la lámina (suma 1). */
  parte: number;
  unidades_siguiente: number;
  parte_origen: "foto" | "vivo";
  lamina_propia: LaminaPropiaPosibleApi;
};

export type TiendaLaminaApi = {
  tienda_id: string;
  codigo: string;
  nombre: string;
  tratamiento_y: Tratamiento;
  /** `Y−3`, `Y−2`, `Y−1` e `Y` al corte; `null` = «—» (cerrada todo el año). */
  historia: (number | null)[];
  /** Fracción (0,12 = +12 %) frente al mismo periodo de `Y−1`; `null` en la tienda nueva. */
  vs_mismo_periodo: number | null;
  /** Fracción (0,45 = 45 %). */
  margen: number | null;
  cierre: { propuesto: number | null; ajustado: number | null; final: number | null };
  siguiente: { propuesto: number | null; ajustado: number | null; final: number | null; vs_cierre: number | null; vs_anterior: number | null };
  /** `true` si cierra en `Y` (no está en tiendas actuales de `Y+1`). */
  cierra_en_y: boolean;
  avisos: AvisoMesa[];
};

/** Tienda que cierra en `Y+1` (`C(Y+1)`): aparte, en gris, no suma ni se edita (§5.1.2). */
export type TiendaQueCierraApi = { tienda_id: string; codigo: string; nombre: string; cierra: string | null; vector2: number | null };

export type EstadoLogistico = "almacen_sin_ingresar" | "aduana" | "transito" | "por_embarcar" | "estimado";
export type LineaLlegadaApi = {
  periodo: string;
  por_ingresar: boolean;
  compra_numero: string;
  numero_oc: string | null;
  embarque: string | null;
  marca: string | null;
  gml: string | null;
  estado: EstadoLogistico;
  unidades: number;
};

export type AgrupacionLaminaApi = {
  agrupacion_marca_id: string;
  nombre: string;
  /** Unidades de tiendas `[Y−2, Y−1, Y ene–k']`. */
  venta: [number, number, number];
  /** Participación (%) de cada año; `null` si el año no tiene venta. */
  pct: [number | null, number | null, number | null];
  /** Puntos de participación de `Y` frente a `Y−1`. */
  pp: number | null;
  /** Mix base EN VIVO (%), sin redondear. */
  mix_base: number;
  /** Mix efectivo (%): con aprobación vigente, el de la foto. */
  mix: number;
  fijada: boolean;
  unidades_siguiente: number;
  origen_mix: "foto" | "vivo";
  /** Stock hoy (est.) de la agrupación (§5.6); `null` si no hay stock publicado que leer. */
  stock_hoy: number | null;
  /** Por llegar con periodo ≤ diciembre de `Y` (incluidas las vencidas); `null` con el aviso infantil. */
  llegadas_dic: number | null;
  /** Por llegar con periodo posterior a diciembre de `Y`; `null` con el aviso infantil. */
  llegadas_siguiente: number | null;
  /** Meses de venta de `Y+1`: un decimal, `"inf"` (∞) o `null` («—»). */
  cobertura: number | "inf" | null;
  /**
   * La ventana flotante (R18): Σ `detalle.dic[].unidades` = `llegadas_dic` y Σ `detalle.siguiente[].unidades` = `llegadas_siguiente` por
   * construcción. `null` con el aviso infantil o sin datos. En `GET /api/mesa/exportar` va siempre `null` (el Excel no lleva el detalle).
   */
  detalle: { dic: LineaLlegadaApi[]; siguiente: LineaLlegadaApi[] } | null;
};

/** Cabecera del stock de una lámina (§5.6): rótulos, totales y notas de la tabla de agrupaciones. */
export type StockLaminaApi = {
  /** Mes del stock publicado (`aaaa-mm`). */
  k_prima: string;
  /** `aaaa-mm-dd` (Lima). */
  hoy: string;
  /** Meses terminados sin publicar (`k'+1 … mes(hoy)−1`), `aaaa-mm`. */
  puente: string[];
  /** Meses puente cuya venta proyectada NO se descontó (sin proyección en trabajo del año, o de otro año). */
  puente_sin_venta: string[];
  /** «Stock hoy (est.): incluye lo recibido en *mes*; no descuenta la venta de *mes*». */
  rotulo: string;
  aviso_infantil: boolean;
  /** Totales de la lámina (suma de las agrupaciones activas); mismas reglas de `null` que por agrupación. */
  total: { stock_hoy: number; llegadas_dic: number | null; llegadas_siguiente: number | null; cobertura: number | "inf" | null };
  /** Notas de la tabla (texto llano, listo para mostrar): lotes sin reparto, unidades sin agrupación, agrupaciones inactivas, puente sin venta. */
  notas: string[];
};

export type GrupoGmleLaminaApi = {
  id: string;
  grupo: string;
  descripcion: string | null;
  es_resto: boolean;
  por_definir: boolean;
  /** E1: `null` (los grupos importados están por definir, I2). */
  venta: [number, number, number] | null;
  mix: number | null;
  fijada: boolean;
  unidades_siguiente: number | null;
};

export type LuisDetalleApi = {
  grupo: string;
  laminas_del_grupo: string[];
  real_anterior: number | null;
  real_ytd: number | null;
  cierre: number | null;
  siguiente: number | null;
  elegible: boolean;
  incluye_aperturas: "si" | "no" | "desconocido";
  archivo: string;
};

export type DecisionDetalleApi = {
  version: number;
  tipo: TipoDecision;
  origen: OrigenDecision;
  por: string;
  rol: string;
  at: string;
  fecha_origen: string | null;
  nota: string | null;
  corrida_id: string;
  tiendas: Record<"cierre" | "siguiente", Record<string, number>>;
  mix: Record<string, number>;
  eqmix: Record<string, number>;
};

export type AprobacionVigenteApi = {
  version: number;
  origen: OrigenDecision;
  por: string;
  rol: string;
  at: string;
  fecha_origen: string | null;
  corrida_id: string;
  cierre: { fuente: Fuente; valor: number };
  siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number };
};

export type CorridaDeLaminaApi = {
  id: string;
  /** `aaaa-mm`. */
  k_prima: string;
  origen: OrigenCorrida;
  parametros: ParametrosMotorMesa | null;
  vigente: boolean;
  de_la_foto: boolean;
};

export type LaminaDetalleApi = LaminaResumenApi & {
  anio: number;
  solo_lectura: boolean;
  gml: { id: string; nombre: string; rol: "propio" | "mal_clasificado"; destino_gml_id: string | null; activo: boolean; temporada_motor: Temporada | null }[];
  nota_lamina: string | null;
  tiendas: TiendaLaminaApi[];
  tiendas_que_cierran: TiendaQueCierraApi[];
  totales: { actuales: { cierre: number; siguiente: number }; aperturas: number; total: { cierre: number; siguiente: number } };
  agrupaciones: AgrupacionLaminaApi[];
  /** Base del mix (§5.5): total vigente de `Y+1` (tiendas actuales + aperturas) y su rótulo. */
  total_vigente_siguiente: { valor: number; rotulo: string };
  /** Solo con varios GML [D6]: venta de cada GML por agrupación `[Y−2, Y−1, Y]`. */
  venta_por_gml: { gml_id: string; agrupaciones: Record<string, [number, number, number]> }[] | null;
  /** Mix por GML que se usa (foto o en vivo) cuando la lámina tiene varios GML y ninguna agrupación fijada [D6]. */
  mix_por_gml: Record<string, Record<string, number>> | null;
  mix_normalizado: boolean;
  /** `null` solo si no hay stock publicado que leer. */
  stock: StockLaminaApi | null;
  grupos_gmle: GrupoGmleLaminaApi[] | null;
  luis: LuisDetalleApi | null;
  decision: DecisionDetalleApi | null;
  aprobacion_vigente: AprobacionVigenteApi | null;
  corrida: CorridaDeLaminaApi | null;
  /**
   * Corrida motor con la que se guardan ajustes y aprobaciones (QA 07j E1a #1; la 0044 solo acepta corridas motor):
   * la mostrada si es motor y está permitida; si no (importada que se ve con la corrida prototipo), la vigente de Claudio.
   * `null` = no hay corrida motor con la que guardar: hay que pulsar «Recalcular Claudio».
   */
  corrida_guardado: { id: string; k_prima: string; es_la_mostrada: boolean } | null;
  /** `?comparar=vigente`: Claudio de la corrida vigente por tienda. */
  comparacion: { corrida_id: string; tiendas: { tienda_id: string; cierre: number | null; siguiente: number | null }[] } | null;
  proyeccion: { id: string; nombre: string; calculado_at: string | null } | null;
  como_se_proyecta: string[];
  puede_editar: boolean;
  /** E1c (§4.4): desglose por GML (`null` con un solo GML). Opcional: si no llega, la pantalla arma uno reducido con `gml` y `venta_por_gml`. */
  desglose_gml?: DesgloseGmlApi[] | null;
};

export type MesaApi = {
  anio: number;
  solo_lectura: boolean;
  kpis: {
    aprobadas: number;
    total: number;
    /** `[tiendas actuales, aperturas]`. */
    siguiente: { claudio: [number, number]; vector2: [number, number]; aprobado: [number, number] };
  };
  laminas: LaminaResumenApi[];
  /** Mundos de las láminas del grupo (para el filtro). */
  mundos: { id: string; nombre: string }[];
  corrida: { id: string; k_prima: string; vigente: boolean; origen: OrigenCorrida } | null;
  proyeccion: { id: string; nombre: string; calculado_at: string | null } | null;
};

// ─── Exportar (§3.1 `GET /api/mesa/exportar`, §8 Excel) ───

/** Una lámina para el Excel: el detalle sin lo que solo sirve en pantalla. `agrupaciones[].detalle` va `null`. */
export type LaminaExportarApi = Omit<LaminaDetalleApi, "comparacion" | "como_se_proyecta" | "corrida_guardado" | "puede_editar" | "venta_por_gml">;

export type MesaExportarApi = {
  anio: number;
  /** `null` = todas las láminas (sin `?grupo=`). */
  grupo: GrupoPantalla | null;
  generado_at: string;
  /** Corrida de referencia de Claudio (la de las pendientes) con sus parámetros, para la hoja `notas`. */
  corrida: { id: string; k_prima: string; origen: OrigenCorrida; parametros: ParametrosMotorMesa | null } | null;
  proyeccion: { id: string; nombre: string; calculado_at: string | null } | null;
  /** Fecha del stock y meses puente (los mismos para todas las láminas). */
  stock: Pick<StockLaminaApi, "k_prima" | "hoy" | "puente" | "puente_sin_venta" | "rotulo"> | null;
  /** Agrupaciones activas en orden (columnas de la hoja `agrupaciones`). */
  agrupaciones: { id: string; nombre: string }[];
  laminas: LaminaExportarApi[];
};

// ─── Opciones, corridas, estado, versiones (§3.1) ───

export type ResumenCorridaApi = {
  /** Totales por grupo de pantalla (tiendas actuales; las aperturas no las proyecta el motor). */
  totales: Partial<Record<GrupoPantalla, { cierre: number; siguiente: number }>>;
  avisos: Partial<Record<CodigoAvisoMesa, number>>;
  duracion_ms: number;
  historia_incompleta: boolean;
  corr_inv: { valor: number; fuente: "motor" | "m6" | "manual" } | null;
  valores: number;
};

export type CorridaResumenApi = {
  id: string;
  anio: number;
  /** `aaaa-mm`. */
  k_prima: string;
  origen: OrigenCorrida;
  version_motor: number;
  parametros: ParametrosMotorMesa | null;
  huella: string;
  huella_cargas: string;
  resumen: ResumenCorridaApi | null;
  usuario_nombre: string | null;
  created_at: string;
  vigente: boolean;
  archivo_prototipo: { nombre: string; corte: string } | null;
};

/** `POST /api/mesa/corridas`: la corrida creada (`201`) o la vigente (`200`, `repetida: true`). */
/**
 * `gml_a_otras` (regla «todo GML en una lámina», 2026-12-02): al recalcular, cuántos GML sin lámina se agregaron a su «Otras líneas menores» y
 * cuántos quedaron sin lámina porque su «Otras» tiene una aprobación vigente (error visible).
 */
export type CorridaApi = CorridaResumenApi & { repetida: boolean; gml_a_otras?: { agregados: number; sin_lamina: number } };

export type ProyeccionMesaApi = { id: string; nombre: string; calculado_at: string | null; updated_at: string };

export type OpcionesMesaApi = {
  anio: number;
  anios: number[];
  solo_lectura: boolean;
  /** Último mes publicado (`aaaa-mm`), o `null` si no hay meses publicados. */
  k_prima: string | null;
  corrida_vigente: CorridaResumenApi | null;
  /** No hay corrida motor para el `k'` de hoy. */
  mes_nuevo: boolean;
  /** Últimas corridas del año (motor y prototipo), la más reciente primero. */
  corridas: CorridaResumenApi[];
  /** Proyecciones en trabajo del año, la más reciente primero (la primera = destino por defecto). */
  proyecciones: ProyeccionMesaApi[];
  grupos: { grupo: GrupoPantalla; nombre: string; mundos: { id: string; nombre: string }[] }[];
  /** Aperturas de `Y+1` (para rellenar `{apertura}` en los textos). */
  aperturas: { tienda_id: string; codigo: string; nombre: string; abre: string | null }[];
  parametros_vigentes: ParametrosMotorMesa;
  version_motor: number;
  puede_cambiar_parametros: boolean;
  puede_sobrescribir_ajeno: boolean;
  avisos: AvisoMesa[];
  /**
   * GML activos con venta en `Y−1` o `Y` que siguen sin lámina activa después de agregar los nuevos a su «Otras» (regla de 2026-12-02). Debería estar
   * vacía: solo quedan los de una «Otras» con aprobación vigente (agregarlos la dejaría desactualizada), los que siguen vinculados a una lámina
   * retirada (dato de antes de la corrección H1) o, en un año de solo lectura, los no agregados. Sin catálogo de láminas (aviso `mesa_sin_laminas`)
   * va vacía: no se auto-agrega nada.
   */
  gml_sin_lamina: { gml_id: string; nombre: string; genero: string; venta: number }[];
};

export type EstadoMesaApi = { anio: number; versiones: Record<string, number>; corrida_id: string | null; k_prima: string | null };

export type CambioVersion = "total_cierre" | "total_siguiente" | "aperturas" | "mix" | "tiendas" | "composicion";

export type VersionLaminaApi = {
  id: string;
  version: number;
  tipo: TipoDecision;
  origen: OrigenDecision;
  por: string;
  rol: string;
  at: string;
  fecha_origen: string | null;
  nota: string | null;
  corrida_id: string;
  proyeccion_id: string | null;
  cierre: { fuente: Fuente; valor: number } | null;
  siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number } | null;
  ajustes: { tiendas: number; mix: number; eqmix: number };
  /** Qué cambió respecto de la versión anterior (vacío en la primera). */
  cambios: CambioVersion[];
};

export type VersionesLaminaApi = {
  lamina_id: string;
  anio: number;
  versiones: VersionLaminaApi[];
  /** E2: lotes de escritura de la lámina. */
  escrituras: { lote_id: string; proyeccion_id: string; resultado: string; at: string }[];
};

/**
 * `PATCH /api/mesa/laminas/[id]`. Al retirar, los GML de la lámina se desvinculan (`gml_desvinculados`; los que tienen venta irán a su «Otras»). Al
 * reactivar vuelven los que están libres o en una «Otras» sin aprobación vigente (`gml_restaurados`); los que hoy están en otra lámina se quedan
 * allí (`gml_en_otra_lamina`, ids de GML).
 */
export type LaminaEditadaApi = {
  id: string;
  nota: string | null;
  orden: number | null;
  activo: boolean;
  gml_desvinculados?: number;
  gml_restaurados?: number;
  gml_en_otra_lamina?: string[];
};

// ─── Importador (§3.3) ───

export type VistaPreviaImportacionApi = {
  laminas: {
    nuevas: number;
    iguales: number;
    cambiadas: { id: string; que: string[] }[];
    no_resueltas: { id: string; motivo: string; gml: string[] }[];
    otras: { id: string; gml_resueltos: number; gml_no_resueltos: string[] }[];
    mundos_mezclados: string[];
    mundo_vacio: { nombre: string; lamina: string }[];
    mal_clasificados_propuestos: { lamina_id: string; gml: string; destino_gml: string }[];
    /** GML de cada lámina cuyo mundo no es el de la lámina (para la tabla de mal clasificados, §4.6 paso 4). */
    gml_de_otro_mundo: { lamina_id: string; gml: string; mundo: string; candidatos_destino: string[] }[];
    /** GML resueltos por lámina. */
    gml_resueltos: { lamina_id: string; gml: { nombre: string; gml_id: string }[] }[];
  };
  grupos_gmle: { lamina: string; grupo: string; descripcion: string | null }[];
  luis: { nuevos: number; iguales: number; cambiados: number };
  decisiones: {
    a_importar: number;
    ya_importadas: number;
    huerfanas: { id: string; motivo: string }[];
    con_versiones_posteriores: string[];
    descuadres: { id: string; anio: "cierre" | "siguiente"; aprobado: number; foto: number }[];
    mix_normalizado: { id: string; suma_fijadas: number }[];
  };
  usuarios: { por: string; decisiones: number; perfil_id: string | null }[];
  /** Perfiles admin o planner activos a los que se pueden asignar los usuarios del prototipo. */
  perfiles: { id: string; nombre: string; rol: RolDecision }[];
  corrida_prototipo: { corte: string; laminas: number; valores: number; ya_existe: boolean };
  /**
   * «Todo GML en una lámina» (2026-12-02): GML con venta en `Y−1` o `Y` o con filas en la proyección en trabajo del año que no quedan en ninguna
   * lámina (ni del archivo ni de la base) y que al importar se agregan a la «Otras líneas menores» de su género (`otras_nuevas`: las que se crean).
   * `bloqueados`: su «Otras» tiene una aprobación vigente (o siguen atados a una lámina retirada), así que no se agregan (quedarían como error en la
   * mesa). `sacados_de_otras` (ids de GML): estaban en una «Otras» creada por la mesa sin decisiones y el archivo los pone en una de sus láminas
   * (o reemplaza esa «Otras»: `otras_retiradas`). Fuera de la huella de la vista previa: se recalcula al importar con lo que haya en la base.
   * Sin catálogo de láminas (ni en la base ni en el archivo) va vacío: no se auto-agrega nada.
   */
  gml_a_otras: {
    agregar: GmlAOtrasApi[];
    bloqueados: GmlAOtrasApi[];
    otras_nuevas: string[];
    sacados_de_otras: string[];
    otras_retiradas: string[];
  };
  huella_previa: string;
};

export type GmlAOtrasApi = { gml_id: string; nombre: string; genero: string; venta: number; lamina_id: string };

export type ResultadoImportacionApi = {
  repetida: boolean;
  corrida_id: string | null;
  conteos: {
    laminas_creadas: number;
    laminas_existentes: number;
    vinculos: number;
    grupos: number;
    plan_luis_nuevos: number;
    plan_luis_iguales: number;
    plan_luis_reemplazados: number;
    corrida_creada: boolean;
    valores: number;
    decisiones: number;
    decisiones_ya_importadas: number;
    /** GML sin lámina agregados a su «Otras líneas menores» después de importar (regla de 2026-12-02). */
    gml_a_otras: number;
    /** «Otras líneas menores» creadas para recibirlos. */
    otras_creadas: number;
  };
  omitidos: { tipo: string; id?: string; motivo: string; n?: number }[];
};

// ─── Escritura (E2; el contrato se fija aquí para que la pantalla lo conozca) ───

export type CodigoRechazoMesa = "lamina_por_resolver" | "vector2_cambio" | "sin_filas" | "bloques_distintos";
export type AvisoEscritura = {
  codigo: "mix_sin_fila" | "mix_sin_filas_validas" | "menor_que_vendido" | "bloques_distintos" | "cambios_sin_aprobar" | "pesos_redistribuidos" | "sin_cambios_vector2";
  texto: string;
};

export type PlanEscrituraApi = {
  proyeccion: { id: string; calculado_at: string };
  laminas: {
    id: string;
    titulo: string;
    clase: "nueva" | "cambiada" | "sin_cambios" | "adoptable" | "deriva" | "rechazada";
    cambios: CambioVersion[];
    filas: { anio: number; bloque: string; antes: number; despues: number; registros: number }[];
    manual: { propias: number; ajenas: { persona: string; filas: number; unidades: number }[] };
    avisos: AvisoEscritura[];
    rechazo: CodigoRechazoMesa | null;
  }[];
  tandas: { gml_ids: string[]; laminas: string[]; registros: number }[];
  totales: { registros: number; laminas_a_escribir: number; adoptables: number; deriva: number };
  huella_simulacion: string;
};

// ─── Tipos de las funciones puras (compartidos con la pantalla) ───

/** Un valor del motor por GML × tienda (fila de `mesa_valores_tienda`). En la pantalla puede venir agregado por tienda con un `gml_id` sintético. */
export type ValorTienda = {
  gml_id: string;
  tienda_id: string;
  tratamiento: Tratamiento;
  temporada: Temporada | null;
  historia: (number | null)[];
  real_corte: number | null;
  mismo_periodo_ant: number | null;
  ritmo: number | null;
  ritmo_siguiente: number | null;
  cierre: number | null;
  siguiente: number | null;
  venta_soles: number | null;
  costo: number | null;
  avisos: CodigoAvisoMesa[];
};

/** Lo que `cifrasLamina` necesita de cada valor. */
export type ValorParaCifras = Pick<ValorTienda, "tienda_id" | "cierre" | "siguiente" | "historia">;

/** Ajustes de tiendas de una versión (solo lo ajustado; la apertura va en `siguiente`). */
export type AjustesLamina = { cierre: Record<string, number>; siguiente: Record<string, number> };

/** Vector2 de una lámina en la proyección mirada (§5.2). */
export type Vector2Lamina = {
  /** `d26`: Σ vigente de `Y` de filas base + filas de tienda de `N(Y).nuevas_anterior`. */
  cierre: number;
  /** `d27 − d512`: Σ vigente de `Y+1` sin las filas de aperturas. */
  siguiente: number;
  /** `d512` por apertura. */
  aperturas: Record<string, number>;
};

export type LuisLamina = {
  grupo: string;
  real_anterior: number | null;
  real_ytd: number | null;
  cierre: number | null;
  siguiente: number | null;
  incluye_aperturas: "si" | "no" | "desconocido";
  /** Solo si exactamente una lámina activa tiene ese grupo. */
  elegible: boolean;
  laminas_del_grupo: string[];
  archivo: string;
};

export type AperturaVector2 = { tienda_id: string; codigo: string; nombre: string; abre: string | null; vector2: number | null };

/** Tiendas actuales por año (ninguna apertura entra aquí, R8). */
export type TiendasPorAnio = {
  /** Tiendas que suman en el cierre de `Y` (antiguas, nueva y las que cierran en `Y`). */
  cierre: readonly string[];
  /** Tiendas actuales de `Y+1` (antiguas ∪ nueva; sin las que cierran en `Y` o `Y+1`). */
  siguiente: readonly string[];
  /** Aperturas de `Y+1`. */
  aperturas: readonly string[];
};

/** La aprobación vigente con lo que la pantalla y las reglas necesitan. */
export type AprobacionVigente = {
  version: number;
  d_cierre: { fuente: Fuente; valor: number };
  d_siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number };
  /** Lo aprobado por apertura (de la foto), si se conoce. */
  aperturas?: Readonly<Record<string, number>>;
};

/** Claves de bloque de escritura: `${anio}:base` o `${anio}:${tienda_id}` (filas de tienda de R511 en `Y` y de cada apertura en `Y+1`). */
export type BloqueEscritura = string;
export type PesosGml = Record<BloqueEscritura, Record<string, number>>;

/** Bloques de escritura de una lámina (§5.7 paso 1). */
export type BloquesEscritura = {
  anio: number;
  /** Tiendas antiguas de `Y` (filas base de `Y`). */
  base_cierre: readonly string[];
  /** Tiendas de `N(Y).nuevas_anterior` (cada una su bloque en `Y`). */
  nuevas_cierre: readonly string[];
  /** Tiendas actuales de `Y+1` (filas base de `Y+1`). */
  base_siguiente: readonly string[];
  /** Aperturas de `Y+1` (cada una su bloque). */
  aperturas_siguiente: readonly string[];
};

export type CifrasVistas = { claudio: number | null; vector2: number | null; luis: number | null };

/** La foto de una aprobación (`decisiones_lamina.foto`, [D2]): lo que se escribirá y por qué, fijo aunque cambie la corrida. */
export type FotoDecision = {
  vector: { cierre: Record<string, number>; siguiente: Record<string, number> };
  pesos_gml: PesosGml | null;
  pesos_origen: "claudio" | "vector2_al_importar" | "foto_anterior" | null;
  mix_efectivo: Record<string, number>;
  mix_origen: "mesa" | "prototipo";
  mix_normalizado: boolean;
  mix_por_gml: Record<string, Record<string, number>> | null;
  eqmix_efectivo: Record<string, number> | null;
  fuentes_vistas: { cierre: CifrasVistas; siguiente: CifrasVistas; aperturas: Record<string, number | null> };
  k_prima: string;
  huella_corrida: string;
};

/** Una versión de `decisiones_lamina` tal como la usan las reglas (sin la foto). */
export type VersionDecision = {
  id: string;
  version: number;
  tipo: TipoDecision;
  origen: OrigenDecision;
  corrida_id: string;
  gml_ids: readonly string[];
  tiendas: AjustesLamina;
  mix: Readonly<Record<string, number>>;
  eqmix: Readonly<Record<string, number>>;
  d_cierre: { fuente: Fuente; valor: number } | null;
  d_siguiente: { fuente: Fuente; tiendas: number; aperturas: number; valor: number } | null;
};

// ─── E1c · Catálogo desde Vector2, deshacer y «Darle lámina propia» (ficha «Láminas desde Vector2», §3.3) ───

export type ConteoGrupoCatalogoApi = { propias_nuevas: number; promovidas: number; por_crecimiento: number; a_otras: number; otras_nuevas: number; ya_en_lamina: number; bloqueados: number };

/** `POST /api/mesa/catalogo/previsualizar` (y la base de `POST /api/mesa/catalogo`). Ventas = tiendas del motor en `Y−1` y `Y` ene–`k'`. */
export type VistaPreviaCatalogoApi = {
  anio: number;
  corrida: { id: string; k_prima: string };
  umbral: number;
  grupos: Record<GrupoPantalla, ConteoGrupoCatalogoApi>;
  /** Láminas propias que se crean (por `Y−1` y por crecimiento marcado). `reutiliza`: lámina vacía de un intento cortado («se completa»). */
  propias: {
    id: string;
    titulo: string;
    genero: string;
    mundo: string;
    gml_id: string;
    venta_anterior: number;
    venta_anio: number;
    motivo: "anterior" | "crecimiento";
    desde: "sin_lamina" | "otras";
    otras_id: string | null;
    reutiliza: boolean;
  }[];
  /** R-C11: bajo el umbral en `Y−1` y ≥ umbral en `Y` ene–`k'`; premarcados (`marcado` = no está en `excluir_crecimiento`). */
  crecimiento: { gml_id: string; nombre: string; id_propuesto: string; venta_anterior: number; venta_anio: number; otras_id: string | null; marcado: boolean }[];
  a_otras: { gml_id: string; nombre: string; otras_id: string; venta_anterior: number; venta_anio: number; nueva: boolean }[];
  /** «Otras» que quedan sin GML al promover: se desactivan. */
  otras_vacias: string[];
  /** Pasarían de 200 GML (R-C12): aviso, no bloquea. */
  otras_grandes: { id: string; gml: number }[];
  bloqueados: { gml_id: string; nombre: string; lamina_id: string; motivo: "otras_con_versiones" | "otras_aprobada"; venta_anterior: number }[];
  /** Género OTROS (R-C7): fuera de la mesa. */
  fuera_de_mesa: { gml: number; venta_anterior: number };
  slugs_ajustados: { gml_id: string; id: string; base: string }[];
  /** `true` si no hay nada que crear ni mover (segunda pasada). */
  repetida: boolean;
  huella_previa: string;
};
export type ResultadoCatalogoApi = {
  repetida: boolean;
  laminas_creadas: number;
  vinculos: number;
  promovidos: number;
  por_crecimiento: number;
  a_otras: number;
  otras_desactivadas: number;
  bloqueados: number;
};
export type VistaPreviaDeshacerApi = {
  deshacibles: { id: string; titulo: string; gml: string; otras_destino: string }[];
  no_deshacibles: { id: string; motivo: "con_versiones" | "otras_aprobada" | "no_es_del_catalogo" }[];
  huella_previa: string;
};
export type ResultadoDeshacerApi = { repetida: boolean; deshechas: number; gml_a_otras: number };

/** «Darle lámina propia»: la lámina nueva (pendiente) y la «Otras» recalculada (`null` si quedó vacía y se desactivó). */
export type LaminaPropiaApi = { ya_tenia: boolean; lamina: LaminaResumenApi; otras: LaminaResumenApi | null; otras_desactivada: boolean };

/** E1c (§3.3): por qué una decisión del prototipo no se importa (queda huérfana). */
export type MotivoHuerfana =
  | "sin_titulo"
  | "mundo_compuesto"
  | "genero_desconocido"
  | "genero_fuera_de_mesa"
  | "mundo_desconocido"
  | "linea_no_encontrada"
  | "varios_candidatos"
  | "gml_inactivo"
  | "otras_sin_equivalente"
  | "duplicada"
  | "gml_en_lamina_con_decisiones"
  | "lamina_de_varios_gml"
  | "tienda_desconocida"
  | "agrupacion_desconocida"
  | "decision_invalida"
  | "sin_autor"
  | "no_importar";
