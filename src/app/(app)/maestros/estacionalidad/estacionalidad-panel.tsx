"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useColeccion } from "@/lib/use-coleccion";
import { normalizarOpcion } from "@/lib/url/parametros-url";
import { useParametrosUrl, usePestanaUrl } from "@/lib/url/use-parametros-url";
import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import type { AgrupacionEstacionalidadFila, EquivalenciaPlana } from "@/lib/estacionalidad/tipos-api";
import { formatearNumero } from "@/lib/formato";
import { Alert } from "@/components/ui/alert";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { useEstacionalidad } from "./use-estacionalidad";
import { MapaTab } from "./mapa-tab";
import { AgrupacionesTab } from "./agrupaciones-tab";
import { AsignacionTab, type VistaAsignacion } from "./asignacion-tab";
import { FaltantesTab } from "./faltantes-tab";
import { ImportarPanel } from "./importar-panel";
import { PESTANAS_ESTACIONALIDAD, type PestanaEstacionalidad } from "@/lib/estacionalidad/pestanas";

const EMPTY: EquivalenciaPlana[] = [];

/** UX 6 (§3.5.2): en Asignación, la vista (`vista`: «arbol», la por defecto, o «agrupacion») va en la URL. */
const VISTAS_ASIGNACION: readonly VistaAsignacion[] = ["arbol", "agrupacion"];
const PROPIOS_ESTACIONALIDAD = { asignacion: ["vista"] } as const;

export function EstacionalidadPanel({ rol }: { rol: Rol }) {
  const puedeEditar = puedeEditarMaestros(rol);
  // UX 6 (§3.5.2): la pestaña va en la URL (`?pestana=faltantes`, el enlace desde el árbol, sigue igual); Importar solo con `puedeEditar`.
  const { pestana, cambiarPestana } = usePestanaUrl<PestanaEstacionalidad>({
    visibles: puedeEditar ? PESTANAS_ESTACIONALIDAD : PESTANAS_ESTACIONALIDAD.filter((p) => p !== "importar"),
    porDefecto: "mapa",
    propios: PROPIOS_ESTACIONALIDAD,
  });
  const { valor, cambiar } = useParametrosUrl();
  const vista = normalizarOpcion<VistaAsignacion>(valor("vista"), VISTAS_ASIGNACION, "arbol");
  const setVista = (v: VistaAsignacion) => cambiar({ vista: v }, "replace", { vista: "arbol" });
  const [mostrarInactivas, setMostrarInactivas] = useState(false);
  const [agrupacionVistaId, setAgrupacionVistaId] = useState("");

  // La lista plana (una sola carga, 1 956 filas con el árbol real) alimenta el
  // resumen, Asignación y Faltantes (= las filas con `faltante`); el catálogo
  // alimenta los `Select` de destino. Toda escritura recarga ambos.
  const lista = useEstacionalidad(mostrarInactivas);
  const agrupaciones = useColeccion<AgrupacionEstacionalidadFila>("/api/agrupaciones-estacionalidad?incluir_inactivos=1");

  async function recargarTodo() {
    await Promise.all([lista.recargar(), agrupaciones.recargar()]);
  }

  const equivalencias = lista.datos?.equivalencias ?? EMPTY;
  const faltantes = useMemo(() => equivalencias.filter((e) => e.faltante), [equivalencias]);

  // Resumen sobre las activas y vigentes, valga o no «Mostrar inactivas»
  // (coincide con `resumen` de la API sin `incluir_inactivos`).
  const resumen = useMemo(() => {
    let total = 0;
    let conAgrupacion = 0;
    let genericas = 0;
    let porInactiva = 0;
    for (const e of equivalencias) {
      if (!e.activo || !e.vigente) continue;
      total++;
      if (e.agrupacion !== null) conAgrupacion++;
      if (e.faltante && e.es_generica) genericas++;
      if (e.motivo_faltante === "agrupacion_inactiva") porInactiva++;
    }
    return { total, conAgrupacion, faltantes: faltantes.length, genericas, porInactiva };
  }, [equivalencias, faltantes]);

  function irAPestanaAgrupaciones() {
    cambiarPestana("agrupaciones");
  }

  function irAAgrupacion(id: string) {
    setAgrupacionVistaId(id);
    cambiarPestana("asignacion", { vista: "agrupacion" });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Agrupaciones de estacionalidad</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Cada equivalencia del árbol pertenece a una agrupación, y cada agrupación tendrá su curva de estacionalidad (M6). Una equivalencia sin
          agrupación no se puede proyectar.
        </p>
      </div>

      <Tabs<PestanaEstacionalidad>
        items={[
          { id: "mapa", label: "Mapa" },
          { id: "agrupaciones", label: "Agrupaciones" },
          { id: "asignacion", label: "Asignación" },
          { id: "faltantes", label: lista.datos ? `Faltantes (${formatearNumero(resumen.faltantes)})` : "Faltantes" },
          { id: "importar", label: "Importar", disabled: !puedeEditar },
        ]}
        activa={pestana}
        onCambiar={(p) => cambiarPestana(p)}
        idBase="estacionalidad"
        etiqueta="Secciones de las agrupaciones de estacionalidad"
      />

      <TabPanel idBase="estacionalidad" activa={pestana} className="space-y-6">
        <p className="text-sm text-tinta-suave">
          {lista.datos ? (
            <>
              {formatearNumero(resumen.total)} equivalencias · {formatearNumero(resumen.conAgrupacion)} con agrupación ·{" "}
              <strong className={resumen.faltantes > 0 ? "text-alerta" : "text-exito"}>{formatearNumero(resumen.faltantes)} faltantes</strong> (
              {formatearNumero(resumen.genericas)} genéricas{resumen.porInactiva > 0 && `, ${formatearNumero(resumen.porInactiva)} por agrupación inactiva`})
            </>
          ) : (
            "Cargando equivalencias…"
          )}
          {(lista.cargando || agrupaciones.cargando) && <span className="ml-2 italic">Actualizando…</span>}
        </p>

        {(pestana === "mapa" || pestana === "faltantes") && (
          <p className="text-sm">
            <Link href="/maestros/agrupacion-gmle" className="font-medium text-marca-oscura underline underline-offset-2 hover:text-marca">
              Revisar en el reporte GMLE
            </Link>
          </p>
        )}

        {lista.error && <Alert onCerrar={() => lista.setError(null)}>No se pudieron cargar las equivalencias: {lista.error}</Alert>}
        {agrupaciones.error && (
          <Alert onCerrar={() => agrupaciones.setError(null)}>No se pudieron cargar las agrupaciones: {agrupaciones.error}</Alert>
        )}

        {pestana === "mapa" && (
          <MapaTab
            lista={lista.datos}
            cargando={lista.cargando}
            agrupaciones={agrupaciones.datos}
            onAsignar={irAAgrupacion}
            onIrAFaltantes={() => cambiarPestana("faltantes")}
            onIrAAgrupaciones={irAPestanaAgrupaciones}
          />
        )}

        {pestana === "agrupaciones" && <AgrupacionesTab puedeEditar={puedeEditar} onCambio={recargarTodo} onVerEquivalencias={irAAgrupacion} />}

        {pestana === "asignacion" && (
          <AsignacionTab
            lista={lista.datos}
            cargando={lista.cargando}
            agrupaciones={agrupaciones.datos}
            puedeEditar={puedeEditar}
            vista={vista}
            onVista={setVista}
            agrupacionId={agrupacionVistaId}
            onAgrupacionId={setAgrupacionVistaId}
            mostrarInactivas={mostrarInactivas}
            onMostrarInactivas={setMostrarInactivas}
            onCambio={recargarTodo}
            onIrAAgrupaciones={irAPestanaAgrupaciones}
          />
        )}

        {pestana === "faltantes" && (
          <FaltantesTab
            lista={lista.datos}
            faltantes={faltantes}
            cargando={lista.cargando}
            agrupaciones={agrupaciones.datos}
            puedeEditar={puedeEditar}
            onCambio={recargarTodo}
            onIrAImportar={() => cambiarPestana("importar")}
            onIrAAgrupaciones={irAPestanaAgrupaciones}
          />
        )}

        {pestana === "importar" && puedeEditar && (
          <ImportarPanel
            onAplicado={(tipo) => {
              cambiarPestana(tipo === "agrupaciones" ? "agrupaciones" : "faltantes");
              void recargarTodo();
            }}
          />
        )}
      </TabPanel>
    </div>
  );
}
