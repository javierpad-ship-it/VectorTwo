"use client";

import { useId, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_MOTIVO_EVENTO } from "@/lib/compras/tipos";
import type { CompraApi, LineaCompraApi, RespuestaEdicionApi } from "@/lib/compras/tipos-api";
import { agregarLinea, editarLinea, quitarLinea, useAccion } from "@/lib/compras/use-compras";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { DialogoLinea } from "./formulario-linea";
import { borradorDeLinea, errorMotivo, limitesDeLinea, lineaVacia, mesPorDefecto, razonNoQuitar, textoConfirmarQuitarLinea, type CatalogoCaptura } from "./vista-captura";

/**
 * «+ Agregar línea» y «Editar» una línea desde el detalle de una compra guardada (ficha 08g §4.2): el formulario de §4.3 en un `Modal`, con
 * la revisión vista y, si la compra no es borrador, el **Motivo***. Una línea con ingresos no baja de lo recibido; una entrega en un embarque
 * conserva su mes y no baja de lo asignado. Con `409 compra_cambio` ofrece «Recargar». Al editar, la descripción y el modelo siguen por su
 * propio editor de la ficha (08c), no por aquí.
 */
export function DialogoLineaCompra({
  compra,
  linea,
  numero,
  catalogo,
  onHecho,
  onRecargar,
  onCerrar,
}: {
  compra: CompraApi;
  /** La línea a editar, o `null` para agregar una nueva. */
  linea: LineaCompraApi | null;
  numero: number;
  catalogo: CatalogoCaptura;
  onHecho: (respuesta: RespuestaEdicionApi, texto: string) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const accion = useAccion();
  const [inicial] = useState(() => (linea ? borradorDeLinea(linea, catalogo.nodos) : null) ?? lineaVacia(mesPorDefecto(compra.fecha_compra)));
  const nueva = linea === null;
  return (
    <DialogoLinea
      titulo={nueva ? `Agregar línea a ${compra.numero}` : `Editar línea ${numero} de ${compra.numero}`}
      inicial={inicial}
      catalogo={catalogo}
      moneda={compra.moneda}
      fechaCompra={compra.fecha_compra}
      nueva={nueva}
      limites={linea ? limitesDeLinea(linea, compra) : undefined}
      pideMotivo={compra.estado !== "borrador"}
      ocupado={accion.ocupado}
      error={
        accion.error && (
          <AlertaErrorCompra
            error={accion.error}
            onCerrar={accion.limpiar}
            onRecargar={async () => {
              await onRecargar();
              onCerrar();
            }}
          />
        )
      }
      onGuardar={async (cuerpoLinea, _b, motivo) => {
        const cuerpo = { revision: compra.revision, linea: cuerpoLinea, ...(motivo ? { motivo } : {}) };
        const r = await accion.ejecutar(() => (linea ? editarLinea(compra.id, linea.id, cuerpo) : agregarLinea(compra.id, cuerpo)));
        if (r.ok) await onHecho(r.valor, nueva ? `Línea agregada a ${compra.numero}. Queda en el historial.` : `Línea ${numero} de ${compra.numero} guardada. Queda en el historial.`);
      }}
      onCerrar={onCerrar}
    />
  );
}

/**
 * «Quitar» una línea (ficha 08g §4.2): la confirmación del kit con lo que pasa («Deja de contar en el flujo. Queda en el historial.») y, si
 * la compra no es borrador, el **Motivo***. La línea se desactiva, nunca se borra. Si tiene ingresos o va en un embarque, no se abre: el
 * botón del detalle aparece deshabilitado con la razón (`razonNoQuitar`).
 */
export function DialogoQuitarLinea({
  compra,
  linea,
  numero,
  onHecho,
  onRecargar,
  onCerrar,
}: {
  compra: CompraApi;
  linea: LineaCompraApi;
  numero: number;
  onHecho: (respuesta: RespuestaEdicionApi, texto: string) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const idForm = useId();
  const accion = useAccion();
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(false);
  const pideMotivo = compra.estado !== "borrador";
  const error = errorMotivo(compra.estado, motivo);
  const razon = razonNoQuitar(linea, compra);

  async function quitar(e: FormEvent) {
    e.preventDefault();
    if (accion.ocupado || razon) return;
    setIntento(true);
    if (error) return;
    const r = await accion.ejecutar(() => quitarLinea(compra.id, linea.id, compra.revision, motivo.trim() === "" ? null : motivo.trim()));
    if (r.ok) await onHecho(r.valor, `Línea ${numero} quitada de ${compra.numero}: deja de contar en el flujo. Queda en el historial.`);
  }

  return (
    <Modal
      titulo={`Quitar la línea ${numero}`}
      ancho="max-w-md"
      cerrable={!accion.ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5!" onClick={onCerrar} disabled={accion.ocupado}>
            Volver
          </Button>
          <Button type="submit" form={idForm} variante="peligro" className="h-11! px-5!" disabled={accion.ocupado || razon !== null}>
            {accion.ocupado ? "Quitando…" : "Quitar línea"}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={(e) => void quitar(e)} className="space-y-4" noValidate>
        {accion.error && (
          <AlertaErrorCompra
            error={accion.error}
            onCerrar={accion.limpiar}
            onRecargar={async () => {
              await onRecargar();
              onCerrar();
            }}
          />
        )}
        <p className="text-sm text-tinta">{textoConfirmarQuitarLinea(numero, linea)}</p>
        {razon && <Alert>{razon}</Alert>}
        {pideMotivo && (
          <Field label="Motivo*" hint={`La compra ya está confirmada: queda en el historial (hasta ${MAX_MOTIVO_EVENTO} caracteres).`} error={intento ? (error ?? undefined) : undefined}>
            <Input className="h-11 sm:h-10" value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} />
          </Field>
        )}
      </form>
    </Modal>
  );
}
