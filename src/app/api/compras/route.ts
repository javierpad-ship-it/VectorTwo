import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { asignarComprasAViaje, usuarioDe } from "@/lib/compras/agrupadores/servicio";
import { comprasQuerySchema, crearCompraSchema } from "@/lib/compras/esquemas";
import { crearCompra, listarCompras } from "@/lib/compras/servicio";
import { contextoParaCompras } from "@/lib/flujo/servicio";
import { leerConsulta } from "@/lib/intercompany/rutas";

/**
 * `GET /api/compras` (`requireUser`: los tres roles; solo lectura): la lista con líneas y entregas (el `historial` va vacío; está en el
 * detalle). Filtros: `?estado&proveedor_id&origen&llegada_desde&llegada_hasta&genero_id&mundo_id&linea_id&marca_id&mio=1&por_confirmar=1&proximo_hito=vencido&q=`; `q` busca en código X, OC, proveedor y referencia.
 * «Mis líneas» (`mio`) es un filtro, nunca un permiso.
 * Ficha 08b (aditivo): `?viaje_id=<uuid>|sin_viaje&embarque_id=<uuid>` filtran por viaje y por embarque (el viaje activo llega explícito: esta
 * ruta nunca lee la cookie, R22); 08b-1b: cada compra trae además `numero_oc`, `linea_de_tiempo` y `proximo_hito`; cada compra trae su `viaje` y, en cada entrega, `asignaciones` (embarque y paquete) y `sin_embarque`.
 */
export async function GET(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = leerConsulta(request, comprasQuerySchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const r = await listarCompras(d, { id: perfil.id, nombre: perfil.nombre ?? perfil.email, rol }, datos, () => contextoParaCompras(d));
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}

/**
 * `POST /api/compras` (`requireUser`: los tres roles, ficha 08g §3.1 y D-08g-1): registra una compra a mano. Nace en BORRADOR, a nombre de
 * quien la crea, con sus líneas y entregas en una sola transacción (`crear_compra`); no cuenta en el flujo hasta que un planner la confirme.
 * Cuerpo `crearCompraSchema`. `201 { compra, avisos }`. Errores: `400` validación; `404 proveedor_inexistente`; `409 proveedor_inactivo`,
 * `oc_repetida` (con `compra`), `<motivo de regla 15>` con `detalle.linea`, `entregas_no_cuadran`, `max_entregas`, `entrega_antes_de_compra`.
 * Si viene `viaje_id`, el viaje se asigna después en otra transacción (08b §3.9); si no se puede, aviso `viaje_no_asignado`.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;

  const { datos, respuesta } = await leerCuerpo(request, crearCompraSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const usuario = usuarioDe(perfil, rol);
  const r = await crearCompra(d, usuario, datos, {
    asignarViaje: async (compra, viajeId) => (await asignarComprasAViaje(d, usuario, viajeId, { viaje_id: viajeId, compras: [compra] })).respuesta === null,
    flujo: () => contextoParaCompras(d),
  });
  if (r.respuesta) return r.respuesta;
  return ok(r.data, 201);
}
