import { requirePlanner } from "@/lib/auth/guard";
import { ok } from "@/lib/api/respuestas";
import { sincronizarFactores } from "@/lib/proyeccion/servicio";
import { conEpocaMaestros } from "@/lib/api/epoca-maestros";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * Sincroniza con M6 (`requirePlanner`, `POST`: escribe): calcula a demanda el factor de volumen de cada año atípico por
 * temporada y guarda `ratio_calculado`, `huella_cargas`, `calculado_at` y `parcial`. No toca `ratio_aplicado` ni la nota.
 */
export const POST = conEpocaMaestros(async function POST() {
  const { perfil, response } = await requirePlanner();
  if (response) return response;
  const freno = frenoDeFrecuencia("recalculo", perfil.id);
  if (freno) return freno;

  const r = await sincronizarFactores();
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
});
