import type { TonoBadge } from "@/components/ui/badge";
import { plural } from "@/lib/formato";
import type { AvisoEscritura, BloquePlanApi, ClaseLaminaEscrituraApi, EstadoEscritura, LaminaPlanApi, LoteMesaApi, PlanEscrituraApi, TandaPlanApi } from "@/lib/mesa/tipos-api";
import { RUTA_API_MESA, u } from "./vista";

/**
 * Escritura de lo aprobado en la proyección (ficha 07j E2, §4.7, §4.3 y §3.5): helpers puros de la vista previa, las tandas, la adopción, el
 * historial y los badges de la lista. Sin I/O ni React: la pantalla (`escritura-mesa.tsx`) solo pinta lo que sale de aquí.
 */

// ─── Rutas ───

export const URL_SIMULAR = `${RUTA_API_MESA}/escritura/simular`;
export const URL_ESCRIBIR = `${RUTA_API_MESA}/escritura`;
export const URL_ADOPTAR = `${RUTA_API_MESA}/escritura/adoptar`;
export const urlEscrituras = (proyeccionId: string): string => `${RUTA_API_MESA}/escrituras?proyeccion=${encodeURIComponent(proyeccionId)}`;
export const urlDeshacer = (loteId: string): string => `${RUTA_API_MESA}/lotes/${encodeURIComponent(loteId)}/deshacer`;
export const enlaceProyeccion = (proyeccionId: string): string => `/planificacion/proyeccion?proyeccion=${encodeURIComponent(proyeccionId)}`;

// ─── Badges de la lista (§4.3) ───

export type ChipEscritura = { texto: string; tono: TonoBadge };

/** «Escrita» / «Adoptada» / «Escrita otra versión» (y «Deriva» si la API la da); nada si no se escribió o no hay proyección. */
export function badgeEscritura(e: EstadoEscritura | null | undefined): ChipEscritura | null {
  switch (e) {
    case "escrita":
      return { texto: "Escrita", tono: "exito" };
    case "adoptada":
      return { texto: "Adoptada", tono: "marca" };
    case "escrita_otra_version":
      return { texto: "Escrita otra versión", tono: "aviso" };
    case "deriva":
      return { texto: "Deriva", tono: "alerta" };
    default:
      return null;
  }
}

// ─── Qué se simula ───

/** «Escribir en Vector2» de una lámina: solo esa (el servidor añade las ya escritas, §5.8). «Escribir todas las aprobadas pendientes»: `pendientes`. */
export type AlcanceEscritura = { tipo: "pendientes" } | { tipo: "lamina"; laminaId: string; titulo: string };

export const cuerpoSimular = (proyeccionId: string, a: AlcanceEscritura) => ({ proyeccion_id: proyeccionId, laminas: a.tipo === "pendientes" ? ("pendientes" as const) : [a.laminaId] });

export const tituloDialogo = (a: AlcanceEscritura): string => (a.tipo === "pendientes" ? "Escribir todas las aprobadas pendientes" : `Escribir en Vector2 · ${a.titulo}`);

/** Una lámina aprobada con proyección en trabajo se puede escribir (también en el año de solo lectura, §3 I12). */
export const puedeEscribirLamina = (a: { aprobada: boolean; proyeccionId: string | null }): boolean => a.aprobada && a.proyeccionId !== null;

// ─── La vista previa, en el orden de §4.7 ───

const esEscribible = (c: ClaseLaminaEscrituraApi): boolean => c === "nueva" || c === "cambiada";
const tieneManual = (l: Pick<LaminaPlanApi, "manual">): boolean => l.manual.propias > 0 || l.manual.mesa_copiada > 0 || l.manual.ajenas.length > 0;

export type SeccionesPlan = {
  /** Ya escritas o adoptadas con la decisión vigente que dan 0 filas distintas (§5.8). */
  sinCambios: LaminaPlanApi[];
  /** Ya escritas que dan filas distintas: se listan y no se reescriben. */
  deriva: LaminaPlanApi[];
  nuevas: LaminaPlanApi[];
  cambiadas: LaminaPlanApi[];
  adoptables: LaminaPlanApi[];
  /** Nuevas o cambiadas con cifras fijadas a mano (propias, copiadas o ajenas). */
  conManual: LaminaPlanApi[];
  /** Con avisos o con algún bloque que no se escribe por [D7]. */
  conAvisos: LaminaPlanApi[];
  rechazadas: LaminaPlanApi[];
};

export function seccionesPlan(p: Pick<PlanEscrituraApi, "laminas">): SeccionesPlan {
  const de = (c: ClaseLaminaEscrituraApi) => p.laminas.filter((l) => l.clase === c);
  return {
    sinCambios: de("sin_cambios"),
    deriva: de("deriva"),
    nuevas: de("nueva"),
    cambiadas: de("cambiada"),
    adoptables: de("adoptable"),
    conManual: p.laminas.filter((l) => esEscribible(l.clase) && tieneManual(l)),
    conAvisos: p.laminas.filter((l) => l.clase !== "rechazada" && (l.avisos.length > 0 || l.bloques.some((b) => !b.escribe))),
    rechazadas: de("rechazada"),
  };
}

/** «N láminas ya escritas · 0 filas distintas» (verde) o, con deriva, cuántas filas distintas suman. */
export function textoNoCambio(s: Pick<SeccionesPlan, "sinCambios" | "deriva">): { texto: string; ok: boolean } {
  const n = s.sinCambios.length + s.deriva.length;
  const filas = s.deriva.reduce((t, l) => t + l.filas_distintas, 0);
  return { texto: `${plural(n, "lámina ya escrita", "láminas ya escritas")} · ${plural(filas, "fila distinta", "filas distintas")}`, ok: filas === 0 };
}

export const textoAdoptables = (n: number): string =>
  `${plural(n, "lámina ya está escrita", "láminas ya están escritas")} a mano igual que lo aprobado (±1 u por fila).`;

/** «2026 · tiendas actuales», «2026 · R511 Tienda Nueva», «2027 · R512 Benavides». */
export function etiquetaBloque(b: Pick<BloquePlanApi, "anio" | "tienda_id" | "apertura">, tiendas: Readonly<Record<string, string>>): string {
  if (b.tienda_id === null) return `${b.anio} · tiendas actuales`;
  const nombre = tiendas[b.tienda_id] ?? (b.apertura ? "apertura" : "tienda nueva");
  return `${b.anio} · ${nombre}`;
}

/** Nombres de tienda para los bloques: las aperturas de las opciones («R512 Benavides»). */
export const nombresTiendas = (aperturas: readonly { tienda_id: string; codigo: string; nombre: string }[]): Record<string, string> =>
  Object.fromEntries(aperturas.map((a) => [a.tienda_id, `${a.codigo} ${a.nombre}`.trim()]));

/** «{Y}: fuente Vector2 sin cambios, no se toca» por cada bloque con `escribe = false` [D7]. */
export const textoNoSeToca = (b: Pick<BloquePlanApi, "anio" | "tienda_id" | "apertura">, tiendas: Readonly<Record<string, string>>): string =>
  b.tienda_id === null ? `${b.anio}: fuente Vector2 sin cambios, no se toca.` : `${etiquetaBloque(b, tiendas)}: sin ajuste y sin cambios en Vector2, no se toca.`;

export const TEXTO_AVISO: Record<AvisoEscritura, string> = {
  mix_sin_fila: "Alguna agrupación con mix no tiene filas en la proyección: su parte se repartió entre las que sí tienen.",
  mix_sin_filas_validas: "Ninguna agrupación con mix tiene filas: se repartió según lo vigente de las filas que hay.",
  menor_que_vendido: "Lo aprobado es menor que lo ya vendido: esas filas quedan en lo real.",
  pesos_redistribuidos: "Un GML desactivado o mal clasificado pasó su parte a los demás GML de la lámina.",
  cambios_sin_aprobar: "Se escribe la aprobación vigente: los ajustes guardados después no están aprobados.",
};

export const ETIQUETA_CLASE: Record<ClaseLaminaEscrituraApi, string> = {
  nueva: "Nueva",
  cambiada: "Cambiada",
  sin_cambios: "Sin cambios",
  adoptable: "Adoptable",
  deriva: "Deriva",
  rechazada: "Rechazada",
};

/** Lo que cambió de una lámina ya escrita: con qué versión se escribió y cuál se escribe ahora. */
export const textoVersiones = (l: Pick<LaminaPlanApi, "version" | "escrita_con_version">): string =>
  l.escrita_con_version === null ? `aprobación v${l.version}` : `escrita con la v${l.escrita_con_version} · ahora v${l.version}`;

/** Antes → después de un bloque (con «no se toca» si [D7]). */
export const textoAntesDespues = (b: Pick<BloquePlanApi, "antes" | "despues" | "escribe">): string => (b.escribe ? `${u(b.antes)} → ${u(b.despues)}` : `${u(b.antes)} (no se toca)`);

// ─── Cifras fijadas a mano [D4] ───

export function textoManual(l: Pick<LaminaPlanApi, "manual">): string[] {
  const t: string[] = [];
  if (l.manual.propias > 0) t.push(`${plural(l.manual.propias, "fila tuya", "filas tuyas")} (se sobrescriben con la confirmación general)`);
  if (l.manual.mesa_copiada > 0) t.push(`${plural(l.manual.mesa_copiada, "fila escrita", "filas escritas")} por la mesa en la proyección de origen (se sobrescriben con la confirmación general)`);
  if (l.manual.ajenas.length > 0) t.push(l.manual.ajenas.map((a) => `${plural(a.filas, "fila", "filas")} de ${a.nombre} (${u(a.unidades)} u)`).join(" · "));
  return t;
}

export const filasAjenas = (l: Pick<LaminaPlanApi, "manual">): number => l.manual.ajenas.reduce((t, a) => t + a.filas, 0);

export const textoCasillaAjenas = (l: Pick<LaminaPlanApi, "manual">): string =>
  `Sobrescribir las ${filasAjenas(l)} filas de ${l.manual.ajenas.map((a) => a.nombre).join(" y ")}`;

export const TEXTO_OMITIDA_AJENO = "Omitida: tiene cifras fijadas por otra persona. Solo un admin puede sobrescribirlas; el resto de las láminas sigue.";

/**
 * Qué se manda en `sobrescribir_manual` de una lámina (o `null` si se omite): con filas ajenas, solo el admin y con la casilla marcada (`todas`);
 * el planner nunca las manda (el servidor ya las deja fuera de las tandas). Con filas propias o copiadas, `propias`; si no, `no`.
 */
export function sobrescribirDe(l: Pick<LaminaPlanApi, "manual" | "omitida_manual_ajeno">, esAdmin: boolean, marcadas: ReadonlySet<string>, id: string): "no" | "propias" | "todas" | null {
  if (l.omitida_manual_ajeno) return null;
  if (l.manual.ajenas.length > 0) return esAdmin && marcadas.has(id) ? "todas" : null;
  return l.manual.propias > 0 || l.manual.mesa_copiada > 0 ? "propias" : "no";
}

// ─── Tandas (§5.7 paso 7) ───

export type CuerpoEscribir = {
  confirmacion_id: string;
  lote_id: string;
  proyeccion_id: string;
  huella_simulacion: string;
  laminas: { lamina_id: string; decision_id: string; sobrescribir_manual: "no" | "propias" | "todas" }[];
  gml_ids: string[];
  /** La huella de cada GML de cada lámina de la tanda (la vista previa la trae en `unidades[].huella`). */
  huellas: { lamina_id: string; gml_id: string; huella: string }[];
  confirmo: true;
  nota: null;
};

export type TandaEscritura = { indice: number; registros: number; titulos: string[]; cuerpo: CuerpoEscribir };

/**
 * Arma una petición por tanda con su `lote_id` y el mismo `confirmacion_id` (el reintento reusa los mismos ids: la base responde `repetido`).
 * Las láminas omitidas (ajenas sin la casilla del admin) salen de la tanda con sus GML; una tanda que queda vacía no se manda.
 */
export function tandasAEscribir(
  p: Pick<PlanEscrituraApi, "laminas" | "tandas" | "huella_simulacion" | "puede_sobrescribir_ajeno" | "proyeccion">,
  marcadas: ReadonlySet<string>,
  ids: { confirmacion: string; nuevoId: () => string }
): TandaEscritura[] {
  const porId = new Map(p.laminas.map((l) => [l.lamina_id, l]));
  const salida: TandaEscritura[] = [];
  p.tandas.forEach((t: TandaPlanApi) => {
    const laminas: CuerpoEscribir["laminas"] = [];
    for (const id of t.laminas) {
      const l = porId.get(id);
      if (!l || !esEscribible(l.clase)) continue;
      const s = sobrescribirDe(l, p.puede_sobrescribir_ajeno, marcadas, id);
      if (s !== null) laminas.push({ lamina_id: id, decision_id: l.decision_id, sobrescribir_manual: s });
    }
    if (laminas.length === 0) return;
    const incluidas = new Set(laminas.map((l) => l.lamina_id));
    const unidades = (t.unidades ?? []).filter((x) => incluidas.has(x.lamina_id));
    const registros = t.unidades ? unidades.reduce((s, x) => s + x.registros, 0) : t.registros;
    salida.push({
      indice: salida.length,
      registros,
      titulos: laminas.map((l) => porId.get(l.lamina_id)?.titulo ?? l.lamina_id),
      cuerpo: {
        confirmacion_id: ids.confirmacion,
        lote_id: ids.nuevoId(),
        proyeccion_id: p.proyeccion.id,
        huella_simulacion: p.huella_simulacion,
        laminas,
        gml_ids: [...new Set(unidades.map((x) => x.gml_id))].sort(),
        huellas: unidades.map((x) => ({ lamina_id: x.lamina_id, gml_id: x.gml_id, huella: x.huella ?? "" })),
        confirmo: true,
        nota: null,
      },
    });
  });
  return salida;
}

export function textoBotonEscribir(t: readonly Pick<TandaEscritura, "registros" | "cuerpo">[]): string {
  const laminas = new Set(t.flatMap((x) => x.cuerpo.laminas.map((l) => l.lamina_id))).size;
  const registros = t.reduce((s, x) => s + x.registros, 0);
  return `Escribir ${plural(laminas, "lámina", "láminas")} (${plural(registros, "registro", "registros")}${t.length > 1 ? ` en ${t.length} tandas` : ""})`;
}

export const textoProgreso = (hechas: number, total: number): string => `Tanda ${Math.min(hechas + 1, total)} de ${total}…`;

/** Las láminas de las tandas que no llegaron a escribirse (para «Reintentar lo pendiente»). */
export const laminasPendientes = (t: readonly TandaEscritura[], desde: number): string[] => [...new Set(t.slice(desde).flatMap((x) => x.titulos))];

export const TEXTO_FLUJO = "El flujo y las compras cambian cuando cierres esta proyección en Proyección.";
export const TEXTO_REVISE = "Revisé el antes y el después";

// ─── Adopción (§5.9) ───

/** «Adoptar todas»: todas las adoptables de la simulación con la `huella_adopcion`. `null` si no hay. */
export function cuerpoAdoptar(p: Pick<PlanEscrituraApi, "laminas" | "huella_adopcion" | "proyeccion">, ids: { confirmacion: string; lote: string }) {
  const adoptables = p.laminas.filter((l) => l.clase === "adoptable");
  if (adoptables.length === 0 || p.huella_adopcion === null) return null;
  return {
    confirmacion_id: ids.confirmacion,
    lote_id: ids.lote,
    proyeccion_id: p.proyeccion.id,
    huella_simulacion: p.huella_adopcion,
    laminas: adoptables.map((l) => ({ lamina_id: l.lamina_id, decision_id: l.decision_id })),
  };
}

// ─── Historial (§4.7 «Después») ───

export const ETIQUETA_TIPO_LOTE: Record<LoteMesaApi["tipo"], string> = { mesa: "Escritura de la mesa", revertir_mesa: "Deshacer" };

const ETIQUETA_RESULTADO: Record<string, string> = {
  escrita: "escrita",
  adoptada: "adoptada",
  deshecha: "deshecha",
  omitida: "omitida",
  revertida: "revertida",
  cambiada_despues: "cambiada después",
};
export const etiquetaResultado = (r: string): string => ETIQUETA_RESULTADO[r] ?? r.replace(/_/g, " ");

/** Solo un lote `mesa` que no se deshizo se puede deshacer, y solo una vez. */
export const puedeDeshacer = (l: Pick<LoteMesaApi, "tipo" | "deshecho">): boolean => l.tipo === "mesa" && !l.deshecho;

export function textoLaminasLote(l: Pick<LoteMesaApi, "laminas">): string {
  const porResultado = new Map<string, number>();
  for (const x of l.laminas) porResultado.set(x.resultado, (porResultado.get(x.resultado) ?? 0) + 1);
  if (porResultado.size === 0) return "sin láminas";
  return [...porResultado].map(([r, n]) => `${plural(n, "lámina", "láminas")} ${etiquetaResultado(r)}`).join(" · ");
}

export const cuerpoDeshacer = (ids: { lote: string; confirmacion: string }) => ({ lote_id: ids.lote, confirmacion_id: ids.confirmacion, simular: false });

export const textoConfirmarDeshacer = (l: Pick<LoteMesaApi, "laminas" | "created_at">, fecha: string): string =>
  `Se restaura lo que había antes de la escritura del ${fecha} (${textoLaminasLote(l)}). Lo que alguien cambió después en Por línea se conserva y queda marcado «cambiada después».`;

// ─── Errores y resumen (§3.5) ───

/** Códigos tras los que la vista previa ya no vale: «No se escribió nada: vuelve a simular». */
const CODIGOS_RESIMULAR = new Set(["datos_cambiaron", "filas_cambiaron", "cambio_concurrente", "simulacion_distinta", "decision_no_vigente", "no_adoptable", "lote_ajeno", "proyeccion_desactualizada"]);
export const pideResimular = (codigo: string | null): boolean => codigo !== null && CODIGOS_RESIMULAR.has(codigo);

/** La proyección dejó de estar en trabajo: no hay nada que reintentar ahí. */
export const proyeccionPerdida = (codigo: string | null): boolean => codigo === "proyeccion_no_editable" || codigo === "proyeccion_no_encontrada";

const ETIQUETA_RESUMEN: Record<string, string> = {
  laminas: "láminas",
  registros: "registros",
  tiendas: "totales de tienda",
  escritas: "escritas",
  adoptadas: "adoptadas",
  omitidas: "omitidas",
  restaurados: "restaurados",
  cambiada_despues: "cambiados después",
  unidades: "unidades",
};

/** El `resumen` que devuelve la base (un objeto de conteos), en una línea; `null` si no trae conteos. */
export function textoResumen(resumen: unknown): string | null {
  if (!resumen || typeof resumen !== "object" || Array.isArray(resumen)) return null;
  const partes = Object.entries(resumen as Record<string, unknown>)
    .filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]))
    .map(([k, v]) => `${ETIQUETA_RESUMEN[k] ?? k.replace(/_/g, " ")}: ${u(v)}`);
  return partes.length > 0 ? partes.join(" · ") : null;
}

/** Resumen de una escritura terminada: cuántos lotes y, si la base los da, sus conteos sumados. */
export function textoEscrituraTerminada(respuestas: readonly unknown[]): string {
  const sumas: Record<string, number> = {};
  let repetidos = 0;
  for (const r of respuestas) {
    if (!r || typeof r !== "object") continue;
    const o = r as { repetido?: unknown; resumen?: unknown };
    if (o.repetido === true) repetidos++;
    if (o.resumen && typeof o.resumen === "object" && !Array.isArray(o.resumen))
      for (const [k, v] of Object.entries(o.resumen as Record<string, unknown>)) if (typeof v === "number" && Number.isFinite(v)) sumas[k] = (sumas[k] ?? 0) + v;
  }
  const detalle = textoResumen(sumas);
  const lotes = `Escritura terminada: ${plural(respuestas.length, "lote", "lotes")}${repetidos > 0 ? ` (${plural(repetidos, "ya estaba aplicado", "ya estaban aplicados")})` : ""}.`;
  return detalle ? `${lotes} ${detalle}.` : lotes;
}
