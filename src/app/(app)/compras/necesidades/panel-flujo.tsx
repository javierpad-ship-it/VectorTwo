"use client";

import { Fragment, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ContenedorDesplazable } from "@/components/ui/contenedor-desplazable";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { hrefCompraLlegada } from "@/components/compras/vista-llegadas";
import { enlaceFila } from "@/components/compras/vista-huecos";
import { tituloAbreMesa } from "@/components/inicio/vista-cobertura";
import { enlaceLaminaMesa } from "@/app/(app)/planificacion/proyeccion/celda-decision";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { Rol } from "@/lib/auth/roles";
import { ETIQUETA_ETAPA } from "@/lib/compras/etapas";
import { ETIQUETA_ESTADO_LLEGADA, type LlegadaApi, type LlegadasApi } from "@/lib/flujo/tipos-api";
import { instantePantalla } from "@/lib/formato";
import type { ResultadoNecesidad } from "@/lib/necesidades/calculo";
import type { TemporadaNecesidades } from "@/lib/necesidades/temporada";
import type { BaseVenta, CatalogoNecesidadesApi, FilaEntradaApi, Mes, TemporadasConfig } from "@/lib/necesidades/tipos-api";
import {
  ROTULO_FALTA_FIN,
  ROTULO_VENTA_BAJA,
  TEXTO_ANTES_VENTANA,
  TEXTO_DESPUES_VENTANA,
  TEXTO_FIN_TEMPORADA,
  TEXTO_FUERA_TEMPORADA,
  TEXTO_LLEGADAS_ERROR,
  TEXTO_PIE_PANEL,
  TEXTO_QUITAR_AJUSTES,
  TEXTO_SEGUN_LA_MARCA,
  TEXTO_SIN_CUBRIR,
  TEXTO_SIN_DECIDIR,
  celdaImiPanel,
  cifra,
  columnaFinDeTemporada,
  columnaFueraDeTemporada,
  columnasPanel,
  detalleDecision,
  detallePorMes,
  equivalenciasDeFila,
  leerAjuste,
  mesCorto,
  notaDeCalculo,
  textoEmbarquePaquete,
  textoOtrasLineas,
  textoTemporadaPanel,
  textoUnidades,
  textoVentaAnio,
  tramosDe,
  urlLlegadasGmlam,
  type ColumnaPanel,
} from "@/lib/necesidades/vista-panel";
import {
  CLASE_BANDA_NECESIDAD,
  decisionDe,
  ETIQUETA_DECISION,
  expandir,
  mesCeroDe,
  nombresDeFila,
  sinDecidirEn,
  TEMPORADAS_VISTA,
  textoCiclo,
  TONO_DECISION,
  type Calculada,
  type ParametrosTemporadaVista,
} from "@/lib/necesidades/vista";
import { GraficoFlujo } from "./grafico-flujo";
import { textoEquivalencias } from "./tabla-necesidades";

/** Los parámetros con que se calculó `resultado` (los índices son de `meses`, 0 = `k'+1`). */
export type ParametrosPanelFlujo = {
  objetivo: number;
  reposicion: number;
  iDesde: number;
  iHasta: number;
  iPrimer: number;
  /** «Incluir compras sin OC»: decide si se muestra la fila «sin OC» (las dos series vienen siempre). */
  incluyeSinOc: boolean;
  base: BaseVenta;
};

/**
 * 08l2 (§4.6): la temporada de la GMLam abierta. `calculada` trae la temporada efectiva y el rango con que se calculó `resultado`; la
 * corrección de sesión («Tratar como») la guarda quien abre el panel.
 */
export type TemporadaPanelFlujo = {
  calculada: Pick<Calculada, "fila" | "temporada" | "cambiada" | "rango">;
  valores: ParametrosTemporadaVista;
  temporadas?: TemporadasConfig;
  horizonteCorto?: boolean;
  /** La corrección de sesión de esta GMLam, o `null` («Según la marca»). */
  correccion: TemporadaNecesidades | null;
  onCorregir: (t: TemporadaNecesidades | null) => void;
};

/**
 * Props del panel del flujo de una GMLam (ficha 08l, §4.6). El panel no calcula ni guarda nada: recibe la fila, el resultado ya calculado
 * con `calcularNecesidad` (con los ajustes de la sesión) y avisa los cambios de ajuste por `onAjustar` / `onQuitarAjustes`, que escriben en
 * `sessionStorage` quien lo abre. Solo lee el detalle de llegadas de `GET /api/flujo/llegadas`, al desplegar «Llegadas registradas».
 */
export type PanelFlujoProps = {
  fila: FilaEntradaApi;
  catalogo: CatalogoNecesidadesApi;
  /** `NecesidadesApi.meses` (`k'+1 … H`). */
  meses: readonly Mes[];
  /** `NecesidadesApi.extra`: los 3 meses posteriores a `H` (solo venta). */
  extra: readonly Mes[];
  parametros: ParametrosPanelFlujo;
  resultado: ResultadoNecesidad;
  /** Ajuste manual por índice de `meses` (entero; ausente o 0 = sin ajuste). */
  ajuste?: readonly number[];
  /** Pone (o, con 0, quita) el ajuste de un mes calendario de esta GMLam. */
  onAjustar: (mes: Mes, unidades: number) => void;
  /** «Quitar ajustes» de esta GMLam (el panel ya pidió confirmación). */
  onQuitarAjustes: () => void;
  rol: Rol;
  /** `laminas[gml_id]` si quien mira ve la Mesa; sin lámina no hay «Abrir lámina en Mesa». */
  laminaId?: string | null;
  /** Consulta de los filtros compartidos (`aFlujo`) para que «Abrir en Flujo» lleve la lista filtrada. */
  filtrosFlujo?: string;
  onCerrar: () => void;
  /** Adónde va el foco al cerrar si el botón que lo abrió ya no está (ver `Modal`). */
  focoAlCerrar?: () => HTMLElement | null | undefined;
  /** 08l2: sin ella, el panel es el de la 08l (todas las líneas como de todo el año). */
  temporada?: TemporadaPanelFlujo;
};

const CLASE_TH_FILA = "sticky left-0 z-10 whitespace-nowrap border-r border-borde bg-superficie px-2 py-1.5 text-left text-xs font-medium text-tinta";
const CLASE_TD = "num whitespace-nowrap px-2 py-1.5 text-right text-xs";
const CLASE_TRAMO: Record<ColumnaPanel["tramo"], string> = { antes: "bg-neutro-suave text-tinta-suave", ventana: "text-tinta", despues: "bg-neutro-suave text-tinta-suave" };

export function PanelFlujo(props: PanelFlujoProps) {
  const { fila, catalogo, meses, extra, parametros: p, resultado: r, ajuste, onAjustar, onQuitarAjustes, rol, laminaId, filtrosFlujo, onCerrar, focoAlCerrar, temporada } = props;
  const n = meses.length;
  const ruta = nombresDeFila(fila, catalogo).ruta;
  const equivalencias = equivalenciasDeFila(fila, catalogo);
  const cols = useMemo(() => columnasPanel(meses, extra, p), [meses, extra, p]);
  const tramos = tramosDe(cols);
  const anio = Number((meses[p.iDesde] ?? meses[0] ?? "0000").slice(0, 4));
  const decision = decisionDe(fila, anio);
  // `fecha` es el `decidido_at` (un instante con zona): el día de Lima, como la celda de la tabla.
  const detalle = detalleDecision(decision, (iso) => instantePantalla(iso, false));
  const conOc = useMemo(() => expandir(fila.con_oc, n), [fila.con_oc, n]);
  const posibles = useMemo(() => expandir(fila.posibles, n), [fila.posibles, n]);
  const reposicionIc = useMemo(() => expandir(fila.reposicion_ic, n), [fila.reposicion_ic, n]);
  const hayIc = reposicionIc.some((x) => x !== 0);
  const conAjustes = (ajuste ?? []).some((x) => x !== 0);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  // 08l2: el rango con que se calculó (`null` = como de todo el año) y el mes calendario de la columna 0.
  const rango = temporada?.calculada.rango ?? null;
  const mes0 = mesCeroDe(meses);
  const pImi = temporada ? { ...p, temporada: { objetivo_fuera: temporada.valores.objetivo_fuera } } : p;

  // Detalle de llegadas: se lee al desplegar la fila (una vez por GMLam).
  const [verLlegadas, setVerLlegadas] = useState(false);
  const llegadas = useLectura<LlegadasApi>(verLlegadas ? urlLlegadasGmlam(fila) : null);
  const porMes = useMemo(() => (llegadas.datos ? detallePorMes(llegadas.datos.llegadas, fila, meses) : null), [llegadas.datos, fila, meses]);

  // Ajustes: lo que se está escribiendo (puede ser «-» a medias) y el error de cada mes; lo válido sube al instante.
  const [borradores, setBorradores] = useState<Record<Mes, string>>({});
  const [errores, setErrores] = useState<Record<Mes, string>>({});
  const cambiarAjuste = (mes: Mes, texto: string) => {
    setBorradores((b) => ({ ...b, [mes]: texto }));
    const leido = leerAjuste(texto);
    if ("error" in leido) setErrores((e) => ({ ...e, [mes]: leido.error }));
    else {
      setErrores((e) => Object.fromEntries(Object.entries(e).filter(([m]) => m !== mes)));
      onAjustar(mes, leido.valor);
    }
  };
  const soltarAjuste = (mes: Mes) => {
    if (errores[mes]) return;
    setBorradores((b) => Object.fromEntries(Object.entries(b).filter(([m]) => m !== mes)));
  };
  const quitarAjustes = async () => {
    const ok = await confirmar({ titulo: TEXTO_QUITAR_AJUSTES, mensaje: "¿Quitar los ajustes manuales de esta línea? Solo estaban en esta sesión.", confirmar: "Quitar" });
    if (!ok) return;
    setBorradores({});
    setErrores({});
    onQuitarAjustes();
  };

  const celdaVacia = (c: ColumnaPanel) => <td key={c.j} className={`${CLASE_TD} text-tinta-suave`} />;
  const filaNumeros = (titulo: string, valor: (j: number) => number, opciones: { fuerte?: boolean; claseTh?: string } = {}) => (
    <tr className={opciones.fuerte ? "bg-neutro-suave font-semibold" : undefined}>
      <th scope="row" className={`${CLASE_TH_FILA} ${opciones.claseTh ?? ""} ${opciones.fuerte ? "bg-neutro-suave! font-semibold" : ""}`}>
        {titulo}
      </th>
      {cols.map((c) => (c.extra ? celdaVacia(c) : <td key={c.j} className={CLASE_TD}>{cifra(valor(c.j))}</td>))}
    </tr>
  );

  const enlacesFlujo = equivalencias.length > 0
    ? [
        ...equivalencias.map((e) => ({ texto: `Abrir en Flujo · ${e.nombre}`, href: enlaceFila({ gml_id: fila.gml_id, equivalencia_id: e.id, agrupacion_marca_id: fila.agrupacion_marca_id }, filtrosFlujo) })),
        ...(fila.con_fila_gml ? [{ texto: "Abrir en Flujo · sin equivalencia", href: enlaceFila({ gml_id: fila.gml_id, equivalencia_id: null, agrupacion_marca_id: fila.agrupacion_marca_id }, filtrosFlujo) }] : []),
      ]
    : [{ texto: "Abrir en Flujo", href: enlaceFila({ gml_id: fila.gml_id, equivalencia_id: null, agrupacion_marca_id: fila.agrupacion_marca_id }, filtrosFlujo) }];
  const verMesa = Boolean(laminaId) && tituloAbreMesa(rol);

  const pie = (
    <>
      {enlacesFlujo.map((e) => (
        <EnlaceBoton key={e.href} href={e.href} variante="secundario" tamano="sm" prefetch={false}>
          {e.texto}
        </EnlaceBoton>
      ))}
      {verMesa && laminaId && (
        <EnlaceBoton href={enlaceLaminaMesa(laminaId, anio)} variante="secundario" tamano="sm" prefetch={false}>
          Abrir lámina en Mesa
        </EnlaceBoton>
      )}
      <Button variante="primario" tamano="sm" onClick={onCerrar}>
        Cerrar
      </Button>
    </>
  );

  const ultimaReal = cols.filter((c) => !c.extra);
  const mesesGrafico = meses.slice(0, ultimaReal.length);
  const tc = temporada?.calculada.temporada;
  const nota = notaDeCalculo(
    r,
    meses,
    p,
    rango && temporada && tc && tc !== "todo" ? { temporada: tc, objetivo_fuera: temporada.valores.objetivo_fuera, ultimaColumna: ultimaReal[ultimaReal.length - 1]?.j } : undefined,
  );
  const fuera = (c: ColumnaPanel) => !c.extra && columnaFueraDeTemporada(rango, mes0, c.j);

  return (
    <Modal titulo={ruta} descripcion={equivalencias.length > 0 ? `Suma ${textoEquivalencias(equivalencias.map((e) => e.nombre))}` : undefined} onCerrar={onCerrar} lateral pie={pie} focoAlCerrar={focoAlCerrar}>
      <div className="space-y-4" data-panel-flujo>
        <section aria-label="Decisión y venta del año" className="space-y-1 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-tinta-suave">Decisión {anio}:</span>
            <Badge tono={TONO_DECISION[decision.estado]}>{ETIQUETA_DECISION[decision.estado]}</Badge>
            {detalle && <span className="text-xs text-tinta-suave">{detalle}</span>}
          </p>
          <p className="text-tinta">{textoVentaAnio(decision, anio, p.base)}</p>
          {temporada && <TemporadaDelPanel t={temporada} />}
          {conAjustes && (
            <p className="flex flex-wrap items-center gap-2">
              <Badge tono="aviso">con ajustes</Badge>
              <span className="text-xs text-tinta-suave">Los ajustes solo viven en esta sesión del navegador.</span>
              <Button variante="secundario" tamano="xs" onClick={() => void quitarAjustes()}>
                {TEXTO_QUITAR_AJUSTES}
              </Button>
            </p>
          )}
        </section>

        <ContenedorDesplazable etiqueta={`Flujo mes a mes de ${ruta}`}>
          <table className="min-w-full border-collapse text-xs">
            <caption className="sr-only">Flujo mes a mes de {ruta}: stock, llegadas, venta, llegada sugerida, ajuste manual e IMI a 3 meses</caption>
            <thead>
              <tr className="border-b border-borde">
                <th scope="col" rowSpan={2} className={`${CLASE_TH_FILA} align-bottom`}>
                  Concepto
                </th>
                {tramos.map((t) => (
                  <th key={t.desde} scope="colgroup" colSpan={t.span} className={`px-2 py-1 text-center text-[11px] font-medium ${CLASE_TRAMO[t.tramo]}`}>
                    {t.tramo === "antes" ? TEXTO_ANTES_VENTANA : t.tramo === "despues" ? TEXTO_DESPUES_VENTANA : "ventana"}
                  </th>
                ))}
              </tr>
              <tr className="border-b border-borde">
                {cols.map((c) => (
                  <th key={c.j} scope="col" className={`px-2 py-1 text-right text-xs font-medium ${CLASE_TRAMO[c.tramo]}`}>
                    {mesCorto(c.mes)}
                    {c.j === Math.max(p.iPrimer, p.iDesde) && <span className="block text-[10px] font-normal text-tinta-suave">primer mes</span>}
                    {fuera(c) && <span className="block bg-neutro-suave text-[10px] font-normal text-tinta-suave">{TEXTO_FUERA_TEMPORADA}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {filaNumeros("Stock inicial", (j) => r.stock_ini[j] ?? 0)}
              <tr>
                <th scope="row" className={CLASE_TH_FILA}>
                  <button type="button" aria-expanded={verLlegadas} onClick={() => setVerLlegadas((v) => !v)} className="inline-flex min-h-6 items-center gap-1 text-left font-medium text-marca-oscura underline-offset-2 hover:underline tactil:min-h-11">
                    <span aria-hidden="true">{verLlegadas ? "▾" : "▸"}</span>
                    Llegadas registradas
                  </button>
                </th>
                {cols.map((c) => (c.extra ? celdaVacia(c) : <td key={c.j} className={CLASE_TD}>{cifra(conOc[c.j] + (p.incluyeSinOc ? posibles[c.j] : 0))}</td>))}
              </tr>
              {verLlegadas && filaNumeros("· con OC", (j) => conOc[j], { claseTh: "pl-5 font-normal text-tinta-suave" })}
              {verLlegadas && p.incluyeSinOc && filaNumeros("· sin OC", (j) => posibles[j], { claseTh: "pl-5 font-normal text-tinta-suave" })}
              {hayIc && filaNumeros("Reposición intercompany", (j) => reposicionIc[j])}
              {filaNumeros("Llegada sugerida", (j) => r.sugerida[j] ?? 0, { fuerte: true })}
              <tr>
                <th scope="row" className={CLASE_TH_FILA}>
                  Ajuste manual
                </th>
                {cols.map((c) => {
                  if (c.extra) return celdaVacia(c);
                  const valor = borradores[c.mes] ?? (ajuste?.[c.j] ? String(ajuste[c.j]) : "");
                  const error = errores[c.mes];
                  const idError = `ajuste-error-${c.j}`;
                  return (
                    <td key={c.j} className="bg-aviso-suave/60 px-1 py-1 align-top">
                      <Input
                        type="text"
                        inputMode="numeric"
                        value={valor}
                        onChange={(e) => cambiarAjuste(c.mes, e.target.value)}
                        onBlur={() => soltarAjuste(c.mes)}
                        aria-label={`Ajuste manual, ${mesCorto(c.mes)}`}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? idError : undefined}
                        placeholder="0"
                        className="num h-8 w-20 bg-aviso-suave! px-1.5 text-right text-xs"
                      />
                      {error && (
                        <span id={idError} className="mt-0.5 block max-w-20 whitespace-normal text-[10px] leading-tight text-alerta">
                          {error}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th scope="row" className={CLASE_TH_FILA}>
                  Venta proyectada
                </th>
                {cols.map((c) => {
                  const venta = c.extra ? (fila.venta_extra[c.j - n] ?? 0) : (fila.venta[c.j] ?? 0);
                  const sinDecidir = fila.sin_decidir?.includes(c.j) ?? false;
                  return (
                    <td key={c.j} className={`${CLASE_TD} ${c.extra ? "text-tinta-suave" : ""}`}>
                      {sinDecidir ? <span className="text-tinta-suave">{TEXTO_SIN_DECIDIR}</span> : cifra(venta)}
                    </td>
                  );
                })}
              </tr>
              {rango ? (
                <tr>
                  <th scope="row" className={CLASE_TH_FILA}>
                    Stock final
                  </th>
                  {cols.map((c) =>
                    c.extra ? (
                      celdaVacia(c)
                    ) : (
                      <td key={c.j} className={CLASE_TD}>
                        {cifra(r.stock_fin[c.j] ?? 0)}
                        {columnaFinDeTemporada(rango, mes0, c.j) && <span className="block text-[10px] font-normal text-tinta-suave">{TEXTO_FIN_TEMPORADA}</span>}
                      </td>
                    )
                  )}
                </tr>
              ) : (
                filaNumeros("Stock final", (j) => r.stock_fin[j] ?? 0)
              )}
              {rango && (
                <tr>
                  <th scope="row" className={CLASE_TH_FILA}>
                    {ROTULO_FALTA_FIN}
                  </th>
                  {cols.map((c) => (c.extra || fuera(c) ? celdaVacia(c) : <td key={c.j} className={CLASE_TD}>{cifra(r.tope?.[c.j] ?? 0)}</td>))}
                </tr>
              )}
              {rango && (
                <tr>
                  <th scope="row" className={CLASE_TH_FILA}>
                    {ROTULO_VENTA_BAJA}
                  </th>
                  {cols.map((c) => (fuera(c) ? <td key={c.j} className={CLASE_TD}>{cifra(Math.round(r.venta3_baja?.[c.j] ?? 0))}</td> : celdaVacia(c)))}
                </tr>
              )}
              <tr>
                <th scope="row" className={CLASE_TH_FILA}>
                  IMI a 3 meses
                </th>
                {cols.map((c) => {
                  if (c.extra) return celdaVacia(c);
                  const celda = celdaImiPanel(r, c.j, pImi, sinDecidirEn(fila, r, c.j), rango ? meses : undefined);
                  const quiebre = r.quiebre.includes(c.j);
                  const sinCubrir = r.sin_cubrir.includes(c.j);
                  return (
                    <td key={c.j} className="px-1 py-1 text-right align-top text-xs">
                      <span className={`num relative block whitespace-nowrap rounded px-1.5 py-0.5 ${celda.banda ? CLASE_BANDA_NECESIDAD[celda.banda] : "text-tinta-suave"}`}>
                        <span aria-hidden="true">{celda.texto}</span>
                        {celda.glifo && (
                          <span aria-hidden="true" className="ml-px select-none text-[0.6em] tracking-[-0.1em]">
                            {celda.glifo}
                          </span>
                        )}
                        <span className="sr-only select-none">{celda.lectura}</span>
                      </span>
                      {celda.nota && (
                        <span aria-hidden="true" className="mt-0.5 block whitespace-nowrap text-[10px] text-tinta-suave">
                          {celda.nota}
                        </span>
                      )}
                      {quiebre && (
                        <span className="mt-0.5 block">
                          <Badge tono="alerta">Quiebre</Badge>
                        </span>
                      )}
                      {sinCubrir && <span className="mt-0.5 block whitespace-normal text-[10px] leading-tight text-tinta-suave">{TEXTO_SIN_CUBRIR}</span>}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </ContenedorDesplazable>

        {verLlegadas && (
          <DetalleLlegadas
            cargando={llegadas.cargando}
            error={llegadas.error}
            onReintentar={() => void llegadas.recargar()}
            porMes={porMes}
            meses={meses}
            filasOcultas={llegadas.datos?.filas_ocultas ?? 0}
            incluyeSinOc={p.incluyeSinOc}
          />
        )}

        <GraficoFlujo resultado={r} meses={mesesGrafico} objetivo={p.objetivo} reposicion={p.reposicion} objetivoFuera={rango ? temporada?.valores.objetivo_fuera : undefined} />

        <section aria-label="Nota de cálculo" className="space-y-1">
          <h3 className="text-sm font-semibold text-tinta">Nota de cálculo</h3>
          {nota.length === 0 ? (
            <p className="text-sm text-tinta-suave">Con estos parámetros esta línea no pide llegadas ni queda en quiebre dentro de la ventana.</p>
          ) : (
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-tinta">
              {nota.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-1 border-t border-borde pt-3 text-xs text-tinta-suave">
          <p>{TEXTO_PIE_PANEL}</p>
          <p className="num">{textoCiclo(p.objetivo, p.reposicion)}</p>
        </div>
      </div>
      {dialogoConfirmar}
    </Modal>
  );
}

/** 08l2 (§4.6): la temporada de la línea (por qué, cuándo se agota) y la corrección de sesión «Tratar como». */
function TemporadaDelPanel({ t }: { t: TemporadaPanelFlujo }) {
  const lineas = textoTemporadaPanel(t.calculada, t.valores, t.temporadas, t.horizonteCorto ?? false);
  const id = `tratar-como-${t.calculada.fila.clave}`;
  return (
    <div className="space-y-1.5 rounded-md border border-borde px-3 py-2">
      {lineas.map((l) => (
        <p key={l} className={l === lineas[0] ? "text-tinta" : "text-xs text-tinta-suave"}>
          {l}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-xs font-medium text-tinta">
          Tratar como
        </label>
        <Select id={id} value={t.correccion ?? ""} onChange={(e) => t.onCorregir(e.target.value === "" ? null : (e.target.value as TemporadaNecesidades))} className="h-8 w-40 text-xs">
          <option value="">{TEXTO_SEGUN_LA_MARCA}</option>
          {TEMPORADAS_VISTA.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
        {t.correccion !== null && <span className="text-xs text-tinta-suave">Solo en esta sesión del navegador.</span>}
      </div>
    </div>
  );
}

/** Compra por compra, por mes: número con enlace, marca, embarque / paquete, estado y etapa, y unidades; lo que no se ve, como un total. */
function DetalleLlegadas({
  cargando,
  error,
  onReintentar,
  porMes,
  meses,
  filasOcultas,
  incluyeSinOc,
}: {
  cargando: boolean;
  error: string | null;
  onReintentar: () => void;
  porMes: ReturnType<typeof detallePorMes> | null;
  meses: readonly Mes[];
  filasOcultas: number;
  incluyeSinOc: boolean;
}) {
  if (error)
    return (
      <Alert onReintentar={onReintentar} reintentando={cargando}>
        {TEXTO_LLEGADAS_ERROR} {error}
      </Alert>
    );
  if (!porMes) return <p className="text-sm text-tinta-suave" aria-live="polite">{cargando ? "Leyendo las compras…" : null}</p>;
  const filas = porMes.flatMap((d, j) => {
    const lista: ({ tipo: "compra"; l: LlegadaApi; sinOc: boolean } | { tipo: "otras"; u: number; sinOc: boolean })[] = [
      ...d.conOc.map((l) => ({ tipo: "compra" as const, l, sinOc: false })),
      ...(d.otrasConOc > 0 ? [{ tipo: "otras" as const, u: d.otrasConOc, sinOc: false }] : []),
      ...(incluyeSinOc ? d.sinOc.map((l) => ({ tipo: "compra" as const, l, sinOc: true })) : []),
      ...(incluyeSinOc && d.otrasSinOc > 0 ? [{ tipo: "otras" as const, u: d.otrasSinOc, sinOc: true }] : []),
    ];
    return lista.length > 0 ? [{ j, mes: meses[j], lista }] : [];
  });
  if (filas.length === 0) return <p className="text-sm text-tinta-suave">No hay compras registradas que lleguen en estos meses.</p>;
  return (
    <section aria-label="Compras que llegan" className="space-y-2">
      <h3 className="text-sm font-semibold text-tinta">Compras que llegan</h3>
      <ContenedorDesplazable etiqueta="Compras que llegan, por mes">
        <table className="min-w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-borde text-left text-tinta-suave">
              <th scope="col" className="px-2 py-1.5 font-medium">Mes</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Compra</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Marca</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Embarque / paquete</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Estado y etapa</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Tipo</th>
              <th scope="col" className="px-2 py-1.5 text-right font-medium">Unidades pendientes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {filas.map((g) => (
              <Fragment key={g.j}>
                {g.lista.map((x, i) => (
                  <tr key={x.tipo === "compra" ? x.l.id : `otras-${g.j}-${x.sinOc ? "s" : "c"}`}>
                    <td className="whitespace-nowrap px-2 py-1.5 text-tinta-suave">{i === 0 ? mesCorto(g.mes) : ""}</td>
                    {x.tipo === "compra" ? (
                      <>
                        <td className="whitespace-nowrap px-2 py-1.5">
                          <EnlaceFila href={hrefCompraLlegada(x.l.compra_id)} className="font-medium text-marca-oscura underline-offset-2 hover:underline">
                            {x.l.numero}
                          </EnlaceFila>
                          {x.l.numero_oc && <span className="block text-[11px] text-tinta-suave">OC {x.l.numero_oc}</span>}
                        </td>
                        <td className="px-2 py-1.5">{x.l.marca ?? x.l.agrupacion_marca}</td>
                        <td className="px-2 py-1.5">{textoEmbarquePaquete(x.l)}</td>
                        <td className="px-2 py-1.5">
                          {ETIQUETA_ESTADO_LLEGADA[x.l.estado]}
                          {x.l.etapa && <span className="block text-[11px] text-tinta-suave">{ETIQUETA_ETAPA[x.l.etapa]}</span>}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5">{x.sinOc ? "sin OC" : "con OC"}</td>
                        <td className="num px-2 py-1.5 text-right">{cifra(x.l.unidades)}</td>
                      </>
                    ) : (
                      <>
                        <td colSpan={4} className="px-2 py-1.5 text-tinta-suave">
                          {textoOtrasLineas(x.u, filasOcultas)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-tinta-suave">{x.sinOc ? "sin OC" : "con OC"}</td>
                        <td className="num px-2 py-1.5 text-right text-tinta-suave">{cifra(x.u)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </ContenedorDesplazable>
      <p className="text-xs text-tinta-suave">Las unidades son lo que el Flujo todavía espera de cada compra en ese mes ({textoUnidades(porMes.reduce((s, d) => s + d.conOc.reduce((a, l) => a + l.unidades, 0) + (incluyeSinOc ? d.sinOc.reduce((a, l) => a + l.unidades, 0) : 0), 0))} en total con detalle).</p>
    </section>
  );
}
