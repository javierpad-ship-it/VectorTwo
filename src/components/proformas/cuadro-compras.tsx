"use client";

import { memo, useMemo } from "react";
import { unidades } from "@/components/compras/formato";
import { clasesBoton } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { formatearNumero } from "@/lib/formato";
import type { Cifras, ProformaAgregada } from "@/lib/proformas/tipos-api";
import { AvisoFilasAbajo, Cifra, MarcoTabla } from "./marco-tabla";
import { useLugarCuadro } from "./use-lugar-cuadro";
import { AYUDA_TOTAL, FILAS_TABLA_ENTERA, filasCuadro, hrefProformas, importe, parametrosDeLineas, type AgruparProformas, type FilaCuadro, type ParametrosProformas } from "./vista-proformas";

/** Abrir otra vista de la misma pantalla sin volver a pedirla al servidor. */
export type IrA = (p: ParametrosProformas) => void;

/**
 * [Ver líneas] de una fila del cuadro: la interna con ese viaje y ese proveedor, y los filtros puestos. Es un enlace de verdad (se puede abrir en
 * otra pestaña); el clic normal solo cambia la URL, porque las líneas ya están leídas.
 */
export function EnlaceLineas({ fila, de, parametros, onIr, boton = false }: { fila: FilaCuadro; /** El grupo que la contiene, para el nombre accesible. */ de?: string; parametros: ParametrosProformas; onIr: IrA; boton?: boolean }) {
  const destino = parametrosDeLineas(parametros, fila.destino);
  return (
    <EnlaceFila
      href={hrefProformas(destino)}
      onNavigate={(e) => {
        e.preventDefault();
        onIr(destino);
      }}
      aria-label={`Ver líneas de ${fila.nombre}${de ? `, ${de}` : ""}`}
      className={
        boton
          ? clasesBoton({ variante: "secundario", tamano: "sm", className: "whitespace-nowrap" })
          : "inline-flex items-center whitespace-nowrap text-xs font-medium text-marca-oscura underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-marca tactil:min-h-11"
      }
    >
      Ver líneas
    </EnlaceFila>
  );
}

const ENCABEZADO_PROVEEDORES = (
  <span className="relative">
    <span aria-hidden="true">Prov.</span>
    <span className="sr-only">Proveedores</span>
  </span>
);

type Renglon = { fila: FilaCuadro; padre: FilaCuadro | null };

/** Las columnas de cifras (§5.2). «Proveedores» solo al agrupar por viaje; «Líneas sin costo», solo si las hay. */
function columnasCifras(total: Cifras, porViaje: boolean): Columna<Renglon>[] {
  const numero = (clave: string, titulo: string, de: (c: Cifras) => number): Columna<Renglon> => ({
    clave,
    titulo,
    className: "text-right",
    render: ({ fila }) => <Cifra clave={clave}>{formatearNumero(de(fila.cifras))}</Cifra>,
    pie: <Cifra clave={clave}>{formatearNumero(de(total))}</Cifra>,
  });
  const moneda = (id: "USD" | "PEN", titulo: string): Columna<Renglon> => ({
    clave: id,
    titulo,
    ayuda: AYUDA_TOTAL,
    className: "text-right whitespace-nowrap",
    render: ({ fila }) => <Cifra clave={id}>{importe(fila.cifras.importe[id])}</Cifra>,
    pie: <Cifra clave={id}>{importe(total.importe[id])}</Cifra>,
  });
  const sinOc = (c: Cifras) => <Cifra clave="sin_oc">{c.sin_oc.lineas === 0 ? "—" : unidades(c.sin_oc.unidades)}</Cifra>;
  return [
    numero("compras", "Compras", (c) => c.compras),
    // Abreviado para que los dos totales se vean sin desplazar a 1024 px.
    ...(porViaje ? [{ ...numero("proveedores", "Proveedores", (c) => c.proveedores), encabezado: ENCABEZADO_PROVEEDORES }] : []),
    numero("lineas", "Líneas", (c) => c.lineas),
    numero("unidades", "Unidades", (c) => c.unidades),
    moneda("USD", "Total US$"),
    moneda("PEN", "Total S/"),
    { clave: "sin_oc", titulo: "Unidades sin OC", className: "text-right", render: ({ fila }) => sinOc(fila.cifras), pie: sinOc(total) },
    ...(total.lineas_sin_costo > 0 ? [numero("sin_costo", "Líneas sin costo", (c) => c.lineas_sin_costo)] : []),
  ];
}

/**
 * El cuadro de Compras por viaje en PC (ficha 08q §5.2): una fila por viaje o por proveedor, que se abre en su reparto, y el pie con el total de
 * lo filtrado. Las cifras ya vienen sumadas de `agregarProforma`.
 */
export const CuadroCompras = memo(function CuadroCompras({ agregada, agrupar, parametros, onIr }: { agregada: ProformaAgregada; agrupar: AgruparProformas; parametros: ParametrosProformas; onIr: IrA }) {
  const { marco, abiertas, alternar, ir } = useLugarCuadro(onIr);
  const grupos = useMemo(() => filasCuadro(agregada, agrupar), [agregada, agrupar]);
  const porViaje = agrupar === "viaje";
  // Se decide por los grupos y no por los renglones: abrir uno no cambia la tabla de forma bajo el puntero.
  const larga = grupos.length > FILAS_TABLA_ENTERA;
  const renglones = grupos.flatMap((g): Renglon[] => [{ fila: g, padre: null }, ...(abiertas.has(g.clave) ? g.hijos.map((h) => ({ fila: h, padre: g })) : [])]);

  const columnas: Columna<Renglon>[] = [
    {
      clave: "nombre",
      titulo: porViaje ? "Viaje › proveedor" : "Proveedor › viaje",
      fija: true,
      pie: larga ? (
        <>
          Total
          <AvisoFilasAbajo />
        </>
      ) : (
        "Total"
      ),
      render: ({ fila, padre }) => {
        if (padre !== null)
          return (
            <span className="block min-w-32 pl-5" data-fila-cuadro={fila.clave}>
              <span className="block">{fila.nombre}</span>
              <EnlaceLineas fila={fila} de={padre.nombre} parametros={parametros} onIr={ir} />
            </span>
          );
        const abierta = abiertas.has(fila.clave);
        return (
          <span className="block min-w-32" data-fila-cuadro={fila.clave}>
            <button
              type="button"
              aria-expanded={abierta}
              aria-label={`${fila.nombre}: ${abierta ? "ocultar" : "ver"} ${porViaje ? "sus proveedores" : "sus viajes"}`}
              onClick={() => alternar(fila.clave)}
              className="inline-flex min-h-6 items-start gap-1.5 text-left font-medium text-tinta hover:text-marca-oscura focus-visible:outline-2 focus-visible:outline-marca tactil:min-h-11 tactil:items-center"
            >
              <span aria-hidden="true" className="text-tinta-suave">
                {abierta ? "▾" : "▸"}
              </span>
              <span>{fila.nombre}</span>
            </button>
            <span className="block pl-5">
              <EnlaceLineas fila={fila} parametros={parametros} onIr={ir} />
            </span>
          </span>
        );
      },
    },
    ...columnasCifras(agregada.total, porViaje),
  ];

  return (
    <MarcoTabla larga={larga} claves={columnas.map((c) => c.clave).join(" ")} marco={marco}>
      <DataTable
        etiqueta={porViaje ? "Compras por viaje" : "Compras por proveedor"}
        encabezadoFijo
        columnas={columnas}
        filas={renglones}
        claveFila={(r) => r.fila.clave}
        claseFila={(r) => (r.padre === null ? undefined : "bg-neutro-suave/40")}
      />
    </MarcoTabla>
  );
});
