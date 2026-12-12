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
  agruparEscrituras,
  cuerpoDeshacer,
  cuerpoSimular,
  enlaceProyeccion,
  ETIQUETA_CLASE,
  ETIQUETA_TIPO_LOTE,
  etiquetaBloque,
  etiquetaResultado,
  laminasPendientes,
  leerVistaPreviaDeshacer,
  listaDeriva,
  lotesConParcial,
  nombreLaminaHistorial,
  pideResimular,
  proyeccionPerdida,
  puedeDeshacer,
  seccionesPlan,
  tandasAEscribir,
  TEXTO_AVISO,
  TEXTO_DERIVA,
  TEXTO_DERIVA_AJENA,
  TEXTO_DESHECHA_EN_PARTE,
  TEXTO_ESCRITA_PARCIAL,
  TEXTO_LAMINA_DESACTUALIZADA,
  TEXTO_OMITIDA_AJENO,
  TEXTO_REVISE,
  textoAdoptables,
  textoAntesDespues,
  textoBotonEscribir,
  textoCasillaAjenas,
  textoCasillaDeriva,
  textoConfirmarDeshacer,
  textoDetalleDeriva,
  textoEscrituraTerminada,
  textoFijaVigente,
  textoLaminasLote,
  textoManual,
  textoNoCambio,
  textoNoSeToca,
  textoProgreso,
  textoRechazo,
  textoTandas,
  textoResumen,
  textoDestinoEscritura,
  textoFlujoTrasEscribir,
  textoVersiones,
  textoVistaPreviaDeshacer,
  tituloDialogo,
  URL_ADOPTAR,
  URL_ESCRIBIR,
  URL_SIMULAR,
  urlDeshacer,
  urlEscrituras,
  type AlcanceEscritura,
  type DestinoEscrituraMesa,
  type EscrituraHistorial,
  type TandaEscritura,
  type VistaPreviaDeshacer,
} from "./vista-escritura";

const nuevoId = (): string => crypto.randomUUID();

/**
 * Barra de la escritura (§4.7): «Escribir todas las aprobadas pendientes» e «Historial de escrituras» de la proyección destino (la elegida en la
 * barra superior). Sin proyección en trabajo no se puede escribir y lo dice.
 */
export function BarraEscritura({
  proyeccion,
  anio,
  aprobadasSinEscribir,
  onEscribirTodas,
  onHistorial,
}: {
  /** 07k: con la viva (`es_viva`), «Escribe en: Proyección …». */
  proyeccion: DestinoEscrituraMesa | null;
  /** Año de la mesa (rótulo de la viva si la API no trae el de la proyección). */
  anio: number;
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
            {proyeccion ? textoDestinoEscritura(proyeccion, anio, aprobadasSinEscribir) : "No hay proyección en trabajo del año: no se puede escribir."}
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

type Simulacion = { pedido: number; clave: string; incluir: string[]; plan: PlanEscrituraApi | null; error: ErrorAccion | null };

/**
 * `POST /escritura/simular` al abrir, con «Volver a simular» y cada vez que cambian las láminas de «Deriva» marcadas (las tandas dependen de ellas).
 * Devuelve también la lista `incluir` con la que se simuló el plan que se muestra: es la que viaja en cada tanda. El estado solo se toca dentro de la
 * promesa (reglas de hooks de React 19).
 */
function useSimulacion(proyeccionId: string, alcance: AlcanceEscritura, incluirDeriva: readonly string[]) {
  const [pedido, setPedido] = useState(1);
  const [res, setRes] = useState<Simulacion | null>(null);
  const clave = incluirDeriva.join("|");
  const cuerpo = useMemo(() => cuerpoSimular(proyeccionId, alcance, clave === "" ? [] : clave.split("|")), [proyeccionId, alcance, clave]);
  useEffect(() => {
    let vigente = true;
    api
      .post<PlanEscrituraApi>(URL_SIMULAR, cuerpo)
      .then((plan) => {
        if (vigente) setRes({ pedido, clave: cuerpo.incluir_deriva.join("|"), incluir: cuerpo.incluir_deriva, plan, error: null });
      })
      .catch((e: unknown) => {
        if (vigente)
          setRes({ pedido, clave: cuerpo.incluir_deriva.join("|"), incluir: cuerpo.incluir_deriva, plan: null, error: { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null } });
      });
    return () => {
      vigente = false;
    };
  }, [cuerpo, pedido]);
  const resimular = useCallback(() => setPedido((n) => n + 1), []);
  const cargando = res === null || res.pedido !== pedido || res.clave !== clave;
  return { plan: res?.plan ?? null, incluir: res?.incluir ?? [], error: cargando ? null : (res?.error ?? null), cargando, resimular };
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

/**
 * Nuevas y cambiadas: antes y después por año y bloque (tiendas actuales y aperturas por separado) y las filas a escribir. Dos columnas sin anchos
 * mínimos y cada bloque apilado (la etiqueta encima de su «antes → después»): a 390 px se lee entero sin desplazar la tabla de lado.
 */
export function TablaLaminasPlan({ laminas, tiendas }: { laminas: LaminaPlanApi[]; tiendas: Readonly<Record<string, string>> }) {
  return (
    <DataTable
      etiqueta="Láminas a escribir"
      columnas={[
        {
          clave: "lamina",
          titulo: "Lámina",
          render: (l) => (
            <span className="block min-w-0 break-words">
              <span className="block font-medium text-tinta">{l.titulo}</span>
              <span className="block text-xs text-tinta-suave">{textoVersiones(l)}</span>
              <span className="mt-1 block font-mono text-xs tabular-nums text-tinta-suave">{plural(l.registros_a_escribir, "fila a escribir", "filas a escribir")}</span>
            </span>
          ),
        },
        {
          clave: "bloques",
          titulo: "Antes → después",
          render: (l) => (
            <ul className="min-w-0 space-y-1 text-xs">
              {l.bloques.map((b) => (
                <li key={b.clave} className={`break-words ${b.escribe && b.fija_vigente !== true ? "text-tinta" : "text-tinta-suave"}`}>
                  <span className="block">{etiquetaBloque(b, tiendas)}</span>
                  <span className="block font-mono tabular-nums">{textoAntesDespues(b)}</span>
                </li>
              ))}
            </ul>
          ),
        },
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
  deriva = new Set<string>(),
  onDeriva = null,
}: {
  plan: PlanEscrituraApi;
  tiendas: Readonly<Record<string, string>>;
  marcadas: ReadonlySet<string>;
  onMarcar: (laminaId: string, v: boolean) => void;
  adoptando: boolean;
  onAdoptar: (() => void) | null;
  /** Láminas de «Deriva» marcadas para reescribir (`incluir_deriva`). */
  deriva?: ReadonlySet<string>;
  /** Marca o desmarca una lámina de «Deriva»; `null` = no se puede cambiar (escribiendo o simulando). */
  onDeriva?: ((laminaId: string, v: boolean) => void) | null;
}) {
  const s = seccionesPlan(plan, deriva);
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
            <p className="text-sm text-tinta">{TEXTO_DERIVA}</p>
            <ul className="space-y-2" aria-label="Deriva">
              {s.deriva.map((l) => {
                const bloqueada = l.omitida_manual_ajeno && !plan.puede_sobrescribir_ajeno;
                return (
                  <li key={l.lamina_id} className="min-w-0 rounded-lg border border-borde p-3 text-sm">
                    <label className="flex min-h-11 items-center gap-3">
                      <Checkbox
                        checked={deriva.has(l.lamina_id) && !bloqueada}
                        disabled={onDeriva === null || bloqueada}
                        onChange={(v) => onDeriva?.(l.lamina_id, v)}
                        label={textoCasillaDeriva(l)}
                        className="shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block break-words font-medium text-tinta">
                          {l.titulo} <Badge tono="alerta">Deriva</Badge>
                        </span>
                        <span className="block break-words text-xs text-tinta-suave">{textoDetalleDeriva(l)}</span>
                      </span>
                    </label>
                    {bloqueada && <p className="mt-1 break-words text-xs text-tinta-suave">{TEXTO_DERIVA_AJENA}</p>}
                    {deriva.has(l.lamina_id) && !bloqueada && (
                      <ul className="mt-2 space-y-0.5 font-mono text-xs tabular-nums">
                        {l.bloques.map((b) => (
                          <li key={b.clave} className={b.escribe && b.fija_vigente !== true ? "text-tinta" : "text-tinta-suave"}>
                            <span className="font-sans">{etiquetaBloque(b, tiendas)}:</span> {textoAntesDespues(b)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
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
                    .filter((b) => !b.escribe || b.fija_vigente === true)
                    .map((b) => (
                      <li key={b.clave} className="text-tinta-suave">
                        {b.fija_vigente === true ? textoFijaVigente(b) : textoNoSeToca(b, tiendas)}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
            {s.rechazadas.map((l) => (
              <li key={l.lamina_id}>
                <Alert tono="alerta">
                  <strong>{l.titulo}</strong> {textoRechazo(l)}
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
  proyeccion: DestinoEscrituraMesa;
  alcance: AlcanceEscritura;
  tiendas: Readonly<Record<string, string>>;
  onCerrar: () => void;
  /** Se escribió o adoptó algo: la lista (badges) debe releerse. */
  onCambio: () => void;
}) {
  const [deriva, setDeriva] = useState<readonly string[]>([]);
  const sim = useSimulacion(proyeccion.id, alcance, deriva);
  const adoptar = useAccion();
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [revise, setRevise] = useState(false);
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const plan = sim.plan;
  const enCurso = corrida?.enCurso ?? false;
  const terminada = corrida !== null && !corrida.enCurso && corrida.error === null && corrida.hechas === corrida.tandas.length;
  // Las tandas que se mandarían ahora (sin ids: los ids se fijan al pulsar «Escribir» y se conservan para reintentar).
  // Las tandas se arman con la lista de «Deriva» con que se simuló el plan a la vista (la misma en todas las tandas).
  const incluir = sim.incluir;
  const previas = useMemo(() => (plan ? tandasAEscribir(plan, marcadas, { confirmacion: "", nuevoId: () => "" }, incluir) : []), [plan, marcadas, incluir]);
  const derivaMarcada = useMemo(() => new Set(deriva), [deriva]);

  const marcarDeriva = (id: string, v: boolean) => {
    // Cambia lo que se escribe: se vuelve a simular (el hook lo hace al cambiar la lista) y hay que volver a revisar.
    setRevise(false);
    setDeriva((d) => listaDeriva(v ? [...d, id] : d.filter((x) => x !== id)));
  };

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
    if (!plan || sim.cargando || previas.length === 0 || !revise) return;
    setMensaje(null);
    void correr(tandasAEscribir(plan, marcadas, { confirmacion: nuevoId(), nuevoId }, incluir), 0);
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
            <Button className="h-11! px-4!" onClick={escribir} disabled={!revise || sim.cargando || previas.length === 0 || adoptar.ocupado}>
              {previas.length === 0 ? "Nada que escribir" : textoBotonEscribir(previas)}
            </Button>
          )}
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        {sim.cargando && (
          <p className="py-6 text-center text-sm text-tinta-suave" aria-live="polite">
            Simulando la escritura…
          </p>
        )}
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
            {adoptar.error.codigo === "lamina_desactualizada" && <span className="mt-1 block">{TEXTO_LAMINA_DESACTUALIZADA}</span>}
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
                {corrida.error.codigo === "lamina_desactualizada" && <span className="mt-1 block font-medium">{TEXTO_LAMINA_DESACTUALIZADA}</span>}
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
                  {textoFlujoTrasEscribir(proyeccion)}{" "}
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
              deriva={derivaMarcada}
              onDeriva={corrida || adoptar.ocupado ? null : marcarDeriva}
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

/** Historial de escrituras de la proyección con «Deshacer» por escritura, todas sus tandas juntas (§4.7 «Después»; deshacer pide confirmar). */
export function DialogoHistorial({
  proyeccion,
  titulos,
  resaltada = null,
  onCerrar,
  onCambio,
}: {
  proyeccion: { id: string; nombre: string };
  titulos: Readonly<Record<string, string>>;
  /** 07k E2a (decisión 439): el lote (`?escritura=`) cuya escritura se resalta; un id que no esté en el historial se ignora en silencio. */
  resaltada?: string | null;
  onCerrar: () => void;
  onCambio: () => void;
}) {
  const l = useLectura<{ lotes: LoteMesaApi[] }>(urlEscrituras(proyeccion.id));
  const accion = useAccion();
  const [aDeshacer, setADeshacer] = useState<EscrituraHistorial | null>(null);
  const [previa, setPrevia] = useState<EstadoPreviaDeshacer | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  /** Abre la confirmación y pide la vista previa (`simular: true`): cuántos registros vuelven, cuántos se conservan y cuántas filas ya no están. */
  const pedirDeshacer = (escritura: EscrituraHistorial) => {
    const loteId = escritura.lote_id;
    setADeshacer(escritura);
    setPrevia({ loteId, vista: null, error: null });
    api
      .post<unknown>(urlDeshacer(loteId), cuerpoDeshacer({ lote: nuevoId(), confirmacion: nuevoId() }, true))
      .then((r) => setPrevia((p) => (p?.loteId === loteId ? { loteId, vista: leerVistaPreviaDeshacer(r), error: null } : p)))
      .catch((e: unknown) => setPrevia((p) => (p?.loteId === loteId ? { loteId, vista: null, error: mensajeError(e) } : p)));
  };

  const cancelarDeshacer = () => {
    setADeshacer(null);
    setPrevia(null);
  };

  const deshacer = async () => {
    if (!aDeshacer) return;
    const lote = aDeshacer;
    setMensaje(null);
    const r = await accion.ejecutar(() => api.post<unknown>(urlDeshacer(lote.lote_id), cuerpoDeshacer({ lote: nuevoId(), confirmacion: nuevoId() })));
    cancelarDeshacer();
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
          {l.datos && l.datos.lotes.length > 0 && <ListaLotes lotes={l.datos.lotes} titulos={titulos} ocupado={accion.ocupado} onDeshacer={pedirDeshacer} resaltada={resaltada} />}
        </div>
      </Modal>
      {aDeshacer && (
        <DialogoConfirmar
          titulo="Deshacer esta escritura"
          mensaje={`${textoConfirmarDeshacer(aDeshacer, fechaHora(aDeshacer.created_at))} ${textoPreviaDeshacer(previa?.loteId === aDeshacer.lote_id ? previa : null)}`}
          confirmar="Deshacer"
          ocupado={accion.ocupado}
          onConfirmar={() => void deshacer()}
          onCancelar={cancelarDeshacer}
        />
      )}
    </>
  );
}

type EstadoPreviaDeshacer = { loteId: string; vista: VistaPreviaDeshacer | null; error: string | null };

/** La vista previa dentro del texto de la confirmación: mientras se calcula, el resultado o por qué no se pudo calcular (el error no se traga). */
export function textoPreviaDeshacer(p: Pick<EstadoPreviaDeshacer, "vista" | "error"> | null): string {
  if (!p || (p.vista === null && p.error === null)) return "Calculando lo que se restaura…";
  if (p.error !== null) return `No se pudo calcular la vista previa: ${p.error}`;
  return p.vista ? textoVistaPreviaDeshacer(p.vista) : "";
}

/**
 * El historial, una entrada por escritura (sus tandas agrupadas por `confirmacion_id`) con un solo «Deshacer» (presentacional). 07k E2a: la escritura
 * que contiene el lote `resaltada` (cualquiera de sus tandas) va marcada, con `aria-current`, y se desplaza a la vista al abrir.
 */
export function ListaLotes({
  lotes,
  titulos,
  ocupado,
  onDeshacer,
  resaltada = null,
}: {
  lotes: readonly LoteMesaApi[];
  titulos: Readonly<Record<string, string>>;
  ocupado: boolean;
  onDeshacer: (e: EscrituraHistorial) => void;
  resaltada?: string | null;
}) {
  // Referencia estable: desplaza solo al montar la entrada resaltada, no en cada render.
  const alMontarResaltada = useCallback((el: HTMLLIElement | null) => {
    el?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return (
    <ol className="space-y-3">
      {agruparEscrituras(lotes).map((x) => {
        const resumen = textoResumen(x.resumen);
        const esResaltada = esEscrituraResaltada(x, resaltada);
        return (
          <li
            key={x.clave}
            ref={esResaltada ? alMontarResaltada : undefined}
            aria-current={esResaltada ? "true" : undefined}
            className={`min-w-0 rounded-lg border p-3 text-sm ${esResaltada ? "border-marca bg-marca-suave/40 ring-2 ring-marca/40" : "border-borde"}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {esResaltada && <Badge tono="marca">La que buscabas</Badge>}
              <Badge tono={x.tipo === "mesa" ? "marca" : "neutro"}>{ETIQUETA_TIPO_LOTE[x.tipo]}</Badge>
              {x.tandas > 1 && <Badge tono="neutro">{textoTandas(x.tandas)}</Badge>}
              {x.deshecho && <Badge tono="aviso">deshecho</Badge>}
              {x.deshecho_en_parte && <Badge tono="aviso">deshecha en parte</Badge>}
              <span className="text-tinta-suave">
                {x.usuario_nombre ?? "—"} · {fechaHora(x.created_at)}
              </span>
            </div>
            <p className="mt-1 text-tinta">{textoLaminasLote(x)}</p>
            {resumen && <p className="mt-0.5 font-mono text-xs tabular-nums text-tinta-suave">{resumen}</p>}
            {x.laminas.length > 0 && (
              <p className="mt-1 break-words text-xs text-tinta-suave">
                {x.laminas.map((y) => `${nombreLaminaHistorial(y, titulos)}${y.version !== null ? ` v${y.version}` : ""} (${etiquetaResultado(y.resultado)})`).join(" · ")}
              </p>
            )}
            {lotesConParcial(x) > 0 && (
              <p className="mt-1 break-words text-xs text-tinta">
                <Badge tono="aviso">escrita a medias</Badge> {TEXTO_ESCRITA_PARCIAL}
              </p>
            )}
            {x.deshecho_en_parte && <p className="mt-1 break-words text-xs text-tinta">{TEXTO_DESHECHA_EN_PARTE}</p>}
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

/**
 * 07k E2a: ¿es la escritura del lote `loteId` (una de sus tandas; un deshacer de la mesa es su propia entrada, con su propio lote)? `null` no resalta
 * nada.
 */
export function esEscrituraResaltada(x: Pick<EscrituraHistorial, "lotes">, loteId: string | null): boolean {
  return loteId !== null && x.lotes.some((l) => l.id === loteId);
}
