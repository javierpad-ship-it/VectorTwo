import { reglaIntercompany } from "@/lib/intercompany/reglas";
import { resumenCambios, sonIguales } from "./eventos";
import { estaEnAprobacion, etapaDeCompra } from "./etapas";
import type { EstadoImportacionCompras, RepartoVigenteParaImportar } from "./importar";
import { puedeEditarCompra } from "./permisos";
import { repartirLinea, type FilaRepartoGuardar, type NodoAlcance } from "./reparto";
import {
  errorDeMotivo,
  esMesValido,
  etiquetaMesCorta,
  fundirEntregas,
  interpretarResultadoFuncion,
  mesDe,
  motivoRechazoLinea,
  primerDiaDelMes,
  resolverUnidadDeMarca,
  type ErrorDeMotivo,
  type MarcaCompra,
  type MotivoRechazoLinea,
  type MotivoRpcCompra,
} from "./reglas";
import { MAX_ENTREGAS, MAX_RESUMEN_EVENTO, type ActorCapturaCompra, type DestinoCompra, type EstadoCompra, type Mes, type Moneda, type TallasCompra, type TipoLinea } from "./tipos";
import {
  ESTADO_HTTP_ERROR_COMPRA,
  MENSAJE_ERROR_COMPRA,
  mensajeOcRepetida,
  type AvisoCapturaApi,
  type AvisoEdicion,
  type CodigoAvisoCaptura,
  type CodigoErrorCompra,
  type ExcesoFilaApi,
  type RespuestaEdicionApi,
} from "./tipos-api";
import { esRestringidoEnCompras, type Rol } from "@/lib/auth/roles";

/**
 * Captura manual, edición y confirmación de compras (ficha 08g, entrega `0.13.1`). Lógica PURA: sin Supabase, sin reloj y sin importar
 * nada de `src/lib/flujo/` (el exceso llega calculado por parámetro). El servicio (`servicio.ts`) lee la base, llama a estas funciones y
 * escribe SOLO con las cinco funciones `rpc` de la `0049` (`crear_compra`, `editar_compra`, `guardar_linea`, `quitar_linea`,
 * `confirmar_compra`), que repiten bajo candado lo que aquí se valida antes (rol, `revision`, motivo, recepciones, embarques).
 *
 * Qué hay aquí, por regla de la ficha (§5):
 *  - R2/R3/R9/R14/R18: `prepararLinea` (regla 15 con `motivoRechazoLinea`, entregas fundidas, reparto vigente del lote, miembro → cabeza,
 *    entregas antes de la compra, avisos `entrega_pasada`, `directo_*`, `sin_reparto`);
 *  - R4/R5/R6/R15: `validarAcceso` y `validarMotivo`;
 *  - R8/R16: `validarEdicionLinea` y `validarQuitarLinea`;
 *  - R10: `debeRehacerReparto`;
 *  - R12/R14/R17: `cambiosDeCabecera`;
 *  - R9/R13 (confirmar): `repartosParaConfirmar` y `decidirExceso`;
 *  - el contrato con la base (`args*`, `interpretarResultadoCaptura`) y la traducción de motivos (`errorDeCaptura`).
 */

// ─── Catálogo con el que se valida (el mismo que lee el importador, sin las compras) ───

export type CatalogoCaptura = Omit<EstadoImportacionCompras, "compras" | "lineas_existentes" | "ocs_vivas">;

// ─── Lo que viaja a la base ───

/** Una línea de `p_compra.lineas` de `crear_compra` y el `p_linea` de `guardar_linea` (con `id` al editar). Meses como `aaaa-mm-01`. */
export type PayloadLineaCaptura = {
  id?: string;
  tipo: Exclude<TipoLinea, "barrer_mezcla">;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  tallas: TallasCompra;
  unidades: number;
  costo_unitario: number | null;
  destino: DestinoCompra;
  tienda_id: string | null;
  /** Solo las claves con ids (`{}` sin alcance o en una específica). */
  alcance: { generos?: string[]; mundos?: string[]; lineas?: string[] };
  nota: string | null;
  /** Solo al crear la línea (D-08g-6); al editar no viajan y la función no toca las columnas. */
  descripcion?: string | null;
  modelo?: string | null;
  /** Avisos que se guardan en `compra_lineas.avisos` (`miembro_resuelto`, `entrega_pasada`, `directo_*`). */
  avisos: CodigoAvisoCaptura[];
  entregas: { periodo: string; unidades: number }[];
  /** `null` (solo al editar) = conserva los repartos guardados (R10); un arreglo los reemplaza (vacío en una específica o en un lote sin reparto vigente). */
  repartos: FilaRepartoGuardar[] | null;
};

/** `p_compra` de `crear_compra`: el origen y el `perfil_id` los decide la base (proveedor intercompany → `intercompany_cd`; si no, `comprador`). */
export type PayloadCrearCompra = {
  proveedor_id: string;
  fecha_compra: string;
  moneda: Moneda;
  referencia: string | null;
  nota: string | null;
  numero_oc: string | null;
  lineas: PayloadLineaCaptura[];
};

/** `p_cambios` de `editar_compra`: solo las claves que cambian (una presente con `null` en referencia o nota la vacía). */
export type CambiosCabecera = Partial<{ proveedor_id: string; fecha_compra: string; moneda: Moneda; referencia: string | null; nota: string | null }>;

/** Los repartos nuevos de CADA línea activa `barrer_marca` al confirmar (la API los calcula con el reparto vigente de hoy). */
export type RepartosDeLineaConfirmar = { linea_id: string; repartos: FilaRepartoGuardar[] };

/** Elemento de `p_repartos` de `confirmar_compra`: plano, una fila por línea × entrega × marca × GML × equivalencia. */
export type FilaRepartoConfirmar = FilaRepartoGuardar & { linea_id: string };

/** Elemento de `p_excede_tope` (y de `compras.excede_tope_al_confirmar`). */
export type ExcedeTopeGuardado = { linea_id: string; fila: string; periodo: Mes; imi: number; exceso: number };

/**
 * Argumentos de las cinco funciones de la `0049` (por nombre, como `supabase.rpc`). `p_resumen` (texto del evento, ≤ 300; la función lo
 * recorta y, si llega nulo, escribe uno propio) es el último parámetro, con `default null`, de `editar_compra`, `guardar_linea`,
 * `quitar_linea` y `confirmar_compra`; `crear_compra` arma siempre el suyo.
 */
export const argsCrearCompra = (p: PayloadCrearCompra, actor: ActorCapturaCompra) => ({ p_compra: p, p_actor: actor });
export const argsEditarCompra = (compraId: string, revision: number, cambios: CambiosCabecera, motivo: string | null, actor: ActorCapturaCompra, resumen: string | null) => ({
  p_compra: compraId,
  p_revision: revision,
  p_cambios: cambios,
  p_motivo: motivo,
  p_actor: actor,
  p_resumen: resumen,
});
export const argsGuardarLinea = (compraId: string, revision: number, linea: PayloadLineaCaptura, motivo: string | null, actor: ActorCapturaCompra, resumen: string | null) => ({
  p_compra: compraId,
  p_revision: revision,
  p_linea: linea,
  p_motivo: motivo,
  p_actor: actor,
  p_resumen: resumen,
});
export const argsQuitarLinea = (compraId: string, lineaId: string, revision: number, motivo: string | null, actor: ActorCapturaCompra, resumen: string | null) => ({
  p_compra: compraId,
  p_linea: lineaId,
  p_revision: revision,
  p_motivo: motivo,
  p_actor: actor,
  p_resumen: resumen,
});
export const argsConfirmarCompra = (
  compraId: string,
  revision: number,
  repartos: readonly RepartosDeLineaConfirmar[],
  justificacion: string | null,
  excede: ExcedeTopeGuardado[],
  actor: ActorCapturaCompra,
  resumen: string | null,
) => ({
  p_compra: compraId,
  p_revision: revision,
  p_repartos: repartos.flatMap((l): FilaRepartoConfirmar[] => l.repartos.map((r) => ({ linea_id: l.linea_id, ...r }))),
  p_justificacion: justificacion,
  p_excede_tope: excede,
  p_actor: actor,
  p_resumen: resumen,
});

export type ArgsCrearCompra = ReturnType<typeof argsCrearCompra>;
export type ArgsEditarCompra = ReturnType<typeof argsEditarCompra>;
export type ArgsGuardarLinea = ReturnType<typeof argsGuardarLinea>;
export type ArgsQuitarLinea = ReturnType<typeof argsQuitarLinea>;
export type ArgsConfirmarCompra = ReturnType<typeof argsConfirmarCompra>;

/** El actor de la captura: el comprador va `restringido` (solo sus borradores; la base lo comprueba bajo candado y no le deja confirmar). */
export const actorCaptura = (u: { id: string; nombre: string; rol: Rol }): ActorCapturaCompra =>
  esRestringidoEnCompras(u.rol) ? { perfil_id: u.id, nombre: u.nombre, restringido: true } : { perfil_id: u.id, nombre: u.nombre };

// ─── Motivos y su traducción ───

/** Motivos que devuelven las funciones de la `0049` o que el servicio decide antes de llamarlas. */
export const MOTIVOS_CAPTURA = [
  "no_encontrada",
  "no_editable",
  "compra_cambio",
  "solo_borrador_propio",
  "sin_permiso",
  "no_pertenece",
  "linea_inactiva",
  "motivo_requerido",
  "proveedor_inexistente",
  "proveedor_inactivo",
  "oc_repetida",
  "sin_lineas",
  "entregas_no_cuadran",
  "max_entregas",
  "entrega_antes_de_compra",
  "fecha_posterior_a_recepcion",
  "sin_cambios",
  "unidades_menores_que_recibidas",
  "saldo_cerrado",
  "entrega_asignada",
  // 08e (0050): una entrega con unidades cerradas sin mover stock no se quita ni baja de lo cerrado.
  "entrega_con_cierre",
  "linea_con_recepciones",
  "ultima_linea",
  "ya_confirmada",
  "sin_reparto",
  "exceso_sin_justificar",
  // 08h (0054): el contenido no se edita en propuesta ni en las aprobaciones (R-5); emitir la OC exige «Aprobación SA» y el número de OC.
  "en_aprobacion",
  "sin_aprobacion",
  "oc_requerida",
  // Defensa en profundidad de la `0049` (zod y la regla 15 ya los frenan antes; si llegan, son `400`/`409` con texto propio).
  "max_lineas",
  "oc_invalida",
  "tipo_no_disponible",
  "linea_invalida",
] as const;
export type MotivoCaptura = (typeof MOTIVOS_CAPTURA)[number];

/** Textos que la captura dice distinto que el resto de compras (el código sigue siendo el mismo). */
const MENSAJE_PROPIO: Partial<Record<MotivoCaptura, string>> = {
  sin_cambios: "No cambiaste nada: no hay nada que guardar.",
};

/** Los motivos de defensa en profundidad de la base, que no son códigos de `CodigoErrorCompra`. */
const ERRORES_DEFENSA: Partial<Record<MotivoCaptura, ErrorDeMotivo>> = {
  max_lineas: { status: 400, codigo: "max_lineas", mensaje: "Una compra admite hasta 50 líneas." },
  tipo_no_disponible: { status: 409, codigo: "tipo_no_disponible", mensaje: "Los lotes de varias marcas se activan con M9a." },
  linea_invalida: { status: 409, codigo: "linea_invalida", mensaje: "Una línea específica necesita su línea de producto y una marca o agrupación; un lote, solo la marca." },
};

/**
 * `motivo` → `{ status, codigo, mensaje }` de la API. Los códigos de la captura están en `ESTADO_HTTP_ERROR_COMPRA` / `MENSAJE_ERROR_COMPRA`
 * (`tipos-api.ts`); los demás (`no_encontrada`, `no_pertenece`, …) salen de `errorDeMotivo` como en el resto de compras.
 */
export function errorDeCaptura(motivo: MotivoCaptura | "desconocido"): ErrorDeMotivo {
  if (motivo === "desconocido") return errorDeMotivo("desconocido");
  if (motivo === "no_encontrada" || motivo === "no_pertenece") return errorDeMotivo(motivo);
  const defensa = ERRORES_DEFENSA[motivo];
  if (defensa) return defensa;
  if (motivo in ESTADO_HTTP_ERROR_COMPRA) {
    const codigo = motivo as CodigoErrorCompra;
    return { status: ESTADO_HTTP_ERROR_COMPRA[codigo], codigo, mensaje: MENSAJE_PROPIO[motivo] ?? MENSAJE_ERROR_COMPRA[codigo] };
  }
  return errorDeMotivo(motivo as MotivoRpcCompra);
}

/** Texto de los rechazos de regla 15 que `motivoRechazoLinea` devuelve sin detalle. */
const MENSAJE_RECHAZO_LINEA: Partial<Record<MotivoRechazoLinea, string>> = {
  gml_inexistente: "Esa línea de producto no existe.",
  gml_inactivo: "Esa línea de producto está desactivada.",
  marca_desconocida: "Esa marca no existe.",
  marca_inactiva: "Esa marca está desactivada.",
  agrupacion_desconocida: "Esa agrupación de marcas no existe o está desactivada.",
  equivalencia_desconocida: "Esa equivalencia no existe o está desactivada.",
  alcance_invalido: "Algún género, mundo o línea del alcance no existe o está desactivado.",
  alcance_vacio: "El alcance elegido deja sin ningún GML al reparto de la marca.",
};

export type RechazoLineaCaptura = { motivo: MotivoRechazoLinea | "entrega_antes_de_compra" | "max_entregas" | "sin_reparto"; mensaje: string };

/** El error de la API de un rechazo de línea: `409` con el motivo como código y el texto en castellano (`detalle.linea` lo agrega el servicio). */
export function errorDeRechazoLinea(r: RechazoLineaCaptura): ErrorDeMotivo {
  return { status: 409, codigo: r.motivo, mensaje: r.mensaje };
}

// ─── Resultado de las funciones de la `0049` ───

export type ResultadoCaptura =
  | {
      ok: true;
      compra_id: string;
      revision: number;
      estado: EstadoCompra | null;
      /** El estado antes de escribir (las cuatro de edición); con él se arma `vuelve_a_confirmada`. */
      estado_anterior: EstadoCompra | null;
      numero: string | null;
      linea_id: string | null;
      /** `crear_compra`: los ids de las líneas creadas, en el orden del cuerpo. */
      lineas: string[];
    }
  | { ok: false; motivo: MotivoCaptura | "desconocido"; detalle: Record<string, unknown> | null; compra: string | null };

const esRegistro = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Lee el `jsonb` de una función de la captura sin confiar en su forma: `{ ok: true, compra_id, numero, revision, estado, estado_anterior?,
 * linea_id?, lineas? }` o
 * `{ ok: false, motivo, detalle?, compra? }`. Un motivo que no se conoce es `desconocido` (500). `compra` (número de la otra compra en
 * `oc_repetida`) se acepta suelto o dentro de `detalle`.
 */
export function interpretarResultadoCaptura(data: unknown): ResultadoCaptura {
  if (!esRegistro(data)) return { ok: false, motivo: "desconocido", detalle: null, compra: null };
  if (data.ok === true) {
    const i = interpretarResultadoFuncion(data);
    if (!i.ok) return { ok: false, motivo: "desconocido", detalle: null, compra: null };
    return {
      ok: true,
      compra_id: i.compra_id,
      revision: i.revision,
      estado: i.estado,
      estado_anterior: typeof i.datos.estado_anterior === "string" ? (i.datos.estado_anterior as EstadoCompra) : null,
      numero: typeof i.datos.numero === "string" ? i.datos.numero : null,
      linea_id: typeof i.datos.linea_id === "string" ? i.datos.linea_id : null,
      lineas: Array.isArray(i.datos.lineas) ? i.datos.lineas.filter((x): x is string => typeof x === "string") : [],
    };
  }
  const motivo = typeof data.motivo === "string" && (MOTIVOS_CAPTURA as readonly string[]).includes(data.motivo) ? (data.motivo as MotivoCaptura) : "desconocido";
  const detalle = esRegistro(data.detalle) ? data.detalle : null;
  const compra = typeof data.compra === "string" ? data.compra : typeof detalle?.compra === "string" ? detalle.compra : null;
  return { ok: false, motivo, detalle, compra };
}

/**
 * El mensaje de un rechazo de la base con sus datos: el número de la otra compra en `oc_repetida`, el embarque en `entrega_asignada`, el mes
 * y lo cerrado en `entrega_con_cierre` (08e).
 */
export function mensajeDeRechazo(r: Extract<ResultadoCaptura, { ok: false }>, numeroOc: string | null): string {
  const base = errorDeCaptura(r.motivo).mensaje;
  if (r.motivo === "oc_repetida" && r.compra && numeroOc) return mensajeOcRepetida(numeroOc, r.compra);
  if (r.motivo === "entrega_asignada" && r.detalle) {
    const periodo = typeof r.detalle.periodo === "string" && esMesValido(mesDe(r.detalle.periodo)) ? etiquetaMesCorta(mesDe(r.detalle.periodo)) : null;
    const asignadas = typeof r.detalle.asignadas === "number" ? r.detalle.asignadas : null;
    const embarque = typeof r.detalle.embarque === "string" ? r.detalle.embarque : null;
    if (periodo && asignadas !== null) {
      return `La entrega de ${periodo} tiene ${asignadas} u en ${embarque ? `el embarque ${embarque}` : "un embarque"}: no puede cambiar de mes ni bajar de eso. Para moverla, usa el embarque.`;
    }
  }
  if (r.motivo === "entrega_con_cierre" && r.detalle) {
    const periodo = typeof r.detalle.periodo === "string" && esMesValido(mesDe(r.detalle.periodo)) ? etiquetaMesCorta(mesDe(r.detalle.periodo)) : null;
    const cerradas = typeof r.detalle.cerradas === "number" ? r.detalle.cerradas : null;
    if (periodo && cerradas !== null) return `La entrega de ${periodo} tiene ${cerradas} u cerradas sin mover stock: no puede cambiar de mes ni bajar de eso. Deshaz el cierre antes (Viajes y embarques › Por cerrar).`;
  }
  return base;
}

// ─── R15, R5, R4: quién y cuándo ───

/** Lo mínimo de la compra para decidir el acceso. `etapa` (08h): sin ella se deriva de `estado` (`etapaDeCompra`). */
export type CompraParaAcceso = { estado: EstadoCompra; revision: number; perfil_id: string | null; etapa?: string | null };

/** Texto de `409 compra_cambio` cuando el comprador edita SU compra y ya no es borrador (la confirmaron mientras la tenía abierta). */
export const MENSAJE_YA_NO_ES_BORRADOR = "La compra cambió (ya fue confirmada): recarga para ver la versión actual.";

/** Un rechazo de acceso: el motivo y, si la pantalla debe decirlo distinto, el texto. */
export type RechazoAcceso = { motivo: MotivoCaptura; mensaje?: string };

/**
 * Orden: `cancelada` → `no_editable` (409; nadie la edita, R5). El comprador fuera de sus borradores: si la compra es SUYA y ya no es
 * borrador (se la confirmaron mientras la tenía abierta), `409 compra_cambio` con `MENSAJE_YA_NO_ES_BORRADOR`, porque es su compra y solo
 * cambió de estado; si es AJENA, `403 solo_borrador_propio` (R15). Después, la `revision` distinta → `compra_cambio` (409, R4). `null` si
 * puede seguir.
 */
export function validarAcceso(compra: CompraParaAcceso, usuario: { rol: Rol; id: string }, revision: number): RechazoAcceso | null {
  if (compra.estado === "cancelada") return { motivo: "no_editable" };
  if (!puedeEditarCompra(usuario.rol, compra, usuario.id)) {
    return esSuya(compra, usuario) ? { motivo: "compra_cambio", mensaje: MENSAJE_YA_NO_ES_BORRADOR } : { motivo: "solo_borrador_propio" };
  }
  if (compra.revision !== revision) return { motivo: "compra_cambio" };
  // 08h (R-5): en propuesta y en las aprobaciones lo que se aprueba es lo que se ve; para cambiar algo, se devuelve a negociación.
  if (estaEnAprobacion(etapaDeCompra(compra))) return { motivo: "en_aprobacion" };
  return null;
}

/** `true` si la compra es del usuario (la creó él: `compras.perfil_id`). */
export const esSuya = (compra: { perfil_id: string | null }, usuario: { id: string }): boolean => compra.perfil_id !== null && compra.perfil_id === usuario.id;

/** El error de la API de un rechazo de acceso (el texto propio, si lo trae, pisa el de siempre; el código no cambia). */
export function errorDeAcceso(r: RechazoAcceso): ErrorDeMotivo {
  const e = errorDeCaptura(r.motivo);
  return r.mensaje ? { ...e, mensaje: r.mensaje } : e;
}

/** R6: en una compra que no es borrador, toda edición exige motivo. */
export const validarMotivo = (estado: EstadoCompra, motivo: string | null | undefined): MotivoCaptura | null =>
  estado !== "borrador" && (motivo ?? "").trim() === "" ? "motivo_requerido" : null;

// ─── R2, R3, R9, R14, R18: una línea lista para guardar ───

/** La línea que llega validada por zod (`lineaCapturaSchema`). */
export type LineaEntrada = {
  tipo: "especifica" | "barrer_marca";
  genero_mundo_linea_id?: string | null;
  equivalencia_id?: string | null;
  marca_id?: string | null;
  agrupacion_marca_id?: string | null;
  alcance?: { generos?: string[]; mundos?: string[]; lineas?: string[] } | null;
  tallas: TallasCompra;
  unidades: number;
  costo_unitario?: number | null;
  entregas: readonly { periodo: string; unidades: number }[];
  destino: DestinoCompra;
  tienda_id?: string | null;
  nota: string | null;
  descripcion?: string | null;
  modelo?: string | null;
};

export type OpcionesLinea = {
  fecha_compra: string;
  /** Último mes publicado (`entrega_pasada`); `null` si no hay. */
  k_prima: Mes | null;
  /** `true` si la compra no es borrador: un lote sin reparto vigente no se guarda (`409 sin_reparto`, R9 e invariante D-08g-3). */
  reparto_obligatorio: boolean;
  /** `false` al editar: `descripcion` y `modelo` no viajan (siguen por `editar_ficha_linea`, D-08g-6). */
  con_ficha: boolean;
  /**
   * Al editar un lote SIN rehacer su reparto (R10: solo cambian costo, tallas, destino, tienda o nota): los GML de sus repartos guardados.
   * Con ellos se recalculan los avisos `directo_*` (si no, un lote con `directo_con_regla` pasaría a `directo_sin_regla` por no tener repartos nuevos).
   */
  gmls_guardados?: readonly string[];
  /**
   * Solo al EDITAR: lo que la línea ya tenía guardado. Su GML, equivalencia, marca, agrupación, tienda y los ids de su alcance se aceptan
   * aunque hoy estén desactivados (para cambiar solo el costo de una línea vieja); si el usuario los cambia, lo nuevo sí debe estar activo.
   */
  guardado?: GuardadoDeLinea;
};

/** Lo guardado de una línea que se respeta al editarla aunque esté desactivado (ver `OpcionesLinea.guardado`). */
export type GuardadoDeLinea = Pick<LineaActual, "genero_mundo_linea_id" | "equivalencia_id" | "marca_id" | "agrupacion_marca_id" | "tienda_id" | "alcance">;

/**
 * El catálogo con que se valida una línea editada: lo que la línea ya tenía guardado cuenta como activo (solo esos ids; lo demás, como
 * esté). Sin `guardado` (alta de línea o compra nueva), el catálogo tal cual.
 */
export function catalogoParaValidar(cat: CatalogoCaptura, guardado: GuardadoDeLinea | undefined): CatalogoCaptura {
  if (!guardado) return cat;
  const vigentes = <T extends { id: string; activo: boolean }>(lista: readonly T[], ids: readonly (string | null)[]): T[] => {
    const conservar = new Set(ids.filter((x): x is string => x !== null));
    return lista.map((x) => (!x.activo && conservar.has(x.id) ? { ...x, activo: true } : x));
  };
  return {
    ...cat,
    nodos: vigentes(cat.nodos, [guardado.genero_mundo_linea_id]),
    equivalencias: vigentes(cat.equivalencias, [guardado.equivalencia_id]),
    marcas: vigentes(cat.marcas, [guardado.marca_id]),
    agrupaciones: vigentes(cat.agrupaciones, [guardado.agrupacion_marca_id]),
    tiendas: vigentes(cat.tiendas, [guardado.tienda_id]),
    generos: vigentes(cat.generos, guardado.alcance.generos),
    mundos: vigentes(cat.mundos, guardado.alcance.mundos),
    lineas: vigentes(cat.lineas, guardado.alcance.lineas),
  };
}

export type LineaPreparada = {
  ok: true;
  payload: PayloadLineaCaptura;
  avisos: { aviso: CodigoAvisoCaptura; detalle?: string }[];
  /** El reparto con que se repartió (lote con reparto vigente); `null` en una específica o sin reparto. */
  reparto: { reparto_id: string; version: number } | null;
  entregas: { periodo: Mes; unidades: number }[];
};

const nombreDeMarca = (cat: CatalogoCaptura, id: string | null) => (id ? (cat.marcas.find((m) => m.id === id)?.nombre ?? null) : null);

/** `true` si todos los ids del alcance existen y están activos en su catálogo. */
function alcanceValido(alcance: LineaEntrada["alcance"], cat: CatalogoCaptura): boolean {
  if (!alcance) return true;
  const activos = (lista: readonly { id: string; activo: boolean }[], ids: readonly string[] | undefined) => (ids ?? []).every((id) => lista.some((x) => x.id === id && x.activo));
  return activos(cat.generos, alcance.generos) && activos(cat.mundos, alcance.mundos) && activos(cat.lineas, alcance.lineas);
}

const alcanceDePayload = (a: LineaEntrada["alcance"]): PayloadLineaCaptura["alcance"] => {
  const salida: PayloadLineaCaptura["alcance"] = {};
  if (a?.generos && a.generos.length > 0) salida.generos = [...new Set(a.generos)];
  if (a?.mundos && a.mundos.length > 0) salida.mundos = [...new Set(a.mundos)];
  if (a?.lineas && a.lineas.length > 0) salida.lineas = [...new Set(a.lineas)];
  return salida;
};

/** Los nodos como `NodoAlcance` (el reparto de un lote filtra por el alcance con ellos). */
export const nodosDeAlcance = (cat: CatalogoCaptura): Map<string, NodoAlcance> =>
  new Map(cat.nodos.map((n) => [n.id, { genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id }]));

/**
 * Valida una línea de la captura y arma lo que viaja a la base (R2, R3, R9, R14, R18). Mismas reglas que el importador:
 *  - las entregas se funden por mes (R3) y no pasan de 24 (`max_entregas`);
 *  - regla 15 con `motivoRechazoLinea` (marca e inactivos, modalidad al barrer, equivalencia del nodo GMLE, tienda activa);
 *  - ninguna entrega antes del mes de la compra (`entrega_antes_de_compra`, R14); una en mes cerrado (`≤ k'`) solo avisa `entrega_pasada`;
 *  - una marca miembro de conjunto se guarda como su cabeza (`miembro_resuelto`, R18);
 *  - un lote se reparte por entrega con el reparto VIGENTE de su marca (R9); sin él, en un borrador se guarda con `sin_reparto` y
 *    repartos vacíos, y en una compra que cuenta, `409 sin_reparto`.
 * `rehacerReparto = false` (solo al editar, R10) conserva los repartos guardados: `repartos = null`.
 */
export function prepararLinea(
  linea: LineaEntrada,
  cat: CatalogoCaptura,
  op: OpcionesLinea,
  rehacerReparto = true,
): LineaPreparada | { ok: false; rechazo: RechazoLineaCaptura } {
  const falla = (motivo: RechazoLineaCaptura["motivo"], mensaje?: string) => ({
    ok: false as const,
    rechazo: { motivo, mensaje: mensaje ?? MENSAJE_RECHAZO_LINEA[motivo as MotivoRechazoLinea] ?? errorDeCaptura(motivo as MotivoCaptura).mensaje },
  });
  const entregas = fundirEntregas(linea.entregas);
  if (entregas.length > MAX_ENTREGAS) return falla("max_entregas");
  const marcaId = linea.marca_id ?? null;
  const gml = linea.tipo === "especifica" ? (linea.genero_mundo_linea_id ?? null) : null;
  const equivalencia = linea.tipo === "especifica" ? (linea.equivalencia_id ?? null) : null;
  const agrupacion = linea.tipo === "especifica" ? (linea.agrupacion_marca_id ?? null) : null;
  const tienda = linea.tienda_id ?? null;

  // Al editar, lo que la línea ya tenía (aunque hoy esté desactivado) se acepta; lo que cambia se valida contra el catálogo vigente.
  const catValidar = catalogoParaValidar(cat, op.guardado);
  const rechazo = motivoRechazoLinea(
    { tipo: linea.tipo, genero_mundo_linea_id: gml, equivalencia_id: equivalencia, marca_id: marcaId, agrupacion_marca_id: agrupacion, unidades: linea.unidades, destino: linea.destino, tienda_id: tienda, entregas },
    catValidar,
  );
  if (rechazo) return falla(rechazo.motivo, rechazo.motivo === "marca_inactiva" ? `${rechazo.detalle ?? "Esa marca"} está desactivada.` : rechazo.detalle);
  if (linea.tipo === "barrer_marca" && !alcanceValido(linea.alcance, catValidar)) return falla("alcance_invalido");

  const mesCompra = mesDe(op.fecha_compra);
  const antes = entregas.find((e) => e.periodo < mesCompra);
  if (antes) {
    return falla("entrega_antes_de_compra", `La entrega de ${etiquetaMesCorta(antes.periodo)} es anterior a la fecha de la compra (${etiquetaMesCorta(mesCompra)}).`);
  }

  // R18: un miembro de conjunto cuenta como su cabeza (específica o lote).
  let unidad: MarcaCompra | null = null;
  const avisos: LineaPreparada["avisos"] = [];
  if (marcaId !== null) {
    const marca = cat.marcas.find((m) => m.id === marcaId);
    if (marca) {
      const r = resolverUnidadDeMarca(marca, cat.marcas);
      unidad = r.unidad;
      if (r.miembro_resuelto) avisos.push({ aviso: "miembro_resuelto", detalle: `${marca.nombre} cuenta como ${r.unidad.nombre}.` });
    }
  }
  const marcaGuardada = unidad?.id ?? marcaId;

  // R9: el reparto vigente del lote, entrega a entrega.
  let repartos: FilaRepartoGuardar[] | null = linea.tipo === "especifica" ? [] : null;
  let reparto: LineaPreparada["reparto"] = null;
  if (linea.tipo === "barrer_marca" && rehacerReparto && marcaGuardada !== null) {
    const vigente: RepartoVigenteParaImportar | null = cat.repartos.find((r) => r.marca_id === marcaGuardada) ?? null;
    const r = repartirLinea({ marca_id: marcaGuardada, alcance: linea.alcance ?? null }, entregas, vigente, nodosDeAlcance(cat));
    if (r.ok) {
      repartos = r.por_entrega.flatMap((p) => p.filas.map((f) => ({ ...f, entrega_periodo: primerDiaDelMes(f.entrega_periodo) })));
      reparto = { reparto_id: r.reparto_id, version: r.version };
    } else if (r.motivo === "alcance_vacio") {
      return falla("alcance_vacio", r.detalle);
    } else if (op.reparto_obligatorio) {
      return falla("sin_reparto", `${unidad?.nombre ?? "La marca"} no tiene reparto aprobado en Marcas al barrer: apruébalo o cambia la línea a específica.`);
    } else {
      repartos = [];
      avisos.push({ aviso: "sin_reparto", detalle: `${unidad?.nombre ?? "La marca"} no tiene reparto aprobado: el borrador se guarda, pero no se podrá confirmar hasta aprobarlo en Marcas al barrer.` });
    }
  }

  // R14: una entrega en un mes ya cerrado se acepta con aviso.
  const kPrima = op.k_prima;
  const pasadas = kPrima ? entregas.filter((e) => e.periodo <= kPrima) : [];
  if (pasadas.length > 0) {
    avisos.push({ aviso: "entrega_pasada", detalle: `${pasadas.map((e) => etiquetaMesCorta(e.periodo)).join(", ")}: esta entrega es de un mes ya cargado: al confirmar quedará en Por cerrar.` });
  }
  if (linea.destino === "intercompany_directo" && marcaGuardada !== null) {
    // Un lote que conserva sus repartos (`repartos = null`, R10) mira los GML de los guardados.
    const gmlsLote = repartos === null ? (op.gmls_guardados ?? []) : repartos.map((r) => r.genero_mundo_linea_id);
    const gmls = linea.tipo === "barrer_marca" ? [...new Set(gmlsLote)] : gml ? [gml] : [];
    const conRegla = gmls.some((g) => reglaIntercompany(cat.reglas, marcaGuardada, g, linea.tipo === "barrer_marca" ? null : equivalencia, entregas[0].periodo) !== null);
    avisos.push({ aviso: conRegla ? "directo_con_regla" : "directo_sin_regla" });
  }

  const payload: PayloadLineaCaptura = {
    tipo: linea.tipo,
    genero_mundo_linea_id: gml,
    equivalencia_id: equivalencia,
    marca_id: marcaGuardada,
    agrupacion_marca_id: agrupacion,
    tallas: linea.tallas,
    unidades: linea.unidades,
    costo_unitario: linea.costo_unitario ?? null,
    destino: linea.destino,
    tienda_id: tienda,
    alcance: linea.tipo === "barrer_marca" ? alcanceDePayload(linea.alcance) : {},
    nota: linea.nota,
    ...(op.con_ficha ? { descripcion: linea.descripcion ?? null, modelo: linea.modelo ?? null } : {}),
    avisos: avisos.map((a) => a.aviso).filter((a) => a !== "sin_reparto"),
    entregas: entregas.map((e) => ({ periodo: primerDiaDelMes(e.periodo), unidades: e.unidades })),
    repartos,
  };
  return { ok: true, payload, avisos, reparto, entregas };
}

/** Los avisos de una línea en la forma de la API (`linea` = índice en el cuerpo). */
export const avisosApi = (avisos: LineaPreparada["avisos"], linea: number | null): AvisoCapturaApi[] =>
  avisos.map((a) => (a.detalle === undefined ? { aviso: a.aviso, linea } : { aviso: a.aviso, linea, detalle: a.detalle }));

// ─── Una línea guardada (lo que el servicio lee de la base, ya plano) ───

export type LineaActual = {
  id: string;
  activo: boolean;
  tipo: TipoLinea;
  genero_mundo_linea_id: string | null;
  equivalencia_id: string | null;
  marca_id: string | null;
  agrupacion_marca_id: string | null;
  tallas: TallasCompra;
  unidades: number;
  unidades_recibidas: number;
  costo_unitario: number | null;
  destino: DestinoCompra;
  tienda_id: string | null;
  alcance: { generos: string[]; mundos: string[]; lineas: string[] };
  nota: string | null;
  clave_importacion: string | null;
  entregas: { periodo: Mes; unidades: number }[];
  recepciones: { recibida_periodo: Mes; unidades: number }[];
  /** Versión del reparto guardado (la del primer reparto); `null` sin repartos. */
  reparto_version: number | null;
};

const ordenar = (xs: readonly string[] | undefined) => [...new Set(xs ?? [])].sort();

/**
 * R10: cuándo se rehace el reparto de un lote al editarlo. Cambian tipo, marca, alcance, unidades o entregas → sí; solo costo, tallas,
 * destino, tienda o nota → no (se conservan los repartos guardados). Un lote que no tenía repartos (borrador sin reparto) siempre se
 * intenta repartir. Una específica nunca lleva repartos.
 */
export function debeRehacerReparto(actual: LineaActual, nueva: PayloadLineaCaptura): boolean {
  if (nueva.tipo !== "barrer_marca") return false;
  if (actual.tipo !== nueva.tipo || actual.marca_id !== nueva.marca_id || actual.unidades !== nueva.unidades) return true;
  if (actual.reparto_version === null) return true;
  const a = actual.alcance;
  const n = nueva.alcance;
  if (!sonIguales([ordenar(a.generos), ordenar(a.mundos), ordenar(a.lineas)], [ordenar(n.generos), ordenar(n.mundos), ordenar(n.lineas)])) return true;
  return !sonIguales(fundirEntregas(actual.entregas), fundirEntregas(nueva.entregas.map((e) => ({ periodo: mesDe(e.periodo), unidades: e.unidades }))));
}

/** R8: lo recibido manda. En saldo cerrado no cambian unidades ni entregas. */
export function validarEdicionLinea(actual: LineaActual, nueva: PayloadLineaCaptura, saldoCerrado: boolean): MotivoCaptura | null {
  if (!actual.activo) return "linea_inactiva";
  if (nueva.unidades < actual.unidades_recibidas) return "unidades_menores_que_recibidas";
  if (saldoCerrado) {
    const mismasEntregas = sonIguales(fundirEntregas(actual.entregas), fundirEntregas(nueva.entregas.map((e) => ({ periodo: mesDe(e.periodo), unidades: e.unidades }))));
    if (nueva.unidades !== actual.unidades || !mismasEntregas) return "saldo_cerrado";
  }
  return null;
}

/** R8, R16: una línea con recepciones no se quita; en una compra que no es borrador no se quita la única línea activa. */
export function validarQuitarLinea(actual: LineaActual, compra: { estado: EstadoCompra; lineas_activas: number }): MotivoCaptura | null {
  if (!actual.activo) return "linea_inactiva";
  if (actual.unidades_recibidas > 0 || actual.recepciones.length > 0) return "linea_con_recepciones";
  if (compra.estado !== "borrador" && compra.lineas_activas <= 1) return "ultima_linea";
  return null;
}

/**
 * Aviso `recepciones_reclasificadas` (08 §0.4): si la línea cambia de fila (GML, equivalencia, marca o agrupación, o pasa a lote) y tiene
 * recepciones de meses ya publicados (`≤ k'`), esas recepciones cambian de fila solo en la conciliación de esos meses.
 */
export function recepcionesReclasificadas(actual: LineaActual, nueva: PayloadLineaCaptura, kPrima: Mes | null): { periodo: Mes; unidades: number }[] {
  if (!kPrima || actual.recepciones.length === 0) return [];
  const cambiaFila =
    actual.tipo !== nueva.tipo ||
    actual.genero_mundo_linea_id !== nueva.genero_mundo_linea_id ||
    actual.equivalencia_id !== nueva.equivalencia_id ||
    actual.marca_id !== nueva.marca_id ||
    actual.agrupacion_marca_id !== nueva.agrupacion_marca_id;
  if (!cambiaFila) return [];
  const por = new Map<Mes, number>();
  for (const r of actual.recepciones) if (r.recibida_periodo <= kPrima) por.set(r.recibida_periodo, (por.get(r.recibida_periodo) ?? 0) + r.unidades);
  return [...por.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([periodo, unidades]) => ({ periodo, unidades }));
}

// ─── Resúmenes del historial ───

const ETIQUETAS_LINEA: Record<string, string> = {
  tipo: "tipo",
  ruta: "línea",
  marca: "marca",
  agrupacion: "agrupación",
  alcance: "alcance",
  tallas: "tallas",
  unidades: "unidades",
  costo: "costo",
  entregas: "entregas",
  destino: "destino",
  tienda: "tienda",
  nota: "nota",
};

/** Lo legible de una línea para `resumenCambios` (nombres, no ids). */
export function legibleLinea(
  l: Pick<PayloadLineaCaptura, "genero_mundo_linea_id" | "equivalencia_id" | "marca_id" | "agrupacion_marca_id" | "tallas" | "unidades" | "costo_unitario" | "destino" | "tienda_id" | "nota"> & {
    tipo: TipoLinea;
    alcance: { generos?: string[]; mundos?: string[]; lineas?: string[] };
    entregas: readonly { periodo: string; unidades: number }[];
  },
  cat: CatalogoCaptura,
): Record<string, unknown> {
  const nodo = l.genero_mundo_linea_id ? cat.nodos.find((n) => n.id === l.genero_mundo_linea_id) : undefined;
  const nombre = (lista: readonly { id: string; nombre: string }[], id: string | undefined) => (id ? (lista.find((x) => x.id === id)?.nombre ?? id) : "—");
  const eq = l.equivalencia_id ? cat.equivalencias.find((e) => e.id === l.equivalencia_id)?.nombre : undefined;
  const ruta = nodo ? `${nombre(cat.generos, nodo.genero_id)} · ${nombre(cat.mundos, nodo.mundo_id)} · ${nombre(cat.lineas, nodo.linea_id)}${eq ? ` › ${eq}` : ""}` : null;
  return {
    tipo: l.tipo === "especifica" ? "específica" : "lote al barrer",
    ruta,
    marca: nombreDeMarca(cat, l.marca_id),
    agrupacion: l.agrupacion_marca_id ? (cat.agrupaciones.find((a) => a.id === l.agrupacion_marca_id)?.nombre ?? l.agrupacion_marca_id) : null,
    alcance: [...(l.alcance.generos ?? []).map((id) => nombre(cat.generos, id)), ...(l.alcance.mundos ?? []).map((id) => nombre(cat.mundos, id)), ...(l.alcance.lineas ?? []).map((id) => nombre(cat.lineas, id))],
    tallas: l.tallas,
    unidades: l.unidades,
    costo: l.costo_unitario,
    entregas: fundirEntregas(l.entregas).map((e) => `${etiquetaMesCorta(e.periodo)} ${e.unidades}`).join(" · "),
    destino: l.destino,
    tienda: l.tienda_id ? (cat.tiendas.find((t) => t.id === l.tienda_id)?.codigo ?? l.tienda_id) : null,
    nota: l.nota,
  };
}

/** «unidades 500 → 400; entregas nov-2026 500 → nov-2026 400» (o el texto de alta / baja). */
export function resumenLinea(antes: LineaActual | null, despues: PayloadLineaCaptura | null, cat: CatalogoCaptura): string {
  if (antes === null && despues !== null) {
    const d = legibleLinea(despues, cat);
    return recortarResumen(`Agregó ${d.tipo} · ${d.ruta ?? d.marca ?? "—"}${d.ruta && d.marca ? ` · ${d.marca}` : ""}${d.agrupacion ? ` · ${d.agrupacion}` : ""} · ${despues.unidades} u (${d.entregas})`);
  }
  if (antes !== null && despues === null) {
    const a = legibleLinea(antes, cat);
    return recortarResumen(`Quitó ${a.tipo} · ${a.ruta ?? a.marca ?? "—"} · ${antes.unidades} u`);
  }
  if (antes === null || despues === null) return "Sin cambios";
  return resumenCambios(legibleLinea(antes, cat), legibleLinea(despues, cat), ETIQUETAS_LINEA);
}

const recortarResumen = (t: string) => (t.length <= MAX_RESUMEN_EVENTO ? t : `${t.slice(0, MAX_RESUMEN_EVENTO - 1).trimEnd()}…`);

// ─── R12, R14, R17: la cabecera ───

export type CompraParaCabecera = {
  proveedor_id: string;
  fecha_compra: string;
  moneda: Moneda;
  referencia: string | null;
  nota: string | null;
  /** Recepciones de las líneas activas (`aaaa-mm`). */
  recepciones: readonly Mes[];
  /** Entregas de las líneas activas (`aaaa-mm`). */
  entregas: readonly Mes[];
  /** `true` si alguna línea vino del importador (tiene `clave_importacion`). */
  tiene_importadas: boolean;
};

export type CambioCabecera =
  | { ok: true; cambios: CambiosCabecera; avisos: AvisoEdicion[]; resumen: string }
  | { ok: false; motivo: MotivoCaptura };

const ETIQUETAS_CABECERA: Record<string, string> = { proveedor: "proveedor", fecha_compra: "fecha", moneda: "moneda", referencia: "referencia", nota: "nota" };

/**
 * Lo que cambia de verdad en la cabecera (las claves iguales a lo guardado se descartan): nada → `sin_cambios`. Proveedor inexistente o
 * inactivo (R17); fecha después del mes de una recepción (`fecha_posterior_a_recepcion`) o de una entrega (`entrega_antes_de_compra`, R14).
 * Avisos: `moneda_sin_conversion` y, si cambia el proveedor de una compra con líneas importadas, `clave_otro_proveedor`.
 */
export function cambiosDeCabecera(
  compra: CompraParaCabecera,
  pedido: CambiosCabecera,
  proveedores: readonly { id: string; nombre: string; activo: boolean }[],
): CambioCabecera {
  const cambios: CambiosCabecera = {};
  if (pedido.proveedor_id !== undefined && pedido.proveedor_id !== compra.proveedor_id) cambios.proveedor_id = pedido.proveedor_id;
  if (pedido.fecha_compra !== undefined && pedido.fecha_compra !== compra.fecha_compra) cambios.fecha_compra = pedido.fecha_compra;
  if (pedido.moneda !== undefined && pedido.moneda !== compra.moneda) cambios.moneda = pedido.moneda;
  if (pedido.referencia !== undefined && pedido.referencia !== compra.referencia) cambios.referencia = pedido.referencia;
  if (pedido.nota !== undefined && pedido.nota !== compra.nota) cambios.nota = pedido.nota;
  if (Object.keys(cambios).length === 0) return { ok: false, motivo: "sin_cambios" };

  if (cambios.proveedor_id !== undefined) {
    const p = proveedores.find((x) => x.id === cambios.proveedor_id);
    if (!p) return { ok: false, motivo: "proveedor_inexistente" };
    if (!p.activo) return { ok: false, motivo: "proveedor_inactivo" };
  }
  if (cambios.fecha_compra !== undefined) {
    const mes = mesDe(cambios.fecha_compra);
    if (compra.recepciones.some((r) => r < mes)) return { ok: false, motivo: "fecha_posterior_a_recepcion" };
    if (compra.entregas.some((e) => e < mes)) return { ok: false, motivo: "entrega_antes_de_compra" };
  }
  const avisos: AvisoEdicion[] = [];
  if (cambios.moneda !== undefined) avisos.push("moneda_sin_conversion");
  if (cambios.proveedor_id !== undefined && compra.tiene_importadas) avisos.push("clave_otro_proveedor");

  const nombreProveedor = (id: string) => proveedores.find((x) => x.id === id)?.nombre ?? id;
  const antes: Record<string, unknown> = {};
  const despues: Record<string, unknown> = {};
  if (cambios.proveedor_id !== undefined) {
    antes.proveedor = nombreProveedor(compra.proveedor_id);
    despues.proveedor = nombreProveedor(cambios.proveedor_id);
  }
  for (const k of ["fecha_compra", "moneda", "referencia", "nota"] as const) {
    if (cambios[k] === undefined) continue;
    antes[k] = compra[k];
    despues[k] = cambios[k];
  }
  return { ok: true, cambios, avisos, resumen: resumenCambios(antes, despues, ETIQUETAS_CABECERA) };
}

// ─── R9, R13: confirmar ───

export type LineaParaConfirmar = Pick<LineaActual, "id" | "tipo" | "marca_id" | "alcance" | "entregas" | "reparto_version" | "activo">;

export type RepartosConfirmar = {
  repartos: RepartosDeLineaConfirmar[];
  sin_reparto: { linea_id: string; marca: string }[];
  reparto_actualizado: { linea_id: string; de: number | null; a: number }[];
};

/**
 * R9: al confirmar, TODOS los lotes activos se reparten con el reparto vigente de hoy (entrega a entrega). Un lote sin vigente (o cuyo
 * alcance queda vacío) va a `sin_reparto` y la confirmación se niega. Si la versión cambia respecto de la guardada, `reparto_actualizado`.
 */
export function repartosParaConfirmar(lineas: readonly LineaParaConfirmar[], cat: CatalogoCaptura): RepartosConfirmar {
  const salida: RepartosConfirmar = { repartos: [], sin_reparto: [], reparto_actualizado: [] };
  const nodos = nodosDeAlcance(cat);
  for (const l of lineas) {
    if (!l.activo || l.tipo !== "barrer_marca" || l.marca_id === null) continue;
    const vigente = cat.repartos.find((r) => r.marca_id === l.marca_id) ?? null;
    const r = repartirLinea({ marca_id: l.marca_id, alcance: l.alcance }, l.entregas, vigente, nodos);
    if (!r.ok) {
      salida.sin_reparto.push({ linea_id: l.id, marca: nombreDeMarca(cat, l.marca_id) ?? "—" });
      continue;
    }
    salida.repartos.push({ linea_id: l.id, repartos: r.por_entrega.flatMap((p) => p.filas.map((f) => ({ ...f, entrega_periodo: primerDiaDelMes(f.entrega_periodo) }))) });
    if (l.reparto_version !== r.version) salida.reparto_actualizado.push({ linea_id: l.id, de: l.reparto_version, a: r.version });
  }
  return salida;
}

/** Lo que devuelve el cálculo del exceso (inyectado desde el handler: compras no importa el flujo). */
export type ExcesoCalculado = { evaluado: boolean; filas: ExcesoFilaApi[] };

/**
 * R13 (decisión 26): si la compra sube el exceso de algún mes y no hay justificación → `exceso_sin_justificar`. Con justificación, o sin
 * exceso, o sin poder evaluarlo (sin proyección cerrada: aviso `exceso_no_evaluado`), se confirma. Nunca bloquea una compra justificada.
 * La justificación se guarda solo si hubo exceso; `excede` es la foto de `excede_tope_al_confirmar`.
 */
export function decidirExceso(
  exceso: ExcesoCalculado,
  justificacion: string | null | undefined,
): { ok: true; justificacion: string | null; excede: ExcedeTopeGuardado[]; avisos: AvisoCapturaApi[] } | { ok: false; motivo: "exceso_sin_justificar"; excede_tope: ExcesoFilaApi[] } {
  if (!exceso.evaluado) {
    return { ok: true, justificacion: null, excede: [], avisos: [{ aviso: "exceso_no_evaluado", linea: null, detalle: "No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual." }] };
  }
  if (exceso.filas.length === 0) return { ok: true, justificacion: null, excede: [], avisos: [] };
  const texto = (justificacion ?? "").trim();
  if (texto === "") return { ok: false, motivo: "exceso_sin_justificar", excede_tope: exceso.filas };
  return { ok: true, justificacion: texto, excede: exceso.filas.map((f) => ({ linea_id: f.linea_id, fila: f.fila, periodo: f.periodo, imi: f.imi, exceso: f.exceso })), avisos: [] };
}

// ─── La respuesta de una edición ───

/** `vuelve_a_confirmada` si la compra era `recibida` y la edición la deja con algo pendiente (R8). */
export function avisosDeEstado(antes: EstadoCompra, despues: EstadoCompra | null): AvisoEdicion[] {
  return antes === "recibida" && despues === "confirmada" ? ["vuelve_a_confirmada"] : [];
}

/** Arma `RespuestaEdicionApi` sin la compra (el servicio la agrega releída). */
export function respuestaEdicion(
  partes: {
    avisos_edicion: AvisoEdicion[];
    reclasificadas?: { periodo: Mes; unidades: number }[];
    reparto_actualizado?: { de: number | null; a: number } | null;
    avisos?: AvisoCapturaApi[];
    linea_id?: string | null;
  },
): Omit<RespuestaEdicionApi, "compra"> {
  const avisos_edicion = [...new Set(partes.avisos_edicion)];
  const detalle_avisos: RespuestaEdicionApi["detalle_avisos"] = {};
  if (partes.reclasificadas && partes.reclasificadas.length > 0) detalle_avisos.recepciones_reclasificadas = partes.reclasificadas;
  if (partes.reparto_actualizado) detalle_avisos.reparto_actualizado = partes.reparto_actualizado;
  return { avisos_edicion, detalle_avisos, avisos: partes.avisos ?? [], ...(partes.linea_id ? { linea_id: partes.linea_id } : {}) };
}
