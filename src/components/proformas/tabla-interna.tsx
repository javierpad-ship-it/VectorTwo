"use client";

import { memo, type ReactNode } from "react";
import { dinero, unidades } from "@/components/compras/formato";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";
import { plural } from "@/lib/formato";
import type { FilaProformaApi, ProformaAgregada } from "@/lib/proformas/tipos-api";
import { AvisoFilasAbajo, Cifra, MarcoTabla } from "./marco-tabla";
import {
  AYUDA_TOTAL,
  ETIQUETA_TALLAS_PROFORMA,
  FILAS_TABLA_ENTERA,
  hrefCompra,
  importe,
  MONEDAS_PROFORMA,
  rotuloViaje,
  textoArbol,
  textosLlegada,
  textoOc,
  textoUnidadesPorCosto,
  tituloLinea,
} from "./vista-proformas";

/** La miniatura de una línea, con carga diferida. La sirve la API con su guard, así que no pasa por `next/image`. */
export function FotoLinea({ f, className = "h-12 w-12" }: { f: FilaProformaApi; className?: string }) {
  if (f.foto_url === null) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- miniatura privada servida por la API, cacheable en el navegador
    <img src={f.foto_url} alt={`Foto de ${tituloLinea(f)}${f.marca ? `, ${f.marca}` : ""}`} width={56} height={56} loading="lazy" className={`${className} max-w-none rounded-md border border-borde bg-neutro-suave object-contain`} />
  );
}

/** La compra con su OC y, si todavía no la tiene emitida, su etapa. */
export function CompraDeLinea({ f, className = "" }: { f: FilaProformaApi; className?: string }) {
  return (
    <span className={`block ${className}`}>
      <EnlaceFila href={hrefCompra(f.compra.id)} className="inline-flex items-center whitespace-nowrap font-medium text-marca-oscura underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-marca tactil:min-h-11">
        {f.compra.numero}
      </EnlaceFila>
      <span className="block whitespace-nowrap text-xs text-tinta-suave">{textoOc(f.compra)}</span>
      {!f.compra.con_oc && <Badge tono="aviso">{ETIQUETA_ETAPA[f.compra.etapa]}</Badge>}
    </span>
  );
}

/** Las llegadas, cada mes con sus unidades en un renglón que no se parte. */
export function LlegadaLinea({ f }: { f: FilaProformaApi }) {
  const llegadas = textosLlegada(f);
  if (llegadas.length === 0) return "—";
  return llegadas.map((t, i) => (
    <span key={i} className="num block whitespace-nowrap">
      {t}
    </span>
  ));
}

/** El pie de la columna «Total»: las unidades y un renglón por moneda, nunca uno que las junte. */
function PieTotales({ agregada }: { agregada: ProformaAgregada }) {
  return (
    <>
      <span className="num block whitespace-nowrap">{unidades(agregada.total.unidades)} u</span>
      {MONEDAS_PROFORMA.map((m) => (
        <span key={m.id} data-pie-moneda={m.id} className="num block whitespace-nowrap">
          <span className="font-normal text-tinta-suave">{m.id === "USD" ? "US$" : "S/"}</span> {importe(agregada.total.importe[m.id])}
        </span>
      ))}
    </>
  );
}

const enDosRenglones = (principal: ReactNode, detalle: string | null) => (
  <span className="block">
    <span className="block">{principal ?? "—"}</span>
    {detalle !== null && <span className="block text-xs text-tinta-suave">{detalle}</span>}
  </span>
);

/**
 * Las columnas de §5.3. Viaje, foto y descripción solo si hay algo que mostrar en lo filtrado (R-12). Las unidades, el costo y el total van
 * juntos en la columna fija de la derecha: en columnas aparte, la fija tapaba el final del costo y se leía otra cifra (QA de la E1). Así un costo
 * no puede quedar cortado a ningún ancho ni en ninguna posición, y a 1024 px se lee junto al producto.
 */
export function columnasInterna(agregada: ProformaAgregada, larga = false): Columna<FilaProformaApi>[] {
  const pieLineas = (
    <>
      Total de {plural(agregada.total.lineas, "línea", "líneas")}
      {larga && <AvisoFilasAbajo />}
    </>
  );
  const cols: (Columna<FilaProformaApi> | false)[] = [
    { clave: "proveedor", titulo: "Proveedor", fija: true, render: (f) => f.proveedor.nombre, pie: pieLineas },
    agregada.por_viaje.length > 1 && { clave: "viaje", titulo: "Viaje", render: (f) => (f.viaje === null ? rotuloViaje(null) : enDosRenglones(<Cifra clave="viaje">{f.viaje.codigo}</Cifra>, f.viaje.nombre)) },
    agregada.columnas.foto && { clave: "foto", titulo: "Foto", render: (f) => <FotoLinea f={f} /> },
    { clave: "compra", titulo: "Compra · OC", render: (f) => <Cifra clave="compra" className="block"><CompraDeLinea f={f} /></Cifra> },
    { clave: "arbol", titulo: "Género · mundo · línea", unidad: "tallas", render: (f) => enDosRenglones(textoArbol(f), ETIQUETA_TALLAS_PROFORMA[f.tallas]) },
    { clave: "marca", titulo: "Marca", unidad: "agrupación", render: (f) => enDosRenglones(f.marca, f.agrupacion_marca) },
    agregada.columnas.descripcion_modelo && { clave: "descripcion", titulo: "Descripción", unidad: "modelo", render: (f) => <span className="block min-w-20">{enDosRenglones(f.descripcion, f.modelo)}</span> },
    { clave: "llegada", titulo: "Llegada", render: (f) => <Cifra clave="llegada" className="block"><LlegadaLinea f={f} /></Cifra> },
    {
      clave: "total",
      titulo: "Total",
      unidad: "unidades × costo registrado",
      ayuda: AYUDA_TOTAL,
      fijaDerecha: true,
      className: "text-right",
      render: (f) => (
        <span className="num block whitespace-nowrap">
          <span className="block font-medium">{dinero(f.moneda, f.total)}</span>
          <span className="block text-xs">{textoUnidadesPorCosto(f)}</span>
        </span>
      ),
      pie: <PieTotales agregada={agregada} />,
    },
  ];
  return cols.filter((c) => c !== false);
}

/** La Proforma interna en PC: `filas` son las que se pintan (de a 100); el pie, siempre el total de todo lo filtrado. */
export const TablaInterna = memo(function TablaInterna({ agregada, limite }: { agregada: ProformaAgregada; limite: number }) {
  const filas = agregada.filas.slice(0, limite);
  const larga = filas.length > FILAS_TABLA_ENTERA;
  const columnas = columnasInterna(agregada, larga);
  return (
    <MarcoTabla larga={larga} claves={columnas.map((c) => c.clave).join(" ")}>
      <DataTable etiqueta="Líneas de la proforma interna" encabezadoFijo columnas={columnas} filas={filas} claveFila={(f) => f.linea_id} />
    </MarcoTabla>
  );
});
