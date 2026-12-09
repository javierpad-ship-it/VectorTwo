"use client";

import { Ayuda } from "@/components/ui/ayuda";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { porcentaje, unidades, unidadesConSigno } from "@/components/direccion/formato";
import type { Diagnostico, NodoSeguimientoApi, RevisionBreveApi, SeguimientoApi, Semaforo } from "@/lib/seguimiento/tipos-api";
import { insignia, puedeRevisar, rotuloSemaforo, textoRevision, type FilaNodo, type OrdenNodos } from "./vista";

const NUM = "whitespace-nowrap text-right font-mono tabular-nums";
/** Rótulo-botón de la Ayuda de «Plan vivo»: como el botón de ordenar de los demás encabezados (`!` gana a `text-left` y `underline` del kit). */
export const CLASE_ROTULO_PLAN_VIVO = "text-right! no-underline! uppercase tracking-wide hover:text-tinta";

/** El semáforo con icono y palabra (nunca solo color). */
export function SemaforoBadge({ semaforo }: { semaforo: Semaforo }) {
  const r = rotuloSemaforo(semaforo);
  return (
    <span className="inline-flex whitespace-nowrap">
      <Badge tono={r.tono}>
        <span aria-hidden className="font-bold">
          {r.icono}
        </span>
        {r.palabra}
      </Badge>
    </span>
  );
}

/** La insignia del diagnóstico con su texto (§4.1). */
export function InsigniaDiagnostico({ diagnostico, semaforo, bajoMinimoU = false, minDesvioUGml }: { diagnostico: Diagnostico; semaforo: Semaforo; bajoMinimoU?: boolean; minDesvioUGml: number }) {
  const i = insignia({ diagnostico, semaforo, bajo_minimo_u: bajoMinimoU }, minDesvioUGml);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="whitespace-nowrap">
        <Badge tono={i.tono}>{i.texto}</Badge>
      </span>
      {i.detalle && <span className="max-w-48 text-[11px] leading-tight text-tinta-suave">{i.detalle}</span>}
    </span>
  );
}

/** La columna «Revisión»: quién y cuándo, «cubierta por…» o «Sin revisar». */
export function CeldaRevision({ alerta, revision }: { alerta: boolean; revision: RevisionBreveApi | null }) {
  const t = textoRevision({ alerta, revision });
  if (!t) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="whitespace-nowrap">
        <Badge tono={t.tono}>{t.texto}</Badge>
      </span>
      {t.detalle && <span className="whitespace-nowrap text-[11px] leading-tight text-tinta-suave">{t.detalle}</span>}
    </span>
  );
}

/** Plan anual con «anual vigente {v}» marcado debajo si los meses no lo suman (I3). */
export function CeldaPlanAnual({ planAnual, anualVigente, descuadre }: { planAnual: number; anualVigente: number; descuadre: number }) {
  return (
    <span className="inline-flex flex-col items-end">
      <span>{unidades(planAnual)}</span>
      {descuadre > 0 && (
        <span className="text-[11px] text-tinta-suave" title="Los meses de este plan no suman su anual vigente">
          anual vigente {unidades(anualVigente)} *
        </span>
      )}
    </span>
  );
}

/**
 * 07k E2a (§12.5.7, decisión 434): ¿va la columna «Plan vivo»? No cuando la referencia ES la viva (no hay diferencia que mostrar) ni cuando el
 * servidor no la calculó para ningún nodo (viva de otro año que la referencia, o sin viva: `plan_vivo = null`).
 */
export function conPlanVivo(s: Pick<SeguimientoApi, "referencia" | "nodos">): boolean {
  if (s.referencia.es_viva === true) return false;
  return s.nodos.some((n) => n.plan_vivo !== null && n.plan_vivo !== undefined);
}

/** «+120 desde la referencia» (o «sin cambio desde la referencia»). */
export function textoDeltaVivo(delta: number): string {
  return Math.round(delta) === 0 ? "sin cambio desde la referencia" : `${unidadesConSigno(delta)} desde la referencia`;
}

/** La celda «Plan vivo»: la cifra y debajo el Δ frente al plan anual de la referencia; «—» si el nodo no la tiene. */
export function CeldaPlanVivo({ planVivo, deltaVivo }: { planVivo: number | null; deltaVivo: number | null }) {
  if (planVivo === null) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="inline-flex flex-col items-end">
      <span>{unidades(planVivo)}</span>
      {deltaVivo !== null && <span className="text-[11px] text-tinta-suave">{textoDeltaVivo(deltaVivo)}</span>}
    </span>
  );
}

const SANGRIA = ["pl-0", "pl-4", "pl-8", "pl-12"] as const;

/**
 * La tabla principal (§4.1): semáforo, nodo, diagnóstico, plan, real, Δ u partido en «por el plan» y «por la venta», Δ % frente al plan, (en «Red») el
 * Δ % de las mismas y de cada tienda con filas propias, ritmo y Δ % frente al ritmo, vs año anterior comparable, plan anual, cierre estimado, revisión
 * y «Revisar». 07k E2a: «Plan vivo» a la derecha de «Plan anual» cuando la referencia no es la viva (`conPlanVivo`). Todas las columnas se ordenan
 * salvo «Plan vivo» (su rótulo es una `Ayuda`). En «Grupos» los GM se despliegan para ver sus líneas; el nombre de una línea abre su detalle.
 */
export function TablaNodos({
  filas,
  seguimiento,
  columnasSegmento,
  conRevision,
  orden,
  onOrdenar,
  onAlternar,
  onDetalle,
  onRevisar,
  gmlAbierto,
  cargando,
  vacio,
}: {
  filas: FilaNodo[];
  seguimiento: SeguimientoApi;
  columnasSegmento: { clave: string; nombre: string }[];
  conRevision: boolean;
  orden: OrdenNodos;
  onOrdenar: (clave: string) => void;
  onAlternar: (claveGm: string) => void;
  onDetalle: (gmlId: string) => void;
  onRevisar: (n: NodoSeguimientoApi) => void;
  gmlAbierto: string | null;
  cargando: boolean;
  vacio: string;
}) {
  const minU = seguimiento.parametros.min_desvio_u_gml;
  const columnas: Columna<FilaNodo>[] = [
    { clave: "semaforo", titulo: "Semáforo", ordenable: true, render: (f) => <SemaforoBadge semaforo={f.nodo.semaforo} /> },
    {
      clave: "nodo",
      titulo: "Línea o grupo",
      ordenable: true,
      className: "min-w-56",
      render: (f) => {
        const n = f.nodo;
        const sangria = SANGRIA[Math.min(f.nivel, 3)];
        const texto = n.ambito === "total" || n.ambito === "genero" ? "font-semibold" : n.ambito === "genero_mundo" ? "font-medium" : "";
        return (
          <span className={`flex items-center gap-1 ${sangria} ${f.contexto ? "text-tinta-suave" : "text-tinta"}`}>
            {f.tieneHijos ? (
              <button
                type="button"
                onClick={() => onAlternar(n.clave)}
                aria-expanded={f.abierto}
                aria-label={`${f.abierto ? "Plegar" : "Desplegar"} las líneas de ${n.nombre}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-tinta-suave hover:bg-neutro-suave hover:text-tinta"
              >
                <span aria-hidden>{f.abierto ? "▾" : "▸"}</span>
              </button>
            ) : (
              f.nivel > 0 && <span className="inline-block w-7 shrink-0" aria-hidden />
            )}
            {n.ambito === "gml" && n.gml_id ? (
              <button
                type="button"
                onClick={() => onDetalle(n.gml_id as string)}
                aria-current={gmlAbierto === n.gml_id ? "true" : undefined}
                className={`text-left text-marca-oscura underline-offset-2 hover:underline ${gmlAbierto === n.gml_id ? "font-semibold underline" : ""}`}
                title="Ver el detalle de esta línea"
              >
                {n.nombre}
              </button>
            ) : (
              <span className={texto}>{n.nombre}</span>
            )}
          </span>
        );
      },
    },
    {
      clave: "diagnostico",
      titulo: "Diagnóstico",
      ordenable: true,
      render: (f) => <InsigniaDiagnostico diagnostico={f.nodo.diagnostico} semaforo={f.nodo.semaforo} bajoMinimoU={f.nodo.bajo_minimo_u} minDesvioUGml={minU} />,
    },
    { clave: "plan_ventana", titulo: "Plan ventana", ordenable: true, className: NUM, render: (f) => unidades(f.nodo.plan_ventana) },
    { clave: "real_ventana", titulo: "Real", ordenable: true, className: NUM, render: (f) => unidades(f.nodo.real_ventana) },
    { clave: "desvio_u", titulo: "Δ u", ordenable: true, className: `${NUM} font-semibold`, render: (f) => unidadesConSigno(f.nodo.desvio_u) },
    { clave: "desvio_por_plan_u", titulo: "Por el plan", ordenable: true, className: NUM, render: (f) => unidadesConSigno(f.nodo.desvio_por_plan_u) },
    { clave: "desvio_por_venta_u", titulo: "Por la venta", ordenable: true, className: NUM, render: (f) => unidadesConSigno(f.nodo.desvio_por_venta_u) },
    { clave: "desvio_plan_pct", titulo: "Δ % vs plan", ordenable: true, className: NUM, render: (f) => porcentaje(f.nodo.desvio_plan_pct) },
    ...columnasSegmento.map(
      (c): Columna<FilaNodo> => ({
        clave: `seg:${c.clave}`,
        titulo: `Δ % ${c.nombre}`,
        ordenable: true,
        className: NUM,
        render: (f) => porcentaje(f.nodo.por_segmento.find((s) => s.segmento === c.clave)?.desvio_plan_pct ?? null),
      })
    ),
    { clave: "ritmo_ventana", titulo: "Ritmo", ordenable: true, className: NUM, render: (f) => unidades(f.nodo.ritmo_ventana) },
    { clave: "desvio_ritmo_pct", titulo: "Δ % vs ritmo", ordenable: true, className: NUM, render: (f) => porcentaje(f.nodo.desvio_ritmo_pct) },
    { clave: "vs_anterior_pct", titulo: "vs año anterior (comparable)", ordenable: true, className: NUM, render: (f) => porcentaje(f.nodo.vs_anterior_pct) },
    {
      clave: "plan_anual",
      titulo: "Plan anual",
      ordenable: true,
      className: NUM,
      render: (f) => <CeldaPlanAnual planAnual={f.nodo.plan_anual} anualVigente={f.nodo.anual_vigente} descuadre={f.nodo.descuadre_u} />,
    },
    ...(conPlanVivo(seguimiento)
      ? [
          {
            clave: "plan_vivo",
            titulo: "Plan vivo",
            // Con `Ayuda` en el rótulo (UX 5 §8.1: definiciones con clic o toque, sin `title`); por eso no se ordena: el botón de ordenar y el de la
            // ayuda no caben uno dentro del otro. El rótulo se ve como los demás encabezados (mayúsculas, a la derecha, sin subrayado: un botón no
            // hereda `uppercase` del `thead`), y sigue siendo el botón de la Ayuda con su nombre accesible (QA E2a H1).
            encabezado: (
              <Ayuda titulo="Plan vivo" disparador={<span>Plan vivo</span>} className={CLASE_ROTULO_PLAN_VIVO}>
                Lo que dice hoy la proyección viva para el año, con la misma regla de tiendas que el plan. Debajo, cuánto cambió frente al plan anual de la referencia.
              </Ayuda>
            ),
            className: NUM,
            render: (f: FilaNodo) => <CeldaPlanVivo planVivo={f.nodo.plan_vivo ?? null} deltaVivo={f.nodo.delta_vivo_u ?? null} />,
          },
        ]
      : []),
    { clave: "cierre_estimado", titulo: "Cierre estimado", ordenable: true, className: NUM, render: (f) => unidades(f.nodo.cierre_estimado) },
    { clave: "cierre_vs_plan_pct", titulo: "vs plan anual", ordenable: true, className: NUM, render: (f) => porcentaje(f.nodo.cierre_vs_plan_pct) },
    ...(conRevision
      ? [
          { clave: "revision", titulo: "Revisión", ordenable: true, render: (f: FilaNodo) => <CeldaRevision alerta={f.nodo.alerta} revision={f.nodo.revision} /> },
          {
            clave: "accion",
            titulo: "Acción",
            render: (f: FilaNodo) =>
              puedeRevisar(f.nodo, seguimiento) ? (
                <Button tamano="sm" variante={f.nodo.revision ? "secundario" : "primario"} onClick={() => onRevisar(f.nodo)} aria-label={`Revisar ${f.nodo.nombre}`}>
                  Revisar
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <DataTable
      etiqueta="Seguimiento por línea y grupo"
      columnas={columnas}
      filas={filas}
      claveFila={(f) => `${f.nodo.ambito}:${f.nodo.clave}`}
      cargando={cargando && filas.length === 0}
      vacio={vacio}
      ordenActual={orden}
      onOrdenar={onOrdenar}
      claseFila={(f) => (f.nodo.ambito === "total" ? "bg-neutro-suave/60" : f.nodo.gml_id !== null && f.nodo.gml_id === gmlAbierto ? "bg-marca-suave/40" : "hover:bg-fondo/60")}
    />
  );
}
