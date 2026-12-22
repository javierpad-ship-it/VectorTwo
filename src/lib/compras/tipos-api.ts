/**
 * Contrato JSON de las compras de M8 (docs/modulos/08-flujo-y-compras.md, §0.4, §0.5, §0.11–§0.13 y sección 7; `0.13.0`). ARCHIVO
 * AUTOCONTENIDO: lo importa también la pantalla, así que no importa de `@supabase/*` ni de módulos de servidor. Congelado al
 * terminar T0: si falta un campo, se pide a `backend`.
 *
 * Convenciones: meses como `aaaa-mm` (`llegada_periodo`, `periodo`, `recibida_periodo`); fechas como `aaaa-mm-dd`; instantes ISO;
 * unidades enteras; costos en la moneda de la compra. `GET /api/flujo` entrega unidades; el costo de las compras sí es visible
 * para todos los roles.
 *
 * Respuestas de las rutas de `0.13.0` (todas dentro de `{ data }`):
 *   GET    /api/compras                                  → CompraApi[]   (con líneas y entregas para el Excel; `historial` va `[]`)
 *   GET    /api/compras/[id]                             → CompraApi     (con `historial`)
 *   GET    /api/compras/[id]/historial                   → EventoCompraApi[]
 *   GET    /api/compras/proveedores                      → ProveedorApi[]
 *   POST   /api/compras/[id]/recibir                     → CompraApi
 *   DELETE /api/compras/[id]/recepciones/[recepcionId]   → CompraApi
 *   POST   /api/compras/[id]/cancelar                    → CompraApi
 *   POST   /api/compras/importar                         → ReporteImportacionComprasApi
 *   PUT    /api/compras/[id]/oc                          → RespuestaEditarOcApi   (08b-1b: registrar, cambiar o quitar la OC)
 * Errores: `{ error, codigo }` con `CodigoErrorCompra`, su estado en `ESTADO_HTTP_ERROR_COMPRA` y su texto en
 * `MENSAJE_ERROR_COMPRA`.
 */
import type { MotivoResolverGml } from "@/lib/arbol/tipos";
import type { FotoLineaApi } from "@/lib/fotos/tipos-api";
import type { AgrupadorImportacionCompraApi, MotivoOmisionCompraAgrupador, ProximoHitoApi, TramoLineaTiempoApi, ViajeResumenApi } from "./agrupadores/tipos-api";
import type { CausaFecha } from "./agrupadores/tipos";
import type { MarcaParecidaApi } from "@/lib/marcas/tipos-api";
import type {
  AccionEtapa,
  AccionEvento,
  AccionHistorialEtapa,
  AvisoOc,
  DestinoCompra,
  EstadoCompra,
  EtapaCompra,
  Mes,
  Moneda,
  MotivoFuncionCompra,
  ModalidadPago,
  MotivoFuncionOc,
  OrigenCompra,
  OrigenEntrega,
  OrigenRecepcion,
  PasoAprobacion,
  TallasCompra,
  TipoLinea,
  TipoPago,
} from "./tipos";

export type { AccionEtapa, AccionHistorialEtapa, EtapaCompra, PasoAprobacion };
export type { ModalidadPago, TipoPago };
export type { AccionEvento, AvisoOc, DestinoCompra, MotivoFuncionOc, EstadoCompra, Mes, Moneda, OrigenCompra, OrigenEntrega, OrigenRecepcion, TallasCompra, TipoLinea };

// ─── Códigos de error ───

/** `0.13.0`. Los de `0.13.1` (`unidades_menores_que_recibidas`, `sin_reparto_con_recepciones`, `saldo_cerrado`, …) se fijan entonces. */
export type CodigoErrorCompra =
  | "compra_no_encontrada"
  | "compra_cambio"
  | "no_pertenece"
  | "no_editable"
  | "excede_pendiente"
  | "recepcion_antes_de_compra"
  | "recibida"
  | "carga_inicial_requerida"
  | "clave_existente"
  | "proveedor_inactivo"
  // Número de OC (08b-1b §2.11): `PUT /api/compras/[id]/oc`.
  | "no_encontrado"
  | "sin_cambios"
  | "oc_cambio"
  | "oc_repetida"
  | "oc_invalida"
  // Captura manual, edición y confirmación (08g, `0.13.1`): `POST /api/compras`, `PATCH /api/compras/[id]`, líneas y confirmar.
  | "solo_borrador_propio"
  | "sin_permiso"
  | "motivo_requerido"
  | "proveedor_inexistente"
  | "linea_inactiva"
  | "entregas_no_cuadran"
  | "max_entregas"
  | "entrega_antes_de_compra"
  | "fecha_posterior_a_recepcion"
  | "unidades_menores_que_recibidas"
  | "saldo_cerrado"
  | "entrega_asignada"
  | "linea_con_recepciones"
  | "ultima_linea"
  | "ya_confirmada"
  | "sin_lineas"
  | "sin_reparto"
  | "exceso_sin_justificar"
  // 08e (`0.24.0`): cierre sin mover stock de las llegadas vencidas.
  | "recepcion_de_cierre"
  | "mes_cerrado_usar_cierre"
  | "entrega_con_cierre"
  // 08h (`0054`): etapas de una compra.
  | "en_aprobacion"
  | "usar_desestimar"
  | "sin_aprobacion"
  | "oc_requerida"
  // 08h §12 (agregado «Aprobación de SA por correo»): envío, respuesta y aprobadores externos.
  | "no_espera_sa"
  | "sin_sa_externo"
  | "fecha_respuesta_invalida"
  | "externo_con_cuenta"
  | "correo_no_configurado"
  | "reenvio_muy_seguido"
  | "demasiados_fallos"
  | "email_de_usuario"
  | "externo_repetido"
  | "externo_solo_sa"
  | "tope_aprobadores"
  | "aprobador_no_encontrado"
  // 08k (decisión 511): el proveedor no tiene un contacto con teléfono y correo (emitir la OC, editar una compra con OC).
  | "proveedor_sin_contacto"
  // 08p (§3.2): emitir la OC de una compra sin forma de pago (proponer usa el mismo código, con su texto, en `errorDeEtapa`).
  | "sin_forma_de_pago";

/** Los que una función de escritura devuelve como `motivo` coinciden con el código de la API. */
export const ESTADO_HTTP_ERROR_COMPRA: Record<CodigoErrorCompra, number> = {
  compra_no_encontrada: 404,
  compra_cambio: 409,
  no_pertenece: 404,
  no_editable: 409,
  excede_pendiente: 409,
  recepcion_antes_de_compra: 409,
  recibida: 409,
  carga_inicial_requerida: 400,
  clave_existente: 409,
  proveedor_inactivo: 409,
  no_encontrado: 404,
  sin_cambios: 409,
  oc_cambio: 409,
  oc_repetida: 409,
  oc_invalida: 400,
  solo_borrador_propio: 403,
  sin_permiso: 403,
  motivo_requerido: 409,
  proveedor_inexistente: 404,
  linea_inactiva: 409,
  entregas_no_cuadran: 409,
  max_entregas: 409,
  entrega_antes_de_compra: 409,
  fecha_posterior_a_recepcion: 409,
  unidades_menores_que_recibidas: 409,
  saldo_cerrado: 409,
  entrega_asignada: 409,
  linea_con_recepciones: 409,
  ultima_linea: 409,
  ya_confirmada: 409,
  sin_lineas: 409,
  sin_reparto: 409,
  exceso_sin_justificar: 409,
  recepcion_de_cierre: 409,
  mes_cerrado_usar_cierre: 409,
  entrega_con_cierre: 409,
  en_aprobacion: 409,
  usar_desestimar: 409,
  sin_aprobacion: 409,
  oc_requerida: 400,
  no_espera_sa: 409,
  sin_sa_externo: 409,
  fecha_respuesta_invalida: 400,
  externo_con_cuenta: 409,
  correo_no_configurado: 409,
  reenvio_muy_seguido: 429,
  demasiados_fallos: 429,
  email_de_usuario: 409,
  externo_repetido: 409,
  externo_solo_sa: 400,
  tope_aprobadores: 409,
  aprobador_no_encontrado: 404,
  proveedor_sin_contacto: 409,
  sin_forma_de_pago: 409,
};

export const MENSAJE_ERROR_COMPRA: Record<CodigoErrorCompra, string> = {
  compra_no_encontrada: "No encontramos esa compra.",
  compra_cambio: "Otra persona cambió esta compra mientras la mirabas: recarga la pantalla.",
  no_pertenece: "Esa línea, entrega o recepción no pertenece a esta compra.",
  no_editable: "La compra está cancelada y ya no se puede modificar.",
  excede_pendiente: "Las unidades superan lo que falta recibir de la línea.",
  recepcion_antes_de_compra: "El ingreso no puede ser de un mes anterior a la fecha de la compra.",
  recibida: "Ya llegó todo: no hay saldo que cancelar.",
  carga_inicial_requerida: "Por ahora solo se pueden importar compras ya hechas: marca la casilla «Carga inicial de compras ya hechas».",
  clave_existente: "Otra importación creó alguna de estas líneas mientras revisabas: vuelve a previsualizar.",
  proveedor_inactivo: "Ese proveedor está desactivado: elige otro.",
  no_encontrado: "No encontramos esa compra.",
  sin_cambios: "La OC ya es esa: no hay nada que cambiar.",
  oc_cambio: "Otra persona cambió la OC mientras editabas: vuelve a abrirla.",
  oc_repetida: "Esa OC ya está en otra compra de este proveedor. Una OC es de una sola compra.",
  oc_invalida: "La OC admite letras, números, guiones, barras, puntos, guiones bajos y espacios (hasta 40 caracteres).",
  solo_borrador_propio: "Solo puedes cambiar tus propios borradores. Para esta compra, pide el cambio a un planner.",
  sin_permiso: "Solo el planner o el administrador confirman compras.",
  motivo_requerido: "Esta compra ya está confirmada: escribe el motivo del cambio.",
  proveedor_inexistente: "No encontramos ese proveedor: elígelo de la lista o créalo.",
  linea_inactiva: "Esa línea ya se quitó de la compra: recarga la pantalla.",
  entregas_no_cuadran: "Las entregas no suman las unidades de la línea.",
  max_entregas: "Una línea admite hasta 24 entregas.",
  entrega_antes_de_compra: "Ninguna entrega puede ser de un mes anterior a la fecha de la compra.",
  fecha_posterior_a_recepcion: "La fecha de compra no puede quedar después del mes de un ingreso ya registrado.",
  unidades_menores_que_recibidas: "La línea no puede quedar con menos unidades que las ya recibidas.",
  saldo_cerrado: "Esta compra ya cerró su saldo: no se cambian unidades ni entregas.",
  entrega_asignada: "Esa entrega ya viaja en un embarque: no puede cambiar de mes ni bajar de lo asignado. Para moverla, usa el embarque.",
  linea_con_recepciones: "Esa línea ya tiene ingresos registrados: no se puede quitar.",
  ultima_linea: "Es la única línea de la compra: para dejarla sin líneas, cancela la compra.",
  ya_confirmada: "Esa compra ya está confirmada.",
  sin_lineas: "La compra no tiene líneas: agrega al menos una antes de confirmar.",
  sin_reparto: "Alguna línea de lote no tiene reparto aprobado en Marcas al barrer: apruébalo o cámbiala a específica.",
  exceso_sin_justificar: "Al confirmar, esta compra deja algún mes sobre el tope: escribe la justificación.",
  recepcion_de_cierre: "Ese ingreso es de un cierre sin mover stock: no se quita suelto. Deshaz el cierre desde Viajes y embarques › Por cerrar.",
  mes_cerrado_usar_cierre: "Ese mes ya está cerrado: ciérralo en Viajes y embarques › Por cerrar, por embarque o por compra.",
  entrega_con_cierre: "Esa entrega tiene unidades cerradas sin mover stock: deshaz el cierre antes.",
  en_aprobacion: "La compra está en aprobación y su contenido no se edita: para cambiar algo, devuélvela a negociación (se pierden las aprobaciones).",
  usar_desestimar: "Esta compra todavía no tiene OC emitida: para descartarla, desestímala (con motivo).",
  sin_aprobacion: "La compra todavía no tiene la aprobación de SA: la OC se emite solo desde «Aprobación SA».",
  oc_requerida: "Escribe el número de OC para emitirla.",
  no_espera_sa: "La compra ya no está en «Aprobación JPA»: ya no espera la aprobación de SA. Recarga la pantalla.",
  sin_sa_externo: "No hay un aprobador SA externo designado: un administrador lo agrega en Administración › Aprobadores de compras.",
  fecha_respuesta_invalida: "La fecha de la respuesta de SA no es válida: no puede ser posterior a ahora ni anterior a la aprobación JPA de esta ronda.",
  externo_con_cuenta: "El aprobador SA externo ya tiene usuario en Vector2: que apruebe desde su usuario (un administrador lo designa y quita el externo).",
  correo_no_configurado: "El envío automático de correos está apagado o le falta configuración: envíalo desde tu correo con «Abrir en mi correo» o «Copiar todo».",
  reenvio_muy_seguido: "Ya se envió hace menos de 10 minutos: espera unos minutos antes de reenviarlo.",
  demasiados_fallos: "El servicio de correo falló varias veces con esta compra en la última hora: envíalo desde tu correo con «Abrir en mi correo» o «Copiar todo», o inténtalo más tarde.",
  email_de_usuario: "Ese correo es de un usuario de Vector2: desígnalo como usuario.",
  externo_repetido: "Ese correo ya está designado como aprobador SA externo.",
  externo_solo_sa: "Los aprobadores externos (sin usuario) solo se designan para SA.",
  tope_aprobadores: "Un paso admite hasta 10 aprobadores (usuarios y externos): quita alguno antes de agregar otro.",
  aprobador_no_encontrado: "No encontramos ese aprobador externo: recarga la pantalla.",
  // Genérico: el texto con el nombre del proveedor lo arma `mensajeProveedorSinContacto` (contacto-proveedor.ts).
  proveedor_sin_contacto: "El proveedor no tiene un contacto con teléfono y correo. Complétalo y vuelve a intentarlo.",
  sin_forma_de_pago: "La compra no tiene forma de pago: complétala antes de emitir la OC.",
};

/** `motivo` de `editar_oc_compra` → código de la API (el mismo texto; `no_editable` ya existe). */
export const CODIGO_DE_MOTIVO_OC: Record<MotivoFuncionOc, CodigoErrorCompra> = {
  no_encontrado: "no_encontrado",
  no_editable: "no_editable",
  sin_cambios: "sin_cambios",
  oc_cambio: "oc_cambio",
  oc_repetida: "oc_repetida",
  oc_invalida: "oc_invalida",
};

/** Texto de `oc_repetida` con los datos: «La OC 4500012345 ya está en C-000201 de este proveedor. Una OC es de una sola compra». */
export const mensajeOcRepetida = (numeroOc: string, compraNumero: string): string =>
  `La OC ${numeroOc} ya está en ${compraNumero} de este proveedor. Una OC es de una sola compra: revisa el número o cancela la otra compra.`;

/** Texto de `oc_de_otro_proveedor`: «La OC 4500012345 también está en C-000202 de Feria Sur: ¿es otra orden?». */
export const mensajeOcDeOtroProveedor = (numeroOc: string, compraNumero: string, proveedor: string): string =>
  `La OC ${numeroOc} también está en ${compraNumero} de ${proveedor}: ¿es otra orden?`;

/** `motivo` de una función de escritura → código de la API (son el mismo texto; la comprobación de tipos impide olvidar uno). */
export const CODIGO_DE_MOTIVO: Record<MotivoFuncionCompra, CodigoErrorCompra> = {
  compra_cambio: "compra_cambio",
  no_pertenece: "no_pertenece",
  no_editable: "no_editable",
  excede_pendiente: "excede_pendiente",
  recepcion_antes_de_compra: "recepcion_antes_de_compra",
  recibida: "recibida",
  clave_existente: "clave_existente",
  proveedor_inactivo: "proveedor_inactivo",
};

// ─── Compra ───

export type RepartoLineaApi = { marca_id: string; marca: string; gml_id: string; equivalencia_id: string | null; ruta: string; unidades: number };

export type AvisoRecepcion = "recepcion_en_mes_cerrado" | "recibida_futura" | "recepcion_sin_respaldo" | "recepcion_sobre_saldo_cancelado";

export type AvisoLineaCompra =
  | "sin_reparto"
  | "reparto_cambio"
  | "exceso"
  | "entrega_vencida"
  | "entrega_pasada"
  | "miembro_resuelto"
  | "directo_con_regla"
  | "directo_sin_regla";

export type EntregaLineaApi = {
  id: string;
  periodo: Mes;
  unidades: number;
  /** Unidades recibidas que le tocan por FIFO. */
  asignadas: number;
  /** Unidades de saldo cerrado que le tocan (§0.11). */
  canceladas: number;
  pendiente: number;
  /** `periodo ≤ k'` con pendiente > 0: el flujo la sigue esperando en `k'+1` hasta confirmar su ingreso (§0.5). */
  vencida: boolean;
  /** Mes X y unidades que propone la conciliación para confirmar su ingreso (nulo si no hay). */
  sugerencia: { periodo: Mes; unidades: number } | null;
  temporada: "verano" | "invierno";
  origen: OrigenEntrega;
  /**
   * Agrupadores (ficha 08b, §3.3): a qué embarques y paquetes viajan las unidades de esta entrega. Siempre presente en las respuestas de
   * la API; opcional en el tipo solo para no tocar los fixtures de M8.
   */
  asignaciones?: AsignacionEntregaApi[];
  /** Unidades de la entrega que ningún embarque cubre («120 u sin embarque»). */
  sin_embarque?: number;
};

/** Una asignación de la entrega a un embarque (y paquete): los chips `Embarque 261101 · P 261101 · 300 u`. */
export type AsignacionEntregaApi = {
  id: string;
  embarque: { id: string; codigo: string };
  paquete: { id: string; codigo: string } | null;
  unidades: number;
};

export type RecepcionLineaApi = {
  id: string;
  recibida_periodo: Mes;
  unidades: number;
  fecha_recepcion: string;
  origen: OrigenRecepcion;
  usuario_nombre: string | null;
  nota: string | null;
  avisos: AvisoRecepcion[];
  /**
   * 08e: el cierre sin mover stock que la escribió (`origen = 'cierre'`); no tiene «Quitar» (se deshace desde Viajes y embarques › Por
   * cerrar). Ausente o nulo en las demás.
   */
  cierre_id?: string | null;
  /** 08e: la entrega a la que se dirige (recepción dirigida); nulo en las heredadas. */
  entrega_id?: string | null;
};

export type RepartoGuardadoApi = {
  reparto_id: string | null;
  version: number | null;
  error_reparto_pp: number | null;
  /** `false` si M12 ya aprobó otra versión: la línea avisa `reparto_cambio` (se aplica desde `0.13.1`). */
  vigente: boolean;
  por_entrega: { entrega_id: string; temporada: string | null; filas: RepartoLineaApi[] }[];
  /** Suma de las entregas. */
  filas: RepartoLineaApi[];
};

export type LineaCompraApi = {
  id: string;
  compra_id: string;
  tipo: TipoLinea;
  gml_id: string | null;
  equivalencia_id: string | null;
  ruta: string | null;
  marca_id: string | null;
  marca: string | null;
  agrupacion_marca_id: string | null;
  agrupacion_marca: string | null;
  tallas: TallasCompra;
  unidades: number;
  unidades_recibidas: number;
  /** Saldo cerrado al cancelar con recepciones (§0.11); las `unidades` originales se conservan para el historial y el costo. */
  unidades_canceladas: number;
  costo_unitario: number | null;
  /** Primera entrega. */
  llegada_periodo: Mes;
  destino: DestinoCompra;
  tienda: { id: string; codigo: string } | null;
  alcance: { generos: string[]; mundos: string[]; lineas: string[] } | null;
  /** Solo `barrer_mezcla` (M9a). */
  mezcla: { marca_id: string; gml_id: string; equivalencia_id: string | null; pct: number }[] | null;
  entregas: EntregaLineaApi[];
  /** Nulo en una línea específica y en un lote `sin_reparto`. */
  reparto: RepartoGuardadoApi | null;
  recepciones: RecepcionLineaApi[];
  nota: string | null;
  avisos: AvisoLineaCompra[];
  /** 08c: qué es el producto y el código del proveedor (opcionales; los edita `PATCH …/lineas/[lineaId]/ficha`). */
  descripcion: string | null;
  modelo: string | null;
  /** 08c: fotos activas de la línea (hasta 3, de la más antigua a la más nueva). Solo viene llena en `GET /api/compras/[id]` y en las respuestas de escritura de una compra; el listado `GET /api/compras` las deja en `[]`. */
  fotos_activas: FotoLineaApi[];
  /** 08c, decisión 104: fotos que «Traer» copiaría de la misma línea de la versión cancelada (misma `clave_importacion` y proveedor), sin pasar de 3 activas. Solo el detalle `GET /api/compras/[id]` lo cuenta; el listado lo deja en 0. */
  fotos_en_cancelada: number;
};

export type PersonaFechaApi = { nombre: string | null; at: string };

export type CompraApi = {
  id: string;
  numero: string;
  /** 08k: `contacto_compras` = el proveedor tiene un contacto con teléfono y correo (`tieneContactoParaCompras`), siempre presente. */
  proveedor: { id: string; nombre: string; es_intercompany: boolean; contacto_compras: boolean };
  /** 08k (§2.4): creada antes de `CORTE_CONTACTO_PROVEEDOR`: la regla del contacto obligatorio no la bloquea nunca. */
  exenta_contacto: boolean;
  origen: OrigenCompra;
  estado: EstadoCompra;
  /** `estado = 'recibida'` con `cancelada_por`: compra cancelada con recepciones (§0.11). */
  saldo_cerrado: boolean;
  fecha_compra: string;
  referencia: string | null;
  moneda: Moneda;
  nota: string | null;
  justificacion_exceso: string | null;
  excede_tope_al_confirmar: { periodo: Mes; imi: number; exceso: number }[];
  creada_por: PersonaFechaApi;
  modificada_por: PersonaFechaApi | null;
  confirmada_por: PersonaFechaApi | null;
  cancelada_por: (PersonaFechaApi & { motivo: string }) | null;
  lineas: LineaCompraApi[];
  totales: { unidades: number; costo: number | null; recibidas: number };
  llegadas: { desde: Mes; hasta: Mes; entregas: number } | null;
  /** Filtro «mis líneas»: nunca un permiso. */
  mia: boolean;
  /** Versión para la concurrencia: toda escritura la lleva y recibe `409 compra_cambio` si ya no es la vigente. */
  revision: number;
  /**
   * Etapa comercial (08h §2.1). Siempre presente en las respuestas de la API; opcional en el tipo solo por los fixtures anteriores a 08h (quien
   * la lea sin valor la deriva de `estado` con `etapaDeCompra`).
   */
  etapa?: EtapaCompra;
  /** Instante ISO en que entró a la etapa actual («hace 3 días», solo en etapas pre-OC). */
  etapa_desde?: string;
  /** Llegó a OC emitida sin pasar por JPA ni SA (carga inicial o compra ya confirmada antes de 08h): sello «Sin aprobación». */
  sin_aprobacion?: boolean;
  /** Quién mueve el siguiente paso: `jpa` en propuesta, `sa` en aprobación JPA, `oc` en aprobación SA; `null` en el resto. */
  paso_pendiente?: "jpa" | "sa" | "oc" | null;
  /**
   * Qué puede hacer quien pregunta. `confirmar` queda como ALIAS de `emitir_oc` durante la ventana de despliegue (08h §3.2); `editar` es falso
   * en propuesta y aprobaciones (R-5); `cancelar` solo con la OC emitida (antes, `desestimar`). Los de etapas son opcionales en el tipo por los
   * fixtures anteriores a 08h; la API los manda siempre.
   */
  puede: {
    editar: boolean;
    confirmar: boolean;
    recibir: boolean;
    cancelar: boolean;
    aplicar_reparto: boolean;
    proponer?: boolean;
    aprobar?: boolean;
    aprobar_en_sustitucion?: boolean;
    emitir_oc?: boolean;
    devolver?: boolean;
    desestimar?: boolean;
    mover_llegada?: boolean;
    /** 08h §12: «Enviar a SA por correo…» / «Reenviar a SA…» (gestores, en Aprobación JPA, con algún SA externo). */
    enviar_sa_correo?: boolean;
    /** 08h §12: «Registrar aprobación / devolución de SA (por correo)…» (los mismos; el comprador nunca, R-36). */
    registrar_sa_correo?: boolean;
    /** 08p (§5.1): «Editar / Completar forma de pago» (`puedeEditarPagos`). Opcionales en el tipo por los fixtures; la API los manda siempre. */
    editar_pagos?: boolean;
    /** 08p: «Marcar pagado» en las partes sin pagar (los cuatro roles, compra con OC emitida, también cancelada después de la OC). */
    marcar_pagado?: boolean;
    /** 08p: «Desmarcar» en las partes pagadas (admin, planner y gerente de compras). */
    desmarcar_pagado?: boolean;
  };
  /**
   * 08h §12.3.5: el correo a SA de la ronda vigente. Solo en «Aprobación JPA» con algún SA externo; `null` en el resto. `envios = 0` es «Correo a
   * SA: sin enviar». Nunca trae correos. Opcional en el tipo por los fixtures anteriores; la API lo manda siempre.
   */
  correo_sa?: CorreoSaCompraApi | null;
  /** Cambios de etapa (08h §2.4), del más antiguo al más reciente. Solo en el detalle (`GET /api/compras/[id]` y escrituras); en la lista, `[]`. */
  etapas?: EtapaCambioApi[];
  /** Solo en el detalle; en la lista va `[]`. */
  historial: EventoCompraApi[];
  /** Avisos de sus líneas, sin repetir. */
  avisos: AvisoLineaCompra[];
  /** El viaje de la compra (ficha 08b; nulo si no tiene). Siempre presente en las respuestas de la API; opcional en el tipo por los fixtures de M8. */
  viaje?: ViajeResumenApi | null;
  /** Número de la orden de compra real (08b-1b §2.11; el «código X» es `numero`). Nulo = «OC sin registrar». */
  numero_oc: string | null;
  /**
   * Línea de tiempo de la compra: un tramo por (embarque, paquete) y uno «Sin embarque» por mes con unidades sin embarque, siempre
   * Pendiente (§3.4). En el detalle trae también fecha original y reprogramaciones; en la lista (la que alimenta el Excel) van en 0.
   */
  linea_de_tiempo: TramoLineaTiempoApi[];
  /** El hito más urgente de la compra (§3.3); nulo si todos sus tramos están completos. */
  proximo_hito: ProximoHitoCompraApi | null;
  /**
   * 08p (§3.2): la forma de pago resumida (modalidad, cuadre, avisos). `modalidad = null` / `cuadre = "sin_forma_pago"` = «Sin forma de pago».
   * Opcional en el tipo por los fixtures; la API la manda siempre (lista y detalle).
   */
  forma_pago?: FormaPagoApi;
  /** 08p: las partes, ordenadas (§2.2). Solo en el detalle y en las escrituras de una compra; la lista no las trae. */
  pagos?: PagoApi[];
  /** 08p: la versión de la forma de pago (`PUT …/pagos` la lleva; `409 pagos_cambio` si ya no es la vigente). La API la manda siempre. */
  pagos_revision?: number;
};

// ─── Etapas (08h §2.4, §3.2) ───
//
//   POST /api/compras/[id]/etapa                 → CompraApi (cuerpo `cambiarEtapaSchema`)
//   GET  /api/compras/aprobaciones/resumen       → ResumenAprobacionesApi
//   GET  /api/compras/aprobadores                → AprobadoresApi
//   PUT  /api/compras/aprobadores                → AprobadoresApi (solo admin; cuerpo `guardarAprobadoresSchema`)

/** Una fila del historial de etapas (`compra_etapa_cambios`). `desde` nulo en `crear`, `importar` y `migracion`. */
export type EtapaCambioApi = {
  id: string;
  accion: AccionHistorialEtapa;
  desde: EtapaCompra | null;
  hacia: EtapaCompra;
  motivo: string | null;
  en_sustitucion: boolean;
  sin_aprobacion: boolean;
  revision: number;
  usuario_nombre: string;
  /** Rol del actor en ese momento (foto; `sistema` en la migración). */
  rol: string;
  created_at: string;
  /**
   * 08h §12.3.3: la respuesta la dio un SA EXTERNO por correo y la anotó quien figura en `usuario_nombre`/`rol` (`aprobador_nombre` es quien
   * aprobó o devolvió; `respuesta_at`, la hora declarada de su correo). Opcionales en el tipo por los fixtures; la API los manda siempre.
   */
  por_correo?: boolean;
  aprobador_nombre?: string | null;
  respuesta_at?: string | null;
};

/**
 * Un aprobador designado con usuario (`compra_aprobadores` con `perfil_id`). `activo` es el del PERFIL: un aprobador desactivado no aprueba y
 * la pantalla lo marca. `email` solo viaja al admin (seguridad B1, mínimo privilegio); el resto de roles ve solo el nombre.
 */
export type AprobadorApi = { id: string; externo: false; perfil_id: string; nombre: string | null; email?: string; activo: boolean };

/**
 * 08h §12.3.2: un aprobador SA EXTERNO (sin usuario: aprueba por correo). `email` y `externo_con_cuenta` (algún perfil, activo o no, ya tiene
 * ese correo: que se lo designe como usuario y se quite el externo) solo viajan al admin.
 */
export type AprobadorExternoApi = { id: string; externo: true; perfil_id: null; nombre: string; email?: string; activo: boolean; externo_con_cuenta?: boolean };

/** Un perfil activo que el admin puede designar. */
export type PerfilBreveApi = { id: string; nombre: string | null; email: string; rol: string };

/** `GET`/`PUT /api/compras/aprobadores`. `candidatos` (perfiles activos) y el `email` de cada aprobador solo para el admin; el resto recibe `candidatos = []` y aprobadores sin `email` (mínimo privilegio). */
export type AprobadoresApi = {
  jpa: AprobadorApi[];
  sa: AprobadorApi[];
  candidatos: PerfilBreveApi[];
  /** 08h §12: los SA externos (los ven todos los roles, sin correo salvo el admin). `jpa`/`sa` siguen siendo solo usuarios. */
  externos_sa: AprobadorExternoApi[];
  /** 08h §12.6: estado del envío automático; solo para el admin (los demás no lo reciben). */
  envio_automatico?: { encendido: boolean; remitente: string | null };
};

/**
 * `GET /api/compras/aprobaciones/resumen` (R-18): `mias` = compras que esperan MI aprobación (en propuesta si soy JPA válido; en aprobación JPA
 * si soy SA válido y no aprobé su JPA); `por_emitir` = compras en aprobación SA para quien emite la OC (0 para el resto); `por_etapa` cuenta
 * todas.
 */
export type ResumenAprobacionesApi = {
  mias: { jpa: number; sa: number };
  por_emitir: number;
  por_etapa: Record<EtapaCompra, number>;
  /**
   * 08h §12.4.3: compras en «Aprobación JPA» con SA externo (`esperando`), sin correo en la ronda (`sin_enviar`) o con el último correo
   * fallido (`fallidos`). Solo gestores; 0 para el resto. Opcional en el tipo por los fixtures; la API lo manda siempre.
   */
  sa_por_correo?: { esperando: number; sin_enviar: number; fallidos: number };
};

// ─── Correo a SA (08h §12.4) ───
//
//   POST   /api/compras/[id]/etapa                          → RespuestaEtapaApi (CompraApi + `envio_correo_sa` solo al aprobar JPA)
//   GET    /api/compras/[id]/correo-sa                      → CorreoSaApi (requirePlanner: vista previa y respaldo mailto:)
//   POST   /api/compras/[id]/correo-sa                      → CompraApi (requirePlanner: «Ya lo envié», `{ revision, via }`)
//   POST   /api/compras/[id]/correo-sa/enviar               → RespuestaEtapaApi (requirePlanner: «Enviar ahora» / «Reenviar a SA», `{ revision }`)
//   POST   /api/compras/[id]/etapa/sa-correo                → CompraApi (requirePlanner: respuesta de SA por correo)
//   POST   /api/compras/aprobadores/externos                → AprobadoresApi (requireAdmin: `{ paso: "sa", nombre, email }`)
//   DELETE /api/compras/aprobadores/externos/[aprobadorId]  → AprobadoresApi (requireAdmin)

export type CanalEnvioSa = "automatico" | "reenvio" | "mailto" | "copiar";
export type ResultadoEnvioSa = "enviado" | "fallido" | "declarado";

/** `CompraApi.correo_sa`: el último envío de la ronda vigente (nulos si todavía no hubo ninguno: «sin enviar») y cuántos hubo. */
export type CorreoSaCompraApi = { at: string | null; por: string | null; revision: number | null; canal: CanalEnvioSa | null; resultado: ResultadoEnvioSa | null; envios: number };

/**
 * El resultado del envío por el servicio (automático al aprobar JPA o «Enviar ahora»). Un fallo NUNCA es un error de la ruta: la aprobación
 * ya quedó. `para` y `cc` con NOMBRES; `mensaje` es una frase para la pantalla (en `fallido`, el motivo corto).
 */
export type EnvioCorreoSaApi = {
  resultado: "enviado" | "fallido" | "no_configurado" | "sin_sa_externo";
  para: string[];
  cc: string[];
  mensaje: string;
};

/** `POST …/etapa` (con `envio_correo_sa` solo en `aprobar_jpa`) y `POST …/correo-sa/enviar` (siempre con `envio_correo_sa`). */
export type RespuestaEtapaApi = CompraApi & { envio_correo_sa?: EnvioCorreoSaApi };

export type AvisoCorreoSaApi = "creador_sin_usuario" | "lineas_sin_costo" | "lote_sin_reparto";

/** `GET /api/compras/[id]/correo-sa` (solo gestores, solo en «Aprobación JPA» con SA externo): lo que muestra el diálogo «Enviar a SA». */
export type CorreoSaApi = {
  formato: "SA-1";
  /** La que hay que devolver al enviar o declarar (`409 compra_cambio` si cambió). */
  revision: number;
  /** `false` → solo «Abrir en mi correo» y «Copiar todo». */
  servicio_configurado: boolean;
  para: { nombre: string; email: string }[];
  cc: { nombre: string; email: string }[];
  asunto: string;
  /** Versión texto (la del `mailto:` y la del portapapeles). */
  texto: string;
  /** Versión HTML, para la vista previa en un `iframe` con `sandbox` vacío (`srcdoc`). */
  html: string;
  /** Ya codificado: con el texto completo si cabe; si no, con el cuerpo «Pega aquí…». */
  mailto: string;
  /** `mailto:` completo ≤ 1800 caracteres. */
  cabe_en_enlace: boolean;
  /** «Para: … / CC: … / Asunto: … / (línea en blanco) / texto». */
  texto_para_copiar: string;
  avisos: AvisoCorreoSaApi[];
  /** El último envío de la ronda vigente, si lo hubo. */
  ultimo_envio: { at: string; por: string | null; revision: number | null; canal: CanalEnvioSa; resultado: ResultadoEnvioSa } | null;
};

/** Cuerpo de `POST /api/compras/[id]/correo-sa` («Ya lo envié»). */
export type DeclararEnvioSaCuerpo = { revision: number; via: "mailto" | "copiar" };
/** Cuerpo de `POST /api/compras/[id]/correo-sa/enviar`. */
export type EnviarCorreoSaCuerpo = { revision: number };
/** Cuerpo de `POST /api/compras/[id]/etapa/sa-correo`. `respuesta_at` ISO con zona; `nota` de 1 a 300. */
export type RespuestaSaCuerpo = { revision: number; respuesta: "aprobar" | "devolver"; aprobador_id: string; respuesta_at: string; nota: string };
/** Cuerpo de `POST /api/compras/aprobadores/externos`. */
export type ExternoSaCuerpo = { paso: "sa"; nombre: string; email: string };

/** Cuerpo de `POST /api/compras/[id]/etapa` (el esquema es `cambiarEtapaSchema`). */
export type CambiarEtapaCuerpo = { revision: number; accion: AccionEtapa; motivo?: string | null; sustitucion?: boolean };

/** `ProximoHitoApi` más el embarque del tramo y cuántos tramos más tiene la compra («+1 tramo»). */
export type ProximoHitoCompraApi = ProximoHitoApi & { embarque_codigo: string | null; tramos_mas: number };

/** Cuerpo de `PUT /api/compras/[id]/oc` (el esquema es `editarOcSchema`). `antes` es la OC que vio el formulario; `numero_oc = null` la quita. */
export type EditarOcCuerpo = { antes: string | null; numero_oc: string | null; motivo?: string };

export type AvisoOcApi = { aviso: AvisoOc; detalle: string };

/** `PUT /api/compras/[id]/oc`. La revisión de la compra NO sube (§2.11). */
export type RespuestaEditarOcApi = { compra: { id: string; numero: string; numero_oc: string | null }; avisos: AvisoOcApi[] };

export type EventoCompraApi = {
  id: string;
  linea_id: string | null;
  accion: AccionEvento;
  antes: unknown | null;
  despues: unknown | null;
  motivo: string | null;
  resumen: string | null;
  /** 08e: causa del cambio de fecha (`CAUSAS_FECHA`), la que graba `reprogramar_compra_suelta`; `null` en el resto de eventos. */
  causa: CausaFecha | null;
  usuario_nombre: string | null;
  created_at: string;
};

// ─── Captura manual, edición y confirmación (08g, `0.13.1`) ───
//
//   POST   /api/compras                              → RespuestaCrearCompraApi (201)
//   PATCH  /api/compras/[id]                         → RespuestaEdicionApi
//   POST   /api/compras/[id]/lineas                  → RespuestaEdicionApi (201, con `linea_id`)
//   PATCH  /api/compras/[id]/lineas/[lineaId]        → RespuestaEdicionApi (con `linea_id`)
//   DELETE /api/compras/[id]/lineas/[lineaId]?revision=&motivo=  → RespuestaEdicionApi (con `linea_id`)
//   POST   /api/compras/[id]/confirmar               → CompraApi (confirmada)
//   POST   /api/compras/[id]/confirmar?previsualizar=1 → VistaPreviaConfirmarApi (no escribe)

/** Avisos que no bloquean al crear una compra o guardar una línea. */
export type CodigoAvisoCaptura =
  | "sin_reparto"
  | "miembro_resuelto"
  | "directo_con_regla"
  | "directo_sin_regla"
  | "entrega_pasada"
  | "viaje_no_asignado"
  | "exceso_no_evaluado"
  // 08k: la compra quedó en borrador con un proveedor sin contacto para compras (no bloquea: el bloqueo llega al emitir la OC).
  | "proveedor_sin_contacto";

/** `linea`: índice (desde 0) de la línea en el cuerpo de `POST /api/compras`; en las rutas de una línea, 0; `null` si es de la compra. */
export type AvisoCapturaApi = { aviso: CodigoAvisoCaptura; linea: number | null; detalle?: string };

/** Una fila y un mes que la compra deja con MÁS exceso (stock sobre el tope de `imi_max`). `fila`: «HOMBRE · URBANO · DENIM × RECONOCIDO». */
export type ExcesoFilaApi = { linea_id: string; fila: string; periodo: Mes; imi: number; exceso: number };

/** `POST /api/compras/[id]/confirmar?previsualizar=1`: lo que pasaría al confirmar, sin escribir. */
export type VistaPreviaConfirmarApi = {
  /** Vacío si no sube el exceso de ningún mes (o si no se pudo evaluar). Con filas, confirmar exige `justificacion_exceso`. */
  excede_tope: ExcesoFilaApi[];
  /** `false` si no hay proyección cerrada para el flujo: se confirma igual, sin justificación (aviso `exceso_no_evaluado`). */
  exceso_evaluado: boolean;
  /** Líneas de lote sin reparto aprobado hoy: con alguna, confirmar responde `409 sin_reparto`. */
  sin_reparto: { linea_id: string; marca: string }[];
  /** Lotes que se repartirán con otra versión que la guardada en el borrador (`de` nulo: el borrador no tenía reparto). */
  reparto_actualizado: { linea_id: string; de: number | null; a: number }[];
  avisos: AvisoCapturaApi[];
  /** Unidades y meses que entran al flujo al confirmar (para «entra al flujo: 1 200 u entre nov-2026 y ene-2027»). */
  unidades: number;
  llegadas: { desde: Mes; hasta: Mes } | null;
  /** 08h: `true` si la compra no está en «Aprobación SA» (emitir respondería `409 sin_aprobacion`). Opcional en el tipo por los fixtures. */
  sin_aprobacion?: boolean;
  /** 08h: `true` si la compra no tiene OC guardada ni la trae el cuerpo (emitir respondería `400 oc_requerida`). */
  oc_requerida?: boolean;
  /** 08h: la OC con la que se emitiría (la del cuerpo o la guardada; `null` si no hay). */
  numero_oc?: string | null;
  /**
   * 08k: el proveedor de la compra sin contacto para compras (emitir respondería `409 proveedor_sin_contacto`); `null` si lo tiene o si la
   * compra está exenta. La vista previa no falla por esto: lo informa, como `sin_aprobacion` y `oc_requerida`.
   */
  proveedor_sin_contacto: { id: string; nombre: string } | null;
  /**
   * 08p (§3.2): `true` si la compra no tiene ninguna parte de pago (emitir respondería `409 sin_forma_de_pago`). El cuadre NO bloquea: si no
   * cuadra, `forma_pago.avisos` trae `pagos_no_cuadran`. Opcionales en el tipo por los fixtures; la API los manda siempre.
   */
  sin_forma_de_pago?: boolean;
  forma_pago?: FormaPagoApi;
  pagos?: PagoApi[];
};

/** Avisos de una edición (08 §7 y 08g §3.2). `clave_otro_proveedor`: se cambió el proveedor de una compra con líneas importadas. */
export type AvisoEdicion = "vuelve_a_confirmada" | "reparto_actualizado" | "recepciones_reclasificadas" | "moneda_sin_conversion" | "clave_otro_proveedor";

export type RespuestaEdicionApi = {
  compra: CompraApi;
  avisos_edicion: AvisoEdicion[];
  detalle_avisos: {
    recepciones_reclasificadas?: { periodo: Mes; unidades: number }[];
    reparto_actualizado?: { de: number | null; a: number };
    /** 08p (§3.2): cambió la moneda y la compra tiene partes de pago: `texto` = `TEXTO_MONEDA_CON_PAGOS` (las partes conservan sus cifras). */
    moneda_sin_conversion?: { con_pagos: true; texto: string };
  };
  /** Avisos de la línea guardada (`sin_reparto`, `miembro_resuelto`, `entrega_pasada`, `directo_*`). Vacío en la cabecera. */
  avisos: AvisoCapturaApi[];
  /** La línea agregada, editada o quitada (rutas de líneas). */
  linea_id?: string;
};

/** `POST /api/compras` (201). */
export type RespuestaCrearCompraApi = { compra: CompraApi; avisos: AvisoCapturaApi[] };

/**
 * Datos extra de los errores de la captura (`{ error, codigo, ...}`): `detalle.linea` (índice) en un rechazo de regla 15 de `POST /api/compras`;
 * `compra` (número) en `oc_repetida`; `detalle = { periodo, asignadas, embarque }` en `entrega_asignada`; `sin_reparto` y `excede_tope` en confirmar.
 */
export type DetalleErrorCapturaApi = {
  detalle?: { linea?: number; periodo?: Mes; asignadas?: number; embarque?: string | null };
  compra?: string;
  sin_reparto?: { linea_id: string; marca: string }[];
  excede_tope?: ExcesoFilaApi[];
};

// ─── Proveedores ───

export type ProveedorApi = {
  id: string;
  codigo: string | null;
  nombre: string;
  pais: string | null;
  ciudad: string | null;
  identificacion: string | null;
  es_intercompany: boolean;
  nota: string | null;
  activo: boolean;
  /** Compras no canceladas del proveedor. */
  compras: number;
  /** Desde M9a; en `0.13.0` siempre `[]`. */
  contactos: { id: string; nombre: string; cargo: string | null; telefono: string | null; correo: string | null }[];
};

// ─── Importador de carga inicial (§0.13, 4.7) ───

export type ModoImportacionCompras = "previsualizar" | "aplicar";
export type ClasificacionLineaImportada = "nueva" | "igual" | "cambiada";

export type MotivoOmisionCompra =
  | MotivoResolverGml
  | "marca_desconocida"
  | "marca_inactiva"
  | "marca_y_agrupacion"
  | "sin_marca_ni_agrupacion"
  | "agrupacion_desconocida"
  | "equivalencia_desconocida"
  | "equivalencia_requiere_gmle"
  | "equivalencia_de_otro_nodo"
  | "tipo_invalido"
  | "tipo_no_disponible"
  | "gml_requerido"
  | "modalidad_no_barrer"
  | "alcance_invalido"
  | "alcance_vacio"
  | "tallas_invalida"
  | "unidades_invalida"
  | "costo_invalido"
  | "moneda_invalida"
  | "llegada_invalida"
  | "entregas_invalidas"
  | "recibidas_invalida"
  | "destino_desconocido"
  | "proveedor_requerido"
  | "proveedor_largo"
  | "proveedor_inactivo"
  | "fecha_requerida"
  | "fecha_invalida"
  | "referencia_requerida"
  | "referencia_larga"
  | "linea_requerida"
  | "linea_repetida"
  | "cabecera_inconsistente"
  | "cambiada_requiere_edicion"
  | "compra_no_borrador"
  | "sin_reparto"
  | "mezcla_sin_filas"
  | "mezcla_no_suma_100"
  // 08h (R-26 c): el importador solo agrega líneas a una compra en negociación.
  | "compra_con_oc"
  | "compra_en_aprobacion"
  // 08k (decisión 511): el importador no crea proveedores y exige contacto para compras; un nombre se resuelve en la vista previa.
  | "proveedor_sin_contacto"
  | "proveedor_no_registrado"
  | "resolucion_invalida"
  // 08n (§3.4): una corrección hecha en pantalla que ya no vale (la marca se desactivó, el embarque se canceló, la fila no coincide…).
  | "correccion_invalida"
  // Columnas VIAJE, EMBARQUE y PAQUETE (ficha 08b, §3.9): el importador no crea agrupadores.
  | MotivoOmisionCompraAgrupador;

/**
 * Avisos que no bloquean (`sin_reparto` es omisión en `0.13.0` y aviso desde `0.13.1`). 08n: `fecha_leida_como_mes` (una fecha que admitía otra
 * lectura se tomó como su mes, §3.1), `llegada_antes_de_compra` (una entrega antes del mes de la compra) y `agrupacion_ignorada` (la columna vieja
 * AGRUPACION_MARCA no coincide con la agrupación de la marca: manda la marca, §3.6). `marca_y_agrupacion` ya no se emite.
 */
export type AvisoImportacionCompra =
  | "sin_reparto"
  | "entrega_pasada"
  | "directo_con_regla"
  | "directo_sin_regla"
  | "exceso"
  | "miembro_resuelto"
  | "fecha_leida_como_mes"
  | "llegada_antes_de_compra"
  | "agrupacion_ignorada";

export type FilaOmitidaCompra = {
  /** Número de fila del archivo (1-based). */
  fila: number;
  motivo: MotivoOmisionCompra;
  detalle?: string;
  proveedor: string;
  referencia: string;
  linea_ordinal: string;
  /** Solo en `linea_repetida`: la primera aparición de la misma clave. */
  fila_original?: number;
  /** 08n (§3.7): otras familias corregibles en pantalla que también fallan en esta fila (además del motivo principal). */
  tambien?: CampoCorregible[];
};

export type LineaImportacionApi = {
  fila: number;
  /** `PROVEEDOR | REFERENCIA | LINEA` normalizada (§0.13). */
  clave: string;
  compra_clave: string;
  linea_ordinal: number;
  clasificacion: ClasificacionLineaImportada;
  tipo: TipoLinea;
  ruta: string | null;
  marca: string | null;
  agrupacion_marca: string | null;
  unidades: number;
  recibidas: number;
  entregas: { periodo: Mes; unidades: number }[];
  avisos: AvisoImportacionCompra[];
  /** Solo `cambiada`: qué cambió, en castellano («unidades 500 → 600»). */
  cambios: string[];
  /** 08n: la línea entra gracias a estas correcciones hechas en pantalla (ausente si ninguna). */
  corregida?: CampoCorregible[];
};

export type CompraImportacionApi = {
  clave: string;
  proveedor: string;
  referencia: string;
  fecha_compra: string;
  moneda: Moneda;
  lineas: number;
  lineas_nuevas: number;
  /** Si la compra ya existe (no cancelada) y el archivo solo agrega líneas. */
  existente: { compra_id: string; numero: string } | null;
  /**
   * 08p E2 (§3.7): la forma de pago con la que QUEDA la compra: la de la hoja `PAGOS` si se escribe, o la que ya tenía guardada. `null` = «se
   * importará sin forma de pago». La API la manda siempre; opcional en el tipo por los fixtures.
   */
  forma_pago?: FormaPagoImportacionApi | null;
};

// ─── 08p E2: hoja PAGOS del importador (§3.7) ───

/** La forma de pago de una compra en el reporte: `total` = Σ montos; `cuadre` contra el valor para pagar con las líneas que quedan. */
export type FormaPagoImportacionApi = {
  modalidad: ModalidadPago;
  partes: { adelanto: number; contado: number; credito: number };
  con_igv: boolean;
  total: number;
  valor_para_pagar: number | null;
  cuadre: CuadrePago;
};

/** Qué pasa (vista previa) o qué pasó (aplicar) con la forma de pago de una compra de la hoja `PAGOS`. */
export type ResultadoPagosImportacion =
  /** Compra nueva: se crea con su forma de pago. */
  | "pagos_definidos"
  /** Compra que ya existía sin forma de pago: se completa. */
  | "pagos_completados"
  /** Ya tenía exactamente esa forma de pago: nada que hacer. */
  | "pagos_sin_cambios"
  /** Ya tenía otra forma de pago: no se toca. */
  | "pagos_distintos"
  /** No se escribe por los avisos de sus filas; si la compra es nueva, se importa sin forma de pago. */
  | "pagos_omitidos";

export type CodigoAvisoPagosImportacion =
  | "pago_invalido"
  | "modalidad_no_admitida"
  | "pagado_no_admitido"
  | "pago_sin_compra"
  | "compra_ambigua"
  | "pagos_sin_permiso"
  | "pagos_distintos"
  | "pagos_no_cuadran"
  /** Solo al aplicar: no se pudo escribir (la compra no se aplicó, alguien la cambió o falló la base). */
  | "pago_no_aplicado";

/** Un aviso de la hoja `PAGOS`. `fila` es de ESA hoja (1 = primera fila de datos), nunca de `COMPRAS`: por eso no van en `omitidas`. */
export type AvisoPagosImportacionApi = { fila: number; codigo: CodigoAvisoPagosImportacion; texto: string; proveedor: string; referencia: string };

/** Una compra de la hoja `PAGOS` (existe en Vector2 o la crea este archivo). */
export type PagosCompraImportacionApi = {
  /** `PROVEEDOR|REFERENCIA`, la misma de `compras_a_crear`. */
  clave: string;
  proveedor: string;
  referencia: string;
  /** `null` = la crea este archivo (al aplicar ya trae su id y su número). */
  compra: { id: string; numero: string } | null;
  /** La moneda de los montos (la de la compra); `null` si no se sabe (hay varias compras con esa clave). */
  moneda: Moneda | null;
  /** Filas de la hoja `PAGOS`. */
  filas: number[];
  resultado: ResultadoPagosImportacion;
  /** La del archivo; `null` si `pagos_omitidos`. */
  forma_pago: FormaPagoImportacionApi | null;
  /** `true` si `CON_IGV` venía vacío y se propuso por la moneda (PEN con IGV, USD sin IGV). */
  con_igv_propuesto: boolean;
  /** Cuántas partes entran como ya pagadas (`PAGADO_EL`). */
  partes_pagadas: number;
};

export type PagosImportacionApi = {
  /** Filas con algo escrito en la hoja `PAGOS`. */
  filas: number;
  totales: Record<ResultadoPagosImportacion, number>;
  compras: PagosCompraImportacionApi[];
  avisos: AvisoPagosImportacionApi[];
};

export type AplicadaImportacionApi = { clave: string; compra_id: string; numero: string; lineas: number };
export type NoAplicadaImportacionApi = {
  clave: string;
  proveedor: string;
  referencia: string;
  motivo: MotivoFuncionCompra | "saldo_cerrado" | "compra_no_borrador" | "compra_con_oc" | "compra_en_aprobacion" | "error";
  mensaje: string;
};

/** Qué pasó con la OC de una compra del archivo (columna `OC`, 08b-1b §3.7). */
export type AccionOcImportacion = "registrada" | "cambiada" | "sin_cambio" | "omitida";
/** Por qué la OC de una compra no se aplicó; las líneas de la compra siguen su regla. */
export type MotivoOcImportacion =
  | "oc_repetida"
  | "oc_distinta_en_compra"
  | "oc_no_editable"
  | "oc_invalida"
  /** Solo al aplicar: la OC de la compra cambió entre la previsualización y `editar_oc_compra` (otra persona la tocó). */
  | "oc_cambio"
  /** Solo al aplicar: la OC no se llegó a escribir (la compra no se aplicó, no se encontró o la base falló); reimportar la completa. */
  | "oc_no_aplicada";

/** Una entrada por compra del archivo que trae `OC` (o ya la tenía y el archivo la cambia). */
export type OcImportacionApi = {
  compra_clave: string;
  proveedor: string;
  referencia: string;
  /** La compra existente; nulo si se creará con este archivo (su número se conoce al aplicar). */
  compra: { id: string; numero: string } | null;
  /** La OC que trae el archivo, sin espacios al borde; nulo si no trae. */
  numero_oc: string | null;
  /** La guardada hoy en la compra (`antes` de `editar_oc_compra`). */
  antes: string | null;
  accion: AccionOcImportacion;
  motivo?: MotivoOcImportacion;
  detalle?: string;
  avisos: AvisoOcApi[];
};

/**
 * 08k (§3.3): un nombre de proveedor del archivo cuyas filas `nueva` no entran todavía. `no_registrado`: el nombre no existe (o la resolución
 * elegida ya no vale) y `proveedor` va nulo; `sin_contacto`: el proveedor existe (o es el elegido) pero no tiene contacto para compras.
 * `parecidos`: hasta 3 activos con un nombre parecido (`buscarParecidos`), cada uno con su `contacto_compras`.
 */
export type ProveedorPorResolverApi = {
  /** Tal como viene en el archivo (la primera fila con ese nombre). */
  nombre: string;
  /** Filas `nueva` que esperan esta resolución. */
  filas: number;
  motivo: "no_registrado" | "sin_contacto";
  proveedor: { id: string; nombre: string } | null;
  parecidos: { id: string; nombre: string; similitud: number; motivo: "misma_razon_social" | "similar"; contacto_compras: boolean }[];
};

export type ReporteImportacionComprasApi = {
  modo: ModoImportacionCompras;
  carga_inicial: boolean;
  /** Último mes publicado con el que se evaluó `entrega_pasada` y `RECIBIDAS`. */
  k_prima: Mes | null;
  totales: { recibidas: number; procesadas: number; omitidas: number; nuevas: number; iguales: number; cambiadas: number };
  compras_a_crear: CompraImportacionApi[];
  /** 08k: el importador ya no crea proveedores; se conserva para no romper clientes y viene SIEMPRE vacío. */
  proveedores_a_crear: string[];
  /** 08k: una entrada por nombre del archivo que no entra (no existe, o su proveedor no tiene contacto), para resolverlo en la pantalla. */
  proveedores_por_resolver: ProveedorPorResolverApi[];
  lineas: LineaImportacionApi[];
  omitidas: FilaOmitidaCompra[];
  avisos: { fila: number; aviso: AvisoImportacionCompra; detalle?: string }[];
  /** Solo con `modo = "aplicar"`: una función por compra, todo o nada por compra (§0.13). */
  aplicadas: AplicadaImportacionApi[];
  no_aplicadas: NoAplicadaImportacionApi[];
  /**
   * Qué hicieron las columnas `VIAJE`, `EMBARQUE` y `PAQUETE` (ficha 08b, §3.9): una entrada por cada fila que las traía. Siempre presente
   * (vacío si el archivo no las usa); opcional en el tipo por los fixtures de M8.
   */
  agrupadores?: AgrupadorImportacionCompraApi[];
  /** Qué hizo la columna `OC` por compra (08b-1b §3.7). Vacío si el archivo no la usa; opcional en el tipo por los fixtures de M8. */
  oc?: OcImportacionApi[];
  /**
   * 08n (§3.5): los grupos de filas con un error que se corrige en pantalla (lote por texto o una fila). La API los manda SIEMPRE (vacío si no
   * hay); opcionales en el tipo por los fixtures de M8, como `agrupadores`.
   */
  por_corregir?: PorCorregirApi[];
  /** 08n: qué correcciones del cuerpo se aplicaron y cuáles se descartaron (ya no valían). Siempre presente en la respuesta. */
  correcciones?: { aplicadas: CorreccionAplicadaApi[]; descartadas: CorreccionDescartadaApi[] };
  /** 08n (I7): las celdas que el servidor reescribió (correcciones y proveedores resueltos), para armar el archivo corregido. Siempre presente. */
  celdas_corregidas?: CeldaCorregidaApi[];
  /** 08n (§3.1): cuántas líneas llevan el aviso `fecha_leida_como_mes` (la pantalla lo resume en una línea). Siempre presente. */
  resumen?: { fechas_leidas_como_mes: number };
  /**
   * 08p (§3.7): solo al aplicar, las compras CREADAS o CON LÍNEAS NUEVAS en esta importación que quedaron sin ninguna parte de pago (para
   * «N compras quedaron sin forma de pago» con su enlace «Completar»). Vacío en la vista previa. Opcional en el tipo por los fixtures.
   */
  sin_forma_de_pago?: SinFormaDePagoImportacionApi[];
  /** 08p E2 (§3.7): qué hace la hoja `PAGOS`. La API lo manda siempre (vacío si el archivo no la trae); opcional por los fixtures. */
  pagos?: PagosImportacionApi;
};

/** 08p: una compra que la importación dejó sin forma de pago. */
export type SinFormaDePagoImportacionApi = { compra_id: string; numero: string; proveedor: string; referencia: string; etapa: EtapaCompra };

// ─── 08n: correcciones en pantalla del importador (§3.2 a §3.5) ───

/** Las familias de campos que se corrigen en pantalla. */
export const CAMPOS_CORREGIBLES = ["marca", "gml", "llegada", "entregas", "viaje", "embarque"] as const;
export type CampoCorregible = (typeof CAMPOS_CORREGIBLES)[number];

/** Las columnas del archivo de compras (claves de `CAMPOS_COMPRAS`): las que puede reescribir una corrección o una resolución de proveedor. */
export type CampoArchivoCompra =
  | "proveedor"
  | "marca"
  | "agrupacion_marca"
  | "genero"
  | "mundo"
  | "linea"
  | "equivalencia"
  | "llegada"
  | "entregas"
  | "viaje"
  | "embarque"
  | "paquete";

/** Cuarteta de textos de GML tal como vino en el archivo. */
export type TextosGmlApi = { genero: string; mundo: string; linea: string; equivalencia: string };

/** Dónde aplica un grupo: por valor (lote), por valor y mes (embarque) o por fila. */
export type DondePorCorregirApi = { valor: string | TextosGmlApi } | { valor: string; mes: Mes | null } | { fila: number; referencia: string; linea_ordinal: string };

type PorCorregirBase = {
  /** Estable entre vistas previas del mismo archivo: `${campo}|${clave normalizada}` o `${campo}|fila:N` (embarque: `embarque|CODIGO|aaaa-mm`). */
  clave: string;
  donde: DondePorCorregirApi;
  /** Filas del archivo que esperan esta corrección (ordenadas). */
  filas: number[];
  /** El motivo que comparten (el de la primera fila si difieren). */
  motivo: MotivoOmisionCompra;
  /** En castellano, para la tarjeta. */
  detalle: string;
};

/** Un grupo de filas con el mismo problema corregible (§3.5). */
export type PorCorregirApi = PorCorregirBase &
  (
    | {
        campo: "marca";
        tipo_linea: "especifica" | "barrer_marca" | "mixto";
        agrupacion_del_archivo: { id: string; nombre: string } | null;
        parecidas: MarcaParecidaApi[];
        existente_inactiva: { id: string; nombre: string } | null;
      }
    | {
        campo: "gml";
        reconocido: { genero_id: string | null; mundo_id: string | null; linea_id: string | null };
        sugerencias: { genero_mundo_linea_id: string; equivalencia_id: string | null; ruta: string; similitud: number }[];
      }
    | { campo: "llegada"; sugerencia: Mes | null }
    | { campo: "entregas"; unidades: number | null; texto: { llegada: string; entregas: string }; sugerencia: { periodo: Mes; unidades: number | null }[]; con_embarque: boolean }
    | {
        campo: "viaje";
        parecidos: { id: string; codigo: string; nombre: string; estado: string }[];
        crear: { codigo: string | null; fecha_inicio: string | null };
      }
    | {
        campo: "embarque";
        /** El mes de las filas: es parte de la clave del grupo (B1). */
        mes: Mes | null;
        /** Pares (embarque, paquete abierto o ninguno) cuyo mes de destino es el de las filas (I8). */
        candidatos: { id: string; codigo: string; nombre: string; mes_destino: Mes; viaje: { id: string; codigo: string } | null; paquete: { id: string; codigo: string } | null }[];
        crear: { codigo: string | null; fecha_ingreso_cd: string | null; viaje_id: string | null };
        /** `true` si alguna fila del grupo traía PAQUETE (se vacía al cambiar de embarque sin elegir uno del nuevo). */
        con_paquete: boolean;
      }
  );

export type CorreccionAplicadaApi = { clave: string; campo: CampoCorregible; antes: string; despues: string; filas: number };
export type CorreccionDescartadaApi = { clave: string; campo: CampoCorregible; detalle: string };
/** Una celda que el servidor reescribió (I7): fila del archivo, columna (`CAMPOS_COMPRAS`) y el valor nuevo. Solo las que cambiaron. */
export type CeldaCorregidaApi = { fila: number; campo: CampoArchivoCompra; valor: string };

// ─── Forma de pago y hoja «Pagos comprometidos» (ficha 08p, §3) ───
//
//   PUT  /api/compras/[id]/pagos                      → RespuestaGuardarPagosApi   (requireUser; cuerpo GuardarPagosCuerpo)
//   POST /api/compras/[id]/pagos/[pagoId]/pagado      → RespuestaMarcarPagoApi     (requireUser; cuerpo MarcarPagoCuerpo)
//   POST /api/compras/[id]/pagos/[pagoId]/desmarcar   → RespuestaDesmarcarPagoApi  (requirePlanner; cuerpo DesmarcarPagoCuerpo)
//   GET  /api/compras/pagos                           → HojaPagosApi               (requireUser)
// Montos como `number` con dos decimales, en la moneda de la compra, y LO QUE SE GIRA al proveedor (con IGV si `con_igv`); fechas `aaaa-mm-dd`.
// Errores `{ error, codigo }` con `CodigoErrorPago` (su estado en `ESTADO_HTTP_ERROR_PAGO`).

/** Estado de una parte: `vencido` = sin pagar con `fecha` anterior a hoy (Lima). */
export type EstadoPago = "pagado" | "vencido" | "por_pagar";

/** Una parte de la forma de pago, en el orden de lectura (`fecha`, tipo adelanto · contado · crédito, alta, id). */
export type PagoApi = {
  id: string;
  tipo: TipoPago;
  /** Posición dentro de su tipo y cuántas hay de ese tipo: «Crédito 2 de 3». */
  parte: number;
  partes_del_tipo: number;
  /** Fecha probable de pago. */
  fecha: string;
  monto: number;
  nota: string | null;
  /** `null` = sin pagar. `el` es la fecha real del pago; `por_nombre`, quién lo marcó (de `perfiles`). */
  pagado: { el: string; por_nombre: string | null; registrado_at: string } | null;
  estado: EstadoPago;
};

/** Resultado del cuadre (§5.2), en este orden de prioridad. Solo informa: nunca bloquea. */
export type CuadrePago = "cuadra" | "no_cuadra" | "sin_costo" | "sin_lineas" | "sin_igv" | "sin_forma_pago";

/** Los avisos de FECHA (§5.3): «Revisar fechas de pago» en Registro y el filtro `forma_pago=con_avisos`. */
export const CODIGOS_AVISO_FECHA_PAGO = [
  "pago_en_pasado",
  "pago_antes_de_compra",
  "adelanto_despues_de_llegada",
  "contado_lejos_de_llegada",
  "credito_lejos_de_llegada",
  "adelanto_despues_de_credito",
] as const;
export type CodigoAvisoFechaPago = (typeof CODIGOS_AVISO_FECHA_PAGO)[number];

/** Avisos de la forma de pago (§5.3), calculados al leer y nunca guardados. Los de fecha contra las llegadas son de la E2. */
export type CodigoAvisoPago = CodigoAvisoFechaPago | "pagos_no_cuadran" | "costo_incompleto" | "igv_no_disponible";

/** Un aviso con su texto ya armado. `pago_id` solo en los de una parte (los de fecha, menos `adelanto_despues_de_credito`, que es de la compra). */
export type AvisoPagoApi = { codigo: CodigoAvisoPago; pago_id: string | null; texto: string };

export type FormaPagoApi = {
  /** `null` = sin forma de pago (ninguna parte). */
  modalidad: ModalidadPago | null;
  partes: { adelanto: number; contado: number; credito: number };
  /** La casilla «Pagos con IGV» de la compra. */
  con_igv: boolean;
  /** El IGV de M15 vigente usado en el cálculo (`null` si no hay versión). */
  igv_pct: number | null;
  /** Σ montos de todas las partes (pagadas o no). */
  total_pagos: number;
  /** Σ (unidades − canceladas) × costo de las líneas activas, SIN IGV; `null` si ninguna línea activa tiene costo. */
  costo_vigente: number | null;
  /** `costo_vigente × (1 + igv_pct/100)` si `con_igv`, o `costo_vigente`; a 2 decimales. `null` si no se puede calcular. */
  valor_para_pagar: number | null;
  /** Todas las líneas activas tienen costo. */
  valor_completo: boolean;
  /** Líneas activas sin costo (para «Falta el costo de N líneas»). */
  lineas_sin_costo: number;
  cuadre: CuadrePago;
  /** `total_pagos − valor_para_pagar`, solo con `cuadra` o `no_cuadra`. */
  diferencia: number | null;
  /** `diferencia / valor_para_pagar × 100`, a 1 decimal; `null` si no se compara o el valor es 0. */
  diferencia_pct: number | null;
  avisos: AvisoPagoApi[];
};

/** Una parte en la hoja: la parte con su compra y el mes donde cae. */
export type PagoHojaApi = PagoApi & {
  compra: {
    id: string;
    numero: string;
    /** `null` = «OC —» (la compra no tiene número de OC registrado). */
    numero_oc: string | null;
    etapa: EtapaCompra;
    /** OC emitida y viva (`confirmada` o `recibida`): firme. Lo demás es «sin OC emitida» (criterio de la 08o). */
    firme: boolean;
    cancelada: boolean;
    moneda: Moneda;
    proveedor: { id: string; nombre: string; es_intercompany: boolean };
    /** `compras.usuario_nombre`: quién la registró (M11). */
    registrada_por: string | null;
    /** «Mis compras» (`compraEsMia`): un filtro, nunca un permiso. */
    mia: boolean;
    con_igv: boolean;
    cuadre: CuadrePago;
    puede_marcar: boolean;
    puede_desmarcar: boolean;
  };
  /** `aaaa-mm` de `fecha` (o de `pagado.el` si está pagada). */
  mes: Mes;
  /**
   * Los de la parte (los de fecha) y los de su compra (`adelanto_despues_de_credito`, `pagos_no_cuadran`, `costo_incompleto`,
   * `igv_no_disponible`). Una parte pagada no lleva ninguno.
   */
  avisos: CodigoAvisoPago[];
};

/** Una compra no cancelada sin ninguna parte: el aviso «N compras no tienen forma de pago» de la hoja. */
export type SinFormaPagoHojaApi = {
  compra_id: string;
  numero: string;
  numero_oc: string | null;
  etapa: EtapaCompra;
  firme: boolean;
  proveedor: string;
  /** E2: con PROVEEDOR es la clave de la hoja `PAGOS` del importador (hoja `SIN_FORMA_DE_PAGO` del Excel); `null` = sin referencia. La API la manda siempre. */
  referencia?: string | null;
  /** E2: `true` si otra compra no cancelada tiene el mismo proveedor y la misma referencia: el importador no sabría cuál es (`compra_ambigua`). */
  referencia_repetida?: boolean;
  moneda: Moneda;
  /** Con la casilla que tenga la compra (falsa si nunca tuvo partes): en las compras sin forma de pago es el costo vigente SIN IGV. */
  valor_para_pagar: number | null;
  mia: boolean;
};

/**
 * `GET /api/compras/pagos`: las partes SIN PAGAR de las compras no canceladas y las compras sin forma de pago. Con `?pagados=1` (E2), además las
 * partes PAGADAS desde `pagados_desde` (12 meses), también de compras canceladas (`compra.cancelada`), que no cuentan en los KPIs.
 */
export type HojaPagosApi = {
  /** Fecha de Lima con la que se calcularon `estado` y los avisos. */
  hoy: string;
  pagos: PagoHojaApi[];
  sin_forma_pago: SinFormaPagoHojaApi[];
  /** E2: el tipo de cambio S/ por US$ vigente de M15 y su versión (para «Todo en soles»); `null` si no hay. La API lo manda siempre. */
  tc_usd?: { valor: number; version: number } | null;
  /** E2: solo con `?pagados=1`: desde qué fecha real de pago (`aaaa-mm-dd`, inclusive) vienen las partes pagadas. */
  pagados_desde?: string;
};

/** Cuerpo de una parte (`parteSchema`): sin `id` se crea; con `id`, se actualiza la guardada. */
export type ParteCuerpo = { id?: string; tipo: TipoPago; fecha: string; monto: number; nota?: string | null };

/** `PUT /api/compras/[id]/pagos`: la lista COMPLETA (una parte guardada que no viene se borra; una pagada no se cambia ni se quita). */
export type GuardarPagosCuerpo = { pagos_revision: number; pagos_con_igv: boolean; pagos: ParteCuerpo[]; motivo?: string | null };
/** `POST …/pagado`: `esperado` es la fecha y el monto de la parte tal como se vieron (`409 pago_cambio` si cambiaron). */
export type MarcarPagoCuerpo = { fecha: string; esperado: { fecha: string; monto: number } };
/** `POST …/desmarcar`. */
export type DesmarcarPagoCuerpo = { motivo: string; esperado: { fecha: string; monto: number } };

export type RespuestaGuardarPagosApi = { compra_id: string; pagos_revision: number; pagos: PagoApi[]; forma_pago: FormaPagoApi };
export type RespuestaMarcarPagoApi = { compra_id: string; pagos_revision: number; pago: PagoApi; forma_pago: FormaPagoApi; puede_desmarcar: boolean };
export type RespuestaDesmarcarPagoApi = { compra_id: string; pagos_revision: number; pago: PagoApi; forma_pago: FormaPagoApi };

/** Códigos de error de las rutas de pagos (y de `POST /api/compras`, que crea con pagos). */
export type CodigoErrorPago =
  | "datos_invalidos"
  | "modalidad_no_admitida"
  | "sin_permiso"
  | "solo_borrador_propio"
  | "compra_no_encontrada"
  | "pagos_cambio"
  | "compra_cancelada"
  | "en_aprobacion"
  | "motivo_requerido"
  | "pago_pagado"
  | "pagado_no_admitido"
  | "pagos_invalidos"
  | "pago_no_encontrado"
  | "sin_oc_emitida"
  | "pago_cambio"
  | "ya_pagado"
  | "no_pagado"
  | "fecha_invalida"
  | "sin_forma_de_pago";

export const ESTADO_HTTP_ERROR_PAGO: Record<CodigoErrorPago, number> = {
  datos_invalidos: 400,
  modalidad_no_admitida: 400,
  sin_permiso: 403,
  solo_borrador_propio: 403,
  compra_no_encontrada: 404,
  pagos_cambio: 409,
  compra_cancelada: 409,
  en_aprobacion: 409,
  motivo_requerido: 409,
  pago_pagado: 409,
  pagado_no_admitido: 400,
  pagos_invalidos: 400,
  pago_no_encontrado: 404,
  sin_oc_emitida: 409,
  pago_cambio: 409,
  ya_pagado: 409,
  no_pagado: 409,
  fecha_invalida: 400,
  sin_forma_de_pago: 409,
};

export const MENSAJE_ERROR_PAGO: Record<CodigoErrorPago, string> = {
  datos_invalidos: "Revisa la forma de pago: indica si los pagos llevan IGV.",
  modalidad_no_admitida: "Esa combinación de pagos no está admitida: usa adelanto, contado, crédito, adelanto + contado o adelanto + crédito.",
  sin_permiso: "Tu usuario no puede cambiar la forma de pago de esta compra.",
  solo_borrador_propio: "Solo puedes cambiar la forma de pago de tus propios borradores. Para esta compra, pide el cambio a un planner.",
  compra_no_encontrada: "No encontramos esa compra.",
  pagos_cambio: "Alguien cambió la forma de pago mientras la mirabas: recarga la compra.",
  compra_cancelada: "La compra está cancelada: su forma de pago ya no se cambia.",
  en_aprobacion: "La compra está en aprobación y ya tiene forma de pago: para cambiarla, devuélvela a negociación.",
  motivo_requerido: "Esta compra ya tiene la OC emitida: escribe el motivo del cambio.",
  pago_pagado: "Esa parte ya está marcada como pagada: no se cambia ni se quita. Para cambiarla, que admin, planner o gerente la desmarquen.",
  pagado_no_admitido: "La marca de pagado no se escribe al guardar la forma de pago: usa «Marcar pagado» en cada parte.",
  pagos_invalidos: "Revisa las partes: cada una necesita tipo, una fecha válida y un monto mayor que 0 con dos decimales a lo sumo (hasta 24 partes).",
  pago_no_encontrado: "No encontramos esa parte de pago en esta compra: recarga la compra.",
  sin_oc_emitida: "Solo se marcan como pagadas las partes de una compra con la OC emitida.",
  pago_cambio: "Alguien cambió esa parte mientras la mirabas: recarga la compra.",
  ya_pagado: "Esa parte ya está marcada como pagada.",
  no_pagado: "Esa parte no está marcada como pagada.",
  fecha_invalida: "La fecha del pago no puede ser futura ni anterior a 2020.",
  sin_forma_de_pago: "La compra no tiene forma de pago: complétala antes de emitir la OC.",
};

/** Lo que el aviso `moneda_sin_conversion` dice además cuando la compra tiene partes de pago (§3.2). */
export const TEXTO_MONEDA_CON_PAGOS = "Los pagos conservan sus cifras: revísalos.";

export const ETIQUETA_TIPO_PAGO: Record<TipoPago, string> = { adelanto: "Adelanto", contado: "Contado", credito: "Crédito" };

export const ETIQUETA_MODALIDAD_PAGO: Record<ModalidadPago, string> = {
  adelanto: "Adelanto",
  contado: "Contado",
  credito: "Crédito",
  adelanto_contado: "Adelanto + contado",
  adelanto_credito: "Adelanto + crédito",
};

export const ETIQUETA_ESTADO_PAGO: Record<EstadoPago, string> = { pagado: "Pagado", vencido: "Vencido", por_pagar: "Por pagar" };

// ─── Cuerpos de petición (tipos de pantalla; los esquemas están en `esquemas.ts`) ───

export type RecepcionCuerpo = { linea_id: string; recibida_periodo: Mes; unidades: number; fecha_recepcion: string; nota?: string };
export type RecibirCuerpo = { revision: number; recepciones: RecepcionCuerpo[] };
export type CancelarCuerpo = { motivo: string; revision: number };

// ─── Etiquetas de pantalla ───

export const ETIQUETA_ESTADO_COMPRA: Record<EstadoCompra, string> = {
  borrador: "Borrador",
  confirmada: "Confirmada",
  recibida: "Recibida",
  cancelada: "Cancelada",
};

export const ETIQUETA_ORIGEN_COMPRA: Record<OrigenCompra, string> = {
  comprador: "Comprador",
  carga_inicial: "Carga inicial",
  intercompany_cd: "CD intercompany",
};

export const ETIQUETA_TIPO_LINEA: Record<TipoLinea, string> = {
  especifica: "Específica",
  barrer_marca: "Lote de una marca",
  barrer_mezcla: "Lote de varias marcas",
};

export const ETIQUETA_ACCION_EVENTO: Record<AccionEvento, string> = {
  crear: "Creó la compra",
  editar_cabecera: "Editó la cabecera",
  agregar_linea: "Agregó una línea",
  editar_linea: "Editó una línea",
  quitar_linea: "Quitó una línea",
  confirmar: "Confirmó la compra",
  recibir: "Confirmó un ingreso",
  quitar_recepcion: "Quitó un ingreso",
  cancelar: "Canceló la compra",
  aplicar_reparto: "Aplicó el reparto vigente",
  importar: "Importó la línea",
  asignar_viaje: "Asignó el viaje de la compra",
  asignar_agrupador: "Asignó entregas a un embarque",
  mover_entregas: "Movió entregas de embarque o de fecha",
  recibir_embarque: "Confirmó el ingreso con un embarque",
  editar_oc: "Cambió el número de OC",
  cerrar_llegada: "Cerró sin mover stock",
  deshacer_cierre: "Deshizo un cierre sin mover stock",
  reprogramar_suelta: "Reprogramó la llegada sin embarque",
  cambiar_etapa: "Cambió la etapa de la compra",
  enviar_sa_correo: "Correo a SA",
  definir_pagos: "Definió la forma de pago",
  editar_pagos: "Editó la forma de pago",
  marcar_pago: "Marcó un pago como pagado",
  desmarcar_pago: "Quitó la marca de pagado",
};
