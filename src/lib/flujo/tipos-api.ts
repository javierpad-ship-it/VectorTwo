import type { OrigenProyeccionFlujoApi } from "@/lib/proyeccion/tipos-viva";
/**
 * Contrato JSON del flujo de M8 (docs/modulos/08-flujo-y-compras.md, §0.5, §0.6, §0.9, §0.10 y sección 7; `0.13.0`). ARCHIVO
 * AUTOCONTENIDO: lo importa también la pantalla, así que no importa de `@supabase/*` ni de módulos de servidor (solo tipos de
 * contratos hermanos). Congelado al terminar T0: si falta un campo, se pide a `backend`.
 *
 * Convenciones: meses `aaaa-mm`; unidades enteras e IMI con un decimal, redondeados AL SERIALIZAR (el cálculo va en flotante);
 * `pct_directo` en puntos 0–100 (`PctDirectoObservado` de M13: nunca la fracción); `GET /api/flujo` entrega unidades, nunca
 * `venta_soles` ni costo vendido de M5.
 *
 * Respuestas de las rutas de `0.13.0` (todas dentro de `{ data }`):
 *   GET /api/flujo                       → FlujoApi            (filtros en el servidor; caché por huella)
 *   GET /api/flujo/fila                  → FilaFlujoDetalleApi (con la historia de doce meses, que la lista no trae, y sus llegadas, 08h T3b)
 *   GET /api/flujo/llegadas              → LlegadasApi         (llegadas firmes y posibles de las filas filtradas, con su cuadre; 08h T3b)
 *   GET /api/flujo/huecos                → HuecosApi           (tarjetas ordenadas por saldo descendente)
 *   GET /api/flujo/conciliacion          → ConciliacionApi     (nunca escribe)
 *   GET /api/flujo/parametros            → ParametrosFlujoApi
 *   PUT /api/flujo/parametros            → ParametrosFlujoApi
 * («Aceptar sugerencia», `POST /api/flujo/conciliacion/aceptar`, se retiró en 08e: la Conciliación queda de lectura.)
 * Errores: `{ error, codigo }` con `CodigoErrorFlujo`, su estado en `ESTADO_HTTP_ERROR_FLUJO` y su
 * texto en `MENSAJE_ERROR_FLUJO`.
 */
import type { EtapaCompra, Mes, TipoLinea } from "@/lib/compras/tipos";
import type { PctDirectoObservado } from "@/lib/intercompany/tipos-api";
import type { Temporada, TemporadasConfig } from "@/lib/marcas-barrer/tipos-api";

export type { Mes, PctDirectoObservado, Temporada, TemporadasConfig };

// ─── Señales ───

export const SENALES = ["quiebre", "falta", "exceso", "al_dia", "sin_demanda", "sin_curva"] as const;
export type Senal = (typeof SENALES)[number];

/** Orden de gravedad del resumen: `quiebre` > `falta` > `exceso` > `al_dia`; `sin_curva` y `sin_demanda` se muestran aparte. */
export const ORDEN_SENAL: Record<Senal, number> = { quiebre: 0, falta: 1, exceso: 2, al_dia: 3, sin_demanda: 4, sin_curva: 5 };

export const ETIQUETA_SENAL: Record<Senal, string> = {
  quiebre: "Quiebre",
  falta: "Falta",
  exceso: "Exceso",
  al_dia: "Al día",
  sin_demanda: "Sin demanda",
  sin_curva: "Sin curva",
};

/** Un carácter por periodo en `SerieFlujoApi.senal`; `-` en `k'` (el mes publicado no lleva señal). */
export const CARACTER_SENAL: Record<Senal, string> = { quiebre: "q", falta: "f", exceso: "x", al_dia: "a", sin_demanda: "d", sin_curva: "c" };
export const CARACTER_SENAL_K = "-";

/** Decodifica un carácter de `SerieFlujoApi.senal`; `null` para `-` o cualquier otro. */
export function senalDeCaracter(caracter: string): Senal | null {
  for (const s of SENALES) if (CARACTER_SENAL[s] === caracter) return s;
  return null;
}

// ─── Avisos ───

export type AvisoFlujo =
  | "cerrada_atrasada"
  | "horizonte_corto"
  | "cerrada_sin_periodo"
  | "cerrada_metodo_anterior"
  | "config_cambiada"
  | "stock_en_tiendas_inactivas"
  | "stock_sin_clave"
  | "entregas_sin_confirmar"
  | "filas_sin_curva";

/** Textos fijos de los avisos de cabecera; los que llevan cifras (`entregas_sin_confirmar`, `filas_sin_curva`, …) las pone la pantalla. */
export const TEXTO_AVISO_FLUJO: Record<AvisoFlujo, string> = {
  cerrada_atrasada: "La proyección cerrada es más antigua que el último mes publicado: la demanda puede estar vieja. Cierra una nueva.",
  horizonte_corto: "Solo hay una proyección cerrada del año anterior: el horizonte llega hasta diciembre de ese año.",
  cerrada_sin_periodo: "La proyección cerrada no trae el periodo de referencia: el desglose por marca puede no coincidir con el del stock.",
  cerrada_metodo_anterior:
    "La cerrada se calculó con el método 4 (antes de 0.14.0): los meses de 2027 de las líneas con Niño no están corregidos. Sirve para trabajar; cuando cierres una proyección con 0.14.0, la reemplazará.",
  config_cambiada:
    "Cambiaron marcas relevantes, modalidades o conjuntos después de cerrar: el desglose por marca de la demanda puede no coincidir con el del stock.",
  stock_en_tiendas_inactivas: "Hay stock en tiendas desactivadas: no cuenta en el flujo futuro.",
  stock_sin_clave: "Hay stock que no se pudo ubicar en ninguna fila del flujo (marca o equivalencia sin clasificar).",
  entregas_sin_confirmar: "Hay entregas vencidas sin confirmar que el flujo sigue esperando: si ya llegaron, se cuentan dos veces hasta que confirmes su ingreso.",
  filas_sin_curva: "Hay filas con venta proyectada sin curva de estacionalidad: quedan fuera del IMI total.",
};

export type AvisoFila =
  | "intercompany_no_aplicable"
  | "sin_participaciones"
  | "stock_negativo"
  | "sin_curva"
  | "fila_sin_proyeccion"
  | "entregas_vencidas"
  | "posible_doble_conteo"
  | "demanda_parcial_sin_curva"
  | "regla_cambia_en_horizonte"
  | "regla_futura";

export type AvisoConciliacion = "ingreso_sin_registrar" | "recepcion_sin_respaldo" | "salida_neta" | "sin_mes_anterior" | "reclasificacion_probable";

// ─── Series y meses ───

/**
 * Una serie por magnitud, alineada con `datos.periodos` = `[k', k'+1 … H]` (sin historia: va en el detalle). Unidades enteras e IMI
 * con un decimal. `senal` y `fuera_de_rango` son cadenas de un carácter por periodo (`CARACTER_SENAL`; `"0"` o `"1"`).
 */
export type SerieFlujoApi = {
  demanda: number[];
  /** Entregas pendientes y recepciones de `m > k'`; en `k'` va el ingreso inferido del inventario. */
  ingresos: number[];
  /** `Σ_B R^B`: reposición directa esperada, solo en filas con subflujo (§0.9); `null` en el resto. */
  reposicion: number[] | null;
  stock: number[];
  /** `null` si no hay VPM (`sin_demanda` o `sin_curva`). Nunca negativo. */
  imi: (number | null)[];
  saldo: number[];
  exceso: number[];
  senal: string;
  fuera_de_rango: string;
  /**
   * 08h T3b · Las compras SIN OC por periodo (`[k', k'+1 … H]`, `0` en `k'`). En `FlujoApi.totales`, siempre (sin las filas sin curva, como el
   * resto de los totales); en la serie de una fila (08j), solo si algún mes es mayor que 0. Nunca entran en `ingresos`; en `stock`, `imi`, `saldo`,
   * `exceso` y `senal`, solo con `datos.incluye_sin_oc` (así, stock = stock anterior + ingresos + posibles si se incluyen + reposición − demanda).
   */
  posibles?: number[];
};

export type MesFlujoApi = {
  periodo: Mes;
  /** `true` en los meses publicados (`≤ k'`): `demanda` es la venta real. */
  real: boolean;
  demanda: number;
  /** `m > k'`: entregas pendientes y recepciones; `m ≤ k'`: ingreso inferido del inventario. */
  ingresos: number;
  ingreso_inferido: number | null;
  salida_inferida: number | null;
  recepciones_registradas: number | null;
  stock_fin: number;
  vpm: number | null;
  imi: number | null;
  objetivo_min: number;
  tope: number;
  saldo: number;
  exceso: number;
  senal: Senal;
  fuera_de_rango: boolean;
  /** `true` si el VPM de este mes usó demanda repetida más allá del horizonte. */
  extendido: boolean;
  /**
   * 08j · Las compras sin OC que entraron en el stock de este mes (solo con `incluye_sin_oc`). Va solo en los meses proyectados y solo si es
   * mayor que 0: en los subflujos y el resto es lo que hace cuadrar el stock de cada componente (stock anterior + entregas + posibles +
   * reposición − demanda). En la fila completa la pantalla usa `posibles_por_mes`, que llega en los dos modos.
   */
  posibles?: number;
};

/** El ingreso `[desde, hasta]` y el % directo observado agregado de doce meses (§0.14, supuesto 6). */
export type PctDirectoObservado12mApi = { desde: Mes; hasta: Mes; valor: number };

export type SubflujoApi = {
  marca_id: string;
  marca: string;
  regla_id: string;
  imi_min: number;
  imi_max: number;
  /** Puntos 0–100. */
  pct_directo: number;
  /** Del último mes conciliado, en puntos 0–100 (armado con `armarPctDirectoObservado`). */
  pct_directo_observado: PctDirectoObservado | null;
  /** Agregado de los doce meses: `Σ max(0, Ing^B − Rec^B) ÷ Σ V^B`. Se infla si no se registran las compras al CD de la marca. */
  pct_directo_observado_12m: PctDirectoObservado12mApi | null;
  /** Fracción 0–1. */
  part: number;
  stock_k: number;
  meses: (MesFlujoApi & { reposicion_esperada: number })[];
  resumen: { senal: Senal; imi_k: number | null; saldo_n_meses: number };
};

// ─── Conciliación (§0.5, 4.3b) ───

/** Confirmar el ingreso de una entrega en el mes de la fila conciliada (el mes X). */
export type SugerenciaApi = {
  tipo: "vencida" | "adelantada";
  linea_id: string;
  compra_id: string;
  compra_numero: string;
  entrega_id: string;
  periodo_entrega: Mes;
  unidades: number;
  /** `false` en los lotes en `0.13.0`: la pantalla muestra «Ver compra». */
  boton: boolean;
  /** `revision` vigente de la compra de la línea (la llena el servicio). Informativa desde 08e: «Aceptar sugerencia» se retiró. */
  revision?: number;
};

export type ConciliacionFilaApi = {
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  ruta: string;
  agrupacion_marca: string;
  /** Filas «de la cual JH»: la marca del subflujo; nulo en la fila completa. */
  marca_id: string | null;
  marca: string | null;
  /** Mes conciliado = el mes X de las sugerencias. */
  periodo: Mes;
  venta: number;
  stock_inicio: number | null;
  stock_fin: number;
  ingreso_inferido: number | null;
  salida_inferida: number | null;
  recepciones_registradas: number;
  entregas_programadas: number;
  sin_registrar: number;
  sin_respaldo: number;
  avisos: AvisoConciliacion[];
  sugerencias: SugerenciaApi[];
  /** Solo filas de marca con regla: `max(0, Ing^B − Rec^B) ÷ V^B` en puntos 0–100 y el `pct_directo` de la regla al lado. */
  pct_directo_observado: PctDirectoObservado | null;
  pct_directo_regla: number | null;
  mia: boolean;
};

export type TotalesConciliacionApi = {
  venta: number;
  ingreso_inferido: number;
  salida_inferida: number;
  recepciones_registradas: number;
  entregas_programadas: number;
  sin_registrar: number;
  sin_respaldo: number;
};

/** «Avisos del mes»: cuántas filas lo tienen (`unidades` solo en `salida_neta`, con signo). */
export type AvisoMesConciliacionApi = { aviso: AvisoConciliacion; filas: number; unidades: number | null };

export type ConciliacionApi = {
  periodo: Mes;
  mes_anterior_publicado: boolean;
  filas: ConciliacionFilaApi[];
  totales: TotalesConciliacionApi;
  avisos: AvisoMesConciliacionApi[];
};

// ─── Filas ───

export type ResumenFilaApi = {
  senal: Senal;
  imi_k: number | null;
  vpm_k: number | null;
  vpm_real_k: number | null;
  /** `Σ C_m` de los próximos `N` meses (`meses_tarjeta`). */
  saldo_n_meses: number;
  /** `Σ I_m` del horizonte. */
  en_camino: number;
  primer_mes_falta: Mes | null;
  exceso_desde: Mes | null;
  primer_mes_fuera_de_rango: Mes | null;
  /** Unidades de entregas vencidas sin confirmar (§0.5). */
  por_confirmar: number;
  /** De ellas, las que el inventario publicado ya respalda. */
  posible_doble_conteo: number;
  /**
   * 08h T3b · Unidades POSIBLES (compras sin OC; hoy, borradores) que ingresan en el horizonte. Nunca suman a «En camino»; al stock, al IMI y al
   * saldo, solo con «Incluir compras sin OC» (08j). COMPACTO: ausente si es 0.
   */
  posibles?: number;
};

export type FilaFlujoApi = {
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  genero: string;
  mundo: string;
  linea: string;
  equivalencia: string | null;
  agrupacion_marca: string;
  nivel: "GML" | "GMLE";
  responsable: { perfil_id: string; nombre: string } | null;
  mia: boolean;
  stock_k: { cd: number; tiendas: number; total: number };
  meses: MesFlujoApi[];
  subflujos_resumen: { marca: string; senal: Senal; imi_k: number | null; rango: [number, number] }[];
  resumen: ResumenFilaApi;
  avisos: AvisoFila[];
  /** 07k §3.3: Δ de la demanda del horizonte frente a la foto de referencia de la viva (0 si no cambió o no hay foto). */
  cambio_vs_foto_u?: number;
  /** 07k §3.3: su registro base vigente es una propuesta que hoy bloquearía el cierre («Sin decidir»). */
  sin_decidir?: boolean;
};

/**
 * El resumen de una fila de la LISTA: sin `vpm_real_k`, `primer_mes_fuera_de_rango`, `primer_mes_falta` ni `exceso_desde` (la lista
 * no los usa; el detalle de la fila y las tarjetas de Huecos sí los traen). Es lo que mantiene `GET /api/flujo` bajo 1,5 MB.
 */
export type ResumenListaApi = Omit<ResumenFilaApi, "vpm_real_k" | "primer_mes_fuera_de_rango" | "primer_mes_falta" | "exceso_desde">;

/** Fila de la lista: `serie` en lugar de `meses`, sin nombres (van en `catalogo`) y con `ResumenListaApi`. */
export type FilaFlujoListaApi = Omit<
  FilaFlujoApi,
  "meses" | "genero" | "mundo" | "linea" | "equivalencia" | "agrupacion_marca" | "nivel" | "responsable" | "resumen"
> & { resumen: ResumenListaApi; serie: SerieFlujoApi };

export type EntregaDetalleApi = {
  compra_id: string;
  numero: string;
  proveedor: string;
  linea_id: string;
  entrega_id: string;
  tipo: TipoLinea;
  marca: string | null;
  agrupacion_marca: string;
  tallas: string;
  unidades: number;
  pendiente: number;
  periodo: Mes;
  vencida: boolean;
  estado: string;
};

export type FilaFlujoDetalleApi = FilaFlujoApi & {
  /** Los doce meses cerrados `k'−11 … k'`. */
  historia: { periodo: Mes; venta: number; stock_fin: number; ingreso_inferido: number | null }[];
  al_barrer: { periodo: Mes; marcas: { marca_id: string; marca: string; unidades: number }[] }[];
  subflujos: SubflujoApi[];
  /** El resto de la fila (`D − Σ D^B`, con el 4–8 general); nulo sin subflujos. */
  resto: { meses: MesFlujoApi[] } | null;
  conciliacion: ConciliacionFilaApi[];
  /**
   * Las entregas FIRMES pendientes de la fila. Alias de las llegadas firmes pendientes (08h, §3.2): se filtra igual que `llegadas` (un comprador en
   * una fila que no es de sus GM lo recibe vacío, decisión 297). La pantalla nueva usa `llegadas`.
   */
  entregas: EntregaDetalleApi[];
  /**
   * 08h T3b · Posibles (compras sin OC) de la fila por mes del horizonte (`k'+1 … H`, todos los meses, con 0). Iguales en los dos modos; entran en
   * `meses` (stock, IMI, saldo, exceso, señal) solo con `incluye_sin_oc` (08j). `meses[].ingresos` es siempre solo con OC.
   */
  posibles_por_mes: { periodo: Mes; unidades: number }[];
  /** 08j · El modo con que se calculó la fila (`sin_oc` de la consulta; `true` por defecto). */
  incluye_sin_oc: boolean;
  /**
   * 08h T3b · Las llegadas de la fila (§2.10): firmes, posibles y las recibidas en un mes sin publicar (las que suman en «En camino»). Sin
   * canceladas ni recibidas de meses ya publicados: se piden a `GET /api/flujo/llegadas` con la fila e `incluir`. Orden por defecto
   * (`ordenarLlegadas`). Vacío con `llegadas_ocultas: true` para un comprador si la fila no es de sus GM (decisión 297).
   */
  llegadas: LlegadaApi[];
  llegadas_ocultas: boolean;
  /** Totales por estado y cuadre de las llegadas de la fila contra su «En camino» y su «Por confirmar» (R-21). */
  llegadas_totales: TotalesLlegadasApi;
  llegadas_cuadre: CuadreLlegadasApi;
};

// ─── Llegadas (08h T3b, §2.10, §3.2 y §4.5) ───

/**
 * Estado de una llegada (`estadoLlegada` de `llegadas.ts`), EN EL ORDEN DEL RECORRIDO: es el orden de «agrupar por estado» y el desempate del
 * orden por defecto. 08h (T2): lo posible ya no es un único `borrador` sino la etapa de la compra (`negociacion`, `propuesta`,
 * `aprobacion_jpa`, `aprobacion_sa`, al principio y en ese orden) y suma `desestimada` (al final, con `cancelada`); lo demás no cambia.
 */
export const ESTADOS_LLEGADA = [
  "negociacion",
  "propuesta",
  "aprobacion_jpa",
  "aprobacion_sa",
  "oc_sin_embarque",
  "embarque_planificado",
  "en_transito",
  "retrasado",
  "vencida_por_cerrar",
  "recibida",
  "cancelada",
  "desestimada",
] as const;
export type EstadoLlegada = (typeof ESTADOS_LLEGADA)[number];

/** Los estados POSIBLES (antes de la OC, «compras sin OC»): sello «posible». Al stock suman solo con «Incluir compras sin OC» (08j). */
export const ESTADOS_LLEGADA_POSIBLES: readonly EstadoLlegada[] = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa"];
/** Ocultos por defecto en las tablas (se piden con `incluir`). */
export const ESTADOS_LLEGADA_OCULTOS: readonly EstadoLlegada[] = ["cancelada", "desestimada"];

/** Posición de cada estado en el recorrido (0 = el primero). */
export const ORDEN_ESTADO_LLEGADA: Record<EstadoLlegada, number> = Object.fromEntries(ESTADOS_LLEGADA.map((e, i) => [e, i])) as Record<EstadoLlegada, number>;

/** Rótulos (siempre texto, nunca solo color). «Vencida · por cerrar» es el término de 08e y reemplaza «Vencida · por confirmar». */
export const ETIQUETA_ESTADO_LLEGADA: Record<EstadoLlegada, string> = {
  negociacion: "Negociación",
  propuesta: "Propuesta",
  aprobacion_jpa: "Aprobación JPA",
  aprobacion_sa: "Aprobación SA",
  oc_sin_embarque: "OC emitida · sin embarque",
  embarque_planificado: "Embarque planificado",
  en_transito: "En tránsito",
  retrasado: "Retrasado",
  vencida_por_cerrar: "Vencida · por cerrar",
  recibida: "Recibida",
  cancelada: "Cancelada",
  desestimada: "Desestimada",
};

/** Sello de las llegadas posibles. */
export const SELLO_POSIBLE = "posible";
/** Ayuda de «Recibida» (decisión 262). */
export const AYUDA_RECIBIDA = "Salió de Por recibir. No suma al stock: el stock real es el que se carga cada mes.";

/**
 * Una llegada = una PARTE DE ENTREGA en una fila (§2.10): la entrega entera si no está en un embarque; si lo está, lo asignado a cada embarque
 * o paquete más el resto suelto. En un lote, la parte de su reparto en la fila. SIN COSTOS (la ven todos los roles).
 */
export type LlegadaApi = {
  /** Estable entre lecturas (sirve de `key`): tipo, entrega, fila, marca y parte. */
  id: string;
  compra_id: string;
  numero: string;
  numero_oc: string | null;
  proveedor: string;
  /** Etapa de la compra (08h); `null` solo si no se pudo leer la compra. */
  etapa: EtapaCompra | null;
  linea_id: string;
  entrega_id: string;
  tipo: TipoLinea;
  /** Marca de la parte tal como está en la compra (la de la línea o la de la fila del reparto); nula si la línea es por agrupación. */
  marca: string | null;
  agrupacion_marca: string;
  /** «HOMBRE · URBANO · DENIM» (con «› equivalencia» si la fila la tiene). */
  gml: string;
  equivalencia: string | null;
  /** La fila del flujo (para el enlace al detalle y para agrupar). */
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  tallas: string;
  /** Mes de la entrega (la llegada esperada, §2.9). */
  llegada_esperada: Mes;
  /** §2.10: el mes de ingreso del paquete o del embarque si la parte está en uno; si no, el de la entrega; en una recibida, el de la recepción. */
  fecha_llegada: Mes;
  /** Día (`aaaa-mm-dd`) cuando se conoce: el ingreso del paquete o del embarque, o la fecha de la recepción. */
  fecha_llegada_dia: string | null;
  /** Lo que la fila todavía espera de ella: el pendiente si es firme, las unidades si es posible, lo recibido si es recibida, lo programado si se canceló. */
  unidades: number;
  /** Pendiente de la parte (0 en recibidas y canceladas). */
  pendiente: number;
  /** OC emitida (`confirmada` o `recibida`): suma al stock proyectado y a «Por recibir». */
  firme: boolean;
  estado: EstadoLlegada;
  embarque: { id: string; codigo: string; estado: string } | null;
  paquete: { id: string; codigo: string } | null;
  /** Mes de la entrega `≤ k'` con algo pendiente (firme: «Vencida · por cerrar»; posible: «llegada esperada vencida»). */
  vencida: boolean;
  /** Ingresa después de `horizonte.hasta`: no entra en el cuadre (chip «Fuera del horizonte»). */
  fuera_horizonte: boolean;
  /** Solo en `recibida`: mes de la recepción, si la escribió un cierre de 08e y si su mes no está publicado (entonces suma en «En camino»). */
  recibida: { periodo: Mes; cerrada: boolean; mes_sin_publicar: boolean } | null;
};

/**
 * Totales de las llegadas (§3.2). `por_estado` suma las unidades de las llegadas DEVUELTAS (con `incluir`); el resto no depende de `incluir`.
 * Todo lo de «dentro del horizonte» es lo que el flujo ubicó en una fila con mes de ingreso `≤ horizonte.hasta`.
 */
export type TotalesLlegadasApi = {
  por_estado: Record<EstadoLlegada, number>;
  /** Firmes pendientes dentro del horizonte (OC sin embarque, embarque planificado, en tránsito, retrasado y vencidas por cerrar). */
  firme_pendiente: number;
  /** Recibidas en un mes todavía no publicado (`recibida_periodo > k'`) dentro del horizonte: el flujo ya las cuenta como ingreso. */
  recibidas_sin_publicar: number;
  /** Posibles dentro del horizonte. */
  posibles: number;
  /** `firme_pendiente + recibidas_sin_publicar`: lo que cuadra con «En camino». */
  en_camino: number;
  /** Vencidas por cerrar: lo que cuadra con «Por confirmar». */
  por_confirmar: number;
  /** Ingresan después de `horizonte.hasta`: aparte, fuera del cuadre. */
  fuera_horizonte: { firmes: number; posibles: number };
  /** Partes pendientes de un lote sin reparto guardado o de una marca sin agrupación: sin fila ni GML, fuera del cuadre. `lotes` = líneas distintas. */
  sin_fila: {
    firmes: number;
    posibles: number;
    lotes: number;
    /**
     * La parte de lo anterior (ya incluida en `firmes`, `posibles` y `lotes`) que son lotes sin GML que no se pudieron acotar al grupo o filtro
     * pedido: se muestran rotulados `ETIQUETA_SIN_FILA_RED`. Ausente si no hay. Nunca llega a un comprador (para él, los lotes sin GML son 0).
     */
    de_toda_la_red?: { firmes: number; posibles: number; lotes: number };
  };
};

/** Rótulo de los lotes sin GML que no se pudieron acotar al filtro (`sin_fila.de_toda_la_red`). */
export const ETIQUETA_SIN_FILA_RED = "de toda la red";

/** Cuadre R-21 contra los totales del flujo de las MISMAS filas (las visibles para quien pregunta). */
export type CuadreLlegadasApi = {
  /** `Σ resumen.en_camino` de las filas. */
  en_camino_totales: number;
  /** `Σ resumen.por_confirmar` de las filas. */
  por_confirmar_totales: number;
  /** `Σ resumen.posibles` de las filas. */
  posibles_totales: number;
  /** `totales.en_camino = en_camino_totales`, `totales.por_confirmar = por_confirmar_totales` y `totales.posibles = posibles_totales`. */
  cuadra: boolean;
};

/** Lo que `incluir` puede pedir además de lo de siempre. Hasta 08h `desestimadas` y `canceladas` piden lo mismo (toda compra cancelada sale `cancelada`). */
export const INCLUIR_LLEGADAS = ["desestimadas", "canceladas", "recibidas"] as const;
export type IncluirLlegadas = (typeof INCLUIR_LLEGADAS)[number];

/** `GET /api/flujo/llegadas`. */
export type LlegadasApi = {
  k_prima: Mes;
  horizonte: { desde: Mes; hasta: Mes };
  /** Filas del flujo cuyas llegadas vienen en la respuesta. */
  filas_incluidas: number;
  /** Comprador: filas del alcance pedido que no son de sus GM (decisión 297; regla de presentación). 0 para los demás roles. */
  filas_ocultas: number;
  /** Comprador sin combinaciones género × mundo asignadas («No tienes GM asignados…»). Siempre `false` para los demás roles. */
  sin_gm: boolean;
  llegadas: LlegadaApi[];
  totales: TotalesLlegadasApi;
  cuadre: CuadreLlegadasApi;
  /**
   * Solo con `incluir=canceladas|desestimadas`: `true` si había más compras canceladas que el tope de lectura (`TOPE_COMPRAS_CANCELADAS_LLEGADAS`,
   * las más recientes por fecha de compra) y alguna podría faltar. Ausente si no.
   */
  canceladas_incompletas?: true;
};

// ─── Huecos ───

/**
 * Lo que la tarjeta muestra además del resumen (p. ej. «falta en oct (83) y desde feb», «En camino 500 u (nov)»). COMPACTO (tope de
 * `GET /api/flujo/huecos`, 0,4 MB con 1 600 tarjetas): un campo en cero o nulo NO viaja; ausente = `0` / `null`.
 */
export type DetalleTarjetaApi = {
  saldo_primer_mes?: number;
  exceso_primer_mes?: number;
  en_camino_primer_mes?: { periodo: Mes; unidades: number };
  /** Primer mes de un nuevo tramo de falta después de uno sin falta. */
  falta_desde?: Mes;
};

/** El resumen de la tarjeta: solo lo que la tarjeta usa (sin `vpm_k`, `vpm_real_k` ni `primer_mes_fuera_de_rango`, que sí trae la lista). Un campo en cero o nulo NO viaja. */
export type ResumenTarjetaApi = {
  senal: Senal;
  saldo_n_meses: number;
  /** Ausente = sin IMI (sin curva o sin demanda). */
  imi_k?: number;
  en_camino?: number;
  primer_mes_falta?: Mes;
  exceso_desde?: Mes;
  por_confirmar?: number;
  posible_doble_conteo?: number;
};

/**
 * Una tarjeta de Huecos. Los nombres y los ids largos NO viajan aquí: `nodo` y `agrupacion` son índices en `HuecosApi.catalogo`
 * (`nodos[nodo]`, `agrupaciones[agrupacion]`). `mia` solo viaja si es `true`; `subflujos_resumen` solo si hay subflujos.
 */
export type TarjetaHuecoApi = {
  nodo: number;
  agrupacion: number;
  mia?: true;
  stock_k: { cd: number; total: number };
  resumen: ResumenTarjetaApi;
  detalle: DetalleTarjetaApi;
  subflujos_resumen?: FilaFlujoApi["subflujos_resumen"];
  /** 07k §3.3: solo si no es 0 (Δ de la demanda del horizonte frente a la foto de referencia). */
  cambio_vs_foto_u?: number;
  /** 07k §3.3: solo si es `true`. */
  sin_decidir?: true;
};

/** Una agrupación de marca del catálogo de Huecos (el id sirve para el enlace a la fila). */
export type EntradaCatalogoHuecosApi = { id: string; nombre: string };

/**
 * Un nodo del árbol (GML o GMLE) del catálogo de Huecos: `genero`, `mundo` y `linea` son índices en las listas de nombres de
 * `generos`, `mundos` y `lineas`. `equivalencia_id` y `equivalencia` solo viajan en filas de equivalencia (GMLE).
 */
export type NodoHuecosApi = {
  gml_id: string;
  equivalencia_id?: string;
  genero: number;
  mundo: number;
  linea: number;
  equivalencia?: string;
};

/**
 * Los ids de género, mundo y línea del catálogo de Huecos (UX 3 §3.4.2, decisión 410), en arreglos PARALELOS a `generos`, `mundos` y
 * `lineas` (mismo índice, mismo largo). `null` donde el nombre es el de reemplazo `"—"` de un nodo sin nombre, que no tiene id: el filtro
 * por id lo ignora. La equivalencia uno a uno entre nombre e id la da el índice único por `nombre` de las tres tablas.
 */
export type IdsCatalogoHuecosApi = {
  generos: (string | null)[];
  mundos: (string | null)[];
  lineas: (string | null)[];
};

/**
 * Los nombres de `GET /api/flujo/huecos`, una sola vez y solo de lo que aparece en las tarjetas devueltas. `generos`, `mundos` y
 * `lineas` son listas de NOMBRES sin repetir; `ids` trae, en paralelo, el id de cada nombre (UX 3: la pantalla filtra por id).
 * `responsables` se indexa por `"<índice de género>|<índice de mundo>"` (p. ej. `"0|3"`), no por ids.
 */
export type CatalogoHuecosApi = {
  generos: string[];
  mundos: string[];
  lineas: string[];
  ids: IdsCatalogoHuecosApi;
  nodos: NodoHuecosApi[];
  agrupaciones: EntradaCatalogoHuecosApi[];
  responsables: Record<string, { perfil_id: string; nombre: string }>;
};

// ─── Reparto y reglas (proyecciones reducidas de M12 y M13) ───

/** Proyección reducida de `RepartoVigenteApi` (M12): sin `fuente` ni `hasta_periodo`. */
export type RepartoFlujoApi = {
  marca_id: string;
  marca: string;
  reparto_id: string;
  version: number;
  modo: "anual" | "por_temporada";
  alcance: { generos: string[]; mundos: string[]; lineas: string[] };
  error_reparto_pp: number | null;
  temporadas_usadas: TemporadasConfig;
  filas: { gml_id: string; equivalencia_id: string | null; temporada: Temporada | null; participacion: number }[];
};

/** Proyección reducida de `ReglaIntercompanyApi` (M13): sin `nota` ni `usuario_nombre`. */
export type ReglaFlujoApi = {
  id: string;
  marca_id: string;
  marca: string;
  gml_id: string;
  equivalencia_id: string | null;
  vigente_desde: Mes;
  hasta_derivado: Mes | null;
  imi_min: number;
  imi_max: number;
  /** Puntos 0–100. */
  pct_directo: number;
};

export type ParametrosFlujoApi = {
  imi_min: number;
  imi_max: number;
  meses_tarjeta: number;
  extender_horizonte: boolean;
  temporadas: TemporadasConfig;
  umbral_conciliacion_u: number;
  umbral_conciliacion_pct: number;
  usuario_nombre: string | null;
  updated_at: string | null;
};

/** Cuerpo de `PUT /api/flujo/parametros`: todos los campos (la fila es única y se reemplaza). */
export type ParametrosFlujoCuerpo = Omit<ParametrosFlujoApi, "usuario_nombre" | "updated_at">;

// ─── Lista de flujo ───

export type DatosFlujoApi = {
  /** 07k §3.3: la proyección de la que sale la demanda (la viva, su foto con un cálculo en curso o, antes del paso, la cerrada). */
  proyeccion: OrigenProyeccionFlujoApi;
  /** La proyección leída (nombre heredado de antes de 07k; con viva es la viva o su foto). */
  cerrada: { id: string; nombre: string; hasta_periodo: Mes; anio_en_curso: number; version_metodo: number; periodo_referencia: { desde: Mes; hasta: Mes } | null };
  /** `hasta_periodo` de la cerrada. */
  k: Mes;
  /** Último mes publicado y terminado: el flujo arranca con su stock. */
  k_prima: Mes;
  horizonte: { desde: Mes; hasta: Mes };
  /** `[k', k'+1 … H]`, una sola vez para todas las series. */
  periodos: Mes[];
  parametros: ParametrosFlujoApi;
  avisos: AvisoFlujo[];
  stock_excluido: { stock: number; unidades: number };
  stock_sin_clave: number;
  /** Entregas vencidas sin confirmar (§0.5) y cuántas de ellas respalda el inventario publicado. */
  por_confirmar: { entregas: number; unidades: number; con_respaldo_entregas: number; con_respaldo_unidades: number };
  /** Filas sin curva: fuera del IMI de los totales (§0.10). */
  filas_sin_curva: { filas: number; venta_anual: number; stock: number };
  /** La huella del cálculo, la misma en los dos modos de `incluye_sin_oc`. */
  huella: string;
  /** 08j · `true` = las compras sin OC suman al stock, al IMI, al saldo, al exceso y a la señal (`sin_oc` ausente o «1»); `false` = solo con OC. */
  incluye_sin_oc: boolean;
};

export type NodoCatalogoFlujoApi = {
  genero_id: string;
  mundo_id: string;
  /** La línea del nodo (la llena el servicio): permite filtrar por línea en el navegador. */
  linea_id?: string;
  genero: string;
  mundo: string;
  linea: string;
  equivalencia: string | null;
  nivel: "GML" | "GMLE";
};

/**
 * Nombres una sola vez (§0.6). `nodos` se indexa por `equivalencia_id` si la fila lo tiene y, si no, por `gml_id`;
 * `responsables` por `genero_id|mundo_id`.
 */
export type CatalogoFlujoApi = {
  nodos: Record<string, NodoCatalogoFlujoApi>;
  agrupaciones: Record<string, string>;
  responsables: Record<string, { perfil_id: string; nombre: string }>;
};

export type CombinacionApi = { genero_id: string; mundo_id: string };

export type FlujoApi = {
  datos: DatosFlujoApi;
  catalogo: CatalogoFlujoApi;
  filas: FilaFlujoListaApi[];
  /** El IMI sin las filas sin curva (§0.10). */
  totales: SerieFlujoApi;
  mis_combinaciones: CombinacionApi[];
};

/** `GET /api/flujo/huecos`: la cabecera de la lista, el catálogo de nombres y las tarjetas (compactas: ≤ 0,4 MB con 1 600). */
export type HuecosApi = {
  datos: DatosFlujoApi;
  /** Los próximos `N` meses del saldo de las tarjetas (`?meses=`, por defecto `parametros.meses_tarjeta`). */
  meses: number;
  catalogo: CatalogoHuecosApi;
  tarjetas: TarjetaHuecoApi[];
  mis_combinaciones: CombinacionApi[];
};

// ─── Filtros (query string) ───

export const SOLO_FLUJO = ["falta", "exceso", "quiebre", "por_confirmar"] as const;
export type SoloFlujo = (typeof SOLO_FLUJO)[number];
export const SOLO_CONCILIACION = ["sin_registrar", "sin_respaldo", "entregas_vencidas", "por_confirmar"] as const;
export type SoloConciliacion = (typeof SOLO_CONCILIACION)[number];

export type FiltrosFlujo = {
  genero_id?: string;
  mundo_id?: string;
  linea_id?: string;
  agrupacion_marca_id?: string;
  solo?: SoloFlujo;
  mio?: boolean;
  meses?: number;
  /** 08j · «Incluir compras sin OC»: solo `false` viaja (`sin_oc=0`); ausente o `true` = el defecto (suman). */
  incluye_sin_oc?: boolean;
};

export type FiltrosConciliacion = Omit<FiltrosFlujo, "solo" | "meses" | "agrupacion_marca_id" | "incluye_sin_oc"> & { periodo?: Mes; solo?: SoloConciliacion };

// ─── Errores ───

export type CodigoErrorFlujo = "sin_proyeccion" | "sin_mes" | "sugerencia_vencida" | "tipo_no_disponible" | "fila_no_encontrada";

export const ESTADO_HTTP_ERROR_FLUJO: Record<CodigoErrorFlujo, number> = {
  sin_proyeccion: 404,
  sin_mes: 404,
  sugerencia_vencida: 409,
  tipo_no_disponible: 409,
  fila_no_encontrada: 404,
};

export const MENSAJE_ERROR_FLUJO: Record<CodigoErrorFlujo, string> = {
  // Neutro (vale con viva y antes del paso); el servicio del Flujo manda el texto preciso con `mensajeSinProyeccion`.
  sin_proyeccion: "No hay una proyección que alimente el flujo para estos meses. Revísalo en Proyección.",
  sin_mes: "Ese mes no está publicado en Venta y stock.",
  sugerencia_vencida: "La conciliación cambió: recarga.",
  tipo_no_disponible: "Esta sugerencia es de un lote que toca varias filas: confirma el ingreso desde la compra.",
  fila_no_encontrada: "No encontramos esa fila en el flujo.",
};
