import "server-only";
import { fallaDb, falla, listo, type Salida } from "@/lib/proyeccion/servicio-base";
import { leerAgrupacionesActivas, leerGruposGmle, leerLaminas, leerPlanLuis, leerVector2, leerVinculos, type Vector2Leido } from "./consultas";
import { ordenarLista } from "./laminas";
import { puenteSinVentaDe, type HechoAgrupacion } from "./stock";
import { parametrosMotorDe } from "./motor";
import { cargarLamina, contextoStockDe, db, detalleDe, leerCtx, proyeccionMirada, puenteDe, ventaPorAgrupacion, ventaPuenteSiguiente, type PrecargaMesa } from "./servicio";
import { rotuloStock } from "./servicio-stock";
import type { LaminaDetalleApi, LaminaExportarApi, MesaExportarApi } from "./tipos-api";
import type { ExportarQuery } from "./esquemas";

/**
 * `GET /api/mesa/exportar` (ficha 07j §3.1 y §8): todas las láminas del grupo (o todas) con tiendas, agrupaciones, stock, llegadas y GMLE, para
 * que el navegador arme el Excel con SheetJS (`src/lib/mesa/excel.ts`, como el resto de las descargas del repo). Lee UNA vez lo común (láminas,
 * vínculos, plan de Luis, grupos de GMLE, Vector2 con el puente, venta por agrupación de todos los GML y el contexto de stock) y arma cada lámina
 * con el MISMO `detalleDe` de la pantalla: lo que sale en el Excel es lo que se ve. Sin el detalle de llegadas (`detalle: null`) para no pasar
 * de 1,5 MB.
 */

/** Láminas que se arman a la vez (cada una lee sus versiones y, si está aprobada, su foto). */
const PARALELO = 6;

async function enParalelo<T, R>(items: readonly T[], limite: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const salida = new Array<R>(items.length);
  let siguiente = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, items.length) }, async () => {
      for (;;) {
        const i = siguiente++;
        if (i >= items.length) return;
        salida[i] = await f(items[i]);
      }
    })
  );
  return salida;
}

/** Lo que solo sirve en pantalla no viaja al Excel. */
const SOLO_PANTALLA = new Set<string>(["comparacion", "como_se_proyecta", "corrida_guardado", "puede_editar", "venta_por_gml"]);

const paraExcel = (l: LaminaDetalleApi): LaminaExportarApi => {
  const resto = Object.fromEntries(Object.entries(l).filter(([k]) => !SOLO_PANTALLA.has(k))) as LaminaExportarApi;
  return { ...resto, agrupaciones: l.agrupaciones.map((a) => ({ ...a, detalle: null })) };
};

export async function exportarMesa(q: ExportarQuery): Promise<Salida<MesaExportarApi>> {
  const r = await leerCtx(q.anio);
  if (r.respuesta) return r;
  const ctx = r.data;
  const proy = await proyeccionMirada(ctx, q.proyeccion);
  if (proy.respuesta) return proy;
  const d = db();
  const [laminas, vinculos, plan, ams] = await Promise.all([leerLaminas(d), leerVinculos(d), leerPlanLuis(d, ctx.anio), leerAgrupacionesActivas(d)]);
  if (laminas.error) return fallaDb(laminas.error, "mesa: leer las láminas");
  if (vinculos.error) return fallaDb(vinculos.error, "mesa: leer los GML de las láminas");
  if (plan.error) return fallaDb(plan.error, "mesa: leer el plan de Luis");
  if (ams.error) return fallaDb(ams.error, "mesa: leer las agrupaciones de marca");
  const elegidas = laminas.data.filter((l) => l.activo && (q.grupo === undefined || ctx.generos.get(l.genero_id)?.grupo === q.grupo) && ctx.generos.get(l.genero_id)?.grupo);
  const ids = new Set(elegidas.map((l) => l.id));
  const vincs = vinculos.data.filter((v) => ids.has(v.lamina_id));
  const gmlIds = [...new Set(vincs.map((v) => v.gml_id))].sort();
  const grupos = await leerGruposGmle(d, [...ids].sort());
  if (grupos.error) return fallaDb(grupos.error, "mesa: leer los grupos de GMLE");

  const pu = puenteDe(ctx);
  let v2: Vector2Leido | null = null;
  if (proy.data && gmlIds.length > 0) {
    const v = await leerVector2(d, { proyeccion_id: proy.data.id, gml_ids: gmlIds, puente: pu.rango });
    if (v.error) return fallaDb(v.error, "mesa: leer Vector2");
    v2 = v.data ?? { proyeccion: null, filas: [], q_sin_stock: new Map(), puente: [] };
  } else if (proy.data) v2 = { proyeccion: null, filas: [], q_sin_stock: new Map(), puente: [] };
  const [venta, stock, siguiente] = await Promise.all([
    ventaPorAgrupacion(ctx, gmlIds),
    contextoStockDe(ctx),
    proy.data ? ventaPuenteSiguiente(d, proy.data.id, ctx.anio, pu.siguiente, gmlIds) : Promise.resolve(listo<HechoAgrupacion[]>([])),
  ]);
  if (venta.respuesta) return venta;
  if (stock.respuesta) return stock;
  if (siguiente.respuesta) return siguiente;

  const pre: PrecargaMesa = {
    laminas: laminas.data,
    vinculos: vincs,
    plan: plan.data,
    grupos: grupos.data,
    v2,
    ventaPuenteSiguiente: siguiente.data,
    venta: venta.data,
    agrupaciones: ams.data.map((a) => ({ id: a.id, nombre: a.nombre })),
    stock: stock.data,
  };
  const armadas = await enParalelo(elegidas, PARALELO, async (l): Promise<Salida<LaminaDetalleApi>> => {
    const c = await cargarLamina(ctx, l.id, { proyeccion: proy.data?.id ?? null }, pre);
    if (c.respuesta) return c;
    return detalleDe(c.data, false, pre);
  });
  const salida: LaminaExportarApi[] = [];
  for (const a of armadas) {
    if (a.respuesta) return falla(a.respuesta);
    salida.push(paraExcel(a.data));
  }
  const orden = new Map(ordenarLista(salida).map((l, i) => [l.id, i]));
  salida.sort((a, b) => (a.grupo === b.grupo ? (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0) : a.grupo.localeCompare(b.grupo)));

  const ref = ctx.referencia;
  return listo({
    anio: ctx.anio,
    grupo: q.grupo ?? null,
    generado_at: new Date().toISOString(),
    corrida: ref ? { id: ref.id, k_prima: String(ref.k_prima).slice(0, 7), origen: ref.origen === "prototipo" ? "prototipo" : "motor", parametros: ref.origen === "motor" ? parametrosMotorDe(ref.parametros) : null } : null,
    proyeccion: proy.data ? { id: proy.data.id, nombre: proy.data.nombre, calculado_at: proy.data.calculado_at } : null,
    stock: stock.data ? { k_prima: stock.data.kPrima, hoy: stock.data.hoy, puente: [...stock.data.puente], puente_sin_venta: puenteSinVentaDe(pu, proy.data !== null), rotulo: rotuloStock(stock.data.hoy) } : null,
    agrupaciones: pre.agrupaciones,
    laminas: salida,
  });
}
