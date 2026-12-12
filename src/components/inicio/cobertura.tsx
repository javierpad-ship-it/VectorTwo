"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { EsqueletoTabla } from "@/components/ui/esqueleto";
import { Field, Input, Select } from "@/components/ui/form";
import { IntroPantalla } from "@/components/ui/intro-pantalla";
import { Switch } from "@/components/ui/switch";
import { useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { puedeCerrarLlegadas } from "@/components/compras/agrupadores/vista-agrupadores";
import type { Rol } from "@/lib/auth/roles";
import { BANDAS_IMI, indicador, indicadorPorAgrupacion, indicadorPorComprador, partesDeLinea, type CruceAgrupacion, type ParteCalculada } from "@/lib/cobertura/calculo";
import { hojasCobertura, nombreArchivoCobertura } from "@/lib/cobertura/excel";
import type { AvisoCoberturaApi, BandaImi, CoberturaApi } from "@/lib/cobertura/tipos-api";
import { mensajeError } from "@/lib/formato";
import { puedeVerRuta } from "@/lib/nav";
import { useParametrosUrl } from "@/lib/url/use-parametros-url";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { GrillaCobertura } from "./grilla-cobertura";
import { ayudasBanda, IndicadorCobertura, type AgrupacionIndicador } from "./indicador-cobertura";
import {
  alcanceCobertura,
  calcularLineas,
  CLASE_BANDA,
  cruceVigente,
  filasGrilla,
  filtrarLineas,
  GRUPOS_COBERTURA,
  hayFiltrosGrilla,
  indiceMes,
  leerFiltrosCobertura,
  lineasConRepartoDeGrupo,
  lineasDelAlcance,
  mesPantalla,
  mundoVigente,
  NOMBRE_BANDA,
  opcionesCruce,
  opcionesMundo,
  textoFactor,
  TITULO_COBERTURA,
  unidades,
  unidadesU,
  URL_COBERTURA,
  veCifrasPlan,
} from "./vista-cobertura";

/**
 * Cobertura de líneas de Inicio (M16, ficha 16 §4.3 y §4.4): pide `GET /api/cobertura` (los cuatro roles) con esqueleto de carga y «Reintentar»
 * ante un `503` o un fallo de red, y pinta el indicador y la grilla. Todo lo demás (filtros, «Mis GM», el interruptor de llegadas y el Excel) se
 * calcula en el navegador con la misma función pura del servidor, sin volver a pedir nada. Los filtros viven en la URL de Inicio.
 */

/** Más que el presupuesto en frío de la ruta (4 s, §5.10): si no responde en este plazo, se ofrece «Reintentar» en vez de un esqueleto eterno. */
const PLAZO_COBERTURA_MS = 45_000;

const ID_TITULO = "titulo-cobertura";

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
  const lectura = useLectura<CoberturaApi>(URL_COBERTURA, false, PLAZO_COBERTURA_MS);
  const [reintentando, setReintentando] = useState(false);
  const reintentar = () => {
    setReintentando(true);
    void lectura.recargar().finally(() => setReintentando(false));
  };
  if (lectura.datos) return <CoberturaVista api={lectura.datos} rol={rol} />;
  if (lectura.error) return <CoberturaError error={lectura.error} onReintentar={reintentar} reintentando={reintentando} />;
  return <CoberturaCargando />;
}

/** Fecha de hoy en Lima (`aaaa-mm-dd`), para el nombre del archivo. */
function hoyLima(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** La pantalla ya con datos (presentacional salvo los filtros de la URL, el interruptor, el plegado y la descarga). */
export function CoberturaVista({ api, rol }: { api: CoberturaApi; rol: Rol }) {
  const { valor, cambiar } = useParametrosUrl();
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
  const visibles = useMemo(() => filtrarLineas(delAlcance, filtros), [delAlcance, filtros]);

  // Plegado de los subtotales: lo elegido a mano vale para estos filtros; al cambiarlos, vuelve el defecto (abiertos con ≤ 40 líneas).
  const firma = `${alcance}|${filtros.genero ?? ""}|${filtros.mundo ?? ""}|${filtros.q}`;
  const [plegado, setPlegado] = useState<{ firma: string; abiertos: Record<string, boolean> }>({ firma, abiertos: {} });
  const manual = useMemo<Record<string, boolean>>(() => (plegado.firma === firma ? plegado.abiertos : {}), [plegado, firma]);
  const filas = useMemo(
    () => filasGrilla(visibles, calc, api.meses.length, { genero: filtros.genero, incluirPosibles, abierto: (clave, porDefecto) => manual[clave] ?? porDefecto }),
    [visibles, calc, api.meses.length, filtros.genero, incluirPosibles, manual]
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
          color se decide con el valor real, aunque se muestre redondeado a un decimal (8,01 se ve «8,0» y ya es exceso). El stock de partida es el real de tiendas y CD al cierre del último mes
          publicado. Llegan las compras con OC y lo recibido después del corte; con «Incluir compras sin OC», también las compras en negociación, propuesta
          o aprobación, y lo que tenía que llegar en meses ya cerrados se cuenta en el primer mes. La venta es la de la Mesa de decisión: lo aprobado o, sin
          decisión vigente, la propuesta de Claudio con sus ajustes (en Infantil, escalada a su objetivo si lo hay), repartida por mes con la curva de la
          proyección del Flujo; para el promedio de los últimos meses se repite la venta de los mismos meses del último año de la grilla. Las tiendas que
          abren (como Benavides) suman venta y no stock. Una lámina cuya composición cambió después de aprobarse no cuenta como aprobada y usa la propuesta
          de Claudio, aunque el contador «aprobadas» de la Mesa sí la cuente.
        </IntroPantalla>
        <DatosCalculo api={api} />
      </div>

      <AvisosCobertura avisos={api.avisos} meses={api.meses} rol={rol} />

      {api.estado === "sin_corrida" && (
        <Alert tono="aviso">
          {api.meses.length === 0
            ? `No quedan meses por cubrir hasta diciembre de ${api.anio + 1} desde el último mes publicado (${mesPantalla(api.k_prima)}).`
            : `La mesa de ${api.anio} no tiene corrida de Claudio: las láminas sin decisión no tienen venta.`}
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
            <h3 className="text-sm font-semibold text-tinta">Cobertura por línea</h3>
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
              {hayFiltrosGrilla(filtros) && (
                <Button variante="fantasma" onClick={() => cambiar({ genero: null, mundo: null, q: null }, "push")}>
                  Quitar filtros
                </Button>
              )}
            </div>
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
      `Infantil: objetivo ${unidadesU(inf.objetivo)} para ${inf.anio}, aprobado ${unidadesU(inf.aprobado)}, Claudio sin decisión ${unidadesU(inf.claudio_sin_decision)} ${textoFactor(inf.k)}`
    );
  else if (inf?.motivo === "otro_anio") partes.push(`Infantil: el objetivo es de ${inf.anio}, no de ${api.anio + 1}; no se aplica`);
  else if (inf?.motivo === "sin_claudio") partes.push("Infantil: sin propuesta de Claudio en las líneas sin decisión; no se ajusta");
  return <p className="mt-1 text-xs text-tinta-suave">{partes.join(" · ")}.</p>;
}

/** Rótulo del enlace de un aviso general. */
function rotuloEnlace(a: AvisoCoberturaApi): string {
  if (a.codigo === "vencidas_firmes_al_primer_mes") return "Revisar en «Por cerrar»";
  if (a.codigo === "vencidas_posibles_al_primer_mes") return "Ir a Registro de compras";
  return "Abrir";
}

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
          const conEnlace = a.enlace !== undefined && (a.codigo !== "vencidas_firmes_al_primer_mes" || puedeCerrar);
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

