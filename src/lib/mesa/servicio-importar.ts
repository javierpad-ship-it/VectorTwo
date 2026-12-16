import { createHash } from "node:crypto";
import { normalizarRol, puedeEditarMaestros } from "@/lib/auth/roles";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { listo, type Salida } from "@/lib/proyeccion/servicio-base";
import { MENSAJES } from "./avisos";
import { candadoTomado, conCandadoMesa, ocupado } from "./candado";
import { actualizarLamina, crearGruposGmle, leerAgrupacionesActivas, leerDecisionesResumen, leerLaminas, leerPerfilesAsignables, leerVector2, leerVinculos, registrarDecision, type FilaVector2 } from "./consultas";
import { UMBRAL_LAMINA_PROPIA, type ImportarDecisionesCuerpo } from "./esquemas";
import { cifrasLamina } from "./fuentes";
import {
  anioDeDecisiones,
  arbolResolver,
  canonico,
  eqmixImportado,
  fotoDeDecisionImportada,
  gruposDeEqmix,
  mixImportado,
  notaDecisionImportada,
  planImportacion,
  planImportacionVacio,
  usuariosDelArchivo,
  valoresImportados,
  type DecisionPlan,
  type PlanImportacion,
  type TiendasImportar,
  type ValoresImportados,
} from "./importar-decisiones";
import { catalogoInicializado } from "./laminas";
import type { VentaTrienal } from "./mix";
import { arbolDe, conflicto, db, fallaBase, fallaInterna, leerCtx, valoresDeCorrida, ventaPorAgrupacion, type ActorMesa, type Ctx } from "./servicio";
import { moverGml } from "./servicio-composicion";
import { aperturasDeLamina, aperturasPorGml, vector2Lamina } from "./tiendas";
import type { DecisionPreviaApi, PerfilAsignableApi, ResultadoDecisionesApi, TiendaImportadaApi, ValorTienda, VistaPreviaDecisionesApi } from "./tipos-api";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Importador «solo decisiones» del prototipo (ficha E1c «Láminas desde Vector2», §5.2). Las reglas son puras (`importar-decisiones.ts`:
 * resolución, plan de láminas y [D9], reparto, mix, foto); aquí se lee lo que hay, se arma la vista previa con su huella y, al importar, se escribe
 * dentro del candado de la mesa: (1) promociones, láminas nuevas y mal clasificados con `moverGml`; (2) grupos de GMLE; (3) una llamada a
 * `registrar_decision_lamina` por decisión, en orden de id, con `version_vista = 0`, la corrida motor vigente y `fecha_origen` (R-I11). Sin
 * migración: no es atómico, pero repetir completa lo que falte (idempotencia por lámina, R-I6). Solo admin (lo comprueba la ruta).
 */

const sha256 = (t: string): string => createHash("sha256").update(t).digest("hex");
/** Las primeras 16 cifras de la huella son de la corrida vigente: si cambian entre la vista previa y el importe → `409 sin_corrida` (R-I9). */
const LARGO_PREFIJO_CORRIDA = 16;

type Preparado = {
  ctx: Ctx;
  plan: PlanImportacion;
  valores: Map<string, ValoresImportados>;
  /** Valores de la corrida vigente de los GML de las decisiones a importar. */
  motor: ValorTienda[];
  filasV2: FilaVector2[] | null;
  agrupaciones: string[];
  perfiles: PerfilAsignableApi[];
  vista: VistaPreviaDecisionesApi;
};

const ordenarPorCodigo = (ctx: Ctx, ids: readonly string[]): string[] =>
  [...ids].sort((a, b) => (ctx.tiendas.porId.get(a)?.codigo ?? a).localeCompare(ctx.tiendas.porId.get(b)?.codigo ?? b, "es") || (a < b ? -1 : 1));

/** Las tiendas para leer los códigos del prototipo (R-I3): `Tc`, `Ts` y las aperturas de `Y+1`, en orden de código. */
function tiendasImportar(ctx: Ctx): TiendasImportar {
  const tp = ctx.tiendas.tiendasPorAnio;
  return {
    porCodigo: new Map(ctx.tiendasMaestro.filter((t) => t.tipo === "Tienda").map((t) => [t.codigo.trim().toUpperCase(), t.id])),
    cierre: ordenarPorCodigo(ctx, tp.cierre),
    siguiente: ordenarPorCodigo(ctx, tp.siguiente),
    aperturas: [...tp.aperturas],
  };
}

/** R-I10: el año de las claves del archivo debe ser el de la mesa abierta (el de `k'` de hoy). */
function revisarAnio(ctx: Ctx, cuerpo: ImportarDecisionesCuerpo): Salida<null> {
  const a = anioDeDecisiones(cuerpo.decisiones);
  if ("error" in a) return conflicto(a.error === "sin_anio" ? MENSAJES.archivo_sin_anio : MENSAJES.archivo_anios_mezclados, "archivo_no_admitido", 400);
  if (a.anio !== ctx.anioActual) return conflicto(MENSAJES.anio_archivo(a.anio, ctx.anioActual), a.anio < ctx.anioActual ? "anio_solo_lectura" : "anio_distinto");
  return listo(null);
}

/** Propuesta de perfil para un identificador del prototipo: el único perfil cuyo nombre, primer nombre o parte local del correo coincide. */
function proponerPerfil(perfiles: readonly { id: string; nombre: string | null; email: string }[], por: string): string | null {
  const n = normalizarNombre(por);
  const p = perfiles.filter((x) => normalizarNombre(x.nombre ?? "") === n || normalizarNombre(x.email.split("@")[0] ?? "") === n || normalizarNombre((x.nombre ?? "").split(" ")[0] ?? "") === n);
  return p.length === 1 ? p[0].id : null;
}

async function preparar(ctx: Ctx, cuerpo: ImportarDecisionesCuerpo): Promise<Salida<Preparado>> {
  const vigente = ctx.vigente;
  if (!vigente) return conflicto(MENSAJES.sin_corrida_importar, "sin_corrida");
  const d = db();
  const [laminas, vinculos, decisiones, ams, perfiles, arbol, vc] = await Promise.all([
    leerLaminas(d),
    leerVinculos(d),
    leerDecisionesResumen(d),
    leerAgrupacionesActivas(d),
    leerPerfilesAsignables(d),
    arbolDe(ctx),
    valoresDeCorrida(vigente.id),
  ]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de las láminas");
  if (decisiones.error) return fallaBase(decisiones.error, "leer las decisiones");
  if (ams.error) return fallaBase(ams.error, "leer las agrupaciones de marca");
  if (perfiles.error) return fallaBase(perfiles.error, "leer los perfiles");
  if (arbol.respuesta) return arbol;
  if (vc.respuesta) return vc;
  // I1: el catálogo va antes (las decisiones caen en láminas creadas desde Vector2).
  if (!catalogoInicializado(laminas.data)) return conflicto(MENSAJES.sin_catalogo, "sin_catalogo");

  const tiendas = tiendasImportar(ctx);
  const plan = planImportacion({
    anio: ctx.anio,
    decisiones: cuerpo.decisiones,
    asignaciones: cuerpo.asignaciones,
    arbol: arbolResolver(arbol.data.estado),
    laminas: laminas.data,
    vinculos: vinculos.data,
    decisionesBase: decisiones.data,
    tiendas,
    agrupaciones: ams.data,
  });
  if (plan.asignacion_invalida) return conflicto(plan.asignacion_invalida, "asignacion_invalida", 400);
  if (plan.destino_invalido)
    return conflicto(MENSAJES.mal_clasificado_no_movible(plan.destino_invalido.nombre), "destino_invalido", 409, { decision_id: plan.destino_invalido.decision_id, gml_id: plan.destino_invalido.gml_id });

  const gmlUnion = [...new Set(plan.decisiones.flatMap((x) => x.gml_ids))].sort();
  const gmlSet = new Set(gmlUnion);
  let filasV2: FilaVector2[] | null = null;
  const proy = ctx.proyecciones[0];
  if (proy && gmlUnion.length > 0) {
    const v = await leerVector2(d, { proyeccion_id: proy.id, gml_ids: gmlUnion, puente: null });
    if (v.error) return fallaBase(v.error, "leer Vector2");
    if (!v.data) return fallaInterna("leer Vector2");
    filasV2 = v.data.filas;
  }
  const motor = vc.data.motor.filter((v) => gmlSet.has(v.gml_id));
  const info = arbol.data.info;
  const nombreGml = (g: string) => info.get(g)?.nombre ?? g;
  const tp = ctx.tiendas.tiendasPorAnio;
  const aperturas = new Set(tp.aperturas);
  const valores = new Map<string, ValoresImportados>();
  const filas: DecisionPreviaApi[] = [];
  // Venta [Y−1, Y ene–k'] de tiendas de cada GML (historia de la corrida vigente, la misma fuente del catálogo): `lamina_chica` (§5.5).
  const ventaGml = new Map<string, [number, number]>();
  for (const v of motor) {
    const t = ventaGml.get(v.gml_id) ?? [0, 0];
    ventaGml.set(v.gml_id, [t[0] + Math.max(0, v.historia[2] ?? 0), t[1] + Math.max(0, v.historia[3] ?? 0)]);
  }
  for (const x of plan.decisiones) {
    const v2 = filasV2 ? vector2Lamina(filasV2, new Set(x.gml_ids), ctx.anio) : null;
    const val = valoresImportados({ p: x, tiendas, valores: motor, vector2: v2 ? { cierre: v2.cierre, siguiente: v2.siguiente } : null });
    valores.set(x.doc.id, val);
    const fila = (anio: "cierre" | "siguiente") => (t: string): TiendaImportadaApi => {
      const info = ctx.tiendas.porId.get(t);
      const ajustada = val.reparto ? val.reparto.ajustadas[anio].includes(t) : true;
      return { tienda_id: t, codigo: info?.codigo ?? t, nombre: info?.nombre ?? "", u: val.tiendas[anio][t] ?? 0, origen: anio === "siguiente" && aperturas.has(t) ? "apertura" : ajustada ? "ajustada" : "repartida" };
    };
    filas.push({
      id: x.doc.id,
      titulo_prototipo: x.doc.titulo ?? "",
      lamina_id: x.lamina_id,
      lamina_nueva: x.lamina_nueva,
      gml: { id: x.gml_id, nombre: nombreGml(x.gml_id) },
      mal_clasificado: x.mal_vista ? { gml_id: x.mal_vista.gml_id, nombre: nombreGml(x.mal_vista.gml_id), premarcado: x.mal_vista.premarcado } : null,
      resolucion: x.resolucion,
      tipo: x.tipo,
      fuente: val.d_cierre && val.d_siguiente ? { cierre: val.d_cierre.fuente, siguiente: val.d_siguiente.fuente } : null,
      aprobado: val.d_cierre && val.d_siguiente ? { cierre: val.d_cierre.valor, tiendas: val.d_siguiente.tiendas, aperturas: val.d_siguiente.aperturas } : null,
      claudio_hoy: val.claudio,
      vector2_hoy: { cierre: v2?.cierre ?? null, siguiente: v2?.siguiente ?? null },
      ajustadas: val.ajustadas,
      repartidas: val.repartidas,
      metodo: val.metodo,
      por_tienda: {
        cierre: ordenarPorCodigo(ctx, Object.keys(val.tiendas.cierre)).map(fila("cierre")),
        siguiente: ordenarPorCodigo(ctx, Object.keys(val.tiendas.siguiente)).map(fila("siguiente")),
      },
      avisos: x.lamina_nueva && Math.max(...(ventaGml.get(x.gml_id) ?? [0, 0])) < UMBRAL_LAMINA_PROPIA ? [...val.avisos, "lamina_chica" as const].sort() : val.avisos,
      fecha_origen: x.fecha_origen,
      por: x.autor,
    });
  }

  // El rol real (00b R-6): un gerente de compras queda como gerente, nunca como planner. Un valor desconocido no decide en la mesa.
  const asignables: PerfilAsignableApi[] = perfiles.data.flatMap((p) => {
    const rol = normalizarRol(p.rol);
    return puedeEditarMaestros(rol) ? [{ id: p.id, nombre: (p.nombre ?? "").trim() || p.email, rol }] : [];
  });
  const validos = new Set(asignables.map((p) => p.id));
  const elegidos = new Map(cuerpo.usuarios.filter((u) => validos.has(u.perfil_id)).map((u) => [u.por, u.perfil_id]));
  const usuarios = usuariosDelArchivo(plan.decisiones.map((x) => x.doc)).map((u) => ({ ...u, perfil_id: elegidos.get(u.por) ?? proponerPerfil(perfiles.data, u.por) }));

  // R-I6: la huella es la de la corrida vigente (prefijo) + la del plan canónico (decisiones resueltas, asignaciones, promociones, grupos y vectores).
  const canon = canonico({
    anio: ctx.anio,
    decisiones: plan.decisiones.map((x) => {
      const v = valores.get(x.doc.id);
      return {
        id: x.doc.id,
        tipo: x.tipo,
        gml_ids: x.gml_ids,
        lamina_id: x.lamina_id,
        nueva: x.lamina_nueva,
        resolucion: x.resolucion,
        mal: x.mal_vista,
        tiendas: v?.tiendas ?? null,
        d_cierre: v?.d_cierre ?? null,
        d_siguiente: v?.d_siguiente ?? null,
        mix: x.mix,
        eqmix: x.doc.eqmix,
        nota: notaDecisionImportada(x.doc),
        autor: x.autor,
        fecha_origen: x.fecha_origen,
      };
    }),
    ya_importadas: plan.ya_importadas,
    con_versiones: plan.con_versiones_posteriores,
    huerfanas: plan.huerfanas.map((h) => [h.id, h.motivo]),
    crear: plan.crear,
    reutilizar: plan.reutilizar,
    movimientos: plan.movimientos.map((m) => [m.gml_id, m.desde, m.hacia, m.rol, m.destino_gml_id]),
    vaciables: plan.vaciables,
  });
  const huella = `${sha256(vigente.id).slice(0, LARGO_PREFIJO_CORRIDA)}${sha256(canon).slice(0, 64 - LARGO_PREFIJO_CORRIDA)}`;
  const vista: VistaPreviaDecisionesApi = {
    anio: ctx.anio,
    corrida: { id: vigente.id, k_prima: String(vigente.k_prima).slice(0, 7) },
    decisiones: filas,
    ya_importadas: plan.ya_importadas,
    con_versiones_posteriores: plan.con_versiones_posteriores,
    huerfanas: plan.huerfanas,
    laminas: {
      nuevas: plan.crear.length + plan.reutilizar.length,
      promovidas: plan.movimientos.filter((m) => m.rol === "propio" && m.desde !== null).length,
      otras_vacias: plan.vaciables.filter((id) => laminas.data.find((l) => l.id === id)?.es_otras),
    },
    usuarios,
    perfiles: asignables,
    repetida: planImportacionVacio(plan),
    huella_previa: huella,
  };
  return listo({ ctx, plan, valores, motor, filasV2, agrupaciones: ams.data.map((a) => a.id), perfiles: asignables, vista });
}

/** `POST /api/mesa/importar/previsualizar` (y `/api/mesa/importar` con `simular: true`): no escribe nada. */
export async function previsualizarDecisiones(cuerpo: ImportarDecisionesCuerpo): Promise<Salida<VistaPreviaDecisionesApi>> {
  const r = await leerCtx(undefined, { fresco: true });
  if (r.respuesta) return r;
  const an = revisarAnio(r.data, cuerpo);
  if (an.respuesta) return an;
  // El candado se mira ANTES de las lecturas pesadas: con un cálculo en marcha no se carga la base en vano (menor (c) del recheck).
  if (candadoTomado(r.data.anio)) return ocupado();
  const p = await preparar(r.data, cuerpo);
  if (p.respuesta) return p;
  return listo(p.data.vista);
}

/** Lo que devuelve `registrar_decision_lamina` cuando no registra, en palabras de la pantalla. */
function omitida(id: string, data: Record<string, unknown>): ResultadoDecisionesApi["omitidas"][number] {
  const codigo = String(data.codigo);
  const detalle = typeof data.detalle === "string" ? data.detalle : null;
  const texto: Record<string, string> = {
    sin_corrida: MENSAJES.sin_corrida_importar,
    gml_fuera_de_lamina: MENSAJES.composicion_cambio,
    decision_invalida: MENSAJES.decision_invalida(detalle),
    perfil_no_valido: MENSAJES.perfil_importado_no_valido,
    nota_requerida: MENSAJES.nota_requerida,
    lamina_no_encontrada: MENSAJES.lamina_no_encontrada,
  };
  if (!(codigo in texto)) console.error(`[mesa] importar decisiones: registrar_decision_lamina devolvió ${codigo} ${detalle ?? ""}`);
  return { id, motivo: codigo, texto: texto[codigo] ?? MENSAJES.valor_invalido };
}

/** El cuerpo de `registrar_decision_lamina` de una decisión importada (R-I4); la foto solo en las aprobaciones. */
function registroDe(
  p: Preparado,
  x: DecisionPlan,
  autor: PerfilAsignableApi,
  eq: ReturnType<typeof eqmixImportado>,
  venta: Readonly<Record<string, Readonly<Record<string, VentaTrienal>>>>
): Record<string, unknown> {
  const { ctx } = p;
  const vigente = ctx.vigente;
  const val = p.valores.get(x.doc.id);
  if (!vigente || !val) return {};
  const base = {
    lamina_id: x.lamina_id,
    anio: ctx.anio,
    version_vista: 0,
    corrida_id: vigente.id,
    proyeccion_id: null,
    gml_ids: x.gml_ids,
    tiendas: val.tiendas,
    mix: x.mix,
    eqmix: eq.eqmix,
    nota: notaDecisionImportada(x.doc),
    perfil_id: autor.id,
    usuario_nombre: autor.nombre,
    rol: autor.rol,
    fecha_origen: x.fecha_origen,
  };
  if (x.tipo !== "aprobacion" || !val.d_cierre || !val.d_siguiente || !val.reparto) return { ...base, tipo: "ajustes" };
  const g = new Set(x.gml_ids);
  const valores = p.motor.filter((v) => g.has(v.gml_id));
  const filas = p.filasV2 ? p.filasV2.filter((f) => g.has(f.gml_id)) : null;
  const v2 = filas ? vector2Lamina(filas, g, ctx.anio) : null;
  const aperturas = aperturasDeLamina(ctx.tiendas.aperturas, filas ? v2 : null);
  const tp = ctx.tiendas.tiendasPorAnio;
  const cifras = cifrasLamina({ valores, ajustes: { cierre: {}, siguiente: {} }, vector2: filas ? v2 : null, luis: null, aperturas, tiendasActuales: tp });
  const mi = mixImportado({
    fijadas: x.mix,
    agrupaciones: p.agrupaciones,
    ventaPorGml: new Map(x.gml_ids.map((id) => [id, new Map(Object.entries(venta[id] ?? {}))])),
    gmlIds: x.gml_ids,
  });
  const foto = fotoDeDecisionImportada({
    valores,
    ajustes: val.tiendas,
    aperturas,
    tiendasActuales: tp,
    bloques: ctx.tiendas.bloquesEscritura,
    gmlIds: x.gml_ids,
    mixPorGml: mi.porGml,
    aperturasPorGml: filas ? aperturasPorGml(filas, ctx.anio) : new Map(),
    eqmixEfectivo: eq.efectivo,
    fuentes: { cierre: cifras.cierre, siguiente: cifras.siguiente },
    corrida: { k_prima: String(vigente.k_prima).slice(0, 7), huella: vigente.huella },
    mixImportado: mi,
    reparto: val.reparto,
  });
  return { ...base, tipo: "aprobacion", d_cierre: val.d_cierre, d_siguiente: val.d_siguiente, foto };
}

/**
 * `POST /api/mesa/importar`: exige la huella de la vista previa (misma corrida vigente y mismo plan) y escribe dentro del candado de la mesa, en el
 * orden de R-I11. Lo que falla al registrar se lista en `omitidas` y no detiene a las demás.
 */
export async function importarDecisiones(cuerpo: ImportarDecisionesCuerpo, actor: ActorMesa): Promise<Salida<{ resultado: ResultadoDecisionesApi; status: 200 | 201 }>> {
  const r = await leerCtx(undefined, { fresco: true });
  if (r.respuesta) return r;
  const an = revisarAnio(r.data, cuerpo);
  if (an.respuesta) return an;
  return conCandadoMesa<{ resultado: ResultadoDecisionesApi; status: 200 | 201 }>(r.data.anio, async () => {
    // El contexto (y su corrida vigente) se relee DENTRO del candado: un «Recalcular Claudio» que terminó entre la primera lectura y el candado
    // cambia la vigente, y la huella vieja da `409 sin_corrida` sin escribir nada (R-I9), en vez de promover láminas y fallar al registrar.
    const rc = await leerCtx(undefined, { fresco: true });
    if (rc.respuesta) return rc;
    const an2 = revisarAnio(rc.data, cuerpo);
    if (an2.respuesta) return an2;
    const p = await preparar(rc.data, cuerpo);
    if (p.respuesta) return p;
    const { plan, vista, ctx } = p.data;
    const previa = cuerpo.huella_previa ?? "";
    if (previa.slice(0, LARGO_PREFIJO_CORRIDA) !== vista.huella_previa.slice(0, LARGO_PREFIJO_CORRIDA) && previa !== "")
      return conflicto(MENSAJES.corrida_cambio_importar, "sin_corrida", 409, { corrida_id: ctx.vigente?.id ?? null });
    if (previa !== vista.huella_previa) return conflicto(MENSAJES.vista_previa_distinta, "vista_previa_distinta");
    const vacio: ResultadoDecisionesApi = { repetida: true, decisiones: 0, laminas_creadas: 0, promovidos: 0, mal_clasificados: 0, otras_desactivadas: 0, grupos: 0, ya_importadas: plan.ya_importadas.length, omitidas: [] };
    if (planImportacionVacio(plan)) return listo({ resultado: vacio, status: 200 as const });

    // Autores: cada decisión a importar firma con el perfil asignado (admin o planner activo) a su identificador del prototipo.
    const porId = new Map(p.data.perfiles.map((x) => [x.id, x]));
    const elegidos = new Map(cuerpo.usuarios.filter((u) => porId.has(u.perfil_id)).map((u) => [u.por, u.perfil_id]));
    const faltan = [...new Set(plan.decisiones.map((x) => x.autor).filter((a) => !elegidos.has(a)))].sort();
    if (faltan.length > 0) return conflicto(MENSAJES.usuarios_sin_perfil, "usuarios_sin_perfil", 409, { usuarios: faltan });

    // R-I5: UNA lectura de la venta por agrupación para todo el archivo, antes de escribir (un 503 no deja nada a medias).
    const conFoto = [...new Set(plan.decisiones.filter((x) => x.tipo === "aprobacion").flatMap((x) => x.gml_ids))].sort();
    const venta = await ventaPorAgrupacion(ctx, conFoto);
    if (venta.respuesta) return venta;

    // (1) Promociones, láminas nuevas y mal clasificados (R-I11), con `moverGml`.
    const d = db();
    for (const x of plan.reutilizar) {
      const u = await actualizarLamina(d, x.lamina_id, { nota: x.nota });
      if (u.error) return fallaBase(u.error, "anotar la lámina reutilizada");
    }
    const m = await moverGml(d, { crear: plan.crear.map((l) => ({ ...l, es_otras: false })), movimientos: plan.movimientos, vaciables: plan.vaciables });
    if (m.respuesta) return m;
    if (m.data.conflicto) return conflicto(MENSAJES.conflicto_reintentar, "conflicto_reintentar");
    const movidos = new Set(m.data.movidos);

    // (2) Grupos de GMLE «por definir» (R-I7) y (3) una decisión por lámina, en orden de id.
    const resultado: ResultadoDecisionesApi = {
      ...vacio,
      repetida: false,
      laminas_creadas: m.data.creadas.length + plan.reutilizar.length,
      promovidos: plan.movimientos.filter((x) => x.rol === "propio" && x.desde !== null && movidos.has(x.gml_id)).length,
      mal_clasificados: plan.movimientos.filter((x) => x.rol === "mal_clasificado" && movidos.has(x.gml_id)).length,
      otras_desactivadas: m.data.desactivadas.length,
    };
    for (const x of plan.decisiones) {
      let ids = new Map<string, string>();
      if (Object.keys(x.doc.eqmix).length > 0) {
        const g = await crearGruposGmle(d, x.lamina_id, gruposDeEqmix(x.doc.eqmix));
        if (g.error) {
          console.error("[mesa] importar decisiones: grupos de GMLE", x.lamina_id, sanearMensajeDb(g.error.message));
          resultado.omitidas.push({ id: x.doc.id, motivo: "error_base", texto: MENSAJES.importacion_error_base });
          continue;
        }
        ids = g.data.ids;
        resultado.grupos += g.data.creados;
      }
      const autor = porId.get(elegidos.get(x.autor) ?? "");
      if (!autor) continue;
      const reg = await registrarDecision(d, registroDe(p.data, x, autor, eqmixImportado(x.doc.eqmix, ids), venta.data));
      if (reg.error) {
        console.error("[mesa] importar decisiones: registrar", x.lamina_id, sanearMensajeDb(reg.error.message));
        resultado.omitidas.push({ id: x.doc.id, motivo: "error_base", texto: MENSAJES.importacion_error_base });
        continue;
      }
      if (!reg.data) return fallaInterna("registrar la decisión importada");
      if (typeof reg.data.codigo === "string") {
        // `version_vista = 0`: otra importación la registró a la vez (o ya tenía versiones) → ya importada (R-I6).
        if (reg.data.codigo === "lamina_cambio") resultado.ya_importadas += 1;
        else resultado.omitidas.push(omitida(x.doc.id, reg.data));
        continue;
      }
      resultado.decisiones += 1;
    }
    console.info(
      "[mesa]",
      JSON.stringify({ evento: "decisiones_importadas", anio: ctx.anio, perfil_id: actor.id, archivo: cuerpo.archivo.huella, ...resultado, omitidas: resultado.omitidas.length })
    );
    return listo({ resultado, status: 201 as const });
  });
}
