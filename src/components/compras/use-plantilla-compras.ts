"use client";

import { useState } from "react";
import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { api } from "@/lib/api-client";
import { CATALOGOS, type ClaveCatalogo, type DatosCatalogo } from "@/lib/catalogos/cache-catalogos";
import { useDuenoCatalogos } from "@/lib/catalogos/contexto";
import { cacheCatalogos } from "@/lib/catalogos/instancia";
import { URL_OPCIONES } from "@/lib/compras/agrupadores/use-agrupadores";
import type { OpcionesAgrupadoresApi } from "@/lib/compras/agrupadores/tipos-api";
import { URL_PROVEEDORES_ACTIVOS } from "@/lib/compras/use-compras";
import { mensajeError } from "@/lib/formato";
import type { ProveedorListadoApi } from "@/lib/proveedores/tipos-api";
import { leerCatalogoPlantilla, libroPlantillaCompras, NOMBRE_PLANTILLA_COMPRAS, textoPlantillaIncompleta } from "./plantilla-compras";

export type AvisoPlantilla = { tono: "aviso" | "alerta"; texto: string };

/**
 * «Descargar plantilla (Excel)» de compras: lee los catálogos de quien descarga (los mismos de la captura manual: árbol, marcas,
 * agrupaciones y tiendas desde la caché de catálogos de la pestaña; proveedores activos y viajes/embarques de sus rutas, todas de lectura
 * para los tres roles), arma el libro (`libroPlantillaCompras`) y lo descarga con SheetJS en el navegador. Un catálogo que no carga no
 * bloquea la descarga: sale sin su hoja, con la nota en INSTRUCCIONES y un aviso en pantalla. Un fallo al generar el archivo se muestra.
 */
export function usePlantillaCompras() {
  const dueno = useDuenoCatalogos();
  const [descargando, setDescargando] = useState(false);
  const [aviso, setAviso] = useState<AvisoPlantilla | null>(null);

  const desdeCatalogos =
    <K extends ClaveCatalogo>(clave: K) =>
    (): Promise<DatosCatalogo[K]> =>
      dueno === null ? api.get<DatosCatalogo[K]>(CATALOGOS[clave]) : cacheCatalogos.obtener(dueno, clave);

  async function descargar(cargaInicial: boolean) {
    if (descargando) return;
    setDescargando(true);
    setAviso(null);
    try {
      const catalogo = await leerCatalogoPlantilla({
        arbol: desdeCatalogos("arbol_inactivos"),
        marcas: desdeCatalogos("marcas"),
        agrupaciones: desdeCatalogos("agrupaciones_marca"),
        tiendas: desdeCatalogos("tiendas_destino"),
        proveedores: () => api.get<ProveedorListadoApi[]>(URL_PROVEEDORES_ACTIVOS),
        agrupadores: () => api.get<OpcionesAgrupadoresApi>(URL_OPCIONES),
      });
      const { hojas, faltan } = libroPlantillaCompras({ cargaInicial, catalogo });
      await descargarLibro(hojas, NOMBRE_PLANTILLA_COMPRAS);
      if (faltan.length > 0) setAviso({ tono: "aviso", texto: textoPlantillaIncompleta(faltan) });
    } catch (e) {
      setAviso({ tono: "alerta", texto: `No se pudo generar la plantilla: ${mensajeError(e)}` });
    } finally {
      setDescargando(false);
    }
  }

  return { descargar, descargando, aviso, limpiarAviso: () => setAviso(null) };
}
