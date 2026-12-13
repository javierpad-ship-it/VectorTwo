import { supabaseAdmin } from "@/lib/supabase/admin";
import { leerVigentes } from "@/lib/crecimientos/consultas-vigentes";
import { leerTiendasProyeccion, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import { comoContexto } from "@/lib/proyeccion/contexto";
import { contextoLectura } from "@/lib/proyeccion/cache-contexto";
import { filasLigerasCacheadas } from "@/lib/proyeccion/cache-filas";
import { epocaMaestros, anotarCacheRend1 } from "@/lib/api/epoca-maestros";
import { hoyLima } from "@/lib/tiendas/estado";
import { comoAvisos } from "@/lib/proyeccion/persistencia";
import { bloqueosNinoDeCierre, calculoEnCurso, filaBloqueaCierre, motivoRechazoCerrar, MENSAJE_CALCULO_EN_CURSO_PROYECCION } from "@/lib/proyeccion/reglas";
import { bloqueosNinoDe, crecimientosDeHoy, descuadresDeMeses, desactualizadaDe, esMetodoVigente, ninoDeFilas } from "@/lib/proyeccion/servicio";
import { fallaDb, fallaMensaje, falla, listo, parametrosDe, proyeccionOr404, sello, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { UMBRAL_COLA_LARGA, type Motivo } from "@/lib/proyeccion/tipos-api";
import { avisoMesaDeProyeccion } from "@/lib/mesa/servicio-pendientes";
import { armarSalud, type SaludApi } from "@/lib/proyeccion/salud";
import { CacheDireccion, falloDe, respuestaDeFallo, type FalloSerializable } from "./cache";
import { leerHuella } from "./consultas";
import type { BloqueoCierreApi, BloqueosCierreApi } from "./tipos-api";

/**
 * Lo que bloquearía el cierre de una proyección en trabajo (ficha 14, §3.5, D12 y R23). NINGUNA regla se reescribe aquí: las causas salen de
 * `motivoRechazoCerrar` de M7 llamada en bucle con EXACTAMENTE los argumentos que arma `cerrarProyeccion`, con sus códigos y sus mensajes tal
 * cual, y el conteo de filas sale de `filaBloqueaCierre`. «Desactualizada» se marca forzable (en M7 se salta con «Cerrar de todos modos»).
 */

type ArgsCerrar = Parameters<typeof motivoRechazoCerrar>[0];

/** Códigos que cortan el bucle: no son causas que se puedan «apagar» para ver la siguiente. */
const CORTAN = new Set(["ya_cerrada", "archivada", "calculo_en_curso"]);
/** Como mucho diez vueltas (§3.5): hay ocho causas distintas (con `meses_descuadrados`). */
const MAX_VUELTAS = 10;

/**
 * El bucle de causas. Cada vuelta anota la causa que devuelve el cierre y la apaga para ver la siguiente; los del Niño se anotan todos de una vez
 * (`bloqueosNinoDeCierre`). `motivos` son los de `desactualizadaDe`: viajan en el detalle de «desactualizada». Puro.
 */
export function causasDeCierre(argsDeCierre: ArgsCerrar, motivos: readonly Motivo[]): BloqueoCierreApi[] {
  let a: ArgsCerrar = { ...argsDeCierre, forzar: false };
  const salida: BloqueoCierreApi[] = [];
  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    const r = motivoRechazoCerrar(a);
    if (r.ok) break;
    const { codigo, mensaje } = r.rechazo;
    if (CORTAN.has(codigo)) {
      salida.push({ codigo, mensaje, forzable: false });
      break;
    }
    if (codigo === "version_metodo") {
      salida.push({ codigo, mensaje, forzable: false });
      a = { ...a, metodoViejo: false };
    } else if (codigo === "crecimientos_cambiados") {
      salida.push({ codigo, mensaje, forzable: false });
      a = { ...a, crecimientosCambiados: false };
    } else if (codigo === "crecimientos_sin_aprobar") {
      salida.push({ codigo, mensaje, detalle: { crecimientos_sin_aprobar: r.crecimientos_sin_aprobar ?? null }, forzable: false });
      a = { ...a, crecimientosSinAprobar: null };
    } else if (codigo === "meses_descuadrados") {
      salida.push({ codigo, mensaje, ...(r.detalle ? { detalle: r.detalle } : {}), forzable: false });
      a = { ...a, mesesDescuadrados: undefined };
    } else if (codigo === "filas_sin_decidir") {
      salida.push({ codigo, mensaje, detalle: { total_filas_sin_decidir: r.total_filas_sin_decidir ?? 0, total_filas_para_revision: r.total_filas_para_revision ?? 0 }, forzable: false });
      a = { ...a, filasBase: [] };
    } else if (codigo === "tiendas_sin_decidir") {
      salida.push({ codigo, mensaje, detalle: { tiendas_sin_decidir: r.tiendas_sin_decidir ?? [] }, forzable: false });
      a = { ...a, tiendas: [] };
    } else if (codigo === "desactualizada") {
      salida.push({ codigo, mensaje, detalle: { motivos: motivos.map((m) => ({ codigo: m.codigo, mensaje: m.mensaje })) }, forzable: true });
      a = { ...a, desactualizada: false };
    } else {
      // Los del Niño: se anotan todos (el primero es el que respondería el cierre) y se apagan juntos.
      const nino = bloqueosNinoDeCierre(a.bloqueosNino, a.anioEnCurso);
      if (nino.length === 0) {
        // Una causa que este bucle no conoce (una regla nueva de M7): se anota tal cual y se corta, para no girar en vacío.
        salida.push({ codigo, mensaje, ...(r.detalle ? { detalle: r.detalle } : {}), forzable: false });
        break;
      }
      for (const b of nino) salida.push({ codigo: b.codigo, mensaje: b.mensaje, detalle: b.detalle, forzable: false });
      a = { ...a, bloqueosNino: undefined };
    }
  }
  return salida;
}

type ConteoAnio = Extract<BloqueosCierreApi, { aplica: true }>["filas"][number];

/** Conteo por año de las filas base que bloquean el cierre, en unidades y por motivo, registro a registro con `filaBloqueaCierre`. Puro. */
export function contarFilasQueBloquean(filasBase: ArgsCerrar["filasBase"], anioEnCurso: number, umbral: number): ConteoAnio[] {
  return [anioEnCurso, anioEnCurso + 1].map((anio) => {
    const conteo: ConteoAnio = { anio, n: 0, u: 0, por_motivo: { umbral: 0, revision_cola_larga: 0 } };
    for (const f of filasBase) {
      const registro = f.anios[anio];
      if (!registro) continue;
      const motivo = filaBloqueaCierre(registro, umbral);
      if (motivo === null) continue;
      conteo.n += 1;
      conteo.u += registro.propuesto ?? 0;
      conteo.por_motivo[motivo] += 1;
    }
    return conteo;
  });
}

/** Arma la respuesta a partir de los argumentos del cierre. Puro. */
export function armarBloqueos(args: ArgsCerrar, motivos: readonly Motivo[]): BloqueosCierreApi {
  const bloqueos = causasDeCierre(args, motivos);
  return {
    aplica: true,
    puede_cerrar: bloqueos.length === 0,
    puede_forzar: bloqueos.every((b) => b.forzable),
    bloqueos,
    // El mismo valor por defecto que usa `motivoRechazoCerrar` cuando no se le pasa el umbral.
    filas: contarFilasQueBloquean(args.filasBase, args.anioEnCurso, args.umbralColaLarga ?? UMBRAL_COLA_LARGA),
  };
}

/** Los argumentos del cierre, más lo que la salud de 07k suma: registros bajo lo vendido y `k'`. */
export type ArgumentosDeCierre = { args: ArgsCerrar; motivos: Motivo[]; filasBajoVendido: number; kPrima: string | null };

/**
 * Los argumentos de `motivoRechazoCerrar` armados COMO LOS ARMA `cerrarProyeccion` (`src/lib/proyeccion/servicio.ts`): las mismas lecturas y las
 * mismas funciones exportadas de M7, en el mismo orden. Si `cerrarProyeccion` cambia sus argumentos, R23 (`tests/direccion.cierre.test.ts`) falla.
 */
export async function argumentosDeCierre(d: Db, p: ProyeccionDb, o: { revision?: number } = {}): Promise<Salida<ArgumentosDeCierre>> {
  // REND 1 (§3.2): es una LECTURA (la salud de la viva y `GET /api/direccion/bloqueos`): el contexto cacheado y las filas de la caché por revisión.
  // `cerrarProyeccion` sigue leyendo fresco (R4). Los errores salen en el orden de siempre.
  const [ctxR, vigentes] = await Promise.all([
    contextoLectura(d, hoyLima()),
    p.estado === "en_trabajo" ? leerVigentes(d, [p.anio_en_curso + 1]) : Promise.resolve({ data: [], error: null }),
  ]);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = comoContexto(ctxR.data);
  if (vigentes.error) return fallaDb(vigentes.error, "dirección: leer los crecimientos aprobados");
  const [des, todas, tiendas] = await Promise.all([
    desactualizadaDe(d, p, ctx, { vigentes: vigentes.data }),
    filasLigerasCacheadas(d, p, { revision: o.revision, contexto: "dirección: leer filas" }),
    leerTiendasProyeccion(d, p.id),
  ]);
  if (des.respuesta) return falla(des.respuesta);
  if (todas.respuesta) return falla(todas.respuesta);
  if (tiendas.error) return fallaDb(tiendas.error, "dirección: leer tiendas");
  // Las filas base y las de tienda, en el orden de siempre (`clave, id`), como las leían `leerFilasConAnios(… tiendaId: null …)` y `descuadresDeMeses`.
  const filas = { data: todas.data.filter((f) => f.tienda_id === null) };
  const filasTienda = todas.data.filter((f) => f.tienda_id !== null);
  const parametros = parametrosDe(p.parametros);
  const descuadres = await descuadresDeMeses(d, p.id, filas.data, p.anio_en_curso, filasTienda);
  if (descuadres.respuesta) return falla(descuadres.respuesta);
  const crecimientosHoy = crecimientosDeHoy(p, ctx, vigentes.data, p.estado === "en_trabajo" ? ninoDeFilas(filas.data, p.anio_en_curso, ctx) : undefined);

  const args: ArgsCerrar = {
    estado: p.estado === "cerrada" ? "cerrada" : p.estado === "archivada" ? "archivada" : "en_trabajo",
    calculandoDesde: p.calculando_desde,
    ahora: sello(),
    anioEnCurso: p.anio_en_curso,
    filasBase: filas.data.map((f) => ({
      clave: f.clave,
      anios: Object.fromEntries(f.proyeccion_fila_anios.filter((a) => a.activo).map((a) => [a.anio, { clave: f.clave, propuesto: a.propuesto, decidido: a.decidido, avisos: comoAvisos(a.avisos) }])),
    })),
    tiendas: tiendas.data
      .filter((t) => t.activo && t.bloque === "nuevas")
      .map((t) => ({ tienda_id: t.tienda_id, anio: t.anio, venta_esperada: t.venta_esperada_usada === null ? null : Number(t.venta_esperada_usada), decidido: t.decidido })),
    desactualizada: des.data.length > 0,
    forzar: false,
    umbralColaLarga: parametros.umbral_cola_larga,
    metodoViejo: !esMetodoVigente(p.resumen),
    crecimientosCambiados: des.data.some((m) => m.codigo === "crecimientos_cambiados"),
    crecimientosSinAprobar: crecimientosHoy.sinAprobar,
    bloqueosNino: bloqueosNinoDe(p, ctx, des.data),
    mesesDescuadrados: descuadres.data,
  };
  // 07k (§3.2, chip «Filas sin decidir» → `filas_bajo_vendido`): registros base decididos del año en curso por debajo de lo ya vendido (se avisan, no se rechazan).
  let filasBajoVendido = 0;
  for (const f of filas.data) {
    for (const a of f.proyeccion_fila_anios) if (a.activo && a.anio === p.anio_en_curso && a.decidido !== null && a.decidido < a.vendido) filasBajoVendido += 1;
  }
  return listo({ args, motivos: des.data, filasBajoVendido, kPrima: ctx.hastaDefecto });
}

/**
 * 07k §3.2: la salud de la viva con los mismos argumentos que el cierre (decisión 141). `laminasSinEscribir` lo pone quien llama (07j); `null` si no
 * se pudo leer. La usan `GET /api/proyeccion/viva` y `GET /api/direccion/bloqueos`.
 */
export function saludDeCierre(p: Pick<ProyeccionDb, "calculo_incompleto" | "hasta_periodo">, a: ArgumentosDeCierre, laminasSinEscribir: number | null): SaludApi[] {
  return armarSalud(causasDeCierre(a.args, a.motivos), {
    calculoIncompleto: p.calculo_incompleto === true,
    filasBajoVendido: a.filasBajoVendido,
    laminasSinEscribir,
    kPrima: a.kPrima,
    hastaPeriodo: p.hasta_periodo,
  });
}

/** 60 s por `(proyeccion_id, huella, calculado_at)`: carga el contexto de cálculo de M7 y no debe repetirse en cada recarga del tablero. */
export const TTL_BLOQUEOS_MS = 60_000;
const cacheBloqueos = new CacheDireccion<BloqueosCierreApi>(TTL_BLOQUEOS_MS, 12);

/** Solo para pruebas (también lo hace `vaciarCachesRend1`). */
export const vaciarCacheBloqueos = (): void => cacheBloqueos.vaciar();
anotarCacheRend1("direccion/bloqueos", vaciarCacheBloqueos);

/**
 * `GET /api/direccion/bloqueos`: solo para una proyección en trabajo (en cerrada o archivada, `{ aplica: false }`). `404` si no existe;
 * `409 calculo_en_curso` mientras se calcula.
 */
export async function leerBloqueos(proyeccionId: string): Promise<Salida<BloqueosCierreApi>> {
  const d: Db = supabaseAdmin();
  const pR = await proyeccionOr404(d, proyeccionId);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  if (!p.activo) return fallaMensaje("Proyección no encontrada.", 404, "proyeccion_no_encontrada");
  if (p.estado !== "en_trabajo") return listo({ aplica: false });
  if (calculoEnCurso(p.calculando_desde, sello())) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");

  const huella = await leerHuella(d, p.id);
  if (huella.error) return fallaDb(huella.error, "dirección: leer la huella");
  // REND 1: la época de los maestros en la clave (los argumentos salen del contexto cacheado); un fallo llega igual a todos los que esperaban (R3).
  const epoca = epocaMaestros();
  const clave = `${p.id}|${huella.data ?? ""}|${p.calculado_at ?? ""}|e${epoca}`;
  const r = await cacheBloqueos.obtener<FalloSerializable>(
    clave,
    async () => {
      const a = await argumentosDeCierre(d, p);
      if (a.respuesta) return { data: null, error: await falloDe(a.respuesta) };
      const bloqueos = armarBloqueos(a.data.args, a.data.motivos);
      // 07k §3.6: en la viva, además, la salud (los cinco chips que reemplazan el modal de Cerrar).
      if (p.es_viva !== true || !bloqueos.aplica) return { data: bloqueos, error: null };
      const aviso = await avisoMesaDeProyeccion(d, p);
      return { data: { ...bloqueos, salud: saludDeCierre(p, a.data, aviso?.laminas_sin_escribir ?? null) }, error: null };
    },
    { vigente: () => epocaMaestros() === epoca }
  );
  if (r.error) return falla(respuestaDeFallo(r.error));
  if (r.data === null) return fallaMensaje("No se pudo comprobar qué bloquearía el cierre. Vuelve a intentarlo.", 500);
  return listo(r.data as BloqueosCierreApi);
}
