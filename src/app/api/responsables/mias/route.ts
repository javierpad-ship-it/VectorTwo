import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { puedeSerResponsableGm } from "@/lib/auth/roles";
import { ok } from "@/lib/api/respuestas";
import { traducirErrorDb } from "@/lib/api/errores-db";
import { leerAsignacionesActivasDe } from "@/lib/responsables/consultas";
import { combinacionesActivasDe } from "@/lib/responsables/reglas";
import type { MisCombinacionesApi } from "@/lib/responsables/tipos-api";

/**
 * `GET /api/responsables/mias` (`requireUser`; solo lectura; UX 3 §3.4.1, decisión 409): las combinaciones género × mundo ACTIVAS de
 * quien llama, para que Flujo y Registro decidan si abren en «Mis…» sin esperar al cálculo del flujo.
 *
 * - Filtra por el `perfil.id` de la sesión, nunca por un parámetro: la consulta y el cuerpo se ignoran (no hay `perfil_id`).
 * - `activo = true` en la consulta y otra vez en `combinacionesActivasDe` (la misma condición que `combinacionesDe` y `mia` del flujo).
 * - Un rol que no puede tener GM (admin, planner) recibe `[]` sin consultar la base.
 * - No expone nombres ni datos de otros: solo pares de ids.
 */
export async function GET() {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  if (!puedeSerResponsableGm(rol)) {
    const vacio: MisCombinacionesApi = { combinaciones: [] };
    return ok(vacio);
  }

  const { data, error } = await leerAsignacionesActivasDe(supabaseAdmin(), perfil.id);
  if (error) return traducirErrorDb(error, "leer mis combinaciones");

  const respuesta: MisCombinacionesApi = { combinaciones: combinacionesActivasDe(data, perfil.id) };
  return ok(respuesta);
}
