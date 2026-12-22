import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { leerCuerpo, ok } from "@/lib/api/respuestas";
import { importarComprasConAgrupadoresSchema } from "@/lib/compras/agrupadores/esquemas";
import { ganchosAgrupadoresCompras, usuarioDe } from "@/lib/compras/agrupadores/servicio";
import { importarCompras } from "@/lib/compras/servicio";
import { excesoDeLineasNuevas } from "@/lib/flujo/servicio";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";

/**
 * `POST /api/compras/importar` (`requireUser`; el rol lo decide `puedeImportar` en el servicio: el importador normal, `carga_inicial = false`,
 * es de todos los roles; con `carga_inicial = true`, desde 08h, solo el admin, con `motivo` obligatorio: `403 solo_admin` para los demás y
 * `400 motivo_requerido` sin motivo). La previsualización omite las filas que agregarían líneas a una compra con OC (`compra_con_oc`) o en
 * aprobación (`compra_en_aprobacion`); la función lo repite bajo candado.
 * `modo = "previsualizar"` clasifica cada línea (`nueva`, `igual`, `cambiada`) por su CLAVE NATURAL (proveedor + referencia + línea) y dice
 * qué se omite y por qué; `modo = "aplicar"` llama a `importar_compra` UNA vez por compra (todo o nada por compra) y devuelve cuáles se
 * aplicaron. Idempotente: reimportar el mismo archivo da 0 nuevas. El aviso informativo `exceso` lo calcula el flujo (si no hay cerrada, no hay aviso).
 * Ficha 08b (§3.9, aditivo): las columnas `VIAJE`, `EMBARQUE` y `PAQUETE` (códigos de agrupadores que ya existen; el importador no los crea) se
 * evalúan tras clasificar cada fila como en M8 y se aplican DESPUÉS de `importar_compra`, en dos transacciones más por compra
 * (`asignar_viaje_compras` y `aplicar_movimiento_agrupador`); el reporte trae `agrupadores` con lo que hizo cada fila. El guard sigue siendo
 * `requireUser` y, dentro, `puedeImportar`: la carga inicial es solo del admin (08h). Las columnas de agrupador no cambian de rol: el
 * comprador ya asigna viajes y embarques (decisión 92).
 * Ficha 08p E2 (§3.7): `pagos` es la hoja `PAGOS`, una parte por fila, y puede venir sola (`filas: []`) para completar compras que ya existen. El
 * reporte trae `pagos` (resultado por compra y avisos con la fila de ESA hoja) y `forma_pago` en cada compra. Una compra que ya tiene partes nunca
 * se toca; `PAGADO_EL` es solo de admin, planner o gerente de compras y con la OC emitida.
 */
export async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;
  const freno = frenoDeFrecuencia("importacion", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, importarComprasConAgrupadoresSchema);
  if (respuesta) return respuesta;
  const d = supabaseAdmin();
  const usuario = usuarioDe(perfil, rol);
  const r = await importarCompras(
    d,
    usuario,
    datos,
    async (lineas) => {
      const exceso = await excesoDeLineasNuevas(d, lineas);
      return exceso.respuesta ? new Map<number, string>() : exceso.data;
    },
    ganchosAgrupadoresCompras(d, usuario),
  );
  if (r.respuesta) return r.respuesta;
  return ok(r.data);
}
