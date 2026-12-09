"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePestanaUrl } from "@/lib/url/use-parametros-url";
import { formatearNumero } from "@/lib/formato";
import { Alert } from "@/components/ui/alert";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { CargarTab } from "./cargar-tab";
import { CargasTab } from "./cargas-tab";
import { nombrePeriodo } from "./comunes";
import { ProveedorMapeos } from "./contexto-mapeos";
import { MapeosTab } from "./mapeos-tab";
import { useCargas } from "./use-cargas";
import { useMapeos } from "./use-mapeos";

type Pestana = "cargar" | "cargas" | "mapeos";

const PESTANAS_VENTA_STOCK: readonly Pestana[] = ["cargar", "cargas", "mapeos"];

/**
 * Pantalla /planificacion/venta-stock (M5 y M5b). Un solo panel con tres pestañas:
 * Cargar (archivo de QlikView → reporte previo → publicación mes a mes),
 * Cargas por mes (cobertura, retiro, verificación, limpieza) y Mapeos
 * (combinaciones históricas que se reasignan a un GML o GMLE vigente). Admin y
 * planner tienen las mismas acciones; el comprador no entra (menú y página).
 */
export function VentaStockPanel() {
  // UX 6 (§3.5.2): la pestaña va en la URL; Cargar sigue montada con `hidden`, así que cambiar de pestaña no pierde el archivo leído.
  const { pestana, cambiarPestana } = usePestanaUrl<Pestana>({ visibles: PESTANAS_VENTA_STOCK, porDefecto: "cargar" });
  const cargas = useCargas();
  const mapeos = useMapeos();
  const recargarMapeos = mapeos.recargar;

  const elegirPestana = useCallback((p: Pestana) => cambiarPestana(p), [cambiarPestana]);
  /**
   * Al entrar a Mapeos se vuelve a leer la lista (pudo cambiar desde el reporte previo): con un clic en la pestaña, con «Ir a mapeos» y,
   * desde QA de UX 6 (H5), también al llegar por la URL con Atrás o Adelante. Al abrir la pantalla ya en esa pestaña, basta la lectura
   * del montaje. Mismo patrón que «Ignoradas» de Tiendas.
   */
  const pestanaAnterior = useRef(pestana);
  useEffect(() => {
    const entra = pestana === "mapeos" && pestanaAnterior.current !== "mapeos";
    pestanaAnterior.current = pestana;
    if (entra) void recargarMapeos();
  }, [pestana, recargarMapeos]);
  const irAMapeos = useCallback(() => elegirPestana("mapeos"), [elegirPestana]);
  const meta = cargas.datos?.meta;

  const cargados = meta?.meses_cargados ?? 0;
  const ultimoMes = meta?.ultimo_cargado ?? null;
  const filas = meta?.filas_total ?? 0;

  return (
    <ProveedorMapeos irAMapeos={irAMapeos}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Carga de venta, costo y stock</h1>
          <p className="mt-1 text-sm text-tinta-suave">
            Histórico mensual exportado de QlikView. Cada carga es un mes completo que reemplaza a ese mes; un corte a medias nunca deja un mes
            parcial a la vista.
          </p>
        </div>

        <Tabs<Pestana>
          items={[
            { id: "cargar", label: "Cargar" },
            { id: "cargas", label: "Cargas por mes" },
            { id: "mapeos", label: "Mapeos" },
          ]}
          activa={pestana}
          onCambiar={elegirPestana}
          idBase="venta-stock"
          etiqueta="Secciones de la carga de venta y stock"
        />

        <TabPanel idBase="venta-stock" activa={pestana} className="space-y-6">
          {pestana !== "mapeos" && (
            <p className="text-sm text-tinta-suave">
              {meta ? (
                <>
                  {formatearNumero(cargados)} de {formatearNumero(meta.meses_esperados)} meses cargados
                  {ultimoMes ? <> · último mes cargado: {nombrePeriodo(ultimoMes)}</> : null} · {formatearNumero(filas)} filas
                </>
              ) : cargas.cargando ? (
                "Cargando el estado de las cargas…"
              ) : (
                "Sin información de cargas."
              )}
              {cargas.cargando && meta && <span className="ml-2 italic">Actualizando…</span>}
            </p>
          )}

          {pestana === "cargar" && cargas.error && <Alert onCerrar={() => cargas.setError(null)}>No se pudo leer el estado de las cargas: {cargas.error}</Alert>}

          {/* La pestaña Cargar se mantiene montada: cambiar de pestaña no debe perder un archivo leído ni una carga en marcha. */}
          <div hidden={pestana !== "cargar"}>
            <CargarTab onPublicado={() => void cargas.recargar()} />
          </div>
          {pestana === "cargas" && <CargasTab cargas={cargas} onCambio={() => void cargas.recargar()} />}
          {pestana === "mapeos" && <MapeosTab mapeos={mapeos} />}
        </TabPanel>
      </div>
    </ProveedorMapeos>
  );
}
