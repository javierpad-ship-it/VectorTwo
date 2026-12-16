"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { MiniCurva } from "@/components/curvas/mini-curva";
import { formatearDecimal, formatearNumero, plural } from "@/lib/formato";
import type { IaFilaApi } from "@/lib/ia/tipos-api";
import type { FilaDetalleApi, ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { CambioApi, FilaEnFotoApi, HistorialFilaApi } from "@/lib/proyeccion/tipos-viva";
import { ETIQUETA_TIPO_FOTO } from "@/lib/proyeccion/viva-reglas";
import { etiquetaTipoEvento, fechaLima, momentoCorto } from "@/lib/proyeccion/viva-vista";
import { rutaAprobacion } from "./aprobacion-vista";
import { BloqueDecision } from "./bloque-decision";
import { filaConNino } from "./crecimientos-vista";
import type { DecisionFila } from "./celda-decision";
import { aceptarIaDe, BloquePropuestaIa, textoCifraCambio } from "./columnas-ia";
import { AlertaError, Avisos, Cargando, NUM } from "./comunes";
import { ColaLargaDetalle } from "./cola-larga";
import { DeshacerModal } from "./deshacer-modal";
import { GraficoMensualFila } from "./grafico-mensual-fila";
import { MesesDeRegistro } from "./tabla-filas";
import { aceptarIaFila } from "./use-ia-filas";
import { rutaProyeccion, useAccion, useLectura } from "./use-proyeccion";
import {
  cambiosConDeshacer,
  celdaEnFoto,
  ETIQUETA_CLASE,
  eventoDeCambio,
  verboDeshacer,
  textoEstadoCambio,
  urlHistorialFila,
  nombreMes,
  seriesMensualesDeFila,
  tablaAnioMes,
  textoCurvaOrigen,
  textoFactoresMes,
  textoPruebaAnterior,
  formatearPct,
  unidades,
  disponibilidadMinimaDe,
  textosAvisoColaLarga,
} from "./vista";

/**
 * Detalle de una fila (`&fila=<id>`, ficha 07, paso 4): la serie mensual de cada año (cada año con su `M(Z)`), la tabla
 * año × mes con la clase del año y el stock de fin de mes con la señal de quiebre, las tiendas de cada bloque, la
 * curva usada y de dónde sale, la prueba con el año anterior (rotulada «dentro de muestra», junto a la EAT de M6) y
 * los dos bloques «Tu decisión» con toda la explicación delante.
 */
export function DetalleFila({
  proyeccion,
  filaId,
  nombresAgrupacion,
  bloqueada,
  onCerrar,
  onCambio,
  onRecalcular,
  ia,
  onFilaIaFijada,
}: {
  proyeccion: ProyeccionApi;
  filaId: string;
  nombresAgrupacion: ReadonlyMap<string, string>;
  bloqueada: boolean;
  onCerrar: () => void;
  onCambio: () => Promise<void> | void;
  onRecalcular: () => void;
  /** 07e: lo que la IA propuso para esta fila (`GET …/ia/filas`), solo con «Ver IA» encendido en Por línea; `null`/ausente = el detalle de siempre. */
  ia?: IaFilaApi | null;
  /** 07e: se llama tras fijar una fila libre de la IA (a mano o con «Aceptar IA»): Por línea avisa una vez que las demás filas del GM se ajustaron. */
  onFilaIaFijada?: () => void;
}) {
  const y = proyeccion.anio_en_curso;
  const ruta = `${rutaProyeccion(proyeccion.id)}/filas/${filaId}`;
  const fila = useLectura<FilaDetalleApi>(ruta);
  // 07k E2a (§12.5.4): el historial de la fila (cambios de sus registros, del total de su tienda y cómo estaba en las fotos). Solo lectura.
  const historial = useLectura<HistorialFilaApi>(urlHistorialFila(proyeccion.id, filaId));
  const [hoy] = useState(() => fechaLima(new Date()));
  const accion = useAccion();
  const [verStock, setVerStock] = useState(false);
  const [avisoIa, setAvisoIa] = useState<string | null>(null);
  // 07k E2b (§12.5.4): el evento del último cambio que se está deshaciendo (o rehaciendo) en el modal de §12.5.3.
  const [deshaciendo, setDeshaciendo] = useState<{ id: string; esRehacer: boolean } | null>(null);
  const d = fila.datos;

  const series = useMemo(() => (d ? seriesMensualesDeFila(d, y) : []), [d, y]);
  const tabla = useMemo(() => (d ? tablaAnioMes(d) : []), [d]);

  async function decidir(anio: number, cuerpo: DecisionFila): Promise<boolean> {
    const r = await accion.ejecutar(() => api.put(`${ruta}/anios/${anio}`, cuerpo));
    if (!r.ok) return false;
    await Promise.all([fila.recargar(), historial.recargar(), onCambio()]);
    // `libre_en_bloque` (07g §3.5): una fila de IA aprobada en bloque que se cambia a mano también deja a las demás libres absorber la diferencia.
    const estadoIa: string | undefined = ia?.estado_meta;
    if (anio === y + 1 && (estadoIa === "libre" || estadoIa === "libre_en_bloque")) onFilaIaFijada?.();
    return true;
  }

  /** «Aceptar IA» de Y+1: envía la cifra vista; con `409 ia_valor_cambio` avisa de la cifra nueva y relee (el error de verdad lo muestra `accion.error`). */
  async function aceptarIa(f: IaFilaApi): Promise<boolean> {
    setAvisoIa(null);
    const r = await aceptarIaFila(accion, rutaProyeccion(proyeccion.id), filaId, y + 1, f);
    if (!r.ok) {
      if (r.cambio) {
        setAvisoIa(textoCifraCambio(r.valorActual));
        await onCambio();
      }
      return false;
    }
    await Promise.all([fila.recargar(), historial.recargar(), onCambio()]);
    onFilaIaFijada?.();
    return true;
  }

  async function aplicarCurva(registroId: string): Promise<boolean> {
    const r = await accion.ejecutar(() => api.post(`${rutaProyeccion(proyeccion.id)}/aplicar-curva`, { fila_anio_ids: [registroId] }));
    if (!r.ok) return false;
    await Promise.all([fila.recargar(), historial.recargar(), onCambio()]);
    return true;
  }

  const nombre = d ? `${d.genero} · ${d.mundo} · ${d.linea} · ${d.equivalencia ? `${d.equivalencia} · ` : ""}${d.agrupacion_marca}` : "Detalle de la fila";
  const pa = d?.historico?.prueba_anterior ?? null;
  const colaLarga = d?.anios.find((a) => a.anio === y)?.cola_larga ?? d?.historico?.cola_larga ?? null;
  const tendencia = d?.historico?.tendencia ?? null;
  // 0.14.0 (06e): la base de Y+1 se corrige con el factor del Niño de Y, mes a mes (relativo: la temporada frente a la red).
  const registroSiguiente = d?.anios.find((a) => a.anio === y + 1);
  const factorCorrige = d && registroSiguiente && filaConNino(registroSiguiente) ? textoFactoresMes(d.factores_mes?.[y]) : null;

  return (
    <Card
      titulo={nombre}
      descripcion={
        d
          ? `${d.nivel === "GMLE" ? "Nodo abierto a equivalencias (GMLE)" : "Nodo GML"} · curva: ${textoCurvaOrigen(d.curva_origen, nombresAgrupacion)}${d.agrupacion_estacionalidad ? ` · agrupación dominante ${d.agrupacion_estacionalidad.nombre} (${d.agrupacion_estacionalidad.temporada})` : ""}`
          : undefined
      }
      acciones={
        <Button variante="fantasma" tamano="sm" onClick={onCerrar}>
          Cerrar detalle
        </Button>
      }
    >
      <div className="space-y-5">
        {fila.error && <AlertaError error={fila.error} onCerrar={() => fila.setError(null)} onRecargar={() => void fila.recargar()} />}
        {accion.error && <AlertaError error={accion.error} onCerrar={accion.limpiar} onRecalcular={onRecalcular} onRecargar={() => void Promise.all([fila.recargar(), onCambio()])} />}
        {avisoIa && (
          <Alert tono="alerta" onCerrar={() => setAvisoIa(null)}>
            {avisoIa}
          </Alert>
        )}
        {!d && (fila.cargando ? <Cargando /> : null)}
        {d && (
          <>
            <Avisos avisos={d.avisos} detalle textos={textosAvisoColaLarga(colaLarga, disponibilidadMinimaDe(proyeccion))} />

            <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
              <div>
                <h3 className="mb-2 text-sm font-semibold">Unidades por mes</h3>
                <GraficoMensualFila series={series} />
              </div>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Curva usada</h3>
                {d.curva ? (
                  <div className="space-y-1">
                    <MiniCurva vigente={d.curva} ancho={220} alto={56} etiqueta="Curva mensual vigente de la fila" />
                    <p className="font-mono text-xs text-tinta-suave">{d.curva.map((c) => formatearDecimal(c * 100, 1)).join(" · ")} %</p>
                    <ul className="text-xs text-tinta-suave">
                      {d.curva_origen.map((o) => (
                        <li key={o.agrupacion_id}>
                          {nombresAgrupacion.get(o.agrupacion_id) ?? "Agrupación"} · versión {o.version} · peso {formatearDecimal(o.peso * 100, 0)} %
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <Alert tono="alerta">Sin curva de estacionalidad vigente para esta fila.</Alert>
                )}
                {pa && (
                  <div className="space-y-1 rounded-md border border-borde bg-fondo px-3 py-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-tinta-suave">Prueba con el año anterior</p>
                    <p className="text-sm">{textoPruebaAnterior(pa, proyeccion.hasta_periodo)}</p>
                  </div>
                )}
                {tendencia !== null && (
                  <p className="text-xs text-tinta-suave">
                    Tendencia del último año completo (mismas tiendas, normalizado): <span className="font-mono">{formatearPct(tendencia * 100)}</span>
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{verStock ? "Stock de fin de mes" : "Unidades por año y mes"} (cada año con las tiendas de su bloque)</h3>
                <Button variante="secundario" tamano="sm" onClick={() => setVerStock((v) => !v)}>
                  {verStock ? "Ver unidades" : "Ver stock de fin de mes"}
                </Button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-borde">
                <table className="w-full text-xs">
                  <thead className="bg-neutro-suave text-left uppercase tracking-wide text-tinta-suave">
                    <tr>
                      <th className="px-2 py-1.5 font-medium">Año</th>
                      <th className="px-2 py-1.5 font-medium">Clase</th>
                      {Array.from({ length: 12 }, (_, i) => (
                        <th key={i} className="px-2 py-1.5 text-right font-medium">
                          {nombreMes(i + 1)}
                        </th>
                      ))}
                      <th className="px-2 py-1.5 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-borde">
                    {tabla.map((a) => (
                      <tr key={a.anio}>
                        <td className="px-2 py-1.5 font-medium">
                          {a.anio}
                          <details className="text-[11px] font-normal text-tinta-suave">
                            <summary className="cursor-pointer">{plural(a.tiendas.length, "tienda", "tiendas")}</summary>
                            <span className="font-mono">{a.tiendas.join(", ") || "—"}</span>
                          </details>
                        </td>
                        <td className="px-2 py-1.5">
                          <Badge tono={a.clase === "atipico" ? "alerta" : a.clase === "en_curso" ? "marca" : "neutro"}>{ETIQUETA_CLASE[a.clase]}</Badge>
                        </td>
                        {a.meses.map((m, i) => (
                          <td key={i} className={`px-2 py-1.5 ${NUM} ${m?.atipico ? "bg-alerta-suave" : ""}`} title={m ? `Cobertura ${m.cobertura === null ? "—" : formatearDecimal(m.cobertura, 2)}${m.quiebre ? " · quiebre de stock" : ""}${m.atipico ? " · mes atípico" : ""}` : undefined}>
                            {m ? formatearNumero(verStock ? m.stock : m.unidades) : "—"}
                            {m?.quiebre && (
                              <span className="ml-0.5 text-alerta" aria-label="quiebre de stock">
                                ●
                              </span>
                            )}
                          </td>
                        ))}
                        <td className={`px-2 py-1.5 ${NUM} font-semibold`}>{unidades(a.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1 text-xs text-tinta-suave">● = quiebre de stock (cobertura menor que 0.25 con venta): señal, no cambia las cifras. Fondo rojizo = mes del Niño.</p>
            </div>

            {colaLarga && <ColaLargaDetalle cola={colaLarga} minima={disponibilidadMinimaDe(proyeccion)} />}

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <BloqueDecision
                  key={`${y}-${d.anios.find((a) => a.anio === y)?.decidido}-${d.anios.find((a) => a.anio === y)?.origen}-${d.anios.find((a) => a.anio === y)?.nota}`}
                  registro={d.anios.find((a) => a.anio === y)}
                  anio={y}
                  anioEnCurso={y}
                  bloqueada={bloqueada}
                  ocupado={accion.ocupado}
                  factoresMes={d.factores_mes?.[y]}
                  onDecidir={(c) => decidir(y, c)}
                  onAplicarCurva={aplicarCurva}
                  enlaceLote={rutaAprobacion(proyeccion.id, { anio: y })}
                  disponibilidadMinima={disponibilidadMinimaDe(proyeccion)}
                />
                <MesesDeRegistro registro={d.anios.find((a) => a.anio === y)} titulo={`${y} · real en gris, proyectado en cursiva`} />
              </div>
              <div className="space-y-3">
                {ia && <BloquePropuestaIa ia={ia} anio={y + 1} />}
                <BloqueDecision
                  key={`${y + 1}-${d.anios.find((a) => a.anio === y + 1)?.decidido}-${d.anios.find((a) => a.anio === y + 1)?.origen}-${d.anios.find((a) => a.anio === y + 1)?.nota}-${d.anios.find((a) => a.anio === y + 1)?.crecimiento_pct}`}
                  registro={d.anios.find((a) => a.anio === y + 1)}
                  anio={y + 1}
                  anioEnCurso={y}
                  bloqueada={bloqueada}
                  ocupado={accion.ocupado}
                  factoresMes={d.factores_mes?.[y + 1]}
                  onDecidir={(c) => decidir(y + 1, c)}
                  onAplicarCurva={aplicarCurva}
                  aceptarIa={ia ? aceptarIaDe(ia, () => aceptarIa(ia)) : undefined}
                  enlaceLote={rutaAprobacion(proyeccion.id, { anio: y + 1 })}
                  disponibilidadMinima={disponibilidadMinimaDe(proyeccion)}
                />
                {factorCorrige && (
                  <p className="text-xs text-tinta-suave">
                    La base de {y + 1} se corrigió del Niño con el factor de {y} por mes: <span className="font-mono">{factorCorrige}</span> (relativo: la temporada frente a la red).
                  </p>
                )}
                <MesesDeRegistro registro={d.anios.find((a) => a.anio === y + 1)} titulo={`${y + 1} · proyectado con la curva vigente`} />
              </div>
            </div>

            <section aria-labelledby={`historial-fila-${filaId}`} className="space-y-3">
              <h3 id={`historial-fila-${filaId}`} tabIndex={-1} className="text-sm font-semibold outline-none">
                Historial
              </h3>
              {historial.error && (
                <Alert tono="alerta">
                  <span className="block">No se pudo leer el historial de la fila: {historial.error}</span>
                  <Button variante="secundario" tamano="sm" className="mt-2" onClick={() => void historial.recargar()}>
                    Reintentar
                  </Button>
                </Alert>
              )}
              {historial.cargando && !historial.datos && !historial.error && <Cargando texto="Leyendo el historial de la fila…" />}
              {historial.datos && (
                <HistorialFilaVista
                  historial={historial.datos}
                  anioEnCurso={y}
                  hoy={hoy}
                  puedeDeshacer={!bloqueada}
                  onDeshacer={(c) => {
                    const ev = eventoDeCambio(c);
                    if (ev) setDeshaciendo(ev);
                  }}
                />
              )}
              {deshaciendo && (
                <DeshacerModal
                  eventoId={deshaciendo.id}
                  esRehacer={deshaciendo.esRehacer}
                  hoy={hoy}
                  onCerrar={() => setDeshaciendo(null)}
                  onCambio={async () => {
                    await Promise.all([fila.recargar(), historial.recargar(), onCambio()]);
                  }}
                  // QA H3: el botón del cambio ya no existe tras deshacer; el foco vuelve al encabezado «Historial» de la fila.
                  focoAlCerrar={() => document.getElementById(`historial-fila-${filaId}`)}
                />
              )}
            </section>
          </>
        )}
      </div>
    </Card>
  );
}

/**
 * La sección «Historial» del detalle de la fila (07k E2a, §12.5.4; presentacional, la prueba R32 la pinta): los cambios de sus registros (y, en una fila
 * de tienda, los del total de su tienda, aparte), cada uno con cuándo, quién, tipo, antes → después (vigente y cómo) y nota; y «En las fotos», la tabla
 * foto × año con el vigente y cómo estaba («no estaba» si la foto no tenía la fila). E2b: «Deshacer» (o «Rehacer») en el último cambio cuyo evento es
 * deshacible, uno por evento (`cambiosConDeshacer`), solo con `onDeshacer` y `puedeDeshacer`; deshace el evento entero.
 */
export function HistorialFilaVista({
  historial,
  anioEnCurso,
  hoy,
  puedeDeshacer = false,
  onDeshacer,
}: {
  historial: HistorialFilaApi;
  anioEnCurso: number;
  hoy: string;
  /** E2b: la proyección es la viva y no está bloqueada (sin foto abierta ni cálculo en curso). */
  puedeDeshacer?: boolean;
  onDeshacer?: (c: CambioApi) => void;
}) {
  const y = anioEnCurso;
  const conBoton = cambiosConDeshacer(historial, puedeDeshacer && onDeshacer !== undefined);
  const columnaDeshacer: Columna<CambioApi>[] =
    conBoton.size > 0 && onDeshacer
      ? [
          {
            clave: "deshacer",
            titulo: "Acción",
            render: (c) =>
              conBoton.has(c.id) && c.evento ? (
                <Button variante="secundario" tamano="sm" onClick={() => onDeshacer(c)}>
                  {verboDeshacer(c.evento.es_rehacer)}
                </Button>
              ) : null,
          },
        ]
      : [];
  const columnasCambio: Columna<CambioApi>[] = [
    { clave: "cuando", titulo: "Cuándo", render: (c) => <span className="whitespace-nowrap">{momentoCorto(c.created_at, hoy)}</span> },
    { clave: "quien", titulo: "Quién", render: (c) => c.evento?.usuario_nombre || c.despues.decidido_por_nombre || <span className="text-tinta-suave">—</span> },
    { clave: "tipo", titulo: "Tipo", render: (c) => (c.evento ? etiquetaTipoEvento(c.evento.tipo) : <span className="text-tinta-suave">sin evento</span>) },
    { clave: "anio", titulo: "Año", className: "text-right", render: (c) => <span className={NUM}>{c.anio}</span> },
    {
      clave: "cambio",
      titulo: "Antes → después",
      render: (c) => (
        <span className="whitespace-nowrap">
          <span className="text-tinta-suave">{textoEstadoCambio(c.antes)}</span> → <span className="font-medium">{textoEstadoCambio(c.despues)}</span>
        </span>
      ),
    },
    { clave: "nota", titulo: "Nota", render: (c) => (c.despues.nota ? <span className="block max-w-56 break-words text-xs">{c.despues.nota}</span> : <span className="text-tinta-suave">—</span>) },
    ...columnaDeshacer,
  ];
  const columnasFoto: Columna<FilaEnFotoApi>[] = [
    {
      clave: "foto",
      titulo: "Foto",
      render: (f) => (
        <span className="block">
          <span className="font-medium">{f.nombre}</span>
          <span className="block text-xs text-tinta-suave">
            {ETIQUETA_TIPO_FOTO[f.tipo]} · {momentoCorto(f.foto_tomada_at, hoy)}
          </span>
        </span>
      ),
    },
    ...[y, y + 1].map((anio) => ({
      clave: `a${anio}`,
      titulo: String(anio),
      className: "text-right",
      render: (f: FilaEnFotoApi) => {
        const t = celdaEnFoto(f, anio);
        return <span className={t === "no estaba" ? "text-tinta-suave italic" : NUM}>{t}</span>;
      },
    })),
  ];
  const tienda = historial.fila.tienda;
  return (
    <div className="space-y-4">
      <DataTable
        encabezadoFijo
        etiqueta="Cambios de la fila"
        columnas={columnasCambio}
        filas={historial.cambios}
        claveFila={(c) => c.id}
        vacio="Esta fila no tiene cambios registrados."
      />
      {tienda && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium uppercase tracking-wide text-tinta-suave">Total de la tienda {tienda.codigo}</h4>
          <DataTable
            encabezadoFijo
            etiqueta={`Cambios del total de la tienda ${tienda.codigo}`}
            columnas={columnasCambio}
            filas={historial.cambios_tienda}
            claveFila={(c) => c.id}
            vacio="El total de la tienda no tiene cambios registrados."
          />
        </div>
      )}
      <div className="space-y-2">
        <h4 className="text-xs font-medium uppercase tracking-wide text-tinta-suave">En las fotos</h4>
        <DataTable etiqueta="La fila en las fotos" columnas={columnasFoto} filas={historial.en_fotos} claveFila={(f) => f.foto_id} vacio="Todavía no hay fotos de este año." />
      </div>
    </div>
  );
}
