import type { NextRequest } from "next/server";
import type { PostgrestError } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { error, leerCuerpo, ok } from "@/lib/api/respuestas";
import { describirErrorDb, registrarErrorDb, traducirErrorDb } from "@/lib/api/errores-db";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { normalizarNombre } from "@/lib/arbol/normalizar";
import { importarEstacionalidadSchema } from "@/lib/estacionalidad/esquemas";
import {
  agrupacionesConGeneros,
  cargarEstadoEstacionalidad,
  leerAgrupacionesEstacionalidad,
} from "@/lib/estacionalidad/consultas";
import {
  enTandas,
  planificarImportacionEstacionalidad,
  type AsignacionPlan,
} from "@/lib/estacionalidad/importar";
import { TANDA_IN } from "@/lib/arbol/importar";
import type { ConteosAsignar, ReporteImportacionEstacionalidad } from "@/lib/estacionalidad/tipos";
import { conEpocaMaestros } from "@/lib/api/epoca-maestros";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Importador de asignaciones (`requirePlanner`). `previsualizar` devuelve el
 * reporte sin escribir; `aplicar` inserta las agrupaciones nuevas con `on
 * conflict do nothing`, las relee para obtener ids y hace un `update … where
 * id in (…)` por agrupación destino en tandas de 500. Las agrupaciones nuevas
 * nacen con los géneros de las filas que apuntan a ellas (se insertan sus
 * vínculos justo después de crearlas); las existentes nunca amplían sus
 * géneros ni su temporada (la sexta columna opcional `temporada` solo se escribe
 * al crear: el `upsert … ignoreDuplicates` nunca toca una fila que ya existe).
 * Nunca crea líneas, nodos ni equivalencias, ni quita agrupaciones.
 * Sin transacción: si una tanda falla, `500` con lo escrito hasta ahí y
 * reimportar completa el resto sin duplicar ni cambiar nada más (regla 12). Si
 * fallan los vínculos de género de las agrupaciones nuevas, se borran esas
 * agrupaciones (todavía sin equivalencias) para que reimportar no las
 * encuentre "sin género".
 */
export const POST = conEpocaMaestros(async function POST(request: NextRequest) {
  const { perfil, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, importarEstacionalidadSchema);
  if (respuesta) return respuesta;

  const db = supabaseAdmin();
  const { estado, error: errEstado } = await cargarEstadoEstacionalidad(db);
  if (errEstado) return traducirErrorDb(errEstado, "importar estacionalidad: leer estado");

  const plan = planificarImportacionEstacionalidad(datos.filas, {
    ...estado,
    agrupaciones: agrupacionesConGeneros(estado),
  });

  if (datos.modo === "previsualizar") {
    const reporte: ReporteImportacionEstacionalidad = { modo: "previsualizar", ...plan.reporte };
    return ok(reporte);
  }

  let agrupacionesCreadas = 0;
  const escritas: ConteosAsignar = { nuevas: 0, reasignadas: 0, sin_cambio: plan.reporte.asignar.sin_cambio };

  const falloEn = (etapa: string, err: PostgrestError | string) => {
    let detalle: string;
    if (typeof err === "string") detalle = err;
    else {
      const descrito = describirErrorDb(err.code, err.message, err.details);
      if (descrito.status >= 500) registrarErrorDb(err, `importar estacionalidad: ${etapa}`);
      detalle = descrito.mensaje;
    }
    return error(
      `La importación se detuvo al ${etapa}: ${detalle} Se crearon ${agrupacionesCreadas} agrupaciones y se ` +
        `asignaron ${escritas.nuevas + escritas.reasignadas} equivalencias; vuelve a importar el mismo archivo ` +
        "para completar el resto sin duplicar.",
      500
    );
  };

  // 1. Agrupaciones nuevas (único por nombre) y, enseguida, sus géneros. Los
  // vínculos se escriben solo para las que ESTA corrida creó (el `select` de un
  // `upsert … ignoreDuplicates` devuelve solo las insertadas): si otra sesión
  // creó el mismo nombre en el medio, el importador no le toca los géneros.
  const generosPorNombre = new Map(plan.agrupaciones_nuevas.map((a) => [a.nombre, a.genero_ids]));
  const creadasIds: string[] = [];
  for (const tanda of enTandas(plan.agrupaciones_nuevas)) {
    const filas: TablesInsert<"agrupaciones_estacionalidad">[] = tanda.map((a) => ({
      nombre: a.nombre,
      codigo: a.codigo,
      temporada: a.temporada,
    }));
    const { data, error: err } = await db
      .from("agrupaciones_estacionalidad")
      .upsert(filas, { onConflict: "nombre", ignoreDuplicates: true })
      .select("id, nombre");
    if (err) return falloEn("crear agrupaciones", err);
    const creadas = data ?? [];
    agrupacionesCreadas += creadas.length;
    creadasIds.push(...creadas.map((c) => c.id));

    const vinculos: TablesInsert<"agrupacion_estacionalidad_genero">[] = creadas.flatMap((c) =>
      (generosPorNombre.get(normalizarNombre(c.nombre)) ?? []).map((genero_id) => ({
        agrupacion_estacionalidad_id: c.id,
        genero_id,
      }))
    );
    if (vinculos.length > 0) {
      const { error: errVinculos } = await db.from("agrupacion_estacionalidad_genero").insert(vinculos);
      if (errVinculos) {
        for (const ids of enTandas(creadasIds, 100)) await db.from("agrupaciones_estacionalidad").delete().in("id", ids);
        agrupacionesCreadas = 0;
        return falloEn("asignar los géneros de las agrupaciones nuevas", errVinculos);
      }
    }
  }

  const { data: agrupaciones, error: errAgrupaciones } = await leerAgrupacionesEstacionalidad(db);
  if (errAgrupaciones) return falloEn("releer agrupaciones", errAgrupaciones);
  const idPorNombre = new Map(agrupaciones.map((a) => [normalizarNombre(a.nombre), a.id]));

  // 2. Asignaciones agrupadas por destino: un update por agrupación, en tandas de 500.
  const porDestino = new Map<string, AsignacionPlan[]>();
  for (const a of plan.asignaciones) {
    const destino = a.agrupacion_id ?? idPorNombre.get(a.agrupacion_nombre);
    if (!destino) return falloEn("asignar", `no se encontró la agrupación ${a.agrupacion_nombre} después de crearla.`);
    const lista = porDestino.get(destino) ?? [];
    lista.push(a);
    porDestino.set(destino, lista);
  }

  for (const [destino, asignaciones] of porDestino) {
    const tipoPorId = new Map(asignaciones.map((a) => [a.equivalencia_id, a.tipo]));
    for (const tanda of enTandas(asignaciones.map((a) => a.equivalencia_id), TANDA_IN)) {
      const { data, error: err } = await db
        .from("equivalencias")
        .update({ agrupacion_estacionalidad_id: destino })
        .in("id", tanda)
        .select("id");
      if (err) return falloEn("asignar", err);
      for (const fila of data ?? []) {
        if (tipoPorId.get(fila.id) === "reasignada") escritas.reasignadas += 1;
        else escritas.nuevas += 1;
      }
    }
  }

  const reporte: ReporteImportacionEstacionalidad = {
    modo: "aplicar",
    ...plan.reporte,
    crear: { agrupaciones: agrupacionesCreadas },
    asignar: escritas,
  };
  return ok(reporte);
});
