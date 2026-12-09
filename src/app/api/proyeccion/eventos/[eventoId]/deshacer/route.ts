import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { errorConCodigo, leerCuerpo, ok } from "@/lib/api/respuestas";
import { MENSAJES_DESHACER } from "@/lib/proyeccion/deshacer-reglas";
import { deshacerSchema } from "@/lib/proyeccion/esquemas";
import { limitadorDeshacer, mensajeDemasiadasSolicitudesDeshacer } from "@/lib/proyeccion/limite-deshacer";
import { leerSegmentos } from "@/lib/proyeccion/rutas";
import { deshacer } from "@/lib/proyeccion/servicio-deshacer";
import { segundosDeEspera } from "@/lib/seguridad/frecuencia";

type Params = { params: Promise<{ eventoId: string }> };

/**
 * 07k E2b §12.3.4, deshacer (o rehacer) un evento de decisiones de la viva (`requirePlanner`). Cuerpo `{ simular, huella?, nota? }`.
 * `simular: true` → `200 SimulacionDeshacerApi` (la vista previa con su huella). `simular: false` con la huella de la vista previa → `201
 * ResultadoDeshacerApi` (`repetida: true` si el mismo usuario ya lo había deshecho con esa huella). Errores `{ error, codigo }`: `404
 * evento_no_encontrado`; `403 perfil_no_valido`; `409 no_es_viva`, `no_deshacible` (con `motivo`), `usar_deshacer_del_lote` (con `enlace`),
 * `ya_deshecho` (con `deshecho_por`), `nada_que_deshacer`, `calculo_en_curso`, `vista_previa_vieja`, `datos_cambiaron`, `operacion_cruzada`; `500`
 * `payload_invalido`, `meses_descuadrados`, `tienda_descuadrada`. Todo o nada: lo escribe una sola función SQL (`deshacer_evento_proyeccion`).
 *
 * Seguridad H2 (0.32.1): justo después del guard, y antes de leer el cuerpo o la base, cada perfil tiene un tope de solicitudes por minuto
 * (`TOPE_DESHACER_POR_MINUTO`, simular y confirmar juntos). Al pasarlo responde `429 demasiadas_solicitudes` con la espera en el texto y en la cabecera
 * `Retry-After` (segundos), y deja un `console.warn` con el id del perfil.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const frecuencia = limitadorDeshacer.intentar(perfil.id);
  if (!frecuencia.permitido) {
    // Seguridad: deja rastro del freno con el id del perfil y el código (sin nombre ni correo).
    console.warn("[deshacer] 429 demasiadas_solicitudes", { perfil_id: perfil.id });
    const r = errorConCodigo(mensajeDemasiadasSolicitudesDeshacer(frecuencia.reintentarEnMs), 429, "demasiadas_solicitudes");
    r.headers.set("Retry-After", String(segundosDeEspera(frecuencia.reintentarEnMs)));
    return r;
  }

  const s = await leerSegmentos(params, ["eventoId"], MENSAJES_DESHACER.evento_no_encontrado);
  if (s.respuesta) return errorConCodigo(MENSAJES_DESHACER.evento_no_encontrado, 404, "evento_no_encontrado");
  const { datos, respuesta } = await leerCuerpo(request, deshacerSchema);
  if (respuesta) return respuesta;
  const r = await deshacer(s.valores.eventoId, datos, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data.cuerpo, r.data.status);
}
