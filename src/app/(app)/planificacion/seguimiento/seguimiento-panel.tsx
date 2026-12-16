"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipFiltro } from "@/components/ui/chip-filtro";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { EmptyState } from "@/components/ui/empty-state";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { Field, Input, Select } from "@/components/ui/form";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { DIAGNOSTICOS, type AccionRevision, type Diagnostico, type NodoSeguimientoApi, type RevisarRespuestaApi, type SeguimientoApi } from "@/lib/seguimiento/tipos-api";
import { DetalleGml } from "./detalle-gml";
import { RevisarModal } from "./revisar-modal";
import { SemaforoBadge, TablaNodos } from "./tabla-nodos";
import { useSeguimiento } from "./use-seguimiento";
import {
  accionDeError,
  alertasPorDiagnostico,
  aplicarCambio,
  avisosPagina,
  columnasSegmento,
  conColumnaRevision,
  consultaPagina,
  conteoDiagnosticos,
  ETIQUETA_DIAGNOSTICO,
  estadoVacio,
  filasTabla,
  hayFiltrosTabla,
  leerFiltrosUrl,
  limpiarFiltrosTabla,
  NOTA_CIERRE,
  NOTA_REDONDEO,
  nodoTotal,
  opcionesFiltro,
  opcionesReferencia,
  ORDEN_DEFECTO,
  RUTA_PROYECCION,
  siguienteOrden,
  tarjetas,
  textoContador,
  textoContexto,
  textoParametros,
  textoSensibilidad,
  type FiltrosSeguimiento,
  type OrdenNodos,
  type TarjetaSeguimiento,
  type VistaTabla,
} from "./vista";
import { IntroPantalla } from "@/components/ui/intro-pantalla";
import { comportamientoDesplazamiento } from "@/components/ui/traer-a-la-vista";

type Mensaje = { tono: "exito" | "info"; texto: string };

/** El estado de error de la lectura, con la acción que corresponde a su código (§3.5). El mensaje del servidor se muestra siempre. */
function ErrorSeguimiento({ mensaje, codigo, onReintentar, onPorDefecto, onRed }: { mensaje: string; codigo: string | null; onReintentar: () => void; onPorDefecto: () => void; onRed: () => void }) {
  const accion = accionDeError(codigo);
  if (accion === "ir_a_proyeccion") {
    return (
      <EmptyState titulo="No hay un plan cerrado que seguir" detalle={mensaje}>
        <EnlaceBoton href={RUTA_PROYECCION} className="h-11!">
          Ir a Proyección
        </EnlaceBoton>
      </EmptyState>
    );
  }
  if (accion === "ninguna") return <EmptyState titulo="Todavía no hay nada que seguir" detalle={mensaje} />;
  return (
    <Alert tono="alerta">
      <span className="block">{mensaje}</span>
      <span className="mt-2 flex flex-wrap gap-2">
        {accion === "por_defecto" && (
          <Button variante="secundario" className="h-11! px-5!" onClick={onPorDefecto}>
            Ver el plan que usa Compras
          </Button>
        )}
        {accion === "ver_red" && (
          <Button variante="secundario" className="h-11! px-5!" onClick={onRed}>
            Ver la red
          </Button>
        )}
        {accion === "reintentar" && (
          <Button variante="secundario" className="h-11! px-5!" onClick={onReintentar}>
            Reintentar
          </Button>
        )}
      </span>
    </Alert>
  );
}

function Tarjeta({ t }: { t: TarjetaSeguimiento }) {
  return (
    <section className="min-w-0 rounded-xl border border-borde bg-superficie px-3 py-3 shadow-sm sm:px-4" aria-label={t.titulo}>
      <div className="flex flex-wrap items-center gap-1.5">
        <h3 className="text-xs font-medium uppercase tracking-wide text-tinta-suave">{t.titulo}</h3>
        {t.semaforo && <SemaforoBadge semaforo={t.semaforo} />}
        {t.estimado && <Badge tono="aviso">estimado</Badge>}
      </div>
      <p className="mt-1 break-words font-mono text-lg font-semibold tabular-nums text-tinta sm:text-xl">{t.valor}</p>
      <ul className="mt-1.5 space-y-0.5 text-xs leading-snug text-tinta-suave">
        {t.lineas.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </section>
  );
}

/** Cabecera: el plan de referencia, la línea de contexto, los segmentos y los parámetros con la sensibilidad (§4.1). */
function Cabecera({
  filtros,
  opciones,
  opcionesError,
  onCerrarOpcionesError,
  s,
  cargando,
  onReferencia,
  onSegmento,
}: {
  filtros: FiltrosSeguimiento;
  opciones: ReturnType<typeof opcionesReferencia>;
  opcionesError: string | null;
  onCerrarOpcionesError: () => void;
  s: SeguimientoApi | null;
  cargando: boolean;
  onReferencia: (id: string) => void;
  onSegmento: (clave: string) => void;
}) {
  const valor = filtros.referencia ?? opciones.find((o) => o.porDefecto)?.id ?? "";
  // Una referencia de la URL que ya no está entre las elegibles se muestra igual (la API dirá si sirve).
  const extra = filtros.referencia && !opciones.some((o) => o.id === filtros.referencia) ? [{ id: filtros.referencia, etiqueta: s?.referencia.id === filtros.referencia ? s.referencia.nombre : "Plan elegido", porDefecto: false }] : [];
  const segmentos: ChipItem<string>[] = (s?.segmentos ?? [
    { clave: "red", nombre: "Red" },
    { clave: "mismas", nombre: "Mismas tiendas" },
  ]).map((x) => ({ id: x.clave, label: x.nombre }));
  const sensibilidad = s ? textoSensibilidad(s.sensibilidad) : null;
  return (
    <Card>
      <div className="space-y-3">
        {opcionesError && (
          <Alert tono="alerta" onCerrar={onCerrarOpcionesError}>
            No se pudieron leer los planes que se pueden elegir: {opcionesError}
          </Alert>
        )}
        <Field label="Plan de referencia" className="max-w-2xl">
          <Select value={valor} onChange={(e) => onReferencia(e.target.value)} disabled={opciones.length + extra.length === 0} className="h-11">
            {opciones.length + extra.length === 0 && <option value="">La que usa Compras</option>}
            {[...opciones, ...extra].map((o) => (
              <option key={o.id} value={o.id}>
                {o.etiqueta}
              </option>
            ))}
          </Select>
        </Field>
        {s && (
          <p className="text-sm text-tinta" aria-live="polite">
            {textoContexto(s)}
            {cargando && <span className="text-tinta-suave"> · actualizando…</span>}
          </p>
        )}
        <Chips etiqueta="Segmento" items={segmentos} activo={filtros.segmento} onCambiar={onSegmento} />
        {s && (
          <div className="space-y-0.5 text-sm">
            <p className="text-tinta">{textoParametros(s.parametros)}</p>
            {sensibilidad && <p className="text-xs text-tinta-suave">{sensibilidad}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}

/**
 * Pantalla /planificacion/seguimiento (ficha 07i, §4.1): la venta real de los meses publicados después del corte de la proyección cerrada que usa
 * Compras, frente al plan y al ritmo por estacionalidad, por GML, género × mundo, género y total, con un diagnóstico por nodo y alertas de desvío que se
 * revisan (confirmar con nota o ajustar). Referencia, segmento, vista, filtros y GML abierto viven en la URL. Admin y planner ven y revisan lo mismo.
 * No cambia ninguna cifra de la proyección ni bloquea nada.
 */
export function SeguimientoPanel() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const filtros = useMemo(() => leerFiltrosUrl(params), [params]);
  const { opciones, seguimiento, detalle, recargarTodo } = useSeguimiento(filtros);

  const [orden, setOrden] = useState<OrdenNodos>(ORDEN_DEFECTO);
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(() => new Set());
  const [revisando, setRevisando] = useState<NodoSeguimientoApi | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  // La búsqueda se escribe en un estado propio (la URL se actualiza a la par); si la URL cambia por otro lado (atrás), se toma la de la URL.
  const [texto, setTexto] = useState(filtros.q);
  const [qDeUrl, setQDeUrl] = useState(filtros.q);
  if (qDeUrl !== filtros.q) {
    setQDeUrl(filtros.q);
    setTexto(filtros.q);
  }
  const refDetalle = useRef<HTMLDivElement>(null);

  const porDefectoId = opciones.datos?.por_defecto?.proyeccion_id ?? null;
  const cambiar = useCallback(
    (cambio: Partial<FiltrosSeguimiento>, modo: "push" | "replace" = "replace") => {
      const q = consultaPagina(aplicarCambio(filtros, cambio, porDefectoId));
      const url = q === "" ? pathname : `${pathname}?${q}`;
      if (modo === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [filtros, porDefectoId, pathname]
  );

  // Al abrir el detalle de una línea, se lleva a la vista (va debajo de la tabla).
  useEffect(() => {
    if (filtros.gml) refDetalle.current?.scrollIntoView({ behavior: comportamientoDesplazamiento(), block: "start" });
  }, [filtros.gml]);

  // Con error, lo último leído es de otra consulta: no se muestra debajo del error.
  const s = seguimiento.error === null ? seguimiento.datos : null;
  const nodos = useMemo(() => s?.nodos ?? [], [s]);
  const filas = useMemo(() => filasTabla(nodos, filtros, orden, abiertos), [nodos, filtros, orden, abiertos]);
  const conteos = useMemo(() => conteoDiagnosticos(nodos, filtros), [nodos, filtros]);
  const { generos, mundos } = useMemo(() => opcionesFiltro(nodos), [nodos]);
  const opcionesRef = useMemo(() => (opciones.datos ? opcionesReferencia(opciones.datos) : []), [opciones.datos]);
  const total = s ? nodoTotal(s.nodos) : null;
  const avisos = s ? avisosPagina(s) : null;
  const vacio = s ? estadoVacio(s) : null;
  const conRevision = s ? conColumnaRevision(s) : false;

  const itemsDiagnostico: ChipItem<"todos" | Diagnostico>[] = [
    { id: "todos", label: "Todos" },
    ...DIAGNOSTICOS.filter((d) => conteos[d] > 0 || filtros.diagnostico === d).map((d) => ({ id: d, label: ETIQUETA_DIAGNOSTICO[d], conteo: conteos[d] })),
  ];

  function alternar(clave: string) {
    setAbiertos((a) => {
      const n = new Set(a);
      if (n.has(clave)) n.delete(clave);
      else n.add(clave);
      return n;
    });
  }

  function abrirRevision(n: NodoSeguimientoApi) {
    setMensaje(null);
    setRevisando(n);
  }

  async function registrada(accion: AccionRevision, r: RevisarRespuestaApi) {
    const nombre = revisando?.nombre ?? r.revision.nombre;
    setRevisando(null);
    if (accion === "ajustar" && r.enlace_ajustar) {
      router.push(r.enlace_ajustar);
      return;
    }
    setMensaje({
      tono: "exito",
      texto:
        accion === "confirmar"
          ? `Plan confirmado en ${nombre}. Queda en el historial.`
          : `Revisión registrada en ${nombre} para ajustar. Queda en el historial.${r.enlace_ajustar_motivo ? ` ${r.enlace_ajustar_motivo}` : ""}`,
    });
    await recargarTodo();
  }

  async function recargarTrasCambio() {
    setRevisando(null);
    setMensaje({ tono: "info", texto: "Se volvió a cargar el seguimiento con los datos de ahora. Revisa las cifras antes de volver a revisar." });
    await recargarTodo();
  }

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Seguimiento mensual</h1>
        <IntroPantalla pantalla="planificacion.seguimiento" resumen="La venta real de los meses publicados después del corte del plan, frente al plan y a su ritmo por estacionalidad.">
          Cada desvío de más del margen lleva un diagnóstico y hay que revisarlo: confirmar el plan con una nota o ajustarlo en Proyección. No cambia la proyección ni bloquea nada.
        </IntroPantalla>
      </div>

      <Cabecera
        filtros={filtros}
        opciones={opcionesRef}
        opcionesError={opciones.error}
        onCerrarOpcionesError={() => opciones.setError(null)}
        s={s}
        cargando={seguimiento.cargando}
        onReferencia={(id) => cambiar({ referencia: id || null }, "push")}
        onSegmento={(clave) => cambiar({ segmento: clave }, "push")}
      />

      {mensaje && (
        <Alert tono={mensaje.tono} onCerrar={() => setMensaje(null)}>
          {mensaje.texto}
        </Alert>
      )}

      {seguimiento.error && (
        <ErrorSeguimiento
          mensaje={seguimiento.error}
          codigo={seguimiento.codigo}
          onReintentar={() => void seguimiento.recargar()}
          onPorDefecto={() => cambiar({ referencia: null }, "push")}
          onRed={() => cambiar({ segmento: "red" }, "push")}
        />
      )}

      {!s && !seguimiento.error && <p className="py-6 text-center text-sm text-tinta-suave">Cargando el seguimiento…</p>}

      {s && avisos && (
        <>
          {avisos.arriba.length > 0 && (
            <ul className="space-y-2">
              {avisos.arriba.map((a, i) => (
                <li key={`${a.codigo}-${i}`}>
                  <Alert tono={a.tono}>{a.texto}</Alert>
                </li>
              ))}
            </ul>
          )}

          {vacio ? (
            <EmptyState titulo={vacio.titulo} detalle={vacio.detalle} />
          ) : (
            <>
              {total && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
                  {tarjetas(total, s).map((t) => (
                    <Tarjeta key={t.clave} t={t} />
                  ))}
                </div>
              )}

              {conRevision && (
                <div className="space-y-1 text-sm">
                  <p className="font-medium text-tinta">{textoContador(s.resumen)}</p>
                  {alertasPorDiagnostico(s.nodos).length > 0 && (
                    <p className="text-tinta-suave">
                      {alertasPorDiagnostico(s.nodos)
                        .map((x) => `${x.etiqueta} ${x.n}`)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              )}

              {avisos.notas.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-xs text-tinta-suave">
                  {avisos.notas.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}

              <Card>
                <div className="space-y-3">
                  <Tabs<VistaTabla>
                    items={[
                      { id: "grupos", label: "Grupos" },
                      { id: "lineas", label: "Líneas" },
                    ]}
                    activa={filtros.vista}
                    onCambiar={(v) => cambiar({ vista: v })}
                    idBase="seguimiento"
                    etiqueta="Vista de la tabla"
                  />
                  <TabPanel idBase="seguimiento" activa={filtros.vista} className="space-y-3">
                    <Chips etiqueta="Filtrar por diagnóstico" items={itemsDiagnostico} activo={filtros.diagnostico ?? "todos"} onCambiar={(d) => cambiar({ diagnostico: d === "todos" ? null : d })} />
                    <div className="flex flex-wrap items-end gap-3">
                      {conRevision && (
                        <ChipFiltro activo={filtros.sin_revisar} onCambiar={(v) => cambiar({ sin_revisar: v })}>
                          Solo sin revisar
                        </ChipFiltro>
                      )}
                      <Field label="Género" className="w-40">
                        <Select className="h-11" value={filtros.genero ?? ""} onChange={(e) => cambiar({ genero: e.target.value || null })}>
                          <option value="">Todos</option>
                          {generos.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.nombre}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Mundo" className="w-44">
                        <Select className="h-11" value={filtros.mundo ?? ""} onChange={(e) => cambiar({ mundo: e.target.value || null })}>
                          <option value="">Todos</option>
                          {mundos.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nombre}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Buscar" className="min-w-48 flex-1 sm:max-w-xs">
                        <Input
                          className="h-11"
                          type="search"
                          value={texto}
                          maxLength={80}
                          placeholder="Nombre de la línea o grupo"
                          onChange={(e) => {
                            setTexto(e.target.value);
                            cambiar({ q: e.target.value });
                          }}
                        />
                      </Field>
                      {hayFiltrosTabla(filtros) && (
                        <Button variante="fantasma" className="h-11!" onClick={() => cambiar(limpiarFiltrosTabla(filtros))}>
                          Quitar filtros
                        </Button>
                      )}
                    </div>

                    <TablaNodos
                      filas={filas}
                      seguimiento={s}
                      columnasSegmento={columnasSegmento(s)}
                      conRevision={conRevision}
                      orden={orden}
                      onOrdenar={(clave) => setOrden((o) => siguienteOrden(o, clave))}
                      onAlternar={alternar}
                      onDetalle={(gml) => cambiar({ gml }, "push")}
                      onRevisar={abrirRevision}
                      gmlAbierto={filtros.gml}
                      cargando={seguimiento.cargando}
                      vacio={hayFiltrosTabla(filtros) ? "Ninguna línea o grupo cumple los filtros." : "Sin líneas en este plan."}
                    />
                    <ul className="space-y-0.5 text-xs text-tinta-suave">
                      <li>{NOTA_REDONDEO}</li>
                      <li>{NOTA_CIERRE}</li>
                      <li>«vs año anterior» compara solo las tiendas abiertas en los dos periodos (red comparable, mismas tiendas). * Anual vigente distinto de la suma de los meses.</li>
                    </ul>
                  </TabPanel>
                </div>
              </Card>

              {filtros.gml && (
                <div ref={refDetalle} className="scroll-mt-4">
                  <DetalleGml
                    detalle={detalle.datos}
                    cargando={detalle.cargando}
                    error={detalle.error}
                    seguimiento={s}
                    onCerrar={() => cambiar({ gml: null }, "push")}
                    onReintentar={() => void detalle.recargar()}
                    onRevisar={abrirRevision}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}

      {revisando && s && (
        <RevisarModal seguimiento={s} nodo={revisando} nodos={s.nodos} onCerrar={() => setRevisando(null)} onRegistrada={(a, r) => void registrada(a, r)} onRecargar={() => void recargarTrasCambio()} />
      )}
    </div>
  );
}
