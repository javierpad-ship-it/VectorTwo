import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { crearCatalogoSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { crearCatalogo } from "@/lib/mesa/servicio-catalogo";

/**
 * «Crear láminas desde Vector2» (`requireAdmin`; ficha E1c §3.1, §5.1). Idempotente, con el candado de la mesa.
 *
 * Cuerpo (`crearCatalogoSchema`): `{ anio?: number, umbral?: number (100..100 000, defecto 500), huella_previa: string(64), confirmo: true,
 * excluir_crecimiento?: uuid[] (≤ 400) }`.
 * `201 { data: ResultadoCatalogoApi }`; `200 { data: ResultadoCatalogoApi }` con `repetida: true` («No había láminas nuevas que crear»).
 * Errores: `400`, `401`, `403`, `409 vista_previa_distinta` (la venta, el árbol o las láminas cambiaron), `409 sin_corrida`,
 * `409 anio_solo_lectura`, `409 calculo_en_curso`, `409 conflicto_reintentar`, `413 demasiado_grande` (más de 2 000 vínculos), `503 lectura_lenta`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, crearCatalogoSchema);
  if (respuesta) return respuesta;
  const r = await crearCatalogo(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  return ok(r.data.resultado, r.data.status);
}
