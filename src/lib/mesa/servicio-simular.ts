import { esAdmin } from "@/lib/auth/roles";
import { createHash } from "node:crypto";
import { errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import { PLAZO_COLA_VENTA_MS, respuestaColaLlena, Semaforo } from "@/lib/direccion/semaforo";
import { leerFilasConAnios, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import type { AnioDb, FilaConAnios } from "@/lib/proyeccion/persistencia";
import { falla, listo, parametrosDe, proyeccionOr404, type Salida } from "@/lib/proyeccion/servicio-base";
import { leerKPrima, leerViva } from "@/lib/proyeccion/viva";
import { rechazoDestinoMesa } from "@/lib/proyeccion/viva-reglas";
import {
  aplicarDecisionMesa,
  leerEstadoLaminas,
  leerFotosDecisiones,
  leerLaminas,
  leerLoteMesa,
  leerTitulosLaminas,
  leerVersionesLaminas,
  leerVinculos,
  respuestaDecisionMesa,
  type DecisionDb,
  type LaminaDb,
  type VinculoDb,
} from "./consultas";
import { aprobacionVigente, fotoDe } from "./decisiones";
import {
  armarTandas,
  autoresMesaCopiada,
  bloquesDistintos,
  clasificarManual,
  type CopiaProyeccion,
  claseLamina,
  diffConVigente,
  escritoresMesaEnOrigen,
  estadoEscrituraDe,
  MENSAJES_ESCRITURA,
  payloadAdopcion,
  planLamina,
  registrosQueCambian,
  registrosSinDecidir,
  traducirCodigoMesa,
  type ClaseLaminaEscritura,
  type CodigoRechazoMesa,
  type GmlLamina,
  type ManualLamina,
  type PlanLamina,
  type RegistroEscritura,
} from "./escritura";
import type { AdoptarCuerpo, SimularEscrituraCuerpo } from "./esquemas";
import type { LaminaPlanApi, PlanEscrituraApi } from "./tipos-api";
import { mezclaMundos } from "./laminas";
import { db, fallaBase, fallaInterna, leerCtx, versionDe, type ActorMesa } from "./servicio";
import { historialApi, laminaDeLinea, leerEscrituras, type LoteMesaApi } from "./servicio-escritura";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Simulación y adopción de la escritura de la mesa (07j E2, §3.2, §5.7 a §5.9). Lee los hechos con `supabaseAdmin()` (vía `servicio.ts`/`consultas.ts`),
 * aplica las reglas puras de `escritura.ts` y, al adoptar, llama `aplicar_decision_mesa` con un lote `mesa` de solo líneas de lámina.
 */

export const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
export const porTexto = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const MENSAJES_RECHAZO: Record<CodigoRechazoMesa, string> = {
  lamina_desactualizada: "sus GML cambiaron desde que se aprobó (se sacó o se añadió un GML): vuelve a aprobarla antes de escribirla.",
  lamina_por_resolver: "mezcla GML de dos mundos sin resolver: divídela o marca el GML mal clasificado antes de escribirla.",
  vector2_cambio: "Vector2 cambió desde que se aprobó con fuente Vector2: vuelve a aprobarla.",
  sin_filas: "no tiene filas en la proyección donde escribir lo aprobado.",
  bloques_distintos: "las tiendas de la proyección no son las de la mesa.",
  sin_aprobacion: "no tiene una aprobación vigente.",
};

// ─── Contrato de la simulación (para la pantalla): vive en `tipos-api.ts`, que la pantalla también importa ───

export type { LaminaPlanApi, PlanEscrituraApi };

// ─── Hechos ───

/** Lo que la escritura necesita de una lámina evaluada (además de lo que ve la pantalla). */
export type Evaluada = {
  api: LaminaPlanApi;
  lectura: { id: string; updated_at_esperado: string }[];
  gml: { gml_id: string; filas: number }[];
  cambianPorGml: Map<string, number>;
  /** Solo en las láminas con aprobación vigente (no en las escritas con una aprobación retirada). */
  plan: PlanLamina | null;
  registros: RegistroEscritura[];
  manual: ManualLamina | null;
  aprobacion: DecisionDb | null;
  /** GML → huella de lo que se escribiría de ese GML (§3.2: cada tanda compara solo sus GML). */
  huellaPorGml: Map<string, string>;
};

export type Evaluacion = { p: ProyeccionDb; Y: number; laminas: Evaluada[] };

/** Decisión 147: a lo sumo dos evaluaciones pesadas (simular, adoptar, escribir) a la vez en el proceso; las demás esperan 5 s o `503 lectura_lenta`. */
export const semaforoEscritura = new Semaforo(2);
export const MENSAJE_COLA_ESCRITURA = "Hay otras escrituras de la mesa en curso. No se escribió nada: vuelve a intentarlo en unos segundos.";

const agregar = <K, V>(m: Map<K, V[]>, k: K, v: V): void => {
  const lista = m.get(k);
  if (lista) lista.push(v);
  else m.set(k, [v]);
};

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

export async function proyeccionEditable(id: string): Promise<Salida<ProyeccionDb>> {
  const p = await proyeccionOr404(db(), id);
  if (p.respuesta) return p;
  if (p.data.estado !== "en_trabajo" || p.data.activo === false) return falla(errorConCodigo(MENSAJES_ESCRITURA.proyeccion_no_editable, 409, "proyeccion_no_editable"));
  // 07k §3.4 (E3): con viva, la mesa escribe solo en la viva y solo si es del año de la mesa (el de `k'`).
  const viva = await leerViva(db());
  if (viva.respuesta) return viva;
  if (viva.data) {
    let anioMesa: number | null = null;
    if (viva.data.id === id) {
      const k = await leerKPrima(db());
      if (k.respuesta) return k;
      anioMesa = k.data === null ? null : Number(k.data.slice(0, 4));
    }
    const rechazo = rechazoDestinoMesa({ proyeccionId: id, viva: viva.data, anioMesa });
    if (rechazo) return falla(errorConCodigo(rechazo.mensaje, rechazo.status, rechazo.codigo));
  }
  if (!p.data.calculado_at) return falla(errorConCodigo("La proyección todavía no se calculó: calcúlala antes de escribir la mesa.", 409, "datos_cambiaron"));
  return p;
}

/** Huella de lo que se escribiría de un GML de una lámina: aprobación, y cada registro con objetivo (id, `updated_at` leído y cifra). */
function huellaUnidad(laminaId: string, decisionId: string, gmlId: string, filas: number, regs: readonly RegistroEscritura[], objetivos: ReadonlyMap<string, number>): string {
  const lista = regs
    .filter((r) => r.gml_id === gmlId && objetivos.has(r.id))
    .map((r) => [r.id, r.updated_at, objetivos.get(r.id) ?? 0, r.decidido, r.origen] as const)
    .sort((a, b) => porTexto(a[0], b[0]));
  return sha256(JSON.stringify(["unidad", laminaId, decisionId, gmlId, filas, lista]));
}

/**
 * Evalúa las láminas pedidas (o todas las aprobadas). Con `incluirEscritas` (simular) suma las ya escritas en la proyección (§5.8), también las que
 * se escribieron con una aprobación que después se retiró (salen rechazadas con `sin_aprobacion`, para que la vista previa lo diga). Versiones y fotos
 * se leen en bloque (una ida por tanda de láminas, no una por lámina).
 */
export async function evaluar(proyeccionId: string, pedidas: readonly string[] | "pendientes", actor: ActorMesa, o: { incluirEscritas?: boolean } = {}): Promise<Salida<Evaluacion>> {
  const incluirEscritas = o.incluirEscritas ?? true;
  const d = db();
  const p = await proyeccionEditable(proyeccionId);
  if (p.respuesta) return p;
  const Y = p.data.anio_en_curso;
  const ctx = await leerCtx(Y, { fresco: true });
  if (ctx.respuesta) return ctx;
  const [laminas, estados, escrituras] = await Promise.all([leerLaminas(d), leerEstadoLaminas(d, { anio: Y, lamina_ids: null }), leerEscrituras(d, p.data.id)]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (estados.error) return fallaBase(estados.error, "leer el estado de las láminas");
  if (!estados.data) return fallaInterna("leer el estado de las láminas");
  if (escrituras.respuesta) return escrituras;
  const activas = new Map<string, LaminaDb>(laminas.data.filter((l) => l.activo).map((l) => [l.id, l]));
  const conAprobacion = new Set(estados.data.filter((e) => e.aprobacion).map((e) => e.lamina_id));
  // I9: solo en una proyección copiada (`copiada_de_id`) lo escrito por la mesa en el origen antes de copiar cuenta como `mesa_copiada`.
  const copia: CopiaProyeccion = p.data.copiada_de_id ? { creada_at: p.data.created_at } : null;
  // Quién escribió cada lámina con la mesa en el origen antes de copiar: también puede firmar lo copiado (un planner que no la aprobó).
  let escritoresOrigen = new Map<string, Set<string>>();
  if (p.data.copiada_de_id) {
    const origen = await leerEscrituras(d, p.data.copiada_de_id);
    if (origen.respuesta) return origen;
    escritoresOrigen = escritoresMesaEnOrigen(origen.data, Y, p.data.created_at);
  }

  // La versión escrita por lámina (líneas `escrita`/`adoptada` de lotes `mesa` no deshechos).
  const lineasPorLamina = new Map<string, { lote_id: string; lamina_id: string; decision_lamina_id: string | null; resultado: string; created_at: string }[]>();
  for (const l of escrituras.data.lineas) {
    const dec = l.decisiones_lamina;
    if (!dec || dec.anio !== Y) continue;
    agregar(lineasPorLamina, dec.lamina_id, { lote_id: l.lote_id, lamina_id: dec.lamina_id, decision_lamina_id: String(dec.version), resultado: l.resultado, created_at: l.created_at });
  }
  const escritaCon = new Map<string, number>();
  for (const [lam, ls] of lineasPorLamina) {
    const e = estadoEscrituraDe(ls, escrituras.data.deshechos, null);
    if (e.decision_lamina_id !== null) escritaCon.set(lam, Number(e.decision_lamina_id));
  }
  const base = pedidas === "pendientes" ? [...conAprobacion] : pedidas;
  const todas = [...new Set([...base, ...(incluirEscritas ? escritaCon.keys() : [])])].filter((id) => activas.has(id)).sort(porTexto);
  const ids = todas.filter((id) => conAprobacion.has(id));
  const retiradas = todas.filter((id) => !conAprobacion.has(id) && escritaCon.has(id));

  const [vinc, versAll] = await Promise.all([leerVinculos(d, ids), leerVersionesLaminas(d, ids, Y)]);
  if (vinc.error) return fallaBase(vinc.error, "leer los GML de las láminas");
  if (versAll.error) return fallaBase(versAll.error, "leer las versiones de las láminas");
  const vincPorLamina = new Map<string, VinculoDb[]>();
  for (const v of vinc.data) agregar(vincPorLamina, v.lamina_id, v);
  const versPorLamina = new Map<string, DecisionDb[]>();
  for (const v of versAll.data) agregar(versPorLamina, v.lamina_id, v);
  const aprobaciones = new Map<string, { ap: NonNullable<ReturnType<typeof aprobacionVigente>>; db: DecisionDb }>();
  for (const id of ids) {
    const lista = (versPorLamina.get(id) ?? []).sort((a, b) => b.version - a.version);
    const ap = aprobacionVigente(lista.map(versionDe));
    const fila = ap ? lista.find((x) => x.id === ap.id) : undefined;
    if (ap && fila && ap.d_cierre && ap.d_siguiente) aprobaciones.set(id, { ap, db: fila });
  }
  const fotos = await leerFotosDecisiones(d, [...aprobaciones.values()].map((x) => x.ap.id).sort(porTexto));
  if (fotos.error) return fallaBase(fotos.error, "leer las fotos de las aprobaciones");

  const gmlIds = [...new Set(vinc.data.map((v) => v.gml_id))].sort(porTexto);
  const filas = gmlIds.length > 0 ? await leerFilasConAnios(d, p.data.id, { columnas: "decision", gmlIds, soloActivas: true }) : { data: [] as FilaConAnios[], error: null };
  if (filas.error) return fallaBase(filas.error, "leer las filas de la proyección");
  const filasPorGml = new Map<string, number>();
  const regsPorGml = new Map<string, RegistroEscritura[]>();
  for (const f of filas.data) {
    filasPorGml.set(f.gml_id, (filasPorGml.get(f.gml_id) ?? 0) + 1);
    for (const a of f.proyeccion_fila_anios) {
      if (!a.activo || (a.anio !== Y && a.anio !== Y + 1)) continue;
      agregar(regsPorGml, f.gml_id, registroDe(f, a));
    }
  }
  const nodos = new Map(ctx.data.maestros.nodos.map((n) => [n.id, n]));
  const bloquesPy = parametrosDe(p.data.parametros).bloques;
  const proyeccionBloques = bloquesPy[Y] && bloquesPy[Y + 1] ? { Y: bloquesPy[Y], Y1: bloquesPy[Y + 1] } : null;
  const tiendasMesa = ctx.data.tiendas.tiendasPorAnio;

  const salida: Evaluada[] = [];
  for (const id of ids) {
    const lamina = activas.get(id);
    const x = aprobaciones.get(id);
    if (!lamina || !x) continue;
    const { ap } = x;
    if (!ap.d_cierre || !ap.d_siguiente) continue;
    const foto = fotoDe(fotos.data.get(ap.id) ?? null);
    if (!foto) return fallaInterna("leer la foto de la aprobación");
    const versiones = (versPorLamina.get(id) ?? []).map(versionDe);
    const vs = vincPorLamina.get(id) ?? [];
    const gml: GmlLamina[] = vs.map((v) => ({
      gml_id: v.gml_id,
      rol: v.rol === "mal_clasificado" ? "mal_clasificado" : "propio",
      destino_gml_id: v.destino_gml_id,
      mundo_id: nodos.get(v.gml_id)?.mundo_id ?? null,
      activo: v.activo && nodos.get(v.gml_id)?.activo !== false,
    }));
    const registros = gml.flatMap((g) => regsPorGml.get(g.gml_id) ?? []);
    const distintosBloques = bloquesDistintos({ foto, bloques: ctx.data.tiendas.bloquesEscritura, tiendasMesa: { cierre: tiendasMesa.cierre, siguiente: tiendasMesa.siguiente, aperturas: tiendasMesa.aperturas }, proyeccion: proyeccionBloques });
    const planCalculado = planLamina({
      lamina_id: id,
      bloques: ctx.data.tiendas.bloquesEscritura,
      gml,
      mundosMezclados: mezclaMundos(lamina.es_otras, gml.map((g) => ({ rol: g.rol, mundo_id: g.mundo_id ?? "", activo: g.activo }))),
      aprobacion: { id: ap.id, version: ap.version, d_cierre: ap.d_cierre, d_siguiente: ap.d_siguiente, tiendas: ap.tiendas, mix: ap.mix },
      foto,
      registros,
      ajustesPosteriores: versiones.some((v) => v.tipo === "ajustes" && v.version > ap.version),
      // E3 y E1c: si la composición de hoy no es la de la aprobación vigente, `lamina_desactualizada` (la base lo repite con MD008).
      composicionAprobada: ap.gml_ids,
    });
    const plan: PlanLamina = distintosBloques && !planCalculado.rechazo ? { ...planCalculado, rechazo: "bloques_distintos", bloques: [], objetivos: new Map() } : planCalculado;
    const autores = autoresMesaCopiada(
      (versPorLamina.get(id) ?? []).filter((v) => v.tipo === "aprobacion" && v.perfil_id).map((v) => v.perfil_id as string),
      escritoresOrigen.get(id)
    );
    const manual = clasificarManual(registros, plan.objetivos, actor.id, autores, copia);
    const distintas = diffConVigente(registros, plan.objetivos);
    const cambian = registrosQueCambian(registros, plan.objetivos);
    const version = escritaCon.get(id) ?? null;
    const clase = claseLamina({ plan, distintas: distintas.length, escritaCon: version === null ? null : String(version), vigenteId: String(ap.version), sinDecidir: registrosSinDecidir(registros, plan.objetivos) });
    const lectura = registros
      .filter((r) => plan.objetivos.has(r.id))
      .map((r) => ({ id: r.id, updated_at_esperado: r.updated_at }))
      .sort((a, b) => porTexto(a.id, b.id));
    const cambianPorGml = new Map<string, number>();
    for (const r of cambian) cambianPorGml.set(r.gml_id, (cambianPorGml.get(r.gml_id) ?? 0) + 1);
    const gmlLista = [...new Set(gml.map((g) => g.gml_id))].sort(porTexto).map((g) => ({ gml_id: g, filas: filasPorGml.get(g) ?? 0 }));
    const huellaPorGml = new Map<string, string>();
    for (const g of gmlLista) huellaPorGml.set(g.gml_id, huellaUnidad(id, ap.id, g.gml_id, g.filas, registros, plan.objetivos));
    const huella = sha256(JSON.stringify([id, ap.id, clase, distintas.length, lectura.map((q) => [q.id, q.updated_at_esperado, plan.objetivos.get(q.id)])]));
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
        omitida_manual_ajeno: !esAdmin(actor.rol) && manual.ajenas.length > 0,
        valor_siguiente: ap.d_siguiente.valor,
        huella,
        unidades: plan.rechazo ? [] : gmlLista.filter((g) => (cambianPorGml.get(g.gml_id) ?? 0) > 0).map((g) => ({ lamina_id: id, gml_id: g.gml_id, registros: cambianPorGml.get(g.gml_id) ?? 0, huella: huellaPorGml.get(g.gml_id) ?? "" })),
      },
      lectura,
      gml: gmlLista,
      cambianPorGml,
      plan,
      registros,
      manual,
      aprobacion: x.db,
      huellaPorGml,
    });
  }
  // Escritas con una aprobación que se retiró después: siguen en la proyección con una decisión que ya no es vigente (se avisa, no se reescriben).
  for (const id of retiradas) {
    const lamina = activas.get(id);
    if (!lamina) continue;
    const version = escritaCon.get(id) ?? null;
    salida.push({
      api: {
        lamina_id: id,
        titulo: lamina.titulo,
        clase: "rechazada",
        decision_id: "",
        version: version ?? 0,
        escrita_con_version: version,
        rechazo: { codigo: "sin_aprobacion", mensaje: `${lamina.titulo}: está escrita en esta proyección con una aprobación que después se retiró. Apruébala de nuevo o deshaz esa escritura.` },
        avisos: [],
        bloques: [],
        registros_a_escribir: 0,
        filas_distintas: 0,
        manual: { propias: 0, mesa_copiada: 0, ajenas: [] },
        omitida_manual_ajeno: false,
        valor_siguiente: 0,
        huella: sha256(JSON.stringify([id, "retirada", version])),
        unidades: [],
      },
      lectura: [],
      gml: [],
      cambianPorGml: new Map(),
      plan: null,
      registros: [],
      manual: null,
      aprobacion: null,
      huellaPorGml: new Map(),
    });
  }
  salida.sort((a, b) => porTexto(a.api.lamina_id, b.api.lamina_id));
  return listo({ p: p.data, Y, laminas: salida });
}

export const huellaDe = (ls: readonly Pick<LaminaPlanApi, "huella">[]): string => sha256(ls.map((l) => l.huella).sort().join("|"));

/** Corre una evaluación pesada con permiso del semáforo (decisión 147): sin cupo en 5 s, `503 lectura_lenta`. */
export async function conCupo<T>(f: () => Promise<Salida<T>>): Promise<Salida<T>> {
  const r = await semaforoEscritura.conPermiso(PLAZO_COLA_VENTA_MS, f);
  if (!r.cupo) return falla(respuestaColaLlena(MENSAJE_COLA_ESCRITURA));
  return r.valor;
}

/** ¿La lámina va a las tandas? `nueva` y `cambiada` siempre; `deriva` solo si quien escribe la marcó (`incluir_deriva`); nunca la omitida por [D4]. */
export function vaALasTandas(l: Pick<LaminaPlanApi, "lamina_id" | "clase" | "omitida_manual_ajeno">, incluirDeriva: ReadonlySet<string>): boolean {
  if (l.omitida_manual_ajeno) return false;
  return l.clase === "nueva" || l.clase === "cambiada" || (l.clase === "deriva" && incluirDeriva.has(l.lamina_id));
}

/**
 * `POST /api/mesa/escritura/simular`. `incluir_deriva` (lamina_id) pone en las tandas las láminas en «Deriva» que quien escribe marcó; una lámina de
 * esa lista que no está en «Deriva» se ignora (va o no va según su clase). Sus GML con cambios salen en `unidades` como los de cualquier otra.
 */
export async function simularEscritura(cuerpo: SimularEscrituraCuerpo, actor: ActorMesa): Promise<Salida<PlanEscrituraApi>> {
  const e = await conCupo(() => evaluar(cuerpo.proyeccion_id, cuerpo.laminas, actor));
  if (e.respuesta) return e;
  const laminas = e.data.laminas.map((x) => x.api);
  const resumen: Record<ClaseLaminaEscritura, number> = { nueva: 0, cambiada: 0, sin_cambios: 0, adoptable: 0, deriva: 0, rechazada: 0 };
  for (const l of laminas) resumen[l.clase]++;
  const incluir = new Set(cuerpo.incluir_deriva ?? []);
  const aEscribir = e.data.laminas.filter((x) => vaALasTandas(x.api, incluir));
  const t = armarTandas(aEscribir.flatMap((x) => [...x.cambianPorGml].sort((a, b) => porTexto(a[0], b[0])).map(([gml_id, registros]) => ({ lamina_id: x.api.lamina_id, gml_id, registros }))));
  const huellaDeUnidad = new Map(e.data.laminas.flatMap((x) => [...x.huellaPorGml].map(([g, h]) => [`${x.api.lamina_id}#${g}`, h] as const)));
  const adoptables = laminas.filter((l) => l.clase === "adoptable");
  return listo({
    proyeccion: { id: e.data.p.id, nombre: e.data.p.nombre, calculado_at: e.data.p.calculado_at },
    anio: e.data.Y,
    laminas,
    resumen,
    tandas: t.tandas.map((x) => ({
      laminas: [...new Set(x.unidades.map((u) => u.lamina_id))],
      registros: x.registros,
      unidades: x.unidades.map((u) => ({ ...u, huella: huellaDeUnidad.get(`${u.lamina_id}#${u.gml_id}`) ?? "" })),
    })),
    excede: t.excede,
    huella_simulacion: huellaDe(laminas),
    huella_adopcion: adoptables.length > 0 ? huellaDe(adoptables) : null,
    puede_sobrescribir_ajeno: esAdmin(actor.rol),
  });
}

/** Reintento con el mismo `lote_id`: lo guardado (`200 repetido`) si el cuerpo es el mismo; `409 lote_ajeno` si no; `null` si el lote no existe. */
export async function loteRepetido(loteId: string, proyeccionId: string, huellaCuerpo: string): Promise<Salida<Record<string, unknown> | null>> {
  const d = db();
  const previo = await leerLoteMesa(d, loteId);
  if (previo.error) return fallaBase(previo.error, "leer el lote");
  if (!previo.data) return listo(null);
  if (previo.data.proyeccion_id !== proyeccionId || previo.data.huella_cuerpo !== huellaCuerpo) return falla(errorConCodigo(MENSAJES_ESCRITURA.lote_ajeno, 409, "lote_ajeno"));
  const r = await respuestaDecisionMesa(d, loteId);
  if (r.error) return fallaBase(r.error, "leer el lote guardado");
  if (!r.data) return fallaInterna("leer el lote guardado");
  return listo(r.data);
}

/**
 * §5.9: un lote `mesa` con SOLO líneas de lámina `adoptada` (ningún registro cambia; la base comprueba que los registros comparados siguen con el
 * `updated_at` leído). Todas las láminas deben seguir adoptables y con la decisión que se vio; `huella_simulacion` = `huella_adopcion` de la vista previa.
 * Un reintento con el mismo `lote_id` y el mismo cuerpo devuelve lo guardado (`200`) ANTES de evaluar (tras adoptar, la lámina ya no es adoptable).
 */
export async function adoptarLaminas(cuerpo: AdoptarCuerpo, actor: ActorMesa): Promise<Salida<{ status: 200 | 201; resultado: Record<string, unknown> }>> {
  const pedidas = [...new Set(cuerpo.laminas.map((l) => l.lamina_id))].sort(porTexto);
  const huellaCuerpo = sha256(JSON.stringify(["adoptar", cuerpo.lote_id, cuerpo.confirmacion_id, cuerpo.proyeccion_id, cuerpo.huella_simulacion, pedidas]));
  const previo = await loteRepetido(cuerpo.lote_id, cuerpo.proyeccion_id, huellaCuerpo);
  if (previo.respuesta) return previo;
  if (previo.data) return listo({ status: 200, resultado: previo.data });
  const e = await conCupo(() => evaluar(cuerpo.proyeccion_id, pedidas, actor, { incluirEscritas: false }));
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
    if (t.status === 500) console.error(`[mesa] aplicar_decision_mesa (adoptar): ${r.error.code} ${sanearMensajeDb(r.error.message)}`);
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
  // Los títulos de TODAS las láminas del historial (no solo las del grupo que mira la mesa): sin ellos la pantalla mostraría el id (`m-urbano-…`).
  // Si falla la lectura de títulos, el historial sale igual (la pantalla cae al título de la mesa o al id) y el error queda en el log (QA 0.34.1).
  const t = await leerTitulosLaminas(d, e.data.lineas.map(laminaDeLinea));
  if (t.error) console.error("mesa: no se pudieron leer los títulos de las láminas del historial:", sanearMensajeDb(t.error.message));
  return listo({ lotes: historialApi(e.data, t.error ? new Map() : t.data) });
}
