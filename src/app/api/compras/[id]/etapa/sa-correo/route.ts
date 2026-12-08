import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { respuestaSaSchema } from "@/lib/compras/esquemas";
import { registrarRespuestaSa } from "@/lib/compras/servicio";
import { contextoParaCompras } from "@/lib/flujo/servicio";

/**
 * `POST /api/compras/[id]/etapa/sa-correo` (ficha 08h §12.4.3; `requirePlanner`: admin, planner y gerente de compras, también quien aprobó
 * JPA; el comprador recibe `403` siempre, R-36). Anota la respuesta de un SA EXTERNO por correo. Cuerpo `respuestaSaSchema = { revision,
 * respuesta: "aprobar" | "devolver", aprobador_id, respuesta_at (ISO con zona), nota (1 a 300) }`. Responde la `CompraApi` releída.
 * `400` zod, `motivo_requerido`, `fecha_respuesta_invalida` (con `causa`: futura o anterior_a_jpa, y `limite`); `403 sin_permiso`; `404`;
 * `409 compra_cambio`, `transicion_invalida`, `no_es_aprobador`, `aprobador_inactivo`, `externo_con_cuenta`. No exige un correo registrado
 * en la ronda (el correo pudo salir por fuera de Vector2).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, respuestaSaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await registrarRespuestaSa(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
