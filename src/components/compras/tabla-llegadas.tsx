"use client";

import { useState, type ReactNode } from "react";
import { Ayuda } from "@/components/ui/ayuda";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChipFiltro } from "@/components/ui/chip-filtro";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { ETIQUETA_TIPO_LINEA } from "@/lib/compras/tipos-api";
import { AYUDA_RECIBIDA, ETIQUETA_ESTADO_LLEGADA, SELLO_POSIBLE, type CuadreLlegadasApi, type LlegadaApi, type TotalesLlegadasApi } from "@/lib/flujo/tipos-api";
import { unidades } from "./formato";
import { hrefEmbarque } from "./vista-agrupadores-compras";
import {
  agruparPorEstado,
  chipFueraHorizonte,
  chipsEstado,
  columnasOpcionales,
  esPosible,
  filtrarLlegadas,
  hrefCompraLlegada,
  ordenarLlegadasVista,
  ORDEN_LLEGADAS_INICIAL,
  PAGINA_LLEGADAS,
  siguienteOrdenLlegadas,
  textoCuadre,
  textoFechaLlegada,
  textoSinFila,
  TONO_ESTADO_LLEGADA,
  type ChipEstadoLlegadas,
  type ClaveOrdenLlegadas,
  type FiltroLlegadas,
  type IncluirVista,
  type OrdenLlegadas,
} from "./vista-llegadas";

export type DatosLlegadas = { llegadas: LlegadaApi[]; totales: TotalesLlegadasApi; cuadre: CuadreLlegadasApi };

/** Sello «posible»: compras antes de la OC (08j: el `title` vale en los dos modos de «Incluir compras sin OC»). */
export function SelloPosible() {
  return (
    <span className="rounded border border-dashed border-borde px-1 text-[10px] font-medium uppercase tracking-wide text-tinta-suave" title="Compra antes de la OC">
      {SELLO_POSIBLE}
    </span>
  );
}

function EstadoLlegada({ l }: { l: LlegadaApi }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1" title={l.estado === "recibida" ? AYUDA_RECIBIDA : undefined}>
      <Badge tono={TONO_ESTADO_LLEGADA[l.estado]}>{ETIQUETA_ESTADO_LLEGADA[l.estado]}</Badge>
      {esPosible(l.estado) && <SelloPosible />}
    </span>
  );
}

function FechaLlegada({ l }: { l: LlegadaApi }) {
  return (
    <span className="inline-flex flex-col leading-tight">
      <span className="whitespace-nowrap">
        {textoFechaLlegada(l)}
        {l.vencida && (
          <span className="ml-1 text-[11px] font-medium text-alerta" title={l.firme ? "Su mes ya pasó y sigue pendiente: ciérrala o reprográmala en Viajes y embarques" : "Su llegada esperada ya pasó"}>
            vencida
          </span>
        )}
      </span>
      {l.fuera_horizonte && <span className="text-[11px] text-tinta-suave">fuera del horizonte</span>}
      {l.embarque === null && l.fecha_llegada === l.llegada_esperada && l.estado !== "recibida" && <span className="text-[11px] text-tinta-suave">esperada</span>}
    </span>
  );
}

const claseEnlace = "font-medium text-marca-oscura underline-offset-2 hover:underline";

/** Qué es lo que llega «fuera del horizonte»: el `title` del chip y el recuadro del «?» hermano (UX 7, regla C). */
export const AYUDA_FUERA_HORIZONTE = "Ingresan después del final del horizonte: no entran en el cuadre";

function Compra({ l }: { l: LlegadaApi }) {
  return (
    <span className="inline-flex flex-col leading-tight">
      <EnlaceFila href={hrefCompraLlegada(l.compra_id)} className={`whitespace-nowrap ${claseEnlace}`}>
        {l.numero}
      </EnlaceFila>
      {l.numero_oc && <span className="text-[11px] text-tinta-suave">OC {l.numero_oc}</span>}
    </span>
  );
}

function Embarque({ l }: { l: LlegadaApi }) {
  if (!l.embarque) return <span className="text-tinta-suave">—</span>;
  return (
    <span className="inline-flex flex-col leading-tight">
      <EnlaceFila href={hrefEmbarque(l.embarque.id)} className={`whitespace-nowrap ${claseEnlace}`}>
        Embarque {l.embarque.codigo}
      </EnlaceFila>
      {l.paquete && (
        <EnlaceFila href={hrefEmbarque(l.embarque.id)} className="whitespace-nowrap text-[11px] text-marca-oscura underline-offset-2 hover:underline">
          P {l.paquete.codigo}
        </EnlaceFila>
      )}
    </span>
  );
}

function Marca({ l }: { l: LlegadaApi }) {
  return (
    <span className="inline-flex flex-col leading-tight">
      <span className="font-medium">{l.marca ?? l.agrupacion_marca}</span>
      <span className="text-[11px] text-tinta-suave">{ETIQUETA_TIPO_LINEA[l.tipo]}</span>
    </span>
  );
}

function columnasLlegadas(opcionales: { agrupacion: boolean; gml: boolean }): Columna<LlegadaApi>[] {
  const cols: (Columna<LlegadaApi> | null)[] = [
    { clave: "marca", titulo: "Marca", ordenable: true, render: (l) => <Marca l={l} /> },
    opcionales.agrupacion ? { clave: "agrupacion", titulo: "Agrupación", ordenable: true, render: (l) => l.agrupacion_marca } : null,
    opcionales.gml ? { clave: "gml", titulo: "GML", ordenable: true, render: (l) => <span className="block min-w-40">{l.gml}</span> } : null,
    { clave: "proveedor", titulo: "Proveedor", ordenable: true, render: (l) => l.proveedor },
    { clave: "fecha", titulo: "Fecha de llegada", ordenable: true, render: (l) => <FechaLlegada l={l} /> },
    { clave: "estado", titulo: "Estado", ordenable: true, render: (l) => <EstadoLlegada l={l} /> },
    { clave: "unidades", titulo: "Unidades", ordenable: true, className: "text-right", render: (l) => <span className="num">{unidades(l.unidades)}</span> },
    { clave: "compra", titulo: "Compra", ordenable: true, render: (l) => <Compra l={l} /> },
    { clave: "embarque", titulo: "Embarque / paquete", ordenable: true, render: (l) => <Embarque l={l} /> },
  ];
  return cols.filter((c): c is Columna<LlegadaApi> => c !== null);
}

/** En el celular (390 px): una tarjeta por llegada (fecha y estado arriba; marca, proveedor y unidades; compra y embarque como enlaces). */
function TarjetasLlegadas({ llegadas, vacio, conPendiente }: { llegadas: readonly LlegadaApi[]; vacio: string; conPendiente: boolean }) {
  if (llegadas.length === 0) return <p className="py-4 text-center text-sm text-tinta-suave md:hidden">{vacio}</p>;
  return (
    <ul className="space-y-2 md:hidden" aria-label="Llegadas">
      {llegadas.map((l) => (
        <li key={l.id} className={`rounded-lg border border-borde p-3 ${esPosible(l.estado) ? "border-dashed bg-fondo" : "bg-superficie"}`}>
          <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
            <FechaLlegada l={l} />
            <EstadoLlegada l={l} />
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0 text-sm">
              <Marca l={l} />
              <p className="truncate text-xs text-tinta-suave">{l.proveedor}</p>
            </div>
            <span className="inline-flex flex-col items-end leading-tight">
              <span className="text-base num">{unidades(l.unidades)} u</span>
              {conPendiente && <span className="text-[11px] num text-tinta-suave">pendiente {unidades(l.pendiente)} u</span>}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-1 text-sm">
            <Compra l={l} />
            <Embarque l={l} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Tabla({
  llegadas,
  columnas,
  orden,
  onOrdenar,
  vacio,
  etiqueta,
  conPendiente,
}: {
  llegadas: LlegadaApi[];
  columnas: Columna<LlegadaApi>[];
  orden: OrdenLlegadas;
  onOrdenar: (c: ClaveOrdenLlegadas) => void;
  vacio: string;
  etiqueta: string;
  conPendiente: boolean;
}) {
  return (
    <>
      <div className="hidden min-w-0 md:block">
        <DataTable
          etiqueta={etiqueta}
          columnas={columnas}
          filas={llegadas}
          claveFila={(l) => l.id}
          vacio={vacio}
          ordenActual={orden}
          onOrdenar={(c) => onOrdenar(c as ClaveOrdenLlegadas)}
          claseFila={(l) => (esPosible(l.estado) ? "bg-fondo/60 text-tinta-suave" : undefined)}
        />
      </div>
      <TarjetasLlegadas llegadas={llegadas} vacio={vacio} conPendiente={conPendiente} />
    </>
  );
}

function etiquetaChip(c: ChipEstadoLlegadas): ReactNode {
  return (
    <span className="inline-flex items-center gap-1">
      {c.etiqueta}
      {c.posible && c.id !== "posibles" && <span className="text-[10px] uppercase opacity-80">· {SELLO_POSIBLE}</span>}
      <span className="num">· {unidades(c.unidades)} u</span>
    </span>
  );
}

/**
 * La tabla de llegadas de Compras › Flujo (ficha 08h §4.5), la misma para un grupo de los totales y para una fila: chips por estado que filtran
 * (más «Posibles (sin OC)» y, aparte, «Fuera del horizonte»), la línea de cuadre contra «En camino» y «Por confirmar», los chips apagados
 * por defecto (canceladas y recibidas de meses publicados, que se piden a la API), orden por columna (por defecto, fecha ascendente), 50 filas
 * con «Mostrar más» y, en el celular, tarjetas. Con `agrupable`, la opción «Agrupar por estado» con subtotales.
 */
export function TablaLlegadas({
  datos,
  contexto,
  incluir,
  onIncluir,
  cargando = false,
  agrupable = false,
  etiqueta,
}: {
  datos: DatosLlegadas;
  contexto: "grupo" | "fila";
  incluir: IncluirVista;
  onIncluir: (i: IncluirVista) => void;
  cargando?: boolean;
  agrupable?: boolean;
  etiqueta: string;
}) {
  const [orden, setOrden] = useState<OrdenLlegadas>(ORDEN_LLEGADAS_INICIAL);
  const [filtro, setFiltro] = useState<FiltroLlegadas>("todas");
  const [agrupar, setAgrupar] = useState(false);
  const [paginado, setPaginado] = useState<{ clave: string; n: number }>({ clave: "", n: PAGINA_LLEGADAS });

  const { llegadas, totales, cuadre } = datos;
  const visibles = ordenarLlegadasVista(filtrarLlegadas(llegadas, filtro), orden);
  const columnas = columnasLlegadas(columnasOpcionales(llegadas));
  const claveVista = `${filtro}|${orden.clave}${orden.dir}|${llegadas.length}`;
  const limite = paginado.clave === claveVista ? paginado.n : PAGINA_LLEGADAS;

  const chips = chipsEstado(llegadas, filtro);
  const fuera = chipFueraHorizonte(llegadas, filtro);
  const items: ChipItem<FiltroLlegadas>[] = [{ id: "todas", label: "Todas", conteo: llegadas.length }, ...chips.map((c) => ({ id: c.id, label: etiquetaChip(c) }))];
  const cuadra = textoCuadre(totales, cuadre);
  const sinFila = contexto === "grupo" ? textoSinFila(totales) : null;

  const vacio = filtro !== "todas" ? "Nada con este filtro." : contexto === "fila" ? "Ninguna compra espera llegadas en esta fila." : "Ninguna compra espera llegadas en este grupo.";
  const ordenar = (c: ClaveOrdenLlegadas) => setOrden((o) => siguienteOrdenLlegadas(o, c));

  return (
    <div className="space-y-3" aria-busy={cargando}>
      <div className="flex flex-wrap items-center gap-2">
        <Chips etiqueta="Totales por estado (filtran la tabla)" items={items} activo={filtro} onCambiar={setFiltro} />
        {fuera && (
          <>
            <span title={AYUDA_FUERA_HORIZONTE}>
              <ChipFiltro grande={false} activo={filtro === "fuera_horizonte"} onCambiar={(v) => setFiltro(v ? "fuera_horizonte" : "todas")} className="border-dashed">
                {fuera.etiqueta} <span className="ml-1 num">· {unidades(fuera.unidades)} u</span>
              </ChipFiltro>
            </span>
            {/* UX 7 (§3.4.1, regla C): el chip filtra, así que conserva su `title`; la definición para el toque va en un «?» HERMANO, nunca dentro. */}
            <Ayuda titulo={fuera.etiqueta}>{AYUDA_FUERA_HORIZONTE}</Ayuda>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ChipFiltro grande={false} activo={incluir.canceladas} onCambiar={(v) => onIncluir({ ...incluir, canceladas: v })}>
          Desestimadas y canceladas
        </ChipFiltro>
        <ChipFiltro grande={false} activo={incluir.recibidas} onCambiar={(v) => onIncluir({ ...incluir, recibidas: v })}>
          Recibidas
        </ChipFiltro>
        {agrupable && (
          <ChipFiltro grande={false} activo={agrupar} onCambiar={setAgrupar}>
            Agrupar por estado
          </ChipFiltro>
        )}
        <span className="text-xs text-tinta-suave">
          Desestimadas, canceladas y recibidas de meses ya publicados van ocultas; las recibidas en un mes sin publicar se ven siempre (suman en «En camino»).{cargando ? " Actualizando…" : ""}
        </span>
      </div>

      {cuadra.cuadra ? <p className="text-xs text-tinta-suave">{cuadra.texto}</p> : <Alert tono="aviso">{cuadra.texto}</Alert>}
      {sinFila && <p className="text-xs text-alerta">{sinFila}</p>}

      {agrupable && agrupar ? (
        visibles.length === 0 ? (
          <p className="py-4 text-center text-sm text-tinta-suave">{vacio}</p>
        ) : (
          <div className="space-y-4">
            {agruparPorEstado(visibles).map((g) => (
              <section key={g.estado} className="space-y-1.5">
                <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {g.etiqueta}
                  {g.posible && <SelloPosible />}
                  <span className="font-normal text-tinta-suave">
                    · subtotal <span className="num">{unidades(g.unidades)} u</span> en {g.llegadas.length} {g.llegadas.length === 1 ? "llegada" : "llegadas"}
                    {g.posible ? " (sin OC)" : ""}
                  </span>
                </h4>
                <Tabla llegadas={g.llegadas} columnas={columnas} orden={orden} onOrdenar={ordenar} vacio={vacio} etiqueta={`${etiqueta} · ${g.etiqueta}`} conPendiente={contexto === "fila"} />
              </section>
            ))}
          </div>
        )
      ) : (
        <>
          <Tabla llegadas={visibles.slice(0, limite)} columnas={columnas} orden={orden} onOrdenar={ordenar} vacio={vacio} etiqueta={etiqueta} conPendiente={contexto === "fila"} />
          {visibles.length > limite && (
            <div className="flex justify-center">
              <Button variante="secundario" tamano="sm" onClick={() => setPaginado({ clave: claveVista, n: limite + PAGINA_LLEGADAS })}>
                Mostrar más ({visibles.length - limite} restantes)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
