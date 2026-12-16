import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { z } from "zod";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { actorDe, cuerpoImportar } from "@/lib/mesa/rutas";
import { importarDecisiones, previsualizarDecisiones } from "@/lib/mesa/servicio-importar";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Importa las decisiones del prototipo (`requireAdmin`; ficha E1c §3.1, §5.2): promociones y láminas nuevas con `moverGml`, grupos de GMLE y una
 * `registrar_decision_lamina` por decisión (corrida motor vigente, `fecha_origen`, `version_vista = 0`), dentro del candado de la mesa.
 *
 * Cuerpo (`importarDecisionesSchema`): el de la vista previa con `simular: false` y `huella_previa` (la de la vista previa). Con `simular: true`
 * responde la vista previa (`200 { data: VistaPreviaDecisionesApi }`) sin escribir.
 * `201 { data: ResultadoDecisionesApi }`; `200 { data: ResultadoDecisionesApi }` con `repetida: true` («No había nada nuevo que importar»).
 * Errores: `400`, `400 archivo_no_admitido`, `400 asignacion_invalida`, `401`, `403`, `409 sin_catalogo`, `409 sin_corrida` (sin vigente o
 * cambió desde la vista previa), `409 vista_previa_distinta`, `409 usuarios_sin_perfil` (con `usuarios`), `409 destino_invalido`,
 * `409 anio_distinto` / `anio_solo_lectura`, `409 calculo_en_curso`, `409 conflicto_reintentar`, `413`, `415`, `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const crudo = await leerCuerpo(request, z.unknown());
  if (crudo.respuesta) return crudo.respuesta;
  const { datos, respuesta } = cuerpoImportar(crudo.datos);
  if (respuesta) return respuesta;
  if (datos.simular) {
    const v = await previsualizarDecisiones(datos);
    if (v.respuesta) return v.respuesta;
    return ok(v.data);
  }
  const r = await importarDecisiones(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
