"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CampoBusqueda } from "@/components/ui/campo-busqueda";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { TarjetaRadio } from "@/components/ui/opciones-grandes";
import { MAX_MOTIVO_MOVIMIENTO, MAX_NOMBRE_AGRUPADOR, MAX_NOTA_EMBARQUE, MAX_NOTA_PAQUETE, MAX_ORIGEN_EMBARQUE, MAX_PUERTO_EMBARQUE, MAX_REFERENCIA_LOGISTICA } from "@/lib/compras/agrupadores/tipos";
import {
  ETIQUETA_CAUSA_FECHA,
  LISTA_CAUSAS_FECHA,
  type AsignableApi,
  type CausaFecha,
  type EmbarqueDetalleApi,
  type PlanMovimientoApi,
  type RespuestaMovimientoApi,
  type RespuestaPartirApi,
  type VistaPartirApi,
} from "@/lib/compras/agrupadores/tipos-api";
import { partirEmbarque } from "@/lib/compras/agrupadores/use-agrupadores";
import { fechaPantalla, plural } from "@/lib/formato";
import { unidades } from "../formato";
import { DialogoMovimiento } from "./dialogo-movimiento";
import { VistaPreviaMoverPartir } from "./vista-previa-mover-partir";
import { etiquetaAsignable } from "./vista-agrupadores";
import { pisoDelEmbarque } from "./vista-barrer";
import {
  cuerpoPartir,
  estadoOcPartir,
  filtrarPartir,
  focoDelErrorPartir,
  formEmbarqueInicial,
  formPaqueteInicial,
  marcarOcPartir,
  ocsParaPartir,
  planParaPantalla,
  resumenPartir,
  TEXTO_SE_NUMERA,
  textoExitoPartir,
  textoMeses,
  textoTipoYViaje,
  textoTotalPartir,
  titularPartir,
  type FormEmbarqueNuevo,
  type FormPaqueteNuevo,
  type ModoPartirPantalla,
  type OcPartir,
} from "./vista-mover-partir";

/**
 * «Partir ingreso» (ficha 08m §4.4, decisiones 527 a 530): una parte de lo que falta ingresar pasa a un agrupador NUEVO, todo o nada.
 *
 *  1. La pregunta: mismo contenedor (un paquete nuevo con su propia fecha de ingreso al stock) u otro contenedor (un embarque nuevo con el
 *     tipo y el viaje del origen, que nace planificado).
 *  2. Qué se parte, por unidades por línea: cada OC empieza plegada con «Toda la OC» (la forma por defecto) y «Elegir líneas…» la despliega
 *     para poner unidades por línea; el buscador por GML o marca despliega las OCs con coincidencias. El total va fijo al pie.
 *  3. Los datos del agrupador nuevo (sin código, «se numera al aplicar»), la causa y el motivo.
 *
 * La vista previa es obligatoria (no consume códigos) y al aplicar va su `huella_plan`; si el plan cambió (`409 plan_cambio`), se vuelve a
 * calcular y se avisa.
 */
export function DialogoPartir({
  embarque,
  asignacionesIniciales = [],
  asignables,
  kPrima = null,
  modoInicial = "",
  onAplicado,
  onCerrar,
  onRecargar,
}: {
  embarque: EmbarqueDetalleApi;
  /** Las líneas que llegan desplegadas y con su pendiente cargado (desde las filas marcadas del detalle). */
  asignacionesIniciales?: readonly string[];
  asignables: readonly AsignableApi[];
  /** Último mes cargado en Venta y stock (`k'`): no se puede partir a ese mes ni antes. `null` = no se sabe aquí (lo frena el servidor). */
  kPrima?: string | null;
  /** La respuesta a «¿Cómo se parte?» con que se abre (por defecto ninguna: la pregunta es obligatoria). */
  modoInicial?: ModoPartirPantalla;
  /** `texto` = el mensaje de éxito («Ingreso partido: 650 u al paquete 270102 «Tanda 2» (mar-2027).»). */
  onAplicado: (r: RespuestaMovimientoApi, texto: string) => void | Promise<void>;
  onCerrar: () => void;
  onRecargar?: () => void | Promise<void>;
}) {
  const ocs = ocsParaPartir(embarque);
  const [modo, setModo] = useState<ModoPartirPantalla>(modoInicial);
  const [escritas, setEscritas] = useState<Record<string, string>>(() => {
    const ini: Record<string, string> = {};
    for (const o of ocs) for (const l of o.lineas) if (asignacionesIniciales.includes(l.asignacion.id)) ini[l.asignacion.id] = String(l.pendiente);
    return ini;
  });
  const [desplegadas, setDesplegadas] = useState<ReadonlySet<string>>(() => new Set(ocs.filter((o) => o.lineas.some((l) => asignacionesIniciales.includes(l.asignacion.id))).map((o) => o.compra_id)));
  const [busqueda, setBusqueda] = useState("");
  const [paquete, setPaquete] = useState<FormPaqueteNuevo>(() => formPaqueteInicial(embarque));
  const [nuevo, setNuevo] = useState<FormEmbarqueNuevo>(() => formEmbarqueInicial(embarque, asignables));
  const [causa, setCausa] = useState<CausaFecha | "">("");
  const [motivo, setMotivo] = useState("");

  const resumen = resumenPartir(ocs, escritas);
  const { cuerpo, pista, errores } = cuerpoPartir({ embarque, modo, resumen, paquete, nuevo, causa, motivo, kPrima });
  const visibles = filtrarPartir(ocs, busqueda);
  const buscando = busqueda.trim() !== "";
  const piso = pisoDelEmbarque(embarque);
  const esLocal = embarque.tipo === "local";
  const ponerPaquete = <K extends keyof FormPaqueteNuevo>(k: K, v: FormPaqueteNuevo[K]) => setPaquete((f) => ({ ...f, [k]: v }));
  const ponerNuevo = <K extends keyof FormEmbarqueNuevo>(k: K, v: FormEmbarqueNuevo[K]) => setNuevo((f) => ({ ...f, [k]: v }));
  // A11y (QA de 08m): pulsar con un error en las unidades despliega la OC, enfoca esa línea y su mensaje queda enlazado con `aria-describedby`.
  const idBase = useId();
  const idCampoLinea = (asignacionId: string) => `${idBase}-u-${asignacionId}`;
  const idErrorLinea = (asignacionId: string) => `${idBase}-e-${asignacionId}`;
  const idAyudaBusqueda = `${idBase}-ayuda-busqueda`;
  const focoPendiente = useRef<string | null>(null);
  // Después de cada render: si se pidió el foco a una línea que aún no estaba desplegada, se le da en cuanto existe (sin `setState`).
  useEffect(() => {
    const id = focoPendiente.current;
    if (id === null) return;
    const campo = document.getElementById(idCampoLinea(id));
    if (campo) {
      focoPendiente.current = null;
      campo.focus();
    }
  });
  function llevarAlError() {
    const foco = focoDelErrorPartir(ocs, resumen.errorEn, busqueda);
    if (foco === null) return;
    const campo = document.getElementById(idCampoLinea(foco.asignacion_id));
    if (campo && !foco.limpiarBusqueda) {
      campo.focus();
      return;
    }
    focoPendiente.current = foco.asignacion_id;
    if (foco.limpiarBusqueda) setBusqueda("");
    setDesplegadas((x) => new Set(x).add(foco.compra_id));
  }
  const alternarDespliegue = (id: string) =>
    setDesplegadas((s) => {
      const x = new Set(s);
      if (x.has(id)) x.delete(id);
      else x.add(id);
      return x;
    });

  return (
    <DialogoMovimiento<NonNullable<typeof cuerpo>>
      titulo={`Partir ingreso · Embarque ${embarque.codigo}`}
      descripcion="Una parte de lo que falta ingresar pasa a un paquete o a un embarque nuevo, con su propia fecha y su mes. Lo ya ingresado se queda aquí."
      cuerpo={cuerpo}
      llamar={(c, previsualizar) => partirEmbarque(embarque.id, c, previsualizar)}
      onAplicado={(r, plan) => onAplicado(r, plan && "nuevo" in plan && "creado" in r ? textoExitoPartir(r as RespuestaPartirApi, plan as VistaPartirApi) : `Ingreso partido: ${unidades(resumen.total)} u.`)}
      onCerrar={onCerrar}
      onRecargar={onRecargar}
      textoAplicar={resumen.total > 0 ? `Partir ${unidades(resumen.total)} u` : "Partir"}
      pista={pista}
      reprevisualizarSiCambia
      onFalta={llevarAlError}
      resumenPie={
        <p className="font-medium text-tinta" aria-live="polite" data-total-partir="">
          {textoTotalPartir(resumen)}
        </p>
      }
      renderVista={(plan: PlanMovimientoApi) => {
        const v = plan as VistaPartirApi;
        return <VistaPreviaMoverPartir titular={titularPartir(v, resumen)} plan={planParaPantalla(v, v.nuevo.codigo)} ocs={v.ocs} efecto={v.efecto} avisos={v.avisos} codigoOrigen={embarque.codigo} />;
      }}
    >
      <div className="space-y-5">
        <fieldset className="min-w-0 space-y-2">
          <legend className="mb-1 text-sm font-semibold">
            1. ¿Cómo se parte?<span aria-hidden="true" className="text-alerta"> *</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <TarjetaRadio
              name={`partir-${embarque.id}`}
              valor="paquete"
              elegido={modo === "paquete"}
              onElegir={() => setModo("paquete")}
              titulo="Mismo contenedor: una parte entra al stock más tarde"
              descripcion="Se crea un paquete con su propia fecha de ingreso al stock; el contenedor y sus fechas no cambian."
            />
            <TarjetaRadio
              name={`partir-${embarque.id}`}
              valor="embarque"
              elegido={modo === "embarque"}
              onElegir={() => setModo("embarque")}
              titulo="Una parte viaja en otro contenedor"
              descripcion="Se crea un embarque nuevo con sus fechas; la parte elegida pasa a él."
            />
          </div>
        </fieldset>

        <section aria-label="Qué se parte" className="space-y-2">
          <h3 className="text-sm font-semibold">2. Qué se parte</h3>
          <p className="text-xs text-tinta-suave">Marca «Toda la OC» para partir todo lo que le falta ingresar, o usa «Elegir líneas…» para poner unidades por línea.</p>
          <Field label="Buscar líneas" hint="Por GML o marca: despliega las OCs que tienen coincidencias." idMensaje={idAyudaBusqueda}>
            <CampoBusqueda valor={busqueda} onCambiar={setBusqueda} onBorrar={() => setBusqueda("")} placeholder="Ej. DENIM o ALFA" autoComplete="off" aria-describedby={idAyudaBusqueda} />
          </Field>
          {ocs.length === 0 ? (
            <p className="text-sm text-tinta-suave">Este embarque no tiene nada por ingresar que se pueda partir.</p>
          ) : visibles.length === 0 ? (
            <p className="text-sm text-tinta-suave">Ninguna línea coincide con «{busqueda.trim()}».</p>
          ) : (
            <ul className="space-y-2" aria-label="OCs por ingresar">
              {visibles.map((o) => (
                <FilaOcPartir
                  key={o.compra_id}
                  oc={o}
                  completa={ocs.find((x) => x.compra_id === o.compra_id) ?? o}
                  escritas={escritas}
                  desplegada={buscando || desplegadas.has(o.compra_id)}
                  onDesplegar={() => alternarDespliegue(o.compra_id)}
                  onMarcar={(marcar) => setEscritas((x) => marcarOcPartir(ocs.find((y) => y.compra_id === o.compra_id) ?? o, x, marcar))}
                  onEscribir={(id, v) => setEscritas((x) => ({ ...x, [id]: v }))}
                  errorEn={resumen.errorEn}
                  error={resumen.error}
                  idCampo={idCampoLinea}
                  idError={idErrorLinea}
                />
              ))}
            </ul>
          )}
        </section>

        {modo === "paquete" && (
          <section aria-label="Paquete nuevo" className="space-y-3 rounded-lg border border-borde p-3">
            <h3 className="text-sm font-semibold">3. Paquete nuevo</h3>
            <p className="text-xs text-tinta-suave">Código: {TEXTO_SE_NUMERA}.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" obligatorio>
                <Input value={paquete.nombre} onChange={(e) => ponerPaquete("nombre", e.target.value)} maxLength={MAX_NOMBRE_AGRUPADOR} />
              </Field>
              <Field label="Fecha de ingreso al stock" obligatorio error={errores.fecha} hint={`Desde el ${fechaPantalla(piso)}, cuando llega al CD.`}>
                <Input type="date" value={paquete.fecha} min={piso} onChange={(e) => ponerPaquete("fecha", e.target.value)} />
              </Field>
              <Field label="Responsable" hint="Vacío = hereda el del embarque.">
                <Select value={paquete.responsable} onChange={(e) => ponerPaquete("responsable", e.target.value)}>
                  <option value="">Hereda del embarque</option>
                  {asignables.map((a) => (
                    <option key={a.perfil_id} value={a.perfil_id}>
                      {etiquetaAsignable(a)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Nota">
                <Textarea value={paquete.nota} onChange={(e) => ponerPaquete("nota", e.target.value)} maxLength={MAX_NOTA_PAQUETE} rows={2} />
              </Field>
            </div>
          </section>
        )}

        {modo === "embarque" && (
          <section aria-label="Embarque nuevo" className="space-y-3 rounded-lg border border-borde p-3">
            <h3 className="text-sm font-semibold">3. Embarque nuevo</h3>
            <p className="text-sm">
              <span className="text-tinta-suave">Tipo y viaje (del embarque {embarque.codigo}):</span> {textoTipoYViaje(embarque)}
            </p>
            <p className="text-xs text-tinta-suave">Nace planificado. Si ya zarpó, confírmalo después con «Cambiar fechas».</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Código" hint={`Vacío = ${TEXTO_SE_NUMERA}.`}>
                <Input value={nuevo.codigo} onChange={(e) => ponerNuevo("codigo", e.target.value)} maxLength={30} className="uppercase" autoComplete="off" />
              </Field>
              <Field label="Nombre" obligatorio>
                <Input value={nuevo.nombre} onChange={(e) => ponerNuevo("nombre", e.target.value)} maxLength={MAX_NOMBRE_AGRUPADOR} />
              </Field>
              <Field label="Ingreso CD" obligatorio error={errores.llegada} hint="Llegada al centro de distribución. Obligatoria. Si solo sabes el mes, pon el 15.">
                <Input type="date" value={nuevo.llegada} min={nuevo.zarpe || undefined} onChange={(e) => ponerNuevo("llegada", e.target.value)} />
              </Field>
              <Field label="Ingreso al stock" error={errores.ingreso} hint="Vacío = el mismo día del Ingreso CD.">
                <Input type="date" value={nuevo.ingreso} onChange={(e) => ponerNuevo("ingreso", e.target.value)} />
              </Field>
              <Field label="Zarpe (salida)" error={errores.zarpe}>
                <Input type="date" value={nuevo.zarpe} max={nuevo.llegada || undefined} onChange={(e) => ponerNuevo("zarpe", e.target.value)} />
              </Field>
              {!esLocal && (
                <Field label="Arribo (puerto)">
                  <Input type="date" value={nuevo.arribo} onChange={(e) => ponerNuevo("arribo", e.target.value)} />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Inicio operativo" error={errores.inicioFecha}>
                  <Input type="date" value={nuevo.inicioFecha} onChange={(e) => setNuevo((f) => ({ ...f, inicioFecha: e.target.value, inicioHora: e.target.value === "" ? "" : f.inicioHora }))} />
                </Field>
                <Field label="Hora (opcional)">
                  <Input type="time" value={nuevo.inicioHora} onChange={(e) => ponerNuevo("inicioHora", e.target.value)} disabled={nuevo.inicioFecha === ""} />
                </Field>
              </div>
              <Field label="Origen" hint="Almacén o ciudad de donde sale.">
                <Input value={nuevo.origen} onChange={(e) => ponerNuevo("origen", e.target.value)} maxLength={MAX_ORIGEN_EMBARQUE} autoComplete="off" />
              </Field>
              <Field label="Puerto de embarque">
                <Input value={nuevo.puerto} onChange={(e) => ponerNuevo("puerto", e.target.value)} maxLength={MAX_PUERTO_EMBARQUE} autoComplete="off" />
              </Field>
              <Field label="Referencia logística" hint="BL, contenedor o guía de este otro contenedor.">
                <Input value={nuevo.referencia} onChange={(e) => ponerNuevo("referencia", e.target.value)} maxLength={MAX_REFERENCIA_LOGISTICA} autoComplete="off" />
              </Field>
              <Field label="Responsable" hint="Vacío = hereda el del viaje.">
                <Select value={nuevo.responsable} onChange={(e) => ponerNuevo("responsable", e.target.value)}>
                  <option value="">Hereda del viaje</option>
                  {asignables.map((a) => (
                    <option key={a.perfil_id} value={a.perfil_id}>
                      {etiquetaAsignable(a)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Nota" className="sm:col-span-2">
                <Textarea value={nuevo.nota} onChange={(e) => ponerNuevo("nota", e.target.value)} maxLength={MAX_NOTA_EMBARQUE} rows={2} />
              </Field>
            </div>
          </section>
        )}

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
          <Field label="Motivo" obligatorio hint="Queda en el historial del embarque.">
            <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={MAX_MOTIVO_MOVIMIENTO} rows={2} />
          </Field>
        </section>
      </div>
    </DialogoMovimiento>
  );
}

/**
 * Una OC en «Qué se parte»: plegada, una fila con «Toda la OC» (o «En parte»), su rótulo, proveedor, líneas, por ingresar y meses; desplegada,
 * sus líneas con «Unidades a partir». `oc` trae las líneas visibles (con el buscador, solo las que coinciden); `completa`, todas (marcar la OC
 * entera marca también las que la búsqueda oculta).
 */
export function FilaOcPartir({
  oc,
  completa,
  escritas,
  desplegada,
  onDesplegar,
  onMarcar,
  onEscribir,
  errorEn,
  error = null,
  idCampo,
  idError,
}: {
  oc: OcPartir;
  completa: OcPartir;
  escritas: Readonly<Record<string, string>>;
  desplegada: boolean;
  onDesplegar: () => void;
  onMarcar: (marcar: boolean) => void;
  onEscribir: (asignacionId: string, valor: string) => void;
  errorEn: string | null;
  /** El mensaje del error de `errorEn` (va debajo de esa línea, enlazado con `aria-describedby`). */
  error?: string | null;
  /** `id` del campo «Unidades a partir» de una línea (el destino del foco) y del mensaje de su error. */
  idCampo: (asignacionId: string) => string;
  idError: (asignacionId: string) => string;
}) {
  const estado = estadoOcPartir(completa, escritas);
  return (
    <li className="rounded-lg border border-borde bg-superficie" data-oc-partir={oc.rotulo} data-estado-oc={estado}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <label className="inline-flex items-center gap-2 text-sm tactil:min-h-11">
          <Checkbox checked={estado === "toda"} indeterminado={estado === "parte"} onChange={(v) => onMarcar(v)} label={`Toda la ${oc.rotulo}`} areaTactil={false} />
          <span className="font-medium">{estado === "parte" ? "En parte" : "Toda la OC"}</span>
        </label>
        <span className="min-w-0 flex-1 basis-48 text-sm">
          <span className="font-medium">{oc.numero_oc ? oc.rotulo : `${oc.numero} · sin OC`}</span>
          {oc.borrador && (
            <span className="ml-1.5">
              <Badge tono="neutro">Borrador</Badge>
            </span>
          )}
          <span className="block text-xs text-tinta-suave">
            {oc.proveedor} · {plural(completa.lineas.length, "línea", "líneas")} · <span className="num">{unidades(oc.porIngresar)} u</span> por ingresar · {textoMeses(oc.meses)}
          </span>
        </span>
        <Button tamano="sm" variante="fantasma" onClick={onDesplegar} aria-expanded={desplegada}>
          {desplegada ? "Ocultar líneas" : "Elegir líneas…"}
        </Button>
      </div>
      {desplegada && (
        <ul className="divide-y divide-borde border-t border-borde" aria-label={`Líneas de ${oc.rotulo}`}>
          {oc.lineas.map((l) => {
            const id = l.asignacion.id;
            const conError = errorEn === id;
            return (
              <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="min-w-0 flex-1 basis-48 text-xs">
                  <span className="block text-sm">
                    {l.texto}
                    {l.borrador && (
                      <span className="ml-1.5">
                        <Badge tono="neutro">Borrador</Badge>
                      </span>
                    )}
                  </span>
                  <span className="text-tinta-suave">
                    {l.paquete ? `Paquete ${l.paquete}` : "Sin paquete"} · {textoMeses([l.mes])} · <span className="num">{unidades(l.pendiente)} u</span> por ingresar
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Input
                    id={idCampo(id)}
                    inputMode="numeric"
                    value={escritas[id] ?? ""}
                    onChange={(e) => onEscribir(id, e.target.value)}
                    aria-label={`Unidades a partir de ${l.texto}, ${oc.rotulo}`}
                    aria-invalid={conError || undefined}
                    aria-describedby={conError && error ? idError(id) : undefined}
                    placeholder="0"
                    className="w-24 text-right num"
                    autoComplete="off"
                  />
                  <span className="whitespace-nowrap text-xs text-tinta-suave">de {unidades(l.pendiente)} u</span>
                  <Button tamano="sm" variante="fantasma" onClick={() => onEscribir(id, String(l.pendiente))} aria-label={`Partir todo de ${l.texto}, ${oc.rotulo}`}>
                    Todo
                  </Button>
                </span>
                {conError && error && (
                  <span id={idError(id)} className="block w-full text-xs font-medium text-alerta">
                    {error}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
