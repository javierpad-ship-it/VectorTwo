"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { api } from "@/lib/api-client";
import { useColeccion } from "@/lib/use-coleccion";
import type { CurvaVigenteApi } from "@/lib/curvas/tipos-api";
import type { AgrupacionEstacionalidadFila } from "@/lib/estacionalidad/tipos-api";
import type { AgrupacionMarcaFila } from "@/lib/marcas/tipos-api";
import type { IndiceLineaApi, NodoMatrizApi, ProyeccionApi, RespuestaLineasApi } from "@/lib/proyeccion/tipos-api";
import type { RespuestaProyeccionConVivaApi } from "@/lib/proyeccion/tipos-viva";
import { ACCION_URL_AVANZAR_CORTE } from "@/lib/proyeccion/salud-destino";
import { ACCION_URL_ABRIR_ANIO, anioNuevoDisponible, proyeccionDeUrl } from "@/lib/proyeccion/cambio-de-anio-vista";
import { BarraAnioNuevo } from "@/components/proyeccion/barra-anio-nuevo";
import { fechaLima, mesCorto, type DestinoChip } from "@/lib/proyeccion/viva-vista";
import { leerAvisoPrevioMesa } from "@/components/mesa/lectura-pendientes";
import { avisoMesaDe, type AvisoMesaProyeccionApi } from "@/components/mesa/vista-pendientes";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { AbrirAnioModal } from "./abrir-anio-modal";
import { AntesDeProyectar } from "./antes-de-proyectar";
import { AprobacionTab } from "./aprobacion-tab";
import { ArchivarModal } from "./archivar-modal";
import { leerParametrosAprobacion } from "./aprobacion-vista";
import { CabeceraProyeccion } from "./cabecera-proyeccion";
import { BandaSoloLectura, CabeceraViva } from "./cabecera-viva";
import { CerrarModal } from "./cerrar-modal";
import { CrecimientosTab } from "./crecimientos-tab";
import { AlertaError, Cargando } from "./comunes";
import { FactoresTab } from "./factores-tab";
import { FormularioProyeccion } from "./formulario-proyeccion";
import { LineaTab } from "./linea-tab";
import { MatrizTab } from "./matriz-tab";
import { MensualTab } from "./mensual-tab";
import { PropuestaIaTab } from "./propuesta-ia-tab";
import { claveGmValida } from "./propuesta-ia-vista";
import type { DestinoLinea } from "./gm-ia-detalle";
import { TiendasTab } from "./tiendas-tab";
import { leerAvanceProyeccion, rutaProyeccion, useAccion, useLectura, useSondeo } from "./use-proyeccion";
import {
  conAvance,
  decidirTrasError,
  estadoSeguimiento,
  intervaloSondeo,
  recargarTrasSondeo,
  releerCompletaTrasFallos,
  confirmarTrasCorte,
  TEXTO_RECALCULADA,
  TEXTO_SIGUE_EN_SERVIDOR,
  TEXTO_TERMINO_SIN_GUARDAR,
  type AvanceVivo,
  type SeguimientoCalculo,
} from "./avance-calculo-vista";
import { clavePorTiendaValida } from "./venta-por-tienda-vista";
import { AvanzarCorteModal, GuardarFotoModal } from "./viva-modales";
import { HistorialPanel } from "./historial-panel";
import { aplicarCambiosUrl, CLAVES_FILTRO, leerFiltro, leerLoteUrl, pestanaVisibleDe, pestanasVisibles, PROPUESTA_IA_VISIBLE, puedeEditar, type FiltroVista, type Pestana } from "./vista";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

const SIN_INDICE: IndiceLineaApi[] = [];
const ID = /^[0-9A-Za-z-]{1,64}$/;
const idONulo = (v: string | null) => (v !== null && ID.test(v) ? v : null);

type Dialogo = { tipo: "nueva"; copiarDe?: string } | { tipo: "parametros" } | { tipo: "cerrar" } | { tipo: "archivar" } | { tipo: "avanzar_corte" } | { tipo: "foto" } | { tipo: "abrir_anio" } | { tipo: "historial" } | null;

/**
 * La proyección que se abre sola ANTES del paso a la proyección viva (modo de transición): la que está en trabajo (la más reciente) o, si no hay,
 * la cerrada más reciente. Con viva no se usa: se abre siempre la viva (07k §4.1).
 */
function proyeccionPorDefecto(lista: readonly ProyeccionApi[]): ProyeccionApi | null {
  const masReciente = (xs: readonly ProyeccionApi[]) => [...xs].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
  return masReciente(lista.filter((p) => p.estado === "en_trabajo")) ?? masReciente(lista.filter((p) => p.estado === "cerrada")) ?? masReciente(lista) ?? null;
}

/**
 * Pantalla /planificacion/proyeccion (M7). Proyección anual de unidades del año en curso y del siguiente, por GML ×
 * agrupación de marca. Ocho pestañas en el orden de trabajo: Factores del Niño · Tiendas nuevas y cierres · Crecimientos
 * (resumen de solo lectura de los crecimientos aprobados, 06d) · Propuesta IA (07e: la propuesta razonada de la IA por género × mundo) · Por línea (Parte 1) · Aprobación (07g: lo que bloquea el cierre, en bloque y con traza) · Matriz (Parte 2) · Mensual (Parte 3, solo lectura). Todo el estado de la vista vive en la URL
 * (`?proyeccion=&pestana=&genero=&mundo=&linea=&temporada=&agrupacion_estacionalidad=&agrupacion_marca=&solo=&fila=&tienda=`):
 * recargar o compartir el enlace reabre la misma vista y cambiar de pestaña conserva el recorte. Admin y planner tienen las
 * mismas acciones; el comprador no entra (menú y página). En bloque solo se aprueba desde «Aprobación» (07g): por línea se decide una cifra a la vez.
 *
 * 07k (E1): con la proyección VIVA (`GET /api/proyeccion` → `viva`) hay una sola pantalla, sin selector: abre siempre la viva, con su cabecera
 * (avanzar el corte, cambios desde la foto, salud en cinco chips, «Guardar foto» y «Fotos») y sin «Nueva proyección», «Copiar», «Cerrar»,
 * «Archivar» ni «Eliminar». `?foto=<id>` abre una foto en solo lectura (y `?proyeccion=<id>`, una del archivo anterior), con «Volver a la viva».
 * Antes del paso (`viva = null`) la pantalla es la de siempre, con «Cerrar» y «Archivar» (decisión de construcción: 410 solo con viva; la API los
 * rechaza con `410 retirada` solo cuando ya hay viva).
 *
 * 07k E2a: «Historial» en la cabecera de la viva (y en la banda de una foto) abre el panel de eventos de solo lectura; `?lote=<id>` (con
 * `pestana=aprobacion`) abre ese lote en «Ver lote» de Aprobación, que es a donde lleva «Ir a su deshacer» (decisión 439).
 */
export function ProyeccionPanel({ esAdmin = false }: { esAdmin?: boolean } = {}) {
  const params = useSearchParams();
  const pathname = usePathname();
  const idUrl = idONulo(params.get("proyeccion"));
  // 07k: una foto abierta en solo lectura (las fotos no vienen en la lista: se leen por id).
  const fotoUrl = idONulo(params.get("foto"));
  const pestanaUrl = params.get("pestana");
  // «Propuesta IA» oculta (`PROPUESTA_IA_VISIBLE`): un enlace viejo con `pestana=ia` abre «Por línea».
  const pestana: Pestana = pestanaVisibleDe(pestanaUrl);
  const filtro = useMemo(() => leerFiltro(params), [params]);
  // 07g: lo propio de la pestaña «Aprobación» (año, modo, GM y filtros); género, mundo, línea y marca son los filtros compartidos de arriba.
  const parametrosAprobacion = useMemo(() => leerParametrosAprobacion(params), [params]);
  const filaId = idONulo(params.get("fila"));
  const tiendaId = idONulo(params.get("tienda"));
  // 0.15.0 (07e): el GM abierto en «Propuesta IA» (`<genero_id>.<mundo_id>`).
  const gmIaUrl = params.get("gm_ia");
  const gmIa = claveGmValida(gmIaUrl) ? gmIaUrl : null;
  // 07f: el conjunto abierto en «Ver por tienda» de Crecimientos (`<genero_id>.<mundo_id>` o `resto`); se borra al cambiar de pestaña o de proyección.
  const porTiendaUrl = params.get("por_tienda");
  const porTienda = clavePorTiendaValida(porTiendaUrl) ? porTiendaUrl : null;
  // 07k E2a (decisión 439): el lote que «Ir a su deshacer» del Historial abre en «Ver lote» de Aprobación (`?lote=`; un id que no exista se ignora).
  const loteUrl = leerLoteUrl(params);

  const estado = useLectura<RespuestaProyeccionConVivaApi>("/api/proyeccion");
  const lista = useMemo(() => estado.datos?.proyecciones ?? [], [estado.datos]);
  // 07k: la viva (null antes del paso). Con viva se abre siempre ella, salvo una foto (`?foto=`) o una del archivo anterior (`?proyeccion=`).
  // E3 (QA): con viva, `?proyeccion=` no abre la del año nuevo en preparación (en trabajo, sin es_viva): es de solo lectura y se ve en «Abrir …».
  const viva = estado.datos?.viva ?? null;
  const idElegido = fotoUrl ?? proyeccionDeUrl(idUrl, lista, viva) ?? viva?.id ?? proyeccionPorDefecto(lista)?.id ?? null;
  const actual = useLectura<ProyeccionApi>(idElegido ? rutaProyeccion(idElegido) : null);
  const lineas = useLectura<RespuestaLineasApi>(idElegido ? `${rutaProyeccion(idElegido)}/lineas` : null);
  const estacionalidad = useColeccion<AgrupacionEstacionalidadFila>("/api/agrupaciones-estacionalidad");
  const marcas = useColeccion<AgrupacionMarcaFila>("/api/agrupaciones-marca");
  // 06c: cuántas curvas vigentes de M6 son del usuario (no se marcan obsoletas: la línea informativa de «Antes de proyectar»).
  const curvasVigentes = useColeccion<CurvaVigenteApi>("/api/curvas/vigentes");
  const curvasUsuario = useMemo(() => curvasVigentes.datos.filter((c) => c.origen_curva === "usuario").length, [curvasVigentes.datos]);

  const accion = useAccion();
  const [calculandoLocal, setCalculandoLocal] = useState(false);
  // El recálculo pedido desde esta pantalla (para la barra y para no dar un error falso si el `POST` se corta con la pantalla apagada).
  const [seguimiento, setSeguimiento] = useState<SeguimientoCalculo | null>(null);
  // Mientras se calcula, la lectura ligera del avance (`GET …/avance`) se monta sobre la última lectura completa de la proyección. `generacion`
  // descarta una lectura ligera que llegue después de una recarga completa (ya traería datos viejos).
  const [avanceVivo, setAvanceVivo] = useState<AvanceVivo | null>(null);
  const generacion = useRef(0);
  // Lecturas ligeras fallidas seguidas: la completa (pesada, compite con el cálculo) solo cada 3 (`releerCompletaTrasFallos`).
  const fallosLigera = useRef(0);
  // 07k: `?accion=avanzar_corte` (el `enlace` del chip «Al día» desde Inicio o M14) abre «Actualizar con la venta hasta …» al entrar; el modal
  // pide confirmar, así que el enlace nunca escribe solo. Se lee una vez, al montar (sin efecto).
  // 07k E3: `?accion=abrir_anio` (la barra «Año nuevo» de Inicio) abre «Abrir Y–Y+1»; el modal pide la vista previa y la casilla antes de abrir.
  const [dialogo, setDialogo] = useState<Dialogo>(() => {
    const a = params.get("accion");
    return a === ACCION_URL_AVANZAR_CORTE ? { tipo: "avanzar_corte" } : a === ACCION_URL_ABRIR_ANIO ? { tipo: "abrir_anio" } : null;
  });
  const [aviso, setAviso] = useState<string | null>(null);
  // 07j E2: «N láminas aprobadas no están escritas en esta proyección» tras Cerrar o Archivar (aviso, no bloqueo; ámbar y aparte del éxito).
  const [avisoMesa, setAvisoMesa] = useState<string | null>(null);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  // La fecha de Lima para «hoy 20:12» (una vez por montaje: la pantalla no se queda abierta de un día para otro sin recargar).
  const [hoy] = useState(() => fechaLima(new Date()));

  const proyeccionLeida = actual.datos;
  const proyeccion = useMemo(() => conAvance(proyeccionLeida, avanceVivo), [proyeccionLeida, avanceVivo]);
  // 07k: mirando la viva (su cabecera y sus chips) o algo de solo lectura con la viva de fondo (una foto o el archivo anterior).
  const enLaViva = viva !== null && idElegido === viva.id;
  const conVivaDeFondo = viva !== null && !enLaViva;
  // 07k E3: el año nuevo que ya se puede abrir (enero publicado), o null. La barra se ve con la viva o con una foto abierta.
  const cambioDeAnio = estado.datos?.cambio_de_anio ?? null;
  const anioNuevo = viva ? anioNuevoDisponible(cambioDeAnio) : null;
  // La pestaña de la URL se respeta desde el primer render (sin parpadeo de otra pestaña); solo si ya se supo que no hay
  // ninguna proyección se cae a Factores del Niño, la única que no la necesita.
  const sinProyeccion = estado.datos !== null && idElegido === null;
  const pestanaVisible: Pestana = sinProyeccion ? "factores" : pestana;
  const indice = lineas.datos?.indice_lineas ?? SIN_INDICE;
  // Con la viva de fondo (una foto o el archivo anterior) nada se edita, aunque llegara una en trabajo: solo la viva se escribe.
  // En qué va el recálculo propio según la última lectura (`enviando`, `en_servidor`, `termino_bien`, `termino_sin_guardar`).
  const fase = estadoSeguimiento(seguimiento, proyeccion);
  const editable = puedeEditar(proyeccion, calculandoLocal) && !conVivaDeFondo;
  const optsEstacionalidad = useMemo(() => estacionalidad.datos.filter((a) => a.activo).map((a) => ({ id: a.id, nombre: a.nombre })), [estacionalidad.datos]);
  const optsMarca = useMemo(() => marcas.datos.filter((a) => a.activo).map((a) => ({ id: a.id, nombre: a.nombre })), [marcas.datos]);
  const nombresAgrupacion = useMemo(() => new Map(estacionalidad.datos.map((a) => [a.id, a.nombre] as const)), [estacionalidad.datos]);

  // Una recarga completa deja atrás la lectura ligera del avance: la proyección completa ya trae lo del cálculo.
  const recargarTodo = useCallback(async () => {
    const g = ++generacion.current;
    await Promise.all([estado.recargar(), actual.recargar(), lineas.recargar()]);
    if (g === generacion.current) setAvanceVivo(null);
  }, [estado, actual, lineas]);

  // Mientras se calcula se lee SOLO el avance (`GET …/avance`, una consulta a `proyecciones`) y mueve la barra de la cabecera: cada 2 s con el
  // recálculo propio en curso (o el propio que siguió en el servidor tras cortarse el pedido) y cada 5 s si calcula otra sesión. Cuando muestra
  // que terminó (o que cambió `calculado_at`), UNA recarga completa: la proyección, la lista y las líneas. Si la lectura ligera falla, se relee
  // la proyección completa cada 3 fallos seguidos, que muestra su error con «Reintentar». Con el seguimiento `sin_confirmar` (el `POST` y la
  // relectura fallaron), la primera lectura ligera que responde decide si sigue, si terminó bien o si el error era cierto.
  const cadaMs = intervaloSondeo({
    calculandoLocal,
    calculandoServidor: Boolean(proyeccion?.calculando),
    siguePorServidor: fase === "en_servidor",
    verificando: fase === "sin_confirmar",
  });
  const sondear = useCallback(async () => {
    if (idElegido === null) return;
    const g = generacion.current;
    const datos = await leerAvanceProyeccion(idElegido);
    if (g !== generacion.current) return;
    if (datos === null) {
      fallosLigera.current += 1;
      if (releerCompletaTrasFallos(fallosLigera.current)) await actual.recargar();
      return;
    }
    fallosLigera.current = 0;
    if (seguimiento?.fase === "sin_confirmar" && seguimiento.proyeccionId === idElegido) {
      const c = confirmarTrasCorte(datos, seguimiento.calculadoAtAntes);
      if (c === "sigue_en_servidor") {
        accion.limpiar();
        setSeguimiento({ ...seguimiento, fase: "en_servidor" });
        setAvanceVivo({ proyeccionId: idElegido, datos });
      } else if (c === "termino_bien") {
        accion.limpiar();
        setSeguimiento(null);
        setAviso(TEXTO_RECALCULADA);
        await recargarTodo();
      } else {
        // No calcula ni cambió nada: el error del `POST` era cierto y se queda a la vista.
        setSeguimiento(null);
      }
      return;
    }
    setAvanceVivo({ proyeccionId: idElegido, datos });
    // Contra la proyección MOSTRADA (con la ligera anterior encima): tras un `POST` cortado, la completa es la de antes del cálculo.
    if (recargarTrasSondeo({ id: idElegido, ...datos }, proyeccion, { calculandoLocal, seguimiento })) await recargarTodo();
  }, [idElegido, actual, accion, proyeccion, calculandoLocal, seguimiento, recargarTodo]);
  useSondeo(cadaMs !== null, sondear, cadaMs ?? undefined);

  // 07k E2b: un deshacer desde el Historial cambia cifras de cualquier pestaña, que lee lo suyo por su cuenta. Se relee lo de arriba y la pestaña
  // abierta se vuelve a montar (la `key` de su panel), así lee de nuevo; filtros, línea y fila siguen en la URL.
  const [vueltaPestana, setVueltaPestana] = useState(0);
  const recargarTrasDeshacer = useCallback(async () => {
    setVueltaPestana((n) => n + 1);
    await recargarTodo();
  }, [recargarTodo]);

  /** Cambia la URL sin recargar la página (`pushState` para ir a otro lugar; `replaceState` para filtros). */
  const cambiarUrl = useCallback(
    (cambios: Record<string, string | null>, modo: "push" | "replace" = "push") => {
      const q = aplicarCambiosUrl(window.location.search, cambios);
      const url = q ? `${pathname}?${q}` : pathname;
      if (modo === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [pathname]
  );

  function elegirProyeccion(id: string) {
    cambiarUrl({ proyeccion: id, foto: null, fila: null, tienda: null, gm_ia: null, por_tienda: null });
  }

  /** 07k: deja la foto o la proyección del archivo anterior y vuelve a la viva (o, sin viva, a la que se abre sola). */
  function volverALaViva() {
    cambiarUrl({ proyeccion: null, foto: null, fila: null, tienda: null, gm_ia: null, por_tienda: null });
  }

  /** 07k: a dónde lleva un chip de salud (pestaña de la misma pantalla, avanzar el corte o recalcular; la mesa es un enlace). */
  function irADestinoChip(d: DestinoChip) {
    if (d.tipo === "pestana") cambiarPestana(d.pestana);
    else if (d.tipo === "accion" && d.accion === "avanzar_corte") setDialogo({ tipo: "avanzar_corte" });
    else if (d.tipo === "accion") void recalcular();
  }

  function cambiarPestana(p: Pestana) {
    cambiarUrl({ pestana: p, fila: null, tienda: null, por_tienda: null, lote: null });
  }

  const cambiarFiltro = useCallback(
    (cambios: Partial<FiltroVista>) => {
      const url: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(cambios)) url[k] = v ?? null;
      // Cambiar de línea cierra el detalle de la fila abierta.
      if ("genero" in cambios || "mundo" in cambios || "linea" in cambios) url.fila = null;
      cambiarUrl(url, "replace");
    },
    [cambiarUrl]
  );

  function limpiarFiltro() {
    cambiarUrl(Object.fromEntries([...CLAVES_FILTRO.map((k) => [k, null] as const), ["fila", null] as const]), "replace");
  }

  /** Año y modo van al historial del navegador (Atrás los deshace); el resto de los filtros de la pestaña, no. */
  const cambiarParametrosAprobacion = useCallback(
    (cambios: Record<string, string | null>) => cambiarUrl(cambios, "anio" in cambios || "modo" in cambios ? "push" : "replace"),
    [cambiarUrl]
  );

  function limpiarAprobacion() {
    cambiarUrl({ genero: null, mundo: null, linea: null, agrupacion_marca: null, gm: null, fuertes: null, revision: null, conf: null, estado_ia: null, brecha: null }, "replace");
  }

  function irALinea(ids: NodoMatrizApi["ids"]) {
    cambiarUrl({ pestana: "linea", genero: ids.genero_id ?? null, mundo: ids.mundo_id ?? null, linea: ids.linea_id ?? null, fila: null, tienda: null });
  }

  function irALineaDeIa(d: DestinoLinea) {
    cambiarUrl({ pestana: "linea", genero: d.genero_id, mundo: d.mundo_id, linea: d.linea_id, fila: d.fila_id, tienda: null });
  }

  function irATiendas() {
    cambiarUrl({ pestana: "tiendas", fila: null });
  }

  function irATienda(id: string) {
    cambiarUrl({ pestana: "tiendas", fila: null, tienda: id });
  }

  async function recalcular() {
    if (!proyeccion || calculandoLocal) return;
    const id = proyeccion.id;
    const calculadoAtAntes = proyeccion.calculado_at;
    setAviso(null);
    fallosLigera.current = 0;
    setSeguimiento({ proyeccionId: id, calculadoAtAntes, fase: "enviando" });
    setCalculandoLocal(true);
    const r = await accion.ejecutar(() => api.post<ProyeccionApi>(`${rutaProyeccion(id)}/calcular`, {}));
    setCalculandoLocal(false);
    if (r.ok) {
      setSeguimiento(null);
      setAviso(TEXTO_RECALCULADA);
    } else {
      // El pedido se cortó (pantalla apagada, pestaña suspendida, red) o volvió un 502/504 del proxy: el servidor puede seguir calculando, o
      // haber terminado. Se vuelve a leer antes de dar el error por bueno.
      // Lectura ligera (`GET …/avance`): basta para decidir.
      const releida = await leerAvanceProyeccion(id);
      const decision = decidirTrasError(r.error, releida, calculadoAtAntes);
      if (decision === "sigue_en_servidor" && releida) {
        accion.limpiar();
        setSeguimiento({ proyeccionId: id, calculadoAtAntes, fase: "en_servidor" });
        // Sigue calculando: la barra sigue con lo leído y el sondeo; la recarga completa, al terminar.
        generacion.current++;
        setAvanceVivo({ proyeccionId: id, datos: releida });
        return;
      }
      if (decision === "sin_confirmar") {
        // El teléfono volvió sin red: el error del `POST` se ve, pero el seguimiento sigue y el sondeo decide cuando la lectura responda
        // (si el cálculo siguió o terminó bien, borra el error). No se recarga todo: sin red fallaría igual.
        setSeguimiento({ proyeccionId: id, calculadoAtAntes, fase: "sin_confirmar" });
        return;
      }
      if (decision === "termino_bien") {
        accion.limpiar();
        setSeguimiento(null);
        setAviso(TEXTO_RECALCULADA);
      } else {
        setSeguimiento(null);
      }
    }
    await recargarTodo();
  }

  /** Antes del paso a la viva (decisión de construcción: 410 solo con viva). Con viva no se ofrece: la API responde `410 retirada`. */
  async function archivar() {
    if (!proyeccion) return;
    // La cerrada es la única de su año: archivarla deja a M8 sin entrada, así que pide un diálogo propio y claro.
    if (proyeccion.estado === "cerrada") {
      setDialogo({ tipo: "archivar" });
      return;
    }
    // 07j E2: antes de confirmar, si quedan láminas aprobadas en la mesa sin escribir (aviso: si la lectura falla, se confirma sin él).
    const previo = await leerAvisoPrevioMesa(proyeccion.id);
    const textoMesa = previo ? ` Aviso: ${previo.texto}${previo.laminas ? ` (${previo.laminas})` : ""}` : "";
    const ok = await confirmar({
      titulo: `Archivar ${proyeccion.nombre}`,
      mensaje: `¿Archivar «${proyeccion.nombre}»? Quedará en solo lectura y dejará de ser una proyección de trabajo.${textoMesa}`,
      confirmar: "Archivar",
    });
    if (!ok) return;
    setAviso(null);
    setAvisoMesa(null);
    const r = await accion.ejecutar(() => api.post<ProyeccionApi & { aviso_mesa?: AvisoMesaProyeccionApi }>(`${rutaProyeccion(proyeccion.id)}/archivar`, {}));
    if (r.ok) {
      setAviso(`«${proyeccion.nombre}» quedó archivada.`);
      setAvisoMesa(avisoMesaDe(r.valor)?.mensaje ?? null);
    }
    await recargarTodo();
  }

  async function eliminar() {
    if (!proyeccion) return;
    const ok = await confirmar({
      titulo: `Eliminar ${proyeccion.nombre}`,
      mensaje: `¿Eliminar «${proyeccion.nombre}»? Solo se puede si no tiene decisiones ni aprobaciones de dirección. Esta acción no se puede deshacer.`,
      confirmar: "Eliminar",
    });
    if (!ok) return;
    setAviso(null);
    const r = await accion.ejecutar(() => api.delete(rutaProyeccion(proyeccion.id)));
    if (r.ok) {
      setAviso(`«${proyeccion.nombre}» se eliminó.`);
      cambiarUrl({ proyeccion: null, foto: null, fila: null, tienda: null, por_tienda: null });
    }
    await recargarTodo();
  }

  /** Un modal cerrado con «Cerrar» mientras su operación seguía en el servidor avisa aquí si al final falló (el error no se traga). */
  const falloTrasCerrar = (mensaje: string) => accion.setError({ mensaje, codigo: null });

  async function guardada(p: ProyeccionApi, mensaje: string) {
    setAviso(mensaje);
    await estado.recargar();
    cambiarUrl({ proyeccion: p.id, foto: null, fila: null, tienda: null, por_tienda: null });
    await Promise.all([actual.recargar(), lineas.recargar()]);
  }

  const perfiles = useMemo(() => {
    const conPerfil = lista.find((p) => (p.resumen?.perfiles_apertura?.length ?? 0) > 0);
    return conPerfil?.resumen?.perfiles_apertura ?? [];
  }, [lista]);

  const bloqueos = estado.datos?.prerrequisitos.bloquea.length ?? 0;
  const ordenadas = useMemo(
    () => [...lista].sort((a, b) => b.anio_en_curso - a.anio_en_curso || Number(b.estado === "en_trabajo") - Number(a.estado === "en_trabajo") || b.updated_at.localeCompare(a.updated_at)),
    [lista]
  );
  const etiquetaEstado = (e: ProyeccionApi["estado"]) => (e === "en_trabajo" ? "en trabajo" : e);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Proyección de unidades</h1>
          <IntroPantalla pantalla="planificacion.proyeccion" resumen="Las unidades del año en curso y del año siguiente completos, por género · mundo · línea · agrupación de marca.">
            El sistema propone con la curva de estacionalidad vigente; tú decides cada cifra, una por una en «Por línea» o, para lo que bloquea el cierre, en bloque desde «Aprobación». Las tiendas nuevas van antes que las líneas porque alimentan la base del año siguiente.
          </IntroPantalla>
        </div>
        {/* 07k: con la proyección viva no se crea otra (la API responde `409 una_sola_viva`): un momento se conserva con «Guardar foto». */}
        {estado.datos && viva === null && (
          <Button disabled={bloqueos > 0} title={bloqueos > 0 ? "Hay bloqueos en «Antes de proyectar»" : undefined} onClick={() => setDialogo({ tipo: "nueva" })}>
            Nueva proyección
          </Button>
        )}
      </div>

      {estado.error && <AlertaError error={estado.error} onCerrar={() => estado.setError(null)} onRecargar={() => void estado.recargar()} />}
      {accion.error && (
        <AlertaError
          error={accion.error}
          onCerrar={accion.limpiar}
          onRecalcular={() => void recalcular()}
          onRecargar={() => void recargarTodo()}
          onVolverALaViva={conVivaDeFondo ? volverALaViva : undefined}
          onGuardarFoto={viva ? () => setDialogo({ tipo: "foto" }) : undefined}
        />
      )}
      {aviso && (
        <Alert tono="exito" onCerrar={() => setAviso(null)}>
          {aviso}
        </Alert>
      )}
      {/* El recálculo propio que siguió en el servidor (o cuyo pedido todavía no respondió) y ya terminó: el mismo aviso que con el pedido normal. */}
      {!aviso && fase === "termino_bien" && (
        <Alert tono="exito" onCerrar={() => setSeguimiento(null)}>
          {TEXTO_RECALCULADA}
        </Alert>
      )}
      {fase === "termino_sin_guardar" && (
        <Alert tono="alerta" onCerrar={() => setSeguimiento(null)}>
          {TEXTO_TERMINO_SIN_GUARDAR}
        </Alert>
      )}
      {avisoMesa && (
        <Alert tono="aviso" onCerrar={() => setAvisoMesa(null)}>
          {avisoMesa}
        </Alert>
      )}
      {estado.cargando && !estado.datos && <Cargando />}

      {estado.datos && (
        <AntesDeProyectar datos={estado.datos.datos} prerrequisitos={estado.datos.prerrequisitos} abierta={ordenadas.length === 0 ? true : undefined} curvasUsuario={curvasUsuario} />
      )}

      {estado.datos && viva === null && ordenadas.length > 0 && (
        <div className="max-w-xl">
          <Field label="Proyección">
            <Select value={idElegido ?? ""} onChange={(e) => elegirProyeccion(e.target.value)}>
              {ordenadas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} · {p.anio_en_curso}–{p.anio_siguiente} · {etiquetaEstado(p.estado)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}

      {estado.datos && ordenadas.length === 0 && (
        <EmptyState titulo="Todavía no hay ninguna proyección" detalle="Crea la primera con la venta publicada hasta el último mes cerrado. Antes revisa «Antes de proyectar»: si algo bloquea, se corrige en Carga de venta y stock, Curvas de estacionalidad o Tiendas.">
          <Button disabled={bloqueos > 0} onClick={() => setDialogo({ tipo: "nueva" })}>
            Nueva proyección
          </Button>
        </EmptyState>
      )}

      {actual.error && (
        <>
          <AlertaError error={actual.error} onCerrar={() => actual.setError(null)} onRecargar={() => void actual.recargar()} />
          {(fotoUrl || conVivaDeFondo) && (
            <Button variante="secundario" onClick={volverALaViva}>
              Volver a la viva
            </Button>
          )}
        </>
      )}
      {/* 07k E3 (§4.1): «Ya se publicó enero de Y+1: abre la proyección Y+1–Y+2» con «Abrir Y+1–Y+2». */}
      {anioNuevo !== null && <BarraAnioNuevo anioNuevo={anioNuevo} onAbrir={() => setDialogo({ tipo: "abrir_anio" })} deshabilitado={accion.ocupado || calculandoLocal} />}
      {/* 07k: la viva, con su cabecera propia; una foto o el archivo anterior, con la banda gris de solo lectura. */}
      {enLaViva && viva && (
        <CabeceraViva
          viva={viva}
          calculando={Boolean(proyeccion?.calculando) || calculandoLocal}
          ocupado={accion.ocupado}
          hoy={hoy}
          onAvanzarCorte={() => setDialogo({ tipo: "avanzar_corte" })}
          onGuardarFoto={() => setDialogo({ tipo: "foto" })}
          onHistorial={() => setDialogo({ tipo: "historial" })}
          onDestinoChip={irADestinoChip}
        />
      )}
      {proyeccion && (conVivaDeFondo || (fotoUrl !== null && proyeccion.foto_motivo)) && <BandaSoloLectura proyeccion={proyeccion} onVolver={volverALaViva} onHistorial={proyeccion.foto_motivo ? () => setDialogo({ tipo: "historial" }) : undefined} />}
      {proyeccion && (
        <CabeceraProyeccion
          proyeccion={proyeccion}
          calculandoLocal={calculandoLocal && fase !== "termino_bien"}
          notaCalculo={fase === "en_servidor" ? TEXTO_SIGUE_EN_SERVIDOR : null}
          ocupado={accion.ocupado}
          onRecalcular={() => void recalcular()}
          onParametros={() => setDialogo({ tipo: "parametros" })}
          // 07k: sin viva (antes del paso) siguen «Cerrar», «Archivar», «Eliminar» (en trabajo) y «Copiar para seguir»; con viva, ninguno
          // (decisión de construcción: 410 solo con viva).
          onCerrar={viva === null && !proyeccion.foto_motivo ? () => setDialogo({ tipo: "cerrar" }) : undefined}
          onArchivar={viva === null && !proyeccion.foto_motivo ? () => void archivar() : undefined}
          onEliminar={viva === null && !proyeccion.es_viva && !proyeccion.foto_motivo ? () => void eliminar() : undefined}
          onCopiar={viva === null && !proyeccion.foto_motivo ? () => setDialogo({ tipo: "nueva", copiarDe: proyeccion.id }) : undefined}
          conSalud={enLaViva}
          factores={estado.datos?.factores}
        />
      )}

      <Tabs<Pestana>
        items={pestanasVisibles().map((p) => ({ id: p.id, label: p.etiqueta, disabled: p.id !== "factores" && sinProyeccion }))}
        activa={pestanaVisible}
        onCambiar={cambiarPestana}
        idBase="proyeccion"
        etiqueta="Vistas de la proyección"
      />

      <TabPanel key={vueltaPestana} idBase="proyeccion" activa={pestanaVisible} className="space-y-6">
        {lineas.error && proyeccion && pestana !== "factores" && <AlertaError error={`No se pudo leer el índice de líneas: ${lineas.error}`} onCerrar={() => lineas.setError(null)} onRecargar={() => void lineas.recargar()} />}
        {estacionalidad.error && <Alert onCerrar={() => estacionalidad.setError(null)}>No se pudieron cargar las agrupaciones de estacionalidad: {estacionalidad.error}</Alert>}
        {marcas.error && <Alert onCerrar={() => marcas.setError(null)}>No se pudieron cargar las agrupaciones de marca: {marcas.error}</Alert>}

        {pestanaVisible === "factores" && <FactoresTab puedeEditar onCambio={recargarTodo} />}

        {proyeccion && pestana === "tiendas" && <TiendasTab proyeccion={proyeccion} tiendaId={tiendaId} bloqueada={!editable} onCambio={recargarTodo} onRecalcular={() => void recalcular()} />}

        {proyeccion && pestana === "crecimientos" && (
          <CrecimientosTab proyeccion={proyeccion} bloqueada={!editable} porTienda={porTienda} onPorTienda={(clave) => cambiarUrl({ por_tienda: clave })} onCambio={recargarTodo} onRecalcular={recalcular} />
        )}

        {proyeccion && pestana === "ia" && PROPUESTA_IA_VISIBLE && (
          <PropuestaIaTab
            proyeccion={proyeccion}
            indice={indice}
            gmClave={gmIa}
            esAdmin={esAdmin}
            bloqueada={!editable}
            onGm={(clave) => cambiarUrl({ gm_ia: clave })}
            onIrALinea={irALineaDeIa}
            onIrAFactores={() => cambiarPestana("factores")}
          />
        )}

        {proyeccion && pestana === "linea" && (
          <LineaTab
            proyeccion={proyeccion}
            filtro={filtro}
            indice={indice}
            filaId={filaId}
            bloqueada={!editable}
            nombresAgrupacion={nombresAgrupacion}
            onFiltro={cambiarFiltro}
            onFila={(id) => cambiarUrl({ fila: id })}
            onIrATiendas={irATiendas}
            onIrATienda={irATienda}
            onCambio={recargarTodo}
            onRecalcular={() => void recalcular()}
          />
        )}

        {proyeccion && pestana === "aprobacion" && (
          <AprobacionTab
            proyeccion={proyeccion}
            filtro={filtro}
            indice={indice}
            agrupacionesMarca={optsMarca}
            parametros={parametrosAprobacion}
            loteUrl={loteUrl}
            onCerrarLote={() => cambiarUrl({ lote: null }, "replace")}
            bloqueada={!editable}
            onFiltro={cambiarFiltro}
            onParametros={cambiarParametrosAprobacion}
            onLimpiar={limpiarAprobacion}
            onCambio={recargarTodo}
            onRecalcular={() => void recalcular()}
            onIrAFactores={() => cambiarPestana("factores")}
            onIrACrecimientos={() => cambiarPestana("crecimientos")}
            onIrATiendas={irATiendas}
          />
        )}

        {proyeccion && pestana === "matriz" && (
          <MatrizTab
            proyeccion={proyeccion}
            filtro={filtro}
            indice={indice}
            agrupacionesEstacionalidad={optsEstacionalidad}
            agrupacionesMarca={optsMarca}
            onFiltro={cambiarFiltro}
            onLimpiar={limpiarFiltro}
            onIrALinea={irALinea}
            onIrATiendas={irATiendas}
          />
        )}

        {proyeccion && pestana === "mensual" && (
          <MensualTab proyeccion={proyeccion} filtro={filtro} indice={indice} agrupacionesEstacionalidad={optsEstacionalidad} agrupacionesMarca={optsMarca} onFiltro={cambiarFiltro} onLimpiar={limpiarFiltro} />
        )}

        {!proyeccion && pestanaVisible !== "factores" && !sinProyeccion && !actual.error && <Cargando texto={estado.datos ? "Leyendo la proyección…" : "Cargando…"} />}
      </TabPanel>

      {dialogo?.tipo === "nueva" && estado.datos && (
        <FormularioProyeccion
          estado={estado.datos}
          bloques={estado.datos.bloques_hoy}
          perfiles={perfiles}
          copiarDeInicial={dialogo.copiarDe}
          onCerrar={() => setDialogo(null)}
          onFalloTrasCerrar={falloTrasCerrar}
          onGuardada={(p) => guardada(p, `«${p.nombre}» creada y calculada.`)}
        />
      )}
      {dialogo?.tipo === "parametros" && estado.datos && proyeccion && (
        <FormularioProyeccion
          estado={estado.datos}
          proyeccion={proyeccion}
          bloques={proyeccion.bloques}
          perfiles={perfiles}
          onCerrar={() => setDialogo(null)}
          onFalloTrasCerrar={falloTrasCerrar}
          onIrACrecimientos={() => cambiarPestana("crecimientos")}
          onGuardada={async (p) => {
            setAviso("Parámetros guardados. Recalcula para que las cifras los usen.");
            await Promise.all([estado.recargar(), actual.recargar()]);
            return void p;
          }}
        />
      )}
      {/* Antes del paso a la viva (decisión de construcción: 410 solo con viva): cerrar y archivar como siempre. */}
      {dialogo?.tipo === "archivar" && viva === null && proyeccion && (
        <ArchivarModal
          proyeccion={proyeccion}
          onCerrar={() => setDialogo(null)}
          onFalloTrasCerrar={falloTrasCerrar}
          onArchivada={async (p) => {
            setAviso(`«${p.nombre}» quedó archivada. El año ${p.anio_en_curso} no tiene proyección cerrada.`);
            setAvisoMesa(avisoMesaDe(p)?.mensaje ?? null);
            await recargarTodo();
          }}
        />
      )}
      {dialogo?.tipo === "cerrar" && viva === null && proyeccion && (
        <CerrarModal
          proyeccion={proyeccion}
          onCerrar={() => setDialogo(null)}
          onFalloTrasCerrar={falloTrasCerrar}
          onCerrada={async (p) => {
            setAviso(`«${p.nombre}» quedó cerrada. Es solo lectura: Compras la leerá como único insumo de volumen.`);
            setAvisoMesa(avisoMesaDe(p)?.mensaje ?? null);
            await recargarTodo();
          }}
          onRecalcular={() => {
            setDialogo(null);
            void recalcular();
          }}
        />
      )}
      {dialogo?.tipo === "avanzar_corte" && viva && (
        <AvanzarCorteModal
          viva={viva}
          onCerrar={() => {
            setDialogo(null);
            if (params.get("accion") !== null) cambiarUrl({ accion: null }, "replace");
          }}
          onFalloTrasCerrar={falloTrasCerrar}
          onEnCurso={setCalculandoLocal}
          onAvanzada={async (p) => {
            setAviso(`La proyección ya tiene los datos hasta ${mesCorto(p.hasta_periodo)}. Lo decidido no cambió.`);
            await recargarTodo();
          }}
        />
      )}
      {dialogo?.tipo === "foto" && viva && (
        <GuardarFotoModal
          hoy={hoy}
          onCerrar={() => setDialogo(null)}
          onFalloTrasCerrar={falloTrasCerrar}
          onGuardada={(f) => setAviso(`La foto «${f.nombre}» quedó guardada. Está en Fotos, en solo lectura.`)}
        />
      )}
      {dialogo?.tipo === "abrir_anio" && viva && (
        <AbrirAnioModal
          anioViva={viva.anio_en_curso}
          anioNuevo={cambioDeAnio?.anio_nuevo ?? viva.anio_en_curso + 1}
          disponible={cambioDeAnio?.disponible === true}
          motivo={cambioDeAnio?.motivo ?? null}
          hayVistaPrevia={Boolean(cambioDeAnio?.en_preparacion_id)}
          onCerrar={() => {
            setDialogo(null);
            if (params.get("accion") !== null) cambiarUrl({ accion: null }, "replace");
          }}
          onRecargar={() => {
            setDialogo(null);
            if (params.get("accion") !== null) cambiarUrl({ accion: null }, "replace");
            void recargarTodo();
          }}
          onAbierto={async (_r, mensaje) => {
            // La viva cambió de id: se deja cualquier foto o fila abierta y se vuelve a leer todo (la nueva viva y su cabecera).
            setAviso(mensaje);
            cambiarUrl({ proyeccion: null, foto: null, fila: null, tienda: null, gm_ia: null, por_tienda: null, accion: null }, "replace");
            await recargarTodo();
          }}
        />
      )}
      {/* 07k E2a (§12.5.2): el Historial de lo que se mira (la viva o una foto), de solo lectura. */}
      {dialogo?.tipo === "historial" && proyeccion && (enLaViva || proyeccion.foto_motivo) && (
        <HistorialPanel
          proyeccionId={proyeccion.id}
          nombre={proyeccion.nombre}
          esFoto={Boolean(proyeccion.foto_motivo)}
          contexto={{ foto: enLaViva ? null : proyeccion.id, proyeccion: null }}
          hoy={hoy}
          onCerrar={() => setDialogo(null)}
          onCambio={recargarTrasDeshacer}
        />
      )}
      {dialogoConfirmar}
    </div>
  );
}
