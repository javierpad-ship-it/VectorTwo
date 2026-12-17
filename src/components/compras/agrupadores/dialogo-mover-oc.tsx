"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CampoBusqueda } from "@/components/ui/campo-busqueda";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Select, Textarea } from "@/components/ui/form";
import { MAX_MOTIVO_MOVIMIENTO } from "@/lib/compras/agrupadores/tipos";
import {
  ETIQUETA_CAUSA_FECHA,
  LISTA_CAUSAS_FECHA,
  type CausaFecha,
  type EmbarqueDetalleApi,
  type OpcionesAgrupadoresApi,
  type PlanMovimientoApi,
  type RespuestaMovimientoApi,
  type VistaMoverOcApi,
} from "@/lib/compras/agrupadores/tipos-api";
import { moverOc, useOpciones } from "@/lib/compras/agrupadores/use-agrupadores";
import { plural } from "@/lib/formato";
import { unidades } from "../formato";
import { DialogoMovimiento } from "./dialogo-movimiento";
import { VistaPreviaMoverPartir } from "./vista-previa-mover-partir";
import { cuerpoMoverOc, destinosMover, etiquetaDestino, ocsDelEmbarque, paquetesDestino, textoExitoMover, textoMeses, textoTotalMover, titularMover, type OcDelEmbarque } from "./vista-mover-partir";

const ingresadoTexto = (o: OcDelEmbarque) => (o.ingresado > 0 ? `${unidades(o.ingresado)} u${o.ingresadoEstimado ? " est." : ""}` : "—");

/**
 * «Mover OC a otro embarque» (ficha 08m §4.3, decisión 526): lleva una o varias OCs ENTERAS (todo lo que les falta ingresar en este
 * embarque, de cualquier paquete) a otro embarque en curso, con su paquete opcional. Lo ya ingresado se queda. El servidor deriva las
 * asignaciones: aquí solo se eligen OCs. Causa y motivo obligatorios. Al abrirse vuelve a leer las opciones (M-5): la revisión del destino
 * de una lectura vieja daría `agrupador_cambio`. La vista previa es obligatoria y al aplicar va su `huella_plan`; si el plan cambió
 * (`409 plan_cambio`), se vuelve a calcular y se avisa.
 */
export function DialogoMoverOc({
  embarque,
  comprasIniciales = [],
  onAplicado,
  onCerrar,
  onRecargar,
}: {
  embarque: EmbarqueDetalleApi;
  /** Las OCs que llegan elegidas (desde las filas marcadas del detalle). */
  comprasIniciales?: readonly string[];
  /** `texto` = el mensaje de éxito («OC 4501 movida al embarque 270201.»). */
  onAplicado: (r: RespuestaMovimientoApi, texto: string) => void | Promise<void>;
  onCerrar: () => void;
  onRecargar?: () => void | Promise<void>;
}) {
  const lectura = useOpciones();
  return (
    <FormularioMoverOc
      embarque={embarque}
      comprasIniciales={comprasIniciales}
      opciones={lectura.datos}
      cargandoOpciones={lectura.cargando}
      errorOpciones={lectura.error}
      onReintentarOpciones={() => void lectura.recargar()}
      onAplicado={onAplicado}
      onCerrar={onCerrar}
      onRecargar={recargarConOpciones(lectura.recargar, onRecargar)}
    />
  );
}

/**
 * Lo que hace el diálogo ante un código de relectura (`agrupador_cambio`, `compra_cambio`, `plan_cambio`…): relee la pantalla (`onRecargar`) Y
 * sus propias opciones. El destino y su `revision` salen de la lectura del diálogo, no de la pantalla: si solo se releía la pantalla, cada
 * reintento volvía a mandar la revisión vieja del destino y daba otra vez `409 agrupador_cambio` (QA de 08m).
 */
export function recargarConOpciones(recargarOpciones: () => unknown, onRecargar?: () => void | Promise<void>): () => Promise<void> {
  return async () => {
    await Promise.all([recargarOpciones(), onRecargar?.()]);
  };
}

/** El formulario de «Mover OC» con las opciones ya leídas (separado para poder probarlo sin red). */
export function FormularioMoverOc({
  embarque,
  comprasIniciales = [],
  opciones,
  cargandoOpciones = false,
  errorOpciones = null,
  onReintentarOpciones,
  onAplicado,
  onCerrar,
  onRecargar,
}: {
  embarque: EmbarqueDetalleApi;
  comprasIniciales?: readonly string[];
  opciones: OpcionesAgrupadoresApi | null;
  cargandoOpciones?: boolean;
  errorOpciones?: string | null;
  onReintentarOpciones?: () => void;
  onAplicado: (r: RespuestaMovimientoApi, texto: string) => void | Promise<void>;
  onCerrar: () => void;
  onRecargar?: () => void | Promise<void>;
}) {
  const ocs = ocsDelEmbarque(embarque);
  const conPendiente = ocs.filter((o) => o.porIngresar > 0);
  const [elegidas, setElegidas] = useState<ReadonlySet<string>>(() => new Set(comprasIniciales.filter((id) => conPendiente.some((o) => o.compra_id === id))));
  const [busqueda, setBusqueda] = useState("");
  const [destinoId, setDestinoId] = useState("");
  const [paqueteId, setPaqueteId] = useState("");
  const [causa, setCausa] = useState<CausaFecha | "">("");
  const [motivo, setMotivo] = useState("");
  // `Field` solo enlaza su ayuda a `Input`, `Select` y `Textarea`: el buscador (`CampoBusqueda`) la enlaza a mano.
  const idAyudaBusqueda = useId();

  const viajes = opciones?.viajes ?? [];
  const todos = destinosMover(opciones?.embarques ?? [], viajes, embarque.id, "");
  const destino = todos.find((e) => e.id === destinoId) ?? null;
  const filtrados = destinosMover(opciones?.embarques ?? [], viajes, embarque.id, busqueda);
  // El destino elegido sigue en la lista aunque la búsqueda ya no lo encuentre (si no, el selector lo perdería).
  const visibles = destino && !filtrados.some((e) => e.id === destino.id) ? [destino, ...filtrados] : filtrados;
  const paquetes = paquetesDestino(opciones?.paquetes ?? [], destino);

  const { cuerpo, pista } = cuerpoMoverOc({ origen: embarque, ocs, elegidas, destino, paqueteId, causa, motivo });
  const n = conPendiente.filter((o) => elegidas.has(o.compra_id)).length;
  const desdeSeleccion = comprasIniciales.length > 0;

  const alternar = (id: string, marcar: boolean) =>
    setElegidas((s) => {
      const x = new Set(s);
      if (marcar) x.add(id);
      else x.delete(id);
      return x;
    });
  const todasMarcadas = conPendiente.length > 0 && conPendiente.every((o) => elegidas.has(o.compra_id));

  const columnas: Columna<OcDelEmbarque>[] = [
    {
      clave: "marca",
      titulo: "Elegir",
      tituloOculto: true,
      render: (o) => <Checkbox checked={elegidas.has(o.compra_id)} disabled={o.porIngresar === 0} onChange={(v) => alternar(o.compra_id, v)} label={`Elegir ${o.rotulo}`} />,
    },
    { clave: "oc", titulo: "OC", render: (o) => <RotuloOc oc={o} /> },
    { clave: "proveedor", titulo: "Proveedor", render: (o) => <span className="text-xs">{o.proveedor}</span> },
    { clave: "lineas", titulo: "Líneas", className: "text-right", render: (o) => <span className="num">{o.lineas}</span> },
    { clave: "pendiente", titulo: "Por ingresar", className: "text-right", render: (o) => <span className="num font-medium">{o.porIngresar > 0 ? `${unidades(o.porIngresar)} u` : "Ya ingresó todo"}</span> },
    { clave: "ingresado", titulo: "Ya ingresado", className: "text-right", render: (o) => <span className="num">{ingresadoTexto(o)}</span> },
    { clave: "mes", titulo: "Mes de ingreso", render: (o) => <span className="whitespace-nowrap text-xs">{textoMeses(o.meses)}</span> },
    { clave: "paquete", titulo: "Paquete", render: (o) => <span className="text-xs">{o.paquetes.join(", ")}</span> },
  ];

  return (
    <DialogoMovimiento<NonNullable<typeof cuerpo>>
      titulo={`Mover OC a otro embarque · Embarque ${embarque.codigo}`}
      descripcion="Se mueve la OC entera: todo lo que le falta ingresar en este embarque, también sus líneas en otros paquetes. Lo ya ingresado se queda aquí."
      cuerpo={cuerpo}
      llamar={(c, previsualizar) => moverOc(embarque.id, c, previsualizar)}
      onAplicado={(r, plan) => onAplicado(r, plan && "destino" in plan ? textoExitoMover(plan as VistaMoverOcApi) : `${plural(n, "OC", "OCs")} movida${n === 1 ? "" : "s"} a otro embarque.`)}
      onCerrar={onCerrar}
      onRecargar={onRecargar}
      textoAplicar={n <= 1 ? "Mover 1 OC" : `Mover ${n} OCs`}
      pista={pista}
      reprevisualizarSiCambia
      renderVista={(plan: PlanMovimientoApi) => {
        const v = plan as VistaMoverOcApi;
        return <VistaPreviaMoverPartir titular={titularMover(v)} plan={v} ocs={v.ocs} efecto={v.efecto} avisos={v.avisos} codigoOrigen={embarque.codigo} />;
      }}
    >
      <div className="space-y-5">
        {errorOpciones && (
          <Alert onReintentar={onReintentarOpciones}>
            No se pudieron leer los embarques de destino: {errorOpciones}
          </Alert>
        )}

        <section aria-label="OCs del embarque" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">1. OCs del embarque</h3>
            <Button
              tamano="sm"
              variante="secundario"
              disabled={conPendiente.length === 0}
              onClick={() => setElegidas(todasMarcadas ? new Set() : new Set(conPendiente.map((o) => o.compra_id)))}
            >
              {todasMarcadas ? "Desmarcar todas" : "Marcar todas"}
            </Button>
          </div>
          {desdeSeleccion && <p className="text-xs text-tinta-suave">Llegan elegidas las OCs de las filas marcadas. Se mueve la OC entera, también sus líneas en otros paquetes de este embarque.</p>}
          {ocs.length === 0 ? (
            <p className="text-sm text-tinta-suave">Este embarque no tiene OCs activas.</p>
          ) : (
            <>
              <ul className="space-y-2 md:hidden" aria-label="OCs del embarque">
                {ocs.map((o) => (
                  <li key={o.compra_id} className={`flex items-start gap-3 rounded-lg border border-borde bg-superficie px-3 py-2 ${o.porIngresar === 0 ? "opacity-60" : ""}`}>
                    <Checkbox checked={elegidas.has(o.compra_id)} disabled={o.porIngresar === 0} onChange={(v) => alternar(o.compra_id, v)} label={`Elegir ${o.rotulo}`} className="mt-0.5" />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <RotuloOc oc={o} />
                        <span className="num text-sm font-medium">{o.porIngresar > 0 ? `${unidades(o.porIngresar)} u por ingresar` : "Ya ingresó todo"}</span>
                      </div>
                      <div className="text-tinta-suave">
                        {o.proveedor} · {plural(o.lineas, "línea", "líneas")} · {textoMeses(o.meses)}
                      </div>
                      <div className="text-tinta-suave">
                        {o.paquetes.join(", ")}
                        {o.ingresado > 0 ? ` · ya ingresado ${ingresadoTexto(o)}` : ""}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden md:block">
                <DataTable etiqueta="OCs del embarque" columnas={columnas} filas={ocs} claveFila={(o) => o.compra_id} claseFila={(o) => (o.porIngresar === 0 ? "opacity-60" : undefined)} />
              </div>
            </>
          )}
          <p className="text-sm font-medium" aria-live="polite">
            {textoTotalMover(ocs, elegidas)}
          </p>
        </section>

        <section aria-label="Embarque de destino" className="space-y-3">
          <h3 className="text-sm font-semibold">2. Embarque de destino</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Buscar el destino" hint="Por código, nombre, origen, viaje o mes. Solo embarques planificados o en tránsito." idMensaje={idAyudaBusqueda}>
              <CampoBusqueda valor={busqueda} onCambiar={setBusqueda} onBorrar={() => setBusqueda("")} placeholder="Ej. 270201 o feb-2027" autoComplete="off" aria-describedby={idAyudaBusqueda} />
            </Field>
            <Field label="Embarque de destino" obligatorio hint={cargandoOpciones && !opciones ? "Leyendo los embarques…" : `${plural(filtrados.length, "embarque", "embarques")}, del que entra antes al que entra después.`}>
              <Select
                value={destinoId}
                onChange={(e) => {
                  setDestinoId(e.target.value);
                  setPaqueteId("");
                }}
              >
                <option value="">Elige un embarque</option>
                {visibles.map((e) => (
                  <option key={e.id} value={e.id}>
                    {etiquetaDestino(e, viajes)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Paquete de destino" hint="Opcional." className="sm:col-span-2">
              <Select value={paqueteId} onChange={(e) => setPaqueteId(e.target.value)} disabled={destino === null}>
                <option value="">Sin paquete</option>
                {paquetes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.etiqueta}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </section>

        <section aria-label="Causa y motivo" className="grid gap-4 sm:grid-cols-2">
          <Field label="Causa" obligatorio>
            <Select value={causa} onChange={(e) => setCausa(e.target.value as CausaFecha | "")}>
              <option value="">Elige la causa</option>
              {LISTA_CAUSAS_FECHA.map((c) => (
                <option key={c} value={c}>
                  {ETIQUETA_CAUSA_FECHA[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Motivo" obligatorio hint="Queda en el historial de los dos embarques.">
            <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={MAX_MOTIVO_MOVIMIENTO} rows={2} />
          </Field>
        </section>
      </div>
    </DialogoMovimiento>
  );
}

/** «OC 4501», o «C-000204 · sin OC», con «Borrador (no cuenta)» si la compra aún no tiene la OC emitida. */
function RotuloOc({ oc }: { oc: OcDelEmbarque }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="whitespace-nowrap font-medium">{oc.numero_oc ? oc.rotulo : `${oc.numero} · sin OC`}</span>
      {oc.borrador && <Badge tono="neutro">Borrador (no cuenta)</Badge>}
    </span>
  );
}
