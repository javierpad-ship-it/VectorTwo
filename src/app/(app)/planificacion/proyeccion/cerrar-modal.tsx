"use client";

// 07k (E1): RETIRADO. La API de «Cerrar» responde `410 retirada` y el panel ya no monta este modal; queda hasta la limpieza de E2 (sus
// pruebas de render documentan el comportamiento de antes). No volver a montarlo.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { AvisoMesaPrevio } from "@/components/mesa/aviso-mesa";
import type { AvisoMesaProyeccionApi } from "@/components/mesa/vista-pendientes";
import { CODIGOS_CIERRE_BLOQUEADO_NINO, type ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import { rutaAprobacion } from "./aprobacion-vista";
import { AlertaError, BotonCancelarOCerrar, TextoOperacionEnCurso } from "./comunes";
import { textoFalloTrasCerrar } from "./operacion-larga-vista";
import { rutaProyeccion, useAccion, useOperacionLarga } from "./use-proyeccion";
import {
  cierreExigeRecalcular,
  crecimientosSinAprobarDe,
  enlaceCrecimientoGeneroMundo,
  enlaceDetalleGeneroMundo,
  leerCrecimientosSinAprobar,
  lineasDeCierre,
  listaSinDecidir,
  listaTiendasSinDecidir,
  MAX_SIN_DECIDIR,
  motivosCierreBloqueado,
  RUTA_APROBAR_CRECIMIENTOS,
  textoFaltanCrecimientos,
  textoMotivoDesactualizada,
  textoReaprobarUno,
  type GrupoSinDecidir,
} from "./vista";
import { formatearNumero } from "@/lib/formato";

/** Una lista de filas sin decidir (hasta `MAX_SIN_DECIDIR`, con el total y una pista de dónde decidirlas). */
export function GrupoLista({ titulo, grupo, pista }: { titulo: string; grupo: GrupoSinDecidir; pista: ReactNode }) {
  const resto = grupo.total - grupo.lineas.length;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">
        {grupo.total > MAX_SIN_DECIDIR ? `${titulo}: primeras ${MAX_SIN_DECIDIR} de ${formatearNumero(grupo.total)}` : `${titulo} (${formatearNumero(grupo.total)})`}
      </p>
      <ul className="max-h-56 list-disc space-y-0.5 overflow-y-auto rounded-md border border-borde bg-fondo py-2 pl-7 pr-3 text-xs">
        {grupo.lineas.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {resto > 0 && <p className="text-xs text-tinta-suave">… y {formatearNumero(resto)} más.</p>}
      <p className="text-xs text-tinta-suave">{pista}</p>
    </div>
  );
}

/** 07g: «Aprobar en bloque» lleva a la pestaña Aprobación (las filas que bloquean el cierre se aprueban por lotes, con resumen por género × mundo). Cierra el modal al ir. */
export function EnlaceAprobacion({ proyeccionId, onCerrar, texto = "Aprobar en bloque" }: { proyeccionId: string; onCerrar: () => void; texto?: string }) {
  return (
    <Link href={rutaAprobacion(proyeccionId, {})} onClick={onCerrar} className="font-medium underline underline-offset-2">
      {texto}
    </Link>
  );
}

/**
 * Cerrar la proyección (ficha 07, paso 7). Resume filas decididas y sin decidir por año, cola larga que se cerrará con la
 * propuesta y avisos, y pide confirmación. El servidor bloquea si queda sin decidir una fila con propuesta mayor o igual
 * al umbral de cola larga, o una tienda nueva con venta esperada; si la proyección está desactualizada, ofrece cerrar de
 * todos modos (`?forzar=1`, que solo salta ese aviso). Al cerrar, la cerrada anterior del mismo año pasa a archivada y
 * una cerrada es solo lectura: nunca se vuelve a repartir. Desde 0.12.1 (06d) tampoco se cierra sin los crecimientos aprobados de HOMBRE y
 * MUJER por mundo y el Resto: ese motivo bloquea sin excepción (no hay «Cerrar de todos modos») y manda a Curvas → Crecimiento por género × mundo.
 * Desde 0.14.0 (06e) tampoco se cierra, ni forzando, con 2027 marcado como año del Niño, con un factor del Niño de 2026 faltante, desfasado o sin
 * confirmar, con un factor o una agrupación que cambió después de calcular, ni con crecimientos de antes de 0.14.0 por reaprobar: el modal lista cada
 * motivo con su enlace (Factores del Niño, Curvas o la pantalla del GM) o con «Recalcular ahora». Desde 07g, las filas sin decidir (ya sea por el
 * resumen o por un `409 filas_sin_decidir`) llevan un enlace «Aprobar en bloque» a la pestaña Aprobación. Desde 07j E2 avisa (sin bloquear), antes de
 * confirmar, de las láminas aprobadas en la mesa de decisión que no están escritas; la respuesta trae el mismo aviso en `aviso_mesa`.
 */
export function CerrarModal({
  proyeccion,
  onCerrar,
  onCerrada,
  onRecalcular,
  onFalloTrasCerrar,
}: {
  proyeccion: ProyeccionApi;
  onCerrar: () => void;
  onCerrada: (p: ProyeccionApi) => Promise<void> | void;
  onRecalcular: () => void;
  /** Si el cierre falla después de cerrar la ventana con «Cerrar», el error va al panel (no se traga). */
  onFalloTrasCerrar?: (mensaje: string) => void;
}) {
  const [nota, setNota] = useState("");
  const [forzar, setForzar] = useState(false);
  const accion = useAccion();
  const operacionLarga = useOperacionLarga(accion.ocupado);
  const lineas = lineasDeCierre(proyeccion);
  const desactualizada = proyeccion.desactualizada.length > 0;
  // El método viejo y los crecimientos sin aplicar no se saltan con «cerrar de todos modos»: hay que recalcular.
  const exigeRecalcular = cierreExigeRecalcular(proyeccion);
  const sinDecidir = listaSinDecidir(accion.error?.detalle);
  // 07g: filas sin decidir que se pueden aprobar en bloque. Antes de intentar cerrar se sabe por el resumen de la proyección; tras un `409 filas_sin_decidir`, por el rechazo.
  const resumen = proyeccion.resumen;
  const faltanFilas = resumen ? [proyeccion.anio_en_curso, proyeccion.anio_siguiente].some((a) => (resumen.filas_por_anio?.[a] ?? resumen.filas) > (resumen.decididas?.[a] ?? 0)) : false;
  const hayFilasSinDecidir = faltanFilas || accion.error?.codigo === "filas_sin_decidir";
  const tiendasSinDecidir = listaTiendasSinDecidir(accion.error?.detalle, proyeccion.bloques);
  // Lo que falta aprobar: lo que dijo el servidor al rechazar o, antes de intentarlo, lo que ya trae la proyección.
  const rechazoSinAprobar = accion.error?.codigo === "crecimientos_sin_aprobar" ? leerCrecimientosSinAprobar(accion.error.detalle) : null;
  const sinAprobar = rechazoSinAprobar ?? crecimientosSinAprobarDe(proyeccion);
  const bloqueadoSinAprobar = sinAprobar !== null || accion.error?.codigo === "crecimientos_sin_aprobar";
  const faltaAprobar = sinAprobar === null || sinAprobar.faltan.length > 0 || sinAprobar.resto_provisional;
  const reaprobar = sinAprobar?.reaprobar ?? [];
  // El Niño de `Y`: lo que trae la proyección (`cierre_bloqueado_por`) y, si el servidor acaba de rechazar con uno de esos códigos, ese rechazo.
  const rechazo = accion.error ? { codigo: accion.error.codigo, mensaje: accion.error.mensaje } : null;
  const motivosNino = motivosCierreBloqueado(proyeccion, rechazo);
  const rechazoDelNino = accion.error?.codigo ? (CODIGOS_CIERRE_BLOQUEADO_NINO as readonly string[]).includes(accion.error.codigo) : false;

  async function cerrar() {
    operacionLarga.empezar();
    const r = await accion.ejecutar(() => api.post<ProyeccionApi & { aviso_mesa?: AvisoMesaProyeccionApi }>(`${rutaProyeccion(proyeccion.id)}/cerrar${forzar ? "?forzar=1" : ""}`, { nota: nota.trim() === "" ? null : nota.trim() }));
    if (!r.ok) {
      if (operacionLarga.seCerro()) onFalloTrasCerrar?.(textoFalloTrasCerrar("cerrar", r.error.mensaje));
      return;
    }
    await onCerrada(r.valor);
    if (!operacionLarga.seCerro()) onCerrar();
  }

  function cerrarEnCurso() {
    operacionLarga.cerrarEnCurso();
    onCerrar();
  }

  return (
    <Modal
      titulo={`Cerrar ${proyeccion.nombre}`}
      descripcion={`La proyección cerrada es el único insumo de volumen del flujo de mercadería. La cerrada anterior de ${proyeccion.anio_en_curso} pasará a archivada.`}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-xl"
      pie={
        <>
          {accion.ocupado && <TextoOperacionEnCurso operacion="cerrar" segundos={operacionLarga.segundos} />}
          <BotonCancelarOCerrar enCurso={accion.ocupado} onCancelar={onCerrar} onCerrarEnCurso={cerrarEnCurso} />
          <Button disabled={accion.ocupado || exigeRecalcular || bloqueadoSinAprobar || motivosNino.length > 0 || (desactualizada && !forzar)} onClick={() => void cerrar()}>
            {accion.ocupado ? "Cerrando…" : "Cerrar proyección"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {accion.error && !rechazoDelNino && <AlertaError error={accion.error} onCerrar={accion.limpiar} onRecalcular={onRecalcular} />}
        {/* 07j E2: láminas aprobadas en la mesa que no están escritas en esta proyección. Aviso, nunca bloqueo (el botón no depende de él). */}
        <AvisoMesaPrevio proyeccionId={proyeccion.id} onIr={onCerrar} />
        {accion.error?.codigo === "filas_sin_decidir" && (
          <p className="text-sm">
            Las filas que faltan se aprueban por lotes en la pestaña Aprobación: <EnlaceAprobacion proyeccionId={proyeccion.id} onCerrar={onCerrar} texto="Ir a Aprobación" />.
          </p>
        )}
        {motivosNino.length > 0 && (
          <Alert tono="alerta">
            <span className="block font-medium">No se puede cerrar: el Niño de {proyeccion.anio_en_curso} no está resuelto.</span>
            <ul className="mt-1 list-disc space-y-1.5 pl-5 text-sm">
              {motivosNino.map((m) => (
                <li key={m.codigo}>
                  {m.mensaje}
                  {m.enlace && (
                    <>
                      {" "}
                      <Link href={m.enlace.href} onClick={onCerrar} className="font-medium underline underline-offset-2">
                        {m.enlace.texto}
                      </Link>
                    </>
                  )}
                  {m.recalcular && (
                    <>
                      {" "}
                      <button type="button" onClick={onRecalcular} disabled={accion.ocupado} className="font-medium underline underline-offset-2 disabled:opacity-50">
                        Recalcular ahora
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <span className="mt-1 block text-xs">Estos motivos no se pueden saltar con «Cerrar de todos modos».</span>
          </Alert>
        )}
        {reaprobar.length > 0 && (
          <Alert tono="alerta">
            <span className="block font-medium">No se puede cerrar: hay crecimientos por reaprobar.</span>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
              {reaprobar.map((r) => (
                <li key={r.clave}>
                  {textoReaprobarUno(r, proyeccion.anio_en_curso)}.{" "}
                  <Link href={enlaceDetalleGeneroMundo(proyeccion.anio_siguiente, proyeccion.id, r.clave)} onClick={onCerrar} className="font-medium underline underline-offset-2">
                    Reaprobar {r.nombre}
                  </Link>
                </li>
              ))}
            </ul>
            <span className="mt-1 block text-xs">Reaprobar conserva el total del GM y redistribuye entre sus líneas; después recalcula la proyección. Este motivo no se puede saltar.</span>
          </Alert>
        )}
        {bloqueadoSinAprobar && faltaAprobar && (
          <Alert tono="alerta">
            <span className="block font-medium">No se puede cerrar: faltan crecimientos aprobados.</span>
            {sinAprobar ? (
              <span className="mt-1 block">{textoFaltanCrecimientos(sinAprobar, proyeccion.anio_siguiente)}.</span>
            ) : (
              <span className="mt-1 block">Faltan crecimientos de {proyeccion.anio_siguiente} por aprobar.</span>
            )}
            {sinAprobar && sinAprobar.faltan.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                {sinAprobar.faltan.map((f) => (
                  <li key={f.clave}>{f.nombre}</li>
                ))}
                {sinAprobar.resto_provisional && <li>Resto (provisional)</li>}
              </ul>
            )}
            <span className="mt-1 block text-xs">Apruébalos en {RUTA_APROBAR_CRECIMIENTOS}. Este motivo no se puede saltar.</span>
            <span className="mt-1 block">
              <Link href={enlaceCrecimientoGeneroMundo(proyeccion.anio_siguiente, proyeccion.id)} className="font-medium underline underline-offset-2">
                Ir a Crecimiento por género × mundo
              </Link>
            </span>
          </Alert>
        )}
        {sinDecidir && sinDecidir.umbral.total > 0 && (
          <GrupoLista
            titulo={`Filas por decidir con propuesta de ${proyeccion.parametros.umbral_cola_larga} unidades o más`}
            grupo={sinDecidir.umbral}
            pista={
              <>
                Decídelas una a una en Por línea (la matriz con «Solo sin proyectar» ayuda a encontrarlas) o varias a la vez en la pestaña Aprobación:{" "}
                <EnlaceAprobacion proyeccionId={proyeccion.id} onCerrar={onCerrar} />.
              </>
            }
          />
        )}
        {sinDecidir && sinDecidir.revision.total > 0 && (
          <GrupoLista
            titulo="Filas para revisión por cola larga con quiebres de stock"
            grupo={sinDecidir.revision}
            pista={
              <>
                Su propuesta es la demanda corregida por disponibilidad; compárala con el avance normal en el detalle de la fila. En la matriz, el chip «Para revisión» las encuentra. También se aprueban en bloque en la pestaña Aprobación:{" "}
                <EnlaceAprobacion proyeccionId={proyeccion.id} onCerrar={onCerrar} />.
              </>
            }
          />
        )}
        {tiendasSinDecidir && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Tiendas nuevas por decidir ({tiendasSinDecidir.length}):</p>
            <ul className="list-disc space-y-0.5 pl-7 text-xs">
              {tiendasSinDecidir.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {lineas.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {hayFilasSinDecidir && (
          <p className="text-sm">
            ¿Quedan muchas filas por decidir? Se aprueban por lotes, con el resumen por género × mundo y la posibilidad de deshacer:{" "}
            <EnlaceAprobacion proyeccionId={proyeccion.id} onCerrar={onCerrar} texto="Ir a Aprobación" />.
          </p>
        )}
        <p className="text-sm text-tinta-suave">
          Se bloquea si queda sin decidir, en cualquiera de los dos años, una fila con propuesta mayor o igual a {proyeccion.parametros.umbral_cola_larga} unidades, una fila para revisión (cola larga con quiebres de stock) o una tienda nueva con venta esperada. Lo demás (la cola larga) se cierra con la propuesta y queda marcado.
          Tampoco se cierra, ni forzando, si {proyeccion.anio_siguiente} está marcado como año del Niño, si el factor del Niño de {proyeccion.anio_en_curso} falta, está desfasado o sin confirmar, o si hay un crecimiento de antes de 0.14.0 por reaprobar.
          Una proyección cerrada es solo lectura: para seguir, se copia.
        </p>
        {desactualizada && (
          <Alert tono="alerta">
            <span className="block">La proyección está desactualizada: {proyeccion.desactualizada.map((m) => textoMotivoDesactualizada(m, proyeccion.anio_en_curso)).join("; ")}. Lo recomendable es recalcular antes de cerrar.</span>
            {exigeRecalcular ? (
              <span className="mt-2 block text-sm">
                Hay que recalcular antes de cerrar: este motivo no se puede saltar.{" "}
                <button type="button" onClick={onRecalcular} disabled={accion.ocupado} className="font-medium underline underline-offset-2 disabled:opacity-50">
                  Recalcular ahora
                </button>
              </span>
            ) : (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <Checkbox checked={forzar} onChange={setForzar} label="Cerrar de todos modos" />
                Cerrar de todos modos, con los datos con que se calculó
              </label>
            )}
          </Alert>
        )}
        <Field label="Nota (opcional)" hint="Hasta 500 caracteres. Queda guardada con la proyección cerrada.">
          <Input value={nota} maxLength={500} disabled={accion.ocupado} onChange={(e) => setNota(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
