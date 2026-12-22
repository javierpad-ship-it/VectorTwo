"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { llegadasDeCompra, montoTexto, simboloMoneda } from "@/lib/compras/pagos";
import { FECHA_MIN_PAGO, MAX_MOTIVO_EVENTO, type Moneda } from "@/lib/compras/tipos";
import type { CompraApi, PagoApi, RespuestaDesmarcarPagoApi, RespuestaGuardarPagosApi, RespuestaMarcarPagoApi } from "@/lib/compras/tipos-api";
import { desmarcarPago, guardarPagos, marcarPago, useAccion, useFichaProveedorPagos } from "@/lib/compras/use-compras";
import { fechaPantalla } from "@/lib/formato";
import { EditorPagos } from "./editor-pagos";
import { borradorInicial, CODIGOS_PAGO_QUE_RELEEN, rotuloParte, validarPagos, valorDeFormaPago, valorDelBorrador } from "./vista-pagos";

/** Lo que vio la persona de una parte: la base lo compara (`409 pago_cambio` si cambió). */
const esperadoDe = (p: Pick<PagoApi, "fecha" | "monto">) => ({ fecha: p.fecha, monto: p.monto });

/** ¿El error dice que lo que se veía ya no es lo vigente? Entonces quien abrió el diálogo relee y avisa (§4.2). */
export const esConflictoPagos = (codigo: string | null | undefined): boolean => codigo !== null && codigo !== undefined && CODIGOS_PAGO_QUE_RELEEN.has(codigo);

/**
 * «Editar forma de pago» / «Completar forma de pago» (ficha 08p, §4.2): el editor de §4.1 dentro del `Modal` del kit (M6), a pantalla completa
 * en el celular. Con la compra fuera de borrador (OC emitida) pide el **motivo** (la base lo exige: `409 motivo_requerido`). Las partes pagadas
 * vienen bloqueadas. Guarda la lista completa con la `pagos_revision` vista; un `409 pagos_cambio` (u otro de «ya no es lo que ves») cierra,
 * relee la compra y avisa (`onConflicto`). El cuadre no bloquea: se guarda igual, con el aviso.
 */
export function DialogoFormaPago({
  compra,
  hoy,
  onGuardado,
  onConflicto,
  onCerrar,
}: {
  compra: CompraApi;
  hoy: string;
  onGuardado: (r: RespuestaGuardarPagosApi) => void | Promise<void>;
  onConflicto: (mensaje: string) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const base = useId();
  const accion = useAccion();
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const ficha = useFichaProveedorPagos(compra.proveedor.id);
  const forma = compra.forma_pago;
  const completar = (compra.pagos ?? []).length === 0;
  const [borrador, setBorrador] = useState(() => borradorInicial(compra.moneda, completar ? null : { pagos: compra.pagos ?? [], con_igv: forma?.con_igv ?? false }));
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(false);
  const pideMotivo = compra.estado !== "borrador";
  const valor = forma ? valorDeFormaPago(forma, compra.lineas.length) : { costo: null, igvPct: null, lineasActivas: compra.lineas.length, lineasSinCosto: 0 };
  const v = validarPagos(borrador, valorDelBorrador(borrador, valor), hoy);
  const errorMotivo = pideMotivo && motivo.trim() === "" ? "Escribe el motivo del cambio: la compra ya tiene la OC emitida." : null;

  // §5.3: las llegadas VIGENTES de la compra (las mismas entregas que mira la API).
  const fechas = { fecha_compra: compra.fecha_compra, llegadas: llegadasDeCompra(compra.lineas.flatMap((l) => l.entregas)) };

  async function guardar() {
    setIntento(true);
    if (accion.ocupado || !v.cuerpo || errorMotivo) return;
    const cuerpo = v.cuerpo;
    const m = motivo.trim();
    const r = await accion.ejecutar(() =>
      guardarPagos(compra.id, { pagos_revision: compra.pagos_revision ?? 0, pagos_con_igv: cuerpo.pagos_con_igv, pagos: [...cuerpo.pagos].map((p) => ({ ...p, nota: p.nota ?? null })), ...(m !== "" ? { motivo: m } : {}) }),
    );
    if (r.ok) {
      await onGuardado(r.valor);
      return;
    }
    if (esConflictoPagos(r.error.codigo)) await onConflicto(r.error.mensaje);
  }

  return (
    <Modal
      titulo={`${completar ? "Completar" : "Editar"} la forma de pago de ${compra.numero}`}
      descripcion={`${compra.proveedor.nombre} · ${compra.moneda}. Fechas y montos a mano: lo que se le gira al proveedor.`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-3xl"
      pantallaCompleta
      pie={
        <>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button className="h-11! sm:h-10!" onClick={() => void guardar()} disabled={accion.ocupado}>
            {accion.ocupado ? "Guardando…" : "Guardar forma de pago"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <EditorPagos
          base={base}
          borrador={borrador}
          onCambiar={setBorrador}
          moneda={compra.moneda}
          valor={valor}
          hoy={hoy}
          fechas={fechas}
          pais={ficha.pais}
          condiciones={ficha.condiciones}
          errores={intento ? v.errores : null}
          confirmar={confirmar}
          deshabilitado={accion.ocupado}
        />
        {pideMotivo && (
          <Field label="Motivo del cambio" obligatorio hint={`La compra ya tiene la OC emitida: queda en el historial (hasta ${MAX_MOTIVO_EVENTO} caracteres).`} error={intento && errorMotivo ? errorMotivo : undefined}>
            <Textarea rows={2} value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} />
          </Field>
        )}
        {intento && v.primerError && <Alert>{v.primerError}</Alert>}
        {accion.error && !esConflictoPagos(accion.error.codigo) && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      </div>
      {dialogoConfirmar}
    </Modal>
  );
}

/** La parte en una línea: «Crédito 2 de 3 · 15-mar-27 · S/ 4,000.00». */
export const textoParteDialogo = (p: PagoApi, moneda: Moneda): string => `${rotuloParte(p)} · ${fechaPantalla(p.fecha)} · ${simboloMoneda(moneda)} ${montoTexto(p.monto)}`;

/**
 * «Marcar pagado» (ficha 08p, §3.4 y §4.2; los cuatro roles, compra con OC emitida): pide la fecha REAL del pago (por defecto hoy, no futura
 * ni anterior a 2020). Manda `esperado` con la fecha y el monto que se vieron; un `409 pago_cambio` relee y avisa (`onConflicto`).
 */
export function DialogoMarcarPago({
  compraId,
  compraNumero,
  moneda,
  pago,
  hoy,
  onHecho,
  onConflicto,
  onCerrar,
}: {
  compraId: string;
  compraNumero: string;
  moneda: Moneda;
  pago: PagoApi;
  hoy: string;
  onHecho: (r: RespuestaMarcarPagoApi) => void | Promise<void>;
  onConflicto: (mensaje: string) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const accion = useAccion();
  const [fecha, setFecha] = useState(hoy);
  const [intento, setIntento] = useState(false);
  const error = !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ? "Escribe la fecha del pago." : fecha > hoy ? "La fecha del pago no puede ser futura." : fecha < FECHA_MIN_PAGO ? "La fecha del pago no puede ser anterior a 2020." : null;

  async function marcar() {
    setIntento(true);
    if (error || accion.ocupado) return;
    const r = await accion.ejecutar(() => marcarPago(compraId, pago.id, { fecha, esperado: esperadoDe(pago) }));
    if (r.ok) {
      await onHecho(r.valor);
      return;
    }
    if (esConflictoPagos(r.error.codigo)) await onConflicto(r.error.mensaje);
  }

  return (
    <Modal
      titulo={`Marcar pagado · ${compraNumero}`}
      descripcion={textoParteDialogo(pago, moneda)}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-md"
      pie={
        <>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Volver
          </Button>
          <Button className="h-11! sm:h-10!" onClick={() => void marcar()} disabled={accion.ocupado}>
            {accion.ocupado ? "Marcando…" : "Marcar pagado"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Fecha real del pago" obligatorio hint="Por defecto hoy; no puede ser futura." error={intento && error ? error : undefined}>
          <Input type="date" value={fecha} max={hoy} min={FECHA_MIN_PAGO} onChange={(e) => setFecha(e.target.value)} />
        </Field>
        <p className="text-xs text-tinta-suave">Una parte pagada ya no se cambia ni se quita; solo admin, planner o gerente pueden quitar la marca, con motivo.</p>
        {accion.error && !esConflictoPagos(accion.error.codigo) && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      </div>
    </Modal>
  );
}

/**
 * «Desmarcar» (ficha 08p, §3.5; admin, planner y gerente de compras): pide el motivo (1 a 300) y una confirmación, porque la parte vuelve a
 * contar como por pagar. Un `409 pago_cambio` o `no_pagado` relee y avisa (`onConflicto`).
 */
export function DialogoDesmarcarPago({
  compraId,
  compraNumero,
  moneda,
  pago,
  onHecho,
  onConflicto,
  onCerrar,
}: {
  compraId: string;
  compraNumero: string;
  moneda: Moneda;
  pago: PagoApi;
  onHecho: (r: RespuestaDesmarcarPagoApi) => void | Promise<void>;
  onConflicto: (mensaje: string) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const accion = useAccion();
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(false);
  const error = motivo.trim() === "" ? "Escribe el motivo para quitar la marca de pagado." : null;

  async function desmarcar() {
    setIntento(true);
    if (error || accion.ocupado) return;
    if (!(await confirmar({ titulo: "Quitar la marca de pagado", mensaje: `${textoParteDialogo(pago, moneda)} vuelve a contar como por pagar. Queda en el historial con el motivo.`, confirmar: "Desmarcar" }))) return;
    const r = await accion.ejecutar(() => desmarcarPago(compraId, pago.id, { motivo: motivo.trim(), esperado: esperadoDe(pago) }));
    if (r.ok) {
      await onHecho(r.valor);
      return;
    }
    if (esConflictoPagos(r.error.codigo)) await onConflicto(r.error.mensaje);
  }

  return (
    <Modal
      titulo={`Quitar la marca de pagado · ${compraNumero}`}
      descripcion={`${textoParteDialogo(pago, moneda)}${pago.pagado ? ` · pagado el ${fechaPantalla(pago.pagado.el)}` : ""}`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-md"
      pie={
        <>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Volver
          </Button>
          <Button variante="peligro" className="h-11! sm:h-10!" onClick={() => void desmarcar()} disabled={accion.ocupado}>
            {accion.ocupado ? "Quitando…" : "Desmarcar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Motivo" obligatorio hint={`Queda en el historial (hasta ${MAX_MOTIVO_EVENTO} caracteres).`} error={intento && error ? error : undefined}>
          <Textarea rows={3} value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} />
        </Field>
        {accion.error && !esConflictoPagos(accion.error.codigo) && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      </div>
      {dialogoConfirmar}
    </Modal>
  );
}
