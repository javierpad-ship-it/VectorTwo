"use client";

import { useState } from "react";
import { useColeccion } from "@/lib/use-coleccion";
import { useParametrosUrl, usePestanaUrl } from "@/lib/url/use-parametros-url";
import { esAdmin, puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import type { AgrupacionMarcaFila } from "@/lib/marcas/tipos-api";
import { formatearNumero } from "@/lib/formato";
import { resumenTratamiento } from "@/components/marcas/comunes-m2b";
import type { MarcaConGml } from "@/components/marcas/tipos-m2b";
import { Alert } from "@/components/ui/alert";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { CatalogoPlano, type HijosCatalogo } from "@/components/catalogo/catalogo-plano";
import { MarcasTabla } from "./marcas-tabla";
import { ConjuntosTab } from "./conjuntos-tab";
import { GmlTab, type FocoGml } from "./gml-tab";
import { ImportarPanel } from "./importar-panel";
import { PESTANA_MARCAS_POR_DEFECTO, PROPIOS_MARCAS, pestanasMarcasVisibles, type PestanaMarcas } from "./pestanas";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

const HIJOS_MARCAS: HijosCatalogo<AgrupacionMarcaFila> = {
  clave: "marcas",
  titulo: "Marcas",
  avisoDesactivar: (n) => `Quedarán ocultas ${n} marca${n === 1 ? "" : "s"} activa${n === 1 ? "" : "s"} hasta que la reactives.`,
  bloqueoEliminar: "Tiene marcas: desactívala en vez de eliminarla.",
};

export function MarcasPanel({ rol }: { rol: Rol }) {
  const admin = esAdmin(rol);
  const puedeEditar = puedeEditarMaestros(rol);
  // UX 6 (§3.5.2): la pestaña y el foco van en la URL. El foco (`marca`, `nodo` en GML; `cabeza` en Conjuntos) solo se escribe al llegar
  // por enlace o por «Ver en GML» / «Ver conjunto»; lo que se elija después dentro de la pestaña queda en memoria.
  const visibles = pestanasMarcasVisibles(puedeEditar);
  const { pestana, cambiarPestana } = usePestanaUrl<PestanaMarcas>({ visibles, porDefecto: PESTANA_MARCAS_POR_DEFECTO, propios: PROPIOS_MARCAS });
  const { valor } = useParametrosUrl();
  const foco: FocoGml = { marcaId: valor("marca"), nodoId: valor("nodo") };
  const cabezaFoco = valor("cabeza");
  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  // Las dos colecciones se cargan una vez (con inactivos) y se filtran en
  // memoria; alimentan el resumen, los chips y los selects de las pestañas.
  const agrupaciones = useColeccion<AgrupacionMarcaFila>("/api/agrupaciones-marca?incluir_inactivos=1");
  const marcas = useColeccion<MarcaConGml>("/api/marcas?incluir_inactivos=1");

  async function recargarTodo() {
    await Promise.all([agrupaciones.recargar(), marcas.recargar()]);
  }

  function irAGml(marcaId: string) {
    cambiarPestana("gml", { marca: marcaId, nodo: null });
  }

  function irAConjunto(cabezaId: string) {
    cambiarPestana("conjuntos", { cabeza: cabezaId });
  }

  const agrupacionesActivas = agrupaciones.datos.filter((a) => a.activo).length;
  const marcasActivas = marcas.datos.filter((m) => m.activo);
  // Miembros fuera; pendientes = por GML y mixtas sin GML (como la fila). La pestaña de relevantes usa `pendientes_sin_gml` de la API, que solo cuenta las por GML.
  const { marcadas: conTratamiento, porGml, barrido, mixta, sinModalidad, pendientes } = resumenTratamiento(marcasActivas);
  const conjuntos = marcas.datos.filter((m) => m.miembros > 0).length;
  const marcasEnConjunto = marcas.datos.filter((m) => m.conjunto_marca_id).length;
  const cargandoResumen = agrupaciones.cargando || marcas.cargando;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Marcas y agrupaciones</h1>
          <IntroPantalla pantalla="maestros.marcas" resumen="Cada marca pertenece a una agrupación de marca y puede llevar tratamiento especial: por GML, al barrer o mixta (compras específicas en algunos GML y el resto al barrer).">
            Varias marcas pueden formar un conjunto que el flujo ve como una sola. Las agrupaciones las mantiene el administrador; las marcas, planificación.
          </IntroPantalla>
        </div>
        {(pestana === "agrupaciones" || pestana === "marcas" || pestana === "gml") && (
          <Switch checked={mostrarInactivos} onChange={setMostrarInactivos} label={pestana === "gml" ? "Mostrar marcas inactivas" : "Mostrar inactivos"} />
        )}
      </div>

      <Tabs<PestanaMarcas>
        items={(
          [
            { id: "agrupaciones", label: "Agrupaciones" },
            { id: "marcas", label: "Marcas" },
            { id: "conjuntos", label: "Conjuntos" },
            { id: "gml", label: "Marcas relevantes por GML" },
            { id: "importar", label: "Importar" },
          ] as const
        ).filter((t) => visibles.includes(t.id))}
        activa={pestana}
        onCambiar={(p) => cambiarPestana(p)}
        idBase="marcas"
        etiqueta="Secciones de marcas y agrupaciones"
      />

      <TabPanel idBase="marcas" activa={pestana} className="space-y-6">
        <p className="text-sm text-tinta-suave">
          {formatearNumero(agrupacionesActivas)} agrupaciones · {formatearNumero(marcasActivas.length)} marcas · {formatearNumero(conjuntos)}{" "}
          {conjuntos === 1 ? "conjunto" : "conjuntos"} ({formatearNumero(marcasEnConjunto)} marca{marcasEnConjunto === 1 ? "" : "s"}) ·{" "}
          {formatearNumero(conTratamiento)} con tratamiento especial ({formatearNumero(porGml)} por GML · {formatearNumero(mixta)} mixtas · {formatearNumero(barrido)} al barrer
          {sinModalidad > 0 ? ` · ${formatearNumero(sinModalidad)} sin modalidad` : ""} · {formatearNumero(pendientes)} pendiente{pendientes === 1 ? "" : "s"})
          {cargandoResumen && <span className="ml-2 italic">Actualizando…</span>}
        </p>

        {agrupaciones.error && (
          <Alert onCerrar={() => agrupaciones.setError(null)}>No se pudieron cargar las agrupaciones: {agrupaciones.error}</Alert>
        )}
        {marcas.error && <Alert onCerrar={() => marcas.setError(null)}>No se pudieron cargar las marcas: {marcas.error}</Alert>}

        {pestana === "agrupaciones" && (
          <CatalogoPlano<AgrupacionMarcaFila>
            key="agrupaciones"
            recurso="agrupaciones-marca"
            singular="agrupación"
            plural="agrupaciones"
            genero="f"
            puedeEditar={admin}
            hijos={HIJOS_MARCAS}
            vigentes={(a) => a.marcas_activas}
            notaPie="Desactivar oculta sus marcas sin perderlas (quedan como «Oculta por agrupación inactiva»); eliminar solo es posible sin marcas."
            mostrarInactivos={mostrarInactivos}
            onCambio={recargarTodo}
          />
        )}

        {pestana === "marcas" && (
          <MarcasTabla
            marcas={marcas.datos}
            cargando={marcas.cargando}
            agrupaciones={agrupaciones.datos}
            puedeEditar={puedeEditar}
            mostrarInactivos={mostrarInactivos}
            onCambio={recargarTodo}
            onIrAGml={irAGml}
            onIrAConjunto={irAConjunto}
          />
        )}

        {pestana === "conjuntos" && puedeEditar && (
          <ConjuntosTab key={cabezaFoco ?? ""} marcas={marcas.datos} agrupaciones={agrupaciones.datos} cabezaInicial={cabezaFoco} onCambio={recargarTodo} />
        )}

        {pestana === "gml" && puedeEditar && (
          <GmlTab
            key={`${foco.marcaId ?? ""}|${foco.nodoId ?? ""}`}
            marcas={marcas.datos}
            agrupaciones={agrupaciones.datos}
            mostrarInactivos={mostrarInactivos}
            foco={foco}
            onCambio={recargarTodo}
            onIrAConjuntos={irAConjunto}
          />
        )}

        {pestana === "importar" && (
          <ImportarPanel
            onAplicado={(tipo) => {
              cambiarPestana(tipo === "marcas" ? "marcas" : tipo === "conjuntos" ? "conjuntos" : "gml");
              void recargarTodo();
            }}
          />
        )}
      </TabPanel>
    </div>
  );
}
