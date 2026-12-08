import type { Rol } from "@/lib/auth/roles";
import { esGestorDeCompras } from "./etapas";
import { fechaHoraCorreo, FORMATO_SA, unirY } from "./correo-sa";
import { MAX_MOTIVO_EVENTO, type EstadoCompra, type EtapaCompra } from "./tipos";
import { MENSAJE_ERROR_COMPRA, type CanalEnvioSa, type CorreoSaCompraApi, type EnvioCorreoSaApi, type ResultadoEnvioSa } from "./tipos-api";
import type { CodigoFalloEnvio } from "@/lib/correo/transporte";

/**
 * Reglas del agregado «Aprobación de SA por correo» (ficha 08h §12, R-31 y R-35 a R-41). PURO: sin Supabase ni reloj (el instante entra como
 * dato). El servicio decide con estas funciones ANTES de llamar a `registrar_envio_correo_sa` y `registrar_respuesta_sa_correo` (con el
 * mismo orden de comprobaciones que la `0054` §7.9), que lo repiten bajo candado y mandan si hay carrera.
 */

export const CANALES_ENVIO_SA = ["automatico", "reenvio", "mailto", "copiar"] as const satisfies readonly CanalEnvioSa[];
export const RESULTADOS_ENVIO_SA = ["enviado", "fallido", "declarado"] as const satisfies readonly ResultadoEnvioSa[];

/**
 * Freno de «Reenviar a SA»: 10 minutos después de un envío CORRECTO por el servicio (un fallido no frena, R-41). El que manda es el ATÓMICO
 * de `reservar_envio_correo_sa` (bajo candado por compra, también con un intento en curso); `reenvioMuySeguido` es solo el aviso previo.
 */
export const FRENO_REENVIO_MS = 10 * 60 * 1000;
/** Tope de intentos fallidos por el servicio, por compra y por hora (`reservar_envio_correo_sa` → `demasiados_fallos`). */
export const TOPE_FALLOS_POR_HORA = 5;
/** Tolerancia de relojes de la fecha de respuesta (la misma de la función SQL). */
export const TOLERANCIA_RESPUESTA_MS = 5 * 60 * 1000;

const esRegistro = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const elegir = <T extends string>(xs: readonly T[], v: unknown): T | null => (typeof v === "string" && (xs as readonly string[]).includes(v) ? (v as T) : null);

// ─── Los envíos registrados (eventos `enviar_sa_correo`, §12.3.5) ───

export type EnvioSaRegistrado = {
  at: string;
  por: string | null;
  revision: number | null;
  canal: CanalEnvioSa;
  resultado: ResultadoEnvioSa;
};

/** Un evento `enviar_sa_correo` como envío; `null` si su `despues` no tiene canal o resultado del catálogo. */
export function envioDeEvento(e: { created_at: string; usuario_nombre: string | null; despues: unknown }): EnvioSaRegistrado | null {
  const d = esRegistro(e.despues) ? e.despues : {};
  const canal = elegir(CANALES_ENVIO_SA, d.canal);
  const resultado = elegir(RESULTADOS_ENVIO_SA, d.resultado);
  if (canal === null || resultado === null) return null;
  return { at: e.created_at, por: e.usuario_nombre, revision: typeof d.revision === "number" && Number.isInteger(d.revision) ? d.revision : null, canal, resultado };
}

/** Los envíos de la RONDA VIGENTE (`created_at ≥ compras.etapa_desde`), del más antiguo al más reciente. */
export function enviosDeRonda(envios: readonly EnvioSaRegistrado[], etapaDesde: string): EnvioSaRegistrado[] {
  const desde = Date.parse(etapaDesde);
  return envios.filter((e) => Number.isNaN(desde) || Date.parse(e.at) >= desde).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

const correcto = (e: EnvioSaRegistrado): boolean => e.resultado === "enviado" || e.resultado === "declarado";

/** La revisión del último envío correcto de la ronda (para `avisoCorreoDesactualizado`). */
export const revisionEnviada = (ronda: readonly EnvioSaRegistrado[]): number | null => [...ronda].reverse().find(correcto)?.revision ?? null;

/**
 * `CompraApi.correo_sa` (§12.4.3): solo en «Aprobación JPA» (borrador) y con algún SA externo; si no, `null`. `envios = 0` es «Correo a SA:
 * sin enviar»; si hay, el último de la ronda.
 */
export function correoSaDeCompra(c: { estado: EstadoCompra; etapa: EtapaCompra; etapa_desde: string }, haySaExterno: boolean, envios: readonly EnvioSaRegistrado[]): CorreoSaCompraApi | null {
  if (c.estado !== "borrador" || c.etapa !== "aprobacion_jpa" || !haySaExterno) return null;
  const ronda = enviosDeRonda(envios, c.etapa_desde);
  const ultimo = ronda[ronda.length - 1] ?? null;
  return {
    at: ultimo?.at ?? null,
    por: ultimo?.por ?? null,
    revision: ultimo?.revision ?? null,
    canal: ultimo?.canal ?? null,
    resultado: ultimo?.resultado ?? null,
    envios: ronda.length,
  };
}

/** R-41: hubo un `enviado` por el servicio (automático o reenvío) hace menos de 10 minutos. */
export function reenvioMuySeguido(envios: readonly EnvioSaRegistrado[], ahoraMs: number): boolean {
  return envios.some((e) => e.resultado === "enviado" && (e.canal === "automatico" || e.canal === "reenvio") && ahoraMs - Date.parse(e.at) < FRENO_REENVIO_MS);
}

// ─── Permisos (§3.1 y §12.6, R-31 y R-36) ───

export type PuedeCorreoSa = { enviar_sa_correo: boolean; registrar_sa_correo: boolean };

/**
 * Enviar el correo a SA y registrar su respuesta: admin, planner y gerente de compras (también quien aprobó JPA si es uno de ellos; el
 * comprador NUNCA), con la compra en «Aprobación JPA» (borrador) y al menos un SA externo designado. Sin externo, los dos son falsos (R-31).
 */
export function puedeCorreoSa(compra: { estado: EstadoCompra; etapa: EtapaCompra }, usuario: { rol: Rol }, haySaExterno: boolean): PuedeCorreoSa {
  const si = compra.estado === "borrador" && compra.etapa === "aprobacion_jpa" && haySaExterno && esGestorDeCompras(usuario.rol);
  return { enviar_sa_correo: si, registrar_sa_correo: si };
}

/** Registrar la respuesta de SA por correo (R-36): la misma regla; el comprador recibe `403` siempre, aunque haya aprobado JPA. */
export const puedeRegistrarRespuestaSa = (compra: { estado: EstadoCompra; etapa: EtapaCompra }, usuario: { rol: Rol }, haySaExterno: boolean): boolean =>
  puedeCorreoSa(compra, usuario, haySaExterno).registrar_sa_correo;

// ─── Validaciones previas (mismo orden que la `0054` §7.9) ───

/** Motivos de `registrar_envio_correo_sa` (y los del servicio antes de enviar o declarar). `intento_invalido`: la reserva no cuadra. */
export const MOTIVOS_ENVIO_SA = ["datos_invalidos", "no_encontrada", "compra_cambio", "no_espera_sa", "sin_permiso", "sin_sa_externo", "intento_invalido"] as const;
export type MotivoEnvioSa = (typeof MOTIVOS_ENVIO_SA)[number];

/** Motivos de `reservar_envio_correo_sa` (la reserva atómica antes de llamar al proveedor). */
export const MOTIVOS_RESERVA_SA = [
  "datos_invalidos",
  "no_encontrada",
  "no_espera_sa",
  "compra_cambio",
  "sin_permiso",
  "sin_sa_externo",
  "reenvio_muy_seguido",
  "demasiados_fallos",
] as const;
export type MotivoReservaSa = (typeof MOTIVOS_RESERVA_SA)[number];

/** Motivos de `registrar_respuesta_sa_correo`. */
export const MOTIVOS_RESPUESTA_SA = [
  "datos_invalidos",
  "no_encontrada",
  "compra_cambio",
  "transicion_invalida",
  "sin_permiso",
  "no_es_aprobador",
  "aprobador_inactivo",
  "externo_con_cuenta",
  "motivo_requerido",
  "fecha_respuesta_invalida",
] as const;
export type MotivoRespuestaSa = (typeof MOTIVOS_RESPUESTA_SA)[number];

export const CAUSAS_FECHA_RESPUESTA = ["futura", "anterior_a_jpa"] as const;
export type CausaFechaRespuesta = (typeof CAUSAS_FECHA_RESPUESTA)[number];
export type DetalleFechaRespuesta = { causa: CausaFechaRespuesta; limite: string | null };

/** Para «Reenviar a SA» y «Ya lo envié»: revisión vigente, etapa «Aprobación JPA» con borrador y algún SA externo. */
export function validarEnvioSa(compra: { revision: number; estado: EstadoCompra; etapa: EtapaCompra }, revision: number, haySaExterno: boolean): MotivoEnvioSa | null {
  if (compra.revision !== revision) return "compra_cambio";
  if (compra.estado !== "borrador" || compra.etapa !== "aprobacion_jpa") return "no_espera_sa";
  if (!haySaExterno) return "sin_sa_externo";
  return null;
}

const truncarMinuto = (ms: number): number => Math.floor(ms / 60_000) * 60_000;

/**
 * La fecha y hora del OK de SA (la misma regla que la función): no posterior a `ahora + 5 min`; no anterior a la aprobación JPA de la ronda
 * (`etapa_desde`, truncada al minuto). No depende del envío (QA n.º 1): el correo pudo salir por fuera de Vector2 o declararse tarde.
 */
export function validarFechaRespuesta(respuestaAt: string, ctx: { ahora_ms: number; etapa_desde: string }): DetalleFechaRespuesta | null {
  const r = Date.parse(respuestaAt);
  if (Number.isNaN(r)) return { causa: "futura", limite: null };
  const maximo = ctx.ahora_ms + TOLERANCIA_RESPUESTA_MS;
  if (r > maximo) return { causa: "futura", limite: new Date(maximo).toISOString() };
  const minJpa = truncarMinuto(Date.parse(ctx.etapa_desde));
  if (!Number.isNaN(minJpa) && r < minJpa) return { causa: "anterior_a_jpa", limite: new Date(minJpa).toISOString() };
  return null;
}

/** Nota de 1 a 300 (recortada): la evidencia al aprobar, lo que SA pidió cambiar al devolver. */
export const notaValida = (nota: string | null | undefined): boolean => {
  const t = (nota ?? "").trim();
  return t.length > 0 && t.length <= MAX_MOTIVO_EVENTO;
};

// ─── Argumentos de las funciones SQL ───

export type ActorCorreoSa = { perfil_id: string; nombre: string };

/** Por qué no salió un envío del servicio: los del transporte y `preparacion` (el servidor no pudo armar el correo tras reservarlo). */
export type CodigoFalloRegistro = CodigoFalloEnvio | "preparacion";

/**
 * `p_detalle` de `registrar_envio_correo_sa`: `para` y `cc` con NOMBRES (la base rechaza «@»), nunca el cuerpo. `intento`: la reserva de
 * `reservar_envio_correo_sa` (obligatoria en `automatico` y `reenvio`).
 */
export type DetalleEnvioSa = {
  canal: CanalEnvioSa;
  resultado: ResultadoEnvioSa;
  formato: typeof FORMATO_SA;
  para: string[];
  cc: string[];
  mensaje_id?: string;
  error?: { codigo: CodigoFalloRegistro; detalle?: string };
  intento?: string;
  lineas?: number;
  total?: { unidades: number; costo: number | null; moneda: string | null };
  huella?: string;
};

/** Un nombre para el registro: sin «@» (si el perfil no tiene nombre y quedó su correo, solo la parte antes de la arroba), de 1 a 200. */
export function nombreParaRegistro(nombre: string): string {
  const limpio = nombre.replace(/\s+/g, " ").trim();
  const sinArroba = limpio.includes("@") ? limpio.split("@")[0].trim() || "Sin nombre" : limpio;
  return (sinArroba === "" ? "Sin nombre" : sinArroba).slice(0, 200);
}

export function argsRegistrarEnvioSa(compraId: string, revision: number, detalle: DetalleEnvioSa, actor: ActorCorreoSa) {
  const d: DetalleEnvioSa = { ...detalle, para: detalle.para.map(nombreParaRegistro).slice(0, 20), cc: detalle.cc.map(nombreParaRegistro).slice(0, 20) };
  return { p_compra: compraId, p_revision: revision, p_detalle: d, p_actor: actor };
}
export type ArgsRegistrarEnvioSa = ReturnType<typeof argsRegistrarEnvioSa>;

export function argsReservarEnvioSa(compraId: string, revision: number, canal: "automatico" | "reenvio", actor: ActorCorreoSa) {
  return { p_compra: compraId, p_revision: revision, p_canal: canal, p_actor: actor };
}
export type ArgsReservarEnvioSa = ReturnType<typeof argsReservarEnvioSa>;

export function argsRegistrarRespuestaSa(
  compraId: string,
  p: { revision: number; respuesta: "aprobar" | "devolver"; aprobador_id: string; respuesta_at: string; nota: string },
  actor: ActorCorreoSa,
) {
  return { p_compra: compraId, p_revision: p.revision, p_respuesta: p.respuesta, p_aprobador: p.aprobador_id, p_respuesta_at: p.respuesta_at, p_nota: p.nota.trim(), p_actor: actor };
}
export type ArgsRegistrarRespuestaSa = ReturnType<typeof argsRegistrarRespuestaSa>;

// ─── Lo que devuelven las funciones (sin confiar en su forma) ───

export type ResultadoEnvioSaDb = { ok: true; evento_id: string | null; revision: number } | { ok: false; motivo: MotivoEnvioSa | "desconocido"; etapa: EtapaCompra | null };

export function interpretarResultadoEnvioSa(data: unknown): ResultadoEnvioSaDb {
  if (!esRegistro(data)) return { ok: false, motivo: "desconocido", etapa: null };
  if (data.ok === true) return { ok: true, evento_id: typeof data.evento_id === "string" ? data.evento_id : null, revision: typeof data.revision === "number" ? data.revision : -1 };
  const motivo = elegir(MOTIVOS_ENVIO_SA, data.motivo) ?? "desconocido";
  const d = esRegistro(data.detalle) ? data.detalle : {};
  return { ok: false, motivo, etapa: typeof d.etapa === "string" ? (d.etapa as EtapaCompra) : null };
}

export type ResultadoReservaSaDb = { ok: true; intento_id: string } | { ok: false; motivo: MotivoReservaSa | "desconocido"; etapa: EtapaCompra | null };

/** Lo que devuelve `reservar_envio_correo_sa`; un `ok` sin `intento_id` cuenta como desconocido (no se envía sin reserva). */
export function interpretarResultadoReservaSa(data: unknown): ResultadoReservaSaDb {
  if (!esRegistro(data)) return { ok: false, motivo: "desconocido", etapa: null };
  if (data.ok === true) return typeof data.intento_id === "string" && data.intento_id !== "" ? { ok: true, intento_id: data.intento_id } : { ok: false, motivo: "desconocido", etapa: null };
  const motivo = elegir(MOTIVOS_RESERVA_SA, data.motivo) ?? "desconocido";
  const d = esRegistro(data.detalle) ? data.detalle : {};
  return { ok: false, motivo, etapa: typeof d.etapa === "string" ? (d.etapa as EtapaCompra) : null };
}

export type ResultadoRespuestaSaDb =
  | { ok: true; revision: number; etapa: EtapaCompra | null; revision_enviada: number | null }
  | { ok: false; motivo: MotivoRespuestaSa | "desconocido"; etapa: EtapaCompra | null; fecha: DetalleFechaRespuesta | null };

export function interpretarResultadoRespuestaSa(data: unknown): ResultadoRespuestaSaDb {
  if (!esRegistro(data)) return { ok: false, motivo: "desconocido", etapa: null, fecha: null };
  if (data.ok === true) {
    return {
      ok: true,
      revision: typeof data.revision === "number" ? data.revision : -1,
      etapa: typeof data.etapa === "string" ? (data.etapa as EtapaCompra) : null,
      revision_enviada: typeof data.revision_enviada === "number" ? data.revision_enviada : null,
    };
  }
  const motivo = elegir(MOTIVOS_RESPUESTA_SA, data.motivo) ?? "desconocido";
  const d = esRegistro(data.detalle) ? data.detalle : {};
  const causa = elegir(CAUSAS_FECHA_RESPUESTA, d.causa);
  const limite = typeof d.minimo === "string" ? d.minimo : typeof d.maximo === "string" ? d.maximo : null;
  return { ok: false, motivo, etapa: typeof d.etapa === "string" ? (d.etapa as EtapaCompra) : null, fecha: causa ? { causa, limite } : null };
}

// ─── Motivos → HTTP y castellano llano ───

export type ErrorCorreoSa = { status: number; codigo: string; mensaje: string; detalle?: Record<string, unknown> };

const ETIQUETA: Partial<Record<string, string>> = { negociacion: "Negociación", propuesta: "Propuesta", aprobacion_jpa: "Aprobación JPA", aprobacion_sa: "Aprobación SA", oc_emitida: "OC emitida", desestimada: "Desestimada" };

/**
 * El `{ status, codigo, mensaje }` de un rechazo del envío, de la declaración o de la respuesta de SA. `400`: `datos_invalidos`,
 * `motivo_requerido`, `fecha_respuesta_invalida` (con `causa` y `limite`); `403`: `sin_permiso`; `404`: la compra; `409`: el resto.
 */
export function errorDeCorreoSa(
  motivo: MotivoEnvioSa | MotivoRespuestaSa | MotivoReservaSa | "correo_no_configurado" | "desconocido",
  ctx: { que?: "enviar" | "registrar"; etapa?: EtapaCompra | null; fecha?: DetalleFechaRespuesta | null } = {},
): ErrorCorreoSa {
  switch (motivo) {
    case "datos_invalidos":
      return { status: 400, codigo: motivo, mensaje: "Los datos del correo a SA no son válidos. Recarga la pantalla e inténtalo de nuevo." };
    case "no_encontrada":
      return { status: 404, codigo: "compra_no_encontrada", mensaje: MENSAJE_ERROR_COMPRA.compra_no_encontrada };
    case "compra_cambio":
      return { status: 409, codigo: motivo, mensaje: "La compra cambió: vuelve a abrir el diálogo." };
    case "no_espera_sa":
    case "transicion_invalida": {
      const donde = ctx.etapa && ETIQUETA[ctx.etapa] ? `La compra está en «${ETIQUETA[ctx.etapa]}»` : "La compra ya no está en «Aprobación JPA»";
      return { status: 409, codigo: motivo, mensaje: `${donde}: ya no espera la aprobación de SA. Recarga la pantalla para ver su estado actual.` };
    }
    case "sin_permiso":
      return {
        status: 403,
        codigo: motivo,
        mensaje: ctx.que === "registrar" ? "Solo el administrador, el planner o el gerente de compras registran la respuesta de SA." : "Solo el administrador, el planner o el gerente de compras envían el correo a SA.",
      };
    case "sin_sa_externo":
      return { status: 409, codigo: motivo, mensaje: MENSAJE_ERROR_COMPRA.sin_sa_externo };
    case "no_es_aprobador":
      return { status: 409, codigo: motivo, mensaje: "Ese aprobador ya no es un SA externo designado: recarga la pantalla y elígelo otra vez." };
    case "aprobador_inactivo":
      return { status: 409, codigo: motivo, mensaje: "Ese aprobador SA externo está desactivado: no se puede anotar su respuesta." };
    case "externo_con_cuenta":
      return { status: 409, codigo: motivo, mensaje: MENSAJE_ERROR_COMPRA.externo_con_cuenta };
    case "motivo_requerido":
      return { status: 400, codigo: motivo, mensaje: `Escribe la nota (hasta ${MAX_MOTIVO_EVENTO} caracteres).` };
    case "fecha_respuesta_invalida": {
      const f = ctx.fecha ?? null;
      const cuando = f?.limite ? ` (${fechaHoraCorreo(f.limite)})` : "";
      const mensaje = f?.causa === "anterior_a_jpa" ? `Es anterior a la aprobación JPA de esta ronda${cuando}: ese OK no corresponde a esta versión.` : "La fecha no puede ser posterior a ahora.";
      return { status: 400, codigo: motivo, mensaje, detalle: { causa: f?.causa ?? "futura", limite: f?.limite ?? null } };
    }
    case "correo_no_configurado":
      return { status: 409, codigo: motivo, mensaje: MENSAJE_ERROR_COMPRA.correo_no_configurado };
    case "reenvio_muy_seguido":
      return { status: 429, codigo: motivo, mensaje: MENSAJE_ERROR_COMPRA.reenvio_muy_seguido };
    case "demasiados_fallos":
      return { status: 429, codigo: motivo, mensaje: MENSAJE_ERROR_COMPRA.demasiados_fallos };
    case "intento_invalido":
      // Solo lo provoca el propio servidor (la reserva no cuadra con el registro): para la pantalla es un error interno.
      return { status: 500, codigo: "error_interno", mensaje: "No se pudo completar la operación. Inténtalo de nuevo." };
    case "desconocido":
      return { status: 500, codigo: "error_interno", mensaje: "No se pudo completar la operación. Inténtalo de nuevo." };
  }
}

// ─── El resultado del envío para la pantalla (§12.4.1, §12.6) ───

/**
 * Por qué no salió, en la pantalla: los fallos del transporte, `preparacion` (no se pudo armar el correo) y los rechazos de la reserva del
 * envío automático (`muy_seguido`: ya salía otro correo de la compra; `demasiados_fallos`: el tope por hora; `reserva`: la base no reservó).
 */
export type CodigoFalloSa = CodigoFalloRegistro | "muy_seguido" | "demasiados_fallos" | "reserva";

const RAZON_FALLO: Record<CodigoFalloSa, string> = {
  tiempo_agotado: "el servicio de correo no respondió a tiempo",
  rechazado: "el servicio de correo lo rechazó",
  red: "no se pudo conectar con el servicio de correo",
  configuracion: "el servicio de correo no está bien configurado",
  preparacion: "no se pudo preparar el correo",
  muy_seguido: "ya se estaba enviando otro correo a SA de esta compra",
  demasiados_fallos: "el servicio de correo falló varias veces con esta compra en la última hora",
  reserva: "no se pudo reservar el envío",
};

/** `envio_correo_sa` de la respuesta: el resultado, Para y CC con NOMBRES y una frase para la pantalla. Nunca correos ni la clave. */
export function envioCorreoSaApi(
  r: { resultado: "enviado" } | { resultado: "fallido"; codigo: CodigoFalloSa } | { resultado: "no_configurado" } | { resultado: "sin_sa_externo" },
  para: readonly string[],
  cc: readonly string[],
): EnvioCorreoSaApi {
  const p = [...para];
  const c = [...cc];
  switch (r.resultado) {
    case "enviado":
      return { resultado: "enviado", para: p, cc: c, mensaje: `Se envió el correo a SA (${unirY(p)})${c.length > 0 ? ` con copia a ${unirY(c)}` : ""}.` };
    case "fallido":
      return { resultado: "fallido", para: p, cc: c, mensaje: RAZON_FALLO[r.codigo] };
    case "no_configurado":
      return { resultado: "no_configurado", para: p, cc: c, mensaje: "El envío automático está apagado: usa «Enviar a SA por correo…»." };
    case "sin_sa_externo":
      return { resultado: "sin_sa_externo", para: [], cc: [], mensaje: "No hay un aprobador SA externo: la compra espera la aprobación de SA en Vector2." };
  }
}

/** `sa_por_correo` del resumen (§12.4.3): compras en «Aprobación JPA» con SA externo, las que no tienen envío en la ronda y las que fallaron. */
export function resumenSaPorCorreo(compras: readonly { estado: EstadoCompra; etapa: EtapaCompra; etapa_desde: string; envios: readonly EnvioSaRegistrado[] }[], haySaExterno: boolean, gestor: boolean) {
  const salida = { esperando: 0, sin_enviar: 0, fallidos: 0 };
  if (!haySaExterno || !gestor) return salida;
  for (const c of compras) {
    const k = correoSaDeCompra(c, true, c.envios);
    if (!k) continue;
    salida.esperando += 1;
    if (k.envios === 0) salida.sin_enviar += 1;
    else if (k.resultado === "fallido") salida.fallidos += 1;
  }
  return salida;
}
