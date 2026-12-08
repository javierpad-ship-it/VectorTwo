import type { ProyeccionApi, RespuestaProyeccionApi } from "./tipos-api";
import type { SaludApi, SaludBarataApi } from "./salud";
import type { Cubre, FuenteCompras, MotivoFoto, TipoFotoApi } from "./viva-reglas";

/**
 * 07k (E1): contratos de la API de la proyección viva (§3.2 y §3.3). Solo tipos: los comparten el servidor y el navegador.
 */

export type { SaludApi, SaludBarataApi, SaludGrupo, SaludGravedad } from "./salud";
export type { Cubre, FuenteCompras, MotivoFoto, TipoFotoApi } from "./viva-reglas";

/** La foto de referencia de `(año de la viva, k')`. `es_la_viva = true` cuando todavía no existe (R6: la viva no cambió desde entonces). */
export type FotoReferenciaApi = { id: string; nombre: string; periodo: string; es_la_viva: boolean };

/** `GET /api/proyeccion/viva`. */
export type ProyeccionVivaApi = ProyeccionApi & {
  es_viva: true;
  revision: number;
  calculo_incompleto: boolean;
  salud: SaludApi[];
  foto_referencia: FotoReferenciaApi | null;
  /** Δ u por año entre la viva y su foto de referencia (`resumen.totales`); vacío si no hay foto (R6). */
  cambios_desde_foto: { anio: number; delta_u: number }[];
  ultimo_evento: { tipo: string; usuario_nombre: string; created_at: string } | null;
  /** Último mes publicado y terminado (`aaaa-mm`); `null` sin meses publicados. */
  k_prima: string | null;
};

/** `GET /api/proyeccion` desde 07k: lo de siempre (sin las fotos en `proyecciones`) más la viva (`null` antes del paso). */
export type RespuestaProyeccionConVivaApi = RespuestaProyeccionApi & { viva: ProyeccionVivaApi | null };

/** Una foto en la lista (`GET /api/proyeccion/fotos`) y la respuesta de «Guardar foto». */
export type FotoApi = {
  id: string;
  nombre: string;
  /** Uno de los cuatro tipos que ve Javier («Mensual» incluye la cerrada anterior). */
  motivo: TipoFotoApi;
  /** El motivo guardado en la base (`cerrada_anterior` se distingue para la nota «cerrada del 7-nov»). */
  motivo_db: string;
  /** Los meses (`aaaa-mm`) de los que es foto de referencia. */
  meses_referencia: string[];
  foto_tomada_at: string;
  /** «Automática» en las mensuales que toma el sistema. */
  foto_por_nombre: string;
  hasta_periodo: string;
  anio_en_curso: number;
  nota: string | null;
  totales: { anio: number; total: number }[];
};

export type ListaFotosApi = {
  fotos: FotoApi[];
  /** El «Archivo anterior»: archivadas y cerradas sin `foto_motivo` (de antes de 07k), solo en la primera página. */
  archivadas: ProyeccionApi[];
  /** Cursor de la página siguiente (`foto_tomada_at|id`), o `null`. */
  siguiente: string | null;
};

/** `POST /api/proyeccion/fotos` (foto manual). */
export type GuardarFotoCuerpo = { nombre: string; nota?: string | null };

/** §3.3: el origen de la demanda que ven Flujo, Huecos y Compras. */
export type OrigenProyeccionFlujoApi = {
  id: string;
  nombre: string;
  fuente: FuenteCompras;
  motivo_foto: MotivoFoto;
  cubre: Cubre;
  /** Revisión de la viva (sube una vez por transacción que la escribe); `null` sin viva (modo de transición). */
  revision: number | null;
  /** Cuándo cambió por última vez lo que lee Compras (`proyeccion_revision.cambiada_at`, o `updated_at`). */
  actualizada_at: string | null;
  hasta_periodo: string;
  foto_referencia: { id: string; nombre: string; periodo: string } | null;
  cambio_vs_foto_u: { anio: number; delta_u: number }[];
  salud_barata: SaludBarataApi;
};
