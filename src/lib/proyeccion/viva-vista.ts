import { formatearNumero } from "@/lib/formato";
import type { ProyeccionApi } from "./tipos-api";
import type { EstadoDecisionApi, FotoApi, GrupoEventoApi, OrigenProyeccionFlujoApi, SaludApi, TipoEventoApi } from "./tipos-viva";
import { corteAtrasado, ETIQUETA_TIPO_FOTO, tipoFotoDe } from "./viva-reglas";

/**
 * 07k (E1, T2'): lo que las pantallas dicen de la proyección viva y de sus fotos. PURO y sin React: lo usan Proyección, Fotos, Flujo, Huecos,
 * Seguimiento (07i) y el tablero de dirección (M14), y lo prueba `tests/proyeccion.viva-vista.test.ts`. Ninguna regla de negocio vive aquí: qué
 * proyección lee Compras lo decide el servidor (`viva.ts`); aquí solo se traduce a texto lo que la API ya respondió.
 */

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"] as const;
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"] as const;
const PERIODO = /^(\d{4})-(\d{2})/;

/** `2026-11` o `2026-11-01` → `nov-26` (la forma corta de la ficha 07k); `—` si no es un mes. */
export function mesCorto(periodo: string | null | undefined): string {
  const m = periodo ? PERIODO.exec(periodo) : null;
  if (!m) return "—";
  return `${MESES[Number(m[2]) - 1] ?? "?"}-${m[1].slice(2)}`;
}

/** `2026-11` → `noviembre`. */
export function nombreMesLargo(periodo: string): string {
  const m = PERIODO.exec(periodo);
  return m ? (MESES_LARGOS[Number(m[2]) - 1] ?? "?") : "—";
}

/** Unidades con signo: `+16,717`, `−2,000` (signo menos tipográfico, como el resto de la pantalla) o `0`. */
export function conSigno(n: number): string {
  const r = Math.round(n);
  if (r === 0) return "0";
  return `${r > 0 ? "+" : "−"}${formatearNumero(Math.abs(r))}`;
}

// ─── Viva y fotos ───

/** ¿Es una foto (solo lectura para siempre)? */
export const esFoto = (p: { foto_motivo?: string | null } | null | undefined): boolean => Boolean(p?.foto_motivo);

/** Los cuatro tipos que ve Javier (la cerrada anterior es «Mensual»); `null` si no es una foto. */
export function etiquetaTipoFoto(motivo: string | null | undefined): string | null {
  const t = tipoFotoDe(motivo);
  return t ? ETIQUETA_TIPO_FOTO[t] : null;
}

/** «Proyección 2026–2027 · datos hasta set-26» (título de la cabecera de la viva). */
export function tituloViva(p: Pick<ProyeccionApi, "anio_en_curso" | "anio_siguiente" | "hasta_periodo">): string {
  return `Proyección ${p.anio_en_curso}–${p.anio_siguiente} · datos hasta ${mesCorto(p.hasta_periodo)}`;
}

/**
 * La línea de cambios de la cabecera (§4.1): «Desde la foto de nov-26: 2026 +16,717 u · 2027 +64,440 u». Si la foto de referencia todavía no
 * existe (R6), la viva no cambió desde que se publicó ese mes. `null` sin meses publicados.
 */
export function textoCambiosDesdeFoto(foto: { periodo: string; es_la_viva: boolean } | null, cambios: readonly { anio: number; delta_u: number }[]): string | null {
  if (foto === null) return null;
  const mes = mesCorto(foto.periodo);
  if (foto.es_la_viva) return `Sin cambios desde que se publicó ${mes}.`;
  const conCambio = cambios.filter((c) => Math.round(c.delta_u) !== 0);
  if (conCambio.length === 0) return `Sin cambios desde la foto de ${mes}.`;
  return `Desde la foto de ${mes}: ${conCambio.map((c) => `${c.anio} ${conSigno(c.delta_u)} u`).join(" · ")}`;
}

/**
 * El aviso de la cabecera cuando el último cálculo de la viva no terminó (`calculo_incompleto`). Con foto de referencia de `k'`, Compras lee esa
 * foto (R14). Sin ella (`es_la_viva` o sin meses publicados) no hay foto que leer y Compras sigue con la viva tal como quedó (R6): hay que decirlo,
 * porque lo que ve puede estar a medio guardar.
 */
export function textoCalculoIncompleto(foto: { periodo: string; es_la_viva: boolean } | null): string {
  if (foto && !foto.es_la_viva) return `El último cálculo no terminó: mientras tanto Compras lee la foto de ${mesCorto(foto.periodo)}. Recalcula para completarlo.`;
  return "El último cálculo no terminó y no hay foto de referencia: Compras sigue leyendo esta proyección, que puede estar a medio guardar. Recalcula para completarlo.";
}

/** Los meses que pasan a reales al avanzar el corte: los posteriores a `hasta` hasta `kPrima`, en orden (`aaaa-mm`). Vacío si no hay atraso. */
export function mesesQuePasanAReales(hasta: string, kPrima: string | null): string[] {
  if (kPrima === null || !corteAtrasado(hasta, kPrima)) return [];
  const salida: string[] = [];
  let [a, m] = [Number(hasta.slice(0, 4)), Number(hasta.slice(5, 7))];
  for (let i = 0; i < 24; i++) {
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
    const p = `${a}-${String(m).padStart(2, "0")}`;
    if (p > kPrima) break;
    salida.push(p);
  }
  return salida;
}

/** «oct y nov», «oct, nov y dic», «nov». */
export function listaDeMeses(meses: readonly string[]): string {
  const nombres = meses.map((p) => MESES[Number(p.slice(5, 7)) - 1] ?? "?");
  if (nombres.length <= 1) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/** Botón principal de la viva: «Actualizar con la venta hasta nov-26»; `null` si el corte ya está al día. */
export function etiquetaAvanzarCorte(hasta: string, kPrima: string | null): string | null {
  return kPrima !== null && corteAtrasado(hasta, kPrima) ? `Actualizar con la venta hasta ${mesCorto(kPrima)}` : null;
}

/** La frase del modal de «Avanzar el corte» (§4.1): qué pasa, en una línea. */
export function fraseAvanzarCorte(hasta: string, kPrima: string | null): string {
  const meses = mesesQuePasanAReales(hasta, kPrima);
  const reales = meses.length === 0 ? "Los meses publicados pasan a reales" : `${listaDeMeses(meses)} ${meses.length === 1 ? "pasa" : "pasan"} a real${meses.length === 1 ? "" : "es"}`;
  return `${reales.charAt(0).toUpperCase()}${reales.slice(1)}; lo no decidido recalcula su propuesta; lo decidido no cambia.`;
}

/** Totales vigentes por año de una proyección (`resumen.totales`), ordenados por año. */
export function totalesPorAnio(resumen: Pick<ProyeccionApi, "resumen">["resumen"] | null | undefined): { anio: number; total: number }[] {
  const t = resumen?.totales;
  if (!t) return [];
  return Object.entries(t)
    .map(([anio, v]) => ({ anio: Number(anio), total: Number(v?.total) }))
    .filter((x) => Number.isInteger(x.anio) && Number.isFinite(x.total))
    .sort((a, b) => a.anio - b.anio);
}

export type FilaResumenAvance = { anio: number; antes: number | null; despues: number | null; delta: number };

/** El resumen al terminar el avance del corte: por año, el total antes y después y su Δ (lo decidido no cambia: la Δ es de lo no decidido y los meses). */
export function resumenAvance(antes: Pick<ProyeccionApi, "resumen">["resumen"] | null | undefined, despues: Pick<ProyeccionApi, "resumen">["resumen"] | null | undefined): FilaResumenAvance[] {
  const a = new Map(totalesPorAnio(antes).map((x) => [x.anio, x.total]));
  const d = new Map(totalesPorAnio(despues).map((x) => [x.anio, x.total]));
  return [...new Set([...a.keys(), ...d.keys()])]
    .sort((x, y) => x - y)
    .map((anio) => ({ anio, antes: a.get(anio) ?? null, despues: d.get(anio) ?? null, delta: Math.round((d.get(anio) ?? 0) - (a.get(anio) ?? 0)) }));
}

/** Δ por año entre una foto y la viva (columna «Δ frente a la viva» de Fotos): viva − foto. */
export function deltaFrenteALaViva(foto: Pick<FotoApi, "totales">, viva: { anio: number; total: number }[] | null): Map<number, number> {
  const salida = new Map<number, number>();
  if (viva === null) return salida;
  const v = new Map(viva.map((x) => [x.anio, x.total]));
  for (const t of foto.totales) if (v.has(t.anio)) salida.set(t.anio, Math.round((v.get(t.anio) ?? 0) - t.total));
  return salida;
}

/** «Automática» o el nombre de quien la tomó, con la fecha corta. */
export function quienTomoFoto(f: Pick<FotoApi, "foto_por_nombre" | "foto_tomada_at">, fecha: (iso: string) => string): string {
  return `${f.foto_por_nombre || "Automática"} · ${fecha(f.foto_tomada_at)}`;
}

/** Nota de la cerrada anterior (§4.2: «incluye la cerrada del 7-nov, con su nota»). */
export const NOTA_CERRADA_ANTERIOR = "Era la proyección cerrada que usaba Compras antes de la proyección viva.";

// ─── Salud (cinco chips) ───

/**
 * A dónde lleva cada chip de salud: la regla única vive en `salud-destino.ts` (el servidor arma con ella el `enlace` de la API). La pantalla de
 * Proyección usa el destino para quedarse en la misma página; las demás pantallas, el `enlace` que ya trae la API.
 */
export { destinoChipSalud, enlaceDeDestino, type DestinoChip } from "./salud-destino";

const AYUDA_CODIGO: Record<string, string> = {
  filas_sin_decidir: "filas con propuesta sin decidir",
  revision_cola_larga: "filas de cola larga para revisión",
  tiendas_sin_decidir: "tiendas nuevas sin total decidido",
  filas_bajo_vendido: "filas decididas por debajo de lo ya vendido",
  meses_descuadrados: "registros cuyos meses no suman su total",
  calculo_incompleto: "el último cálculo no terminó",
  crecimientos_sin_aprobar: "crecimientos sin aprobar",
  crecimientos_cambiados: "crecimientos que cambiaron después de calcular",
  bloqueos_nino: "factor del Niño sin resolver",
  metodo_viejo: "calculada con un método anterior",
  laminas_sin_escribir: "láminas aprobadas en la mesa sin escribir",
  desactualizada: "hay datos nuevos: falta recalcular",
  corte_atrasado: "hay venta publicada más nueva que sus datos",
};

/** Texto del chip: «Filas sin decidir · 12». */
export function textoChipSalud(s: Pick<SaludApi, "texto" | "cuantas">): string {
  return s.cuantas !== null && s.cuantas > 0 ? `${s.texto} · ${formatearNumero(s.cuantas)}` : s.texto;
}

/** La ayuda del chip (al pasar el cursor y para el lector de pantalla): qué lo compone, en palabras. */
export function ayudaChipSalud(s: Pick<SaludApi, "codigos">): string {
  return s.codigos.map((c) => AYUDA_CODIGO[c] ?? c.replace(/_/g, " ")).join("; ");
}

// ─── Origen de la demanda en Flujo, Huecos y Compras (§4.4) ───

type OrigenTexto = Pick<OrigenProyeccionFlujoApi, "nombre" | "fuente" | "motivo_foto" | "hasta_periodo" | "actualizada_at" | "foto_referencia" | "cambio_vs_foto_u">;

/** La fecha de Lima (`aaaa-mm-dd`) de un instante: la pantalla la calcula una vez (`useState(() => fechaLima(new Date()))`). */
export function fechaLima(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/**
 * Cuándo, en palabras cortas y en hora de Lima: «hoy 20:12», «ayer 09:05» o «03-dic 18:40». `hoy` es la fecha de Lima (`aaaa-mm-dd`) que la
 * pantalla calcula una vez; así la función sigue siendo pura.
 */
export function momentoCorto(iso: string | null | undefined, hoy: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const fecha = fechaLima(d);
  const hora = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  if (fecha === hoy) return `hoy ${hora}`;
  const ayer = new Date(`${hoy}T12:00:00Z`);
  ayer.setUTCDate(ayer.getUTCDate() - 1);
  if (fecha === ayer.toISOString().slice(0, 10)) return `ayer ${hora}`;
  return `${fecha.slice(8, 10)}-${MESES[Number(fecha.slice(5, 7)) - 1]} ${hora}`;
}

/**
 * La línea de origen (§4.4), siempre visible: «Proyección 2026–2027 · datos hasta set-26 · actualizada hoy 20:12 · 2027 +64,440 u desde la foto de
 * nov-26». Antes del paso a la viva (`cerrada_transicion`) dice lo de siempre: «Proyección cerrada «…» · datos hasta …».
 */
export function textoOrigenProyeccion(o: OrigenTexto, hoy: string): string {
  if (o.fuente === "cerrada_transicion") return `Proyección cerrada «${o.nombre}» · datos hasta ${mesCorto(o.hasta_periodo)}`;
  if (o.fuente === "foto_referencia") return `${o.nombre} · foto de ${mesCorto(o.foto_referencia?.periodo ?? o.hasta_periodo)} · datos hasta ${mesCorto(o.hasta_periodo)}`;
  const piezas = [o.nombre, `datos hasta ${mesCorto(o.hasta_periodo)}`];
  if (o.actualizada_at) piezas.push(`actualizada ${momentoCorto(o.actualizada_at, hoy)}`);
  const cambios = o.cambio_vs_foto_u.filter((c) => Math.round(c.delta_u) !== 0);
  if (o.foto_referencia && cambios.length > 0) piezas.push(`${cambios.map((c) => `${c.anio} ${conSigno(c.delta_u)} u`).join(" · ")} desde la foto de ${mesCorto(o.foto_referencia.periodo)}`);
  return piezas.join(" · ");
}

/** Banda ámbar cuando el Flujo lee la foto porque la viva se está recalculando (R14); `null` si lee la viva o la cerrada. */
export function bandaFotoEnUso(o: Pick<OrigenProyeccionFlujoApi, "fuente" | "motivo_foto" | "foto_referencia">): string | null {
  if (o.fuente !== "foto_referencia") return null;
  const mes = mesCorto(o.foto_referencia?.periodo ?? null);
  return o.motivo_foto === "calculo_incompleto"
    ? `El último recálculo de la proyección no terminó: ves la foto de ${mes} hasta que se complete.`
    : `La proyección se está recalculando: ves la foto de ${mes}.`;
}

/**
 * Banda de «Meses que no suman» (barato, §4.4): para quien planifica, con el conteo; el comprador solo sabe que Planificación tiene pendientes
 * (decisión 113: sin detalle ni enlaces). `null` si todo suma o antes del paso (la cerrada ya pasó su cierre).
 */
export function bandaMesesNoSuman(o: Pick<OrigenProyeccionFlujoApi, "fuente" | "salud_barata">, planifica: boolean): string | null {
  if (o.fuente === "cerrada_transicion" || o.salud_barata.meses_descuadrados <= 0) return null;
  if (!planifica) return "Planificación tiene pendientes en la proyección.";
  const n = o.salud_barata.meses_descuadrados;
  return `${formatearNumero(n)} ${n === 1 ? "registro de la proyección tiene meses que no suman" : "registros de la proyección tienen meses que no suman"} su total: las cifras mensuales del flujo pueden no cuadrar con el año.`;
}

/** Texto de la insignia «Cambió» de una fila (Δ u del horizonte frente a la foto) y su ayuda; `null` si no cambió. */
export function selloCambio(delta: number | undefined, foto: { periodo: string } | null): { texto: string; ayuda: string } | null {
  if (delta === undefined || Math.round(delta) === 0) return null;
  const desde = foto ? `la foto de ${mesCorto(foto.periodo)}` : "la foto de referencia";
  return { texto: `Cambió ${conSigno(delta)} u`, ayuda: `La demanda del horizonte cambió ${conSigno(delta)} u desde ${desde}.` };
}

export const AYUDA_SIN_DECIDIR = "La proyección todavía propone esta fila sin que nadie la haya decidido: la cifra puede moverse.";

// ─── Errores nuevos de 07k (409 y 410) ───

/**
 * Qué se puede hacer ante los códigos nuevos de 07k. El mensaje es siempre el del servidor (`MENSAJES_VIVA`); aquí solo la salida: volver a la
 * viva (una foto es de solo lectura), guardar una foto (cerrar y archivar se retiraron) o volver a leer (ya está al día, otro la cambió).
 */
export type AccionViva = "volver_a_la_viva" | "guardar_foto" | "recargar" | null;

export function accionDeCodigoViva(codigo: string | null): AccionViva {
  switch (codigo) {
    case "retirada":
    case "una_sola_viva":
      return "guardar_foto";
    case "no_se_elimina":
    case "no_es_viva":
      return "volver_a_la_viva";
    case "ya_al_dia":
    case "sin_viva":
    case "hasta_periodo_sin_cargar":
    case "hasta_fuera_de_rango":
      return "recargar";
    default:
      return null;
  }
}

export const ETIQUETA_ACCION_VIVA: Record<Exclude<AccionViva, null>, string> = {
  volver_a_la_viva: "Volver a la viva",
  guardar_foto: "Guardar foto",
  recargar: "Actualizar pantalla",
};

/** Los topes de «Guardar foto» (los mismos de `guardarFotoSchema`; aquí sin zod para no cargarlo en el navegador; una prueba los compara). */
export const MAX_NOMBRE_FOTO = 60;
export const MAX_NOTA_FOTO = 300;

/** El nombre que se propone al guardar una foto a mano: «Foto 08-12-2026». El servidor exige 1 a 60 caracteres y nombre único en el año. */
export function nombreFotoPorDefecto(hoy: string): string {
  return `Foto ${hoy.slice(8, 10)}-${hoy.slice(5, 7)}-${hoy.slice(0, 4)}`;
}

// ─── Eventos (E2a): la tabla única de etiquetas ───

/**
 * Cómo se nombra cada tipo de evento en la pantalla («Último cambio: … · decisión», el Historial y el detalle de fila). Una sola tabla: la cabecera, el
 * panel de Historial y el detalle de fila la usan (§12.1, punto 3).
 */
export const ETIQUETA_TIPO_EVENTO: Record<TipoEventoApi, string> = {
  decision: "decisión",
  decision_tienda: "decisión de tienda",
  ia: "propuesta IA aceptada",
  aplicar_curva: "curva aplicada",
  parametros: "parámetros",
  recalcular: "recálculo",
  avanzar_corte: "corte avanzado",
  lote_aprobacion: "aprobación en bloque",
  lote_cola_larga: "cola larga",
  lote_mesa: "mesa de decisión",
  deshacer: "deshacer",
  foto: "foto",
  cambio_de_anio: "cambio de año",
  paso_a_viva: "paso a la viva",
};

/** La etiqueta de un tipo; un tipo desconocido se muestra con espacios en vez de guiones bajos. */
export function etiquetaTipoEvento(tipo: string): string {
  return (ETIQUETA_TIPO_EVENTO as Record<string, string>)[tipo] ?? tipo.replace(/_/g, " ");
}

/** Los chips del filtro del Historial (§12.5.2): «Todos» es sin grupo. */
export const ETIQUETA_GRUPO_EVENTO: Record<GrupoEventoApi, string> = { decisiones: "Decisiones", lotes: "Lotes", calculo: "Cálculo", fotos: "Fotos" };

const numeroRampa = (n: number): string => n.toLocaleString("es-PE", { maximumFractionDigits: 2 });

/**
 * «Rampa 0.7 · 0.85 · 1 → 1 · 1 · 1» (decisión 438; decimales con punto, como el resto de la app). Sin la rampa de antes: «Rampa → 1 · 1 · 1»; si no cambió (`despues = null`): «Rampa 0.7 · 0.85 · 1
 * (sin cambio)». `null` si el evento no trae rampa.
 */
export function textoRampaEvento(rampa: { antes: readonly number[] | null; despues: readonly number[] | null } | null): string | null {
  if (rampa === null) return null;
  const lista = (r: readonly number[]) => r.map(numeroRampa).join(" · ");
  if (rampa.despues === null) return rampa.antes ? `Rampa ${lista(rampa.antes)} (sin cambio)` : null;
  return rampa.antes ? `Rampa ${lista(rampa.antes)} → ${lista(rampa.despues)}` : `Rampa → ${lista(rampa.despues)}`;
}

/** Cómo estaba decidido un lado de un cambio (§12.5.4): «Propuesta aceptada», «A mano», «Escalada» o «Sin decidir». */
export function comoDecidido(e: Pick<EstadoDecisionApi, "origen" | "decidido">): string {
  if (e.decidido === null || e.origen === null) return "Sin decidir";
  if (e.origen === "propuesta") return "Propuesta aceptada";
  if (e.origen === "escalada") return "Escalada";
  return "A mano";
}
