"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useArbol } from "@/lib/arbol/use-arbol";
import { esAdmin, limitaComprarASusGm, puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { ETIQUETA_AVISO_AGRUPADOR, type AvisoDetalleApi, type EntregaSinEmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import { useOpciones, useViajes } from "@/lib/compras/agrupadores/use-agrupadores";
import { puedeImportar } from "@/lib/compras/permisos";
import type { CompraApi, EntregaLineaApi, LineaCompraApi, PagoApi, RecepcionLineaApi, RespuestaEdicionApi } from "@/lib/compras/tipos-api";
import { quitarIngreso, urlCompras, useAccion, useAprobadores, useCompra, useCompras, useMarcas, useProveedores } from "@/lib/compras/use-compras";
import { api } from "@/lib/api-client";
import type { AccionEtapa } from "@/lib/compras/tipos";
import { NOMBRE_ARCHIVO_COMPRAS } from "@/lib/flujo/excel";
import { useHuecos } from "@/lib/flujo/use-flujo";
import { fechaPantalla, plural } from "@/lib/formato";
import { useMisCombinaciones } from "@/lib/responsables/use-mis-combinaciones";
import { Alert } from "@/components/ui/alert";
import { BotonVolver } from "@/components/ui/boton-volver";
import { Button } from "@/components/ui/button";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { BarraViajeActiva } from "@/components/compras/agrupadores/barra-viaje-activo";
import { DialogoAsignar } from "@/components/compras/agrupadores/dialogo-asignar";
import { mensajeDeMovimiento } from "@/components/compras/agrupadores/detalle-embarque";
import { useViajeActivo } from "@/components/compras/agrupadores/use-viaje-activo";
import { textoAvisoDetalle, VIAJE_SIN_VIAJE, VIAJE_TODOS, viajeParaApi } from "@/components/compras/agrupadores/vista-agrupadores";
import { textoErrorAccion } from "@/components/compras/agrupadores/vista-errores";
import { AvisoLlegadasVencidas } from "@/components/compras/aviso-llegadas";
import { AvisosFiltros, BotonQuitarFiltros, ConteoFiltros } from "@/components/compras/barra-filtros";
import { BarraFiltrosCompras, ID_BARRA_COMPRAS } from "@/components/compras/barra-filtros-compras";
import { alcanceInicial, alcanceTrasCerrarDetalle, catalogoDeArbol, necesitaCombinaciones, normalizarCascada } from "@/components/compras/filtros-compartidos";
import { descargarCompras } from "@/components/compras/descarga";
import { DetalleCompra, ID_BOTON_AGREGAR_LINEA, ID_BOTON_EMITIR_OC } from "@/components/compras/detalle-compra";
import { useRecomprobarContacto } from "@/components/compras/use-recomprobar-contacto";
import { DialogoContactoProveedor } from "@/components/proveedores/dialogo-contacto-proveedor";
import { DialogoConfirmarCompra } from "@/components/compras/dialogo-confirmar-compra";
import { DialogoEtapa } from "@/components/compras/dialogo-etapa";
import { DialogoMoverLlegada } from "@/components/compras/dialogo-mover-llegada";
import { DialogoCorreoSa } from "@/components/compras/dialogo-correo-sa";
import { DialogoRespuestaSa } from "@/components/compras/dialogo-respuesta-sa";
import { avisoAprobacionJpa, dialogoTrasAprobarJpa, textoRespuestaHecha, type AccionAvisoSa, type RespuestaSa } from "@/components/compras/vista-correo-sa";
import { accionDeBoton, esAprobadorDesignado, etapaDeCompraApi, textoEtapaHecha, textoLlegadaMovida } from "@/components/compras/vista-etapas";
import { pasoPendiente } from "@/lib/compras/etapas";
import { DialogoLineaCompra, DialogoQuitarLinea } from "@/components/compras/dialogos-linea-compra";
import { DialogoCabecera } from "@/components/compras/formulario-cabecera";
import { NuevaCompra } from "@/components/compras/nueva-compra";
import { useCatalogoCaptura } from "@/components/compras/use-catalogo-captura";
import { textoAvisoCaptura, textoCompraCreada, textosRespuestaEdicion } from "@/components/compras/vista-captura";
import { destinoVolver, mensajeEnRecorrido, normalizarContexto, TEXTO_HUECO_NO_CAMBIA } from "@/components/compras/vista-hueco-compra";
import { DialogoCancelar } from "@/components/compras/dialogo-cancelar";
import { DialogoDesmarcarPago, DialogoFormaPago, DialogoMarcarPago } from "@/components/compras/dialogos-pagos";
import { rotuloParte, TEXTO_PAGOS_CAMBIARON } from "@/components/compras/vista-pagos";
import { DialogoIngreso } from "@/components/compras/dialogo-ingreso";
import { DialogoViajeCompra } from "@/components/compras/dialogo-viaje-compra";
import { fechaLima } from "@/components/compras/formato";
import { ImportarCompras } from "@/components/compras/importar-compras";
import { ListaCompras } from "@/components/compras/lista-compras";
import {
  alternarMasColumnas,
  COLUMNAS_OCULTAS_COMPRAS,
  consultaCompras,
  filtrosCompras,
  hayFiltrosCompras,
  leerParametrosCompras,
  listaRegistro,
  mostrarMasColumnas,
  quitarFiltrosCompras,
  siguienteOrdenCompras,
  TEXTO_VACIO_FILTROS,
  TEXTO_VACIO_FILTROS_VIAJE,
  TEXTO_VACIO_MIS_COMPRAS,
  textoConfirmarQuitar,
  totalesCompras,
  type ParametrosCompras,
} from "@/components/compras/vista-compras";
import { opcionesEmbarqueFiltro } from "@/components/compras/vista-agrupadores-compras";
import { nodosDeArbol, opcionesArbol } from "@/components/compras/vista-flujo";
import { EsqueletoTarjetas } from "@/components/ui/esqueleto";

type Dialogo =
  | { tipo: "ingreso"; linea: LineaCompraApi; numero: number; entrega: EntregaLineaApi | null }
  | { tipo: "cancelar" }
  | { tipo: "viaje" }
  | { tipo: "embarque"; entregas: EntregaSinEmbarqueApi[] }
  | { tipo: "cabecera" }
  | { tipo: "linea"; linea: LineaCompraApi | null; numero: number }
  | { tipo: "quitarLinea"; linea: LineaCompraApi; numero: number }
  | { tipo: "confirmar" }
  | { tipo: "etapa"; accion: AccionEtapa; sustitucion: boolean }
  | { tipo: "mover" }
  // 08h §12.6: el correo a SA (`respaldo` = directo a «envíalo desde tu correo») y la respuesta de SA anotada por correo.
  | { tipo: "correoSa"; modo: "normal" | "respaldo" }
  | { tipo: "respuestaSa"; modo: RespuestaSa }
  // 08k §4.3: «Completar contacto» desde el aviso del detalle (la ficha del proveedor en un diálogo).
  | { tipo: "contactoProveedor" }
  // 08p §4.2: editar o completar la forma de pago, marcar y desmarcar una parte.
  | { tipo: "pagos" }
  | { tipo: "marcarPago"; pago: PagoApi }
  | { tipo: "desmarcarPago"; pago: PagoApi }
  | null;
/** `acciones`: botones dentro del aviso (08h §12.6: «Reenviar a SA…» o «Enviar a SA por correo…» tras aprobar como JPA). */
/** `volver`: 08i §4.5, el enlace «Volver al hueco» dentro del aviso de la compra creada desde un hueco. */
type Mensaje = { tono: "exito" | "info" | "alerta" | "aviso"; texto: string; avisos?: string[]; acciones?: { id: AccionAvisoSa; texto: string }[]; volver?: string };

/** Compras que se pintan de una vez; «Mostrar más» suma otras tantas (informe de UX, M10). La API devuelve la lista entera. */
const PAGINA = 60;

const textoAvisos = (avisos: readonly AvisoDetalleApi[]) => avisos.map((a) => textoAvisoDetalle(a, ETIQUETA_AVISO_AGRUPADOR));

/**
 * Pantalla /compras/registro (Compras, M8; ficha 08 §4.4 y §4.7). En `0.13.0` es la lista y el detalle de las compras (cabecera, líneas,
 * entregas con su pendiente, ingresos confirmados e historial) más las acciones de admin y planner: **Importar** la carga inicial,
 * **Confirmar ingreso** (por línea o por entrega, en el mes en que llegó), **Quitar** un ingreso y **Cancelar** (con ingresos, cierra el
 * saldo). Todos los roles leen; los botones de escritura se ocultan al comprador y la API los exige con `requirePlanner`. Los filtros y
 * la compra abierta viven en la URL. Arriba, el aviso «Por confirmar» y el filtro del mismo nombre.
 *
 * Ficha 08b (T4): la lista se filtra con el **viaje activo** (barra de arriba; preferencia por navegador en una cookie, nunca un permiso:
 * llega a la API como `viaje_id` explícito) y con el filtro de embarque; muestra el viaje y los embarques de cada compra; y el detalle deja
 * cambiar el viaje y asignar entregas a un embarque. Eso lo hacen los TRES roles (decisión 92). **Importar** también: el importador normal
 * es de los tres roles; la carga inicial, solo de admin y planner (`puedeImportar`).
 *
 * Ficha 08g (captura manual, `0.13.1`): **Nueva compra** (`?nueva=1`, los tres roles) registra una compra a mano en borrador; el detalle
 * suma «Editar cabecera», «Editar» y «Quitar» por línea y «+ Agregar línea» (según `compra.puede.editar`: el comprador, solo sus borradores) y
 * **Confirmar compra** con la vista previa del exceso (admin y planner).
 *
 * UX 3 (§4.2 y §4.3, decisiones 406 a 408, 412 y 413): la barra compacta común. «Mis compras · Todas» para quien tiene GM asignados
 * (`useMisCombinaciones`; mientras responde y la URL no trae `mio`, la tabla dice «Cargando…» y el Excel espera), filtrado en el navegador
 * con `mia`; «Por aprobar por mí» sobre todas; el viaje activo como selector de la fila de campos; «Más filtros (n)» con etiquetas de lo
 * aplicado; «Quitar filtros» que conserva alcance, viaje, orden y columnas; y al cerrar el detalle de una compra que no es mía, «Todas».
 */
export function RegistroPanel({ rol, perfilId, viajeActivoInicial }: { rol: Rol; perfilId: string; viajeActivoInicial: string | null }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const parametros = leerParametrosCompras((k) => search.get(k));
  const puedeEscribir = puedeEditarMaestros(rol);
  const puedeImportarCompras = puedeImportar(rol, false);

  const enLista = !parametros.importar && !parametros.nueva && parametros.compra === null;
  // Viajes y opciones (viajes, embarques) para la barra del viaje activo, el filtro de embarque y los diálogos; el importador no los usa.
  const usaAgrupadores = !parametros.importar;
  const viajes = useViajes(usaAgrupadores);
  const opcionesAgrupadores = useOpciones(usaAgrupadores);
  const activo = useViajeActivo({ inicial: viajeActivoInicial, viajes: viajes.datos?.viajes ?? null, perfilId });
  // La lista espera a saber el viaje activo (la cookie, o los viajes para el valor por defecto) para no pedir primero todo y luego lo filtrado;
  // si los viajes no cargan, el error se muestra y la lista sigue con «Todos».
  // Con `?viaje=todos` (p. ej. «Ver sus compras» de un proveedor) la lista no espera ni usa el viaje activo.
  const ignoraViajeActivo = parametros.todosLosViajes;
  const viajeActivoListo = activo.listo || viajes.error !== null || !usaAgrupadores || ignoraViajeActivo;
  const filtrosConViaje = { ...filtrosCompras(parametros), viaje_id: usaAgrupadores ? viajeParaApi(activo.valor) : undefined, ...(ignoraViajeActivo && { viaje_id: undefined }) };
  const compras = useCompras(viajeActivoListo ? filtrosConViaje : null);
  const detalle = useCompra(parametros.compra);
  const proveedores = useProveedores();
  const arbol = useArbol(false);
  const marcas = useMarcas(enLista);
  // UX 3 (§3.4.1, M-1): «Mis…» sale de la ruta propia, no del cálculo del flujo de `useHuecos(1)`. Admin y planner no piden ni esperan nada.
  const mis = useMisCombinaciones({ id: perfilId, rol });
  const alcance = alcanceInicial(rol, mis.combinaciones.length, parametros.mio);
  const esperaAlcance = necesitaCombinaciones(rol, parametros.mio) && mis.cargando;
  // La cabecera de Huecos trae el último mes publicado y el resumen «Por confirmar» oficial (con el respaldo del inventario).
  const cabecera = useHuecos(1);
  const accion = useAccion();
  // 08h: quién aprueba (nota de la etapa en el detalle y chip «Por aprobar por mí» de la lista). Todos los roles lo leen.
  const aprobadores = useAprobadores(!parametros.importar && !parametros.nueva);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  // Catálogos del formulario de compra (08g): en «Nueva compra» y en el detalle de una compra que se puede editar.
  const captura = useCatalogoCaptura({ activo: parametros.nueva || (parametros.compra !== null && (detalle.datos?.puede.editar ?? false)), esPlanner: puedeEscribir });

  // Hoy en Lima se fija al montar: el reloj no se lee en cada render.
  const [hoyFecha] = useState(() => fechaLima());
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [exportando, setExportando] = useState(false);
  const [paginado, setPaginado] = useState<{ clave: string; limite: number }>({ clave: "", limite: PAGINA });

  // 08i §6 y R-11: salir del recorrido del hueco suelta el «Volver al hueco» del aviso vigente (además, al pintar se exige que el contexto siga).
  const soltarVolver = () => setMensaje((m) => mensajeEnRecorrido(m, null));
  const irA = (siguiente: ParametrosCompras, modo: "push" | "replace") => {
    if (siguiente.hueco === null) soltarVolver();
    const q = consultaCompras(siguiente);
    const url = q === "" ? pathname : `${pathname}?${q}`;
    if (modo === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  };
  const cambiar = (c: Partial<ParametrosCompras>) => irA({ ...parametros, ...c }, "replace");
  const href = (c: Partial<ParametrosCompras>) => {
    const q = consultaCompras({ ...parametros, ...c });
    return q === "" ? pathname : `${pathname}?${q}`;
  };

  // «Mis compras», texto libre, etapa, chip de etapa, «Sin aprobación» y orden por columna se aplican aquí: la API devuelve la lista entera,
  // sin paginar. 08h: los chips de etapa cuentan sobre la lista con todos los demás filtros (lo que verías al pulsarlos), ya con el alcance;
  // «Por aprobar por mí», sobre todas (UX 3, decisión 408).
  const { visibles, conteos: conteosEtapa, soloMias, deTodas } = listaRegistro(compras.datos, parametros, alcance.alcance);
  const ofrecerPorAprobar = esAdmin(rol) || esAprobadorDesignado(aprobadores.datos, perfilId);
  // Cambiar un filtro, el orden o el viaje activo vuelve a la primera tanda; abrir una compra y volver, no.
  const claveLista = `${consultaCompras({ ...parametros, compra: null })}|${activo.valor ?? ""}`;
  const limite = paginado.clave === claveLista ? paginado.limite : PAGINA;
  const verMasColumnas = mostrarMasColumnas(parametros);
  const datosFlujo = cabecera.datos?.datos ?? null;
  const errorCarga =
    compras.error ?? detalle.error ?? proveedores.error ?? cabecera.error ?? arbol.error ?? marcas.error ?? viajes.error ?? opcionesAgrupadores.error ?? captura.error ?? aprobadores.error;
  const limpiarErrores = () => {
    aprobadores.setError(null);
    viajes.setError(null);
    opcionesAgrupadores.setError(null);
    compras.setError(null);
    detalle.setError(null);
    proveedores.setError(null);
    cabecera.setError(null);
    arbol.setError(null);
    marcas.setError(null);
    captura.limpiarError();
  };
  const reintentar = () => {
    limpiarErrores();
    void Promise.all([recargarTodo(), proveedores.recargar(), arbol.recargar(), marcas.recargar(), viajes.recargar(), opcionesAgrupadores.recargar(), captura.recargar(), aprobadores.recargar()]);
  };

  const nodos = useMemo(() => nodosDeArbol(arbol.arbol), [arbol.arbol]);
  const catalogoArbol = useMemo(() => catalogoDeArbol(nodos), [nodos]);
  const catalogo = arbol.arbol ? catalogoArbol : null;
  // UX 3 (§3.1.4): con el árbol ya leído (nunca mientras carga ni tras un error), la línea que no cuelga del género y el mundo elegidos se
  // quita, una vez, con `replaceState` y un aviso. Un id que no está en el árbol se conserva (405). UX 6 (§3.3.3): solo con un árbol
  // `alDia`; uno guardado fuera de su frescura que se está releyendo espera la respuesta (una línea recién creada no se borra de la URL).
  const normalizada =
    enLista && catalogo !== null && arbol.alDia && !arbol.cargando && arbol.error === null
      ? normalizarCascada({ mio: parametros.mio, genero: parametros.genero, mundo: parametros.mundo, linea: parametros.linea, agrupacion: null, porNombre: {}, alcanceViejo: false }, catalogo, { cascada: true })
      : null;
  const consultaNormalizada = normalizada?.cambio ? consultaCompras({ ...parametros, linea: normalizada.f.linea }) : null;
  const [avisosFiltros, setAvisosFiltros] = useState<readonly string[]>([]);
  // Ajuste de estado durante el render (no en el efecto): el aviso queda aunque la URL ya no traiga la línea.
  if (normalizada?.cambio && normalizada.avisos.some((a) => !avisosFiltros.includes(a))) setAvisosFiltros([...new Set([...avisosFiltros, ...normalizada.avisos])]);
  useEffect(() => {
    if (consultaNormalizada === null) return;
    window.history.replaceState(null, "", consultaNormalizada === "" ? pathname : `${pathname}?${consultaNormalizada}`);
  }, [consultaNormalizada, pathname]);
  // 08i §4.5: a dónde lleva «Volver al hueco» (`volver`; sin él, la fila; sin agrupación, Huecos). Cambiar de página va con Link o router.push.
  const huecoVolver = parametros.hueco ? destinoVolver(captura.catalogo.nodos.length > 0 ? normalizarContexto(parametros.hueco, captura.catalogo) : parametros.hueco) : null;
  // El aviso solo lleva «Volver al hueco» mientras el contexto sigue en la URL (atrás del navegador, enlaces de la lista, etc.).
  const mensajeVisible = mensajeEnRecorrido(mensaje, huecoVolver);
  const opciones = opcionesArbol(nodos, parametros);
  const opcionesProveedor = useMemo(() => proveedores.datos.map((p) => ({ id: p.id, nombre: p.nombre })), [proveedores.datos]);
  const opcionesMarca = useMemo(() => (marcas.datos ?? []).filter((m) => m.activo).map((m) => ({ id: m.id, nombre: m.nombre })), [marcas.datos]);
  const opcionesEmbarque = opcionesEmbarqueFiltro(opcionesAgrupadores.datos?.embarques ?? [], parametros.embarque);
  const codigosEmbarque = useMemo(() => (opcionesAgrupadores.datos?.embarques ?? []).map((e) => ({ id: e.id, nombre: e.codigo })), [opcionesAgrupadores.datos]);
  const opcionesCatalogo = (xs: readonly { id: string | null; nombre: string }[]) => xs.flatMap((x) => (x.id === null ? [] : [{ id: x.id, nombre: x.nombre }]));

  async function recargarTodo() {
    await Promise.all([compras.recargar(), detalle.recargar(), cabecera.recargar()]);
  }

  /** 08p (§4.2): un `409 pagos_cambio` / `pago_cambio` (u otro «ya no es lo que ves»): cierra el diálogo, relee la compra y avisa. */
  async function pagosCambiaron(texto: string) {
    setDialogo(null);
    setMensaje({ tono: "aviso", texto: `${TEXTO_PAGOS_CAMBIARON} ${texto}` });
    await recargarTodo();
  }

  /** Tras guardar una edición (cabecera o línea): el mensaje con sus avisos y la compra al día. */
  async function edicionHecha(texto: string, r: RespuestaEdicionApi) {
    setDialogo(null);
    const avisos = textosRespuestaEdicion(r);
    setMensaje({ tono: avisos.length > 0 ? "info" : "exito", texto, avisos });
    await recargarTodo();
  }

  /** Tras «Nuevo viaje» (o «Nuevo embarque») desde la compra: los selectores, el filtro de embarque y la barra del viaje activo lo ven. */
  async function recargarViajes() {
    await Promise.all([viajes.recargar(), opcionesAgrupadores.recargar()]);
  }

  async function proveedorCreado() {
    await Promise.all([captura.recargarProveedores(), proveedores.recargar()]);
  }

  async function quitar(compra: CompraApi, linea: LineaCompraApi, numero: number, r: RecepcionLineaApi) {
    setMensaje(null);
    if (!(await confirmar({ titulo: "Quitar el ingreso", mensaje: textoConfirmarQuitar(compra, numero, r), confirmar: "Quitar ingreso", peligro: true }))) return;
    const res = await accion.ejecutar(() => quitarIngreso(compra.id, r.id, compra.revision));
    if (!res.ok) {
      if (res.error.codigo === "compra_cambio") await recargarTodo();
      return;
    }
    setMensaje({ tono: "exito", texto: `Ingreso quitado de ${compra.numero}, línea ${numero}: esas unidades vuelven a esperarse en el flujo. Queda en el historial.` });
    await recargarTodo();
  }

  /**
   * Excel (ficha 08 §4.4): `COMPRAS`, `ENTREGAS`, `POR_PROVEEDOR`, `COSTO`, `LINEA_DE_TIEMPO` y, desde 08h, `ETAPAS` de las compras que ves en
   * la lista, con los filtros aplicados. La lista no trae el historial de etapas: se pide una vez más con `con_etapas=1` al exportar.
   */
  async function exportar() {
    setMensaje(null);
    accion.limpiar();
    setExportando(true);
    const r = await accion.ejecutar(async () => {
      const conEtapas = await api.get<CompraApi[]>(urlCompras({ ...filtrosConViaje, con_etapas: true }));
      const etapas = new Map(conEtapas.map((c) => [c.id, c.etapas ?? []]));
      await descargarCompras(visibles.map((c) => ({ ...c, etapas: etapas.get(c.id) ?? c.etapas ?? [] })));
    });
    setExportando(false);
    if (r.ok) setMensaje({ tono: "exito", texto: `Excel descargado (${NOMBRE_ARCHIVO_COMPRAS}): ${plural(visibles.length, "compra", "compras")} con los filtros que ves.` });
  }

  const compraAbierta = detalle.datos;
  // 08k §4.1: con el aviso de «sin contacto» a la vista y ningún diálogo abierto (los diálogos recomprueban lo suyo), al volver a la pestaña se
  // lee una vez el proveedor; si ya tiene contacto, se recarga la compra.
  const conAvisoContacto = parametros.compra !== null && compraAbierta !== null && !compraAbierta.proveedor.contacto_compras && compraAbierta.estado !== "cancelada" && dialogo === null;
  useRecomprobarContacto(conAvisoContacto && compraAbierta ? [compraAbierta.proveedor.id] : [], recargarTodo);
  // UX 3 (§3.2.2 punto 7, M-10): al cerrar el detalle de una compra que no es mía, sin `mio` en la URL y con «Mis compras» efectivo, la
  // lista pasa a «Todas» para que se vea esa compra. Mientras «Mis…» todavía responde se supone «mias»: un `mio=0` de más no cambia nada a
  // quien no tiene el alcance. Sin la compra cargada no se sabe si es mía, y no se toca.
  const mioAlCerrar = alcanceTrasCerrarDetalle(parametros.mio, esperaAlcance ? "mias" : alcance.alcance, compraAbierta?.mia ?? true);
  const viajeActivoFiltra = usaAgrupadores && !ignoraViajeActivo && activo.valor !== "todos";
  const hayFiltros = hayFiltrosCompras(parametros);
  // UX 3 (§3.1.4 y §4.4): con filtros aparte del alcance, el vacío ofrece «Quitar filtros»; al desaparecer, el foco va al primer control de la barra.
  const quitarEnVacio = hayFiltros ? (
    <span className="mt-2 flex justify-center">
      <BotonQuitarFiltros hay onQuitar={() => cambiar(quitarFiltrosCompras(parametros))} idBarra={ID_BARRA_COMPRAS} />
    </span>
  ) : null;
  const textoVacio = soloMias ? (
    <>
      {TEXTO_VACIO_MIS_COMPRAS}{" "}
      <button type="button" onClick={() => cambiar({ mio: false })} className="font-medium text-marca-oscura underline underline-offset-2">
        Ver todas
      </button>
      {quitarEnVacio}
    </>
  ) : viajeActivoFiltra && compras.datos.length === 0 && !hayFiltros ? (
    "Ninguna compra en el viaje activo. Cambia el viaje arriba o elige «Todos los viajes»."
  ) : (
    <>
      {viajeActivoFiltra ? TEXTO_VACIO_FILTROS_VIAJE : TEXTO_VACIO_FILTROS}
      {quitarEnVacio}
    </>
  );

  // ── Nueva compra (08g) ──
  if (parametros.nueva) {
    // Espera también las opciones de viaje: el campo Viaje nace con el viaje activo elegido.
    const listo = captura.listo && viajeActivoListo && (opcionesAgrupadores.datos !== null || opcionesAgrupadores.error !== null);
    return (
      <div className="space-y-5">
        {errorCarga && (
          <Alert onCerrar={limpiarErrores} onReintentar={reintentar}>
            {errorCarga}
          </Alert>
        )}
        {!listo ? (
          !errorCarga && <EsqueletoTarjetas variante="lista" cantidad={2} etiqueta="Cargando…" />
        ) : (
          <NuevaCompra
            catalogo={captura.catalogo}
            proveedores={captura.proveedores}
            onProveedorCreado={proveedorCreado}
            onProveedorActualizado={proveedorCreado}
            viajes={opcionesAgrupadores.datos?.viajes ?? null}
            altaViaje={{ asignables: opcionesAgrupadores.datos?.asignables ?? viajes.datos?.asignables ?? [], perfilId, onRecargar: recargarViajes }}
            viajeInicial={activo.valor === VIAJE_TODOS || activo.valor === VIAJE_SIN_VIAJE ? "" : activo.valor}
            hoy={hoyFecha}
            hueco={parametros.hueco ? { contexto: parametros.hueco, mesesTarjeta: datosFlujo?.parametros.meses_tarjeta ?? 6, rolLimitado: limitaComprarASusGm(rol) } : null}
            huecoInvalido={parametros.huecoInvalido}
            // La misma compra por la vía Excel: lleva al importador, como «Importar compras» de la lista (solo quien puede importar).
            subirExcel={puedeImportarCompras ? { onSubir: () => irA({ ...parametros, nueva: false, importar: true, compra: null, hueco: null }, "push") } : null}
            onSalir={() => (huecoVolver ? router.push(huecoVolver) : irA({ ...parametros, nueva: false, hueco: null }, "push"))}
            onCreada={async (r) => {
              const texto = textoCompraCreada(r.compra.numero);
              setMensaje({
                tono: r.avisos.length > 0 ? "info" : "exito",
                texto: huecoVolver ? `${texto} ${TEXTO_HUECO_NO_CAMBIA}` : texto,
                avisos: r.avisos.map(textoAvisoCaptura),
                volver: huecoVolver ?? undefined,
              });
              // 08i (decisión 353): guardar es la ÚNICA transición que conserva el contexto del hueco (sobrevive a una recarga).
              irA({ ...parametros, nueva: false, compra: r.compra.id }, "replace");
              await compras.recargar();
            }}
          />
        )}
      </div>
    );
  }

  // ── Importar ──
  if (parametros.importar && puedeImportarCompras) {
    return (
      <div className="space-y-5">
        <BotonVolver href={href({ importar: false, hueco: null })} onClick={soltarVolver}>
          Volver a Compras
        </BotonVolver>
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Importar compras</h1>
          <p className="mt-1 text-sm text-tinta-suave">
            Carga compras desde una plantilla Excel o CSV, con su viaje y su embarque si ya los conoces. Es seguro repetir la carga: cada línea se reconoce por proveedor, referencia y número
            de línea, y lo que ya existe no se duplica.
          </p>
        </div>
        <ImportarCompras
          puedeCargaInicial={puedeImportar(rol, true)}
          perfilId={perfilId}
          veModalidadMarcas={puedeEscribir}
          onImportado={() => void recargarTodo()}
          onAplicado={() => irA({ ...parametros, importar: false, hueco: null }, "push")}
        />
      </div>
    );
  }

  // ── Detalle ──
  if (parametros.compra) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <BotonVolver href={href({ compra: null, hueco: null, mio: mioAlCerrar })} onClick={soltarVolver}>
            Volver a la lista
          </BotonVolver>
          {huecoVolver && (
            <BotonVolver href={huecoVolver} variante="suave">
              Volver al hueco
            </BotonVolver>
          )}
        </div>
        {mensajeVisible && <AlertaMensaje mensaje={mensajeVisible} onCerrar={() => setMensaje(null)} onAccion={(id) => setDialogo({ tipo: "correoSa", modo: id === "respaldo_sa" ? "respaldo" : "normal" })} />}
        {errorCarga && (
          <Alert onCerrar={limpiarErrores} onReintentar={reintentar}>
            {errorCarga}
          </Alert>
        )}
        {accion.error && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
        {detalle.cargando && !compraAbierta && <p className="py-8 text-center text-sm text-tinta-suave">Cargando la compra…</p>}
        {compraAbierta && (
          <DetalleCompra
            compra={compraAbierta}
            puedeEscribir={puedeEscribir}
            ocupado={accion.ocupado}
            hoy={hoyFecha}
            kPrima={datosFlujo?.k_prima ?? null}
            fotos={{ esAdmin: esAdmin(rol) }}
            onRecargar={recargarTodo}
            onOcLimpiarMensaje={() => setMensaje(null)}
            onOcGuardada={async (texto, avisos) => {
              setMensaje({ tono: avisos.length > 0 ? "info" : "exito", texto, avisos: avisos.map((a) => a.detalle) });
              await recargarTodo();
            }}
            onConfirmarIngreso={(linea, numero, entrega) => setDialogo({ tipo: "ingreso", linea, numero, entrega })}
            onQuitarIngreso={(linea, numero, r) => void quitar(compraAbierta, linea, numero, r)}
            onCancelar={() => setDialogo({ tipo: "cancelar" })}
            onCambiarViaje={() => setDialogo({ tipo: "viaje" })}
            onAsignarEmbarque={(entregas) => setDialogo({ tipo: "embarque", entregas })}
            captura={
              captura.listo
                ? {
                    onEditarCabecera: () => setDialogo({ tipo: "cabecera" }),
                    onAgregarLinea: () => setDialogo({ tipo: "linea", linea: null, numero: compraAbierta.lineas.length + 1 }),
                    onEditarLinea: (linea, numero) => setDialogo({ tipo: "linea", linea, numero }),
                    onQuitarLinea: (linea, numero) => setDialogo({ tipo: "quitarLinea", linea, numero }),
                  }
                : undefined
            }
            onConfirmarCompra={puedeEscribir ? () => setDialogo({ tipo: "confirmar" }) : undefined}
            onCompletarContacto={() => setDialogo({ tipo: "contactoProveedor" })}
            pagos={{
              onEditar: () => {
                setMensaje(null);
                setDialogo({ tipo: "pagos" });
              },
              onMarcar: (pago) => {
                setMensaje(null);
                setDialogo({ tipo: "marcarPago", pago });
              },
              onDesmarcar: (pago) => {
                setMensaje(null);
                setDialogo({ tipo: "desmarcarPago", pago });
              },
            }}
            aprobadores={aprobadores.datos}
            onEtapa={(boton) => {
              setMensaje(null);
              if (boton === "mover_llegada") return setDialogo({ tipo: "mover" });
              if (boton === "enviar_sa_correo") return setDialogo({ tipo: "correoSa", modo: "normal" });
              if (boton === "registrar_sa_aprobar" || boton === "registrar_sa_devolver") return setDialogo({ tipo: "respuestaSa", modo: boton === "registrar_sa_aprobar" ? "aprobar" : "devolver" });
              const a = accionDeBoton(boton, compraAbierta.paso_pendiente ?? pasoPendiente(etapaDeCompraApi(compraAbierta)));
              if (a) setDialogo({ tipo: "etapa", ...a });
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "contactoProveedor" && (
          <DialogoContactoProveedor
            proveedor={{ id: compraAbierta.proveedor.id, nombre: compraAbierta.proveedor.nombre }}
            focoAlCerrar={() => document.getElementById(ID_BOTON_AGREGAR_LINEA) ?? document.getElementById(ID_BOTON_EMITIR_OC)}
            onCerrar={() => setDialogo(null)}
            onGuardado={async (ficha) => {
              // Una sola recarga: la compra trae el `contacto_compras` nuevo y el aviso se va (o se queda, si no alcanzó).
              await recargarTodo();
              setDialogo(null);
              setMensaje({ tono: "exito", texto: `Contacto de ${ficha.nombre} guardado.` });
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "etapa" && (
          <DialogoEtapa
            compra={compraAbierta}
            onCompletarFormaPago={compraAbierta.puede.editar_pagos ? () => setDialogo({ tipo: "pagos" }) : undefined}
            accion={dialogo.accion}
            sustitucion={dialogo.sustitucion}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onHecho={async (c, hecha) => {
              if (hecha === "aprobar_jpa") {
                // 08h §12.6: el aviso dice si el correo a SA salió (o cómo enviarlo). Los botones del aviso solo para quien puede enviarlo.
                const a = avisoAprobacionJpa(c.numero, c.envio_correo_sa, c.puede.enviar_sa_correo === true);
                setMensaje({ tono: a.tono, texto: a.texto, acciones: a.acciones });
                // Pedido de Javier: si el correo no salió solo (apagado o fallido), se abre el diálogo de envío (nunca el mailto: solo).
                setDialogo(dialogoTrasAprobarJpa(c));
              } else {
                setDialogo(null);
                setMensaje({ tono: "exito", texto: textoEtapaHecha(c.numero, hecha) });
              }
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "correoSa" && (
          <DialogoCorreoSa
            compra={compraAbierta}
            modoInicial={dialogo.modo}
            onActualizar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onHecho={async (texto) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "respuestaSa" && (
          <DialogoRespuestaSa
            compra={compraAbierta}
            modo={dialogo.modo}
            externos={aprobadores.datos?.externos_sa}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onEnviarCorreo={compraAbierta.puede.enviar_sa_correo ? () => setDialogo({ tipo: "correoSa", modo: "normal" }) : undefined}
            onHecho={async (c, respuesta, nombre) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: textoRespuestaHecha(c.numero, respuesta, nombre) });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "mover" && (
          <DialogoMoverLlegada
            compra={compraAbierta}
            kPrima={datosFlujo?.k_prima ?? null}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onMovida={async (r) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: textoLlegadaMovida(compraAbierta.numero, r) });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "cabecera" && (
          <DialogoCabecera
            compra={compraAbierta}
            proveedores={captura.proveedores}
            onProveedorCreado={proveedorCreado}
            onProveedorActualizado={proveedorCreado}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onHecho={(r) => edicionHecha(`Cabecera de ${compraAbierta.numero} guardada. Queda en el historial.`, r)}
          />
        )}
        {compraAbierta && dialogo?.tipo === "linea" && (
          <DialogoLineaCompra
            compra={compraAbierta}
            linea={dialogo.linea}
            numero={dialogo.numero}
            catalogo={captura.catalogo}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onHecho={(r, texto) => edicionHecha(texto, r)}
          />
        )}
        {compraAbierta && dialogo?.tipo === "quitarLinea" && (
          <DialogoQuitarLinea
            compra={compraAbierta}
            linea={dialogo.linea}
            numero={dialogo.numero}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onHecho={(r, texto) => edicionHecha(texto, r)}
          />
        )}
        {compraAbierta && dialogo?.tipo === "confirmar" && (
          <DialogoConfirmarCompra
            compra={compraAbierta}
            onCompletarFormaPago={compraAbierta.puede.editar_pagos ? () => setDialogo({ tipo: "pagos" }) : undefined}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onConfirmada={async (c) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: `OC emitida para ${c.numero}: ya cuenta en el flujo y en Huecos. Queda en el historial.` });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "viaje" && (
          <DialogoViajeCompra
            compra={compraAbierta}
            viajes={opcionesAgrupadores.datos?.viajes ?? []}
            asignables={opcionesAgrupadores.datos?.asignables ?? viajes.datos?.asignables ?? []}
            perfilId={perfilId}
            onRecargar={async () => {
              await Promise.all([recargarTodo(), recargarViajes()]);
            }}
            onCerrar={() => setDialogo(null)}
            onHecho={async (texto, avisos) => {
              setDialogo(null);
              setMensaje({ tono: avisos.length > 0 ? "info" : "exito", texto, avisos: textoAvisos(avisos) });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "embarque" && (
          <DialogoAsignar
            modo={{ tipo: "entregas", entregas: dialogo.entregas }}
            opciones={opcionesAgrupadores.datos}
            viajes={opcionesAgrupadores.datos?.viajes ?? []}
            perfilId={perfilId}
            onRecargar={async () => {
              await Promise.all([recargarTodo(), recargarViajes()]);
            }}
            onCerrar={() => setDialogo(null)}
            onAplicado={async (r) => {
              setDialogo(null);
              setMensaje(mensajeDeMovimiento(`Mercadería asignada al embarque ${r.embarque.codigo}.`, r));
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "ingreso" && (
          <DialogoIngreso
            compra={compraAbierta}
            linea={dialogo.linea}
            numeroLinea={dialogo.numero}
            entrega={dialogo.entrega}
            kPrima={datosFlujo?.k_prima ?? null}
            hoyFecha={hoyFecha}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onGuardado={async (c) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: `Ingreso confirmado en ${c.numero}. Queda en el historial.` });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "cancelar" && (
          <DialogoCancelar
            compra={compraAbierta}
            onRecargar={recargarTodo}
            onCerrar={() => setDialogo(null)}
            onCancelada={async (c) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: c.saldo_cerrado ? `${c.numero}: saldo cancelado; la compra queda como recibida parcialmente.` : `${c.numero} cancelada: deja de contar en el flujo.` });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "pagos" && (
          <DialogoFormaPago
            compra={compraAbierta}
            hoy={hoyFecha}
            onCerrar={() => setDialogo(null)}
            onConflicto={pagosCambiaron}
            onGuardado={async (r) => {
              setDialogo(null);
              const avisos = r.forma_pago.avisos.map((a) => a.texto);
              setMensaje({ tono: avisos.length > 0 ? "info" : "exito", texto: `Forma de pago de ${compraAbierta.numero} guardada. Queda en el historial.`, avisos });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "marcarPago" && (
          <DialogoMarcarPago
            compraId={compraAbierta.id}
            compraNumero={compraAbierta.numero}
            moneda={compraAbierta.moneda}
            pago={dialogo.pago}
            hoy={hoyFecha}
            onCerrar={() => setDialogo(null)}
            onConflicto={pagosCambiaron}
            onHecho={async (r) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: `${rotuloParte(r.pago)} de ${compraAbierta.numero} marcado como pagado el ${fechaPantalla(r.pago.pagado?.el ?? r.pago.fecha)}. Queda en el historial.` });
              await recargarTodo();
            }}
          />
        )}
        {compraAbierta && dialogo?.tipo === "desmarcarPago" && (
          <DialogoDesmarcarPago
            compraId={compraAbierta.id}
            compraNumero={compraAbierta.numero}
            moneda={compraAbierta.moneda}
            pago={dialogo.pago}
            onCerrar={() => setDialogo(null)}
            onConflicto={pagosCambiaron}
            onHecho={async (r) => {
              setDialogo(null);
              setMensaje({ tono: "exito", texto: `${rotuloParte(r.pago)} de ${compraAbierta.numero} vuelve a estar por pagar. Queda en el historial con el motivo.` });
              await recargarTodo();
            }}
          />
        )}
        {dialogoConfirmar}
      </div>
    );
  }

  // ── Lista ──
  // UX 3 (§4.3): en una laptop de 768 px de alto la primera compra tiene que verse en el primer tercio (≤ 256 px desde arriba). Por eso la
  // lista va más junta que el resto de las pantallas (12 px entre bloques, el párrafo pegado al título) y «Más columnas» es un botón `xs`
  // que no hace más alta la línea del conteo.
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Registro de compras</h1>
          <p className="text-sm text-tinta-suave">Compras registradas con su cronograma, ingresos confirmados e historial.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button
            variante="secundario"
            onClick={() => void exportar()}
            disabled={exportando || compras.cargando || esperaAlcance || visibles.length === 0}
            title="Descarga las compras de la lista, con sus líneas y entregas, en Excel"
          >
            {exportando ? "Preparando Excel…" : "Excel"}
          </Button>
          {puedeImportarCompras && (
            <Button onClick={() => irA({ ...parametros, importar: true, compra: null, hueco: null }, "push")} variante="secundario">
              Importar compras
            </Button>
          )}
          {/* 08g: los tres roles registran compras a mano (quedan en borrador). En el celular, de ancho completo arriba de la lista. */}
          <Button className="order-first w-full sm:order-none sm:w-auto" onClick={() => irA({ ...parametros, nueva: true, compra: null, importar: false, hueco: null }, "push")}>
            Nueva compra
          </Button>
        </div>
      </div>

      {mensajeVisible && <AlertaMensaje mensaje={mensajeVisible} onCerrar={() => setMensaje(null)} />}
      {errorCarga && (
        <Alert onCerrar={limpiarErrores} onReintentar={reintentar}>
          {errorCarga}
        </Alert>
      )}
      {accion.error && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      <AvisosFiltros avisos={avisosFiltros} onCerrar={(a) => setAvisosFiltros((xs) => xs.filter((x) => x !== a))} />

      {/* 08e §5.1: llegadas vencidas sin cerrar ni reprogramar (admin y planner); reemplaza al aviso «Por confirmar». */}
      {puedeEscribir && <AvisoLlegadasVencidas />}

      <BarraFiltrosCompras
        parametros={parametros}
        proveedores={opcionesProveedor}
        generos={opciones.generos}
        mundos={opciones.mundos}
        lineas={opciones.lineas}
        marcas={opcionesMarca}
        embarques={opcionesEmbarque}
        conteos={conteosEtapa}
        ofrecerPorAprobar={ofrecerPorAprobar}
        alcance={alcance}
        deTodas={deTodas}
        nombres={{
          generos: opcionesCatalogo(catalogoArbol.generos),
          mundos: opcionesCatalogo(catalogoArbol.mundos),
          lineas: opcionesCatalogo(catalogoArbol.lineas),
          marcas: opcionesMarca,
          embarques: codigosEmbarque,
          cargando: { arbol: arbol.arbol === null && arbol.error === null, marcas: marcas.datos === null && marcas.error === null, embarques: opcionesAgrupadores.datos === null && opcionesAgrupadores.error === null },
        }}
        cargando={{
          arbol: arbol.arbol === null && arbol.error === null,
          proveedores: proveedores.cargando && proveedores.datos.length === 0,
          marcas: marcas.datos === null && marcas.error === null,
          embarques: opcionesAgrupadores.datos === null && opcionesAgrupadores.error === null,
        }}
        viaje={
          <BarraViajeActiva
            compacta
            valor={activo.valor}
            viajes={opcionesAgrupadores.datos?.viajes ?? viajes.datos?.viajes ?? []}
            onCambiar={(id) => {
              // Elegir un viaje es pedir que filtre: se suelta el «todos los viajes» de la URL.
              if (ignoraViajeActivo) cambiar({ todosLosViajes: false });
              void activo.cambiar(id);
            }}
            ocupado={activo.ocupado}
            error={activo.error ? textoErrorAccion(activo.error) : null}
            onCerrarError={activo.limpiarError}
          />
        }
        conteo={
          !esperaAlcance && (
            <ConteoFiltros visibles={visibles.length} total={compras.datos.length} singular="compra" pluralTxt="compras" soloMias={soloMias} actualizando={compras.cargando && compras.datos.length > 0}>
              {parametros.orden ? "" : " · clic en un encabezado para ordenar"}
            </ConteoFiltros>
          )
        }
        pie={
          <>
            <Button
              variante="fantasma"
              tamano="xs"
              className="-my-1 ml-auto"
              aria-pressed={verMasColumnas}
              onClick={() => cambiar(alternarMasColumnas(parametros))}
              title={verMasColumnas ? "Oculta la columna de quién creó la compra y su último cambio" : "Muestra quién creó cada compra y su último cambio"}
            >
              {verMasColumnas ? "Menos columnas" : `Más columnas (+${COLUMNAS_OCULTAS_COMPRAS.length})`}
            </Button>
            {ignoraViajeActivo && (
              <div className="basis-full">
                <Alert tono="info">
                  Mostrando las compras de todos los viajes, no solo las del viaje activo.{" "}
                  <button type="button" onClick={() => cambiar({ todosLosViajes: false })} className="font-medium underline underline-offset-2">
                    Volver al viaje activo
                  </button>
                </Alert>
              </div>
            )}
          </>
        }
        onCambiar={cambiar}
      />

      <ListaCompras
        compras={visibles.slice(0, limite)}
        enlace={(c) => href({ compra: c.id, hueco: null })}
        cargando={esperaAlcance || ((compras.cargando || !viajeActivoListo) && compras.datos.length === 0)}
        vacio={textoVacio}
        hoy={hoyFecha}
        orden={parametros.orden}
        onOrdenar={(clave) => cambiar({ orden: siguienteOrdenCompras(parametros.orden, clave) })}
        masColumnas={verMasColumnas}
        totales={totalesCompras(visibles)}
      />
      {visibles.length > limite && (
        <div className="flex justify-center">
          <Button variante="secundario" onClick={() => setPaginado({ clave: claveLista, limite: limite + PAGINA })}>
            Mostrar más ({visibles.length - limite} restantes)
          </Button>
        </div>
      )}
    </div>
  );
}

/** El aviso de lo último que se hizo; los avisos de la API (ninguno bloquea) se listan debajo. */
function AlertaMensaje({ mensaje, onCerrar, onAccion }: { mensaje: Mensaje; onCerrar: () => void; onAccion?: (id: AccionAvisoSa) => void }) {
  return (
    <Alert tono={mensaje.tono} onCerrar={onCerrar}>
      {mensaje.texto}
      {onAccion && mensaje.acciones && mensaje.acciones.length > 0 && (
        <span className="mt-2 flex flex-wrap gap-2">
          {mensaje.acciones.map((a, i) => (
            <Button key={a.id} tamano="sm" variante={i === 0 ? "primario" : "secundario"} onClick={() => onAccion(a.id)}>
              {a.texto}
            </Button>
          ))}
        </span>
      )}
      {mensaje.volver && (
        <span className="mt-2 flex flex-wrap gap-2">
          <EnlaceBoton href={mensaje.volver} tamano="sm">
            Volver al hueco
          </EnlaceBoton>
        </span>
      )}
      {mensaje.avisos && mensaje.avisos.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
          {mensaje.avisos.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
}
