import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { catalogoSchema } from "@/lib/mesa/esquemas";
import { previsualizarCatalogo } from "@/lib/mesa/servicio-catalogo";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Vista previa de «Crear láminas desde Vector2» (`requireAdmin`; ficha E1c §3.1). No escribe.
 *
 * Cuerpo (`catalogoSchema`): `{ anio?: number, umbral?: number (100..100 000, defecto 500), excluir_crecimiento?: uuid[] (≤ 400) }`.
 * `200 { data: VistaPreviaCatalogoApi }` (con `huella_previa`, que exige `POST /api/mesa/catalogo` con el mismo umbral y exclusiones; `repetida`
 * = no hay nada que crear). Errores: `400` (umbral fuera de rango o campo desconocido), `401`, `403` (planner o comprador), `409 sin_corrida`
 * («Recalcula Claudio antes de crear las láminas…»), `409 anio_solo_lectura`, `409 calculo_en_curso`, `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, response } = await requireAdmin();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, catalogoSchema);
  if (respuesta) return respuesta;
  const r = await previsualizarCatalogo(datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
