"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { api } from "@/lib/api-client";
import { useArbol } from "@/lib/arbol/use-arbol";
import { puedeEditarMaestros, puedeSerResponsableGm, veSoloSusGmEnLlegadas, type Rol } from "@/lib/auth/roles";
import { NOMBRE_ARCHIVO_FLUJO } from "@/lib/flujo/excel";
import { IMI_MAX, IMI_MIN } from "@/lib/flujo/tipos";
import type { ConciliacionApi, FlujoApi } from "@/lib/flujo/tipos-api";
import { urlConciliacion, urlFlujo, useAccion, useConciliacion, useFilaFlujo, useFlujo, useHuecos } from "@/lib/flujo/use-flujo";
import type { AgrupacionMarcaFila } from "@/lib/marcas/tipos-api";
import { useMisCombinaciones } from "@/lib/responsables/use-mis-combinaciones";
import { useAgrupacionesMarca } from "@/lib/compras/use-compras";
import { useTextoDiferido } from "@/lib/use-texto-diferido";
import { mensajeError, plural } from "@/lib/formato";
import { Alert } from "@/components/ui/alert";
import { BotonVolver } from "@/components/ui/boton-volver";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { ChipFiltro } from "@/components/ui/chip-filtro";
import { CampoBusqueda } from "@/components/ui/campo-busqueda";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { AvisoLlegadasVencidas } from "@/components/compras/aviso-llegadas";
import { AvisosFlujo } from "@/components/compras/avisos-flujo";
import { BandasOrigenProyeccion, LineaOrigenProyeccion } from "@/components/compras/origen-proyeccion";
import { AvisoDireccion } from "@/components/direccion/aviso-direccion";
import { BarraFiltrosFlujo, ID_BARRA_FLUJO } from "@/components/compras/barra-filtros-flujo";
import { AvisosFiltros, BotonQuitarFiltros } from "@/components/compras/barra-filtros";
import {
  acortarVolver,
  alcanceInicial,
  gmAjeno,
  hayFiltrosAparteDelAlcance,
  necesitaCombinaciones,
  nombreEnCatalogo,
  quitarFiltros,
  TEXTO_VACIO_FLUJO,
  textoGmAjeno,
} from "@/components/compras/filtros-compartidos";
import { descargarFlujo } from "@/components/compras/descarga";
import { DetalleFila } from "@/components/compras/detalle-fila";
import { DialogoParametros } from "@/components/compras/dialogo-parametros";
import { mesLargo } from "@/components/compras/formato";
import { ListaFilas } from "@/components/compras/lista-filas";
import { columnasTotales, filasMatrizTotales } from "@/components/compras/matriz";
import { PestanaConciliacion } from "@/components/compras/pestana-conciliacion";
import { TablaMatriz } from "@/components/compras/tabla-matriz";
import { TotalesGrupo } from "@/components/compras/totales-grupo";
import { LlegadasGrupo } from "@/components/compras/llegadas-grupo";
import { botonComprar, hrefComprar } from "@/components/compras/vista-hueco-compra";
import {
  ARIA_EXCEL_TOTALES,
  catalogoFlujoLeido,
  consultaFlujo,
  descripcionTotales,
  filaConModo,
  filasDeLista,
  filtrarPorTexto,
  filtroExcelFlujo,
  filtrosConciliacion,
  filtrosFlujo,
  grupoLlegadasAbierto,
  hrefHuecosDesdeFlujo,
  llegadasAlCerrar,
  mesesConciliables,
  nodosDeArbol,
  opcionesArbol,
  ordenarLista,
  ORDEN_INICIAL,
  parametrosLlegadasGml,
  resolverUrlFlujo,
  siguienteOrden,
  soloLasQueCambiaron,
  type ClaveOrden,
  type FilaDeLista,
  type ParametrosFlujo,
  type Pestana,
} from "@/components/compras/vista-flujo";
import { EsqueletoTabla } from "@/components/ui/esqueleto";

const PAGINA = 60;

type Mensaje = { tono: "exito" | "info" | "alerta"; texto: string };


/** Sin lectura de agrupaciones todavía (identidad estable para los `useMemo`). */
const SIN_AGRUPACIONES: readonly AgrupacionMarcaFila[] = [];
/**
 * Pantalla /compras/flujo (Flujo mensual, M8; ficha 08 §4.3 y §4.3b). Dos pestañas: **Flujo** (la lista de filas con sus totales y, al
 * abrir una, su flujo mes a mes con IMI, saldo por comprar y exceso) y **Conciliación** (los ingresos de los meses cerrados frente a las
 * recepciones registradas, de solo lectura desde 08e: lo vencido se cierra o reprograma en Viajes y embarques › Por cerrar). La pestaña,
 * los filtros, la fila abierta, el mes conciliado y, en la lista, el orden y el texto buscado (informe de UX, M6) viven en la URL. Todos
 * los roles leen; los Parámetros son de admin y planner (la API los exige con `requirePlanner`), igual que la alerta de llegadas vencidas. El sistema calcula y avisa; qué comprar lo decide la persona.
 *
 * UX 3 (§3.1 a §4.4): `mio` de tres estados y la regla de inicio común: el comprador y el gerente con GM abren en «Mis líneas» y, sin `mio`
 * en la URL, la lista espera a `useMisCombinaciones` antes de pedir el flujo (admin y planner no esperan). La línea fuera de cascada se quita
 * solo con el árbol leído con éxito; un id que el árbol no tiene se conserva (405). «Huecos» lleva los filtros que tocan (§3.2).
 */
export function FlujoPanel({ rol, perfilId }: { rol: Rol; perfilId: string }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const puedeEscribir = puedeEditarMaestros(rol);

  const arbol = useArbol(false);
  // UX 6 (§3.3.3): las agrupaciones salen de la caché de catálogos; el adaptador deja `datos: []` mientras no hay lectura, como `useColeccion`.
  const agrupacionesCatalogo = useAgrupacionesMarca();
  const agrupaciones = { ...agrupacionesCatalogo, datos: agrupacionesCatalogo.datos ?? SIN_AGRUPACIONES };
  const nodos = useMemo(() => nodosDeArbol(arbol.arbol), [arbol.arbol]);
  const opcionesAgrupacion = useMemo(() => agrupaciones.datos.filter((a) => a.activo).map((a) => ({ id: a.id, nombre: a.nombre })), [agrupaciones.datos]);

  // §3.1.4 (405): se normaliza solo con el árbol leído con éxito (mientras carga o tras un error, los ids de la URL van tal cual). En el Flujo
  // solo se quita la línea que no cuelga del género y el mundo elegidos; un id que el árbol no tiene se conserva.
  const { arbol: arbolLeido, error: errorArbol } = arbol;
  const catalogo = useMemo(() => catalogoFlujoLeido(arbolLeido, errorArbol, opcionesAgrupacion), [arbolLeido, errorArbol, opcionesAgrupacion]);
  // «…» solo mientras se espera la lectura: tras un error, un id ausente se muestra como «(sin filas en esta pantalla)» (§3.1.4).
  const cargandoCatalogos = { arbol: arbolLeido === null && errorArbol === null, agrupaciones: agrupaciones.cargando && agrupaciones.error === null };

  // §4.2: «Mis líneas» para comprador y gerente con GM (pregunta 3). Sin `mio` en la URL (o con `mio=1`) se espera a sus combinaciones antes
  // de pedir la lista, para no leer dos veces el flujo, que es la lectura más pesada de Compras. Admin y planner nunca esperan.
  const mis = useMisCombinaciones({ id: perfilId, rol });
  // La URL reescrita (línea fuera de cascada) lleva `mio` solo si la pantalla ofrece el alcance (o todavía no se sabe): como `irA`.
  // UX 6 (§3.3.3): la línea solo se quita con un árbol `alDia` (no con uno guardado fuera de su frescura que se está releyendo).
  const resuelta = resolverUrlFlujo((k) => search.get(k), arbol.alDia ? catalogo : null, { ofreceAlcance: puedeSerResponsableGm(rol) && (mis.cargando || mis.combinaciones.length > 0) });
  const { parametros } = resuelta;
  const esperando = mis.cargando && (necesitaCombinaciones(rol, parametros.mio) || parametros.mio === true);
  const { alcance, ofrece } = alcanceInicial(rol, mis.combinaciones.length, parametros.mio);

  const enLista = parametros.pestana === "flujo" && parametros.fila === null;
  const lista = useFlujo(filtrosFlujo(parametros, alcance), enLista && !esperando);
  // Fuera de la lista (detalle o conciliación) la cabecera sale de Huecos, que trae los mismos `datos` en 0,4 MB en vez de la lista completa.
  const cabecera = useHuecos(1, !enLista);
  // 08j: el detalle se calcula con el modo de «Incluir compras sin OC» de la URL.
  const detalle = useFilaFlujo(filaConModo(parametros));
  const conciliacion = useConciliacion(filtrosConciliacion(parametros, alcance), parametros.pestana === "conciliacion" && !esperando);
  const accion = useAccion();

  // La línea fuera de cascada se quita de la URL UNA vez (`replaceState`), y su aviso sobrevive a la reescritura.
  const reescribir = resuelta.reescribir;
  useEffect(() => {
    if (reescribir === null) return;
    window.history.replaceState(null, "", reescribir === "" ? pathname : `${pathname}?${reescribir}`);
  }, [reescribir, pathname]);
  const claveUrl = search.toString();
  const [avisos, setAvisos] = useState<{ clave: string; textos: readonly string[] }>({ clave: "", textos: [] });
  if (resuelta.avisos.length > 0 && avisos.clave !== claveUrl) setAvisos({ clave: claveUrl, textos: resuelta.avisos });

  const [paginado, setPaginado] = useState<{ clave: string; limite: number }>({ clave: "", limite: PAGINA });
  const [dialogoParametros, setDialogoParametros] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);

  const irA = (siguiente: ParametrosFlujo, modo: "push" | "replace") => {
    const q = consultaFlujo(siguiente, { ofreceAlcance: ofrece || esperando });
    const url = q === "" ? pathname : `${pathname}?${q}`;
    if (modo === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  };
  const cambiar = (c: Partial<ParametrosFlujo>) => irA({ ...parametros, ...c }, "replace");
  const cambiarPestana = (p: Pestana) => irA({ ...parametros, pestana: p, fila: null }, "push");
  // El texto se ve al instante y llega a la URL (y al filtro) tras una pausa al teclear (informe de UX, M10).
  // La «×» del campo (pedido de Javier, 2026-12-12) vacía el texto y la `q` de la URL al instante; «Quitar filtros» no toca la búsqueda.
  const [textoBuscado, buscar, borrarBusqueda] = useTextoDiferido(parametros.q, (q) => cambiar({ q }));

  const datos = (enLista ? lista.datos?.datos : cabecera.datos?.datos) ?? null;
  const rango = { imi_min: datos?.parametros.imi_min ?? IMI_MIN, imi_max: datos?.parametros.imi_max ?? IMI_MAX, meses_tarjeta: datos?.parametros.meses_tarjeta ?? 6 };

  const opciones = opcionesArbol(nodos, parametros);

  const filasLista = useMemo<FilaDeLista[]>(() => (lista.datos ? filasDeLista(lista.datos.filas, lista.datos.catalogo) : []), [lista.datos]);
  const { q: texto, orden } = parametros;
  // 07k §4.4: «Solo lo que cambió» desde la foto de referencia (filtro de la pantalla sobre la lista ya leída; solo con la viva y algo que cambió).
  const [soloCambio, setSoloCambio] = useState(false);
  const hayCambios = useMemo(() => filasLista.some((f) => (f.fila.cambio_vs_foto_u ?? 0) !== 0), [filasLista]);
  const filtrarCambio = soloCambio && hayCambios;
  const visibles = useMemo(() => ordenarLista(filtrarPorTexto(filtrarCambio ? soloLasQueCambiaron(filasLista) : filasLista, texto), orden), [filasLista, texto, orden, filtrarCambio]);
  // Lo que deja la lista igual: abrir una fila, cambiar la historia del detalle o elegir llegadas no reinicia «Mostrar más».
  const conAlcance = { ...parametros, mio: alcance === "mias" };
  const claveFiltros = `${consultaFlujo({ ...conAlcance, fila: null, historia: 3, llegadas: null })}${filtrarCambio ? "|c" : ""}`;
  // Los filtros que van al servidor (sin texto ni orden): la sección de llegadas no se vuelve a pedir al buscar u ordenar.
  const claveServidor = consultaFlujo({ ...conAlcance, fila: null, historia: 3, llegadas: null, q: "", orden: ORDEN_INICIAL });
  const limite = paginado.clave === claveFiltros ? paginado.limite : PAGINA;

  // 08h §4.5: las llegadas del grupo elegido en los totales (`?llegadas=`) o del que dejan los filtros (se abre sola). Decisión 297 (ficha 16
  // §4.4): para el comprador no se abre sola si ninguna fila de la lista es de sus GM (llega desde Inicio a una línea ajena o no tiene GM).
  const soloSusGm = veSoloSusGmEnLlegadas(rol);
  const llegadasAbiertas = grupoLlegadasAbierto(parametros, filasLista, soloSusGm);
  const hrefLlegadasGml = detalle.datos ? `${pathname}?${consultaFlujo(parametrosLlegadasGml(parametros, detalle.datos, nodos))}` : undefined;

  // 08i: «Comprar» de la cabecera de la fila, con el saldo que calculó el servidor con `meses_tarjeta` (no una suma en el navegador) y
  // «Volver al hueco» a esta misma URL (la fila abierta). Espera a la cabecera para no armar el enlace con unos meses por defecto.
  const consultaActual = consultaFlujo(parametros, { ofreceAlcance: ofrece });
  // §3.2.2 punto 6: si la URL del Flujo no cabe en `volver`, se acorta; si aun así no cabe, no se escribe (vuelve a la fila).
  const volver = acortarVolver(consultaActual, "/compras/flujo") ?? "";
  const comprar =
    detalle.datos && datos
      ? {
          href: hrefComprar(detalle.datos, {
            meses: datos.parametros.meses_tarjeta,
            saldo: detalle.datos.resumen.saldo_n_meses,
            mes: detalle.datos.resumen.primer_mes_falta,
            volver,
            // 08j: el recuadro del hueco lee la fila con el mismo modo con que se vio.
            incluyeSinOc: detalle.datos.incluye_sin_oc,
          }),
          tono: botonComprar(rol, detalle.datos.mia, detalle.datos.resumen.senal).tono,
        }
      : null;

  const enlaceFila = (f: FilaDeLista) => `${pathname}?${consultaFlujo({ ...parametros, fila: { gml_id: f.fila.gml_id, equivalencia_id: f.fila.equivalencia_id, agrupacion_marca_id: f.fila.agrupacion_marca_id } })}`;

  const consultaLista = consultaFlujo({ ...parametros, fila: null });
  const hrefLista = consultaLista === "" ? pathname : `${pathname}?${consultaLista}`;

  const ordenar = (clave: ClaveOrden) => cambiar({ orden: siguienteOrden(orden, clave) });

  // §3.2: «Huecos» lleva los compartidos y la señal (`quiebre` → `falta`); desde Conciliación, ni su `solo` ni la agrupación.
  const hrefHuecos = hrefHuecosDesdeFlujo(parametros);
  const hayFiltrosBarra = hayFiltrosAparteDelAlcance("flujo", parametros);
  const quitar = () => cambiar({ ...quitarFiltros("flujo", parametros), llegadas: null });
  // §3.1.1: con «Mis líneas» y un GM que no es suyo, el vacío lo dice con el nombre del GM.
  const nombreGenero = nombreEnCatalogo(catalogo?.generos, parametros.genero);
  const nombreMundo = nombreEnCatalogo(catalogo?.mundos, parametros.mundo);
  const detalleVacio =
    alcance === "mias"
      ? gmAjeno(parametros, alcance, mis.combinaciones) && nombreGenero && nombreMundo
        ? textoGmAjeno(nombreGenero, nombreMundo)
        : "«Mis líneas» muestra solo las combinaciones género-mundo de las que eres responsable; prueba con «Todas»."
      : "Prueba quitando algún filtro.";

  const errorCarga = (enLista ? lista.error : cabecera.error) ?? detalle.error ?? conciliacion.error ?? arbol.error ?? agrupaciones.error;
  const limpiarErrores = () => {
    lista.setError(null);
    cabecera.setError(null);
    detalle.setError(null);
    conciliacion.setError(null);
    arbol.setError(null);
    agrupaciones.setError(null);
  };
  const reintentar = () => {
    limpiarErrores();
    void Promise.all([recargarTodo(), arbol.recargar(), agrupaciones.recargar()]);
  };

  const periodoConciliado = parametros.periodo ?? conciliacion.datos?.periodo ?? datos?.k_prima ?? "";
  // Si el mes elegido falla (p. ej. no está publicado), no se deja a la vista la tabla de otro mes bajo el selector del nuevo.
  const conciliacionVisible = conciliacion.error !== null && conciliacion.datos?.periodo !== periodoConciliado ? null : conciliacion.datos;
  const mesesParaConciliar = datos ? mesesConciliables(datos.k_prima) : periodoConciliado ? [periodoConciliado] : [];

  async function recargarTodo() {
    await Promise.all([lista.recargar(), cabecera.recargar(), conciliacion.recargar(), detalle.recargar()]);
  }

  /**
   * Excel (ficha 08 §4.3): `FLUJO`, `SALDO`, `PARAMETROS` y `FILTROS` con los filtros de pantalla, más `CONCILIACION` del mes que se mira. Parte
   * de lo que la pantalla ya leyó; lo que no está abierto (la lista, si se mira el detalle o la conciliación; la conciliación, si se mira la
   * lista) se lee ahora con los mismos filtros, por las mismas rutas.
   */
  async function exportar() {
    if (datos === null) return;
    setMensaje(null);
    accion.limpiar();
    setExportando(true);
    const r = await accion.ejecutar(async () => {
      const flujo = lista.datos ?? (await api.get<FlujoApi>(urlFlujo(filtrosFlujo(parametros, alcance))));
      let conc: ConciliacionApi | null = null;
      let sinConciliacion: string | null = null;
      if (parametros.pestana === "conciliacion") conc = conciliacionVisible;
      else {
        try {
          conc = await api.get<ConciliacionApi>(urlConciliacion(filtrosConciliacion(parametros, alcance)));
        } catch (e) {
          sinConciliacion = mensajeError(e);
        }
      }
      await descargarFlujo({ flujo, conciliacion: conc, filtro: filtroExcelFlujo(parametros, alcance) });
      return sinConciliacion;
    });
    setExportando(false);
    if (!r.ok) return;
    setMensaje(
      r.valor === null
        ? { tono: "exito", texto: `Excel descargado (${NOMBRE_ARCHIVO_FLUJO}) con los filtros que ves.` }
        : { tono: "alerta", texto: `Excel descargado (${NOMBRE_ARCHIVO_FLUJO}), pero sin la hoja de conciliación: ${r.valor}` }
    );
  }

  async function parametrosGuardados() {
    setDialogoParametros(false);
    setMensaje({ tono: "exito", texto: "Parámetros guardados. El flujo se recalculó con los valores nuevos." });
    await recargarTodo();
  }

  const cargandoLista = enLista && !esperando && lista.cargando && !lista.datos;
  const sinCerrada = errorCarga !== null && datos === null;
  // 08j (decisión 472): el «Excel» de la cabecera y el de la tarjeta de totales se desactivan con las mismas condiciones.
  const excelDesactivado = exportando || esperando || (enLista && lista.cargando) || (parametros.pestana === "conciliacion" && conciliacion.cargando);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Flujo mensual</h1>
          <p className="mt-1 text-sm text-tinta-suave">
            Para cada fila, mes a mes: la demanda proyectada, lo que llega, el stock de la cadena y el IMI (meses de inventario) resultante, con el saldo que debe llegar para no bajar del mínimo y el
            exceso sobre el máximo. El sistema calcula y avisa; qué comprar, cuánto y cuándo lo decides tú.
          </p>
          {datos && datos.proyeccion && (
            // 07k §4.4: la línea de origen (de qué proyección sale la demanda), con enlace a Proyección solo para quien planifica.
            <LineaOrigenProyeccion origen={datos.proyeccion} planifica={puedeEscribir}>
              {` · stock de ${mesLargo(datos.k_prima)} · horizonte hasta ${mesLargo(datos.horizonte.hasta)} · IMI objetivo ${datos.parametros.imi_min}–${datos.parametros.imi_max}`}
            </LineaOrigenProyeccion>
          )}
          {datos && !datos.proyeccion && (
            <p className="mt-1 text-xs text-tinta-suave">
              Proyección cerrada «{datos.cerrada.nombre}» · datos hasta {mesLargo(datos.k_prima)} (el stock es el de ese mes) · horizonte hasta {mesLargo(datos.horizonte.hasta)} · IMI objetivo{" "}
              {datos.parametros.imi_min}–{datos.parametros.imi_max}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <EnlaceBoton href={hrefHuecos} variante="secundario">
            Huecos
          </EnlaceBoton>
          {datos && (
            <Button
              variante="secundario"
              onClick={() => void exportar()}
              disabled={excelDesactivado}
              title="Descarga el flujo con los filtros que ves, en Excel"
            >
              {exportando ? "Preparando Excel…" : "Excel"}
            </Button>
          )}
          {puedeEscribir && datos && (
            <Button variante="secundario" onClick={() => setDialogoParametros(true)}>
              Parámetros
            </Button>
          )}
        </div>
      </div>

      {mensaje && (
        <Alert tono={mensaje.tono} onCerrar={() => setMensaje(null)}>
          {mensaje.texto}
        </Alert>
      )}
      {errorCarga && (
        <Alert onCerrar={limpiarErrores} onReintentar={reintentar}>
          {errorCarga}
          {sinCerrada && puedeEscribir && (
            <>
              {" "}
              <Link href="/planificacion/proyeccion" className="underline underline-offset-2">
                Ir a Proyección
              </Link>
            </>
          )}
        </Alert>
      )}
      {accion.error && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      <AvisosFiltros avisos={avisos.textos} onCerrar={(a) => setAvisos((v) => ({ ...v, textos: v.textos.filter((x) => x !== a) }))} />

      {datos?.proyeccion && <BandasOrigenProyeccion origen={datos.proyeccion} planifica={puedeEscribir} />}
      {datos && <AvisosFlujo datos={datos} enlaceProyeccion={puedeEscribir} />}
      {/* M14 (§4.11): aprobación de dirección de la cerrada que usa el flujo. Solo admin y planner (el comprador no ve datos de aprobación); no cambia lo que el flujo calcula ni lo que muestra. */}
      {puedeEscribir && datos && <AvisoDireccion paraCompras contexto="flujo" />}
      {/* 08e §5.1: llegadas vencidas sin cerrar ni reprogramar (admin y planner); reemplaza al aviso «Por confirmar». */}
      {puedeEscribir && <AvisoLlegadasVencidas />}

      <Tabs
        activa={parametros.pestana}
        onCambiar={cambiarPestana}
        idBase="flujo"
        etiqueta="Secciones del flujo de compras"
        items={[
          { id: "flujo", label: "Flujo" },
          { id: "conciliacion", label: "Conciliación" },
        ]}
      />

      <TabPanel idBase="flujo" activa={parametros.pestana} className="space-y-5">
        {parametros.pestana === "flujo" && parametros.fila === null && (
          <div className="space-y-4">
            {/* Cambiar un filtro suelta el grupo de llegadas elegido: puede no estar en lo filtrado (si los filtros dejan uno solo, se abre solo). */}
            <BarraFiltrosFlujo
              parametros={parametros}
              alcance={alcance}
              ofrece={ofrece}
              generos={opciones.generos}
              mundos={opciones.mundos}
              lineas={opciones.lineas}
              agrupaciones={opcionesAgrupacion}
              cargando={cargandoCatalogos}
              onCambiar={(c) => cambiar({ ...c, llegadas: null })}
            />
            {enLista && esperando && <EsqueletoTabla columnas={8} etiqueta="Cargando…" />}
            {cargandoLista && <EsqueletoTabla columnas={8} etiqueta="Calculando el flujo…" />}
            {lista.datos && (
              <>
                <Card
                  titulo="Total de las filas mostradas"
                  descripcion={descripcionTotales(lista.datos.datos.incluye_sin_oc)}
                  acciones={
                    // 08j (decisión 472): la misma `exportar()` de la cabecera, más a mano en el celular.
                    <Button variante="secundario" tamano="sm" onClick={() => void exportar()} disabled={excelDesactivado} aria-label={ARIA_EXCEL_TOTALES}>
                      {exportando ? "Preparando Excel…" : "Excel"}
                    </Button>
                  }
                >
                  <TablaMatriz
                    columnas={columnasTotales(lista.datos.datos.periodos)}
                    filas={filasMatrizTotales(lista.datos.totales, columnasTotales(lista.datos.datos.periodos), { imiMin: rango.imi_min, imiMax: rango.imi_max, incluyeSinOc: lista.datos.datos.incluye_sin_oc })}
                    titulo="Totales del flujo de las filas mostradas"
                  />
                </Card>
                <TotalesGrupo
                  filas={filasLista}
                  rango={rango}
                  meses={rango.meses_tarjeta}
                  incluyeSinOc={lista.datos.datos.incluye_sin_oc}
                  elegido={llegadasAbiertas?.grupo ?? null}
                  onElegir={(grupo) => irA({ ...parametros, llegadas: grupo }, "push")}
                />
                {llegadasAbiertas && (
                  <LlegadasGrupo
                    key={`${llegadasAbiertas.grupo}|${claveServidor}`}
                    grupo={llegadasAbiertas.grupo}
                    nombre={llegadasAbiertas.nombre}
                    filtros={filtrosFlujo(parametros, alcance)}
                    automatica={parametros.llegadas === null}
                    onCerrar={() => cambiar({ llegadas: llegadasAlCerrar(parametros, filasLista, soloSusGm) })}
                  />
                )}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="w-full max-w-xs">
                    <label className="mb-1 block text-sm font-medium text-tinta" htmlFor="buscar-fila">
                      Buscar fila
                    </label>
                    <CampoBusqueda id="buscar-fila" valor={textoBuscado} onCambiar={buscar} onBorrar={borrarBusqueda} placeholder="Género, mundo, línea o agrupación" />
                  </div>
                  {hayCambios && (
                    <ChipFiltro activo={soloCambio} onCambiar={setSoloCambio}>
                      Solo lo que cambió
                    </ChipFiltro>
                  )}
                  <p className="text-xs text-tinta-suave" aria-live="polite">
                    {plural(visibles.length, "fila", "filas")}
                    {visibles.length !== filasLista.length ? ` de ${filasLista.length}` : ""} · el saldo es el de los próximos {rango.meses_tarjeta} meses{lista.cargando ? " · actualizando…" : ""}
                  </p>
                </div>
                {filasLista.length === 0 ? (
                  <EmptyState titulo={hayFiltrosBarra || alcance === "mias" ? TEXTO_VACIO_FLUJO : "Ninguna fila con estos filtros"} detalle={detalleVacio}>
                    {alcance === "mias" && (
                      <Button variante="secundario" tamano="sm" onClick={() => cambiar({ mio: false, llegadas: null })}>
                        Ver todas
                      </Button>
                    )}
                    {/* El botón desaparece al quitar: el foco va al primer control de la barra, como hace el «Quitar filtros» del pie. */}
                    <BotonQuitarFiltros hay={hayFiltrosBarra} onQuitar={quitar} idBarra={ID_BARRA_FLUJO} />
                  </EmptyState>
                ) : (
                  <>
                    <ListaFilas
                      filas={visibles.slice(0, limite)}
                      parametros={rango}
                      orden={orden}
                      onOrdenar={ordenar}
                      enlace={enlaceFila}
                      cargando={lista.cargando && !lista.datos}
                      fotoReferencia={lista.datos.datos.proyeccion?.foto_referencia ?? null}
                      fuente={lista.datos.datos.proyeccion?.fuente ?? null}
                      incluyeSinOc={lista.datos.datos.incluye_sin_oc}
                    />
                    {visibles.length > limite && (
                      <div className="flex justify-center">
                        <Button variante="secundario" onClick={() => setPaginado({ clave: claveFiltros, limite: limite + PAGINA })}>
                          Mostrar más ({visibles.length - limite} restantes)
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {parametros.pestana === "flujo" && parametros.fila !== null && (
          <div className="space-y-4">
            <BotonVolver href={hrefLista}>Volver a la lista</BotonVolver>
            {detalle.cargando && !detalle.datos && <p className="py-8 text-center text-sm text-tinta-suave">Cargando la fila…</p>}
            {detalle.datos && (
              <DetalleFila
                detalle={detalle.datos}
                parametros={{ imi_min: rango.imi_min, imi_max: rango.imi_max }}
                historia={parametros.historia}
                onHistoria={(n) => cambiar({ historia: n })}
                hrefLlegadasGml={hrefLlegadasGml}
                fotoReferencia={datos?.proyeccion?.foto_referencia ?? null}
                fuente={datos?.proyeccion?.fuente ?? null}
                hrefComprar={comprar?.href}
                tonoComprar={comprar?.tono}
              />
            )}
          </div>
        )}

        {parametros.pestana === "conciliacion" && (
          <div className="space-y-4">
            <BarraFiltrosFlujo
              parametros={parametros}
              alcance={alcance}
              ofrece={ofrece}
              generos={opciones.generos}
              mundos={opciones.mundos}
              lineas={opciones.lineas}
              agrupaciones={opcionesAgrupacion}
              cargando={cargandoCatalogos}
              onCambiar={cambiar}
            />
            <PestanaConciliacion
              datos={conciliacionVisible}
              cargando={conciliacion.cargando || esperando}
              periodo={periodoConciliado}
              meses={mesesParaConciliar}
              onPeriodo={(m) => cambiar({ periodo: m })}
            />
          </div>
        )}
      </TabPanel>

      {dialogoParametros && datos && <DialogoParametros parametros={datos.parametros} onGuardado={() => void parametrosGuardados()} onCerrar={() => setDialogoParametros(false)} />}
    </div>
  );
}
