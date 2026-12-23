"use client";

import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { fechaPantalla, plural } from "@/lib/formato";
import { montoTexto } from "@/lib/compras/pagos";
import type { BloqueMonedaHojaPagos, CeldasPorMes, CompraHojaAgregada, FilaTipoHojaPagos, ProveedorHojaAgregado } from "@/lib/compras/pagos-hoja";
import {
  celdaDeColumna,
  clavesColumnas,
  columnaDeParte,
  estadoParteHoja,
  hrefCompraHoja,
  rotuloCompraHoja,
  rotuloParteHoja,
  textoAvisosParte,
  textoQuienMarco,
  tituloColumna,
  type ClaveColumnaPagos,
} from "@/lib/compras/pagos-vista";
import { ETIQUETA_TIPO_PAGO, type PagoHojaApi } from "@/lib/compras/tipos-api";
import type { Mes } from "@/lib/compras/tipos";
import { CeldaPagos, CLASE_AMBAR, colorDeColumna, MontoOriginal } from "./celdas-pagos";

/** Lo que la hoja hace con una parte: marcarla como pagada o desmarcarla (cada botón sale según `puede_marcar` / `puede_desmarcar`). */
export type AccionesParteHoja = { onMarcar: (p: PagoHojaApi) => void; onDesmarcar: (p: PagoHojaApi) => void };

/** El encabezado de una columna: «Vencido» en ámbar, «Pagado (últimos 12 meses)» en gris y en dos renglones; el resto, su título. */
const encabezadoColumna = (clave: ClaveColumnaPagos) =>
  clave === "pagado" ? (
    <span className="block min-w-28 font-normal text-tinta-suave">{tituloColumna(clave)}</span>
  ) : clave === "vencido" ? <span className={`whitespace-nowrap ${CLASE_AMBAR}`}>Vencido</span> : <span className="whitespace-nowrap">{tituloColumna(clave)}</span>;

/** Las columnas de cifras comunes al cuadro y al detalle: Pagado (E2, solo con «Mostrar pagados»), Vencido, un mes por columna, Más adelante y Total. */
function columnasCifras<T>(meses: readonly Mes[], conPagados: boolean, celdas: (f: T) => CeldasPorMes | null, pie?: CeldasPorMes): Columna<T>[] {
  const cols: Columna<T>[] = clavesColumnas(meses, conPagados).map((clave) => ({
    clave,
    titulo: tituloColumna(clave),
    encabezado: encabezadoColumna(clave),
    className: "text-right",
    render: (f: T) => {
      const c = celdas(f);
      return c ? <CeldaPagos celda={celdaDeColumna(c, clave, meses)} clave={clave} /> : null;
    },
    pie: pie ? <CeldaPagos celda={celdaDeColumna(pie, clave, meses)} clave={clave} fuerte /> : undefined,
  }));
  // QA 10: «Total» queda fija a la derecha (con sombra en el borde) para que se vea al desplazar los meses.
  cols.push({
    clave: "total",
    titulo: "Total",
    fijaDerecha: true,
    className: "text-right",
    render: (f: T) => {
      const c = celdas(f);
      return c ? <CeldaPagos celda={c.total} clave="total" fuerte /> : null;
    },
    pie: pie ? <CeldaPagos celda={pie.total} clave="total" fuerte /> : undefined,
  });
  return cols;
}

/** El cuadro «Por mes» de una moneda (PC): una fila por tipo y la fila «Total», con encabezado y primera columna fijos. */
export function CuadroPorMes({ bloque, meses, conPagados = false }: { bloque: BloqueMonedaHojaPagos; meses: readonly Mes[]; conPagados?: boolean }) {
  const columnas: Columna<FilaTipoHojaPagos>[] = [
    { clave: "tipo", titulo: "Tipo", fija: true, render: (f) => <span className="font-medium">{ETIQUETA_TIPO_PAGO[f.tipo]}</span>, pie: "Total" },
    ...columnasCifras<FilaTipoHojaPagos>(meses, conPagados, (f) => f, bloque.total),
  ];
  return <DataTable etiqueta={`Pagos por mes en ${bloque.moneda}`} encabezadoFijo columnas={columnas} filas={bloque.filas} claveFila={(f) => f.tipo} />;
}

// ─── Detalle proveedor › compra › parte ───

type FilaDetalle =
  | { tipo: "proveedor"; clave: string; pr: ProveedorHojaAgregado }
  | { tipo: "compra"; clave: string; pr: ProveedorHojaAgregado; c: CompraHojaAgregada }
  | { tipo: "parte"; clave: string; c: CompraHojaAgregada; p: PagoHojaApi };

/** Las filas visibles del detalle según lo desplegado. Pura. */
export function filasDetalle(proveedores: readonly ProveedorHojaAgregado[], abiertos: ReadonlySet<string>): FilaDetalle[] {
  const filas: FilaDetalle[] = [];
  for (const pr of proveedores) {
    const kp = `p:${pr.proveedor.id}`;
    filas.push({ tipo: "proveedor", clave: kp, pr });
    if (!abiertos.has(kp)) continue;
    for (const c of pr.compras) {
      const kc = `c:${c.compra.id}`;
      filas.push({ tipo: "compra", clave: kc, pr, c });
      if (!abiertos.has(kc)) continue;
      for (const p of c.partes) filas.push({ tipo: "parte", clave: `x:${p.id}`, c, p });
    }
  }
  return filas;
}

/** Botón de plegar y desplegar de una fila del detalle (44 px en táctil). */
function BotonPlegar({ abierto, onClick, children, etiqueta }: { abierto: boolean; onClick: () => void; children: ReactNode; etiqueta: string }) {
  return (
    <button type="button" aria-expanded={abierto} aria-label={etiqueta} onClick={onClick} className="inline-flex min-h-8 items-start gap-1.5 text-left font-medium text-tinta hover:text-marca-oscura tactil:min-h-11 focus-visible:outline-2 focus-visible:outline-marca">
      <span aria-hidden="true" className="text-tinta-suave">
        {abierto ? "▾" : "▸"}
      </span>
      <span>{children}</span>
    </button>
  );
}

/** Los botones de una parte: [Marcar pagado] si se puede y no está pagada; si ya se marcó en la visita, [Desmarcar] si se puede. */
export function AccionesParte({ p, acciones, ocupado }: { p: PagoHojaApi; acciones: AccionesParteHoja; ocupado?: boolean }) {
  if (p.pagado) {
    if (!p.compra.puede_desmarcar) return null;
    return (
      <Button tamano="xs" variante="secundario" className="whitespace-nowrap" disabled={ocupado} onClick={() => acciones.onDesmarcar(p)} aria-label={`Desmarcar ${rotuloParteHoja(p)} de ${p.compra.numero}`}>
        Desmarcar
      </Button>
    );
  }
  if (!p.compra.puede_marcar) return null;
  return (
    // Sin partir: en una columna «Total» angosta, dos renglones se salían del alto del botón.
    <Button tamano="xs" variante="secundario" className="whitespace-nowrap" disabled={ocupado} onClick={() => acciones.onMarcar(p)} aria-label={`Marcar pagado ${rotuloParteHoja(p)} de ${p.compra.numero}`}>
      Marcar pagado
    </Button>
  );
}

/**
 * El detalle por proveedor (PC), con las mismas columnas que el cuadro: cada proveedor se despliega en sus compras («C-000202 · OC 4601»,
 * «C-000203 · OC —»…, con «Registrada por») y cada compra en sus partes (tipo, parte, fecha, monto en su columna, avisos y, en «Total», fija a
 * la derecha, el monto con [Marcar pagado]).
 * Una parte marcada en la visita queda como «Pagado el …» (sin sumar) hasta recargar. Con «Mostrar pagados» (E2), lo pagado va en su columna,
 * con su fecha y quién lo marcó.
 */
export function DetallePorProveedor({
  bloque,
  proveedores,
  meses,
  hoy,
  acciones,
  conPagados = false,
}: {
  bloque: BloqueMonedaHojaPagos;
  proveedores: readonly ProveedorHojaAgregado[];
  meses: readonly Mes[];
  hoy: string;
  acciones: AccionesParteHoja;
  /** E2: con «Mostrar pagados», la columna «Pagado» a la izquierda de «Vencido». */
  conPagados?: boolean;
}) {
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const alternar = (k: string) =>
    setAbiertos((a) => {
      const n = new Set(a);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const todos = new Set(proveedores.flatMap((pr) => [`p:${pr.proveedor.id}`, ...pr.compras.map((c) => `c:${c.compra.id}`)]));
  const filas = filasDetalle(proveedores, abiertos);

  const celdas = (f: FilaDetalle): CeldasPorMes | null => (f.tipo === "proveedor" ? f.pr.celdas : f.tipo === "compra" ? f.c.celdas : null);
  const cifras = columnasCifras<FilaDetalle>(meses, conPagados, celdas).map((col) =>
    col.clave === "total"
      ? {
          ...col,
          // La parte lleva en «Total» (fija a la derecha) su monto y su botón [Marcar pagado] / [Desmarcar]: así el botón se ve siempre, sin
          // quedar debajo de la columna fija en una columna «Acciones» aparte (QA 10).
          render: (f: FilaDetalle) =>
            f.tipo === "parte" ? (
              <span className="inline-flex flex-col items-end gap-1">
                {/* Una ya pagada no suma en «Total»: con la columna «Pagado» a la vista, aquí solo va su botón. */}
                {!(conPagados && f.p.pagado) && <MontoParte p={f.p} moneda={bloque.moneda} hoy={hoy} clave="total" />}
                <AccionesParte p={f.p} acciones={acciones} />
              </span>
            ) : (
              col.render(f)
            ),
        }
      : {
          ...col,
          render: (f: FilaDetalle) => {
            if (f.tipo !== "parte") return col.render(f);
            return columnaDeParte(f.p, hoy, meses, conPagados) === col.clave ? <MontoParte p={f.p} moneda={bloque.moneda} hoy={hoy} clave={col.clave as ClaveColumnaPagos} /> : null;
          },
        },
  );
  const columnas: Columna<FilaDetalle>[] = [
    {
      clave: "nombre",
      titulo: "Proveedor › compra › parte",
      fija: true,
      render: (f) => {
        if (f.tipo === "proveedor")
          return (
            <span className="block">
              <BotonPlegar abierto={abiertos.has(f.clave)} onClick={() => alternar(f.clave)} etiqueta={`${f.pr.proveedor.nombre}: ${abiertos.has(f.clave) ? "plegar" : "ver"} sus compras`}>
                {f.pr.proveedor.nombre}
              </BotonPlegar>
              <span className="block pl-5 text-xs text-tinta-suave">
                {plural(f.pr.compras.length, "compra", "compras")}
                {f.pr.proveedor.es_intercompany ? " · intercompany" : ""}
              </span>
            </span>
          );
        if (f.tipo === "compra")
          return (
            <span className="block pl-4" data-compra-hoja={f.c.compra.numero}>
              <BotonPlegar abierto={abiertos.has(f.clave)} onClick={() => alternar(f.clave)} etiqueta={`${f.c.compra.numero}: ${abiertos.has(f.clave) ? "plegar" : "ver"} sus partes`}>
                {rotuloCompraHoja(f.c.compra)}
              </BotonPlegar>
              <span className="block pl-5 text-xs text-tinta-suave">Registrada por {f.c.compra.registrada_por ?? "—"}</span>
              <span className="block pl-5">
                <EnlaceFila href={hrefCompraHoja(f.c.compra.id)} className="text-xs font-medium text-marca-oscura underline underline-offset-2">
                  Ver compra
                </EnlaceFila>
              </span>
            </span>
          );
        const avisos = textoAvisosParte(f.p.avisos);
        const quien = textoQuienMarco(f.p);
        return (
          <span className="block pl-10 text-sm" data-parte-hoja={f.p.id}>
            <span className="block font-medium">{rotuloParteHoja(f.p)}</span>
            <span className="block text-xs text-tinta-suave">Fecha probable {fechaPantalla(f.p.fecha)}</span>
            {quien && <span className="block text-xs text-tinta-suave">{quien}</span>}
            {f.p.nota && <span className="block text-xs text-tinta-suave">{f.p.nota}</span>}
            {avisos !== "" && <span className="block text-xs text-tinta">{avisos}</span>}
          </span>
        );
      },
    },
    ...cifras,
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Detalle por proveedor</h3>
        <div className="flex gap-2">
          <Button tamano="sm" variante="fantasma" onClick={() => setAbiertos(todos)} disabled={proveedores.length === 0}>
            Desplegar todo
          </Button>
          <Button tamano="sm" variante="fantasma" onClick={() => setAbiertos(new Set())} disabled={abiertos.size === 0}>
            Plegar todo
          </Button>
        </div>
      </div>
      <DataTable
        etiqueta={`Detalle por proveedor en ${bloque.moneda}`}
        encabezadoFijo
        columnas={columnas}
        filas={filas}
        claveFila={(f) => f.clave}
        claseFila={(f) => (f.tipo === "proveedor" ? "bg-neutro-suave/40" : undefined)}
        vacio="No hay pagos por proveedor con estos filtros."
      />
    </div>
  );
}

/**
 * El monto de una parte en su columna: con dos decimales (lo sin OC emitida, en el tono claro del mes y con su rótulo), o «Pagado el …» si se
 * marcó en la visita (ya no suma).
 */
function MontoParte({ p, moneda, hoy, clave }: { p: PagoHojaApi; moneda: string; hoy: string; clave: ClaveColumnaPagos | "total" }) {
  if (p.pagado) {
    const e = estadoParteHoja(p, hoy);
    if (clave === "pagado")
      return (
        <span className="inline-flex flex-col items-end gap-0.5">
          <span className="num whitespace-nowrap text-tinta-suave">{montoTexto(p.monto)}</span>
          <MontoOriginal p={p} />
          <Badge tono="exito">{e.texto}</Badge>
        </span>
      );
    return (
      <span className="inline-flex flex-col items-end gap-0.5">
        <Badge tono="exito">{e.texto}</Badge>
        <span className="num whitespace-nowrap text-xs text-tinta-suave line-through" aria-label={`${montoTexto(p.monto)} ${moneda}, ya no suma`}>
          {montoTexto(p.monto)}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      {p.compra.firme ? (
        <span className="num whitespace-nowrap">{montoTexto(p.monto)}</span>
      ) : (
        <span data-color-mes={colorDeColumna(clave)} data-sin-oc-emitida="" className="num whitespace-nowrap rounded bg-mes-claro px-1 text-tinta">
          {montoTexto(p.monto)} <span className="text-xs">sin OC emitida</span>
        </span>
      )}
      <MontoOriginal p={p} />
    </span>
  );
}

