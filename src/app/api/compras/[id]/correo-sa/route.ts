import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { declararEnvioSaSchema } from "@/lib/compras/esquemas";
import { declararEnvioSa, vistaCorreoSa } from "@/lib/compras/servicio";
import { contextoCorreo } from "@/lib/correo/configuracion";
import { contextoParaCompras } from "@/lib/flujo/servicio";

/**
 * `GET /api/compras/[id]/correo-sa` (ficha 08h §12.4.3; `requirePlanner`: admin, planner y gerente de compras; el comprador recibe `403`).
 * `CorreoSaApi`: la vista previa del correo SA-1 (asunto, texto y HTML), Para y CC con sus correos (B1: solo aquí, para el respaldo
 * `mailto:`), el `mailto:` ya codificado (`cabe_en_enlace`), el texto para «Copiar todo», los avisos, si el servicio está configurado y el
 * último envío de la ronda. `404 compra_no_encontrada`; `409 no_espera_sa` (fuera de «Aprobación JPA»), `sin_sa_externo`.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const r = await vistaCorreoSa(supabaseAdmin(), { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, contextoCorreo(request.nextUrl.origin));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `POST /api/compras/[id]/correo-sa` («Ya lo envié»; `requirePlanner`): registra un envío DECLARADO desde el correo propio. Cuerpo
 * `declararEnvioSaSchema = { revision, via: "mailto" | "copiar" }`. Responde la `CompraApi` releída. Deja un evento `enviar_sa_correo`
 * (`resultado = declarado`) y nada más: no sube la revisión ni cambia la etapa. `400` zod; `403 sin_permiso`; `404`; `409 compra_cambio`,
 * `no_espera_sa`, `sin_sa_externo`.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, declararEnvioSaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await declararEnvioSa(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
