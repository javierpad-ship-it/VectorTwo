import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin, requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { guardarAprobadoresSchema } from "@/lib/compras/esquemas";
import { guardarAprobadores, listarAprobadores } from "@/lib/compras/servicio";

/**
 * `GET /api/compras/aprobadores` (ficha 08h §3.2; `requireUser`: todos necesitan saber quién aprueba): `AprobadoresApi = { jpa, sa,
 * candidatos }`. `candidatos` (perfiles activos que se pueden designar) y el `email` de cada aprobador solo para el admin; el resto recibe
 * `candidatos = []` y solo el nombre de cada aprobador (seguridad B1).
 */
export async function GET() {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const r = await listarAprobadores(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `PUT /api/compras/aprobadores` (`requireAdmin`): reemplaza el conjunto de un paso. Cuerpo `guardarAprobadoresSchema = { paso: "jpa" | "sa",
 * perfil_ids: uuid[] (0 a 10, sin repetidos) }`. Responde como el GET. `400` zod; `404 perfil_no_encontrado`; `409 perfil_inactivo`.
 */
export async function PUT(request: NextRequest) {
  const { perfil, rol, response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, guardarAprobadoresSchema);
  if (respuesta) return respuesta;
  const r = await guardarAprobadores(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, datos);
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
