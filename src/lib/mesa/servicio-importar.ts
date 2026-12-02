import { createHash } from "node:crypto";
import { cargarEstadoArbol } from "@/lib/arbol/consultas";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { listo, type Salida } from "@/lib/proyeccion/servicio-base";
import { MENSAJES } from "./avisos";
import {
  actualizarLamina,
  cambiarActivoVinculos,
  existeCorridaPrototipo,
  importarPrototipo,
  leerAgrupacionesActivas,
  leerDecisionesDeLaminas,
  leerLaminas,
  leerOrigenesDecisiones,
  leerPerfilesAsignables,
  leerPlanLuis,
  leerValoresCorrida,
  leerVector2,
  leerVinculos,
} from "./consultas";
import { MAX_LAMINAS_IMPORTAR, type ImportarCuerpo } from "./esquemas";
import { canonico, resolverPrototipo, type EstadoImportado, type PlanImportacion } from "./importar";
import type { VentaTrienal } from "./mix";
import { ventaDeValores } from "./laminas";
import { conflicto, db, entradaOtras, fallaBase, fallaInterna, leerCtx, vaciarCachesMesa, ventaPorAgrupacion, type ActorMesa, type Ctx } from "./servicio";
import { asegurarGmlEnLaminas, type ResultadoOtras } from "./servicio-otras";
import { vector2PorGmlBloque } from "./tiendas";
import type { GmlAOtrasApi, ResultadoImportacionApi, RolDecision, VistaPreviaImportacionApi } from "./tipos-api";

/**
 * Importador del prototipo (ficha 07j, §5.11). La resolución es pura (`importar.ts`); aquí se lee lo que ya hay, se arma el plan y, al importar,
 * se manda todo de una vez a `importar_mesa_prototipo` (una transacción). La vista previa no escribe nada y devuelve una huella del plan: importar
 * exige la misma huella (`409 vista_previa_distinta` si los datos cambiaron entre medias).
 */

/** Tope de valores de la corrida del prototipo (láminas × tiendas) que se mandan en una importación (I-1 de la auditoría de la 0044). */
const MAX_VALORES_IMPORTAR = 20_000;
const MENSAJE_GRANDE = "El archivo es demasiado grande para importarlo de una vez: divídelo por grupo (Hombre, Mujer, Infantil).";

const sha256 = (t: string): string => createHash("sha256").update(t).digest("hex");

type Preparado = {
  ctx: Ctx;
  anio: number;
  plan: PlanImportacion;
  vista: VistaPreviaImportacionApi;
  ventaDosAnios: ReadonlyMap<string, number>;
  /** Vínculos de «Otras» automáticas que se desactivan justo antes de la RPC (sus GML entran a láminas del archivo o su «Otras» se retira). */
  liberar: string[];
  /** «Otras» automáticas que se retiran antes de la RPC porque el archivo trae la «Otras» de su género. */
  retirar: string[];
};

async function preparar(cuerpo: ImportarCuerpo): Promise<Salida<Preparado>> {
  const anio = Number(cuerpo.meta.corte.slice(0, 4));
  const r = await leerCtx(undefined);
  if (r.respuesta) return r;
  const ctx = r.data;
  // El prototipo es del año en curso: un archivo de otro año no se importa (su mesa ya está cerrada o aún no existe).
  // Año pasado: `anio_solo_lectura` (su mesa quedó cerrada); año futuro: `anio_distinto` (su mesa aún no existe). Mensaje con los dos años.
  if (anio !== ctx.anioActual) return conflicto(MENSAJES.anio_archivo(anio, ctx.anioActual), anio < ctx.anioActual ? "anio_solo_lectura" : "anio_distinto");
  const d = db();
  const [arbol, laminas, vinculos, origenes, plan, ams, perfiles, existe] = await Promise.all([
    cargarEstadoArbol(d),
    leerLaminas(d),
    leerVinculos(d),
    leerOrigenesDecisiones(d, anio),
    leerPlanLuis(d, anio),
    leerAgrupacionesActivas(d),
    leerPerfilesAsignables(d),
    existeCorridaPrototipo(d, anio, cuerpo.archivo.huella),
  ]);
  if (arbol.error) return fallaBase(arbol.error, "leer el árbol");
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de las láminas");
  if (origenes.error) return fallaBase(origenes.error, "leer las decisiones del año");
  if (plan.error) return fallaBase(plan.error, "leer el plan de Luis");
  if (ams.error) return fallaBase(ams.error, "leer las agrupaciones de marca");
  if (perfiles.error) return fallaBase(perfiles.error, "leer los perfiles");
  if (existe.error) return fallaBase(existe.error, "leer las corridas del prototipo");

  // «Otras» automáticas libres (H2 de QA): activas, creadas por la mesa (`origen = 'mesa'`) y sin ninguna decisión de ningún año. Sus GML cuentan
  // como LIBRES para el archivo: si una lámina del archivo los trae, se sacan de esa «Otras» antes de la RPC (que si no los vería «en otra lámina»).
  const otrasMesa = laminas.data.filter((l) => l.activo && l.es_otras && l.origen === "mesa").map((l) => l.id);
  const decOtras = await leerDecisionesDeLaminas(d, otrasMesa);
  if (decOtras.error) return fallaBase(decOtras.error, "leer las decisiones de las «Otras»");
  const conDecision = new Set(decOtras.data.map((x) => x.lamina_id));
  const otrasLibres = new Set(otrasMesa.filter((id) => !conDecision.has(id)));
  const activas = new Set(laminas.data.filter((l) => l.activo).map((l) => l.id));
  const gmlPorLamina = new Map<string, string[]>();
  const gmlEnLamina = new Map<string, string>();
  for (const v of vinculos.data) {
    gmlPorLamina.set(v.lamina_id, [...(gmlPorLamina.get(v.lamina_id) ?? []), v.gml_id]);
    if (activas.has(v.lamina_id) && !otrasLibres.has(v.lamina_id)) gmlEnLamina.set(v.gml_id, v.lamina_id);
  }
  const existentes: EstadoImportado = {
    laminas: new Map(laminas.data.map((l) => [l.id, { titulo: l.titulo, genero_id: l.genero_id, mundo_id: l.mundo_id, es_otras: l.es_otras, gml_ids: gmlPorLamina.get(l.id) ?? [] }])),
    gmlEnLamina,
    huellasDecision: new Set(origenes.data.filter((o) => o.huella_origen).map((o) => `${o.lamina_id}|${o.huella_origen}`)),
    laminasConVersionesMesa: new Set(origenes.data.filter((o) => o.origen !== "prototipo").map((o) => o.lamina_id)),
    planLuis: new Map(plan.data.map((p) => [p.luis_grupo, { real_anterior: p.real_anterior, real_ytd: p.real_ytd, cierre: p.cierre, siguiente: p.siguiente }])),
    corridaPrototipoExiste: existe.data,
  };

  // Venta de `Y−1` por GML (mundo de la lámina, avisos): de la corrida de referencia, sin otra lectura de venta.
  const ventaAnterior = new Map<string, number>();
  // Venta de `Y−1` + `Y` por GML: alcance de «todo GML en una lámina» (2026-12-02).
  let ventaDosAnios = new Map<string, number>();
  if (ctx.referencia) {
    const vc = await leerValoresCorrida(d, { corrida_id: ctx.referencia.id, gml_ids: null, lamina_ids: null });
    if (vc.error) return fallaBase(vc.error, "leer la corrida de referencia");
    for (const v of vc.data?.motor ?? []) ventaAnterior.set(v.gml_id, (ventaAnterior.get(v.gml_id) ?? 0) + (v.historia[2] ?? 0));
    ventaDosAnios = ventaDeValores(vc.data?.motor ?? []);
  }
  // Vigente de Vector2 por GML y bloque (pesos de las aprobaciones con varios GML, B2): la proyección en trabajo más reciente del año.
  let v2: Map<string, Record<string, number>> | null = null;
  const proy = ctx.proyecciones[0];
  if (proy) {
    const v = await leerVector2(d, { proyeccion_id: proy.id, gml_ids: null, puente: null });
    if (v.error) return fallaBase(v.error, "leer Vector2");
    if (!v.data) return fallaInterna("leer Vector2");
    v2 = vector2PorGmlBloque(v.data.filas, anio);
  }

  const entrada = {
    anio,
    meta: cuerpo.meta,
    archivo: cuerpo.archivo,
    laminas: cuerpo.laminas,
    decisiones: cuerpo.decisiones,
    arbol: arbol.estado,
    mundoVacioId: cuerpo.mundo_vacio_id,
    malClasificados: cuerpo.mal_clasificados,
    tiendas: ctx.tiendasMaestro.map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre, tipo: t.tipo })),
    aperturas: ctx.tiendas.tiendasPorAnio.aperturas,
    agrupaciones: ams.data,
    existentes,
    usuarios: new Map(cuerpo.usuarios.map((u) => [u.por, u.perfil_id])),
    ventaAnteriorPorGml: ventaAnterior,
    vector2PorGmlBloque: v2,
    ventaPorGmlAgrupacion: null,
    sha256,
  };
  let resuelto = resolverPrototipo(entrada);
  // [D6] Con varios GML, la base de mix de cada GML sale de Vector2: se lee la venta solo de esos GML y se resuelve otra vez.
  const varios = [...new Set(resuelto.decisiones.filter((x) => x.tipo === "aprobacion" && x.gml_ids.length > 1).flatMap((x) => x.gml_ids))];
  if (varios.length > 0) {
    const venta = await ventaPorAgrupacion(ctx, varios);
    if (venta.respuesta) return venta;
    const porGml = new Map<string, Map<string, VentaTrienal>>(Object.entries(venta.data).map(([g, m]) => [g, new Map(Object.entries(m))]));
    resuelto = resolverPrototipo({ ...entrada, ventaPorGmlAgrupacion: porGml });
  }
  const huella = sha256(canonico({ laminas: resuelto.laminas, plan_luis: resuelto.planLuis, valores: resuelto.valores, decisiones: resuelto.decisiones, vista: resuelto.vista }));
  // «Todo GML en una lámina» (2026-12-02): qué GML del alcance quedan sin lámina con lo que crea el archivo y van a su «Otras» (sin escribir).
  const nuevas = resuelto.laminas.filter((l) => !existentes.laminas.has(l.id));
  // «Otras» libres que el archivo reemplaza (trae una «Otras» nueva del mismo género: la base admite una activa por género) y vínculos que se
  // desactivan antes de la RPC: los de esas «Otras» y los de los GML que entran a una lámina nueva del archivo.
  const generoOtrasNueva = new Set(nuevas.filter((l) => l.es_otras).map((l) => l.genero_id));
  const retirar = laminas.data.filter((l) => otrasLibres.has(l.id) && generoOtrasNueva.has(l.genero_id)).map((l) => l.id);
  const gmlDeNuevas = new Set(nuevas.flatMap((l) => l.gml.map((g) => g.gml_id)));
  const liberar = vinculos.data.filter((v) => otrasLibres.has(v.lamina_id) && (retirar.includes(v.lamina_id) || gmlDeNuevas.has(v.gml_id)));
  const sim = await asegurarGmlEnLaminas(d, {
    ...entradaOtras(ctx, ventaDosAnios, ctx.proyecciones.map((x) => x.id)),
    extra: { laminas: nuevas.map((l) => ({ id: l.id, genero_id: l.genero_id, es_otras: l.es_otras })), vinculos: nuevas.flatMap((l) => l.gml.map((g) => ({ lamina_id: l.id, gml_id: g.gml_id }))),
      aprobadas: resuelto.decisiones.filter((x) => x.tipo === "aprobacion").map((x) => x.lamina_id),
      retiradas: retirar,
    },
    simular: true,
  });
  if (sim.respuesta) return sim;
  const gmlAOtras = { ...vistaGmlAOtras(ctx, sim.data), sacados_de_otras: [...new Set(liberar.map((v) => v.gml_id))].sort(), otras_retiradas: retirar };
  const rolDe = (r: string): RolDecision => (r === "admin" ? "admin" : "planner");
  // Propuesta de perfil para los usuarios sin asignar: el perfil cuyo nombre (o la parte local del correo) coincide con el identificador del prototipo.
  const proponer = (por: string): string | null => {
    const n = normalizarNombre(por);
    const p = perfiles.data.filter((x) => normalizarNombre(x.nombre ?? "") === n || normalizarNombre(x.email.split("@")[0] ?? "") === n || normalizarNombre((x.nombre ?? "").split(" ")[0] ?? "") === n);
    return p.length === 1 ? p[0].id : null;
  };
  return listo({
    ctx,
    anio,
    ventaDosAnios,
    liberar: liberar.map((v) => v.id),
    retirar,
    plan: resuelto,
    vista: {
      ...resuelto.vista,
      usuarios: resuelto.vista.usuarios.map((u) => ({ ...u, perfil_id: u.perfil_id ?? proponer(u.por) })),
      perfiles: perfiles.data.map((p) => ({ id: p.id, nombre: (p.nombre ?? "").trim() || p.email, rol: rolDe(p.rol) })),
      gml_a_otras: gmlAOtras,
      huella_previa: huella,
    },
  });
}

/** La tarjeta «GML sin lámina que van a Otras» de la vista previa, con nombre, género y venta. */
function vistaGmlAOtras(ctx: Ctx, r: ResultadoOtras): Pick<VistaPreviaImportacionApi["gml_a_otras"], "agregar" | "bloqueados" | "otras_nuevas"> {
  const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
  const fila = (x: { gml_id: string; lamina_id: string; venta: number }): GmlAOtrasApi => {
    const n = nodos.get(x.gml_id);
    return { gml_id: x.gml_id, nombre: ctx.maestros.tablero.nombres.linea.get(x.gml_id) ?? n?.nombre ?? x.gml_id, genero: (n && ctx.generos.get(n.genero_id)?.nombre) ?? "", venta: x.venta, lamina_id: x.lamina_id };
  };
  return { agregar: r.plan.agregar.map(fila), bloqueados: [...r.plan.bloqueados, ...r.plan.en_lamina_retirada].map(fila), otras_nuevas: r.plan.crear.map((c) => c.id) };
}

const destinoInvalido = (p: PlanImportacion["destinoInvalido"] & object): Salida<never> =>
  conflicto(MENSAJES.destino_invalido(p.gml), "destino_invalido", 409, { lamina_id: p.lamina_id, gml: p.gml });

/** `POST /api/mesa/importar/previsualizar` (y `/api/mesa/importar` con `simular`): no escribe nada. */
export async function previsualizarImportacion(cuerpo: ImportarCuerpo): Promise<Salida<VistaPreviaImportacionApi>> {
  const p = await preparar(cuerpo);
  if (p.respuesta) return p;
  if (p.data.plan.destinoInvalido) return destinoInvalido(p.data.plan.destinoInvalido);
  return listo(p.data.vista);
}

const numero = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);

/** `POST /api/mesa/importar`: exige la huella de la vista previa y manda todo en una transacción. */
export async function importarPrototipoMesa(cuerpo: ImportarCuerpo, actor: ActorMesa): Promise<Salida<{ resultado: ResultadoImportacionApi; status: 200 | 201 }>> {
  const p = await preparar(cuerpo);
  if (p.respuesta) return p;
  const { plan, vista, anio, ctx, liberar, retirar } = p.data;
  if (!cuerpo.huella_previa || cuerpo.huella_previa !== vista.huella_previa) return conflicto(MENSAJES.vista_previa_distinta, "vista_previa_distinta");
  if (plan.destinoInvalido) return destinoInvalido(plan.destinoInvalido);
  if (plan.valores.length > MAX_VALORES_IMPORTAR || plan.planLuis.length > MAX_LAMINAS_IMPORTAR) return conflicto(MENSAJE_GRANDE, "demasiado_grande", 413);
  if (plan.faltanUsuarios.length > 0) return conflicto(MENSAJES.usuarios_sin_perfil, "usuarios_sin_perfil", 409, { usuarios: plan.faltanUsuarios });

  // Sacar de las «Otras» automáticas lo que el archivo reclama (H2), justo antes de la RPC: primero los vínculos y después las «Otras» que se
  // retiran. No cabe en la transacción de la RPC sin migración: si la RPC fallara después, esos GML quedan sin lámina hasta la próxima lectura de
  // la mesa, que los vuelve a mandar a su «Otras».
  const d = db();
  if (liberar.length > 0) {
    const l = await cambiarActivoVinculos(d, liberar, false);
    if (l.error) return fallaBase(l.error, "sacar GML de «Otras líneas menores»");
  }
  for (const id of retirar) {
    const x = await actualizarLamina(d, id, { activo: false });
    if (x.error) return fallaBase(x.error, "retirar la «Otras líneas menores» automática");
  }
  const r = await importarPrototipo(d, {
    anio,
    perfil_id: actor.id,
    usuario_nombre: actor.nombre,
    laminas: plan.laminas,
    plan_luis: plan.planLuis,
    corrida: {
      k_prima: `${cuerpo.meta.corte.slice(0, 7)}-01`,
      parametros: {},
      bloques: ctx.tiendas.bloques,
      huella: cuerpo.archivo.huella,
      archivo_prototipo: { nombre: cuerpo.archivo.nombre, corte: cuerpo.meta.corte, huella: cuerpo.archivo.huella },
      resumen: { valores: plan.valores.length, laminas: new Set(plan.valores.map((v) => v.lamina_id)).size },
      valores: plan.valores,
    },
    decisiones: plan.decisiones,
  });
  // Tras importar (aunque falle a medias no hay medias: es una transacción) los valores de una corrida prototipo pueden haber crecido.
  vaciarCachesMesa();
  // Un único violado dentro de la RPC (otra importación o un cambio entre la vista previa y ahora, H3 de QA): la vista previa ya no vale.
  if (r.error?.code === "23505") return conflicto(MENSAJES.vista_previa_distinta, "vista_previa_distinta");
  if (r.error) return fallaBase(r.error, "importar el prototipo");
  if (!r.data) return fallaInterna("importar el prototipo");
  const codigo = r.data.codigo;
  if (typeof codigo === "string") {
    if (codigo === "usuarios_sin_perfil") return conflicto(MENSAJES.usuarios_sin_perfil, "usuarios_sin_perfil", 409, { perfiles: Array.isArray(r.data.perfiles) ? r.data.perfiles : [] });
    if (codigo === "demasiado_grande" || codigo === "demasiados_valores") return conflicto(MENSAJE_GRANDE, "demasiado_grande", 413);
    if (codigo === "destino_invalido") return conflicto(MENSAJES.destino_invalido(String(r.data.gml_id ?? "")), "destino_invalido", 409, { lamina_id: r.data.lamina_id ?? null });
    return fallaInterna(`importar el prototipo: ${codigo}`);
  }
  // «Todo GML en una lámina» (2026-12-02): con lo ya importado en la base, los GML del alcance sin lámina van a la «Otras» de su género.
  const otras = await asegurarGmlEnLaminas(d, { ...entradaOtras(ctx, p.data.ventaDosAnios, ctx.proyecciones.map((x) => x.id)), actor: { id: actor.id, nombre: actor.nombre }, simular: false });
  if (otras.respuesta) return otras;
  const c = (r.data.conteos ?? {}) as Record<string, unknown>;
  const omitidos = Array.isArray(r.data.omitidos) ? (r.data.omitidos as ResultadoImportacionApi["omitidos"]) : [];
  const repetida = r.data.repetida === true && otras.data.agregados === 0 && otras.data.creadas.length === 0 && liberar.length === 0 && retirar.length === 0;
  return listo({
    resultado: {
      repetida,
      corrida_id: typeof r.data.corrida_id === "string" ? r.data.corrida_id : null,
      conteos: {
        laminas_creadas: numero(c.laminas_creadas),
        laminas_existentes: numero(c.laminas_existentes),
        vinculos: numero(c.vinculos),
        grupos: numero(c.grupos),
        plan_luis_nuevos: numero(c.plan_luis_nuevos),
        plan_luis_iguales: numero(c.plan_luis_iguales),
        plan_luis_reemplazados: numero(c.plan_luis_reemplazados),
        corrida_creada: c.corrida_creada === true,
        valores: numero(c.valores),
        decisiones: numero(c.decisiones),
        decisiones_ya_importadas: numero(c.decisiones_ya_importadas),
        gml_a_otras: otras.data.agregados,
        otras_creadas: otras.data.creadas.length,
      },
      omitidos,
    },
    status: repetida ? 200 : 201,
  });
}
