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

/**
 * Cuerpo de `POST /escritura/simular`. `incluirDeriva`: las láminas en «Deriva» que quien escribe marcó para reescribir (van a las tandas); la MISMA
 * lista viaja después en cada tanda de `POST /escritura` (entra en la huella del lote).
 */
export const cuerpoSimular = (proyeccionId: string, a: AlcanceEscritura, incluirDeriva: readonly string[] = []) => ({
  proyeccion_id: proyeccionId,
  laminas: a.tipo === "pendientes" ? ("pendientes" as const) : [a.laminaId],
  incluir_deriva: listaDeriva(incluirDeriva),
});

/** Las láminas de «Deriva» marcadas, sin repetidos y en orden fijo (así el cuerpo y la huella no dependen del orden en que se marcaron). */
export const listaDeriva = (ids: Iterable<string>): string[] => [...new Set(ids)].sort();

export const tituloDialogo = (a: AlcanceEscritura): string => (a.tipo === "pendientes" ? "Escribir todas las aprobadas pendientes" : `Escribir en Vector2 · ${a.titulo}`);

/** Una lámina aprobada con proyección en trabajo se puede escribir (también en el año de solo lectura, §3 I12). */
export const puedeEscribirLamina = (a: { aprobada: boolean; proyeccionId: string | null }): boolean => a.aprobada && a.proyeccionId !== null;

// ─── La vista previa, en el orden de §4.7 ───

const esEscribible = (c: ClaseLaminaEscrituraApi): boolean => c === "nueva" || c === "cambiada";
/** ¿Va a las tandas? Nuevas y cambiadas siempre; las de «Deriva», solo si se marcaron (`incluir_deriva`). */
const vaALasTandas = (l: Pick<LaminaPlanApi, "lamina_id" | "clase">, incluirDeriva: ReadonlySet<string>): boolean =>
  esEscribible(l.clase) || (l.clase === "deriva" && incluirDeriva.has(l.lamina_id));
const tieneManual = (l: Pick<LaminaPlanApi, "manual">): boolean => l.manual.propias > 0 || l.manual.mesa_copiada > 0 || l.manual.ajenas.length > 0;

export type SeccionesPlan = {
  /** Ya escritas o adoptadas con la decisión vigente que dan 0 filas distintas (§5.8). */
  sinCambios: LaminaPlanApi[];
  /** Ya escritas que dan filas distintas: se listan y solo se reescriben las que se marcan (`incluir_deriva`). */
  deriva: LaminaPlanApi[];
  nuevas: LaminaPlanApi[];
  cambiadas: LaminaPlanApi[];
  adoptables: LaminaPlanApi[];
  /** Nuevas, cambiadas o de «Deriva» marcadas con cifras fijadas a mano (propias, copiadas o ajenas). */
  conManual: LaminaPlanApi[];
  /** Con avisos, con algún bloque que no se escribe por [D7] o con la base de `Y+1` que se fija en su vigente. */
  conAvisos: LaminaPlanApi[];
  rechazadas: LaminaPlanApi[];
};

export function seccionesPlan(p: Pick<PlanEscrituraApi, "laminas">, incluirDeriva: ReadonlySet<string> = new Set()): SeccionesPlan {
  const de = (c: ClaseLaminaEscrituraApi) => p.laminas.filter((l) => l.clase === c);
  return {
    sinCambios: de("sin_cambios"),
    deriva: de("deriva"),
    nuevas: de("nueva"),
    cambiadas: de("cambiada"),
    adoptables: de("adoptable"),
    conManual: p.laminas.filter((l) => vaALasTandas(l, incluirDeriva) && tieneManual(l)),
    conAvisos: p.laminas.filter((l) => l.clase !== "rechazada" && (l.avisos.length > 0 || l.bloques.some((b) => !b.escribe || b.fija_vigente === true))),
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

/** Antes → después de un bloque (con «no se toca» si [D7] y «se fija lo vigente de hoy» si la base de `Y+1` se fija sin cambiar la cifra). */
export const textoAntesDespues = (b: Pick<BloquePlanApi, "antes" | "despues" | "escribe" | "fija_vigente">): string =>
  b.fija_vigente === true ? `${u(b.antes)} (${TEXTO_FIJA_VIGENTE})` : b.escribe ? `${u(b.antes)} → ${u(b.despues)}` : `${u(b.antes)} (no se toca)`;

export const TEXTO_FIJA_VIGENTE = "se fija lo vigente de hoy";

/** La base de `Y+1` que [D7] no escribiría pero se fija porque `Y` sí se escribe (`fija_vigente`): la cifra no cambia. */
export const textoFijaVigente = (b: Pick<BloquePlanApi, "anio">): string =>
  `${b.anio}: ${TEXTO_FIJA_VIGENTE} (la cifra no cambia; así escribir ${b.anio - 1} no la mueve).`;

// ─── «Deriva» (§4.7.1 y §5.8) ───

export const TEXTO_DERIVA =
  "Estas láminas ya escritas no coinciden con lo aprobado: alguien cambió filas después en Por línea o la proyección se recalculó. Sin marcar no se tocan; marca las que quieras reescribir con lo aprobado.";

export const textoCasillaDeriva = (l: Pick<LaminaPlanApi, "titulo">): string => `Reescribir ${l.titulo} con lo aprobado`;

/** «escrita con la v2 · 5 filas distintas». */
export const textoDetalleDeriva = (l: Pick<LaminaPlanApi, "version" | "escrita_con_version" | "filas_distintas">): string =>
  `${textoVersiones(l)} · ${plural(l.filas_distintas, "fila distinta", "filas distintas")}`;

/** Un planner no reescribe una lámina en «Deriva» con cifras fijadas por otra persona ([D4]): sigue omitida aunque la marque. */
export const TEXTO_DERIVA_AJENA = "Tiene cifras fijadas por otra persona: solo un admin puede reescribirla.";

// ─── Rechazos ───

export const TEXTO_LAMINA_DESACTUALIZADA = "La lámina cambió de GML después de aprobarse: vuelve a aprobarla.";

/** El texto del rechazo de una lámina en la vista previa (`lamina_desactualizada` con el texto propio de la pantalla). */
export function textoRechazo(l: Pick<LaminaPlanApi, "rechazo">): string {
  if (l.rechazo?.codigo === "lamina_desactualizada") return TEXTO_LAMINA_DESACTUALIZADA;
  return l.rechazo?.mensaje ?? "no se puede escribir.";
}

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
  /** Las láminas de «Deriva» marcadas: la misma lista que se simuló, igual en todas las tandas. */
  incluir_deriva: string[];
  confirmo: true;
  nota: null;
};

export type TandaEscritura = { indice: number; registros: number; titulos: string[]; cuerpo: CuerpoEscribir };

/**
 * Arma una petición por tanda con su `lote_id` y el mismo `confirmacion_id` (el reintento reusa los mismos ids: la base responde `repetido`).
 * Las láminas omitidas (ajenas sin la casilla del admin) salen de la tanda con sus GML; una tanda que queda vacía no se manda. `incluirDeriva` es la
 * lista con la que se simuló `p`: las láminas de «Deriva» marcadas van a las tandas y la lista viaja igual en todas.
 */
export function tandasAEscribir(
  p: Pick<PlanEscrituraApi, "laminas" | "tandas" | "huella_simulacion" | "puede_sobrescribir_ajeno" | "proyeccion">,
  marcadas: ReadonlySet<string>,
  ids: { confirmacion: string; nuevoId: () => string },
  incluirDeriva: readonly string[] = []
): TandaEscritura[] {
  const porId = new Map(p.laminas.map((l) => [l.lamina_id, l]));
  const deriva = listaDeriva(incluirDeriva);
  const conDeriva = new Set(deriva);
  const salida: TandaEscritura[] = [];
  p.tandas.forEach((t: TandaPlanApi) => {
    const laminas: CuerpoEscribir["laminas"] = [];
    for (const id of t.laminas) {
      const l = porId.get(id);
      if (!l || !vaALasTandas(l, conDeriva)) continue;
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
        incluir_deriva: [...deriva],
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
/** 07k §4.6: tras escribir en la proyección VIVA, el Flujo y las compras ya leen las cifras (no hay que cerrar nada). */
export const TEXTO_FLUJO_VIVA = "Listo: el Flujo y las compras ya leen estas cifras.";

/** Destino de la escritura de la mesa, como lo trae `GET /api/mesa` (`es_viva` y `anio_en_curso` son aditivos de 07k). */
export type DestinoEscrituraMesa = { id: string; nombre: string; anio_en_curso?: number; es_viva?: boolean };

/** Lo que dice la mesa al terminar de escribir: con la viva, que el Flujo ya lee las cifras; antes del paso, que cambian al cerrar. */
export const textoFlujoTrasEscribir = (destino: Pick<DestinoEscrituraMesa, "es_viva">): string => (destino.es_viva ? TEXTO_FLUJO_VIVA : TEXTO_FLUJO);

/**
 * La línea del destino en la barra de escritura (§4.6). Con la viva, sin selector: «Escribe en: Proyección 2026–2027» (`anio` = el de la mesa si
 * la API no trae el de la proyección). Antes del paso, lo de siempre: «Destino: <nombre>».
 */
export function textoDestinoEscritura(destino: DestinoEscrituraMesa, anio: number, aprobadasSinEscribir: number): string {
  const sinEscribir = `${plural(aprobadasSinEscribir, "aprobada sin escribir", "aprobadas sin escribir")} en este grupo`;
  if (destino.es_viva) {
    const y = destino.anio_en_curso ?? anio;
    return `Escribe en: Proyección ${y}–${y + 1} · ${sinEscribir}`;
  }
  return `Destino: ${destino.nombre} · ${sinEscribir}`;
}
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
  escrita_parcial: "escrita a medias",
  sin_cambios: "sin cambios",
  omitida_manual_ajeno: "omitida (cifras de otra persona)",
  lamina_desactualizada: "desactualizada",
  adoptada: "adoptada",
  deshecha: "deshecha",
  omitida: "omitida",
  revertida: "revertida",
  cambiada_despues: "cambiada después",
};
export const etiquetaResultado = (r: string): string => ETIQUETA_RESULTADO[r] ?? r.replace(/_/g, " ");

/**
 * Una escritura del historial: las tandas (lotes) que mandó una misma confirmación (`confirmacion_id`), o los lotes de un mismo «Deshacer». El
 * historial ofrece «Deshacer» por ESCRITURA y no por lote: el servidor deshace juntas todas sus tandas, de la última a la primera.
 */
export type EscrituraHistorial = {
  clave: string;
  tipo: LoteMesaApi["tipo"];
  /** El lote con que se pide «Deshacer» (la tanda más reciente; el servidor añade las demás de la misma confirmación). */
  lote_id: string;
  lotes: LoteMesaApi[];
  tandas: number;
  /** Todas sus tandas ya se deshicieron. */
  deshecho: boolean;
  /** Algunas tandas se deshicieron y otras no (un deshacer que se cortó a medias): «Deshacer» termina el resto. */
  deshecho_en_parte: boolean;
  created_at: string;
  usuario_nombre: string | null;
  /** Los conteos de primer nivel de los `resumen` de sus lotes, sumados. */
  resumen: Record<string, number>;
  /** Por lámina, la línea de la tanda más reciente en que aparece (una lámina repartida en dos tandas queda con su `escrita`). */
  laminas: LoteMesaApi["laminas"];
};

function sumaConteos(resumenes: readonly unknown[]): Record<string, number> {
  const sumas: Record<string, number> = {};
  for (const r of resumenes) {
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    for (const [k, v] of Object.entries(r as Record<string, unknown>)) if (typeof v === "number" && Number.isFinite(v)) sumas[k] = (sumas[k] ?? 0) + v;
  }
  return sumas;
}

/** Agrupa los lotes del historial (más reciente primero) por escritura (`tipo` y `confirmacion_id`), conservando ese orden. */
export function agruparEscrituras(lotes: readonly LoteMesaApi[]): EscrituraHistorial[] {
  const grupos = new Map<string, LoteMesaApi[]>();
  for (const l of lotes) {
    const k = `${l.tipo}|${l.confirmacion_id}`;
    const g = grupos.get(k);
    if (g) g.push(l);
    else grupos.set(k, [l]);
  }
  return [...grupos].map(([clave, ls]) => {
    const primero = ls[0];
    const vistas = new Set<string>();
    const laminas: LoteMesaApi["laminas"] = [];
    for (const l of ls)
      for (const x of l.laminas) {
        if (vistas.has(x.lamina_id)) continue;
        vistas.add(x.lamina_id);
        laminas.push(x);
      }
    laminas.sort((a, b) => (a.lamina_id < b.lamina_id ? -1 : a.lamina_id > b.lamina_id ? 1 : 0));
    const deshechas = ls.filter((l) => l.deshecho).length;
    return {
      clave,
      tipo: primero.tipo,
      lote_id: primero.id,
      lotes: ls,
      tandas: ls.length,
      deshecho: deshechas === ls.length,
      deshecho_en_parte: deshechas > 0 && deshechas < ls.length,
      created_at: primero.created_at,
      usuario_nombre: primero.usuario_nombre,
      resumen: sumaConteos(ls.map((l) => l.resumen)),
      laminas,
    };
  });
}

/** Solo una escritura de la mesa con alguna tanda sin deshacer se puede deshacer (una vez: se deshacen todas juntas). */
export const puedeDeshacer = (l: Pick<EscrituraHistorial, "tipo" | "deshecho">): boolean => l.tipo === "mesa" && !l.deshecho;

export const textoTandas = (n: number): string => `${n} tandas`;

export const TEXTO_DESHECHA_EN_PARTE = "Deshecha en parte: un «Deshacer» anterior no terminó. Deshacer otra vez devuelve las tandas que faltan.";

export function textoLaminasLote(l: Pick<LoteMesaApi, "laminas">): string {
  const porResultado = new Map<string, number>();
  for (const x of l.laminas) porResultado.set(x.resultado, (porResultado.get(x.resultado) ?? 0) + 1);
  if (porResultado.size === 0) return "sin láminas";
  return [...porResultado].map(([r, n]) => `${plural(n, "lámina", "láminas")} ${etiquetaResultado(r)}`).join(" · ");
}

/** Nombre de una lámina del historial: el título que manda la API (cualquier grupo), el de la mesa cargada o, en último caso, su id. */
export const nombreLaminaHistorial = (x: Pick<LoteMesaApi["laminas"][number], "lamina_id" | "titulo">, titulos: Readonly<Record<string, string>>): string =>
  x.titulo ?? titulos[x.lamina_id] ?? x.lamina_id;

/** Un lote con láminas `escrita_parcial`: la tanda que completaba sus GML no llegó (siguen pendientes). */
export const lotesConParcial = (l: Pick<LoteMesaApi, "laminas">): number => l.laminas.filter((x) => x.resultado === "escrita_parcial").length;

export const TEXTO_ESCRITA_PARCIAL = "Escrita a medias: faltó la tanda con el resto de sus GML. Sigue pendiente; vuelve a escribirla para completarla.";

export const cuerpoDeshacer = (ids: { lote: string; confirmacion: string }, simular = false) => ({ lote_id: ids.lote, confirmacion_id: ids.confirmacion, simular });

/** La vista previa del deshacer (`simular: true`): `200 { simulado, tandas, registros, cambiadas_despues, filas_inactivas, tiendas }`. */
export type VistaPreviaDeshacer = { tandas?: number; registros: number; cambiadas_despues: number; filas_inactivas: number; tiendas: number };

const conteo = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Lee la respuesta de la vista previa del deshacer; `null` si no es una vista previa. */
export function leerVistaPreviaDeshacer(r: unknown): VistaPreviaDeshacer | null {
  if (!r || typeof r !== "object" || (r as { simulado?: unknown }).simulado !== true) return null;
  const o = r as Record<string, unknown>;
  return {
    ...(conteo(o.tandas) > 0 ? { tandas: conteo(o.tandas) } : {}),
    registros: conteo(o.registros),
    cambiadas_despues: conteo(o.cambiadas_despues),
    filas_inactivas: conteo(o.filas_inactivas),
    tiendas: conteo(o.tiendas),
  };
}

/** «Se restauran 40 registros y 2 totales de tienda. 3 filas cambiadas después se conservan. 2 filas ya no están activas: no se restauran.» */
export function textoVistaPreviaDeshacer(v: VistaPreviaDeshacer): string {
  const verbo = v.registros === 1 && v.tiendas === 0 ? "restaura" : "restauran";
  const partes = [`Se ${verbo} ${plural(v.registros, "registro", "registros")}${v.tiendas > 0 ? ` y ${plural(v.tiendas, "total de tienda", "totales de tienda")}` : ""}.`];
  if ((v.tandas ?? 0) > 1) partes.unshift(`Se deshacen juntas las ${v.tandas} tandas de esta escritura, de la última a la primera.`);
  if (v.cambiadas_despues > 0) partes.push(`${plural(v.cambiadas_despues, "fila cambiada", "filas cambiadas")} después se ${v.cambiadas_despues === 1 ? "conserva" : "conservan"} («cambiada después»).`);
  if (v.filas_inactivas > 0) partes.push(`${plural(v.filas_inactivas, "fila ya no está activa", "filas ya no están activas")}: no se ${v.filas_inactivas === 1 ? "restaura" : "restauran"}.`);
  return partes.join(" ");
}

export const textoConfirmarDeshacer = (l: Pick<LoteMesaApi, "laminas" | "created_at"> & { tandas?: number }, fecha: string): string =>
  `Se restaura lo que había antes de la escritura del ${fecha} (${textoLaminasLote(l)}${(l.tandas ?? 1) > 1 ? `, en ${l.tandas} tandas que se deshacen juntas` : ""}). Lo que alguien cambió después en Por línea se conserva y queda marcado «cambiada después».`;

// ─── Errores y resumen (§3.5) ───

/** Códigos tras los que la vista previa ya no vale: «No se escribió nada: vuelve a simular». */
const CODIGOS_RESIMULAR = new Set(["lamina_desactualizada", "datos_cambiaron", "filas_cambiaron", "cambio_concurrente", "simulacion_distinta", "decision_no_vigente", "no_adoptable", "lote_ajeno", "proyeccion_desactualizada"]);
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
