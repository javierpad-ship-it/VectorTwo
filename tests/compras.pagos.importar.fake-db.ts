import { escenario, tablaDe, type Fila } from "./compras.fake-db";
import { clienteAgrupadores, type Respuesta } from "./agrupadores.fake-db";

/**
 * Doble de las dos funciones de la `0067` (ficha 08p E2, §15.1) sobre la base en memoria: `importar_compra_con_pagos` (envoltorio de
 * `importar_compra`, que atiende la base falsa de compras) y `completar_pagos_compra`, con el MISMO orden de comprobaciones que el SQL y
 * deshaciendo TODO con `CP002` y `CP003`. El actor se lee de la tabla `perfiles`. Lo demás lo atiende `clienteAgrupadores()`. Todo inventado.
 */

type Actor = { perfil_id: string | null; restringido?: boolean };
type Parte = { tipo: string; fecha: string; monto: number; nota?: string | null; pagado_el?: string | null };

const HOY = "2026-12-18";
let contador = 1;
const id = () => `f3000000-0000-4000-8000-${String(contador++).padStart(12, "0")}`;
const no = (motivo: string): Respuesta => ({ data: { ok: false, motivo }, error: null });
const errorPg = (code: string, message: string, details: string): Respuesta => ({ data: null, error: { code, message, details, hint: null } as never });

/** Respuestas forzadas por función (carreras y fallos de la base); `null` = la atiende el doble. */
export const forzarPagos: Record<string, (args: Record<string, unknown>) => Respuesta | null> = {};
export function reiniciarImportarPagos(): void {
  contador = 1;
  for (const k of Object.keys(forzarPagos)) delete forzarPagos[k];
}

const perfilDe = (a: Actor) => tablaDe("perfiles").find((p) => p.id === a.perfil_id && p.activo === true) ?? null;
const guardadasDe = (compraId: unknown) => tablaDe("compra_pagos").filter((p) => p.compra_id === compraId);
const contar = (xs: string[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());

/** `compra_escribir_pagos_si_faltan`. */
function escribirSiFaltan(compra: Fila, conIgv: boolean, pagos: Parte[], motivo: string | null, actor: Actor): Respuesta {
  if (!Array.isArray(pagos) || pagos.length === 0 || pagos.length > 24) return errorPg("CP003", "pagos_invalidos", "la forma de pago lleva de 1 a 24 partes");
  const guardadas = guardadasDe(compra.id);
  const revision = () => Number(compra.pagos_revision ?? 0);
  if (guardadas.length > 0) {
    const k = (p: Parte | Fila) => `${p.tipo}|${p.fecha}|${Number(p.monto).toFixed(2)}`;
    const a = contar(pagos.map(k));
    const g = contar(guardadas.map(k));
    const pagadasG = contar(guardadas.map((p) => `${k(p)}|${p.pagado_el ?? ""}`));
    const distintos =
      (compra.pagos_con_igv === true) !== conIgv ||
      a.size !== g.size ||
      [...a].some(([x, n]) => g.get(x) !== n) ||
      [...contar(pagos.filter((p) => p.pagado_el).map((p) => `${k(p)}|${p.pagado_el}`))].some(([x, n]) => n > (pagadasG.get(x) ?? 0));
    return { data: { pagos: distintos ? "distintos" : "sin_cambios", pagos_revision: revision() }, error: null };
  }
  const perfil = perfilDe(actor)!;
  const admite = ["admin", "planner", "gerente_compras"].includes(String(perfil.rol)) && actor.restringido !== true && compra.etapa === "oc_emitida";
  for (const [i, p] of pagos.entries()) {
    if (p.pagado_el && !admite) return errorPg("CP002", "pagado_no_admitido", String(i));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha)) return errorPg("CP003", "pagos_invalidos", `la parte ${i} no tiene una fecha aaaa-mm-dd`);
    if (typeof p.monto !== "number" || p.monto <= 0 || Math.abs(p.monto * 100 - Math.round(p.monto * 100)) > 1e-6) return errorPg("CP003", "pagos_invalidos", `la parte ${i} tiene un monto fuera de rango`);
    if (p.pagado_el && (p.pagado_el > HOY || p.pagado_el < "2020-01-01")) return errorPg("CP003", "pagos_invalidos", `la parte ${i} tiene un pagado_el futuro`);
  }
  for (const p of pagos) {
    const pagado = p.pagado_el ?? null;
    tablaDe("compra_pagos").push({ id: id(), compra_id: compra.id, tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota ?? null, pagado_el: pagado, pagado_por_id: pagado ? perfil.id : null, pagado_por_nombre: pagado ? perfil.nombre : null, pagado_registrado_at: pagado ? "2026-12-18T15:00:00Z" : null, created_at: "2026-12-18T15:00:00Z", updated_at: "2026-12-18T15:00:00Z" });
  }
  compra.pagos_con_igv = conIgv;
  compra.pagos_revision = revision() + 1;
  tablaDe("compra_eventos").push({ id: id(), compra_id: compra.id, linea_id: null, accion: "definir_pagos", antes: null, despues: null, motivo, resumen: "Forma de pago importada", perfil_id: perfil.id, usuario_nombre: perfil.nombre, created_at: "2026-12-18T15:00:00Z" });
  return { data: { pagos: "completados", pagos_revision: revision() }, error: null };
}

function completar(a: Record<string, unknown>): Respuesta {
  const actor = a.p_actor as Actor;
  const perfil = perfilDe(actor);
  if (!perfil) return no("sin_permiso");
  if (typeof a.p_con_igv !== "boolean") return no("datos_invalidos");
  const compra = tablaDe("compras").find((c) => c.id === a.p_compra);
  if (!compra) return no("no_encontrada");
  if (compra.estado === "cancelada") return no("compra_cancelada");
  if ((perfil.rol === "comprador" || actor.restringido === true) && (compra.estado !== "borrador" || compra.perfil_id !== perfil.id)) return no("solo_borrador_propio");
  if (Number(compra.pagos_revision ?? 0) !== a.p_pagos_revision) return no("pagos_cambio");
  if (compra.estado !== "borrador" && !a.p_motivo && guardadasDe(compra.id).length === 0) return no("motivo_requerido");
  const r = escribirSiFaltan(compra, a.p_con_igv, a.p_pagos as Parte[], a.p_motivo as string | null, actor);
  return r.error ? r : { data: { ok: true, compra_id: compra.id, ...(r.data as object) }, error: null };
}

export function clienteImportarPagos() {
  const base = clienteAgrupadores();
  const importar = async (a: Record<string, unknown>): Promise<Respuesta> => {
    const { pagos, pagos_con_igv, ...compra } = a.p_compra as Record<string, unknown>;
    if (!perfilDe(a.p_actor as Actor)) return no("sin_permiso");
    if (typeof pagos_con_igv !== "boolean") return no("datos_invalidos");
    const foto = structuredClone(escenario.tablas);
    const numero = escenario.contadorNumero;
    const r = await base.rpc("importar_compra", { p_compra: compra, p_actor: a.p_actor });
    // La llamada interna del envoltorio no es del servicio: fuera del registro.
    escenario.llamadas.splice(escenario.llamadas.findLastIndex((l) => l.nombre === "importar_compra"), 1);
    const d = r.data as { ok: boolean; compra_id: string; creada: boolean } | null;
    if (r.error || !d?.ok) return r;
    const p = escribirSiFaltan(tablaDe("compras").find((c) => c.id === d.compra_id)!, pagos_con_igv, pagos as Parte[], (compra.motivo as string | undefined) ?? null, a.p_actor as Actor);
    if (p.error) {
      escenario.tablas = foto;
      escenario.contadorNumero = numero;
      return p;
    }
    return { data: { ...d, ...(p.data as object), ...(d.creada ? { pagos: "definidos" } : {}) }, error: null };
  };
  return {
    from: base.from,
    rpc: (nombre: string, args: Record<string, unknown> = {}): Promise<Respuesta> => {
      if (nombre !== "importar_compra_con_pagos" && nombre !== "completar_pagos_compra") return base.rpc(nombre, args);
      escenario.llamadas.push({ nombre, args });
      const forzada = forzarPagos[nombre]?.(args);
      if (forzada) return Promise.resolve(forzada);
      return nombre === "completar_pagos_compra" ? Promise.resolve(completar(args)) : importar(args);
    },
  };
}
