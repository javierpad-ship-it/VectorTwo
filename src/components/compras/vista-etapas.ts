import { diasEntre } from "@/lib/compras/agrupadores/fechas";
import { esPreviaOc, estaEnAprobacion, ETIQUETA_ETAPA, etapaDeCompra, pasoPendiente, rotuloEtapa, type RotuloEtapa } from "@/lib/compras/etapas";
import { ETAPAS_COMPRA, MAX_MOTIVO_EVENTO, type AccionEtapa, type AccionHistorialEtapa, type EstadoCompra, type EtapaCompra } from "@/lib/compras/tipos";
import type { AprobadorApi, AprobadoresApi, CompraApi, EtapaCambioApi, ResumenAprobacionesApi } from "@/lib/compras/tipos-api";
import type { CausaFecha, ReprogramarLlegadaCuerpo } from "@/lib/compras/agrupadores/tipos-api";
import { MAX_MOTIVO_CIERRE } from "@/lib/compras/agrupadores/tipos";
import { instantePantalla, plural } from "@/lib/formato";
import type { TonoBadge } from "@/components/ui/badge";
import { dinero, fechaLima, mesCorto, mesLargo, sumarMes, unidades } from "./formato";
import { externosElegibles, HREF_SA_POR_CORREO, textoBotonEnviarSa, textoSaPorCorreoInicio } from "./vista-correo-sa";

/**
 * Etapas de una compra en pantalla (ficha 08h §4.1, §4.2 y §4.3). Puro: rótulo único con su tono, «hace N días» en la etapa, los grupos de
 * chips de la lista, la línea de pasos del detalle, los botones que se ofrecen según `puede`, los textos de los diálogos y los avisos de Inicio
 * y de Administración → Aprobadores. La etapa la decide la API (`CompraApi.etapa`); sin ella (fixtures anteriores a 08h) se deriva de `estado`
 * con la misma regla de la migración (`etapaDeCompra`).
 */

type CompraEtapa = Pick<CompraApi, "estado" | "etapa" | "origen" | "confirmada_por" | "cancelada_por">;

/** La etapa de una compra de la API (o la que le daría la migración si la fila no la trae). */
export function etapaDeCompraApi(c: CompraEtapa): EtapaCompra {
  return etapaDeCompra({ estado: c.estado, etapa: c.etapa ?? null, confirmada_at: c.confirmada_por?.at ?? null, origen: c.origen });
}

// ─── Rótulo único (R-17) ───

export type CodigoRotulo = RotuloEtapa["codigo"];

/** Tono de cada rótulo (§4.1): Negociación neutro; Propuesta y las aprobaciones, marca; OC emitida, marca; recibidas, éxito; cerradas, alerta. */
export const TONO_ROTULO: Record<CodigoRotulo, TonoBadge> = {
  negociacion: "neutro",
  propuesta: "marca",
  aprobacion_jpa: "marca",
  aprobacion_sa: "marca",
  oc_emitida: "marca",
  recibida: "exito",
  saldo_cerrado: "exito",
  cancelada: "alerta",
  desestimada: "alerta",
};

/** Orden del recorrido de los rótulos (la columna «Estado» ordena así, no alfabético). */
export const ORDEN_ROTULO: readonly CodigoRotulo[] = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa", "oc_emitida", "recibida", "saldo_cerrado", "cancelada", "desestimada"];

export type RotuloCompra = { codigo: CodigoRotulo; texto: string; tono: TonoBadge };

/** Un solo rótulo por compra con etapa y estado (`rotuloEtapa`); el saldo cerrado dice cuántas unidades se cancelaron. Siempre texto. */
export function rotuloCompra(c: CompraEtapa & Pick<CompraApi, "saldo_cerrado" | "lineas">): RotuloCompra {
  // `rotuloEtapa` mira `cancelada_at` solo para separar el saldo cerrado de una recibida: la API ya lo trae resuelto en `saldo_cerrado`.
  const r = rotuloEtapa({ estado: c.estado, etapa: etapaDeCompraApi(c), cancelada_at: c.saldo_cerrado ? (c.cancelada_por?.at ?? "saldo_cerrado") : null });
  if (r.codigo === "saldo_cerrado") {
    const canceladas = c.lineas.reduce((a, l) => a + l.unidades_canceladas, 0);
    return { codigo: "saldo_cerrado", texto: `Recibida · saldo cancelado (${unidades(canceladas)} u)`, tono: TONO_ROTULO.saldo_cerrado };
  }
  return { ...r, tono: TONO_ROTULO[r.codigo] };
}

/** Ayuda del sello «Sin aprobación». */
export const AYUDA_SIN_APROBACION = "Entró como OC emitida por la carga inicial, sin pasar por JPA ni SA";

/** «hoy», «hace 1 día», «hace 12 días»: cuánto lleva en la etapa, solo antes de la OC (§4.1). `null` en el resto o sin `etapa_desde`. */
export function textoDiasEnEtapa(c: CompraEtapa & Pick<CompraApi, "etapa_desde">, hoy: string | undefined): string | null {
  if (!hoy || !c.etapa_desde || !esPreviaOc(etapaDeCompraApi(c))) return null;
  const desde = new Date(c.etapa_desde);
  if (Number.isNaN(desde.getTime())) return null;
  const dias = diasEntre(fechaLima(desde), hoy);
  if (dias <= 0) return "en la etapa desde hoy";
  return `hace ${plural(dias, "día", "días")}`;
}

// ─── Chips de la lista (§4.1) ───

export const GRUPOS_ETAPA = ["antes_oc", "por_aprobar", "oc_emitida", "recibidas", "cerradas"] as const;
export type GrupoEtapa = (typeof GRUPOS_ETAPA)[number];

export const ETIQUETA_GRUPO_ETAPA: Record<GrupoEtapa, string> = {
  antes_oc: "Antes de la OC",
  por_aprobar: "Por aprobar por mí",
  oc_emitida: "OC emitida",
  recibidas: "Recibidas",
  cerradas: "Cerradas",
};

export const AYUDA_GRUPO_ETAPA: Record<GrupoEtapa, string> = {
  antes_oc: "Negociación, propuesta y aprobaciones: suman en el flujo como compras sin OC",
  por_aprobar: "Las que esperan tu aprobación (o, si eres administrador, las que puedes aprobar en sustitución)",
  oc_emitida: "Con OC emitida y todavía por recibir: cuentan en el flujo",
  recibidas: "Recibidas, también con el saldo cancelado",
  cerradas: "Canceladas y desestimadas",
};

type CompraGrupo = CompraEtapa & Pick<CompraApi, "saldo_cerrado" | "lineas" | "puede">;

/** ¿La compra está en el grupo del chip? «Por aprobar por mí» sale de `puede` (designado en el paso pendiente o admin en sustitución). */
export function enGrupoEtapa(c: CompraGrupo, g: GrupoEtapa): boolean {
  const codigo = rotuloCompra(c).codigo;
  switch (g) {
    case "antes_oc":
      return esPreviaOc(etapaDeCompraApi(c));
    case "por_aprobar":
      return c.puede.aprobar === true || c.puede.aprobar_en_sustitucion === true;
    case "oc_emitida":
      return codigo === "oc_emitida";
    case "recibidas":
      return codigo === "recibida" || codigo === "saldo_cerrado";
    case "cerradas":
      return codigo === "cancelada" || codigo === "desestimada";
  }
}

export function conteosGrupoEtapa(compras: readonly CompraGrupo[]): Record<GrupoEtapa, number> {
  const salida = Object.fromEntries(GRUPOS_ETAPA.map((g) => [g, 0])) as Record<GrupoEtapa, number>;
  for (const c of compras) for (const g of GRUPOS_ETAPA) if (enGrupoEtapa(c, g)) salida[g] += 1;
  return salida;
}

/** Las etapas válidas de una lista cualquiera (la URL, el selector), sin repetir y en el orden del catálogo. */
export const normalizarEtapas = (valores: readonly string[]): EtapaCompra[] => ETAPAS_COMPRA.filter((e) => valores.includes(e));

export const opcionesEtapa = (): { id: EtapaCompra; nombre: string }[] => ETAPAS_COMPRA.map((e) => ({ id: e, nombre: ETIQUETA_ETAPA[e] }));

/**
 * Lo que dice el viejo `?estado=` de la URL en el lenguaje de las etapas (§4.1: `?estado=borrador` se lee como «Antes de la OC»): un solo
 * estado da su grupo; varios o ninguno, nada.
 */
export function grupoDeEstadoViejo(valor: string | null): GrupoEtapa | null {
  const xs = (valor ?? "").split(",").filter((x) => x !== "");
  if (xs.length !== 1) return null;
  return ({ borrador: "antes_oc", confirmada: "oc_emitida", recibida: "recibidas", cancelada: "cerradas" } as Record<string, GrupoEtapa>)[xs[0]] ?? null;
}

// ─── Línea de pasos del detalle (§4.2) ───

export const PASOS_ETAPA = ["negociacion", "propuesta", "aprobacion_jpa", "aprobacion_sa", "oc_emitida"] as const satisfies readonly EtapaCompra[];

export type EstadoPaso = "hecho" | "actual" | "pendiente" | "sin_aprobacion" | "omitido";

export type PasoEtapa = {
  etapa: EtapaCompra;
  rotulo: string;
  estado: EstadoPaso;
  /** «Ana Pérez · 2026-12-04 10:02» de quien lo movió en la ronda vigente; `null` si no hay registro. */
  quien: string | null;
  /** «(en sustitución: motivo)» o el texto gris de «Sin aprobación». */
  nota: string | null;
};

export type LineaPasos = {
  pasos: PasoEtapa[];
  /** La desestimación (tachada, con su motivo). */
  desestimada: { texto: string; motivo: string | null } | null;
  /** La última devolución a negociación, si la compra sigue en negociación (C1 ve el motivo, §6). */
  devuelta: { texto: string; motivo: string | null } | null;
  /** «Sin aprobación: carga inicial» o «… compra anterior a las etapas», con el motivo de la carga inicial si lo hay. */
  sinAprobacion: { texto: string; motivo: string | null } | null;
};

const quienYCuando = (c: Pick<EtapaCambioApi, "usuario_nombre" | "created_at">): string => `${c.usuario_nombre} · ${instantePantalla(c.created_at)}`;

/**
 * 08h §12.6: una respuesta de SA anotada por correo dice quién respondió y quién la registró: «Sofía Aranda (por correo) · registró Jorge
 * Paredes · 2026-12-08 10:32» (la hora es la del correo de SA, `respuesta_at`). Sin `por_correo`, `quienYCuando`.
 */
const quienYCuandoPaso = (c: Pick<EtapaCambioApi, "usuario_nombre" | "created_at" | "por_correo" | "aprobador_nombre" | "respuesta_at">): string =>
  c.por_correo && c.aprobador_nombre ? `${c.aprobador_nombre} (por correo) · registró ${c.usuario_nombre} · ${instantePantalla(c.respuesta_at ?? c.created_at)}` : quienYCuando(c);

/** Texto del sello «Sin aprobación» según cómo llegó a OC emitida (fila `importar` de la carga inicial o fila `migracion`). */
export function textoSinAprobacion(c: Pick<CompraApi, "origen" | "etapas">): { texto: string; motivo: string | null } {
  const cambios = c.etapas ?? [];
  const carga = cambios.find((x) => x.accion === "importar" && x.sin_aprobacion);
  if (carga) return { texto: "Sin aprobación: carga inicial", motivo: carga.motivo };
  if (cambios.some((x) => x.accion === "migracion")) return { texto: "Sin aprobación: compra anterior a las etapas", motivo: null };
  return { texto: c.origen === "carga_inicial" ? "Sin aprobación: carga inicial" : "Sin aprobación: compra anterior a las etapas", motivo: null };
}

/**
 * Los cinco pasos (Negociación → Propuesta → Aprobación JPA → Aprobación SA → OC emitida) con el actual marcado y quién movió cada uno en la
 * RONDA VIGENTE (desde la última devolución: las aprobaciones viejas no valen, R-6). Una desestimada marca hechos los pasos hasta donde
 * llegó y tachados los demás. Con `sin_aprobacion`, JPA y SA van en gris con el texto de la carga inicial o de la migración.
 */
export function lineaDePasos(c: CompraEtapa & Pick<CompraApi, "etapas" | "sin_aprobacion">): LineaPasos {
  const etapa = etapaDeCompraApi(c);
  const cambios = c.etapas ?? [];
  const idxDevolucion = cambios.map((x) => x.accion).lastIndexOf("devolver");
  const ronda = idxDevolucion >= 0 ? cambios.slice(idxDevolucion) : cambios;
  const ultimo = (xs: readonly EtapaCambioApi[], hacia: EtapaCompra) => [...xs].reverse().find((x) => x.hacia === hacia) ?? null;

  const desestimacion = etapa === "desestimada" ? ([...cambios].reverse().find((x) => x.accion === "desestimar") ?? null) : null;
  // Hasta dónde llegó: el paso actual o, en una desestimada, el paso desde el que se desestimó (sin registro: negociación).
  const alcanzado: EtapaCompra = etapa === "desestimada" ? (desestimacion?.desde ?? "negociacion") : etapa;
  const posicion = (PASOS_ETAPA as readonly EtapaCompra[]).indexOf(alcanzado);
  const sinAprobacion = c.sin_aprobacion === true ? textoSinAprobacion(c) : null;

  // Negociación muestra quién creó (o importó) la compra; solo si la compra está hoy en negociación tras una devolución, quién la devolvió
  // («Devuelta por …»). Una devolución vieja no se cuela en el paso cuando la compra ya avanzó.
  const creacion = cambios.find((x) => x.hacia === "negociacion" && x.accion !== "devolver") ?? null;
  const devueltaAhora = etapa === "negociacion" && idxDevolucion >= 0 ? cambios[idxDevolucion] : null;

  const pasos: PasoEtapa[] = PASOS_ETAPA.map((p, i) => {
    const hito = p === "negociacion" ? (devueltaAhora ?? creacion) : ultimo(ronda, p);
    const estado: EstadoPaso =
      sinAprobacion && (p === "aprobacion_jpa" || p === "aprobacion_sa" || p === "propuesta")
        ? "sin_aprobacion"
        : etapa === "desestimada"
          ? i <= posicion
            ? "hecho"
            : "omitido"
          : i < posicion
            ? "hecho"
            : i === posicion
              ? "actual"
              : "pendiente";
    const conRegistro = estado === "hecho" || estado === "actual";
    let quien = conRegistro && hito ? `${hito === devueltaAhora ? "Devuelta por " : ""}${quienYCuandoPaso(hito)}` : null;
    if (p === "oc_emitida" && conRegistro && !hito && c.confirmada_por) quien = `${c.confirmada_por.nombre ?? "—"} · ${instantePantalla(c.confirmada_por.at)}`;
    const nota =
      estado === "sin_aprobacion" ? (p === "propuesta" ? null : sinAprobacion?.texto ?? null) : conRegistro && hito?.en_sustitucion ? `En sustitución${hito.motivo ? `: ${hito.motivo}` : ""}` : null;
    return { etapa: p, rotulo: ETIQUETA_ETAPA[p], estado, quien, nota };
  });

  const devolucion = devueltaAhora;
  return {
    pasos,
    desestimada:
      etapa === "desestimada"
        ? { texto: desestimacion ? `Desestimada por ${quienYCuando(desestimacion)}${desestimacion.desde ? `, desde ${ETIQUETA_ETAPA[desestimacion.desde]}` : ""}` : "Desestimada", motivo: desestimacion?.motivo ?? c.cancelada_por?.motivo ?? null }
        : null,
    devuelta: devolucion
      ? {
          texto: `Devuelta a negociación por ${devolucion.por_correo && devolucion.aprobador_nombre ? `SA, ${quienYCuandoPaso(devolucion)}` : quienYCuando(devolucion)}${devolucion.desde ? `, desde ${ETIQUETA_ETAPA[devolucion.desde]}` : ""}`,
          motivo: devolucion.motivo,
        }
      : null,
    sinAprobacion,
  };
}

/** Rótulos del historial de etapas (`compra_etapa_cambios.accion`). */
export const ETIQUETA_ACCION_ETAPA: Record<AccionHistorialEtapa, string> = {
  crear: "Creada en negociación",
  importar: "Importada",
  proponer: "Enviada a aprobación",
  aprobar_jpa: "Aprobada como JPA",
  aprobar_sa: "Aprobada como SA",
  emitir_oc: "OC emitida",
  devolver: "Devuelta a negociación",
  desestimar: "Desestimada",
  migracion: "Etapa asignada al pasar a las etapas",
};

/**
 * «Aprobada como JPA por J1», «Devuelta a negociación por S1: precio fuera de objetivo» (§4.2, historial). 08h §12.6: una respuesta de SA por
 * correo dice «Aprobó SA: Sofía Aranda (por correo) · registró: Jorge Paredes: {nota}» (o «Devolvió SA: …»).
 */
export function textoCambioEtapa(
  x: Pick<EtapaCambioApi, "accion" | "usuario_nombre" | "motivo" | "en_sustitucion" | "sin_aprobacion" | "hacia"> & Partial<Pick<EtapaCambioApi, "por_correo" | "aprobador_nombre">>,
): string {
  if (x.por_correo && x.aprobador_nombre) {
    const verbo = x.accion === "devolver" ? "Devolvió" : "Aprobó";
    return `${verbo} SA: ${x.aprobador_nombre} (por correo) · registró: ${x.usuario_nombre}${x.motivo ? `: ${x.motivo}` : ""}`;
  }
  const base = x.accion === "importar" ? (x.sin_aprobacion ? "Carga inicial sin aprobación" : `Importada en ${ETIQUETA_ETAPA[x.hacia]}`) : ETIQUETA_ACCION_ETAPA[x.accion];
  const sust = x.en_sustitucion ? " (en sustitución)" : "";
  const motivo = x.motivo ? `: ${x.motivo}` : "";
  return x.accion === "migracion" ? `${base}: ${ETIQUETA_ETAPA[x.hacia]}` : `${base} por ${x.usuario_nombre}${sust}${motivo}`;
}

// ─── Botones del detalle (§4.2) ───

export type BotonEtapa =
  | "proponer"
  | "aprobar"
  | "aprobar_sustitucion"
  | "emitir_oc"
  | "devolver"
  | "desestimar"
  | "mover_llegada"
  // 08h §12.6: el correo a SA y su respuesta anotada (gestores, en «Aprobación JPA», con algún SA externo).
  | "enviar_sa_correo"
  | "registrar_sa_aprobar"
  | "registrar_sa_devolver";

export type OpcionBotonEtapa = { boton: BotonEtapa; texto: string; variante: "primario" | "secundario" | "peligro" };

/**
 * Qué botones de etapa ofrece el detalle, en orden y SOLO con lo que diga `puede` (la API decide; la pantalla no recalcula permisos). El
 * aprobador designado ve «Aprobar» y «Devolver», nunca «Desestimar» por serlo (decisión 292: eso ya viene en `puede.desestimar`).
 * «Emitir OC» reemplaza a «Confirmar compra»; `puede.confirmar` es su alias en la ventana de despliegue.
 */
export function botonesEtapa(c: CompraEtapa & Pick<CompraApi, "puede" | "paso_pendiente" | "correo_sa">): OpcionBotonEtapa[] {
  const p = c.puede;
  const etapa = etapaDeCompraApi(c);
  const paso = c.paso_pendiente ?? pasoPendiente(etapa);
  const xs: OpcionBotonEtapa[] = [];
  if (p.proponer) xs.push({ boton: "proponer", texto: "Enviar a aprobación", variante: "primario" });
  if (p.aprobar && (paso === "jpa" || paso === "sa")) xs.push({ boton: "aprobar", texto: paso === "jpa" ? "Aprobar como JPA" : "Aprobar como SA", variante: "primario" });
  if (p.aprobar_en_sustitucion && (paso === "jpa" || paso === "sa")) xs.push({ boton: "aprobar_sustitucion", texto: "Aprobar en sustitución…", variante: "secundario" });
  // 08h §12.6: SA aprueba por correo. Registrar su OK es la acción principal; enviar (o reenviar) el correo y registrar su devolución, al lado.
  if (p.registrar_sa_correo) xs.push({ boton: "registrar_sa_aprobar", texto: "Registrar aprobación de SA (por correo)…", variante: "primario" });
  if (p.enviar_sa_correo) xs.push({ boton: "enviar_sa_correo", texto: textoBotonEnviarSa(c), variante: "secundario" });
  if (p.registrar_sa_correo) xs.push({ boton: "registrar_sa_devolver", texto: "Registrar devolución de SA (por correo)…", variante: "secundario" });
  if (p.emitir_oc ?? (p.confirmar && etapa === "aprobacion_sa")) xs.push({ boton: "emitir_oc", texto: "Emitir OC", variante: "primario" });
  if (p.mover_llegada) xs.push({ boton: "mover_llegada", texto: "Mover llegada esperada…", variante: "secundario" });
  if (p.devolver) xs.push({ boton: "devolver", texto: "Devolver a negociación", variante: "secundario" });
  if (p.desestimar) xs.push({ boton: "desestimar", texto: "Desestimar", variante: "peligro" });
  return xs;
}

/** La acción de la API que dispara un botón de etapa (`aprobar` según el paso pendiente). `null` para los que no van a `…/etapa`. */
export function accionDeBoton(b: BotonEtapa, paso: CompraApi["paso_pendiente"]): { accion: AccionEtapa; sustitucion: boolean } | null {
  if (b === "proponer" || b === "devolver" || b === "desestimar") return { accion: b, sustitucion: false };
  if (b === "aprobar" || b === "aprobar_sustitucion") {
    if (paso !== "jpa" && paso !== "sa") return null;
    return { accion: paso === "jpa" ? "aprobar_jpa" : "aprobar_sa", sustitucion: b === "aprobar_sustitucion" };
  }
  return null;
}

// ─── Notas del detalle ───

/** El nombre visible de un aprobador: su nombre o, sin él, el correo (solo lo recibe el admin); si no hay ninguno, «Usuario sin nombre». */
export const nombreDeAprobador = (a: Pick<AprobadorApi, "nombre" | "email">): string => a.nombre ?? a.email ?? "Usuario sin nombre";

const nombreAprobador = (a: AprobadorApi): string => `${nombreDeAprobador(a)}${a.activo ? "" : " (desactivado)"}`;

const unirConY = (xs: readonly string[]): string | null => (xs.length === 0 ? null : xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** «Ana Pérez y Luis Soto» (los aprobadores válidos de un paso); `null` si no hay ninguno activo. */
export function textoAprobadores(xs: readonly AprobadorApi[]): string | null {
  return unirConY(xs.filter((a) => a.activo).map(nombreAprobador));
}

/**
 * 08h §12.6: quién aprueba SA contando a los externos: «Sub SA», «Sofía Aranda, por correo» o «Sub SA; o Sofía Aranda, por correo». `null`
 * si no hay nadie activo.
 */
export function textoAprobadoresSa(a: Pick<AprobadoresApi, "sa"> & Partial<Pick<AprobadoresApi, "externos_sa">>): string | null {
  const usuarios = textoAprobadores(a.sa);
  const externos = unirConY(externosElegibles(a.externos_sa).map((x) => x.nombre));
  if (usuarios && externos) return `${usuarios}; o ${externos}, por correo`;
  return usuarios ?? (externos ? `${externos}, por correo` : null);
}

/** 08j §5.3 (decisión 473): cómo cuenta en el flujo una compra antes de la OC, en mitad de una frase y como frase suelta. */
const SUMA_SIN_OC = "suma en el flujo como compra sin OC";
const SUMA_SIN_OC_FRASE = "Suma en el flujo como compra sin OC.";

/**
 * La nota de la etapa en el detalle: qué falta y quién lo hace (§4.2 y §4.3: «los demás roles ven quién aprueba en el detalle»). En
 * propuesta y aprobaciones agrega que el contenido no se edita (R-5).
 */
export function notaEtapa(c: CompraEtapa & Pick<CompraApi, "puede" | "lineas">, aprobadores: AprobadoresApi | null): string | null {
  const etapa = etapaDeCompraApi(c);
  const quienes = (paso: "jpa" | "sa") =>
    aprobadores ? ((paso === "sa" ? textoAprobadoresSa(aprobadores) : textoAprobadores(aprobadores.jpa)) ?? "nadie designado: un administrador puede aprobar en sustitución") : null;
  const congelada = " Mientras esté en aprobación, sus líneas y su cabecera no se editan: para cambiar algo, devuélvela a negociación (se pierden las aprobaciones). La OC, el viaje, el embarque, las fotos, la descripción y el modelo sí.";
  switch (etapa) {
    case "negociacion":
      if (c.lineas.length === 0) return `Negociación: ${SUMA_SIN_OC}. Agrega al menos una línea para poder enviarla a aprobación.`;
      return c.puede.proponer
        ? `Negociación: ${SUMA_SIN_OC}. Cuando esté lista, envíala a aprobación.`
        : `Negociación: ${SUMA_SIN_OC}. La envía a aprobación quien la creó, el gerente de compras, el planner o el administrador.`;
    case "propuesta": {
      const q = quienes("jpa");
      return `Propuesta: espera la aprobación de JPA${q ? ` (${q})` : ""}. ${SUMA_SIN_OC_FRASE}${congelada}`;
    }
    case "aprobacion_jpa": {
      const q = quienes("sa");
      return `JPA ya aprobó: espera la aprobación de SA${q ? ` (${q})` : ""}, que tiene que ser otra persona. ${SUMA_SIN_OC_FRASE}${congelada}`;
    }
    case "aprobacion_sa":
      return `SA ya aprobó: lista para emitir la OC (la emiten el gerente de compras, el planner o el administrador). Suma en el flujo como compra sin OC; con la OC pasa a contar como firme.${congelada}`;
    default:
      return null;
  }
}

// ─── Diálogos de etapa ───

export type TextosDialogoEtapa = { titulo: string; boton: string; enviando: string; aviso: string | null; pideMotivo: boolean; peligro: boolean; etiquetaMotivo: string };

/** Títulos, botón y aviso de cada diálogo (§4.2): motivo obligatorio en devolver, desestimar y toda sustitución (R-11). */
export function textosDialogoEtapa(accion: AccionEtapa, sustitucion: boolean, numero: string): TextosDialogoEtapa {
  switch (accion) {
    case "proponer":
      return {
        titulo: `Enviar ${numero} a aprobación`,
        boton: "Enviar a aprobación",
        enviando: "Enviando…",
        aviso: "Mientras esté en aprobación no se puede editar: para cambiar algo habrá que devolverla a negociación.",
        pideMotivo: false,
        peligro: false,
        etiquetaMotivo: "Comentario",
      };
    case "aprobar_jpa":
    case "aprobar_sa": {
      const paso = accion === "aprobar_jpa" ? "JPA" : "SA";
      return {
        titulo: `Aprobar ${numero} como ${paso}${sustitucion ? " en sustitución" : ""}`,
        boton: sustitucion ? "Aprobar en sustitución" : "Aprobar",
        enviando: "Aprobando…",
        aviso: sustitucion ? `No estás designado como ${paso}: la aprobación queda marcada «en sustitución», con tu motivo, en el historial.` : null,
        pideMotivo: sustitucion,
        peligro: false,
        etiquetaMotivo: "Motivo de la sustitución",
      };
    }
    case "devolver":
      return {
        titulo: `Devolver ${numero} a negociación`,
        boton: "Devolver a negociación",
        enviando: "Devolviendo…",
        aviso: "Se pierden las aprobaciones de esta ronda: para emitir la OC tendrá que pasar otra vez por JPA y SA.",
        pideMotivo: true,
        peligro: false,
        etiquetaMotivo: "Motivo de la devolución",
      };
    case "desestimar":
      return {
        titulo: `Desestimar ${numero}`,
        boton: "Desestimar",
        enviando: "Desestimando…",
        aviso: "No se puede deshacer: la compra queda desestimada, no cuenta en ningún lado y su número de OC queda libre. Si sale otra vez, se crea otra compra.",
        pideMotivo: true,
        peligro: true,
        etiquetaMotivo: "Motivo",
      };
  }
}

/** El error del motivo (1 a 300 caracteres, R-11), o `null` si está bien o no hace falta. */
export function errorMotivoEtapa(pideMotivo: boolean, motivo: string): string | null {
  const t = motivo.trim();
  if (pideMotivo && t === "") return "Escribe el motivo.";
  if (t.length > MAX_MOTIVO_EVENTO) return `El motivo no puede superar ${MAX_MOTIVO_EVENTO} caracteres.`;
  return null;
}

/** «2 líneas · 1,200 u · S/ 12,000.00 · llegada esperada nov-26 a feb-27 (3 entregas)»: lo que se manda a aprobar o se aprueba. */
export function resumenParaAprobar(c: Pick<CompraApi, "lineas" | "totales" | "moneda" | "llegadas">): string {
  const l = c.llegadas;
  const llegada = l ? `${l.desde === l.hasta ? mesCorto(l.desde) : `${mesCorto(l.desde)} a ${mesCorto(l.hasta)}`} (${plural(l.entregas, "entrega", "entregas")})` : "sin entregas";
  return `${plural(c.lineas.length, "línea", "líneas")} · ${unidades(c.totales.unidades)} u · ${dinero(c.moneda, c.totales.costo)} · llegada esperada ${llegada}`;
}

/** «Propuesta por Ana Pérez · 2026-12-04 10:02» (la última propuesta de la ronda vigente), para el diálogo de aprobar. */
export function textoPropuestaPor(c: Pick<CompraApi, "etapas">): string | null {
  const p = [...(c.etapas ?? [])].reverse().find((x) => x.accion === "proponer");
  return p ? `Propuesta por ${quienYCuando(p)}` : null;
}

/** El texto del aviso tras un cambio de etapa (`Alert` de éxito del panel). */
export function textoEtapaHecha(numero: string, accion: AccionEtapa): string {
  switch (accion) {
    case "proponer":
      return `${numero} quedó en Propuesta: espera la aprobación de JPA. Queda en el historial.`;
    case "aprobar_jpa":
      return `${numero} quedó en Aprobación JPA: espera la aprobación de SA. Queda en el historial.`;
    case "aprobar_sa":
      return `${numero} quedó en Aprobación SA: lista para emitir la OC. Queda en el historial.`;
    case "devolver":
      return `${numero} volvió a Negociación, con tu motivo en el historial.`;
    case "desestimar":
      return `${numero} quedó desestimada: no cuenta en ningún lado. Queda en el historial.`;
  }
}

// ─── Avisos (Inicio y Administración) ───

export type AvisoAprobacion = { texto: string; enlace: string };

/**
 * Enlaces del aviso de Inicio: a la lista con todos los viajes (el viaje activo no debe esconder lo que espera aprobación) y en «Todas»
 * (`mio=0`, UX 3 §3.2.2 punto 5): deben cuadrar con el conteo global de Inicio aunque quien mira tenga GM asignados.
 */
export const HREF_POR_APROBAR = "/compras/registro?mio=0&grupo=por_aprobar&viaje=todos";
export const HREF_POR_EMITIR = "/compras/registro?mio=0&etapa=aprobacion_sa&viaje=todos";

/**
 * Los avisos de Inicio (§4.3): «Tienes 3 compras esperando tu aprobación como JPA» (uno por paso) y, para quien emite, «2 compras aprobadas
 * por SA esperan su OC». Con todo en 0 no hay aviso (no hace ruido). No bloquea nada.
 */
export function avisosAprobacion(r: ResumenAprobacionesApi | null | undefined): AvisoAprobacion[] {
  if (!r) return [];
  const xs: AvisoAprobacion[] = [];
  const espera = (n: number, paso: string) => `Tienes ${plural(n, "compra", "compras")} esperando tu aprobación como ${paso}`;
  if (r.mias.jpa > 0) xs.push({ texto: espera(r.mias.jpa, "JPA"), enlace: HREF_POR_APROBAR });
  if (r.mias.sa > 0) xs.push({ texto: espera(r.mias.sa, "SA"), enlace: HREF_POR_APROBAR });
  if (r.por_emitir > 0) xs.push({ texto: `${plural(r.por_emitir, "compra aprobada", "compras aprobadas")} por SA ${r.por_emitir === 1 ? "espera" : "esperan"} su OC`, enlace: HREF_POR_EMITIR });
  // 08h §12.6: para gestores, las que esperan la respuesta de SA por correo (la API manda 0 al resto).
  const porCorreo = textoSaPorCorreoInicio(r);
  if (porCorreo) xs.push({ texto: porCorreo, enlace: HREF_SA_POR_CORREO });
  return xs;
}

/**
 * «Nadie puede aprobar como SA: las compras se quedarán en Aprobación JPA» si un paso no tiene ningún aprobador activo (§4.3). 08h §12.6: un
 * SA externo cuenta (aprueba por correo): entonces no hay aviso de SA y en su lugar va `textoSaPorCorreo`.
 */
export function avisosSinAprobador(a: Pick<AprobadoresApi, "jpa" | "sa"> & Partial<Pick<AprobadoresApi, "externos_sa">>): string[] {
  const xs: string[] = [];
  if (!a.jpa.some((x) => x.activo)) xs.push("Nadie puede aprobar como JPA: las compras se quedarán en Propuesta (el administrador puede aprobar en sustitución).");
  if (!a.sa.some((x) => x.activo) && externosElegibles(a.externos_sa).length === 0)
    xs.push("Nadie puede aprobar como SA: las compras se quedarán en Aprobación JPA (el administrador puede aprobar en sustitución).");
  return xs;
}

/** «SA aprueba por correo: Sofía Aranda.» si hay algún SA externo activo; `null` si no. */
export function textoSaPorCorreo(a: Partial<Pick<AprobadoresApi, "externos_sa">>): string | null {
  const nombres = unirConY(externosElegibles(a.externos_sa).map((x) => x.nombre));
  return nombres ? `SA aprueba por correo: ${nombres}. Al aprobar JPA, el correo a SA sale con copia al comprador y a quien aprobó JPA.` : null;
}

/** ¿Este perfil está designado en algún paso? (el chip «Por aprobar por mí» se ofrece a los aprobadores y al admin). */
export const esAprobadorDesignado = (a: Pick<AprobadoresApi, "jpa" | "sa"> | null | undefined, perfilId: string): boolean =>
  a !== null && a !== undefined && [...a.jpa, ...a.sa].some((x) => x.perfil_id === perfilId);

/** En propuesta o aprobaciones el contenido está congelado (R-5): el detalle lo dice aunque no haya botones de editar. */
export const contenidoCongelado = (c: CompraEtapa): boolean => estaEnAprobacion(etapaDeCompraApi(c));

// ─── Mover la llegada esperada antes de la OC (§2.9, R-28) ───

export type EntregaMovible = {
  entrega_id: string;
  /** «Línea 2 · ALFA · DENIM» para reconocerla. */
  rotulo: string;
  periodo: string;
  /** La parte suelta (lo que no está en ningún embarque o paquete): es lo que se mueve. */
  sueltas: number;
  /** «300 u en el embarque 261101»: lo asignado, que no se mueve desde aquí. */
  enEmbarque: string[];
};

/**
 * Las entregas de la compra con su parte suelta (§4.2): la parte asignada a un embarque o paquete se mueve moviendo el embarque, así que
 * aquí solo se ofrece lo suelto. Una entrega entera en un embarque aparece sin casilla (la API respondería `409 sin_suelto`).
 */
export function entregasMovibles(c: Pick<CompraApi, "lineas">): EntregaMovible[] {
  const xs: EntregaMovible[] = [];
  c.lineas.forEach((l, i) => {
    const nombre = l.marca ?? l.agrupacion_marca ?? null;
    for (const e of l.entregas) {
      const asign = e.asignaciones ?? [];
      const asignadas = asign.reduce((a, x) => a + x.unidades, 0);
      const sueltas = e.sin_embarque ?? Math.max(0, e.unidades - asignadas);
      xs.push({
        entrega_id: e.id,
        rotulo: `Línea ${i + 1}${nombre ? ` · ${nombre}` : ""}`,
        periodo: e.periodo,
        sueltas,
        enEmbarque: asign.map((a) => `${unidades(a.unidades)} u en el embarque ${a.embarque.codigo}${a.paquete ? ` (paquete ${a.paquete.codigo})` : ""}`),
      });
    }
  });
  return xs;
}

/** Los meses que ofrece el selector: desde el siguiente a `k'` (y no antes del mes de la compra), 18 meses. */
export function mesesParaMoverLlegada(kPrima: string, fechaCompra: string, n = 18): string[] {
  const abierto = sumarMes(kPrima, 1);
  const compra = fechaCompra.slice(0, 7);
  const desde = compra > abierto ? compra : abierto;
  return Array.from({ length: n }, (_, i) => sumarMes(desde, i));
}

export type ValoresMoverLlegada = { entregas: readonly string[]; periodo: string; causa: CausaFecha | null; motivo: string };

/**
 * El cuerpo de `POST /api/compras/llegadas/reprogramar` en modo «previa a la OC» (con `entregas`), o qué falta. Motivo y causa obligatorios
 * como en 08e; el mes, posterior a `k'` (`sigue_vencida`).
 */
export function cuerpoMoverLlegada(
  c: Pick<CompraApi, "id" | "revision">,
  v: ValoresMoverLlegada,
  kPrima: string,
): { cuerpo: ReprogramarLlegadaCuerpo | null; pista: string | null } {
  if (v.entregas.length === 0) return { cuerpo: null, pista: "Elige al menos una llegada." };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.periodo)) return { cuerpo: null, pista: "Elige el mes de llegada esperada." };
  if (v.periodo <= kPrima) return { cuerpo: null, pista: `El mes nuevo debe ser ${mesLargo(sumarMes(kPrima, 1))} o posterior.` };
  if (v.causa === null) return { cuerpo: null, pista: "Elige la causa." };
  const motivo = v.motivo.trim();
  if (motivo === "") return { cuerpo: null, pista: "Escribe el motivo." };
  if (motivo.length > MAX_MOTIVO_CIERRE) return { cuerpo: null, pista: `El motivo no puede superar ${MAX_MOTIVO_CIERRE} caracteres.` };
  return { cuerpo: { tipo: "compra", compra_id: c.id, revision: c.revision, periodo: v.periodo, entregas: [...v.entregas], motivo, causa: v.causa, k_prima: kPrima }, pista: null };
}

/** «C-000123: 300 u de nov-2026 pasan a ene-2027 como llegada esperada. La etapa y las aprobaciones no cambian; queda en el historial.» */
export function textoLlegadaMovida(numero: string, r: { desde: readonly string[]; hacia: string; unidades: number }): string {
  const desde = [...new Set(r.desde)].sort().map(mesLargo).join(", ");
  return `${numero}: ${unidades(r.unidades)} u${desde ? ` de ${desde}` : ""} pasan a ${mesLargo(r.hacia)} como llegada esperada. La etapa y las aprobaciones no cambian; queda en el historial.`;
}

// ─── Administración → Aprobadores de compras (§4.3) ───

export const ETIQUETA_PASO: Record<"jpa" | "sa", string> = { jpa: "JPA", sa: "SA" };

/** Los perfiles que se pueden agregar a un paso: activos y que todavía no están en él, por nombre. */
export function candidatosDePaso(a: AprobadoresApi, paso: "jpa" | "sa"): AprobadoresApi["candidatos"] {
  const ya = new Set(a[paso].map((x) => x.perfil_id));
  return a.candidatos.filter((c) => !ya.has(c.id)).sort((x, y) => (x.nombre ?? x.email).localeCompare(y.nombre ?? y.email, "es"));
}

/** El conjunto que se manda al `PUT` (reemplaza el del paso): agregar uno o quitar uno, sin repetir. */
export function idsDePaso(a: AprobadoresApi, paso: "jpa" | "sa", cambio: { agregar: string } | { quitar: string }): string[] {
  const ids = a[paso].map((x) => x.perfil_id);
  if ("agregar" in cambio) return ids.includes(cambio.agregar) ? ids : [...ids, cambio.agregar];
  return ids.filter((id) => id !== cambio.quitar);
}

/** El texto de la confirmación de quitar a un aprobador (y el aviso si se queda el paso sin nadie que apruebe). */
export function textoConfirmarQuitarAprobador(a: AprobadoresApi, paso: "jpa" | "sa", x: AprobadorApi): string {
  const quedan = a[paso].filter((y) => y.perfil_id !== x.perfil_id && y.activo).length;
  const base = `${nombreDeAprobador(x)} deja de aprobar como ${ETIQUETA_PASO[paso]}. Las aprobaciones que ya dio siguen en el historial.`;
  return quedan > 0 ? base : `${base}\n\nNo queda nadie más en ${ETIQUETA_PASO[paso]}: las compras se quedarán esperando hasta que designes a otra persona (o apruebes en sustitución).`;
}

/**
 * El estado de una compra dicho con la OC (08h §4.3), para las tablas que solo traen `estado` (Viajes y embarques): un borrador es una compra
 * «Sin OC emitida» en cualquiera de sus cuatro etapas; una confirmada, «OC emitida».
 */
export const ETIQUETA_ESTADO_SEGUN_OC: Record<EstadoCompra, string> = { borrador: "Sin OC emitida", confirmada: "OC emitida", recibida: "Recibida", cancelada: "Cancelada" };
