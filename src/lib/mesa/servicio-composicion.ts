import { cargarEstadoArbol } from "@/lib/arbol/consultas";
import { listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { MENSAJES } from "./avisos";
import { conCandadoMesa } from "./candado";
import {
  actualizarLamina,
  crearLaminas,
  desactivarLamina,
  desactivarVinculos,
  insertarVinculos,
  leerDecisionesResumen,
  leerLaminas,
  leerVinculos,
  reactivarVinculo,
  subirVersionComposicion,
  type LaminaNueva,
} from "./consultas";
import type { LaminaPropiaCuerpo } from "./esquemas";
import { destinoPropio, gmlDelArbol, laminasReutilizables, notaPropia, titulosActivos, versionesPorLamina } from "./laminas";
import { conflicto, db, fallaBase, leerCtx, resumenDeLamina, vaciarCachesMesa, type ActorMesa, type Ctx } from "./servicio";
import type { LaminaPropiaApi } from "./tipos-api";

/**
 * Composición de las láminas (ficha E1c, §5.3). `moverGml` es la ÚNICA implementación de «mover un GML entre láminas» (R-P7, R57): la usan el
 * catálogo (promociones, GML a «Otras» y deshacer), el importador (promociones y [D9]) y «Darle lámina propia»; E3a le añadirá los otros destinos.
 * Sin migración: pocas sentencias idempotentes sobre tablas editables, siempre DENTRO del candado de la mesa (`conCandadoMesa`), que quien llama
 * ya tomó. Datos con `supabaseAdmin()` (el `db` que se pasa).
 */

/** Un GML que pasa de una lámina (o de ninguna) a otra. */
export type MovimientoGml = {
  gml_id: string;
  /** Vínculo activo de origen (se desactiva); `null` si el GML no tenía lámina. */
  vinculo_id: string | null;
  desde: string | null;
  hacia: string;
  rol: "propio" | "mal_clasificado";
  destino_gml_id: string | null;
};

export type OperacionComposicion = {
  /** Láminas que se crean antes de mover (un solo `insert`). */
  crear: readonly LaminaNueva[];
  movimientos: readonly MovimientoGml[];
  /** Láminas que se desactivan si quedan sin GML activos (R-C4: «Otras» sin versiones en `Y`; propias sin versiones en [D9] y deshacer). */
  vaciables: readonly string[];
  /** Láminas que se desactivan siempre al final (deshacer catálogo: la propia que devolvió su GML). */
  desactivar?: readonly string[];
};

export type ResultadoComposicion = {
  /** `true` si una lámina nueva chocó con un único (`23505`): quien llama relee y planifica otra vez. */
  conflicto: boolean;
  creadas: string[];
  movidos: string[];
  /** GML que no se pudieron insertar y cuyo vínculo original se reactivó (compensación). */
  compensados: string[];
  /** GML que quedaron sin lámina porque la compensación también falló (repetir la acción lo completa). */
  sin_lamina: string[];
  desactivadas: string[];
};

/**
 * Mueve GML entre láminas, en este orden (R-C6, R-P2): (1) crea las láminas nuevas; (2) desactiva los vínculos de origen; (3) inserta los nuevos;
 * (4) compensa los que no entraron reactivando su vínculo original; (5) desactiva las vaciables que quedaron sin GML; (6) sube
 * `version_composicion` de las láminas cuyo conjunto cambió (una lámina recién creada queda en 1). Llamar con el candado tomado.
 */
export async function moverGml(d: Db, op: OperacionComposicion): Promise<Salida<ResultadoComposicion>> {
  const r: ResultadoComposicion = { conflicto: false, creadas: [], movidos: [], compensados: [], sin_lamina: [], desactivadas: [] };
  const c = await crearLaminas(d, op.crear);
  if (c.error?.code === "23505") return listo({ ...r, conflicto: true });
  if (c.error) return fallaBase(c.error, "crear las láminas");
  r.creadas = c.data.map((l) => l.id);
  const origen = op.movimientos.filter((m) => m.vinculo_id !== null).map((m) => m.vinculo_id as string);
  if (origen.length > 0) {
    const x = await desactivarVinculos(d, origen);
    if (x.error) return fallaBase(x.error, "sacar los GML de su lámina");
  }
  const ins = await insertarVinculos(
    d,
    op.movimientos.map((m) => ({ lamina_id: m.hacia, gml_id: m.gml_id, rol: m.rol, destino_gml_id: m.destino_gml_id }))
  );
  const entraron = new Set(ins.data);
  for (const m of op.movimientos) {
    if (entraron.has(m.gml_id)) {
      r.movidos.push(m.gml_id);
      continue;
    }
    if (m.vinculo_id === null) {
      r.sin_lamina.push(m.gml_id);
      continue;
    }
    const v = await reactivarVinculo(d, m.vinculo_id);
    if (v.error || v.data === 0) {
      console.error("[mesa]", JSON.stringify({ evento: "mover_gml_sin_compensar", gml_id: m.gml_id, desde: m.desde, hacia: m.hacia }));
      r.sin_lamina.push(m.gml_id);
    } else r.compensados.push(m.gml_id);
  }
  if (ins.error) return fallaBase(ins.error, "agregar los GML a su lámina");

  const vaciables = [...new Set(op.vaciables)];
  if (vaciables.length > 0) {
    const quedan = await leerVinculos(d, vaciables);
    if (quedan.error) return fallaBase(quedan.error, "leer los GML que quedan");
    const conGml = new Set(quedan.data.map((v) => v.lamina_id));
    for (const id of vaciables) {
      if (conGml.has(id)) continue;
      const x = await desactivarLamina(d, id);
      if (x.error) return fallaBase(x.error, "desactivar la lámina vacía");
      r.desactivadas.push(id);
    }
  }
  for (const id of op.desactivar ?? []) {
    if (r.desactivadas.includes(id)) continue;
    const x = await desactivarLamina(d, id);
    if (x.error) return fallaBase(x.error, "desactivar la lámina");
    r.desactivadas.push(id);
  }
  const movidos = new Set(r.movidos);
  const creadas = new Set(r.creadas);
  const tocadas = new Set<string>();
  for (const m of op.movimientos) {
    if (!movidos.has(m.gml_id)) continue;
    if (m.desde) tocadas.add(m.desde);
    tocadas.add(m.hacia);
  }
  const subir = [...tocadas].filter((id) => !creadas.has(id)).sort();
  if (subir.length > 0) {
    const s = await subirVersionComposicion(d, subir);
    if (s.error) return fallaBase(s.error, "subir la versión de composición");
  }
  if (r.movidos.length > 0 || r.creadas.length > 0 || r.desactivadas.length > 0) vaciarCachesMesa();
  return listo(r);
}

// ─── Árbol para el catálogo y la composición: `gmlDelArbol` vive en `laminas.ts` (puro; también lo usa el detalle) ───
export { gmlDelArbol };

const fechaCorta = (hoy: string): string => `${hoy.slice(8, 10)}/${hoy.slice(5, 7)}/${hoy.slice(0, 4)}`;

// ─── «Darle lámina propia» (§5.3, R-P1 a R-P6) ───

/**
 * `POST /api/mesa/laminas/[id]/lamina-propia`: el GML `g` de la «Otras» `id` pasa a una lámina propia nueva con el id que le daría el catálogo.
 * Dentro del candado: relee la «Otras» y su versión máxima en `Y` (debe ser `version_vista`), crea o reutiliza la lámina, mueve el GML con
 * `moverGml` y desactiva la «Otras» si queda vacía. Idempotente: si `g` ya está en una lámina propia de un solo GML → `ya_tenia`.
 */
export async function darLaminaPropia(id: string, cuerpo: LaminaPropiaCuerpo, actor: ActorMesa): Promise<Salida<{ resultado: LaminaPropiaApi; status: 200 | 201 }>> {
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  const ctx = r.data;
  if (ctx.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(ctx.texto), "anio_solo_lectura");
  return conCandadoMesa(ctx.anio, async () => {
    // El contexto se relee dentro del candado: lo que cambió un proceso que terminó entre la primera lectura y el candado (una corrida nueva) ya se ve.
    const rc = await leerCtx(cuerpo.anio, { fresco: true });
    if (rc.respuesta) return rc;
    const ctxC = rc.data;
    if (ctxC.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(ctxC.texto), "anio_solo_lectura");
    for (let vuelta = 0; ; vuelta++) {
      const p = await intentarLaminaPropia(ctxC, id, cuerpo, actor);
      if (p.respuesta) return p;
      if (p.data.tipo === "listo") return listo({ resultado: p.data.resultado, status: p.data.status });
      if (vuelta > 0) return conflicto(MENSAJES.conflicto_reintentar, "conflicto_reintentar");
    }
  });
}

type Intento = { tipo: "listo"; resultado: LaminaPropiaApi; status: 200 | 201 } | { tipo: "otra_vuelta" };

async function intentarLaminaPropia(ctx: Ctx, id: string, cuerpo: LaminaPropiaCuerpo, actor: ActorMesa): Promise<Salida<Intento>> {
  const d = db();
  const [laminas, vinculos, decisiones, arbol] = await Promise.all([leerLaminas(d), leerVinculos(d), leerDecisionesResumen(d), cargarEstadoArbol(d)]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de las láminas");
  if (decisiones.error) return fallaBase(decisiones.error, "leer las decisiones");
  if (arbol.error) return fallaBase(arbol.error, "leer el árbol");
  const lam = new Map(laminas.data.map((l) => [l.id, l]));
  const O = lam.get(id);
  if (!O) return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
  // Solo desde una «Otras» (R-P6), también en la rama idempotente: con otra lámina no se devuelve el resumen de nadie.
  if (!O.es_otras) return conflicto(MENSAJES.no_es_otras, "no_es_otras");
  const activos = vinculos.data.filter((v) => lam.get(v.lamina_id)?.activo);
  const actual = activos.find((v) => v.gml_id === cuerpo.gml_id);
  // Idempotente (R-P5): el GML ya está en una lámina propia de un solo GML. Va ANTES de exigir que la «Otras» siga activa: si el GML era el único,
  // la «Otras» quedó desactivada y el reintento (doble clic, red, la segunda persona) debe recibir `ya_tenia`, no 404.
  if (actual && actual.lamina_id !== id) {
    const L = lam.get(actual.lamina_id);
    if (L && !L.es_otras && activos.filter((v) => v.lamina_id === L.id).length === 1) {
      const res = await resumenDeLamina(ctx, L.id);
      if (res.respuesta) return res;
      const otras = O.activo ? await resumenDeLamina(ctx, id) : null;
      const otrasRes = otras && !otras.respuesta ? otras.data : null;
      return listo({ tipo: "listo", resultado: { ya_tenia: true, lamina: res.data, otras: otrasRes, otras_desactivada: !O.activo }, status: 200 });
    }
  }
  if (!O.activo) return conflicto(MENSAJES.lamina_no_encontrada, "lamina_no_encontrada", 404);
  if (!actual || actual.lamina_id !== id) return conflicto(MENSAJES.gml_no_esta, "gml_no_esta");
  if (actual.rol !== "propio") return conflicto(MENSAJES.no_es_otras, "no_es_otras");
  const nodos = gmlDelArbol(arbol.estado);
  const g = nodos.get(cuerpo.gml_id);
  if (!g || !g.activo) return conflicto("Ese GML está inactivo en el árbol: no se le puede dar lámina propia.", "gml_inactivo");
  const v = versionesPorLamina(decisiones.data, ctx.anio);
  // R-P3: con aprobación vigente en `Y` se bloquea (no basta con confirmar). Una aprobación de un año cerrado no bloquea.
  if (v.aprobadasY.has(id)) return conflicto(MENSAJES.otras_aprobada(O.titulo), "otras_aprobada");
  const maxY = v.maxVersionY.get(id) ?? 0;
  if (maxY !== cuerpo.version_vista) return conflicto(MENSAJES.lamina_cambio(null, null), "lamina_cambio", 409, { version: maxY });
  // R-P4: con ajustes guardados en `Y` (sin aprobación) hay que confirmar.
  if (v.conVersionesY.has(id) && !cuerpo.confirmo_ajustes) return conflicto(MENSAJES.ajustes_sin_confirmar(O.titulo), "ajustes_sin_confirmar");
  const codigo = ctx.generos.get(g.genero_id)?.codigo;
  if (!codigo) return conflicto(MENSAJES.no_es_otras, "no_es_otras");

  const conVinculos = new Set(activos.map((x) => x.lamina_id));
  const destino = destinoPropio(g, codigo, {
    ocupados: new Set(laminas.data.map((l) => l.id)),
    titulos: titulosActivos(laminas.data),
    reutilizables: laminasReutilizables(laminas.data, conVinculos, v.conVersiones),
  });
  const nueva: LaminaNueva = {
    id: destino.lamina_id,
    genero_id: g.genero_id,
    mundo_id: g.mundo_id,
    titulo: destino.titulo,
    es_otras: false,
    nota: notaPropia({ nombre: actor.nombre, fecha: fechaCorta(hoyLima()), otras: O.titulo }),
  };
  if (destino.reutiliza) {
    // La lámina vacía que se reutiliza pudo nacer del catálogo (tras un corte): su nota pasa a ser la de «Darle lámina propia», para que «Deshacer
    // catálogo» no la toque (R56, R60).
    const u = await actualizarLamina(d, destino.lamina_id, { nota: nueva.nota });
    if (u.error) return fallaBase(u.error, "anotar la lámina reutilizada");
  }
  const m = await moverGml(d, {
    crear: destino.reutiliza ? [] : [nueva],
    movimientos: [{ gml_id: g.gml_id, vinculo_id: actual.id, desde: id, hacia: destino.lamina_id, rol: "propio", destino_gml_id: null }],
    vaciables: [id],
  });
  if (m.respuesta) return m;
  if (m.data.conflicto) return listo({ tipo: "otra_vuelta" });
  if (m.data.movidos.length === 0) return conflicto(MENSAJES.conflicto_reintentar, "conflicto_reintentar");
  console.info("[mesa]", JSON.stringify({ evento: "lamina_propia", anio: ctx.anio, perfil_id: actor.id, gml_id: g.gml_id, desde: id, hacia: destino.lamina_id }));
  const res = await resumenDeLamina(ctx, destino.lamina_id);
  if (res.respuesta) return res;
  const desactivada = m.data.desactivadas.includes(id);
  let otras: LaminaPropiaApi["otras"] = null;
  if (!desactivada) {
    const o = await resumenDeLamina(ctx, id);
    if (o.respuesta) return o;
    otras = o.data;
  }
  return listo({ tipo: "listo", resultado: { ya_tenia: false, lamina: res.data, otras, otras_desactivada: desactivada }, status: 201 });
}
