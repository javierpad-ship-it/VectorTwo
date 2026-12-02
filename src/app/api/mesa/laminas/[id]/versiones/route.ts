import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { versionesQuerySchema } from "@/lib/mesa/esquemas";
import { leerVersiones } from "@/lib/mesa/servicio";
import { laminaDeRuta, type ParamsLamina } from "@/lib/mesa/rutas";

/** Historial de versiones de una lámina en el año (`requirePlanner`), la más reciente primero, con lo que cambió en cada una. `200`; `400`; `404`. */
export async function GET(request: NextRequest, { params }: ParamsLamina) {
  const { response } = await requirePlanner();
  if (response) return response;

  const lamina = await laminaDeRuta(params);
  if (lamina.respuesta) return lamina.respuesta;
  const { datos, respuesta } = leerConsultaDireccion(request, versionesQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerVersiones(lamina.id, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
