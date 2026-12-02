import { createHash } from "node:crypto";
import { errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import { leerFilasConAnios, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import type { AnioDb, FilaConAnios } from "@/lib/proyeccion/persistencia";
import { falla, listo, proyeccionOr404, type Salida } from "@/lib/proyeccion/servicio-base";
import { aplicarDecisionMesa, leerEstadoLaminas, leerFotoDecision, leerLaminas, leerVersionesLamina, leerVinculos, type LaminaDb, type VinculoDb } from "./consultas";
import { aprobacionVigente, fotoDe } from "./decisiones";
import {
  armarTandas,
  clasificarManual,
  claseLamina,
  diffConVigente,
  estadoEscrituraDe,
  MENSAJES_ESCRITURA,
  payloadAdopcion,
  planLamina,
  registrosQueCambian,
  traducirCodigoMesa,
  type AvisoEscritura,
  type BloquePlan,
  type ClaseLaminaEscritura,
  type CodigoRechazoMesa,
  type GmlLamina,
  type RegistroEscritura,
} from "./escritura";
import type { AdoptarCuerpo, SimularEscrituraCuerpo } from "./esquemas";
import { mezclaMundos } from "./laminas";
import { db, fallaBase, fallaInterna, leerCtx, versionDe, type ActorMesa } from "./servicio";
import { historialApi, leerEscrituras, type LoteMesaApi } from "./servicio-escritura";

/**
 * Simulación y adopción de la escritura de la mesa (07j E2, §3.2, §5.7 a §5.9). Lee los hechos con `supabaseAdmin()` (vía `servicio.ts`/`consultas.ts`),
 * aplica las reglas puras de `escritura.ts` y, al adoptar, llama `aplicar_decision_mesa` con un lote `mesa` de solo líneas de lámina.
 */

const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
const porTexto = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const MENSAJES_RECHAZO: Record<CodigoRechazoMesa, string> = {
  lamina_por_resolver: "mezcla GML de dos mundos sin resolver: divídela o marca el GML mal clasificado antes de escribirla.",
  vector2_cambio: "Vector2 cambió desde que se aprobó con fuente Vector2: vuelve a aprobarla.",
  sin_filas: "no tiene filas en la proyección donde escribir lo aprobado.",
  bloques_distintos: "las tiendas de la proyección no son las de la mesa.",
  sin_aprobacion: "no tiene una aprobación vigente.",
};

// ─── Contrato de la simulación (para la pantalla) ───

export type LaminaPlanApi = {
  lamina_id: string;
  titulo: string;
  clase: ClaseLaminaEscritura;
  /** Aprobación vigente que se escribiría (id y versión). */
  decision_id: string;
  version: number;
  /** Versión con que ya se escribió o adoptó en esta proyección (`null` si nunca). */
  escrita_con_version: number | null;
  rechazo: { codigo: CodigoRechazoMesa; mensaje: string } | null;
  avisos: AvisoEscritura[];
  bloques: BloquePlan[];
  /** Registros que cambian (los que se escribirían). */
  registros_a_escribir: number;
  /** Registros con más de ±1 u de diferencia con lo aprobado (§5.8). */
  filas_distintas: number;
  manual: { propias: number; mesa_copiada: number; ajenas: { nombre: string; filas: number; unidades: number }[] };
  /** Planner con filas ajenas: la lámina queda «omitida: tiene cifras fijadas por otra persona». */
  omitida_manual_ajeno: boolean;
  valor_siguiente: number;
  huella: string;
};

export type PlanEscrituraApi = {
  proyeccion: { id: string; nombre: string; calculado_at: string | null };
  anio: number;
  laminas: LaminaPlanApi[];
  resumen: Record<ClaseLaminaEscritura, number>;
  tandas: { laminas: string[]; registros: number }[];
  /** Hay un GML de más de 2 000 registros: esa lámina no se puede escribir de una vez. */
  excede: { lamina_id: string; gml_id: string; registros: number } | null;
  huella_simulacion: string;
  /** Huella de TODAS las adoptables: la que manda «Adoptar todas» en `huella_simulacion`. */
  huella_adopcion: string | null;
  puede_sobrescribir_ajeno: boolean;
};

// ─── Hechos ───

type Evaluada = {
  api: LaminaPlanApi;
  lectura: { id: string; updated_at_esperado: string }[];
  gml: { gml_id: string; filas: number }[];
  cambianPorGml: Map<string, number>;
};

type Evaluacion = { p: ProyeccionDb; Y: number; laminas: Evaluada[] };

function registroDe(f: FilaConAnios, a: AnioDb): RegistroEscritura {
  const [, , , ag = ""] = f.clave.split("|");
  return {
    id: a.id,
    fila_id: f.id,
    clave: f.clave,
    gml_id: f.gml_id,
    agrupacion_marca_id: ag,
    tienda_id: f.tienda_id,
    anio: a.anio,
    vendido: Number(a.vendido ?? 0),
    propuesto: a.propuesto === null ? null : Number(a.propuesto),
    decidido: a.decidido === null ? null : Number(a.decidido),
    vigente: Number(a.decidido ?? a.propuesto ?? 0),
    origen: a.origen,
    decision_lote_id: a.decision_lote_id,
    decision_ia_fila_id: a.decision_ia_fila_id,
    decidido_por_id: a.decidido_por_id,
    decidido_por_nombre: a.decidido_por_nombre,
    decidido_at: a.decidido_at,
    nota: a.nota,
    updated_at: a.updated_at,
  };
}

async function proyeccionEditable(id: string): Promise<Salida<ProyeccionDb>> {
  const p = await proyeccionOr404(db(), id);
  if (p.respuesta) return p;
  if (p.data.estado !== "en_trabajo" || p.data.activo === false) return falla(errorConCodigo(MENSAJES_ESCRITURA.proyeccion_no_editable, 409, "proyeccion_no_editable"));
  if (!p.data.calculado_at) return falla(errorConCodigo("La proyección todavía no se calculó: calcúlala antes de escribir la mesa.", 409, "datos_cambiaron"));
  return p;
}

/** Evalúa las láminas pedidas (o todas las aprobadas) más las ya escritas en la proyección (§5.8). */
async function evaluar(proyeccionId: string, pedidas: readonly string[] | "pendientes", actor: ActorMesa): Promise<Salida<Evaluacion>> {
  const d = db();
  const p = await proyeccionEditable(proyeccionId);
  if (p.respuesta) return p;
  const Y = p.data.anio_en_curso;
  const ctx = await leerCtx(Y);
  if (ctx.respuesta) return ctx;
  const [laminas, estados, escrituras] = await Promise.all([leerLaminas(d), leerEstadoLaminas(d, { anio: Y, lamina_ids: null }), leerEscrituras(d, p.data.id)]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (estados.error) return fallaBase(estados.error, "leer el estado de las láminas");
  if (!estados.data) return fallaInterna("leer el estado de las láminas");
  if (escrituras.respuesta) return escrituras;
  const activas = new Map<string, LaminaDb>(laminas.data.filter((l) => l.activo).map((l) => [l.id, l]));
  const conAprobacion = new Set(estados.data.filter((e) => e.aprobacion).map((e) => e.lamina_id));

  // La versión escrita por lámina (líneas `escrita`/`adoptada` de lotes `mesa` no deshechos).
  const lineasPorLamina = new Map<string, { lote_id: string; lamina_id: string; decision_lamina_id: string | null; resultado: string; created_at: string }[]>();
  for (const l of escrituras.data.lineas) {
    const dec = l.decisiones_lamina;
    if (!dec || dec.anio !== Y) continue;
    lineasPorLamina.set(dec.lamina_id, [...(lineasPorLamina.get(dec.lamina_id) ?? []), { lote_id: l.lote_id, lamina_id: dec.lamina_id, decision_lamina_id: String(dec.version), resultado: l.resultado, created_at: l.created_at }]);
  }
  const escritaCon = new Map<string, number>();
  for (const [lam, ls] of lineasPorLamina) {
    const e = estadoEscrituraDe(ls, escrituras.data.deshechos, null);
    if (e.decision_lamina_id !== null) escritaCon.set(lam, Number(e.decision_lamina_id));
  }
  const base = pedidas === "pendientes" ? [...conAprobacion] : pedidas;
  const ids = [...new Set([...base, ...escritaCon.keys()])].filter((id) => activas.has(id) && conAprobacion.has(id)).sort(porTexto);

  const vinc = await leerVinculos(d, ids);
  if (vinc.error) return fallaBase(vinc.error, "leer los GML de las láminas");
  const vincPorLamina = new Map<string, VinculoDb[]>();
  for (const v of vinc.data) vincPorLamina.set(v.lamina_id, [...(vincPorLamina.get(v.lamina_id) ?? []), v]);
  const gmlIds = [...new Set(vinc.data.map((v) => v.gml_id))].sort(porTexto);
  const filas = gmlIds.length > 0 ? await leerFilasConAnios(d, p.data.id, { columnas: "decision", gmlIds, soloActivas: true }) : { data: [] as FilaConAnios[], error: null };
  if (filas.error) return fallaBase(filas.error, "leer las filas de la proyección");
  const filasPorGml = new Map<string, number>();
  const regsPorGml = new Map<string, RegistroEscritura[]>();
  for (const f of filas.data) {
    filasPorGml.set(f.gml_id, (filasPorGml.get(f.gml_id) ?? 0) + 1);
    for (const a of f.proyeccion_fila_anios) {
      if (!a.activo || (a.anio !== Y && a.anio !== Y + 1)) continue;
      regsPorGml.set(f.gml_id, [...(regsPorGml.get(f.gml_id) ?? []), registroDe(f, a)]);
    }
  }
  const nodos = new Map(ctx.data.maestros.nodos.map((n) => [n.id, n]));

  const salida: Evaluada[] = [];
  for (const id of ids) {
    const lamina = activas.get(id);
    if (!lamina) continue;
    const vers = await leerVersionesLamina(d, id, Y);
    if (vers.error) return fallaBase(vers.error, "leer las versiones de la lámina");
    const versiones = vers.data.map(versionDe);
    const ap = aprobacionVigente(versiones);
    if (!ap || !ap.d_cierre || !ap.d_siguiente) continue;
    const f = await leerFotoDecision(d, ap.id);
    if (f.error) return fallaBase(f.error, "leer la foto de la aprobación");
    const foto = fotoDe(f.data);
    if (!foto) return fallaInterna("leer la foto de la aprobación");
    const vs = vincPorLamina.get(id) ?? [];
    const gml: GmlLamina[] = vs.map((v) => ({
      gml_id: v.gml_id,
      rol: v.rol === "mal_clasificado" ? "mal_clasificado" : "propio",
      destino_gml_id: v.destino_gml_id,
      mundo_id: nodos.get(v.gml_id)?.mundo_id ?? null,
      activo: v.activo && nodos.get(v.gml_id)?.activo !== false,
    }));
    const registros = gml.flatMap((g) => regsPorGml.get(g.gml_id) ?? []);
    const plan = planLamina({
      lamina_id: id,
      bloques: ctx.data.tiendas.bloquesEscritura,
      gml,
      mundosMezclados: mezclaMundos(lamina.es_otras, gml.map((g) => ({ rol: g.rol, mundo_id: g.mundo_id ?? "", activo: g.activo }))),
      aprobacion: { id: ap.id, version: ap.version, d_cierre: ap.d_cierre, d_siguiente: ap.d_siguiente, tiendas: ap.tiendas, mix: ap.mix },
      foto,
      registros,
      ajustesPosteriores: versiones.some((v) => v.tipo === "ajustes" && v.version > ap.version),
    });
    const autores = new Set(vers.data.filter((x) => x.tipo === "aprobacion" && x.perfil_id).map((x) => x.perfil_id as string));
    const manual = clasificarManual(registros, plan.objetivos, actor.id, autores);
    const distintas = diffConVigente(registros, plan.objetivos);
    const cambian = registrosQueCambian(registros, plan.objetivos);
    const version = escritaCon.get(id) ?? null;
    const clase = claseLamina({ plan, distintas: distintas.length, escritaCon: version === null ? null : String(version), vigenteId: String(ap.version) });
    const lectura = registros
      .filter((r) => plan.objetivos.has(r.id))
      .map((r) => ({ id: r.id, updated_at_esperado: r.updated_at }))
      .sort((a, b) => porTexto(a.id, b.id));
    const cambianPorGml = new Map<string, number>();
    for (const r of cambian) cambianPorGml.set(r.gml_id, (cambianPorGml.get(r.gml_id) ?? 0) + 1);
    const huella = sha256(JSON.stringify([id, ap.id, clase, distintas.length, lectura.map((x) => [x.id, x.updated_at_esperado, plan.objetivos.get(x.id)])]));
    salida.push({
      api: {
        lamina_id: id,
        titulo: lamina.titulo,
        clase,
        decision_id: ap.id,
        version: ap.version,
        escrita_con_version: version,
        rechazo: plan.rechazo ? { codigo: plan.rechazo, mensaje: `${lamina.titulo}: ${MENSAJES_RECHAZO[plan.rechazo]}` } : null,
        avisos: plan.avisos,
        bloques: plan.bloques,
        registros_a_escribir: cambian.length,
        filas_distintas: distintas.length,
        manual: { propias: manual.propias, mesa_copiada: manual.mesa_copiada, ajenas: manual.ajenas.map((a) => ({ nombre: a.nombre, filas: a.filas, unidades: a.unidades })) },
        omitida_manual_ajeno: actor.rol !== "admin" && manual.ajenas.length > 0,
        valor_siguiente: ap.d_siguiente.valor,
        huella,
      },
      lectura,
      gml: [...new Set(gml.map((g) => g.gml_id))].sort(porTexto).map((g) => ({ gml_id: g, filas: filasPorGml.get(g) ?? 0 })),
      cambianPorGml,
    });
  }
  return listo({ p: p.data, Y, laminas: salida });
}

const huellaDe = (ls: readonly Pick<LaminaPlanApi, "huella">[]): string => sha256(ls.map((l) => l.huella).sort().join("|"));

export async function simularEscritura(cuerpo: SimularEscrituraCuerpo, actor: ActorMesa): Promise<Salida<PlanEscrituraApi>> {
  const e = await evaluar(cuerpo.proyeccion_id, cuerpo.laminas, actor);
  if (e.respuesta) return e;
  const laminas = e.data.laminas.map((x) => x.api);
  const resumen: Record<ClaseLaminaEscritura, number> = { nueva: 0, cambiada: 0, sin_cambios: 0, adoptable: 0, deriva: 0, rechazada: 0 };
  for (const l of laminas) resumen[l.clase]++;
  const aEscribir = e.data.laminas.filter((x) => (x.api.clase === "nueva" || x.api.clase === "cambiada") && !x.api.omitida_manual_ajeno);
  const t = armarTandas(aEscribir.flatMap((x) => [...x.cambianPorGml].sort((a, b) => porTexto(a[0], b[0])).map(([gml_id, registros]) => ({ lamina_id: x.api.lamina_id, gml_id, registros }))));
  const adoptables = laminas.filter((l) => l.clase === "adoptable");
  return listo({
    proyeccion: { id: e.data.p.id, nombre: e.data.p.nombre, calculado_at: e.data.p.calculado_at },
    anio: e.data.Y,
    laminas,
    resumen,
    tandas: t.tandas.map((x) => ({ laminas: [...new Set(x.unidades.map((u) => u.lamina_id))], registros: x.registros })),
    excede: t.excede,
    huella_simulacion: huellaDe(laminas),
    huella_adopcion: adoptables.length > 0 ? huellaDe(adoptables) : null,
    puede_sobrescribir_ajeno: actor.rol === "admin",
  });
}

/**
 * §5.9: un lote `mesa` con SOLO líneas de lámina `adoptada` (ningún registro cambia; la base comprueba que los registros comparados siguen con el
 * `updated_at` leído). Todas las láminas deben seguir adoptables y con la decisión que se vio; `huella_simulacion` = `huella_adopcion` de la vista previa.
 */
export async function adoptarLaminas(cuerpo: AdoptarCuerpo, actor: ActorMesa): Promise<Salida<{ status: 200 | 201; resultado: Record<string, unknown> }>> {
  const pedidas = [...new Set(cuerpo.laminas.map((l) => l.lamina_id))].sort(porTexto);
  const e = await evaluar(cuerpo.proyeccion_id, pedidas, actor);
  if (e.respuesta) return e;
  const porId = new Map(e.data.laminas.map((x) => [x.api.lamina_id, x]));
  const elegidas: Evaluada[] = [];
  for (const l of cuerpo.laminas) {
    const x = porId.get(l.lamina_id);
    if (!x || x.api.decision_id !== l.decision_id) return falla(errorConCodigo(MENSAJES_ESCRITURA.decision_no_vigente, 409, "decision_no_vigente"));
    if (x.api.clase !== "adoptable")
      return falla(errorConDetalle(`${x.api.titulo} ya no coincide con lo aprobado (${x.api.filas_distintas} filas distintas): escríbela en vez de adoptarla.`, 409, "no_adoptable", { lamina_id: x.api.lamina_id, filas_distintas: x.api.filas_distintas }));
    elegidas.push(x);
  }
  if (huellaDe(elegidas.map((x) => x.api)) !== cuerpo.huella_simulacion) return falla(errorConCodigo(MENSAJES_ESCRITURA.simulacion_distinta, 409, "simulacion_distinta"));
  const huellaCuerpo = sha256(JSON.stringify(["adoptar", cuerpo.lote_id, cuerpo.confirmacion_id, cuerpo.proyeccion_id, cuerpo.huella_simulacion, pedidas]));
  const payload = payloadAdopcion({
    lote_id: cuerpo.lote_id,
    confirmacion_id: cuerpo.confirmacion_id,
    proyeccion_id: e.data.p.id,
    anio: e.data.Y,
    huella_cuerpo: huellaCuerpo,
    calculado_at: e.data.p.calculado_at ?? "",
    perfil_id: actor.id,
    usuario_nombre: actor.nombre,
    laminas: elegidas.map((x) => ({ lamina_id: x.api.lamina_id, decision_lamina_id: x.api.decision_id, valor: x.api.valor_siguiente, gml: x.gml, lectura: x.lectura })),
  });
  const r = await aplicarDecisionMesa(db(), payload);
  if (r.error) {
    const t = traducirCodigoMesa(r.error.code, r.error.message ?? "", { rol: actor.rol, adopcion: true });
    if (!t) return fallaBase(r.error, "adoptar láminas");
    if (t.status === 500) console.error(`[mesa] aplicar_decision_mesa (adoptar): ${r.error.code} ${r.error.message}`);
    return falla(errorConCodigo(t.mensaje, t.status, t.codigo));
  }
  if (!r.data) return fallaInterna("adoptar láminas");
  return listo({ status: r.data.repetido === true ? 200 : 201, resultado: r.data });
}

/** `GET /api/mesa/escrituras?proyeccion=`: lotes `mesa` y `revertir_mesa` con sus láminas. */
export async function listarEscrituras(proyeccionId: string): Promise<Salida<{ lotes: LoteMesaApi[] }>> {
  const d = db();
  const p = await proyeccionOr404(d, proyeccionId);
  if (p.respuesta) return p;
  const e = await leerEscrituras(d, proyeccionId);
  if (e.respuesta) return e;
  return listo({ lotes: historialApi(e.data) });
}
