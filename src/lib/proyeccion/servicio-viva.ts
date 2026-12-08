import { supabaseAdmin } from "@/lib/supabase/admin";
import { argumentosDeCierre, saludDeCierre } from "@/lib/direccion/cierre";
import { CacheDireccion } from "@/lib/direccion/cache";
import { avisoMesaDeProyeccion } from "@/lib/mesa/servicio-pendientes";
import type { ProyeccionDb } from "./consultas";
import { leerEstadoInicial } from "./servicio";
import { calculoEnCurso } from "./reglas";
import type { SaludApi } from "./salud";
import { aProyeccionApi, falla, fallaMensaje, listo, sello, type Db, type Salida } from "./servicio-base";
import type { Motivo } from "./tipos-api";
import type { FotoApi, ListaFotosApi, ProyeccionVivaApi, RespuestaProyeccionConVivaApi } from "./tipos-viva";
import { leerFotoReferencia, leerKPrima, leerRevision, leerUltimoEvento, leerViva, listarFotos, rolDeEvento, tomarFotoManual } from "./viva";
import { cambiosDesdeFoto, MENSAJES_VIVA, totalesDeResumen } from "./viva-reglas";

/**
 * 07k §3.2: `GET /api/proyeccion/viva` (la viva con su salud, su foto de referencia y sus cambios desde la foto). La salud completa necesita el
 * contexto de cálculo de M7 (es cara): se cachea por revisión de la viva, `updated_at`, `calculado_at` y `k'`, con 60 s de vida para que una carga
 * publicada o un crecimiento aprobado (que no mueven la revisión) se vean en el siguiente minuto. Solo servidor.
 */

const db = (): Db => supabaseAdmin();

export const TTL_SALUD_MS = 60_000;
type SaludCacheada = { salud: SaludApi[]; motivos: Motivo[] };
const cacheSalud = new CacheDireccion<SaludCacheada>(TTL_SALUD_MS, 8);

/** Solo para pruebas. */
export const vaciarCacheSalud = (): void => cacheSalud.vaciar();

/** La salud de la viva (`saludDeCierre`, con los argumentos del cierre), cacheada por `clave`. */
async function saludDe(d: Db, p: ProyeccionDb, clave: string): Promise<Salida<SaludCacheada>> {
  let fallo: Salida<never> | null = null;
  const r = await cacheSalud.obtener(clave, async () => {
    const a = await argumentosDeCierre(d, p);
    if (a.respuesta) {
      fallo = falla(a.respuesta);
      return { data: null, error: "falla" };
    }
    const aviso = await avisoMesaDeProyeccion(d, p);
    return { data: { salud: saludDeCierre(p, a.data, aviso?.laminas_sin_escribir ?? 0), motivos: a.data.motivos }, error: null };
  });
  if (fallo) return fallo;
  if (r.data === null) return fallaMensaje("No se pudo calcular la salud de la proyección. Vuelve a intentarlo.", 500);
  return listo(r.data);
}

/**
 * La viva para la API, con lo que ya se leyó (`p`). Mientras se calcula, la salud no se arma (lee las filas que el cálculo está reescribiendo):
 * `salud = []` y `calculando = true`; la pantalla muestra «Calculando…».
 */
export async function vivaParaApi(d: Db, p: ProyeccionDb): Promise<Salida<ProyeccionVivaApi>> {
  const [kR, revR, evR] = await Promise.all([leerKPrima(d), leerRevision(d, p.id), leerUltimoEvento(d, p.id)]);
  if (kR.respuesta) return falla(kR.respuesta);
  if (revR.respuesta) return falla(revR.respuesta);
  if (evR.respuesta) return falla(evR.respuesta);
  const kPrima = kR.data;
  const fotoR = kPrima === null ? listo<ProyeccionDb | null>(null) : await leerFotoReferencia(d, p.anio_en_curso, kPrima);
  if (fotoR.respuesta) return falla(fotoR.respuesta);
  const foto = fotoR.data;

  let salud: SaludApi[] = [];
  let motivos: Motivo[] = [];
  if (!calculoEnCurso(p.calculando_desde, sello())) {
    const clave = `${p.id}|${revR.data.revision}|${p.updated_at}|${p.calculado_at ?? ""}|${kPrima ?? ""}`;
    const s = await saludDe(d, p, clave);
    if (s.respuesta) return falla(s.respuesta);
    salud = s.data.salud;
    motivos = s.data.motivos;
  }

  return listo({
    ...aProyeccionApi(p, motivos, sello()),
    es_viva: true,
    revision: revR.data.revision,
    calculo_incompleto: p.calculo_incompleto === true,
    salud,
    foto_referencia: kPrima === null ? null : foto ? { id: foto.id, nombre: foto.nombre, periodo: kPrima, es_la_viva: false } : { id: p.id, nombre: p.nombre, periodo: kPrima, es_la_viva: true },
    cambios_desde_foto: foto ? cambiosDesdeFoto(totalesDeResumen(p.resumen), totalesDeResumen(foto.resumen)) : [],
    ultimo_evento: evR.data,
    k_prima: kPrima,
  });
}

/** `GET /api/proyeccion/viva`: `404 sin_viva` antes del paso de los datos. */
export async function leerProyeccionViva(): Promise<Salida<ProyeccionVivaApi>> {
  const d = db();
  const vivaR = await leerViva(d);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  if (!vivaR.data) return fallaMensaje(MENSAJES_VIVA.sin_viva, 404, "sin_viva");
  return vivaParaApi(d, vivaR.data);
}

/**
 * `GET /api/proyeccion`: lo de siempre (`leerEstadoInicial`) más `viva` (`null` antes del paso). Las fotos no van en `proyecciones`: tienen su
 * lista paginada (`GET /api/proyeccion/fotos`) y crecen una por mes.
 */
export async function leerEstadoInicialConViva(): Promise<Salida<RespuestaProyeccionConVivaApi>> {
  const d = db();
  const [base, vivaR] = await Promise.all([leerEstadoInicial(), leerViva(d)]);
  if (base.respuesta) return falla(base.respuesta);
  if (vivaR.respuesta) return falla(vivaR.respuesta);
  let viva: ProyeccionVivaApi | null = null;
  if (vivaR.data) {
    const v = await vivaParaApi(d, vivaR.data);
    if (v.respuesta) return falla(v.respuesta);
    viva = v.data;
  }
  return listo({ ...base.data, proyecciones: base.data.proyecciones.filter((p) => !p.foto_motivo), viva });
}

/** `GET /api/proyeccion/fotos`. */
export function leerFotos(q: { anio?: number; motivo?: string; cursor?: string }): Promise<Salida<ListaFotosApi>> {
  return listarFotos(db(), q);
}

/** `POST /api/proyeccion/fotos` (foto manual). */
export function guardarFoto(cuerpo: { nombre: string; nota?: string | null }, actor: { id: string; nombre: string | null; rol?: string | null }): Promise<Salida<FotoApi>> {
  return tomarFotoManual(db(), cuerpo, { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) });
}
