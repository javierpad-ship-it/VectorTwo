import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { z } from "zod";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { cuerpoImportar } from "@/lib/mesa/rutas";
import { previsualizarDecisiones } from "@/lib/mesa/servicio-importar";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Vista previa del importador «solo decisiones» del prototipo (`requireAdmin`; ficha E1c §3.1, §5.2). No escribe nada.
 *
 * Cuerpo (`importarDecisionesSchema`): `{ simular: boolean, huella_previa?: string(64), archivo: { nombre, huella: string(64) },
 * decisiones: DocumentoDecision[] (1..400; claves de año por patrón d{aa}/c{aa}/d{aa+1}/p{aa+1}), usuarios: { por, perfil_id }[] (≤ 20),
 * asignaciones?: { decision_id, gmls: { gml_id, rol: "propio" | "mal_clasificado" }[] | null }[] }`.
 * `200 { data: VistaPreviaDecisionesApi }`.
 * Errores: `400` (forma), `400 archivo_no_admitido` (un datos.json, sin claves de año o años mezclados), `400 asignacion_invalida`, `401`, `403`,
 * `409 sin_catalogo`, `409 sin_corrida`, `409 anio_distinto` / `anio_solo_lectura`, `409 destino_invalido`, `409 calculo_en_curso`,
 * `415`, `413`, `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, response } = await requireAdmin();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const crudo = await leerCuerpo(request, z.unknown());
  if (crudo.respuesta) return crudo.respuesta;
  const { datos, respuesta } = cuerpoImportar(crudo.datos);
  if (respuesta) return respuesta;
  const r = await previsualizarDecisiones(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
