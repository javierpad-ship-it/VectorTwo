import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { coberturaQuerySchema } from "@/lib/cobertura/esquemas";
import { obtenerCobertura } from "@/lib/cobertura/servicio";
import { leerConsultaDireccion } from "@/lib/direccion/rutas";

/**
 * Cobertura de líneas de Inicio (M16, ficha 16 §3.1): `requireUser` (los cuatro roles ven todas las líneas; «Mis GM» es un filtro, no un permiso).
 * Sin parámetros (uno cualquiera da `400`). `200` con `CoberturaApi` (también sin láminas o sin corrida, con su `estado`); `409 sin_mes`;
 * `503 stock_no_disponible` (no se cachea); `503 lectura_lenta`; `500`. El encabezado `Server-Timing` lleva solo nombres y milisegundos.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { respuesta } = leerConsultaDireccion(request, coberturaQuerySchema);
  if (respuesta) return respuesta;
  const r = await obtenerCobertura({ perfilId: perfil.id, rol });
  if (r.respuesta) return r.respuesta;
  const salida = ok(r.data.cobertura);
  salida.headers.set("Server-Timing", r.data.serverTiming);
  return salida;
}
