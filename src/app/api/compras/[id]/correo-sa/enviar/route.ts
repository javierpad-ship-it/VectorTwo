import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { enviarCorreoSaSchema } from "@/lib/compras/esquemas";
import { enviarCorreoSa } from "@/lib/compras/servicio";
import { contextoCorreo } from "@/lib/correo/configuracion";
import { contextoParaCompras } from "@/lib/flujo/servicio";

/**
 * `POST /api/compras/[id]/correo-sa/enviar` («Enviar ahora» / «Reenviar a SA» por el servicio; ficha 08h §12.4.3; `requirePlanner`). Cuerpo
 * `enviarCorreoSaSchema = { revision }`. Responde `CompraApi` + `envio_correo_sa`. Un fallo del proveedor responde `200` con
 * `envio_correo_sa.resultado = "fallido"` (la pantalla ofrece el `mailto:`). `400` zod; `404`; `409 compra_cambio` (volver a cargar la vista
 * previa), `no_espera_sa`, `sin_sa_externo`, `correo_no_configurado` (sin transporte, remitente o `URL_PUBLICA` https; la pantalla cae al
 * `mailto:`); `429 reenvio_muy_seguido` (hubo un envío correcto por el servicio, o hay uno en curso, hace menos de 10 minutos) y `429
 * demasiados_fallos` (5 fallos de la compra en la última hora). El freno lo decide la reserva atómica `reservar_envio_correo_sa`.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, enviarCorreoSaSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await enviarCorreoSa(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos, contextoCorreo(), () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
