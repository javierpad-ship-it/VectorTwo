"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import type { Columna } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { agruparFilas, TablaAgrupada } from "@/components/ui/tabla-agrupada";
import type { ObjetivoOrigen } from "@/lib/precios-objetivo/calculo";
import { SIMBOLO_MONEDA } from "@/lib/precios-objetivo/origenes";
import {
  accionesFila,
  conSoles,
  ETIQUETA_FILTRO_ESTADO,
  FILTROS_ESTADO,
  formatearMarcaje,
  formatearMonto,
  textoGrupo,
  type AccionFila,
  type FilaVista,
  type FiltroEstado,
  type FiltrosPrecios,
} from "./vista";

/**
 * Pestaña Precios de /maestros/precios-objetivo (ficha 15 §4.2): filtros y tabla agrupada por género × mundo, una fila por línea ×
 * agrupación con los cinco orígenes. En pantallas anchas es `TablaAgrupada` (con scroll horizontal propio); en el celular cada fila es
 * una tarjeta con la línea y la agrupación, el PVP y el marcaje, y cinco renglones compactos (uno por origen, máximo – mínimo), sin
 * desborde horizontal a 390 px. Las acciones salen de `accionesFila`: el comprador solo ve [Historial].
 */

const ETIQUETA_ACCION: Record<AccionFila, string> = { definir: "Definir", reactivar: "Definir", editar: "Editar", quitar: "Quitar", historial: "Historial" };

export function BotonesAccion({ fila, puedeEditar, onAccion }: { fila: FilaVista; puedeEditar: boolean; onAccion: (a: AccionFila, f: FilaVista) => void }) {
  const acciones = accionesFila(fila.fila, puedeEditar);
  if (acciones.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {acciones.map((a) => (
        <Button
          key={a}
          tamano="sm"
          variante={a === "quitar" ? "peligro" : a === "historial" ? "fantasma" : "secundario"}
          onClick={() => onAccion(a, fila)}
          title={a === "reactivar" ? "Vuelve a definirla con sus últimos valores" : undefined}
        >
          {ETIQUETA_ACCION[a]}
        </Button>
      ))}
    </span>
  );
}

/** Insignias de la línea: «Del plan», «Fuera de vigencia» y «Quitada». */
export function InsigniasFila({ fila }: { fila: FilaVista }) {
  return (
    <>
      {fila.fila.en_plan && <Badge tono="marca">Del plan</Badge>}
      {!fila.fila.vigente && <Badge tono="aviso">Fuera de vigencia</Badge>}
      {fila.estado === "quitada" && <Badge>Quitada</Badge>}
    </>
  );
}

const SIN_DEFINIR = <span className="text-tinta-suave">Sin definir</span>;

/** `S/ 99.90 · S/ 49.90`, o «Sin definir» en gris. */
export function CeldaPvp({ fila }: { fila: FilaVista }) {
  const d = fila.fila.definicion;
  if (!d || !d.activo) return SIN_DEFINIR;
  return (
    <span className="whitespace-nowrap font-mono tabular-nums">
      {conSoles(d.pvp_maximo)} · {conSoles(d.pvp_minimo)}
    </span>
  );
}

export function CeldaMarcaje({ fila }: { fila: FilaVista }) {
  const d = fila.fila.definicion;
  if (!d || !d.activo) return <span className="text-tinta-suave">—</span>;
  return <span className="font-mono tabular-nums">{formatearMarcaje(d.marcaje)}</span>;
}

/** `33.86 – 16.92`; en Perú, debajo y en pequeño, «con IGV 39.96 – 19.96». */
export function CeldaObjetivo({ objetivo }: { objetivo: ObjetivoOrigen | undefined }) {
  if (!objetivo) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="block whitespace-nowrap font-mono tabular-nums">
      {formatearMonto(objetivo.max)} – {formatearMonto(objetivo.min)}
      {objetivo.max_con_igv !== null && objetivo.min_con_igv !== null && (
        <span className="block text-[11px] text-tinta-suave">
          con IGV {formatearMonto(objetivo.max_con_igv)} – {formatearMonto(objetivo.min_con_igv)}
        </span>
      )}
    </span>
  );
}

const ORIGENES_COLUMNA = [
  { clave: "peru", titulo: `Perú (${SIMBOLO_MONEDA.PEN})` },
  { clave: "panama", titulo: `Panamá (${SIMBOLO_MONEDA.USD})` },
  { clave: "usa", titulo: `USA (${SIMBOLO_MONEDA.USD})` },
  { clave: "europa", titulo: `Europa (${SIMBOLO_MONEDA.EUR})` },
  { clave: "asia", titulo: `Asia (${SIMBOLO_MONEDA.USD})` },
] as const;

function columnas(puedeEditar: boolean, onAccion: (a: AccionFila, f: FilaVista) => void): Columna<FilaVista>[] {
  return [
    {
      clave: "linea",
      titulo: "Línea",
      render: (f) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{f.linea}</span>
          <InsigniasFila fila={f} />
        </span>
      ),
    },
    { clave: "agrupacion", titulo: "Agrupación", render: (f) => <span className="whitespace-nowrap">{f.agrupacion}</span> },
    { clave: "pvp", titulo: "PVP máx · mín", render: (f) => <CeldaPvp fila={f} /> },
    { clave: "marcaje", titulo: "Marcaje", className: "text-right", render: (f) => <CeldaMarcaje fila={f} /> },
    ...ORIGENES_COLUMNA.map(
      (o): Columna<FilaVista> => ({
        clave: o.clave,
        titulo: o.titulo,
        className: "text-right",
        render: (f) => <CeldaObjetivo objetivo={f.objetivos?.find((x) => x.clave === o.clave)} />,
      })
    ),
    { clave: "acciones", titulo: "Acciones", render: (f) => <BotonesAccion fila={f} puedeEditar={puedeEditar} onAccion={onAccion} /> },
  ];
}

/** La tarjeta de una combinación en el celular: cinco renglones, uno por origen. */
export function TarjetaPrecio({ fila, puedeEditar, onAccion }: { fila: FilaVista; puedeEditar: boolean; onAccion: (a: AccionFila, f: FilaVista) => void }) {
  const d = fila.fila.definicion && fila.fila.definicion.activo ? fila.fila.definicion : null;
  return (
    <li className="min-w-0 rounded-lg border border-borde bg-superficie p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="break-words font-medium text-tinta">{fila.linea}</span>
        <span className="text-sm text-tinta-suave">× {fila.agrupacion}</span>
        <InsigniasFila fila={fila} />
      </div>
      <p className="mt-1 text-sm text-tinta">
        {d ? (
          <>
            <span className="font-mono tabular-nums">
              {conSoles(d.pvp_maximo)} · {conSoles(d.pvp_minimo)}
            </span>{" "}
            <span className="text-tinta-suave">· marcaje</span> <span className="font-mono tabular-nums">{formatearMarcaje(d.marcaje)}</span>
          </>
        ) : (
          SIN_DEFINIR
        )}
      </p>
      {fila.objetivos && (
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs" aria-label={`Objetivos de ${fila.combinacion}`}>
          {ORIGENES_COLUMNA.map((o) => (
            <div key={o.clave} className="contents">
              <dt className="text-tinta-suave">{o.titulo}</dt>
              <dd className="text-right text-tinta">
                <CeldaObjetivo objetivo={fila.objetivos?.find((x) => x.clave === o.clave)} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-2">
        <BotonesAccion fila={fila} puedeEditar={puedeEditar} onAccion={onAccion} />
      </div>
    </li>
  );
}

/** Tarjetas agrupadas por género × mundo, plegadas como `TablaAgrupada` (el primer grupo abierto). */
function TarjetasAgrupadas({ filas, grupo, puedeEditar, onAccion, vacio }: { filas: readonly FilaVista[]; grupo: (f: FilaVista) => string; puedeEditar: boolean; onAccion: (a: AccionFila, f: FilaVista) => void; vacio: string }) {
  const grupos = agruparFilas(filas, grupo);
  if (grupos.length === 0) return <p className="text-sm text-tinta-suave">{vacio}</p>;
  return (
    <div className="space-y-2">
      {grupos.map((g, i) => (
        <details key={g.grupo} open={i === 0} className="rounded-lg border border-borde">
          <summary className="min-h-11 cursor-pointer px-3 py-2.5 text-sm font-medium text-tinta">
            {g.grupo} <span className="font-mono tabular-nums text-tinta-suave">({g.filas.length})</span>
          </summary>
          <ul className="space-y-2 px-2 pb-2" aria-label={g.grupo}>
            {g.filas.map((f) => (
              <TarjetaPrecio key={f.clave} fila={f} puedeEditar={puedeEditar} onAccion={onAccion} />
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

export function TablaPrecios({
  filas,
  resumen,
  puedeEditar,
  ancha,
  vacio,
  onAccion,
}: {
  filas: readonly FilaVista[];
  /** «definidas X de Y» por género × mundo (`resumenGrupos`). */
  resumen: Map<string, { definidas: number; total: number }>;
  puedeEditar: boolean;
  /** Pantalla ancha: tabla; angosta (celular): tarjetas. */
  ancha: boolean;
  vacio: string;
  onAccion: (a: AccionFila, f: FilaVista) => void;
}) {
  const grupo = (f: FilaVista) => textoGrupo(f.grupo, resumen.get(f.grupo));
  if (!ancha) return <TarjetasAgrupadas filas={filas} grupo={grupo} puedeEditar={puedeEditar} onAccion={onAccion} vacio={vacio} />;
  return (
    <TablaAgrupada
      etiqueta="Precios objetivo"
      filas={filas}
      grupo={grupo}
      columnas={columnas(puedeEditar, onAccion)}
      claveFila={(f) => f.clave}
      vacio={vacio}
      claseFila={(f) => (f.fila.vigente ? undefined : "bg-aviso-suave/40")}
    />
  );
}

/** Filtros de la pestaña: género y mundo (chips), búsqueda por línea (siempre visible), agrupación (chips múltiples) y estado. */
export function FiltrosTabla({
  filtros,
  estado,
  conteos,
  generos,
  mundos,
  agrupaciones,
  onCambiar,
}: {
  filtros: FiltrosPrecios;
  /** El estado efectivo (el elegido o el de defecto según el rol). */
  estado: FiltroEstado;
  conteos: Record<FiltroEstado, number>;
  generos: { id: string; nombre: string }[];
  mundos: { id: string; nombre: string }[];
  agrupaciones: { id: string; nombre: string }[];
  onCambiar: (c: Partial<FiltrosPrecios>) => void;
}) {
  const TODOS = "todos";
  return (
    <div className="space-y-3">
      <Field label="Buscar línea" className="max-w-sm">
        <Input type="search" value={filtros.linea} onChange={(e) => onCambiar({ linea: e.target.value })} placeholder="Contiene…" />
      </Field>
      <Chips
        etiqueta="Filtrar por estado"
        activo={estado}
        onCambiar={(e) => onCambiar({ estado: e })}
        items={FILTROS_ESTADO.map((e) => ({ id: e, label: ETIQUETA_FILTRO_ESTADO[e], conteo: conteos[e] }))}
      />
      {generos.length > 1 && (
        <Chips
          etiqueta="Filtrar por género"
          activo={filtros.genero ?? TODOS}
          onCambiar={(g) => onCambiar({ genero: g === TODOS ? null : g, mundo: null })}
          items={[{ id: TODOS, label: "Todos los géneros" }, ...generos.map((g) => ({ id: g.id, label: g.nombre }))]}
        />
      )}
      {mundos.length > 1 && (
        <Chips
          etiqueta="Filtrar por mundo"
          activo={filtros.mundo ?? TODOS}
          onCambiar={(m) => onCambiar({ mundo: m === TODOS ? null : m })}
          items={[{ id: TODOS, label: "Todos los mundos" }, ...mundos.map((m) => ({ id: m.id, label: m.nombre }))]}
        />
      )}
      <ChipsMultiples
        etiqueta="Filtrar por agrupación de marca"
        valor={filtros.agrupaciones}
        onCambiar={(ids) => onCambiar({ agrupaciones: ids })}
        items={agrupaciones.map((a) => ({ id: a.id, label: a.nombre }))}
      />
    </div>
  );
}
