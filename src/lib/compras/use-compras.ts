"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, codigoDeError, ErrorApi } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import { useColeccion } from "@/lib/use-coleccion";
import { useCatalogo } from "@/lib/catalogos/use-catalogo";
import { useAccion, useLectura, type ErrorAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import type { ProveedorListadoApi } from "@/lib/proveedores/tipos-api";
import type { ConfirmarCuerpo, CorreccionImportar, CrearCompraCuerpo, EditarCompraCuerpo, FilaPagoImportacion, GuardarLineaCuerpo } from "./esquemas";
import type { FiltroFormaPago } from "./tipos";
import type {
  AprobadoresApi,
  CambiarEtapaCuerpo,
  CancelarCuerpo,
  CompraApi,
  CorreoSaApi,
  DeclararEnvioSaCuerpo,
  DesmarcarPagoCuerpo,
  GuardarPagosCuerpo,
  HojaPagosApi,
  MarcarPagoCuerpo,
  RespuestaDesmarcarPagoApi,
  RespuestaGuardarPagosApi,
  RespuestaMarcarPagoApi,
  EditarOcCuerpo,
  EnviarCorreoSaCuerpo,
  ExternoSaCuerpo,
  RespuestaEtapaApi,
  RespuestaSaCuerpo,
  EstadoCompra,
  EventoCompraApi,
  Mes,
  OrigenCompra,
  ProveedorApi,
  RecibirCuerpo,
  RespuestaCrearCompraApi,
  RespuestaEdicionApi,
  RespuestaEditarOcApi,
  ReporteImportacionComprasApi,
  ResumenAprobacionesApi,
  VistaPreviaConfirmarApi,
} from "./tipos-api";

/**
 * Lecturas y acciones de las pantallas de compras de M8 (ficha 08, §7), contra las rutas reales de `/api/compras/**` (T3b). Los proveedores
 * van con `useColeccion` (patrón del repositorio). La lista y una compra van con `useLectura`: la lista se filtra en el servidor con varios
 * controles a la vez y `useLectura` descarta las respuestas fuera de orden (con `useColeccion` una respuesta lenta del filtro anterior
 * podía pisar a la del actual). Nunca se habla con Supabase desde aquí.
 * Las escrituras de `0.13.0` son de admin y planner (`requirePlanner`): la pantalla oculta los botones al comprador, pero la API manda.
 */
export { useAccion };

/**
 * Filtros de `GET /api/compras` que la pantalla manda al servidor. `llegada_desde` y `llegada_hasta` son meses (`aaaa-mm`) de entrega; el
 * texto libre (`q`) se aplica en el navegador, que además busca en la nota.
 */
export type FiltrosCompras = {
  estado?: EstadoCompra;
  proveedor_id?: string;
  origen?: OrigenCompra;
  llegada_desde?: Mes;
  llegada_hasta?: Mes;
  genero_id?: string;
  mundo_id?: string;
  linea_id?: string;
  marca_id?: string;
  mio?: boolean;
  por_confirmar?: boolean;
  /** Ficha 08b-1b: solo compras con algún hito vencido (la API solo admite «vencido»). */
  proximo_hito?: "vencido";
  /** 08p (§4.3): solo las no canceladas sin forma de pago, cuyos pagos no cuadran o con avisos de fecha. */
  forma_pago?: FiltroFormaPago;
  /** Ficha 08b: un viaje concreto o `sin_viaje`. Nunca «todos» (eso es no mandarlo) y nunca se lee de la cookie: llega explícito (R22). */
  viaje_id?: string;
  /** Ficha 08b: compras con alguna entrega asignada a ese embarque. */
  embarque_id?: string;
  /** 08h: trae el historial de etapas de cada compra (la hoja `ETAPAS` del Excel); sin él, `etapas` va vacío. */
  con_etapas?: boolean;
};

export function urlCompras(f: FiltrosCompras = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    q.set(k, v === true ? "1" : String(v));
  }
  const s = q.toString();
  return s === "" ? "/api/compras" : `/api/compras?${s}`;
}

export const urlCompra = (id: string): string => `/api/compras/${id}`;
export const URL_PROVEEDORES = "/api/compras/proveedores";
export const URL_IMPORTAR_COMPRAS = "/api/compras/importar";

const SIN_COMPRAS: CompraApi[] = [];

/**
 * La lista de compras (con líneas y entregas; el historial va vacío). Mientras llega la lista del filtro nuevo conserva la anterior
 * (`cargando` indica que se relee). Recarga con `recargar()` tras cada escritura. Con `filtros = null` no lee nada: la pantalla espera a
 * saber el viaje activo para no pedir primero todo y después el filtrado.
 */
export function useCompras(filtros: FiltrosCompras | null = {}) {
  const lectura = useLectura<CompraApi[]>(filtros === null ? null : urlCompras(filtros), true);
  return { ...lectura, datos: lectura.datos ?? SIN_COMPRAS };
}

/** Una compra con su historial; sin id no lee nada (`datos = null`). */
export function useCompra(id: string | null) {
  return useLectura<CompraApi>(id === null ? null : urlCompra(id));
}

export function useProveedores() {
  return useColeccion<ProveedorApi>(URL_PROVEEDORES);
}

/**
 * Las marcas para el filtro de la lista (`GET /api/marcas`, de todos los roles); con `activo = false` no lee nada. Desde la caché de
 * catálogos de la pestaña (UX 6 §3.3.3): misma forma que `useLectura`, más `actualizando` y `alDia`.
 */
export function useMarcas(activo = true) {
  return useCatalogo(activo ? "marcas" : null);
}

/** «Confirmar ingreso» (`POST …/recibir`): registra la recepción con el mes X y devuelve la compra al día. */
export const confirmarIngreso = (compraId: string, cuerpo: RecibirCuerpo) => api.post<CompraApi>(`${urlCompra(compraId)}/recibir`, cuerpo);

/** Quita un ingreso confirmado (`DELETE …/recepciones/[id]?revision=`). */
export const quitarIngreso = (compraId: string, recepcionId: string, revision: number) =>
  api.delete<CompraApi>(`${urlCompra(compraId)}/recepciones/${recepcionId}?revision=${revision}`);

/** Cancela la compra; con ingresos registrados cierra el saldo (§0.11). */
export const cancelarCompra = (compraId: string, cuerpo: CancelarCuerpo) => api.post<CompraApi>(`${urlCompra(compraId)}/cancelar`, cuerpo);

/**
 * «Registrar OC» / «Cambiar OC» (`PUT …/oc`, ficha 08b-1b §2.11). `antes` es la OC que vio el formulario: si otra persona la cambió, la API
 * responde `409 oc_cambio`. La revisión de la compra no sube.
 */
export const editarOc = (compraId: string, cuerpo: EditarOcCuerpo) => api.put<RespuestaEditarOcApi>(`${urlCompra(compraId)}/oc`, cuerpo);

export const leerHistorial = (compraId: string) => api.get<EventoCompraApi[]>(`${urlCompra(compraId)}/historial`);

/** 08k (§3.4): el proveedor elegido (o creado) para un nombre del archivo que no entraba. Hasta 200, sin repetir nombre. */
export type ResolucionProveedorCuerpo = { nombre: string; proveedor_id: string };

/**
 * `POST /api/compras/importar` (`archivo_nombre` da el motivo «Importado de <archivo>» al cambio de OC, 08b-1b §3.7). 08k:
 * `resoluciones_proveedor` dice qué proveedor usar para cada nombre del archivo que no existe o no tiene contacto para compras.
 */
export type ImportarComprasPeticion = {
  modo: "previsualizar" | "aplicar";
  carga_inicial: boolean;
  /** Puede ir vacía si `pagos` trae filas (completar compras que ya existen). */
  filas: Record<string, string>[];
  /** 08p E2: la hoja `PAGOS`; la posición en la lista es la fila de Excel (las filas vacías las ignora la API). */
  pagos?: FilaPagoImportacion[];
  archivo_nombre?: string;
  motivo?: string;
  resoluciones_proveedor?: ResolucionProveedorCuerpo[];
  /** 08n (§3.2): las correcciones hechas en pantalla (marca, GML, llegada, entregas, viaje y embarque). Hasta 2 000. */
  correcciones?: CorreccionImportar[];
};
export const importarCompras = (cuerpo: ImportarComprasPeticion) => api.post<ReporteImportacionComprasApi>(URL_IMPORTAR_COMPRAS, cuerpo);

// ─── Captura manual, edición y confirmación (ficha 08g, `0.13.1`) ───

/** Proveedores ACTIVOS con su moneda habitual (`GET /api/compras/proveedores?activos=1`): el autocompletado de la captura. */
export const URL_PROVEEDORES_ACTIVOS = "/api/compras/proveedores?activos=1";

export function useProveedoresActivos(activo = true) {
  return useLectura<ProveedorListadoApi[]>(activo ? URL_PROVEEDORES_ACTIVOS : null);
}

/** Agrupaciones de marca activas (`GET /api/agrupaciones-marca`, los tres roles): el conmutador «Marca o agrupación» de la línea. */
export function useAgrupacionesMarca(activo = true) {
  return useCatalogo(activo ? "agrupaciones_marca" : null);
}

/** Tiendas activas (`GET /api/tiendas?tipo=Tienda`, los tres roles): el destino «Tienda» de la línea. */
export function useTiendasDestino(activo = true) {
  return useCatalogo(activo ? "tiendas_destino" : null);
}

/** «Guardar borrador» de una compra nueva (`POST /api/compras`, `201`): nace en borrador con sus líneas. */
export const crearCompra = (cuerpo: CrearCompraCuerpo) => api.post<RespuestaCrearCompraApi>("/api/compras", cuerpo);

/** «Editar cabecera» (`PATCH /api/compras/[id]`): solo los campos que cambian, con la revisión vista y el motivo si no es borrador. */
export const editarCabecera = (compraId: string, cuerpo: EditarCompraCuerpo) => api.patch<RespuestaEdicionApi>(urlCompra(compraId), cuerpo);

/** «+ Agregar línea» en el detalle (`POST /api/compras/[id]/lineas`, `201`). */
export const agregarLinea = (compraId: string, cuerpo: GuardarLineaCuerpo) => api.post<RespuestaEdicionApi>(`${urlCompra(compraId)}/lineas`, cuerpo);

/** «Editar» una línea (`PATCH /api/compras/[id]/lineas/[lineaId]`): la línea entera con sus entregas. */
export const editarLinea = (compraId: string, lineaId: string, cuerpo: GuardarLineaCuerpo) => api.patch<RespuestaEdicionApi>(`${urlCompra(compraId)}/lineas/${lineaId}`, cuerpo);

/** «Quitar» una línea (`DELETE …/lineas/[lineaId]?revision=&motivo=`): la desactiva, nunca la borra. */
export function quitarLinea(compraId: string, lineaId: string, revision: number, motivo: string | null) {
  const q = new URLSearchParams({ revision: String(revision) });
  if (motivo !== null && motivo.trim() !== "") q.set("motivo", motivo.trim());
  return api.delete<RespuestaEdicionApi>(`${urlCompra(compraId)}/lineas/${lineaId}?${q.toString()}`);
}

/** «Confirmar compra» (`POST …/confirmar`): borrador → confirmada; con exceso exige la justificación. */
export const confirmarCompra = (compraId: string, cuerpo: ConfirmarCuerpo) => api.post<CompraApi>(`${urlCompra(compraId)}/confirmar`, cuerpo);

/** Vista previa de confirmar (`POST …/confirmar?previsualizar=1`): exceso, lotes sin reparto y repartos que cambian, sin escribir. */
export const previsualizarConfirmar = (compraId: string, revision: number) =>
  api.post<VistaPreviaConfirmarApi>(`${urlCompra(compraId)}/confirmar?previsualizar=1`, { revision } satisfies ConfirmarCuerpo);

/**
 * La vista previa de confirmar, pedida al abrir el diálogo y cada vez que cambia la revisión (`clave`). Es un `POST` que no escribe: se
 * dispara desde un efecto y el estado solo se toca dentro de la promesa (react-hooks/set-state-in-effect); las respuestas fuera de orden se
 * descartan. `recargar()` la vuelve a pedir.
 */
export function useVistaPreviaConfirmar(compraId: string, revision: number) {
  const clave = `${compraId}|${revision}`;
  const [estado, setEstado] = useState<{ clave: string; datos: VistaPreviaConfirmarApi | null; error: ErrorAccion | null } | null>(null);
  const secuencia = useRef(0);
  const pedir = useCallback(() => {
    const numero = ++secuencia.current;
    return previsualizarConfirmar(compraId, revision)
      .then((d) => {
        if (numero === secuencia.current) setEstado({ clave, datos: d, error: null });
      })
      .catch((e: unknown) => {
        if (numero === secuencia.current) setEstado({ clave, datos: null, error: { mensaje: mensajeError(e), codigo: codigoDeError(e), detalle: e instanceof ErrorApi ? e.cuerpo : null } });
      });
  }, [compraId, revision, clave]);
  useEffect(() => {
    void pedir();
  }, [pedir]);
  const vigente = estado?.clave === clave ? estado : null;
  return { datos: vigente?.datos ?? null, error: vigente?.error ?? null, cargando: vigente === null, recargar: pedir };
}

// ─── Etapas de una compra (ficha 08h §3.2) ───

export const URL_APROBADORES = "/api/compras/aprobadores";
export const URL_RESUMEN_APROBACIONES = "/api/compras/aprobaciones/resumen";

/**
 * Enviar a aprobación, aprobar (JPA o SA, también en sustitución), devolver a negociación o desestimar (`POST /api/compras/[id]/etapa`). La
 * API decide el permiso fino y responde la compra releída; emitir la OC es `confirmarCompra`.
 */
export const cambiarEtapa = (compraId: string, cuerpo: CambiarEtapaCuerpo) => api.post<RespuestaEtapaApi>(`${urlCompra(compraId)}/etapa`, cuerpo);

/** Quién aprueba como JPA y como SA (`GET /api/compras/aprobadores`, todos los roles); `candidatos` solo le llega al admin. */
export function useAprobadores(activo = true) {
  return useLectura<AprobadoresApi>(activo ? URL_APROBADORES : null);
}

/** Reemplaza los aprobadores de un paso (`PUT /api/compras/aprobadores`, solo admin). */
export const guardarAprobadores = (cuerpo: { paso: "jpa" | "sa"; perfil_ids: string[] }) => api.put<AprobadoresApi>(URL_APROBADORES, cuerpo);

/** Las compras que esperan mi aprobación y las que esperan su OC (`GET /api/compras/aprobaciones/resumen`, R-18). */
export function useResumenAprobaciones(activo = true) {
  return useLectura<ResumenAprobacionesApi>(activo ? URL_RESUMEN_APROBACIONES : null);
}

// ─── Aprobación de SA por correo (ficha 08h §12.4) ───

export const urlCorreoSa = (compraId: string): string => `${urlCompra(compraId)}/correo-sa`;

/** La vista previa del correo a SA y su respaldo `mailto:` (`GET …/correo-sa`, solo gestores). Con `null` no lee. */
export function useCorreoSa(compraId: string | null) {
  return useLectura<CorreoSaApi>(compraId === null ? null : urlCorreoSa(compraId));
}

/** «Enviar ahora» / «Reenviar a SA» por el servicio (`POST …/correo-sa/enviar`): un fallo del proveedor responde 200 con `resultado: "fallido"`. */
export const enviarCorreoSa = (compraId: string, cuerpo: EnviarCorreoSaCuerpo) => api.post<RespuestaEtapaApi>(`${urlCorreoSa(compraId)}/enviar`, cuerpo);

/** «Ya lo envié» desde mi correo (`POST …/correo-sa`, `via` = `mailto` o `copiar`). */
export const declararEnvioSa = (compraId: string, cuerpo: DeclararEnvioSaCuerpo) => api.post<CompraApi>(urlCorreoSa(compraId), cuerpo);

/** Anotar la respuesta de SA por correo (`POST …/etapa/sa-correo`): aprobar → «Aprobación SA»; devolver → «Negociación». */
export const registrarRespuestaSa = (compraId: string, cuerpo: RespuestaSaCuerpo) => api.post<CompraApi>(`${urlCompra(compraId)}/etapa/sa-correo`, cuerpo);

/** Alta de un SA externo (`POST /api/compras/aprobadores/externos`, solo admin). */
export const agregarExternoSa = (cuerpo: ExternoSaCuerpo) => api.post<AprobadoresApi>(`${URL_APROBADORES}/externos`, cuerpo);

/** Baja de un SA externo (`DELETE /api/compras/aprobadores/externos/[aprobadorId]`, solo admin). */
export const quitarExternoSa = (aprobadorId: string) => api.delete<AprobadoresApi>(`${URL_APROBADORES}/externos/${encodeURIComponent(aprobadorId)}`);

// ─── 08p · forma de pago y hoja «Pagos comprometidos» ───

/** `PUT /api/compras/[id]/pagos` (`requireUser`; el permiso fino lo deciden `puedeEditarPagos` y la base). La lista COMPLETA de partes. */
export const guardarPagos = (compraId: string, cuerpo: GuardarPagosCuerpo) => api.put<RespuestaGuardarPagosApi>(`${urlCompra(compraId)}/pagos`, cuerpo);

/** `POST …/pagos/[pagoId]/pagado` (los cuatro roles, compra con OC emitida). `esperado` = fecha y monto de la parte tal como se vieron. */
export const marcarPago = (compraId: string, pagoId: string, cuerpo: MarcarPagoCuerpo) => api.post<RespuestaMarcarPagoApi>(`${urlCompra(compraId)}/pagos/${pagoId}/pagado`, cuerpo);

/** `POST …/pagos/[pagoId]/desmarcar` (`requirePlanner`: admin, planner y gerente de compras), con motivo. */
export const desmarcarPago = (compraId: string, pagoId: string, cuerpo: DesmarcarPagoCuerpo) => api.post<RespuestaDesmarcarPagoApi>(`${urlCompra(compraId)}/pagos/${pagoId}/desmarcar`, cuerpo);

export const URL_HOJA_PAGOS = "/api/compras/pagos";

/**
 * La hoja «Pagos comprometidos» (`GET /api/compras/pagos`, los cuatro roles). Los filtros se aplican en el navegador. `pagados` (E2, «Mostrar
 * pagados») pide además lo pagado en los últimos 12 meses; mientras llega se sigue viendo la lectura anterior.
 */
export function useHojaPagos(pagados = false) {
  return useLectura<HojaPagosApi>(pagados ? `${URL_HOJA_PAGOS}?pagados=1` : URL_HOJA_PAGOS, true);
}

/** El IGV vigente de Parámetros teóricos (M15) para el «Valor para pagar» de una compra nueva (`GET /api/precios-objetivo/parametros`, `requireUser`). */
export function useIgvVigente(activo = true) {
  const lectura = useLectura<{ vigente: { igv_pct: number } | null }>(activo ? "/api/precios-objetivo/parametros" : null);
  return { igvPct: lectura.datos?.vigente?.igv_pct ?? null, cargando: lectura.cargando, error: lectura.error };
}

/** La ficha de un proveedor (país y condiciones de pago para el editor de la forma de pago); sin id no lee nada. */
export function useFichaProveedorPagos(proveedorId: string | null) {
  const lectura = useLectura<{ pais: string | null; condiciones_pago: string | null }>(proveedorId ? `${URL_PROVEEDORES}/${proveedorId}` : null);
  return { pais: lectura.datos?.pais ?? null, condiciones: lectura.datos?.condiciones_pago ?? null };
}
