import "server-only";
import { veSoloSusGmEnLlegadas, type Rol } from "@/lib/auth/roles";
import { ETAPAS_COMPRA, type CompraRegistro, type EtapaCompra } from "@/lib/compras/tipos";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { cacheAgrupadoresLlegadas, contar, type CacheLectura } from "./cache";
import { leerAgrupadoresParaLlegadas, leerCanceladasParaLlegadas, leerMarcaAgrupadores } from "./consultas";
import type { FilaQuery, GrupoLlegadas, LlegadasQuery } from "./esquemas";
import { claveDeFila, type ClaveFila } from "./filas";
import { ingresosPorFila, type EntregaCandidata } from "./ingresos";
import {
  armarLlegadas,
  filasVisiblesPorRol,
  llegadasVacias,
  sinFilaEnAlcance,
  type AgrupadoresParaLlegadas,
  type EntradaLlegadas,
  type FiltroNodoLlegadas,
  type NombresLlegadas,
  type ParteSinFilaLlegadas,
} from "./llegadas";
import { aFilaDetalleApi, filaParaLlegadas, rutaDe, type RegistrosCompras } from "./modelo";
import { combinacionesDe, conMia, conRevisionDeFila, esDelNodo, sellosDe, obtenerFlujo, ordenarFilas, pasaArbol, pasaSolo, respuestaDeErrorFlujo, type FlujoCalculado } from "./servicio";
import type { FilaFlujoDetalleApi, LlegadasApi } from "./tipos-api";

/**
 * Llegadas de mercadería en Compras › Flujo (ficha 08h §2.10, §3.2 y §4.5; T3b). Solo servidor y solo lectura. Parte del flujo CACHEADO
 * (`obtenerFlujo`: las mismas filas, el mismo horizonte y las mismas partes que ya ubicó `ingresosPorFila`) y suma por petición lo que la caché
 * no tiene: los embarques, paquetes y asignaciones (para partir cada entrega y mostrar su fecha), el «hoy» de Lima (para «Retrasado») y, a
 * pedido, las compras canceladas. La lógica es de `llegadas.ts` (pura); aquí solo se lee, se filtra y se nombra.
 *
 * Regla del comprador (decisión 297, R-25): ve solo las llegadas de las filas de sus GM, también en el alias `entregas` del detalle de la fila;
 * gerente de compras, planner y admin ven todas. Es de PRESENTACIÓN: no cierra otros caminos a esas compras.
 */

export type UsuarioLlegadas = { id: string; rol: Rol };

const errorFila = (): Salida<never> => falla(respuestaDeErrorFlujo("fila_no_encontrada"));

/**
 * La etapa de una compra leída (08h). Desde la `0054` siempre viene; sin ella (dobles de prueba) se deduce de `estado` como la migración: un
 * borrador está en negociación y una cancelada se lee como cancelada con OC (el flujo no importa `etapas.ts`, por la independencia §0.8).
 */
const etapaLeida = (c: CompraRegistro): EtapaCompra =>
  ETAPAS_COMPRA.find((e) => e === c.etapa) ?? (c.estado === "borrador" ? "negociacion" : "oc_emitida");

/** Los nombres que muestran las llegadas, del catálogo del flujo y de las compras leídas. */
function nombresDe(f: FlujoCalculado, compras: readonly CompraRegistro[]): NombresLlegadas {
  const n = f.configuracion.nombres;
  const oc = new Map(compras.map((c) => [c.id, c.numero_oc ?? null]));
  const etapas = new Map(compras.map((c) => [c.id, etapaLeida(c)]));
  const nodo = (fila: ClaveFila) => n.nodos[fila.equivalencia_id ?? fila.gml_id] ?? n.nodos[fila.gml_id];
  return {
    marca: (id) => (id === null ? null : (n.marcas[id] ?? null)),
    agrupacion: (id) => n.agrupaciones[id] ?? "—",
    gml: (fila) => {
      const x = nodo(fila);
      return x ? rutaDe(x) : "—";
    },
    equivalencia: (fila) => nodo(fila)?.equivalencia ?? null,
    numeroOc: (id) => oc.get(id) ?? null,
    etapa: (id) => etapas.get(id) ?? null,
  };
}

/** `true` si el nodo de la fila cae en el grupo de los totales (la clave de `totalesPorGrupo`). */
function enGrupo(f: FlujoCalculado, gmlId: string, grupo: GrupoLlegadas): boolean {
  const nodo = esDelNodo(f, gmlId);
  if (!nodo) return false;
  if (grupo.nivel === "genero") return nodo.genero_id === grupo.genero_id;
  if (grupo.nivel === "mundo") return nodo.genero_id === grupo.genero_id && nodo.mundo_id === grupo.mundo_id;
  if ("id" in grupo) return gmlId === grupo.id || nodo.linea_id === grupo.id;
  return nodo.genero_id === grupo.genero_id && nodo.mundo_id === grupo.mundo_id && nodo.linea_id === grupo.linea_id;
}

/**
 * Embarques, paquetes y asignaciones, cacheados (hallazgo de seguridad y qa sobre 3ef1344: se leían enteros en cada petición, también al abrir
 * una fila). Clave: la huella del cálculo del flujo (la de `obtenerFlujo`, de `flujo_huella_base()`) más el marcador de los eventos de
 * agrupadores, que sí cambia con una fecha de embarque o una asignación aunque ninguna compra cambie. Single-flight; un fallo no se guarda.
 */
async function agrupadoresDe(d: Db, f: FlujoCalculado): Promise<Salida<AgrupadoresParaLlegadas>> {
  const marca = await leerMarcaAgrupadores(d);
  if (marca.error || marca.data === null) return fallaDb(marca.error as NonNullable<typeof marca.error>, "flujo: leer el marcador de los embarques");
  return (cacheAgrupadoresLlegadas as CacheLectura<AgrupadoresParaLlegadas>).obtener(`${f.huella}|${marca.data}`, async () => {
    contar("agrupadores_llegadas");
    const r = await leerAgrupadoresParaLlegadas(d);
    if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "flujo: leer los embarques de las llegadas");
    return listo(r.data);
  });
}

const SIN_AGRUPADORES: AgrupadoresParaLlegadas = { embarques: [], paquetes: [], asignaciones: [] };

/**
 * Las entregas de compras CANCELADAS de las filas pedidas (solo con `incluir`), como las posibles: con la misma `ingresosPorFila`, sobre la
 * lectura acotada de `leerCanceladasParaLlegadas` (los GML de las filas, las entregas con mes en `k'+1 … H` y un tope de compras). Se leen
 * como si nada se hubiera recibido ni cancelado (lo programado es lo que se esperaba). Devuelve también los registros, para partir esas
 * entregas por embarque, y si la lectura llegó al tope.
 */
async function canceladasDe(
  d: Db,
  f: FlujoCalculado,
  filas: readonly { clave: string; gml_id: string }[],
): Promise<Salida<{ porFila: Map<string, EntregaCandidata[]>; registros: RegistrosCompras; truncado: boolean }>> {
  const { desde, hasta } = f.resultado.horizonte;
  const r = await leerCanceladasParaLlegadas(d, { desde, hasta, gml_ids: [...new Set(filas.map((x) => x.gml_id))] });
  if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "flujo: leer las compras canceladas");
  const { registros, truncado } = r.data;
  const claves = new Set(filas.map((x) => x.clave));
  const ing = ingresosPorFila({ ...registros, kPrima: f.k_prima, hasta, resolver: f.configuracion.resolver, estados: ["cancelada"] });
  const porFila = new Map<string, EntregaCandidata[]>();
  for (const [clave, fila] of ing.filas) {
    if (!claves.has(clave)) continue;
    const enHorizonte = fila.candidatas.filter((c) => c.periodo >= desde && c.periodo <= hasta);
    if (enHorizonte.length > 0) porFila.set(clave, enHorizonte);
  }
  return listo({ porFila, registros, truncado });
}

/** El filtro de nodo de la petición (árbol de la lista y `grupo`) como ids; si se contradicen, el del grupo (más fino) manda. */
function filtroNodo(f: FlujoCalculado, q: LlegadasQuery): FiltroNodoLlegadas {
  const salida: FiltroNodoLlegadas = { genero_id: q.genero_id, mundo_id: q.mundo_id, linea_id: q.linea_id };
  const g = q.grupo;
  if (!g) return salida;
  if (g.nivel === "genero") return { ...salida, genero_id: g.genero_id };
  if (g.nivel === "mundo") return { ...salida, genero_id: g.genero_id, mundo_id: g.mundo_id };
  if ("id" in g) {
    const nodo = esDelNodo(f, g.id);
    // `linea:<gml_id>` → el nodo; `linea:<linea_id>` → solo la línea.
    return nodo ? { genero_id: nodo.genero_id, mundo_id: nodo.mundo_id, linea_id: nodo.linea_id } : { ...salida, linea_id: g.id };
  }
  return { genero_id: g.genero_id, mundo_id: g.mundo_id, linea_id: g.linea_id };
}

const unir = (a: RegistrosCompras, b: RegistrosCompras | null): EntradaLlegadas["registros"] =>
  b === null ? a : { lineas: [...a.lineas, ...b.lineas], entregas: [...a.entregas, ...b.entregas], recepciones: [...a.recepciones, ...b.recepciones] };

// ─── GET /api/flujo/llegadas ───

export async function leerLlegadas(d: Db, usuario: UsuarioLlegadas, q: LlegadasQuery, hoy: string = hoyLima()): Promise<Salida<LlegadasApi>> {
  // 08j: siempre el modo por defecto (`sin_oc` se acepta y no cambia nada): las llegadas y su cuadre contra «En camino» no dependen de él.
  const calculado = await obtenerFlujo(d);
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;
  const combos = combinacionesDe(f, usuario.id);
  const meses = q.meses ?? f.parametros.meses_tarjeta;

  let alcance = f.resultado.filas.map((x) => conMia(f, x, combos)).filter((x) => pasaArbol(f, x, q) && pasaSolo(x, q.solo, meses));
  let unaFila = false;
  if (q.gml_id !== undefined && q.agrupacion_marca_id !== undefined) {
    const clave = claveDeFila({ gml_id: q.gml_id, equivalencia_id: q.equivalencia_id ?? null, agrupacion_marca_id: q.agrupacion_marca_id });
    if (!f.por_clave.has(clave)) return errorFila();
    alcance = alcance.filter((x) => x.clave === clave);
    unaFila = true;
  }
  const grupo = q.grupo;
  if (grupo) alcance = alcance.filter((x) => enGrupo(f, x.gml_id, grupo));

  const { visibles, ocultas, sin_gm } = filasVisiblesPorRol(ordenarFilas(f, alcance), { rol: usuario.rol, tiene_gm: combos.length > 0 }, (x) => x.mia);

  // Sin fila: aparte. Las partes con nodo conocido siguen los filtros de árbol, el grupo y la regla del comprador. Las de un lote sin GML siguen
  // `sinFilaEnAlcance` (llegadas.ts): 0 para quien ve solo sus GM; para los demás, según el alcance del lote o rotuladas «de toda la red».
  // Las llegadas de UNA fila no traen «sin fila».
  const comboClave = new Set(combos.map((c) => `${c.genero_id}|${c.mundo_id}`));
  const soloSusGm = veSoloSusGmEnLlegadas(usuario.rol);
  const filtro = filtroNodo(f, q);
  const alcanceDe = new Map(f.entrada.compras.lineas.map((l) => [l.id, l.alcance]));
  const sinFila: ParteSinFilaLlegadas[] = [];
  if (!unaFila) {
    for (const p of f.resultado.sin_fila) {
      if (p.gml_id === null) {
        if (q.mio || sin_gm) continue;
        const entra = sinFilaEnAlcance(alcanceDe.get(p.linea_id) ?? null, filtro, soloSusGm);
        if (entra) sinFila.push({ ...p, de_toda_la_red: entra.de_toda_la_red });
        continue;
      }
      const nodo = esDelNodo(f, p.gml_id);
      if (!nodo) continue;
      if (q.genero_id !== undefined && nodo.genero_id !== q.genero_id) continue;
      if (q.mundo_id !== undefined && nodo.mundo_id !== q.mundo_id) continue;
      if (q.linea_id !== undefined && nodo.linea_id !== q.linea_id) continue;
      if (grupo && !enGrupo(f, p.gml_id, grupo)) continue;
      const mia = comboClave.has(`${nodo.genero_id}|${nodo.mundo_id}`);
      if (q.mio && !mia) continue;
      if (soloSusGm && !mia) continue;
      sinFila.push(p);
    }
  }

  const incluirCanceladas = q.incluir.includes("canceladas") || q.incluir.includes("desestimadas");
  const [agrupadores, canceladas] = await Promise.all([
    visibles.length === 0 ? Promise.resolve(listo(SIN_AGRUPADORES)) : agrupadoresDe(d, f),
    incluirCanceladas && visibles.length > 0 ? canceladasDe(d, f, visibles) : Promise.resolve(null),
  ]);
  if (agrupadores.respuesta) return falla(agrupadores.respuesta);
  if (canceladas?.respuesta) return falla(canceladas.respuesta);
  const cancel = canceladas?.data ?? null;

  const r = armarLlegadas({
    k_prima: f.k_prima,
    hasta: f.resultado.horizonte.hasta,
    hoy,
    filas: visibles.map((x) => filaParaLlegadas(x, cancel?.porFila)),
    registros: unir(f.entrada.compras, cancel?.registros ?? null),
    agrupadores: agrupadores.data,
    sin_fila: sinFila,
    incluir: { recibidas: q.incluir.includes("recibidas"), canceladas: q.incluir.includes("canceladas"), desestimadas: q.incluir.includes("desestimadas") },
    nombres: nombresDe(f, [...f.entrada.compras.compras, ...(cancel?.registros.compras ?? [])]),
  });
  return listo({
    k_prima: f.k_prima,
    horizonte: f.resultado.horizonte,
    filas_incluidas: visibles.length,
    filas_ocultas: ocultas,
    sin_gm,
    llegadas: r.llegadas,
    totales: r.totales,
    cuadre: r.cuadre,
    ...(cancel?.truncado ? { canceladas_incompletas: true as const } : {}),
  });
}

// ─── GET /api/flujo/fila ───

/**
 * El detalle de una fila con sus llegadas (08h T3b): firmes, posibles y las recibidas en un mes sin publicar, con totales y cuadre contra el
 * «En camino» y el «Por confirmar» de la fila. Un comprador en una fila que no es de sus GM la ve igual (la matriz no cambia), pero sin
 * llegadas y con `entregas` vacío (`llegadas_ocultas: true`, decisión 297). `404 fila_no_encontrada` si la fila no está en el flujo de hoy.
 * 08j: `meses` (stock, IMI, saldo, exceso, señal) con el modo de `sin_oc`; `meses[].ingresos`, «En camino» y las llegadas, iguales en los dos.
 */
export async function leerFilaDetalle(d: Db, usuario: UsuarioLlegadas, q: FilaQuery, hoy: string = hoyLima()): Promise<Salida<FilaFlujoDetalleApi>> {
  const calculado = await obtenerFlujo(d, { incluyeSinOc: q.sin_oc });
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;
  const clave = claveDeFila({ gml_id: q.gml_id, equivalencia_id: q.equivalencia_id ?? null, agrupacion_marca_id: q.agrupacion_marca_id });
  const cruda = f.por_clave.get(clave);
  if (!cruda) return errorFila();
  const combos = combinacionesDe(f, usuario.id);
  const fila = conMia(f, cruda, combos);
  const { visibles } = filasVisiblesPorRol([fila], { rol: usuario.rol, tiene_gm: combos.length > 0 }, (x) => x.mia);
  const ocultas = visibles.length === 0;

  let llegadas = llegadasVacias();
  if (!ocultas) {
    const agrupadores = await agrupadoresDe(d, f);
    if (agrupadores.respuesta) return falla(agrupadores.respuesta);
    llegadas = armarLlegadas({
      k_prima: f.k_prima,
      hasta: f.resultado.horizonte.hasta,
      hoy,
      filas: [filaParaLlegadas(fila)],
      registros: f.entrada.compras,
      agrupadores: agrupadores.data,
      sin_fila: [],
      incluir: { recibidas: false, canceladas: false },
      nombres: nombresDe(f, f.entrada.compras.compras),
    });
  }
  const detalle = aFilaDetalleApi(fila, f.resultado, f.configuracion.nombres, { ...llegadas, ocultas });
  return listo({ ...detalle, ...sellosDe(f, fila.clave), conciliacion: conRevisionDeFila(f, detalle.conciliacion) });
}
