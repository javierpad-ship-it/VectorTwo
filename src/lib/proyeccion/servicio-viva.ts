import { supabaseAdmin } from "@/lib/supabase/admin";
import { argumentosDeCierre, saludDeCierre } from "@/lib/direccion/cierre";
import { CacheDireccion, falloDe, respuestaDeFallo, type FalloSerializable } from "@/lib/direccion/cache";
import { epocaMaestros, anotarCacheRend1 } from "@/lib/api/epoca-maestros";
import { avisoMesaDeProyeccion } from "@/lib/mesa/servicio-pendientes";
import { leerEnTrabajoDeAnioDb, type ProyeccionDb } from "./consultas";
import { disponibilidadCambioDeAnio, kPrimaDeDatos } from "./cambio-de-anio-reglas";
import { leerEstadoInicial } from "./servicio";
import { calculoEnCurso } from "./reglas";
import type { SaludApi } from "./salud";
import { aProyeccionApi, falla, fallaDb, fallaMensaje, listo, sello, type Db, type Salida } from "./servicio-base";
import type { Motivo } from "./tipos-api";
import type { CambioDeAnioApi, FotoApi, ListaFotosApi, ProyeccionVivaApi, RespuestaProyeccionConVivaApi } from "./tipos-viva";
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

/** Solo para pruebas (también lo hace `vaciarCachesRend1`). */
export const vaciarCacheSalud = (): void => cacheSalud.vaciar();
anotarCacheRend1("proyeccion/salud", vaciarCacheSalud);

/**
 * La salud de la viva (`saludDeCierre`, con los argumentos del cierre), cacheada por `clave` y por la época de los maestros (REND 1: los
 * argumentos del cierre salen del contexto cacheado). Si la carga falla, todas las peticiones que la esperaban reciben el mismo error (R3).
 */
async function saludDe(d: Db, p: ProyeccionDb, clave: string, revision: number): Promise<Salida<SaludCacheada>> {
  const epoca = epocaMaestros();
  const r = await cacheSalud.obtener<FalloSerializable>(
    `${clave}|e${epoca}`,
    async () => {
      const a = await argumentosDeCierre(d, p, { revision });
      if (a.respuesta) return { data: null, error: await falloDe(a.respuesta) };
      const aviso = await avisoMesaDeProyeccion(d, p);
      return { data: { salud: saludDeCierre(p, a.data, aviso?.laminas_sin_escribir ?? 0), motivos: a.data.motivos }, error: null };
    },
    { vigente: () => epocaMaestros() === epoca }
  );
  if (r.error) return falla(respuestaDeFallo(r.error));
  if (r.data === null) return fallaMensaje("No se pudo calcular la salud de la proyección. Vuelve a intentarlo.", 500);
  return listo(r.data as SaludCacheada);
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
    const s = await saludDe(d, p, clave, revR.data.revision);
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
  let cambio = disponibilidadCambioDeAnio(null, null);
  if (vivaR.data) {
    // REND 1 (§3.2): la viva y el cambio de año a la vez (los errores, en el orden de siempre). `k'` con el mismo contexto con que la ruta de
    // cambio de año lo decide (`hastaPorDefecto` de los meses publicados y el último mes cerrado).
    const [v, c] = await Promise.all([vivaParaApi(d, vivaR.data), cambioDeAnioDe(d, vivaR.data, kPrimaDeDatos(base.data.datos))]);
    if (v.respuesta) return falla(v.respuesta);
    viva = v.data;
    if (c.respuesta) return falla(c.respuesta);
    cambio = c.data;
  }
  return listo({ ...base.data, proyecciones: base.data.proyecciones.filter((p) => !p.foto_motivo), viva, cambio_de_anio: cambio });
}

/**
 * E3 (§3.2): `cambio_de_anio` de `GET /api/proyeccion`: disponible cuando `k'` está en el año siguiente al de la viva; con la proyección en
 * preparación que dejó una vista previa, si la hay (una en trabajo del año nuevo copiada de la viva).
 */
export async function cambioDeAnioDe(d: Db, viva: ProyeccionDb, kPrima: string | null): Promise<Salida<CambioDeAnioApi>> {
  const disp = disponibilidadCambioDeAnio(viva, kPrima);
  if (!disp.disponible || disp.anio_nuevo === null) return listo(disp);
  const enTrabajo = await leerEnTrabajoDeAnioDb(d, disp.anio_nuevo);
  if (enTrabajo.error) return fallaDb(enTrabajo.error, "proyección: leer la del año nuevo");
  return listo({ ...disp, en_preparacion_id: enTrabajo.data.find((p) => p.copiada_de_id === viva.id)?.id ?? null });
}

/** `GET /api/proyeccion/fotos`. */
export function leerFotos(q: { anio?: number; motivo?: string; cursor?: string }): Promise<Salida<ListaFotosApi>> {
  return listarFotos(db(), q);
}

/** `POST /api/proyeccion/fotos` (foto manual). */
export function guardarFoto(cuerpo: { nombre: string; nota?: string | null }, actor: { id: string; nombre: string | null; rol?: string | null }): Promise<Salida<FotoApi>> {
  return tomarFotoManual(db(), cuerpo, { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) });
}
