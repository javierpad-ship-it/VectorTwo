"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { AvisoPie } from "@/components/ui/aviso-pie";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { traerALaVista } from "@/components/ui/traer-a-la-vista";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { ETIQUETA_AVISO_AGRUPADOR, type MovimientoApi, type PlanMovimientoApi, type RespuestaMovimientoApi, type UbicacionMovimientoApi } from "@/lib/compras/agrupadores/tipos-api";
import { esPlan, useAccion, type ResultadoMovimiento } from "@/lib/compras/agrupadores/use-agrupadores";
import { plural } from "@/lib/formato";
import { mesCorto, unidades } from "../formato";
import { pideRelectura, textoErrorAccion } from "./vista-errores";
import { resumenPlan, textoAvisoDetalle } from "./vista-agrupadores";
import { frasesDelPlan } from "./vista-barrer";

const MAX_FILAS_VISTA = 50;

const textoUbicacion = (u: UbicacionMovimientoApi): string => `${mesCorto(u.periodo)} · ${u.embarque ? `Embarque ${u.embarque.codigo}` : "sin embarque"}${u.paquete ? ` · P ${u.paquete.codigo}` : ""}`;

const claveMovimiento = (m: MovimientoApi) => `${m.compra_numero}|${m.linea}|${textoUbicacion(m.de)}|${textoUbicacion(m.a)}`;

/**
 * Vista previa de un movimiento (ficha 08b §3, §4.2): la frase que dice qué mueve, los avisos (temporada, fusión de entregas, mes cerrado…
 * ninguno bloquea) y, debajo, de dónde a dónde va cada línea. El plan lo calcula el servidor con `?previsualizar=1`, sin escribir.
 */
export function VistaPreviaPlan({ plan, extra }: { plan: PlanMovimientoApi; extra?: ReactNode }) {
  return (
    <section aria-label="Vista previa" className="space-y-3 rounded-lg border border-marca/30 bg-marca-suave/40 p-3">
      <p className="text-sm font-medium text-tinta">{resumenPlan(plan)}</p>
      {extra}
      {plan.avisos.length > 0 && (
        <ul className="space-y-1 text-xs text-alerta">
          {plan.avisos.map((a, i) => (
            <li key={`${a.aviso}-${i}`}>⚠ {textoAvisoDetalle(a, ETIQUETA_AVISO_AGRUPADOR)}</li>
          ))}
        </ul>
      )}
      <MovimientosPlan plan={plan} />
    </section>
  );
}

/**
 * De dónde a dónde va cada línea de un plan (hasta `MAX_FILAS_VISTA`): en el celular una lista, cada movimiento en dos renglones; desde
 * 768 px, la tabla. La usan la vista previa de siempre y las de «Mover OC» y «Partir ingreso» (08m), que la pliegan.
 */
export function MovimientosPlan({ plan }: { plan: Pick<PlanMovimientoApi, "movimientos"> }) {
  const columnas: Columna<MovimientoApi>[] = [
    { clave: "compra", titulo: "Compra", render: (m) => <span className="whitespace-nowrap font-medium">{m.compra_numero}</span> },
    { clave: "linea", titulo: "Línea", render: (m) => <span className="text-xs">{m.linea}</span> },
    { clave: "de", titulo: "De", render: (m) => <span className="whitespace-nowrap text-xs">{textoUbicacion(m.de)}</span> },
    { clave: "a", titulo: "A", render: (m) => <span className="whitespace-nowrap text-xs">{textoUbicacion(m.a)}</span> },
    { clave: "unidades", titulo: "Unidades", className: "text-right", render: (m) => <span className="num">{unidades(m.unidades)}</span> },
  ];
  const mostradas = plan.movimientos.slice(0, MAX_FILAS_VISTA);
  if (plan.movimientos.length === 0) return null;
  return (
    <div className="space-y-1">
      {/* En el celular la tabla de cinco columnas se cortaba a la derecha (Cowork, sección AP, 2026-12-11): ahí va una lista, cada
          movimiento en dos renglones; desde 768 px, la tabla de siempre. */}
      <ul className="divide-y divide-borde rounded-md border border-borde bg-superficie md:hidden" aria-label="Movimientos">
        {mostradas.map((m) => (
          <li key={claveMovimiento(m)} className="px-3 py-2 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{m.compra_numero}</span>
              <span className="num shrink-0 font-medium">{unidades(m.unidades)} u</span>
            </div>
            <div className="text-tinta-suave">{m.linea}</div>
            <div>
              {textoUbicacion(m.de)} → {textoUbicacion(m.a)}
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <DataTable etiqueta="Movimientos" columnas={columnas} filas={mostradas} claveFila={claveMovimiento} />
      </div>
      {plan.movimientos.length > MAX_FILAS_VISTA && <p className="text-xs text-tinta-suave">Se muestran {MAX_FILAS_VISTA} de {plural(plan.movimientos.length, "movimiento", "movimientos")}.</p>}
    </div>
  );
}

/**
 * Lo que dice la vista previa de un movimiento entre paquetes además de su frase (ficha 08b-1b §4.5): los meses que se mueven, o que no se
 * mueve ninguno, y, si algún lote cambia de temporada, que se vuelve a repartir con la temporada del mes nuevo.
 */
export function ExtraMesesPlan({ plan }: { plan: PlanMovimientoApi }) {
  const f = frasesDelPlan(plan);
  return (
    <div className="space-y-1 text-sm">
      {f.sinCambioDeMes ? <p className="text-xs text-tinta-suave">No cambia el mes: el flujo no se mueve.</p> : <p className="font-medium">Cambia el mes: {f.meses.join("; ")}.</p>}
      {f.temporada.map((x) => (
        <p key={x} className="text-xs text-alerta">
          ⚠ {x}
        </p>
      ))}
    </div>
  );
}

/**
 * Cascarón de todo movimiento con vista previa (cambiar la fecha de llegada, asignar, quitar, pasar pendientes, mover un paquete):
 *
 *  1. La persona completa el formulario (`children`); cuando `cuerpo` es válido puede pulsar «Ver vista previa».
 *  2. La vista previa llama a la API con `?previsualizar=1` y guarda el plan con la forma del cuerpo que lo originó.
 *  3. «Aplicar» solo se habilita con un plan vigente (si la persona cambió algo, hay que volver a previsualizar) y manda el cuerpo con la
 *     `huella_plan` de lo que vio: el servidor reintenta una vez si la huella no cambió y, si no, responde `409 plan_cambio` (R19).
 *
 * Los errores de la API se muestran con `Alert`; `plan_cambio`, `compra_cambio` y `agrupador_cambio` descartan el plan y releen.
 */
export function DialogoMovimiento<C extends { huella_plan?: string }>({
  titulo,
  descripcion,
  cuerpo,
  llamar,
  onAplicado,
  onCerrar,
  onRecargar,
  textoAplicar = "Aplicar",
  confirmar,
  previaOpcional = false,
  textoError = textoErrorAccion,
  pista,
  ancho = "max-w-3xl",
  vistaExtra,
  destino = null,
  renderVista,
  resumenPie,
  reprevisualizarSiCambia = false,
  onFalta,
  children,
}: {
  titulo: string;
  descripcion?: string;
  /** El cuerpo listo para enviar, sin la huella; `null` si el formulario aún no es válido. */
  cuerpo: C | null;
  llamar: (cuerpo: C, previsualizar: boolean) => Promise<ResultadoMovimiento>;
  /** `plan` = la vista previa con la que se aplicó (`null` si se aplicó sin ella, con `previaOpcional`). */
  onAplicado: (r: RespuestaMovimientoApi, plan: PlanMovimientoApi | null) => void | Promise<void>;
  onCerrar: () => void;
  /** Relee la pantalla cuando lo que la persona veía ya no vale. */
  onRecargar?: () => void | Promise<void>;
  textoAplicar?: string;
  /** Texto de una confirmación (`useConfirmar`) antes de escribir (acciones que conviene reconfirmar). */
  confirmar?: (plan: PlanMovimientoApi) => string;
  /** `true` = «Aplicar» también vale sin vista previa (el movimiento no cambia de mes; con ella, igual se manda su huella). */
  previaOpcional?: boolean;
  /** El texto de un error de la API (por defecto, el mensaje del servidor o el de su código). */
  textoError?: (e: { mensaje: string; codigo: string | null }) => string;
  /** Qué falta para poder previsualizar, mientras `cuerpo` es nulo. */
  pista?: string;
  ancho?: string;
  /** Lo que la vista previa dice además del plan (p. ej. los cambios de fechas y los meses que se mueven, 08b-1b §4.3). */
  vistaExtra?: (plan: PlanMovimientoApi) => ReactNode;
  /**
   * A dónde va el movimiento cuando no está en `cuerpo` (el embarque elegido al asignar): entra en la firma, así que cambiar de destino, o
   * crear uno nuevo con la misma revisión, pide otra vista previa (QA de `0.32.8`).
   */
  destino?: string | null;
  /** 08m: la vista previa entera, en lugar de `VistaPreviaPlan` (Mover OC y Partir ingreso tienen su propio titular, sus OCs y su efecto). */
  renderVista?: (plan: PlanMovimientoApi) => ReactNode;
  /** 08m: una línea fija al pie, siempre visible aunque el cuerpo se desplace (el total de «Partir ingreso», también a 390 px). */
  resumenPie?: ReactNode;
  /**
   * 08m: si al aplicar el servidor responde `409 plan_cambio` (cambió lo que se iba a mover, o faltó la huella), relee, vuelve a pedir la
   * vista previa con el mismo formulario y avisa que hay que revisarla antes de aplicar otra vez.
   */
  reprevisualizarSiCambia?: boolean;
  /**
   * 08m: se llama cuando la persona pulsa «Ver vista previa» o el botón principal con el formulario incompleto (`cuerpo` nulo), además del
   * aviso en rojo al pie: el formulario lleva el foco al campo con el problema (en Partir, despliega la OC y enfoca la línea).
   */
  onFalta?: () => void;
  children: ReactNode;
}) {
  const accion = useAccion();
  const { confirmar: pedirConfirmacion, dialogo: dialogoConfirmar } = useConfirmar();
  const [guardado, setGuardado] = useState<{ firma: string; plan: PlanMovimientoApi } | null>(null);
  const firma = cuerpo === null ? null : JSON.stringify([destino, cuerpo]);
  const planVigente = guardado !== null && guardado.firma === firma ? guardado.plan : null;
  // En el celular un botón desactivado no explica nada (su `title` no se ve) y la vista previa queda fuera de la pantalla. El botón principal
  // solo se desactiva mientras trabaja: con datos que faltan, pulsarlo dice cuál en rojo al pie (pedido de Javier, 0.32.6); sin plan vigente,
  // calcula la vista previa y la trae a la vista; con plan vigente, aplica con su huella.
  const pidePrevia = cuerpo !== null && planVigente === null && !previaOpcional;
  const [fase, setFase] = useState<"previa" | "aplicar" | null>(null);
  const [pidioConFalta, setPidioConFalta] = useState(false);
  const [planCambio, setPlanCambio] = useState(false);
  const refPlan = useRef<HTMLDivElement>(null);
  const refError = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (planVigente !== null) traerALaVista(refPlan.current);
  }, [planVigente]);
  // El error sale arriba del cuerpo: en el celular, con el cuerpo desplazado hasta los botones, no se vería.
  useEffect(() => {
    if (accion.error) traerALaVista(refError.current);
  }, [accion.error]);

  async function previsualizar() {
    if (cuerpo === null || firma === null) {
      setPidioConFalta(true);
      onFalta?.();
      return;
    }
    setFase("previa");
    setPlanCambio(false);
    try {
      const r = await accion.ejecutar(() => llamar(cuerpo, true));
      if (!r.ok) {
        if (pideRelectura(r.error.codigo)) await onRecargar?.();
        return;
      }
      if (esPlan(r.valor)) setGuardado({ firma, plan: r.valor });
    } finally {
      setFase(null);
    }
  }

  async function aplicar() {
    if (cuerpo === null || (planVigente === null && !previaOpcional)) return;
    if (confirmar && planVigente !== null && !(await pedirConfirmacion({ titulo, mensaje: confirmar(planVigente), confirmar: textoAplicar, peligro: false }))) return;
    setFase("aplicar");
    setPlanCambio(false);
    try {
      const r = await accion.ejecutar(() => llamar(planVigente === null ? cuerpo : { ...cuerpo, huella_plan: planVigente.huella_plan }, false));
      if (!r.ok) {
        if (pideRelectura(r.error.codigo)) {
          setGuardado(null);
          await onRecargar?.();
        }
        if (reprevisualizarSiCambia && r.error.codigo === "plan_cambio" && firma !== null) {
          // El servidor no escribió nada: se calcula la vista previa nueva con lo mismo que la persona eligió y se le pide revisarla.
          setFase("previa");
          const p = await accion.ejecutar(() => llamar(cuerpo, true));
          if (p.ok && esPlan(p.valor)) {
            setGuardado({ firma, plan: p.valor });
            setPlanCambio(true);
          }
        }
        return;
      }
      if (!esPlan(r.valor)) await onAplicado(r.valor, planVigente);
    } finally {
      setFase(null);
    }
  }

  function pulsarPrincipal() {
    if (cuerpo === null) {
      setPidioConFalta(true);
      onFalta?.();
      return;
    }
    void (pidePrevia ? previsualizar() : aplicar());
  }

  const textoPie =
    cuerpo === null
      ? (pista ?? "Revisa los datos: falta completar alguno.")
      : pidePrevia && guardado === null && !accion.ocupado && !accion.error
        ? `Al pulsar «${textoAplicar}» verás primero la vista previa; revísala y vuelve a pulsarlo para aplicar.`
        : null;

  return (
    <Modal
      titulo={titulo}
      descripcion={descripcion}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho={ancho}
      pie={
        <>
          {resumenPie && <div className="w-full min-w-0 text-sm">{resumenPie}</div>}
          <AvisoPie texto={textoPie} falta={cuerpo === null && pidioConFalta} />
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button variante="secundario" onClick={() => void previsualizar()} disabled={accion.ocupado}>
            {fase === "previa" ? "Calculando…" : "Ver vista previa"}
          </Button>
          <Button onClick={pulsarPrincipal} disabled={accion.ocupado}>
            {fase === "aplicar" ? "Aplicando…" : fase === "previa" ? "Calculando…" : textoAplicar}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {accion.error && (
          <div ref={refError}>
            <Alert onCerrar={accion.limpiar}>{textoError(accion.error)}</Alert>
          </div>
        )}
        {children}
        {guardado !== null && planVigente === null && cuerpo !== null && <Alert tono="info">Cambiaste algo: vuelve a mirar la vista previa antes de aplicar.</Alert>}
        {planCambio && planVigente !== null && (
          <Alert tono="aviso" onCerrar={() => setPlanCambio(false)}>
            Lo que ibas a mover cambió mientras revisabas y no se aplicó nada. Esta es la vista previa nueva: revísala y vuelve a pulsar «{textoAplicar}».
          </Alert>
        )}
        {planVigente && <div ref={refPlan}>{renderVista ? renderVista(planVigente) : <VistaPreviaPlan plan={planVigente} extra={vistaExtra?.(planVigente)} />}</div>}
      </div>
      {dialogoConfirmar}
    </Modal>
  );
}
