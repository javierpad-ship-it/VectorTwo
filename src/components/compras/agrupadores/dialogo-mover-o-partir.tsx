"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { OpcionGrande, OpcionGrandeEnlace } from "@/components/ui/opciones-grandes";
import type { AsignableApi, EmbarqueApi, RespuestaMovimientoApi } from "@/lib/compras/agrupadores/tipos-api";
import { useEmbarque } from "@/lib/compras/agrupadores/use-agrupadores";
import { plural } from "@/lib/formato";
import { DialogoMoverOc } from "./dialogo-mover-oc";
import { DialogoPartir } from "./dialogo-partir";
import { kPrimaParaPartir, puedePartir, RAZON_NO_PARTIR } from "./vista-mover-partir";

export type OpcionMoverOPartir = "mover" | "partir";

/**
 * El selector de «Mover o partir…» (ficha 08m §4.1 y §4.2, decisión 536): un diálogo chico con las opciones grandes, en vez de un menú
 * desplegable (el kit no tiene y la tarjeta es un enlace). «Partir ingreso…» sale deshabilitada, con la razón, si el embarque está recibido.
 * «Abrir el detalle» solo desde la tarjeta (`hrefDetalle`). Con filas marcadas en el detalle, lo dice: las OCs o las líneas llegan elegidas.
 */
export function SelectorMoverOPartir({
  embarque,
  hrefDetalle = null,
  marcadas = 0,
  onElegir,
  onCerrar,
}: {
  embarque: Pick<EmbarqueApi, "codigo" | "estado">;
  hrefDetalle?: string | null;
  /** Asignaciones marcadas en la tabla del detalle (0 = ninguna). */
  marcadas?: number;
  onElegir: (o: OpcionMoverOPartir) => void;
  onCerrar: () => void;
}) {
  const partible = puedePartir(embarque);
  return (
    <Modal
      titulo={`¿Qué quieres hacer con el embarque ${embarque.codigo}?`}
      descripcion={marcadas > 0 ? `Con ${plural(marcadas, "asignación marcada", "asignaciones marcadas")}: llegan elegidas.` : undefined}
      onCerrar={onCerrar}
      ancho="max-w-lg"
      pie={
        <Button variante="secundario" onClick={onCerrar}>
          Cancelar
        </Button>
      }
    >
      <div className="space-y-2" data-selector-mover-partir="">
        <OpcionGrande
          titulo="Mover OC a otro embarque…"
          descripcion={marcadas > 0 ? "Se mueve la OC entera de las filas marcadas, también sus líneas en otros paquetes de este embarque." : "Lleva una o varias OCs enteras, con todo lo que les falta ingresar, a otro embarque."}
          onClick={() => onElegir("mover")}
        />
        <OpcionGrande
          titulo="Partir ingreso…"
          descripcion="Una parte entra al stock más tarde, en este mismo contenedor o en otro."
          onClick={() => onElegir("partir")}
          deshabilitada={!partible}
          razon={RAZON_NO_PARTIR}
        />
        {hrefDetalle && <OpcionGrandeEnlace titulo="Abrir el detalle" descripcion="Ver sus paquetes, sus asignaciones y su línea de tiempo." href={hrefDetalle} />}
      </div>
    </Modal>
  );
}

/**
 * «Mover o partir…» desde la tarjeta de un embarque (§4.1): el selector y, al elegir, la misma lectura del detalle del embarque
 * (`GET /api/compras/embarques/[id]`) y el diálogo que corresponde, sin salir de la lista. Al aplicar, `onAplicado` relee las tarjetas.
 */
export function MoverOPartirDesdeTarjeta({
  embarque,
  hrefDetalle,
  asignables,
  kPrima = null,
  onAplicado,
  onCerrar,
  onRecargar,
}: {
  embarque: EmbarqueApi;
  hrefDetalle: string;
  asignables: readonly AsignableApi[];
  kPrima?: string | null;
  onAplicado: (r: RespuestaMovimientoApi, texto: string) => void | Promise<void>;
  onCerrar: () => void;
  onRecargar: () => void | Promise<void>;
}) {
  const [paso, setPaso] = useState<"selector" | OpcionMoverOPartir>("selector");
  const detalle = useEmbarque(paso === "selector" ? null : embarque.id);
  if (paso === "selector") return <SelectorMoverOPartir embarque={embarque} hrefDetalle={hrefDetalle} onElegir={setPaso} onCerrar={onCerrar} />;

  const datos = detalle.datos?.embarque ?? null;
  if (datos === null) {
    return (
      <Modal titulo={paso === "mover" ? `Mover OC a otro embarque · Embarque ${embarque.codigo}` : `Partir ingreso · Embarque ${embarque.codigo}`} onCerrar={onCerrar} ancho="max-w-lg">
        {detalle.error ? (
          <Alert onReintentar={() => void detalle.recargar()}>{detalle.error}</Alert>
        ) : (
          <p className="py-6 text-center text-sm text-tinta-suave">Cargando el embarque…</p>
        )}
      </Modal>
    );
  }
  const recargar = async () => {
    await Promise.all([detalle.recargar(), onRecargar()]);
  };
  if (paso === "mover") return <DialogoMoverOc embarque={datos} onAplicado={onAplicado} onCerrar={onCerrar} onRecargar={recargar} />;
  return <DialogoPartir embarque={datos} asignables={asignables} kPrima={kPrimaParaPartir(detalle.datos, { k_prima: kPrima })} onAplicado={onAplicado} onCerrar={onCerrar} onRecargar={recargar} />;
}
