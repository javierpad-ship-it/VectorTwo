"use client";

import { useMemo } from "react";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { useCatalogo } from "@/lib/catalogos/use-catalogo";
import { useAgrupacionesMarca, useMarcas, useProveedoresActivos, useTiendasDestino } from "@/lib/compras/use-compras";
import type { RepartosVigentesApi } from "@/lib/marcas-barrer/tipos-api";
import type { ProveedorCaptura } from "./formulario-cabecera";
import { nodosCaptura, type CatalogoCaptura } from "./vista-captura";

/**
 * Repartos vigentes de las marcas al barrer (`GET /api/marcas-barrer/vigentes`, `requirePlanner`, contrato de M12 con M8): solo para avisar
 * en el formulario que una marca no tiene reparto aprobado. Vive aquí y no en `src/lib/compras` (que no nombra las rutas de M12). El
 * comprador no puede leerlo (`403`): con `activo = false` no se pide y el aviso le llega con la respuesta al guardar.
 */
function useRepartosVigentes(activo: boolean) {
  return useLectura<RepartosVigentesApi>(activo ? "/api/marcas-barrer/vigentes" : null);
}

/**
 * Los catálogos de la captura (ficha 08g §4.3): el árbol CON los inactivos (`?incluir_inactivos=1`: una línea vieja cuyo nodo ya no está
 * vigente se edita sin obligar a cambiar el producto; la cascada solo ofrece los vigentes y el de la línea), marcas, agrupaciones de marca, tiendas, proveedores activos con su
 * moneda y, para admin y planner, los repartos vigentes (el aviso «no tiene reparto aprobado»; el comprador no puede leerlos y el aviso le
 * llega con la respuesta al guardar). Con `activo = false` no lee nada. `listo`: ya se puede abrir el formulario.
 */
export function useCatalogoCaptura({ activo, esPlanner }: { activo: boolean; esPlanner: boolean }) {
  // UX 6 (§3.3.3): el árbol con inactivos sale de la caché de catálogos de la pestaña.
  const arbol = useCatalogo(activo ? "arbol_inactivos" : null);
  const marcas = useMarcas(activo);
  const agrupaciones = useAgrupacionesMarca(activo);
  const tiendas = useTiendasDestino(activo);
  const proveedores = useProveedoresActivos(activo);
  const repartos = useRepartosVigentes(activo && esPlanner);

  const catalogo = useMemo<CatalogoCaptura>(
    () => ({
      nodos: nodosCaptura(arbol.datos),
      marcas: marcas.datos ?? [],
      agrupaciones: agrupaciones.datos ?? [],
      tiendas: tiendas.datos ?? [],
      conReparto: repartos.datos ? new Set(repartos.datos.repartos.map((r) => r.marca_id)) : null,
    }),
    [arbol.datos, marcas.datos, agrupaciones.datos, tiendas.datos, repartos.datos],
  );
  const listaProveedores = useMemo<ProveedorCaptura[]>(() => (proveedores.datos ?? []).map((p) => ({ id: p.id, nombre: p.nombre, moneda: p.moneda, contacto_compras: p.contacto_compras })), [proveedores.datos]);

  // Un fallo de los repartos vigentes no impide capturar: solo se pierde el aviso previo (llega igual al guardar).
  const error = arbol.error ?? marcas.error ?? agrupaciones.error ?? tiendas.error ?? proveedores.error;
  const limpiarError = () => {
    arbol.setError(null);
    marcas.setError(null);
    agrupaciones.setError(null);
    tiendas.setError(null);
    proveedores.setError(null);
  };
  /** «Reintentar» tras un error de carga: vuelve a pedir los catálogos (sin esto, «Nueva compra» se queda en «Cargando…»). */
  const recargar = () => Promise.all([arbol.recargar(), marcas.recargar(), agrupaciones.recargar(), tiendas.recargar(), proveedores.recargar(), repartos.recargar()]);
  const listo = activo && arbol.datos !== null && marcas.datos !== null && agrupaciones.datos !== null && tiendas.datos !== null && proveedores.datos !== null;
  return { catalogo, proveedores: listaProveedores, recargarProveedores: proveedores.recargar, recargar, error, limpiarError, listo };
}
