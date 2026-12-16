import type { NextRequest } from "next/server";
import { requirePlanner } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { cambioDeAnioSchema } from "@/lib/proyeccion/esquemas";
import { cambiarDeAnio } from "@/lib/proyeccion/servicio-cambio-de-anio";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * A lo sumo dos cálculos completos de la proyección del año nuevo (el del intento y el del único reintento) más la herencia y el pase: se pide el
 * mismo margen que las demás rutas de varias pasadas pesadas (revertir una confirmación, el paso de la IA).
 */
export const maxDuration = 300;

/**
 * 07k E3 §3.2, «Abrir Y–Y+1» (`requirePlanner`, `POST`): el cambio de año de la proyección viva. Cuerpo `{ simular: boolean, confirmacion?: true }`.
 *   - `simular: true` → `200 SimulacionCambioDeAnioApi`: calcula (o reutiliza) la proyección del año nuevo heredando las decisiones de ese año de la
 *     viva y dice cuántas se heredaron, cuáles no (con su motivo) y cuáles quedaron bajo lo vendido. Compras sigue leyendo la viva.
 *   - `simular: false, confirmacion: true` → `201 CambioDeAnioConfirmadoApi`: lo mismo y el pase (la viva pasa a foto «Cierre Y–Y+1» y la nueva,
 *     a viva), en una transacción.
 * `400` sin la confirmación; `409 sin_viva`, `409 anio_no_disponible`, `409 en_preparacion`, `409 prerrequisitos`, `409 calculo_en_curso`,
 * `409 datos_cambiaron`, `409 viva_cambio` (alguien decidió en la viva durante el pase), `409 operacion_cruzada` (otra escritura de la viva se
 * cruzó con el pase: 40P01 / 55P03); `500 payload_invalido`, `500 poscondicion` (nada cambió). Un solo reintento interno por petición (herencia o
 * pase), así que a lo sumo dos cálculos.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("recalculo", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, cambioDeAnioSchema);
  if (respuesta) return respuesta;
  const r = await cambiarDeAnio(datos, { id: perfil.id, nombre: perfil.nombre, rol });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, datos.simular ? 200 : 201);
}
