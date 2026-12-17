"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { api as cliente } from "@/lib/api-client";
import { formatearNumero, mensajeError, plural } from "@/lib/formato";
import type { LlegadasApi } from "@/lib/flujo/tipos-api";
import { fechaLima } from "@/lib/proyeccion/viva-vista";
import { puedeVerRuta } from "@/lib/nav";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CampoBusqueda } from "@/components/ui/campo-busqueda";
import { EmptyState } from "@/components/ui/empty-state";
import { EsqueletoTabla } from "@/components/ui/esqueleto";
import { Field, Select } from "@/components/ui/form";
import { IntroPantalla } from "@/components/ui/intro-pantalla";
import { Switch } from "@/components/ui/switch";
import { AvisosFiltros, FiltroAlcance } from "@/components/compras/barra-filtros";
import { aFlujo, alcanceInicial, normalizarCascada } from "@/components/compras/filtros-compartidos";
import { AVISO_SIN_COLORES, descargarExcelNecesidades, nombreArchivoNecesidades } from "@/lib/necesidades/excel";
import { useAjustesNecesidades, useCalculoNecesidades, useCorreccionesTemporada, useNecesidades, usePantallaAncha } from "@/lib/necesidades/use-necesidades";
import type { VersionPredeterminadosApi } from "@/lib/necesidades/tipos-api";
import {
  acumularAvisos,
  agruparFilas,
  avisoTemporada,
  ajusteDeFila,
  SIN_AVISOS,
  type AvisosAcumulados,
  anioDecision,
  calculadaDe,
  gmlamsExcel,
  parametrosConIndices,
  textoFiltrosExcel,
  urlLlegadasExcel,
  AVISO_VENTANA_AJUSTADA,
  AVISO_VENTANA_PREDETERMINADA,
  catalogoFiltrosDe,
  consultaNecesidades,
  correccionDe,
  difiereDePredeterminados,
  ETIQUETA_NIVEL,
  filtrarFilas,
  indicesDe,
  kpisDe,
  leerUrlNecesidades,
  leyendaBandas,
  LEYENDA_TEMPORADA,
  mesLargoAnio,
  mismosParametros,
  NIVELES_AGRUPACION,
  opcionesFiltros,
  resolverParametros,
  seAgotan,
  siguienteOrden,
  sinLosPredeterminados,
  soloLasQuePiden,
  sugeridoPorGrupo,
  TEXTO_RECALCULANDO,
  textoCampoInvalido,
  totalSinAgotar,
  textoUltimoValido,
  TITULO_NECESIDADES,
  UMBRAL_PLEGAR,
  CLASE_BANDA_NECESIDAD,
  GLIFO_BANDA_NECESIDAD,
  type NivelAgrupacion,
  type ParametrosCalculoVista,
  type UrlNecesidades,
} from "@/lib/necesidades/vista";
import { BarraParametros, type CambiosCalculo } from "./barra-parametros";
import { DialogoPredeterminados } from "./dialogo-predeterminados";
import { FiltrosNecesidades, type CambiosFiltros } from "./filtros-necesidades";
import { GraficoSugerido } from "./grafico-sugerido";
import { KpisNecesidades } from "./kpis";
import { PanelFlujo } from "./panel-flujo";
import { TablaNecesidades } from "./tabla-necesidades";
import { TarjetasNecesidades } from "./tarjetas-necesidades";

/** El `nl` del enlace no es una línea del cálculo (§4.6): se avisa y el panel no se abre. */
const AVISO_NL_PERDIDA = "La línea del enlace no está en el cálculo de hoy: el panel del flujo no se abrió.";

/** Sin agrupación y con muchas líneas, la tabla pinta de a tantas filas («Mostrar más»). */
const PAGINA = UMBRAL_PLEGAR;

/**
 * Pantalla /compras/necesidades (ficha 08l, §4, lote E1). El servidor entrega las ENTRADAS por GMLam una vez (decisión 514) y aquí corre
 * `calcularNecesidad` para todas: objetivo, reposición, ventana, primer mes y el interruptor recalculan al instante sin pedir nada; solo la base de
 * venta vuelve al servidor (la tabla queda atenuada con «Recalculando…» y una respuesta vieja se descarta). Todo vive en la URL (`replace`
 * mientras se escribe, `push` al soltar). Los filtros compartidos y el interruptor viajan por el menú entre Huecos, Flujo y Necesidades.
 *
 * Lote E2: el panel del flujo de una GMLam (§4.6) se abre con el botón del nombre (o un clic en la fila / la tarjeta) y deja `nl=<clave>` en
 * la URL con `push`: «atrás» lo cierra, y cerrar con la X o Esc vuelve atrás si lo abrió esta pantalla. Sus ajustes manuales van a
 * `sessionStorage` (`useAjustesNecesidades`) y recalculan tabla, KPIs y gráfico. «Descargar Excel» (§4.7) arma el libro en el navegador con
 * las líneas filtradas (sin «Solo las que piden») y una sola lectura de llegadas con los filtros compartidos.
 */
export function NecesidadesPanel({ rol, perfilId }: { rol: Rol; perfilId: string }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const { valores: url, invalidos } = useMemo(() => leerUrlNecesidades((k) => search.get(k)), [search]);
  const lectura = useNecesidades(url.base);
  const api = lectura.datos;
  const recalculando = lectura.cargando && api !== null;
  const puedeGuardar = puedeEditarMaestros(rol);
  const ancha = usePantallaAncha();

  const { alcance, ofrece } = alcanceInicial(rol, api?.mis_combinaciones.length ?? 0, url.mio);

  // §3.2: lo pedido en la URL (con lo que falta del predeterminado); con errores la tabla sigue con el último cálculo válido.
  const res = api ? resolverParametros(url, api) : null;
  const [ultimoValido, setUltimoValido] = useState<ParametrosCalculoVista | null>(null);
  if (res?.vigentes && !mismosParametros(res.vigentes, ultimoValido)) setUltimoValido(res.vigentes);
  const crudos = res ? (res.vigentes ?? (ultimoValido ? { ...ultimoValido, incluyeSinOc: url.incluyeSinOc } : { ...res.porDefecto, incluyeSinOc: url.incluyeSinOc })) : null;
  // Identidad estable para el cálculo diferido: solo cambia cuando cambia algún valor (estado derivado durante el render).
  const [parametros, setParametros] = useState<ParametrosCalculoVista | null>(null);
  if (!mismosParametros(crudos, parametros)) setParametros(crudos);

  const { ajustes, fijar, quitar } = useAjustesNecesidades(perfilId, api?.k_prima ?? null);
  // 08l2 (R41): «Tratar como» del panel, en `sessionStorage`; recalcula la línea con la temporada elegida.
  const { correcciones, fijar: fijarCorreccion, quitar: quitarCorreccion } = useCorreccionesTemporada(perfilId);
  const calculo = useCalculoNecesidades(api, parametros, ajustes, correcciones);
  const p = calculo.parametros;

  // Normalización de los compartidos con el catálogo leído (405): solo se quita la línea que no cuelga del género y el mundo elegidos.
  const catalogo = useMemo(() => (api ? catalogoFiltrosDe(api) : null), [api]);
  const cascada = normalizarCascada({ mio: url.mio, genero: url.genero, mundo: url.mundo, linea: url.linea, agrupacion: url.agrupacion, porNombre: {}, alcanceViejo: false }, catalogo, { cascada: true });

  const escribir = (siguiente: UrlNecesidades, modo: "push" | "replace") => {
    const limpio = res ? sinLosPredeterminados(siguiente, res.porDefecto, res.temporadaPorDefecto) : siguiente;
    const q = consultaNecesidades(limpio, { ofreceAlcance: ofrece });
    const destino = q === "" ? pathname : `${pathname}?${q}`;
    if (modo === "push") window.history.pushState(null, "", destino);
    else window.history.replaceState(null, "", destino);
  };
  /** Los valores de la URL con la ventana ya ajustada al horizonte (así el aviso no vuelve a salir tras el primer cambio). */
  const urlAjustada = (): UrlNecesidades =>
    res?.vigentes && res.ajustada ? { ...url, desde: res.vigentes.ventana.desde, hasta: res.vigentes.ventana.hasta, primer_mes: res.vigentes.ventana.primer_mes } : url;
  const cambiar = (c: Partial<UrlNecesidades>, modo: "push" | "replace") => escribir({ ...urlAjustada(), ...c }, modo);

  const consultaCascada = cascada.cambio ? consultaNecesidades(res ? sinLosPredeterminados({ ...url, linea: cascada.f.linea }, res.porDefecto, res.temporadaPorDefecto) : { ...url, linea: cascada.f.linea }, { ofreceAlcance: ofrece }) : null;
  useEffect(() => {
    if (consultaCascada === null) return;
    window.history.replaceState(null, "", consultaCascada === "" ? pathname : `${pathname}?${consultaCascada}`);
  }, [consultaCascada, pathname]);

  // Avisos de la URL (parámetros inválidos, ventana ajustada, línea fuera de cascada): sobreviven a la reescritura de la URL.
  const claveUrl = search.toString();
  const nlPerdida = api !== null && url.nl !== null && !api.filas.some((f) => f.clave === url.nl);
  const avisosUrl = [
    ...invalidos.map(textoCampoInvalido),
    ...(nlPerdida ? [AVISO_NL_PERDIDA] : []),
    ...(res?.predeterminada ? [AVISO_VENTANA_PREDETERMINADA] : res?.ajustada ? [AVISO_VENTANA_AJUSTADA] : []),
    ...cascada.avisos,
  ];
  // Se acumulan (QA 7): los que dependen de los datos llegan después que los de la URL y no se pierden si la URL trae otro inválido.
  const [avisos, setAvisos] = useState<AvisosAcumulados>(SIN_AVISOS);
  const siguientesAvisos = acumularAvisos(avisos, avisosUrl);
  if (siguientesAvisos !== avisos) setAvisos(siguientesAvisos);

  // Un `nl` que no está en el cálculo (otra base, la línea ya no está) se quita de la URL; el aviso queda (arriba).
  const consultaSinNl = nlPerdida ? consultaNecesidades(res ? sinLosPredeterminados({ ...url, nl: null }, res.porDefecto, res.temporadaPorDefecto) : { ...url, nl: null }, { ofreceAlcance: ofrece }) : null;
  useEffect(() => {
    if (consultaSinNl === null) return;
    window.history.replaceState(null, "", consultaSinNl === "" ? pathname : `${pathname}?${consultaSinNl}`);
  }, [consultaSinNl, pathname]);

  // Panel del flujo (§4.6). `empujado`: lo abrió esta pantalla con `push`, así cerrar es volver atrás (y «adelante» lo reabre).
  const empujado = useRef(false);
  const abrirPanel = (clave: string) => {
    if (url.nl === clave) return;
    empujado.current = url.nl === null;
    cambiar({ nl: clave }, url.nl === null ? "push" : "replace");
  };
  const cerrarPanel = () => {
    if (empujado.current) {
      empujado.current = false;
      window.history.back();
    } else cambiar({ nl: null }, "replace");
  };
  // Al cerrar (con la X, Esc o «atrás»), el foco vuelve al botón de la fila; si la fila ya no se ve, queda donde lo deje el diálogo.
  const ultimaNl = useRef<string | null>(null);
  useEffect(() => {
    if (url.nl !== null) {
      ultimaNl.current = url.nl;
      return;
    }
    const clave = ultimaNl.current;
    ultimaNl.current = null;
    if (clave) document.querySelector<HTMLElement>(`[data-abrir-nl="${CSS.escape(clave)}"]`)?.focus();
  }, [url.nl]);

  // Excel (§4.7).
  const [armando, setArmando] = useState(false);
  const [avisoExcel, setAvisoExcel] = useState<{ tono: "exito" | "aviso" | "alerta"; texto: string } | null>(null);

  const [barraAbierta, setBarraAbierta] = useState<boolean | null>(null);
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const [limite, setLimite] = useState<{ clave: string; n: number }>({ clave: "", n: PAGINA });
  const [dialogo, setDialogo] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const [textoBuscado, buscar, borrarBusqueda] = useTextoDiferido(url.q, (q) => cambiar({ q }, "replace"));

  const ix = useMemo(() => (api && p ? indicesDe(p, api.meses) : null), [api, p]);
  const anio = p ? anioDecision(p.ventana) : 0;
  const mias = useMemo(() => (alcance === "mias" && api ? new Set(api.mis_combinaciones) : null), [alcance, api]);
  const { genero, mundo, agrupacion, grupos, decisiones, q, temporadas } = url;
  const linea = cascada.f.linea;
  const filtradas = useMemo(
    () => (api ? filtrarFilas(calculo.calculadas, { genero, mundo, linea, agrupacion, grupos, decisiones, q, mias, anio, temporadas }, api.catalogo) : []),
    [api, calculo.calculadas, genero, mundo, linea, agrupacion, grupos, decisiones, q, mias, anio, temporadas]
  );
  // R44: el total de las mismas filas con «Agotar» apagado (solo se recalculan las que se calcularon con temporada).
  const pCalculo = calculo.parametros;
  const ajustesCalculo = calculo.ajustes;
  const sinAgotar = useMemo(() => (api && pCalculo ? totalSinAgotar(filtradas, api.meses, pCalculo, ajustesCalculo) : undefined), [api, pCalculo, ajustesCalculo, filtradas]);
  const kpis = useMemo(
    () => kpisDe(filtradas, { anio, soloPiden: url.soloPiden, minLlegada: url.minLlegada, totalSinAgotar: sinAgotar }),
    [filtradas, anio, url.soloPiden, url.minLlegada, sinAgotar]
  );
  const hayTemporadaVisible = useMemo(() => filtradas.some((c) => c.rango !== null), [filtradas]);
  const visibles = useMemo(() => soloLasQuePiden(filtradas, url.soloPiden, url.minLlegada), [filtradas, url.soloPiden, url.minLlegada]);
  const columnasGrafico = useMemo(() => (api && ix ? sugeridoPorGrupo(filtradas, api.meses, ix) : []), [api, ix, filtradas]);
  const claveVista = `${claveUrl}|${api?.base ?? ""}`;
  const n = limite.clave === claveVista ? limite.n : PAGINA;
  const conAgrupar = url.agrupar.length > 0;
  const { agrupar, orden } = url;
  // Sin agrupación se pintan `n` filas: `agruparFilas` ordena TODAS antes de cortar y el Total suma todas las visibles (QA 4).
  const filasTabla = useMemo(
    () =>
      api && ix
        ? agruparFilas(visibles, { niveles: agrupar, catalogo: api.catalogo, orden, ix, abierto: (clave, d) => abiertos[clave] ?? d, limite: conAgrupar ? undefined : n })
        : [],
    [api, visibles, agrupar, orden, ix, abiertos, conAgrupar, n]
  );
  const opciones = useMemo(() => (api ? opcionesFiltros(api, { genero, mundo }) : { generos: [], mundos: [], lineas: [], agrupaciones: [] }), [api, genero, mundo]);

  const parametrosIx = useMemo(() => (api && p && ix ? parametrosConIndices(p, ix, api.base) : null), [api, p, ix]);
  // 08l2: el bloque de temporada del Excel (R43): «Agotar» efectivo (apagado con horizonte corto), los fines, el objetivo y los inicios del Flujo.
  const parametrosExcel = useMemo(
    () =>
      parametrosIx && api && p?.temporada
        ? {
            ...parametrosIx,
            temporada: {
              agotar: seAgotan(api, p.temporada),
              fin_verano: p.temporada.fin_verano,
              fin_invierno: p.temporada.fin_invierno,
              objetivo_fuera: p.temporada.objetivo_fuera,
              inicio_verano: api.temporadas.verano.desde_mes,
              inicio_invierno: api.temporadas.invierno.desde_mes,
            },
          }
        : parametrosIx,
    [parametrosIx, api, p]
  );
  const abierta = useMemo(() => calculadaDe(calculo.calculadas, url.nl), [calculo.calculadas, url.nl]);
  const ajusteAbierta = useMemo(() => (api && abierta ? ajusteDeFila(ajustes, abierta.fila.clave, api.meses) : undefined), [api, abierta, ajustes]);
  const filtrosFlujo = aFlujo({ mio: alcance === "mias" ? true : url.mio, genero, mundo, linea, agrupacion, senal: null, incluyeSinOc: url.incluyeSinOc });

  async function descargarExcel() {
    if (!api || !parametrosExcel) return;
    setArmando(true);
    setAvisoExcel(null);
    let llegadas: LlegadasApi | null = null;
    let sinDetalle: string | null = null;
    try {
      llegadas = await cliente.get<LlegadasApi>(urlLlegadasExcel({ genero, mundo, linea, agrupacion }, alcance === "mias"));
    } catch (e) {
      sinDetalle = mensajeError(e);
    }
    try {
      const fecha = fechaLima(new Date());
      const { sinColores } = await descargarExcelNecesidades({
        gmlams: gmlamsExcel(filtradas, ajustes, api.meses),
        catalogo: api.catalogo,
        meses: api.meses,
        extra: api.extra,
        parametros: parametrosExcel,
        fecha,
        filtros: textoFiltrosExcel({ genero, mundo, linea, agrupacion, grupos, decisiones, q, temporadas }, { catalogo: api.catalogo, mias: alcance === "mias", anio }),
        llegadas,
      });
      const nombre = nombreArchivoNecesidades(parametrosExcel.objetivo, parametrosExcel.reposicion, fecha);
      if (sinColores) setAvisoExcel({ tono: "aviso", texto: AVISO_SIN_COLORES });
      else if (sinDetalle !== null) setAvisoExcel({ tono: "aviso", texto: `Excel descargado (${nombre}), sin el detalle de las compras: ${sinDetalle}` });
      else setAvisoExcel({ tono: "exito", texto: `Excel descargado (${nombre}) con las líneas que pasan los filtros.` });
    } catch (e) {
      setAvisoExcel({ tono: "alerta", texto: `No se pudo armar el Excel: ${mensajeError(e)}` });
    } finally {
      setArmando(false);
    }
  }

  const alternar = (clave: string, abierto: boolean) => setAbiertos((a) => ({ ...a, [clave]: abierto }));
  const cambiarFiltros = (c: CambiosFiltros, modo: "push" | "replace") => cambiar(c, modo);
  const cambiarCalculo = (c: CambiosCalculo, modo: "push" | "replace") => {
    setMensaje(null);
    cambiar(c, modo);
  };
  const validar = (c: CambiosCalculo) => (api ? resolverParametros({ ...urlAjustada(), ...c }, api).errores : {});
  const restablecer = () => cambiar({ objetivo: null, reposicion: null, desde: null, hasta: null, primer_mes: null, base: null, agotar: true, fin_ver: null, fin_inv: null, obj_fuera: null }, "push");
  const elegirNivel = (k: 0 | 1, v: string) => {
    const nivel = v === "" ? null : (v as NivelAgrupacion);
    const primero = k === 0 ? nivel : (url.agrupar[0] ?? null);
    const segundo = k === 1 ? nivel : (url.agrupar[1] ?? null);
    const niveles = [primero, primero === null ? null : segundo].filter((x, i, xs): x is NivelAgrupacion => x !== null && xs.indexOf(x) === i);
    setAbiertos({});
    cambiar({ agrupar: niveles }, "push");
  };
  async function guardado(vigente: VersionPredeterminadosApi) {
    setDialogo(false);
    setMensaje(`Predeterminados guardados (versión ${vigente.version}). Así abrirá la pantalla para todos.`);
    await lectura.recargar();
  }

  const codigo = lectura.codigo;
  const sinDatos = api === null;
  const planifica = puedeVerRuta(rol, "/planificacion/proyeccion");
  const vigentesBase = api?.base ?? url.base ?? "decidido_o_propuesto";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">{TITULO_NECESIDADES}</h1>
        <IntroPantalla pantalla="compras.necesidades" resumen="Qué hay que comprar para mantener cada línea entre el punto de reposición y el IMI objetivo.">
          Huecos y el Flujo sugieren con otra regla (no bajar de IMI 4 a 12 meses): las cifras no tienen por qué coincidir. El IMI de esta pantalla es a 3
          meses: el stock al cierre del mes dividido por el promedio de venta de los tres meses siguientes. Cuando una línea queda por debajo del punto de
          reposición dentro de la ventana, se sugiere una llegada ese mes para volver al objetivo. El sistema calcula y avisa; qué comprar lo decides tú.
        </IntroPantalla>
        {api && (
          <p className="mt-1 text-xs text-tinta-suave">
            Venta de la proyección «{api.proyeccion.nombre}»{api.proyeccion.es_viva ? "" : " (no es la viva)"} · stock de {mesLargoAnio(api.k_prima)} · horizonte hasta {mesLargoAnio(api.meses[api.meses.length - 1] ?? api.k_prima)}
          </p>
        )}
      </div>
        {api && (
          // Mientras arma, `aria-disabled` y no `disabled`: el botón conserva el foco (un botón deshabilitado lo tira a <body>).
          <Button
            variante="secundario"
            onClick={() => {
              if (!armando) void descargarExcel();
            }}
            disabled={filtradas.length === 0 || !parametrosIx}
            aria-disabled={armando || undefined}
            aria-busy={armando || undefined}
          >
            {armando ? "Armando el Excel…" : "Descargar Excel"}
          </Button>
        )}
      </div>

      {avisoExcel && (
        <Alert tono={avisoExcel.tono} onCerrar={() => setAvisoExcel(null)}>
          {avisoExcel.texto}
        </Alert>
      )}
      {mensaje && (
        <Alert tono="exito" onCerrar={() => setMensaje(null)}>
          {mensaje}
        </Alert>
      )}
      {lectura.error && !(sinDatos && (codigo === "sin_proyeccion" || codigo === "sin_mes")) && (
        <Alert onCerrar={() => lectura.setError(null)} onReintentar={() => void lectura.recargar()}>
          {lectura.error}
        </Alert>
      )}
      {api?.avisos
        .filter((a) => a.codigo === "descuadre_flujo")
        .map((a) => (
          <Alert key={a.codigo} tono="aviso">
            {a.mensaje}
          </Alert>
        ))}
      <AvisosFiltros avisos={avisos.textos} onCerrar={(a) => setAvisos((v) => ({ ...v, textos: v.textos.filter((x) => x !== a) }))} />

      {sinDatos && lectura.cargando && <EsqueletoTabla columnas={8} etiqueta="Calculando las necesidades…" />}
      {sinDatos && codigo === "sin_proyeccion" && (
        <EmptyState titulo="No hay proyección para calcular" detalle={lectura.error ?? undefined}>
          {planifica && (
            <Link href="/planificacion/proyeccion" className="text-sm font-medium text-marca-oscura underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
              Ir a Proyección
            </Link>
          )}
        </EmptyState>
      )}
      {sinDatos && codigo === "sin_mes" && <EmptyState titulo="El último mes de Venta y stock no está publicado" detalle={lectura.error ?? undefined} />}

      {api && res && p && ix && (
        <>
          <BarraParametros
            pedidos={res.pedidos}
            base={vigentesBase}
            incluyeSinOc={url.incluyeSinOc}
            meses={api.meses}
            errores={res.errores}
            validar={validar}
            onCambiar={cambiarCalculo}
            ultimoValido={res.vigentes ? null : textoUltimoValido(p)}
            abierto={barraAbierta ?? ancha}
            onAlternar={(a) => setBarraAbierta(a)}
            predeterminados={api.predeterminados}
            difiere={difiereDePredeterminados({ ...res.pedidos, base: vigentesBase, temporada: res.temporada }, res.porDefecto, res.temporadaPorDefecto)}
            onRestablecer={restablecer}
            puedeGuardar={puedeGuardar}
            onGuardar={() => setDialogo(true)}
            temporada={{ valores: res.temporada, temporadas: api.temporadas, aviso: avisoTemporada(api, res.temporada) }}
          />

          <div aria-live="polite" className="-my-2.5 text-sm text-tinta-suave">
            {recalculando ? TEXTO_RECALCULANDO : ""}
          </div>

          <div className={`space-y-5${recalculando ? " opacity-60" : ""}`} aria-busy={recalculando ? "true" : undefined}>
            <KpisNecesidades kpis={kpis} anio={anio} />
            <GraficoSugerido columnas={columnasGrafico} />

            <FiltrosNecesidades valores={{ ...url, linea }} opciones={opciones} anio={anio} onCambiar={cambiarFiltros} />

            <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
              <div className="w-full max-w-xs">
                <label className="mb-1 block text-sm font-medium text-tinta" htmlFor="buscar-necesidades">
                  Buscar línea
                </label>
                <CampoBusqueda id="buscar-necesidades" valor={textoBuscado} onCambiar={buscar} onBorrar={borrarBusqueda} placeholder="Línea, mundo, agrupación o género" />
              </div>
              <FiltroAlcance ofrece={ofrece} alcance={alcance} etiquetaMias="Mis líneas" etiquetaTodas="Todas" onCambiar={(mio) => cambiar({ mio }, "push")} />
              <Switch checked={url.soloPiden} onChange={(soloPiden) => cambiar({ soloPiden }, "push")} label="Solo las que piden" className="tactil:min-h-11" />
              <div className="flex flex-wrap gap-3">
                <Field label="Agrupar por" className="w-36">
                  <Select value={url.agrupar[0] ?? ""} onChange={(e) => elegirNivel(0, e.target.value)} className="h-9">
                    <option value="">Sin agrupar</option>
                    {NIVELES_AGRUPACION.map((nv) => (
                      <option key={nv} value={nv}>
                        {ETIQUETA_NIVEL[nv]}
                      </option>
                    ))}
                  </Select>
                </Field>
                {conAgrupar && (
                  <Field label="Luego por" className="w-36">
                    <Select value={url.agrupar[1] ?? ""} onChange={(e) => elegirNivel(1, e.target.value)} className="h-9">
                      <option value="">Nada más</option>
                      {NIVELES_AGRUPACION.filter((nv) => nv !== url.agrupar[0]).map((nv) => (
                        <option key={nv} value={nv}>
                          {ETIQUETA_NIVEL[nv]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </div>
              <p className="text-xs text-tinta-suave" aria-live="polite">
                {plural(visibles.length, "línea", "líneas")}
                {visibles.length !== filtradas.length ? ` de ${formatearNumero(filtradas.length)}` : ""}
                {alcance === "mias" ? " · solo mías" : ""}
              </p>
            </div>

            <LeyendaBandas parametros={p} conTemporada={hayTemporadaVisible} />

            {(() => {
              const vacio =
                filtradas.length === 0 ? (
                  <EmptyState
                    titulo="Ninguna línea con estos filtros"
                    detalle={alcance === "mias" ? "«Mis líneas» muestra solo las combinaciones género-mundo de las que eres responsable; prueba con «Todas»." : "Prueba quitando algún filtro o la búsqueda."}
                  >
                    {alcance === "mias" && (
                      <Button variante="secundario" tamano="sm" onClick={() => cambiar({ mio: false }, "push")}>
                        Ver todas
                      </Button>
                    )}
                  </EmptyState>
                ) : (
                  <EmptyState titulo="Ninguna línea pide compras con estos parámetros" detalle="«Solo las que piden» oculta las que no necesitan ninguna llegada en la ventana.">
                    <Button variante="secundario" tamano="sm" onClick={() => cambiar({ soloPiden: false }, "push")}>
                      Mostrar todas las líneas
                    </Button>
                  </EmptyState>
                );
              if (visibles.length === 0) return vacio;
              return ancha ? (
                <TablaNecesidades
                  filas={filasTabla}
                  meses={api.meses.slice(ix.iDesde, ix.iHasta + 1)}
                  iDesde={ix.iDesde}
                  kPrima={api.k_prima}
                  anio={anio}
                  parametros={p}
                  minLlegada={url.minLlegada}
                  orden={url.orden}
                  onOrdenar={(clave) => cambiar({ orden: siguienteOrden(url.orden, clave) }, "replace")}
                  onAlternar={alternar}
                  onAbrir={abrirPanel}
                  vacio={vacio}
                />
              ) : (
                <TarjetasNecesidades filas={filasTabla} meses={api.meses} ix={ix} anio={anio} parametros={p} minLlegada={url.minLlegada} onAlternar={alternar} onAbrir={abrirPanel} vacio={vacio} />
              );
            })()}
            {!conAgrupar && visibles.length > n && (
              <div className="flex justify-center">
                <Button variante="secundario" onClick={() => setLimite({ clave: claveVista, n: n + PAGINA })}>
                  Mostrar más ({formatearNumero(visibles.length - n)} restantes)
                </Button>
              </div>
            )}
          </div>

          {api.avisos.some((a) => a.codigo !== "descuadre_flujo") && (
            <details className="rounded-lg border border-borde bg-superficie">
              <summary className="cursor-pointer rounded-lg px-4 py-2.5 text-sm font-medium text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11">
                Avisos del cálculo ({api.avisos.filter((a) => a.codigo !== "descuadre_flujo").length})
              </summary>
              <ul className="list-disc space-y-1 border-t border-borde px-8 py-3 text-sm text-tinta-suave">
                {api.avisos
                  .filter((a) => a.codigo !== "descuadre_flujo")
                  .map((a) => (
                    <li key={a.codigo}>{a.mensaje}</li>
                  ))}
              </ul>
            </details>
          )}

          {abierta && parametrosIx && (
            <PanelFlujo
              key={abierta.fila.clave}
              fila={abierta.fila}
              catalogo={api.catalogo}
              meses={api.meses}
              extra={api.extra}
              parametros={parametrosIx}
              resultado={abierta.r}
              ajuste={ajusteAbierta}
              onAjustar={(mes, u) => fijar(abierta.fila.clave, mes, u)}
              onQuitarAjustes={() => {
                quitar(abierta.fila.clave);
                quitarCorreccion(abierta.fila.clave);
              }}
              rol={rol}
              laminaId={api.laminas?.[abierta.fila.gml_id] ?? null}
              filtrosFlujo={filtrosFlujo}
              onCerrar={cerrarPanel}
              focoAlCerrar={() => document.querySelector<HTMLElement>(`[data-abrir-nl="${CSS.escape(abierta.fila.clave)}"]`)}
              temporada={
                p.temporada
                  ? {
                      calculada: abierta,
                      valores: p.temporada,
                      temporadas: api.temporadas,
                      horizonteCorto: avisoTemporada(api, p.temporada) !== null,
                      correccion: correccionDe(correcciones, abierta.fila.clave) ?? null,
                      onCorregir: (t) => fijarCorreccion(abierta.fila.clave, t),
                    }
                  : undefined
              }
            />
          )}

          {dialogo && res && (
            <DialogoPredeterminados
              valores={{ ...res.pedidos, base: vigentesBase }}
              temporada={res.temporada}
              mesActual={api.mes_actual}
              version={api.predeterminados.version}
              onGuardado={(v) => void guardado(v)}
              onCerrar={() => setDialogo(false)}
            />
          )}
        </>
      )}
    </div>
  );
}

/** La leyenda visible de las bandas con los rangos efectivos (§4.5.1): el color nunca va solo. */
function LeyendaBandas({ parametros, conTemporada = false }: { parametros: { objetivo: number; reposicion: number }; conTemporada?: boolean }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-tinta-suave">IMI a 3 meses de cierre</p>
      <ul aria-label="Bandas del IMI a 3 meses" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta">
        {leyendaBandas(parametros).map((b) => (
          <li key={b.banda} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`num inline-flex min-w-7 justify-center rounded px-1 py-0.5 ${CLASE_BANDA_NECESIDAD[b.banda]}`}>
              {GLIFO_BANDA_NECESIDAD[b.banda] || "●"}
            </span>
            <span>
              {b.nombre}: <span className="num">{b.rango}</span>
            </span>
          </li>
        ))}
        {conTemporada &&
          LEYENDA_TEMPORADA.map((l) => (
            <li key={l.clave} className="inline-flex items-center gap-1.5">
              <span className="text-tinta-suave">{l.nombre}:</span>
              <span>{l.nota}</span>
            </li>
          ))}
        <li className="inline-flex items-center gap-1.5 text-tinta-suave">«2.9 → 6.0»: IMI antes y después de la llegada sugerida</li>
      </ul>
    </div>
  );
}
