import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";
import { opcionesQuerySchema } from "@/lib/mesa/esquemas";
import { leerOpciones } from "@/lib/mesa/servicio";
import { actorDe } from "@/lib/mesa/rutas";

/**
 * Opciones de la mesa (`requirePlanner`): años, `k'`, corrida vigente y corridas del año, proyecciones en trabajo, grupos y mundos, aperturas,
 * parámetros vigentes, permisos del rol, avisos (`mes_nuevo`, `cargas_cambiaron`, `sin_corrida_motor`, `gml_sin_lamina`, `mesa_sin_laminas`). `200` con
 * `OpcionesMesaApi`; `400`; `409 sin_mes`.
 *
 * Efecto de escritura deliberado (decisión 203, «todo GML en una lámina»): si ya hay catálogo y el año no es de solo lectura, los GML del alcance
 * que no están en ninguna lámina se agregan a la «Otras» de su género (`asegurarGmlEnLaminas`). Es idempotente, solo escribe cuando falta algo,
 * toma el candado `enCurso` del año y nunca toca una «Otras» con aprobación vigente.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const { datos, respuesta } = leerConsultaDireccion(request, opcionesQuerySchema);
  if (respuesta) return respuesta;
  const r = await leerOpciones(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
