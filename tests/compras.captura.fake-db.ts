import { abortable } from "./rpc-abortable";
import { recalcularModelo } from "@/lib/compras/reglas";
import type { EstadoCompra } from "@/lib/compras/tipos";
import { MARCA_M8, NODO_M8, PERFIL, PROVEEDOR } from "./compras.fixture";
import { clienteFalso, escenario, tablaDe, type Fila } from "./compras.fake-db";

/**
 * Doble de las cinco funciones de la `0049` (ficha 08g §2.1) sobre la base en memoria de `compras.fake-db.ts`: `crear_compra`,
 * `editar_compra`, `guardar_linea`, `quitar_linea` y `confirmar_compra`, en el MISMO orden de comprobaciones que el SQL (compra →
 * cancelada → actor restringido → revisión → motivo → lo propio de cada una). Escriben en las tablas falsas, suben `revision` y dejan
 * UN evento por escritura (R7). Lo demás (lecturas, `importar_compra`, …) lo atiende `clienteFalso()` tal cual. Todo inventado.
 *
 * `capturaEscenario.asignadas` simula entregas con embarque (`compra_entrega_asignaciones`, R11): la función rechaza con
 * `entrega_asignada` (y `detalle.periodo`, `asignadas`, `embarque`) si la edición mueve o baja esa entrega o quita la línea.
 */

type Actor = { perfil_id: string | null; nombre: string; restringido?: boolean };
type Entrega = { periodo: string; unidades: number };
type Reparto = { entrega_periodo: string; marca_id: string; genero_mundo_linea_id: string; equivalencia_id: string | null; unidades: number; reparto_id: string | null; reparto_version: number | null; temporada: string | null; error_reparto_pp?: number | null };
type LineaPayload = Record<string, unknown> & { id?: string; entregas: Entrega[]; repartos: Reparto[] | null; unidades: number };

export const capturaEscenario: {
  contador: number;
  asignadas: { linea_id: string; periodo: string; unidades: number; embarque: string }[];
  /** Se ejecuta justo antes de la función (simula otra persona escribiendo entre la lectura del servicio y el candado de la base). */
  antes: ((nombre: string) => void) | null;
} = { contador: 1, asignadas: [], antes: null };

export function reiniciarCaptura(): void {
  capturaEscenario.contador = 1;
  capturaEscenario.asignadas = [];
  capturaEscenario.antes = null;
}

const id = () => `f1000000-0000-4000-8000-${String(capturaEscenario.contador++).padStart(12, "0")}`;
const ahora = () => new Date(Date.UTC(2026, 9, 15, 13, 0, 0) + capturaEscenario.contador * 1000).toISOString();
const no = (motivo: string, extra: Record<string, unknown> = {}) => ({ ok: false, motivo, ...extra });
const motivoVacio = (m: unknown) => typeof m !== "string" || m.trim() === "";

/** Una compra en borrador de `perfil`, con una línea específica ALFA · DENIM de 100 u en dic-2026 (para sembrar en las pruebas). */
export function sembrarBorrador(
  perfil: { id: string; nombre: string },
  op: { numero?: string; estado?: EstadoCompra; revision?: number; etapa?: string; numero_oc?: string | null; sin_pagos?: boolean } = {},
): { compra: string; linea: string } {
  const compra = id();
  const linea = id();
  const sello = ahora();
  tablaDe("compras").push(filaCompra({ id: compra, numero: op.numero ?? `C-${String(escenario.contadorNumero++).padStart(6, "0")}`, proveedor_id: PROVEEDOR.norte, estado: op.estado ?? "borrador", fecha_compra: "2026-10-10", moneda: "PEN", referencia: null, nota: null, numero_oc: op.numero_oc ?? null, perfil_id: perfil.id, usuario_nombre: perfil.nombre, revision: op.revision ?? 0, origen: "comprador", created_at: sello, ...(op.etapa === undefined ? {} : { etapa: op.etapa, etapa_desde: sello }) }));
  tablaDe("compra_lineas").push(filaLinea(compra, linea, { tipo: "especifica", genero_mundo_linea_id: NODO_M8.urbano, equivalencia_id: null, marca_id: MARCA_M8.alfa, agrupacion_marca_id: null, tallas: "ambas", unidades: 100, costo_unitario: 30, destino: "cd", tienda_id: null, alcance: {}, nota: null, avisos: [], entregas: [{ periodo: "2026-12-01", unidades: 100 }], repartos: [] }, sello));
  tablaDe("compra_linea_entregas").push({ id: id(), linea_id: linea, periodo: "2026-12-01", unidades: 100, origen: "manual", activo: true, created_at: sello, updated_at: sello });
  // 08p: con su forma de pago (un contado por el costo, S/ 3,000), salvo `sin_pagos`: proponer y emitir la OC la exigen.
  if (op.sin_pagos !== true) {
    sembrarPagos(compra, [{ tipo: "contado", fecha: "2026-12-15", monto: 3000 }]);
  }
  return { compra, linea };
}

/** 08p: escribe las partes de pago de una compra (sin pagar) y sube su `pagos_revision`. */
export function sembrarPagos(compraId: string, partes: { tipo: string; fecha: string; monto: number; nota?: string | null; pagado_el?: string | null }[]): string[] {
  const sello = ahora();
  const ids = partes.map((p) => {
    const pid = id();
    tablaDe("compra_pagos").push({ id: pid, compra_id: compraId, tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota ?? null, pagado_el: p.pagado_el ?? null, pagado_por_id: null, pagado_por_nombre: null, pagado_registrado_at: null, created_at: sello, updated_at: sello });
    return pid;
  });
  const c = tablaDe("compras").find((x) => x.id === compraId);
  if (c) c.pagos_revision = Number(c.pagos_revision ?? 0) + 1;
  return ids;
}

/** 08h: un borrador listo para emitir la OC (en «Aprobación SA» y con número de OC guardado). */
export const sembrarParaEmitir = (perfil: { id: string; nombre: string }, op: { numero?: string; revision?: number; numero_oc?: string | null; sin_pagos?: boolean } = {}) =>
  sembrarBorrador(perfil, { numero_oc: "OC-100", ...op, etapa: "aprobacion_sa" });

function filaCompra(c: Fila): Fila {
  return {
    confirmada_at: null,
    confirmada_por_id: null,
    confirmada_por_nombre: null,
    cancelada_at: null,
    cancelada_por_id: null,
    cancelada_por_nombre: null,
    motivo_cancelacion: null,
    justificacion_exceso: null,
    excede_tope_al_confirmar: [],
    updated_by_id: c.perfil_id,
    updated_by_nombre: c.usuario_nombre,
    activo: true,
    viaje_id: null,
    updated_at: c.created_at,
    pagos_con_igv: false,
    pagos_revision: 0,
    ...c,
  };
}

function filaLinea(compraId: string, lineaId: string, l: LineaPayload, sello: string): Fila {
  const periodos = l.entregas.map((e) => e.periodo).sort();
  return {
    id: lineaId,
    compra_id: compraId,
    tipo: l.tipo,
    genero_mundo_linea_id: l.genero_mundo_linea_id ?? null,
    equivalencia_id: l.equivalencia_id ?? null,
    marca_id: l.marca_id ?? null,
    agrupacion_marca_id: l.agrupacion_marca_id ?? null,
    tallas: l.tallas,
    unidades: l.unidades,
    unidades_recibidas: 0,
    unidades_canceladas: 0,
    costo_unitario: l.costo_unitario ?? null,
    llegada_periodo: periodos[0],
    destino: l.destino,
    tienda_id: l.tienda_id ?? null,
    alcance: l.alcance ?? {},
    clave_importacion: null,
    huella_importacion: null,
    descripcion: l.descripcion ?? null,
    modelo: l.modelo ?? null,
    nota: l.nota ?? null,
    avisos: l.avisos ?? [],
    activo: true,
    created_at: sello,
    updated_at: sello,
  };
}

function escribirEntregasYRepartos(lineaId: string, l: LineaPayload, sello: string, conservarRepartos: boolean): void {
  escenario.tablas.compra_linea_entregas = tablaDe("compra_linea_entregas").filter((e) => e.linea_id !== lineaId);
  if (!conservarRepartos) escenario.tablas.compra_linea_repartos = tablaDe("compra_linea_repartos").filter((r) => r.linea_id !== lineaId);
  const porPeriodo = new Map<string, string>();
  for (const e of l.entregas) {
    const eid = id();
    porPeriodo.set(e.periodo, eid);
    tablaDe("compra_linea_entregas").push({ id: eid, linea_id: lineaId, periodo: e.periodo, unidades: e.unidades, origen: "manual", activo: true, created_at: sello, updated_at: sello });
  }
  if (conservarRepartos) {
    for (const r of tablaDe("compra_linea_repartos").filter((x) => x.linea_id === lineaId)) {
      const periodo = tablaDe("compra_linea_entregas").find((e) => e.linea_id === lineaId && porPeriodo.get(String(e.periodo)) === e.id)?.periodo;
      if (periodo) r.entrega_id = porPeriodo.get(String(periodo));
    }
    return;
  }
  for (const r of l.repartos ?? []) {
    tablaDe("compra_linea_repartos").push({ id: id(), linea_id: lineaId, entrega_id: porPeriodo.get(r.entrega_periodo), marca_id: r.marca_id, genero_mundo_linea_id: r.genero_mundo_linea_id, equivalencia_id: r.equivalencia_id, unidades: r.unidades, reparto_id: r.reparto_id, reparto_version: r.reparto_version, temporada: r.temporada, error_reparto_pp: r.error_reparto_pp ?? null, activo: true, created_at: sello, updated_at: sello });
  }
}

/** Recalcula estado y revisión (+1) como la función (`recalcular_estado_compra`), y deja el evento. */
function cerrar(compra: Fila, actor: Actor, evento: { accion: string; linea_id?: string | null; motivo?: unknown; resumen?: unknown; antes?: unknown; despues?: unknown }, estadoForzado?: EstadoCompra): { revision: number; estado: EstadoCompra; estado_anterior: EstadoCompra } {
  const estadoAnterior = compra.estado as EstadoCompra;
  const lineas = tablaDe("compra_lineas").filter((l) => l.compra_id === compra.id);
  const ids = new Set(lineas.map((l) => l.id));
  const modelo = recalcularModelo({
    estado: (estadoForzado ?? estadoAnterior) as EstadoCompra,
    revision: Number(compra.revision) + 1,
    cancelada_at: (compra.cancelada_at as string | null) ?? null,
    fecha_compra: String(compra.fecha_compra),
    lineas: lineas.map((l) => ({ id: String(l.id), unidades: Number(l.unidades), unidades_recibidas: Number(l.unidades_recibidas), unidades_canceladas: Number(l.unidades_canceladas), activo: l.activo === true })),
    recepciones: tablaDe("compra_linea_recepciones")
      .filter((r) => ids.has(r.linea_id))
      .map((r) => ({ id: String(r.id), linea_id: String(r.linea_id), recibida_periodo: String(r.recibida_periodo).slice(0, 7), unidades: Number(r.unidades), fecha_recepcion: String(r.fecha_recepcion), origen: "manual" as const })),
  });
  const sello = ahora();
  compra.estado = estadoAnterior === "borrador" && estadoForzado === undefined ? "borrador" : modelo.estado;
  compra.revision = modelo.revision;
  compra.updated_by_id = actor.perfil_id;
  compra.updated_by_nombre = actor.nombre;
  compra.updated_at = sello;
  tablaDe("compra_eventos").push({
    id: id(),
    compra_id: compra.id,
    linea_id: evento.linea_id ?? null,
    accion: evento.accion,
    antes: evento.antes ?? null,
    despues: evento.despues ?? null,
    motivo: typeof evento.motivo === "string" ? evento.motivo : null,
    resumen: typeof evento.resumen === "string" ? evento.resumen : evento.accion,
    perfil_id: actor.perfil_id,
    usuario_nombre: actor.nombre,
    created_at: sello,
  });
  return { revision: Number(compra.revision), estado: compra.estado as EstadoCompra, estado_anterior: estadoAnterior };
}

/** Lo común de las cuatro funciones sobre una compra existente (orden del SQL). */
function abrir(a: Record<string, unknown>, opciones: { confirmar?: boolean } = {}): { compra: Fila; actor: Actor } | { rechazo: unknown } {
  const compra = tablaDe("compras").find((c) => c.id === a.p_compra);
  const actor = a.p_actor as Actor;
  if (!compra) return { rechazo: no("no_encontrada") };
  if (compra.estado === "cancelada") return { rechazo: no("no_editable") };
  if (actor.restringido === true) {
    if (opciones.confirmar) return { rechazo: no("sin_permiso") };
    if (compra.estado !== "borrador" || actor.perfil_id === null || compra.perfil_id !== actor.perfil_id) return { rechazo: no("solo_borrador_propio") };
  }
  if (Number(compra.revision) !== Number(a.p_revision)) return { rechazo: no("compra_cambio") };
  // 08h (0054): en propuesta o aprobaciones no se edita el contenido.
  if (!opciones.confirmar && ["propuesta", "aprobacion_jpa", "aprobacion_sa"].includes(String(compra.etapa))) return { rechazo: no("en_aprobacion", { detalle: { etapa: compra.etapa } }) };
  if (!opciones.confirmar && compra.estado !== "borrador" && motivoVacio(a.p_motivo)) return { rechazo: no("motivo_requerido") };
  return { compra, actor };
}

const resultado = (compra: Fila, r: ReturnType<typeof cerrar>, extra: Record<string, unknown> = {}) => ({ ok: true, compra_id: compra.id, numero: compra.numero, revision: r.revision, estado: r.estado, estado_anterior: r.estado_anterior, ...extra });

function crearCompra(a: Record<string, unknown>): unknown {
  const p = a.p_compra as Record<string, unknown> & { lineas: LineaPayload[] };
  const actor = a.p_actor as Actor;
  const proveedor = tablaDe("proveedores").find((x) => x.id === p.proveedor_id);
  if (!proveedor) return no("proveedor_inexistente");
  if (proveedor.activo !== true) return no("proveedor_inactivo");
  if (p.lineas.length === 0) return no("sin_lineas");
  for (const [i, l] of p.lineas.entries()) {
    if (l.entregas.reduce((s, e) => s + e.unidades, 0) !== l.unidades) return no("entregas_no_cuadran", { detalle: { linea: i } });
  }
  const oc = typeof p.numero_oc === "string" ? p.numero_oc.trim().toUpperCase() : null;
  if (oc) {
    const otra = tablaDe("compras").find((c) => c.proveedor_id === p.proveedor_id && c.estado !== "cancelada" && typeof c.numero_oc === "string" && c.numero_oc.trim().toUpperCase() === oc);
    if (otra) return no("oc_repetida", { compra: otra.numero, detalle: { compra: otra.numero } });
  }
  const sello = ahora();
  const compraId = id();
  const compra = filaCompra({
    id: compraId,
    numero: `C-${String(escenario.contadorNumero++).padStart(6, "0")}`,
    proveedor_id: p.proveedor_id,
    origen: proveedor.es_intercompany === true ? "intercompany_cd" : "comprador",
    estado: "borrador",
    fecha_compra: p.fecha_compra,
    moneda: p.moneda,
    referencia: p.referencia ?? null,
    nota: p.nota ?? null,
    numero_oc: p.numero_oc ?? null,
    perfil_id: actor.perfil_id,
    usuario_nombre: actor.nombre,
    revision: 0,
    created_at: sello,
  });
  tablaDe("compras").push(compra);
  const lineas: string[] = [];
  for (const l of p.lineas) {
    const lineaId = id();
    tablaDe("compra_lineas").push(filaLinea(compraId, lineaId, l, sello));
    escribirEntregasYRepartos(lineaId, l, sello, false);
    lineas.push(lineaId);
  }
  tablaDe("compra_eventos").push({ id: id(), compra_id: compraId, linea_id: null, accion: "crear", antes: null, despues: { lineas: lineas.length }, motivo: null, resumen: `Creó la compra con ${lineas.length} línea(s)`, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, created_at: sello });
  return { ok: true, compra_id: compraId, numero: compra.numero, revision: 0, estado: "borrador", lineas };
}

function editarCompra(a: Record<string, unknown>): unknown {
  const abierto = abrir(a);
  if ("rechazo" in abierto) return abierto.rechazo;
  const { compra, actor } = abierto;
  const cambios = (a.p_cambios ?? {}) as Record<string, unknown>;
  if (Object.keys(cambios).length === 0) return no("sin_cambios");
  if (cambios.proveedor_id !== undefined) {
    const p = tablaDe("proveedores").find((x) => x.id === cambios.proveedor_id);
    if (!p) return no("proveedor_inexistente");
    if (p.activo !== true) return no("proveedor_inactivo");
  }
  const antes: Fila = {};
  for (const k of Object.keys(cambios)) antes[k] = compra[k];
  Object.assign(compra, cambios);
  const r = cerrar(compra, actor, { accion: "editar_cabecera", motivo: a.p_motivo, resumen: a.p_resumen, antes, despues: cambios });
  return resultado(compra, r, { cambios: Object.keys(cambios) });
}

function asignadaQueChoca(lineaId: string, entregas: Entrega[] | null): unknown {
  for (const x of capturaEscenario.asignadas.filter((s) => s.linea_id === lineaId)) {
    const misma = entregas?.find((e) => e.periodo.slice(0, 7) === x.periodo.slice(0, 7));
    if (!misma || misma.unidades < x.unidades) return no("entrega_asignada", { detalle: { periodo: x.periodo, asignadas: x.unidades, embarque: x.embarque, linea: 0 } });
  }
  return null;
}

function guardarLinea(a: Record<string, unknown>): unknown {
  const abierto = abrir(a);
  if ("rechazo" in abierto) return abierto.rechazo;
  const { compra, actor } = abierto;
  const l = a.p_linea as LineaPayload;
  if (l.entregas.reduce((s, e) => s + e.unidades, 0) !== l.unidades) return no("entregas_no_cuadran", { detalle: { linea: 0 } });
  const sello = ahora();
  if (!l.id) {
    const lineaId = id();
    tablaDe("compra_lineas").push(filaLinea(String(compra.id), lineaId, l, sello));
    escribirEntregasYRepartos(lineaId, l, sello, false);
    const r = cerrar(compra, actor, { accion: "agregar_linea", linea_id: lineaId, motivo: a.p_motivo, resumen: a.p_resumen });
    return resultado(compra, r, { linea_id: lineaId });
  }
  const fila = tablaDe("compra_lineas").find((x) => x.id === l.id);
  if (!fila || fila.compra_id !== compra.id) return no("no_pertenece");
  if (fila.activo !== true) return no("linea_inactiva");
  if (l.unidades < Number(fila.unidades_recibidas)) return no("unidades_menores_que_recibidas");
  const choque = asignadaQueChoca(String(fila.id), l.entregas);
  if (choque) return choque;
  const { descripcion: _d, modelo: _m, ...resto } = filaLinea(String(compra.id), String(fila.id), l, sello);
  void _d;
  void _m;
  Object.assign(fila, { ...resto, unidades_recibidas: fila.unidades_recibidas, unidades_canceladas: fila.unidades_canceladas, created_at: fila.created_at, clave_importacion: fila.clave_importacion, huella_importacion: fila.huella_importacion });
  escribirEntregasYRepartos(String(fila.id), l, sello, l.repartos === null);
  const r = cerrar(compra, actor, { accion: "editar_linea", linea_id: String(fila.id), motivo: a.p_motivo, resumen: a.p_resumen });
  return resultado(compra, r, { linea_id: fila.id });
}

function quitarLinea(a: Record<string, unknown>): unknown {
  const abierto = abrir(a);
  if ("rechazo" in abierto) return abierto.rechazo;
  const { compra, actor } = abierto;
  const fila = tablaDe("compra_lineas").find((x) => x.id === a.p_linea);
  if (!fila || fila.compra_id !== compra.id) return no("no_pertenece");
  if (fila.activo !== true) return no("linea_inactiva");
  if (Number(fila.unidades_recibidas) > 0) return no("linea_con_recepciones");
  const choque = asignadaQueChoca(String(fila.id), null);
  if (choque) return choque;
  const activas = tablaDe("compra_lineas").filter((x) => x.compra_id === compra.id && x.activo === true).length;
  if (compra.estado !== "borrador" && activas <= 1) return no("ultima_linea");
  fila.activo = false;
  const r = cerrar(compra, actor, { accion: "quitar_linea", linea_id: String(fila.id), motivo: a.p_motivo, resumen: a.p_resumen });
  return resultado(compra, r, { linea_id: fila.id });
}

function confirmarCompra(a: Record<string, unknown>): unknown {
  const abierto = abrir(a, { confirmar: true });
  if ("rechazo" in abierto) return abierto.rechazo;
  const { compra, actor } = abierto;
  if (compra.estado !== "borrador") return no("ya_confirmada");
  // 08h (0054): emitir la OC exige «Aprobación SA» y el número de OC ya guardado.
  if (compra.etapa !== "aprobacion_sa") return no("sin_aprobacion", { detalle: { etapa: compra.etapa ?? "negociacion" } });
  if (compra.numero_oc === null || compra.numero_oc === undefined) return no("oc_requerida");
  const activas = tablaDe("compra_lineas").filter((x) => x.compra_id === compra.id && x.activo === true);
  if (activas.length === 0) return no("sin_lineas");
  const repartos = (a.p_repartos ?? []) as (Reparto & { linea_id: string })[];
  const lotes = activas.filter((l) => l.tipo === "barrer_marca");
  for (const l of lotes) {
    const entregas = tablaDe("compra_linea_entregas").filter((e) => e.linea_id === l.id);
    for (const e of entregas) {
      const suma = repartos.filter((r) => r.linea_id === l.id && r.entrega_periodo === e.periodo).reduce((s, r) => s + r.unidades, 0);
      if (suma !== Number(e.unidades)) return no("sin_reparto", { detalle: { lineas: [l.id] } });
    }
  }
  const sello = ahora();
  for (const l of lotes) {
    escenario.tablas.compra_linea_repartos = tablaDe("compra_linea_repartos").filter((r) => r.linea_id !== l.id);
    for (const r of repartos.filter((x) => x.linea_id === l.id)) {
      const entrega = tablaDe("compra_linea_entregas").find((e) => e.linea_id === l.id && e.periodo === r.entrega_periodo);
      tablaDe("compra_linea_repartos").push({ id: id(), linea_id: l.id, entrega_id: entrega?.id, marca_id: r.marca_id, genero_mundo_linea_id: r.genero_mundo_linea_id, equivalencia_id: r.equivalencia_id, unidades: r.unidades, reparto_id: r.reparto_id, reparto_version: r.reparto_version, temporada: r.temporada, error_reparto_pp: r.error_reparto_pp ?? null, activo: true, created_at: sello, updated_at: sello });
    }
  }
  compra.confirmada_at = sello;
  compra.confirmada_por_id = actor.perfil_id;
  compra.confirmada_por_nombre = actor.nombre;
  compra.justificacion_exceso = typeof a.p_justificacion === "string" ? a.p_justificacion : null;
  compra.excede_tope_al_confirmar = a.p_excede_tope ?? [];
  compra.etapa = "oc_emitida";
  compra.etapa_desde = sello;
  const r = cerrar(compra, actor, { accion: "confirmar", motivo: a.p_justificacion, resumen: a.p_resumen }, "confirmada");
  return resultado(compra, r);
}

/** 08p: `crear_compra_con_pagos` = `crear_compra` + las partes (sin `id`) y la casilla en la misma «transacción». */
function crearCompraConPagos(a: Record<string, unknown>): unknown {
  const p = a.p_compra as Record<string, unknown> & { pagos?: { tipo: string; fecha: string; monto: number; nota?: string | null }[]; pagos_con_igv?: unknown };
  if (typeof p.pagos_con_igv !== "boolean") return no("datos_invalidos");
  const r = crearCompra(a) as Record<string, unknown>;
  if (r.ok !== true) return r;
  const c = tablaDe("compras").find((x) => x.id === r.compra_id);
  if (c) c.pagos_con_igv = p.pagos_con_igv;
  sembrarPagos(String(r.compra_id), p.pagos ?? []);
  return { ...r, pagos_revision: 1, pagos_con_igv: p.pagos_con_igv };
}

const FUNCIONES: Record<string, (a: Record<string, unknown>) => unknown> = {
  crear_compra: crearCompra,
  crear_compra_con_pagos: crearCompraConPagos,
  editar_compra: editarCompra,
  guardar_linea: guardarLinea,
  quitar_linea: quitarLinea,
  confirmar_compra: confirmarCompra,
};

/** `clienteFalso()` más las cinco funciones de la captura (y `crear_compra_con_pagos`, 08p). */
export function clienteCaptura() {
  const base = clienteFalso();
  return {
    from: base.from,
    rpc: (nombre: string, args: Record<string, unknown> = {}) => {
      const f = FUNCIONES[nombre];
      if (!f) return base.rpc(nombre, args);
      escenario.llamadas.push({ nombre, args });
      capturaEscenario.antes?.(nombre);
      return abortable(Promise.resolve({ data: f(args), error: null }));
    },
  };
}

export const FUNCIONES_CAPTURA = Object.keys(FUNCIONES);
export { PERFIL };
