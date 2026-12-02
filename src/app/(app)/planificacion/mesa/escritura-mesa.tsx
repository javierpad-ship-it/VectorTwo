"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/ui/data-table";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { Modal } from "@/components/ui/modal";
import { fechaHora } from "@/components/direccion/formato";
import { api, codigoDeError, ErrorApi } from "@/lib/api-client";
import { mensajeError, plural } from "@/lib/formato";
import type { LaminaPlanApi, LoteMesaApi, PlanEscrituraApi } from "@/lib/mesa/tipos-api";
import { useAccion, useLectura, type ErrorAccion } from "../proyeccion/use-proyeccion";
import {
  cuerpoAdoptar,
  cuerpoDeshacer,
  cuerpoSimular,
  enlaceProyeccion,
  ETIQUETA_CLASE,
  ETIQUETA_TIPO_LOTE,
  etiquetaBloque,
  etiquetaResultado,
  laminasPendientes,
  pideResimular,
  proyeccionPerdida,
  puedeDeshacer,
  seccionesPlan,
  tandasAEscribir,
  TEXTO_AVISO,
  TEXTO_FLUJO,
  TEXTO_OMITIDA_AJENO,
  TEXTO_REVISE,
  textoAdoptables,
  textoAntesDespues,
  textoBotonEscribir,
  textoCasillaAjenas,
  textoConfirmarDeshacer,
  textoEscrituraTerminada,
  textoLaminasLote,
  textoManual,
  textoNoCambio,
  textoNoSeToca,
  textoProgreso,
  textoResumen,
  textoVersiones,
  tituloDialogo,
  URL_ADOPTAR,
  URL_ESCRIBIR,
  URL_SIMULAR,
  urlDeshacer,
  urlEscrituras,
  type AlcanceEscritura,
  type TandaEscritura,
} from "./vista-escritura";

const nuevoId = (): string => crypto.randomUUID();

/**
 * Barra de la escritura (§4.7): «Escribir todas las aprobadas pendientes» e «Historial de escrituras» de la proyección destino (la elegida en la
 * barra superior). Sin proyección en trabajo no se puede escribir y lo dice.
 */
export function BarraEscritura({
  proyeccion,
  aprobadasSinEscribir,
  onEscribirTodas,
  onHistorial,
}: {
  proyeccion: { id: string; nombre: string } | null;
  /** Aprobadas del grupo que no están escritas ni adoptadas en esta proyección. */
  aprobadasSinEscribir: number;
  onEscribirTodas: () => void;
  onHistorial: () => void;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium text-tinta">Escritura en Vector2</p>
          <p className="break-words text-tinta-suave">
            {proyeccion
              ? `Destino: ${proyeccion.nombre} · ${plural(aprobadasSinEscribir, "aprobada sin escribir", "aprobadas sin escribir")} en este grupo`
              : "No hay proyección en trabajo del año: no se puede escribir."}
          </p>
        </div>
        {proyeccion && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button variante="secundario" className="h-11! flex-1 sm:flex-none" onClick={onHistorial}>
              Historial de escrituras
            </Button>
            <Button className="h-11! flex-1 px-5! sm:flex-none" onClick={onEscribirTodas}>
              Escribir todas las aprobadas pendientes
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

type Simulacion = { pedido: number; plan: PlanEscrituraApi | null; error: ErrorAccion | null };

/** `POST /escritura/simular` al abrir y con «Volver a simular»; el estado solo se toca dentro de la promesa (reglas de hooks de React 19). */
function useSimulacion(proyeccionId: string, alcance: AlcanceEscritura) {
  const [pedido, setPedido] = useState(1);
  const [res, setRes] = useState<Simulacion | null>(null);
  const cuerpo = useMemo(() => cuerpoSimular(proyeccionId, alcance), [proyeccionId, alcance]);
  useEffect(() => {
    let vigente = true;
    api
      .post<PlanEscrituraApi>(URL_SIMULAR, cuerpo)
      .then((plan) => {
        if (vigente) setRes({ pedido, plan, error: null });
      })
      .catch((e: unknown) => {
        if (vigente) setRes({ pedido, plan: null, error: { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null } });
      });
    return () => {
      vigente = false;
    };
  }, [cuerpo, pedido]);
  const resimular = useCallback(() => setPedido((n) => n + 1), []);
  const cargando = res === null || res.pedido !== pedido;
  return { plan: res?.plan ?? null, error: cargando ? null : (res?.error ?? null), cargando, resimular };
}

type Corrida = { tandas: TandaEscritura[]; hechas: number; enCurso: boolean; error: ErrorAccion | null; respuestas: unknown[] };

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-2" aria-label={titulo}>
      <h3 className="text-sm font-semibold text-tinta">{titulo}</h3>
      {children}
    </section>
  );
}

/** Nuevas y cambiadas: antes y después por año y bloque (tiendas actuales y aperturas por separado) y las filas a escribir. */
export function TablaLaminasPlan({ laminas, tiendas }: { laminas: LaminaPlanApi[]; tiendas: Readonly<Record<string, string>> }) {
  return (
    <DataTable
      etiqueta="Láminas a escribir"
      columnas={[
        {
          clave: "lamina",
          titulo: "Lámina",
          render: (l) => (
            <span className="block min-w-40">
              <span className="block font-medium text-tinta">{l.titulo}</span>
              <span className="block text-xs text-tinta-suave">{textoVersiones(l)}</span>
            </span>
          ),
        },
        {
          clave: "bloques",
          titulo: "Antes → después",
          render: (l) => (
            <ul className="min-w-52 space-y-0.5 font-mono text-xs tabular-nums">
              {l.bloques.map((b) => (
                <li key={b.clave} className={b.escribe ? "text-tinta" : "text-tinta-suave"}>
                  <span className="font-sans">{etiquetaBloque(b, tiendas)}:</span> {textoAntesDespues(b)}
                </li>
              ))}
            </ul>
          ),
        },
        { clave: "registros", titulo: "Filas a escribir", className: "text-right font-mono tabular-nums", render: (l) => String(l.registros_a_escribir) },
      ]}
      filas={laminas}
      claveFila={(l) => l.lamina_id}
    />
  );
}

/** La vista previa en el orden de §4.7 (presentacional: la usan el diálogo y las pruebas de render). */
export function VistaPreviaEscritura({
  plan,
  tiendas,
  marcadas,
  onMarcar,
  adoptando,
  onAdoptar,
}: {
  plan: PlanEscrituraApi;
  tiendas: Readonly<Record<string, string>>;
  marcadas: ReadonlySet<string>;
  onMarcar: (laminaId: string, v: boolean) => void;
  adoptando: boolean;
  onAdoptar: (() => void) | null;
}) {
  const s = seccionesPlan(plan);
  const nc = textoNoCambio(s);
  const hayEscritas = s.sinCambios.length + s.deriva.length > 0;
  return (
    <div className="min-w-0 space-y-5">
      <p className="text-sm text-tinta-suave">
        Proyección: <strong className="text-tinta">{plan.proyeccion.nombre}</strong>
        {plan.proyeccion.calculado_at ? ` (calculada el ${fechaHora(plan.proyeccion.calculado_at)})` : ""}
      </p>

      <Seccion titulo="1. No cambió nada">
        {hayEscritas ? (
          <Alert tono={nc.ok ? "exito" : "aviso"}>{nc.texto}</Alert>
        ) : (
          <p className="text-sm text-tinta-suave">Todavía no hay láminas escritas en esta proyección.</p>
        )}
        {s.deriva.length > 0 && (
          <>
            <p className="text-sm text-tinta">Estas láminas ya escritas no coinciden con lo aprobado: alguien cambió filas después en Por línea o la proyección se recalculó. No se reescriben.</p>
            <DataTable
              etiqueta="Deriva"
              columnas={[
                { clave: "lamina", titulo: "Lámina", render: (l) => <span className="font-medium">{l.titulo}</span> },
                { clave: "version", titulo: "Escrita con", render: (l) => textoVersiones(l) },
                { clave: "filas", titulo: "Filas distintas", className: "text-right font-mono tabular-nums", render: (l) => String(l.filas_distintas) },
              ]}
              filas={s.deriva}
              claveFila={(l) => l.lamina_id}
            />
          </>
        )}
      </Seccion>

      <Seccion titulo={`2. Láminas nuevas (${s.nuevas.length}) y cambiadas (${s.cambiadas.length})`}>
        {s.nuevas.length + s.cambiadas.length === 0 ? (
          <p className="text-sm text-tinta-suave">No hay láminas que escribir.</p>
        ) : (
          <TablaLaminasPlan laminas={[...s.nuevas, ...s.cambiadas]} tiendas={tiendas} />
        )}
        {plan.excede && <Alert tono="alerta">Un GML tiene {plan.excede.registros} registros (más de 2 000): esa lámina no se puede escribir de una vez.</Alert>}
      </Seccion>

      {s.adoptables.length > 0 && (
        <Seccion titulo="3. Adoptables">
          <Alert tono="neutro">
            <span className="block">{textoAdoptables(s.adoptables.length)}</span>
            <span className="mt-1 block text-xs text-tinta-suave">{s.adoptables.map((l) => l.titulo).join(" · ")}</span>
            {onAdoptar && (
              <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onAdoptar} disabled={adoptando}>
                {adoptando ? "Adoptando…" : s.adoptables.length === 1 ? "Adoptar" : "Adoptar todas"}
              </Button>
            )}
          </Alert>
        </Seccion>
      )}

      {s.conManual.length > 0 && (
        <Seccion titulo="4. Cifras fijadas a mano">
          <ul className="space-y-2">
            {s.conManual.map((l) => (
              <li key={l.lamina_id} className="min-w-0 rounded-lg border border-borde p-3 text-sm">
                <p className="break-words font-medium text-tinta">{l.titulo}</p>
                <ul className="mt-1 space-y-0.5 text-tinta">
                  {textoManual(l).map((t) => (
                    <li key={t} className="break-words">
                      {t}
                    </li>
                  ))}
                </ul>
                {l.manual.ajenas.length > 0 &&
                  (plan.puede_sobrescribir_ajeno ? (
                    <label className="mt-2 flex min-h-11 items-center gap-2">
                      <Checkbox checked={marcadas.has(l.lamina_id)} onChange={(v) => onMarcar(l.lamina_id, v)} label={textoCasillaAjenas(l)} />
                      <span className="break-words">{textoCasillaAjenas(l)}</span>
                    </label>
                  ) : (
                    <p className="mt-2 break-words">
                      <Badge tono="aviso">omitida</Badge> <span className="text-tinta-suave">{TEXTO_OMITIDA_AJENO}</span>
                    </p>
                  ))}
                {l.manual.ajenas.length > 0 && plan.puede_sobrescribir_ajeno && !marcadas.has(l.lamina_id) && (
                  <p className="mt-1 text-xs text-tinta-suave">Sin marcar, esta lámina no se escribe; las demás sí.</p>
                )}
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {(s.conAvisos.length > 0 || s.rechazadas.length > 0) && (
        <Seccion titulo="5. Avisos y rechazos">
          <ul className="space-y-2 text-sm">
            {s.conAvisos.map((l) => (
              <li key={l.lamina_id} className="min-w-0 rounded-lg border border-borde p-3">
                <p className="break-words font-medium text-tinta">
                  {l.titulo} <Badge tono="neutro">{ETIQUETA_CLASE[l.clase]}</Badge>
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-tinta">
                  {l.avisos.map((a) => (
                    <li key={a}>{TEXTO_AVISO[a] ?? a}</li>
                  ))}
                  {l.bloques
                    .filter((b) => !b.escribe)
                    .map((b) => (
                      <li key={b.clave} className="text-tinta-suave">
                        {textoNoSeToca(b, tiendas)}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
            {s.rechazadas.map((l) => (
              <li key={l.lamina_id}>
                <Alert tono="alerta">
                  <strong>{l.titulo}</strong> {l.rechazo?.mensaje ?? "no se puede escribir."}
                </Alert>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </div>
  );
}

/**
 * Diálogo de la escritura (§4.7): simula al abrir, muestra la vista previa y escribe por tandas con barra de progreso. Si una tanda falla, lista
 * lo pendiente y ofrece «Reintentar lo pendiente» con los mismos ids (la base responde `repetido` a lo ya aplicado). Mientras escribe no se cierra.
 */
export function DialogoEscritura({
  proyeccion,
  alcance,
  tiendas,
  onCerrar,
  onCambio,
}: {
  proyeccion: { id: string; nombre: string };
  alcance: AlcanceEscritura;
  tiendas: Readonly<Record<string, string>>;
  onCerrar: () => void;
  /** Se escribió o adoptó algo: la lista (badges) debe releerse. */
  onCambio: () => void;
}) {
  const sim = useSimulacion(proyeccion.id, alcance);
  const adoptar = useAccion();
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [revise, setRevise] = useState(false);
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const plan = sim.plan;
  const enCurso = corrida?.enCurso ?? false;
  const terminada = corrida !== null && !corrida.enCurso && corrida.error === null && corrida.hechas === corrida.tandas.length;
  // Las tandas que se mandarían ahora (sin ids: los ids se fijan al pulsar «Escribir» y se conservan para reintentar).
  const previas = useMemo(() => (plan ? tandasAEscribir(plan, marcadas, { confirmacion: "", nuevoId: () => "" }) : []), [plan, marcadas]);

  const resimular = () => {
    setCorrida(null);
    setRevise(false);
    setMensaje(null);
    adoptar.limpiar();
    sim.resimular();
  };

  const correr = async (tandas: TandaEscritura[], desde: number) => {
    const respuestas = corrida && desde > 0 ? [...corrida.respuestas] : [];
    setCorrida({ tandas, hechas: desde, enCurso: true, error: null, respuestas });
    for (let i = desde; i < tandas.length; i++) {
      try {
        respuestas.push(await api.post<unknown>(URL_ESCRIBIR, tandas[i].cuerpo));
        setCorrida({ tandas, hechas: i + 1, enCurso: true, error: null, respuestas: [...respuestas] });
      } catch (e) {
        setCorrida({ tandas, hechas: i, enCurso: false, error: { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null }, respuestas: [...respuestas] });
        if (i > 0) onCambio();
        return;
      }
    }
    setCorrida({ tandas, hechas: tandas.length, enCurso: false, error: null, respuestas: [...respuestas] });
    onCambio();
  };

  const escribir = () => {
    if (!plan || previas.length === 0 || !revise) return;
    setMensaje(null);
    void correr(tandasAEscribir(plan, marcadas, { confirmacion: nuevoId(), nuevoId }), 0);
  };

  const onAdoptar = async () => {
    if (!plan) return;
    const cuerpo = cuerpoAdoptar(plan, { confirmacion: nuevoId(), lote: nuevoId() });
    if (!cuerpo) return;
    setMensaje(null);
    const r = await adoptar.ejecutar(() => api.post<unknown>(URL_ADOPTAR, cuerpo));
    if (!r.ok) return;
    setMensaje(`${plural(cuerpo.laminas.length, "lámina adoptada", "láminas adoptadas")}: quedan enlazadas a lo aprobado sin cambiar ninguna fila.`);
    onCambio();
    sim.resimular();
  };

  const pendientes = corrida && corrida.error ? laminasPendientes(corrida.tandas, corrida.hechas) : [];
  const total = corrida?.tandas.length ?? 0;

  return (
    <Modal
      titulo={tituloDialogo(alcance)}
      descripcion="Vista previa de lo que se escribe en la proyección en trabajo. No se escribe nada hasta pulsar «Escribir»."
      ancho="max-w-4xl"
      cerrable={!enCurso && !adoptar.ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="fantasma" className="h-11! px-4!" onClick={onCerrar} disabled={enCurso || adoptar.ocupado}>
            {terminada ? "Cerrar" : "Cancelar"}
          </Button>
          {!terminada && (
            <Button variante="secundario" className="h-11! px-4!" onClick={resimular} disabled={enCurso || sim.cargando}>
              Volver a simular
            </Button>
          )}
          {plan && !corrida && (
            <Button className="h-11! px-4!" onClick={escribir} disabled={!revise || previas.length === 0 || adoptar.ocupado}>
              {previas.length === 0 ? "Nada que escribir" : textoBotonEscribir(previas)}
            </Button>
          )}
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        {sim.cargando && <p className="py-6 text-center text-sm text-tinta-suave">Simulando la escritura…</p>}
        {sim.error && (
          <Alert tono="alerta">
            <span className="block">{sim.error.mensaje}</span>
            <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={resimular}>
              Reintentar
            </Button>
          </Alert>
        )}
        {adoptar.error && (
          <Alert tono="alerta" onCerrar={adoptar.limpiar}>
            <span className="block">{adoptar.error.mensaje}</span>
            {pideResimular(adoptar.error.codigo) && (
              <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={resimular}>
                Volver a simular
              </Button>
            )}
          </Alert>
        )}
        {mensaje && (
          <Alert tono="exito" onCerrar={() => setMensaje(null)}>
            {mensaje}
          </Alert>
        )}

        {corrida && (
          <section aria-label="Progreso de la escritura" className="space-y-2">
            {corrida.enCurso && (
              <>
                <p className="text-sm text-tinta" aria-live="polite">
                  {textoProgreso(corrida.hechas, total)}
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-neutro-suave" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={corrida.hechas} aria-label="Tandas escritas">
                  <div className="h-full bg-marca transition-all" style={{ width: `${total === 0 ? 0 : (corrida.hechas / total) * 100}%` }} />
                </div>
              </>
            )}
            {corrida.error && (
              <Alert tono="alerta">
                <span className="block">{corrida.error.mensaje}</span>
                <span className="mt-1 block text-sm">
                  {corrida.hechas > 0 ? `Se escribieron ${corrida.hechas} de ${total} tandas. ` : "No se escribió ninguna tanda. "}
                  Pendiente: {pendientes.join(" · ")}
                </span>
                <span className="mt-2 flex flex-wrap gap-2">
                  {!pideResimular(corrida.error.codigo) && !proyeccionPerdida(corrida.error.codigo) && (
                    <Button className="h-11! px-5!" onClick={() => void correr(corrida.tandas, corrida.hechas)}>
                      Reintentar lo pendiente
                    </Button>
                  )}
                  <Button variante="secundario" className="h-11! px-5!" onClick={resimular}>
                    Volver a simular
                  </Button>
                </span>
              </Alert>
            )}
            {terminada && (
              <Alert tono="exito">
                <span className="block">{textoEscrituraTerminada(corrida.respuestas)}</span>
                <span className="mt-1 block">
                  {TEXTO_FLUJO}{" "}
                  <Link className="font-medium text-marca underline" href={enlaceProyeccion(proyeccion.id)}>
                    Ir a Proyección
                  </Link>
                </span>
              </Alert>
            )}
          </section>
        )}

        {plan && !terminada && (
          <>
            <VistaPreviaEscritura
              plan={plan}
              tiendas={tiendas}
              marcadas={marcadas}
              onMarcar={(id, v) =>
                setMarcadas((m) => {
                  const n = new Set(m);
                  if (v) n.add(id);
                  else n.delete(id);
                  return n;
                })
              }
              adoptando={adoptar.ocupado}
              onAdoptar={corrida ? null : () => void onAdoptar()}
            />
            {!corrida && previas.length > 0 && (
              <label className="flex min-h-11 items-center gap-2 rounded-lg border border-borde px-3 text-sm font-medium text-tinta">
                <Checkbox checked={revise} onChange={setRevise} label={TEXTO_REVISE} />
                <span>{TEXTO_REVISE}</span>
              </label>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/** Historial de escrituras de la proyección con «Deshacer» por lote (§4.7 «Después»; deshacer pide confirmar). */
export function DialogoHistorial({
  proyeccion,
  titulos,
  onCerrar,
  onCambio,
}: {
  proyeccion: { id: string; nombre: string };
  titulos: Readonly<Record<string, string>>;
  onCerrar: () => void;
  onCambio: () => void;
}) {
  const l = useLectura<{ lotes: LoteMesaApi[] }>(urlEscrituras(proyeccion.id));
  const accion = useAccion();
  const [aDeshacer, setADeshacer] = useState<LoteMesaApi | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const deshacer = async () => {
    if (!aDeshacer) return;
    const lote = aDeshacer;
    setMensaje(null);
    const r = await accion.ejecutar(() => api.post<unknown>(urlDeshacer(lote.id), cuerpoDeshacer({ lote: nuevoId(), confirmacion: nuevoId() })));
    setADeshacer(null);
    if (!r.ok) return;
    const resumen = r.valor && typeof r.valor === "object" ? textoResumen((r.valor as { resumen?: unknown }).resumen) : null;
    setMensaje(`Escritura del ${fechaHora(lote.created_at)} deshecha.${resumen ? ` ${resumen}.` : ""}`);
    onCambio();
    await l.recargar();
  };

  return (
    <>
      <Modal titulo={`Historial de escrituras · ${proyeccion.nombre}`} ancho="max-w-2xl" onCerrar={onCerrar} cerrable={!accion.ocupado}>
        <div className="min-w-0 space-y-3">
          {l.error && (
            <Alert tono="alerta">
              <span className="block">{l.error}</span>
              <Button variante="secundario" className="mt-2 h-11!" onClick={() => void l.recargar()}>
                Reintentar
              </Button>
            </Alert>
          )}
          {accion.error && (
            <Alert tono="alerta" onCerrar={accion.limpiar}>
              {accion.error.mensaje}
            </Alert>
          )}
          {mensaje && (
            <Alert tono="exito" onCerrar={() => setMensaje(null)}>
              {mensaje}
            </Alert>
          )}
          {l.cargando && !l.datos && <p className="py-4 text-center text-sm text-tinta-suave">Cargando el historial…</p>}
          {l.datos && l.datos.lotes.length === 0 && <p className="py-4 text-center text-sm text-tinta-suave">Todavía no se escribió nada de la mesa en esta proyección.</p>}
          {l.datos && l.datos.lotes.length > 0 && <ListaLotes lotes={l.datos.lotes} titulos={titulos} ocupado={accion.ocupado} onDeshacer={setADeshacer} />}
        </div>
      </Modal>
      {aDeshacer && (
        <DialogoConfirmar
          titulo="Deshacer esta escritura"
          mensaje={textoConfirmarDeshacer(aDeshacer, fechaHora(aDeshacer.created_at))}
          confirmar="Deshacer"
          ocupado={accion.ocupado}
          onConfirmar={() => void deshacer()}
          onCancelar={() => setADeshacer(null)}
        />
      )}
    </>
  );
}

/** Los lotes del historial (presentacional). */
export function ListaLotes({ lotes, titulos, ocupado, onDeshacer }: { lotes: readonly LoteMesaApi[]; titulos: Readonly<Record<string, string>>; ocupado: boolean; onDeshacer: (l: LoteMesaApi) => void }) {
  return (
    <ol className="space-y-3">
      {lotes.map((x) => {
        const resumen = textoResumen(x.resumen);
        return (
          <li key={x.id} className="min-w-0 rounded-lg border border-borde p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tono={x.tipo === "mesa" ? "marca" : "neutro"}>{ETIQUETA_TIPO_LOTE[x.tipo]}</Badge>
              {x.deshecho && <Badge tono="aviso">deshecho</Badge>}
              <span className="text-tinta-suave">
                {x.usuario_nombre ?? "—"} · {fechaHora(x.created_at)}
              </span>
            </div>
            <p className="mt-1 text-tinta">{textoLaminasLote(x)}</p>
            {resumen && <p className="mt-0.5 font-mono text-xs tabular-nums text-tinta-suave">{resumen}</p>}
            {x.laminas.length > 0 && (
              <p className="mt-1 break-words text-xs text-tinta-suave">
                {x.laminas.map((y) => `${titulos[y.lamina_id] ?? y.lamina_id}${y.version !== null ? ` v${y.version}` : ""} (${etiquetaResultado(y.resultado)})`).join(" · ")}
              </p>
            )}
            {puedeDeshacer(x) && (
              <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => onDeshacer(x)} disabled={ocupado}>
                Deshacer
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
