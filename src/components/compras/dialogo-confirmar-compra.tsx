"use client";

import { useId, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_JUSTIFICACION_EXCESO, MAX_NUMERO_OC } from "@/lib/compras/tipos";
import type { CompraApi, VistaPreviaConfirmarApi } from "@/lib/compras/tipos-api";
import { confirmarCompra, useAccion, useVistaPreviaConfirmar } from "@/lib/compras/use-compras";
import { DialogoContactoProveedor } from "@/components/proveedores/dialogo-contacto-proveedor";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { AvisoContactoProveedor, irAlAvisoContacto } from "./aviso-contacto-proveedor";
import { useRecomprobarContacto } from "./use-recomprobar-contacto";
import { proveedorDelRechazo, textoAvisoEmitir } from "./vista-contacto-proveedor";
import { estadoConfirmar, textoAvisoCaptura, textoEntraAlFlujo, textoExcesoFila, textoRepartoActualizado, textoSinReparto } from "./vista-captura";
import { errorOcEmitir, ocParaEmitir } from "./vista-oc";
import { resumenFormaPagoEmitir } from "./vista-pagos";

/**
 * «Emitir OC» (ficha 08h §4.2, decisión 287: es el «Confirmar compra» de 08g, con la misma ruta; admin, planner y gerente de compras, sobre
 * una compra en «Aprobación SA»). Suma el campo **Número de OC**, prellenado si ya existe y obligatorio si falta (R-14): si cambia, la API lo
 * guarda antes de emitir (`409 oc_repetida` si ya lo usa otra compra del proveedor). Si la vista previa dice `sin_aprobacion`, no deja emitir.
 *
 * De 08g: al abrir pide la vista previa (`?previsualizar=1`, no escribe) y muestra cuánto
 * entra al flujo, el exceso por fila y mes (con él, **Justificación*** de 1 a 300: sin ella no se habilita confirmar; decisión 26), si no se
 * pudo evaluar el exceso (se confirma igual), los lotes sin reparto aprobado (botón deshabilitado) y los repartos que cambian de versión. El
 * servidor vuelve a calcular todo al confirmar: si entretanto aparece exceso (`409 exceso_sin_justificar`), la vista se actualiza con lo que
 * mandó la API.
 *
 * 08k (§4.4): si la vista previa trae `proveedor_sin_contacto`, arriba va el aviso (tono `alerta`) con [Completar contacto] y «Emitir OC» queda
 * con `aria-disabled` y `aria-describedby` al aviso; la OC y la justificación siguen editables. «Completar contacto» abre la ficha encima y, al
 * guardar, se vuelve a pedir la vista previa SIN cerrar este diálogo: lo escrito se conserva. Un `409 proveedor_sin_contacto` al emitir (carrera)
 * deja el diálogo en ese mismo estado.
 */
export function DialogoConfirmarCompra({
  compra,
  onConfirmada,
  onRecargar,
  onCerrar,
  onCompletarFormaPago,
}: {
  compra: CompraApi;
  /** 08p (§4.2): «Completar forma de pago» cuando la compra no tiene partes (`409 sin_forma_de_pago`): cierra este diálogo y abre el editor. */
  onCompletarFormaPago?: () => void;
  onConfirmada: (compra: CompraApi) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const previa = useVistaPreviaConfirmar(compra.id, compra.revision);
  const accion = useAccion();
  const [justificacion, setJustificacion] = useState("");
  const [oc, setOc] = useState(compra.numero_oc ?? "");
  const [intento, setIntento] = useState(false);
  const [completando, setCompletando] = useState(false);
  const idAviso = useId();
  const idEmitir = useId();
  const vista = vistaConRechazo(previa.datos, accion.error?.codigo ?? null, accion.error?.detalle ?? null);
  const estado = estadoConfirmar(vista, justificacion);
  const errorOc = errorOcEmitir(oc);
  const sinAprobacion = vista?.sin_aprobacion === true;
  const sinContacto = vista?.proveedor_sin_contacto ?? null;
  // 08p (§4.2): sin forma de pago no se emite (lo dice la vista previa o el `409 sin_forma_de_pago` de una carrera); el cuadre NO frena.
  const sinFormaPago = vista?.sin_forma_de_pago === true || accion.error?.codigo === "sin_forma_de_pago";
  const habilitado = estado.habilitado && errorOc === null && !sinAprobacion && sinContacto === null && !sinFormaPago;
  const rechazoContacto = accion.error ? proveedorDelRechazo(accion.error.codigo, accion.error.detalle) : null;

  /** Tras completar el contacto (aquí o desde otro dispositivo): una sola lectura de la vista previa; lo escrito sigue. */
  async function contactoCompletado() {
    accion.limpiar();
    await previa.recargar();
  }
  useRecomprobarContacto(sinContacto && !completando ? [sinContacto.id] : [], contactoCompletado);

  async function confirmar() {
    if (sinContacto) {
      irAlAvisoContacto(idAviso);
      return;
    }
    setIntento(true);
    if (!habilitado || accion.ocupado) return;
    const t = justificacion.trim();
    const numero = ocParaEmitir(compra.numero_oc, oc);
    const r = await accion.ejecutar(() => confirmarCompra(compra.id, { revision: compra.revision, ...(t !== "" ? { justificacion_exceso: t } : {}), ...(numero !== null ? { numero_oc: numero } : {}) }));
    if (r.ok) await onConfirmada(r.valor);
  }

  const recargar = async () => {
    await onRecargar();
    onCerrar();
  };

  return (
    <Modal
      titulo={`Emitir la OC de ${compra.numero}`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-2xl"
      pie={
        <>
          <Button variante="secundario" className="h-11! sm:h-10!" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <BotonEmitirOc
            id={idEmitir}
            idAviso={idAviso}
            sinContacto={sinContacto}
            ocupado={accion.ocupado}
            deshabilitado={!estado.habilitado || sinAprobacion || sinFormaPago}
            onEmitir={() => void confirmar()}
          />
        </>
      }
    >
      {sinContacto && (
        <AvisoContactoProveedor
          id={idAviso}
          className="mb-3"
          tono="alerta"
          texto={rechazoContacto && accion.error ? accion.error.mensaje : textoAvisoEmitir(sinContacto.nombre)}
          onCompletar={() => setCompletando(true)}
        />
      )}
      <CuerpoConfirmar compra={compra} vista={vista} cargando={previa.cargando}>
        {sinFormaPago && <AvisoSinFormaPago onCompletar={onCompletarFormaPago} />}
        {sinAprobacion && <Alert>La compra todavía no tiene la aprobación de SA: la OC se emite solo desde «Aprobación SA». Recarga para ver su etapa.</Alert>}
        <Field
          label="Número de OC*"
          hint={compra.numero_oc ? "La OC registrada; si la cambias, se guarda al emitir y queda en el historial." : "Obligatorio para emitir la OC."}
          error={intento || (oc !== "" && errorOc !== null) ? (errorOc ?? undefined) : undefined}
        >
          <Input value={oc} maxLength={MAX_NUMERO_OC} autoComplete="off" onChange={(e) => setOc(e.target.value)} aria-required />
        </Field>
        {previa.error && <AlertaErrorCompra error={previa.error} onRecargar={recargar} />}
        {previa.error && previa.error.codigo === null && (
          <Button variante="secundario" tamano="sm" onClick={() => void previa.recargar()}>
            Reintentar
          </Button>
        )}
        {accion.error && !rechazoContacto && accion.error.codigo !== "sin_forma_de_pago" && <AlertaErrorCompra error={accion.error} onCerrar={accion.limpiar} onRecargar={recargar} />}
        {vista && estado.pideJustificacion && (
          <Field label="Justificación*" hint={`Por qué se compra igual sobre el tope (1 a ${MAX_JUSTIFICACION_EXCESO} caracteres). Queda registrada en la compra.`} error={estado.error ?? undefined}>
            <Textarea rows={3} value={justificacion} maxLength={MAX_JUSTIFICACION_EXCESO} onChange={(e) => setJustificacion(e.target.value)} />
          </Field>
        )}
      </CuerpoConfirmar>
      {completando && sinContacto && (
        <DialogoContactoProveedor
          proveedor={sinContacto}
          focoAlCerrar={() => document.getElementById(idEmitir)}
          onCerrar={() => setCompletando(false)}
          onGuardado={async () => {
            await contactoCompletado();
            setCompletando(false);
          }}
        />
      )}
    </Modal>
  );
}

/**
 * «Emitir OC» del pie (08k §4.4): con el proveedor sin contacto va con `aria-disabled` (no `disabled`: sigue enfocable), `aria-describedby`
 * al aviso y su texto en `title`; el clic lo maneja `onEmitir` (que lleva al aviso). Los demás bloqueos (exceso sin justificar, sin aprobación,
 * enviando) siguen con `disabled`.
 */
export function BotonEmitirOc({
  id,
  idAviso,
  sinContacto,
  ocupado,
  deshabilitado,
  onEmitir,
}: {
  id?: string;
  idAviso: string;
  sinContacto: { id: string; nombre: string } | null;
  ocupado: boolean;
  deshabilitado: boolean;
  onEmitir: () => void;
}) {
  return (
    <Button
      id={id}
      className="h-11! sm:h-10!"
      onClick={onEmitir}
      disabled={ocupado || (deshabilitado && sinContacto === null)}
      aria-disabled={sinContacto ? true : undefined}
      aria-describedby={sinContacto ? idAviso : undefined}
      title={sinContacto ? textoAvisoEmitir(sinContacto.nombre) : undefined}
    >
      {ocupado ? "Emitiendo…" : "Emitir OC"}
    </Button>
  );
}

/**
 * Si confirmar respondió `409 exceso_sin_justificar` (el flujo cambió desde la vista previa), `409 sin_reparto` o (08k) `409
 * proveedor_sin_contacto`, la vista toma lo que trajo el error: la pantalla nunca decide sola si hay exceso ni si falta el contacto.
 */
export function vistaConRechazo(v: VistaPreviaConfirmarApi | null, codigo: string | null, detalle: Record<string, unknown> | null): VistaPreviaConfirmarApi | null {
  if (v === null || detalle === null) return v;
  if (codigo === "exceso_sin_justificar" && Array.isArray(detalle.excede_tope)) return { ...v, excede_tope: detalle.excede_tope as VistaPreviaConfirmarApi["excede_tope"], exceso_evaluado: true };
  if (codigo === "sin_reparto" && Array.isArray(detalle.sin_reparto)) return { ...v, sin_reparto: detalle.sin_reparto as VistaPreviaConfirmarApi["sin_reparto"] };
  // 08k (§4.4): la carrera (el contacto se borró después de la vista previa) deja el diálogo como si la vista previa lo hubiera dicho.
  const sinContacto = proveedorDelRechazo(codigo, detalle);
  if (sinContacto) return { ...v, proveedor_sin_contacto: sinContacto };
  return v;
}

/**
 * 08p (§4.2): la compra no tiene forma de pago: no se emite la OC. Con `onCompletar`, el botón «Completar forma de pago» (cierra el diálogo y
 * abre el editor); sin él, solo el texto.
 */
export function AvisoSinFormaPago({ onCompletar, accion = "emitir la OC" }: { onCompletar?: () => void; accion?: string }) {
  return (
    <Alert>
      La compra no tiene forma de pago: complétala antes de {accion}.
      {onCompletar && (
        <span className="mt-2 flex">
          <Button tamano="sm" variante="secundario" onClick={onCompletar}>
            Completar forma de pago
          </Button>
        </span>
      )}
    </Alert>
  );
}

/** 08p (§4.2, decisión 582): la forma de pago que se aprueba con la OC: modalidad, partes y el aviso del cuadre (en ámbar, no frena). */
export function ResumenPagosEmitir({ vista, moneda }: { vista: VistaPreviaConfirmarApi; moneda: CompraApi["moneda"] }) {
  if (!vista.forma_pago || vista.sin_forma_de_pago) return null;
  const r = resumenFormaPagoEmitir(vista.forma_pago, vista.pagos ?? [], moneda);
  return (
    <div data-resumen-pagos="" className="space-y-1 rounded-md border border-borde px-3 py-2 text-sm">
      <p className="font-medium text-tinta">Forma de pago: {r.titulo}</p>
      <ul className="num list-disc space-y-0.5 pl-5 text-xs text-tinta-suave">
        {r.partes.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      {r.aviso && <Alert tono="aviso">{r.aviso} Se puede emitir igual.</Alert>}
    </div>
  );
}

/** El contenido de la vista previa (sin estado: lo prueba el render). `children` va entre los avisos y el pie. */
export function CuerpoConfirmar({
  compra,
  vista,
  cargando,
  children,
}: {
  compra: Pick<CompraApi, "numero" | "lineas"> & Partial<Pick<CompraApi, "moneda">>;
  vista: VistaPreviaConfirmarApi | null;
  cargando: boolean;
  children?: ReactNode;
}) {
  const avisos = (vista?.avisos ?? []).filter((a) => a.aviso !== "exceso_no_evaluado");
  return (
    <div className="space-y-3">
      {cargando && !vista && <p className="py-4 text-center text-sm text-tinta-suave">Calculando qué pasa al emitir la OC…</p>}
      {vista && (
        <>
          <p className="text-sm text-tinta">{textoEntraAlFlujo(compra.numero, vista)}</p>
          <ResumenPagosEmitir vista={vista} moneda={compra.moneda ?? "PEN"} />
          {vista.sin_reparto.map((s) => (
            <Alert key={s.linea_id}>{textoSinReparto(compra, s)}</Alert>
          ))}
          {vista.excede_tope.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-tinta">Esta compra deja estos meses sobre el tope:</p>
              {vista.excede_tope.map((f) => (
                <Alert key={`${f.linea_id}|${f.periodo}|${f.fila}`} tono="aviso">
                  {textoExcesoFila(f)}
                </Alert>
              ))}
            </div>
          )}
          {!vista.exceso_evaluado && <Alert tono="info">No pudimos calcular el exceso: no hay proyección cerrada para el flujo. Se confirma igual.</Alert>}
          {vista.reparto_actualizado.map((r) => (
            <Alert key={r.linea_id} tono="info">
              {textoRepartoActualizado(compra, r)}
            </Alert>
          ))}
          {avisos.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-tinta-suave">
              {avisos.map((a, i) => (
                <li key={i}>{textoAvisoCaptura(a)}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {children}
    </div>
  );
}
