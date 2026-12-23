"use client";

import { descargarCsv } from "@/components/importador/csv";
import { Tarjeta } from "@/components/importador/reporte";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { TarjetasDeColumnas } from "@/components/ui/tarjetas-columnas";
import { nombreBase } from "@/lib/arbol/leer-archivo";
import type { PagosCompraImportacionApi, PagosImportacionApi } from "@/lib/compras/tipos-api";
import { formatearNumero, plural } from "@/lib/formato";
import { textoModalidad } from "./vista-pagos";
import {
  entraFormaDePago,
  ETIQUETA_MOTIVO_PAGO,
  filasPagosRechazadas,
  pagosQueNoCuadran,
  resumenPagosImportacion,
  textoTotalPagos,
  type FilaPagoRechazada,
} from "./vista-pagos-importacion";

/**
 * Lo que la hoja `PAGOS` hace (vista previa) o hizo (resultado) con cada compra (ficha 08p §4.4, E2): cuántas se completan, cuántas partes
 * entran ya pagadas, las filas que no entran con su porqué y las compras con su forma de pago. En el celular las tablas son tarjetas.
 */
export function PagosImportacion({ pagos, aplicado, nombreArchivo }: { pagos: PagosImportacionApi; aplicado: boolean; nombreArchivo: string }) {
  if (pagos.filas === 0) return null;
  const r = resumenPagosImportacion(pagos);
  const rechazadas = filasPagosRechazadas(pagos);
  const noCuadran = pagosQueNoCuadran(pagos);
  const compras = pagos.compras.filter((c) => entraFormaDePago(c) || c.resultado === "pagos_sin_cambios");
  return (
    <section className="space-y-4" aria-label="Forma de pago del archivo" data-pagos-importacion>
      <h3 className="text-sm font-semibold">Forma de pago (hoja PAGOS)</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tarjeta
          titulo={aplicado ? "Con forma de pago" : "Quedarán con forma de pago"}
          tono="exito"
          filas={[["Compras que ya existían", r.completadas], ...(r.nuevas > 0 ? [["Compras nuevas", r.nuevas] as [string, number]] : []), ...(r.sinCambios > 0 ? [["Ya la tenían igual", r.sinCambios] as [string, number]] : [])]}
        />
        <Tarjeta
          titulo={aplicado ? "Partes que entraron" : "Partes que entran"}
          tono="neutro"
          filas={[
            ["Ya pagadas", r.partesPagadas],
            ["Por pagar", r.partesPorPagar],
          ]}
        />
        <Tarjeta
          titulo={aplicado ? "No entraron" : "No entran"}
          tono={r.filasFuera > 0 ? "alerta" : "neutro"}
          filas={[
            ["Filas", r.filasFuera],
            ["Compras", r.comprasFuera],
          ]}
        />
      </div>
      {rechazadas.length > 0 && <FilasPagosRechazadas filas={rechazadas} aplicado={aplicado} nombreArchivo={nombreArchivo} />}
      {noCuadran.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">{aplicado ? "Entraron" : "Entran"}, pero revisa el monto ({formatearNumero(noCuadran.length)})</h4>
          <ul className="space-y-1 text-xs text-aviso">
            {noCuadran.map((a) => (
              <li key={a.fila} className="break-words">
                {a.proveedor} · {a.referencia} (fila {a.fila}): {a.texto}
              </li>
            ))}
          </ul>
        </div>
      )}
      {compras.length > 0 && <ComprasConPagos compras={compras} aplicado={aplicado} />}
    </section>
  );
}

function FilasPagosRechazadas({ filas, aplicado, nombreArchivo }: { filas: FilaPagoRechazada[]; aplicado: boolean; nombreArchivo: string }) {
  const columnas: Columna<FilaPagoRechazada>[] = [
    { clave: "fila", titulo: "Fila de Excel", render: (f) => <span className="num">{f.fila}</span> },
    {
      clave: "compra",
      titulo: "Proveedor · referencia",
      render: (f) => (
        <span className="break-words">
          {f.proveedor || "(sin proveedor)"}
          <span className="block text-xs text-tinta-suave">{f.referencia || "(sin referencia)"}</span>
        </span>
      ),
    },
    { clave: "motivo", titulo: "Qué pasó", render: (f) => <span className="whitespace-nowrap"><Badge tono={f.motivo === "otra_fila" ? "neutro" : "alerta"}>{ETIQUETA_MOTIVO_PAGO[f.motivo]}</Badge></span> },
    { clave: "detalle", titulo: "Por qué", render: (f) => <span className="block text-xs md:min-w-72">{f.detalle}</span> },
  ];
  const clave = (f: FilaPagoRechazada) => `${f.fila}-${f.motivo}`;
  const etiqueta = "Filas de la hoja PAGOS que no entran";
  const descargar = () =>
    descargarCsv(
      ["hoja", "fila", "proveedor", "referencia", "motivo", "detalle"],
      filas.map((f) => ["PAGOS", f.fila, f.proveedor, f.referencia, ETIQUETA_MOTIVO_PAGO[f.motivo], f.detalle]),
      `pagos-omitidos-${nombreBase(nombreArchivo)}.csv`,
    );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          Filas de la hoja PAGOS que no {aplicado ? "entraron" : "entran"} ({formatearNumero(filas.length)})
        </h4>
        <Button variante="secundario" tamano="sm" className="tactil:min-h-11" onClick={descargar}>
          Descargar estas filas (CSV)
        </Button>
      </div>
      <p className="text-xs text-tinta-suave">Corrígelas en el Excel y vuelve a subirlo: lo que ya entró no se repite. Una compra que ya tiene forma de pago se cambia en su detalle, no desde aquí.</p>
      <div className="hidden md:block">
        <DataTable etiqueta={etiqueta} columnas={columnas} filas={filas} claveFila={clave} />
      </div>
      <TarjetasDeColumnas className="space-y-2 md:hidden" etiqueta={etiqueta} columnas={columnas} filas={filas} claveFila={clave} primero={["fila", "compra", "motivo", "detalle"]} ancho={{ compra: 2, motivo: 3, detalle: 3 }} />
    </div>
  );
}

function ComprasConPagos({ compras, aplicado }: { compras: PagosCompraImportacionApi[]; aplicado: boolean }) {
  const columnas: Columna<PagosCompraImportacionApi>[] = [
    { clave: "compra", titulo: "Compra", render: (c) => (c.compra ? <span className="whitespace-nowrap font-medium">{c.compra.numero}</span> : <span className="text-xs text-tinta-suave">compra nueva</span>) },
    {
      clave: "origen",
      titulo: "Proveedor · referencia",
      render: (c) => (
        <span className="break-words">
          {c.proveedor}
          <span className="block text-xs text-tinta-suave">{c.referencia}</span>
        </span>
      ),
    },
    {
      clave: "resultado",
      titulo: "Resultado",
      render: (c) => (entraFormaDePago(c) ? <span className="whitespace-nowrap"><Badge tono="exito">{c.resultado === "pagos_completados" ? (aplicado ? "Completada" : "Se completa") : aplicado ? "Creada con pagos" : "Se crea con pagos"}</Badge></span> : <Badge tono="neutro">Ya la tenía igual</Badge>),
    },
    {
      clave: "forma",
      titulo: "Forma de pago",
      render: (c) => (
        <span className="md:whitespace-nowrap">
          {c.forma_pago ? textoModalidad(c.forma_pago) : "—"}
          <span className="block text-xs text-tinta-suave">{c.partes_pagadas === 0 ? "sin partes pagadas" : `${plural(c.partes_pagadas, "parte ya pagada", "partes ya pagadas")}`}</span>
        </span>
      ),
    },
    {
      clave: "igv",
      titulo: "IGV",
      render: (c) =>
        c.forma_pago && (
          <span className="text-xs">
            {c.forma_pago.con_igv ? "Con IGV" : "Sin IGV"}
            {c.con_igv_propuesto && <span className="block text-tinta-suave">propuesto por la moneda</span>}
          </span>
        ),
    },
    {
      clave: "total",
      titulo: "Pagos y valor para pagar",
      render: (c) => {
        const t = textoTotalPagos(c);
        if (!t) return "—";
        return (
          <span className="num">
            {t.total}
            <span className={`block text-xs ${t.cuadra ? "text-tinta-suave" : "text-aviso"}`}>{t.valor === null ? "valor sin calcular" : `${t.cuadra ? "de" : "no cuadra con"} ${t.valor}`}</span>
          </span>
        );
      },
    },
  ];
  const etiqueta = "Compras de la hoja PAGOS";
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">Compras con su forma de pago ({formatearNumero(compras.length)})</h4>
      <div className="hidden md:block">
        <DataTable etiqueta={etiqueta} columnas={columnas} filas={compras} claveFila={(c) => c.clave} />
      </div>
      <TarjetasDeColumnas className="space-y-2 md:hidden" etiqueta={etiqueta} columnas={columnas} filas={compras} claveFila={(c) => c.clave} primero={["compra", "resultado"]} ancho={{ resultado: 2, origen: 3, forma: 2, total: 3 }} />
    </div>
  );
}
