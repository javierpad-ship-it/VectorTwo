import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { cambiarEtapaSchema } from "@/lib/compras/esquemas";
import { cambiarEtapa } from "@/lib/compras/servicio";
import { contextoParaCompras } from "@/lib/flujo/servicio";
import { contextoCorreo } from "@/lib/correo/configuracion";

/**
 * `POST /api/compras/[id]/etapa` (ficha 08h §3.2; `requireUser`: el permiso fino lo decide `puedeCambiarEtapa` en el servicio y otra vez
 * `cambiar_etapa_compra` bajo candado). Cuerpo `cambiarEtapaSchema = { revision, accion, motivo?, sustitucion? }` con `accion` en `proponer`,
 * `aprobar_jpa`, `aprobar_sa`, `devolver`, `desestimar` (emitir la OC es `POST …/confirmar`). Responde la `CompraApi` releída.
 * `400` zod, `datos_invalidos`, `motivo_requerido`; `403 sin_permiso`, `solo_compra_propia`, `no_es_aprobador`; `404 compra_no_encontrada`;
 * `409 compra_cambio`, `transicion_invalida`, `sin_lineas`, `llegada_vencida`, `mismo_aprobador`, `aprobador_inactivo`.
 *
 * 08h §12.4.1: con `aprobar_jpa` la respuesta suma `envio_correo_sa = { resultado: enviado | fallido | no_configurado | sin_sa_externo, para,
 * cc, mensaje }` (nombres, nunca correos). El correo sale DESPUÉS de confirmar la aprobación: un fallo del correo nunca es un error de la ruta.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, cambiarEtapaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await cambiarEtapa(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos, () => contextoParaCompras(d), contextoCorreo(request.nextUrl.origin));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
