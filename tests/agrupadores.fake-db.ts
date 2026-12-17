import type { Rol } from "@/lib/auth/roles";
import { aplicarMovimientos, type MovimientoPlan, type PlanAplicable } from "@/lib/compras/agrupadores/movimiento";
import { siguienteCodigo, aammDe } from "@/lib/compras/agrupadores/codigos";
import type { RepartoVigenteApi } from "@/lib/marcas-barrer/tipos-api";
import { MARCA_M8, NODO_M8, REPARTO_BETA_V2 } from "./compras.fixture";
import { clienteFalso, escenario, reiniciarEscenario, sembrar, tablaDe, type Fila } from "./compras.fake-db";
import {
  ASIGNACION_AGR,
  CORREO_PERFIL_AGR,
  PERFIL_AGR,
  VECTOR_REPARTO_V2,
  asignacionesCaso1,
  embarquesAgrupadores,
  paquetesAgrupadores,
  registrosC101,
  registrosC102,
  registrosC103,
  viaje261001,
  PROVEEDOR_AGR,
} from "./agrupadores.fixture";

/**
 * Doble de base de los handlers de agrupadores (08b-1, T3b): la base en memoria de `compras.fake-db.ts` (sus tablas y su cliente de
 * lectura) más las tablas nuevas y las funciones `rpc` de `0032`. Las funciones de escritura se SIMULAN con los espejos puros de
 * `src/lib/compras/agrupadores` (`aplicarMovimientos`, `siguienteCodigo`): lo que prueban los handlers es la orquestación (guards, pertenencia,
 * reintentos con la huella, traducción de motivos, forma de las respuestas); el humo de SQL lo prueba la base. Todo inventado.
 *
 * El escenario de la ficha: viaje 261001 (de C1), embarques 261101, 261201 (omitido aquí), 270301 y local 261102; paquetes 261101 y 261102 del
 * 261101; compras C-000101 (con viaje), C-000102 y C-000103 (borrador). `k' = 2026-09`, «hoy» 2026-10-15.
 */

export type Respuesta = { data: unknown; error: { code: string; message: string; details: null; hint: null } | null };

export const PERFILES_AGR = {
  c1: { id: PERFIL_AGR.c1, email: CORREO_PERFIL_AGR.c1, nombre: "Comprador C1", rol: "comprador" as Rol },
  c2: { id: PERFIL_AGR.c2, email: CORREO_PERFIL_AGR.c2, nombre: "Comprador C2", rol: "comprador" as Rol },
  a: { id: PERFIL_AGR.a, email: CORREO_PERFIL_AGR.a, nombre: "Admin A", rol: "admin" as Rol },
  pl: { id: PERFIL_AGR.pl, email: CORREO_PERFIL_AGR.pl, nombre: "Planner PL", rol: "planner" as Rol },
};

/** Entra como ese perfil (rol incluido). */
export const entrarComo = (quien: keyof typeof PERFILES_AGR) => {
  escenario.usuario = { rol: PERFILES_AGR[quien].rol, perfil: PERFILES_AGR[quien] };
};

/** Reemplazos puntuales de una función `rpc` (para forzar una carrera o un fallo): nombre → respuesta. Se vacía en cada escenario. */
export const reemplazos: Record<string, (args: Record<string, unknown>) => Respuesta | null> = {};

const sello = () => new Date(Date.UTC(2026, 9, 15, 12, 0, 0) + escenario.reloj++ * 1000).toISOString();
const nuevoId = () => `b9000000-0000-4000-8000-${String(900000 + escenario.contadorId++).padStart(12, "0")}`;
const tabla = tablaDe;
const ok = (data: Record<string, unknown>): Respuesta => ({ data: { ok: true, ...data }, error: null });
const no = (motivo: string, extra: Record<string, unknown> = {}): Respuesta => ({ data: { ok: false, motivo, ...extra }, error: null });

/** Reparto v2 de BETA con los vectores del fixture (verano 50/30/20 · invierno 30/40/30); `sinInvierno` quita el de invierno (caso 5). */
export function repartoV2(sinInvierno = false): RepartoVigenteApi {
  const nodos = [NODO_M8.urbano, NODO_M8.polo, NODO_M8.sandalia];
  const fila = (temporada: "verano" | "invierno") => VECTOR_REPARTO_V2[temporada].map((pct, i) => ({ gml_id: nodos[i], equivalencia_id: null, temporada, participacion: pct / 100 }));
  return {
    marca_id: MARCA_M8.beta,
    reparto_id: REPARTO_BETA_V2,
    version: 2,
    modo: "por_temporada",
    error_reparto_pp: 8,
    temporadas_usadas: { verano: { desde_mes: 10, hasta_mes: 3 }, invierno: { desde_mes: 4, hasta_mes: 9 } },
    filas: [...fila("verano"), ...(sinInvierno ? [] : fila("invierno"))],
  } as unknown as RepartoVigenteApi;
}

export const estadoRepartos = { sinInvierno: false };

// ─── Escenario ───

const filaViaje = (v: ReturnType<typeof viaje261001>): Fila => ({
  ...v,
  perfil_id: PERFIL_AGR.c1,
  usuario_nombre: "Comprador C1",
  updated_by_id: null,
  updated_by_nombre: null,
  activo: true,
  created_at: "2026-10-01T10:00:00.000Z",
  updated_at: "2026-10-01T10:00:00.000Z",
});

/** Siembra el escenario de la ficha (sin asignaciones salvo que se pida el caso 1). */
export function iniciarAgrupadores(opciones: { caso1?: boolean } = {}): void {
  for (const k of Object.keys(reemplazos)) delete reemplazos[k];
  estadoRepartos.sinInvierno = false;
  reiniciarEscenario({ sembrar: false });
  sembrar(registrosC101(), registrosC102(), registrosC103());
  tabla("proveedores").push({ id: PROVEEDOR_AGR.taller, codigo: null, nombre: "Taller Lima Centro", activo: true, es_intercompany: false });
  // 08k (§5.0): Taller Lima Centro se importa en las pruebas: gana un contacto que sirve para compras.
  tabla("proveedor_contactos").push({ id: "a2000000-0000-4000-8000-0000000000c3", proveedor_id: PROVEEDOR_AGR.taller, nombre: "Tania Taller", telefono: "01 444 5566", correo: "tania@taller.ejemplo.pe", activo: true, es_principal: true, orden: 0 });
  for (const c of tabla("compras")) c.viaje_id = null;
  tabla("compras").find((c) => c.numero === "C-000101")!.viaje_id = viaje261001().id;
  tabla("perfiles").push(...Object.values(PERFILES_AGR).map((p) => ({ ...p, activo: true })), { id: PERFIL_AGR.c3, email: CORREO_PERFIL_AGR.c3, nombre: "Comprador C3", rol: "comprador", activo: false });
  tabla("compra_viajes").push(filaViaje(viaje261001()));
  for (const e of embarquesAgrupadores()) {
    tabla("compra_embarques").push({ ...e, perfil_id: PERFIL_AGR.c1, usuario_nombre: "Comprador C1", updated_by_id: null, updated_by_nombre: null, activo: true, created_at: "2026-10-02T10:00:00.000Z", updated_at: "2026-10-02T10:00:00.000Z" });
  }
  for (const p of paquetesAgrupadores()) tabla("compra_paquetes").push({ ...p, perfil_id: PERFIL_AGR.c1, usuario_nombre: "Comprador C1", updated_by_id: null, updated_by_nombre: null, activo: true, created_at: "2026-10-02T10:00:00.000Z", updated_at: "2026-10-02T10:00:00.000Z" });
  if (opciones.caso1) for (const a of asignacionesCaso1()) tabla("compra_entrega_asignaciones").push({ ...a, activo: true, created_at: "2026-10-03T10:00:00.000Z", updated_at: "2026-10-03T10:00:00.000Z" });
}

/** El cliente de las pruebas: lecturas del cliente de compras y `rpc` de agrupadores. */
export function clienteAgrupadores() {
  const base = clienteFalso();
  return {
    from: base.from,
    rpc: (nombre: string, args: Record<string, unknown> = {}): Promise<Respuesta> => {
      // Lectura de 08b-1b: `agrupador_hitos_resumen` (sin reprogramaciones salvo que el escenario las fuerce con `reemplazos`).
      if (nombre === "agrupador_hitos_resumen") {
        escenario.llamadas.push({ nombre, args });
        return Promise.resolve(reemplazos[nombre]?.(args) ?? { data: [], error: null });
      }
      // `editar_oc_compra` (0038) la resuelve la base de compras, salvo que la prueba fuerce una respuesta (otra persona la tocó entre medio).
      const ocForzada = nombre === "editar_oc_compra" ? reemplazos[nombre]?.(args) : null;
      if (ocForzada) {
        escenario.llamadas.push({ nombre, args });
        return Promise.resolve(ocForzada);
      }
      // Lo que no es de agrupadores (`importar_compra`, `stock_flujo`…) lo resuelve la base de compras.
      if (!ESCRITURAS_AGR.includes(nombre)) return base.rpc(nombre, args) as Promise<Respuesta>;
      escenario.llamadas.push({ nombre, args });
      const forzada = reemplazos[nombre]?.(args);
      if (forzada) return Promise.resolve(forzada);
      return Promise.resolve(simular(nombre, args));
    },
  };
}

export const llamadasRpc = (nombre: string) => escenario.llamadas.filter((l) => l.nombre === nombre);
/** Las escrituras de agrupadores que llegaron a la base, en orden. */
export const ESCRITURAS_AGR = [
  "guardar_viaje",
  "guardar_embarque",
  "guardar_paquete",
  "cambiar_estado_agrupador",
  "asignar_viaje_compras",
  "aplicar_movimiento_agrupador",
  "importar_agrupadores",
  // 08f (0048)
  "embarque_validar",
  "embarque_quitar_validacion",
  // 08e (0050)
  "cerrar_llegadas",
  "deshacer_cierre_llegada",
  "reprogramar_compra_suelta",
  // 08m (0063, número provisional)
  "embarque_partir",
];
export const escriturasAgr = () => escenario.llamadas.filter((l) => ESCRITURAS_AGR.includes(l.nombre));

// ─── Simulación de las funciones de `0032` ───

const actorDe = (a: unknown) => a as { perfil_id: string | null; nombre: string };
const get = (t: string, id: unknown) => tabla(t).find((f) => f.id === id);
const asignable = (id: unknown) => {
  const p = tabla("perfiles").find((x) => x.id === id);
  return p !== undefined && p.activo === true && (p.rol === "comprador" || p.rol === "admin");
};

function evento(f: { viaje_id?: unknown; embarque_id?: unknown; paquete_id?: unknown; accion: string; antes?: unknown; despues?: unknown; motivo?: unknown; causa?: unknown; resumen?: string; compras?: unknown }, actor: { perfil_id: string | null; nombre: string }) {
  tabla("compra_agrupador_eventos").push({
    id: nuevoId(),
    viaje_id: f.viaje_id ?? null,
    embarque_id: f.embarque_id ?? null,
    paquete_id: f.paquete_id ?? null,
    accion: f.accion,
    antes: f.antes ?? null,
    despues: f.despues ?? null,
    motivo: f.motivo ?? null,
    causa: f.causa ?? null,
    resumen: f.resumen ?? null,
    compras: f.compras ?? [],
    perfil_id: actor.perfil_id,
    usuario_nombre: actor.nombre,
    created_at: sello(),
  });
}

function codigoNuevo(t: "compra_viajes" | "compra_embarques" | "compra_paquetes", escrito: string, referencia: string): string | { motivo: string } {
  const existentes = tabla(t).map((f) => String(f.codigo));
  if (escrito !== "") {
    const c = escrito.toUpperCase();
    if (!/^[A-Z0-9-]{1,30}$/.test(c)) return { motivo: "codigo_invalido" };
    return existentes.some((x) => x.toUpperCase() === c) ? { motivo: "codigo_duplicado" } : c;
  }
  const aamm = aammDe(referencia);
  const s = siguienteCodigo(aamm ?? "0000", existentes);
  return s.ok ? s.codigo : { motivo: "correlativo_agotado" };
}

function simular(nombre: string, a: Record<string, unknown>): Respuesta {
  switch (nombre) {
    case "guardar_viaje":
      return guardarViaje(a.p_viaje as Fila, a.p_revision as number | null, actorDe(a.p_actor));
    case "guardar_embarque":
      return guardarEmbarque(a.p_embarque as Fila, a.p_revision as number | null, actorDe(a.p_actor));
    case "guardar_paquete":
      return guardarPaquete(a.p_paquete as Fila, a.p_revision_embarque as number, actorDe(a.p_actor));
    case "cambiar_estado_agrupador":
      return cambiarEstado(a as { p_tipo: string; p_id: string; p_accion: string; p_revision: number; p_motivo: string | null; p_actor: unknown });
    case "asignar_viaje_compras":
      return asignarViaje(a.p_viaje as string | null, a.p_compras as { id: string; revision: number }[], actorDe(a.p_actor));
    case "aplicar_movimiento_agrupador":
      return aplicarMovimiento(a.p_plan as PlanAplicable, actorDe(a.p_actor));
    case "importar_agrupadores":
      return importarLote(a.p_lote as LoteFalso, actorDe(a.p_actor));
    case "embarque_validar":
      return validarEmbarqueFalso(a, actorDe(a.p_actor));
    case "embarque_quitar_validacion":
      return quitarValidacionFalsa(a, actorDe(a.p_actor));
    case "cerrar_llegadas":
      return cerrarLlegadasFalso(a.p_plan as PlanCierreFalso, actorDe(a.p_actor));
    case "deshacer_cierre_llegada":
      return deshacerCierreFalso(String(a.p_cierre), String(a.p_motivo), actorDe(a.p_actor));
    case "reprogramar_compra_suelta":
      return reprogramarSueltaFalso(a.p_plan as PlanSueltaFalso, actorDe(a.p_actor));
    case "embarque_partir":
      return partirFalso(a.p_plan as PlanPartirFalso, actorDe(a.p_actor));
    default:
      return { data: null, error: { code: "42883", message: `función desconocida: ${nombre}`, details: null, hint: null } };
  }
}

function guardarViaje(v: Fila, revision: number | null, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const filas = tabla("compra_viajes");
  if (!v.id) {
    if (!asignable(v.responsable_id)) return no("responsable_no_asignable");
    const codigo = codigoNuevo("compra_viajes", String(v.codigo ?? ""), String(v.fecha_inicio));
    if (typeof codigo !== "string") return no(codigo.motivo);
    const fila: Fila = { id: nuevoId(), codigo, nombre: v.nombre, destino: v.destino ?? null, fecha_inicio: v.fecha_inicio, fecha_fin: v.fecha_fin ?? null, responsable_id: v.responsable_id, estado: "abierto", nota: v.nota ?? null, revision: 0, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, updated_by_id: actor.perfil_id, updated_by_nombre: actor.nombre, activo: true, created_at: sello(), updated_at: sello() };
    filas.push(fila);
    evento({ viaje_id: fila.id, accion: "crear", resumen: `Viaje ${codigo} creado` }, actor);
    return ok({ viaje_id: fila.id, codigo, revision: 0, creado: true });
  }
  const fila = get("compra_viajes", v.id);
  if (!fila) return no("no_encontrado");
  if (fila.estado === "cancelado") return no("no_editable");
  if (revision === null || fila.revision !== revision) return no("agrupador_cambio");
  if (v.responsable_id !== fila.responsable_id && !asignable(v.responsable_id)) return no("responsable_no_asignable");
  Object.assign(fila, { nombre: v.nombre, destino: v.destino ?? null, fecha_inicio: v.fecha_inicio, fecha_fin: v.fecha_fin ?? null, responsable_id: v.responsable_id, nota: v.nota ?? null, revision: (fila.revision as number) + 1, updated_by_nombre: actor.nombre, updated_at: sello() });
  evento({ viaje_id: fila.id, accion: "editar", resumen: `Viaje ${fila.codigo} editado` }, actor);
  return ok({ viaje_id: fila.id, codigo: fila.codigo, revision: fila.revision, creado: false });
}

function guardarEmbarque(e: Fila, revision: number | null, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const filas = tabla("compra_embarques");
  const avisos: unknown[] = [];
  const viaje = e.viaje_id ? get("compra_viajes", e.viaje_id) : undefined;
  if (e.viaje_id && !viaje) return no("no_encontrado");
  const actual = e.id ? get("compra_embarques", e.id) : undefined;
  if (e.id && !actual) return no("no_encontrado");
  if (viaje?.estado === "cancelado" && viaje.id !== actual?.viaje_id) return no("viaje_cancelado");
  if (viaje?.estado === "cerrado") avisos.push({ codigo: "viaje_cerrado", viaje: viaje.codigo });
  if (e.tipo === "local" && e.viaje_id) return no("local_con_viaje");
  if (!actual) {
    if (!asignable(e.responsable_id) && e.responsable_id) return no("responsable_no_asignable");
    if (!e.fecha_llegada_estimada) return no("fecha_requerida");
    if (e.hora_inicio_operativo && !e.fecha_inicio_operativo_estimada) return no("hora_sin_fecha");
    if (e.tipo === "local" && e.fecha_puerto_estimada) return no("puerto_en_local");
    if (e.fecha_salida_estimada && String(e.fecha_salida_estimada) > String(e.fecha_llegada_estimada)) return no("salida_despues_de_llegada");
    const codigo = codigoNuevo("compra_embarques", String(e.codigo ?? ""), String(e.fecha_llegada_estimada));
    if (typeof codigo !== "string") return no(codigo.motivo);
    const ingreso = e.fecha_ingreso_estimada ?? null;
    const fila: Fila = {
      id: nuevoId(), codigo, nombre: e.nombre, tipo: e.tipo ?? "importacion", viaje_id: e.viaje_id ?? null, responsable_id: e.responsable_id ?? null, referencia_logistica: e.referencia_logistica ?? null, puerto_embarque: e.puerto_embarque ?? null,
      fecha_salida_estimada: e.fecha_salida_estimada ?? null, fecha_puerto_estimada: e.fecha_puerto_estimada ?? null, fecha_llegada_estimada: e.fecha_llegada_estimada, fecha_inicio_operativo_estimada: e.fecha_inicio_operativo_estimada ?? null, hora_inicio_operativo: e.hora_inicio_operativo ?? null,
      fecha_ingreso_estimada: ingreso, hito_confirmado: null, origen: e.origen ?? null, fecha_llegada_real: null, periodo_llegada: `${String(ingreso ?? e.fecha_llegada_estimada).slice(0, 7)}-01`, estado: "planificado", nota: e.nota ?? null, revision: 0,
      perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, updated_by_id: actor.perfil_id, updated_by_nombre: actor.nombre, activo: true, created_at: sello(), updated_at: sello(),
    };
    filas.push(fila);
    evento({ embarque_id: fila.id, viaje_id: fila.viaje_id, accion: "crear", resumen: `Embarque ${codigo} creado` }, actor);
    return ok({ embarque_id: fila.id, codigo, revision: 0, creado: true, avisos });
  }
  if (actual.estado === "cancelado") return no("no_editable");
  if (revision === null || actual.revision !== revision) return no("agrupador_cambio");
  // Al editar NO se escribe ninguna fecha ni hora: clave presente y distinta de lo guardado (`null` incluido) = `fecha_por_movimiento`; ausente conserva (0038).
  const hora = (h: unknown) => (h == null ? null : String(h).slice(0, 5));
  const claves = ["fecha_salida_estimada", "fecha_puerto_estimada", "fecha_llegada_estimada", "fecha_inicio_operativo_estimada", "fecha_ingreso_estimada"];
  if (claves.some((k) => k in e && (e[k] ?? null) !== (actual[k] ?? null)) || ("hora_inicio_operativo" in e && hora(e.hora_inicio_operativo) !== hora(actual.hora_inicio_operativo))) return no("fecha_por_movimiento");
  if (e.responsable_id !== actual.responsable_id && e.responsable_id && !asignable(e.responsable_id)) return no("responsable_no_asignable");
  if (e.tipo === "local" && (actual.fecha_puerto_estimada != null || actual.hito_confirmado === "arribo")) return no("puerto_en_local");
  Object.assign(actual, { nombre: e.nombre, tipo: e.tipo, viaje_id: e.viaje_id ?? null, responsable_id: e.responsable_id ?? null, referencia_logistica: e.referencia_logistica ?? null, puerto_embarque: e.puerto_embarque ?? null, ...("origen" in e ? { origen: e.origen ?? null } : {}), nota: e.nota ?? null, revision: (actual.revision as number) + 1, updated_by_nombre: actor.nombre, updated_at: sello() });
  evento({ embarque_id: actual.id, viaje_id: actual.viaje_id, accion: "editar", resumen: `Embarque ${actual.codigo} editado` }, actor);
  return ok({ embarque_id: actual.id, codigo: actual.codigo, revision: actual.revision, creado: false, avisos });
}

function guardarPaquete(p: Fila, revisionEmbarque: number, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const paq = p.id ? get("compra_paquetes", p.id) : undefined;
  if (p.id && !paq) return no("no_encontrado");
  const emb = get("compra_embarques", paq ? paq.embarque_id : p.embarque_id);
  if (!emb) return no("no_encontrado");
  if (emb.revision !== revisionEmbarque) return no("agrupador_cambio");
  if (emb.estado !== "planificado" && emb.estado !== "en_transito") return no("embarque_no_editable");
  let fila = paq;
  if (!fila) {
    if (p.responsable_id && !asignable(p.responsable_id)) return no("responsable_no_asignable");
    const codigo = codigoNuevo("compra_paquetes", String(p.codigo ?? ""), String(emb.fecha_llegada_estimada));
    if (typeof codigo !== "string") return no(codigo.motivo);
    fila = { id: nuevoId(), embarque_id: emb.id, codigo, nombre: p.nombre, responsable_id: p.responsable_id ?? null, estado: "abierto", nota: p.nota ?? null, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, updated_by_id: actor.perfil_id, updated_by_nombre: actor.nombre, activo: true, created_at: sello(), updated_at: sello() };
    tabla("compra_paquetes").push(fila);
  } else {
    if (fila.estado !== "abierto") return no("no_editable");
    Object.assign(fila, { nombre: p.nombre, responsable_id: p.responsable_id ?? null, nota: p.nota ?? null, updated_at: sello() });
  }
  emb.revision = (emb.revision as number) + 1;
  evento({ paquete_id: fila.id, embarque_id: emb.id, accion: p.id ? "editar" : "crear", resumen: `Paquete ${fila.codigo}` }, actor);
  return ok({ paquete_id: fila.id, embarque_id: emb.id, codigo: fila.codigo, embarque_revision: emb.revision, creado: !p.id });
}

function activa(asignacionId: unknown): boolean {
  const a = get("compra_entrega_asignaciones", asignacionId);
  const e = a ? get("compra_linea_entregas", a.entrega_id) : undefined;
  const l = e ? get("compra_lineas", e.linea_id) : undefined;
  const c = l ? get("compras", l.compra_id) : undefined;
  return !!c && !!l && (c.estado === "borrador" || c.estado === "confirmada") && l.activo === true && (l.unidades_recibidas as number) + (l.unidades_canceladas as number) < (l.unidades as number);
}

// ─── 08f (0048): validación de un embarque (espejo de `embarque_validar` y `embarque_quitar_validacion`) ───

const abiertaDe = (embarqueId: unknown) => tabla("compra_embarque_validaciones").find((v) => v.embarque_id === embarqueId && v.fin_at === null);

function validarEmbarqueFalso(a: Record<string, unknown>, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const emb = get("compra_embarques", a.p_embarque_id);
  if (!emb) return no("no_encontrado");
  if (a.p_revision === null || emb.revision !== a.p_revision) return no("agrupador_cambio");
  if (emb.estado === "cancelado") return no("no_editable");
  const anterior = abiertaDe(emb.id);
  const ahora = sello();
  if (anterior) Object.assign(anterior, { fin: "reemplazada", fin_at: ahora, fin_por_id: actor.perfil_id, fin_por_nombre: actor.nombre, updated_at: ahora });
  const nota = typeof a.p_nota === "string" && a.p_nota.trim() !== "" ? a.p_nota.trim() : null;
  const id = nuevoId();
  tabla("compra_embarque_validaciones").push({
    id,
    embarque_id: emb.id,
    validado_revision: emb.revision,
    validado_huella: a.p_huella,
    unidades_por_ingresar: a.p_unidades,
    resumen: a.p_resumen ?? [],
    nota,
    validado_por_id: actor.perfil_id,
    validado_por_nombre: actor.nombre,
    fin: null,
    fin_at: null,
    fin_por_id: null,
    fin_por_nombre: null,
    activo: true,
    created_at: ahora,
    updated_at: ahora,
  });
  evento({ embarque_id: emb.id, viaje_id: emb.viaje_id, accion: "validar", antes: anterior ? { validacion_id: anterior.id } : null, despues: { validacion_id: id, revision: emb.revision, huella: a.p_huella, unidades: a.p_unidades, resumen: a.p_resumen }, motivo: nota, resumen: `Validado: ${String(a.p_unidades)} u por ingresar` }, actor);
  return ok({ validacion_id: id, reemplazada_id: anterior?.id ?? null });
}

function quitarValidacionFalsa(a: Record<string, unknown>, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const emb = get("compra_embarques", a.p_embarque_id);
  if (!emb) return no("no_encontrado");
  const abierta = abiertaDe(emb.id);
  if (!abierta) return no("sin_validacion");
  if (abierta.id !== a.p_validacion_id) return no("validacion_cambio");
  const ahora = sello();
  Object.assign(abierta, { fin: "quitada", fin_at: ahora, fin_por_id: actor.perfil_id, fin_por_nombre: actor.nombre, updated_at: ahora });
  evento({ embarque_id: emb.id, viaje_id: emb.viaje_id, accion: "quitar_validacion", antes: { validacion_id: abierta.id }, despues: { validacion_id: abierta.id, fin: "quitada" }, resumen: "Validación quitada" }, actor);
  return ok({ validacion_id: abierta.id });
}

function cambiarEstado(a: { p_tipo: string; p_id: string; p_accion: string; p_revision: number; p_motivo: string | null; p_actor: unknown }): Respuesta {
  const actor = actorDe(a.p_actor);
  const motivo = (a.p_motivo ?? "").trim();
  if (a.p_tipo === "viaje") {
    const v = get("compra_viajes", a.p_id);
    if (!v) return no("no_encontrado");
    if (v.revision !== a.p_revision) return no("agrupador_cambio");
    if (v.estado === "cancelado") return no("transicion_invalida");
    let hacia: string;
    if (a.p_accion === "cerrar" && v.estado === "abierto") hacia = "cerrado";
    else if (a.p_accion === "reabrir" && v.estado === "cerrado") hacia = "abierto";
    else if (a.p_accion === "cancelar") {
      if (motivo === "") return no("motivo_requerido");
      if (tabla("compras").some((c) => c.viaje_id === v.id && c.estado !== "cancelada") || tabla("compra_embarques").some((e) => e.viaje_id === v.id && e.estado !== "cancelado")) return no("tiene_compras");
      hacia = "cancelado";
    } else return no("transicion_invalida");
    Object.assign(v, { estado: hacia, revision: (v.revision as number) + 1 });
    evento({ viaje_id: v.id, accion: "cambiar_estado", motivo: motivo || null, resumen: `Viaje ${v.codigo}: ${hacia}` }, actor);
    return ok({ tipo: "viaje", id: v.id, estado: hacia, revision: v.revision });
  }
  if (a.p_tipo === "embarque") {
    const e = get("compra_embarques", a.p_id);
    if (!e) return no("no_encontrado");
    if (e.revision !== a.p_revision) return no("agrupador_cambio");
    if (e.estado === "cancelado") return no("transicion_invalida");
    let hacia: string;
    if (a.p_accion === "en_transito" && e.estado === "planificado") hacia = "en_transito";
    else if (a.p_accion === "volver_a_planificado" && e.estado === "en_transito") {
      if (e.hito_confirmado) return no("hito_confirmado");
      hacia = "planificado";
    }
    else if (a.p_accion === "cancelar") {
      if (motivo === "") return no("motivo_requerido");
      if (tabla("compra_entrega_asignaciones").some((x) => x.embarque_id === e.id && activa(x.id))) return no("tiene_asignaciones_activas");
      hacia = "cancelado";
    } else return no("transicion_invalida");
    Object.assign(e, { estado: hacia, revision: (e.revision as number) + 1 });
    evento({ embarque_id: e.id, viaje_id: e.viaje_id, accion: "cambiar_estado", motivo: motivo || null, resumen: `Embarque ${e.codigo}: ${hacia}` }, actor);
    return ok({ tipo: "embarque", id: e.id, estado: hacia, revision: e.revision });
  }
  const p = get("compra_paquetes", a.p_id);
  if (!p) return no("no_encontrado");
  const e = get("compra_embarques", p.embarque_id)!;
  if (e.revision !== a.p_revision) return no("agrupador_cambio");
  if (a.p_accion !== "cancelar" || p.estado !== "abierto") return no("transicion_invalida");
  if (motivo === "") return no("motivo_requerido");
  if (tabla("compra_entrega_asignaciones").some((x) => x.paquete_id === p.id && activa(x.id))) return no("tiene_asignaciones_activas");
  p.estado = "cancelado";
  e.revision = (e.revision as number) + 1;
  evento({ paquete_id: p.id, embarque_id: e.id, accion: "cambiar_estado", motivo, resumen: `Paquete ${p.codigo}: cancelado` }, actor);
  return ok({ tipo: "paquete", id: p.id, estado: "cancelado", revision: e.revision, embarque_id: e.id });
}

function asignarViaje(viajeId: string | null, compras: { id: string; revision: number }[], actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const avisos: unknown[] = [];
  if (viajeId) {
    const v = get("compra_viajes", viajeId);
    if (!v) return no("no_encontrado");
    if (v.estado === "cancelado") return no("viaje_cancelado");
    if (v.estado === "cerrado") avisos.push({ codigo: "viaje_cerrado", viaje: v.codigo });
  }
  const filas = compras.map((c) => get("compras", c.id));
  if (filas.some((c, i) => !c || c.revision !== compras[i].revision)) return no("compra_cambio");
  if (filas.some((c) => c!.estado === "cancelada")) return no("no_editable");
  const salida: { id: string; revision: number }[] = [];
  for (const c of filas as Fila[]) {
    if ((c.viaje_id ?? null) !== viajeId) {
      c.viaje_id = viajeId;
      c.revision = (c.revision as number) + 1;
    }
    salida.push({ id: c.id as string, revision: c.revision as number });
  }
  evento({ viaje_id: viajeId, accion: "asignar_viaje", compras: salida.map((s) => ({ compra_id: s.id, revision_nueva: s.revision })), resumen: `${salida.length} compra(s)` }, actor);
  return ok({ viaje_id: viajeId, compras: salida, avisos });
}

/**
 * Espejo de `compra_foto_entregas(compra)` (0034, M1): entregas con id, mes, unidades y origen; repartos resumidos por entrega (sin ids) y
 * asignaciones con id, entrega, embarque, paquete y unidades. Una compra está TOCADA si esta foto cambia entre antes y después del movimiento.
 */
function fotoEntregas(compraId: string): string {
  const lineas = new Set(tabla("compra_lineas").filter((l) => l.compra_id === compraId).map((l) => l.id as string));
  const entregas = tabla("compra_linea_entregas")
    .filter((e) => lineas.has(e.linea_id as string))
    .map((e) => ({ id: e.id as string, linea_id: e.linea_id as string, periodo: String(e.periodo).slice(0, 7), unidades: e.unidades as number, origen: e.origen as string }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set(entregas.map((e) => e.id));
  const repartos = tabla("compra_linea_repartos")
    .filter((r) => ids.has(r.entrega_id as string))
    .map((r) => [r.entrega_id, r.marca_id, r.genero_mundo_linea_id, r.equivalencia_id ?? null, r.unidades].join("|"))
    .sort();
  const asignaciones = tabla("compra_entrega_asignaciones")
    .filter((a) => ids.has(a.entrega_id as string))
    .map((a) => [a.id, a.entrega_id, a.embarque_id, a.paquete_id ?? null, a.unidades].join("|"))
    .sort();
  return JSON.stringify({ entregas, repartos, asignaciones });
}

/** Aplica un `PlanAplicable` sobre las tablas con los espejos puros (la función SQL hace lo mismo con `agrupador_mover_entregas`). */
function aplicarMovimiento(plan: PlanAplicable, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const embarques = plan.embarques.map((e) => get("compra_embarques", e.id));
  if (embarques.some((e) => !e)) return no("no_encontrado");
  if (embarques.some((e, i) => e!.revision !== plan.embarques[i].revision)) return no("agrupador_cambio");
  if (plan.compras.some((c) => get("compras", c.id)?.revision !== c.revision)) return no("compra_cambio");

  const fotosAntes = new Map(plan.compras.map((c) => [c.id, fotoEntregas(c.id)]));
  const lineas = new Set(plan.movimientos.map((m) => m.linea_id));
  const entregas = tabla("compra_linea_entregas").filter((e) => lineas.has(e.linea_id as string));
  const base = {
    entregas: entregas.map((e) => ({ id: e.id as string, linea_id: e.linea_id as string, periodo: String(e.periodo).slice(0, 7), unidades: e.unidades as number, origen: e.origen as "manual" })),
    asignaciones: tabla("compra_entrega_asignaciones")
      .filter((a) => entregas.some((e) => e.id === a.entrega_id))
      .map((a) => ({ id: a.id as string, entrega_id: a.entrega_id as string, embarque_id: a.embarque_id as string, paquete_id: (a.paquete_id ?? null) as string | null, unidades: a.unidades as number })),
  };
  const r = aplicarMovimientos(base, plan.movimientos as MovimientoPlan[], plan.paquete_a_mover ? [plan.paquete_a_mover] : []);
  if (!r.ok) return no(r.motivo);

  if (plan.paquete_a_mover) {
    const paq = get("compra_paquetes", plan.paquete_a_mover.paquete_id);
    if (paq) paq.embarque_id = plan.paquete_a_mover.embarque_destino_id;
    for (const a of tabla("compra_entrega_asignaciones")) if (a.paquete_id === plan.paquete_a_mover.paquete_id) a.embarque_id = plan.paquete_a_mover.embarque_destino_id;
  }
  const idDeEntrega = new Map<string, string>();
  for (const ef of r.entregas) {
    const clave = `${ef.linea_id}|${ef.periodo}`;
    if (ef.id !== null) {
      idDeEntrega.set(clave, ef.id);
      const fila = get("compra_linea_entregas", ef.id)!;
      if (ef.borrada) tabla("compra_linea_entregas").splice(tabla("compra_linea_entregas").indexOf(fila), 1);
      else fila.unidades = ef.unidades;
    } else if (!ef.borrada) {
      const id = nuevoId();
      idDeEntrega.set(clave, id);
      tabla("compra_linea_entregas").push({ id, linea_id: ef.linea_id, periodo: `${ef.periodo}-01`, unidades: ef.unidades, origen: "embarque", activo: true });
    }
  }
  for (const af of r.asignaciones) {
    const entregaId = af.entrega_id ?? idDeEntrega.get(`${af.linea_id}|${af.periodo}`);
    if (af.id !== null) {
      const fila = get("compra_entrega_asignaciones", af.id)!;
      if (af.borrada) tabla("compra_entrega_asignaciones").splice(tabla("compra_entrega_asignaciones").indexOf(fila), 1);
      else Object.assign(fila, { entrega_id: entregaId, embarque_id: af.embarque_id, paquete_id: af.paquete_id, unidades: af.unidades });
    } else if (!af.borrada) {
      tabla("compra_entrega_asignaciones").push({ id: nuevoId(), entrega_id: entregaId, embarque_id: af.embarque_id, paquete_id: af.paquete_id, unidades: af.unidades, activo: true });
    }
  }
  for (const rp of plan.repartos) {
    const entregaId = idDeEntrega.get(`${rp.linea_id}|${rp.periodo}`) ?? tabla("compra_linea_entregas").find((e) => e.linea_id === rp.linea_id && String(e.periodo).slice(0, 7) === rp.periodo)?.id;
    const resto = tabla("compra_linea_repartos").filter((x) => x.entrega_id !== entregaId);
    tabla("compra_linea_repartos").splice(0, tabla("compra_linea_repartos").length, ...resto);
    for (const f of rp.filas) tabla("compra_linea_repartos").push({ id: nuevoId(), linea_id: rp.linea_id, entrega_id: entregaId, ...f, activo: true });
  }
  // `cambiar_fecha` (0038): solo `embarques[0]` trae claves de fecha; presente = valor nuevo, `null` = vaciar, ausente = conserva.
  const cambia = plan.operacion === "cambiar_fecha" ? plan.embarques[0] : undefined;
  if (cambia) {
    const fila = get("compra_embarques", cambia.id)!;
    for (const k of ["fecha_salida_estimada", "fecha_puerto_estimada", "fecha_llegada_estimada", "fecha_inicio_operativo_estimada", "hora_inicio_operativo", "fecha_ingreso_estimada", "hito_confirmado"] as const) {
      if (k in cambia) fila[k] = cambia[k] ?? null;
    }
    fila.periodo_llegada = `${String(fila.fecha_llegada_real ?? fila.fecha_ingreso_estimada ?? fila.fecha_llegada_estimada).slice(0, 7)}-01`;
  }
  for (const pq of plan.paquetes ?? []) {
    const fila = get("compra_paquetes", pq.id);
    if (fila) Object.assign(fila, { fecha_ingreso_estimada: pq.fecha_ingreso_estimada, periodo_ingreso: pq.fecha_ingreso_estimada === null ? null : `${pq.fecha_ingreso_estimada.slice(0, 7)}-01` });
  }
  // Como la SQL (0034, M1): solo las compras TOCADAS (su `compra_foto_entregas` cambió) suben revisión y salen en `compras`.
  const comprasNuevas = plan.compras
    .filter((c) => fotoEntregas(c.id) !== fotosAntes.get(c.id))
    .map((c) => {
      const fila = get("compras", c.id)!;
      fila.revision = (fila.revision as number) + 1;
      return { id: c.id, revision: fila.revision as number };
    });
  const embarquesNuevos = plan.embarques.map((e) => {
    const fila = get("compra_embarques", e.id)!;
    fila.revision = (fila.revision as number) + 1;
    evento({ embarque_id: e.id, viaje_id: fila.viaje_id, accion: plan.accion, motivo: plan.motivo, causa: plan.causa ?? null, resumen: plan.resumen, compras: comprasNuevas.map((c) => ({ compra_id: c.id, revision_nueva: c.revision })) }, actor);
    return { id: e.id, revision: fila.revision as number };
  });
  return ok({ embarques: embarquesNuevos, compras: comprasNuevas });
}

type LoteFalso = {
  archivo_nombre: string;
  viajes: { fila: number; codigo: string | null; nombre: string; destino: string | null; fecha_inicio: string; fecha_fin: string | null; responsable_id: string; nota: string | null }[];
  embarques: { fila: number; codigo: string | null; nombre: string; tipo: string; viaje_id: string | null; viaje_codigo: string | null; responsable_id: string | null; referencia_logistica: string | null; puerto_embarque: string | null; fecha_salida_estimada: string | null; fecha_puerto_estimada?: string | null; fecha_llegada_estimada: string; fecha_inicio_operativo_estimada?: string | null; hora_inicio_operativo?: string | null; fecha_ingreso_estimada?: string | null; origen?: string | null; nota: string | null }[];
  paquetes: { fila: number; codigo: string | null; nombre: string; embarque_id: string | null; embarque_codigo: string | null; responsable_id: string | null; nota: string | null }[];
};

/** `importar_agrupadores`: todo o nada (se escribe en copia y se confirma al final), con `clave_existente` si alguien ya creó la clave. */
function importarLote(lote: LoteFalso, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const copia = { v: [...tabla("compra_viajes")], e: [...tabla("compra_embarques")], p: [...tabla("compra_paquetes")] };
  const creados: { tipo: string; fila: number; id: string; codigo: string }[] = [];
  const fallo = (motivo: string, tipo: string, fila: number): Respuesta => no(motivo, { tipo, fila });
  const codigoDe = (lista: Fila[], escrito: string | null, ref: string): string | { motivo: string } => {
    const existentes = lista.map((f) => String(f.codigo));
    if (escrito) return existentes.some((x) => x.toUpperCase() === escrito.toUpperCase()) ? { motivo: "clave_existente" } : escrito;
    const s = siguienteCodigo(aammDe(ref) ?? "0000", existentes);
    return s.ok ? s.codigo : { motivo: "correlativo_agotado" };
  };
  const ordenar = <T extends { fila: number; codigo: string | null }>(l: T[]) => [...l.filter((x) => x.codigo), ...l.filter((x) => !x.codigo).sort((a, b) => a.fila - b.fila)];
  for (const v of ordenar(lote.viajes)) {
    if (!asignable(v.responsable_id)) return fallo("responsable_no_asignable", "viaje", v.fila);
    const c = codigoDe(copia.v, v.codigo, v.fecha_inicio);
    if (typeof c !== "string") return fallo(c.motivo, "viaje", v.fila);
    const fila: Fila = { id: nuevoId(), codigo: c, nombre: v.nombre, destino: v.destino, fecha_inicio: v.fecha_inicio, fecha_fin: v.fecha_fin, responsable_id: v.responsable_id, estado: "abierto", nota: v.nota, revision: 0, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, updated_by_id: null, updated_by_nombre: null, activo: true, created_at: sello(), updated_at: sello() };
    copia.v.push(fila);
    creados.push({ tipo: "viaje", fila: v.fila, id: fila.id as string, codigo: c });
  }
  for (const e of ordenar(lote.embarques)) {
    const viajeId = e.viaje_id ?? (e.viaje_codigo ? (copia.v.find((x) => String(x.codigo).toUpperCase() === e.viaje_codigo!.toUpperCase())?.id as string | undefined) ?? null : null);
    if (e.viaje_codigo && viajeId === null) return fallo("no_encontrado", "embarque", e.fila);
    // Las mismas comprobaciones que `importar_agrupadores` (0038), en su orden.
    if (e.viaje_id) {
      const v = copia.v.find((x) => x.id === e.viaje_id);
      if (!v) return fallo("no_encontrado", "embarque", e.fila);
      if (v.estado === "cancelado") return fallo("viaje_cancelado", "embarque", e.fila);
    }
    if (e.fecha_salida_estimada && e.fecha_salida_estimada > e.fecha_llegada_estimada) return fallo("salida_despues_de_llegada", "embarque", e.fila);
    if (e.hora_inicio_operativo && !e.fecha_inicio_operativo_estimada) return fallo("hora_sin_fecha", "embarque", e.fila);
    if (e.tipo === "local" && e.fecha_puerto_estimada) return fallo("puerto_en_local", "embarque", e.fila);
    if (e.tipo === "local" && viajeId !== null) return fallo("local_con_viaje", "embarque", e.fila);
    const c = codigoDe(copia.e, e.codigo, e.fecha_llegada_estimada);
    if (typeof c !== "string") return fallo(c.motivo, "embarque", e.fila);
    const ingreso = e.fecha_ingreso_estimada ?? null;
    const fila: Fila = { id: nuevoId(), codigo: c, nombre: e.nombre, tipo: e.tipo, viaje_id: viajeId, responsable_id: e.responsable_id, referencia_logistica: e.referencia_logistica, puerto_embarque: e.puerto_embarque, fecha_salida_estimada: e.fecha_salida_estimada, fecha_puerto_estimada: e.fecha_puerto_estimada ?? null, fecha_llegada_estimada: e.fecha_llegada_estimada, fecha_inicio_operativo_estimada: e.fecha_inicio_operativo_estimada ?? null, hora_inicio_operativo: e.hora_inicio_operativo ?? null, fecha_ingreso_estimada: ingreso, hito_confirmado: null, origen: e.origen ?? null, fecha_llegada_real: null, periodo_llegada: `${String(ingreso ?? e.fecha_llegada_estimada).slice(0, 7)}-01`, estado: "planificado", nota: e.nota, revision: 0, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, updated_by_id: null, updated_by_nombre: null, activo: true, created_at: sello(), updated_at: sello() };
    copia.e.push(fila);
    creados.push({ tipo: "embarque", fila: e.fila, id: fila.id as string, codigo: c });
  }
  for (const p of ordenar(lote.paquetes)) {
    const emb = copia.e.find((x) => x.id === p.embarque_id || (p.embarque_codigo !== null && String(x.codigo).toUpperCase() === p.embarque_codigo.toUpperCase()));
    if (!emb) return fallo("no_encontrado", "paquete", p.fila);
    const c = codigoDe(copia.p, p.codigo, String(emb.fecha_llegada_estimada));
    if (typeof c !== "string") return fallo(c.motivo, "paquete", p.fila);
    const fila: Fila = { id: nuevoId(), embarque_id: emb.id, codigo: c, nombre: p.nombre, responsable_id: p.responsable_id, estado: "abierto", nota: p.nota, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, updated_by_id: null, updated_by_nombre: null, activo: true, created_at: sello(), updated_at: sello() };
    copia.p.push(fila);
    creados.push({ tipo: "paquete", fila: p.fila, id: fila.id as string, codigo: c });
  }
  tabla("compra_viajes").splice(0, tabla("compra_viajes").length, ...copia.v);
  tabla("compra_embarques").splice(0, tabla("compra_embarques").length, ...copia.e);
  tabla("compra_paquetes").splice(0, tabla("compra_paquetes").length, ...copia.p);
  for (const c of creados) evento({ [`${c.tipo}_id`]: c.id, accion: "crear", motivo: `Importado de ${lote.archivo_nombre}`, resumen: `${c.tipo} ${c.codigo}` }, actor);
  return ok({ creados });
}

export { ASIGNACION_AGR, escenario, tablaDe };

// ─── 08e (0050): cerrar_llegadas, deshacer_cierre_llegada y reprogramar_compra_suelta ───
// Espejos mínimos: comprueban revisiones, escriben las recepciones dirigidas y la fila del cierre, y devuelven lo que devuelve la base. Las
// comprobaciones finas (pendiente, pertenencia, estados) las repite la función SQL; aquí se prueba la orquestación del handler.

type PlanCierreFalso = {
  k_prima: string;
  nota?: string;
  grupos: { tipo: "embarque" | "paquete" | "compra"; embarque_id?: string; paquete_id?: string; compra_id?: string; revision_embarque?: number; unidades: number; estado_embarque_despues: string | null }[];
  compras: { id: string; revision: number; recepciones: { linea_id: string; entrega_id: string; asignacion_id: string | null; unidades: number; grupo: number }[] }[];
};

function cerrarLlegadasFalso(plan: PlanCierreFalso, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  for (const c of plan.compras) if (get("compras", c.id)?.revision !== c.revision) return no("compra_cambio");
  for (const g of plan.grupos) {
    const embarqueId = g.embarque_id ?? (g.paquete_id ? get("compra_paquetes", g.paquete_id)?.embarque_id : undefined);
    if (g.revision_embarque !== undefined && get("compra_embarques", embarqueId)?.revision !== g.revision_embarque) return no("agrupador_cambio");
  }
  const lote = nuevoId();
  // Reloj real (las pruebas lo fijan): los cierres recientes se filtran por los últimos 60 días.
  const ahora = new Date().toISOString();
  const cierres = plan.grupos.map((g, i) => {
    const embarqueId = g.embarque_id ?? (g.paquete_id ? (get("compra_paquetes", g.paquete_id)?.embarque_id as string) : null);
    const e = embarqueId ? get("compra_embarques", embarqueId) : undefined;
    const fila: Fila = {
      id: nuevoId(),
      lote_id: lote,
      tipo: g.tipo,
      embarque_id: embarqueId,
      paquete_id: g.paquete_id ?? null,
      compra_id: g.compra_id ?? null,
      k_prima: `${plan.k_prima}-01`,
      unidades: g.unidades,
      compras: plan.compras.filter((c) => c.recepciones.some((r) => r.grupo === i)).map((c) => ({ compra_id: c.id, numero: get("compras", c.id)?.numero, unidades: c.recepciones.filter((r) => r.grupo === i).reduce((s, r) => s + r.unidades, 0) })),
      estado_embarque_antes: e?.estado ?? null,
      estado_embarque_despues: g.estado_embarque_despues,
      paquete_ingreso_fijado: null,
      nota: plan.nota ?? null,
      perfil_id: actor.perfil_id,
      usuario_nombre: actor.nombre,
      created_at: ahora,
      revertido_at: null,
      revertido_por_id: null,
      revertido_por_nombre: null,
      motivo_reversion: null,
    };
    tabla("compra_cierres_llegada").push(fila);
    if (e && g.estado_embarque_despues) Object.assign(e, { estado: g.estado_embarque_despues, revision: (e.revision as number) + 1 });
    return fila;
  });
  for (const c of plan.compras) {
    for (const r of c.recepciones) {
      const entrega = get("compra_linea_entregas", r.entrega_id);
      tabla("compra_linea_recepciones").push({ id: nuevoId(), linea_id: r.linea_id, recibida_periodo: String(entrega?.periodo ?? `${plan.k_prima}-01`), unidades: r.unidades, fecha_recepcion: ahora.slice(0, 10), origen: "cierre", entrega_id: r.entrega_id, asignacion_id: r.asignacion_id, cierre_id: cierres[r.grupo].id, perfil_id: actor.perfil_id, usuario_nombre: actor.nombre, nota: null, activo: true, created_at: ahora, updated_at: ahora });
      const l = get("compra_lineas", r.linea_id);
      if (l) l.unidades_recibidas = (l.unidades_recibidas as number) + r.unidades;
    }
    const compra = get("compras", c.id)!;
    compra.revision = (compra.revision as number) + 1;
  }
  return ok({
    lote_id: lote,
    cierres: cierres.map((f) => ({ id: f.id, tipo: f.tipo, objeto_id: f.paquete_id ?? f.compra_id ?? f.embarque_id, unidades: f.unidades })),
    compras: plan.compras.map((c) => ({ id: c.id, revision: get("compras", c.id)?.revision })),
    embarques: cierres.filter((f) => f.estado_embarque_despues).map((f) => ({ id: f.embarque_id, revision: get("compra_embarques", f.embarque_id)?.revision, estado: f.estado_embarque_despues })),
  });
}

function deshacerCierreFalso(cierreId: string, motivo: string, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const cierre = get("compra_cierres_llegada", cierreId);
  if (!cierre) return no("no_encontrada");
  if (cierre.revertido_at) return no("ya_revertido");
  const recepciones = tabla("compra_linea_recepciones").filter((r) => r.cierre_id === cierreId);
  // Como la 0050 (antes de escribir): una compra con saldo cerrado (`cancelada_at` sin estar cancelada) → `saldo_cerrado` (R-13); cancelada →
  // `no_editable`.
  const delCierre = [...new Set(recepciones.map((r) => String(get("compra_lineas", r.linea_id)?.compra_id ?? "")))].map((id) => get("compras", id));
  if (delCierre.some((c) => c && c.cancelada_at != null && c.estado !== "cancelada")) return no("saldo_cerrado");
  if (delCierre.some((c) => c?.estado === "cancelada")) return no("no_editable");
  const compras = new Set<string>();
  for (const r of recepciones) {
    const l = get("compra_lineas", r.linea_id);
    if (l) {
      l.unidades_recibidas = (l.unidades_recibidas as number) - (r.unidades as number);
      compras.add(String(l.compra_id));
    }
  }
  escenario.tablas.compra_linea_recepciones = tabla("compra_linea_recepciones").filter((r) => r.cierre_id !== cierreId);
  for (const id of compras) {
    const c = get("compras", id)!;
    c.revision = (c.revision as number) + 1;
  }
  const e = cierre.estado_embarque_despues && cierre.embarque_id ? get("compra_embarques", cierre.embarque_id) : undefined;
  if (e) Object.assign(e, { estado: cierre.estado_embarque_antes, revision: (e.revision as number) + 1 });
  Object.assign(cierre, { revertido_at: new Date().toISOString(), revertido_por_id: actor.perfil_id, revertido_por_nombre: actor.nombre, motivo_reversion: motivo });
  return ok({
    cierre_id: cierreId,
    compras: [...compras].sort().map((id) => ({ id, revision: get("compras", id)?.revision, estado: get("compras", id)?.estado })),
    embarque: e ? { id: e.id, revision: e.revision, estado: e.estado } : null,
  });
}

type PlanSueltaFalso = { compra_id: string; revision: number; periodo: string; k_prima: string; movimientos: { linea_id: string; entrega_id: string; unidades: number }[]; entregas: { linea_id: string; periodo: string; unidades: number }[] };

function reprogramarSueltaFalso(plan: PlanSueltaFalso, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const compra = get("compras", plan.compra_id);
  if (!compra) return no("no_encontrado");
  if (compra.revision !== plan.revision) return no("compra_cambio");
  const desde = [...new Set(plan.movimientos.map((m) => String(get("compra_linea_entregas", m.entrega_id)?.periodo ?? "").slice(0, 7)))].sort();
  for (const ef of plan.entregas) {
    const filas = tabla("compra_linea_entregas");
    const fila = filas.find((e) => e.linea_id === ef.linea_id && String(e.periodo).slice(0, 7) === ef.periodo);
    if (fila && ef.unidades === 0) filas.splice(filas.indexOf(fila), 1);
    else if (fila) fila.unidades = ef.unidades;
    else if (ef.unidades > 0) filas.push({ id: nuevoId(), linea_id: ef.linea_id, periodo: `${ef.periodo}-01`, unidades: ef.unidades, origen: "manual", activo: true });
  }
  compra.revision = (compra.revision as number) + 1;
  evento({ accion: "reprogramar_suelta", resumen: `${compra.numero} → ${plan.periodo}`, compras: [plan.compra_id] }, actor);
  return ok({ compra_id: plan.compra_id, revision: compra.revision, desde, hacia: plan.periodo, unidades: plan.movimientos.reduce((s, m) => s + m.unidades, 0) });
}

// ─── 08m (0063): embarque_partir ───
// Espejo de la orquestación: forma (AG002), origen bajo «candado» (revisión y estado), alta con `guardar_paquete` o `guardar_embarque`,
// sustitución del marcador `"nuevo"` y `aplicar_movimiento_agrupador`. TODO O NADA: ante cualquier `ok: false` restaura la copia de las tablas
// (también el agrupador creado, su evento `crear` y su código). La base repite todo; aquí se prueba la orquestación del handler.

type PlanPartirFalso = {
  modo: "paquete" | "embarque";
  embarque_origen: { id: string; revision: number };
  nuevo: Record<string, string | null>;
  movimiento: PlanAplicable;
};

const TABLAS_PARTIR = ["compra_embarques", "compra_paquetes", "compra_linea_entregas", "compra_entrega_asignaciones", "compra_linea_repartos", "compras", "compra_agrupador_eventos"];
const errorAG002 = (mensaje: string): Respuesta => ({ data: null, error: { code: "AG002", message: mensaje, details: null, hint: null } });

function partirFalso(plan: PlanPartirFalso, actor: { perfil_id: string | null; nombre: string }): Respuesta {
  const mov = plan.movimiento;
  const operacion = plan.modo === "paquete" ? "mover_a_paquete" : "pasar_pendientes";
  if (mov.operacion !== operacion || mov.accion !== "partir_ingreso" || mov.movimientos.length === 0) return errorAG002("embarque_partir: plan mal formado");
  if ("tipo" in plan.nuevo || "viaje_id" in plan.nuevo || "id" in plan.nuevo || "embarque_id" in plan.nuevo) return errorAG002("embarque_partir: nuevo mal formado");
  const marcadorEn = (m: MovimientoPlan) => (plan.modo === "paquete" ? m.destino.paquete_id === "nuevo" && m.destino.embarque_id === plan.embarque_origen.id : m.destino.embarque_id === "nuevo" && m.destino.paquete_id === null);
  if (!mov.movimientos.every(marcadorEn)) return errorAG002("embarque_partir: destino sin el marcador");
  const origen = get("compra_embarques", plan.embarque_origen.id);
  if (!origen) return no("no_encontrado");
  if (origen.revision !== plan.embarque_origen.revision) return no("agrupador_cambio");
  if (origen.estado !== "planificado" && origen.estado !== "en_transito") return no("embarque_no_editable");

  const copia = TABLAS_PARTIR.map((t) => [t, tabla(t).map((f) => ({ ...f }))] as const);
  const deshacer = (r: Respuesta): Respuesta => {
    for (const [t, filas] of copia) tabla(t).splice(0, tabla(t).length, ...filas);
    return r;
  };
  const datos = (r: Respuesta) => r.data as Record<string, unknown>;

  let creado: { tipo: "paquete" | "embarque"; id: string; codigo: string };
  let movimiento: PlanAplicable;
  if (plan.modo === "paquete") {
    const { fecha_ingreso_estimada: fecha, ...resto } = plan.nuevo;
    const r = guardarPaquete({ ...resto, embarque_id: origen.id }, plan.embarque_origen.revision, actor);
    if (!datos(r).ok) return deshacer(r);
    const id = String(datos(r).paquete_id);
    const fila = get("compra_paquetes", id)!;
    Object.assign(fila, { fecha_ingreso_estimada: fecha, periodo_ingreso: fecha ? `${String(fecha).slice(0, 7)}-01` : null });
    creado = { tipo: "paquete", id, codigo: String(datos(r).codigo) };
    movimiento = {
      ...mov,
      embarques: mov.embarques.map((e) => (e.id === origen.id ? { ...e, revision: Number(datos(r).embarque_revision) } : e)),
      movimientos: mov.movimientos.map((m) => ({ ...m, destino: { ...m.destino, paquete_id: id } })),
    };
  } else {
    const r = guardarEmbarque({ ...plan.nuevo, tipo: origen.tipo, viaje_id: origen.viaje_id ?? null }, null, actor);
    if (!datos(r).ok) return deshacer(r);
    const id = String(datos(r).embarque_id);
    creado = { tipo: "embarque", id, codigo: String(datos(r).codigo) };
    const sinNuevo = mov.embarques.filter((e) => e.id !== "nuevo");
    movimiento = { ...mov, embarques: [...sinNuevo, { id, revision: 0 }], movimientos: mov.movimientos.map((m) => ({ ...m, destino: { ...m.destino, embarque_id: id } })) };
  }
  if (JSON.stringify(movimiento).includes('"nuevo"')) return deshacer(errorAG002("embarque_partir: quedó un marcador"));
  const aplicado = aplicarMovimiento(movimiento, actor);
  if (!datos(aplicado).ok) return deshacer(aplicado);
  const { ok: _ok, ...salida } = datos(aplicado);
  void _ok;
  const revision = plan.modo === "embarque" ? Number(get("compra_embarques", creado.id)?.revision) : Number(origen.revision);
  return ok({ ...salida, creado: { ...creado, revision } });
}
