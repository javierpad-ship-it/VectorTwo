"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chips } from "@/components/ui/chips";
import { EmptyState } from "@/components/ui/empty-state";
import type { BloqueoCierreApi, CierreApi, EmbarqueVacioApi, GrupoCompraLlegadaApi, GrupoEmbarqueLlegadaApi, PaqueteLlegadaApi, VistaCerrarLlegadasApi } from "@/lib/compras/agrupadores/tipos-api";
import { MAX_GRUPOS_CIERRE } from "@/lib/compras/agrupadores/tipos";
import { useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import { previsualizarCierre, useLlegadas } from "@/lib/compras/agrupadores/use-llegadas";
import { fechaLima, mesLargo, unidades } from "../formato";
import type { ContextoAgrupadores } from "./contexto";
import { DialogoCerrarLlegadas } from "./dialogo-cerrar-llegadas";
import { DialogoDeshacerCierre } from "./dialogo-deshacer-cierre";
import { DialogoReprogramarLlegada } from "./dialogo-reprogramar-llegada";
import { LeyendaColorMes, TarjetaEmbarque } from "./tarjeta-embarque";
import { textoErrorAccion } from "./vista-errores";
import { FILTROS_LLEGADA, mioEfectivo, puedeCerrarLlegadas } from "./vista-agrupadores";
import {
  alternar,
  avisosLlegada,
  cabeceraPorCerrar,
  claveGrupo,
  claveVacio,
  cierresTruncados,
  conteosLlegada,
  cuerpoCerrar,
  detallePaquete,
  ETIQUETA_FILTRO_LLEGADA,
  filtrarLlegadas,
  filtrarVacios,
  grupoCerrarDe,
  grupoCerrarPaquete,
  grupoCerrarVacio,
  hayLlegadasMias,
  hrefCompra,
  NOTA_REPROGRAMAR,
  notaCerrar,
  objetivoDeGrupo,
  objetivoDePaquete,
  paqueteConVencido,
  reaccionError,
  resumenSeleccion,
  sePuedeCerrar,
  subtituloCompraLlegada,
  TEXTO_DATOS_CAMBIARON,
  textoCerrarSeleccionados,
  textoCierre,
  textoCierresTruncados,
  textoCompraLlegada,
  textoExcedeSeleccion,
  textoNoVencido,
  textoReprogramado,
  unidadesConSinOc,
  tituloCierres,
  tituloPaquete,
  tituloVacios,
  textoCierreHecho,
  totalesDe,
  type GrupoCerrarCuerpo,
  type ObjetivoReprogramar,
} from "./vista-por-cerrar";

type Dialogo =
  | { tipo: "cerrar"; grupos: GrupoCerrarCuerpo[]; vista: VistaCerrarLlegadasApi; limpiar: "grupos" | "vacios" | "nada" }
  | { tipo: "reprogramar"; objetivo: ObjetivoReprogramar }
  | { tipo: "deshacer"; cierre: CierreApi };

/** La lectura de `GET /api/compras/llegadas` (la de `useLlegadas`). */
export type LecturaLlegadas = ReturnType<typeof useLlegadas>;

type PaqueteConId = PaqueteLlegadaApi & { paquete: NonNullable<PaqueteLlegadaApi["paquete"]> };
const tienePaquete = (p: PaqueteLlegadaApi): p is PaqueteConId => p.paquete !== null;

/**
 * La pestaña «Por cerrar» de Viajes y embarques (ficha 08e §5.2): los embarques (con la tarjeta de 08f y un pie de acciones) y las compras
 * sin embarque con ingreso anterior al periodo actual que «Por recibir» sigue esperando. No aplica el viaje activo. Planner y admin cierran
 * (uno, en bloque o un paquete desde el despliegue), marcan recibidos los embarques vacíos y deshacen cierres; los tres roles reprograman.
 * Toda acción va con vista previa. `onCambio` avisa al panel (la alerta y el conteo de la pestaña se releen).
 */
export function PanelPorCerrar({ ctx, onCambio, lectura: lecturaPanel }: { ctx: ContextoAgrupadores; onCambio: () => void | Promise<void>; lectura?: LecturaLlegadas | null }) {
  const { rol, perfilId, parametros } = ctx;
  const puedeCerrar = puedeCerrarLlegadas(rol);
  // El comprador ya la lee en el panel (de ahí sale el «(n)» de la pestaña): se reutiliza para no pedirla dos veces.
  const propia = useLlegadas(!lecturaPanel);
  const lectura = lecturaPanel ?? propia;
  const accion = useAccion();
  const [hoy] = useState(() => fechaLima());
  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set());
  const [seleccionVacios, setSeleccionVacios] = useState<Set<string>>(() => new Set());
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set());
  const [pidiendo, setPidiendo] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);

  const datos = lectura.datos?.estado === "ok" ? lectura.datos : null;
  const grupos = useMemo(() => datos?.grupos ?? [], [datos]);
  const vaciosTodos = useMemo(() => datos?.vacios ?? [], [datos]);
  const hayMios = hayLlegadasMias(grupos, vaciosTodos, perfilId);
  const mio = mioEfectivo(parametros.mio, rol, hayMios);
  const visibles = useMemo(() => filtrarLlegadas(grupos, parametros.llegada, mio, perfilId), [grupos, parametros.llegada, mio, perfilId]);
  const conteos = useMemo(() => conteosLlegada(grupos, mio, perfilId), [grupos, mio, perfilId]);
  const vacios = useMemo(() => filtrarVacios(vaciosTodos, parametros.llegada, mio, perfilId), [vaciosTodos, parametros.llegada, mio, perfilId]);
  const sel = resumenSeleccion(visibles, seleccion);
  const vaciosElegidos = vacios.filter((v) => seleccionVacios.has(claveVacio(v)));

  async function recargar() {
    accion.limpiar();
    await Promise.all([lectura.recargar(), onCambio()]);
  }
  async function datosCambiaron() {
    setDialogo(null);
    ctx.setMensaje({ tono: "alerta", texto: TEXTO_DATOS_CAMBIARON });
    await recargar();
  }

  async function abrirCierre(gs: GrupoCerrarCuerpo[], clave: string, limpiar: "grupos" | "vacios" | "nada") {
    if (!datos || gs.length === 0) return;
    ctx.setMensaje(null);
    setPidiendo(clave);
    const r = await accion.ejecutar(() => previsualizarCierre(cuerpoCerrar(gs, datos.k_prima)));
    setPidiendo(null);
    if (!r.ok) {
      if (reaccionError(r.error.codigo) === "recargar") {
        accion.limpiar();
        await datosCambiaron();
      }
      return;
    }
    setDialogo({ tipo: "cerrar", grupos: gs, vista: r.valor, limpiar });
  }

  function alternarAbierto(clave: string) {
    setAbiertos((a) => alternar(a, clave, !a.has(clave)));
  }

  // ── Estados de carga ──
  if (lectura.cargando && !lectura.datos) return <p className="py-8 text-center text-sm text-tinta-suave">Cargando lo que falta cerrar…</p>;
  if (lectura.error && !lectura.datos)
    return (
      <Alert onCerrar={() => lectura.setError(null)}>
        {lectura.error}{" "}
        <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void lectura.recargar()}>
          Recargar
        </button>
      </Alert>
    );
  if (lectura.datos?.estado === "sin_mes") return <EmptyState titulo="Todavía no hay stock cargado: no hay con qué comparar." detalle="Cuando se publique un mes en Venta y stock, aquí aparecerá lo que debía entrar hasta ese mes." />;
  if (!datos) return null;

  const cab = cabeceraPorCerrar(datos.k_prima, datos.periodo_actual, totalesDe(visibles));
  const ofrecerRecarga = accion.error !== null && reaccionError(accion.error.codigo) === "ofrecer";

  return (
    <div className="space-y-5">
      <div className="max-w-3xl space-y-2">
        <p className="break-words text-sm text-tinta" aria-live="polite">
          Stock cargado hasta <strong>{cab.stock}</strong> · periodo actual <strong>{cab.actual}</strong>
          {cab.cifra && (
            <>
              {" · "}
              <strong>{cab.cifra}</strong> por cerrar o reprogramar. {cab.espera}
            </>
          )}
        </p>
        <p className="text-xs text-tinta-suave">Muestra todo lo vencido, sin el viaje activo. {lectura.cargando ? "Actualizando…" : ""}</p>
        <ul className="space-y-1 rounded-lg border border-borde bg-superficie px-3 py-2 text-xs text-tinta" aria-label="Qué hace cada acción">
          <li>{notaCerrar(datos.k_prima)}</li>
          <li>{NOTA_REPROGRAMAR}</li>
        </ul>
      </div>

      {accion.error && (
        <Alert onCerrar={accion.limpiar}>
          {textoErrorAccion(accion.error)}
          {ofrecerRecarga && (
            <>
              {" "}
              <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void recargar()}>
                Recargar
              </button>
            </>
          )}
        </Alert>
      )}
      {lectura.error && lectura.datos && <Alert onCerrar={() => lectura.setError(null)}>{lectura.error}</Alert>}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Chips
          etiqueta="Responsable"
          // UX 3 (arreglo 12, decisión 418): «Mis…» primero y «Todos», como en Embarques y Viajes.
          items={[
            { id: "mios", label: "Mis embarques" },
            { id: "todos", label: "Todos" },
          ]}
          activo={mio ? "mios" : "todos"}
          onCambiar={(id) => ctx.cambiar({ mio: id === "mios" })}
        />
        <Chips etiqueta="Tipo de llegada" items={FILTROS_LLEGADA.map((f) => ({ id: f, label: ETIQUETA_FILTRO_LLEGADA[f], conteo: conteos[f] }))} activo={parametros.llegada} onCambiar={(id) => ctx.cambiar({ llegada: id })} />
      </div>

      {puedeCerrar && sel.n > 0 && (
        <div className="sticky bottom-2 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-marca/40 bg-superficie p-3 shadow-md" role="region" aria-label="Selección">
          <Button onClick={() => void abrirCierre(sel.grupos.map(grupoCerrarDe), "bloque", "grupos")} disabled={sel.excede || accion.ocupado}>
            {pidiendo === "bloque" ? "Calculando…" : textoCerrarSeleccionados(sel.n, sel.unidades)}
          </Button>
          <Button variante="fantasma" onClick={() => setSeleccion(new Set())} disabled={accion.ocupado}>
            Quitar la selección
          </Button>
          {sel.excede && <p className="w-full text-xs text-alerta">{textoExcedeSeleccion}</p>}
        </div>
      )}

      {visibles.length === 0 ? (
        <EmptyState
          titulo={grupos.length === 0 ? `No hay llegadas por cerrar: todo lo que debía entrar hasta ${mesLargo(datos.k_prima)} está cerrado o reprogramado.` : "Ninguna llegada con estos filtros."}
          detalle={grupos.length === 0 ? undefined : "Elige «Todos» en Responsable y «Todas» en Tipo de llegada para ver el resto."}
        />
      ) : (
        <div className="space-y-2">
          {/* Los títulos de las tarjetas son h3: este h2 (solo para lectores de pantalla) completa el orden de encabezados bajo el h1. */}
          <h2 className="sr-only">Llegadas por cerrar</h2>
          {/* UX 12: las tarjetas de embarque llevan el color del mes en que entran al stock (las de compra sin embarque, no). */}
          {visibles.some((g) => g.tipo === "embarque") && <LeyendaColorMes texto="El color de cada embarque indica el mes en que entra al stock." />}
          <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Llegadas por cerrar">
            {visibles.map((g) => (
              <li key={claveGrupo(g)} className="min-w-0">
                {g.tipo === "embarque" ? (
                  <TarjetaEmbarque
                    embarque={g.embarque}
                    href={ctx.href({ pestana: "embarques", embarque: g.embarque.id, viaje: null })}
                    hoy={hoy}
                    pie={
                      <PieEmbarque
                        g={g}
                        puedeCerrar={puedeCerrar}
                        marcado={seleccion.has(claveGrupo(g))}
                        onMarcar={(v) => setSeleccion((s) => alternar(s, claveGrupo(g), v))}
                        abierto={abiertos.has(claveGrupo(g))}
                        onAbrir={() => alternarAbierto(claveGrupo(g))}
                        ocupado={accion.ocupado}
                        pidiendo={pidiendo}
                        onCerrar={(gs, clave) => void abrirCierre(gs, clave, "nada")}
                        onReprogramar={(o) => setDialogo({ tipo: "reprogramar", objetivo: o })}
                      />
                    }
                  />
                ) : (
                  <TarjetaCompraLlegada
                    g={g}
                    puedeCerrar={puedeCerrar}
                    marcado={seleccion.has(claveGrupo(g))}
                    onMarcar={(v) => setSeleccion((s) => alternar(s, claveGrupo(g), v))}
                    ocupado={accion.ocupado}
                    cerrando={pidiendo === claveGrupo(g)}
                    onCerrar={() => void abrirCierre([grupoCerrarDe(g)], claveGrupo(g), "nada")}
                    onReprogramar={() => setDialogo({ tipo: "reprogramar", objetivo: objetivoDeGrupo(g) })}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {puedeCerrar && vacios.length > 0 && (
        <details className="rounded-lg border border-borde bg-superficie p-3">
          <summary className="cursor-pointer text-sm font-medium text-tinta">{tituloVacios(vacios.length, datos.periodo_actual)}</summary>
          <div className="mt-3 space-y-3">
            <p className="text-xs text-tinta-suave">Embarques sin compras por ingresar (por ejemplo, los del Excel de fechas). Marcarlos como recibidos no toca ninguna fecha ni ninguna compra.</p>
            <ListaVacios vacios={vacios} seleccion={seleccionVacios} onMarcar={(clave, v) => setSeleccionVacios((s) => alternar(s, clave, v))} />
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" tamano="sm" onClick={() => setSeleccionVacios(new Set(vacios.map(claveVacio)))} disabled={accion.ocupado}>
                Marcar todos
              </Button>
              <Button tamano="sm" onClick={() => void abrirCierre(vaciosElegidos.map(grupoCerrarVacio), "vacios", "vacios")} disabled={accion.ocupado || vaciosElegidos.length === 0 || vaciosElegidos.length > MAX_GRUPOS_CIERRE}>
                {pidiendo === "vacios" ? "Calculando…" : `Marcar como recibidos (${vaciosElegidos.length})`}
              </Button>
            </div>
          </div>
        </details>
      )}

      <details className="rounded-lg border border-borde bg-superficie p-3">
        <summary className="cursor-pointer text-sm font-medium text-tinta">{tituloCierres(datos.cierres_recientes.length)}</summary>
        <div className="mt-3">
          <ListaCierres cierres={datos.cierres_recientes} truncado={cierresTruncados(datos)} puedeDeshacer={puedeCerrar} onDeshacer={(c) => setDialogo({ tipo: "deshacer", cierre: c })} />
        </div>
      </details>

      {dialogo?.tipo === "cerrar" && (
        <DialogoCerrarLlegadas
          grupos={dialogo.grupos}
          vista={dialogo.vista}
          onCerrar={() => setDialogo(null)}
          onDatosCambiaron={datosCambiaron}
          onRecargar={async () => {
            setDialogo(null);
            await recargar();
          }}
          onCerrado={async (_r, vista) => {
            if (dialogo.limpiar === "grupos") setSeleccion(new Set());
            if (dialogo.limpiar === "vacios") setSeleccionVacios(new Set());
            setDialogo(null);
            ctx.setMensaje({ tono: "exito", texto: textoCierreHecho(vista) });
            await recargar();
          }}
        />
      )}
      {dialogo?.tipo === "reprogramar" && (
        <DialogoReprogramarLlegada
          objetivo={dialogo.objetivo}
          kPrima={datos.k_prima}
          onCerrar={() => setDialogo(null)}
          onDatosCambiaron={datosCambiaron}
          onRecargar={async () => {
            setDialogo(null);
            await recargar();
          }}
          onReprogramado={async (r) => {
            const rotulo = dialogo.objetivo.rotulo;
            setDialogo(null);
            ctx.setMensaje({ tono: "exito", texto: textoReprogramado(rotulo, r) });
            await Promise.all([recargar(), ctx.recargarBase()]);
          }}
        />
      )}
      {dialogo?.tipo === "deshacer" && (
        <DialogoDeshacerCierre
          cierre={dialogo.cierre}
          periodoActual={datos.periodo_actual}
          onCerrar={() => setDialogo(null)}
          onRecargar={async () => {
            setDialogo(null);
            await recargar();
          }}
          onDeshecho={async () => {
            const rotulo = dialogo.cierre.rotulo;
            setDialogo(null);
            ctx.setMensaje({ tono: "exito", texto: `Cierre deshecho: ${rotulo} vuelve a esperarse en ${mesLargo(datos.periodo_actual)}.` });
            await recargar();
          }}
        />
      )}
    </div>
  );
}

/**
 * El pie de la tarjeta de un embarque vencido: lo vencido, lo que no se cierra, las acciones y el despliegue por paquete. 08o: lo vencido
 * suma lo sin OC emitida («Vencido: 400 u (de ellas 100 sin OC emitida)»); con algo sin OC emitida vencido la API trae el bloqueo
 * `sin_oc_vencido` (sin [Cerrar] ni casilla, con su texto por etapa) y cada compra sin OC emitida dice su etapa en el despliegue.
 */
export function PieEmbarque({
  g,
  puedeCerrar,
  marcado,
  onMarcar,
  abierto,
  onAbrir,
  ocupado,
  pidiendo,
  onCerrar,
  onReprogramar,
}: {
  g: GrupoEmbarqueLlegadaApi;
  puedeCerrar: boolean;
  marcado: boolean;
  onMarcar: (v: boolean) => void;
  abierto: boolean;
  onAbrir: () => void;
  ocupado: boolean;
  pidiendo: string | null;
  onCerrar: (grupos: GrupoCerrarCuerpo[], clave: string) => void;
  onReprogramar: (o: ObjetivoReprogramar) => void;
}) {
  const clave = claveGrupo(g);
  const avisos = avisosLlegada(g);
  const cerrable = puedeCerrar && sePuedeCerrar(g);
  return (
    <div className="space-y-2 text-sm" data-pie-por-cerrar="">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {cerrable && <Checkbox checked={marcado} onChange={onMarcar} label={`Marcar ${g.rotulo} para cerrar en bloque`} />}
        <p className="font-semibold text-tinta" data-vencido="">
          Vencido: <span className="num">{unidadesConSinOc(g.vencido, g.vencido_posibles)}</span>
          {g.estimado && <span className="ml-1 text-xs font-normal text-tinta-suave">(estimado)</span>}
        </p>
      </div>
      {g.no_vencido.map((nv) => (
        <p key={nv.mes} className="text-xs italic text-tinta-suave">
          {textoNoVencido(nv)}
        </p>
      ))}
      {avisos.length > 0 && (
        <ul className="space-y-0.5 text-xs text-tinta-suave">
          {avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      {g.bloqueo_cierre && <AvisoBloqueoCierre bloqueo={g.bloqueo_cierre} />}
      <div className="flex flex-wrap gap-2">
        {cerrable && (
          <Button tamano="sm" onClick={() => onCerrar([grupoCerrarDe(g)], clave)} disabled={ocupado}>
            {pidiendo === clave ? "Calculando…" : "Cerrar"}
          </Button>
        )}
        <Button tamano="sm" variante="secundario" onClick={() => onReprogramar(objetivoDeGrupo(g))} disabled={ocupado}>
          Reprogramar
        </Button>
        <Button tamano="sm" variante="fantasma" onClick={onAbrir} aria-expanded={abierto}>
          {abierto ? "Ocultar paquetes" : "Ver paquetes"}
        </Button>
      </div>
      {abierto && (
        <ul className="space-y-2 border-t border-borde pt-2" aria-label={`Paquetes de ${g.rotulo}`}>
          {g.paquetes.map((p) => {
            const claveP = `paquete:${p.paquete?.id ?? "sin"}:${g.id}`;
            const avisosP = avisosLlegada(p);
            return (
              <li key={claveP} className="space-y-1 rounded-md border border-borde bg-superficie p-2">
                <p className="break-words font-medium text-tinta">
                  {tituloPaquete(p)}: <span className="num">{unidadesConSinOc(p.vencido, p.vencido_posibles)}</span>
                </p>
                <p className="break-words text-xs text-tinta-suave">{detallePaquete(p)}</p>
                {p.compras.length > 0 && (
                  <ul className="space-y-0.5 text-xs text-tinta">
                    {p.compras.map((c) => (
                      <li key={c.id} className="break-words">
                        {textoCompraLlegada(c)}
                      </li>
                    ))}
                  </ul>
                )}
                {avisosP.map((a) => (
                  <p key={a} className="text-xs text-tinta-suave">
                    {a}
                  </p>
                ))}
                {p.bloqueo_cierre && <AvisoBloqueoCierre bloqueo={p.bloqueo_cierre} />}
                {tienePaquete(p) && paqueteConVencido(p) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {puedeCerrar && sePuedeCerrar(p) && p.vencido > 0 && (
                      <Button tamano="sm" variante="secundario" onClick={() => onCerrar([grupoCerrarPaquete(g, p.paquete.id)], claveP)} disabled={ocupado}>
                        {pidiendo === claveP ? "Calculando…" : "Cerrar paquete"}
                      </Button>
                    )}
                    <Button tamano="sm" variante="secundario" onClick={() => onReprogramar(objetivoDePaquete(g, p))} disabled={ocupado}>
                      Reprogramar paquete
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Una compra sin embarque con algo vencido: «Compra C-000052 · OC 4512» con sus meses y unidades, y las mismas acciones. */
export function TarjetaCompraLlegada({
  g,
  puedeCerrar,
  marcado,
  onMarcar,
  ocupado,
  cerrando,
  onCerrar,
  onReprogramar,
}: {
  g: GrupoCompraLlegadaApi;
  puedeCerrar: boolean;
  marcado: boolean;
  onMarcar: (v: boolean) => void;
  ocupado: boolean;
  cerrando: boolean;
  onCerrar: () => void;
  onReprogramar: () => void;
}) {
  const cerrable = puedeCerrar && sePuedeCerrar(g);
  return (
    <article className="flex h-full min-w-0 flex-col gap-3 rounded-lg border border-dashed border-borde bg-superficie p-4 shadow-sm" data-compra-llegada={g.compra.numero}>
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-semibold text-tinta">
          <Link href={`/compras/registro?compra=${g.compra.id}`} className="hover:text-marca-oscura hover:underline">
            {g.rotulo}
          </Link>
        </h3>
        <Badge tono="alerta">Ingreso vencido</Badge>
      </header>
      <p className="-mt-2 break-words text-xs text-tinta-suave">{subtituloCompraLlegada(g)}</p>
      <div className="mt-auto space-y-2 border-t border-borde pt-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {cerrable && <Checkbox checked={marcado} onChange={onMarcar} label={`Marcar ${g.rotulo} para cerrar en bloque`} />}
          <p className="font-semibold text-tinta">
            Vencido: <span className="num">{unidades(g.vencido)} u</span>
            {g.estimado && <span className="ml-1 text-xs font-normal text-tinta-suave">(estimado)</span>}
          </p>
        </div>
        {g.bloqueo_cierre && <AvisoBloqueoCierre bloqueo={g.bloqueo_cierre} />}
        <div className="flex flex-wrap gap-2">
          {cerrable && (
            <Button tamano="sm" onClick={onCerrar} disabled={ocupado}>
              {cerrando ? "Calculando…" : "Cerrar"}
            </Button>
          )}
          <Button tamano="sm" variante="secundario" onClick={onReprogramar} disabled={ocupado}>
            Reprogramar
          </Button>
        </div>
      </div>
    </article>
  );
}

/**
 * B1: la llegada no se puede cerrar porque una compra tiene fecha posterior al mes en que llegó; 08o: o porque tiene algo sin OC emitida
 * vencido (`sin_oc_vencido`: «La compra C-000141 está por aprobar: si llegó, …»). El aviso de la API (qué hacer y dónde) y el enlace a cada
 * compra, en vez de [Cerrar]. Reprogramar sigue al lado.
 */
export function AvisoBloqueoCierre({ bloqueo }: { bloqueo: BloqueoCierreApi }) {
  return (
    <div className="space-y-1 rounded-md border border-alerta/30 bg-alerta-suave/40 px-2 py-1.5 text-xs text-tinta" role="note" data-bloqueo-cierre={bloqueo.motivo}>
      <p className="break-words">{bloqueo.texto}</p>
      <p className="flex flex-wrap gap-x-3">
        {bloqueo.compras.map((c) => (
          <Link key={c.id} href={hrefCompra(c.id)} className="font-medium text-marca-oscura underline underline-offset-2">
            Abrir {c.numero}
          </Link>
        ))}
      </p>
    </div>
  );
}

export function ListaVacios({ vacios, seleccion, onMarcar }: { vacios: readonly EmbarqueVacioApi[]; seleccion: ReadonlySet<string>; onMarcar: (clave: string, v: boolean) => void }) {
  return (
    <ul className="divide-y divide-borde text-sm">
      {vacios.map((v) => (
        <li key={v.id} className="flex min-w-0 items-center gap-3 py-2">
          <Checkbox checked={seleccion.has(claveVacio(v))} onChange={(x) => onMarcar(claveVacio(v), x)} label={`Marcar ${v.rotulo} como recibido`} />
          <span className="min-w-0 break-words">
            <span className="font-medium">{v.rotulo}</span>
            <span className="text-tinta-suave">
              {" · "}
              {v.nombre} · {mesLargo(v.periodo_llegada)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ListaCierres({
  cierres,
  truncado = false,
  puedeDeshacer,
  onDeshacer,
}: {
  cierres: readonly CierreApi[];
  /** La API recortó la lista (`truncado`): se avisa que solo están los más recientes. */
  truncado?: boolean;
  puedeDeshacer: boolean;
  onDeshacer: (c: CierreApi) => void;
}) {
  if (cierres.length === 0) return <p className="text-sm text-tinta-suave">No hay cierres en los últimos 60 días.</p>;
  return (
    <div className="space-y-2">
      {truncado && (
        <p className="text-xs text-tinta-suave" role="note" data-cierres-truncados="">
          {textoCierresTruncados()}
        </p>
      )}
      <ul className="divide-y divide-borde text-sm" aria-label="Cerradas recientemente">
        {cierres.map((c) => {
          const t = textoCierre(c);
          return (
            <li key={c.id} className="flex min-w-0 flex-wrap items-start justify-between gap-2 py-2" data-cierre={c.id}>
              <div className="min-w-0 space-y-0.5">
                <p className={`break-words font-medium ${t.deshecho ? "text-tinta-suave line-through" : "text-tinta"}`}>
                  {t.que} · <span className="num">{t.cifra}</span>
                </p>
                <p className="text-xs text-tinta-suave">
                  {t.cuando} · {t.quien}
                </p>
                {t.nota && <p className="break-words text-xs text-tinta">Nota: {t.nota}</p>}
                {t.deshecho && <p className="break-words text-xs italic text-tinta-suave">{t.deshecho}</p>}
              </div>
              {puedeDeshacer && !c.revertido && (
                <Button tamano="sm" variante="peligro" onClick={() => onDeshacer(c)}>
                  Deshacer
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
