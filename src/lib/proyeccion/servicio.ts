import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { mesesFaltantes } from "@/lib/curvas/anios";
import { aniosAtipicidad } from "@/lib/curvas/atipicos";
import { calcularEfectoNino } from "@/lib/curvas/lectura";
import type { TemporadaAgrupacion } from "@/lib/curvas/tipos-api";
import { enTandas } from "@/lib/arbol/importar";
import { avisoMesaDeProyeccion } from "@/lib/mesa/servicio-pendientes";
import { leerVigentes } from "@/lib/crecimientos/consultas-vigentes";
import { esFkDeAprobaciones, MENSAJE_TIENE_APROBACIONES } from "@/lib/direccion/consultas";
import { faltantesDeCierre, gmExigidos, matrizDeVigentes, restoEfectivo, type GmConNino, type VigenteCrecimiento } from "@/lib/crecimientos/vigentes";
import type { Tables, TablesInsert } from "@/lib/supabase/database.types";
import { aPeriodo } from "@/lib/ventas/periodo";
import { hoyLima } from "@/lib/tiendas/estado";
import { anotarCacheRend1 } from "@/lib/api/epoca-maestros";
import { CacheDireccion } from "@/lib/direccion/cache";
import { bloquesDeAnio, clavesPertenencia, idsDe } from "./bloques";
import { indiceMes } from "./calendario";
import { calcularProyeccion, ninoPorGM } from "./calculo";
import {
  actualizarRampaTienda,
  cambiarEstadoProyeccion,
  contarTandasIn,
  contarTandasUpsert,
  desactivarAnios,
  desactivarFilas,
  desactivarTiendasProyeccion,
  eliminarProyeccionCondicional,
  eliminarProyeccionDb,
  escribirAvanceCalculo,
  guardarResultadoCalculo,
  insertarProyeccionDb,
  leerCalculosActivos,
  escribirFotoCrecimientos,
  leerProyeccionDb,
  leerCerradaDeAnio,
  leerCierreAnioDb,
  leerFactoresDb,
  leerFilasConAnios,
  leerColaLargaDeFilas,
  leerDecisionesCadenaDb,
  leerNivelesProyectados,
  leerNombresDeAnio,
  leerParticipacionesBase,
  leerTiendasProyeccion,
  leerVentaTanda,
  listarProyeccionesDb,
  marcarCalculoIncompleto,
  soltarCalculo,
  tomarCalculo,
  upsertAnios,
  upsertFactores,
  upsertFilas,
  upsertTiendasProyeccion,
  type ProyeccionDb,
} from "./consultas";
import { claveGM } from "./crecimientos";
import { huellaDeMatriz } from "./huellas-crecimientos";
import {
  cargarCatalogo,
  cargarContextoCalculo,
  comoContexto,
  contarCurvasObsoletas,
  estadoActualDe,
  estadosFactoresY,
  factoresPendientes,
  leerHuellasComposicion,
  leerVentaTiendaMeses,
  type ContextoCalculo,
} from "./contexto";
import {
  crecimientosCambiados,
  dudasDeRed,
  motivosDesactualizada,
  nivelesCambiados,
  mesesAtipicosDeAnio,
  prerrequisitos,
  temporadasConNinoEnAnio,
  type CrecimientosActuales,
  type DatosPrerrequisitos,
} from "./desactualizado";
import { armarFilasCerradas } from "./mensual";
import { leerParticipaciones } from "./participaciones";
import {
  aPrevias,
  esRegistroEscalado,
  payloadAnioCalculo,
  payloadAnioDecision,
  payloadAnioEscalada,
  payloadFila,
  payloadTiendaCalculo,
  payloadTiendaDecision,
  trazasIaDe,
  autoresDecisionDe,
  aFilaPlana,
  comoAvisos,
  type FilaConAnios,
} from "./persistencia";
import {
  MENSAJE_CALCULO_EN_CURSO_PROYECCION,
  MENSAJE_CALCULO_EN_CURSO_SISTEMA,
  bloqueosNinoDeCierre,
  calculoEnCurso,
  cargasIguales,
  contarMesesDescuadrados,
  factorDePeriodo,
  motivoRechazoArchivarCerrada,
  motivoRechazoCerrar,
  motivoParametrosDisponibilidad,
  motivoRechazoEdicion,
  motivoRechazoHasta,
  motivoRechazoTopeEnTrabajo,
  periodoADate,
  puedeEliminar,
  type BloqueosNino,
  type DescuadreMesesAnio,
  type SinAprobarCierre,
} from "./reglas";
import {
  aFactorApi,
  aProyeccionApi,
  falla,
  fallaDb,
  fallaMensaje,
  fallaRegla,
  limiteCalculoVivo,
  listo,
  nombreDeFilaPorClave,
  parametrosDe,
  proyeccionOr404,
  sello,
  kDe,
  type Actor,
  type Db,
  type Salida,
} from "./servicio-base";
import type { CrearProyeccionCuerpo, EditarProyeccionCuerpo } from "./esquemas";
import { tendenciaUltimoAnioPct } from "./tendencia";
import { contextoLectura } from "./cache-contexto";
import { ACTOR_SISTEMA, asegurarFotoReferencia, leerViva, proyeccionDeCompras, registrarEvento, rolDeEvento } from "./viva";
import { conSellosDeViva, MENSAJES_VIVA, rechazoAvanzarCorte, rechazoFoto, type FuenteCompras, type MotivoFoto } from "./viva-reglas";
import { filtrarUniverso } from "./universo";
import { leerPorTandas } from "./lectura-tandas";
import { crearEscritorAvance, ESCRITOR_AVANCE_NULO, type EscritorAvance } from "./avance-escritor";
import { fuentePlanAnterior, nombreEnPreparacion, parametrosDeHerencia, previasDeHerencia } from "./cambio-de-anio-reglas";
import {
  FORMULA_FACTOR_RELATIVO,
  PARALELO,
  TANDA_GML,
  TANDA_UPSERT,
  MAX_EDICIONES_PARAMETROS,
  VERSION_METODO,
  VERSION_METODO_MIN_NINO,
  DISPONIBILIDAD_MINIMA,
  claveFila,
  type AvisoFila,
  type BloquesApi,
  type CodigoCierreBloqueadoNino,
  type EdicionParametros,
  type FactorApi,
  type FilaCerradaApi,
  type CrecimientosSinAprobarApi,
  type Motivo,
  type ParametrosProyeccion,
  type PlanAnterior,
  type PreviasCalculo,
  type ProyeccionApi,
  type Participaciones,
  type RespuestaCerradaApi,
  type RespuestaProyeccionApi,
  type ResumenProyeccion,
  type VentaProyeccion,
} from "./tipos";

/**
 * Servicio de M7: ciclo de vida de la proyección (estado inicial, crear, leer, editar, eliminar, calcular, cerrar, archivar),
 * factores del Niño y contrato de M8. Cada operación abre su cliente con `supabaseAdmin()` (los handlers nunca tocan la base)
 * y devuelve `{ data, respuesta }`: los datos o la respuesta HTTP con la que cortar. Solo servidor.
 */

const db = (): Db => supabaseAdmin();

// ─── Estado inicial: GET /api/proyeccion ───

/**
 * `0.14.0` (06e R15, R16): los GM (clave `genero_id|mundo_id`) y el Resto (`resto`) con Niño material de una proyección, con su nombre y `Σ B' ÷ Σ B − 1` en %. Sale del `resumen`
 * del cálculo (`gm_con_nino` y `gm_correccion_nino_pct`) o, si quien llama ya leyó las filas (cerrar), de las filas de hoy (`ninoVivo`: las decisiones sobre `Y` mueven `B`).
 */
export function gmConNinoDe(
  resumen: Partial<ResumenProyeccion> | null,
  ctx: Pick<ContextoCalculo, "nodos">,
  ninoVivo?: Pick<ReturnType<typeof ninoPorGM>, "gm_con_nino" | "gm_correccion_nino_pct">
): GmConNino {
  const claves = ninoVivo?.gm_con_nino ?? resumen?.gm_con_nino ?? [];
  const pcts = ninoVivo?.gm_correccion_nino_pct ?? resumen?.gm_correccion_nino_pct ?? {};
  const nombres = new Map(ctx.nodos.map((n) => [claveGM(n.genero_id, n.mundo_id), `${n.genero} · ${n.mundo}`]));
  return new Map(claves.map((clave) => [clave, { nombre: clave === "resto" ? "Resto" : (nombres.get(clave) ?? clave), correccion_pct: pcts[clave] ?? 0 }]));
}

/**
 * `0.14.0`: lo que hay que decidir de las filas de hoy para saber qué GM tienen Niño material (`ninoPorGM`): `B` y `B'` de `Y+1` y lo vendido de `Y` de cada
 * fila base activa (columnas ligeras). `claveDe`: el GM de un nodo si su género es de la matriz y `resto` si no.
 */
export function ninoDeFilas(
  filas: readonly FilaConAnios[],
  anioEnCurso: number,
  ctx: { nodos: readonly { gml_id: string; genero_id: string; mundo_id: string }[]; generosMatriz: readonly string[] }
): ReturnType<typeof ninoPorGM> {
  const nodos = new Map(ctx.nodos.map((n) => [n.gml_id, n]));
  const detallados = new Set(ctx.generosMatriz);
  return ninoPorGM(
    filas
      .filter((f) => f.tienda_id === null && f.activo)
      .flatMap((f) => {
        const sig = f.proyeccion_fila_anios.find((a) => a.anio === anioEnCurso + 1 && a.activo);
        if (!sig) return [];
        const y = f.proyeccion_fila_anios.find((a) => a.anio === anioEnCurso && a.activo);
        return [
          {
            gml_id: f.gml_id,
            base_siguiente: sig.base_siguiente === null || sig.base_siguiente === undefined ? null : Number(sig.base_siguiente),
            base_normalizada: sig.base_normalizada === null || sig.base_normalizada === undefined ? null : Number(sig.base_normalizada),
            vendido: y?.vendido ?? 0,
          },
        ];
      }),
    (gml) => {
      const n = nodos.get(gml);
      return n ? (detallados.has(n.genero_id) ? claveGM(n.genero_id, n.mundo_id) : "resto") : null;
    }
  );
}

/**
 * Lo que hoy valen los crecimientos aprobados para una proyección en trabajo (06d §3.1): la huella de lo que se aplicaría ahora (matriz
 * de los GM vigentes del año siguiente y Resto efectivo, con sus ids), la matriz y el Resto, y lo que falta aprobar para cerrar (I4: los GM de
 * HOMBRE o MUJER con filas base —`resumen.gm_gml`— sin versión vigente, y el Resto si hay filas de otros géneros). `vigentes` puede traer
 * varios años: solo cuentan los de `Y+1`. Puro.
 *
 * `0.14.0` (06e R16): además, `reaprobar`: las vigentes `bruta` de GM (y del Resto) con Niño material (`resumen.gm_con_nino`, o `ninoVivo` si se pasa). Sus claves
 * van con punto (`genero_id.mundo_id`), como las de `faltan`.
 */
export function crecimientosDeHoy(
  p: Pick<ProyeccionDb, "anio_en_curso" | "parametros" | "resumen">,
  ctx: Pick<ContextoCalculo, "generosMatriz" | "nodos">,
  vigentes: readonly VigenteCrecimiento[],
  ninoVivo?: Pick<ReturnType<typeof ninoPorGM>, "gm_con_nino" | "gm_correccion_nino_pct">
): { actuales: CrecimientosActuales; sinAprobar: SinAprobarCierre | null } {
  const anio = p.anio_en_curso + 1;
  const parametros = parametrosDe(p.parametros);
  const resumen = p.resumen as unknown as Partial<ResumenProyeccion> | null;
  const matriz = matrizDeVigentes(vigentes, ctx.generosMatriz, anio);
  const resto = restoEfectivo(vigentes, parametros.crecimiento_pct_defecto, anio);
  const actuales: CrecimientosActuales = {
    huella: huellaDeMatriz(matriz, resto.pct),
    gm_por_nodo: new Map(ctx.nodos.map((n) => [n.gml_id, claveGM(n.genero_id, n.mundo_id)])),
  };
  const faltan = faltantesDeCierre(gmExigidos(resumen?.gm_gml ?? {}, ctx.generosMatriz), vigentes, anio, gmConNinoDe(resumen, ctx, ninoVivo));
  if (faltan.gm.length === 0 && !faltan.resto_provisional && faltan.reaprobar.length === 0) return { actuales, sinAprobar: null };
  const nombres = new Map(ctx.nodos.map((n) => [claveGM(n.genero_id, n.mundo_id), `${n.genero} · ${n.mundo}`]));
  return {
    actuales,
    sinAprobar: {
      anio,
      faltan: faltan.gm.map((clave) => ({ clave: clave.replace("|", "."), nombre: nombres.get(clave) ?? clave })),
      resto_provisional: faltan.resto_provisional,
      reaprobar: faltan.reaprobar.map((r) => ({ ...r, clave: r.clave.replace("|", ".") })),
    },
  };
}

/** `ProyeccionApi.crecimientos_sin_aprobar`: lo que falta aprobar, sin el año (que viaja en el mensaje); `null` si nada falta. */
const sinAprobarApi = (s: SinAprobarCierre | null): CrecimientosSinAprobarApi | null =>
  s ? { faltan: s.faltan, resto_provisional: s.resto_provisional, ...(s.reaprobar !== undefined ? { reaprobar: s.reaprobar } : {}) } : null;

/**
 * `0.14.0` (06e D5, D7, R16): lo que impide cerrar por el Niño, evaluado con lo que se sabe hoy (`ctx`) y los motivos de desactualización ya calculados. Ninguno se salta
 * con `forzar`. El ámbito de los factores de `Y` son las temporadas con meses atípicos en `Y` que entran en la composición de alguna fila base (`resumen.temporadas_filas`;
 * sin esa foto, todas las que tienen meses atípicos). Puro.
 */
export function bloqueosNinoDe(p: Pick<ProyeccionDb, "anio_en_curso" | "resumen">, ctx: ContextoCalculo, desactualizada: readonly Motivo[]): BloqueosNino {
  const Y = p.anio_en_curso;
  const resumen = p.resumen as unknown as Partial<ResumenProyeccion> | null;
  const activas = new Set(ctx.agrupaciones.map((a) => a.temporada as string));
  // D7: 2027 no es Niño. Los meses atípicos de `Y+1` de las temporadas con `φ` (con alguna agrupación activa).
  const siguiente = temporadasConNinoEnAnio(Y + 1, ctx.periodosClase, ctx.publicados).filter((t) => activas.has(t));
  const enFilas = resumen?.temporadas_filas ? new Set(resumen.temporadas_filas) : null;
  const estados = estadosFactoresY(ctx, Y).filter((e) => enFilas === null || enFilas.has(e.temporada));
  const factoresCambiados = desactualizada.find((m) => m.codigo === "factores_cambiados")?.detalle ?? [];
  return {
    anioSiguienteAtipico: siguiente.length > 0 ? { meses: mesesAtipicosDeAnio(Y + 1, siguiente, ctx.periodosClase) } : null,
    factorFaltante: estados.filter((e) => e.estado === "faltante").map((e) => ({ anio: e.anio, temporada: e.temporada })),
    factorDesfasado: estados.filter((e) => e.estado === "desfasado").map((e) => ({ anio: e.anio, temporada: e.temporada, motivos: e.motivos_desfase })),
    factorSinConfirmar: estados.filter((e) => e.estado === "sin_confirmar").map((e) => ({ anio: e.anio, temporada: e.temporada, efectivo: e.efectivo })),
    factoresCambiadosY: factoresCambiados.filter((d) => d.endsWith(` ${Y}`)),
    temporadaCambiada: desactualizada.some((m) => m.codigo === "temporada_cambiada"),
  };
}

/** `ProyeccionApi.cierre_bloqueado_por`: la lista de lo que impide cerrar por el Niño (vacía = `null`). */
export function cierreBloqueadoPorDe(b: BloqueosNino, anioEnCurso: number): { codigo: CodigoCierreBloqueadoNino; mensaje: string }[] | null {
  const lista = bloqueosNinoDeCierre(b, anioEnCurso).map((x) => ({ codigo: x.codigo as CodigoCierreBloqueadoNino, mensaje: x.mensaje }));
  return lista.length > 0 ? lista : null;
}

/** Los vigentes del global de los años que se pidan, o `respuesta` si la lectura falla. */
async function vigentesDe(d: Db, anios: readonly number[]): Promise<Salida<VigenteCrecimiento[]>> {
  const r = await leerVigentes(d, anios);
  if (r.error) return fallaDb(r.error, "proyección: leer los crecimientos aprobados");
  return listo(r.data);
}

/**
 * Motivos por los que una proyección en trabajo quedó desactualizada. Los niveles con que se calculó viajan en el `resumen`
 * (`niveles_gml`, una foto de unos cientos de nodos): así listar proyecciones no recorre las filas de ninguna. Solo una
 * proyección anterior a esa foto lee los niveles de la base, y únicamente si se pide (`leerNiveles`, en el detalle).
 *
 * `0.12.1` (06d §3.1): `o.vigentes` son los crecimientos aprobados vigentes (de uno o varios años: cuentan los de `Y+1`); quien lista varias
 * proyecciones los lee UNA vez por año. Sin ellos, se leen aquí.
 */
export async function desactualizadaDe(d: Db, p: ProyeccionDb, ctx: ContextoCalculo, o: { leerNiveles?: boolean; vigentes?: readonly VigenteCrecimiento[] } = {}): Promise<Salida<Motivo[]>> {
  if (p.estado !== "en_trabajo") return listo([]);
  const resumen = p.resumen as unknown as Partial<ResumenProyeccion> | null;
  let niveles: { gml_id: string; nivel_proyectado: string }[] = [];
  if (resumen?.niveles_gml) {
    niveles = Object.entries(resumen.niveles_gml).map(([gml_id, nivel_proyectado]) => ({ gml_id, nivel_proyectado }));
  } else if (o.leerNiveles) {
    const r = await leerNivelesProyectados(d, p.id);
    if (r.error) return fallaDb(r.error, "proyección: niveles");
    niveles = r.data;
  }
  const actuales = new Map(ctx.nodos.map((n) => [n.gml_id, n.nivel as string]));
  const parametros = parametrosDe(p.parametros);
  let vigentes = o.vigentes;
  if (vigentes === undefined) {
    const v = await vigentesDe(d, [p.anio_en_curso + 1]);
    if (v.respuesta) return falla(v.respuesta);
    vigentes = v.data;
  }
  return listo(
    motivosDesactualizada(
      {
        calculado_at: p.calculado_at,
        hasta_periodo: p.hasta_periodo,
        recalculo_pendiente: parametros.recalculo_pendiente,
        huella_flujo: p.huella_flujo,
        resumen: resumen
          ? {
              curvas_usadas: resumen.curvas_usadas ?? [],
              version_metodo: resumen.version_metodo,
              huella_crecimientos: resumen.huella_crecimientos,
              gm_gml: resumen.gm_gml,
              temporada_equivalencias: resumen.temporada_equivalencias,
            }
          : null,
        parametros: { factores_usados: parametros.factores_usados, bloques: parametros.bloques },
      },
      // 0.12.1: la huella de lo que aplicaría hoy el global (los GM aprobados vigentes y el Resto efectivo, con sus ids) y el GM vigente de cada nodo.
      estadoActualDe(ctx, nivelesCambiados(niveles, actuales), crecimientosDeHoy(p, ctx, vigentes).actuales, p.anio_en_curso)
    )
  );
}

/** Años que cubre un `hasta`: el año en curso y el siguiente. */
const anioDeHasta = (hasta: string | null, hoy: string) => Number((hasta ?? hoy).slice(0, 4));

export async function leerEstadoInicial(): Promise<Salida<RespuestaProyeccionApi>> {
  const d = db();
  // REND 1 (§3.2): el contexto de las lecturas (cacheado; M12: con la configuración de 02b, `huella_flujo`, para marcar `config_cambiada`) junto
  // con la lista; después la venta, las curvas obsoletas y los crecimientos aprobados a la vez. Los errores salen en el orden de la 0.35.2.
  const hoy = hoyLima();
  const [ctxR, lista] = await Promise.all([contextoLectura(d, hoy), listarProyeccionesDb(d)]);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = comoContexto(ctxR.data);
  if (lista.error) return fallaDb(lista.error, "proyección: listar");
  const hasta = ctx.hastaDefecto;
  const anio = anioDeHasta(hasta, ctx.hoy);
  // 0.12.1: los crecimientos aprobados, UNA lectura para todos los años que hacen falta (los de las proyecciones en trabajo y el del año en curso).
  const enTrabajo = lista.data.filter((p) => p.estado === "en_trabajo");
  const [ventaTienda, obsoletas, vigentesR] = await Promise.all([
    leerVentaTiendaMeses(d),
    contarCurvasObsoletas(d, ctx),
    vigentesDe(d, [anio + 1, ...enTrabajo.map((p) => p.anio_en_curso + 1)]),
  ]);
  if (ventaTienda.respuesta) return falla(ventaTienda.respuesta);
  if (obsoletas.respuesta) return falla(obsoletas.respuesta);

  const ultimoPublicado = ctx.publicados.length > 0 ? ctx.publicados[ctx.publicados.length - 1] : null;
  const sinCurva = ctx.agrupaciones.filter((a) => !ctx.vigentes.some((v) => v.agrupacion_id === a.id)).map((a) => ({ id: a.id, nombre: a.nombre }));
  const conVenta = new Set(ventaTienda.data.filter((v) => v.unidades > 0).map((v) => v.tienda_id));
  const pend = factoresPendientes(ctx, anio);
  const estadosY = estadosFactoresY(ctx, anio);
  const dudas = hasta ? dudasDeRed(ctx.tiendas, ventaTienda.data, anio, hasta, ctx.publicados) : [];
  if (vigentesR.respuesta) return falla(vigentesR.respuesta);
  const vigentesTodos = vigentesR.data;
  const delSiguiente = vigentesTodos.filter((v) => v.anio_aplicacion === anio + 1);
  const prereq = prerrequisitos({
    anio,
    hasta,
    mesesPublicados: ctx.publicados,
    tiendas: ctx.tiendas,
    tiendasConVenta: conVenta,
    dudasDeRed: dudas,
    agrupacionesSinCurva: sinCurva,
    curvasObsoletas: obsoletas.data,
    factoresFaltantes: pend.faltantes,
    factoresDesfasados: estadosY.filter((e) => e.estado === "desfasado").map((e) => ({ anio: e.anio, temporada: e.temporada })),
    factoresSinConfirmar: estadosY.filter((e) => e.estado === "sin_confirmar").map((e) => ({ anio: e.anio, temporada: e.temporada, efectivo: e.efectivo })),
    anioSiguienteAtipico: pend.siguienteAtipico,
    crecimientosAprobados: {
      anio: anio + 1,
      gm: delSiguiente.filter((v) => v.alcance === "gm" && v.genero_id !== null && ctx.generosMatriz.includes(v.genero_id)).length,
      resto: delSiguiente.some((v) => v.alcance === "resto"),
    },
  });

  const claves = clavesPertenencia(ctx.tiendas, anio);
  const bloques: BloquesApi = { [anio]: bloquesDeAnio(ctx.tiendas, anio, claves), [anio + 1]: bloquesDeAnio(ctx.tiendas, anio + 1, claves) };
  const ahora = sello();
  const proyecciones: ProyeccionApi[] = [];
  for (const p of lista.data) {
    const des = await desactualizadaDe(d, p, ctx, { vigentes: vigentesTodos });
    if (des.respuesta) return falla(des.respuesta);
    const enTrabajoP = p.estado === "en_trabajo";
    proyecciones.push(
      aProyeccionApi(
        p,
        des.data,
        ahora,
        enTrabajoP ? sinAprobarApi(crecimientosDeHoy(p, ctx, vigentesTodos).sinAprobar) : undefined,
        enTrabajoP ? cierreBloqueadoPorDe(bloqueosNinoDe(p, ctx, des.data), p.anio_en_curso) : undefined
      )
    );
  }
  const factores = await factoresConPendientes(d, ctx, anio);
  if (factores.respuesta) return falla(factores.respuesta);

  return listo({
    datos: {
      desde: ctx.publicados[0] ?? null,
      hasta: ultimoPublicado,
      meses_publicados: ctx.publicados,
      meses_faltantes: ultimoPublicado ? mesesFaltantes(ctx.publicados, ultimoPublicado) : [],
      ultimo_mes_cerrado: ctx.ultimoCerrado,
      curvas_vigentes: ctx.vigentes.length,
      agrupaciones_sin_curva: sinCurva,
      curvas_obsoletas: obsoletas.data,
      tendencia_ultimo_anio_pct: tendenciaUltimoAnioPct({
        anioEnCurso: anio,
        tiendas: ctx.tiendas,
        venta: ventaTienda.data,
        publicados: ctx.publicados,
        periodos: ctx.periodosClase,
        factores: ctx.factores,
      }),
    },
    prerrequisitos: prereq,
    bloques_hoy: bloques,
    proyecciones,
    factores: factores.data,
  });
}

// ─── Una proyección ───

export async function leerProyeccion(id: string): Promise<Salida<ProyeccionApi>> {
  const d = db();
  // REND 1 (§3.2): la proyección y el contexto de las lecturas (cacheado) a la vez; si la proyección no existe, su 404 sale primero.
  const [p, ctxR] = await Promise.all([proyeccionOr404(d, id), contextoLectura(d, hoyLima())]);
  if (p.respuesta) return falla(p.respuesta);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = comoContexto(ctxR.data);
  const v = p.data.estado === "en_trabajo" ? await vigentesDe(d, [p.data.anio_en_curso + 1]) : listo<VigenteCrecimiento[]>([]);
  if (v.respuesta) return falla(v.respuesta);
  const des = await desactualizadaDe(d, p.data, ctx, { leerNiveles: true, vigentes: v.data });
  if (des.respuesta) return falla(des.respuesta);
  const enTrabajo = p.data.estado === "en_trabajo";
  return listo(
    aProyeccionApi(
      p.data,
      des.data,
      sello(),
      enTrabajo ? sinAprobarApi(crecimientosDeHoy(p.data, ctx, v.data).sinAprobar) : undefined,
      enTrabajo ? cierreBloqueadoPorDe(bloqueosNinoDe(p.data, ctx, des.data), p.data.anio_en_curso) : undefined
    )
  );
}

/** Prerrequisitos que bloquean el cálculo (lo que `crear` y `calcular` comprueban antes de leer venta; el cambio de año, también al reutilizar la en preparación). */
export async function bloqueos(d: Db, ctx: ContextoCalculo, anio: number, hasta: string): Promise<Salida<null>> {
  const venta = await leerVentaTiendaMeses(d);
  if (venta.respuesta) return falla(venta.respuesta);
  const conVenta: DatosPrerrequisitos["tiendasConVenta"] = new Set(venta.data.filter((v) => v.unidades > 0).map((v) => v.tienda_id));
  const p = prerrequisitos({ anio, hasta, mesesPublicados: ctx.publicados, tiendas: ctx.tiendas, tiendasConVenta: conVenta });
  if (p.bloquea.length > 0) {
    const faltantes = p.bloquea.find((m) => m.codigo === "meses_faltantes")?.detalle;
    return falla(
      errorConCodigoExtra(p.bloquea.map((m) => m.mensaje).join(" "), 409, "prerrequisitos", { bloquea: p.bloquea, ...(faltantes ? { meses_faltantes: faltantes } : {}) })
    );
  }
  return listo(null);
}

function errorConCodigoExtra(mensaje: string, status: number, codigo: string, extra: Record<string, unknown>): NextResponse {
  return NextResponse.json({ error: mensaje, codigo, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

// ─── Crear ───

export async function crearProyeccion(cuerpo: CrearProyeccionCuerpo, actor: Actor): Promise<Salida<ProyeccionApi>> {
  const d = db();
  // 07k (§3.2): con una proyección viva no se crea otra (la viva es la única que se trabaja; un momento se conserva con una foto).
  const viva = await leerViva(d);
  if (viva.respuesta) return falla(viva.respuesta);
  if (viva.data) return fallaMensaje(MENSAJES_VIVA.una_sola_viva, 409, "una_sola_viva");
  // Sin viva (modo de transición, antes del paso) se crea como siempre, SIN marcarla viva: la viva solo nace del paso (`pasar_a_proyeccion_viva`),
  // que es una acción del dueño y nunca un efecto lateral de crear.
  // Antes de leer nada pesado: si ya hay un cálculo en el sistema, no se empieza otro.
  const libre = await rechazoCalculoSimultaneo(d, null);
  if (libre.respuesta) return falla(libre.respuesta);
  // El contexto completo (con el EAT de M6 y las marcas): el cálculo corre en esta misma petición.
  const ctxR = await cargarContextoCalculo(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  if (ctx.publicados.length === 0 || ctx.hastaDefecto === null) {
    return fallaMensaje("No hay meses publicados y cerrados: carga la venta en Venta y stock.", 409, "sin_datos");
  }
  const hasta = cuerpo.hasta_periodo ?? ctx.hastaDefecto;
  // El año en curso es el del último mes cerrado; «datos hasta» solo puede retroceder dentro de ese año.
  const anio = Number(ctx.hastaDefecto.slice(0, 4));
  const rechazoHasta = motivoRechazoHasta(hasta, anio, ctx.hastaDefecto);
  if (rechazoHasta) return fallaMensaje(rechazoHasta, 400);
  if (!(hasta in ctx.cargas)) return fallaMensaje(`El mes ${hasta} no está publicado en Venta y stock.`, 409, "hasta_periodo_sin_cargar");

  const nombres = await leerNombresDeAnio(d, anio);
  if (nombres.error) return fallaDb(nombres.error, "proyección: nombres");
  if (nombres.data.some((n) => n.nombre.trim().toUpperCase() === cuerpo.nombre.trim().toUpperCase())) {
    return fallaMensaje("Ya existe una proyección con ese nombre para ese año.", 409, "nombre_repetido");
  }
  const tope = motivoRechazoTopeEnTrabajo(nombres.data.filter((n) => n.estado === "en_trabajo").length, anio);
  if (tope) return fallaRegla(tope);

  const bloqueo = await bloqueos(d, ctx, anio, hasta);
  if (bloqueo.respuesta) return falla(bloqueo.respuesta);

  let origen: ProyeccionDb | null = null;
  if (cuerpo.copiar_de) {
    const o = await proyeccionOr404(d, cuerpo.copiar_de);
    if (o.respuesta) return falla(o.respuesta);
    if (o.data.anio_en_curso !== anio) return fallaMensaje("Solo se pueden copiar decisiones de otra proyección del mismo año.", 409, "copia_otro_anio");
    origen = o.data;
  }

  const base = parametrosDe({});
  const parametros: ParametrosProyeccion = { ...base, ...(cuerpo.parametros ?? {}) };
  const rangoDisponibilidad = motivoParametrosDisponibilidad(parametros);
  if (rangoDisponibilidad) return fallaMensaje(rangoDisponibilidad, 400, "disponibilidad_minima_fuera_de_rango");
  // 0.12.1 (06d): con `copiar_de` manda el cuerpo para el Resto provisional (`crecimiento_pct_defecto`, como todo `parametros`) y la copia trae del
  // origen el objetivo global; ya no copia celdas (el primer cálculo escribe la foto desde el global).
  if (origen) {
    const objetivoOrigen = parametrosDe(origen.parametros).crecimiento_objetivo_pct;
    if (objetivoOrigen !== undefined) parametros.crecimiento_objetivo_pct = objetivoOrigen;
  }
  const nueva: TablesInsert<"proyecciones"> = {
    anio_en_curso: anio,
    nombre: cuerpo.nombre,
    estado: "en_trabajo",
    hasta_periodo: periodoADate(hasta),
    parametros: parametros as unknown as TablesInsert<"proyecciones">["parametros"],
    perfil_id: actor.id,
    usuario_nombre: actor.nombre,
    // 07j E2 (I9): de qué proyección se copiaron las decisiones; la mesa reconoce lo que escribió en el origen solo en una copia (`mesa_copiada`).
    ...(origen ? { copiada_de_id: origen.id } : {}),
  };
  const ins = await insertarProyeccionDb(d, nueva);
  if (ins.error) return fallaDb(ins.error, "proyección: crear");

  const calculada = await ejecutarCalculo(d, ins.data, ctx, { previasDe: origen });
  if (calculada.respuesta) {
    // Una proyección que nunca llegó a calcularse no sirve para nada: se retira.
    await eliminarProyeccionDb(d, ins.data.id);
    return falla(calculada.respuesta);
  }
  return calculada;
}

/**
 * 07k E3 (§5.6.2, D1): crea la proyección del año nuevo (`anio_en_curso` = el de la viva + 1, en trabajo, SIN `es_viva`) con `copiada_de_id` = la
 * viva y `hasta_periodo` = `k'`, y la calcula heredando las decisiones del año siguiente de la viva (`herencia`). Es el ÚNICO camino que copia de
 * otro año: `crearProyeccion` (la ruta pública) sigue rechazando `copia_otro_anio`. Si el cálculo falla, la retira: nada cambia para Compras.
 * `ctx` es el contexto completo del cálculo y `ctx.hastaDefecto` (`k'`) debe ser del año nuevo (lo comprueba quien llama).
 * `23505` al insertar (otra persona la creó a la vez: `proyecciones_en_trabajo_anio_uniq` o el nombre) → `409 en_preparacion`.
 */
export async function crearEnPreparacion(d: Db, viva: ProyeccionDb, ctx: ContextoCalculo, actor: Actor, mensajeEnPreparacion: string): Promise<Salida<ProyeccionDb>> {
  const anio = viva.anio_en_curso + 1;
  const hasta = ctx.hastaDefecto;
  if (hasta === null || Number(hasta.slice(0, 4)) !== anio) return fallaMensaje(`El último mes publicado no es de ${anio}.`, 409, "anio_no_disponible");
  const nueva: TablesInsert<"proyecciones"> = {
    anio_en_curso: anio,
    nombre: nombreEnPreparacion(anio),
    estado: "en_trabajo",
    hasta_periodo: periodoADate(hasta),
    parametros: parametrosDeHerencia(parametrosDe(viva.parametros)) as unknown as TablesInsert<"proyecciones">["parametros"],
    perfil_id: actor.id,
    usuario_nombre: actor.nombre,
    copiada_de_id: viva.id,
  };
  const ins = await insertarProyeccionDb(d, nueva);
  if (ins.error?.code === "23505") return fallaMensaje(mensajeEnPreparacion, 409, "en_preparacion");
  if (ins.error) return fallaDb(ins.error, "proyección: crear la del año nuevo");
  // Una excepción del motor también la retira (y sigue su camino): una en preparación sin calcular no debe quedar.
  const calculada = await ejecutarCalculo(d, ins.data, ctx, { previasDe: viva, herencia: true }).catch(async (e: unknown) => {
    await eliminarProyeccionDb(d, ins.data.id);
    throw e;
  });
  if (calculada.respuesta) {
    await eliminarProyeccionDb(d, ins.data.id);
    return falla(calculada.respuesta);
  }
  const leida = await leerProyeccionDb(d, ins.data.id);
  if (leida.error) return fallaDb(leida.error, "proyección: leer la del año nuevo");
  if (!leida.data) return fallaMensaje("La proyección del año nuevo desapareció mientras se calculaba. Vuelve a intentarlo.", 409, "datos_cambiaron");
  return listo(leida.data);
}

/**
 * 07k E3: recalcula la proyección en preparación heredando otra vez de la viva (la viva cambió, se publicó otro mes o el cálculo anterior no
 * terminó). Con `k'` distinto de su corte, lo mueve en el mismo guardado final (todo o nada, como «Avanzar el corte»). Si falla, la retira
 * (salvo que otro cálculo la tenga tomada: `409 calculo_en_curso` sin tocarla).
 */
export async function recalcularEnPreparacion(d: Db, nueva: ProyeccionDb, viva: ProyeccionDb, ctx: ContextoCalculo): Promise<Salida<ProyeccionDb>> {
  const hasta = ctx.hastaDefecto;
  if (hasta === null || Number(hasta.slice(0, 4)) !== nueva.anio_en_curso) return fallaMensaje(`El último mes publicado no es de ${nueva.anio_en_curso}.`, 409, "anio_no_disponible");
  if (calculoEnCurso(nueva.calculando_desde, sello())) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
  const corte = hasta !== nueva.hasta_periodo.slice(0, 7) ? { hasta: periodoADate(hasta), updatedAtLeido: nueva.updated_at } : undefined;
  const r = await ejecutarCalculo(d, nueva, ctx, { previasDe: viva, herencia: true, ...(corte ? { corte } : {}) }).catch(async (e: unknown) => {
    await eliminarProyeccionDb(d, nueva.id);
    throw e;
  });
  if (r.respuesta) {
    if (r.respuesta.status !== 409 || !(await esCalculoAjeno(r.respuesta))) await eliminarProyeccionDb(d, nueva.id);
    return falla(r.respuesta);
  }
  const leida = await leerProyeccionDb(d, nueva.id);
  if (leida.error) return fallaDb(leida.error, "proyección: leer la del año nuevo");
  if (!leida.data) return fallaMensaje("La proyección del año nuevo desapareció mientras se calculaba. Vuelve a intentarlo.", 409, "datos_cambiaron");
  return listo(leida.data);
}

/** `true` si el `409` es de un cálculo que no es este (`calculo_en_curso`): la proyección no se tocó y no hay que retirarla. */
async function esCalculoAjeno(r: NextResponse): Promise<boolean> {
  try {
    const cuerpo = (await r.clone().json()) as { codigo?: string };
    return cuerpo.codigo === "calculo_en_curso";
  } catch {
    return false;
  }
}

// ─── Editar / eliminar ───

/** Parámetros editables por `PATCH` (los demás los fija el cálculo). */
const CAMPOS_EDITABLES = ["crecimiento_pct_defecto", "umbral_avance", "umbral_cobertura", "umbral_cola_larga", "umbral_disponibilidad", "disponibilidad_minima", "rampa_maduracion"] as const;

export async function editarProyeccion(id: string, cuerpo: EditarProyeccionCuerpo, actor: Actor): Promise<Salida<ProyeccionApi>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  const foto = rechazoFoto(p);
  if (foto) return fallaRegla(foto);
  const rechazo = motivoRechazoEdicion({ estado: p.estado === "cerrada" ? "cerrada" : p.estado === "archivada" ? "archivada" : "en_trabajo", calculandoDesde: p.calculando_desde, ahora: sello() });
  if (rechazo) return fallaRegla(rechazo);

  // 0.12.1 (06d §3.2): el Resto provisional (`crecimiento_pct_defecto`) solo se fija al crear; el aprobado se aprueba en Curvas de estacionalidad.
  if (cuerpo.parametros?.crecimiento_pct_defecto !== undefined && cuerpo.parametros.crecimiento_pct_defecto !== parametrosDe(p.parametros).crecimiento_pct_defecto) {
    return fallaMensaje(
      "El Resto provisional solo se fija al crear la proyección; el Resto aprobado se aprueba en Curvas de estacionalidad → Crecimiento por género × mundo.",
      400,
      "usar_crecimientos"
    );
  }

  const cambio: Parameters<typeof cambiarEstadoProyeccion>[3] = {};
  if (cuerpo.nombre !== undefined) {
    const nombres = await leerNombresDeAnio(d, p.anio_en_curso);
    if (nombres.error) return fallaDb(nombres.error, "proyección: nombres");
    if (nombres.data.some((n) => n.id !== id && n.nombre.trim().toUpperCase() === cuerpo.nombre?.trim().toUpperCase())) {
      return fallaMensaje("Ya existe una proyección con ese nombre para ese año.", 409, "nombre_repetido");
    }
    cambio.nombre = cuerpo.nombre;
  }
  if (cuerpo.nota !== undefined) cambio.nota = cuerpo.nota;

  const parametros = parametrosDe(p.parametros);
  let recalcular = false;
  if (cuerpo.hasta_periodo !== undefined) {
    const ctxR = await cargarContextoCalculo(d, { conEat: false, conFlujo: false });
    if (ctxR.respuesta) return falla(ctxR.respuesta);
    const rechazoHasta = motivoRechazoHasta(cuerpo.hasta_periodo, p.anio_en_curso, ctxR.data.ultimoCerrado);
    if (rechazoHasta) return fallaMensaje(rechazoHasta, 400);
    if (!(cuerpo.hasta_periodo in ctxR.data.cargas)) return fallaMensaje(`El mes ${cuerpo.hasta_periodo} no está publicado en Venta y stock.`, 409, "hasta_periodo_sin_cargar");
    cambio.hasta_periodo = periodoADate(cuerpo.hasta_periodo);
    recalcular = cuerpo.hasta_periodo !== p.hasta_periodo.slice(0, 7);
  }
  if (cuerpo.parametros) {
    const nuevos = { ...parametros, ...cuerpo.parametros };
    const rangoDisponibilidad = motivoParametrosDisponibilidad(nuevos);
    if (rangoDisponibilidad) return fallaMensaje(rangoDisponibilidad, 400, "disponibilidad_minima_fuera_de_rango");
    // M2 (06d): el objetivo global es solo una meta informativa: moverlo no pide recalcular (como `bloques` y `factores_usados`).
    // Se comparan con las claves ordenadas: añadir `crecimiento_objetivo_pct` (que `parametros` puede no traer) no debe cambiar el texto por el orden.
    const sinObjetivo = { bloques: null, factores_usados: null, recalculo_pendiente: null, crecimiento_objetivo_pct: null };
    const texto = (o: ParametrosProyeccion) => JSON.stringify(Object.entries({ ...o, ...sinObjetivo }).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    recalcular = recalcular || texto(nuevos) !== texto(parametros);
    // Las tiendas con la rampa del defecto anterior siguen al defecto nuevo; las que se editaron a mano, no.
    if (cuerpo.parametros.rampa_maduracion && JSON.stringify(cuerpo.parametros.rampa_maduracion) !== JSON.stringify(parametros.rampa_maduracion)) {
      const filas = await leerTiendasProyeccion(d, id);
      if (filas.error) return fallaDb(filas.error, "proyección: tiendas");
      for (const t of filas.data) {
        if (JSON.stringify(t.rampa) === JSON.stringify(parametros.rampa_maduracion)) {
          const r = await actualizarRampaTienda(d, t.id, cuerpo.parametros.rampa_maduracion);
          if (r.error) return fallaDb(r.error, "proyección: rampa de las tiendas");
        }
      }
    }
    // Auditoría: quién cambió qué (los valores de antes y de después de cada parámetro que se movió).
    const cambios: EdicionParametros["cambios"] = [];
    for (const campo of CAMPOS_EDITABLES) {
      // `disponibilidad_minima` es opcional en el tipo, pero `parametrosDe` siempre la rellena: el respaldo solo satisface al compilador.
      const de = parametros[campo] ?? DISPONIBILIDAD_MINIMA;
      const a = nuevos[campo] ?? DISPONIBILIDAD_MINIMA;
      if (JSON.stringify(de) !== JSON.stringify(a)) cambios.push({ campo, de, a });
    }
    if (cambios.length > 0) {
      parametros.ediciones = [...(parametros.ediciones ?? []), { por: actor.nombre, por_id: actor.id, en: sello(), cambios }].slice(-MAX_EDICIONES_PARAMETROS);
    }
    parametros.crecimiento_pct_defecto = nuevos.crecimiento_pct_defecto;
    parametros.umbral_avance = nuevos.umbral_avance;
    parametros.umbral_cobertura = nuevos.umbral_cobertura;
    parametros.umbral_cola_larga = nuevos.umbral_cola_larga;
    parametros.umbral_disponibilidad = nuevos.umbral_disponibilidad;
    parametros.disponibilidad_minima = nuevos.disponibilidad_minima;
    parametros.rampa_maduracion = nuevos.rampa_maduracion;
    if (cuerpo.parametros.crecimiento_objetivo_pct !== undefined) parametros.crecimiento_objetivo_pct = cuerpo.parametros.crecimiento_objetivo_pct;
  }
  if (recalcular) parametros.recalculo_pendiente = true;
  if (cuerpo.parametros || recalcular) cambio.parametros = parametros as unknown as TablesInsert<"proyecciones">["parametros"];

  // Condicional: solo si sigue en trabajo, sin cálculo vivo y con el mismo `updated_at` que se leyó (otra persona pudo cerrarla, calcularla o
  // recalcular mientras tanto: el `jsonb` `parametros` se escribe completo y una escritura no debe borrar la de la otra).
  const r = await cambiarEstadoProyeccion(d, id, "en_trabajo", cambio, { sinCalculoDesde: limiteCalculoVivo(sello()), updatedAt: p.updated_at });
  if (r.error) return fallaDb(r.error, "proyección: editar");
  if (!r.data) return fallaMensaje("La proyección cambió mientras se editaba (se cerró o empezó a calcularse). Vuelve a cargar.", 409, "estado_cambiado");
  // 07k (§3.2): el evento `parametros` (nombre, nota, «datos hasta» o parámetros), después de escribir: no lleva `evento_id` en ningún registro.
  const ev = await registrarEvento(
    d,
    {
      proyeccionId: id,
      tipo: "parametros",
      actor: { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) },
      resumen: { campos: Object.keys(cambio), hasta_antes: p.hasta_periodo.slice(0, 7), hasta_despues: cuerpo.hasta_periodo ?? p.hasta_periodo.slice(0, 7), recalcular },
    },
    r.data
  );
  if (ev.respuesta) return falla(ev.respuesta);
  return leerProyeccion(id);
}

export async function eliminarProyeccion(id: string): Promise<Salida<{ id: string }>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  // 07k (R7): ni la viva ni las fotos se eliminan.
  if (p.es_viva || p.foto_motivo) return fallaMensaje(MENSAJES_VIVA.no_se_elimina, 409, "no_se_elimina");
  const estado = p.estado === "cerrada" ? "cerrada" : p.estado === "archivada" ? "archivada" : "en_trabajo";
  if (estado === "en_trabajo" && calculoEnCurso(p.calculando_desde, sello())) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
  // ¿Alguna decisión? (registros decididos o total decidido de una tienda).
  const filas = await leerFilasConAnios(d, id, { columnas: "previas" });
  if (filas.error) return fallaDb(filas.error, "proyección: decisiones");
  const tiendas = await leerTiendasProyeccion(d, id);
  if (tiendas.error) return fallaDb(tiendas.error, "proyección: tiendas");
  const hayDecisiones = filas.data.some((f) => f.proyeccion_fila_anios.some((a) => a.decidido !== null)) || tiendas.data.some((t) => t.decidido !== null);
  const rechazo = puedeEliminar({ estado, hayDecisiones });
  if (rechazo) return fallaRegla(rechazo);
  // Condicional: solo si sigue en trabajo y sin cálculo vivo.
  const r = await eliminarProyeccionCondicional(d, id, limiteCalculoVivo(sello()));
  // M14 (R20): una proyección con aprobaciones de dirección no se elimina (FK `restrict`): se archiva.
  if (r.error && esFkDeAprobaciones(r.error)) return fallaMensaje(MENSAJE_TIENE_APROBACIONES, 409, "tiene_aprobaciones");
  if (r.error) return fallaDb(r.error, "proyección: eliminar");
  if (!r.data) return fallaMensaje("La proyección cambió mientras se eliminaba (se cerró o empezó a calcularse). Vuelve a cargar.", 409, "estado_cambiado");
  return listo({ id });
}

// ─── Calcular ───

export async function calcularServicio(id: string, actor?: Actor): Promise<Salida<ProyeccionApi>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  const foto = rechazoFoto(p);
  if (foto) return fallaRegla(foto);
  if (p.estado === "cerrada") return fallaMensaje("La proyección está cerrada: es solo lectura. Cópiala para seguir trabajando.", 409, "cerrada");
  if (p.estado === "archivada") return fallaMensaje("La proyección está archivada: es solo lectura.", 409, "archivada");
  if (calculoEnCurso(p.calculando_desde, sello())) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
  const libre = await rechazoCalculoSimultaneo(d, p.id);
  if (libre.respuesta) return falla(libre.respuesta);
  const previa = await fotoAntesDeCalcular(d, p, actor);
  if (previa.respuesta) return falla(previa.respuesta);
  const ctxR = await cargarContextoCalculo(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const r = await ejecutarCalculo(d, p, ctxR.data, { previasDe: null });
  if (r.respuesta || !p.es_viva) return r;
  return conEventoDeCalculo(d, p, r.data, "recalcular", actor);
}

/**
 * 07k (R11): en la viva, la foto de referencia de `k'` ANTES de tomar el candado (la guardia no la toma mientras se calcula). Si no se puede porque
 * el cálculo anterior quedó incompleto (`409 calculo_en_curso`), se sigue sin ella: el cálculo es justamente lo que lo repara.
 */
async function fotoAntesDeCalcular(d: Db, p: ProyeccionDb, actor: Actor | undefined): Promise<Salida<null>> {
  if (!p.es_viva) return listo(null);
  const f = await asegurarFotoReferencia(d, actor ? { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) } : null);
  if (f.respuesta && f.respuesta.status !== 409) return falla(f.respuesta);
  return listo(null);
}

/** Δ u por año y bloque entre dos `resumen.totales` (para el evento de un recálculo o de un avance del corte). */
function deltaDeTotales(antes: unknown, despues: unknown): Record<string, Record<string, number>> {
  const t = (r: unknown): Record<string, Record<string, number>> => {
    const x = r !== null && typeof r === "object" ? (r as { totales?: unknown }).totales : null;
    return x !== null && typeof x === "object" ? (x as Record<string, Record<string, number>>) : {};
  };
  const a = t(antes);
  const b = t(despues);
  const salida: Record<string, Record<string, number>> = {};
  for (const anio of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const fila: Record<string, number> = {};
    for (const bloque of new Set([...Object.keys(a[anio] ?? {}), ...Object.keys(b[anio] ?? {})])) {
      fila[bloque] = Math.round(Number(b[anio]?.[bloque] ?? 0) - Number(a[anio]?.[bloque] ?? 0));
    }
    salida[anio] = fila;
  }
  return salida;
}

/** El evento de un cálculo de la viva (`recalcular` o `avanzar_corte`), con el corte antes y después y el Δ por año y bloque. */
async function conEventoDeCalculo(d: Db, antes: ProyeccionDb, despues: ProyeccionApi, tipo: "recalcular" | "avanzar_corte", actor: Actor | undefined): Promise<Salida<ProyeccionApi>> {
  const ev = await registrarEvento(d, {
    proyeccionId: antes.id,
    tipo,
    actor: actor ? { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) } : ACTOR_SISTEMA,
    resumen: { hasta_antes: antes.hasta_periodo.slice(0, 7), hasta_despues: despues.hasta_periodo, delta_por_anio_y_bloque: deltaDeTotales(antes.resumen, despues.resumen) },
  });
  if (ev.respuesta) return falla(ev.respuesta);
  return listo(despues);
}

// ─── Avanzar el corte (07k §5.3, decisión 342) ───

/**
 * `POST …/[id]/avanzar-corte`: «Actualizar con la venta hasta *m*». Solo la viva. Pide antes la foto de referencia (R11) y recalcula con el corte
 * nuevo (por defecto `k'`): los meses pasan a reales, lo no decidido recalcula su propuesta y lo decidido no cambia (R9). Evento `avanzar_corte`.
 * `409 no_es_viva`, `409 ya_al_dia`, `409 calculo_en_curso`, `409 hasta_periodo_sin_cargar`, `409 prerrequisitos`, `409 datos_cambiaron`.
 *
 * El corte se mueve TODO O NADA: `hasta_periodo` NO se escribe antes del cálculo (como hacía el `PATCH` previo) sino en el MISMO `update` final que
 * guarda el resumen y apaga `calculo_incompleto` (`guardarResultadoCalculo`). Así:
 *   - si el cálculo se retira antes de escribir (prerrequisitos, otro cálculo, la proyección cambió), la viva queda exactamente como estaba: corte,
 *     parámetros y bandera (no hay `recalculo_pendiente` ni corte movido con los números del corte anterior);
 *   - si falla después de empezar a escribir, `calculo_incompleto` queda encendida (Compras lee la foto de referencia) y el corte sigue en el
 *     anterior: «Recalcular» la repara con ese corte y «Avanzar el corte» se puede reintentar.
 * El bloqueo optimista que antes daba el `update` condicional del `PATCH` lo da ahora el candado: se toma solo si `updated_at` sigue siendo el leído
 * (`tomarCalculo` con `updatedAtLeido`); si no, `409 datos_cambiaron`. La foto previa se copia a otra fila y no mueve el `updated_at` de la viva.
 */
export async function avanzarCorte(id: string, cuerpo: { hasta_periodo?: string }, actor: Actor): Promise<Salida<ProyeccionApi>> {
  const d = db();
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  const foto = rechazoFoto(p);
  if (foto) return fallaRegla(foto);
  if (calculoEnCurso(p.calculando_desde, sello())) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
  const ctxR = await cargarContextoCalculo(d);
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  const rechazo = rechazoAvanzarCorte({ esViva: p.es_viva === true && p.estado === "en_trabajo", hastaActual: p.hasta_periodo, hastaPedido: cuerpo.hasta_periodo ?? null, kPrima: ctx.hastaDefecto, anioEnCurso: p.anio_en_curso });
  if (rechazo) return fallaRegla(rechazo);
  const hasta = cuerpo.hasta_periodo ?? (ctx.hastaDefecto as string);
  if (!(hasta in ctx.cargas)) return fallaMensaje(`El mes ${hasta} no está publicado en Venta y stock.`, 409, "hasta_periodo_sin_cargar");
  const libre = await rechazoCalculoSimultaneo(d, p.id);
  if (libre.respuesta) return falla(libre.respuesta);
  const previa = await fotoAntesDeCalcular(d, p, actor);
  if (previa.respuesta) return falla(previa.respuesta);
  const r = await ejecutarCalculo(d, p, ctx, { previasDe: null, corte: { hasta: periodoADate(hasta), updatedAtLeido: p.updated_at } });
  if (r.respuesta) return r;
  return conEventoDeCalculo(d, p, r.data, "avanzar_corte", actor);
}

/** Quién entra al detalle de `por_tienda`: nuevas y cierres, referentes, las que salen de `M(Y+1)` y, sin referente, las de las mismas. */
export function tiendasDeDetalle(
  tiendas: readonly { id: string; tipo: string; activo: boolean; fecha_apertura: string | null; referente_id: string | null }[],
  bloques: BloquesApi,
  anio: number
): Set<string> {
  const ids = new Set<string>();
  for (const z of [anio, anio + 1]) {
    for (const t of [...bloques[z].nuevas, ...bloques[z].cierres]) ids.add(t.tienda_id);
  }
  const nuevas = [...bloques[anio].nuevas, ...bloques[anio + 1].nuevas];
  let sinReferente = false;
  for (const t of nuevas) {
    const ref = t.referente_id ? tiendas.find((x) => x.id === t.referente_id) : undefined;
    if (ref && ref.tipo === "Tienda" && ref.activo) ids.add(ref.id);
    else sinReferente = true;
  }
  const siguientes = idsDe(bloques[anio + 1].mismas);
  for (const t of bloques[anio].mismas) if (!siguientes.has(t.tienda_id)) ids.add(t.tienda_id);
  if (sinReferente) {
    for (const t of [...bloques[anio].mismas, ...bloques[anio + 1].mismas]) ids.add(t.tienda_id);
  }
  return ids;
}

/**
 * I4: el «plan anterior» de un cálculo del año `anio` (lo que la proyección de `anio − 1` planeaba para `anio`). 07k E3 (§5.6.2): la viva de `anio − 1`
 * mientras se prepara el año nuevo y, después del pase, su foto `cierre_anio`; sin ninguna (antes del paso a la viva o en años viejos), la cerrada de
 * `anio − 1`, como siempre (`fuentePlanAnterior`).
 */
async function leerPlanAnterior(d: Db, anio: number): Promise<Salida<PlanAnterior | null>> {
  const [viva, cierre] = await Promise.all([leerViva(d), leerCierreAnioDb(d, anio - 1)]);
  if (viva.respuesta) return falla(viva.respuesta);
  if (cierre.error) return fallaDb(cierre.error, "proyección: plan anterior");
  let cerradaAnterior: ProyeccionDb | null = null;
  if (!(viva.data && viva.data.anio_en_curso === anio - 1) && !cierre.data) {
    const cerrada = await leerCerradaDeAnio(d, anio - 1);
    if (cerrada.error) return fallaDb(cerrada.error, "proyección: plan anterior");
    cerradaAnterior = cerrada.data ?? null;
  }
  const fuente = fuentePlanAnterior(anio, { viva: viva.data, cierreAnio: cierre.data, cerrada: cerradaAnterior });
  if (!fuente) return listo(null);
  const filas = await leerFilasConAnios(d, fuente.id, { columnas: "ligeras", tiendaId: null, soloActivas: true });
  if (filas.error) return fallaDb(filas.error, "proyección: plan anterior");
  const totales = new Map<string, number>();
  for (const f of filas.data) {
    const a = f.proyeccion_fila_anios.find((x) => x.anio === anio && x.activo);
    const vigente = a ? (a.decidido ?? a.propuesto) : null;
    if (vigente !== null && vigente !== undefined) totales.set(claveFila(null, f.gml_id, f.equivalencia_id, f.agrupacion_marca_id), vigente);
  }
  return listo({ nombre: fuente.nombre, totales });
}

/**
 * `previasDe`: proyección de la que se copian las decisiones (al crear con `copiar_de`). `corte` (solo «Avanzar el corte»): el `hasta_periodo` con
 * que se calcula, que se escribe recién en el guardado final (todo o nada), y el `updated_at` leído, que el candado exige. `herencia` (07k E3, D1):
 * `previasDe` es la viva del año ANTERIOR y solo pasan sus decisiones del año en curso de la proyección que se calcula (`previasDeHerencia`).
 */
type OpcionesCalculo = { previasDe: ProyeccionDb | null; corte?: { hasta: string; updatedAtLeido: string }; herencia?: boolean };
type Autores = ReturnType<typeof autoresDecisionDe>;

/**
 * Solo un cálculo pesado a la vez en todo el sistema. Dos barreras: un semáforo de proceso (`calculoLocal`, la barrera exacta
 * dentro de una instancia) y la base (`calculando_desde` vivo de CUALQUIER otra proyección, que cubre varias instancias).
 */
let calculoLocal = false;

export async function rechazoCalculoSimultaneo(d: Db, exceptoId: string | null): Promise<Salida<null>> {
  if (calculoLocal) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_SISTEMA, 409, "calculo_en_curso");
  const otros = await leerCalculosActivos(d, exceptoId, limiteCalculoVivo(sello()));
  if (otros.error) return fallaDb(otros.error, "proyección: cálculos en curso");
  if (otros.data.length > 0) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_SISTEMA, 409, "calculo_en_curso");
  return listo(null);
}

/**
 * Pone `calculando_desde`, comprueba que nadie más calcula, lee la venta por tandas, calcula, guarda (sin tocar las decisiones)
 * y libera. Si algo falla libera el candado y responde con el motivo; nada de lo escrito se deshace (sin transacción: repetir
 * el cálculo lo repara). Si dos instancias toman el candado a la vez, sigue la más antigua y la otra se retira (409).
 *
 * 07k (R11): `calculo_incompleto` se enciende recién antes de la primera escritura (`marcarCalculoIncompleto`, en `calcularYGuardar`) y solo la
 * apaga el guardado final. Toda salida anterior (candado tomado por otro, otro cálculo que pasa antes, mes sin cargar, prerrequisitos, lectura de
 * venta fallida) no escribe nada y deja la bandera como estaba: no bloquea las fotos, la aprobación de M14 ni las revisiones de 07i.
 *
 * 0058: mientras tiene el candado escribe su avance en `calculo_avance` (`preparando` → `venta` por tanda → `calculo` → `guardado` por tanda; ver
 * `avance-escritor.ts`), siempre condicional a `id` y al candado tomado, y lo borra al soltarlo. Un fallo al escribir el avance nunca falla el cálculo.
 */
export async function ejecutarCalculo(d: Db, proy: ProyeccionDb, ctx: ContextoCalculo, o: OpcionesCalculo): Promise<Salida<ProyeccionApi>> {
  const ahora = sello();
  if (calculoEnCurso(proy.calculando_desde, ahora)) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
  if (calculoLocal) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_SISTEMA, 409, "calculo_en_curso");
  calculoLocal = true;
  let valorTomado: string | null = null;
  // 0058: el avance (la barra de «Recalcular») cuelga del candado: se escribe solo mientras se tiene y nunca hace fallar el cálculo.
  let avance: EscritorAvance = ESCRITOR_AVANCE_NULO;
  try {
    const t = await tomarCalculo(d, proy.id, proy.calculando_desde, ahora, o.corte?.updatedAtLeido);
    if (t.error) return fallaDb(t.error, "proyección: iniciar cálculo");
    if (!t.data && o.corte) return fallaMensaje("La proyección cambió mientras se preparaba el avance (otra persona la editó o empezó a calcularla). Vuelve a cargar.", 409, "datos_cambiaron");
    if (!t.data) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
    // «Avanzar el corte»: se calcula con el corte nuevo, que la base recibe recién en el guardado final (todo o nada).
    const tomado = { data: o.corte ? { ...t.data, hasta_periodo: o.corte.hasta } : t.data };
    valorTomado = t.data.calculando_desde ?? ahora;
    const candado = valorTomado;
    avance = crearEscritorAvance((a) => escribirAvanceCalculo(d, proy.id, candado, a), candado);
    await avance.etapa("preparando", 0, 1);

    const otros = await leerCalculosActivos(d, proy.id, limiteCalculoVivo(ahora));
    if (otros.error) return fallaDb(otros.error, "proyección: cálculos en curso");
    const miInicio = Date.parse(valorTomado ?? ahora);
    const pasanAntes = otros.data.some((x) => Date.parse(x.calculando_desde) < miInicio || (Date.parse(x.calculando_desde) === miInicio && x.id < proy.id));
    if (pasanAntes) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_SISTEMA, 409, "calculo_en_curso");

    return await calcularYGuardar(d, tomado.data, ctx, o, ahora, valorTomado ?? ahora, avance);
  } finally {
    // Ningún avance en vuelo pisa el `null` con que se suelta. Suelta el candado (y borra el avance) solo si sigue siendo el que se tomó.
    await avance.cerrar();
    if (valorTomado !== null) await soltarCalculo(d, proy.id, valorTomado);
    calculoLocal = false;
  }
}

async function calcularYGuardar(
  d: Db,
  proy: ProyeccionDb,
  ctx: ContextoCalculo,
  o: OpcionesCalculo,
  ahora: string,
  valorTomado: string,
  avance: EscritorAvance = ESCRITOR_AVANCE_NULO
): Promise<Salida<ProyeccionApi>> {
  const inicio = Date.now();
  const Y = proy.anio_en_curso;
  const k = kDe(proy);
  const hasta = proy.hasta_periodo.slice(0, 7);
  const parametros = parametrosDe(proy.parametros);
  if (!(hasta in ctx.cargas)) return fallaMensaje(`El mes ${hasta} no está publicado en Venta y stock.`, 409, "hasta_periodo_sin_cargar");
  const bloqueo = await bloqueos(d, ctx, Y, hasta);
  if (bloqueo.respuesta) return falla(bloqueo.respuesta);

  // Bloques y claves de pertenencia (M(Y−3) … M(Y+1)).
  const claves = clavesPertenencia(ctx.tiendas, Y);
  const bloques: BloquesApi = { [Y]: bloquesDeAnio(ctx.tiendas, Y, claves), [Y + 1]: bloquesDeAnio(ctx.tiendas, Y + 1, claves) };
  if (bloques[Y].mismas.length === 0) return fallaMensaje(`Ninguna tienda estuvo abierta los doce meses de ${Y - 1}.`, 409, "prerrequisitos");

  // Tiendas con detalle y desde cuándo (W12; más atrás si hay una apertura histórica para el perfil de rampa).
  const detalle = tiendasDeDetalle(ctx.tiendas, bloques, Y);
  const inicioW12 = indiceMes(Y, k) - 11;
  let desdeIdx = inicioW12;
  const primerPublicado = ctx.publicados[0];
  const primerIdx = primerPublicado ? indiceMes(Number(primerPublicado.slice(0, 4)), Number(primerPublicado.slice(5, 7))) : inicioW12;
  for (const t of ctx.tiendas) {
    if (t.tipo !== "Tienda" || !t.activo || !t.fecha_apertura) continue;
    const idx = indiceMes(Number(t.fecha_apertura.slice(0, 4)), Number(t.fecha_apertura.slice(5, 7)));
    if (idx >= primerIdx && idx + 12 <= indiceMes(Y, k) + 1 && idx < inicioW12) {
      detalle.add(t.id);
      desdeIdx = Math.min(desdeIdx, idx);
    }
  }
  const desdeW12 = aPeriodo(Math.floor(desdeIdx / 12), (desdeIdx % 12) + 1);
  const desde = aPeriodo(Y - 3, 1);

  // Venta: tandas de nodos, a lo sumo PARALELO a la vez, cada una reintentada UNA vez si se corta por tiempo (lectura pura); todas, reintentadas
  // incluidas, deben leer el mismo estado de los datos (I7).
  const tandas = enTandas(ctx.nodos.map((n) => n.gml_id), TANDA_GML);
  await avance.etapa("venta", 0, tandas.length);
  const lectura = await leerPorTandas(tandas, PARALELO, (gmlIds) => leerVentaTanda(d, { gmlIds, grupos: claves, tiendasDetalle: [...detalle], desde, desdeW12 }), {
    alAvanzar: (hechas, total) => avance.avanzar(hechas, total),
  });
  if (lectura.fallo?.tipo === "db") return fallaDb(lectura.fallo.error, "proyección: leer venta");
  if (lectura.fallo) return fallaMensaje("La lectura de venta no devolvió datos válidos.", 500);
  const ventas = lectura.data;
  if (!cargasIguales(ventas.map((v) => v.cargas))) {
    return fallaMensaje("Se publicó o cambió una carga mientras se calculaba. Vuelve a calcular.", 409, "datos_cambiaron");
  }
  const venta: VentaProyeccion = {
    filas: ventas.flatMap((v) => v.filas),
    por_tienda: ventas.flatMap((v) => v.por_tienda),
    equivalencias: ventas.flatMap((v) => v.equivalencias),
    detalle_w12: ventas.flatMap((v) => v.detalle_w12),
    disponibilidad: ventas.flatMap((v) => v.disponibilidad),
    cargas: ventas[0]?.cargas ?? {},
  };
  // 0058: desde aquí hasta escribir, «Calculando» (las lecturas de decisiones previas, plan anterior y crecimientos, y el método en memoria).
  await avance.etapa("calculo", 0, 1);

  // Decisiones previas (de esta proyección o de la que se copia) y plan anterior.
  const propias = await leerFilasConAnios(d, proy.id, { columnas: "previas" });
  if (propias.error) return fallaDb(propias.error, "proyección: leer filas");
  const tiendasPropias = await leerTiendasProyeccion(d, proy.id);
  if (tiendasPropias.error) return fallaDb(tiendasPropias.error, "proyección: leer tiendas");
  let previas: PreviasCalculo = aPrevias(propias.data, tiendasPropias.data);
  // 07e: al copiar las decisiones, las trazas de «Aceptar IA» (`decision_ia_fila_id`) viajan con ellas; `calcular` a secas no las toca.
  let trazasIa: ReadonlyMap<string, string> = new Map();
  // 07j E2 (H1): y la firma de cada decisión (`decidido_por_id`), para que lo escrito por la mesa en el origen se reconozca en la copia.
  let autores: Autores | null = null;
  if (o.previasDe) {
    const f = await leerFilasConAnios(d, o.previasDe.id, { columnas: "previas" });
    const t = await leerTiendasProyeccion(d, o.previasDe.id);
    if (f.error ?? t.error) return fallaDb((f.error ?? t.error) as NonNullable<typeof f.error>, "proyección: leer la proyección de origen");
    // 07k E3 (D1): en el cambio de año las claves `clave#anio` del año siguiente de la saliente son las del año en curso de la nueva.
    previas = o.herencia ? previasDeHerencia(aPrevias(f.data, t.data), Y) : aPrevias(f.data, t.data);
    trazasIa = trazasIaDe(f.data);
    autores = autoresDecisionDe(f.data, t.data);
  }
  const plan = await leerPlanAnterior(d, Y);
  if (plan.respuesta) return falla(plan.respuesta);
  // 0.12.1 (06d §3.1): el cálculo es el ÚNICO que lee el global. Los GM aprobados vigentes de `Y+1` arman la matriz y el Resto efectivo (el aprobado
  // o, sin él, el provisional = `crecimiento_pct_defecto`); `calcularProyeccion` recibe ese Resto como su `crecimiento_pct_defecto`.
  const vigentesR = await vigentesDe(d, [Y + 1]);
  if (vigentesR.respuesta) return falla(vigentesR.respuesta);
  const vigentesGlobal = vigentesR.data;
  const matriz = matrizDeVigentes(vigentesGlobal, ctx.generosMatriz, Y + 1);
  const resto = restoEfectivo(vigentesGlobal, parametros.crecimiento_pct_defecto, Y + 1);

  const salida = calcularProyeccion({
    anio: Y,
    k,
    hoy: ctx.hoy,
    parametros: {
      crecimiento_pct_defecto: resto.pct,
      umbral_avance: parametros.umbral_avance,
      umbral_cobertura: parametros.umbral_cobertura,
      umbral_cola_larga: parametros.umbral_cola_larga,
      umbral_disponibilidad: parametros.umbral_disponibilidad,
      disponibilidad_minima: parametros.disponibilidad_minima,
      rampa_maduracion: parametros.rampa_maduracion,
    },
    tiendas: ctx.tiendas,
    nodos: ctx.nodos,
    agrupaciones: ctx.agrupaciones,
    vigentes: ctx.vigentes,
    periodos: ctx.periodosClase,
    factores: ctx.factores,
    venta: filtrarUniverso(venta, Y, k),
    planAnterior: plan.data,
    configFlujo: ctx.configFlujo,
    previas,
    crecimientos: matriz,
  });

  // ── Guardar: filas, registros por año y tiendas; nunca las decisiones ──
  // Antes de escribir: la proyección debe seguir en trabajo y con el candado que se tomó (si se cerró, archivó o eliminó, se aborta). La misma
  // escritura condicional enciende `calculo_incompleto` (07k, R11): desde aquí lo guardado puede quedar a medias y el Flujo lee la foto de referencia.
  // 0.12.1: la foto de lo aplicado (`proyeccion_crecimientos`) se reescribe con los GM vigentes que usó este cálculo. Dentro del mismo candado; si falla, el
  // cálculo responde con error y el candado se libera como en cualquier otro fallo (sin transacción: recalcular lo repara). Se arma antes de escribir
  // para que sus tandas cuenten en el total de «Guardando» (0058).
  const porId = new Map(vigentesGlobal.map((v) => [v.id, v]));
  const foto: TablesInsert<"proyeccion_crecimientos">[] = [];
  for (const [clave, pct] of matriz.celdas) {
    const [genero_id = "", mundo_id = ""] = clave.split("|");
    const id = matriz.ids.get(clave) ?? null;
    // 06e (R27): `sobre_base` va SIEMPRE explícito: la foto dice cómo se aplicó cada GM (`bruta` = versión de antes de 0.14.0).
    foto.push({
      proyeccion_id: proy.id,
      genero_id,
      mundo_id,
      pct,
      sobre_base: matriz.sobre?.get(clave) ?? "bruta",
      crecimiento_id: id,
      version: matriz.versiones.get(clave) ?? null,
      nota: null,
      perfil_id: null,
      usuario_nombre: id ? (porId.get(id)?.usuario_nombre ?? null) : null,
    });
  }

  const marcada = await marcarCalculoIncompleto(d, proy.id, valorTomado);
  if (marcada.error) return fallaDb(marcada.error, "proyección: comprobar estado");
  if (!marcada.data) return cambioDuranteCalculo();
  // 0058: «Guardando: hecho de total» sobre las tandas de escritura de filas, registros, tiendas y foto de crecimientos.
  let tandasHechas = 0;
  let tandasTotal = 0;
  const avanceGuardado: AvanceGuardado = {
    tandasExtra: contarTandasUpsert(foto, TANDA_UPSERT),
    empezar: (total) => {
      tandasTotal = total;
      return avance.etapa("guardado", 0, total);
    },
    tanda: () => {
      tandasHechas += 1;
      avance.avanzar(Math.min(tandasHechas, tandasTotal), tandasTotal);
    },
  };
  const guardado = await guardarCalculo(d, proy.id, salida, propias.data, tiendasPropias.data, !!o.previasDe, trazasIa, autores, avanceGuardado);
  if (guardado.respuesta) return falla(guardado.respuesta);
  const escrita = await escribirFotoCrecimientos(d, proy.id, foto, avanceGuardado.tanda);
  if (escrita.error) return fallaDb(escrita.error, "proyección: guardar la foto de los crecimientos");

  const factoresUsados: ParametrosProyeccion["factores_usados"] = ctx.factoresDb
    .map((f) => aFactorApi(f, Y + 1))
    .map((f, i) => ({ anio: f.anio, temporada: f.temporada, ratio: f.ratio_efectivo, origen: f.origen, formula: f.formula ?? null, huella_cargas: ctx.factoresDb[i].huella_cargas ?? null }));
  // `crecimiento_pct_defecto` queda tal cual (el Resto provisional nunca se sobrescribe con el aprobado); el Resto que se aplicó va en `crecimiento_resto_usado`.
  const nuevosParametros: ParametrosProyeccion = { ...parametros, factores_usados: factoresUsados, bloques: salida.bloques, crecimiento_resto_usado: resto };
  delete nuevosParametros.recalculo_pendiente;
  const niveles_gml: Record<string, string> = {};
  for (const f of salida.filas) niveles_gml[f.gml_id] = f.nivel;
  const resumen: ResumenProyeccion = { ...salida.resumen, duracion_ms: Date.now() - inicio, niveles_gml };
  // 0058: el guardado final suelta el candado y borra el avance en el mismo `update`; antes, ningún avance más.
  await avance.cerrar();
  const upd = await guardarResultadoCalculo(d, proy.id, valorTomado, {
    parametros: nuevosParametros as unknown as TablesInsert<"proyecciones">["parametros"],
    resumen: resumen as unknown as TablesInsert<"proyecciones">["resumen"],
    calculado_at: ahora,
    calculando_desde: null,
    calculo_avance: null,
    // 07k (R11): solo un cálculo que termina bien apaga `calculo_incompleto`.
    calculo_incompleto: false,
    // «Avanzar el corte»: el corte nuevo se escribe aquí, con el resultado que se calculó con él (todo o nada).
    ...(o.corte ? { hasta_periodo: o.corte.hasta } : {}),
    // M12: con qué configuración de 02b se calculó (`config_cambiada` si cambia después).
    huella_flujo: ctx.huellaFlujo,
  });
  if (upd.error) return fallaDb(upd.error, "proyección: guardar resumen");
  if (!upd.data) return cambioDuranteCalculo();
  const des = await desactualizadaDe(d, upd.data, ctx, { vigentes: vigentesGlobal });
  if (des.respuesta) return falla(des.respuesta);
  return listo(
    aProyeccionApi(upd.data, des.data, sello(), sinAprobarApi(crecimientosDeHoy(upd.data, ctx, vigentesGlobal).sinAprobar), cierreBloqueadoPorDe(bloqueosNinoDe(upd.data, ctx, des.data), upd.data.anio_en_curso))
  );
}

function cambioDuranteCalculo(): Salida<never> {
  return fallaMensaje("La proyección cambió mientras se calculaba (se cerró, se archivó o se eliminó). El cálculo se descartó; vuelve a cargar.", 409, "estado_cambiado");
}

/** Tamaño de tanda del `upsert` de filas (el defecto de `upsertFilas`). */
const TANDA_FILAS = 250;

/**
 * 0058: el avance de «Guardando». `tandasExtra`: las tandas que se escriben DESPUÉS de `guardarCalculo` con el mismo contador (la foto de crecimientos);
 * `empezar(total)` escribe la etapa con su total (todas las tandas, contadas antes de la primera escritura); `tanda()` tras cada tanda escrita.
 */
type AvanceGuardado = { tandasExtra: number; empezar: (total: number) => Promise<void>; tanda: () => void };

/**
 * Los registros por año que escribe el cálculo y los que quedan huérfanos (activos que el cálculo ya no produce). `idDe` da el id de cada fila por
 * su clave: el que devolvió el `upsert` de filas o, para contar las tandas ANTES de escribir (0058), el que ya tiene (las nuevas, uno provisional:
 * ni su valor ni la forma del registro cambian el número de tandas, y una fila nueva no tiene registros que puedan quedar huérfanos).
 */
function registrosDelCalculo(
  salida: ReturnType<typeof calcularProyeccion>,
  idDe: (clave: string) => string | undefined,
  existentes: readonly FilaConAnios[],
  copiando: boolean,
  trazasCopiadas: ReadonlyMap<string, string>,
  autoresCopiados: Autores | null
): { registros: TablesInsert<"proyeccion_fila_anios">[]; huerfanos: string[] } {
  const previas = new Map(existentes.map((e) => [e.clave, e]));
  const registros: TablesInsert<"proyeccion_fila_anios">[] = [];
  const vivos = new Set<string>();
  for (const f of salida.filas) {
    const filaId = idDe(f.clave);
    if (!filaId) continue;
    const previa = previas.get(f.clave);
    for (const r of f.registros) {
      vivos.add(`${filaId}#${r.anio}`);
      const antes = previa?.proyeccion_fila_anios.find((a) => a.anio === r.anio);
      const extra: AvisoFila[] = [];
      if (!copiando && antes && antes.decidido !== null && (antes.bloque !== r.bloque || (antes.subbloque ?? null) !== (r.subbloque ?? null))) extra.push("bloque_cambiado");
      // Al copiar las decisiones de otra proyección, las decisiones se escriben (la proyección nueva no tiene ninguna); al recalcular, nunca.
      // La traza solo se copia con la cifra manual que la sostiene (la base lo exige); sin traza, la columna ni se escribe (queda `null`).
      const traza = copiando && r.decidido !== null && r.origen === "manual" ? trazasCopiadas.get(`${f.clave}#${r.anio}`) : undefined;
      // Las filas de tienda `escalada`: el cálculo rehace su cifra con las propuestas nuevas (regla 23) y su reparto sale de esa cifra; se escriben
      // las dos juntas o `Σ meses` deja de ser el total (el fallo de la cerrada de 2026: `meses` nuevos con el `decidido` viejo).
      // La copia conserva la firma completa de la decisión (07j E2, H1): `decidido_por_id` con `decidido_por_nombre` y `decidido_at`.
      const autor = r.decidido === null ? null : (autoresCopiados?.filas.get(`${f.clave}#${r.anio}`) ?? null);
      if (copiando) registros.push({ ...payloadAnioDecision(filaId, r, autor, traza), avisos: payloadAnioCalculo(filaId, r, extra).avisos });
      else if (esRegistroEscalado(f.tienda_id, r, antes)) registros.push(payloadAnioEscalada(filaId, r, extra, antes !== undefined && antes.decidido !== null));
      else registros.push(payloadAnioCalculo(filaId, r, extra));
    }
  }
  const huerfanos: string[] = [];
  for (const e of existentes) for (const a of e.proyeccion_fila_anios) if (a.activo && !vivos.has(`${e.id}#${a.anio}`)) huerfanos.push(a.id);
  return { registros, huerfanos };
}

/**
 * `upsert` de filas, registros y tiendas por tandas. Lo que ya no aparece se marca `activo = false` (conserva sus decisiones y
 * no cuenta). Nunca escribe `decidido`, `origen`, `nota`, `propuesta_al_decidir` ni `decidido_*` de una decisión del planner (lo prueba la forma de
 * `payloadAnioCalculo`). Si un registro decidido cambió de bloque (una fecha de M4 corregida), queda `bloque_cambiado`.
 *
 * Excepción: las filas de tienda `escalada` no son decisiones del planner sino el reparto del total de la tienda, que el cálculo rehace;
 * se escriben con su cifra nueva (`payloadAnioEscalada`) para que `Σ meses = decidido`.
 *
 * 07e: tampoco escribe `decision_ia_fila_id` al recalcular (sobrevive con la decisión que la sostiene); solo `copiar_de` la copia, junto con la decisión.
 * Ni el cálculo ni el cierre leen las tablas `ia_*`.
 *
 * 0058: antes de la primera escritura cuenta todas sus tandas (más `avance.tandasExtra`) y avisa `avance.empezar(total)`; después, `avance.tanda()`
 * tras cada una.
 */
async function guardarCalculo(
  d: Db,
  proyeccionId: string,
  salida: ReturnType<typeof calcularProyeccion>,
  existentes: readonly FilaConAnios[],
  tiendasExistentes: readonly Tables<"proyeccion_tiendas">[],
  copiando: boolean,
  /** Solo al copiar: `${clave}#${anio}` → `decision_ia_fila_id` de la proyección de origen. */
  trazasCopiadas: ReadonlyMap<string, string> = new Map(),
  /** Solo al copiar: quién firmó cada decisión en el origen (`autoresDecisionDe`). */
  autoresCopiados: Autores | null = null,
  avance: AvanceGuardado = { tandasExtra: 0, empezar: async () => {}, tanda: () => {} }
): Promise<Salida<null>> {
  const filas = salida.filas.map((f) => payloadFila(proyeccionId, f));
  const nuevasClaves = new Set(salida.filas.map((f) => f.clave));
  const sobran = existentes.filter((e) => e.activo && !nuevasClaves.has(e.clave)).map((e) => e.id);
  const existentesT = new Map(tiendasExistentes.map((t) => [`${t.tienda_id}#${t.anio}`, t]));
  const tiendas = salida.tiendas.map((t) =>
    copiando
      ? payloadTiendaDecision(proyeccionId, t, autoresCopiados?.tiendas.get(`${t.tienda_id}#${t.anio}`) ?? null)
      : payloadTiendaCalculo(proyeccionId, t, existentesT.has(`${t.tienda_id}#${t.anio}`))
  );
  const vivasT = new Set(salida.tiendas.map((t) => `${t.tienda_id}#${t.anio}`));
  const sobranT = tiendasExistentes.filter((t) => t.activo && !vivasT.has(`${t.tienda_id}#${t.anio}`)).map((t) => t.id);

  // 0058: el total de tandas, antes de escribir (los registros, con los ids que ya tienen las filas; ver `registrosDelCalculo`).
  const idsPrevios = new Map(existentes.map((e) => [e.clave, e.id]));
  const previstos = registrosDelCalculo(salida, (clave) => idsPrevios.get(clave) ?? `nueva#${clave}`, existentes, copiando, trazasCopiadas, autoresCopiados);
  await avance.empezar(
    contarTandasUpsert(filas, TANDA_FILAS) +
      contarTandasIn(sobran.length) +
      contarTandasUpsert(previstos.registros, TANDA_UPSERT) +
      contarTandasIn(previstos.huerfanos.length) +
      contarTandasUpsert(tiendas, TANDA_UPSERT) +
      contarTandasIn(sobranT.length) +
      avance.tandasExtra
  );

  const idsFilas = await upsertFilas(d, filas, TANDA_FILAS, avance.tanda);
  if (idsFilas.error) return fallaDb(idsFilas.error, "proyección: guardar filas");
  const desact = await desactivarFilas(d, sobran, avance.tanda);
  if (desact.error) return fallaDb(desact.error, "proyección: desactivar filas");

  const { registros, huerfanos } = registrosDelCalculo(salida, (clave) => idsFilas.data.get(clave), existentes, copiando, trazasCopiadas, autoresCopiados);
  const up = await upsertAnios(d, registros, avance.tanda);
  if (up.error) return fallaDb(up.error, "proyección: guardar registros");
  const dA = await desactivarAnios(d, huerfanos, avance.tanda);
  if (dA.error) return fallaDb(dA.error, "proyección: desactivar registros");

  const upT = await upsertTiendasProyeccion(d, tiendas, avance.tanda);
  if (upT.error) return fallaDb(upT.error, "proyección: guardar tiendas");
  const dT = await desactivarTiendasProyeccion(d, sobranT, avance.tanda);
  if (dT.error) return fallaDb(dT.error, "proyección: desactivar tiendas");
  return listo(null);
}

// ─── Cerrar y archivar ───

/** 07j E2 (§5.7 «Efectos en M7»): aviso de Cerrar y Archivar «N láminas aprobadas no están escritas en esta proyección». Aviso, nunca bloqueo. */
export type AvisoMesaProyeccion = { laminas_sin_escribir: number; mensaje: string } | null;

/**
 * 07k §3.2 (R7) · decisión de construcción: 410 solo con viva. Cerrar y archivar responden `410 retirada` SOLO cuando existe la proyección viva
 * (la ficha lo justifica con «Compras se quedaría sin proyección», que solo vale con viva). Antes del paso a la viva (que espera el «sí» de
 * Javier) funcionan como siempre: E1 tiene que dejar todo igual hasta el paso. `null` = no hay viva y se sigue con la regla de siempre.
 */
async function retiradaSiHayViva(d: Db): Promise<Salida<never> | null> {
  const viva = await leerViva(d);
  if (viva.respuesta) return falla(viva.respuesta);
  return viva.data ? fallaMensaje(MENSAJES_VIVA.retirada, 410, "retirada") : null;
}

export async function cerrarProyeccion(
  id: string,
  nota: string | null | undefined,
  forzar: boolean,
  actor: Actor
): Promise<Salida<ProyeccionApi & { archivada_id: string | null; aviso_mesa: AvisoMesaProyeccion }>> {
  const d = db();
  // Decisión de construcción: 410 solo con viva (antes del paso, se cierra como siempre).
  const retirada = await retiradaSiHayViva(d);
  if (retirada) return retirada;
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  const p = pR.data;
  const ctxR = await cargarContextoCalculo(d, { conEat: false, conFlujo: true });
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const ctx = ctxR.data;
  // 0.12.1: los crecimientos aprobados de hoy (una sola lectura) para la desactualización y para `crecimientos_sin_aprobar`.
  const vigentesR = p.estado === "en_trabajo" ? await vigentesDe(d, [p.anio_en_curso + 1]) : listo<VigenteCrecimiento[]>([]);
  if (vigentesR.respuesta) return falla(vigentesR.respuesta);
  const des = await desactualizadaDe(d, p, ctx, { vigentes: vigentesR.data });
  if (des.respuesta) return falla(des.respuesta);

  const filas = await leerFilasConAnios(d, id, { columnas: "ligeras", tiendaId: null, soloActivas: true });
  if (filas.error) return fallaDb(filas.error, "proyección: leer filas");
  const tiendas = await leerTiendasProyeccion(d, id);
  if (tiendas.error) return fallaDb(tiendas.error, "proyección: leer tiendas");
  const parametros = parametrosDe(p.parametros);
  const descuadres = await descuadresDeMeses(d, id, filas.data, p.anio_en_curso);
  if (descuadres.respuesta) return falla(descuadres.respuesta);
  // 06e (R15, R16): qué GM tienen Niño material HOY (las decisiones sobre `Y` mueven `B`): con las filas que se acaban de leer, no con la foto del cálculo.
  const crecimientosHoy = crecimientosDeHoy(p, ctx, vigentesR.data, p.estado === "en_trabajo" ? ninoDeFilas(filas.data, p.anio_en_curso, ctx) : undefined);

  const resultado = motivoRechazoCerrar({
    estado: p.estado === "cerrada" ? "cerrada" : p.estado === "archivada" ? "archivada" : "en_trabajo",
    calculandoDesde: p.calculando_desde,
    ahora: sello(),
    anioEnCurso: p.anio_en_curso,
    filasBase: filas.data.map((f) => ({
      clave: f.clave,
      anios: Object.fromEntries(
        f.proyeccion_fila_anios.filter((a) => a.activo).map((a) => [a.anio, { clave: f.clave, propuesto: a.propuesto, decidido: a.decidido, avisos: comoAvisos(a.avisos) }])
      ),
    })),
    tiendas: tiendas.data.filter((t) => t.activo && t.bloque === "nuevas").map((t) => ({ tienda_id: t.tienda_id, anio: t.anio, venta_esperada: t.venta_esperada_usada === null ? null : Number(t.venta_esperada_usada), decidido: t.decidido })),
    desactualizada: des.data.length > 0,
    forzar,
    umbralColaLarga: parametros.umbral_cola_larga,
    metodoViejo: !esMetodoVigente(p.resumen),
    // 0.10.8 (07c): como `metodoViejo`, no se puede saltar con `forzar`.
    crecimientosCambiados: des.data.some((m) => m.codigo === "crecimientos_cambiados"),
    // 0.12.1 (decisión de Javier): GM de HOMBRE o MUJER sin aprobar, o el Resto provisional: bloquea SIN excepción, tampoco con `forzar`. 0.14.0: también las `bruta` con Niño (`reaprobar`).
    crecimientosSinAprobar: crecimientosHoy.sinAprobar,
    // 0.14.0 (06e D5, D7, R16): 2027 marcado como Niño, factor de `Y` faltante, desfasado o sin confirmar, factor de `Y` o temporada cambiados: tampoco con `forzar`.
    bloqueosNino: bloqueosNinoDe(p, ctx, des.data),
    // Ninguna fila (base o de tienda) puede cerrarse con meses que no suman su total: Flujo y Compras leen esos meses.
    mesesDescuadrados: descuadres.data,
  });
  if (!resultado.ok) {
    let filasLegibles: Record<string, unknown>[] | undefined;
    if (resultado.filas_sin_decidir) {
      // Nombre del GML (género · mundo · línea · equivalencia · marca) para que la lista se lea sin traducir claves.
      const catalogo = await cargarContextoCatalogo(d);
      if (catalogo.respuesta) return falla(catalogo.respuesta);
      // Las de revisión por cola larga traen además la demanda corregida y la disponibilidad con que quedaron.
      const idPorClave = new Map(filas.data.map((f) => [f.clave, f.id]));
      const ids = resultado.filas_sin_decidir.filter((f) => f.motivo === "revision_cola_larga").map((f) => idPorClave.get(f.clave)).filter((x): x is string => x !== undefined);
      const colas = await leerColaLargaDeFilas(d, id, ids);
      if (colas.error) return fallaDb(colas.error, "proyección: cola larga");
      filasLegibles = resultado.filas_sin_decidir.map((f) => {
        const cola = f.motivo === "revision_cola_larga" ? colas.data.get(idPorClave.get(f.clave) ?? "") : undefined;
        return {
          ...f,
          ...nombreDeFilaPorClave(f.clave, catalogo.data),
          ...(f.motivo === "revision_cola_larga" ? { demanda_corregida: cola?.demanda_corregida ?? null, disponibilidad: cola?.disponibilidad ?? null } : {}),
        };
      });
    }
    return falla(
      errorConCodigoExtra(resultado.rechazo.mensaje, resultado.rechazo.status, resultado.rechazo.codigo, {
        filas_sin_decidir: filasLegibles,
        total_filas_sin_decidir: resultado.total_filas_sin_decidir,
        total_filas_para_revision: resultado.total_filas_para_revision,
        tiendas_sin_decidir: resultado.tiendas_sin_decidir,
        detalle: resultado.crecimientos_sin_aprobar ?? resultado.detalle,
        desactualizada: des.data,
      })
    );
  }

  // Una sola `cerrada` por año: la anterior pasa a `archivada` y luego esta se cierra; todo con UPDATE condicional (no hay
  // transacción: si el cierre falla, el archivado se revierte).
  const anterior = await leerCerradaDeAnio(d, p.anio_en_curso);
  if (anterior.error) return fallaDb(anterior.error, "proyección: leer la cerrada anterior");
  let archivadaId: string | null = null;
  if (anterior.data && anterior.data.id !== id) {
    const arch = await cambiarEstadoProyeccion(d, anterior.data.id, "cerrada", { estado: "archivada" });
    if (arch.error) return fallaDb(arch.error, "proyección: archivar la cerrada anterior");
    archivadaId = arch.data?.id ?? null;
  }
  const revertirArchivado = async () => {
    if (archivadaId !== null) await cambiarEstadoProyeccion(d, archivadaId, "archivada", { estado: "cerrada" });
  };
  const cerrada = await cambiarEstadoProyeccion(
    d,
    id,
    "en_trabajo",
    {
      estado: "cerrada",
      cerrada_at: sello(),
      cerrada_por_id: actor.id,
      cerrada_por_nombre: actor.nombre,
      ...(nota !== undefined ? { nota } : {}),
    },
    { sinCalculoDesde: limiteCalculoVivo(sello()) }
  );
  if (cerrada.error) {
    await revertirArchivado();
    return fallaDb(cerrada.error, "proyección: cerrar");
  }
  if (!cerrada.data) {
    await revertirArchivado();
    return fallaMensaje("La proyección cambió mientras se cerraba (empezó a calcularse o ya no está en trabajo). Vuelve a cargar.", 409, "estado_cambiado");
  }

  // Carrera con una decisión o con una aprobación (M5): el cierre no es transaccional y una decisión (p. ej. «volver a la propuesta») o un
  // crecimiento aprobado que pasó su comprobación justo antes de este UPDATE puede escribirse después. Se vuelven a leer las pendientes y los
  // vigentes con la proyección ya cerrada; si aparece alguna, se revierte el cierre (y el archivado) como en cualquier otro fallo y se responde
  // con el mismo 409 que habría dado antes.
  const pendientes = await pendientesDeCierre(d, cerrada.data, parametros.umbral_cola_larga);
  if (pendientes.respuesta) {
    await revertirCierre(d, id);
    await revertirArchivado();
    return falla(pendientes.respuesta);
  }
  // La mesa de decisión: láminas aprobadas que no se escribieron en esta proyección (aviso; el cierre ya está hecho).
  const avisoMesa = await avisoMesaDeProyeccion(d, cerrada.data);
  return listo({ ...aProyeccionApi(cerrada.data, [], sello()), archivada_id: archivadaId, aviso_mesa: avisoMesa });
}

/**
 * Los registros activos (de filas base y de tienda) cuyos meses no suman su total, por año (`contarMesesDescuadrados`). `filasBase` son las filas base ya
 * leídas por quien llama (columnas ligeras, que traen `meses`); aquí solo se leen las de tienda. Lo usan el cierre y `/api/direccion/bloqueos`.
 */
export async function descuadresDeMeses(
  d: Db,
  proyeccionId: string,
  filasBase: readonly FilaConAnios[],
  anioEnCurso: number,
  filasTienda?: readonly FilaConAnios[]
): Promise<Salida<DescuadreMesesAnio[]>> {
  // REND 1: `filasTienda`, las filas de tienda activas (ligeras) si quien llama ya las tiene (la lectura de Dirección, de la caché por revisión).
  let tienda = filasTienda;
  if (tienda === undefined) {
    const t = await leerFilasConAnios(d, proyeccionId, { columnas: "ligeras", soloTiendas: true, soloActivas: true });
    if (t.error) return fallaDb(t.error, "proyección: leer las filas de tienda");
    tienda = t.data;
  }
  const registros = [...filasBase, ...tienda].filter((f) => f.activo).flatMap((f) => f.proyeccion_fila_anios.filter((a) => a.activo));
  return listo(contarMesesDescuadrados(registros, anioEnCurso));
}

/** `true` si el `resumen` guardado es del método vigente (`version_metodo ≥ VERSION_METODO`); sin `resumen` o sin versión, no. */
export function esMetodoVigente(resumen: unknown): boolean {
  const v = resumen !== null && typeof resumen === "object" ? (resumen as Partial<ResumenProyeccion>).version_metodo : undefined;
  return typeof v === "number" && v >= VERSION_METODO;
}

/**
 * `0.20.0 · M7 i` (ficha 07h §8.1 d, H2): `true` si el `resumen` guardado trae la base corregida del Niño y los crecimientos sobre ella
 * (`version_metodo ≥ VERSION_METODO_MIN_NINO`, 5). Lo usa lo que dependía de «tiene base sin Niño» (el Total y los cambiados de la pestaña de
 * crecimientos): una cerrada de método 5 los sigue mostrando aunque el vigente sea el 6. `esMetodoVigente` queda para lo que exige el método vigente.
 */
export function tieneBaseSinNino(resumen: unknown): boolean {
  const v = resumen !== null && typeof resumen === "object" ? (resumen as Partial<ResumenProyeccion>).version_metodo : undefined;
  return typeof v === "number" && v >= VERSION_METODO_MIN_NINO;
}

/** Códigos de rechazo del cierre que vienen del Niño (`bloqueosNinoDeCierre`). */
const CODIGOS_NINO_CIERRE: ReadonlySet<string> = new Set(["anio_siguiente_atipico", "factor_faltante", "factor_desfasado", "factor_sin_confirmar", "factores_cambiados", "temporada_cambiada"]);

/** Deshace el `UPDATE` de cerrar (la proyección vuelve a `en_trabajo`; `cerrada_*` se limpian). */
async function revertirCierre(d: Db, id: string) {
  await cambiarEstadoProyeccion(d, id, "cerrada", { estado: "en_trabajo", cerrada_at: null, cerrada_por_id: null, cerrada_por_nombre: null });
}

/**
 * Lo que sigue pendiente justo ahora (misma regla que el cierre; `forzar` no aplica): filas y tiendas sin decidir y, desde `0.12.1` (M5), los
 * crecimientos aprobados — se vuelven a leer los vigentes: si la huella de hoy ya no es la que aplicó el cálculo (`409 crecimientos_cambiados`) o
 * falta alguno (`409 crecimientos_sin_aprobar`), `respuesta` lo dice y quien llama revierte el cierre.
 *
 * `0.14.1` (auditoría de seguridad): también RELEE el contexto (factores del Niño con sus huellas de cargas y de composición, agrupaciones y equivalencias) y evalúa
 * los bloqueos del Niño con lo de AHORA, no con el `ctx` leído al inicio del cierre: si entre la comprobación y el `UPDATE` cambió un factor de `Y`, su confirmación o
 * la composición de una temporada, el cierre se deshace (esos motivos no se saltan con `forzar`).
 */
async function pendientesDeCierre(d: Db, p: ProyeccionDb, umbralColaLarga: number): Promise<{ respuesta: NextResponse | null }> {
  const id = p.id;
  const ctxR = await cargarContextoCalculo(d, { conEat: false, conFlujo: false });
  if (ctxR.respuesta) return { respuesta: ctxR.respuesta };
  const ctx = ctxR.data;
  const filas = await leerFilasConAnios(d, id, { columnas: "ligeras", tiendaId: null, soloActivas: true });
  if (filas.error) return { respuesta: fallaDb(filas.error, "proyección: releer las filas").respuesta };
  const tiendas = await leerTiendasProyeccion(d, id);
  if (tiendas.error) return { respuesta: fallaDb(tiendas.error, "proyección: releer las tiendas").respuesta };
  const vigentes = await vigentesDe(d, [p.anio_en_curso + 1]);
  if (vigentes.respuesta) return { respuesta: vigentes.respuesta };
  // Se vuelve a medir el Niño con las filas de ahora: un `reaprobar` que apareció justo antes del cierre también lo deshace.
  const hoy = crecimientosDeHoy(p, ctx, vigentes.data, ninoDeFilas(filas.data, p.anio_en_curso, ctx));
  // `p` ya está `cerrada` (el UPDATE se hizo): se evalúa como lo que era, `en_trabajo`, para que `desactualizadaDe` dé `factores_cambiados` y `temporada_cambiada` de hoy.
  const des = await desactualizadaDe(d, { ...p, estado: "en_trabajo" }, ctx, { vigentes: vigentes.data });
  if (des.respuesta) return { respuesta: des.respuesta };
  const r = motivoRechazoCerrar({
    estado: "en_trabajo",
    calculandoDesde: null,
    ahora: sello(),
    anioEnCurso: p.anio_en_curso,
    filasBase: filas.data.map((f) => ({
      clave: f.clave,
      anios: Object.fromEntries(f.proyeccion_fila_anios.filter((a) => a.activo).map((a) => [a.anio, { clave: f.clave, propuesto: a.propuesto, decidido: a.decidido, avisos: comoAvisos(a.avisos) }])),
    })),
    tiendas: tiendas.data.filter((t) => t.activo && t.bloque === "nuevas").map((t) => ({ tienda_id: t.tienda_id, anio: t.anio, venta_esperada: t.venta_esperada_usada === null ? null : Number(t.venta_esperada_usada), decidido: t.decidido })),
    desactualizada: false,
    forzar: true,
    umbralColaLarga,
    crecimientosCambiados: crecimientosCambiados(p.resumen as unknown as Partial<ResumenProyeccion> | null, hoy.actuales),
    crecimientosSinAprobar: hoy.sinAprobar,
    bloqueosNino: bloqueosNinoDe(p, ctx, des.data),
  });
  if (r.ok) return { respuesta: null };
  const deCrecimientos = r.rechazo.codigo === "crecimientos_cambiados" || r.rechazo.codigo === "crecimientos_sin_aprobar";
  const deNino = CODIGOS_NINO_CIERRE.has(r.rechazo.codigo);
  return {
    respuesta: errorConCodigoExtra(
      `${r.rechazo.mensaje} ${deCrecimientos ? "Se aprobó un crecimiento mientras se cerraba" : deNino ? "Cambió un factor del Niño, su confirmación o una agrupación mientras se cerraba" : "Alguien cambió una decisión mientras se cerraba"}: el cierre se deshizo.`,
      r.rechazo.status,
      r.rechazo.codigo,
      {
        total_filas_sin_decidir: r.total_filas_sin_decidir,
        total_filas_para_revision: r.total_filas_para_revision,
        tiendas_sin_decidir: r.tiendas_sin_decidir,
        detalle: r.crecimientos_sin_aprobar ?? r.detalle,
      }
    ),
  };
}

/** Archivar la `cerrada` de un año deja a M8 sin proyección: exige `confirmar_sin_cerrada` (si no, `409 ultima_cerrada`). */
export async function archivarProyeccion(id: string, confirmarSinCerrada = false): Promise<Salida<ProyeccionApi & { aviso_mesa: AvisoMesaProyeccion }>> {
  const d = db();
  // Decisión de construcción: 410 solo con viva (archivar la viva la dejaría sin foto y a Compras sin proyección; antes del paso, como siempre).
  const retirada = await retiradaSiHayViva(d);
  if (retirada) return retirada;
  const pR = await proyeccionOr404(d, id);
  if (pR.respuesta) return falla(pR.respuesta);
  if (pR.data.estado === "archivada") return fallaMensaje("La proyección ya está archivada.", 409, "archivada");
  if (calculoEnCurso(pR.data.calculando_desde, sello())) return fallaMensaje(MENSAJE_CALCULO_EN_CURSO_PROYECCION, 409, "calculo_en_curso");
  const desde = pR.data.estado === "cerrada" ? "cerrada" : "en_trabajo";
  const rechazo = motivoRechazoArchivarCerrada({ estado: desde, anio: pR.data.anio_en_curso, confirmar: confirmarSinCerrada });
  if (rechazo) return fallaRegla(rechazo);
  const r = await cambiarEstadoProyeccion(d, id, desde, { estado: "archivada" }, { sinCalculoDesde: limiteCalculoVivo(sello()) });
  if (r.error) return fallaDb(r.error, "proyección: archivar");
  if (!r.data) return fallaMensaje("La proyección cambió de estado. Vuelve a cargar.", 409, "estado_cambiado");
  // 07j E2: aviso (no bloqueo) de láminas aprobadas que no se escribieron en esta proyección.
  const avisoMesa = await avisoMesaDeProyeccion(d, r.data);
  return listo({ ...aProyeccionApi(r.data, [], sello()), aviso_mesa: avisoMesa });
}

// ─── Factores del Niño ───

/** `anio#temporada` de los años atípicos que M6 reconoce hoy. */
function aniosAtipicosPorTemporada(ctx: ContextoCalculo): Set<string> {
  const salida = new Set<string>();
  for (const temporada of ["invierno", "verano"] as const) {
    const { anios } = aniosAtipicidad({ agrupacion: { temporada }, periodos: ctx.periodosClase, mesesPublicados: ctx.publicados });
    for (const a of anios) if (a.clase === "atipico") salida.add(`${a.anio}#${temporada}`);
  }
  return salida;
}

async function factoresConPendientes(d: Db, ctx: ContextoCalculo, anioEnCurso: number): Promise<Salida<FactorApi[]>> {
  const filas = ctx.factoresDb;
  const salida = new Map<string, FactorApi>();
  // 06e (B2): el estado de los factores de `Y` (`ok`, `faltante`, `desfasado`, `sin_confirmar`) con sus motivos de desfase; los de otros años no lo traen.
  const estados = new Map(estadosFactoresY(ctx, anioEnCurso).map((e) => [e.temporada as string, e]));
  const estadoDe = (anio: number, temporada: string) => {
    const e = anio === anioEnCurso ? estados.get(temporada) : undefined;
    return e ? { estado: e.estado, motivos_desfase: e.motivos_desfase } : undefined;
  };
  for (const f of filas) salida.set(`${f.anio}#${f.temporada}`, aFactorApi(f, anioEnCurso + 1, estadoDe(f.anio, f.temporada)));
  // Los años atípicos de M6 que aún no tienen fila aparecen vacíos, para que el planner los vea pendientes (incluye el año siguiente).
  for (const temporada of ["invierno", "verano"] as const) {
    const { anios } = aniosAtipicidad({ agrupacion: { temporada }, periodos: ctx.periodosClase, mesesPublicados: ctx.publicados });
    for (const a of anios) {
      if (a.clase !== "atipico" || salida.has(`${a.anio}#${temporada}`)) continue;
      salida.set(
        `${a.anio}#${temporada}`,
        aFactorApi({ anio: a.anio, temporada, ratio_calculado: null, ratio_aplicado: null, parcial: !a.completo, tiendas_comunes: null, meses_comparados: null, calculado_at: null, nota: null }, anioEnCurso + 1, estadoDe(a.anio, temporada))
      );
    }
  }
  void d;
  return listo([...salida.values()].sort((x, y) => x.anio - y.anio || x.temporada.localeCompare(y.temporada)));
}

export async function leerFactores(): Promise<Salida<FactorApi[]>> {
  const d = db();
  const ctxR = await cargarContextoCalculo(d, { conEat: false, conFlujo: false });
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  return factoresConPendientes(d, ctxR.data, anioDeHasta(ctxR.data.hastaDefecto, ctxR.data.hoy));
}

export async function guardarFactores(
  cuerpo: { factores: { anio: number; temporada: string; ratio_aplicado: number | null; nota?: string | null }[] },
  actor: Actor
): Promise<Salida<FactorApi[]>> {
  const d = db();
  const actuales = await leerFactoresDb(d);
  if (actuales.error) return fallaDb(actuales.error, "factores: leer");
  // Solo los años con periodo atípico (M6) tienen factor; limpiar uno que ya existía sí se permite.
  const ctxR = await cargarContextoCalculo(d, { conEat: false, conFlujo: false });
  if (ctxR.respuesta) return falla(ctxR.respuesta);
  const atipicos = aniosAtipicosPorTemporada(ctxR.data);
  for (const f of cuerpo.factores) {
    if (atipicos.has(`${f.anio}#${f.temporada}`)) continue;
    const yaExistia = actuales.data.some((x) => x.anio === f.anio && x.temporada === f.temporada);
    if (f.ratio_aplicado === null && yaExistia) continue;
    return fallaMensaje(
      `${f.anio} no tiene un periodo atípico de ${f.temporada} en Estacionalidad: solo se ajusta el factor de los años atípicos. Márcalo allí primero.`,
      400,
      "anio_sin_periodo_atipico"
    );
  }
  const filas: TablesInsert<"factores_volumen_atipico">[] = cuerpo.factores.map((f) => {
    const previa = actuales.data.find((x) => x.anio === f.anio && x.temporada === f.temporada);
    return {
      anio: f.anio,
      temporada: f.temporada,
      ratio_aplicado: f.ratio_aplicado,
      // 06e (B2): escribir un valor lo CONFIRMA contra el cálculo que se tenía delante (la `huella_cargas` de la fila en ese momento; el mismo valor que el calculado también
      // confirma); limpiarlo borra la confirmación. Sin cálculo previo (fila nueva o nunca sincronizada) no hay contra qué confirmar: queda `null`.
      aplicado_huella: f.ratio_aplicado === null ? null : (previa?.huella_cargas ?? null),
      nota: f.nota === undefined ? (previa?.nota ?? null) : f.nota,
      perfil_id: actor.id,
      usuario_nombre: actor.nombre,
    };
  });
  const r = await upsertFactores(d, filas);
  if (r.error) return fallaDb(r.error, "factores: guardar");
  return leerFactores();
}

/**
 * `POST factores/sincronizar` (no es un `GET` con efectos). Calcula a demanda, con UNA lectura de venta (la lógica de
 * `/api/periodos-atipicos/anios?con_volumen=1`), el factor de cada año atípico por temporada con la fórmula RELATIVA de 06e §5.2 (`ρ_P ÷ κ_P`: la caída o subida de la
 * temporada en los meses del periodo dividida por la de la red de todo el año en los mismos meses y tiendas, del bloque `periodo` de `efectoAtipicoCorrida`) y guarda
 * `ratio_calculado` (`null` con menos de `MIN_MESES_FACTOR` meses del periodo con dato: lo escribe el planner), `formula`, `ratio_volumen`, `ratio_control`,
 * `meses_comparados` (= `|P|`), `huella_cargas`, `huella_composicion`, `diagnostico`, `tiendas_comunes`, `parcial` y `calculado_at`. No toca `ratio_aplicado`,
 * `aplicado_huella` ni `nota` (R24), y tampoco `perfil_id` ni `usuario_nombre` (la autoría es de quien confirmó el factor, no de quien sincroniza).
 */
export async function sincronizarFactores(): Promise<Salida<FactorApi[]>> {
  const d = db();
  const calculo = await calcularEfectoNino(d, null);
  if (calculo.respuesta) return falla(calculo.respuesta);
  const c = calculo.data;
  if (!c) return fallaMensaje("No se pudo calcular el efecto del Niño.", 500);
  if (c.salida === null) return fallaMensaje("No hay meses publicados y cerrados: carga la venta en Venta y stock.", 409, "sin_datos");
  const composicion = await leerHuellasComposicion(d);
  if (composicion.respuesta) return falla(composicion.respuesta);
  const filasEfecto = c.salida.efecto_atipico.por_temporada;
  const ahora = sello();
  const salida: TablesInsert<"factores_volumen_atipico">[] = [];
  for (const temporada of ["invierno", "verano"] as TemporadaAgrupacion[]) {
    const { anios } = aniosAtipicidad({
      agrupacion: { temporada },
      periodos: c.periodos,
      mesesPublicados: c.venta.meses_publicados,
    });
    for (const a of anios) {
      if (a.clase !== "atipico" || (temporada !== "invierno" && temporada !== "verano")) continue;
      const fila = filasEfecto.find((f) => f.anio === a.anio && f.temporada === temporada);
      const f = factorDePeriodo(fila?.periodo, fila?.anio_referencia);
      salida.push({
        anio: a.anio,
        temporada,
        ratio_calculado: f.ratio_calculado,
        formula: FORMULA_FACTOR_RELATIVO,
        ratio_volumen: f.ratio_volumen,
        ratio_control: f.ratio_control,
        huella_cargas: c.huella_cargas,
        huella_composicion: composicion.data[temporada],
        diagnostico: f.diagnostico as unknown as TablesInsert<"factores_volumen_atipico">["diagnostico"],
        calculado_at: ahora,
        tiendas_comunes: fila?.tiendas_comunes ?? null,
        meses_comparados: f.meses_comparados,
        parcial: !a.completo,
        // Sin `perfil_id` ni `usuario_nombre`: son la autoría de quien escribió `ratio_aplicado`/`nota` (PUT de factores). Sincronizar solo calcula; el upsert no los toca.
      });
    }
  }
  if (salida.length > 0) {
    const r = await upsertFactores(d, salida);
    if (r.error) return fallaDb(r.error, "factores: sincronizar");
  }
  return leerFactores();
}

// ─── Contrato de M8: GET /api/proyeccion/cerrada ───

/**
 * `leerProyeccionCerrada(anio)`: la proyección que lee Compras para el año (07k §3.1, `proyeccionDeCompras`): la viva (o su foto de referencia con
 * un cálculo en curso o incompleto) o, sin viva, la cerrada que cubre el año. `404 sin_proyeccion` si ninguna. Mismo nombre y contrato (M12) más
 * `fuente`. M8 nunca recalcula ni reparte: esto es lo guardado. Devuelve las filas del año pedido por género · mundo · línea · equivalencia ·
 * agrupación de marca · bloque · tienda.
 */
export async function leerProyeccionCerrada(anio: number): Promise<Salida<RespuestaCerradaApi & { fuente: FuenteCompras }>> {
  const d = db();
  const c = await proyeccionDeCompras(d, anio);
  if (c.respuesta) return falla(c.respuesta);
  const { proyeccion: cerrada, cubre, fuente } = c.data;

  const catalogo = await cargarContextoCatalogo(d);
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  const filas = await leerFilasConAnios(d, cerrada.id, { columnas: "cerrada", soloActivas: true });
  if (filas.error) return fallaDb(filas.error, "proyección: leer las filas");
  const k = kDe(cerrada);
  const planas = filas.data
    .map((f) => aFilaPlana(f, catalogo.data, k, cerrada.anio_en_curso, true))
    .filter((f): f is NonNullable<typeof f> => f !== null);
  const parametros = parametrosDe(cerrada.parametros);
  return listo({
    proyeccion: aProyeccionApi(cerrada, [], sello()),
    anio_pedido: anio,
    cubre,
    fuente,
    bloques: parametros.bloques,
    filas: armarFilasCerradas(planas, [anio]),
  });
}

/**
 * Lo que M8 lee de la proyección de Compras en UNA sola pasada (ficha 08, §0.2 #1; 07k §3.3): las filas de todos los años que necesita el
 * horizonte, la huella de la configuración de marcas con que se calculó (`proyecciones.huella_flujo`), el periodo de referencia de las
 * participaciones y, desde 07k, de dónde sale (`fuente`), la revisión de la viva y su foto de referencia (para los sellos del Flujo).
 */
export type CerradaParaFlujo = {
  proyeccion: ProyeccionApi;
  /** `anio` pedido: el año de `k'+1`. */
  anio_pedido: number;
  cubre: "en_curso" | "siguiente";
  /** Años cuyas filas se leyeron: `[Y, Y+1]` con `en_curso`; solo el año cubierto con `siguiente`. */
  anios: number[];
  huella_flujo: string | null;
  version_metodo: number;
  /** Del primer registro base con participaciones; `null` si ninguno la trae (`cerrada_sin_periodo`). */
  periodo_referencia: { desde: string; hasta: string } | null;
  filas: FilaCerradaApi[];
  /** 07k: `viva`, `foto_referencia` (cálculo en curso o incompleto) o `cerrada_transicion` (sin viva). */
  fuente: FuenteCompras;
  motivo_foto: MotivoFoto;
  /** Revisión de la viva y cuándo cambió; `null` sin viva. */
  revision: number | null;
  revision_at: string | null;
  /** La foto de referencia de `(año de la viva, k')` (para el sello «Cambió desde la foto»); `null` si no hay o si es la que se lee. */
  foto_referencia: { id: string; nombre: string; periodo: string } | null;
};

/**
 * Las filas de una proyección para el Flujo, sin armar nada más. Con `conSellos` (la viva o su foto de referencia: `conSellosDeViva`) llevan los
 * sellos de 07k (`sin_decidir`, `descuadrada`); sin ellos (antes del paso, la cerrada; o las filas de una foto, que solo se usan para «Cambió»),
 * las filas de siempre.
 */
async function filasParaFlujo(d: Db, p: ProyeccionDb, anios: readonly number[], conSellos: boolean): Promise<Salida<FilaCerradaApi[]>> {
  const catalogo = await cargarContextoCatalogo(d);
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  const filas = await leerFilasConAnios(d, p.id, { columnas: "cerrada", soloActivas: true });
  if (filas.error) return fallaDb(filas.error, "proyección: leer las filas para el flujo");
  const k = kDe(p);
  const planas = filas.data
    .map((f) => aFilaPlana(f, catalogo.data, k, p.anio_en_curso, true))
    .filter((f): f is NonNullable<typeof f> => f !== null);
  return listo(armarFilasCerradas(planas, anios, conSellos ? parametrosDe(p.parametros).umbral_cola_larga : undefined));
}

/** Las filas de una FOTO para el sello del Flujo: una foto no cambia nunca, así que se guardan por `(id, años)` sin caducidad (las dos últimas). */
const filasDeFoto = new Map<string, FilaCerradaApi[]>();
const MAX_FOTOS_EN_MEMORIA = 2;

/** Solo para pruebas. */
export const vaciarFilasDeFoto = (): void => filasDeFoto.clear();

/** Las filas de la foto de referencia para el sello «Cambió» (cacheadas para siempre por id: una foto es inmutable). */
export async function leerFilasDeFotoParaFlujo(id: string, anios: readonly number[]): Promise<Salida<FilaCerradaApi[] | null>> {
  const clave = `${id}|${anios.join(",")}`;
  const previa = filasDeFoto.get(clave);
  if (previa) return listo(previa);
  const d = db();
  const p = await leerProyeccionDb(d, id);
  if (p.error) return fallaDb(p.error, "proyección: leer la foto de referencia");
  if (!p.data || !p.data.foto_motivo) return listo(null);
  const filas = await filasParaFlujo(d, p.data, anios, false);
  if (filas.respuesta) return falla(filas.respuesta);
  if (filasDeFoto.size >= MAX_FOTOS_EN_MEMORIA) filasDeFoto.delete(filasDeFoto.keys().next().value as string);
  filasDeFoto.set(clave, filas.data);
  return listo(filas.data);
}

/**
 * `leerCerradaParaFlujo(anio)`: la proyección que lee Compras (`proyeccionDeCompras`) con las filas de todos los años del horizonte leídas una
 * sola vez. `anio` = año de `k'+1`; con `cubre = "en_curso"` se piden `[anio, anio + 1]`; con `"siguiente"`, solo `anio`. `404 sin_proyeccion` si
 * ninguna cubre el año. Solo lectura.
 */
export async function leerCerradaParaFlujo(anio: number): Promise<Salida<CerradaParaFlujo>> {
  const d = db();
  const c = await proyeccionDeCompras(d, anio);
  if (c.respuesta) return falla(c.respuesta);
  const { proyeccion: cerrada, cubre } = c.data;
  const anios = cubre === "en_curso" ? [anio, anio + 1] : [anio];

  const filasR = await filasParaFlujo(d, cerrada, anios, conSellosDeViva(c.data.fuente));
  if (filasR.respuesta) return falla(filasR.respuesta);
  const filasCerradas = filasR.data;

  let periodo: { desde: string; hasta: string } | null = null;
  for (const f of filasCerradas) {
    const r = f.tienda_id === null ? f.participaciones_historicas?.periodo_referencia : null;
    if (r) {
      periodo = { desde: r.desde.slice(0, 7), hasta: r.hasta.slice(0, 7) };
      break;
    }
  }
  const resumen = cerrada.resumen as { version_metodo?: unknown } | null;
  const foto = c.data.foto_referencia;
  return listo({
    proyeccion: aProyeccionApi(cerrada, [], sello()),
    anio_pedido: anio,
    cubre,
    anios,
    huella_flujo: cerrada.huella_flujo,
    version_metodo: typeof resumen?.version_metodo === "number" ? resumen.version_metodo : 0,
    periodo_referencia: periodo,
    filas: filasCerradas,
    fuente: c.data.fuente,
    motivo_foto: c.data.motivo_foto,
    revision: c.data.revision,
    revision_at: c.data.revision_at,
    foto_referencia: foto && c.data.k_prima ? { id: foto.id, nombre: foto.nombre, periodo: c.data.k_prima } : null,
  });
}

/** 08l: origen, autor y fecha de un registro de CADENA activo de la proyección que usa el Flujo (la clave es la de la fila del Flujo y el año). */
export type DecisionCadenaLigera = {
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  anio: number;
  decidido: number | null;
  origen: string | null;
  decidido_at: string | null;
  decidido_por_nombre: string | null;
};

/** 08l: una lectura por (proyección, revisión, `updated_at`, años); 5 min de vida y dos entradas (pesan poco: seis columnas por registro). */
const cacheDecisionesCadena = new CacheDireccion<DecisionCadenaLigera[]>(300_000, 2);

/** Solo para pruebas (también lo hace `vaciarCachesRend1`). */
export const vaciarCacheDecisionesCadena = (): void => cacheDecisionesCadena.vaciar();
anotarCacheRend1("proyeccion/decisiones-cadena", vaciarCacheDecisionesCadena);

/**
 * 08l (Necesidades de compra, §2.2): origen, autor y fecha de los registros de cadena activos de UNA proyección (la que usó el Flujo: su id sale de
 * `FlujoCalculado.cerrada`, nunca de una segunda búsqueda de la viva), para los años pedidos. No ensancha la lectura del Flujo. Se cachea por id,
 * revisión y `updated_at`, como `filasLigerasCacheadas`; la revisión es la que ya leyó el Flujo (`null` sin viva: una cerrada o una foto no cambian
 * por revisión). Solo lectura; quien la llama decide para qué roles (al comprador no le viaja).
 */
export async function leerDecisionesCadena(p: { id: string; revision: number | null; updated_at: string }, anios: readonly number[]): Promise<Salida<DecisionCadenaLigera[]>> {
  const lista = [...new Set(anios)].sort((a, b) => a - b);
  const leida = await cacheDecisionesCadena.obtener(`decisiones|${p.id}|r${p.revision ?? "-"}|${p.updated_at}|${lista.join(",")}`, async () => {
    const r = await leerDecisionesCadenaDb(db(), p.id, lista);
    if (r.error) return { data: null, error: r.error };
    const salida: DecisionCadenaLigera[] = [];
    for (const f of r.data) {
      for (const a of f.proyeccion_fila_anios ?? []) {
        if (!a.activo || !lista.includes(a.anio)) continue;
        salida.push({
          gml_id: f.gml_id,
          equivalencia_id: f.equivalencia_id,
          agrupacion_marca_id: f.agrupacion_marca_id,
          anio: a.anio,
          decidido: a.decidido,
          origen: a.origen,
          decidido_at: a.decidido_at,
          decidido_por_nombre: a.decidido_por_nombre,
        });
      }
    }
    return { data: salida, error: null };
  });
  if (leida.error) return fallaDb(leida.error, "proyección: leer quién decidió los registros de cadena");
  return listo(leida.data as DecisionCadenaLigera[]);
}

/** Las participaciones de una fila base de la cerrada (lectura ligera de M13, sin armar la respuesta completa de M8). */
export type ParticipacionesBaseCerrada = {
  anio_pedido: number;
  cubre: "en_curso" | "siguiente";
  /** Una por fila base activa con `participaciones` y con algún registro activo del año pedido; NUNCA filas de tienda. */
  filas: { gml_id: string; participaciones: Participaciones }[];
};

/**
 * Lectura LIGERA de la proyección de Compras (`proyeccionDeCompras`) para decidir `aplicable` en M13: mismas filas base con participaciones que
 * entrega `leerProyeccionCerrada` (fila activa, de ese año, sin tienda), sin catálogo, sin años ni columnas de más, paginada de a 1 000 y sin
 * filas de tienda. `404 sin_proyeccion` si ninguna cubre el año. Solo lectura.
 */
export async function leerParticipacionesDeCerrada(anio: number): Promise<Salida<ParticipacionesBaseCerrada>> {
  const d = db();
  const c = await proyeccionDeCompras(d, anio);
  if (c.respuesta) return falla(c.respuesta);
  const filas = await leerParticipacionesBase(d, c.data.proyeccion.id);
  if (filas.error) return fallaDb(filas.error, "proyección: leer las participaciones de la proyección de Compras");
  const salida: ParticipacionesBaseCerrada["filas"] = [];
  for (const f of filas.data) {
    if (!f.proyeccion_fila_anios.some((a) => a.activo && a.anio === anio)) continue;
    const participaciones = leerParticipaciones(f.participaciones);
    if (participaciones) salida.push({ gml_id: f.gml_id, participaciones });
  }
  return listo({ anio_pedido: anio, cubre: c.data.cubre, filas: salida });
}

async function cargarContextoCatalogo(d: Db) {
  const c = await cargarCatalogo(d);
  if (c.respuesta) return falla(c.respuesta);
  return listo(c.data.catalogo);
}

export { cargarContextoCatalogo };
export type { CrearProyeccionCuerpo, EditarProyeccionCuerpo };
