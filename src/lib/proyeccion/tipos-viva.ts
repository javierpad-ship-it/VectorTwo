import type { RolPlanificacion } from "@/lib/auth/roles";
import type { PrerrequisitosProyeccionApi, ProyeccionApi, RespuestaProyeccionApi } from "./tipos-api";
import type { SaludApi, SaludBarataApi } from "./salud";
import type { Cubre, FuenteCompras, MotivoFoto, TipoFotoApi } from "./viva-reglas";

/**
 * 07k (E1): contratos de la API de la proyección viva (§3.2 y §3.3). Solo tipos: los comparten el servidor y el navegador.
 */

export type { SaludApi, SaludBarataApi, SaludGrupo, SaludGravedad } from "./salud";
export type { Cubre, FuenteCompras, MotivoFoto, TipoFotoApi } from "./viva-reglas";

/** La foto de referencia de `(año de la viva, k')`. `es_la_viva = true` cuando todavía no existe (R6: la viva no cambió desde entonces). */
export type FotoReferenciaApi = { id: string; nombre: string; periodo: string; es_la_viva: boolean };

/** `GET /api/proyeccion/viva`. */
export type ProyeccionVivaApi = ProyeccionApi & {
  es_viva: true;
  revision: number;
  calculo_incompleto: boolean;
  salud: SaludApi[];
  foto_referencia: FotoReferenciaApi | null;
  /** Δ u por año entre la viva y su foto de referencia (`resumen.totales`); vacío si no hay foto (R6). */
  cambios_desde_foto: { anio: number; delta_u: number }[];
  ultimo_evento: { tipo: string; usuario_nombre: string; created_at: string } | null;
  /** Último mes publicado y terminado (`aaaa-mm`); `null` sin meses publicados. */
  k_prima: string | null;
};

/**
 * `GET /api/proyeccion` desde 07k: lo de siempre (sin las fotos en `proyecciones`) más la viva (`null` antes del paso) y, desde E3, si ya se puede
 * abrir el año siguiente (`cambio_de_anio`).
 */
export type RespuestaProyeccionConVivaApi = RespuestaProyeccionApi & { viva: ProyeccionVivaApi | null; cambio_de_anio: CambioDeAnioApi };

// ─── E3: cambio de año (§3.2, §4.5, §5.6) ───

/**
 * `GET /api/proyeccion` → `cambio_de_anio`. `disponible` cuando el último mes publicado y terminado (`k'`) es del año siguiente al de la viva (con
 * enero publicado). `anio_nuevo` es el año que se abriría (`null` sin viva). `motivo` dice en castellano por qué todavía no (`null` si está
 * disponible). `en_preparacion_id`: la proyección del año nuevo que dejó una vista previa (se reutiliza al confirmar si nada cambió), o `null`.
 */
export type CambioDeAnioApi = {
  disponible: boolean;
  anio_nuevo: number | null;
  motivo: string | null;
  en_preparacion_id: string | null;
};

/** `POST /api/proyeccion/cambio-de-anio`. Para abrir (`simular: false`) hace falta `confirmacion: true` (la casilla «Entiendo que Compras pasará a…»). */
export type CambioDeAnioCuerpo = { simular: boolean; confirmacion?: true };

/** Por qué una decisión del año nuevo de la viva no quedó igual en la del año nuevo (los de `registrar_herencia_anio`, 0056). */
export type MotivoNoHeredada = "sin_fila" | "fila_inactiva" | "sin_registro" | "registro_inactivo" | "sin_decidir" | "escalada" | "decidido_distinto";

/** Una decisión que no se heredó. `objetivo = "registro"` lleva `clave`; `"total_tienda"`, `tienda_id`. `nombre`: la fila o la tienda, para leer. */
export type NoHeredadaApi = {
  objetivo: "registro" | "total_tienda";
  clave: string | null;
  tienda_id: string | null;
  nombre: string;
  motivo: MotivoNoHeredada;
  /** Lo decidido en la viva saliente. */
  decidido: number;
  /** Lo que quedó en la nueva (`null` si no hay registro o no está decidido). */
  decidido_nueva: number | null;
};

/** Una decisión heredada que ya quedó por debajo de lo vendido en los meses reales del año nuevo (se avisa; no se rechaza). */
export type BajoVendidoApi = {
  objetivo: "registro" | "total_tienda";
  clave: string | null;
  tienda_id: string | null;
  nombre: string;
  decidido: number;
  vendido: number;
};

/** Lo que dice la herencia (vista previa y resultado del pase). */
export type HerenciaApi = {
  /** El año que se abre (`Y+1` de la viva). */
  anio_nuevo: number;
  /** El último mes publicado (`aaaa-mm`): la nueva se calcula con la venta hasta ese mes. */
  k: string;
  heredadas: number;
  no_heredadas: NoHeredadaApi[];
  bajo_vendido: BajoVendidoApi[];
  /** Cuántas no heredadas hay por motivo. */
  por_motivo: Partial<Record<MotivoNoHeredada, number>>;
};

/**
 * Respuesta de la vista previa (`simular: true`, `200`): la herencia calculada y lo que avisa el cálculo del año nuevo. `prerrequisitos.bloquea`
 * llega siempre vacío (si algo bloquea, la ruta responde `409 prerrequisitos`). Deja preparada la proyección del año nuevo (`en_preparacion`, sin
 * `es_viva`): Compras sigue leyendo la viva hasta confirmar.
 */
export type SimulacionCambioDeAnioApi = HerenciaApi & {
  simulado: true;
  /** Nombre de la viva de hoy, que pasará a foto «Cierre Y–Y+1». */
  viva: { id: string; nombre: string; anio_en_curso: number };
  en_preparacion: { id: string; nombre: string; hasta_periodo: string; calculado_at: string | null; reutilizada: boolean };
  prerrequisitos: PrerrequisitosProyeccionApi;
};

/** Respuesta de abrir el año (`simular: false`, `201`): la viva nueva (como `GET /api/proyeccion/viva`) más el resumen del pase. */
export type CambioDeAnioConfirmadoApi = ProyeccionVivaApi & {
  cambio_de_anio: HerenciaApi & {
    /** La viva saliente, ahora foto de solo lectura «Cierre Y–Y+1». */
    foto_cierre: { id: string; nombre: string };
    /** La foto de referencia del año nuevo para `k'` (su estado de partida). */
    foto_referencia_id: string | null;
    /** `true` si el pase ya se había hecho (reintento): no se cambió nada. */
    repetida: boolean;
  };
};

/** Los `409` (y dos `500`) con código de la ruta de cambio de año. */
export type CodigoCambioDeAnio =
  | "sin_viva"
  | "anio_no_disponible"
  | "en_preparacion"
  | "prerrequisitos"
  | "calculo_en_curso"
  | "datos_cambiaron"
  | "viva_cambio"
  | "payload_invalido"
  | "poscondicion"
  | "operacion_cruzada";

/** Una foto en la lista (`GET /api/proyeccion/fotos`) y la respuesta de «Guardar foto». */
export type FotoApi = {
  id: string;
  nombre: string;
  /** Uno de los cuatro tipos que ve Javier («Mensual» incluye la cerrada anterior). */
  motivo: TipoFotoApi;
  /** El motivo guardado en la base (`cerrada_anterior` se distingue para la nota «cerrada del 7-nov»). */
  motivo_db: string;
  /** Los meses (`aaaa-mm`) de los que es foto de referencia. */
  meses_referencia: string[];
  foto_tomada_at: string;
  /** «Automática» en las mensuales que toma el sistema. */
  foto_por_nombre: string;
  hasta_periodo: string;
  anio_en_curso: number;
  nota: string | null;
  totales: { anio: number; total: number }[];
};

export type ListaFotosApi = {
  fotos: FotoApi[];
  /** El «Archivo anterior»: archivadas y cerradas sin `foto_motivo` (de antes de 07k), solo en la primera página. */
  archivadas: ProyeccionApi[];
  /** Cursor de la página siguiente (`foto_tomada_at|id`), o `null`. */
  siguiente: string | null;
};

/** `POST /api/proyeccion/fotos` (foto manual). */
export type GuardarFotoCuerpo = { nombre: string; nota?: string | null };

/** §3.3: el origen de la demanda que ven Flujo, Huecos y Compras. */
export type OrigenProyeccionFlujoApi = {
  id: string;
  nombre: string;
  fuente: FuenteCompras;
  motivo_foto: MotivoFoto;
  cubre: Cubre;
  /** Revisión de la viva (sube una vez por transacción que la escribe); `null` sin viva (modo de transición). */
  revision: number | null;
  /** Cuándo cambió por última vez lo que lee Compras (`proyeccion_revision.cambiada_at`, o `updated_at`). */
  actualizada_at: string | null;
  hasta_periodo: string;
  foto_referencia: { id: string; nombre: string; periodo: string } | null;
  cambio_vs_foto_u: { anio: number; delta_u: number }[];
  salud_barata: SaludBarataApi;
};

// ─── E2a: Historial (§12.3.1 a §12.3.3) ───

/** Los 14 tipos de evento que admite la base (`proyeccion_eventos_tipo_check`); `foto`, `cambio_de_anio` y `paso_a_viva` los inserta SQL. */
export type TipoEventoApi =
  | "decision"
  | "decision_tienda"
  | "ia"
  | "aplicar_curva"
  | "parametros"
  | "recalcular"
  | "avanzar_corte"
  | "lote_aprobacion"
  | "lote_cola_larga"
  | "lote_mesa"
  | "deshacer"
  | "foto"
  | "cambio_de_anio"
  | "paso_a_viva";

/**
 * El filtro de la lista. `decisiones`: decision, decision_tienda, ia y deshacer SIN `lote_id`; `lotes`: lote_* y deshacer CON `lote_id`; `calculo`:
 * recalcular, avanzar_corte, aplicar_curva y parametros; `fotos`: foto, cambio_de_anio y paso_a_viva.
 */
export type GrupoEventoApi = "decisiones" | "lotes" | "calculo" | "fotos";

export type MotivoNoDeshacible =
  /** recalcular, avanzar_corte, aplicar_curva, parametros, foto, cambio_de_anio, paso_a_viva (R19). */
  | "tipo"
  /** lote_* o deshacer de lote: se deshace en su módulo. */
  | "lote"
  /** Evento de una foto, de la `cierre_anio` o de la en preparación. */
  | "no_es_viva"
  | "ya_deshecho"
  /** decision_tienda que cambió la rampa (decisión 428). */
  | "rampa"
  /** No dejó ningún cambio (p. ej. anterior al paso, o solo rampa). */
  | "sin_cambios";

export type MotivoNoRestaurable = "cambiado_despues" | "inactivo" | "bajo_vendido" | "regla";

/** Un lado de un cambio (`proyeccion_cambios.antes` / `despues`). `vigente = coalesce(decidido, propuesto)`. */
export type EstadoDecisionApi = {
  decidido: number | null;
  origen: "propuesta" | "manual" | "escalada" | null;
  vigente: number | null;
  nota: string | null;
  crecimiento_pct: number | null;
  decidido_por_nombre: string | null;
};

/** El lote de un evento de lote (o de un deshacer de lote): `tipo` es de qué módulo es y `enlace`, la página que abre ESE lote (decisión 439). */
export type LoteEventoApi = { id: string; tipo: TipoLoteHistorial; enlace: string };
export type TipoLoteHistorial = "aprobacion" | "cola_larga" | "mesa";

export type EventoApi = {
  id: string;
  proyeccion_id: string;
  tipo: TipoEventoApi;
  grupo: GrupoEventoApi;
  created_at: string;
  /** «Automática» para el rol sistema. */
  usuario_nombre: string;
  rol: RolPlanificacion | "sistema";
  nota: string | null;
  /** Una línea armada en el servidor: «HOMBRE · URBANO · DENIM · RECONOCIDO 2027: 4,300 → 4,650». Sin el tipo (la pantalla lo pone con `etiquetaTipoEvento`). */
  descripcion: string;
  /** Filas de `proyeccion_cambios` con este evento; en lotes y deshacer de lote, las de su `resumen` (I4); `null` si el resumen no lo dice. */
  cambios: number | null;
  /** Σ (despues.vigente − antes.vigente) por año; `[]` si no tiene; `null` en lotes («se ve en su lote», I4). */
  delta_por_anio: { anio: number; delta_u: number }[] | null;
  /** decision_tienda con `rampa_antes`/`rampa_despues` en el resumen (decisión 438); `null` si no los tiene. `despues = null`: la rampa no cambió. */
  rampa: { antes: number[] | null; despues: number[] | null } | null;
  /** Lotes y deshacer de lote, con el enlace al lote concreto (decisión 439). */
  lote: LoteEventoApi | null;
  /** foto y cambio_de_anio (la foto que tomó o la saliente que pasó a foto). */
  foto: { id: string; nombre: string } | null;
  /** Si es un deshacer de E2b (con `deshace_evento_id`). Siempre `null` en E2a. */
  deshace: { id: string; tipo: TipoEventoApi; descripcion: string } | null;
  /** Quién lo deshizo (E2b). Siempre `null` en E2a. */
  deshecho_por: { id: string; usuario_nombre: string; created_at: string } | null;
  /** E2a: siempre `false` (el deshacer llega en E2b). */
  deshacible: boolean;
  /** `deshacible` y `tipo = deshacer`: la pantalla dice «Rehacer». */
  es_rehacer: boolean;
  motivo_no_deshacible: MotivoNoDeshacible | null;
  /** La frase para la pantalla (en gris); `null` si no hay nada que decir. */
  texto_no_deshacible: string | null;
};

/** `GET /api/proyeccion/proyecciones/[id]/eventos`. `viva`: la proyección es la viva (si no, ningún evento es deshacible). */
export type ListaEventosApi = { eventos: EventoApi[]; siguiente: string | null; viva: boolean };

export type CambioApi = {
  id: string;
  /** `null`: camino sin evento. */
  evento: { id: string; tipo: TipoEventoApi; usuario_nombre: string; deshacible: boolean; es_rehacer: boolean } | null;
  objetivo: "registro" | "total_tienda";
  anio: number;
  created_at: string;
  antes: EstadoDecisionApi;
  despues: EstadoDecisionApi;
  /** No hay un cambio posterior de otro evento sobre este registro y es el más nuevo de su evento (M2). */
  es_ultimo: boolean;
};

/** Una foto en el historial de una fila: por año, el vigente y cómo estaba decidido; `por_anio = []` si la foto no tenía esa fila («no estaba»). */
export type FilaEnFotoApi = {
  foto_id: string;
  nombre: string;
  tipo: TipoFotoApi;
  meses_referencia: string[];
  foto_tomada_at: string;
  por_anio: { anio: number; vigente: number | null; decidido: number | null; origen: string | null }[];
};

/** `GET /api/proyeccion/proyecciones/[id]/filas/[filaId]/historial`. */
export type HistorialFilaApi = {
  fila: { id: string; clave: string; nombre: string; tienda: { id: string; codigo: string } | null };
  /** De sus registros (los dos años), del más nuevo al más viejo, hasta 100. */
  cambios: CambioApi[];
  /** Solo filas de tienda: los del total de su tienda (mismos años), hasta 50. */
  cambios_tienda: CambioApi[];
  /** Las 6 referencias más recientes del año y las fotos manuales del año, de la más reciente a la más vieja. */
  en_fotos: FilaEnFotoApi[];
};

// ─── E2a: Comparar (§12.3.5) ───

/** Qué son las filas de la tabla: el total (una fila), los géneros, los género × mundo, las líneas (GML) o las filas de una GML. */
export type NivelComparacion = "total" | "genero" | "genero_mundo" | "gml" | "fila";

export type LadoComparacionApi = {
  id: string;
  nombre: string;
  /** `archivo`: una archivada o cerrada de antes de 07k (sin `foto_motivo`). */
  tipo: "viva" | TipoFotoApi | "archivo";
  anio_en_curso: number;
  /** `aaaa-mm`. */
  hasta_periodo: string;
  foto_tomada_at: string | null;
};

export type FilaComparacionApi = {
  /**
   * La clave del nodo en su nivel: `total`; el `genero_id`; `genero_id.mundo_id`; el `gml_id`; la `clave` de la fila. `fuera` es el grupo «Fuera del
   * árbol de hoy» (lo que no tiene padre en el catálogo de hoy; defensivo, con las FK no debería pasar).
   */
  clave_nivel: string;
  nombre: string;
  /** El nodo (o alguno de sus padres directos) está inactivo hoy: la pantalla añade «(inactiva)». */
  inactiva: boolean;
  total_a: number;
  total_b: number;
  delta_u: number;
  /** `null` si `total_a = 0`. */
  delta_pct: number | null;
  /** Doce meses (enero = índice 0). */
  meses_a: number[];
  meses_b: number[];
  /** El nodo solo tiene registros en un lado. */
  solo_en: "a" | "b" | null;
};

export type ComparacionApi = {
  a: LadoComparacionApi;
  b: LadoComparacionApi;
  anio: number;
  nivel: NivelComparacion;
  /** Las migas: el género, el mundo y la GML del filtro (con nombre del catálogo de hoy), o `null`. */
  ruta: { genero: { id: string; nombre: string } | null; mundo: { id: string; nombre: string } | null; gml: { id: string; nombre: string } | null };
  filas: FilaComparacionApi[];
  /** Σ de TODO el alcance del filtro (también con `solo_cambios`). */
  totales: Omit<FilaComparacionApi, "clave_nivel" | "nombre" | "inactiva" | "solo_en">;
  anios_comunes: number[];
};

// ─── E2b: Deshacer y Rehacer (§12.3.4, §12.4) ───

/** §12.4.2: cómo se rehace una unidad. Viaja en `resumen.unidades[].forma` del deshacer, para que un rehacer use la misma. */
export type FormaUnidad = "base" | "fila_tienda" | "mover" | "reescalar";

/** Un registro que se restaura: cómo está ahora y cómo queda. `vuelve_a.decidido = null` es «sin decidir» (su `vigente` es la propuesta de hoy). */
export type RegistroDeshacerApi = { fila_anio_id: string; nombre: string; ahora: EstadoDecisionApi; vuelve_a: EstadoDecisionApi };

/** Una unidad restaurable (se restaura entera). `nombre`: el registro base («HOMBRE · URBANO · DENIM · RECONOCIDO · 2027») o «Tienda COD · 2027». */
export type UnidadDeshacerApi = {
  forma: FormaUnidad;
  /** Registro base: la clave de su fila; unidad de tienda: `null`. */
  clave: string | null;
  /** Unidad de tienda: la tienda; registro base: `null`. */
  tienda_id: string | null;
  anio: number;
  nombre: string;
  registros: RegistroDeshacerApi[];
  /** `mover` y `reescalar`: el total de la tienda; `null` en `base` y `fila_tienda`. */
  total_tienda: { ahora: EstadoDecisionApi; vuelve_a: EstadoDecisionApi } | null;
  /** Escaladas de la tienda que se reescalan en el año de la unidad (no se listan una por una); 0 en `mover` y en `base`. */
  reescala_filas: number;
};

/** Una unidad que no se puede restaurar, con el motivo de su primera pieza que falla. `por` y `cuando`: quién y cuándo lo cambió después. */
export type NoRestaurableApi = {
  objetivo: "registro" | "total_tienda";
  clave: string | null;
  tienda_id: string | null;
  anio: number;
  nombre: string;
  motivo: MotivoNoRestaurable;
  /** La frase para la pantalla. */
  texto: string;
  por: string | null;
  cuando: string | null;
};

/** Lo que se escribe (o se escribió): registros y totales de tienda restaurados y Δ por año de lo vigente de los registros. */
export type ResumenDeshacerApi = { registros: number; tiendas: number; delta_por_anio: { anio: number; delta_u: number }[] };

/** `POST /api/proyeccion/eventos/[eventoId]/deshacer` con `simular: true` → `200`. */
export type SimulacionDeshacerApi = {
  /** El evento que se deshace. */
  evento: EventoApi;
  /** El evento es un deshacer: la pantalla dice «Rehacer». */
  es_rehacer: boolean;
  restaurables: UnidadDeshacerApi[];
  no_restaurables: NoRestaurableApi[];
  resumen: ResumenDeshacerApi;
  /** sha-256 del plan (unidades, ids, `updated_at` y estados esperados, `calculado_at` y `hasta_periodo`): se manda de vuelta al confirmar. */
  huella: string;
  /**
   * Seguridad H3: el plan pasa de los topes de la función (2 000 registros, 200 totales de tienda o el tamaño del resumen). No se puede confirmar: al
   * escribir sería `409 demasiado_grande`.
   */
  demasiado_grande: boolean;
};

/** `POST …/deshacer` con `simular: false` → `201`. `repetida`: el mismo usuario ya lo había deshecho con esa huella (reintento); no se escribió nada nuevo. */
export type ResultadoDeshacerApi = {
  /** El evento `deshacer` (nuevo, o el que ya existía si `repetida`). */
  evento: EventoApi;
  /** El evento original, ya con `deshecho_por`. */
  deshecho: EventoApi;
  resumen: ResumenDeshacerApi;
  repetida: boolean;
};

/** Cuerpo de `POST …/deshacer`. Con `simular: false`, `huella` (la de la vista previa) es obligatoria. */
export type DeshacerCuerpo = { simular: boolean; huella?: string; nota?: string | null };

/** Los códigos de error (`{ error, codigo }`) de `POST …/deshacer`. `no_deshacible` lleva además `motivo`; `usar_deshacer_del_lote`, `enlace`. */
export type CodigoDeshacer =
  | "evento_no_encontrado"
  | "perfil_no_valido"
  | "no_es_viva"
  | "no_deshacible"
  | "usar_deshacer_del_lote"
  | "ya_deshecho"
  | "nada_que_deshacer"
  | "demasiado_grande"
  | "calculo_en_curso"
  | "vista_previa_vieja"
  | "datos_cambiaron"
  | "operacion_cruzada"
  | "payload_invalido"
  | "meses_descuadrados"
  | "tienda_descuadrada";
