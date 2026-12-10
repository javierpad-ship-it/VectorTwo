"use client";

import { Ayuda, CLASE_ENCABEZADO_AYUDA } from "@/components/ui/ayuda";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  CLASE_COLUMNA_FIJA,
  CLASE_CONTENEDOR_FIJO,
  CLASE_ENCABEZADO_FIJO,
  CLASE_ESQUINA_ENCABEZADO,
  CLASE_ESQUINA_SUPERIOR,
  LINEA_BAJO_ENCABEZADO,
  LINEA_IZQUIERDA,
  LINEA_IZQUIERDA_Y_BAJO,
  propsContenedorFijo,
} from "@/components/ui/tabla-fija";
import { useContenedorFijo } from "@/components/ui/use-contenedor-fijo";
import { hojasMatriz } from "@/lib/proyeccion/excel";
import type { IndiceLineaApi, MetaSiguienteApi, NodoMatrizApi, ProyeccionApi, RespuestaMatrizApi } from "@/lib/proyeccion/tipos-api";
import { textoUPct } from "./columnas-ia";
import { AlertaError, BadgeEstadoLinea, BotonEnlace, Cargando, NUM } from "./comunes";
import { ComposicionBloques } from "./composicion-bloques";
import { descargarLibro } from "./descarga-libro";
import { FiltrosVista, type OpcionCatalogo } from "./filtros-vista";
import { rutaProyeccion, useLectura } from "./use-proyeccion";
import {
  claveNodo,
  esPlegable,
  filtroAQuery,
  formatearPct,
  hayCierres,
  mesAaaaMm,
  nodoVisible,
  nombreArchivoProyeccion,
  resumenBloquesAnio,
  textoParaRevision,
  textoPieMatriz,
  unidades,
  claveGenero,
  claveMundo,
  type FiltroVista,
  textoBasesNodo,
  textoColumnasVariacion,
} from "./vista";

/** Encabezado de una cifra: fondo opaco porque el `<thead>` queda fijo (UX 5, §3.2.1). */
const TH = "bg-neutro-suave px-2 py-2 text-right font-medium";

/** Nombre accesible de la tabla de la Matriz; la región que la desplaza se llama «… (desplazable)». */
export const ETIQUETA_TABLA_MATRIZ = "Matriz de la proyección";

/**
 * Fondo opaco de cada nivel de la Matriz, para la fila y para su celda fija (por la celda fija pasa el resto de la fila al desplazar, así que
 * nunca es translúcido). Cubre los cinco niveles de `NodoMatrizApi.nivel`. Pura.
 */
export function fondoNivel(nivel: NodoMatrizApi["nivel"]): string {
  switch (nivel) {
    case "compania":
      return "bg-neutro-suave";
    case "genero":
      return "bg-fondo";
    case "mundo":
    case "linea":
    case "agrupacion_marca":
      return "bg-superficie";
  }
}

/** Peso de la letra de cada nivel (el `th` no hereda el de la fila: lo fija aparte). */
function pesoNivel(nivel: NodoMatrizApi["nivel"]): string {
  return nivel === "compania" || nivel === "genero" ? "font-semibold" : nivel === "mundo" ? "font-medium" : "font-normal";
}

/** 07e §4.4: el desvío se pinta en alerta cuando pasa de ±1 % de la meta. */
export const UMBRAL_DESVIO_META_PCT = 1;

/** Título de la columna «Desvío frente a la meta» (§4.4). */
export const TITULO_DESVIO_META = "Cuánto se apartan las cifras vigentes de 2027 (decididas o propuestas) de la meta aprobada. Es la garantía de la meta: cerrar no lo exige.";

/** De dónde sale el % de la meta de un GM. */
export const ETIQUETA_FUENTE_META: Record<MetaSiguienteApi["fuente"], string> = { gm: "GM aprobado", resto: "Resto aprobado", resto_provisional: "Resto provisional" };

/** `+1,039 u (+4.0 %)`: lo vigente menos la meta. Pura. */
export function textoDesvioMeta(m: Pick<MetaSiguienteApi, "desvio_u" | "desvio_pct">): string {
  return textoUPct(m.desvio_u, m.desvio_pct);
}

/** ¿El desvío pasa de ±1 % de la meta? */
export function desvioAlto(m: Pick<MetaSiguienteApi, "desvio_pct">): boolean {
  return m.desvio_pct !== null && Math.abs(m.desvio_pct) > UMBRAL_DESVIO_META_PCT;
}

/**
 * Las dos celdas de meta de un nodo. Solo el nodo del GM (mundo dentro de género) trae `meta_siguiente`: `null` = ese GM no tiene meta («—»);
 * ausente = otro nivel (celda vacía).
 */
function CeldasMeta({ meta, clase = "" }: { meta: MetaSiguienteApi | null | undefined; clase?: string }) {
  if (meta === undefined) {
    return (
      <>
        <td className={`px-2 py-2 ${clase}`} />
        <td className={`px-2 py-2 ${clase}`} />
      </>
    );
  }
  if (meta === null) {
    return (
      <>
        <td className={`px-2 py-2 ${NUM} text-tinta-suave ${clase}`} title="Este género · mundo no tiene meta aprobada">
          —
        </td>
        <td className={`px-2 py-2 ${NUM} text-tinta-suave ${clase}`}>—</td>
      </>
    );
  }
  return (
    <>
      <td className={`px-2 py-2 ${NUM} ${clase}`} title={`Meta aprobada: Σ de lo que el método propondría con el % del ${ETIQUETA_FUENTE_META[meta.fuente]}`}>
        {unidades(meta.meta_gm)}
        {meta.fuente !== "gm" && (
          <span className={`block font-sans text-[11px] font-normal ${meta.fuente === "resto_provisional" ? "text-alerta" : "text-tinta-suave"}`}>{ETIQUETA_FUENTE_META[meta.fuente]}</span>
        )}
      </td>
      <td className={`px-2 py-2 ${NUM} ${desvioAlto(meta) ? "font-semibold text-alerta" : ""} ${clase}`} title={TITULO_DESVIO_META}>
        {textoDesvioMeta(meta)}
      </td>
    </>
  );
}

/** Mapa `id → nombre` de lo que se puede filtrar, para que la hoja FILTROS diga «HOMBRE» y no un identificador. */
export function nombresDeFiltro(indice: readonly IndiceLineaApi[], marcas: readonly OpcionCatalogo[], estacionalidad: readonly OpcionCatalogo[]): Record<string, string | null> {
  const m: Record<string, string | null> = {};
  for (const i of indice) {
    m[i.genero_id] = i.genero;
    m[i.mundo_id] = i.mundo;
    m[i.linea_id] = i.linea;
  }
  for (const a of marcas) m[a.id] = a.nombre;
  for (const a of estacionalidad) m[a.id] = a.nombre;
  return m;
}

/**
 * Parte 2: la matriz (ficha 07, paso 5). Una fila por género · mundo · línea (desplegable por género y mundo; fila
 * Compañía arriba), siempre en unidades y sin solapes: venta a la fecha, mismas tiendas, nuevas del año anterior,
 * aperturas y total de cada año, con la variación y el estado de la línea. Con los mismos filtros que la vista Mensual y
 * exportación a Excel (SheetJS en el navegador) que respeta los filtros activos. En la matriz no se decide nada. Desde 0.14.0 (06e) el crecimiento de
 * las mismas tiendas va en dos columnas: sobre el año en curso corregido del Niño (el % que se aprueba) y sobre el real (lo vendido).
 */
export function MatrizTab({
  proyeccion,
  filtro,
  indice,
  agrupacionesEstacionalidad,
  agrupacionesMarca,
  onFiltro,
  onLimpiar,
  onIrALinea,
  onIrATiendas,
}: {
  proyeccion: ProyeccionApi;
  filtro: FiltroVista;
  indice: readonly IndiceLineaApi[];
  agrupacionesEstacionalidad: readonly OpcionCatalogo[];
  agrupacionesMarca: readonly OpcionCatalogo[];
  onFiltro: (cambios: Partial<FiltroVista>) => void;
  onLimpiar: () => void;
  onIrALinea: (ids: NodoMatrizApi["ids"]) => void;
  onIrATiendas: () => void;
}) {
  const y = proyeccion.anio_en_curso;
  const [porMarca, setPorMarca] = useState(false);
  const [plegados, setPlegados] = useState<ReadonlySet<string>>(new Set());
  const [descargando, setDescargando] = useState(false);
  const [errorExcel, setErrorExcel] = useState<string | null>(null);

  const query = filtroAQuery(filtro);
  query.set("por", porMarca ? "agrupacion_marca" : "arbol");
  const lectura = useLectura<RespuestaMatrizApi>(`${rutaProyeccion(proyeccion.id)}/matriz?${query.toString()}`, true);
  const datos = lectura.datos;

  const conCierresY = datos ? hayCierres(datos.nodos, "en_curso") : false;

  function alternar(clave: string) {
    setPlegados((prev) => {
      const sig = new Set(prev);
      if (sig.has(clave)) sig.delete(clave);
      else sig.add(clave);
      return sig;
    });
  }

  async function exportar() {
    if (!datos) return;
    setDescargando(true);
    setErrorExcel(null);
    try {
      const nombres = nombresDeFiltro(indice, agrupacionesMarca, agrupacionesEstacionalidad);
      const f = datos.filtro;
      const hojas = hojasMatriz({
        nodos: datos.nodos,
        bloques: datos.bloques,
        anio: y,
        filtro: { ...f, agrupacion_estacionalidad_id: f.agrupacion_estacionalidad_id ? (nombres[f.agrupacion_estacionalidad_id] ?? f.agrupacion_estacionalidad_id) : null },
        datosHasta: mesAaaaMm(proyeccion.hasta_periodo),
        nombresFiltro: nombres,
      });
      await descargarLibro({ MATRIZ: hojas.MATRIZ, BLOQUES: hojas.BLOQUES, FILTROS: hojas.FILTROS }, nombreArchivoProyeccion(y, "matriz"));
    } catch (e) {
      setErrorExcel(e instanceof Error ? e.message : "No se pudo generar el Excel.");
    } finally {
      setDescargando(false);
    }
  }

  const desvio = datos?.resumen.desvio_prueba_anterior_pct ?? null;

  return (
    <div className="space-y-4">
      <FiltrosVista filtro={filtro} indice={indice} agrupacionesEstacionalidad={agrupacionesEstacionalidad} agrupacionesMarca={agrupacionesMarca} onCambiar={onFiltro} onLimpiar={onLimpiar} />

      {lectura.error && <AlertaError error={lectura.error} onCerrar={() => lectura.setError(null)} onRecargar={() => void lectura.recargar()} />}
      {errorExcel && (
        <Alert onCerrar={() => setErrorExcel(null)}>No se pudo generar el Excel: {errorExcel}</Alert>
      )}
      {lectura.cargando && !datos && <Cargando texto="Armando la matriz…" />}

      {datos && (
        <>
          <ComposicionBloques bloques={proyeccion.bloques} anios={[y, y + 1]} />

          <Card
            titulo={`Matriz · ${proyeccion.nombre}`}
            descripcion={`Datos hasta ${mesAaaaMm(proyeccion.hasta_periodo)}${desvio !== null ? ` · en ${y - 1} el método se desvió ${formatearPct(desvio)} (dentro de muestra)` : ""}. Unidades; nada se decide aquí.`}
            acciones={
              <div className="flex flex-wrap items-center gap-3">
                <Switch checked={porMarca} onChange={setPorMarca} label="Por agrupación de marca" />
                <Button variante="secundario" tamano="sm" onClick={() => void exportar()} disabled={descargando || lectura.cargando || datos.nodos.length === 0}>
                  {descargando ? "Generando…" : "Exportar a Excel"}
                </Button>
              </div>
            }
          >
            {lectura.cargando && <p className="mb-2 text-xs italic text-tinta-suave">Actualizando…</p>}
            <TablaMatriz
              datos={datos}
              proyeccion={proyeccion}
              porMarca={porMarca}
              plegados={plegados}
              onAlternar={alternar}
              onIrALinea={onIrALinea}
              onIrATiendas={onIrATiendas}
            />
            <PieMatriz resumen={datos.resumen} anioEnCurso={y} solo={filtro.solo} onVerRevision={() => onFiltro({ solo: "para_revision" })} />
            <p className="mt-1 text-xs text-tinta-suave">
              Total {y} = mismas tiendas + nuevas del año anterior + aperturas{conCierresY ? " + cierres" : ""}; la venta a la fecha es la parte real de ese total y no se suma. Las celdas de tiendas nuevas llevan a la pestaña Tiendas nuevas y cierres.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

/**
 * La tabla de la matriz (presentación pura): jerarquía compañía → género → mundo → línea con los desplegables de género y
 * mundo, columnas sin solapes y las columnas de cierres solo si alguna línea las tiene. Recibe los datos ya leídos.
 */
export function TablaMatriz({
  datos,
  proyeccion,
  porMarca,
  plegados,
  onAlternar,
  onIrALinea,
  onIrATiendas,
}: {
  datos: Pick<RespuestaMatrizApi, "nodos">;
  proyeccion: Pick<ProyeccionApi, "anio_en_curso" | "bloques">;
  porMarca: boolean;
  plegados: ReadonlySet<string>;
  onAlternar: (clave: string) => void;
  onIrALinea: (ids: NodoMatrizApi["ids"]) => void;
  onIrATiendas: () => void;
}) {
  const y = proyeccion.anio_en_curso;
  const titulos = textoColumnasVariacion(y);
  const visibles = datos.nodos.filter((n) => nodoVisible(n, plegados));
  const conCierresY = hayCierres(datos.nodos, "en_curso");
  const conCierresS = hayCierres(datos.nodos, "siguiente");
  // 07e: las columnas de la meta solo salen si algún GM la trae (en la vista por agrupación de marca no hay GM).
  const conMeta = datos.nodos.some((n) => n.meta_siguiente !== undefined && n.meta_siguiente !== null);
  const colMeta = conMeta ? 2 : 0;
  const bY = resumenBloquesAnio(proyeccion.bloques[y]);
  const bS = resumenBloquesAnio(proyeccion.bloques[y + 1]);
  const codigosY = (ts: { codigo: string }[]) => (ts.length === 0 ? "" : `(${ts.map((t) => t.codigo).join(", ")})`);
  // UX 5 (§3.2.1): la fila Compañía (el total, que existe siempre) va en el `<thead>` como su tercer renglón y queda fija con él; el cuerpo es el
  // resto, y el vacío se decide sobre el cuerpo. Con `nodos: []` no hay tercer renglón.
  const compania = datos.nodos.find((n) => n.nivel === "compania");
  const cuerpo = visibles.filter((n) => n.nivel !== "compania");
  // La línea bajo el encabezado la pone su último renglón: la fila Compañía o, si no la hay, el segundo renglón (una sola `shadow-` por celda).
  const bajo = compania === undefined;
  const thAnio = `${TH} ${bajo ? LINEA_IZQUIERDA_Y_BAJO : LINEA_IZQUIERDA}`;
  const thCifra = bajo ? `${TH} ${LINEA_BAJO_ENCABEZADO}` : TH;
  // UX 5 *(QA)*: el contenedor mide el encabezado (y el pie) y ajusta su `scroll-padding`; la clase es el valor de antes de hidratar.
  const { ref: refFijo, onFocus: alEnfocarFijo } = useContenedorFijo<HTMLDivElement>();
  const thRenglones = bajo ? `bg-neutro-suave px-3 py-2 text-left font-medium ${LINEA_BAJO_ENCABEZADO}` : "bg-neutro-suave px-3 py-2 text-left font-medium";
  return (
    <>
            <div ref={refFijo} onFocus={alEnfocarFijo} className={`${CLASE_CONTENEDOR_FIJO} md:scroll-pt-44 scroll-pl-80`} {...propsContenedorFijo(ETIQUETA_TABLA_MATRIZ)}>
              <table className="w-full text-sm" aria-label={ETIQUETA_TABLA_MATRIZ}>
                <thead className={`${CLASE_ENCABEZADO_FIJO} bg-neutro-suave text-xs uppercase tracking-wide text-tinta-suave`}>
                  <tr>
                    <th rowSpan={2} className={`${bajo ? CLASE_ESQUINA_ENCABEZADO : CLASE_ESQUINA_SUPERIOR} bg-neutro-suave px-3 py-2 text-left font-medium`}>
                      {porMarca ? "Género · agrupación de marca" : "Género · mundo · línea"}
                    </th>
                    <th colSpan={5 + (conCierresY ? 1 : 0)} className={`${LINEA_IZQUIERDA} bg-neutro-suave px-2 py-1 text-center font-medium`}>
                      {y}
                    </th>
                    <th colSpan={7 + (conCierresS ? 1 : 0) + colMeta} className={`${LINEA_IZQUIERDA} bg-neutro-suave px-2 py-1 text-center font-medium`}>
                      {y + 1}
                    </th>
                    <th rowSpan={2} className={thRenglones}>
                      Estado
                    </th>
                  </tr>
                  <tr>
                    <th className={thAnio}>
                      <Ayuda titulo="Venta a la fecha" alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador="Venta a la fecha">
                        Unidades reales de enero al último mes cerrado, todas las tiendas (sin el CD)
                      </Ayuda>
                    </th>
                    <th className={thCifra}>Mismas tiendas</th>
                    <th className={thCifra}>
                      Nuevas año ant. <span className="block font-mono normal-case">{codigosY(bY.anterior)}</span>
                    </th>
                    <th className={thCifra}>
                      Aperturas <span className="block font-mono normal-case">{codigosY(bY.aperturas)}</span>
                    </th>
                    {conCierresY && <th className={thCifra}>Cierres</th>}
                    <th className={thCifra}>Total {y}</th>
                    <th className={thAnio}>Mismas tiendas</th>
                    <th className={thCifra}>
                      Nuevas año ant. <span className="block font-mono normal-case">{codigosY(bS.anterior)}</span>
                    </th>
                    <th className={thCifra}>
                      Aperturas <span className="block font-mono normal-case">{codigosY(bS.aperturas)}</span>
                    </th>
                    {conCierresS && <th className={thCifra}>Cierres</th>}
                    <th className={thCifra}>Total {y + 1}</th>
                    <th className={thCifra}>
                      <Ayuda titulo="Var." alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador="Var.">
                        {titulos.var}
                      </Ayuda>
                    </th>
                    <th className={thCifra}>
                      <Ayuda titulo={`Crec. sobre ${y} corregido`} alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador={`Crec. sobre ${y} corregido`}>
                        {titulos.crec}
                      </Ayuda>
                    </th>
                    <th className={thCifra}>
                      <Ayuda titulo={`Crec. sobre ${y} real`} alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador={`Crec. sobre ${y} real`}>
                        {titulos.real}
                      </Ayuda>
                    </th>
                    {conMeta && (
                      <>
                        <th className={thCifra}>
                          <Ayuda titulo={`Meta ${y + 1}`} alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador={`Meta ${y + 1}`}>
                            Meta aprobada de género · mundo: Σ de lo que el método propondría con el % aprobado
                          </Ayuda>
                        </th>
                        <th className={thCifra}>
                          <Ayuda titulo="Desvío frente a la meta" alineacion="heredada" className={CLASE_ENCABEZADO_AYUDA} disparador="Desvío frente a la meta">
                            {TITULO_DESVIO_META}
                          </Ayuda>
                        </th>
                      </>
                    )}
                  </tr>
                  {compania && (
                    <tr className={`${fondoNivel("compania")} text-sm font-semibold normal-case tracking-normal text-tinta`}>
                      <th scope="row" className={`${CLASE_ESQUINA_ENCABEZADO} ${fondoNivel("compania")} min-w-48 px-3 py-2 text-left font-semibold`}>
                        <NombreNodo n={compania} plegados={plegados} onAlternar={onAlternar} onIrALinea={onIrALinea} />
                      </th>
                      <CeldasNodo
                        n={compania}
                        y={y}
                        titulos={titulos}
                        conCierresY={conCierresY}
                        conCierresS={conCierresS}
                        conMeta={conMeta}
                        onIrATiendas={onIrATiendas}
                        clase={`${fondoNivel("compania")} ${LINEA_BAJO_ENCABEZADO}`}
                        claseInicioAnio={`${fondoNivel("compania")} ${LINEA_IZQUIERDA_Y_BAJO}`}
                      />
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-borde">
                  {cuerpo.length === 0 && (
                    <tr>
                      <td colSpan={14 + (conCierresY ? 1 : 0) + (conCierresS ? 1 : 0) + colMeta} className="px-3 py-6 text-center text-tinta-suave">
                        Ninguna línea coincide con los filtros.
                      </td>
                    </tr>
                  )}
                  {cuerpo.map((n) => {
                    const sangria = n.nivel === "genero" ? 0 : n.nivel === "mundo" ? 1 : n.nivel === "linea" ? 2 : 1;
                    const fondo = fondoNivel(n.nivel);
                    const peso = pesoNivel(n.nivel);
                    return (
                      <tr key={claveNodo(n)} className={`${fondo} ${peso}`}>
                        <th scope="row" className={`${CLASE_COLUMNA_FIJA} ${fondo} ${peso} min-w-48 px-3 py-2 text-left`} style={{ paddingLeft: `${0.75 + sangria * 1.25}rem` }}>
                          <NombreNodo n={n} plegados={plegados} onAlternar={onAlternar} onIrALinea={onIrALinea} />
                        </th>
                        <CeldasNodo
                          n={n}
                          y={y}
                          titulos={titulos}
                          conCierresY={conCierresY}
                          conCierresS={conCierresS}
                          conMeta={conMeta}
                          onIrATiendas={onIrATiendas}
                          clase=""
                          claseInicioAnio="border-l border-borde"
                        />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-tinta-suave">{titulos.nota}</p>
            {conMeta && <p className="mt-1 text-xs text-tinta-suave">Desvío frente a la meta ({y + 1}): {TITULO_DESVIO_META}</p>}
    </>
  );
}

/**
 * Contenido de la celda fija del nombre: el botón de plegar (género y mundo), el enlace a la línea o el nombre. Va en un `div` con `max-w-80`,
 * que es lo que de verdad limita el ancho de la columna (un `max-w-*` en la celda no limita con `table-layout: auto`) y lo que cubre el
 * `scroll-pl-80` del contenedor.
 */
function NombreNodo({ n, plegados, onAlternar, onIrALinea }: { n: NodoMatrizApi; plegados: ReadonlySet<string>; onAlternar: (clave: string) => void; onIrALinea: (ids: NodoMatrizApi["ids"]) => void }) {
  const clave = n.nivel === "genero" ? claveGenero(n) : n.nivel === "mundo" ? claveMundo(n) : "";
  const plegado = clave !== "" && plegados.has(clave);
  return (
    <div className="max-w-80">
      <span className="inline-flex items-center gap-1.5">
        {esPlegable(n) && (
          <button type="button" onClick={() => onAlternar(clave)} aria-expanded={!plegado} aria-label={`${plegado ? "Desplegar" : "Plegar"} ${n.nombre}`} className="text-tinta-suave hover:text-tinta">
            {plegado ? "▸" : "▾"}
          </button>
        )}
        {n.nivel === "linea" ? (
          <button type="button" onClick={() => onIrALinea(n.ids)} title="Abrir esta línea en Por línea" className="text-left text-marca-oscura underline-offset-2 hover:underline">
            {n.nombre}
          </button>
        ) : (
          n.nombre
        )}
      </span>
    </div>
  );
}

/**
 * Las cifras y el estado de un nodo. `clase` se suma a cada celda y `claseInicioAnio` a la primera de cada año (la línea entre años): en el
 * cuerpo, `border-l`; en la fila Compañía del encabezado, fondo opaco y una sola sombra con las líneas que tocan.
 */
function CeldasNodo({
  n,
  y,
  titulos,
  conCierresY,
  conCierresS,
  conMeta,
  onIrATiendas,
  clase,
  claseInicioAnio,
}: {
  n: NodoMatrizApi;
  y: number;
  titulos: ReturnType<typeof textoColumnasVariacion>;
  conCierresY: boolean;
  conCierresS: boolean;
  conMeta: boolean;
  onIrATiendas: () => void;
  clase: string;
  claseInicioAnio: string;
}) {
  return (
    <>
      <td className={`px-2 py-2 ${claseInicioAnio} ${NUM}`}>{unidades(n.en_curso.venta_a_la_fecha)}</td>
      <td className={`px-2 py-2 ${NUM} ${clase}`}>{unidades(n.en_curso.mismas)}</td>
      <CeldaTiendas valor={n.en_curso.nuevas_anterior} onClick={onIrATiendas} clase={clase} />
      <CeldaTiendas valor={n.en_curso.aperturas} onClick={onIrATiendas} clase={clase} />
      {conCierresY && <td className={`px-2 py-2 ${NUM} ${clase}`}>{unidades(n.en_curso.cierres)}</td>}
      <td className={`px-2 py-2 ${NUM} font-semibold ${clase}`}>{unidades(n.en_curso.total)}</td>
      <td className={`px-2 py-2 ${claseInicioAnio} ${NUM}`}>{unidades(n.siguiente.mismas)}</td>
      <CeldaTiendas valor={n.siguiente.nuevas_anterior} onClick={onIrATiendas} clase={clase} />
      <CeldaTiendas valor={n.siguiente.aperturas} onClick={onIrATiendas} clase={clase} />
      {conCierresS && <td className={`px-2 py-2 ${NUM} ${clase}`}>{unidades(n.siguiente.cierres)}</td>}
      <td className={`px-2 py-2 ${NUM} font-semibold ${clase}`}>{unidades(n.siguiente.total)}</td>
      <td className={`px-2 py-2 ${NUM} ${clase}`}>{formatearPct(n.variacion_pct)}</td>
      <td className={`px-2 py-2 ${NUM} ${clase}`} title={textoBasesNodo(n.siguiente) ?? titulos.crec}>
        {formatearPct(n.siguiente.crec_corregida_pct)}
      </td>
      <td className={`px-2 py-2 ${NUM} ${clase}`} title={titulos.real}>
        {formatearPct(n.siguiente.crec_mismas_pct)}
      </td>
      {conMeta && <CeldasMeta meta={n.meta_siguiente} clase={clase} />}
      <td className={`px-3 py-2 ${clase}`}>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <BadgeEstadoLinea estado={n.estado} />
          {n.estado === "parcial" && (
            <span className="font-mono text-xs text-tinta-suave" title={`Filas decididas: ${y} y ${y + 1}`}>
              {n.en_curso.decididas}/{n.en_curso.filas} · {n.siguiente.decididas}/{n.siguiente.filas}
            </span>
          )}
        </span>
      </td>
    </>
  );
}

/** El pie de la matriz: cuántas líneas se ven y, si hay, las filas para revisión (cola larga con quiebres) con un atajo al filtro. */
export function PieMatriz({ resumen, anioEnCurso, solo, onVerRevision }: { resumen: RespuestaMatrizApi["resumen"]; anioEnCurso: number; solo: string; onVerRevision: () => void }) {
  return (
    <>
      <p className="mt-3 text-sm text-tinta-suave">{textoPieMatriz(resumen, anioEnCurso)}</p>
      {resumen.filas_para_revision > 0 && (
        <p className="mt-1 text-sm font-medium text-alerta">
          {textoParaRevision(resumen.filas_para_revision)} (cola larga con quiebres de stock; hay que decidirlas para cerrar).{" "}
          {solo !== "para_revision" && <BotonEnlace onClick={onVerRevision}>Ver solo las líneas para revisión</BotonEnlace>}
        </p>
      )}
    </>
  );
}

function CeldaTiendas({ valor, onClick, clase = "" }: { valor: number; onClick: () => void; clase?: string }) {
  if (valor === 0) return <td className={`px-2 py-2 ${NUM} text-tinta-suave ${clase}`}>—</td>;
  return (
    <td className={`px-2 py-2 ${NUM} ${clase}`}>
      <button type="button" onClick={onClick} title="Ver las tiendas nuevas" className="font-mono tabular-nums underline-offset-2 hover:text-marca-oscura hover:underline">
        {unidades(valor)}
      </button>
    </td>
  );
}
