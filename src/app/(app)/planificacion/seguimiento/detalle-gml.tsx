"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { mesAnio, porcentaje, unidades, unidadesConSigno } from "@/components/direccion/formato";
import type { DetalleGmlApi, NodoSeguimientoApi, PorAgrupacionApi, PorMesApi, PorTiendaApi, SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { HistorialRevisiones } from "./historial-revisiones";
import { CeldaPlanAnual, InsigniaDiagnostico, SemaforoBadge } from "./tabla-nodos";
import { ETIQUETA_TIPO_TIENDA, fraseDiagnostico, particion, puedeRevisar, RECORDATORIO_INALCANZABLE, textoParticipacion, textoVsAnteriorTienda } from "./vista";

const NUM = "whitespace-nowrap text-right font-mono tabular-nums";

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-tinta">{titulo}</h3>
        {descripcion && <p className="text-xs text-tinta-suave">{descripcion}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Detalle de un GML (ficha 07i, §4.1; `?gml=` en la URL): el nodo con su diagnóstico explicado y la partición del Δ u, «Ajustar en Proyección» si
 * hay proyección en trabajo, y las cifras por agrupación de marca (diagnóstico informativo), por tienda y por mes, con el historial de revisiones de la
 * línea y de su GM o género que la cubren. Solo lectura.
 */
export function DetalleGml({
  detalle,
  cargando,
  error,
  seguimiento,
  onCerrar,
  onReintentar,
  onRevisar,
}: {
  detalle: DetalleGmlApi | null;
  cargando: boolean;
  error: string | null;
  seguimiento: SeguimientoApi;
  onCerrar: () => void;
  onReintentar: () => void;
  onRevisar: (n: NodoSeguimientoApi) => void;
}) {
  const minU = seguimiento.parametros.min_desvio_u_gml;
  const n = detalle?.nodo ?? null;
  return (
    <Card
      titulo={n ? `Detalle: ${n.nombre}` : "Detalle de la línea"}
      descripcion={seguimiento.segmento === "red" ? "Red" : (seguimiento.segmentos.find((s) => s.clave === seguimiento.segmento)?.nombre ?? undefined)}
      acciones={
        <Button variante="fantasma" tamano="sm" onClick={onCerrar}>
          Cerrar detalle
        </Button>
      }
    >
      {error ? (
        <Alert tono="alerta">
          <span className="block">No se pudo leer el detalle: {error}</span>
          <span className="mt-2 block">
            <Button variante="secundario" className="h-11! px-5!" onClick={onReintentar}>
              Reintentar
            </Button>
          </span>
        </Alert>
      ) : !detalle || !n ? (
        <p className="text-sm text-tinta-suave" aria-live="polite">
          {cargando ? "Cargando el detalle…" : "Sin datos."}
        </p>
      ) : (
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SemaforoBadge semaforo={n.semaforo} />
              <InsigniaDiagnostico diagnostico={n.diagnostico} semaforo={n.semaforo} bajoMinimoU={n.bajo_minimo_u} minDesvioUGml={minU} />
              <span className="font-mono text-sm tabular-nums text-tinta">
                {unidadesConSigno(n.desvio_u)} u · {porcentaje(n.desvio_plan_pct)}
              </span>
            </div>
            <p className="text-sm text-tinta">{fraseDiagnostico(n.diagnostico, seguimiento.parametros.volumen_min_gml)}</p>
            <p className="text-sm text-tinta">
              <span className="font-medium">Partición del Δ u:</span> {particion(n).texto}
            </p>
            {n.diagnostico === "plan_inalcanzable" && <Alert tono="info">{RECORDATORIO_INALCANZABLE}</Alert>}
            {n.sin_fila_en_plan_u !== 0 && (
              <Alert tono="aviso">{`${unidades(n.sin_fila_en_plan_u)} u vendidas de esta línea no tienen fila en el plan: cuentan en el real con plan 0 (todo su efecto cae «por el plan»).`}</Alert>
            )}
            <div className="flex flex-wrap gap-2">
              {puedeRevisar(n, seguimiento) && (
                <Button className="h-11! px-5!" onClick={() => onRevisar(n)}>
                  Revisar
                </Button>
              )}
              {detalle.enlace_ajustar && (
                <Link href={detalle.enlace_ajustar} className="inline-flex h-11 items-center rounded-md border border-borde bg-superficie px-4 text-sm font-medium text-tinta hover:bg-neutro-suave">
                  Ajustar en Proyección
                </Link>
              )}
            </div>
            {!detalle.enlace_ajustar && detalle.enlace_ajustar_motivo && <p className="text-sm text-tinta-suave">{detalle.enlace_ajustar_motivo}</p>}
          </div>

          <Seccion titulo="Por agrupación de marca" descripcion="Diagnóstico informativo: en este nivel no hay alertas.">
            <DataTable<PorAgrupacionApi>
              etiqueta="Por agrupación de marca"
              filas={detalle.por_agrupacion}
              claveFila={(a) => `${a.agrupacion_marca_id}:${a.equivalencia_id ?? ""}`}
              vacio="Sin agrupaciones en este segmento."
              columnas={[
                { clave: "semaforo", titulo: "Semáforo", render: (a) => <SemaforoBadge semaforo={a.semaforo} /> },
                { clave: "nombre", titulo: "Agrupación", render: (a) => <span>{a.nombre}{a.equivalencia_id ? <span className="block text-[11px] text-tinta-suave">por equivalencia</span> : null}</span> },
                { clave: "diagnostico", titulo: "Diagnóstico", render: (a) => <InsigniaDiagnostico diagnostico={a.diagnostico} semaforo={a.semaforo} minDesvioUGml={minU} /> },
                { clave: "plan", titulo: "Plan ventana", className: NUM, render: (a) => unidades(a.plan_ventana) },
                { clave: "real", titulo: "Real", className: NUM, render: (a) => unidades(a.real_ventana) },
                { clave: "du", titulo: "Δ u", className: `${NUM} font-semibold`, render: (a) => unidadesConSigno(a.desvio_u) },
                { clave: "pp", titulo: "Por el plan", className: NUM, render: (a) => unidadesConSigno(a.desvio_por_plan_u) },
                { clave: "pv", titulo: "Por la venta", className: NUM, render: (a) => unidadesConSigno(a.desvio_por_venta_u) },
                { clave: "dp", titulo: "Δ % vs plan", className: NUM, render: (a) => porcentaje(a.desvio_plan_pct) },
                { clave: "ritmo", titulo: "Ritmo", className: NUM, render: (a) => unidades(a.ritmo_ventana) },
                { clave: "dr", titulo: "Δ % vs ritmo", className: NUM, render: (a) => porcentaje(a.desvio_ritmo_pct) },
                { clave: "ant", titulo: "vs año anterior", className: NUM, render: (a) => porcentaje(a.vs_anterior_pct) },
                { clave: "anual", titulo: "Plan anual", className: NUM, render: (a) => <CeldaPlanAnual planAnual={a.plan_anual} anualVigente={a.anual_vigente} descuadre={a.descuadre_u} /> },
                { clave: "cierre", titulo: "Cierre estimado", className: NUM, render: (a) => unidades(a.cierre_estimado) },
                { clave: "cvp", titulo: "vs plan anual", className: NUM, render: (a) => porcentaje(a.cierre_vs_plan_pct) },
              ]}
            />
          </Seccion>

          <Seccion titulo="Por tienda" descripcion="Una tienda de las mismas no tiene plan propio: el plan de las mismas es de la red. Plan y ritmo, solo en las tiendas con filas propias.">
            <DataTable<PorTiendaApi>
              etiqueta="Por tienda"
              filas={detalle.por_tienda}
              claveFila={(t) => t.tienda_id}
              vacio="Sin venta por tienda en estos meses."
              columnas={[
                { clave: "tienda", titulo: "Tienda", render: (t) => <span className="whitespace-nowrap">{t.codigo} · {t.nombre}</span> },
                { clave: "tipo", titulo: "Tipo", render: (t) => ETIQUETA_TIPO_TIENDA[t.tipo] },
                { clave: "real", titulo: "Real", className: NUM, render: (t) => unidades(t.real_ventana) },
                { clave: "ant", titulo: "Año anterior", className: NUM, render: (t) => (t.comparable ? unidades(t.real_anterior) : "—") },
                { clave: "vs", titulo: "vs año anterior", className: NUM, render: (t) => <span className={t.comparable ? undefined : "text-tinta-suave"}>{textoVsAnteriorTienda(t)}</span> },
                { clave: "part", titulo: "Participación", className: NUM, render: (t) => textoParticipacion(t.participacion_pct) },
                { clave: "part_ant", titulo: "Hace un año", className: NUM, render: (t) => textoParticipacion(t.participacion_anterior_pct) },
                { clave: "plan", titulo: "Plan", className: NUM, render: (t) => (t.plan_ventana === null ? "—" : unidades(t.plan_ventana)) },
                { clave: "ritmo", titulo: "Ritmo", className: NUM, render: (t) => (t.ritmo_ventana === null ? "—" : unidades(t.ritmo_ventana)) },
              ]}
            />
          </Seccion>

          <Seccion titulo="Por mes">
            <DataTable<PorMesApi>
              etiqueta="Por mes"
              filas={detalle.por_mes}
              claveFila={(m) => m.mes}
              vacio="Sin meses en la ventana."
              columnas={[
                { clave: "mes", titulo: "Mes", render: (m) => mesAnio(m.mes) },
                { clave: "plan", titulo: "Plan", className: NUM, render: (m) => unidades(m.plan) },
                { clave: "real", titulo: "Real", className: NUM, render: (m) => unidades(m.real) },
                { clave: "comp", titulo: "Real comparable", className: NUM, render: (m) => unidades(m.real_comparable) },
                { clave: "ant", titulo: "Año anterior", className: NUM, render: (m) => unidades(m.real_anterior) },
              ]}
            />
          </Seccion>

          <Seccion titulo="Revisiones de esta línea" descripcion="Incluye las de su género × mundo o su género que la cubren con el mismo diagnóstico.">
            <HistorialRevisiones revisiones={detalle.revisiones} nodo={n} vacio="Esta línea no tiene revisiones." />
          </Seccion>
        </div>
      )}
    </Card>
  );
}
