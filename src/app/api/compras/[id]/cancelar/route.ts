import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { cancelarSchema } from "@/lib/compras/esquemas";
import { cancelarCompra } from "@/lib/compras/servicio";
import { contextoParaCompras } from "@/lib/flujo/servicio";

/**
 * `POST /api/compras/[id]/cancelar` (`requirePlanner` en M8; `requireUser` desde M9a): cancela con motivo (con la función
 * `cancelar_compra`). Sin recepciones la compra queda `cancelada` (inmutable: todo deja de contar); con recepciones CIERRA EL SALDO y
 * queda `recibida` con saldo cancelado. `409 recibida` si ya llegó todo, `409 compra_cambio`, `409 no_editable` (ya cancelada). 08h: solo con
 * la OC emitida; antes de la OC, `409 usar_desestimar` (se desestima con `POST /api/compras/[id]/etapa`).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, cancelarSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await cancelarCompra(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, t.id, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
