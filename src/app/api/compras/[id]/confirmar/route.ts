import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePlanner } from "@/lib/auth/guard";
import { idDeRuta, leerCuerpo, ok } from "@/lib/api/respuestas";
import { confirmarSchema, previsualizarQuerySchema } from "@/lib/compras/esquemas";
import { confirmarCompra, vistaPreviaConfirmar, type CalculoExcesoConfirmar } from "@/lib/compras/servicio";
import { contextoParaCompras, excedeTopeDeLineas, flujoSinDatosParaExceso } from "@/lib/flujo/servicio";
import { falla, listo } from "@/lib/proyeccion/servicio-base";
import { leerConsulta } from "@/lib/intercompany/rutas";

/**
 * `POST /api/compras/[id]/confirmar` = «Emitir OC» (`requirePlanner`: admin, planner y gerente de compras; el comprador recibe `403`, fichas
 * 08g §3.1 y 08h §3.2): borrador en «Aprobación SA» → confirmada (`oc_emitida`) con `confirmar_compra`. Cuerpo `confirmarSchema = { revision,
 * justificacion_exceso?, numero_oc? }`: si `numero_oc` viene y difiere de la guardada, se guarda ANTES con `editar_oc_compra` (desvío c de la
 * `0054`; puede responder `409 oc_repetida`). El servidor reparte todos los lotes con el reparto
 * vigente de hoy y calcula SIEMPRE el exceso con el flujo (`excedeTopeDeLineas`, nunca lo que diga el navegador; R13, decisión 26): aquí se
 * juntan compras y flujo (compras no importa el flujo). Sin proyección cerrada (o sin meses publicados), confirma con aviso
 * `exceso_no_evaluado`; cualquier otra falla del flujo se responde (500/503) y no confirma.
 *  - `?previsualizar=1`: no escribe; responde `VistaPreviaConfirmarApi` (08h: con `sin_aprobacion`, `oc_requerida` y `numero_oc`).
 *  - sin previsualizar: `CompraApi` confirmada. `409 sin_aprobacion` (no está en «Aprobación SA»), `400 oc_requerida` (sin OC guardada ni en
 *    el cuerpo), `409`: `ya_confirmada`, `sin_lineas`, `sin_reparto` (con `sin_reparto[]`),
 *    `exceso_sin_justificar` (con `excede_tope[]`), `compra_cambio`, `no_editable`; `404` compra.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { perfil, rol, response } = await requirePlanner();
  if (response) return response;

  const t = await idDeRuta(params, "No encontramos esa compra.");
  if (t.respuesta) return t.respuesta;
  const consulta = leerConsulta(request, previsualizarQuerySchema);
  if (consulta.respuesta) return consulta.respuesta;
  const { datos, respuesta } = await leerCuerpo(request, confirmarSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const usuario = { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol };
  // Sin proyección cerrada o sin meses publicados: no se evalúa (aviso `exceso_no_evaluado`). Cualquier otra falla del flujo se responde
  // tal cual (500/503) y la compra NO se confirma (R13, decisión 26).
  const calcularExceso: CalculoExcesoConfirmar = async (lineas) => {
    const r = await excedeTopeDeLineas(d, lineas);
    if (!r.respuesta) return listo({ evaluado: true, filas: r.data });
    return (await flujoSinDatosParaExceso(r.respuesta)) ? listo({ evaluado: false, filas: [] }) : falla(r.respuesta);
  };
  if (consulta.datos.previsualizar) {
    const vista = await vistaPreviaConfirmar(d, usuario, t.id, datos, calcularExceso);
    if (vista.respuesta) return vista.respuesta;
    return ok(vista.data);
  }
  const r = await confirmarCompra(d, usuario, t.id, datos, calcularExceso, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
