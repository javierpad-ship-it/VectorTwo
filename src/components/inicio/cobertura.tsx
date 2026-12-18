"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chips } from "@/components/ui/chips";
import { EsqueletoTabla } from "@/components/ui/esqueleto";
import { Field, Input, Select } from "@/components/ui/form";
import { IntroPantalla } from "@/components/ui/intro-pantalla";
import { Switch } from "@/components/ui/switch";
import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { puedeCerrarLlegadas } from "@/components/compras/agrupadores/vista-agrupadores";
import type { Rol } from "@/lib/auth/roles";
import { BANDAS_IMI, indicador, indicadorPorAgrupacion, indicadorPorComprador, partesDeLinea, type CruceAgrupacion, type ParteCalculada } from "@/lib/cobertura/calculo";
import { hojasCobertura, nombreArchivoCobertura } from "@/lib/cobertura/excel";
import type { AvisoCoberturaApi, BandaImi, CoberturaApi } from "@/lib/cobertura/tipos-api";
import { mensajeError } from "@/lib/formato";
import { puedeVerRuta } from "@/lib/nav";
import type { CambiosUrl } from "@/lib/url/parametros-url";
import { escribirParametros, useParametrosUrl } from "@/lib/url/use-parametros-url";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { useCoberturaInicio } from "./cobertura-inicio";
import { GrillaCobertura } from "./grilla-cobertura";
import { ayudasBanda, IndicadorCobertura, type AgrupacionIndicador } from "./indicador-cobertura";
import {
  alcanceCobertura,
  alternarBanda,
  calcularLineas,
  CLASE_BANDA,
  conteoBandasGrilla,
  cruceVigente,
  filasGrilla,
  filtrarLineas,
  filtrarPorBanda,
  GRUPOS_COBERTURA,
  hayFiltrosGrilla,
  ID_GRILLA_COBERTURA,
  ID_TITULO_COBERTURA,
  indiceMes,
  leerFiltrosCobertura,
  lineasConRepartoDeGrupo,
  lineasDelAlcance,
  mesPantalla,
  mundoVigente,
  GLIFO_BANDA,
  NOMBRE_BANDA,
  opcionesCruce,
  opcionesMundo,
  textoFactor,
  TITULO_COBERTURA,
  unidades,
  unidadesU,
  valorBandas,
  veCifrasPlan,
  type ConteoBandasGrilla,
} from "./vista-cobertura";

/**
 * Cobertura de líneas de Inicio (M16, ficha 16 §4.3 y §4.4): toma `GET /api/cobertura` (los cuatro roles) de la lectura compartida de Inicio
 * (`CoberturaInicioProvider`, UX 8 §3.1: una sola petición para la sección y la línea de descuadre de la cabecera) con esqueleto de carga y
 * «Reintentar» ante un `503` o un fallo de red, y pinta el indicador y la grilla. Todo lo demás (filtros, «Mis GM», el interruptor de llegadas
 * y el Excel) se calcula en el navegador con la misma función pura del servidor, sin volver a pedir nada. Los filtros viven en la URL de Inicio.
 */

const ID_TITULO = ID_TITULO_COBERTURA;

function Encabezado() {
  return (
    <h2 id={ID_TITULO} className="text-lg font-semibold text-tinta">
      {TITULO_COBERTURA}
    </h2>
  );
}

/** Mientras carga: el título y una tabla de relleno (un solo estado anunciado). */
export function CoberturaCargando() {
  return (
    <section aria-labelledby={ID_TITULO} className="space-y-3">
      <Encabezado />
      <EsqueletoTabla columnas={6} filas={6} etiqueta="Cargando la cobertura de líneas…" />
    </section>
  );
}

/** El error de la lectura, con «Reintentar» (un `503 stock_no_disponible` o `lectura_lenta` trae su texto; sin red, el de la app). */
export function CoberturaError({ error, onReintentar, reintentando }: { error: string; onReintentar: () => void; reintentando: boolean }) {
  return (
    <section aria-labelledby={ID_TITULO} className="space-y-3">
      <Encabezado />
      <Alert tono="alerta" onReintentar={onReintentar} reintentando={reintentando}>
        No se pudo calcular la cobertura de líneas: {error}
      </Alert>
    </section>
  );
}

export function Cobertura({ rol }: { rol: Rol }) {
  const lectura = useCoberturaInicio();
  const [reintentando, setReintentando] = useState(false);
  const reintentar = () => {
    setReintentando(true);
    void lectura.recargar().finally(() => setReintentando(false));
  };
  if (lectura.datos) return <CoberturaVista api={lectura.datos} rol={rol} />;
  if (lectura.error) return <CoberturaError error={lectura.error} onReintentar={reintentar} reintentando={reintentando} />;
  return <CoberturaCargando />;
}

/**
 * Escritura de los filtros de la sección (QA de UX 9, hallazgo 3): como `cambiar` de `useParametrosUrl`, pero quita el `#` que dejó «Ver
 * cobertura», para que un cambio posterior (casillas, «Quitar filtros», género, búsqueda, mes…) no lo arrastre y al recargar no salte a la grilla.
 */
function cambiar(cambios: CambiosUrl, modo: "push" | "replace"): void {
  escribirParametros(cambios, modo, { ancla: "" });
}

/** Las bandas de la URL del navegador al hacer clic (no las del último pintado: dos clics seguidos no se pisan). */
function bandasDelNavegador(): BandaImi[] {
  const q = new URLSearchParams(window.location.search);
  return leerFiltrosCobertura((k) => q.get(k)).bandas;
}

/** Fecha de hoy en Lima (`aaaa-mm-dd`), para el nombre del archivo. */
function hoyLima(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** La pantalla ya con datos (presentacional salvo los filtros de la URL, el interruptor, el plegado y la descarga). */
export function CoberturaVista({ api, rol }: { api: CoberturaApi; rol: Rol }) {
  const { valor } = useParametrosUrl();
  const deUrl = useMemo(() => leerFiltrosCobertura(valor), [valor]);
  const [incluirPosibles, setIncluirPosibles] = useState(api.parametros.llegadas === "firmes_y_posibles");
  const [descarga, setDescarga] = useState<{ ocupado: boolean; error: string | null }>({ ocupado: false, error: null });
  const [texto, cambiarTexto] = useTextoDiferido(deUrl.q, (v) => cambiar({ q: v }, "replace"));

  const { alcance, ofrece } = alcanceCobertura(rol, api.mis_gm, deUrl.mio);
  const iMes = indiceMes(api.meses, deUrl.mes);
  const p = api.parametros;
  const cifrasPlan = veCifrasPlan(api);

  const calc = useMemo(() => calcularLineas(api, incluirPosibles), [api, incluirPosibles]);
  const delAlcance = useMemo(() => lineasDelAlcance(api.lineas, alcance), [api.lineas, alcance]);
  const ind = useMemo(
    () =>
      indicador(
        delAlcance.map((l) => calc.get(l.lamina_id)).filter((x) => x !== undefined),
        iMes,
        p
      ),
    [delAlcance, calc, iMes, p]
  );
  // «Por comprador»: el mismo cálculo sobre las mismas líneas (alcance e interruptor), agrupadas por responsable.
  const responsablesDe = useMemo(() => {
    const porLamina = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables ?? []]));
    return (id: string): readonly string[] => porLamina.get(id) ?? [];
  }, [api.lineas]);
  const compradores = useMemo(
    () =>
      indicadorPorComprador(
        delAlcance.map((l) => calc.get(l.lamina_id)).filter((x) => x !== undefined),
        responsablesDe,
        api.responsables ?? [],
        iMes,
        p
      ),
    [api.responsables, responsablesDe, delAlcance, calc, iMes, p]
  );
  // 16c «Por agrupación de marca»: las partes se calculan una vez por respuesta e interruptor (§12.5); el mes, el alcance y el cruce solo agrupan.
  const agrupaciones = useMemo(() => api.agrupaciones ?? [], [api.agrupaciones]);
  const partesPorLinea = useMemo(
    () => new Map(api.lineas.map((l) => [l.lamina_id, partesDeLinea(l, api.meses, api.anio, api.parametros, incluirPosibles)])),
    [api.lineas, api.meses, api.anio, api.parametros, incluirPosibles]
  );
  const opcCruce = opcionesCruce(agrupaciones.length > 0, compradores.length > 0);
  const cruce = cruceVigente(deUrl.cruce, opcCruce);
  const datosAgrupacion = useMemo(() => {
    if (agrupaciones.length === 0) return null;
    const partes: ParteCalculada[] = delAlcance.flatMap((l) => partesPorLinea.get(l.lamina_id) ?? []);
    const c: CruceAgrupacion =
      cruce === "genero" ? { tipo: "genero" } : cruce === "comprador" ? { tipo: "comprador", responsablesDe, responsables: api.responsables ?? [] } : { tipo: "ninguno" };
    const r = indicadorPorAgrupacion(partes, agrupaciones, iMes, p, c);
    // Sin ninguna agrupación con partes en el alcance (p. ej. «Mis GM» con líneas sin stock, llegadas ni venta): el aviso, no una tabla vacía (QA 0.34.0, H1).
    return r.filas.length === 0 ? null : r;
  }, [agrupaciones, delAlcance, partesPorLinea, cruce, responsablesDe, api.responsables, iMes, p]);
  const agrupacion: AgrupacionIndicador = {
    datos: datosAgrupacion,
    // Con proyección y sin ninguna parte (ninguna línea con stock, llegadas ni venta), el aviso no culpa a la proyección.
    sinDatos: api.proyeccion === null ? undefined : "Ninguna línea tiene stock, llegadas ni venta por agrupación de marca.",
    cruce,
    opciones: opcCruce,
    onCruce: (c) => cambiar({ cruce: c === "ninguno" ? null : c }, "replace"),
    reparto: lineasConRepartoDeGrupo(delAlcance, api.reparto_de_grupo),
  };
  // Un mundo que no está entre las opciones del género (un enlace viejo con el nombre del subgénero, o fuera de «Mis GM») cae en «Todos».
  const mundos = useMemo(() => opcionesMundo(delAlcance, deUrl.genero), [delAlcance, deUrl.genero]);
  const filtros = useMemo(() => ({ ...deUrl, mundo: mundoVigente(deUrl.mundo, mundos) }), [deUrl, mundos]);
  // UX 9 §4.3: la banda va después de género, mundo y búsqueda (con «y»); los conteos de las casillas, antes de la banda (lo que traería cada una).
  const sinBanda = useMemo(() => filtrarLineas(delAlcance, filtros), [delAlcance, filtros]);
  const conteoBandas = useMemo(() => conteoBandasGrilla(sinBanda, calc, p), [sinBanda, calc, p]);
  const visibles = useMemo(() => filtrarPorBanda(sinBanda, calc, p, filtros.bandas), [sinBanda, calc, p, filtros.bandas]);
  const conBanda = filtros.bandas.length > 0;

  // Plegado de los subtotales: lo elegido a mano vale para estos filtros; al cambiarlos, vuelve el defecto (abiertos con ≤ 40 líneas; con alguna
  // banda marcada, todos abiertos, UX 9 §4.3).
  const firma = `${alcance}|${filtros.genero ?? ""}|${filtros.mundo ?? ""}|${filtros.q}|${filtros.bandas.join(",")}`;
  const [plegado, setPlegado] = useState<{ firma: string; abiertos: Record<string, boolean> }>({ firma, abiertos: {} });
  const manual = useMemo<Record<string, boolean>>(() => (plegado.firma === firma ? plegado.abiertos : {}), [plegado, firma]);
  const filas = useMemo(
    () =>
      filasGrilla(visibles, calc, api.meses.length, {
        genero: filtros.genero,
        incluirPosibles,
        abierto: (clave, porDefecto) => manual[clave] ?? porDefecto,
        ...(conBanda ? { abrirPorDefecto: true } : {}),
      }),
    [visibles, calc, api.meses.length, filtros.genero, incluirPosibles, manual, conBanda]
  );
  const alternar = (clave: string, abierto: boolean) => setPlegado({ firma, abiertos: { ...manual, [clave]: abierto } });

  const descargar = async () => {
    setDescarga({ ocupado: true, error: null });
    try {
      await descargarLibro(hojasCobertura(api, { incluirPosibles, mes: iMes }), nombreArchivoCobertura(hoyLima()));
      setDescarga({ ocupado: false, error: null });
    } catch (e) {
      setDescarga({ ocupado: false, error: mensajeError(e) });
    }
  };

  // «Ver cobertura» abierto en otra pestaña (o recargado): la grilla llega después de la carga, cuando el navegador ya buscó el ancla sin
  // encontrarla. Al montar con datos, se baja al bloque «Cobertura por línea» si la URL lo pide (sin estado: solo desplaza).
  useEffect(() => {
    if (window.location.hash !== `#${ID_GRILLA_COBERTURA}`) return;
    document.getElementById(ID_GRILLA_COBERTURA)?.scrollIntoView({ block: "start" });
  }, []);

  const verMesa = puedeVerRuta(rol, "/planificacion/mesa");
  const hasta = mesPantalla(api.cobertura_hasta);

  if (api.estado === "sin_laminas") {
    return (
      <section aria-labelledby={ID_TITULO} className="space-y-3">
        <Encabezado />
        <Alert tono="info">
          La mesa de decisión aún no tiene láminas: la cobertura de líneas aparece cuando existan.
          {verMesa && (
            <>
              {" "}
              <Link href="/planificacion/mesa" className="font-medium underline underline-offset-2">
                Abrir la mesa
              </Link>
            </>
          )}
        </Alert>
      </section>
    );
  }

  return (
    <section aria-labelledby={ID_TITULO} className="space-y-4">
      <div>
        <h2 id={ID_TITULO} className="text-lg font-semibold text-tinta">
          Cobertura de líneas · IMI a 3 meses
        </h2>
        <IntroPantalla pantalla="inicio.cobertura" resumen="Cuántos meses de venta cubre el stock proyectado de cada línea al cierre de cada mes.">
          Stock fin de mes = stock del mes anterior + llegadas − venta, sin bajar de 0; IMI = stock fin de mes ÷ venta promedio de los meses siguientes, y el
          color se decide con el valor real, aunque se muestre redondeado a un decimal (8.01 se ve «8.0» y ya es exceso). El stock de partida es el real de tiendas y CD al cierre del último mes
          publicado. Llegan las compras con OC y lo recibido después del corte; con «Incluir compras sin OC», también las compras en negociación, propuesta
          o aprobación, y lo que tenía que llegar en meses ya cerrados se cuenta en el primer mes. La venta es la de la Mesa de decisión: lo aprobado o, sin
          decisión vigente, la propuesta del motor por tienda con sus ajustes (en Infantil, escalada a su objetivo si lo hay), repartida por mes con la curva de la
          proyección del Flujo; para el promedio de los últimos meses se repite la venta de los mismos meses del último año de la grilla. Las tiendas que
          abren suman venta y no stock. Una lámina cuya composición cambió después de aprobarse no cuenta como aprobada y usa la propuesta
          del motor por tienda, aunque el contador «aprobadas» de la Mesa sí la cuente.
        </IntroPantalla>
        <DatosCalculo api={api} />
      </div>

      <AvisosCobertura avisos={api.avisos} meses={api.meses} rol={rol} />

      {api.estado === "sin_corrida" && (
        <Alert tono="aviso">
          {api.meses.length === 0
            ? `No quedan meses por cubrir hasta diciembre de ${api.anio + 1} desde el último mes publicado (${mesPantalla(api.k_prima)}).`
            : `La mesa de ${api.anio} no tiene corrida del motor por tienda: las láminas sin decisión no tienen venta.`}
        </Alert>
      )}

      {api.meses.length > 0 && (
        <>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <Field label="Indicador de IMI al cierre de" className="w-full sm:w-56">
              <Select value={api.meses[iMes]} onChange={(e) => cambiar({ mes: e.target.value === api.meses[0] ? null : e.target.value }, "replace")}>
                {api.meses.map((m) => (
                  <option key={m} value={m}>
                    {mesPantalla(m)}
                  </option>
                ))}
              </Select>
            </Field>
            {ofrece && (
              <Chips
                etiqueta="Alcance de la cobertura"
                items={[
                  { id: "mias", label: "Mis GM" },
                  { id: "todas", label: "Todas" },
                ]}
                activo={alcance}
                onCambiar={(id) => cambiar({ mio: id === "mias" ? "1" : "0" }, "replace")}
                className="pb-2"
              />
            )}
            <Switch checked={incluirPosibles} onChange={setIncluirPosibles} label="Incluir compras sin OC" className="pb-2.5 tactil:min-h-11" />
            <Button variante="secundario" onClick={() => void descargar()} disabled={descarga.ocupado}>
              {descarga.ocupado ? "Preparando Excel…" : "Descargar Excel"}
            </Button>
          </div>
          {descarga.error && (
            <Alert tono="alerta" onCerrar={() => setDescarga({ ocupado: false, error: null })}>
              No se pudo armar el Excel: {descarga.error}
            </Alert>
          )}

          <IndicadorCobertura
            ind={ind}
            p={p}
            hasta={hasta}
            periodo={api.meses[iMes]}
            ambito={alcance === "mias" ? "Mis GM" : "Compañía"}
            compradores={compradores}
            agrupacion={agrupacion}
          />

          <div className="space-y-2">
            {/* Ancla de «Ver cobertura» (QA de UX 9): recibe el foco por programa, no por teclado (`tabIndex={-1}`, sin anillo). */}
            <h3 id={ID_GRILLA_COBERTURA} tabIndex={-1} className="scroll-mt-4 text-sm font-semibold text-tinta outline-none">
              Cobertura por línea
            </h3>
            <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <Field label="Género" className="w-full sm:w-40">
                <Select value={filtros.genero ?? ""} onChange={(e) => cambiar({ genero: e.target.value || null, mundo: null }, "push")}>
                  <option value="">Todos</option>
                  {GRUPOS_COBERTURA.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={filtros.genero === "infantil" ? "Subgénero · mundo" : "Mundo"} className="w-full sm:w-56">
                <Select value={filtros.mundo ?? ""} disabled={filtros.genero === null} onChange={(e) => cambiar({ mundo: e.target.value || null }, "push")}>
                  <option value="">{filtros.genero === null ? "Elige un género" : "Todos"}</option>
                  {mundos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Buscar línea" className="w-full sm:w-56">
                <Input type="search" value={texto} onChange={(e) => cambiarTexto(e.target.value)} placeholder="Línea, mundo o GML" />
              </Field>
              <FiltroBandas
                mes={api.meses[0]}
                p={p}
                bandas={filtros.bandas}
                conteo={conteoBandas}
                onAlternar={(b) => cambiar({ banda: valorBandas(alternarBanda(bandasDelNavegador(), b)) }, "replace")}
              />
              {hayFiltrosGrilla(filtros) && (
                <Button variante="fantasma" onClick={() => cambiar({ genero: null, mundo: null, q: null, banda: null }, "push")}>
                  Quitar filtros
                </Button>
              )}
            </div>
            {conBanda && <NotaBandas mes={api.meses[0]} />}
            <GrillaCobertura
              filas={filas}
              api={api}
              rol={rol}
              cifrasPlan={cifrasPlan}
              onAlternar={alternar}
              incluirPosibles={incluirPosibles}
              vacio={hayFiltrosGrilla(filtros) || alcance === "mias" ? "Ninguna línea con este filtro." : "Sin líneas."}
            />
            <LeyendaSemaforo p={p} />
          </div>
        </>
      )}
    </section>
  );
}

/**
 * UX 9 §4.4 (decisión 496): casillas de banda de IMI de la grilla, en el orden de `BANDAS_IMI`. La banda es la de `meses[0]` (no sigue el
 * selector del indicador; por eso el rótulo nombra el mes). Cada casilla lleva su color (nunca solo), su nombre y rango (el mismo texto que su
 * nombre accesible) y el conteo de líneas que traería. Con alguna marcada, va además `NotaBandas` bajo la fila de filtros.
 */
function FiltroBandas({
  mes,
  p,
  bandas,
  conteo,
  onAlternar,
}: {
  mes: string;
  p: CoberturaApi["parametros"];
  bandas: readonly BandaImi[];
  conteo: ConteoBandasGrilla;
  onAlternar: (b: BandaImi) => void;
}) {
  const m = mesPantalla(mes);
  return (
    <fieldset className="w-full min-w-0 sm:w-auto">
      <legend className="mb-1 block text-sm font-medium text-tinta">Banda al cierre de {m}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {BANDAS_IMI.map((b) => {
          const texto = `${NOMBRE_BANDA[b]} (${rangoLeyenda(b, p)})`;
          return (
            <label key={b} className="inline-flex items-center gap-2 cursor-pointer text-sm text-tinta tactil:min-h-11">
              {/* El `<label>` (44 px de alto en táctil) es el objetivo de toque: la casilla va sin su área propia, que sobresalía hacia la vecina. */}
              <Checkbox checked={bandas.includes(b)} onChange={() => onAlternar(b)} label={texto} areaTactil={false} />
              <span aria-hidden="true" className={`inline-block h-3 w-5 shrink-0 rounded-sm ${CLASE_BANDA[b]}`} />
              {GLIFO_BANDA[b] && (
                <span aria-hidden="true" className="text-[0.7em]">
                  {GLIFO_BANDA[b]}
                </span>
              )}
              <span>{texto}</span>
              <span className="num text-tinta-suave">· {conteo[b]}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** La nota bajo los filtros con alguna banda marcada (fuera del `<fieldset>` para que su largo no lo ensanche). */
function NotaBandas({ mes }: { mes: string }) {
  return (
    <p className="text-xs text-tinta-suave">
      Solo líneas con IMI en {mesPantalla(mes)}: las «—» se ven sin banda marcada. El Total y los subtotales suman solo las líneas que se ven, y su IMI
      puede caer en otra banda.
    </p>
  );
}

/** Rango de la banda en la leyenda: «< 2», «2 a < 4», «4 a 8», «> 8 o sin venta». */
function rangoLeyenda(b: BandaImi, p: CoberturaApi["parametros"]): string {
  switch (b) {
    case "quiebre":
      return `< ${p.banda_quiebre}`;
    case "bajo":
      return `${p.banda_quiebre} a < ${p.banda_min}`;
    case "sano":
      return `${p.banda_min} a ${p.banda_max}`;
    case "exceso":
      return `> ${p.banda_max} o sin venta`;
  }
}

/** Leyenda de los colores de la grilla (la misma escala del indicador), con las definiciones (Ayuda) de quiebre, bajo, sano y exceso. */
function LeyendaSemaforo({ p }: { p: CoberturaApi["parametros"] }) {
  const a = ayudasBanda(p);
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-suave" aria-label="Colores del IMI">
      {BANDAS_IMI.map((b) => (
        <li key={b} className="flex items-center">
          <Ayuda
            titulo={NOMBRE_BANDA[b]}
            forma="linea"
            disparador={
              <>
                <span aria-hidden="true" className={`inline-block h-3 w-5 rounded-sm ${CLASE_BANDA[b]}`} />
                <span>
                  {NOMBRE_BANDA[b]} ({rangoLeyenda(b, p)})
                </span>
                {/* UX 10 · A2: el glifo de la celda junto al nombre, para que la leyenda enseñe la clave. */}
                {GLIFO_BANDA[b] && (
                  <span aria-hidden="true" className="ml-1">
                    {GLIFO_BANDA[b]}
                  </span>
                )}
              </>
            }
          >
            {a[b]}
          </Ayuda>
        </li>
      ))}
    </ul>
  );
}

/**
 * «¿Cómo se lee esta pantalla?» (`IntroPantalla`, decisión 465): la explicación es texto fijo (fórmula, corte, llegadas, venta, Benavides y
 * desactualizadas); las cifras que cambian (corte, año de la mesa, proyección del Flujo, banda, promedio y el ajuste de Infantil) van a la vista en
 * `DatosCalculo`, debajo.
 */
function DatosCalculo({ api }: { api: CoberturaApi }) {
  const p = api.parametros;
  const inf = api.infantil;
  const partes = [
    `Corte: ${mesPantalla(api.k_prima)}`,
    `Mesa de decisión ${api.anio} (venta de ${api.anio} y ${api.anio + 1})`,
    `Proyección del Flujo: ${api.proyeccion ? api.proyeccion.nombre : "ninguna (venta en partes iguales)"}`,
    `Sano: ${p.banda_min} a ${p.banda_max} meses`,
    `Promedio de ${p.meses_promedio} meses`,
  ];
  if (inf?.aplicado && inf.k !== null)
    partes.push(
      `Infantil: objetivo ${unidadesU(inf.objetivo)} para ${inf.anio}, aprobado ${unidadesU(inf.aprobado)}, motor sin decisión ${unidadesU(inf.claudio_sin_decision)} ${textoFactor(inf.k)}`
    );
  else if (inf?.motivo === "otro_anio") partes.push(`Infantil: el objetivo es de ${inf.anio}, no de ${api.anio + 1}; no se aplica`);
  else if (inf?.motivo === "sin_claudio") partes.push("Infantil: sin propuesta del motor en las líneas sin decisión; no se ajusta");
  return <p className="mt-1 text-xs text-tinta-suave">{partes.join(" · ")}.</p>;
}

/** Rótulo del enlace de un aviso general. 08o: lo sin OC emitida vencido en embarques se reprograma en «Por cerrar». */
export function rotuloEnlace(a: Pick<AvisoCoberturaApi, "codigo">): string {
  if (a.codigo === "vencidas_firmes_al_primer_mes") return "Revisar en «Por cerrar»";
  if (a.codigo === "vencidas_posibles_en_embarques") return "Reprogramar en «Por cerrar»";
  if (a.codigo === "vencidas_posibles_al_primer_mes") return "Ir a Registro de compras";
  return "Abrir";
}

/**
 * ¿Lleva enlace el aviso? El de las vencidas con OC enlaza a «Por cerrar» solo para quien puede cerrar (cerrar es de admin y planner). 08o:
 * el de las sin OC emitida en embarques, para todos: lo que se hace ahí es reprogramar, que pueden los cuatro roles.
 */
export const avisoConEnlace = (a: Pick<AvisoCoberturaApi, "codigo" | "enlace">, puedeCerrar: boolean): boolean =>
  a.enlace !== undefined && (a.codigo !== "vencidas_firmes_al_primer_mes" || puedeCerrar);

/**
 * Avisos generales, plegados bajo el título (§4.4), con unidades, el reparto por mes si lo hay y su enlace. «Por cerrar» solo para quien puede
 * cerrar llegadas: el servidor no filtra por rol porque el resultado se cachea sin usuario (§13, punto 7).
 */
export function AvisosCobertura({ avisos, meses, rol }: { avisos: AvisoCoberturaApi[]; meses: string[]; rol: Rol }) {
  if (avisos.length === 0) return null;
  const puedeCerrar = puedeCerrarLlegadas(rol);
  return (
    <details className="group rounded-md border border-aviso/40 border-l-4 border-l-aviso bg-aviso-suave px-3 py-2 text-sm text-tinta">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11 tactil:py-2.5">
        {avisos.length === 1 ? "1 aviso de la cobertura" : `${avisos.length} avisos de la cobertura`}
      </summary>
      <ul className="mt-2 space-y-2">
        {avisos.map((a) => {
          const conEnlace = avisoConEnlace(a, puedeCerrar);
          const porMes = (a.por_mes ?? []).map((x, i) => ({ mes: meses[i], x })).filter((m) => m.mes !== undefined && m.x > 0);
          return (
            <li key={a.codigo} className="break-words">
              {a.texto}
              {conEnlace && a.enlace && (
                <>
                  {" "}
                  <Link href={a.enlace} className="inline-flex items-center font-medium underline underline-offset-2 tactil:min-h-11">
                    {rotuloEnlace(a)}
                  </Link>
                </>
              )}
              {porMes.length > 0 && (
                <span className="mt-0.5 block text-xs text-tinta-suave">
                  Por mes:{" "}
                  {porMes.map((m, i) => (
                    <span key={m.mes} className="num">
                      {i > 0 ? " · " : ""}
                      {mesPantalla(m.mes as string)} {unidades(m.x)}
                    </span>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

