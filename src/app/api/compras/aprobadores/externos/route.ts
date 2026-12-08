import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { externoSaSchema } from "@/lib/compras/esquemas";
import { agregarExternoSa } from "@/lib/compras/servicio";

/**
 * `POST /api/compras/aprobadores/externos` (ficha 08h §12.4.3; `requireAdmin`): designa un aprobador SA EXTERNO (sin usuario: aprueba por
 * correo). Cuerpo `externoSaSchema = { paso: "sa", nombre (2 a 120, recortado), email (válido, se guarda en minúsculas) }`. Responde
 * `AprobadoresApi` (como el GET). `400` zod (también `paso` distinto de `sa`); `409 email_de_usuario` (es el correo de un usuario de
 * Vector2), `externo_repetido`, `tope_aprobadores` (10 entre usuarios y externos del paso).
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, externoSaSchema);
  if (respuesta) return respuesta;
  const r = await agregarExternoSa(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
