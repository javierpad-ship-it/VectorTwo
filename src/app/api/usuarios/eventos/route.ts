import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/guard";
import { error, ok } from "@/lib/api/respuestas";
import { traducirErrorDb } from "@/lib/api/errores-db";
import { leerTodo } from "@/lib/arbol/consultas";
import { leerConsulta } from "@/lib/proyeccion/rutas";
import { historialQuerySchema } from "@/lib/usuarios/esquemas";
import { MENSAJE_CURSOR_PERDIDO, eventoApi, filtroCursorHistorial, objetivosDelHistorial } from "@/lib/usuarios/historial";
import type { HistorialUsuariosApi, ObjetivoHistorial, UsuarioEventoApi } from "@/lib/usuarios/tipos-api";

/**
 * SEG 1 (§3.5.5, D-06): el Historial de la administración de usuarios. Solo admin (el gerente de compras recibe 403, decisión de Javier).
 *
 * Consulta: `objetivo?` (uuid), `accion?` (catálogo de ocho), `antes?` (uuid del último evento visto: el cursor), `limite?` (1 a 200, 50).
 * Orden estable `(created_at desc, id desc)`. Respuesta `200 { data: { eventos, siguiente, objetivos } }`: `siguiente` es el id que se manda
 * como `antes` para «Mostrar más» (o `null`); `objetivos` (los usuarios distintos de toda la tabla, sin filtros, con su correo más reciente
 * y si existen hoy) llega solo en la primera página. `404` si el cursor ya no existe.
 */
export async function GET(request: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { datos: q, respuesta } = leerConsulta(request, historialQuerySchema);
  if (respuesta) return respuesta;

  const db = supabaseAdmin();

  let filtroCursor: string | null = null;
  if (q.antes) {
    const { data: cursor, error: errCursor } = await db.from("usuario_eventos").select("id, created_at").eq("id", q.antes).maybeSingle();
    if (errCursor) return traducirErrorDb(errCursor, "historial de usuarios: leer el cursor");
    if (!cursor) return error(MENSAJE_CURSOR_PERDIDO, 404);
    filtroCursor = filtroCursorHistorial(cursor);
    if (!filtroCursor) return error(MENSAJE_CURSOR_PERDIDO, 404);
  }

  // Una fila de más para saber si hay otra página.
  let consulta = db.from("usuario_eventos").select("*");
  if (q.objetivo) consulta = consulta.eq("objetivo_id", q.objetivo);
  if (q.accion) consulta = consulta.eq("accion", q.accion);
  if (filtroCursor) consulta = consulta.or(filtroCursor);
  const { data: filas, error: errFilas } = await consulta
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(q.limite + 1);
  if (errFilas) return traducirErrorDb(errFilas, "historial de usuarios: listar");

  const hayMas = filas.length > q.limite;
  const pagina = hayMas ? filas.slice(0, q.limite) : filas;

  // La lista del filtro «Usuario», solo en la primera página: toda la tabla, sin filtros (decenas de filas al año; se pagina igual).
  let todos: { objetivo_id: string; objetivo_email: string }[] | null = null;
  if (!q.antes) {
    const leidos = await leerTodo<{ objetivo_id: string; objetivo_email: string }>((desde, hasta) =>
      db
        .from("usuario_eventos")
        .select("objetivo_id, objetivo_email")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(desde, hasta)
    );
    if (leidos.error) return traducirErrorDb(leidos.error, "historial de usuarios: usuarios del filtro");
    todos = leidos.data;
  }

  const ids = [...new Set([...pagina.map((f) => f.objetivo_id), ...(todos ?? []).map((f) => f.objetivo_id)])];
  const vigentes = new Set<string>();
  if (ids.length > 0) {
    const { data: perfiles, error: errPerfiles } = await db.from("perfiles").select("id").in("id", ids);
    if (errPerfiles) return traducirErrorDb(errPerfiles, "historial de usuarios: usuarios vigentes");
    for (const p of perfiles) vigentes.add(p.id);
  }

  const eventos = pagina.map((f) => eventoApi(f, vigentes)).filter((e): e is UsuarioEventoApi => e !== null);
  const objetivos: ObjetivoHistorial[] | null = todos ? objetivosDelHistorial(todos, vigentes) : null;
  const salida: HistorialUsuariosApi = { eventos, siguiente: hayMas ? pagina[pagina.length - 1].id : null, objetivos };
  return ok(salida);
}
