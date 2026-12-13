import { createHash } from "node:crypto";
import { cargarEstadoArbol } from "@/lib/arbol/consultas";
import { listo, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { MENSAJES, mesCorto } from "./avisos";
import { candadoTomado, conCandadoMesa, ocupado } from "./candado";
import { actualizarLamina, leerDecisionesResumen, leerGmlDeProyecciones, leerLaminas, leerVinculos, type LaminaDb, type LaminaNueva, type VinculoDb } from "./consultas";
import type { CatalogoCuerpo, CrearCatalogoCuerpo, DeshacerCatalogoCuerpo } from "./esquemas";
import {
  MAX_VINCULOS_CATALOGO,
  notaCatalogo,
  planCatalogo,
  planCatalogoVacio,
  planDeshacer,
  ventaCatalogo,
  versionesPorLamina,
  type GmlCatalogo,
  type PlanCatalogo,
} from "./laminas";
import { conflicto, db, fallaBase, leerCtx, valoresDeCorrida, type ActorMesa, type Ctx } from "./servicio";
import { gmlDelArbol, moverGml, type MovimientoGml } from "./servicio-composicion";
import type { ResultadoCatalogoApi, ResultadoDeshacerApi, VistaPreviaCatalogoApi, VistaPreviaDeshacerApi } from "./tipos-api";

/**
 * Catálogo de láminas desde Vector2 (ficha E1c, §5.1) y «Deshacer catálogo» (R-C13). La regla es pura (`planCatalogo`, `planDeshacer` de
 * `laminas.ts`); aquí se lee lo que hay (corrida vigente, árbol, láminas, vínculos y decisiones) y se escribe con `moverGml` dentro del candado de la
 * mesa. Vista previa sin escribir con huella: crear exige la misma (`409 vista_previa_distinta`). Solo admin (lo comprueba la ruta).
 */

const sha256 = (t: string): string => createHash("sha256").update(t).digest("hex");
const fechaCorta = (hoy: string): string => `${hoy.slice(8, 10)}/${hoy.slice(5, 7)}/${hoy.slice(0, 4)}`;

type Leido = { ctx: Ctx; laminas: LaminaDb[]; vinculos: VinculoDb[]; decisiones: { lamina_id: string; anio: number; version: number; tipo: string }[] };

async function leerBase(ctx: Ctx, exigirCorrida: boolean): Promise<Salida<Leido>> {
  if (ctx.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(ctx.texto), "anio_solo_lectura");
  if (exigirCorrida && !ctx.vigente) return conflicto(MENSAJES.sin_corrida_catalogo, "sin_corrida");
  const d = db();
  const [laminas, vinculos, decisiones] = await Promise.all([leerLaminas(d), leerVinculos(d), leerDecisionesResumen(d)]);
  if (laminas.error) return fallaBase(laminas.error, "leer las láminas");
  if (vinculos.error) return fallaBase(vinculos.error, "leer los GML de las láminas");
  if (decisiones.error) return fallaBase(decisiones.error, "leer las decisiones");
  return listo({ ctx, laminas: laminas.data, vinculos: vinculos.data, decisiones: decisiones.data });
}

type PreparadoCatalogo = Leido & { plan: PlanCatalogo; vista: VistaPreviaCatalogoApi };

async function prepararCatalogo(c: Ctx, umbral: number, excluir: readonly string[]): Promise<Salida<PreparadoCatalogo>> {
  const b = await leerBase(c, true);
  if (b.respuesta) return b;
  const { ctx } = b.data;
  const vigente = ctx.vigente;
  if (!vigente) return conflicto(MENSAJES.sin_corrida_catalogo, "sin_corrida");
  const d = db();
  const [vc, proy, arbol] = await Promise.all([valoresDeCorrida(vigente.id), leerGmlDeProyecciones(d, ctx.proyecciones.map((p) => p.id)), cargarEstadoArbol(d)]);
  if (vc.respuesta) return vc;
  if (proy.error) return fallaBase(proy.error, "leer los GML de la proyección en trabajo");
  if (arbol.error) return fallaBase(arbol.error, "leer el árbol");
  // R-C2: una sola fuente de venta, la historia de la corrida vigente sobre las tiendas del motor.
  const venta = ventaCatalogo(vc.data.motor, new Set(ctx.tiendas.motor.map((t) => t.id)));
  const nodos = gmlDelArbol(arbol.estado);
  const alcance: GmlCatalogo[] = [];
  for (const g of new Set([...[...venta].filter(([, v]) => v[0] !== 0 || v[1] !== 0).map(([g]) => g), ...proy.data])) {
    const n = nodos.get(g);
    if (!n || !n.activo) continue;
    const v = venta.get(g) ?? [0, 0];
    alcance.push({ gml_id: n.gml_id, genero_id: n.genero_id, mundo_id: n.mundo_id, nombre: n.nombre, mundo: n.mundo, linea: n.linea, venta_anterior: v[0], venta_anio: v[1] });
  }
  const codigoGenero = new Map([...ctx.generos].map(([id, g]) => [id, g.codigo]));
  const v = versionesPorLamina(b.data.decisiones, ctx.anio);
  const plan = planCatalogo({
    umbral,
    alcance,
    laminas: b.data.laminas,
    vinculos: b.data.vinculos,
    codigoGenero,
    conVersionesY: v.conVersionesY,
    aprobadasY: v.aprobadasY,
    conVersiones: v.conVersiones,
    excluir: new Set(excluir),
  });
  const huella = sha256(
    JSON.stringify({
      anio: ctx.anio,
      corrida: vigente.id,
      umbral,
      excluir: [...new Set(excluir)].sort(),
      propias: plan.propias.map((p) => [p.gml_id, p.lamina_id, p.desde, p.otras_id, p.reutiliza]),
      a_otras: plan.a_otras.map((x) => [x.gml_id, x.otras_id]),
      otras_crear: plan.otras_crear.map((o) => o.id),
      otras_vacias: plan.otras_vacias,
      bloqueados: plan.bloqueados.map((x) => [x.gml_id, x.motivo]),
    })
  );
  const genero = (id: string) => ctx.generos.get(id)?.nombre ?? "";
  const vista: VistaPreviaCatalogoApi = {
    anio: ctx.anio,
    corrida: { id: vigente.id, k_prima: String(vigente.k_prima).slice(0, 7) },
    umbral,
    grupos: plan.grupos,
    propias: plan.propias.map((p) => ({
      id: p.lamina_id,
      titulo: p.titulo,
      genero: genero(p.genero_id),
      mundo: nodos.get(p.gml_id)?.mundo.nombre ?? "",
      gml_id: p.gml_id,
      venta_anterior: p.venta_anterior,
      venta_anio: p.venta_anio,
      motivo: p.motivo,
      desde: p.desde,
      otras_id: p.otras_id,
      reutiliza: p.reutiliza,
    })),
    crecimiento: plan.crecimiento,
    a_otras: plan.a_otras.map((x) => ({ gml_id: x.gml_id, nombre: x.nombre, otras_id: x.otras_id, venta_anterior: x.venta_anterior, venta_anio: x.venta_anio, nueva: x.nueva })),
    otras_vacias: plan.otras_vacias,
    otras_grandes: plan.otras_grandes,
    bloqueados: plan.bloqueados,
    fuera_de_mesa: plan.fuera_de_mesa,
    slugs_ajustados: plan.slugs_ajustados,
    repetida: planCatalogoVacio(plan),
    huella_previa: huella,
  };
  return listo({ ...b.data, plan, vista });
}

/**
 * `POST /api/mesa/catalogo/previsualizar`: no escribe nada. Con `excluir_crecimiento` (los GML de crecimiento que el admin desmarcó) la huella
 * es la que exigirá crear con esas mismas exclusiones.
 */
export async function previsualizarCatalogo(cuerpo: CatalogoCuerpo): Promise<Salida<VistaPreviaCatalogoApi>> {
  // El candado se mira ANTES de las lecturas pesadas (corrida, árbol, láminas): con un cálculo en marcha no se carga la base en vano.
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  if (candadoTomado(r.data.anio)) return ocupado();
  const p = await prepararCatalogo(r.data, cuerpo.umbral, cuerpo.excluir_crecimiento);
  if (p.respuesta) return p;
  return listo(p.data.vista);
}

/** `POST /api/mesa/catalogo`: exige la huella de la vista previa y escribe con `moverGml` dentro del candado (R-C6, R-C8). */
export async function crearCatalogo(cuerpo: CrearCatalogoCuerpo, actor: ActorMesa): Promise<Salida<{ resultado: ResultadoCatalogoApi; status: 200 | 201 }>> {
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  if (r.data.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(r.data.texto), "anio_solo_lectura");
  return conCandadoMesa<{ resultado: ResultadoCatalogoApi; status: 200 | 201 }>(r.data.anio, async () => {
    for (let vuelta = 0; ; vuelta++) {
      const p = await prepararCatalogo(r.data, cuerpo.umbral, cuerpo.excluir_crecimiento);
      if (p.respuesta) return p;
      const { plan, ctx } = p.data;
      // Primera vuelta: la vista previa debe ser la misma. Segunda (tras un 23505): se planifica otra vez con lo releído, sin huella.
      if (vuelta === 0 && p.data.vista.huella_previa !== cuerpo.huella_previa) return conflicto(MENSAJES.vista_previa_distinta_catalogo, "vista_previa_distinta");
      if (planCatalogoVacio(plan)) {
        return listo({
          resultado: { repetida: true, laminas_creadas: 0, vinculos: 0, promovidos: 0, por_crecimiento: 0, a_otras: 0, otras_desactivadas: 0, bloqueados: plan.bloqueados.length },
          status: 200,
        });
      }
      // El tope cuenta solo las láminas propias (lo que el umbral gobierna). Los GML que van a «Otras» se insertan en lotes de 500 y no cuentan:
      // con la mesa vacía todo el alcance está sin lámina, y contarlos haría imposible crear el catálogo con más de 2 000 GML (QA E1c).
      const nuevos = plan.propias.length;
      if (nuevos > MAX_VINCULOS_CATALOGO) return conflicto(MENSAJES.demasiado_grande_catalogo(nuevos), "demasiado_grande", 413);
      const fecha = fechaCorta(hoyLima());
      const kPrima = mesCorto(String(ctx.vigente?.k_prima ?? ctx.kPrimaHoy).slice(0, 7)).split("-")[0];
      const crear: LaminaNueva[] = [
        ...plan.otras_crear.map((o) => ({ id: o.id, genero_id: o.genero_id, mundo_id: null, titulo: o.titulo, es_otras: true, nota: null })),
        ...plan.propias
          .filter((x) => !x.reutiliza)
          .map((x) => ({
            id: x.lamina_id,
            genero_id: x.genero_id,
            mundo_id: x.mundo_id,
            titulo: x.titulo,
            es_otras: false,
            nota: notaCatalogo({ fecha, anio: ctx.anio, umbral: cuerpo.umbral, motivo: x.motivo, venta: x.motivo === "anterior" ? x.venta_anterior : x.venta_anio, kPrima }),
          })),
      ];
      const vinculoDe = new Map(p.data.vinculos.map((v) => [`${v.lamina_id}|${v.gml_id}`, v.id]));
      const movimientos: MovimientoGml[] = [
        ...plan.propias.map((x) => ({
          gml_id: x.gml_id,
          vinculo_id: x.otras_id ? (vinculoDe.get(`${x.otras_id}|${x.gml_id}`) ?? null) : null,
          desde: x.otras_id,
          hacia: x.lamina_id,
          rol: "propio" as const,
          destino_gml_id: null,
        })),
        ...plan.a_otras.map((x) => ({ gml_id: x.gml_id, vinculo_id: null, desde: null, hacia: x.otras_id, rol: "propio" as const, destino_gml_id: null })),
      ];
      // Una lámina vacía que se reutiliza (intento cortado) lleva la nota de esta pasada: si venía de otro origen, ahora es del catálogo.
      for (const x of plan.propias.filter((y) => y.reutiliza)) {
        const nota = notaCatalogo({ fecha, anio: ctx.anio, umbral: cuerpo.umbral, motivo: x.motivo, venta: x.motivo === "anterior" ? x.venta_anterior : x.venta_anio, kPrima });
        const u = await actualizarLamina(db(), x.lamina_id, { nota });
        if (u.error) return fallaBase(u.error, "anotar la lámina reutilizada");
      }
      const m = await moverGml(db(), { crear, movimientos, vaciables: plan.otras_vacias });
      if (m.respuesta) return m;
      if (m.data.conflicto) {
        if (vuelta === 0) continue;
        return conflicto(MENSAJES.conflicto_reintentar, "conflicto_reintentar");
      }
      const movidos = new Set(m.data.movidos);
      const resultado: ResultadoCatalogoApi = {
        repetida: false,
        laminas_creadas: m.data.creadas.length,
        vinculos: m.data.movidos.length,
        promovidos: plan.propias.filter((x) => x.desde === "otras" && movidos.has(x.gml_id)).length,
        por_crecimiento: plan.propias.filter((x) => x.motivo === "crecimiento" && movidos.has(x.gml_id)).length,
        a_otras: plan.a_otras.filter((x) => movidos.has(x.gml_id)).length,
        otras_desactivadas: m.data.desactivadas.length,
        bloqueados: plan.bloqueados.length,
      };
      console.info("[mesa]", JSON.stringify({ evento: "catalogo_creado", anio: ctx.anio, perfil_id: actor.id, umbral: cuerpo.umbral, ...resultado }));
      return listo({ resultado, status: 201 });
    }
  });
}

// ─── Deshacer catálogo (R-C13) ───

async function prepararDeshacer(c: Ctx, pedidas: readonly string[] | undefined) {
  const b = await leerBase(c, false);
  if (b.respuesta) return b;
  const { ctx } = b.data;
  const v = versionesPorLamina(b.data.decisiones, ctx.anio);
  const plan = planDeshacer({
    laminas: b.data.laminas,
    vinculos: b.data.vinculos,
    codigoGenero: new Map([...ctx.generos].map(([id, g]) => [id, g.codigo])),
    conVersiones: v.conVersiones,
    aprobadasY: v.aprobadasY,
    pedidas,
  });
  const huella = sha256(JSON.stringify({ anio: ctx.anio, d: plan.deshacibles.map((x) => [x.id, x.otras_destino, x.gml.map((g) => g.gml_id)]), n: plan.no_deshacibles }));
  const nodos = new Map(ctx.maestros.nodos.map((n) => [n.id, n]));
  const vista: VistaPreviaDeshacerApi = {
    deshacibles: plan.deshacibles.map((x) => ({ id: x.id, titulo: x.titulo, gml: x.gml.map((g) => nodos.get(g.gml_id)?.nombre ?? g.gml_id).join(", "), otras_destino: x.otras_destino })),
    no_deshacibles: plan.no_deshacibles,
    huella_previa: huella,
  };
  return listo({ ...b.data, plan, vista });
}

/** `POST /api/mesa/catalogo/deshacer`: con `simular`, la vista previa; si no, exige la huella y devuelve los GML a su «Otras» con `moverGml`. */
export async function deshacerCatalogo(
  cuerpo: DeshacerCatalogoCuerpo,
  actor: ActorMesa
): Promise<Salida<{ tipo: "vista"; vista: VistaPreviaDeshacerApi } | { tipo: "resultado"; resultado: ResultadoDeshacerApi; status: 200 | 201 }>> {
  const r = await leerCtx(cuerpo.anio, { fresco: true });
  if (r.respuesta) return r;
  if (cuerpo.simular) {
    if (candadoTomado(r.data.anio)) return ocupado();
    const p = await prepararDeshacer(r.data, cuerpo.lamina_ids);
    if (p.respuesta) return p;
    return listo({ tipo: "vista", vista: p.data.vista });
  }
  if (r.data.soloLectura) return conflicto(MENSAJES.anio_solo_lectura(r.data.texto), "anio_solo_lectura");
  return conCandadoMesa<{ tipo: "resultado"; resultado: ResultadoDeshacerApi; status: 200 | 201 }>(r.data.anio, async () => {
    const p = await prepararDeshacer(r.data, cuerpo.lamina_ids);
    if (p.respuesta) return p;
    const { plan, ctx } = p.data;
    if (plan.deshacibles.length === 0) return listo({ tipo: "resultado" as const, resultado: { repetida: true, deshechas: 0, gml_a_otras: 0 }, status: 200 as const });
    if (!cuerpo.huella_previa || cuerpo.huella_previa !== p.data.vista.huella_previa) return conflicto(MENSAJES.vista_previa_distinta_catalogo, "vista_previa_distinta");
    const m = await moverGml(db(), {
      crear: plan.otras_crear.map((o) => ({ id: o.id, genero_id: o.genero_id, mundo_id: null, titulo: o.titulo, es_otras: true, nota: null })),
      movimientos: plan.deshacibles.flatMap((x) => x.gml.map((g) => ({ gml_id: g.gml_id, vinculo_id: g.vinculo_id, desde: x.id, hacia: x.otras_destino, rol: "propio" as const, destino_gml_id: null }))),
      // Solo se desactiva la propia que quedó vacía (si un GML no pudo volver, la lámina sigue activa con él).
      vaciables: plan.deshacibles.map((x) => x.id),
    });
    if (m.respuesta) return m;
    if (m.data.conflicto) return conflicto(MENSAJES.conflicto_reintentar, "conflicto_reintentar");
    const resultado: ResultadoDeshacerApi = { repetida: false, deshechas: m.data.desactivadas.length, gml_a_otras: m.data.movidos.length };
    console.info("[mesa]", JSON.stringify({ evento: "catalogo_deshecho", anio: ctx.anio, perfil_id: actor.id, ...resultado }));
    return listo({ tipo: "resultado" as const, resultado, status: 201 as const });
  });
}
