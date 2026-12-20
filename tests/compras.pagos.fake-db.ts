import { abortable } from "./rpc-abortable";
import { PERFILES, escenario, tablaDe, type Fila } from "./compras.fake-db";
import { clienteCaptura } from "./compras.captura.fake-db";

/**
 * Doble de las tres funciones de escritura de la forma de pago de la `0065` (ficha 08p §2.4) sobre la base en memoria de
 * `compras.fake-db.ts`: `guardar_pagos_compra`, `marcar_pago_compra` y `desmarcar_pago_compra`, en el MISMO orden de comprobaciones que el
 * SQL. El actor se lee de `PERFILES` (como la base lo lee de `perfiles`; el rol del cuerpo no cuenta). Ninguna sube `compras.revision`: suben
 * `pagos_revision` y `updated_by_*`, y dejan un evento. `crear_compra_con_pagos` y lo demás lo atiende `clienteCaptura()`. Todo inventado.
 */

type Actor = { perfil_id: string | null; nombre: string; restringido?: boolean };
type ParteEntrada = { id?: string; tipo: string; fecha: string; monto: number; nota?: string | null; pagado_el?: string | null };

let contador = 1;

/** Respuestas forzadas por nombre de función (antes que cualquier doble): simula errores de la base, como `CP001` en `crear_compra_con_pagos`. */
export const pagosEscenario: { forzar: Record<string, () => { data: unknown; error: unknown }> } = { forzar: {} };
const id = () => `f2000000-0000-4000-8000-${String(contador++).padStart(12, "0")}`;
const ahora = () => new Date(Date.UTC(2026, 11, 18, 13, 0, 0) + contador * 1000).toISOString();
const no = (motivo: string, extra: Record<string, unknown> = {}) => ({ data: { ok: false, motivo, ...extra }, error: null });
const errorPg = (code: string, message: string, details: string) => ({ data: null, error: { code, message, details, hint: null } });
const EN_APROBACION = ["propuesta", "aprobacion_jpa", "aprobacion_sa"];

export function reiniciarPagos(): void {
  contador = 1;
  pagosEscenario.forzar = {};
}

/** El perfil activo del actor, leído de «perfiles» (`PERFILES` en la base falsa). */
const perfilDe = (a: Actor) => Object.values(PERFILES).find((p) => p.id === a.perfil_id) ?? null;
const pagosDe = (compraId: string) => tablaDe("compra_pagos").filter((p) => p.compra_id === compraId);
const foto = (compra: Fila) => ({
  con_igv: compra.pagos_con_igv === true,
  partes: pagosDe(String(compra.id)).map((p) => ({ id: p.id, tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota, pagado_el: p.pagado_el })),
});

function tocar(compra: Fila, actor: { id: string; nombre: string }): void {
  compra.pagos_revision = Number(compra.pagos_revision ?? 0) + 1;
  compra.updated_by_id = actor.id;
  compra.updated_by_nombre = actor.nombre;
  compra.updated_at = ahora();
}

function evento(compra: Fila, actor: { id: string; nombre: string }, accion: string, antes: unknown, despues: unknown, motivo: string | null, resumen: string): void {
  tablaDe("compra_eventos").push({ id: id(), compra_id: compra.id, linea_id: null, accion, antes, despues, motivo, resumen, perfil_id: actor.id, usuario_nombre: actor.nombre, created_at: ahora() });
}

function guardar(a: Record<string, unknown>): Respuesta {
  const perfil = perfilDe(a.p_actor as Actor);
  if (!perfil) return no("sin_permiso");
  if (typeof a.p_con_igv !== "boolean") return no("datos_invalidos");
  const compra = tablaDe("compras").find((c) => c.id === a.p_compra);
  if (!compra) return no("no_encontrada");
  if (compra.estado === "cancelada") return no("compra_cancelada");
  const restringido = (a.p_actor as Actor).restringido === true || perfil.rol === "comprador";
  if (restringido && (compra.estado !== "borrador" || compra.perfil_id !== perfil.id)) return no("solo_borrador_propio");
  if (Number(compra.pagos_revision ?? 0) !== a.p_pagos_revision) return no("pagos_cambio");
  const previas = pagosDe(String(compra.id));
  if (EN_APROBACION.includes(String(compra.etapa)) && previas.length > 0) return no("en_aprobacion", { detalle: { etapa: compra.etapa } });
  const motivo = typeof a.p_motivo === "string" && a.p_motivo.trim() !== "" ? a.p_motivo.trim() : null;
  if (compra.estado !== "borrador" && motivo === null) return no("motivo_requerido");

  const entrada = (a.p_pagos ?? []) as ParteEntrada[];
  if (entrada.length === 0 || entrada.length > 24) return errorPg("CP003", "pagos_invalidos", "lista vacía o con más de 24 partes");
  for (const [i, p] of entrada.entries()) if (p.pagado_el != null) return errorPg("CP002", "pagado_no_admitido", String(i + 1));
  for (const p of entrada) if (p.id && !previas.some((x) => x.id === p.id)) return errorPg("CP003", "pagos_invalidos", "id de otra compra");
  for (const pagada of previas.filter((x) => x.pagado_el != null)) {
    const igual = entrada.find((p) => p.id === pagada.id);
    if (!igual || igual.tipo !== pagada.tipo || igual.fecha !== pagada.fecha || Number(igual.monto) !== Number(pagada.monto)) return errorPg("CP001", "pago_pagado", String(pagada.id));
  }
  const antes = foto(compra);
  const sello = ahora();
  const siguen = new Set(entrada.filter((p) => p.id).map((p) => p.id));
  escenario.tablas.compra_pagos = tablaDe("compra_pagos").filter((x) => x.compra_id !== compra.id || siguen.has(String(x.id)));
  for (const p of entrada) {
    const existente = p.id ? tablaDe("compra_pagos").find((x) => x.id === p.id) : undefined;
    if (existente) Object.assign(existente, { tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota ?? null, updated_at: sello });
    else tablaDe("compra_pagos").push({ id: id(), compra_id: compra.id, tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota ?? null, pagado_el: null, pagado_por_id: null, pagado_por_nombre: null, pagado_registrado_at: null, created_at: sello, updated_at: sello });
  }
  compra.pagos_con_igv = a.p_con_igv;
  tocar(compra, perfil);
  const accion = previas.length === 0 ? "definir_pagos" : "editar_pagos";
  evento(compra, perfil, accion, antes, foto(compra), motivo, typeof a.p_resumen === "string" ? a.p_resumen : "Forma de pago definida");
  return { data: { ok: true, compra_id: compra.id, pagos_revision: compra.pagos_revision, accion }, error: null };
}

/** Lo común de marcar y desmarcar: la compra, la parte y `p_esperado`. */
type Respuesta = { data: unknown; error: unknown };

function parteEsperada(a: Record<string, unknown>): { rechazo: Respuesta } | { compra: Fila; p: Fila } {
  const compra = tablaDe("compras").find((c) => c.id === a.p_compra);
  const p = tablaDe("compra_pagos").find((x) => x.id === a.p_pago && x.compra_id === a.p_compra);
  if (!compra || !p) return { rechazo: no("pago_no_encontrado") };
  const e = a.p_esperado as { fecha: string; monto: number };
  if (e.fecha !== p.fecha || Number(e.monto) !== Number(p.monto)) return { rechazo: no("pago_cambio") };
  return { compra, p };
}

function marcar(a: Record<string, unknown>): Respuesta {
  const perfil = perfilDe(a.p_actor as Actor);
  if (!perfil) return no("sin_permiso");
  const compra = tablaDe("compras").find((c) => c.id === a.p_compra);
  if (!compra || !tablaDe("compra_pagos").some((x) => x.id === a.p_pago && x.compra_id === a.p_compra)) return no("pago_no_encontrado");
  if (compra.etapa !== "oc_emitida") return no("sin_oc_emitida");
  const r = parteEsperada(a);
  if ("rechazo" in r) return r.rechazo;
  if (r.p.pagado_el != null) return no("ya_pagado");
  const fecha = String(a.p_fecha);
  if (fecha < "2020-01-01" || fecha > "2026-12-18") return no("fecha_invalida");
  const antes = { ...r.p };
  Object.assign(r.p, { pagado_el: fecha, pagado_por_id: perfil.id, pagado_por_nombre: perfil.nombre, pagado_registrado_at: ahora() });
  tocar(compra, perfil);
  evento(compra, perfil, "marcar_pago", antes, { ...r.p }, null, `Marcó pagado: ${r.p.tipo} del ${fecha}`);
  return { data: { ok: true, compra_id: compra.id, pago_id: r.p.id, pagos_revision: compra.pagos_revision }, error: null };
}

function desmarcar(a: Record<string, unknown>): Respuesta {
  const perfil = perfilDe(a.p_actor as Actor);
  if (!perfil || !["admin", "planner", "gerente_compras"].includes(perfil.rol)) return no("sin_permiso");
  const r = parteEsperada(a);
  if ("rechazo" in r) return r.rechazo;
  if (r.p.pagado_el == null) return no("no_pagado");
  const motivo = typeof a.p_motivo === "string" ? a.p_motivo.trim() : "";
  if (motivo === "" || motivo.length > 300) return no("motivo_requerido");
  const antes = { ...r.p };
  Object.assign(r.p, { pagado_el: null, pagado_por_id: null, pagado_por_nombre: null, pagado_registrado_at: null });
  tocar(r.compra, perfil);
  evento(r.compra, perfil, "desmarcar_pago", antes, { ...r.p }, motivo, `Quitó la marca de pagado: ${r.p.tipo}`);
  return { data: { ok: true, compra_id: r.compra.id, pago_id: r.p.id, pagos_revision: r.compra.pagos_revision }, error: null };
}

const FUNCIONES: Record<string, (a: Record<string, unknown>) => Respuesta> = {
  guardar_pagos_compra: guardar,
  marcar_pago_compra: marcar,
  desmarcar_pago_compra: desmarcar,
};

export const FUNCIONES_PAGOS = Object.keys(FUNCIONES);

/** `clienteCaptura()` más las tres funciones de la forma de pago. */
export function clientePagos() {
  const base = clienteCaptura();
  return {
    from: base.from,
    rpc: (nombre: string, args: Record<string, unknown> = {}) => {
      const forzada = pagosEscenario.forzar[nombre];
      if (forzada) {
        escenario.llamadas.push({ nombre, args });
        return abortable(Promise.resolve(forzada()));
      }
      const f = FUNCIONES[nombre];
      if (!f) return base.rpc(nombre, args);
      escenario.llamadas.push({ nombre, args });
      return abortable(Promise.resolve(f(args)));
    },
  };
}
