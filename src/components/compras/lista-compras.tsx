import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Columna } from "@/components/ui/data-table";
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
  textoCosto,
  textoCostoTotales,
  textoEntregas,
  textoTotalCompras,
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
 * Lista de compras (ficha 08 §4.4): código X con su OC (08b-1b), proveedor, estado, próximo hito, fecha, viaje, origen, líneas, unidades,
 * costo, entregas (primera y última), embarques, recibidas y avisos; con «Más columnas», también quién la creó y el último cambio (en una
 * sola columna compacta). Abrir una compra lleva a su detalle. Dentro de `DataTable`, que desplaza en horizontal en pantallas angostas: la
 * columna Compra queda fija a la izquierda y el estado va junto al proveedor para que no se corte. Con `orden` y `onOrdenar`, los
 * encabezados de las columnas ordenables son botones (el orden lo calcula `ordenarCompras`). El costo es visible para todos los roles.
 * UX 5 (§3.3): desde 768 px, encabezado fijo; con `totales`, una fila de totales al pie (fija abajo) con lo de toda la lista filtrada.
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
      pie: totales && (
        <>
          {textoTotalCompras(totales)}
          {notas.map((n) => (
            <span key={n} className="block text-xs font-normal text-tinta-suave">
              {n}
            </span>
          ))}
        </>
      ),
      render: (c) => (
        <div>
          <Link href={enlace(c)} className="font-medium text-marca-oscura underline-offset-2 hover:underline">
            {c.numero}
          </Link>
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
      // 08h (§4.1): un solo rótulo con etapa y estado, el sello «Sin aprobación» y, antes de la OC, cuánto lleva en la etapa. Siempre texto.
      render: (c) => {
        const e = rotuloCompra(c);
        const dias = textoDiasEnEtapa(c, hoy);
        // 08h §12.6: en «Aprobación JPA» con SA externo, una segunda línea en texto (nunca solo color): enviado hace N días, falló o sin enviar.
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
      },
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
          <Link href={hrefViaje(c.viaje.id)} className="text-xs text-marca-oscura underline-offset-2 hover:underline" title={textoViajeCompra(c.viaje)}>
            <span className="whitespace-nowrap font-medium">{c.viaje.codigo}</span>
            <span className="block max-w-40 truncate text-tinta-suave">{c.viaje.nombre}{c.viaje.estado === "cerrado" ? " (cerrado)" : ""}</span>
          </Link>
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
      render: (c) => {
        const embarques = embarquesDeCompra(c);
        const sin = unidadesSinEmbarque(c);
        if (embarques.length === 0 && sin === 0) return <span className="text-tinta-suave">—</span>;
        return (
          <span className="flex flex-wrap gap-1">
            {embarques.map((e) => (
              <Link key={e.id} href={hrefEmbarque(e.id)} title={`${unidades(e.unidades)} u${e.paquetes.length > 0 ? ` · paquetes ${e.paquetes.join(", ")}` : ""}`}>
                <Badge tono="marca">{e.codigo}</Badge>
              </Link>
            ))}
            {sin > 0 && <Badge tono="neutro">{textoSinEmbarque(sin)}</Badge>}
          </span>
        );
      },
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
      render: (c) => {
        const porConfirmar = unidadesPorConfirmar(c);
        if (c.avisos.length === 0 && porConfirmar === 0) return <span className="text-tinta-suave">—</span>;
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
      },
    },
    {
      // Oculta por defecto («Más columnas»): el último cambio y, debajo, quién creó la compra; ordena por la fecha del último cambio.
      clave: "cambio",
      titulo: "Último cambio",
      ordenable: true,
      render: (c) => {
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
      },
    },
  ];
  const columnas = masColumnas ? todas : todas.filter((c) => !COLUMNAS_OCULTAS_COMPRAS.includes(c.clave));
  return (
    <DataTable
      columnas={columnas}
      filas={compras as CompraApi[]}
      claveFila={(c) => c.id}
      cargando={cargando}
      vacio={vacio}
      encabezadoFijo
      etiqueta="Compras"
      ordenActual={orden ?? undefined}
      onOrdenar={onOrdenar ? (clave) => onOrdenar(clave as ClaveOrdenCompras) : undefined}
    />
  );
}
