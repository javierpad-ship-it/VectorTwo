"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, codigoDeError, ErrorApi } from "@/lib/api-client";
import { descargarCsv } from "@/components/importador/csv";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { formatearNumero, mensajeError, plural } from "@/lib/formato";
import type { IaFilaApi } from "@/lib/ia/tipos-api";
import type { FilaApi, FilaTiendaLineaApi, IndiceLineaApi, ProyeccionApi, RespuestaDecidirFilaApi, RespuestaLineasApi } from "@/lib/proyeccion/tipos-api";
import type { DecisionFila } from "./celda-decision";
import { textoAjusteMeta, textoCifraCambio } from "./columnas-ia";
import { rutaAprobacion } from "./aprobacion-vista";
import { AlertaError, BadgeEstadoLinea, BotonEnlace, Cargando } from "./comunes";
import {
  campoDeDecision,
  claveCelda,
  ColaEnvios,
  conEstadoCelda,
  MS_GUARDADO_VISIBLE,
  PLAZO_LECTURA_LINEA_MS,
  RecargaAgrupada,
  textoFalloLectura,
  TurnosCelda,
  type CampoCelda,
  type EstadoGuardadoCelda,
} from "./guardado-celda-vista";
import { DetalleFila } from "./detalle-fila";
import { SelectoresLinea } from "./filtros-vista";
import { GraficoBarras } from "./grafico-barras";
import { GraficoMarcas } from "./grafico-marcas";
import { TablaFilas } from "./tabla-filas";
import { aceptarIaFila, useIaFilas } from "./use-ia-filas";
import { rutaProyeccion, useAccion, useLectura, type ErrorAccion } from "./use-proyeccion";
import {
  accionParaCodigo,
  cabeceraCsvLinea,
  construirBarras,
  ETIQUETA_ESTADO_LINEA,
  filasCsvLinea,
  filasConCurvaNueva,
  filtroAQuery,
  filtrarIndice,
  lineaElegida,
  mesAaaaMm,
  nombresDeTiendas,
  PROPUESTA_IA_VISIBLE,
  resumenTiendasLinea,
  seccionesApertura,
  textoPruebaAnterior,
  aplicarCambiosUrl,
  textoTotalTiendaTras,
  tiendasSinDecidirQueAlimentan,
  vecinas,
  type FiltroVista,
} from "./vista";
import { comportamientoDesplazamiento } from "@/components/ui/traer-a-la-vista";

/**
 * Parte 1: análisis por línea (ficha 07, pasos 3 y 4). Tres filtros (género, mundo, línea) y un índice lateral con el
 * estado de cada línea para avanzar en orden. La línea elegida muestra el gráfico de unidades por año (cada barra con
 * las mismas tiendas de su año) y la tabla de sus filas GML × agrupación de marca, donde se decide el total de cada
 * año. El detalle de una fila (`&fila=`) trae la explicación completa. Aquí se decide fila a fila; para aprobar muchas a la vez (07g) hay
 * un enlace a la pestaña Aprobación con la línea ya filtrada.
 */
export function LineaTab({
  proyeccion,
  filtro,
  indice,
  filaId,
  bloqueada,
  nombresAgrupacion,
  onFiltro,
  onFila,
  onIrATiendas,
  onIrATienda,
  onCambio,
  onRecalcular,
}: {
  proyeccion: ProyeccionApi;
  filtro: FiltroVista;
  indice: readonly IndiceLineaApi[];
  filaId: string | null;
  bloqueada: boolean;
  nombresAgrupacion: ReadonlyMap<string, string>;
  onFiltro: (cambios: Partial<FiltroVista>) => void;
  onFila: (id: string | null) => void;
  onIrATiendas: () => void;
  /** Lleva a la tarjeta de una tienda en Tiendas nuevas y cierres. */
  onIrATienda?: (tiendaId: string) => void;
  onCambio: () => Promise<void>;
  onRecalcular: () => void;
}) {
  const y = proyeccion.anio_en_curso;
  const ruta = rutaProyeccion(proyeccion.id);
  const [q, setQ] = useState("");
  const accion = useAccion();
  const [aviso, setAviso] = useState<string | null>(null);
  const refDetalle = useRef<HTMLDivElement>(null);
  // 07e: «Ver IA» (en la URL, `&ia=1`; apagado por defecto). Se lee una vez de la URL y se escribe con `replaceState`, como el resto de los filtros.
  const [verIaPedido, setVerIaPedido] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("ia") === "1");
  const [avisoIa, setAvisoIa] = useState<string | null>(null);

  const elegida = lineaElegida(indice, filtro);
  const visibles = useMemo(() => filtrarIndice(indice, filtro, q), [indice, filtro, q]);
  const { anterior, siguiente } = useMemo(() => vecinas(visibles, elegida), [visibles, elegida]);

  const url = elegida ? `${ruta}/lineas?${filtroAQuery(filtro, ["genero", "mundo", "linea"]).toString()}` : null;
  // Con plazo: una lectura colgada no deja «Leyendo la línea…» para siempre; pasa a error con «Reintentar».
  const lineas = useLectura<RespuestaLineasApi>(url, false, PLAZO_LECTURA_LINEA_MS);
  const datos = lineas.datos;
  // Lectura aparte de la IA (D15): sin propuesta vigente o con la IA apagada no trae filas y Por línea queda como siempre; si falla, un aviso que no bloquea.
  // «Propuesta con IA» oculta (`PROPUESTA_IA_VISIBLE`): no se leen sus columnas, así que no hay interruptor «Ver IA» ni columnas de la IA.
  const urlIa = elegida && PROPUESTA_IA_VISIBLE ? `${ruta}/ia/filas?${new URLSearchParams({ genero_id: elegida.genero_id, mundo_id: elegida.mundo_id, linea_id: elegida.linea_id }).toString()}` : null;
  const iaFilas = useIaFilas(urlIa);
  const hayIa = iaFilas.hay || iaFilas.error !== null;
  const verIa = verIaPedido && hayIa;
  const nombreGm = elegida ? `${elegida.genero} · ${elegida.mundo}` : "";

  function cambiarVerIa(valor: boolean) {
    setVerIaPedido(valor);
    const q = aplicarCambiosUrl(window.location.search, { ia: valor ? "1" : null });
    window.history.replaceState(null, "", q ? `${window.location.pathname}?${q}` : window.location.pathname);
  }

  const barras = useMemo(() => (datos ? construirBarras({ anioEnCurso: y, lineas: datos, bloques: proyeccion.bloques }) : []), [datos, y, proyeccion.bloques]);
  const sinDecidir = datos ? tiendasSinDecidirQueAlimentan(datos, y) : [];
  const baseFilas = datos ? datos.filas.filter((f) => f.tienda_id === null && f.activo) : [];
  const conCurvaNueva = filasConCurvaNueva(baseFilas);
  const gmlId = baseFilas[0]?.gml_id ?? null;
  const nombresTiendas = useMemo(() => nombresDeTiendas(proyeccion.bloques), [proyeccion.bloques]);
  const secciones = useMemo(() => (datos ? seccionesApertura(datos, [y, y + 1], nombresTiendas) : []), [datos, y, nombresTiendas]);

  useEffect(() => {
    if (filaId) refDetalle.current?.scrollIntoView({ behavior: comportamientoDesplazamiento(), block: "start" });
  }, [filaId]);

  async function recargarTodo() {
    // Al fijar una fila (IA o a mano) las demás libres del GM absorben la diferencia: las columnas de la IA se vuelven a pedir.
    await Promise.all([lineas.recargar(), onCambio(), iaFilas.recargar()]);
  }

  // ─── Guardado sin bloqueo (fijar una cifra) ───
  // En cuanto el servidor responde 200 la celda dice «Guardado» y el control vuelve; la línea se relee en segundo plano. Los guardados van de
  // uno en uno (`ColaEnvios`), solo el último envío de cada celda cambia su estado (`TurnosCelda`) y las relecturas no se solapan
  // (`RecargaAgrupada`); las respuestas viejas de lectura las descarta `useLectura` por número de secuencia.
  const [estados, setEstados] = useState<ReadonlyMap<string, EstadoGuardadoCelda>>(() => new Map());
  const [avisoRecarga, setAvisoRecarga] = useState<string | null>(null);
  const [turnos] = useState(() => new TurnosCelda());
  const [cola] = useState(() => new ColaEnvios());
  const [recarga] = useState(() => new RecargaAgrupada());
  const temporizadores = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const ts = temporizadores.current;
    return () => {
      for (const t of ts) clearTimeout(t);
      ts.clear();
    };
  }, []);

  const estadoCelda = useCallback((filaId: string, anio: number, campo: CampoCelda) => estados.get(claveCelda(filaId, anio, campo)) ?? null, [estados]);

  // «Reintentar» tras un fallo de lectura: mientras se relee, se dice (el `cargando` de `useLectura` ya no lo marca porque esa url ya se leyó).
  const [reintentando, setReintentando] = useState(false);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  function reintentarLectura() {
    setReintentando(true);
    void lineas.recargar().finally(() => setReintentando(false));
  }

  function recargarEnSegundoPlano() {
    setAvisoRecarga(null);
    recarga.pedir(recargarTodo, (e) => setAvisoRecarga(`Se guardó, pero no se pudo actualizar la pantalla: ${mensajeError(e)}`));
  }

  function marcarGuardado(clave: string, turno: number) {
    setEstados((m) => conEstadoCelda(m, clave, { tipo: "guardado" }));
    const t = setTimeout(() => {
      temporizadores.current.delete(t);
      if (turnos.vigente(clave, turno)) setEstados((m) => conEstadoCelda(m, clave, null));
    }, MS_GUARDADO_VISIBLE);
    temporizadores.current.add(t);
  }

  /** «Aceptar IA» de una fila de Y+1 con la cifra que se vio. Con `409 ia_valor_cambio` no hay error rojo: se avisa de la cifra nueva y se releen las columnas. */
  async function aceptarIa(fila: FilaApi, ia: IaFilaApi): Promise<boolean> {
    setAviso(null);
    setAvisoIa(null);
    const r = await aceptarIaFila(accion, ruta, fila.id, y + 1, ia);
    if (!r.ok) {
      if (r.cambio) {
        setAvisoIa(textoCifraCambio(r.valorActual));
        await iaFilas.recargar();
      }
      return false;
    }
    // Como al fijar a mano: el control vuelve en cuanto el servidor responde; la línea se relee en segundo plano.
    recargarEnSegundoPlano();
    setAviso(`Aceptaste la cifra de la IA. ${textoAjusteMeta(nombreGm)}`);
    return true;
  }

  async function decidir(fila: FilaApi, anio: number, cuerpo: DecisionFila): Promise<boolean> {
    setAviso(null);
    setAvisoIa(null);
    const clave = claveCelda(fila.id, anio, campoDeDecision(cuerpo));
    const turno = turnos.nuevo(clave);
    setEstados((m) => conEstadoCelda(m, clave, { tipo: "guardando" }));
    let valor: RespuestaDecidirFilaApi;
    try {
      valor = await cola.encolar(() => api.put<RespuestaDecidirFilaApi>(`${ruta}/filas/${fila.id}/anios/${anio}`, cuerpo));
    } catch (e) {
      // Un envío posterior de la misma celda manda: este error ya no es lo último que pasó en ella (la celda no se revierte).
      if (!turnos.vigente(clave, turno)) return true;
      const err: ErrorAccion = { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null };
      setEstados((m) => conEstadoCelda(m, clave, { tipo: "error", mensaje: err.mensaje }));
      // El error va junto a la celda; si su código pide una acción (calcular de nuevo, actualizar), también arriba con su botón.
      if (accionParaCodigo(err.codigo) !== null) accion.setError(err);
      return false;
    }
    if (turnos.vigente(clave, turno)) marcarGuardado(clave, turno);
    recargarEnSegundoPlano();
    if (verIa && anio === y + 1) {
      // 07g §3.5: una fila `libre_en_bloque` (IA aprobada en bloque) que se cambia a mano también mueve a las demás libres.
      const estado: string | undefined = iaFilas.porFila.get(fila.id)?.estado_meta;
      if (estado === "libre" || estado === "libre_en_bloque" || estado === "fija_decidida") setAviso(textoAjusteMeta(nombreGm));
    }
    // Una fila de apertura mueve el total de su tienda (D + Δ): se dice el total ya actualizado.
    if (fila.tienda_id !== null && valor.tienda) setAviso(textoTotalTiendaTras((fila as Partial<FilaTiendaLineaApi>).tienda_codigo ?? "La tienda", valor.tienda));
    return true;
  }

  async function aplicarCurvaLinea() {
    if (!gmlId) return;
    if (!(await confirmar({ titulo: "Aplicar la curva nueva", mensaje: `Se copiará el reparto con la curva nueva sobre el reparto guardado de ${plural(conCurvaNueva, "fila", "filas")} de la línea, en los dos años. Los totales decididos no cambian. ¿Aplicar la curva nueva?`, confirmar: "Aplicar curva nueva" }))) return;
    setAviso(null);
    const r = await accion.ejecutar(() => api.post<{ aplicadas: number }>(`${ruta}/aplicar-curva`, { gml_id: gmlId }));
    if (!r.ok) return;
    setAviso(`Se aplicó la curva nueva en ${plural(r.valor.aplicadas, "registro", "registros")}.`);
    await recargarTodo();
  }

  function descargarCsvLinea() {
    if (!datos || !elegida) return;
    descargarCsv(cabeceraCsvLinea(y), filasCsvLinea(datos.filas, y), `proyeccion-${y}-${y + 1}-${elegida.linea.toLowerCase().replace(/\s+/g, "-")}.csv`);
  }

  const agrupaciones = [...new Set(baseFilas.map((f) => f.agrupacion_estacionalidad?.nombre).filter((n): n is string => Boolean(n)))].join(", ");
  const mismasPorAnio = barras.map((b) => `${b.anio} ${b.tiendas ?? "—"}`).join(" · ");

  return (
    <div className="grid gap-4 xl:grid-cols-[17rem_1fr]">
      {/* Índice lateral: el estado de cada línea para avanzar en orden */}
      <aside className="space-y-2 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start xl:overflow-y-auto">
        <Field label="Buscar línea">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="DENIM, POLO…" className="h-9" />
        </Field>
        <p className="text-xs text-tinta-suave">{plural(visibles.length, "línea", "líneas")}</p>
        <ul className="max-h-96 divide-y divide-borde overflow-y-auto rounded-lg border border-borde bg-superficie xl:max-h-none">
          {visibles.length === 0 && <li className="px-3 py-4 text-sm text-tinta-suave">Ninguna línea coincide.</li>}
          {visibles.map((i) => {
            const activa = elegida?.genero_id === i.genero_id && elegida.mundo_id === i.mundo_id && elegida.linea_id === i.linea_id;
            return (
              <li key={`${i.genero_id}|${i.mundo_id}|${i.linea_id}`}>
                <button
                  type="button"
                  aria-current={activa ? "true" : undefined}
                  onClick={() => onFiltro({ genero: i.genero_id, mundo: i.mundo_id, linea: i.linea_id })}
                  className={`flex w-full flex-col items-start gap-1 px-3 py-2 text-left text-sm hover:bg-fondo ${activa ? "bg-marca-suave" : ""}`}
                >
                  <span className="font-medium">{i.linea}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-tinta-suave">
                    {i.genero} · {i.mundo}
                    <BadgeEstadoLinea estado={i.estado} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectoresLinea filtro={filtro} indice={indice} onCambiar={onFiltro} />
        </div>

        {!elegida && (
          <EmptyState titulo="Elige una línea para empezar" detalle="Filtra por género y mundo o escoge una línea del índice. Trabaja una línea a la vez: el índice muestra cuáles faltan.">
            <Resumen indice={visibles} />
          </EmptyState>
        )}

        {elegida && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">
                  {elegida.genero} · {elegida.mundo} · {elegida.linea}
                </h2>
                <p className="mt-0.5 text-sm text-tinta-suave">
                  <BadgeEstadoLinea estado={elegida.estado} /> <span className="ml-1">datos hasta {mesAaaaMm(proyeccion.hasta_periodo)}</span>
                  {agrupaciones && <span> · curva: {agrupaciones}</span>}
                  {datos && <span> · mismas tiendas: {mismasPorAnio}</span>}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variante="secundario" tamano="sm" disabled={!anterior} onClick={() => anterior && onFiltro({ genero: anterior.genero_id, mundo: anterior.mundo_id, linea: anterior.linea_id })}>
                  ← Anterior
                </Button>
                <Button variante="secundario" tamano="sm" disabled={!siguiente} onClick={() => siguiente && onFiltro({ genero: siguiente.genero_id, mundo: siguiente.mundo_id, linea: siguiente.linea_id })}>
                  Siguiente →
                </Button>
              </div>
            </div>

            {lineas.error && (
              <Alert tono="alerta" onCerrar={() => lineas.setError(null)}>
                {textoFalloLectura(lineas.error, datos !== null)}{" "}
                <BotonEnlace onClick={reintentarLectura} disabled={reintentando}>
                  {reintentando ? "Reintentando…" : "Reintentar"}
                </BotonEnlace>
              </Alert>
            )}
            {avisoRecarga && (
              <Alert tono="alerta" onCerrar={() => setAvisoRecarga(null)}>
                {avisoRecarga} <BotonEnlace onClick={recargarEnSegundoPlano}>Reintentar</BotonEnlace>
              </Alert>
            )}
            {accion.error && <AlertaError error={accion.error} onCerrar={accion.limpiar} onRecalcular={onRecalcular} onRecargar={() => void recargarTodo()} />}
            {iaFilas.error && (
              <Alert tono="alerta" onCerrar={() => iaFilas.setError(null)}>
                No se pudieron leer las columnas de la IA ({iaFilas.error}). Por línea sigue funcionando; las columnas muestran «—».{" "}
                <BotonEnlace onClick={() => void iaFilas.recargar()}>Reintentar</BotonEnlace>
              </Alert>
            )}
            {avisoIa && (
              <Alert tono="alerta" onCerrar={() => setAvisoIa(null)}>
                {avisoIa}
              </Alert>
            )}
            {aviso && (
              <Alert tono="exito" onCerrar={() => setAviso(null)}>
                {aviso}
              </Alert>
            )}
            {(lineas.cargando || reintentando) && !datos && <Cargando texto="Leyendo la línea…" />}

            {datos && (
              <>
                {datos.avisos_linea.includes("tienda_nueva_sin_decidir") && sinDecidir.length > 0 && (
                  <Alert tono="alerta">
                    La base de {y + 1} incluye una tienda nueva sin decidir ({sinDecidir.join(", ")}): su propuesta de {y} alimenta la base.{" "}
                    <BotonEnlace onClick={onIrATiendas}>Decídela en Tiendas nuevas y cierres</BotonEnlace>
                  </Alert>
                )}
                {datos.avisos_linea.includes("tienda_nueva_sin_decidir") && sinDecidir.length === 0 && (
                  <Alert tono="alerta">
                    La base de {y + 1} incluye una tienda nueva sin decidir. <BotonEnlace onClick={onIrATiendas}>Decídela en Tiendas nuevas y cierres</BotonEnlace>
                  </Alert>
                )}
                {conCurvaNueva > 0 && !bloqueada && (
                  <Alert tono="alerta">
                    <span className="block">
                      La curva cambió en {plural(conCurvaNueva, "fila", "filas")} de la línea: el reparto decidido conserva la versión anterior. Ábrelas para ver los dos repartos o aplícalas todas.
                    </span>
                    <span className="mt-1 block">
                      <BotonEnlace onClick={() => void aplicarCurvaLinea()} disabled={accion.ocupado}>
                        Aplicar curva nueva a toda la línea
                      </BotonEnlace>
                    </span>
                  </Alert>
                )}

                <Card titulo="Unidades por año" descripcion={`Cada barra con las mismas tiendas de su año; ${y} = vendido + resto; ${y + 1} = proyección.`}>
                  <GraficoBarras barras={barras} anioEnCurso={y} />
                </Card>

                <Card
                  titulo="Filas de la línea (GML × agrupación de marca)"
                  descripcion="Escribe la cifra y pulsa Enter, o ✓ para aceptar la propuesta. Para aprobar varias a la vez, usa Aprobación."
                  acciones={hayIa ? <Switch checked={verIa} onChange={cambiarVerIa} label="Ver IA" /> : undefined}
                >
                  <TablaFilas
                    filas={datos.filas}
                    lineas={datos}
                    secciones={secciones}
                    onVerTienda={onIrATienda}
                    anioEnCurso={y}
                    bloqueada={bloqueada}
                    ocupado={accion.ocupado}
                    filaSeleccionada={filaId}
                    onSeleccionar={(id) => onFila(id === filaId ? null : id)}
                    onDecidir={decidir}
                    onCsv={descargarCsvLinea}
                    gmReaprobar={proyeccion.crecimientos_sin_aprobar?.reaprobar?.map((r) => r.nombre)}
                    verIa={verIa}
                    iaFilas={iaFilas.porFila}
                    onAceptarIa={aceptarIa}
                    estadoCelda={estadoCelda}
                  />
                  <div className="mt-3 space-y-0.5 text-xs text-tinta-suave">
                    {resumenTiendasLinea(datos, y).map((t) => (
                      <p key={t}>{t}</p>
                    ))}
                    {resumenTiendasLinea(datos, y + 1).map((t) => (
                      <p key={t}>{t}</p>
                    ))}
                    <p>
                      <BotonEnlace onClick={onIrATiendas}>Ir a Tiendas nuevas y cierres</BotonEnlace>
                    </p>
                    {!bloqueada && (
                      <p>
                        <Link href={rutaAprobacion(proyeccion.id, { anio: y, genero: elegida.genero_id, mundo: elegida.mundo_id, linea: elegida.linea_id })} className="font-medium text-marca-oscura underline underline-offset-2 hover:text-marca">
                          Aprobar en bloque las de esta línea
                        </Link>
                      </p>
                    )}
                  </div>
                  {datos.prueba_anterior && (
                    <p className="mt-3 rounded-md bg-fondo px-3 py-2 text-xs text-tinta-suave">
                      Línea · {textoPruebaAnterior({ anio: y - 1, ...datos.prueba_anterior }, proyeccion.hasta_periodo)}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-tinta-suave">
                    {ETIQUETA_ESTADO_LINEA[elegida.estado]} · {formatearNumero(baseFilas.length)} filas con venta en los últimos 24 meses.
                  </p>
                </Card>

                <Card
                  titulo="Marcas de más peso por agrupación"
                  descripcion="Las 3 marcas que más unidades venden en cada agrupación de la línea y el resto. Es un dato para ver, no una decisión: el volumen se decide por agrupación de marca."
                >
                  <GraficoMarcas base={baseFilas} marcas={datos.marcas} secciones={secciones} anios={[y, y + 1]} />
                </Card>
              </>
            )}

            {filaId && (
              <div ref={refDetalle}>
                <DetalleFila proyeccion={proyeccion} filaId={filaId} nombresAgrupacion={nombresAgrupacion} bloqueada={bloqueada} onCerrar={() => onFila(null)} onCambio={recargarTodo} onRecalcular={onRecalcular} ia={verIa ? (iaFilas.porFila.get(filaId) ?? null) : null} onFilaIaFijada={() => setAviso(textoAjusteMeta(nombreGm))} />
              </div>
            )}
          </>
        )}
      </div>
      {dialogoConfirmar}
    </div>
  );
}

function Resumen({ indice }: { indice: readonly IndiceLineaApi[] }) {
  const conteo = { sin_proyectar: 0, parcial: 0, proyectada: 0, curva_cambio: 0, propuesta_cambio: 0 };
  for (const i of indice) conteo[i.estado] += 1;
  return (
    <span className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-tinta-suave">
      <span>{conteo.sin_proyectar} sin proyectar</span>
      <span>{conteo.parcial} parciales</span>
      <span>{conteo.proyectada} proyectadas</span>
      {conteo.curva_cambio > 0 && <span>{conteo.curva_cambio} con curva nueva</span>}
      {conteo.propuesta_cambio > 0 && <span>{conteo.propuesta_cambio} con propuesta distinta</span>}
    </span>
  );
}
