import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/guard";
import { error, errorConCodigo, idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { traducirErrorDb } from "@/lib/api/errores-db";
import type { UsuarioEliminado } from "@/lib/responsables/tipos";
import { MENSAJE_CLAVE_SOLA, claveMezclada, editarUsuarioBaseSchema } from "@/lib/usuarios/esquemas";
import { fotoPerfil } from "@/lib/usuarios/eventos";
import { motivoCambioClave, motivoRechazo } from "@/lib/usuarios/reglas";
import { traducirErrorAuth } from "@/lib/usuarios/errores-auth";
import { actorDeEvento, insertarEventosUsuario } from "@/lib/usuarios/registro-eventos";
import { CODIGO_OBJETIVO_NO_ENCONTRADO, leerResultadoGuardarPerfil } from "@/lib/usuarios/servicio";

type Params = { params: Promise<{ id: string }> };

const NO_ENCONTRADO = "Usuario no encontrado.";

/** `ban_duration` de Auth: 876 000 h son cien años (el bloqueo no admite "para siempre"); `none` lo quita. */
const BAN_INDEFINIDO = "876000h";
const BAN_NINGUNO = "none";

async function cargar(id: string) {
  const db = supabaseAdmin();
  const [{ data: objetivo }, { data: todos }] = await Promise.all([
    db.from("perfiles").select("*").eq("id", id).maybeSingle(),
    db.from("perfiles").select("id, rol, activo"),
  ]);
  return { objetivo, todos: todos ?? [] };
}

/**
 * Edita nombre, rol y/o activo, o (sola) la contraseña de OTRA persona (solo admin). SEG 1 (§3.5.2):
 *
 *   - La contraseña va sola: junto con nombre, rol o activo → `400 clave_sola`, sin tocar Auth.
 *   - Sobre uno mismo → `409 usar_mi_cuenta` (se cambia en «Mi cuenta»), sin tocar Auth.
 *   - Contraseña de otro: `admin.updateUserById` (que cierra sus sesiones, efecto de Auth) y, apenas Auth responde bien, el evento
 *     `cambiar_clave`. Si el evento no se puede escribir, la contraseña queda cambiada, se registra en el log y la respuesta es de éxito (R7).
 *   - Lo demás: desactivar bloquea en Auth (`ban_duration`) y reactivar desbloquea, ANTES de tocar el perfil; después
 *     `guardar_perfil_usuario` escribe el perfil y sus eventos en una transacción. Si falla, el bloqueo vuelve a como estaba. Si el trigger
 *     `perfiles_conserva_admin` frena el cambio (carrera entre dos admins), `409 ultimo_admin`.
 *
 * Respuesta `200 { data: perfil }`.
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { perfil: actor, rol, response } = await requireAdmin();
  if (response) return response;

  const { id, respuesta: respuestaId } = await idDeRuta(params, NO_ENCONTRADO);
  if (respuestaId) return respuestaId;
  const { datos, respuesta } = await leerCuerpo(request, editarUsuarioBaseSchema);
  if (respuesta) return respuesta;
  if (claveMezclada(datos)) return errorConCodigo(MENSAJE_CLAVE_SOLA, 400, "clave_sola");

  if (datos.password !== undefined) {
    const motivoClave = motivoCambioClave(actor.id, id);
    if (motivoClave) return errorConCodigo(motivoClave, 409, "usar_mi_cuenta");
  }

  const { objetivo, todos } = await cargar(id);
  if (!objetivo) return error(NO_ENCONTRADO, 404);

  const db = supabaseAdmin();
  const solicitudId = crypto.randomUUID();
  const actorEvento = actorDeEvento(actor, rol);

  if (datos.password !== undefined) {
    const { error: errAuth } = await db.auth.admin.updateUserById(id, { password: datos.password });
    if (errAuth) return traducirErrorAuth(errAuth, "cambiar la contraseña de un usuario");
    await insertarEventosUsuario(db, [
      { solicitud_id: solicitudId, accion: "cambiar_clave", objetivo: { id, email: objetivo.email }, actor: actorEvento },
    ]);
    return ok(objetivo);
  }

  const motivo = motivoRechazo(actor, objetivo, todos, datos);
  if (motivo) return error(motivo, 409);

  // El bloqueo de Auth va ANTES de tocar el perfil para que, si falla, no quede un perfil que diga una cosa y Auth otra. Desactivar banea al
  // usuario (no puede iniciar sesión ni renovar la sesión abierta); reactivar quita el bloqueo.
  if (datos.activo !== undefined) {
    const { error: errAuth } = await db.auth.admin.updateUserById(id, { ban_duration: datos.activo ? BAN_NINGUNO : BAN_INDEFINIDO });
    if (errAuth) return traducirErrorAuth(errAuth, "editar usuario");
  }

  const cambios: { nombre?: string | null; rol?: string; activo?: boolean } = {};
  if (datos.nombre !== undefined) cambios.nombre = datos.nombre || null;
  if (datos.rol !== undefined) cambios.rol = datos.rol;
  if (datos.activo !== undefined) cambios.activo = datos.activo;

  const { data, error: err } = await db.rpc("guardar_perfil_usuario", {
    p: { modo: "editar", objetivo_id: id, solicitud_id: solicitudId, actor: actorEvento, cambios },
  });
  const perfil = err ? null : leerResultadoGuardarPerfil(data);

  if (err || !perfil) {
    // Si el perfil no se pudo guardar, el bloqueo de Auth vuelve a como estaba.
    if (datos.activo !== undefined && datos.activo !== objetivo.activo) {
      const { error: errRevertir } = await db.auth.admin.updateUserById(id, {
        ban_duration: objetivo.activo ? BAN_NINGUNO : BAN_INDEFINIDO,
      });
      if (errRevertir) console.error("[auth] editar usuario: no se pudo revertir el bloqueo", id, errRevertir.message);
    }
    if (!err) return error("No se pudo leer el usuario guardado. Recarga la pantalla.", 500);
    if (err.code === CODIGO_OBJETIVO_NO_ENCONTRADO) return error(NO_ENCONTRADO, 404);
    return traducirErrorDb(err, "editar usuario");
  }

  return ok(perfil);
}

/**
 * Elimina el usuario de Auth; el perfil y sus responsabilidades (M1b) caen en
 * cascada. Cuenta las responsabilidades antes de borrar y las devuelve en
 * `combinaciones_liberadas`; nunca responde `409` por tenerlas (esas
 * combinaciones quedan sin asignar, respuesta 3 de Javier).
 *
 * SEG 1 (§3.5.4): si `deleteUser` falla, se vuelve a cargar el estado: si ahora hay motivo de rechazo (otro admin se degradó entretanto y el
 * trigger `perfiles_conserva_admin` frenó la cascada), `409` con ese mensaje. Si sale bien, el evento `eliminar` con la foto del perfil leída
 * antes de borrar.
 */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { perfil: actor, rol, response } = await requireAdmin();
  if (response) return response;

  const { id, respuesta } = await idDeRuta(params, NO_ENCONTRADO);
  if (respuesta) return respuesta;
  const { objetivo, todos } = await cargar(id);
  if (!objetivo) return error(NO_ENCONTRADO, 404);

  const motivo = motivoRechazo(actor, objetivo, todos, { eliminar: true });
  if (motivo) return error(motivo, 409);

  const db = supabaseAdmin();
  const { count, error: errConteo } = await db
    .from("responsables_genero_mundo")
    .select("id", { count: "exact", head: true })
    .eq("perfil_id", id);
  if (errConteo) return traducirErrorDb(errConteo, "eliminar usuario: contar responsabilidades");

  const { error: errAuth } = await db.auth.admin.deleteUser(id);
  if (errAuth) {
    const ahora = await cargar(id);
    const motivoAhora = ahora.objetivo ? motivoRechazo(actor, ahora.objetivo, ahora.todos, { eliminar: true }) : null;
    if (motivoAhora) return error(motivoAhora, 409);
    return traducirErrorAuth(errAuth, "eliminar usuario");
  }

  await insertarEventosUsuario(db, [
    {
      solicitud_id: crypto.randomUUID(),
      accion: "eliminar",
      objetivo: { id, email: objetivo.email },
      actor: actorDeEvento(actor, rol),
      antes: fotoPerfil(objetivo),
    },
  ]);

  const eliminado: UsuarioEliminado = { id, combinaciones_liberadas: count ?? 0 };
  return ok(eliminado);
}
