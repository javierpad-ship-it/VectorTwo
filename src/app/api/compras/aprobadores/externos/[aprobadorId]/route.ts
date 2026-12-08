import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/guard";
import { idDeRuta, ok } from "@/lib/api/respuestas";
import { quitarExternoSa } from "@/lib/compras/servicio";

/**
 * `DELETE /api/compras/aprobadores/externos/[aprobadorId]` (ficha 08h §12.4.3; `requireAdmin`): quita un aprobador SA externo (borra la fila;
 * el historial conserva su nombre). Solo filas externas: una designación de usuario se quita con el `PUT` de aprobadores. Responde
 * `AprobadoresApi`. `404 aprobador_no_encontrado`.
 */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ aprobadorId: string }> }) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;

  const { aprobadorId } = await params;
  const t = await idDeRuta(Promise.resolve({ id: aprobadorId }), "No encontramos ese aprobador externo: recarga la pantalla.");
  if (t.respuesta) return t.respuesta;
  const r = await quitarExternoSa(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
