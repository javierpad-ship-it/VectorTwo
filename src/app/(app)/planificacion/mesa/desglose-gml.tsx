"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { formatearDecimal } from "@/lib/formato";
import type { LaminaDetalleApi } from "@/lib/mesa/tipos-api";
import { u } from "./vista";
import {
  cambiarOrdenDesglose,
  filasDesglose,
  filtrarDesglose,
  ORDEN_DESGLOSE_DEFECTO,
  ordenarDesglose,
  otrasConAjustes,
  partesDialogoLaminaPropia,
  textoMotivoLaminaPropia,
  textoParteDesglose,
  textosDialogoLaminaPropia,
  textoVentaAnio,
  totalDesglose,
  UMBRAL_LAMINA_PROPIA,
  type FilaDesglose,
  type OrdenDesglose,
} from "./vista-composicion";
import { comportamientoDesplazamiento } from "@/components/ui/traer-a-la-vista";

const NUM = "text-right font-mono tabular-nums";
const pct = (x: number | null): string => (x === null ? "—" : `${formatearDecimal(x * 100, 1)} %`);

/**
 * Desglose por GML de una «Otras» (ficha E1c §4.4 punto 2): venta `Y−1` y `Y` ene–`k'`, Claudio y Vector2 de `Y+1`, parte del total y `Y+1` u, con
 * filtro de texto, «Solo los que venden ≥ 500 u», orden por columna (por defecto venta `Y−1` descendente) y fila Total. Los GML que vienen de la
 * búsqueda (`&gml=`) salen resaltados (`aria-current`) y desplazados a la vista. Cada fila ofrece «Darle lámina propia» (admin y planner).
 */
export function DesgloseGml({
  d,
  anio,
  kPrima,
  resaltados,
  ocupado,
  onLaminaPropia,
}: {
  d: LaminaDetalleApi;
  anio: number;
  kPrima: string | null;
  resaltados: ReadonlySet<string>;
  ocupado: boolean;
  onLaminaPropia: (fila: FilaDesglose) => void;
}) {
  const [texto, setTexto] = useState("");
  const [soloUmbral, setSoloUmbral] = useState(false);
  const [orden, setOrden] = useState<OrdenDesglose>(ORDEN_DESGLOSE_DEFECTO);
  const todas = useMemo(() => filasDesglose(d), [d]);
  const filas = useMemo(() => ordenarDesglose(filtrarDesglose(todas, texto, soloUmbral, resaltados), orden), [todas, texto, soloUmbral, resaltados, orden]);
  const total = totalDesglose(todas);
  const rotuloParte = textoParteDesglose(d);
  const caja = useRef<HTMLDivElement>(null);

  // El GML que viene de la búsqueda se desplaza a la vista (sin estado: solo el DOM).
  const claveResaltados = [...resaltados].sort().join(",");
  useEffect(() => {
    if (claveResaltados === "") return;
    caja.current?.querySelector('tr[aria-current="true"]')?.scrollIntoView({ block: "center", behavior: comportamientoDesplazamiento() });
  }, [claveResaltados, d.id]);

  const ventaAnio = textoVentaAnio(anio, kPrima);
  return (
    <div className="space-y-3" ref={caja}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Filtrar por mundo o línea" className="w-full max-w-xs">
          <Input className="h-11" type="search" value={texto} maxLength={80} onChange={(e) => setTexto(e.target.value)} />
        </Field>
        <Switch checked={soloUmbral} onChange={setSoloUmbral} label={`Solo los que venden ≥ ${u(UMBRAL_LAMINA_PROPIA)} u`} />
      </div>
      <DataTable
        etiqueta="Desglose por GML"
        ordenActual={orden}
        onOrdenar={(c) => setOrden((o) => cambiarOrdenDesglose(o, c))}
        filaActual={(f) => resaltados.has(f.gml_id)}
        claseFila={(f) => (resaltados.has(f.gml_id) ? "bg-marca-suave" : undefined)}
        columnas={[
          {
            clave: "nombre",
            titulo: "GML",
            ordenable: true,
            className: "sticky left-0 z-10 bg-superficie min-w-44",
            render: (f) => (
              <span className={`flex flex-wrap items-center gap-1 ${f.activo ? "" : "text-tinta-suave line-through"}`}>
                <span className="font-medium">{f.nombre}</span>
                {f.rol === "mal_clasificado" && <Badge tono="aviso">mal clasificado</Badge>}
              </span>
            ),
          },
          { clave: "venta_anterior", titulo: String(anio - 1), ordenable: true, className: NUM, render: (f) => u(f.venta[0]) },
          { clave: "venta_anio", titulo: ventaAnio, ordenable: true, className: NUM, render: (f) => u(f.venta[1]) },
          { clave: "claudio", titulo: `Motor ${anio + 1}`, ordenable: true, className: NUM, render: (f) => u(f.claudio_siguiente) },
          { clave: "vector2", titulo: `Vector2 ${anio + 1}`, ordenable: true, className: NUM, render: (f) => u(f.vector2_siguiente) },
          { clave: "parte", titulo: "Parte del total", ordenable: true, className: NUM, render: (f) => pct(f.parte) },
          { clave: "unidades", titulo: `${anio + 1} u`, ordenable: true, className: NUM, render: (f) => u(f.unidades_siguiente) },
          {
            clave: "accion",
            titulo: "Acción",
            render: (f) => {
              const motivo = textoMotivoLaminaPropia(f.lamina_propia, d.titulo);
              if (f.lamina_propia.motivo === "no_es_otras") return <span className="text-tinta-suave">—</span>;
              return (
                <span className="flex min-w-40 flex-col gap-1">
                  <Button variante="secundario" tamano="sm" className="h-11! md:h-8!" disabled={ocupado || !f.lamina_propia.puede} title={motivo ?? undefined} aria-label={`Darle lámina propia a ${f.nombre}`} onClick={() => onLaminaPropia(f)}>
                    Darle lámina propia
                  </Button>
                  {motivo && f.lamina_propia.motivo !== "solo_lectura" && <span className="text-xs text-tinta-suave">{motivo}</span>}
                </span>
              );
            },
          },
        ]}
        filas={filas}
        claveFila={(f) => f.gml_id}
        vacio="Ningún GML cumple el filtro."
      />
      <p className="font-mono text-xs tabular-nums text-tinta">
        Total ({todas.length} GML): {anio - 1} {u(total.venta[0])} · {ventaAnio} {u(total.venta[1])}
        {` · Motor ${u(total.claudio_siguiente)} · Vector2 ${u(total.vector2_siguiente)} · ${anio + 1} u ${u(total.unidades_siguiente)}`}
      </p>
      {rotuloParte && <p className="text-xs text-tinta-suave">{rotuloParte}</p>}
    </div>
  );
}

/**
 * Confirmación de «Darle lámina propia» (§4.4 punto 3). Si la «Otras» tiene ajustes guardados en el año, lo dice y se envía `confirmo_ajustes`.
 * No se abre con aprobación vigente (el botón ya sale deshabilitado con «Retira primero la aprobación…»).
 */
export function DialogoLaminaPropia({
  d,
  fila,
  ocupado,
  error,
  onConfirmar,
  onCancelar,
  onRetirarAprobacion,
}: {
  d: LaminaDetalleApi;
  fila: FilaDesglose;
  ocupado: boolean;
  error: string | null;
  onConfirmar: (confirmoAjustes: boolean) => void;
  onCancelar: () => void;
  onRetirarAprobacion: (() => void) | null;
}) {
  const motivo = textoMotivoLaminaPropia(fila.lamina_propia, d.titulo);
  const parrafos = textosDialogoLaminaPropia(d, fila);
  const partes = partesDialogoLaminaPropia(d, fila);
  return (
    <Modal
      titulo={`Darle lámina propia · ${fila.nombre}`}
      ancho="max-w-lg"
      cerrable={!ocupado}
      onCerrar={onCancelar}
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5!" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button className="h-11! px-5!" onClick={() => onConfirmar(otrasConAjustes(d))} disabled={ocupado || !fila.lamina_propia.puede}>
            {ocupado ? "Creando…" : "Darle lámina propia"}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-tinta">
        {motivo ? (
          <Alert tono="aviso">
            <span className="block">{motivo}</span>
            {fila.lamina_propia.motivo === "otras_aprobada" && onRetirarAprobacion && (
              <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onRetirarAprobacion}>
                Retirar aprobación
              </Button>
            )}
          </Alert>
        ) : (
          <>
            <p>
              Se crea {partes.id ? "la lámina " : "una lámina propia "}
              {partes.id && <strong className="font-mono">{partes.id}</strong>} {partes.detalle} con este GML y se quita de {partes.otras}. La nueva lámina queda <strong>pendiente</strong>: decide su
              objetivo en la mesa.
            </p>
            {parrafos.slice(1).map((t, i) => (
              <p key={i} className="rounded-lg border border-borde bg-neutro-suave p-3">
                {t}
              </p>
            ))}
          </>
        )}
        {error && <Alert tono="alerta">{error}</Alert>}
      </div>
    </Modal>
  );
}
