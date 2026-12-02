"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import type { LaminaResumenApi, OpcionesMesaApi } from "@/lib/mesa/tipos-api";
import { chipEstado, ENTREGA_POSTERIOR, tonoAviso, u } from "./vista";

/**
 * Pestaña «Láminas» (§4.2, §5.4): el catálogo del grupo con su estado y sus avisos, y la cobertura (GML con venta que no están en ninguna lámina, que
 * no suman en los KPI ni se escriben). La composición se edita en una entrega posterior (0.22.3).
 */
export function PestanaLaminas({ laminas, sinLamina, onAbrir }: { laminas: readonly LaminaResumenApi[]; sinLamina: OpcionesMesaApi["gml_sin_lamina"]; onAbrir: (id: string) => void }) {
  return (
    <div className="space-y-4">
      <Card titulo="Catálogo de láminas" descripcion={`Una lámina es un GML, o «Otras líneas menores» del género. La composición (dividir, marcar mal clasificados) se edita en ${ENTREGA_POSTERIOR}.`} nivel={3}>
        <DataTable
          etiqueta="Catálogo de láminas"
          columnas={[
            {
              clave: "titulo",
              titulo: "Lámina",
              className: "sticky left-0 z-10 bg-superficie min-w-40",
              render: (l) => (
                <Button variante="fantasma" className="h-auto! min-h-11 justify-start! px-1! text-left font-medium text-tinta" onClick={() => onAbrir(l.id)}>
                  {l.titulo}
                </Button>
              ),
            },
            { clave: "mundo", titulo: "Mundo", render: (l) => (l.es_otras ? "Otras líneas menores" : (l.mundo ?? "—")) },
            { clave: "gml", titulo: "GML", className: "text-right font-mono tabular-nums", render: (l) => l.gml_nombres.length },
            { clave: "estado", titulo: "Estado", render: (l) => <Badge tono={chipEstado(l.estado).tono}>{chipEstado(l.estado).texto}</Badge> },
            { clave: "version", titulo: "Versión", className: "text-right font-mono tabular-nums", render: (l) => (l.version === 0 ? "—" : `v${l.version}`) },
            {
              clave: "avisos",
              titulo: "Avisos",
              render: (l) =>
                l.avisos.length === 0 ? (
                  <span className="text-tinta-suave">—</span>
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {l.avisos.map((a, i) => (
                      <Badge key={`${a.codigo}-${i}`} tono={tonoAviso(a)}>
                        {a.texto}
                      </Badge>
                    ))}
                  </span>
                ),
            },
          ]}
          filas={[...laminas]}
          claveFila={(l) => l.id}
          vacio="No hay láminas en este grupo."
        />
      </Card>
      <Card
        titulo="GML con venta sin lámina"
        descripcion="Todo GML va a una lámina: los nuevos se agregan solos a «Otras líneas menores» de su género. Si aparece alguno aquí es un error (su «Otras» está aprobada y agregarlo la dejaría desactualizada): no suma en los KPI ni se escribe hasta agregarlo."
        nivel={3}
      >
        <DataTable
          etiqueta="GML con venta sin lámina"
          columnas={[
            { clave: "nombre", titulo: "GML", render: (g) => <span className="font-medium">{g.nombre}</span> },
            { clave: "genero", titulo: "Género", render: (g) => g.genero },
            { clave: "venta", titulo: "Venta", className: "text-right font-mono tabular-nums", render: (g) => u(g.venta) },
          ]}
          filas={[...sinLamina]}
          claveFila={(g) => g.gml_id}
          vacio="Todos los GML con venta están en alguna lámina."
        />
      </Card>
    </div>
  );
}
