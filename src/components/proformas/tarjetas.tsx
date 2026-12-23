"use client";

import { memo, useId, useMemo, useState, type ReactNode } from "react";
import { dinero, unidades } from "@/components/compras/formato";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/formato";
import type { Cifras, FilaProformaApi, ProformaAgregada } from "@/lib/proformas/tipos-api";
import { EnlaceLineas, type IrA } from "./cuadro-compras";
import { CompraDeLinea, FotoLinea, LlegadaLinea } from "./tabla-interna";
import { useLugarCuadro } from "./use-lugar-cuadro";
import {
  costoRegistrado,
  ETIQUETA_TALLAS_PROFORMA,
  filasCuadro,
  importe,
  MONEDAS_PROFORMA,
  rotuloViaje,
  textoArbol,
  textoDescripcion,
  textoSinCosto,
  textoSinOc,
  tituloLinea,
  type AgruparProformas,
  type FilaCuadro,
  type ParametrosProformas,
} from "./vista-proformas";

/** Celular (ficha 08q §5.5): tarjetas en lugar de tablas, sin desplazar de lado y con controles de 44 px. */
const CLASE_TARJETA = "min-w-0 rounded-xl border border-borde bg-superficie p-3 shadow-sm";

function Renglon({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-tinta-suave">{titulo}</dt>
      <dd className="min-w-0 text-right wrap-anywhere">{children}</dd>
    </div>
  );
}

/** Tamaño y totales de una fila del cuadro: cada moneda en su renglón. */
function CifrasTarjeta({ c, conProveedores }: { c: Cifras; conProveedores: boolean }) {
  const sinCosto = textoSinCosto(c.lineas_sin_costo);
  const tamano = [plural(c.compras, "compra", "compras"), conProveedores ? plural(c.proveedores, "proveedor", "proveedores") : null, plural(c.lineas, "línea", "líneas"), `${unidades(c.unidades)} u`];
  return (
    <>
      <p className="num text-xs text-tinta-suave">{tamano.filter(Boolean).join(" · ")}</p>
      <dl className="mt-1 space-y-0.5 text-sm">
        {MONEDAS_PROFORMA.map((m) => (
          <Renglon key={m.id} titulo={m.titulo}>
            <span className="num font-medium">{importe(c.importe[m.id])}</span>
          </Renglon>
        ))}
        {c.sin_oc.lineas > 0 && (
          <Renglon titulo="De ello, sin OC">
            <span className="num">{textoSinOc(c.sin_oc)}</span>
          </Renglon>
        )}
      </dl>
      {sinCosto !== null && <p className="mt-0.5 text-xs text-tinta-suave">{sinCosto}</p>}
    </>
  );
}

function TarjetaGrupo({ g, agrupar, parametros, onIr, abierta, onAlternar }: { g: FilaCuadro; agrupar: AgruparProformas; parametros: ParametrosProformas; onIr: IrA; abierta: boolean; onAlternar: () => void }) {
  const id = useId();
  return (
    <li className={CLASE_TARJETA} data-tarjeta-grupo={g.clave}>
      <h3 className="text-base font-semibold wrap-anywhere">{g.nombre}</h3>
      <CifrasTarjeta c={g.cifras} conProveedores={agrupar === "viaje"} />
      <div className="mt-2 flex flex-wrap gap-2">
        <EnlaceLineas fila={g} parametros={parametros} onIr={onIr} boton />
        <Button variante="fantasma" tamano="sm" aria-expanded={abierta} aria-controls={id} aria-label={`${g.nombre}, ${agrupar === "viaje" ? "por proveedor" : "por viaje"}`} onClick={onAlternar}>
          {agrupar === "viaje" ? "Por proveedor" : "Por viaje"}
          <span aria-hidden="true">{abierta ? "▴" : "▾"}</span>
        </Button>
      </div>
      <ul id={id} hidden={!abierta} className="mt-2 divide-y divide-borde border-t border-borde">
        {abierta &&
          g.hijos.map((h) => (
            <li key={h.clave} className="py-2">
              <p className="text-sm font-medium wrap-anywhere">{h.nombre}</p>
              <CifrasTarjeta c={h.cifras} conProveedores={false} />
              <EnlaceLineas fila={h} de={g.nombre} parametros={parametros} onIr={onIr} />
            </li>
          ))}
      </ul>
    </li>
  );
}

/** Una tarjeta por viaje o por proveedor, con su reparto plegado. */
export const TarjetasCuadro = memo(function TarjetasCuadro({ agregada, agrupar, parametros, onIr }: { agregada: ProformaAgregada; agrupar: AgruparProformas; parametros: ParametrosProformas; onIr: IrA }) {
  const grupos = useMemo(() => filasCuadro(agregada, agrupar), [agregada, agrupar]);
  const { marco, abiertas, alternar, ir } = useLugarCuadro(onIr);
  return (
    <div ref={marco}>
      <ul className="space-y-3" aria-label={agrupar === "viaje" ? "Compras por viaje" : "Compras por proveedor"}>
        {grupos.map((g) => (
          <TarjetaGrupo key={g.clave} g={g} agrupar={agrupar} parametros={parametros} onIr={ir} abierta={abiertas.has(g.clave)} onAlternar={() => alternar(g.clave)} />
        ))}
      </ul>
    </div>
  );
});

const TarjetaLinea = memo(function TarjetaLinea({ f }: { f: FilaProformaApi }) {
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  const descripcion = textoDescripcion(f);
  return (
    <li className={CLASE_TARJETA} data-tarjeta-linea={f.linea_id}>
      <div className="flex gap-3">
        <FotoLinea f={f} className="h-16 w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold wrap-anywhere">{tituloLinea(f)}</h3>
          {descripcion !== null && <p className="text-sm wrap-anywhere">{descripcion}</p>}
          <p className="text-sm text-tinta-suave wrap-anywhere">{[f.proveedor.nombre, f.marca].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="num text-sm">
          {unidades(f.unidades)} u · <span className="font-semibold">{f.total === null ? "Sin costo" : dinero(f.moneda, f.total)}</span>
        </p>
        <Button variante="fantasma" tamano="sm" aria-expanded={abierta} aria-controls={id} aria-label={`${abierta ? "Ver menos" : "Ver más"} de ${tituloLinea(f)}, ${f.proveedor.nombre}, ${f.compra.numero}`} onClick={() => setAbierta((a) => !a)}>
          {abierta ? "Ver menos" : "Ver más"}
        </Button>
      </div>
      <dl id={id} hidden={!abierta} className="mt-2 space-y-1 border-t border-borde pt-2 text-sm">
        {abierta && (
          <>
            <Renglon titulo="Costo registrado">
              <span className="num">{costoRegistrado(f)}</span>
            </Renglon>
            <Renglon titulo="Compra">
              <CompraDeLinea f={f} />
            </Renglon>
            <Renglon titulo="Viaje">{rotuloViaje(f.viaje)}</Renglon>
            <Renglon titulo="Producto">{textoArbol(f)}</Renglon>
            <Renglon titulo="Agrupación de marca">{f.agrupacion_marca ?? "—"}</Renglon>
            <Renglon titulo="Tallas">{ETIQUETA_TALLAS_PROFORMA[f.tallas]}</Renglon>
            <Renglon titulo="Llegada">
              <LlegadaLinea f={f} />
            </Renglon>
          </>
        )}
      </dl>
    </li>
  );
});

/** Una tarjeta por línea de la interna; el título es género y línea. */
export const TarjetasInterna = memo(function TarjetasInterna({ agregada, limite }: { agregada: ProformaAgregada; limite: number }) {
  return (
    <ul className="space-y-3" aria-label="Líneas de la proforma interna">
      {agregada.filas.slice(0, limite).map((f) => (
        <TarjetaLinea key={f.linea_id} f={f} />
      ))}
    </ul>
  );
});
