"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_MOTIVO_EVENTO } from "@/lib/compras/tipos";
import type { AprobadorExternoApi, CompraApi } from "@/lib/compras/tipos-api";
import { registrarRespuestaSa, useAccion } from "@/lib/compras/use-compras";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { resumenParaAprobar } from "./vista-etapas";
import { avisosRespuestaSa, cuerpoRespuestaSa, errorFechaDeApi, externosElegibles, isoALimaLocal, vistaPreviaRespuestaSa, type ErroresRespuestaSa, type RespuestaSa } from "./vista-correo-sa";

/**
 * Diálogo «Registrar aprobación / devolución de SA (por correo)» (ficha 08h §12.6; `POST …/etapa/sa-correo`). SA no entra a Vector2: responde
 * el correo, y un gestor (admin, planner o gerente de compras; también quien aprobó JPA; nunca el comprador) anota aquí su respuesta:
 *
 *  - **Respuesta:** aprobó o devolvió (preelegida por el botón que abrió el diálogo).
 *  - **Aprobador SA:** los SA externos activos (solo el nombre; preelegido si hay uno).
 *  - **Fecha y hora del correo de SA:** `datetime-local` en hora de Lima, sin segundos y sin valor por defecto; viaja como ISO con `-05:00`.
 *  - **Nota o evidencia** (al aprobar) o **qué pidió cambiar** (al devolver): obligatoria, 1 a 300.
 *
 * Muestra lo que quedará en el historial y los avisos (sin correo en la ronda, último correo fallido, compra cambiada). La API manda: un
 * `fecha_respuesta_invalida` marca el campo con su límite; un `409 sin_envio_sa` ofrece «Enviar a SA por correo…» antes de anotar.
 */
export function DialogoRespuestaSa({
  compra,
  modo,
  externos,
  onHecho,
  onRecargar,
  onEnviarCorreo,
  onCerrar,
}: {
  compra: CompraApi;
  modo: RespuestaSa;
  externos: readonly AprobadorExternoApi[] | null | undefined;
  onHecho: (compra: CompraApi, respuesta: RespuestaSa, aprobador: string) => void | Promise<void>;
  onRecargar: () => void | Promise<void>;
  /** Abre el diálogo de envío del correo a SA (si quien registra puede enviarlo). */
  onEnviarCorreo?: () => void;
  onCerrar: () => void;
}) {
  const elegibles = externosElegibles(externos);
  const peticion = useAccion();
  const [respuesta, setRespuesta] = useState<RespuestaSa>(modo);
  const [aprobadorId, setAprobadorId] = useState(() => (elegibles.length === 1 ? elegibles[0].id : ""));
  const [fecha, setFecha] = useState("");
  const [nota, setNota] = useState("");
  const [errores, setErrores] = useState<ErroresRespuestaSa>({});
  // El tope del selector: ahora en Lima (al abrir el diálogo). La validación de verdad se hace al enviar, con el reloj de ese momento.
  const [maxLocal] = useState(() => isoALimaLocal(Date.now()));
  const aprobador = elegibles.find((x) => x.id === aprobadorId) ?? null;
  const avisos = avisosRespuestaSa(compra);
  const errorFechaApi = peticion.error ? errorFechaDeApi(peticion.error.codigo, peticion.error.detalle) : null;
  const errorNotaApi = peticion.error?.codigo === "motivo_requerido" ? peticion.error.mensaje : null;
  const aprobar = respuesta === "aprobar";

  async function enviar() {
    if (peticion.ocupado) return;
    const r = cuerpoRespuestaSa(compra, { respuesta, aprobador_id: aprobadorId, fecha, nota }, Date.now());
    setErrores(r.errores);
    if (!r.cuerpo) return;
    const cuerpo = r.cuerpo;
    const nombre = aprobador?.nombre ?? "SA";
    const hecho = await peticion.ejecutar(() => registrarRespuestaSa(compra.id, cuerpo));
    if (hecho.ok) await onHecho(hecho.valor, respuesta, nombre);
  }

  const recargar = async () => {
    await onRecargar();
    onCerrar();
  };

  return (
    <Modal
      titulo={`${aprobar ? "Registrar aprobación" : "Registrar devolución"} de SA (por correo) · ${compra.numero}`}
      descripcion="SA respondió el correo: anota aquí su respuesta. Queda quién respondió y quién lo registró."
      onCerrar={onCerrar}
      cerrable={!peticion.ocupado}
      ancho="max-w-lg"
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5! sm:h-10!" onClick={onCerrar} disabled={peticion.ocupado}>
            Volver
          </Button>
          <Button className="h-11! px-5! sm:h-10!" onClick={() => void enviar()} disabled={peticion.ocupado || elegibles.length === 0}>
            {peticion.ocupado ? "Registrando…" : aprobar ? "Registrar aprobación" : "Registrar devolución"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1 text-sm">
          <p className="text-tinta">
            <strong>{compra.numero}</strong> · {compra.proveedor.nombre}
          </p>
          <p className="text-tinta-suave">{resumenParaAprobar(compra)}</p>
        </div>

        {avisos.sinEnvio && (
          <Alert tono="aviso">
            {avisos.textos[0]}
            {onEnviarCorreo && (
              <>
                {" "}
                <button type="button" className="font-semibold underline underline-offset-2 tactil:min-h-11" onClick={onEnviarCorreo}>
                  Enviar a SA por correo…
                </button>
              </>
            )}
          </Alert>
        )}
        {!avisos.sinEnvio &&
          avisos.textos.map((t) => (
            <Alert key={t} tono="aviso">
              {t}
            </Alert>
          ))}

        {elegibles.length === 0 && <Alert>No hay un aprobador SA externo activo: un administrador lo agrega en Administración › Aprobadores de compras.</Alert>}

        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-medium text-tinta">Respuesta de SA*</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "aprobar", texto: "Aprobó" },
                { id: "devolver", texto: "Devolvió (pide cambios)" },
              ] as const
            ).map((o) => (
              <label
                key={o.id}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm tactil:min-h-11 ${respuesta === o.id ? "border-marca bg-marca-suave text-marca-oscura" : "border-borde bg-superficie text-tinta"}`}
              >
                <input type="radio" name="respuesta-sa" value={o.id} checked={respuesta === o.id} onChange={() => setRespuesta(o.id)} disabled={peticion.ocupado} className="accent-marca" />
                {o.texto}
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Aprobador SA*" error={errores.aprobador_id}>
          <Select value={aprobadorId} onChange={(e) => setAprobadorId(e.target.value)} disabled={peticion.ocupado || elegibles.length === 0} aria-required>
            <option value="">{elegibles.length === 0 ? "No hay SA externos" : "Elige quién respondió…"}</option>
            {elegibles.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Fecha y hora del correo de SA*" hint="Hora de Lima, sin segundos: la del correo en que SA respondió. No puede ser posterior a ahora." error={errores.fecha ?? errorFechaApi ?? undefined}>
          <Input type="datetime-local" step={60} value={fecha} max={maxLocal || undefined} onChange={(e) => setFecha(e.target.value)} disabled={peticion.ocupado} aria-required />
        </Field>

        <Field
          label={aprobar ? "Nota o evidencia*" : "Qué pidió cambiar SA*"}
          hint={aprobar ? `Por ejemplo: «OK por correo del 8/12 10:32, asunto "Vector2 · Aprobación SA · ${compra.numero}"» (hasta ${MAX_MOTIVO_EVENTO} caracteres).` : `Queda en el historial como motivo de la devolución (hasta ${MAX_MOTIVO_EVENTO} caracteres).`}
          error={errores.nota ?? errorNotaApi ?? undefined}
        >
          <Textarea rows={3} value={nota} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setNota(e.target.value)} disabled={peticion.ocupado} aria-required />
        </Field>

        <p className="rounded-md bg-neutro-suave px-3 py-2 text-sm text-tinta-suave">{vistaPreviaRespuestaSa(respuesta, aprobador?.nombre ?? null, fecha)}</p>
        {!aprobar && <Alert tono="aviso">Se pierden las aprobaciones de esta ronda: la compra vuelve a Negociación y, para emitir la OC, tendrá que pasar otra vez por JPA y SA.</Alert>}

        {peticion.error && (
          <AlertaErrorCompra error={peticion.error} onCerrar={peticion.limpiar} onRecargar={recargar} />
        )}
        {peticion.error?.codigo === "sin_envio_sa" && onEnviarCorreo && (
          <Button variante="secundario" className="h-11! px-5! sm:h-10!" onClick={onEnviarCorreo}>
            Enviar a SA por correo…
          </Button>
        )}
      </div>
    </Modal>
  );
}
