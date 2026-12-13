import type { NextRequest } from "next/server";
import { eliminarDeCatalogo } from "@/lib/api/catalogo";
import { editarAgrupacion } from "@/lib/estacionalidad/agrupaciones";
import { catalogoAgrupacionesEstacionalidad } from "@/lib/estacionalidad/catalogos";
import { conEpocaMaestros } from "@/lib/api/epoca-maestros";

type Params = { params: Promise<{ id: string }> };

/**
 * Edita nombre, código, descripción, orden, activo, `temporada` y/o `genero_ids`
 * (`requirePlanner`); `404`; `409` repetido, género inactivo o género quitado
 * con equivalencias. Desactivar con equivalencias está permitido: pasan a
 * faltantes por "agrupación inactiva" y vuelven al reactivarla.
 */
export const PATCH = conEpocaMaestros(async function PATCH(request: NextRequest, ctx: Params) {
  return editarAgrupacion(request, ctx);
});

/**
 * Elimina la agrupación si no tiene equivalencias, activas o no
 * (`requirePlanner`); `409` con el conteo si las tiene. Sus vínculos con
 * géneros se van con ella (`on delete cascade`).
 */
export const DELETE = conEpocaMaestros(async function DELETE(_request: NextRequest, ctx: Params) {
  return eliminarDeCatalogo(catalogoAgrupacionesEstacionalidad, ctx);
});
