import type { ReactNode } from "react";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EsqueletoTabla, EsqueletoTarjetas } from "@/components/ui/esqueleto";
import { Field, Select } from "@/components/ui/form";
import { plural } from "@/lib/formato";
import { ETIQUETA_ORIGEN_COMPRA, type CompraApi } from "@/lib/compras/tipos-api";
import { fechaHora, unidades } from "./formato";
import { textoOc } from "./vista-oc";
import { textoProximoHito } from "./vista-linea-tiempo";
import { hrefEmbarque, hrefViaje, embarquesDeCompra, textoSinEmbarque, textoViajeCompra, unidadesSinEmbarque } from "./vista-agrupadores-compras";
import { AYUDA_SIN_APROBACION, rotuloCompra, textoDiasEnEtapa } from "./vista-etapas";
import { estadoCorreoSa } from "./vista-correo-sa";
import {
  COLUMNAS_OCULTAS_COMPRAS,
  ETIQUETA_CORTA_AVISO_LINEA,
  TEXTO_AVISO_LINEA,
  TEXTO_VACIO_FILTROS,
  notasTotalesCompras,
  opcionesOrden,
  textoCosto,
  textoCostoTotales,
  textoEntregas,
  textoSentidoOrden,
  textoTotalCompras,
  textoTotalesTarjetas,
  unidadesPorConfirmar,
  type ClaveOrdenCompras,
  type OrdenCompras,
  type TotalesCompras,
} from "./vista-compras";

/** «🔴 Arribo · 18-nov · Previsto» (+1 tramo): el hito más urgente de la compra, con el estado siempre en texto. */
function ProximoHito({ compra: c, hoy }: { compra: CompraApi; hoy?: string }) {
  const p = textoProximoHito(c.proximo_hito ?? null, hoy);
  if (p === null) return <span className="text-xs text-tinta-suave">{c.estado === "cancelada" ? "—" : "Sin hitos pendientes"}</span>;
  return (
    <div className="min-w-36 space-y-0.5 text-xs">
      <p className="font-medium">
        <span aria-hidden="true">{p.marcador} </span>
        {p.hito}
      </p>
      <p className="whitespace-nowrap tabular-nums" title={p.fechaCompleta ?? undefined}>
        {p.fecha ?? "Sin fecha"}
      </p>
      <p className="flex flex-wrap items-center gap-1">
        <Badge tono={p.tono}>{p.estado}</Badge>
        {p.mas && <span className="text-tinta-suave">{p.mas}</span>}
      </p>
      {p.embarque && <p className="text-tinta-suave">Embarque {p.embarque}</p>}
    </div>
  );
}

/**
 * Estado de la compra (08h §4.1), común a la columna Estado y a la tarjeta del celular: un solo rótulo con etapa y estado, el sello «Sin
 * aprobación» y, antes de la OC, cuánto lleva en la etapa. En «Aprobación JPA» con SA externo (08h §12.6), una segunda línea en texto
 * (nunca solo color): enviado hace N días, falló o sin enviar.
 */
function EstadoCompra({ compra: c, hoy }: { compra: CompraApi; hoy?: string }) {
  const e = rotuloCompra(c);
  const dias = textoDiasEnEtapa(c, hoy);
  const correo = estadoCorreoSa(c.correo_sa, hoy);
  return (
    <div className="space-y-0.5">
      <p className="flex flex-wrap items-center gap-1">
        <Badge tono={e.tono}>{e.texto}</Badge>
        {c.sin_aprobacion && (
          <span title={AYUDA_SIN_APROBACION}>
            <Badge tono="aviso">Sin aprobación</Badge>
          </span>
        )}
      </p>
      {dias && <p className="whitespace-nowrap text-xs text-tinta-suave">{dias}</p>}
      {correo && <p className={`whitespace-nowrap text-xs ${correo.tono === "alerta" ? "font-medium text-alerta" : "text-tinta-suave"}`}>{correo.texto}</p>}
    </div>
  );
}

/** Embarques de la compra como insignias enlazadas, y las unidades sin embarque; `null` si no hay ni unos ni otras. */
function insigniasEmbarques(c: CompraApi): ReactNode {
  const embarques = embarquesDeCompra(c);
  const sin = unidadesSinEmbarque(c);
  if (embarques.length === 0 && sin === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {embarques.map((e) => (
        <EnlaceFila key={e.id} href={hrefEmbarque(e.id)} title={`${unidades(e.unidades)} u${e.paquetes.length > 0 ? ` · paquetes ${e.paquetes.join(", ")}` : ""}`}>
          <Badge tono="marca">{e.codigo}</Badge>
        </EnlaceFila>
      ))}
      {sin > 0 && <Badge tono="neutro">{textoSinEmbarque(sin)}</Badge>}
    </span>
  );
}

/** Avisos de la compra (unidades por confirmar y avisos de sus líneas) como insignias con texto; `null` si no hay. */
function insigniasAvisos(c: CompraApi): ReactNode {
  const porConfirmar = unidadesPorConfirmar(c);
  if (c.avisos.length === 0 && porConfirmar === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {porConfirmar > 0 && <Badge tono="alerta">{unidades(porConfirmar)} u por confirmar</Badge>}
      {c.avisos
        .filter((a) => a !== "entrega_vencida")
        .map((a) => (
          <span key={a} title={TEXTO_AVISO_LINEA[a]}>
            <Badge tono={a === "sin_reparto" || a === "directo_sin_regla" ? "alerta" : "neutro"}>{ETIQUETA_CORTA_AVISO_LINEA[a]}</Badge>
          </span>
        ))}
    </span>
  );
}

/** El último cambio y, debajo, quién creó la compra (columna oculta por defecto, «Más columnas»). */
function UltimoCambio({ compra: c }: { compra: CompraApi }) {
  const u = c.modificada_por;
  return (
    <span className="block whitespace-nowrap text-xs">
      {u ? (
        <>
          {u.nombre ?? "—"} <span className="text-tinta-suave">· {fechaHora(u.at)}</span>
        </>
      ) : (
        <span className="text-tinta-suave">Sin cambios</span>
      )}
      <span className="block text-tinta-suave">Creada por {c.creada_por.nombre ?? "—"}</span>
    </span>
  );
}

const CLASE_ENLACE = "text-marca-oscura underline-offset-2 hover:underline";
const SIN_DATO = <span className="text-tinta-suave">—</span>;

/**
 * UX 5 (§3.9, decisión 448): una compra en el celular. De arriba abajo: el número como enlace al detalle (primer elemento, toda la línea
 * como objetivo de 44 px) con la OC y la referencia a la derecha; proveedor; estado; próximo hito; unidades, recibidas y costo; una línea
 * suave con fecha, número de líneas (las dos son ordenables), viaje, entregas y origen; los embarques; los avisos y, con «Más columnas», el
 * último cambio. Datos en 12 px como mínimo y rótulos en 11 px.
 */
function TarjetaCompra({ compra: c, enlace, hoy, masColumnas }: { compra: CompraApi; enlace: string; hoy?: string; masColumnas: boolean }) {
  const entregas = textoEntregas(c);
  const embarques = insigniasEmbarques(c);
  const avisos = insigniasAvisos(c);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 rounded-lg border border-borde bg-superficie px-3 pb-3 text-sm">
      <EnlaceFila href={enlace} className={`flex min-h-11 items-center font-medium ${CLASE_ENLACE}`}>
        {c.numero}
      </EnlaceFila>
      {(c.numero_oc || c.referencia) && (
        <div className="flex min-h-11 max-w-40 flex-col items-end justify-center text-right text-xs">
          {c.numero_oc && <span className="break-all font-medium text-tinta">{textoOc(c.numero_oc)}</span>}
          {c.referencia && <span className="text-tinta-suave">ref. {c.referencia}</span>}
        </div>
      )}
      <p className="col-span-2 -mt-1">{c.proveedor.nombre}</p>
      <div className="col-span-2">
        <EstadoCompra compra={c} hoy={hoy} />
      </div>
      <div className="col-span-2">
        <ProximoHito compra={c} hoy={hoy} />
      </div>
      <dl className="col-span-2 grid grid-cols-3 gap-2">
        <div>
          <dt className="text-[11px] text-tinta-suave">Unidades</dt>
          <dd className="font-mono tabular-nums">{unidades(c.totales.unidades)}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-tinta-suave">Recibidas</dt>
          <dd className="font-mono tabular-nums">{unidades(c.totales.recibidas)}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-tinta-suave">Costo</dt>
          <dd className="font-mono text-xs tabular-nums">{textoCosto(c)}</dd>
        </div>
      </dl>
      <p className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tinta-suave">
        <span className="whitespace-nowrap tabular-nums">{c.fecha_compra}</span>
        <span aria-hidden="true">·</span>
        <span className="whitespace-nowrap">{plural(c.lineas.length, "línea", "líneas")}</span>
        {c.viaje && (
          <>
            <span aria-hidden="true">·</span>
            <EnlaceFila href={hrefViaje(c.viaje.id)} className={`whitespace-nowrap font-medium ${CLASE_ENLACE}`} title={textoViajeCompra(c.viaje)}>
              Viaje {c.viaje.codigo}
              {c.viaje.estado === "cerrado" ? " (cerrado)" : ""}
            </EnlaceFila>
          </>
        )}
        {entregas !== "—" && (
          <>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{entregas}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span className="whitespace-nowrap">{ETIQUETA_ORIGEN_COMPRA[c.origen]}</span>
      </p>
      {embarques !== null && <div className="col-span-2">{embarques}</div>}
      {avisos !== null && <div className="col-span-2">{avisos}</div>}
      {masColumnas && (
        <div className="col-span-2">
          <UltimoCambio compra={c} />
        </div>
      )}
    </li>
  );
}

/**
 * Lista de compras (ficha 08 §4.4): código X con su OC (08b-1b), proveedor, estado, próximo hito, fecha, viaje, origen, líneas, unidades,
 * costo, entregas (primera y última), embarques, recibidas y avisos; con «Más columnas», también quién la creó y el último cambio (en una
 * sola columna compacta). Abrir una compra lleva a su detalle. Dentro de `DataTable`, que desplaza en horizontal en pantallas angostas: la
 * columna Compra queda fija a la izquierda y el estado va junto al proveedor para que no se corte. Con `orden` y `onOrdenar`, los
 * encabezados de las columnas ordenables son botones (el orden lo calcula `ordenarCompras`). El costo es visible para todos los roles.
 * UX 5 (§3.3): desde 768 px, encabezado fijo; con `totales`, una fila de totales al pie (fija abajo) con lo de toda la lista filtrada.
 * UX 5 (§3.9, decisión 448): por debajo de 768 px, tarjetas (`TarjetaCompra`) en vez de la tabla, con la línea de totales encima y, con
 * `onOrdenar`, «Ordenar por» (las mismas columnas ordenables, `opcionesOrden`) e «Invertir el orden». Las dos vistas van en el HTML y una se
 * oculta con CSS; la carga (esqueleto, UX 6) y el vacío se pintan una sola vez, fuera de las dos.
 */
export function ListaCompras({
  compras,
  enlace,
  cargando = false,
  vacio = TEXTO_VACIO_FILTROS,
  hoy,
  orden = null,
  onOrdenar,
  masColumnas = false,
  totales,
}: {
  compras: readonly CompraApi[];
  enlace: (c: CompraApi) => string;
  cargando?: boolean;
  /** Texto (o contenido con un botón, p. ej. «Ver todas» de «Mis compras») cuando no hay compras. */
  vacio?: ReactNode;
  /** Hoy en Lima (`aaaa-mm-dd`) para «Vencido (hace 4 días)»; sin él, solo «Vencido». */
  hoy?: string;
  /** Orden vigente (flecha en el encabezado); `null` = el de la API. */
  orden?: OrdenCompras | null;
  /** Clic en el encabezado de una columna ordenable; el sentido lo decide quien usa la lista (`siguienteOrdenCompras`). */
  onOrdenar?: (clave: ClaveOrdenCompras) => void;
  /** Muestra las columnas que se ocultan por defecto (`COLUMNAS_OCULTAS_COMPRAS`). */
  masColumnas?: boolean;
  /**
   * UX 5 (§3.3): totales de **toda** la lista filtrada (`totalesCompras(visibles)`), no solo de la tanda de `compras` que se ve: con «Mostrar
   * más» el pie no cambia. Sin ellos, no hay pie.
   */
  totales?: TotalesCompras;
}) {
  const notas = totales ? notasTotalesCompras(totales) : [];
  const todas: Columna<CompraApi>[] = [
    {
      clave: "numero",
      titulo: "Compra",
      ordenable: true,
      fija: true,
      className: "min-w-28 max-w-44",
      // UX 5 *(QA)*: total y notas sin partir (caben en los 176 px de `max-w-44`); partidos, el pie crecía a cuatro renglones.
      pie: totales && (
        <>
          <span className="whitespace-nowrap">{textoTotalCompras(totales)}</span>
          {notas.map((n) => (
            <span key={n} className="block whitespace-nowrap text-xs font-normal text-tinta-suave">
              {n}
            </span>
          ))}
        </>
      ),
      render: (c) => (
        <div>
          <EnlaceFila href={enlace(c)} className="font-medium text-marca-oscura underline-offset-2 hover:underline">
            {c.numero}
          </EnlaceFila>
          {c.numero_oc && <p className="break-all text-xs font-medium text-tinta">{textoOc(c.numero_oc)}</p>}
          {c.referencia && <p className="text-xs text-tinta-suave">ref. {c.referencia}</p>}
        </div>
      ),
    },
    { clave: "proveedor", titulo: "Proveedor", ordenable: true, className: "min-w-32", render: (c) => c.proveedor.nombre },
    {
      clave: "estado",
      titulo: "Estado",
      ordenable: true,
      className: "min-w-32",
      render: (c) => <EstadoCompra compra={c} hoy={hoy} />,
    },
    {
      clave: "proximo_hito",
      titulo: "Próximo hito",
      render: (c) => <ProximoHito compra={c} hoy={hoy} />,
    },
    { clave: "fecha", titulo: "Fecha", ordenable: true, render: (c) => <span className="whitespace-nowrap">{c.fecha_compra}</span> },
    {
      clave: "viaje",
      titulo: "Viaje",
      ordenable: true,
      render: (c) =>
        c.viaje ? (
          <EnlaceFila href={hrefViaje(c.viaje.id)} className="text-xs text-marca-oscura underline-offset-2 hover:underline" title={textoViajeCompra(c.viaje)}>
            <span className="whitespace-nowrap font-medium">{c.viaje.codigo}</span>
            <span className="block max-w-40 truncate text-tinta-suave">{c.viaje.nombre}{c.viaje.estado === "cerrado" ? " (cerrado)" : ""}</span>
          </EnlaceFila>
        ) : (
          <span className="text-tinta-suave">—</span>
        ),
    },
    { clave: "origen", titulo: "Origen", ordenable: true, render: (c) => <span className="whitespace-nowrap text-xs text-tinta-suave">{ETIQUETA_ORIGEN_COMPRA[c.origen]}</span> },
    { clave: "lineas", titulo: "Líneas", ordenable: true, className: "text-right", render: (c) => <span className="font-mono tabular-nums">{c.lineas.length}</span> },
    {
      clave: "unidades",
      titulo: "Unidades",
      ordenable: true,
      className: "text-right",
      pie: totales && <span className="font-mono tabular-nums">{unidades(totales.unidades)}</span>,
      render: (c) => <span className="font-mono tabular-nums">{unidades(c.totales.unidades)}</span>,
    },
    {
      clave: "costo",
      titulo: "Costo",
      ordenable: true,
      className: "text-right",
      pie: totales && <span className="whitespace-nowrap font-mono tabular-nums">{textoCostoTotales(totales)}</span>,
      render: (c) => <span className="whitespace-nowrap font-mono tabular-nums">{textoCosto(c)}</span>,
    },
    { clave: "entregas", titulo: "Entregas", ordenable: true, render: (c) => <span className="whitespace-nowrap text-xs">{textoEntregas(c)}</span> },
    {
      clave: "embarques",
      titulo: "Embarques",
      render: (c) => insigniasEmbarques(c) ?? SIN_DATO,
    },
    {
      clave: "recibidas",
      titulo: "Recibidas",
      ordenable: true,
      className: "text-right",
      pie: totales && <span className="font-mono tabular-nums">{unidades(totales.recibidas)}</span>,
      render: (c) => <span className="font-mono tabular-nums">{unidades(c.totales.recibidas)}</span>,
    },
    {
      clave: "avisos",
      titulo: "Avisos",
      render: (c) => insigniasAvisos(c) ?? SIN_DATO,
    },
    {
      // Oculta por defecto («Más columnas»): el último cambio y, debajo, quién creó la compra; ordena por la fecha del último cambio.
      clave: "cambio",
      titulo: "Último cambio",
      ordenable: true,
      render: (c) => <UltimoCambio compra={c} />,
    },
  ];
  const columnas = masColumnas ? todas : todas.filter((c) => !COLUMNAS_OCULTAS_COMPRAS.includes(c.clave));
  // La carga y el vacío, una sola vez y fuera de las dos vistas: el vacío puede traer botones («Ver todas», «Quitar filtros»).
  // UX 6 (§3.2.1): la carga es un solo contenedor que anuncia («Cargando…» oculto) con el esqueleto de cada vista dentro, sin anunciar y sin
  // las marcas de las vistas de verdad (la de la tabla lleva `aria-hidden`; la de tarjetas, solo `md:hidden`).
  if (cargando) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">Cargando…</span>
        <div className="hidden md:block" aria-hidden="true">
          <EsqueletoTabla columnas={Math.min(columnas.length, 8)} anunciar={false} />
        </div>
        <div className="md:hidden">
          <EsqueletoTarjetas variante="lista" cantidad={3} anunciar={false} />
        </div>
      </div>
    );
  }
  if (compras.length === 0) {
    return <div className="rounded-lg border border-borde px-3 py-6 text-center text-sm text-tinta-suave">{vacio}</div>;
  }
  const opciones = opcionesOrden(columnas);
  const claveVigente = orden && opciones.some((o) => o.clave === orden.clave) ? orden.clave : "";
  return (
    <>
      {/* Desde 768 px, la tabla; debajo, las tarjetas (UX 5 §3.9). Las dos van en el HTML y una se oculta con CSS: sin desajuste al hidratar. */}
      <div className="hidden md:block">
        <DataTable
          columnas={columnas}
          filas={compras as CompraApi[]}
          claveFila={(c) => c.id}
          vacio={vacio}
          encabezadoFijo
          etiqueta="Compras"
          ordenActual={orden ?? undefined}
          onOrdenar={onOrdenar ? (clave) => onOrdenar(clave as ClaveOrdenCompras) : undefined}
        />
      </div>
      <div className="space-y-2 md:hidden">
        {onOrdenar && (
          <div className="flex items-end gap-2">
            <Field label="Ordenar por" className="min-w-0 flex-1">
              <Select value={claveVigente} onChange={(e) => onOrdenar(e.target.value as ClaveOrdenCompras)}>
                <option value="" disabled>
                  Orden de la lista
                </option>
                {opciones.map((o) => (
                  <option key={o.clave} value={o.clave}>
                    {o.titulo}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              variante="secundario"
              className="shrink-0"
              aria-label={`${textoSentidoOrden(claveVigente === "" ? null : orden).slice(2)}: invertir el orden`}
              title={claveVigente === "" ? "Elige primero por qué ordenar" : undefined}
              disabled={claveVigente === ""}
              onClick={() => {
                if (claveVigente !== "") onOrdenar(claveVigente);
              }}
            >
              {textoSentidoOrden(claveVigente === "" ? null : orden)}
            </Button>
          </div>
        )}
        {totales && (
          <p className="text-xs font-medium text-tinta">
            {textoTotalesTarjetas(totales)}
            {notas.length > 0 && <span className="block font-normal text-tinta-suave">{notas.join(" · ")}</span>}
          </p>
        )}
        <ul className="space-y-2 md:hidden" aria-label="Compras">
          {compras.map((c) => (
            <TarjetaCompra key={c.id} compra={c} enlace={enlace(c)} hoy={hoy} masColumnas={masColumnas} />
          ))}
        </ul>
      </div>
    </>
  );
}
