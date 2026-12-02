import type { Tables } from "@/lib/supabase/database.types";
import { errorConCodigo } from "@/lib/api/respuestas";
import { MENSAJES } from "./avisos";
import { slugLamina } from "./esquemas";
import type { ActorMesa } from "./servicio";

/** Ayudas de las rutas de la mesa (ficha 07j). Sin base de datos. */

export type ParamsLamina = { params: Promise<{ id: string }> };

/** El id de la lámina es un slug: uno mal formado responde `404 lamina_no_encontrada` sin leer nada. */
export async function laminaDeRuta(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!slugLamina.safeParse(id).success) return { id: null, respuesta: errorConCodigo(MENSAJES.lamina_no_encontrada, 404, "lamina_no_encontrada") } as const;
  return { id, respuesta: null } as const;
}

/** Quién decide: su nombre (o correo) y su rol de escritura. */
export function actorDe(perfil: Tables<"perfiles">, rol: string): ActorMesa {
  const nombre = (perfil.nombre ?? "").trim() || perfil.email;
  return { id: perfil.id, nombre: nombre.slice(0, 200), rol: rol === "admin" ? "admin" : "planner" };
}
