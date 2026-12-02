import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { editarLaminaSchema, laminaQuerySchema } from "@/lib/mesa/esquemas";
import { editarLamina, leerLaminaDetalle } from "@/lib/mesa/servicio";
import { actorDe, laminaDeRuta, type ParamsLamina } from "@/lib/mesa/rutas";

/**
 * El detalle de una lámina (`requirePlanner`): tiendas, aperturas, agrupaciones y mix, Luis, decisión y aprobación vigente, corrida y, con
 * `comparar=vigente`, la comparación con la corrida vigente. `200` con `LaminaDetalleApi`; `400`; `404 lamina_no_encontrada` o
 * `proyeccion_no_encontrada`; `409 sin_mes` o `proyeccion_no_editable`; `503 lectura_lenta`.
 */
export async function GET(request: NextRequest, { params }: ParamsLamina) {
  const { response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = leerConsultaDireccion(request, laminaQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerLaminaDetalle(lamina.id, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * Edita la nota o el orden de una lámina (`requirePlanner`); retirarla o reactivarla (`activo`) solo admin (`403 solo_admin`). Retirar desvincula
 * antes sus GML (`gml_desvinculados`); reactivar devuelve los que puede (`gml_restaurados`, `gml_en_otra_lamina`). `200` con `LaminaEditadaApi`;
 * `400`; `404 lamina_no_encontrada`; `409 lamina_en_uso` (al reactivar, título u «Otras» del género ya activos).
 */
export async function PATCH(request: NextRequest, { params }: ParamsLamina) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, editarLaminaSchema);
  if (respuesta) return respuesta;
  const r = await editarLamina(lamina.id, datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
