import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { deshacerCatalogoSchema } from "@/lib/mesa/esquemas";
import { actorDe } from "@/lib/mesa/rutas";
import { deshacerCatalogo } from "@/lib/mesa/servicio-catalogo";

/**
 * «Deshacer catálogo» (`requireAdmin`; ficha E1c §3.1, R-C13): las propias creadas por el catálogo y sin versiones en ningún año devuelven su GML a
 * la «Otras» de su género y se desactivan. No toca las del importador ni las de «Darle lámina propia».
 *
 * Cuerpo (`deshacerCatalogoSchema`): `{ anio?: number, simular: boolean, lamina_ids?: slug[] (≤ 400; sin ellos, todas), huella_previa?: string(64) }`.
 * `simular: true` → `200 { data: VistaPreviaDeshacerApi }`. Si no → `201 { data: ResultadoDeshacerApi }` o `200` con `repetida: true`.
 * Errores: `400`, `401`, `403`, `409 vista_previa_distinta` (falta o cambió la huella), `409 anio_solo_lectura`, `409 calculo_en_curso`,
 * `409 conflicto_reintentar`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, deshacerCatalogoSchema);
  if (respuesta) return respuesta;
  const r = await deshacerCatalogo(datos, actorDe(perfil, rol));
  if (r.respuesta) return r.respuesta;
  if (r.data.tipo === "vista") return ok(r.data.vista);
  return ok(r.data.resultado, r.data.status);
}
