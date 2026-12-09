"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, clasesBoton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import type { LaminaResumenApi, OpcionesMesaApi } from "@/lib/mesa/tipos-api";
import { DialogoCatalogo, DialogoDeshacerCatalogo } from "./dialogos-catalogo";
import { chipEstado, ENTREGA_POSTERIOR, tonoAviso, u } from "./vista";
import { bloqueoCatalogo, esIncompleta, TEXTO_INCOMPLETA } from "./vista-composicion";

/**
 * Pestaña «Láminas» (§4.2, §5.4): el catálogo del grupo con su estado y sus avisos, y la cobertura (GML con venta que no están en ninguna lámina, que
 * no suman en los KPI ni se escriben). La composición se edita en una entrega posterior (0.22.3).
 *
 * E1c (§4.1): el admin (`puede_cambiar_parametros`) ve «Crear láminas desde Vector2» y «Deshacer catálogo»; sin corrida vigente o en un año de
 * solo lectura salen deshabilitados con «Recalcula Claudio primero». El planner no los ve (y la API le responde 403).
 *
 * UX 3 (§5.2, decisión 416): «Migración del prototipo (una vez)» salió del menú y se abre desde aquí, junto a «Crear láminas desde Vector2», solo
 * para el admin (`verMigracion`, que la página calcula con `esAdmin`). Es un enlace, nunca deshabilitado: la pantalla tiene sus propios requisitos.
 */
export function PestanaLaminas({
  laminas,
  sinLamina,
  opciones,
  onAbrir,
  onCatalogoCambiado,
  verMigracion = false,
}: {
  laminas: readonly LaminaResumenApi[];
  sinLamina: OpcionesMesaApi["gml_sin_lamina"];
  opciones: Pick<OpcionesMesaApi, "anio" | "k_prima" | "corrida_vigente" | "solo_lectura" | "mes_nuevo" | "puede_cambiar_parametros">;
  onAbrir: (id: string) => void;
  /** Tras crear o deshacer: recargar la mesa y las opciones. */
  onCatalogoCambiado: () => Promise<void> | void;
  /** Solo el admin: enlace a la migración del prototipo (`/administracion/mesa-importar`). */
  verMigracion?: boolean;
}) {
  const [dialogo, setDialogo] = useState<"crear" | "deshacer" | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const bloqueo = bloqueoCatalogo(opciones);
  const hecho = (texto: string) => {
    setDialogo(null);
    setResultado(texto);
    void onCatalogoCambiado();
  };
  return (
    <div className="space-y-4">
      {(opciones.puede_cambiar_parametros || verMigracion) && (
        <Card titulo="Catálogo desde Vector2" descripcion="Crea una lámina propia para cada GML que vendió el umbral (o creció hasta él) y manda el resto a «Otras líneas menores» de su género. Solo admin." nivel={3}>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {opciones.puede_cambiar_parametros && (
                <>
                  <Button className="h-11! px-5!" disabled={bloqueo !== null} onClick={() => setDialogo("crear")}>
                    Crear láminas desde Vector2
                  </Button>
                  <Button variante="secundario" className="h-11! px-5!" disabled={bloqueo !== null} onClick={() => setDialogo("deshacer")}>
                    Deshacer catálogo
                  </Button>
                </>
              )}
              {verMigracion && (
                <Link
                  href="/administracion/mesa-importar"
                  aria-describedby="ayuda-migracion-prototipo"
                  className={clasesBoton({ variante: "secundario", className: "h-11! px-5!" })}
                >
                  Migración del prototipo (una vez)
                </Link>
              )}
              {bloqueo && opciones.puede_cambiar_parametros && <span className="text-sm text-tinta-suave">{bloqueo}</span>}
            </div>
            {verMigracion && (
              <p id="ayuda-migracion-prototipo" className="text-xs text-tinta-suave">
                Importa las decisiones del prototipo a la mesa. Se usa una sola vez.
              </p>
            )}
            {resultado && (
              <Alert tono="exito" onCerrar={() => setResultado(null)}>
                {resultado}
              </Alert>
            )}
          </div>
        </Card>
      )}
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
            {
              clave: "estado",
              titulo: "Estado",
              render: (l) => (esIncompleta(l) ? <Badge tono="aviso">{TEXTO_INCOMPLETA}</Badge> : <Badge tono={chipEstado(l.estado).tono}>{chipEstado(l.estado).texto}</Badge>),
            },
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
      {dialogo === "crear" && <DialogoCatalogo anio={opciones.anio} kPrima={opciones.k_prima} onCerrar={() => setDialogo(null)} onHecho={hecho} />}
      {dialogo === "deshacer" && <DialogoDeshacerCatalogo anio={opciones.anio} onCerrar={() => setDialogo(null)} onHecho={hecho} />}
    </div>
  );
}
