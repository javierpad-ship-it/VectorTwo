"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { porcentaje, unidades, unidadesConSigno } from "@/components/direccion/formato";
import { MAX_NOTA } from "@/lib/seguimiento/reglas";
import type { AccionRevision, NodoSeguimientoApi, RevisarRespuestaApi, RevisionApi, SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { useAccion, useLectura } from "../proyeccion/use-proyeccion";
import { HistorialRevisiones } from "./historial-revisiones";
import { InsigniaDiagnostico, SemaforoBadge } from "./tabla-nodos";
import {
  cubiertos,
  cuerpoRevision,
  estadoAjustar,
  fraseDiagnostico,
  ofreceRecargar,
  particion,
  puedeConfirmar,
  textoCobertura,
  textoContadorNota,
  textoMeses,
  URL_REVISIONES,
  urlRevisiones,
} from "./vista";

function Cifra({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="rounded-lg border border-borde px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-tinta-suave">{titulo}</p>
      <p className="font-mono text-base font-semibold tabular-nums text-tinta">{valor}</p>
      {detalle && <p className="text-xs text-tinta-suave">{detalle}</p>}
    </div>
  );
}

/**
 * Modal «Revisar» (ficha 07i, §4.1): las cifras del nodo, su diagnóstico explicado, la ventana que se revisa y, en un GM o un género, a cuántas líneas
 * cubre (I7). «Confirmar el plan» exige una nota de 10 caracteres o más (el botón se habilita al llegar); «Ajustar» registra la revisión y abre la
 * línea en Proyección, y va deshabilitado sin proyección en trabajo del año (M4). Manda la ventana y la huella que se están viendo: si se publicó venta
 * entre tanto, la API responde `409 datos_cambiados` y se ofrece «Volver a cargar». Nada se registra a medias: quién revisa sale de la sesión.
 */
export function RevisarModal({
  seguimiento,
  nodo,
  nodos,
  onCerrar,
  onRegistrada,
  onRecargar,
}: {
  seguimiento: SeguimientoApi;
  nodo: NodoSeguimientoApi;
  nodos: readonly NodoSeguimientoApi[];
  onCerrar: () => void;
  onRegistrada: (accion: AccionRevision, r: RevisarRespuestaApi) => void;
  onRecargar: () => void;
}) {
  const [nota, setNota] = useState("");
  const accion = useAccion();
  const historial = useLectura<RevisionApi[]>(urlRevisiones(seguimiento.referencia.id, { ambito: nodo.ambito, clave: nodo.clave }));
  const ajustar = estadoAjustar(seguimiento);
  const p = particion(nodo);
  const cobertura = textoCobertura(nodo, cubiertos(nodos, nodo).length);
  const conRecargar = accion.error !== null && ofreceRecargar(accion.error.codigo);

  async function enviar(tipo: AccionRevision) {
    if (tipo === "confirmar" && !puedeConfirmar(nota)) return;
    if (tipo === "ajustar" && !ajustar.habilitado) return;
    const cuerpo = cuerpoRevision({ s: seguimiento, nodo, accion: tipo, nota });
    const r = await accion.ejecutar(() => api.post<RevisarRespuestaApi>(URL_REVISIONES, cuerpo));
    if (r.ok) {
      setNota("");
      onRegistrada(tipo, r.valor);
    }
  }

  const bloqueado = accion.ocupado || conRecargar;

  return (
    <Modal
      titulo={`Revisar: ${nodo.nombre}`}
      descripcion="Queda registrada a tu nombre con las cifras que estás viendo. No cambia la proyección ni bloquea nada."
      ancho="max-w-2xl"
      cerrable={!accion.ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          {ajustar.motivo && <p className="mr-auto min-w-0 flex-1 basis-full text-xs text-tinta-suave sm:basis-0">{ajustar.motivo}</p>}
          <Button variante="secundario" className="h-11! px-5!" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button variante="secundario" className="h-11! px-5!" onClick={() => void enviar("ajustar")} disabled={bloqueado || !ajustar.habilitado} title={ajustar.motivo ?? undefined}>
            {accion.ocupado ? "Registrando…" : "Ajustar en Proyección"}
          </Button>
          <Button className="h-11! px-5!" onClick={() => void enviar("confirmar")} disabled={bloqueado || !puedeConfirmar(nota)}>
            {accion.ocupado ? "Registrando…" : "Confirmar el plan"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {accion.error && (
          <Alert tono="alerta" onCerrar={conRecargar ? undefined : accion.limpiar}>
            <span className="block">{accion.error.mensaje}</span>
            {conRecargar && (
              <span className="mt-2 block">
                <Button variante="secundario" className="h-11! px-5!" onClick={onRecargar}>
                  Volver a cargar
                </Button>
              </span>
            )}
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <SemaforoBadge semaforo={nodo.semaforo} />
          <InsigniaDiagnostico diagnostico={nodo.diagnostico} semaforo={nodo.semaforo} bajoMinimoU={nodo.bajo_minimo_u} minDesvioUGml={seguimiento.parametros.min_desvio_u_gml} />
        </div>
        <p className="text-sm text-tinta">{fraseDiagnostico(nodo.diagnostico, seguimiento.parametros.volumen_min_gml)}</p>
        <p className="text-sm text-tinta-suave">
          Revisas la venta de <strong className="text-tinta">{textoMeses(seguimiento.ventana.meses)}</strong> frente a «{seguimiento.referencia.nombre}».
        </p>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Cifra titulo="Plan" valor={`${unidades(nodo.plan_ventana)} u`} />
          <Cifra titulo="Real" valor={`${unidades(nodo.real_ventana)} u`} />
          <Cifra titulo="Ritmo" valor={`${unidades(nodo.ritmo_ventana)} u`} />
          <Cifra titulo="Δ vs plan" valor={`${unidadesConSigno(nodo.desvio_u)} u`} detalle={porcentaje(nodo.desvio_plan_pct)} />
          <Cifra titulo="Δ vs ritmo" valor={porcentaje(nodo.desvio_ritmo_pct)} />
          <Cifra titulo="vs año anterior" valor={porcentaje(nodo.vs_anterior_pct)} detalle="red comparable" />
        </div>
        <p className="text-sm text-tinta">
          <span className="font-medium">Partición del Δ u:</span> {p.texto}
          {p.difiereRedondeo && <span className="text-tinta-suave"> (redondeadas por separado: pueden diferir en 1 u)</span>}
        </p>
        {cobertura && <Alert tono="info">{cobertura}</Alert>}

        <Field label="Nota" hint={`${textoContadorNota(nota)}. Para «Ajustar», la nota es opcional.`}>
          <Textarea rows={4} maxLength={MAX_NOTA} value={nota} disabled={bloqueado} onChange={(e) => setNota(e.target.value)} placeholder="Por qué el plan se mantiene o qué hay que ajustar" />
        </Field>

        <div className="space-y-2">
          <h3 className="text-sm font-medium text-tinta">Revisiones anteriores</h3>
          {historial.error ? (
            <Alert tono="alerta" onCerrar={() => historial.setError(null)}>
              No se pudo leer el historial: {historial.error}
            </Alert>
          ) : historial.cargando && !historial.datos ? (
            <p className="text-sm text-tinta-suave">Cargando…</p>
          ) : (
            <HistorialRevisiones revisiones={historial.datos ?? []} nodo={nodo} />
          )}
        </div>
      </div>
    </Modal>
  );
}
