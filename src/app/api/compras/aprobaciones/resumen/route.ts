import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { resumenAprobaciones } from "@/lib/compras/servicio";

/**
 * `GET /api/compras/aprobaciones/resumen` (ficha 08h §3.2, R-18; `requireUser`): `{ mias: { jpa, sa }, por_emitir, por_etapa }` para quien
 * llama. `mias` cuenta solo si es aprobador designado y activo del paso; `por_emitir` es 0 para quien no emite la OC.
 */
export async function GET() {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const r = await resumenAprobaciones(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
