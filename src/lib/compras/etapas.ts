import { esAdmin, esRestringidoEnCompras, puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import {
  ACCIONES_ETAPA,
  ETAPAS_COMPRA,
  ETAPAS_EN_APROBACION,
  ETAPAS_PREVIAS_A_OC,
  MAX_MOTIVO_EVENTO,
  type AccionEtapa,
  type EstadoCompra,
  type EtapaCompra,
  type Mes,
  type PasoAprobacion,
} from "./tipos";

/**
 * Etapas de una compra (ficha 08h §2.1, §2.7, §3.1 y §5; decisiones 283 a 292). PURO: sin Supabase, sin reloj y sin importar nada de
 * `src/lib/flujo/`. El servicio lo usa para validar ANTES de llamar a `cambiar_etapa_compra` (con el MISMO orden de comprobaciones que la
 * función SQL de la `0054`, que lo repite bajo candado y manda si hay carrera) y para armar `CompraApi.puede`, el rótulo y el resumen de
 * aprobaciones. La etapa va AL LADO de `estado` (decisión 283): ninguna regla de aquí cambia lo que cuenta en el flujo.
 */

// ─── Catálogo y correspondencia con `estado` (§2.1, R-1) ───

/** La etapa que deriva el trigger al insertar una compra sin etapa (y la que se supone si una fila todavía no la tiene). */
export const ETAPA_DE_ESTADO: Record<EstadoCompra, EtapaCompra> = {
  borrador: "negociacion",
  confirmada: "oc_emitida",
  recibida: "oc_emitida",
  cancelada: "desestimada",
};

/** Los `estado` que admite cada etapa (la tabla del trigger `tg_compras_etapa_coherente`). */
export const ESTADOS_DE_ETAPA: Record<EtapaCompra, readonly EstadoCompra[]> = {
  negociacion: ["borrador"],
  propuesta: ["borrador"],
  aprobacion_jpa: ["borrador"],
  aprobacion_sa: ["borrador"],
  oc_emitida: ["confirmada", "recibida", "cancelada"],
  desestimada: ["cancelada"],
};

export const esEtapa = (v: unknown): v is EtapaCompra => typeof v === "string" && (ETAPAS_COMPRA as readonly string[]).includes(v);
export const esAccionEtapa = (v: unknown): v is AccionEtapa => typeof v === "string" && (ACCIONES_ETAPA as readonly string[]).includes(v);

/** `true` si la pareja `estado`/`etapa` es coherente (lo que exige el trigger; lo demás es `etapa_incoherente`). */
export const etapaCoherente = (estado: EstadoCompra, etapa: EtapaCompra): boolean => ESTADOS_DE_ETAPA[etapa].includes(estado);

/**
 * La etapa de una compra leída de la base. Con `etapa` válida y coherente, esa. Sin ella (fila anterior a la `0054`, durante la ventana de
 * despliegue, o un doble de pruebas), la que dejaría la migración (§2.6): `borrador → negociacion`; `confirmada`/`recibida → oc_emitida`;
 * `cancelada` con `confirmada_at` o de carga inicial `→ oc_emitida`; si no, `desestimada`.
 */
export function etapaDeCompra(c: { estado: EstadoCompra; etapa?: string | null; confirmada_at?: string | null; origen?: string | null }): EtapaCompra {
  if (esEtapa(c.etapa) && etapaCoherente(c.estado, c.etapa)) return c.etapa;
  if (c.estado === "cancelada" && ((c.confirmada_at ?? null) !== null || c.origen === "carga_inicial")) return "oc_emitida";
  return ETAPA_DE_ESTADO[c.estado];
}

export const esPreviaOc = (etapa: EtapaCompra): boolean => (ETAPAS_PREVIAS_A_OC as readonly EtapaCompra[]).includes(etapa);
/** Propuesta, Aprobación JPA o Aprobación SA: el contenido está congelado (R-5). */
export const estaEnAprobacion = (etapa: EtapaCompra): boolean => (ETAPAS_EN_APROBACION as readonly EtapaCompra[]).includes(etapa);

/** Rótulos de pantalla (siempre texto, nunca solo color). */
export const ETIQUETA_ETAPA: Record<EtapaCompra, string> = {
  negociacion: "Negociación",
  propuesta: "Propuesta",
  aprobacion_jpa: "Aprobación JPA",
  aprobacion_sa: "Aprobación SA",
  oc_emitida: "OC emitida",
  desestimada: "Desestimada",
};

// ─── Transiciones (§2.8, R-2, R-3, R-6) ───

export type AccionTransicion = AccionEtapa | "emitir_oc";

export type ResultadoTransicionEtapa = { ok: true; hacia: EtapaCompra } | { ok: false; motivo: "transicion_invalida" };

/**
 * Qué acción admite cada etapa (R-2): adelante de a un paso (`proponer`, `aprobar_jpa`, `aprobar_sa`, `emitir_oc`); `devolver` desde
 * propuesta o las aprobaciones a negociación (reinicia la ronda, R-6); `desestimar` desde cualquier etapa previa a la OC (terminal, R-3).
 * Lo demás es `transicion_invalida`: saltar pasos, aprobar SA antes que JPA, devolver desde negociación, mover una desestimada o una OC
 * emitida (que se cancela como hoy).
 */
export function transicionEtapa(etapa: EtapaCompra, accion: AccionTransicion): ResultadoTransicionEtapa {
  const hacia = ((): EtapaCompra | null => {
    switch (accion) {
      case "proponer":
        return etapa === "negociacion" ? "propuesta" : null;
      case "aprobar_jpa":
        return etapa === "propuesta" ? "aprobacion_jpa" : null;
      case "aprobar_sa":
        return etapa === "aprobacion_jpa" ? "aprobacion_sa" : null;
      case "emitir_oc":
        return etapa === "aprobacion_sa" ? "oc_emitida" : null;
      case "devolver":
        return estaEnAprobacion(etapa) ? "negociacion" : null;
      case "desestimar":
        return esPreviaOc(etapa) ? "desestimada" : null;
    }
  })();
  return hacia === null ? { ok: false, motivo: "transicion_invalida" } : { ok: true, hacia };
}

/** Quién mueve el siguiente paso: JPA en propuesta, SA en aprobación JPA, la OC en aprobación SA; `null` en negociación, OC emitida y desestimada. */
export function pasoPendiente(etapa: EtapaCompra): PasoAprobacion | "oc" | null {
  if (etapa === "propuesta") return "jpa";
  if (etapa === "aprobacion_jpa") return "sa";
  if (etapa === "aprobacion_sa") return "oc";
  return null;
}

/** El paso cuya designación cuenta para una acción: aprobar el suyo, y devolver el del paso PENDIENTE (JPA en propuesta, SA en aprobación JPA). */
export function pasoDeAccion(accion: AccionEtapa, etapa: EtapaCompra): PasoAprobacion | null {
  if (accion === "aprobar_jpa") return "jpa";
  if (accion === "aprobar_sa") return "sa";
  if (accion === "devolver") {
    const p = pasoPendiente(etapa);
    return p === "jpa" || p === "sa" ? p : null;
  }
  return null;
}

// ─── Permisos (§3.1, R-7 a R-11, R-29) ───

/** Una designación de `compra_aprobadores` con el estado del perfil: aprobador VÁLIDO = designado y perfil activo. */
export type AprobadorDesignado = { paso: PasoAprobacion; perfil_id: string; perfil_activo: boolean };

export type UsuarioEtapa = { id: string; rol: Rol; activo?: boolean };

export type CompraParaEtapa = {
  estado: EstadoCompra;
  etapa: EtapaCompra;
  perfil_id: string | null;
  revision: number;
  /** Líneas activas (para `proponer`). */
  lineas_activas: number;
  /** Meses de las entregas activas de las líneas activas (`aaaa-mm`; para `llegada_vencida`). */
  entregas: readonly { linea_id: string; periodo: Mes }[];
  /**
   * 08p (§2.5, R-10): partes de pago guardadas. Proponer una compra sin ninguna responde `sin_forma_de_pago` (después de `sin_lineas` y antes
   * de `llegada_vencida`). El cuadre no se mira: nunca bloquea. `cambiar_etapa_compra` NO lo comprueba (regla de negocio en TS, §2.4).
   */
  partes_pago: number;
};

/** Motivos con los que `cambiar_etapa_compra` rechaza (y el servicio antes de llamarla). */
export const MOTIVOS_ETAPA = [
  "datos_invalidos",
  "no_encontrada",
  "compra_cambio",
  "transicion_invalida",
  "sin_permiso",
  "solo_compra_propia",
  "no_es_aprobador",
  "aprobador_inactivo",
  "mismo_aprobador",
  "motivo_requerido",
  "sin_lineas",
  "llegada_vencida",
  // 08p: lo decide solo TS (la función SQL no lo conoce).
  "sin_forma_de_pago",
] as const;
export type MotivoEtapa = (typeof MOTIVOS_ETAPA)[number];

export type DetalleRechazoEtapa = { etapa?: EtapaCompra; accion?: AccionEtapa; k_prima?: Mes; entregas?: { linea_id: string; periodo: Mes }[] };

export type DecisionEtapa =
  | { ok: true; hacia: EtapaCompra; en_sustitucion: boolean }
  | { ok: false; motivo: MotivoEtapa; detalle?: DetalleRechazoEtapa; /** `desestimar` negado a un aprobador designado por serlo (R-29). */ por_aprobador?: boolean };

export type PedidoEtapa = {
  accion: AccionEtapa;
  revision: number;
  motivo: string | null;
  sustitucion: boolean;
};

export type ContextoEtapa = {
  aprobadores: readonly AprobadorDesignado[];
  /** Quién aprobó como JPA en la ronda vigente (la última fila `aprobar_jpa` del historial); `null` si nadie. */
  ultima_aprobacion_jpa: string | null;
  /** Último mes publicado (`flujo_k_prima()`); `null` si no hay ninguno (entonces no hay `llegada_vencida`). */
  k_prima: Mes | null;
};

/** Gestores de compras: admin, planner y gerente de compras proponen, devuelven y desestiman cualquiera (§3.1). */
export const esGestorDeCompras = (rol: Rol): boolean => puedeEditarMaestros(rol);

const esPropia = (compra: { perfil_id: string | null }, usuario: { id: string }): boolean => compra.perfil_id !== null && compra.perfil_id === usuario.id;

export const estaDesignado = (aprobadores: readonly AprobadorDesignado[], paso: PasoAprobacion, perfilId: string): boolean =>
  aprobadores.some((a) => a.paso === paso && a.perfil_id === perfilId);

export const esAprobadorDeAlgunPaso = (aprobadores: readonly AprobadorDesignado[], perfilId: string): boolean => aprobadores.some((a) => a.perfil_id === perfilId);

/** Aprobadores VÁLIDOS de un paso (designados con perfil activo). */
export const aprobadoresValidos = (aprobadores: readonly AprobadorDesignado[], paso: PasoAprobacion): AprobadorDesignado[] =>
  aprobadores.filter((a) => a.paso === paso && a.perfil_activo);

const motivoVacio = (m: string | null | undefined): boolean => (m ?? "").trim() === "";

/**
 * Decide si `usuario` puede hacer `accion` sobre `compra`, con el MISMO orden que `cambiar_etapa_compra` (0054 §7.8):
 *  1. revisión (`compra_cambio`); 2. transición (`transicion_invalida`, también si la compra no es borrador); 3. perfil inactivo
 *  (`aprobador_inactivo` si está designado para el paso de la acción, si no `sin_permiso`); 4. `sustitucion` sin ser admin (`sin_permiso`) o
 *  en una acción que no es aprobar (`datos_invalidos`); 5. permiso: proponer y desestimar, gestores o el dueño (un comprador con una ajena:
 *  `solo_compra_propia`, o `sin_permiso` si es aprobador designado y desestima, R-29); devolver, además el designado del paso pendiente;
 *  aprobar, el designado del paso (`no_es_aprobador`) o el admin en sustitución, con los cuatro ojos en SA (`mismo_aprobador`, R-8);
 *  6. motivo en devolver, desestimar y toda sustitución, 1 a 300 (`motivo_requerido`, R-11); 7. proponer: al menos una línea activa
 *  (`sin_lineas`), 08p: al menos una parte de pago (`sin_forma_de_pago`, solo en TS) y ninguna entrega activa en un mes `≤ k'`
 *  (`llegada_vencida`, R-19).
 */
export function puedeCambiarEtapa(compra: CompraParaEtapa, usuario: UsuarioEtapa, pedido: PedidoEtapa, ctx: ContextoEtapa): DecisionEtapa {
  const { accion } = pedido;
  if (compra.revision !== pedido.revision) return { ok: false, motivo: "compra_cambio" };
  const t = transicionEtapa(compra.etapa, accion);
  if (!t.ok || compra.estado !== "borrador") return { ok: false, motivo: "transicion_invalida", detalle: { etapa: compra.etapa, accion } };

  const paso = pasoDeAccion(accion, compra.etapa);
  const designado = paso !== null && estaDesignado(ctx.aprobadores, paso, usuario.id);
  if (usuario.activo === false) return { ok: false, motivo: designado ? "aprobador_inactivo" : "sin_permiso" };

  const gestor = esGestorDeCompras(usuario.rol);
  const propia = esPropia(compra, usuario);
  if (pedido.sustitucion && !esAdmin(usuario.rol)) return { ok: false, motivo: "sin_permiso" };
  if (pedido.sustitucion && accion !== "aprobar_jpa" && accion !== "aprobar_sa") return { ok: false, motivo: "datos_invalidos" };

  let enSustitucion = false;
  if (accion === "proponer" || accion === "desestimar") {
    if (!gestor && !propia) {
      if (accion === "desestimar" && esAprobadorDeAlgunPaso(ctx.aprobadores, usuario.id)) return { ok: false, motivo: "sin_permiso", por_aprobador: true };
      return { ok: false, motivo: esRestringidoEnCompras(usuario.rol) ? "solo_compra_propia" : "sin_permiso" };
    }
  } else if (accion === "devolver") {
    if (!gestor && !propia && !designado) return { ok: false, motivo: esRestringidoEnCompras(usuario.rol) ? "solo_compra_propia" : "sin_permiso" };
  } else {
    if (designado) enSustitucion = false;
    else if (pedido.sustitucion) enSustitucion = true;
    else return { ok: false, motivo: "no_es_aprobador" };
    if (accion === "aprobar_sa" && ctx.ultima_aprobacion_jpa !== null && ctx.ultima_aprobacion_jpa === usuario.id) return { ok: false, motivo: "mismo_aprobador" };
  }

  const sinMotivo = motivoVacio(pedido.motivo);
  if ((accion === "devolver" || accion === "desestimar" || pedido.sustitucion) && sinMotivo) return { ok: false, motivo: "motivo_requerido" };
  if (!sinMotivo && (pedido.motivo ?? "").trim().length > MAX_MOTIVO_EVENTO) return { ok: false, motivo: "motivo_requerido" };

  if (accion === "proponer") {
    if (compra.lineas_activas < 1) return { ok: false, motivo: "sin_lineas" };
    if (compra.partes_pago < 1) return { ok: false, motivo: "sin_forma_de_pago" };
    const k = ctx.k_prima;
    if (k !== null) {
      const vencidas = compra.entregas.filter((e) => e.periodo <= k).sort((a, b) => (a.periodo < b.periodo ? -1 : a.periodo > b.periodo ? 1 : a.linea_id < b.linea_id ? -1 : 1));
      if (vencidas.length > 0) return { ok: false, motivo: "llegada_vencida", detalle: { k_prima: k, entregas: vencidas.map((e) => ({ linea_id: e.linea_id, periodo: e.periodo })) } };
    }
  }
  return { ok: true, hacia: t.hacia, en_sustitucion: enSustitucion };
}

// ─── Lo que la pantalla puede ofrecer (`CompraApi.puede`, §4.2) ───

export type PuedeEtapa = {
  proponer: boolean;
  /** El paso que toque (JPA en propuesta, SA en aprobación JPA), por designación. */
  aprobar: boolean;
  /** Admin no designado en el paso pendiente (con motivo). */
  aprobar_en_sustitucion: boolean;
  /** Emitir la OC (= confirmar de 08g): gestores, en Aprobación SA. */
  emitir_oc: boolean;
  devolver: boolean;
  desestimar: boolean;
  /** Mover la llegada esperada antes de la OC (modo `previa_oc` de `POST /api/compras/llegadas/reprogramar`). */
  mover_llegada: boolean;
};

/**
 * `CompraApi.puede` de las etapas. Mira lo mismo que `puedeCambiarEtapa` sin motivo ni revisión (los pide el diálogo): la transición, el rol,
 * la propiedad y la designación. Un aprobador designado ve «Aprobar» y «Devolver» en su paso y NO «Desestimar» (decisión 292).
 */
export function puedeEtapa(
  compra: { estado: EstadoCompra; etapa: EtapaCompra; perfil_id: string | null; lineas_activas: number },
  usuario: { id: string; rol: Rol },
  ctx: Pick<ContextoEtapa, "aprobadores" | "ultima_aprobacion_jpa">,
): PuedeEtapa {
  const borrador = compra.estado === "borrador";
  const gestor = esGestorDeCompras(usuario.rol);
  const propia = esPropia(compra, usuario);
  const admite = (a: AccionTransicion) => borrador && transicionEtapa(compra.etapa, a).ok;
  const paso = pasoPendiente(compra.etapa);
  const pasoAprobacion = paso === "jpa" || paso === "sa" ? paso : null;
  const designadoPendiente = pasoAprobacion !== null && estaDesignado(ctx.aprobadores, pasoAprobacion, usuario.id);
  const cuatroOjos = pasoAprobacion === "sa" && ctx.ultima_aprobacion_jpa !== null && ctx.ultima_aprobacion_jpa === usuario.id;
  const accionAprobar: AccionEtapa | null = pasoAprobacion === "jpa" ? "aprobar_jpa" : pasoAprobacion === "sa" ? "aprobar_sa" : null;
  const aprobable = accionAprobar !== null && admite(accionAprobar) && !cuatroOjos;
  return {
    proponer: admite("proponer") && (gestor || propia) && compra.lineas_activas > 0,
    aprobar: aprobable && designadoPendiente,
    aprobar_en_sustitucion: aprobable && !designadoPendiente && esAdmin(usuario.rol),
    emitir_oc: admite("emitir_oc") && gestor && compra.lineas_activas > 0,
    devolver: admite("devolver") && (gestor || propia || designadoPendiente),
    desestimar: admite("desestimar") && (gestor || propia),
    mover_llegada: borrador && esPreviaOc(compra.etapa) && (gestor || propia),
  };
}

// ─── Rótulo único (R-17) ───

/**
 * Un solo rótulo por compra con la precedencia de R-17: saldo cerrado > desestimada > cancelada > recibida > OC emitida > etapa pre-OC.
 * `codigo` sirve para el tono y los filtros; `texto`, para la pantalla.
 */
export type RotuloEtapa = { codigo: EtapaCompra | "recibida" | "saldo_cerrado" | "cancelada"; texto: string };

export function rotuloEtapa(c: { estado: EstadoCompra; etapa: EtapaCompra; cancelada_at: string | null }): RotuloEtapa {
  if (c.estado === "recibida" && c.cancelada_at !== null) return { codigo: "saldo_cerrado", texto: "Recibida · saldo cancelado" };
  if (c.etapa === "desestimada") return { codigo: "desestimada", texto: ETIQUETA_ETAPA.desestimada };
  if (c.estado === "cancelada") return { codigo: "cancelada", texto: "Cancelada" };
  if (c.estado === "recibida") return { codigo: "recibida", texto: "Recibida" };
  if (c.etapa === "oc_emitida") return { codigo: "oc_emitida", texto: ETIQUETA_ETAPA.oc_emitida };
  return { codigo: c.etapa, texto: ETIQUETA_ETAPA[c.etapa] };
}

// ─── Resumen de aprobaciones (R-18) ───

export type CompraParaResumen = { id: string; estado: EstadoCompra; etapa: EtapaCompra };

export type ResumenAprobaciones = {
  mias: { jpa: number; sa: number };
  por_emitir: number;
  por_etapa: Record<EtapaCompra, number>;
};

/**
 * R-18: para `usuario`, las compras en `propuesta` si es JPA VÁLIDO y las de `aprobacion_jpa` si es SA válido (sin las que él aprobó como JPA
 * en la ronda vigente: cuatro ojos); `por_emitir` = las de `aprobacion_sa` si puede emitir la OC (gestores), si no 0; `por_etapa` cuenta
 * todas las compras por etapa.
 */
export function resumenAprobaciones(
  compras: readonly CompraParaResumen[],
  usuario: { id: string; rol: Rol },
  aprobadores: readonly AprobadorDesignado[],
  ultimasJpa: ReadonlyMap<string, string>,
): ResumenAprobaciones {
  const porEtapa = Object.fromEntries(ETAPAS_COMPRA.map((e) => [e, 0])) as Record<EtapaCompra, number>;
  const jpa = aprobadoresValidos(aprobadores, "jpa").some((a) => a.perfil_id === usuario.id);
  const sa = aprobadoresValidos(aprobadores, "sa").some((a) => a.perfil_id === usuario.id);
  const emite = esGestorDeCompras(usuario.rol);
  const salida: ResumenAprobaciones = { mias: { jpa: 0, sa: 0 }, por_emitir: 0, por_etapa: porEtapa };
  for (const c of compras) {
    porEtapa[c.etapa] += 1;
    if (c.estado !== "borrador") continue;
    if (c.etapa === "propuesta" && jpa) salida.mias.jpa += 1;
    if (c.etapa === "aprobacion_jpa" && sa && ultimasJpa.get(c.id) !== usuario.id) salida.mias.sa += 1;
    if (c.etapa === "aprobacion_sa" && emite) salida.por_emitir += 1;
  }
  return salida;
}

// ─── Argumentos de la función SQL ───

export type ActorEtapa = { perfil_id: string; nombre: string };

/** `rpc("cambiar_etapa_compra", args)`: el rol NUNCA viaja (la función lo lee de `perfiles`). */
export function argsCambiarEtapa(compraId: string, pedido: PedidoEtapa, actor: ActorEtapa) {
  const motivo = motivoVacio(pedido.motivo) ? null : (pedido.motivo as string).trim();
  return { p_compra: compraId, p_revision: pedido.revision, p_accion: pedido.accion, p_motivo: motivo, p_sustitucion: pedido.sustitucion, p_actor: actor };
}
export type ArgsCambiarEtapa = ReturnType<typeof argsCambiarEtapa>;

// ─── Motivos → HTTP y castellano llano ───

const VERBO_ACCION: Record<AccionEtapa, string> = {
  proponer: "enviar a aprobación",
  aprobar_jpa: "aprobar como JPA",
  aprobar_sa: "aprobar como SA",
  devolver: "devolver a negociación",
  desestimar: "desestimar",
};

const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;
const mesCorto = (mes: Mes): string => {
  const [a, m] = mes.split("-").map(Number);
  return `${MES_CORTO[m - 1] ?? "?"}-${a}`;
};

export type ErrorEtapa = { status: number; codigo: string; mensaje: string };

/**
 * El `{ status, codigo, mensaje }` de la API para un rechazo de etapa (el código es el mismo motivo, salvo `no_encontrada` →
 * `compra_no_encontrada`, como el resto de compras). `400`: `datos_invalidos`, `motivo_requerido`; `403`: `sin_permiso`, `solo_compra_propia`,
 * `no_es_aprobador`; `404`: la compra; `409`: el resto.
 */
export function errorDeEtapa(
  motivo: MotivoEtapa | "desconocido",
  ctx: { accion?: AccionEtapa; detalle?: DetalleRechazoEtapa; por_aprobador?: boolean; sustitucion?: boolean } = {},
): ErrorEtapa {
  const verbo = ctx.accion ? VERBO_ACCION[ctx.accion] : "hacer ese cambio";
  switch (motivo) {
    case "datos_invalidos":
      return { status: 400, codigo: motivo, mensaje: "La aprobación en sustitución solo se usa para aprobar como JPA o como SA." };
    case "no_encontrada":
      return { status: 404, codigo: "compra_no_encontrada", mensaje: "No encontramos esa compra." };
    case "compra_cambio":
      return { status: 409, codigo: motivo, mensaje: "Otra persona cambió esta compra mientras la mirabas: recarga la pantalla." };
    case "transicion_invalida": {
      const etapa = ctx.detalle?.etapa;
      const donde = etapa ? `La compra está en «${ETIQUETA_ETAPA[etapa]}»` : "La compra ya no está en la etapa que viste";
      return { status: 409, codigo: motivo, mensaje: `${donde}: no se puede ${verbo}. Recarga la pantalla para ver su estado actual.` };
    }
    case "sin_permiso":
      if (ctx.por_aprobador) {
        return { status: 403, codigo: motivo, mensaje: "Como aprobador puedes aprobar o devolver esta compra, pero no desestimarla: devuélvela a negociación con el motivo." };
      }
      if (ctx.sustitucion) return { status: 403, codigo: motivo, mensaje: "Solo el administrador aprueba en sustitución." };
      return { status: 403, codigo: motivo, mensaje: `Tu usuario no puede ${verbo} esta compra.` };
    case "solo_compra_propia":
      return { status: 403, codigo: motivo, mensaje: "Solo puedes mover tus propias compras. Para esta, pide el cambio al planner, al gerente de compras o a quien la creó." };
    case "no_es_aprobador": {
      const paso = ctx.accion === "aprobar_sa" ? "SA" : "JPA";
      return { status: 403, codigo: motivo, mensaje: `No estás designado como aprobador ${paso} de compras. Un administrador designa a los aprobadores.` };
    }
    case "aprobador_inactivo":
      return { status: 409, codigo: motivo, mensaje: "Tu usuario está desactivado: no puede aprobar. Pide a un administrador que lo revise." };
    case "mismo_aprobador":
      return { status: 409, codigo: motivo, mensaje: "Ya aprobaste esta compra como JPA: la aprobación SA tiene que darla otra persona." };
    case "motivo_requerido":
      return { status: 400, codigo: motivo, mensaje: `Escribe el motivo (hasta ${MAX_MOTIVO_EVENTO} caracteres).` };
    case "sin_lineas":
      return { status: 409, codigo: motivo, mensaje: "La compra no tiene líneas: agrega al menos una antes de enviarla a aprobación." };
    case "sin_forma_de_pago":
      return { status: 409, codigo: motivo, mensaje: "La compra no tiene forma de pago: complétala antes de enviarla a aprobación." };
    case "llegada_vencida": {
      const k = ctx.detalle?.k_prima;
      const meses = [...new Set((ctx.detalle?.entregas ?? []).map((e) => e.periodo))].sort().map(mesCorto);
      const cuales = meses.length > 0 ? ` (${meses.join(", ")})` : "";
      const hasta = k ? `: ${mesCorto(k)} ya está publicado` : "";
      return {
        status: 409,
        codigo: motivo,
        mensaje: `Alguna llegada esperada es de un mes ya publicado${cuales}${hasta}. Actualízala a un mes posterior antes de enviar a aprobación.`,
      };
    }
    case "desconocido":
      return { status: 500, codigo: "error_interno", mensaje: "No se pudo completar la operación. Inténtalo de nuevo." };
  }
}

/** Lee el `jsonb` de `cambiar_etapa_compra` sin confiar en su forma (un motivo que no se conoce es `desconocido`). */
export type ResultadoEtapa =
  | { ok: true; compra_id: string; revision: number; etapa: EtapaCompra; etapa_anterior: EtapaCompra | null; en_sustitucion: boolean }
  | { ok: false; motivo: MotivoEtapa | "desconocido"; detalle: DetalleRechazoEtapa };

const esRegistro = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function interpretarResultadoEtapa(data: unknown): ResultadoEtapa {
  if (!esRegistro(data)) return { ok: false, motivo: "desconocido", detalle: {} };
  if (data.ok === true) {
    if (typeof data.compra_id !== "string" || typeof data.revision !== "number" || !esEtapa(data.etapa)) return { ok: false, motivo: "desconocido", detalle: {} };
    return {
      ok: true,
      compra_id: data.compra_id,
      revision: data.revision,
      etapa: data.etapa,
      etapa_anterior: esEtapa(data.etapa_anterior) ? data.etapa_anterior : null,
      en_sustitucion: data.en_sustitucion === true,
    };
  }
  const motivo = typeof data.motivo === "string" && (MOTIVOS_ETAPA as readonly string[]).includes(data.motivo) ? (data.motivo as MotivoEtapa) : "desconocido";
  const d = esRegistro(data.detalle) ? data.detalle : {};
  const detalle: DetalleRechazoEtapa = {};
  if (esEtapa(d.etapa)) detalle.etapa = d.etapa;
  if (esAccionEtapa(d.accion)) detalle.accion = d.accion;
  if (typeof d.k_prima === "string") detalle.k_prima = d.k_prima;
  if (Array.isArray(d.entregas)) {
    detalle.entregas = d.entregas.filter(esRegistro).flatMap((e) => (typeof e.linea_id === "string" && typeof e.periodo === "string" ? [{ linea_id: e.linea_id, periodo: e.periodo.slice(0, 7) }] : []));
  }
  return { ok: false, motivo, detalle };
}

/**
 * Quién aprobó como JPA la ronda vigente de cada compra: la fila `aprobar_jpa` más reciente (mayor `revision`; a igual, mayor `created_at`).
 * Tras `devolver` la compra vuelve a negociación y no puede llegar a «Aprobación JPA» sin una fila `aprobar_jpa` nueva, así que la última es
 * siempre la de la ronda en curso (R-6, R-8). Las filas sin perfil (usuario eliminado) no cuentan.
 */
export function ultimasAprobacionesJpa(filas: readonly { compra_id: string; perfil_id: string | null; revision: number; created_at: string }[]): Map<string, string> {
  const mejor = new Map<string, { perfil_id: string | null; revision: number; created_at: string }>();
  for (const f of filas) {
    const previa = mejor.get(f.compra_id);
    if (!previa || f.revision > previa.revision || (f.revision === previa.revision && f.created_at > previa.created_at)) mejor.set(f.compra_id, f);
  }
  const salida = new Map<string, string>();
  for (const [compra, f] of mejor) if (f.perfil_id !== null) salida.set(compra, f.perfil_id);
  return salida;
}
