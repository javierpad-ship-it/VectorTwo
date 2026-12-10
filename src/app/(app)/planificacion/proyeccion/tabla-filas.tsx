"use client";

import { Fragment, useState } from "react";
import { Ayuda, CLASE_ENCABEZADO_AYUDA } from "@/components/ui/ayuda";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CLASE_COLUMNA_FIJA,
  CLASE_CONTENEDOR_FIJO,
  CLASE_ENCABEZADO_FIJO,
  CLASE_ESQUINA_ENCABEZADO,
  CLASE_ESQUINA_PIE_GRUESA,
  CLASE_PIE_FIJO,
  LINEA_BAJO_ENCABEZADO,
  LINEA_SOBRE_PIE_GRUESA,
  propsContenedorFijo,
} from "@/components/ui/tabla-fija";
import { useContenedorFijo } from "@/components/ui/use-contenedor-fijo";
import { formatearNumero } from "@/lib/formato";
import type { IaFilaApi } from "@/lib/ia/tipos-api";
import type { AnioFilaApi, AvisoFila, FilaApi, FotoComparacionApi, RespuestaLineasApi } from "@/lib/proyeccion/tipos-api";
import { CeldaCrecimiento, CeldaDecision, type DecisionFila } from "./celda-decision";
import { aceptarIaDe, CeldasIa, CeldasTotalIa, COLUMNAS_IA, EncabezadosIa, PorQueIa, textoPieIa, tieneExplicacionIa, totalesIa } from "./columnas-ia";
import { Avisos, BotonEnlace, NUM } from "./comunes";
import { basesDeLinea, esBruto, textoPieCrecimientoLinea } from "./crecimientos-vista";
import type { CampoCelda, EstadoGuardadoCelda } from "./guardado-celda-vista";
import {
  aniosHistoricos,
  avisosDeFila,
  chipCambioFila,
  formatearPct,
  formatearAvance,
  historicoDe,
  nombreMes,
  notaMoverTienda,
  registroDe,
  resumenColaLarga,
  sumaApertura,
  tituloSeccionApertura,
  textoTotalTienda,
  totalesDeLinea,
  totalLinea,
  unidades,
  type SeccionApertura,
} from "./vista";

/** Encabezado: fondo opaco porque el `<thead>` queda fijo (UX 5, §3.2.2). */
const TH = "bg-neutro-suave px-3 py-2 font-medium";

/** Encabezado de una cifra: línea inferior como sombra (con `border-collapse` el borde no viaja con el encabezado fijo). */
const TH_CIFRA = `${TH} text-right ${LINEA_BAJO_ENCABEZADO}`;

/** Nombre accesible de la tabla de Por línea; la región que la desplaza se llama «… (desplazable)». */
export const ETIQUETA_TABLA_FILAS = "Filas de la línea";

/**
 * Primera columna de las filas (base y de tiendas nuevas): `th` fija con ancho definido (288 px). Con `table-layout: auto` un `max-w-*` en la
 * celda no la limita: lo hace el `div` interior con `max-w-72` (`max-w-40` en el celular, para dejar sitio a las celdas de decisión; `CLASE_NOMBRE_FILA`), y así el `scroll-pl-*` del contenedor la cubre siempre.
 * El fondo (opaco) lo pone cada fila.
 */
const CLASE_TH_FILA = `${CLASE_COLUMNA_FIJA} w-40 min-w-40 md:w-72 md:min-w-72 px-3 py-2 text-left align-middle font-normal`;

/**
 * El `div` de la primera celda: nombre, avisos, texto de cola larga (`basis-full`), «meses» y «¿por qué?» en un `flex-wrap` de 288 px como
 * máximo. Admite un elemento más sin cambiar el ancho (el chip «Cambió desde…» de 07k E2, contrato §8.1 de la ficha de UX 5).
 */
const CLASE_NOMBRE_FILA = "flex max-w-40 md:max-w-72 flex-wrap items-center gap-2";

/**
 * Contenido de una fila a todo el ancho (título de sección, «meses», «¿por qué?»): queda a la vista al desplazar en horizontal. `100cqw` es el
 * ancho visible del contenedor (`@container`).
 */
const CLASE_ANCHO_VISIBLE = "sticky left-0 w-[100cqw] max-w-full";

/** Celdas del pie: fondo opaco (el `<tfoot>` queda fijo). */
const TD_PIE = "bg-neutro-suave px-3 py-2";

/** Los avisos que se ven en la tabla (el resto, en el detalle de la fila). */
const AVISOS_EN_TABLA: ReadonlySet<AvisoFila> = new Set<AvisoFila>(["curva_cambio", "propuesta_cambio", "sin_curva", "avance_bajo", "plan_anterior", "cola_larga", "revision_cola_larga", "cola_larga_con_quiebres", "disponibilidad_bajo_minimo"]);

/**
 * 07k E2a (§12.5.4, decisión 435): el chip «Cambió desde nov-26» / «Nueva desde nov-26» de una fila frente a la foto de referencia. Contrato §8.1 de la
 * ficha de UX 5: va dentro de la `th` fija, como un hijo más del `flex-wrap`, y su antes y después se abre con `Ayuda` (el chip es el disparador) por
 * clic o toque, sin pasar el ratón ni `title`. Sin foto, con la foto = la viva o sin cambios, no pinta nada.
 */
export function ChipCambio({ registros, foto }: { registros: readonly AnioFilaApi[]; foto: Pick<FotoComparacionApi, "periodo"> | null | undefined }) {
  const chip = chipCambioFila(registros, foto ?? null);
  if (chip === null) return null;
  return (
    <Ayuda
      titulo={chip.texto}
      forma="linea"
      className="shrink-0"
      disparador={<Badge tono={chip.tipo === "nueva" ? "marca" : "aviso"}>{chip.texto}</Badge>}
    >
      {chip.lineas.map((l) => (
        <span key={l} className="block font-mono text-xs tabular-nums">
          {l}
        </span>
      ))}
    </Ayuda>
  );
}

/** Los doce meses de un registro: real en gris y redonda, proyectado en cursiva (solo para ver). */
export function MesesDeRegistro({ registro, titulo }: { registro: AnioFilaApi | undefined; titulo: string }) {
  if (!registro) return null;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-tinta-suave">{titulo}</p>
      {registro.meses === null ? (
        <p className="text-xs text-tinta-suave">Sin reparto mensual (sin curva vigente).</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {registro.meses.map((m, i) => {
            const real = registro.origen_meses?.[i] === "real";
            return (
              <span
                key={i}
                title={`${nombreMes(i + 1)}: ${real ? "real" : "proyectado"}`}
                className={`inline-flex min-w-14 flex-col items-end rounded px-1.5 py-0.5 font-mono text-xs tabular-nums ${real ? "bg-neutro-suave text-tinta-suave" : "border border-borde bg-superficie italic text-tinta"}`}
              >
                <span className="text-[10px] not-italic text-tinta-suave">{nombreMes(i + 1)}</span>
                {formatearNumero(m)}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Tabla de las filas de la línea (GML × agrupación de marca), ficha 07, paso 3: histórico por año con la red de cada
 * año, vendido, avance, propuesta y decisión de los dos años, y el crecimiento que alimenta la propuesta del año
 * siguiente. Cada celda «decidido» se edita en línea. Al pie, los totales de la línea (mismas tiendas). «Ver meses»
 * despliega los doce meses de cada año.
 *
 * `0.10.7`: después de las filas base va una sección por tienda nueva y año (aperturas y nuevas del año anterior) con una fila por
 * agrupación de marca, editable con el mismo campo + ✓. Mover una fila cambia solo esa fila: el total de la tienda pasa a `D + Δ`. El
 * pie suma «Tiendas nuevas» y «Total línea».
 */
export function TablaFilas({
  filas,
  lineas,
  secciones,
  anioEnCurso,
  bloqueada,
  ocupado,
  filaSeleccionada,
  onSeleccionar,
  onDecidir,
  onVerTienda,
  onCsv,
  gmReaprobar,
  verIa,
  iaFilas,
  onAceptarIa,
  estadoCelda,
}: {
  filas: readonly FilaApi[];
  /** `foto_comparacion` (07k E2a): la foto del chip «Cambió desde …»; sin ella (o `null`), no hay chip. */
  lineas: Pick<RespuestaLineasApi, "filas" | "historico_linea" | "totales_por_anio" | "filas_tienda"> & Partial<Pick<RespuestaLineasApi, "foto_comparacion">>;
  secciones: readonly SeccionApertura[];
  anioEnCurso: number;
  bloqueada: boolean;
  ocupado: boolean;
  filaSeleccionada: string | null;
  onSeleccionar: (id: string) => void;
  onDecidir: (fila: FilaApi, anio: number, d: DecisionFila) => Promise<boolean>;
  onVerTienda?: (tiendaId: string) => void;
  onCsv: () => void;
  /** Nombres de los GM («HOMBRE · URBANO») cuya versión de antes de 0.14.0 hay que reaprobar para cerrar (`proyeccion.crecimientos_sin_aprobar.reaprobar`): su fila lleva el badge «reaprobar». */
  gmReaprobar?: readonly string[];
  /**
   * 07e (§4.2): con `verIa` la tabla gana «Natural IA», «IA con meta», «Absorbido» y «Brecha» entre la propuesta y la decisión de `Y+1`, y la celda de
   * decisión ofrece «Aceptar IA». `iaFilas` es lo que dice la IA por `fila_id`; una fila sin cifras (o la lectura caída) muestra «—». Sin `verIa` la tabla es
   * la de siempre.
   */
  verIa?: boolean;
  iaFilas?: ReadonlyMap<string, IaFilaApi>;
  /** «Aceptar IA» de una fila de `Y+1` con la cifra que se vio. */
  onAceptarIa?: (fila: FilaApi, ia: IaFilaApi) => Promise<boolean>;
  /** Estado del último guardado de cada celda («Guardando…», «Guardado», el error), que se pinta junto al campo. Sin él, la tabla no lo muestra. */
  estadoCelda?: (filaId: string, anio: number, campo: CampoCelda) => EstadoGuardadoCelda | null;
}) {
  const y = anioEnCurso;
  const fotoChip = lineas.foto_comparacion ?? null;
  const conIa = verIa === true;
  const colIa = conIa ? COLUMNAS_IA : 0;
  const columnas = 11 + colIa;
  const [porques, setPorques] = useState<ReadonlySet<string>>(new Set());
  const historicos = aniosHistoricos(y);
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set());
  const base = filas.filter((f) => f.tienda_id === null && f.activo);
  const tY = totalesDeLinea(lineas, y);
  const tS = totalesDeLinea(lineas, y + 1);
  const hayApertura = secciones.length > 0;
  const todasAbiertas = base.length > 0 && base.every((f) => abiertas.has(f.id));
  // 0.10.8 (07c): el crecimiento de la línea en mismas tiendas = vigente de Y+1 ÷ Σ B − 1 (B = base de las mismas tiendas de Y+1). El numerador es
  // el vigente de las filas CON base (`vigente_con_base`), no el de toda la línea: así coincide con «Crec. sobre real» de la Matriz. 0.14.0 (06e):
  // además, el % sobre la base corregida del Niño (`Σ B'`, sumada de las filas), que es el que se escribe en «Crec.».
  const totalSiguiente = lineas.totales_por_anio.find((x) => x.anio === y + 1);
  const vigenteConBase = totalSiguiente?.vigente_con_base ?? tS.vigente;
  const baseSiguiente = totalSiguiente?.base_siguiente;
  const bases = basesDeLinea(lineas.filas, y);
  const baseCorregida = bases?.corregida ?? null;
  const conNino = baseCorregida !== null && baseSiguiente !== undefined && baseSiguiente > 0 && Math.round(baseCorregida) !== Math.round(baseSiguiente);
  const pieCrecimiento = textoPieCrecimientoLinea(vigenteConBase, baseSiguiente, y, baseCorregida);

  const alternar = (id: string) =>
    setAbiertas((prev) => {
      const sig = new Set(prev);
      if (sig.has(id)) sig.delete(id);
      else sig.add(id);
      return sig;
    });
  const alternarPorque = (id: string) =>
    setPorques((prev) => {
      const sig = new Set(prev);
      if (sig.has(id)) sig.delete(id);
      else sig.add(id);
      return sig;
    });
  // UX 5 *(QA)*: el contenedor mide el encabezado (y el pie) y ajusta su `scroll-padding`; la clase es el valor de antes de hidratar.
  const { ref: refFijo, onFocus: alEnfocarFijo } = useContenedorFijo<HTMLDivElement>();
  const totalIa = conIa && iaFilas ? totalesIa(base.flatMap((f) => iaFilas.get(f.id) ?? [])) : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variante="secundario" tamano="sm" onClick={() => setAbiertas(todasAbiertas ? new Set() : new Set(base.map((f) => f.id)))}>
          {todasAbiertas ? "Ocultar meses" : "Ver meses ▸"}
        </Button>
        <Button variante="secundario" tamano="sm" onClick={onCsv} disabled={base.length === 0}>
          CSV
        </Button>
      </div>
      <div
        ref={refFijo}
        onFocus={alEnfocarFijo}
        className={`${CLASE_CONTENEDOR_FIJO} @container md:scroll-pt-16 md:scroll-pb-36 scroll-pl-40 md:scroll-pl-72`}
        {...propsContenedorFijo(ETIQUETA_TABLA_FILAS)}
      >
        <table className="w-full text-sm" aria-label={ETIQUETA_TABLA_FILAS}>
          <thead className={`${CLASE_ENCABEZADO_FIJO} bg-neutro-suave text-left text-xs uppercase tracking-wide text-tinta-suave`}>
            <tr>
              <th className={`${TH} ${CLASE_ESQUINA_ENCABEZADO}`}>Agrup. marca</th>
              {historicos.map((h) => (
                <th key={h} className={TH_CIFRA}>
                  {h}
                </th>
              ))}
              <th className={TH_CIFRA}>{y} vendido</th>
              <th className={TH_CIFRA}>Avance</th>
              <th className={TH_CIFRA}>{y} propuesto</th>
              <th className={TH_CIFRA}>{y} decidido</th>
              <th className={TH_CIFRA}>
                <Ayuda titulo="Crec." alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador="Crec.">
                  {`% de ${y + 1} sobre la venta de ${y} corregida del Niño de la fila. Vacío = el aprobado de la combinación género · mundo (o el Resto aprobado).`}
                </Ayuda>
              </th>
              <th className={TH_CIFRA}>{y + 1} propuesto</th>
              {conIa && <EncabezadosIa y={y} claseCelda={`bg-neutro-suave ${LINEA_BAJO_ENCABEZADO}`} />}
              <th className={TH_CIFRA}>{y + 1} decidido</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {base.length === 0 && (
              <tr>
                <td colSpan={columnas} className="px-3 py-6 text-center text-tinta-suave">
                  La línea no tiene filas con venta en los últimos 24 meses.
                </td>
              </tr>
            )}
            {base.map((f) => {
              const rY = registroDe(f, y);
              const rS = registroDe(f, y + 1);
              const avisos = avisosDeFila(f).filter((a) => AVISOS_EN_TABLA.has(a));
              const nombre = f.equivalencia ? `${f.equivalencia} · ${f.agrupacion_marca}` : f.agrupacion_marca;
              const seleccionada = filaSeleccionada === f.id;
              const iaF = conIa ? iaFilas?.get(f.id) : undefined;
              return (
                <Fragment key={f.id}>
                  <tr className={seleccionada ? "bg-marca-suave/60" : "hover:bg-fondo/60"}>
                    <th scope="row" className={`${CLASE_TH_FILA} ${seleccionada ? "bg-marca-suave" : "bg-superficie"}`}>
                      <div className={CLASE_NOMBRE_FILA}>
                        <button type="button" onClick={() => onSeleccionar(f.id)} aria-pressed={seleccionada} title="Abrir el detalle de la fila" className="text-left font-medium text-marca-oscura underline-offset-2 hover:underline">
                          {nombre}
                        </button>
                        <Avisos avisos={avisos} />
                        <ChipCambio registros={f.anios} foto={fotoChip} />
                        {resumenColaLarga(rY?.cola_larga) && (
                          <span className="basis-full text-xs text-alerta" title="Validación de disponibilidad de la cola larga">
                            {resumenColaLarga(rY?.cola_larga)}
                          </span>
                        )}
                        <button type="button" onClick={() => alternar(f.id)} aria-expanded={abiertas.has(f.id)} className="text-xs text-tinta-suave hover:text-tinta">
                          {abiertas.has(f.id) ? "▾ meses" : "▸ meses"}
                        </button>
                        {tieneExplicacionIa(iaF) && (
                          <button type="button" onClick={() => alternarPorque(f.id)} aria-expanded={porques.has(f.id)} title="Por qué la IA propone esta cifra" className="text-xs text-marca-oscura hover:underline">
                            {porques.has(f.id) ? "▾ ¿por qué?" : "▸ ¿por qué?"}
                          </button>
                        )}
                      </div>
                    </th>
                    {historicos.map((h) => (
                      <td key={h} className={`px-3 py-2 ${NUM}`}>
                        {unidades(historicoDe(f, h))}
                      </td>
                    ))}
                    <td className={`px-3 py-2 ${NUM}`}>{unidades(rY?.vendido)}</td>
                    <td className={`px-3 py-2 ${NUM}`} title={rY?.metodo === "plan_anterior" ? "Con poco avance se propone el total de la proyección cerrada anterior" : undefined}>
                      {formatearAvance(rY?.avance)}
                    </td>
                    <td className={`px-3 py-2 ${NUM}`}>{unidades(rY?.propuesto)}</td>
                    <td className="px-3 py-2">
                      <CeldaDecision
                        key={`${f.id}-${y}-${rY?.decidido}-${rY?.origen}`}
                        registro={rY}
                        anio={y}
                        anioEnCurso={y}
                        bloqueada={bloqueada}
                        ocupado={ocupado}
                        etiqueta={`${nombre}, decidido ${y}`}
                        onDecidir={(d) => onDecidir(f, y, d)}
                        estado={estadoCelda?.(f.id, y, "decidido")}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <CeldaCrecimiento
                        key={`${f.id}-g-${rS?.crecimiento_pct}`}
                        registro={rS}
                        anio={y + 1}
                        anioEnCurso={y}
                        bloqueada={bloqueada}
                        ocupado={ocupado}
                        etiqueta={`${nombre}, crecimiento ${y + 1}`}
                        onDecidir={(d) => onDecidir(f, y + 1, d)}
                        estado={estadoCelda?.(f.id, y + 1, "crecimiento")}
                      />
                      {esBruto(rS?.crecimiento_efectivo) && gmReaprobar?.includes(rS?.crecimiento_efectivo?.celda ?? "") && (
                        <span className="mt-0.5 block text-right" title="Esta versión se aprobó sobre el año real antes de 0.14.0 y el GM tuvo Niño: hay que reaprobarla para cerrar">
                          <Badge tono="alerta">reaprobar</Badge>
                        </span>
                      )}
                    </td>
                    <td className={`px-3 py-2 ${NUM}`}>{unidades(rS?.propuesto)}</td>
                    {conIa && <CeldasIa ia={iaF} />}
                    <td className="px-3 py-2">
                      <CeldaDecision
                        key={`${f.id}-${y + 1}-${rS?.decidido}-${rS?.origen}`}
                        registro={rS}
                        anio={y + 1}
                        anioEnCurso={y}
                        bloqueada={bloqueada}
                        ocupado={ocupado}
                        etiqueta={`${nombre}, decidido ${y + 1}`}
                        onDecidir={(d) => onDecidir(f, y + 1, d)}
                        estado={estadoCelda?.(f.id, y + 1, "decidido")}
                        aceptarIa={iaF && onAceptarIa ? aceptarIaDe(iaF, () => onAceptarIa(f, iaF)) : undefined}
                      />
                    </td>
                  </tr>
                  {iaF && porques.has(f.id) && (
                    <tr className="bg-marca-suave/30">
                      <td colSpan={columnas} className="p-0">
                        <div className={`${CLASE_ANCHO_VISIBLE} px-3 py-3`}>
                          <PorQueIa ia={iaF} />
                        </div>
                      </td>
                    </tr>
                  )}
                  {abiertas.has(f.id) && (
                    <tr className="bg-fondo/60">
                      <td colSpan={columnas} className="p-0">
                        <div className={`${CLASE_ANCHO_VISIBLE} grid gap-3 px-3 py-3 lg:grid-cols-2`}>
                          <MesesDeRegistro registro={rY} titulo={`${y} · real hasta el último mes cerrado, proyectado en cursiva`} />
                          <MesesDeRegistro registro={rS} titulo={`${y + 1} · proyectado con la curva vigente`} />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {secciones.map((s) => (
              <Fragment key={s.clave}>
                <tr className="bg-neutro-suave/60">
                  <th colSpan={columnas} scope="colgroup" className="p-0 text-left text-xs font-normal">
                    <div className={`${CLASE_ANCHO_VISIBLE} flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2`}>
                      <span className="font-semibold text-tinta">{tituloSeccionApertura(s)}</span>
                      <span className="text-tinta-suave">{textoTotalTienda(s.total_tienda)}</span>
                      <span className="text-tinta-suave">en esta línea: {unidades(s.vigente_en_linea)}</span>
                      {onVerTienda && <BotonEnlace onClick={() => onVerTienda(s.tienda_id)}>Ver la tienda</BotonEnlace>}
                    </div>
                  </th>
                </tr>
                {s.filas.map((x) => {
                  const r = x.registro;
                  const fila = x.fila;
                  if (!fila || !r) {
                    return (
                      <tr key={`${s.clave}-${x.clave}`}>
                        <th scope="row" className={`${CLASE_TH_FILA} bg-superficie pl-6 text-tinta-suave`}>
                          <div className={CLASE_NOMBRE_FILA}>{x.nombre}</div>
                        </th>
                        <td colSpan={columnas - 1} className="px-3 py-2 text-xs italic text-tinta-suave">
                          Sin fila de apertura: el referente no vende esta agrupación.
                        </td>
                      </tr>
                    );
                  }
                  const esY = s.anio === y;
                  const vigente = r.vigente ?? r.decidido ?? r.propuesto;
                  const celda = (
                    <CeldaDecision
                      key={`${fila.id}-${s.anio}-${r.decidido}-${r.origen}-${r.vigente}`}
                      registro={r}
                      anio={s.anio}
                      anioEnCurso={y}
                      bloqueada={bloqueada}
                      ocupado={ocupado}
                      filaDeTienda
                      etiqueta={`${x.nombre}, ${s.codigo} decidido ${s.anio}`}
                      notaCambio={(nueva) => notaMoverTienda({ vigenteFila: vigente, nueva, total: s.total_tienda })}
                      onDecidir={(d) => onDecidir(fila, s.anio, d)}
                      estado={estadoCelda?.(fila.id, s.anio, "decidido")}
                    />
                  );
                  const sinDato = (n: number) => (
                    <td colSpan={n} className="px-3 py-2 text-center text-tinta-suave">
                      —
                    </td>
                  );
                  return (
                    <tr key={`${s.clave}-${x.clave}`} className="hover:bg-fondo/60">
                      <th scope="row" className={`${CLASE_TH_FILA} bg-superficie pl-6`}>
                        <div className="max-w-40 md:max-w-72">
                          <span className="font-medium">{x.nombre}</span>
                          <span className="ml-2 text-xs text-tinta-suave">
                            {s.codigo} · {s.anio}
                          </span>
                          {r.origen === "escalada" && <span className="ml-2 text-xs text-tinta-suave">escalada</span>}
                          <Avisos avisos={r.avisos.filter((a) => AVISOS_EN_TABLA.has(a))} />
                          {/* Un `div` (no un `span`): el recuadro de `Ayuda` es un `div`. */}
                          {chipCambioFila([r], fotoChip) && (
                            <div className="mt-1 flex">
                              <ChipCambio registros={[r]} foto={fotoChip} />
                            </div>
                          )}
                        </div>
                      </th>
                      {esY ? (
                        <>
                          {sinDato(3)}
                          <td className={`px-3 py-2 ${NUM}`}>{unidades(r.vendido)}</td>
                          {sinDato(1)}
                          <td className={`px-3 py-2 ${NUM}`}>{unidades(r.propuesto)}</td>
                          <td className="px-3 py-2">{celda}</td>
                          {sinDato(3 + colIa)}
                        </>
                      ) : (
                        <>
                          {sinDato(8)}
                          <td className={`px-3 py-2 ${NUM}`}>{unidades(r.propuesto)}</td>
                          {conIa && sinDato(colIa)}
                          <td className="px-3 py-2">{celda}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
          {(base.length > 0 || hayApertura) && (
            <tfoot className={`${CLASE_PIE_FIJO} bg-neutro-suave font-medium`}>
              {base.length > 0 && (
                <tr>
                  <th scope="row" className={`${CLASE_ESQUINA_PIE_GRUESA} ${TD_PIE} text-left font-medium`}>
                    Línea (mismas tiendas)
                  </th>
                  {historicos.map((h) => (
                    <td key={h} className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`}>
                      {unidades(lineas.historico_linea.find((x) => x.anio === h)?.unidades)}
                    </td>
                  ))}
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`}>{unidades(tY.vendido)}</td>
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA}`} />
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`}>{unidades(tY.propuesto)}</td>
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`}>
                    {unidades(tY.vigente)}
                    <span className="ml-1 font-sans text-xs font-normal text-tinta-suave">
                      vigente · {tY.decididas} de {tY.filas}
                    </span>
                  </td>
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`} title={pieCrecimiento ?? undefined}>
                    {pieCrecimiento ? (
                      <>
                        <span className="block">{formatearPct((vigenteConBase / (conNino && baseCorregida ? baseCorregida : (baseSiguiente ?? 1)) - 1) * 100)}</span>
                        <span className="block font-sans text-xs font-normal text-tinta-suave">
                          {conNino ? `${formatearPct((vigenteConBase / (baseSiguiente ?? 1) - 1) * 100)} real` : "real = corregido"}
                        </span>
                      </>
                    ) : (
                      ""
                    )}
                  </td>
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`}>{unidades(tS.propuesto)}</td>
                  {conIa && <CeldasTotalIa totales={totalIa} claseCelda={`bg-neutro-suave ${LINEA_SOBRE_PIE_GRUESA}`} />}
                  <td className={`${TD_PIE} ${LINEA_SOBRE_PIE_GRUESA} ${NUM}`}>
                    {unidades(tS.vigente)}
                    <span className="ml-1 font-sans text-xs font-normal text-tinta-suave">
                      vigente · {tS.decididas} de {tS.filas}
                    </span>
                  </td>
                </tr>
              )}
              {hayApertura && (
                <>
                  <FilaPieApertura
                    titulo="Tiendas nuevas"
                    valorY={unidades(sumaApertura(lineas, y))}
                    valorS={unidades(sumaApertura(lineas, y + 1))}
                    colIa={colIa}
                    primera={base.length === 0}
                  />
                  <FilaPieApertura titulo="Total línea" valorY={unidades(totalLinea(lineas, y))} valorS={unidades(totalLinea(lineas, y + 1))} colIa={colIa} primera={false} />
                </>
              )}
            </tfoot>
          )}
        </table>
      </div>
      {base.length > 0 && pieCrecimiento && (
        <p className="text-xs text-tinta-suave">
          Línea (mismas) {y + 1}: {pieCrecimiento}.
        </p>
      )}
      {conIa && textoPieIa(totalIa) && <p className="text-xs text-tinta-suave">{textoPieIa(totalIa)}</p>}
    </div>
  );
}

/**
 * Un renglón del pie de las tiendas nuevas («Tiendas nuevas», «Total línea»): el nombre en `th` fija y las dos cifras bajo «{y} decidido» y
 * «{y+1} decidido». El primer renglón que se pinta del pie lleva la línea gruesa arriba (`primera`): la esquina combinada en la `th` y la línea
 * en las demás celdas; los siguientes, la columna fija sin línea. Una sola clase `shadow-` por celda.
 */
function FilaPieApertura({ titulo, valorY, valorS, colIa, primera }: { titulo: string; valorY: string; valorS: string; colIa: number; primera: boolean }) {
  const linea = primera ? ` ${LINEA_SOBRE_PIE_GRUESA}` : "";
  return (
    <tr>
      <th scope="row" className={`${primera ? CLASE_ESQUINA_PIE_GRUESA : CLASE_COLUMNA_FIJA} ${TD_PIE} text-left font-medium`}>
        {titulo}
      </th>
      <td colSpan={6} className={`${TD_PIE}${linea}`} />
      <td className={`${TD_PIE}${linea} ${NUM}`}>{valorY}</td>
      <td colSpan={2 + colIa} className={`${TD_PIE}${linea}`} />
      <td className={`${TD_PIE}${linea} ${NUM}`}>{valorS}</td>
    </tr>
  );
}
