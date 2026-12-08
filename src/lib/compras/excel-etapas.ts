import type { Hoja } from "@/lib/proyeccion/excel";
import { celdaSegura } from "@/lib/mesa/excel";
import { ETIQUETA_ETAPA, etapaDeCompra } from "./etapas";
import type { EtapaCompra } from "./tipos";
import type { CompraApi } from "./tipos-api";

/**
 * Hoja pura `ETAPAS` y columnas de etapa de la hoja `COMPRAS` (ficha 08h §3.2). Vive en compras (como `agrupadores/excel.ts`) para que
 * `lib/flujo/excel.ts` no dependa de las reglas de etapas: solo arma filas a partir de lo que la pantalla ya tiene.
 */

const si = (v: boolean) => (v ? "Sí" : "No");

/** 08h: la etapa de una compra de la API (sin ella, la que le daría la migración). */
export const etapaDeCompraApi = (c: CompraApi): EtapaCompra => etapaDeCompra({ estado: c.estado, etapa: c.etapa ?? null, confirmada_at: c.confirmada_por?.at ?? null, origen: c.origen });

/** `2026-12-04T15:02:00Z` → `2026-12-04 10:02` (hora de Lima); el texto tal cual si no es una fecha. */
export function fechaHoraLima(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${v("year")}-${v("month")}-${v("day")} ${v("hour")}:${v("minute")}`;
}

/** El rótulo de la etapa de una compra para la columna `ETAPA` de `COMPRAS`. */
export const etiquetaEtapaExcel = (c: CompraApi): string => ETIQUETA_ETAPA[etapaDeCompraApi(c)];

const ETIQUETA_ACCION_ETAPA_EXCEL: Record<NonNullable<CompraApi["etapas"]>[number]["accion"], string> = {
  crear: "Creada",
  importar: "Importada",
  proponer: "Enviada a aprobación",
  aprobar_jpa: "Aprobada como JPA",
  aprobar_sa: "Aprobada como SA",
  emitir_oc: "OC emitida",
  devolver: "Devuelta a negociación",
  desestimar: "Desestimada",
  migracion: "Migración a etapas",
};

/**
 * Hoja `ETAPAS` (08h §3.2): una fila por cambio de etapa de cada compra (`compra_etapa_cambios`), del más antiguo al más reciente. Necesita
 * las compras leídas con `con_etapas=1`; sin historial queda solo la cabecera. Los textos libres (proveedor, motivo, usuario) van con
 * `celdaSegura` (un texto que empieza por `=`, `+`, `-` o `@` lleva un apóstrofo delante; seguridad B4); las demás celdas son rótulos fijos,
 * fechas o números de la app y no se tocan.
 */
export function hojaEtapas(compras: readonly CompraApi[]): Hoja {
  const hoja: Hoja = [["NÚMERO", "OC", "PROVEEDOR", "FECHA", "ACCIÓN", "DESDE", "HACIA", "MOTIVO", "EN SUSTITUCIÓN", "SIN APROBACIÓN", "USUARIO", "ROL"]];
  for (const c of compras) {
    for (const x of c.etapas ?? []) {
      hoja.push([
        c.numero,
        c.numero_oc,
        celdaSegura(c.proveedor.nombre),
        fechaHoraLima(x.created_at),
        ETIQUETA_ACCION_ETAPA_EXCEL[x.accion] ?? x.accion,
        x.desde ? ETIQUETA_ETAPA[x.desde] : null,
        ETIQUETA_ETAPA[x.hacia],
        celdaSegura(x.motivo),
        si(x.en_sustitucion),
        si(x.sin_aprobacion),
        celdaSegura(x.usuario_nombre),
        x.rol,
      ]);
    }
  }
  return hoja;
}

