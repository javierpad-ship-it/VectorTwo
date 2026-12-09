"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useColeccion } from "@/lib/use-coleccion";
import { normalizarOpcion } from "@/lib/url/parametros-url";
import { useParametrosUrl, usePestanaUrl } from "@/lib/url/use-parametros-url";
import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import type { EstadoTienda, TiendaFila, UbicacionIgnoradaApi } from "@/lib/tiendas/tipos-api";
import { formatearNumero, plural } from "@/lib/formato";
import { Alert } from "@/components/ui/alert";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { hoyLimaCliente } from "./comunes";
import { TiendasTab, type FiltroEstado } from "./tiendas-tab";
import { CalendarioTab } from "./calendario-tab";
import { ImportarTiendas } from "./importar-tiendas";
import { UbicacionesTab } from "./ubicaciones-tab";

type Pestana = "tiendas" | "calendario" | "importar" | "ignoradas";

/** UX 6 (§3.5.2): pestañas que ve cada rol (Importar y Ubicaciones ignoradas, solo quien edita) y el filtro de estado en la URL. */
const PESTANAS_TODAS: readonly Pestana[] = ["tiendas", "calendario", "importar", "ignoradas"];
const PESTANAS_LECTURA: readonly Pestana[] = ["tiendas", "calendario"];
const FILTROS_ESTADO: readonly FiltroEstado[] = ["todos", "Activa", "Planificada", "Cerrada"];
const PROPIOS_TIENDAS = { tiendas: ["estado"] } as const;

type Ubicaciones = ReturnType<typeof useColeccion<UbicacionIgnoradaApi>>;

/**
 * Pantalla /maestros/tiendas: una sola colección (`?incluir_inactivos=1`)
 * cargada una vez y filtrada en memoria alimenta el resumen y la pestaña
 * Tiendas; el Calendario hace su propia lectura porque depende de `?hoy=`.
 * Admin y planner tienen exactamente las mismas acciones.
 */
export function TiendasPanel({ rol }: { rol: Rol }) {
  // Las ubicaciones ignoradas las lee solo quien puede editar: la API exige planner y un comprador recibiría un 403.
  return puedeEditarMaestros(rol) ? <PanelConUbicaciones rol={rol} /> : <PanelTiendas rol={rol} ubicaciones={null} />;
}

function PanelConUbicaciones({ rol }: { rol: Rol }) {
  const ubicaciones = useColeccion<UbicacionIgnoradaApi>("/api/tiendas/ubicaciones-ignoradas");
  return <PanelTiendas rol={rol} ubicaciones={ubicaciones} />;
}

function PanelTiendas({ rol, ubicaciones }: { rol: Rol; ubicaciones: Ubicaciones | null }) {
  const puedeEditar = puedeEditarMaestros(rol);
  // UX 6 (§3.5.2): la pestaña y, en Tiendas, el filtro de estado (`estado`, por defecto «todos») van en la URL.
  const { pestana, cambiarPestana } = usePestanaUrl<Pestana>({ visibles: puedeEditar ? PESTANAS_TODAS : PESTANAS_LECTURA, porDefecto: "tiendas", propios: PROPIOS_TIENDAS });
  const { valor, cambiar } = useParametrosUrl();
  const filtroEstado = normalizarOpcion<FiltroEstado>(valor("estado"), FILTROS_ESTADO, "todos");
  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  // Hoy en Lima, fijado al montar: sirve para el badge previsto del formulario y de la edición.
  const [hoy] = useState(hoyLimaCliente);
  const tiendas = useColeccion<TiendaFila>("/api/tiendas?incluir_inactivos=1");

  const resumen = useMemo(() => {
    const porEstado: Record<EstadoTienda, number> = { Activa: 0, Planificada: 0, Cerrada: 0 };
    let tiendasN = 0;
    let cds = 0;
    const sinFecha: TiendaFila[] = [];
    for (const t of tiendas.datos) {
      if (!t.activo) continue;
      if (t.tipo === "Centro de Distribución") cds++;
      else {
        tiendasN++;
        if (!t.fecha_apertura) sinFecha.push(t);
      }
      porEstado[t.estado]++;
    }
    sinFecha.sort((a, b) => a.codigo.localeCompare(b.codigo));
    return { tiendas: tiendasN, cds, porEstado, sinFecha };
  }, [tiendas.datos]);

  /**
   * Al entrar en Ubicaciones ignoradas se vuelve a leer la lista: crear o eliminar una tienda desde otra pestaña cambia qué filas están «sin
   * efecto», y la lista solo se cargaba al montar. UX 6: también al entrar por la URL (Atrás o Adelante); al abrir la pantalla ya en esa
   * pestaña, la lectura del montaje basta.
   */
  const pestanaAnterior = useRef(pestana);
  useEffect(() => {
    const entra = pestana === "ignoradas" && pestanaAnterior.current !== "ignoradas";
    pestanaAnterior.current = pestana;
    if (entra && ubicaciones) void ubicaciones.recargar();
  }, [pestana, ubicaciones]);

  function cambiarFiltroEstado(f: FiltroEstado) {
    cambiar({ estado: f }, "replace", { estado: "todos" });
  }

  function irAPlanificadas() {
    cambiarPestana("tiendas", { estado: "Planificada" });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Tiendas y aperturas</h1>
          <p className="mt-1 text-sm text-tinta-suave">
            La red de tiendas y centros de distribución con sus fechas de apertura y cierre. El estado (Planificada · Activa ·
            Cerrada) se calcula con las fechas y el día de hoy; no se guarda.
          </p>
        </div>
        {pestana !== "importar" && pestana !== "ignoradas" && <Switch checked={mostrarInactivos} onChange={setMostrarInactivos} label="Mostrar inactivos" />}
      </div>

      <Tabs<Pestana>
        items={[
          { id: "tiendas", label: "Tiendas" },
          { id: "calendario", label: "Calendario" },
          { id: "importar", label: "Importar", disabled: !puedeEditar },
          { id: "ignoradas", label: "Ubicaciones ignoradas", disabled: !puedeEditar },
        ]}
        activa={pestana}
        onCambiar={(p) => cambiarPestana(p)}
        idBase="tiendas"
        etiqueta="Secciones de tiendas y aperturas"
      />

      <TabPanel idBase="tiendas" activa={pestana} className="space-y-6">
        <p className="text-sm text-tinta-suave">
          {plural(resumen.tiendas, "tienda", "tiendas")} · {formatearNumero(resumen.cds)} CD · {formatearNumero(resumen.porEstado.Activa)} activas ·{" "}
          {formatearNumero(resumen.porEstado.Planificada)} planificadas · {formatearNumero(resumen.porEstado.Cerrada)} cerradas ·{" "}
          {formatearNumero(resumen.sinFecha.length)} sin fecha de apertura
          {ubicaciones && !ubicaciones.error && !ubicaciones.cargando && <> · {plural(ubicaciones.datos.length, "ubicación ignorada", "ubicaciones ignoradas")}</>}
          {tiendas.cargando && <span className="ml-2 italic">Actualizando…</span>}
        </p>

        {tiendas.error && <Alert onCerrar={() => tiendas.setError(null)}>No se pudieron cargar las tiendas: {tiendas.error}</Alert>}

        {pestana === "tiendas" && (
          <TiendasTab
            tiendas={tiendas.datos}
            cargando={tiendas.cargando}
            puedeEditar={puedeEditar}
            mostrarInactivos={mostrarInactivos}
            hoy={hoy}
            filtroEstado={filtroEstado}
            onFiltroEstado={cambiarFiltroEstado}
            onCambio={tiendas.recargar}
          />
        )}

        {pestana === "calendario" && (
          <CalendarioTab mostrarInactivos={mostrarInactivos} hoyInicial={hoy} sinFechaApertura={resumen.sinFecha} onIrAPlanificadas={irAPlanificadas} />
        )}

        {pestana === "ignoradas" && ubicaciones && (
          <>
            {ubicaciones.error && <Alert onCerrar={() => ubicaciones.setError(null)}>No se pudieron cargar las ubicaciones ignoradas: {ubicaciones.error}</Alert>}
            <UbicacionesTab
              ubicaciones={ubicaciones.datos}
              cargando={ubicaciones.cargando}
              onCambio={ubicaciones.recargar}
              onIrATiendas={() => cambiarPestana("tiendas")}
            />
          </>
        )}

        {pestana === "importar" && (
          <ImportarTiendas
            onAplicado={() => {
              cambiarPestana("tiendas");
              void tiendas.recargar();
            }}
          />
        )}
      </TabPanel>
    </div>
  );
}
