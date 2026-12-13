import { NextRequest } from "next/server";
import { VERSION_METODO } from "@/lib/proyeccion/tipos-api";
import { estado as base, medirRpc, reiniciarRegistro, sembrar, type Fila } from "./proyeccion.fake-db";
import { estadoRol } from "./direccion.fake-db";
import { relojDePrueba } from "./direccion.soporte";
import { clienteFalso as clienteSeguimiento, reiniciar as reiniciarSeguimiento, sembrarCaso } from "./seguimiento.fake-db";
import { ALFA, BETA, BLOQUES, CASACAS, EN_TRABAJO, GAMMA, GEN_H, GEN_M, JEANS, LINEA_CASACAS, LINEA_JEANS, LINEA_POLOS, LINEA_SHORTS, POLOS, R511, REF, SHORTS, T01, T02, T09, URB, Y } from "./seguimiento.fixture";

/**
 * REND 1 (§6.1, P0): el escenario de las respuestas de referencia. Sobre el caso SG-A del seguimiento (que envuelve la base falsa del tablero y la
 * de M7) siembra los maestros de verdad (géneros, mundos, líneas, nodos, más de 2 000 equivalencias, agrupaciones, marcas y tiendas) y convierte la
 * en trabajo del caso en la VIVA, con más de 1 000 filas. Todo inventado: ni una marca, tienda ni cifra reales.
 */

const id = (prefijo: string, n: number) => `${prefijo}-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const VIVA = EN_TRABAJO;
export const GEN_N = id("10000000", 3);
export const FORMAL = id("20000000", 2);
export const LINEA_E = id("31000000", 9);
/** Nodo GMLE con casi todas las equivalencias (HOMBRE · FORMAL · CAMISAS). */
export const NODO_E = id("30000000", 9);
export const CD = id("50000000", 99);
export const AG_INV = id("41000000", 1);
export const AG_VER = id("41000000", 2);
export const AG_TODO = id("41000000", 3);
export const AG_INACT = id("41000000", 4);
export const MARCAS = [1, 2, 3, 4, 5].map((n) => id("42000000", n));
export const N_EQUIVALENCIAS = 2100;
export const N_FILAS_BASE = 1100;
export const N_FILAS_TIENDA = 40;
export const HOY = "2026-12-05";
/** El reloj fijo de las pruebas de igualdad (`vi.setSystemTime`): las 10:00 de Lima de `HOY`. */
export const AHORA = new Date("2026-12-05T15:00:00.000Z");

const eqId = (n: number) => id("43000000", n);
const AGRUPACIONES = [AG_INV, AG_VER, AG_TODO, AG_INACT, null] as const;
const doce = (total: number) => Array.from({ length: 12 }, (_, i) => Math.round(total / 12) + (i === 11 ? total - 12 * Math.round(total / 12) : 0));

/** Siembra el escenario completo (después de `reiniciar`). */
export function sembrarRend1(): void {
  sembrarCaso();
  sembrar("generos", [
    { id: GEN_H, codigo: "H", nombre: "HOMBRE", orden: 1, activo: true },
    { id: GEN_M, codigo: "M", nombre: "MUJER", orden: 2, activo: true },
    { id: GEN_N, codigo: "N", nombre: "NIÑO", orden: 3, activo: false },
  ]);
  sembrar("mundos", [
    { id: URB, codigo: "URB", nombre: "URBANO", orden: 1, activo: true },
    { id: FORMAL, codigo: "FOR", nombre: "FORMAL", orden: 2, activo: true },
  ]);
  sembrar("lineas", [
    { id: LINEA_POLOS, codigo: "POL", nombre: "POLOS", temporada: "verano", activo: true },
    { id: LINEA_CASACAS, codigo: "CAS", nombre: "CASACAS", temporada: "invierno", activo: true },
    { id: LINEA_JEANS, codigo: "JEA", nombre: "JEANS", temporada: "todo_el_ano", activo: true },
    { id: LINEA_SHORTS, codigo: "SHO", nombre: "SHORTS", temporada: "verano", activo: true },
    { id: LINEA_E, codigo: "CAM", nombre: "CAMISAS", temporada: "todo_el_ano", activo: true },
  ]);
  sembrar("genero_mundo_linea", [
    { id: POLOS, genero_id: GEN_H, mundo_id: URB, linea_id: LINEA_POLOS, nivel_planificacion: "GML", activo: true },
    { id: CASACAS, genero_id: GEN_H, mundo_id: URB, linea_id: LINEA_CASACAS, nivel_planificacion: "GML", activo: true },
    { id: JEANS, genero_id: GEN_M, mundo_id: URB, linea_id: LINEA_JEANS, nivel_planificacion: "GML", activo: true },
    { id: SHORTS, genero_id: GEN_M, mundo_id: URB, linea_id: LINEA_SHORTS, nivel_planificacion: "GML", activo: true },
    { id: NODO_E, genero_id: GEN_H, mundo_id: FORMAL, linea_id: LINEA_E, nivel_planificacion: "GMLE", activo: true },
  ]);
  sembrar("agrupaciones_estacionalidad", [
    { id: AG_INV, codigo: "INV", nombre: "Invierno A", temporada: "invierno", orden: 1, activo: true },
    { id: AG_VER, codigo: "VER", nombre: "Verano A", temporada: "verano", orden: 2, activo: true },
    { id: AG_TODO, codigo: "TOD", nombre: "Todo el año", temporada: "todo_el_ano", orden: 3, activo: true },
    { id: AG_INACT, codigo: "OLD", nombre: "Invierno viejo", temporada: "invierno", orden: 4, activo: false },
  ]);
  const equivalencias: Fila[] = [];
  for (let n = 1; n <= N_EQUIVALENCIAS; n++) {
    const nodo = n <= 1700 ? NODO_E : [POLOS, CASACAS, JEANS, SHORTS][n % 4];
    equivalencias.push({ id: eqId(n), codigo: `EQ${n}`, nombre: `Equivalencia ${String(n).padStart(4, "0")}`, genero_mundo_linea_id: nodo, agrupacion_estacionalidad_id: AGRUPACIONES[n % 5], es_generica: false, activo: n % 37 !== 0 });
  }
  sembrar("equivalencias", equivalencias);
  sembrar("agrupaciones_marca", [
    { id: ALFA, codigo: "ALF", nombre: "AM Alfa", orden: 1, activo: true },
    { id: BETA, codigo: "BET", nombre: "AM Beta", orden: 2, activo: true },
    { id: GAMMA, codigo: "GAM", nombre: "AM Gamma", orden: 3, activo: false },
  ]);
  sembrar("marcas", [
    { id: MARCAS[0], codigo: "M1", nombre: "Marca Uno", agrupacion_marca_id: ALFA, conjunto_marca_id: null, tratamiento_especial: true, modalidad_tratamiento: "por_gml", resto_al_barrer: false, nota_tratamiento: null, activo: true },
    { id: MARCAS[1], codigo: "M2", nombre: "Marca Dos", agrupacion_marca_id: ALFA, conjunto_marca_id: MARCAS[0], tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: true },
    { id: MARCAS[2], codigo: "M3", nombre: "Marca Tres", agrupacion_marca_id: BETA, conjunto_marca_id: null, tratamiento_especial: true, modalidad_tratamiento: "barrido", resto_al_barrer: false, nota_tratamiento: null, activo: true },
    { id: MARCAS[3], codigo: "M4", nombre: "Marca Cuatro", agrupacion_marca_id: BETA, conjunto_marca_id: null, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: false },
    { id: MARCAS[4], codigo: "M5", nombre: "Marca Cinco", agrupacion_marca_id: GAMMA, conjunto_marca_id: null, tratamiento_especial: false, modalidad_tratamiento: null, resto_al_barrer: false, nota_tratamiento: null, activo: true },
  ]);
  sembrar("marca_gml_especial", [
    { id: id("44000000", 1), marca_id: MARCAS[0], genero_mundo_linea_id: POLOS, nota: null, activo: true },
    { id: id("44000000", 2), marca_id: MARCAS[0], genero_mundo_linea_id: NODO_E, nota: "sintética", activo: true },
  ]);
  sembrar("tiendas", [
    { id: T01, codigo: "T01", nombre: "Tienda Uno", tipo: "Tienda", activo: true, fecha_apertura: "2015-03-01", fecha_cierre: null, zona: "Norte", venta_esperada_promedio: null, tienda_referencia_id: null, razon_social: null },
    { id: T02, codigo: "T02", nombre: "Tienda Dos", tipo: "Tienda", activo: true, fecha_apertura: "2016-05-01", fecha_cierre: null, zona: "Sur", venta_esperada_promedio: null, tienda_referencia_id: null, razon_social: null },
    { id: T09, codigo: "T09", nombre: "Tienda Nueve", tipo: "Tienda", activo: true, fecha_apertura: "2014-01-01", fecha_cierre: null, zona: "Norte", venta_esperada_promedio: null, tienda_referencia_id: null, razon_social: null },
    { id: R511, codigo: "R511", nombre: "Tienda Nueva", tipo: "Tienda", activo: true, fecha_apertura: "2025-10-15", fecha_cierre: null, zona: "Sur", venta_esperada_promedio: 40000, tienda_referencia_id: T01, razon_social: null },
    { id: CD, codigo: "CD1", nombre: "Centro de distribución", tipo: "Centro de Distribución", activo: true, fecha_apertura: null, fecha_cierre: null, zona: null, venta_esperada_promedio: null, tienda_referencia_id: null, razon_social: null },
  ]);
  sembrar("periodos_atipicos", [{ id: id("45000000", 1), desde: "2023-03-01", hasta: "2023-08-01", alcance: "temporadas", temporadas: ["invierno"], motivo: "nino", descripcion: "Niño sintético", activo: true }]);
  sembrar("factores_volumen_atipico", [{ anio: 2023, temporada: "invierno", ratio_calculado: 0.8, ratio_aplicado: 0.8, huella_cargas: "x", huella_composicion: "y", calculado_at: "2026-10-01T15:00:00.000Z" }]);
  sembrar("crecimientos_genero_mundo", [
    { anio_aplicacion: Y + 1, alcance: "gm", genero_id: GEN_H, mundo_id: URB, version: 1, estado: "vigente", pct: 6, sobre_base: "corregida", nota: null, aprobada_at: "2026-11-02T15:00:00.000Z", usuario_nombre: "Planner P." },
    { anio_aplicacion: Y + 1, alcance: "resto", genero_id: null, mundo_id: null, version: 1, estado: "vigente", pct: 4, sobre_base: "corregida", nota: null, aprobada_at: "2026-11-02T15:00:00.000Z", usuario_nombre: "Planner P." },
  ]);

  // La viva: la en trabajo del caso SG-A, con más de 1 000 filas base y unas filas de tienda.
  const viva = (base.tablas.proyecciones ?? []).find((p) => p.id === VIVA) as Fila;
  Object.assign(viva, {
    es_viva: true,
    nombre: "Proyección 2026–2027",
    calculado_at: "2026-11-20T14:00:00.000Z",
    calculo_incompleto: false,
    foto_motivo: null,
    huella_flujo: null,
    parametros: {
      crecimiento_pct_defecto: 5,
      umbral_avance: 0.3,
      umbral_cola_larga: 100,
      bloques: { [Y]: BLOQUES, [Y + 1]: BLOQUES },
      factores_usados: [],
      crecimiento_resto_usado: { pct: 4, sobre_base: "corregida", crecimiento_id: null, version: null, por_nombre: null, at: null },
    },
    resumen: { version_metodo: VERSION_METODO, curvas_usadas: [], temporadas_filas: ["invierno", "verano"], niveles_gml: { [POLOS]: "GML", [CASACAS]: "GML", [JEANS]: "GML", [SHORTS]: "GML", [NODO_E]: "GMLE" }, desvio_prueba_anterior_pct: -2.5 },
  });
  const nodos = [POLOS, CASACAS, JEANS, SHORTS, NODO_E];
  const ams = [ALFA, BETA, GAMMA];
  const filas: Fila[] = [];
  const anios: Fila[] = [];
  const fila = (n: number, tienda: string | null) => {
    const gml = nodos[n % nodos.length];
    const eq = gml === NODO_E ? eqId(1 + (n % 1700)) : null;
    const am = ams[n % ams.length];
    const filaId = id(tienda ? "71000000" : "70000000", n);
    const ag = AGRUPACIONES[n % 4];
    filas.push({
      id: filaId,
      proyeccion_id: VIVA,
      tienda_id: tienda,
      gml_id: gml,
      equivalencia_id: eq,
      agrupacion_marca_id: am,
      clave: `${tienda ?? ""}|${gml}|${eq ?? ""}|${am}|${String(n).padStart(5, "0")}`,
      nivel_proyectado: eq ? "GMLE" : "GML",
      agrupacion_estacionalidad_id: ag,
      temporada: ag === AG_VER ? "verano" : ag === AG_TODO ? "todo_el_ano" : "invierno",
      curva: doce(1200).map((x) => x / 1200),
      factores_mes: null,
      historico: null,
      participaciones: null,
      composicion: null,
      avisos: [],
      activo: n % 211 !== 0,
    });
    const cierre = 1000 + (n % 97) * 13;
    const siguiente = Math.round(cierre * 1.05);
    anios.push({ id: id(tienda ? "73000000" : "72000000", 2 * n), fila_id: filaId, anio: Y, bloque: tienda ? "nuevas" : "mismas", subbloque: tienda ? "nuevas_anterior" : null, vendido: Math.round(cierre * 0.8), propuesto: cierre, metodo: "avance", decidido: n % 5 === 0 ? cierre + 7 : null, origen: n % 5 === 0 ? "manual" : null, meses: doce(cierre), origen_meses: Array.from({ length: 12 }, (_, i) => (i < 10 ? "real" : "proyectado")), avisos: [], activo: true });
    anios.push({ id: id(tienda ? "73000000" : "72000000", 2 * n + 1), fila_id: filaId, anio: Y + 1, bloque: tienda ? "nuevas" : "mismas", subbloque: tienda ? "nuevas_anterior" : null, vendido: 0, propuesto: siguiente, metodo: "crecimiento", crecimiento_pct: 5, base_siguiente: cierre, base_normalizada: cierre, decidido: n % 7 === 0 ? siguiente - 3 : null, origen: n % 7 === 0 ? "manual" : null, meses: doce(siguiente), avisos: n % 13 === 0 ? ["cola_larga"] : [], activo: true });
  };
  for (let n = 1; n <= N_FILAS_BASE; n++) fila(n, null);
  for (let n = 1; n <= N_FILAS_TIENDA; n++) fila(n, R511);
  sembrar("proyeccion_filas", filas);
  sembrar("proyeccion_fila_anios", anios);
  sembrar("proyeccion_tiendas", [{ proyeccion_id: VIVA, tienda_id: R511, anio: Y, bloque: "nuevas", subbloque: "nuevas_anterior", fecha_usada: "2025-10-15", rampa: [1, 1, 1], propuesto: 4000, decidido: null }]);
  sembrar("proyeccion_crecimientos", [{ proyeccion_id: VIVA, genero_id: GEN_H, mundo_id: URB, pct: 6, sobre_base: "corregida", crecimiento_id: null, version: 1 }]);
  sembrar("proyeccion_revision", [{ proyeccion_id: VIVA, revision: 7, cambiada_at: "2026-11-20T14:00:00.000Z" }]);
}

/** `venta_mensual_tienda()` (M6): se encadena `.order().range().abortSignal()`; unas filas sintéticas de las tiendas del caso. */
function ventaMensualTienda() {
  const filas: Fila[] = [];
  for (const tienda of [T01, T02, T09, R511]) for (let anio = 2025; anio <= 2026; anio++) for (let mes = 1; mes <= 12; mes++) if (anio < 2026 || mes <= 11) filas.push({ periodo: `${anio}-${String(mes).padStart(2, "0")}-01`, tienda_id: tienda, unidades: 100 + mes });
  filas.sort((a, b) => String(a.periodo).localeCompare(String(b.periodo)) || String(a.tienda_id).localeCompare(String(b.tienda_id)));
  let desde = 0;
  let hasta = Infinity;
  const consulta = {
    order: () => consulta,
    range: (d: number, h: number) => {
      desde = d;
      hasta = h;
      return consulta;
    },
    abortSignal: () => consulta,
    then: <A, B>(ok?: ((v: { data: Fila[]; error: null }) => A | PromiseLike<A>) | null, ko?: ((r: unknown) => B | PromiseLike<B>) | null) =>
      medirRpc("venta_mensual_tienda", Promise.resolve({ data: filas.slice(desde, hasta === Infinity ? undefined : hasta + 1), error: null })).then(ok, ko),
  };
  return consulta;
}

/**
 * `publicar_carga_venta_stock` (P3b): la carga `en_curso` pasa a `publicada` (la anterior del mes, a `reemplazada`) y lo medido es lo esperado. Lo
 * justo para probar que publicar sube la época y que el mes nuevo se ve en la siguiente lectura.
 */
function publicarCarga(args: Record<string, unknown>) {
  const cargas = base.tablas.cargas_venta_stock ?? [];
  const carga = cargas.find((c) => c.id === args.p_carga && c.estado === "en_curso");
  if (!carga) return medirRpc("publicar_carga_venta_stock", Promise.resolve({ data: { ok: false, motivo: "no_en_curso" }, error: null }));
  for (const c of cargas) if (c !== carga && c.periodo === carga.periodo && c.estado === "publicada") c.estado = "reemplazada";
  carga.estado = "publicada";
  carga.publicada_at = "2026-12-05T15:00:00.000Z";
  const medido = { filas: args.p_filas, unidades: args.p_unidades, venta_soles: args.p_venta, costo_vendido: args.p_costo, stock_unidades: args.p_stock_unidades, stock_valorizado: args.p_stock_valorizado };
  return medirRpc("publicar_carga_venta_stock", Promise.resolve({ data: { ok: true, medido, reemplaza: null }, error: null }));
}

/** El cliente de las pruebas de REND 1: el del seguimiento (que envuelve el del tablero y el de M7) más `venta_mensual_tienda`. */
export function clienteRend1() {
  const c = clienteSeguimiento();
  return {
    from: c.from,
    rpc: (nombre: string, args: Record<string, unknown> = {}) =>
      nombre === "venta_mensual_tienda" ? ventaMensualTienda() : nombre === "publicar_carga_venta_stock" ? publicarCarga(args) : c.rpc(nombre, args),
  };
}

/** Reinicia la base, siembra el escenario, fija el rol y el día, y deja el registro de consultas en cero. */
export function montarRend1(rol: "admin" | "planner" | "gerente_compras" | "comprador" = "planner"): void {
  reiniciarSeguimiento();
  sembrarRend1();
  estadoRol.rol = rol;
  relojDePrueba.hoy = HOY;
  reiniciarRegistro();
}

// ─── Peticiones ───

export const get = (ruta: string, consulta: Record<string, string> = {}): NextRequest => {
  const q = new URLSearchParams(consulta).toString();
  return new NextRequest(`http://localhost${ruta}${q ? `?${q}` : ""}`);
};
export const ctxId = (idRuta: string) => ({ params: Promise.resolve({ id: idRuta }) }) as never;

/** Lo que se guarda y se compara de una respuesta: el estado y el cuerpo tal cual (byte a byte). */
export type Grabada = { status: number; cuerpo: string };
export const grabar = async (r: Response): Promise<Grabada> => ({ status: r.status, cuerpo: await r.text() });

/** Conteo del registro de consultas: total y por tabla (`rpc:nombre` para las funciones; `tabla#conteo` para un `count/head`). */
export function conteo(): { total: number; porTabla: Record<string, number> } {
  const porTabla: Record<string, number> = {};
  for (const e of base.registro) {
    const k = e.conteo ? `${e.tabla}#conteo` : e.tabla;
    porTabla[k] = (porTabla[k] ?? 0) + 1;
  }
  return { total: base.registro.length, porTabla: Object.fromEntries(Object.entries(porTabla).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

export { base, estadoRol, REF, VERSION_METODO };
