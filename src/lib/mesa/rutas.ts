import type { RolPlanificacion } from "@/lib/auth/roles";
import type { NextResponse } from "next/server";
import type { Tables } from "@/lib/supabase/database.types";
import { error, errorConCodigo } from "@/lib/api/respuestas";
import { MENSAJES } from "./avisos";
import { CODIGO_ARCHIVO_NO_ADMITIDO, importarDecisionesSchema, slugLamina, type ImportarDecisionesCuerpo } from "./esquemas";
import { esDatosJson } from "./importar-decisiones";
import type { ActorMesa } from "./servicio";

/** Ayudas de las rutas de la mesa (ficha 07j). Sin base de datos. */

export type ParamsLamina = { params: Promise<{ id: string }> };

/** El id de la lámina es un slug: uno mal formado responde `404 lamina_no_encontrada` sin leer nada. */
export async function laminaDeRuta(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!slugLamina.safeParse(id).success) return { id: null, respuesta: errorConCodigo(MENSAJES.lamina_no_encontrada, 404, "lamina_no_encontrada") } as const;
  return { id, respuesta: null } as const;
}

/** Quién decide: su nombre (o correo) y su rol real (admin, planner o gerente de compras; 00b R-6: nunca se reescribe como planner). */
export function actorDe(perfil: Tables<"perfiles">, rol: RolPlanificacion): ActorMesa {
  const nombre = (perfil.nombre ?? "").trim() || perfil.email;
  return { id: perfil.id, nombre: nombre.slice(0, 200), rol };
}

/**
 * Cuerpo del importador de decisiones (§3.1, §3.2), ya leído con `leerCuerpo(request, z.unknown())` en la ruta (JSON, 415, 413). Antes de zod, el
 * `datos.json` del prototipo (`lam`, `laminas` o `meta` en la raíz) → `400 archivo_no_admitido`. Las claves de año de un documento que no son de un
 * año y el siguiente → también `archivo_no_admitido`; el resto de problemas de forma, `400` con el primero («decisiones.3.d26.val: …»).
 */
export function cuerpoImportar(crudo: unknown): { datos: ImportarDecisionesCuerpo; respuesta: null } | { datos: null; respuesta: NextResponse } {
  if (esDatosJson(crudo)) return { datos: null, respuesta: errorConCodigo(MENSAJES.archivo_datos_json, 400, CODIGO_ARCHIVO_NO_ADMITIDO) };
  const r = importarDecisionesSchema.safeParse(crudo);
  if (r.success) return { datos: r.data, respuesta: null };
  const archivo = r.error.issues.find((i) => i.code === "custom" && (i.params as { codigo?: unknown } | undefined)?.codigo === CODIGO_ARCHIVO_NO_ADMITIDO);
  const p = archivo ?? r.error.issues[0];
  const texto = `${p?.path.length ? `${p.path.join(".")}: ` : ""}${p?.message ?? "Datos inválidos."}`;
  return { datos: null, respuesta: archivo ? errorConCodigo(texto, 400, CODIGO_ARCHIVO_NO_ADMITIDO) : error(texto) };
}
