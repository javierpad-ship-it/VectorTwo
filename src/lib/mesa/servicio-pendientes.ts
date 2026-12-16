import { hastaPorDefecto } from "@/lib/curvas/anios";
import { leerCargasPublicadas } from "@/lib/curvas/consultas";
import { listarProyeccionesDb, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import { hoyLima } from "@/lib/tiendas/estado";
import { fallaDb, listo, proyeccionOr404, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { leerEstadoLaminas, leerLaminas } from "./consultas";
import { destinosDeEscritura } from "@/lib/proyeccion/viva-reglas";
import { avisoLaminasSinEscribir, laminasSinEscribir, type LaminaPendienteEscribir } from "./escritura";
import { estadosPorLamina, leerEscrituras } from "./servicio-escritura";
import { sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * Láminas aprobadas en la mesa que faltan escribir en una proyección (07j E2, §4.8 y §5.7 «Efectos en M7»): el acceso de Inicio («Mesa de decisión:
 * n pendientes») y el aviso de Cerrar y Archivar de M7 («N láminas aprobadas no están escritas en esta proyección», aviso y no bloqueo). Lee con el
 * cliente que pasa quien llama (`supabaseAdmin()`); la regla es `laminasSinEscribir` de `escritura.ts`.
 */

export type PendientesEscrituraApi = {
  /** La proyección mirada; `null` si no hay ninguna en trabajo. */
  proyeccion: { id: string; nombre: string; anio: number } | null;
  pendientes: number;
  laminas: LaminaPendienteEscribir[];
  /** El texto del aviso (`null` con 0 pendientes). */
  aviso: string | null;
};

/** Las aprobadas sin escribir del año de la proyección (`anio_en_curso`). */
export async function pendientesDeEscribir(d: Db, p: Pick<ProyeccionDb, "id" | "anio_en_curso">): Promise<Salida<LaminaPendienteEscribir[]>> {
  const [laminas, estados, escrituras] = await Promise.all([leerLaminas(d), leerEstadoLaminas(d, { anio: p.anio_en_curso, lamina_ids: null }), leerEscrituras(d, p.id)]);
  if (laminas.error) return fallaDb(laminas.error, "mesa: leer las láminas");
  if (estados.error) return fallaDb(estados.error, "mesa: leer el estado de las láminas");
  if (escrituras.respuesta) return escrituras;
  const conAprobacion = (estados.data ?? []).filter((e) => e.aprobacion !== null);
  const version = new Map(conAprobacion.map((e) => [e.lamina_id, e.aprobacion?.version ?? null]));
  return listo(
    laminasSinEscribir({
      laminas: laminas.data,
      aprobadas: new Set(conAprobacion.map((e) => e.lamina_id)),
      escrituras: estadosPorLamina(escrituras.data, p.anio_en_curso, version),
    })
  );
}

/**
 * El aviso de Cerrar y Archivar (M7): nunca bloquea ni falla. Si la lectura falla se registra y no hay aviso. Solo tiene sentido en una proyección que
 * pudo recibir escrituras (estaba en trabajo o cerrada).
 */
export async function avisoMesaDeProyeccion(d: Db, p: Pick<ProyeccionDb, "id" | "anio_en_curso">): Promise<{ laminas_sin_escribir: number; mensaje: string } | null> {
  try {
    const r = await pendientesDeEscribir(d, p);
    if (r.respuesta) return null;
    const mensaje = avisoLaminasSinEscribir(r.data.length);
    return mensaje ? { laminas_sin_escribir: r.data.length, mensaje } : null;
  } catch (e) {
    console.error(`[mesa] aviso de láminas sin escribir: ${e instanceof Error ? sanearMensajeDb(e.message) : String(e)}`);
    return null;
  }
}

/**
 * `GET /api/mesa/pendientes?proyeccion=`: sin `proyeccion`, la que la mesa usa como destino por defecto (`destinosDeEscritura`: la viva; sin viva, en
 * trabajo, del año de `k'`, la modificada más recientemente; sin mes publicado o sin ninguna, `null`); con ella, esa (`404` si no existe). Una proyección que no está en trabajo da sus pendientes igual (sirve para el aviso de archivar).
 */
export async function leerPendientesEscritura(d: Db, proyeccionId: string | undefined): Promise<Salida<PendientesEscrituraApi>> {
  let p: ProyeccionDb | null = null;
  if (proyeccionId) {
    const r = await proyeccionOr404(d, proyeccionId);
    if (r.respuesta) return r;
    p = r.data;
  } else {
    // La misma que la mesa ofrece por defecto (`leerCtx` + `proyeccionMirada`): la viva; sin viva, la en trabajo más reciente del año de `k'`.
    const [todas, cargas] = await Promise.all([listarProyeccionesDb(d), leerCargasPublicadas(d)]);
    if (todas.error) return fallaDb(todas.error, "mesa: leer las proyecciones");
    if (cargas.error) return fallaDb(cargas.error, "mesa: leer los meses publicados");
    const kPrima = hastaPorDefecto(Object.keys(cargas.data), hoyLima());
    p = kPrima === null ? null : (destinosDeEscritura(todas.data, Number(kPrima.slice(0, 4)))[0] ?? null);
  }
  if (!p) return listo({ proyeccion: null, pendientes: 0, laminas: [], aviso: null });
  const r = await pendientesDeEscribir(d, p);
  if (r.respuesta) return r;
  return listo({ proyeccion: { id: p.id, nombre: p.nombre, anio: p.anio_en_curso }, pendientes: r.data.length, laminas: r.data, aviso: avisoLaminasSinEscribir(r.data.length) });
}
