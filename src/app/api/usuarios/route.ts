import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin, requireVerUsuarios } from "@/lib/auth/guard";
import { error, leerCuerpo, ok } from "@/lib/api/respuestas";
import { traducirErrorDb } from "@/lib/api/errores-db";
import { crearUsuarioSchema } from "@/lib/usuarios/esquemas";
import { actorDeEvento } from "@/lib/usuarios/registro-eventos";
import { leerResultadoGuardarPerfil } from "@/lib/usuarios/servicio";
import { traducirErrorAuth } from "@/lib/usuarios/errores-auth";
import { leerAsignaciones } from "@/lib/responsables/consultas";
import { contarPorPerfil } from "@/lib/responsables/reglas";

/**
 * Lista de usuarios: admin y gerente de compras (este en solo lectura, decisión 277; las escrituras siguen con `requireAdmin`). Cada perfil suma `responsabilidades`: las
 * filas de `responsables_genero_mundo` con su `perfil_id`, vigentes o no (M1b,
 * para que `/usuarios` avise antes de desactivar, cambiar el rol o eliminar).
 */
export async function GET() {
  const { response } = await requireVerUsuarios();
  if (response) return response;

  const db = supabaseAdmin();
  const { data, error: err } = await db
    .from("perfiles")
    // Columnas explícitas: lo ve también el gerente de compras; una columna futura no debe llegarle por omisión.
    .select("id, email, nombre, rol, activo, created_at, updated_at")
    .order("created_at", { ascending: true });

  if (err) return traducirErrorDb(err, "listar usuarios");

  const asignaciones = await leerAsignaciones(db);
  if (asignaciones.error) return traducirErrorDb(asignaciones.error, "listar usuarios: contar responsabilidades");
  const conteo = contarPorPerfil(asignaciones.data);

  return ok(data.map((perfil) => ({ ...perfil, responsabilidades: conteo.get(perfil.id) ?? 0 })));
}

/**
 * Crea el usuario en Auth y su perfil. SEG 1 (D-06): el perfil y su evento `crear` se escriben juntos con `guardar_perfil_usuario` (una
 * transacción). Si eso falla, deshace el usuario de Auth. Respuesta `201 { data: perfil }`.
 */
export async function POST(request: NextRequest) {
  const { perfil: actor, rol, response } = await requireAdmin();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, crearUsuarioSchema);
  if (respuesta) return respuesta;

  const db = supabaseAdmin();
  const { data: creado, error: errAuth } = await db.auth.admin.createUser({
    email: datos.email,
    password: datos.password,
    email_confirm: true,
  });

  if (errAuth) return traducirErrorAuth(errAuth, "crear usuario");
  if (!creado.user) return error("No se pudo crear el usuario.", 500);

  const { data: guardado, error: errPerfil } = await db.rpc("guardar_perfil_usuario", {
    p: {
      modo: "crear",
      objetivo_id: creado.user.id,
      solicitud_id: crypto.randomUUID(),
      actor: actorDeEvento(actor, rol),
      cambios: { email: datos.email, nombre: datos.nombre || null, rol: datos.rol },
    },
  });
  const perfil = errPerfil ? null : leerResultadoGuardarPerfil(guardado);

  if (errPerfil || !perfil) {
    const { error: errDeshacer } = await db.auth.admin.deleteUser(creado.user.id);
    if (errDeshacer) console.error("[auth] crear usuario: no se pudo deshacer el usuario de Auth", creado.user.id, errDeshacer.message);
    return errPerfil ? traducirErrorDb(errPerfil, "crear usuario: crear perfil") : error("No se pudo crear el usuario.", 500);
  }

  return ok(perfil, 201);
}
