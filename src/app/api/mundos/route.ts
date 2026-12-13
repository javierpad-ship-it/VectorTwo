import type { NextRequest } from "next/server";
import { crearEnCatalogo, listarCatalogo } from "@/lib/api/catalogo";
import { catalogoMundos } from "@/lib/arbol/catalogos";
import { conEpocaMaestros } from "@/lib/api/epoca-maestros";

/** Mundos ordenados por `orden, nombre` (`requireUser`; `?incluir_inactivos=1`). */
export async function GET(request: NextRequest) {
  return listarCatalogo(catalogoMundos, request);
}

/** Crea un mundo (`requireAdmin`), 201. */
export const POST = conEpocaMaestros(async function POST(request: NextRequest) {
  return crearEnCatalogo(catalogoMundos, request);
});
