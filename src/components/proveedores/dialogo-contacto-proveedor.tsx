"use client";

import { useState } from "react";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { ProveedorDetalleApi, ProveedorFichaApi } from "@/lib/proveedores/tipos-api";
import { FormularioProveedor } from "./formulario-proveedor";

/**
 * «Completar contacto» (ficha 08k §4.1, decisión 511): EL único camino para destrabar una compra cuyo proveedor no tiene un contacto con
 * teléfono y correo, en todos los anchos y sin salir de la pantalla ni de la app instalada (nada de otra pestaña ni de `?proveedor=`). Lee la
 * ficha con `GET /api/compras/proveedores/[id]` y monta el formulario completo de siempre (`FormularioProveedor`, con `exigirContactoCompras`):
 * guarda con su `PATCH` (ficha, contactos y `revision`), con sus validaciones, el país si falta y `409 proveedor_cambio` con «Recargar». A
 * pantalla completa en el celular y montado en `<body>` (se abre también desde dentro de otros formularios).
 *
 * `onGuardado` recibe la ficha nueva; quien lo abrió recomprueba con UNA petición (recarga la compra, la vista previa, los proveedores o la
 * previsualización) y cierra. Mientras tanto «Guardar» sigue en «Guardando…». `focoAlCerrar`: el control que estaba bloqueado, adonde va el
 * foco si el botón que abrió el diálogo ya no está (el aviso desaparece al completarse el contacto).
 */
export function DialogoContactoProveedor({
  proveedor,
  onCerrar,
  onGuardado,
  focoAlCerrar,
}: {
  proveedor: { id: string; nombre: string };
  onCerrar: () => void;
  onGuardado: (ficha: ProveedorFichaApi) => void | Promise<void>;
  focoAlCerrar?: () => HTMLElement | null | undefined;
}) {
  const lectura = useLectura<ProveedorDetalleApi>(`/api/compras/proveedores/${encodeURIComponent(proveedor.id)}`);
  // El botón que abrió el diálogo: el `Modal` del formulario se monta después del de «Cargando…» y no lo ve como su abridor.
  const [abridor] = useState<Element | null>(() => (typeof document === "undefined" ? null : document.activeElement));
  const alCerrar = () => (abridor instanceof HTMLElement && abridor.isConnected ? abridor : (focoAlCerrar?.() ?? null));
  const ficha = lectura.datos;

  if (ficha) {
    return (
      <FormularioProveedor
        ficha={ficha}
        puedeIntercompany={ficha.puede.cambiar_intercompany}
        puertosSugeridos={ficha.puerto_embarque ? [ficha.puerto_embarque] : []}
        exigirContactoCompras
        enPortal
        focoAlCerrar={alCerrar}
        onCerrar={onCerrar}
        onGuardado={onGuardado}
      />
    );
  }

  return (
    <Modal
      titulo={`${proveedor.nombre} · contacto para compras`}
      onCerrar={onCerrar}
      pantallaCompleta
      enPortal
      focoAlCerrar={alCerrar}
      pie={
        <Button variante="secundario" onClick={onCerrar}>
          Cancelar
        </Button>
      }
    >
      {lectura.error ? (
        <Alert onReintentar={() => void lectura.recargar()}>{lectura.error}</Alert>
      ) : (
        <p className="py-6 text-center text-sm text-tinta-suave" aria-live="polite">
          Cargando la ficha de {proveedor.nombre}…
        </p>
      )}
    </Modal>
  );
}
