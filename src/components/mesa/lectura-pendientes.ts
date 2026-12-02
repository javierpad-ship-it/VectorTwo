import { api } from "@/lib/api-client";
import { textoAvisoPrevioMesa, urlPendientesMesa, type PendientesMesaApi } from "./vista-pendientes";

/**
 * Lee una vez `GET /api/mesa/pendientes?proyeccion=` para el aviso previo de una confirmación nativa (archivar una proyección en trabajo). Es un
 * aviso: si la lectura falla devuelve `null` y la confirmación sigue sin él (no bloquea ni tapa la acción).
 */
export async function leerAvisoPrevioMesa(proyeccionId: string): Promise<ReturnType<typeof textoAvisoPrevioMesa>> {
  try {
    return textoAvisoPrevioMesa(await api.get<PendientesMesaApi>(urlPendientesMesa(proyeccionId)));
  } catch {
    return null;
  }
}
