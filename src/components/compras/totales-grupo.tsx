"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { plural } from "@/lib/formato";
import { unidades } from "./formato";
import { EncabezadoPosibles } from "./posibles";
import { CifraImi } from "./senal";
import {
  ETIQUETA_NIVEL_GRUPO,
  NIVELES_GRUPO,
  ORDEN_GRUPOS_INICIAL,
  ordenarGrupos,
  siguienteOrden,
  TEXTO_IMI_SIN_TOTAL,
  totalDeGrupos,
  totalesPorGrupo,
  type ClaveOrdenGrupo,
  type FilaDeLista,
  type GrupoTotales,
  type NivelGrupo,
  type OrdenGrupos,
} from "./vista-flujo";

/** Grupos que se pintan de una vez en «Por línea», que puede tener un centenar. */
const PAGINA = 12;

/**
 * Totales por género, mundo o línea (ficha 08 §4.3) de las filas que la lista trae con los filtros del servidor. No pide nada más a la
 * API: suma el resumen de cada fila. Dentro de `DataTable`, que desplaza en horizontal en el celular, con la columna Grupo fija; todas las
 * columnas se ordenan con un clic en su encabezado (informe de UX, M3). UX 5 (§3.3): desde 768 px, encabezado y pie fijos; el pie suma
 * todos los grupos del nivel (`totalDeGrupos`), también los que esperan tras «Mostrar más», y no suma el IMI.
 */
export function TotalesGrupo({
  filas,
  rango,
  meses,
  elegido = null,
  onElegir,
}: {
  filas: readonly FilaDeLista[];
  rango: { imi_min: number; imi_max: number };
  meses: number;
  /** El grupo cuyas llegadas se ven debajo (08h §4.5), para marcar su fila. */
  elegido?: string | null;
  /** Clic en un grupo: abre sus llegadas debajo de la tarjeta (en «Por línea», las del GML). */
  onElegir?: (grupo: string) => void;
}) {
  const [nivel, setNivel] = useState<NivelGrupo>("genero");
  const [limite, setLimite] = useState<{ nivel: NivelGrupo; n: number }>({ nivel: "genero", n: PAGINA });
  const [orden, setOrden] = useState<OrdenGrupos>(ORDEN_GRUPOS_INICIAL);
  const grupos = ordenarGrupos(totalesPorGrupo(filas, nivel), orden);
  const total = totalDeGrupos(grupos);
  const n = limite.nivel === nivel ? limite.n : PAGINA;
  const items: ChipItem<NivelGrupo>[] = NIVELES_GRUPO.map((id) => ({ id, label: ETIQUETA_NIVEL_GRUPO[id] }));

  const columnas: Columna<GrupoTotales>[] = [
    {
      clave: "grupo",
      titulo: "Grupo",
      ordenable: true,
      fija: true,
      pie: <span className="block min-w-40">Total · {plural(total.grupos, "grupo", "grupos")}</span>,
      render: (g) =>
        onElegir && g.grupoLlegadas ? (
          <button
            type="button"
            onClick={() => onElegir(g.grupoLlegadas as string)}
            aria-pressed={elegido === g.grupoLlegadas}
            title={`Ver las llegadas de ${g.nombre}`}
            className="block min-w-40 text-left font-medium text-marca-oscura underline-offset-2 hover:underline"
          >
            {g.nombre}
          </button>
        ) : (
          <span className="block min-w-40 font-medium">{g.nombre}</span>
        ),
    },
    { clave: "filas", titulo: "Filas", ordenable: true, className: "text-right", pie: <span className="font-mono tabular-nums">{unidades(total.filas)}</span>, render: (g) => <span className="font-mono tabular-nums">{unidades(g.filas)}</span> },
    {
      clave: "stock",
      titulo: "Stock cadena",
      unidad: "u",
      ordenable: true,
      className: "text-right",
      pie: (
        <span className="inline-flex flex-col items-end leading-tight">
          <span className="font-mono tabular-nums">{unidades(total.stock)}</span>
          <span className="text-[11px] font-normal text-tinta-suave">CD {unidades(total.stockCd)}</span>
        </span>
      ),
      render: (g) => (
        <span className="inline-flex flex-col items-end leading-tight">
          <span className="font-mono tabular-nums">{unidades(g.stock)}</span>
          <span className="text-[11px] text-tinta-suave">CD {unidades(g.stockCd)}</span>
        </span>
      ),
    },
    {
      clave: "imi",
      titulo: "IMI",
      unidad: "meses",
      ordenable: true,
      className: "text-right",
      // El IMI no se suma (§3.3): el de cada grupo usa la venta promedio de sus filas con curva, que no viaja aquí; el total está arriba.
      pie: (
        <>
          <span aria-hidden="true" className="text-tinta-suave">
            —
          </span>
          <span className="sr-only">{TEXTO_IMI_SIN_TOTAL}</span>
        </>
      ),
      render: (g) => <CifraImi valor={g.imi} min={rango.imi_min} max={rango.imi_max} />,
    },
    { clave: "saldo", titulo: "Saldo por comprar", unidad: `u · próx. ${meses} meses`, ordenable: true, className: "text-right", pie: <span className="font-mono tabular-nums">{unidades(total.saldo)}</span>, render: (g) => <span className="font-mono tabular-nums">{unidades(g.saldo)}</span> },
    { clave: "camino", titulo: "En camino", unidad: "u", ordenable: true, className: "text-right", pie: <span className="font-mono tabular-nums">{unidades(total.enCamino)}</span>, render: (g) => <span className="font-mono tabular-nums">{unidades(g.enCamino)}</span> },
    {
      clave: "posibles",
      titulo: "Posibles",
      encabezado: <EncabezadoPosibles />,
      unidad: "u",
      className: "text-right",
      pie: <span className="font-mono tabular-nums text-tinta-suave">{total.posibles > 0 ? unidades(total.posibles) : "—"}</span>,
      render: (g) => <span className="font-mono tabular-nums text-tinta-suave">{g.posibles > 0 ? unidades(g.posibles) : "—"}</span>,
    },
    { clave: "falta", titulo: "En falta", unidad: "filas", ordenable: true, className: "text-right", pie: <span className={`font-mono tabular-nums ${total.enFalta > 0 ? "text-alerta" : "text-tinta-suave"}`}>{total.enFalta}</span>, render: (g) => <span className={`font-mono tabular-nums ${g.enFalta > 0 ? "text-alerta" : "text-tinta-suave"}`}>{g.enFalta}</span> },
    { clave: "exceso", titulo: "En exceso", unidad: "filas", ordenable: true, className: "text-right", pie: <span className={`font-mono tabular-nums ${total.enExceso > 0 ? "text-marca-oscura" : "text-tinta-suave"}`}>{total.enExceso}</span>, render: (g) => <span className={`font-mono tabular-nums ${g.enExceso > 0 ? "text-marca-oscura" : "text-tinta-suave"}`}>{g.enExceso}</span> },
    {
      clave: "confirmar",
      titulo: "Por confirmar",
      unidad: "u",
      ordenable: true,
      className: "text-right",
      pie: total.porConfirmar > 0 ? <span className="font-mono tabular-nums text-alerta">{unidades(total.porConfirmar)}</span> : <span className="text-tinta-suave">—</span>,
      render: (g) => (g.porConfirmar > 0 ? <span className="font-mono tabular-nums text-alerta">{unidades(g.porConfirmar)}</span> : <span className="text-tinta-suave">—</span>),
    },
  ];

  return (
    <Card
      titulo="Totales por género, mundo y línea"
      descripcion="Suma las filas que trae la lista con los filtros de arriba (no la búsqueda por texto). El IMI deja fuera las filas sin curva y se calcula con la venta promedio de cada fila: puede diferir en décimas del total general."
    >
      <div className="space-y-3">
        <Chips etiqueta="Agrupar totales" items={items} activo={nivel} onCambiar={setNivel} />
        <DataTable
          columnas={columnas}
          filas={grupos.slice(0, n)}
          claveFila={(g) => g.clave}
          vacio="No hay filas para totalizar."
          encabezadoFijo
          etiqueta="Totales por grupo"
          ordenActual={orden}
          onOrdenar={(c) => setOrden((o) => siguienteOrden(o, c as ClaveOrdenGrupo))}
          filaActual={(g) => elegido !== null && g.grupoLlegadas === elegido}
          claseFila={(g) => (elegido !== null && g.grupoLlegadas === elegido ? "bg-marca-suave/60" : undefined)}
        />
        {onElegir && <p className="text-xs text-tinta-suave">Toca un grupo para ver sus llegadas debajo (en «Por línea», las de ese GML).</p>}
        {grupos.length > n && (
          <div className="flex justify-center">
            <Button variante="secundario" tamano="sm" onClick={() => setLimite({ nivel, n: n + PAGINA * 4 })}>
              Mostrar más ({grupos.length - n} restantes)
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
