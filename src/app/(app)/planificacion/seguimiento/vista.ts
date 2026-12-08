import type { TonoBadge } from "@/components/ui/badge";
import { fechaCorta, mesAnio, porcentaje, rangoMeses, unidades, unidadesConSigno } from "@/components/direccion/formato";
import { formatearNumero, plural } from "@/lib/formato";
import { etiquetaTipoFoto, nombreMesLargo } from "@/lib/proyeccion/viva-vista";
import { MAX_NOTA, MIN_NOTA_CONFIRMAR } from "@/lib/seguimiento/reglas";
import type { RevisarCuerpo } from "@/lib/seguimiento/esquemas";
import {
  DIAGNOSTICOS,
  type AccionRevision,
  type Ambito,
  type AvisoSeguimientoApi,
  type Diagnostico,
  type NodoSeguimientoApi,
  type OpcionesSeguimientoApi,
  type ParametrosSeguimientoApi,
  type PorTiendaApi,
  type RevisionApi,
  type RevisionBreveApi,
  type SeguimientoApi,
  type Semaforo,
} from "@/lib/seguimiento/tipos-api";

/**
 * Vista pura de la página «Seguimiento mensual» (ficha 07i, §4.1): filtros en la URL, insignias de diagnóstico y semáforo, textos de la cabecera,
 * de las tarjetas y de los avisos, estados vacíos, filas de la tabla (vista «Grupos» con los GML plegados o vista «Líneas»), el formulario del modal
 * «Revisar» y el detalle de un GML. Sin React ni red: lo prueba `tests/seguimiento.vista.test.ts`. Formato `es-PE` de la app (el de M14).
 */

export const RUTA_SEGUIMIENTO = "/planificacion/seguimiento";
export const RUTA_PROYECCION = "/planificacion/proyeccion";
export const RUTA_API_SEGUIMIENTO = "/api/seguimiento";
export const URL_OPCIONES = `${RUTA_API_SEGUIMIENTO}/opciones`;
export const URL_REVISIONES = `${RUTA_API_SEGUIMIENTO}/revisiones`;

// ─────────────────────────────────────────────────────────────────────────────
// 1. Filtros en la URL
// ─────────────────────────────────────────────────────────────────────────────

export type VistaTabla = "grupos" | "lineas";

export type FiltrosSeguimiento = {
  /** `null` = la referencia por defecto (la cerrada que usa Compras). */
  referencia: string | null;
  /** `red`, `mismas` o el id de una tienda con filas propias. */
  segmento: string;
  vista: VistaTabla;
  diagnostico: Diagnostico | null;
  sin_revisar: boolean;
  genero: string | null;
  mundo: string | null;
  q: string;
  /** GML abierto en el detalle. */
  gml: string | null;
};

export const FILTROS_DEFECTO: FiltrosSeguimiento = {
  referencia: null,
  segmento: "red",
  vista: "grupos",
  diagnostico: null,
  sin_revisar: false,
  genero: null,
  mundo: null,
  q: "",
  gml: null,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_Q = 80;

const uuidONulo = (v: string | null): string | null => (v !== null && UUID.test(v) ? v.toLowerCase() : null);

/** Lee los filtros de la URL; un valor que no corresponde (id raro, vista o diagnóstico desconocidos) se descarta. `vista` ausente = `grupos`. */
export function leerFiltrosUrl(params: { get: (k: string) => string | null }): FiltrosSeguimiento {
  const segmento = params.get("segmento");
  const diagnostico = params.get("diagnostico");
  return {
    referencia: uuidONulo(params.get("referencia")),
    segmento: segmento === "red" || segmento === "mismas" ? segmento : (uuidONulo(segmento) ?? "red"),
    vista: params.get("vista") === "lineas" ? "lineas" : "grupos",
    diagnostico: diagnostico !== null && (DIAGNOSTICOS as readonly string[]).includes(diagnostico) ? (diagnostico as Diagnostico) : null,
    sin_revisar: params.get("sin_revisar") === "1",
    genero: uuidONulo(params.get("genero")),
    mundo: uuidONulo(params.get("mundo")),
    q: (params.get("q") ?? "").slice(0, MAX_Q),
    gml: uuidONulo(params.get("gml")),
  };
}

/** La query de la página (sin `?`), en un orden fijo y sin los valores por defecto. */
export function consultaPagina(f: FiltrosSeguimiento): string {
  const q = new URLSearchParams();
  if (f.referencia) q.set("referencia", f.referencia);
  if (f.segmento !== "red") q.set("segmento", f.segmento);
  if (f.vista !== "grupos") q.set("vista", f.vista);
  if (f.diagnostico) q.set("diagnostico", f.diagnostico);
  if (f.sin_revisar) q.set("sin_revisar", "1");
  if (f.genero) q.set("genero", f.genero);
  if (f.mundo) q.set("mundo", f.mundo);
  if (f.q.trim() !== "") q.set("q", f.q);
  if (f.gml) q.set("gml", f.gml);
  return q.toString();
}

/**
 * Aplica un cambio y deja los filtros coherentes: al cambiar de referencia el segmento vuelve a «Red» (las tiendas con filas propias son de cada
 * plan) y se cierra el detalle; elegir la por defecto quita `referencia` de la URL.
 */
export function aplicarCambio(f: FiltrosSeguimiento, cambio: Partial<FiltrosSeguimiento>, porDefectoId: string | null = null): FiltrosSeguimiento {
  const n: FiltrosSeguimiento = { ...f, ...cambio };
  if (n.referencia !== null && n.referencia === porDefectoId) n.referencia = null;
  if ("referencia" in cambio && n.referencia !== f.referencia) {
    n.segmento = "red";
    n.gml = null;
  }
  n.q = n.q.slice(0, MAX_Q);
  return n;
}

/** ¿Hay algún filtro de la tabla puesto (no cuenta la referencia, el segmento, la vista ni el detalle)? */
export function hayFiltrosTabla(f: FiltrosSeguimiento): boolean {
  return f.diagnostico !== null || f.sin_revisar || f.genero !== null || f.mundo !== null || f.q.trim() !== "";
}

/** Quita los filtros de la tabla (conserva referencia, segmento, vista y detalle). */
export function limpiarFiltrosTabla(f: FiltrosSeguimiento): FiltrosSeguimiento {
  return { ...f, diagnostico: null, sin_revisar: false, genero: null, mundo: null, q: "" };
}

const consultaApi = (f: Pick<FiltrosSeguimiento, "referencia" | "segmento">): URLSearchParams => {
  const q = new URLSearchParams();
  if (f.referencia) q.set("referencia", f.referencia);
  q.set("segmento", f.segmento);
  return q;
};

/** `GET /api/seguimiento?referencia=&segmento=` (sin `referencia` = la por defecto). */
export function urlSeguimiento(f: Pick<FiltrosSeguimiento, "referencia" | "segmento">): string {
  return `${RUTA_API_SEGUIMIENTO}?${consultaApi(f).toString()}`;
}

/** `GET /api/seguimiento/detalle?…&gml_id=`; `null` sin GML abierto. */
export function urlDetalle(f: Pick<FiltrosSeguimiento, "referencia" | "segmento" | "gml">): string | null {
  if (!f.gml) return null;
  const q = consultaApi(f);
  q.set("gml_id", f.gml);
  return `${RUTA_API_SEGUIMIENTO}/detalle?${q.toString()}`;
}

/** `GET /api/seguimiento/revisiones?referencia=&ambito=&clave=`. */
export function urlRevisiones(referenciaId: string, nodo?: { ambito: Ambito; clave: string }): string {
  const q = new URLSearchParams({ referencia: referenciaId });
  if (nodo) {
    q.set("ambito", nodo.ambito);
    q.set("clave", nodo.clave);
  }
  return `${URL_REVISIONES}?${q.toString()}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Insignias: semáforo y diagnóstico (nunca solo color)
// ─────────────────────────────────────────────────────────────────────────────

export const ETIQUETA_DIAGNOSTICO: Record<Diagnostico, string> = {
  plan_inalcanzable: "Plan inalcanzable",
  venta_floja: "Venta floja",
  venta_fuerte: "Venta fuerte",
  plan_corto: "Plan corto",
  en_linea: "En línea",
  poco_volumen: "Poco volumen",
  sin_plan: "Sin plan",
};

/** Texto que acompaña a la insignia (§4.1). */
export const DETALLE_DIAGNOSTICO: Partial<Record<Diagnostico, string>> = {
  venta_fuerte: "riesgo de quiebre",
  plan_corto: "el plan pide menos de lo que se vende",
};

/** El diagnóstico explicado en una frase (§5.4). */
export function fraseDiagnostico(d: Diagnostico, volumenMinGml = 300): string {
  switch (d) {
    case "sin_plan":
      return "No hay plan para estos meses.";
    case "poco_volumen":
      return `Plan de menos de ${formatearNumero(volumenMinGml)} u en estos meses: se sigue en su género × mundo.`;
    case "en_linea":
      return "La venta va con el plan.";
    case "venta_fuerte":
      return "Se vende más que el plan y más que su propio ritmo: riesgo de quiebre de stock.";
    case "plan_corto":
      return "Se vende a su ritmo de siempre, pero el plan pide para estos meses menos de lo que suelen vender: riesgo de quiebre si no se corrige el plan.";
    case "plan_inalcanzable":
      return "Se vende a su ritmo de siempre, pero el plan pide para estos meses más de lo que suelen vender.";
    case "venta_floja":
      return "Se vende menos que el plan y menos que su propio ritmo.";
  }
}

/** §4.1, detalle de un GML con «Plan inalcanzable» (M8). */
export const RECORDATORIO_INALCANZABLE =
  "El plan de estos meses sale del anual decidido en la cerrada. Para corregirlo, cambia el anual en una proyección en trabajo y ciérrala: hasta entonces Compras sigue con este plan.";

export const esRevisable = (d: Diagnostico): boolean => d === "plan_inalcanzable" || d === "venta_floja" || d === "venta_fuerte" || d === "plan_corto";

export function tonoSemaforo(s: Semaforo): TonoBadge {
  if (s === "verde") return "exito";
  if (s === "ambar") return "aviso";
  if (s === "rojo") return "alerta";
  return "neutro";
}

export type RotuloSemaforo = { icono: string; palabra: string; tono: TonoBadge };

/** Icono y palabra del semáforo (nunca solo color). */
export function rotuloSemaforo(s: Semaforo): RotuloSemaforo {
  switch (s) {
    case "verde":
      return { icono: "✓", palabra: "En margen", tono: "exito" };
    case "ambar":
      return { icono: "!", palabra: "Ámbar", tono: "aviso" };
    case "rojo":
      return { icono: "!!", palabra: "Rojo", tono: "alerta" };
    case "gris":
      return { icono: "–", palabra: "Sin plan", tono: "neutro" };
  }
}

export type Insignia = { texto: string; detalle: string | null; tono: TonoBadge };

/**
 * La insignia del diagnóstico (§4.1): los cuatro que alertan con el tono del semáforo («Venta fuerte · riesgo de quiebre», «Plan corto · el plan pide
 * menos de lo que se vende»); «En línea» verde; «Poco volumen» y «Sin plan» grises. Un GML fuera del 5 % pero bajo el mínimo de u lleva su
 * diagnóstico en gris con «sin alerta: menos de 150 u» (I6).
 */
export function insignia(n: { diagnostico: Diagnostico; semaforo: Semaforo; bajo_minimo_u?: boolean }, minDesvioUGml = 150): Insignia {
  const texto = ETIQUETA_DIAGNOSTICO[n.diagnostico];
  if (esRevisable(n.diagnostico)) {
    if (n.bajo_minimo_u) return { texto, detalle: `sin alerta: menos de ${formatearNumero(minDesvioUGml)} u`, tono: "neutro" };
    return { texto, detalle: DETALLE_DIAGNOSTICO[n.diagnostico] ?? null, tono: n.semaforo === "verde" || n.semaforo === "gris" ? "aviso" : tonoSemaforo(n.semaforo) };
  }
  if (n.diagnostico === "en_linea") return { texto, detalle: null, tono: "exito" };
  return { texto, detalle: null, tono: "neutro" };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Cifras y textos
// ─────────────────────────────────────────────────────────────────────────────

/** «oct–nov 2026» (meses consecutivos del mismo año); con años distintos, «dic 2026 y ene 2027». */
export function textoMeses(meses: readonly string[]): string {
  if (meses.length === 0) return "—";
  const anios = new Set(meses.map((m) => m.slice(0, 4)));
  if (anios.size === 1) return `${rangoMeses(Number(meses[0].slice(5, 7)), Number(meses[meses.length - 1].slice(5, 7)))} ${meses[0].slice(0, 4)}`;
  return meses.map(mesAnio).join(", ");
}

/** El mes siguiente de `aaaa-mm`. */
export function mesSiguiente(mes: string): string {
  const a = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

export type Particion = { porPlan: string; porVenta: string; texto: string; difiereRedondeo: boolean };

/**
 * Δ u partido en «por el plan» (ritmo − plan) y «por la venta» (real − ritmo), cada uno redondeado por separado (I4): «−154 u por el plan · +2 u por la
 * venta». `difiereRedondeo` avisa cuando la suma de los redondeados no da el Δ u redondeado (difieren en 1 u).
 */
export function particion(n: { desvio_u: number; desvio_por_plan_u: number; desvio_por_venta_u: number }): Particion {
  const porPlan = unidadesConSigno(n.desvio_por_plan_u);
  const porVenta = unidadesConSigno(n.desvio_por_venta_u);
  const difiereRedondeo = Math.round(n.desvio_por_plan_u) + Math.round(n.desvio_por_venta_u) !== Math.round(n.desvio_u);
  return { porPlan, porVenta, texto: `${porPlan} u por el plan · ${porVenta} u por la venta`, difiereRedondeo };
}

/** «Alerta si la venta se aparta más de 5 % del plan (rojo desde 10 %); en una línea, solo si su plan de estos meses es de 300 u o más y el desvío llega a 150 u». */
export function textoParametros(p: ParametrosSeguimientoApi): string {
  return `Alerta si la venta se aparta más de ${formatearNumero(p.umbral_pct)} % del plan (rojo desde ${formatearNumero(p.rojo_pct)} %); en una línea, solo si su plan de estos meses es de ${formatearNumero(p.volumen_min_gml)} u o más y el desvío llega a ${formatearNumero(p.min_desvio_u_gml)} u.`;
}

/** I6: «Con un mínimo de 300 u salen 4 alertas de línea; con 600 u, 2; con 1,000 u, 1». */
export function textoSensibilidad(s: SeguimientoApi["sensibilidad"]): string | null {
  if (s.length === 0) return null;
  const [primero, ...resto] = s;
  const cabeza = `Con un mínimo de ${formatearNumero(primero.volumen_min_gml)} u ${primero.alertas_gml === 1 ? "sale 1 alerta" : `salen ${formatearNumero(primero.alertas_gml)} alertas`} de línea`;
  return [cabeza, ...resto.map((x) => `con ${formatearNumero(x.volumen_min_gml)} u, ${formatearNumero(x.alertas_gml)}`)].join("; ") + ".";
}

/**
 * «Plan: «Cierre sep 2026» (cerrado el 05 oct 2026 por Ana, datos hasta set 2026) · comparado con la venta publicada de oct–nov 2026». 07k §4.6: contra
 * una foto, «Comparar contra: Foto de nov-26 (lo que Compras leía al publicarse noviembre)»; contra la viva (todavía sin foto de ese mes), que no
 * cambió desde entonces y que al revisar se guarda su foto.
 */
export function textoContexto(s: Pick<SeguimientoApi, "referencia" | "ventana">): string {
  const r = s.referencia;
  const ventana = s.ventana.meses.length > 0 ? ` · comparado con la venta publicada de ${textoMeses(s.ventana.meses)}` : " · sin meses publicados después del corte";
  if (r.es_viva) {
    return `Comparar contra: la proyección viva «${r.nombre}» (datos hasta ${mesAnio(r.hasta_periodo)}; sin cambios desde que se publicó ${nombreMesLargo(s.ventana.k_prima)}: al revisar se guarda su foto)${ventana}`;
  }
  if (r.foto_motivo) {
    const tipo = etiquetaTipoFoto(r.foto_motivo) ?? "foto";
    const queEs = r.es_por_defecto ? `lo que Compras leía al publicarse ${nombreMesLargo(s.ventana.k_prima)}` : `${tipo.toLowerCase()}, datos hasta ${mesAnio(r.hasta_periodo)}`;
    return `Comparar contra: «${r.nombre}» (${queEs})${ventana}`;
  }
  const cierre = [r.cerrada_at ? `cerrado el ${fechaCorta(r.cerrada_at)}` : "cerrado", r.cerrada_por_nombre ? `por ${r.cerrada_por_nombre}` : null].filter(Boolean).join(" ");
  return `Plan: «${r.nombre}» (${cierre}, datos hasta ${mesAnio(r.hasta_periodo)})${ventana}`;
}

export const TEXTO_OTRA_REFERENCIA = "Estás viendo otro plan: las cifras sirven para comparar, pero las alertas que hay que revisar son las del plan que usa Compras.";

export const textoAnioTerminado = (anio: number): string => `El año ${anio} terminó: este seguimiento queda como consulta. El de ${anio + 1} empieza cuando se cierre su primera proyección.`;

export type OpcionReferencia = { id: string; etiqueta: string; porDefecto: boolean };

/**
 * El selector «Plan de referencia»: la por defecto primero y marcada «la que usa Compras»; las demás con estado, «datos hasta» y fecha de cierre.
 * 07k: una foto dice su tipo y cuándo se tomó (la por defecto es la foto del último mes publicado: «lo que leía Compras»); la viva, que es la viva.
 */
export function opcionesReferencia(op: OpcionesSeguimientoApi): OpcionReferencia[] {
  const defecto = op.por_defecto?.proyeccion_id ?? null;
  const opciones = op.elegibles.map((e) => {
    const porDefecto = e.id === defecto;
    let etiqueta: string;
    if (e.es_viva) etiqueta = `${e.nombre} · proyección viva · datos hasta ${mesAnio(e.hasta_periodo)}${porDefecto ? " · la que usa Compras" : ""}`;
    else if (e.foto_motivo) {
      const cuando = e.foto_tomada_at ? ` · tomada el ${fechaCorta(e.foto_tomada_at)}` : "";
      etiqueta = `${e.nombre} · ${etiquetaTipoFoto(e.foto_motivo) ?? "foto"} · datos hasta ${mesAnio(e.hasta_periodo)}${cuando}${porDefecto ? " · lo que leía Compras" : ""}`;
    } else {
      etiqueta = `${e.nombre} · ${e.estado === "cerrada" ? "cerrada" : "archivada"} · datos hasta ${mesAnio(e.hasta_periodo)}${e.cerrada_at ? ` · cerrada el ${fechaCorta(e.cerrada_at)}` : ""}${porDefecto ? " · la que usa Compras" : ""}`;
    }
    return { id: e.id, porDefecto, etiqueta };
  });
  return [...opciones.filter((o) => o.porDefecto), ...opciones.filter((o) => !o.porDefecto)];
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Avisos, notas al pie y estados vacíos
// ─────────────────────────────────────────────────────────────────────────────

export type AvisoPagina = { codigo: string; tono: "aviso" | "info"; texto: string };

const cifra = (a: AvisoSeguimientoApi, k: string): number | string | undefined => a.cifras?.[k];
const numero = (v: number | string | undefined): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

/**
 * Los avisos de la respuesta, separados en los que van arriba (`Alert`) y las notas al pie de las tarjetas (§4.1). `ventana_vacia` no sale aquí: es el
 * estado vacío. Con los textos de la ficha para «otro plan», «año terminado» y «meses faltantes»; el resto, con el mensaje del servidor.
 */
export function avisosPagina(s: SeguimientoApi): { arriba: AvisoPagina[]; notas: string[] } {
  const arriba: AvisoPagina[] = [];
  const notas: string[] = [];
  for (const a of s.avisos) {
    switch (a.codigo) {
      case "ventana_vacia":
        break;
      case "anio_terminado":
        arriba.push({ codigo: a.codigo, tono: "info", texto: textoAnioTerminado(s.referencia.anio) });
        break;
      case "otra_referencia":
        arriba.push({ codigo: a.codigo, tono: "info", texto: TEXTO_OTRA_REFERENCIA });
        break;
      case "meses_faltantes": {
        const hueco = cifra(a, "hueco");
        const texto =
          typeof hueco === "string" && s.ventana.hasta_ventana ? `Falta publicar ${mesAnio(hueco)}: el seguimiento llega hasta ${mesAnio(s.ventana.hasta_ventana)}.` : a.mensaje;
        arriba.push({ codigo: a.codigo, tono: "aviso", texto });
        break;
      }
      case "sin_proyeccion_en_trabajo":
        arriba.push({ codigo: a.codigo, tono: "info", texto: a.mensaje });
        break;
      case "meses_descuadrados": {
        const filas = numero(cifra(a, "filas"));
        notas.push(`Los meses de ${plural(filas, "fila", "filas")} no suman su anual vigente: el plan anual que se usa es la suma de los meses (${unidades(numero(cifra(a, "u")))} u de diferencia).`);
        break;
      }
      case "sin_fila_en_plan":
        notas.push(`${unidades(numero(cifra(a, "u")))} u vendidas sin fila en el plan cuentan en el real con plan 0.`);
        break;
      case "tienda_cerrada_en_ventana":
        notas.push(a.mensaje);
        break;
      default:
        arriba.push({ codigo: a.codigo, tono: "info", texto: a.mensaje });
    }
  }
  if (s.fuera_del_plan.tiendas > 0 || s.fuera_del_plan.real_ventana !== 0) {
    notas.unshift(`${unidades(s.fuera_del_plan.real_ventana)} u vendidas en ${plural(s.fuera_del_plan.tiendas, "tienda", "tiendas")} fuera del plan no entran al desvío.`);
  }
  if (s.excluidas.filas_sin_reparto > 0) {
    const venta = s.excluidas.real_ventana !== 0 ? ` y ${unidades(s.excluidas.real_ventana)} u vendidas en la ventana` : "";
    notas.push(`${plural(s.excluidas.filas_sin_reparto, "fila", "filas")} sin reparto mensual (${unidades(s.excluidas.anual)} u del anual${venta}) ${s.excluidas.filas_sin_reparto === 1 ? "queda" : "quedan"} fuera.`);
  }
  return { arriba, notas };
}

/** Notas fijas de la tabla (I4 y §5.6). */
export const NOTA_REDONDEO = "«Por el plan» y «por la venta» se redondean por separado: su suma puede diferir en 1 u del Δ u.";
export const NOTA_CIERRE = "El cierre estimado de cada nivel usa su propio factor: la suma de las líneas no da exacto el cierre del grupo.";

export type EstadoVacio = { titulo: string; detalle: string };

/** Ventana vacía (§4.1): «Este plan ya tiene la venta hasta {mes}: no hay meses que seguir. El seguimiento empieza cuando se publique {mes siguiente}». */
export function estadoVacio(s: SeguimientoApi): EstadoVacio | null {
  if (s.ventana.meses.length > 0) return null;
  const faltante = s.avisos.find((a) => a.codigo === "meses_faltantes");
  if (faltante) return { titulo: "No hay meses que seguir", detalle: faltante.mensaje };
  const hasta = s.referencia.hasta_periodo.slice(0, 7);
  return {
    titulo: "No hay meses que seguir",
    detalle: `Este plan ya tiene la venta hasta ${mesAnio(hasta)}: no hay meses que seguir. El seguimiento empieza cuando se publique ${mesAnio(mesSiguiente(hasta))}.`,
  };
}

/** Qué ofrecer ante cada error de `GET /api/seguimiento` (§3.5). El mensaje del servidor se muestra siempre. */
export type AccionError = "ir_a_proyeccion" | "por_defecto" | "ver_red" | "reintentar" | "ninguna";

export function accionDeError(codigo: string | null): AccionError {
  if (codigo === "sin_referencia") return "ir_a_proyeccion";
  if (codigo === "referencia_no_elegible" || codigo === "referencia_no_encontrada") return "por_defecto";
  if (codigo === "segmento_no_encontrado") return "ver_red";
  if (codigo === "sin_mes") return "ninguna";
  return "reintentar";
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Tarjetas y contador
// ─────────────────────────────────────────────────────────────────────────────

/** El nodo total del segmento (o `null`). */
export const nodoTotal = (nodos: readonly NodoSeguimientoApi[]): NodoSeguimientoApi | null => nodos.find((n) => n.ambito === "total") ?? null;

/** «3 alertas sin revisar (1 en rojo) · 2 revisadas». */
export function textoContador(r: SeguimientoApi["resumen"]): string {
  const revisadas = Math.max(0, r.alertas - r.sin_revisar);
  return `${r.sin_revisar === 1 ? "1 alerta sin revisar" : `${formatearNumero(r.sin_revisar)} alertas sin revisar`} (${formatearNumero(r.rojas_sin_revisar)} en rojo) · ${plural(revisadas, "revisada", "revisadas")}`;
}

/** Alertas por diagnóstico (solo los que tienen alguna), en el orden de `DIAGNOSTICOS`: «Plan inalcanzable 3 · Venta floja 1». */
export function alertasPorDiagnostico(nodos: readonly NodoSeguimientoApi[]): { diagnostico: Diagnostico; etiqueta: string; n: number }[] {
  const cuenta = new Map<Diagnostico, number>();
  for (const n of nodos) if (n.alerta) cuenta.set(n.diagnostico, (cuenta.get(n.diagnostico) ?? 0) + 1);
  return DIAGNOSTICOS.filter((d) => (cuenta.get(d) ?? 0) > 0).map((d) => ({ diagnostico: d, etiqueta: ETIQUETA_DIAGNOSTICO[d], n: cuenta.get(d) ?? 0 }));
}

export type TarjetaSeguimiento = { clave: string; titulo: string; valor: string; lineas: string[]; semaforo?: Semaforo; estimado?: boolean };

/** Tarjetas del total del segmento (§4.1). */
export function tarjetas(total: NodoSeguimientoApi, s: Pick<SeguimientoApi, "ventana">): TarjetaSeguimiento[] {
  const p = particion(total);
  const meses = textoMeses(s.ventana.meses);
  return [
    { clave: "plan", titulo: "Plan de la ventana", valor: `${unidades(total.plan_ventana)} u`, lineas: [meses] },
    { clave: "real", titulo: "Real", valor: `${unidades(total.real_ventana)} u`, lineas: [meses, ...(total.sin_fila_en_plan_u !== 0 ? [`${unidades(total.sin_fila_en_plan_u)} u sin fila en el plan`] : [])] },
    {
      clave: "desvio",
      titulo: "Desvío frente al plan",
      valor: `${unidadesConSigno(total.desvio_u)} u · ${porcentaje(total.desvio_plan_pct)}`,
      lineas: [`${p.porPlan} u por el plan`, `${p.porVenta} u por la venta`],
      semaforo: total.semaforo,
    },
    {
      clave: "ritmo",
      titulo: "Ritmo por estacionalidad",
      valor: `${unidades(total.ritmo_ventana)} u`,
      lineas: [`Real frente al ritmo: ${porcentaje(total.desvio_ritmo_pct)}`, `El plan pide ${porcentaje(total.brecha_plan_pct)} sobre el ritmo`],
    },
    {
      clave: "anterior",
      titulo: "vs mismo periodo del año anterior",
      valor: porcentaje(total.vs_anterior_pct),
      lineas: [
        "red comparable (mismas tiendas)",
        total.real_comparable !== null && total.real_anterior !== null
          ? `${unidades(total.real_comparable)} u frente a ${unidades(total.real_anterior)} u · ${plural(total.tiendas_comparables, "tienda", "tiendas")}`
          : "sin tiendas comparables",
      ],
    },
    {
      clave: "cierre",
      titulo: "Cierre estimado",
      valor: `${unidades(total.cierre_estimado)} u`,
      lineas: [`Frente al plan anual de ${unidades(total.plan_anual)} u: ${porcentaje(total.cierre_vs_plan_pct)}`, ...(total.descuadre_u > 0 ? [`Anual vigente: ${unidades(total.anual_vigente)} u (los meses de este plan no suman su anual vigente)`] : [])],
      estimado: true,
    },
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Filas de la tabla
// ─────────────────────────────────────────────────────────────────────────────

export type OrdenNodos = { clave: string; dir: "asc" | "desc" };

/** Orden por defecto (§5.7): |Δ u| de mayor a menor. La columna «Δ u» ordena por magnitud. */
export const ORDEN_DEFECTO: OrdenNodos = { clave: "desvio_u", dir: "desc" };

type Valor = number | string | null;

const valorOrden = (n: NodoSeguimientoApi, clave: string): Valor => {
  switch (clave) {
    case "nodo":
      return n.nombre;
    case "desvio_u":
      return Math.abs(n.desvio_u);
    case "diagnostico":
      return ETIQUETA_DIAGNOSTICO[n.diagnostico];
    case "semaforo":
      return { rojo: 3, ambar: 2, verde: 1, gris: 0 }[n.semaforo];
    case "revision":
      return n.alerta && n.revision === null ? 2 : n.revision ? 1 : 0;
    default: {
      if (clave.startsWith("seg:")) return n.por_segmento.find((s) => s.segmento === clave.slice(4))?.desvio_plan_pct ?? null;
      const v = (n as unknown as Record<string, unknown>)[clave];
      return typeof v === "number" ? v : null;
    }
  }
};

/** Comparador de nodos por una columna; los vacíos al final; empate por nombre (`es`) y clave, determinista. */
export function compararNodos(orden: OrdenNodos): (a: NodoSeguimientoApi, b: NodoSeguimientoApi) => number {
  const signo = orden.dir === "asc" ? 1 : -1;
  return (a, b) => {
    const va = valorOrden(a, orden.clave);
    const vb = valorOrden(b, orden.clave);
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    if (va !== null && vb !== null && va !== vb) {
      const c = typeof va === "string" || typeof vb === "string" ? String(va).localeCompare(String(vb), "es") : va - vb;
      if (c !== 0) return c * signo;
    }
    return a.nombre.localeCompare(b.nombre, "es") || (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0);
  };
}

/** Siguiente orden al pulsar una columna: la misma columna invierte el sentido; otra empieza de mayor a menor (texto, de la A a la Z). */
export function siguienteOrden(actual: OrdenNodos, clave: string): OrdenNodos {
  if (actual.clave === clave) return { clave, dir: actual.dir === "asc" ? "desc" : "asc" };
  return { clave, dir: clave === "nodo" || clave === "diagnostico" ? "asc" : "desc" };
}

const normalizar = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** ¿El nodo cumple los filtros de la tabla? `sinDiagnostico` ignora el filtro de diagnóstico (para contar los chips). */
export function coincide(n: NodoSeguimientoApi, f: FiltrosSeguimiento, sinDiagnostico = false): boolean {
  if (!sinDiagnostico && f.diagnostico !== null && n.diagnostico !== f.diagnostico) return false;
  if (f.sin_revisar && !(n.alerta && n.revision === null)) return false;
  if (f.genero !== null && n.genero_id !== f.genero) return false;
  if (f.mundo !== null && n.mundo_id !== f.mundo) return false;
  const q = normalizar(f.q);
  if (q !== "" && !normalizar(n.nombre).includes(q)) return false;
  return true;
}

export type FilaNodo = {
  nodo: NodoSeguimientoApi;
  /** 0 total, 1 género, 2 género × mundo, 3 línea (en «Líneas», siempre 0). */
  nivel: number;
  /** Un GM con líneas (se pliega y despliega). */
  tieneHijos: boolean;
  abierto: boolean;
  /** Se muestra solo para dar contexto a un hijo que cumple los filtros (no los cumple él). */
  contexto: boolean;
};

const NIVEL: Record<Ambito, number> = { total: 0, genero: 1, genero_mundo: 2, gml: 3 };

/**
 * Las filas de la tabla. «Líneas»: solo los GML que cumplen los filtros, en el orden pedido. «Grupos» (por defecto, M8): total, géneros y
 * género × mundo en árbol (cada nivel ordenado entre hermanos), con los GML de cada GM plegados; un GM se abre si el usuario lo abrió o, con un filtro
 * de contenido (diagnóstico, «solo sin revisar» o búsqueda), si alguna de sus líneas lo cumple. Un grupo que no cumple los filtros sale como
 * contexto si algún descendiente los cumple.
 */
export function filasTabla(nodos: readonly NodoSeguimientoApi[], f: FiltrosSeguimiento, orden: OrdenNodos, abiertos: ReadonlySet<string>): FilaNodo[] {
  const cmp = compararNodos(orden);
  if (f.vista === "lineas") {
    return nodos
      .filter((n) => n.ambito === "gml" && coincide(n, f))
      .sort(cmp)
      .map((nodo) => ({ nodo, nivel: 0, tieneHijos: false, abierto: false, contexto: false }));
  }
  const claves = new Set(nodos.map((n) => n.clave));
  const hijos = new Map<string | null, NodoSeguimientoApi[]>();
  for (const n of nodos) {
    const padre = n.padre !== null && claves.has(n.padre) ? n.padre : null;
    const l = hijos.get(padre) ?? [];
    l.push(n);
    hijos.set(padre, l);
  }
  const filtroContenido = f.diagnostico !== null || f.sin_revisar || f.q.trim() !== "";
  const memo = new Map<string, boolean>();
  const alguno = (n: NodoSeguimientoApi): boolean => {
    const v = memo.get(n.clave);
    if (v !== undefined) return v;
    const r = coincide(n, f) || (hijos.get(n.clave) ?? []).some(alguno);
    memo.set(n.clave, r);
    return r;
  };
  const salida: FilaNodo[] = [];
  const recorrer = (n: NodoSeguimientoApi) => {
    if (!alguno(n)) return;
    const propios = [...(hijos.get(n.clave) ?? [])].sort(cmp);
    const esGm = n.ambito === "genero_mundo";
    const lineas = esGm ? propios.filter((h) => h.ambito === "gml") : [];
    const abierto = esGm && (abiertos.has(n.clave) || (filtroContenido && lineas.some((h) => coincide(h, f))));
    salida.push({ nodo: n, nivel: NIVEL[n.ambito], tieneHijos: lineas.length > 0, abierto, contexto: !coincide(n, f) });
    for (const h of propios) {
      if (h.ambito === "gml") {
        if (abierto && coincide(h, f)) salida.push({ nodo: h, nivel: NIVEL.gml, tieneHijos: false, abierto: false, contexto: false });
      } else recorrer(h);
    }
  };
  for (const raiz of [...(hijos.get(null) ?? [])].sort(cmp)) recorrer(raiz);
  return salida;
}

/** Conteo de los chips de diagnóstico con los demás filtros puestos (en «Líneas», solo GML). */
export function conteoDiagnosticos(nodos: readonly NodoSeguimientoApi[], f: FiltrosSeguimiento): Record<Diagnostico, number> {
  const c = Object.fromEntries(DIAGNOSTICOS.map((d) => [d, 0])) as Record<Diagnostico, number>;
  for (const n of nodos) {
    if (f.vista === "lineas" && n.ambito !== "gml") continue;
    if (coincide(n, f, true)) c[n.diagnostico] += 1;
  }
  return c;
}

/** Géneros y mundos para los selectores, de los nodos (los mundos, del nombre del GM: «H · Urbano» → «Urbano»). */
export function opcionesFiltro(nodos: readonly NodoSeguimientoApi[]): { generos: { id: string; nombre: string }[]; mundos: { id: string; nombre: string }[] } {
  const generos = new Map<string, string>();
  const mundos = new Map<string, string>();
  for (const n of nodos) {
    if (n.ambito === "genero" && n.genero_id) generos.set(n.genero_id, n.nombre);
    if (n.ambito === "genero_mundo" && n.mundo_id && !mundos.has(n.mundo_id)) mundos.set(n.mundo_id, n.nombre.split(" · ").slice(1).join(" · ") || n.nombre);
  }
  const lista = (m: Map<string, string>) => [...m].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return { generos: lista(generos), mundos: lista(mundos) };
}

/** Columnas «Δ % {segmento}» de la red [P2]: las mismas y cada tienda con filas propias. */
export function columnasSegmento(s: Pick<SeguimientoApi, "segmento" | "segmentos">): { clave: string; nombre: string }[] {
  if (s.segmento !== "red") return [];
  return s.segmentos.filter((x) => x.clave !== "red").map((x) => ({ clave: x.clave, nombre: x.clave === "mismas" ? "mismas" : x.nombre }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Revisión: columna, modal y historial
// ─────────────────────────────────────────────────────────────────────────────

export const ETIQUETA_ACCION: Record<AccionRevision, string> = { confirmar: "Plan confirmado", ajustar: "Para ajustar" };

export type TextoRevision = { texto: string; detalle: string | null; tono: TonoBadge };

/** La columna «Revisión»: quién y cuándo, «cubierta por {GM}» si es heredada (I7), «Sin revisar» si está en alerta; `null` si no hay nada. */
export function textoRevision(n: { alerta: boolean; revision: RevisionBreveApi | null }): TextoRevision | null {
  const r = n.revision;
  if (r) {
    const quien = `${r.usuario_nombre} · ${fechaCorta(r.created_at)}`;
    if (r.heredada_de) return { texto: `cubierta por ${r.heredada_de.nombre}`, detalle: `${ETIQUETA_ACCION[r.accion]} · ${quien}`, tono: "exito" };
    return { texto: ETIQUETA_ACCION[r.accion], detalle: quien, tono: "exito" };
  }
  if (n.alerta) return { texto: "Sin revisar", detalle: null, tono: "alerta" };
  return null;
}

/** ¿Se puede revisar este nodo en lo que se está viendo? Solo alertas de la red de la referencia por defecto con el año abierto (§5.5). */
export function puedeRevisar(n: NodoSeguimientoApi, s: Pick<SeguimientoApi, "segmento" | "referencia" | "ventana">): boolean {
  return n.alerta && s.segmento === "red" && s.referencia.es_por_defecto && !s.ventana.anio_terminado && s.ventana.hasta_ventana !== null;
}

/** ¿Lleva la columna «Revisión», su contador y el botón «Revisar»? Solo en la red de la referencia por defecto con el año abierto (§4.1): con otra referencia no se revisa nada. */
export function conColumnaRevision(s: Pick<SeguimientoApi, "segmento" | "ventana" | "referencia">): boolean {
  return s.segmento === "red" && s.referencia.es_por_defecto && !s.ventana.anio_terminado;
}

/** Largo de la nota tal como la cuenta el servidor (sin espacios al principio ni al final). */
export const largoNota = (nota: string): number => nota.trim().length;

/** «Confirmar el plan» se habilita con 10 caracteres o más (y 500 como mucho). */
export function puedeConfirmar(nota: string): boolean {
  const n = largoNota(nota);
  return n >= MIN_NOTA_CONFIRMAR && n <= MAX_NOTA;
}

/** El contador de la nota: «4 de 500 caracteres · mínimo 10 para confirmar (faltan 6)». */
export function textoContadorNota(nota: string): string {
  const n = largoNota(nota);
  const falta = MIN_NOTA_CONFIRMAR - n;
  return `${n} de ${MAX_NOTA} caracteres · mínimo ${MIN_NOTA_CONFIRMAR} para confirmar${falta > 0 ? ` (faltan ${falta})` : ""}`;
}

export type EstadoAjustar = { habilitado: boolean; motivo: string | null };

/** «Ajustar» va deshabilitado sin proyección en trabajo del año (M4), con el motivo. */
export function estadoAjustar(s: Pick<SeguimientoApi, "avisos" | "referencia">): EstadoAjustar {
  if (s.avisos.some((a) => a.codigo === "sin_proyeccion_en_trabajo")) {
    return { habilitado: false, motivo: `No hay una proyección en trabajo de ${s.referencia.anio}: crea una copia de la cerrada en Proyección para ajustar el plan.` };
  }
  return { habilitado: true, motivo: null };
}

/** El cuerpo del `POST /api/seguimiento/revisiones` con la ventana y la huella que se están viendo (`revisarSchema`). */
export function cuerpoRevision(a: { s: Pick<SeguimientoApi, "referencia" | "ventana">; nodo: Pick<NodoSeguimientoApi, "ambito" | "clave">; accion: AccionRevision; nota: string }): RevisarCuerpo {
  const nota = a.nota.trim();
  return {
    referencia_id: a.s.referencia.id,
    ambito: a.nodo.ambito,
    clave: a.nodo.clave,
    accion: a.accion,
    ...(nota !== "" ? { nota } : {}),
    hasta_ventana: a.s.ventana.hasta_ventana ?? "",
    huella_cargas: a.s.ventana.huella_cargas,
  };
}

/** Los descendientes en alerta con el mismo diagnóstico, que la revisión de un GM o un género cubre (I7). El total no cubre a nadie. */
export function cubiertos(nodos: readonly NodoSeguimientoApi[], nodo: NodoSeguimientoApi): NodoSeguimientoApi[] {
  if (nodo.ambito !== "genero" && nodo.ambito !== "genero_mundo") return [];
  const bajo = (n: NodoSeguimientoApi): boolean => {
    if (nodo.ambito === "genero") return n.genero_id === nodo.genero_id && (n.ambito === "genero_mundo" || n.ambito === "gml");
    return n.ambito === "gml" && n.genero_id === nodo.genero_id && n.mundo_id === nodo.mundo_id;
  };
  return nodos.filter((n) => bajo(n) && n.alerta && n.diagnostico === nodo.diagnostico);
}

/** «Esta revisión cubre también a 2 líneas de este grupo con el mismo diagnóstico» (I7); `null` si no cubre a nadie. */
export function textoCobertura(nodo: NodoSeguimientoApi, n: number): string | null {
  if (n === 0) return null;
  if (nodo.ambito === "genero_mundo") return `Esta revisión cubre también a ${plural(n, "línea", "líneas")} de este grupo con el mismo diagnóstico.`;
  if (nodo.ambito === "genero") return `Esta revisión cubre también a ${plural(n, "línea o grupo", "líneas o grupos")} de este género con el mismo diagnóstico.`;
  return null;
}

/** Códigos del `POST` que dejan la pantalla desfasada: se ofrece «Volver a cargar» (§4.1). Un `400` se corrige en el formulario; un `503`, reintentando. */
const CODIGOS_RECARGAR = new Set(["datos_cambiados", "sin_alerta", "no_es_por_defecto", "anio_terminado", "sin_proyeccion_en_trabajo", "nodo_no_encontrado", "referencia_no_encontrada"]);

export function ofreceRecargar(codigo: string | null): boolean {
  return codigo !== null && CODIGOS_RECARGAR.has(codigo);
}

const AMBITO_EN_TEXTO: Record<Ambito, string> = { total: "el total", genero: "el género", genero_mundo: "el grupo", gml: "la línea" };

export type FilaHistorial = {
  id: string;
  cuando: string;
  quien: string;
  accion: string;
  nota: string | null;
  ventana: string;
  cifras: string;
  diagnostico: string;
  vigente: boolean;
  /** «De H · Urbano (el grupo), que cubre a esta línea» si la revisión es de otro nodo. */
  deOtro: string | null;
};

/** El historial de revisiones (§4.1): quién, cuándo, acción, nota, ventana y cifras de la foto; la vigente marcada. */
export function filasHistorial(revisiones: readonly RevisionApi[], nodo?: { ambito: Ambito; clave: string }): FilaHistorial[] {
  return revisiones.map((r) => ({
    id: r.id,
    cuando: fechaCorta(r.created_at),
    quien: r.usuario_nombre,
    accion: ETIQUETA_ACCION[r.accion],
    nota: r.nota,
    ventana: textoMeses(r.foto.meses.length > 0 ? r.foto.meses : [r.hasta_ventana.slice(0, 7)]),
    cifras: `Plan ${unidades(r.foto.plan_ventana)} u · real ${unidades(r.foto.real_ventana)} u · ${porcentaje(r.foto.desvio_plan_pct)} · ritmo ${unidades(r.foto.ritmo_ventana)} u`,
    diagnostico: ETIQUETA_DIAGNOSTICO[r.diagnostico],
    vigente: r.vigente,
    deOtro: nodo && (r.ambito !== nodo.ambito || r.clave !== nodo.clave) ? `De ${r.nombre} (${AMBITO_EN_TEXTO[r.ambito]}), que la cubre con el mismo diagnóstico` : null,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. Detalle de un GML
// ─────────────────────────────────────────────────────────────────────────────

export const ETIQUETA_TIPO_TIENDA: Record<PorTiendaApi["tipo"], string> = { mismas: "Mismas", nueva: "Nueva", cierre: "Cierra", fuera: "Fuera del plan" };

/** «vs año anterior» de una tienda: el porcentaje o, si no estuvo abierta en los dos periodos, «no comparable: cerró el {fecha}» o «no comparable: abrió el {fecha}» (I2, §4.1). El cierre manda: es lo que la deja fuera de la ventana. */
export function textoVsAnteriorTienda(t: Pick<PorTiendaApi, "comparable" | "vs_anterior_pct" | "fecha_apertura" | "fecha_cierre">): string {
  if (t.comparable) return porcentaje(t.vs_anterior_pct);
  if (t.fecha_cierre) return `no comparable: cerró el ${fechaCorta(t.fecha_cierre)}`;
  if (t.fecha_apertura) return `no comparable: abrió el ${fechaCorta(t.fecha_apertura)}`;
  return "no comparable";
}

/** Participación (porcentaje de 0 a 100): «15.7 %». */
export function textoParticipacion(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  return `${(Math.round(pct * 10) / 10).toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}
