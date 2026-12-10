"use client";

import { usePestanaUrl } from "@/lib/url/use-parametros-url";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { ConfiguracionTab } from "./configuracion-tab";
import { EvaluacionesTab } from "./evaluaciones-tab";
import { UsoTab } from "./uso-tab";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

type Pestana = "configuracion" | "evaluaciones" | "uso";

export const PESTANAS_IA: readonly { id: Pestana; etiqueta: string }[] = [
  { id: "configuracion", etiqueta: "Configuración" },
  { id: "evaluaciones", etiqueta: "Evaluaciones" },
  { id: "uso", etiqueta: "Uso" },
];

/**
 * Administración → Motor de IA (ficha 07e, §4.5; solo admin). Configuración versionada (la vigente gobierna la IA), evaluaciones (backtests
 * que deciden si una capacidad puede encenderse) y uso (costo, corridas). Todo por `/api/ia/*` con `requireAdmin`.
 */
export function IaPanel() {
  // UX 6 (§3.5.2): la pestaña va en la URL (`?pestana=`; «configuracion», la por defecto, no se escribe).
  const { pestana, cambiarPestana } = usePestanaUrl<Pestana>({ visibles: PESTANAS_IA.map((p) => p.id), porDefecto: "configuracion" });
  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Motor de IA</h1>
        <IntroPantalla pantalla="administracion.ia" resumen="La IA hace la primera propuesta de cada fila de la meta; nunca decide.">
          Solo se enciende una capacidad cuando una evaluación (backtest) del mismo proveedor, modelo y prompt le ganó al mejor de dos rivales: el método actual y una regla de tendencia.
        </IntroPantalla>
      </div>
      <Tabs<Pestana> items={PESTANAS_IA.map((p) => ({ id: p.id, label: p.etiqueta }))} activa={pestana} onCambiar={(p) => cambiarPestana(p)} idBase="ia" etiqueta="Secciones del motor de IA" />
      <TabPanel idBase="ia" activa={pestana}>
        {pestana === "configuracion" && <ConfiguracionTab />}
        {pestana === "evaluaciones" && <EvaluacionesTab />}
        {pestana === "uso" && <UsoTab />}
      </TabPanel>
    </div>
  );
}
