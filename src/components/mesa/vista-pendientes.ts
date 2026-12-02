import { formatearNumero, plural } from "@/lib/formato";

/**
 * Láminas aprobadas en la mesa de decisión que faltan escribir en una proyección (ficha 07j E2, §4.8 y §5.7 «Efectos en M7»). Puro: lo usan el acceso
 * de Inicio («Mesa de decisión: n pendientes») y el aviso de Cerrar y Archivar de Proyección de unidades. Es un aviso: nunca bloquea nada.
 */

export const URL_PENDIENTES_MESA = "/api/mesa/pendientes";
export const RUTA_MESA = "/planificacion/mesa";

/** `GET /api/mesa/pendientes?proyeccion=` (sin `proyeccion`: la proyección en trabajo más reciente). */
export const urlPendientesMesa = (proyeccionId: string | null = null): string =>
  proyeccionId ? `${URL_PENDIENTES_MESA}?proyeccion=${encodeURIComponent(proyeccionId)}` : URL_PENDIENTES_MESA;

/** Respuesta de `GET /api/mesa/pendientes` (el contrato de `servicio-pendientes.ts`). */
export type PendientesMesaApi = {
  proyeccion: { id: string; nombre: string; anio: number } | null;
  pendientes: number;
  laminas: { lamina_id: string; titulo: string; estado_escritura: "sin_escribir" | "escrita_otra_version" }[];
  aviso: string | null;
};

/** `aviso_mesa` de la respuesta de Cerrar y Archivar (`null` sin láminas sin escribir). */
export type AvisoMesaProyeccionApi = { laminas_sin_escribir: number; mensaje: string } | null;

/** La mesa con la proyección destino elegida y su año (la mesa lee `anio` y `proyeccion` de la URL). */
export function enlaceMesa(p: { id: string; anio: number } | null): string {
  if (!p) return RUTA_MESA;
  const q = new URLSearchParams({ anio: String(p.anio), proyeccion: p.id });
  return `${RUTA_MESA}?${q.toString()}`;
}

export type VistaAccesoMesa = { tipo: "nada" } | { tipo: "acceso"; texto: string; detalle: string; enlace: string };

/** Inicio: «Mesa de decisión: 3 pendientes» con la proyección destino; nada sin proyección en trabajo o con 0 pendientes (sin ruido). */
export function vistaAccesoMesa(r: PendientesMesaApi | null | undefined): VistaAccesoMesa {
  if (!r || !r.proyeccion || !(r.pendientes > 0)) return { tipo: "nada" };
  return {
    tipo: "acceso",
    texto: `Mesa de decisión: ${formatearNumero(r.pendientes)} ${r.pendientes === 1 ? "pendiente" : "pendientes"}`,
    detalle: `${plural(r.pendientes, "lámina aprobada sin escribir", "láminas aprobadas sin escribir")} en ${r.proyeccion.nombre}.`,
    enlace: enlaceMesa(r.proyeccion),
  };
}

/** Lee `aviso_mesa` de una respuesta de Cerrar o Archivar; `null` si no viene o no trae láminas. */
export function avisoMesaDe(r: unknown): AvisoMesaProyeccionApi {
  if (!r || typeof r !== "object") return null;
  const a = (r as { aviso_mesa?: unknown }).aviso_mesa;
  if (!a || typeof a !== "object") return null;
  const o = a as { laminas_sin_escribir?: unknown; mensaje?: unknown };
  if (typeof o.mensaje !== "string" || o.mensaje.trim() === "") return null;
  const n = typeof o.laminas_sin_escribir === "number" && Number.isFinite(o.laminas_sin_escribir) ? o.laminas_sin_escribir : 0;
  return n > 0 ? { laminas_sin_escribir: n, mensaje: o.mensaje } : null;
}

/** El aviso previo de Cerrar y Archivar: el texto del servidor y lo que no se escribió (hasta 5 títulos). `null` con 0 pendientes. */
export function textoAvisoPrevioMesa(r: PendientesMesaApi | null | undefined): { texto: string; laminas: string | null } | null {
  if (!r || !(r.pendientes > 0)) return null;
  const texto = r.aviso ?? (r.pendientes === 1 ? "1 lámina aprobada en la mesa de decisión no está escrita en esta proyección." : `${formatearNumero(r.pendientes)} láminas aprobadas en la mesa de decisión no están escritas en esta proyección.`);
  const titulos = r.laminas.map((l) => l.titulo);
  const laminas = titulos.length === 0 ? null : titulos.length > 5 ? `${titulos.slice(0, 5).join(" · ")} y ${formatearNumero(titulos.length - 5)} más` : titulos.join(" · ");
  return { texto, laminas };
}

export const TEXTO_NO_BLOQUEA = "Es un aviso: no impide seguir.";
