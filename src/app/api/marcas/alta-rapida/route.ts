import type { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guard";
import { frenoDeFrecuencia } from "@/lib/seguridad/limites-rutas";
import { puedeEditarMaestros } from "@/lib/auth/roles";
import { error, errorConCodigo, errorConDetalle, leerCuerpo, ok } from "@/lib/api/respuestas";
import { CODIGO_UNICO, nombreConstraint, traducirErrorDb } from "@/lib/api/errores-db";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { altaRapidaMarcaSchema } from "@/lib/marcas/esquemas";
import { cargarEstadoMarcas } from "@/lib/marcas/consultas";
import { cargarEstadoGml, filasDeMarcas } from "@/lib/marcas/gml/estado";
import { sinConfiguracionDePlanificacion } from "@/lib/marcas/filas";
import { autoriaDeMarca, marcasParaParecidas, motivoRechazoAgrupacionDestino } from "@/lib/marcas/reglas";
import {
  MENSAJE_MARCA_CAMBIO,
  MENSAJE_MARCA_PARECIDA,
  MENSAJE_SIN_CODIGO,
  decidirAltaRapida,
  duenaDelCodigo,
  marcaExistenteApi,
  mensajeCodigoEnUso,
  mensajeMarcaExistente,
  mensajeMarcaGenerica,
  mismoNombreDeMarca,
} from "@/lib/marcas/parecidas";
import type { MarcaExistenteApi } from "@/lib/marcas/tipos-api";
import { conEpocaMaestros } from "@/lib/api/epoca-maestros";

const MENSAJE_AGRUPACION_NO_EXISTE = "La agrupación de marca ya no existe.";

const marcaExistente = (marca: MarcaExistenteApi) => errorConDetalle(mensajeMarcaExistente(marca), 409, "marca_existente", { marca });
const codigoEnUso = (codigo: string, marca: MarcaExistenteApi | null) =>
  marca ? errorConDetalle(mensajeCodigoEnUso(codigo, marca), 409, "codigo_en_uso", { marca }) : errorConCodigo(mensajeCodigoEnUso(codigo, null), 409, "codigo_en_uso");

/**
 * 08n §3.3: alta acotada de una marca para quien importa compras (`requireUser`, los cuatro roles; freno `alta_rapida`, 30 cada 10 minutos).
 * Solo nombre y agrupación (estricto): el código sale del nombre (`derivarCodigo`) y la marca nace sin tratamiento especial, sin modalidad y
 * sin conjunto, con autoría `importador_compras`. Con el estado FRESCO de `marcas` (sin la caché de REND 1), en orden:
 *  1. agrupación inexistente → `404`; desactivada → `409 agrupacion_inactiva`;
 *  2. la misma marca por nombre (normalizado, o sin tildes ni signos) → `409 marca_existente` con `marca`;
 *  3. nombre genérico (VARIOS, OTROS, SIN MARCA) → `409 marca_generica`; sin letras ni números → `400`;
 *  4. el código derivado es de otra marca: con `confirmar_parecida` → `409 codigo_en_uso`; sin él va primera en las parecidas (I6);
 *  5. parecidas y sin `confirmar_parecida` → `409 marca_parecida` con `parecidas` (con `cuenta_como` y `admite_lote` para los cuatro roles, I5);
 *  6. `insert`; un `23505` se distingue por restricción: nombre → se relee (`marca_existente` o `marca_cambio`); código → `codigo_en_uso`.
 * `201` con la `MarcaFila` de `POST /api/marcas`; sin la configuración de planificación para quien no edita maestros. Envuelta en
 * `conEpocaMaestros`: su escritura sube la época de los maestros (REND 1).
 */
export const POST = conEpocaMaestros(async function POST(request: NextRequest) {
  const { perfil, rol, response } = await requireUser();
  if (response) return response;
  const freno = frenoDeFrecuencia("alta_rapida", perfil.id);
  if (freno) return freno;

  const { datos, respuesta } = await leerCuerpo(request, altaRapidaMarcaSchema);
  if (respuesta) return respuesta;

  const db = supabaseAdmin();
  const { data: agrupacion, error: errAgrupacion } = await db
    .from("agrupaciones_marca")
    .select("id, nombre, activo")
    .eq("id", datos.agrupacion_marca_id)
    .maybeSingle();
  if (errAgrupacion) return traducirErrorDb(errAgrupacion, "alta rápida de marca: buscar agrupación");
  if (!agrupacion) return error(MENSAJE_AGRUPACION_NO_EXISTE, 404);
  const motivo = motivoRechazoAgrupacionDestino(agrupacion);
  if (motivo) return errorConCodigo(motivo, 409, "agrupacion_inactiva");

  const leido = await cargarEstadoMarcas(db);
  if (leido.error) return traducirErrorDb(leido.error, "alta rápida de marca: leer marcas");
  const marcas = marcasParaParecidas(leido.estado.marcas);
  const agrupaciones = leido.estado.agrupaciones;

  const decision = decidirAltaRapida(datos, marcas, agrupaciones);
  switch (decision.tipo) {
    case "existente":
      return marcaExistente(decision.marca);
    case "generica":
      return errorConCodigo(mensajeMarcaGenerica(datos.nombre), 409, "marca_generica");
    case "sin_codigo":
      return error(MENSAJE_SIN_CODIGO, 400);
    case "codigo_en_uso":
      return codigoEnUso(datos.codigo, decision.marca);
    case "parecidas":
      return errorConDetalle(MENSAJE_MARCA_PARECIDA, 409, "marca_parecida", { parecidas: decision.parecidas });
    case "crear":
      break;
  }

  const nueva: TablesInsert<"marcas"> = {
    nombre: datos.nombre,
    codigo: datos.codigo,
    agrupacion_marca_id: datos.agrupacion_marca_id,
    // Sin tratamiento especial: la modalidad, la nota y el conjunto quedan en sus valores por defecto (nulos); los configura un planner.
    tratamiento_especial: false,
    resto_al_barrer: false,
    ...autoriaDeMarca("importador_compras", perfil),
  };
  const { data: creada, error: errInsert } = await db.from("marcas").insert(nueva).select("id").single();
  if (errInsert) {
    if (errInsert.code !== CODIGO_UNICO) return traducirErrorDb(errInsert, "alta rápida de marca: crear");
    // Otra persona la creó en ese instante: se distingue por la restricción (I6).
    const restriccion = nombreConstraint(errInsert.message) ?? "";
    const releido = await cargarEstadoMarcas(db);
    if (releido.error) return traducirErrorDb(releido.error, "alta rápida de marca: releer marcas");
    const ahora = marcasParaParecidas(releido.estado.marcas);
    if (restriccion.startsWith("marcas_codigo")) {
      const duena = duenaDelCodigo(datos.codigo, ahora);
      return codigoEnUso(datos.codigo, duena ? marcaExistenteApi(duena, releido.estado.agrupaciones) : null);
    }
    const misma = ahora.find((m) => mismoNombreDeMarca(m.nombre, datos.nombre));
    if (misma) return marcaExistente(marcaExistenteApi(misma, releido.estado.agrupaciones));
    return errorConCodigo(MENSAJE_MARCA_CAMBIO, 409, "marca_cambio");
  }

  const cargado = await cargarEstadoGml(db);
  if (cargado.error) return traducirErrorDb(cargado.error, "alta rápida de marca: leer estado");
  const [fila] = filasDeMarcas(cargado, new Set([creada.id]));
  return ok(puedeEditarMaestros(rol) ? fila : sinConfiguracionDePlanificacion(fila), 201);
});
