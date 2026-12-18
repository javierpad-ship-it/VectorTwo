import type { NextRequest } from "next/server";
import type { PostgrestError } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { error, leerCuerpo, ok } from "@/lib/api/respuestas";
import { describirErrorDb, registrarErrorDb, traducirErrorDb } from "@/lib/api/errores-db";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { importarMarcasSchema } from "@/lib/marcas/esquemas";
import { cargarEstadoMarcas, escribirConjuntos } from "@/lib/marcas/consultas";
import { enTandas, planificarImportacionMarcas } from "@/lib/marcas/importar";
import type { ConteosCrearMarcas, ReporteImportacionMarcas } from "@/lib/marcas/tipos";
import { conEpocaMaestros } from "@/lib/api/epoca-maestros";
import { autoriaDeMarca } from "@/lib/marcas/reglas";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Importador de marcas (`requirePlanner`). `previsualizar` devuelve el
 * reporte sin escribir; `aplicar` inserta las marcas nuevas en tandas de 500
 * con `upsert … onConflict: "nombre", ignoreDuplicates` y cuenta lo realmente
 * insertado. Nunca crea agrupaciones ni modifica marcas existentes. Con la
 * columna opcional `CONJUNTO` (02b) las marcas nuevas entran a su conjunto
 * (creando la cabeza si no existe). Sin transacción: si una tanda falla, `500` con lo creado hasta ahí y reimportar
 * completa el resto sin duplicar.
 */
export const POST = conEpocaMaestros(async function POST(request: NextRequest) {
  const { perfil, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, importarMarcasSchema);
  if (respuesta) return respuesta;

  const db = supabaseAdmin();
  const { estado, error: errEstado } = await cargarEstadoMarcas(db);
  if (errEstado) return traducirErrorDb(errEstado, "importar marcas: leer estado");

  const plan = planificarImportacionMarcas(datos.filas, estado);

  if (datos.modo === "previsualizar") {
    const reporte: ReporteImportacionMarcas = { modo: "previsualizar", ...plan.reporte };
    return ok(reporte);
  }

  const autoria = autoriaDeMarca("maestros", perfil);
  const creados: ConteosCrearMarcas = { marcas: 0, con_tratamiento_especial: 0, con_conjunto: 0 };

  const fallo = (err: PostgrestError) => {
    const descrito = describirErrorDb(err.code, err.message, err.details);
    if (descrito.status >= 500) registrarErrorDb(err, "importar marcas");
    return error(
      `La importación se detuvo al crear marcas: ${descrito.mensaje} Se crearon ${creados.marcas} marcas ` +
        `(${creados.con_tratamiento_especial} con tratamiento especial); vuelve a importar el mismo archivo ` +
        "para completar el resto sin duplicar.",
      500
    );
  };

  for (const tanda of enTandas(plan.marcas)) {
    const filas: TablesInsert<"marcas">[] = tanda.map((m) => ({
      nombre: m.nombre,
      codigo: m.codigo,
      agrupacion_marca_id: m.agrupacion_marca_id,
      tratamiento_especial: m.tratamiento_especial,
      // Regla 2 de 02b: toda escritura que enciende la casilla escribe modalidad. `ignoreDuplicates` no pisa las existentes.
      modalidad_tratamiento: m.modalidad_tratamiento,
      // M12: `MIXTA` = `por_gml` + `resto_al_barrer`.
      resto_al_barrer: m.resto_al_barrer ?? false,
      // 08n: autoría (`ignoreDuplicates` no la pisa en las que ya existían).
      ...autoria,
    }));
    const { data, error: err } = await db
      .from("marcas")
      .upsert(filas, { onConflict: "nombre", ignoreDuplicates: true })
      .select("id, tratamiento_especial");
    if (err) return fallo(err);
    for (const fila of data ?? []) {
      creados.marcas += 1;
      if (fila.tratamiento_especial) creados.con_tratamiento_especial += 1;
    }
  }

  // 02b: cabezas nuevas y marcas nuevas que entran a su conjunto (por nombre, ya con ids).
  if (plan.conjuntos.asignaciones.length > 0 || plan.conjuntos.cabezas_nuevas.length > 0) {
    const { resultado, error: errConjuntos } = await escribirConjuntos(db, plan.conjuntos.cabezas_nuevas, plan.conjuntos.asignaciones);
    creados.con_conjunto = resultado.asignadas;
    if (errConjuntos) {
      const descrito = describirErrorDb(errConjuntos.code, errConjuntos.message, errConjuntos.details);
      if (descrito.status >= 500) registrarErrorDb(errConjuntos, "importar marcas: conjuntos");
      return error(
        `Las marcas se crearon (${creados.marcas}), pero la importación se detuvo al armar los conjuntos: ${descrito.mensaje} ` +
          "Vuelve a importar el mismo archivo para completar el resto sin duplicar.",
        500
      );
    }
  }

  const reporte: ReporteImportacionMarcas = { modo: "aplicar", ...plan.reporte, crear: creados };
  return ok(reporte);
});
