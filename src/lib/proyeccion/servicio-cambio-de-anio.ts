import type { PostgrestError } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { leerEnTrabajoDeAnioDb, type ProyeccionDb } from "./consultas";
import { cargarContextoCalculo, leerVentaTiendaMeses, type ContextoCalculo } from "./contexto";
import { dudasDeRed, prerrequisitos } from "./desactualizado";
import { calculoEnCurso } from "./reglas";
import { bloqueos, crearEnPreparacion, desactualizadaDe, recalcularEnPreparacion } from "./servicio";
import { falla, fallaDb, fallaMensaje, listo, nombreDeFilaPorClave, sello, type Actor, type Db, type Salida } from "./servicio-base";
import { vivaParaApi } from "./servicio-viva";
import type { CambioDeAnioConfirmadoApi, CambioDeAnioCuerpo, SimulacionCambioDeAnioApi } from "./tipos-viva";
import { leerEventosCambioDeAnio, leerRevision, leerViva, rolDeEvento } from "./viva";
import {
  MENSAJES_CAMBIO_DE_ANIO,
  comoHerencia,
  comoPase,
  disponibilidadCambioDeAnio,
  esReintentable,
  herenciaApi,
  motivoRecalcular,
  pideRecalcular,
  rechazoCambioDeAnio,
  ultimaHerenciaDe,
  type ResultadoHerenciaSql,
} from "./cambio-de-anio-reglas";

/**
 * 07k E3 (§3.2, §5.6, §2.11): `POST /api/proyeccion/cambio-de-anio`. Solo servidor; todo con `supabaseAdmin()`.
 *
 * Orden (D1/D2 de la 0056): leer la revisión de la viva saliente ANTES de que el cálculo lea sus decisiones → crear (o recalcular) la proyección en
 * preparación del año nuevo, heredando por el cálculo (`previasDe = saliente`, `herencia`) → `registrar_herencia_anio` (verifica por clave y anota
 * las dos revisiones) → (solo al confirmar) `pasar_viva` con el `herencia_evento_id`.
 *
 * Vista previa (`simular: true`): deja la proyección en preparación calculada (sin `es_viva`; Compras sigue leyendo la viva y ninguna lectura la
 * elige, R13) y su herencia anotada. No se borra al cancelar: al confirmar se REUTILIZA sin recalcular si sigue valiendo (calculada hasta `k'`,
 * completa, al día con la venta, los crecimientos y los factores que usó el cálculo, y ni la viva ni ella cambiaron desde su última herencia,
 * `motivoRecalcular`); si no, se recalcula. Al reutilizar se vuelven a mirar los prerrequisitos que bloquean el cálculo (`409 prerrequisitos`, como
 * al calcular). Una vista previa repetida también la reutiliza. Se retira (se borra con sus eventos, por la cascada que la 0055 admite) solo si su
 * cálculo falla: nada cambia para Compras. Mientras existe es de solo lectura para las rutas de escritura de proyección (`409 en_preparacion`,
 * `en-preparacion.ts`): solo la escribe este servicio.
 *
 * UN SOLO REINTENTO POR PETICIÓN, en total: si la herencia o el pase responden PV005 / PV003 (alguien cambió la viva o la nueva) o el pase se cruza
 * con otra escritura de la viva (40P01 / 55P03, D4 de la 0056), se repiten UNA vez preparación (recalculando si hace falta), herencia y pase; si
 * vuelve a pasar, el `409` de ese rechazo (`viva_cambio`, `datos_cambiaron`, `operacion_cruzada`) y nada cambió. Así una petición calcula a lo
 * sumo dos veces.
 */

const db = (): Db => supabaseAdmin();

type Preparada = { viva: ProyeccionDb; nueva: ProyeccionDb; herencia: ResultadoHerenciaSql; reutilizada: boolean; ctx: ContextoCalculo };

/** Un error de una de las dos funciones SQL → la respuesta con código (`rechazoCambioDeAnio`) o la traducción genérica. */
function fallaSql(e: PostgrestError, contexto: string): Salida<never> {
  const r = rechazoCambioDeAnio(e.code, e.message);
  return r ? fallaMensaje(r.mensaje, r.status, r.codigo) : fallaDb(e, contexto);
}

/** Lo que firma las funciones SQL. El nombre se corta a 200 caracteres (el límite de `usuario_nombre` en la 0056). */
function firma(actor: Actor): Record<string, Json> {
  const p: Record<string, Json> = { usuario_nombre: ((actor.nombre ?? "").trim() || "Usuario").slice(0, 200), rol: rolDeEvento(actor.rol) };
  if (actor.id) p.perfil_id = actor.id;
  return p;
}

/** Nombre legible de una no heredada o una bajo lo vendido: la fila (con su tienda si es de tienda) o la tienda. */
function nombrador(ctx: ContextoCalculo): (x: { objetivo: "registro" | "total_tienda"; clave: string | null; tienda_id: string | null }) => string {
  const tiendas = new Map(ctx.tiendas.map((t) => [t.id, `${t.codigo} ${t.nombre}`.trim()]));
  return (x) => {
    if (x.objetivo === "total_tienda") return `Total de ${tiendas.get(x.tienda_id ?? "") ?? "una tienda"}`;
    const fila = x.clave ? nombreDeFilaPorClave(x.clave, ctx.catalogo).nombre : "Fila sin nombre";
    const tiendaId = x.clave ? x.clave.split("|")[0] : "";
    return tiendaId ? `${tiendas.get(tiendaId) ?? "Tienda"} · ${fila}` : fila;
  };
}

/** `registrar_herencia_anio` con la revisión de la saliente leída antes del cálculo. */
async function heredar(d: Db, viva: ProyeccionDb, nueva: ProyeccionDb, revisionSaliente: number, actor: Actor): Promise<{ r: Salida<ResultadoHerenciaSql>; codigo: string | undefined }> {
  const p: Record<string, Json> = { saliente_id: viva.id, nueva_id: nueva.id, revision_saliente: revisionSaliente, ...firma(actor) };
  const { data, error } = await d.rpc("registrar_herencia_anio", { p });
  if (error) return { r: fallaSql(error, "proyección: registrar la herencia del cambio de año"), codigo: error.code };
  const h = comoHerencia(data);
  if (!h) return { r: fallaMensaje("No se pudo leer el resultado de la herencia. Vuelve a intentarlo.", 500), codigo: undefined };
  return { r: listo(h), codigo: undefined };
}

/**
 * Deja lista la proyección del año nuevo y su herencia anotada: la crea, la recalcula o la reutiliza (ver arriba). `forzar` recalcula aunque la
 * última herencia parezca valer (un PV005/PV003 del pase lo pide).
 */
async function preparar(d: Db, actor: Actor, forzar: boolean): Promise<Salida<Preparada> & { codigoSql?: string }> {
  const vivaR = await leerViva(d);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  const viva = vivaR.data;
  if (!viva) return fallaMensaje(MENSAJES_CAMBIO_DE_ANIO.sin_viva, 409, "sin_viva");
  if (calculoEnCurso(viva.calculando_desde, sello()) || viva.calculo_incompleto === true) return fallaMensaje(MENSAJES_CAMBIO_DE_ANIO.calculo_en_curso, 409, "calculo_en_curso");

  const ctxR = await cargarContextoCalculo(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  const disp = disponibilidadCambioDeAnio(viva, ctx.hastaDefecto);
  if (!disp.disponible || disp.anio_nuevo === null || ctx.hastaDefecto === null) return fallaMensaje(disp.motivo ?? "El año nuevo todavía no se puede abrir.", 409, "anio_no_disponible");
  const kPrima = ctx.hastaDefecto;

  const enTrabajo = await leerEnTrabajoDeAnioDb(d, disp.anio_nuevo);
  if (enTrabajo.error) return fallaDb(enTrabajo.error, "proyección: leer la del año nuevo");
  if (enTrabajo.data.length > 1 || enTrabajo.data.some((p) => p.copiada_de_id !== viva.id)) return fallaMensaje(MENSAJES_CAMBIO_DE_ANIO.en_preparacion, 409, "en_preparacion");
  let nueva: ProyeccionDb | null = enTrabajo.data[0] ?? null;
  if (nueva && calculoEnCurso(nueva.calculando_desde, sello())) return fallaMensaje(MENSAJES_CAMBIO_DE_ANIO.calculo_en_curso, 409, "calculo_en_curso");

  // La revisión de la saliente, ANTES de que el cálculo lea sus decisiones (D2): si alguien decide después, la herencia lo ve (PV005).
  const revSal = await leerRevision(d, viva.id);
  if (revSal.respuesta) return falla(revSal.respuesta);
  let revisionHerencia = revSal.data.revision;
  let reutilizada = false;

  if (!nueva) {
    const creada = await crearEnPreparacion(d, viva, ctx, actor, MENSAJES_CAMBIO_DE_ANIO.en_preparacion);
    if (creada.respuesta) return falla(creada.respuesta);
    nueva = creada.data;
  } else {
    const [revNueva, eventos] = await Promise.all([leerRevision(d, nueva.id), leerEventosCambioDeAnio(d, nueva.id)]);
    if (revNueva.respuesta) return falla(revNueva.respuesta);
    if (eventos.respuesta) return falla(eventos.respuesta);
    const herencia = ultimaHerenciaDe(eventos.data);
    let motivo: string | null = "forzado";
    if (!forzar) {
      // La huella de entrada del cálculo: la misma regla que marca «desactualizada» en la pantalla (venta publicada, crecimientos, factores…).
      const des = await desactualizadaDe(d, nueva, ctx);
      if (des.respuesta) return falla(des.respuesta);
      motivo = motivoRecalcular({
        nueva,
        kPrima,
        salienteId: viva.id,
        herencia,
        revisionSaliente: revSal.data.revision,
        revisionNueva: revNueva.data.revision,
        desactualizada: des.data.map((m) => m.codigo),
      });
    }
    if (motivo === null && herencia) {
      // Reutilizar no pasa por el cálculo: se vuelven a mirar aquí los prerrequisitos que lo bloquearían (`409 prerrequisitos`).
      const bloquea = await bloqueos(d, ctx, nueva.anio_en_curso, kPrima);
      if (bloquea.respuesta) return falla(bloquea.respuesta);
      reutilizada = true;
      revisionHerencia = herencia.revision_saliente;
    } else {
      const re = await recalcularEnPreparacion(d, nueva, viva, ctx);
      if (re.respuesta) return falla(re.respuesta);
      nueva = re.data;
    }
  }

  const h = await heredar(d, viva, nueva, revisionHerencia, actor);
  if (h.r.respuesta) return { ...falla(h.r.respuesta), codigoSql: h.codigo };
  return listo({ viva, nueva, herencia: h.r.data, reutilizada, ctx });
}

/** Vista previa: `preparar` con el único reintento de la petición si la saliente cambió durante el cálculo (PV005 en la herencia). */
async function prepararConReintento(d: Db, actor: Actor): Promise<Salida<Preparada>> {
  const r = await preparar(d, actor, false);
  if (r.respuesta && esReintentable(r.codigoSql)) return preparar(d, actor, pideRecalcular(r.codigoSql));
  return r;
}

/** Lo que avisa (no bloquea) el cálculo del año nuevo; lo que bloquea ya lo rechazó el cálculo (`409 prerrequisitos`). */
async function prerrequisitosDe(d: Db, ctx: ContextoCalculo, anio: number, hasta: string): Promise<Salida<SimulacionCambioDeAnioApi["prerrequisitos"]>> {
  const venta = await leerVentaTiendaMeses(d);
  if (venta.respuesta) return falla(venta.respuesta);
  const conVenta = new Set(venta.data.filter((v) => v.unidades > 0).map((v) => v.tienda_id));
  const p = prerrequisitos({ anio, hasta, mesesPublicados: ctx.publicados, tiendas: ctx.tiendas, tiendasConVenta: conVenta, dudasDeRed: dudasDeRed(ctx.tiendas, venta.data, anio, hasta, ctx.publicados) });
  return listo(p);
}

/** `simular: true`: la vista previa del modal «Abrir Y–Y+1» (§4.5). `200 SimulacionCambioDeAnioApi`. */
export async function simularCambioDeAnio(actor: Actor): Promise<Salida<SimulacionCambioDeAnioApi>> {
  const d = db();
  const r = await prepararConReintento(d, actor);
  if (r.respuesta) return falla(r.respuesta);
  const { viva, nueva, herencia, reutilizada, ctx } = r.data;
  const pre = await prerrequisitosDe(d, ctx, nueva.anio_en_curso, nueva.hasta_periodo.slice(0, 7));
  if (pre.respuesta) return falla(pre.respuesta);
  return listo({
    simulado: true,
    ...herenciaApi(herencia, nombrador(ctx)),
    viva: { id: viva.id, nombre: viva.nombre, anio_en_curso: viva.anio_en_curso },
    en_preparacion: { id: nueva.id, nombre: nueva.nombre, hasta_periodo: nueva.hasta_periodo.slice(0, 7), calculado_at: nueva.calculado_at, reutilizada },
    prerrequisitos: pre.data,
  });
}

/** `simular: false, confirmacion: true`: abre el año. `201 CambioDeAnioConfirmadoApi` (la viva nueva y el resumen del pase). */
export async function confirmarCambioDeAnio(actor: Actor): Promise<Salida<CambioDeAnioConfirmadoApi>> {
  const d = db();
  let forzar = false;
  // Un solo reintento en total (herencia o pase): el segundo intento devuelve su rechazo tal cual.
  for (let intento = 0; intento < 2; intento++) {
    const quedaReintento = intento === 0;
    const r = await preparar(d, actor, forzar);
    if (r.respuesta) {
      if (quedaReintento && esReintentable(r.codigoSql)) {
        forzar = pideRecalcular(r.codigoSql);
        continue;
      }
      return falla(r.respuesta);
    }
    const { viva, nueva, herencia, ctx } = r.data;
    const p: Record<string, Json> = { saliente_id: viva.id, nueva_id: nueva.id, herencia_evento_id: herencia.herencia_evento_id, ...firma(actor) };
    const { data, error } = await d.rpc("pasar_viva", { p });
    if (error) {
      if (quedaReintento && esReintentable(error.code)) {
        forzar = pideRecalcular(error.code);
        continue;
      }
      return fallaSql(error, "proyección: pasar la viva al año nuevo");
    }
    const pase = comoPase(data);
    if (!pase) return fallaMensaje("No se pudo leer el resultado del cambio de año. Recarga: puede que ya se haya hecho.", 500);
    const nuevaViva = await leerViva(d);
    if (nuevaViva.respuesta) return falla(nuevaViva.respuesta);
    if (!nuevaViva.data || nuevaViva.data.id !== pase.viva_id) return fallaMensaje("El cambio de año se hizo, pero no se pudo leer la proyección nueva. Recarga.", 500);
    const api = await vivaParaApi(d, nuevaViva.data);
    if (api.respuesta) return falla(api.respuesta);
    return listo({
      ...api.data,
      cambio_de_anio: {
        ...herenciaApi(herencia, nombrador(ctx)),
        foto_cierre: { id: pase.foto_cierre_id, nombre: pase.nombre_foto },
        foto_referencia_id: pase.foto_referencia_id,
        repetida: pase.repetida,
      },
    });
  }
  return fallaMensaje(MENSAJES_CAMBIO_DE_ANIO.viva_cambio, 409, "viva_cambio");
}

/** La ruta: vista previa o confirmar. La confirmación la exige el esquema; aquí se vuelve a mirar por si se llama sin la ruta. */
export async function cambiarDeAnio(cuerpo: CambioDeAnioCuerpo, actor: Actor): Promise<Salida<SimulacionCambioDeAnioApi | CambioDeAnioConfirmadoApi>> {
  if (cuerpo.simular) return simularCambioDeAnio(actor);
  if (cuerpo.confirmacion !== true) return fallaMensaje(MENSAJES_CAMBIO_DE_ANIO.confirmacion, 400);
  return confirmarCambioDeAnio(actor);
}
