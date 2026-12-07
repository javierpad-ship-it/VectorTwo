import "server-only";
import { veSoloSusGmEnLlegadas, type Rol } from "@/lib/auth/roles";
import type { CompraRegistro, Mes } from "@/lib/compras/tipos";
import { falla, fallaDb, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { hoyLima } from "@/lib/tiendas/estado";
import { leerAgrupadoresParaLlegadas, leerRegistrosCompras } from "./consultas";
import type { FilaQuery, GrupoLlegadas, LlegadasQuery } from "./esquemas";
import { claveDeFila, type ClaveFila } from "./filas";
import { ingresosPorFila, type EntregaCandidata } from "./ingresos";
import { armarLlegadas, filasVisiblesPorRol, LLEGADAS_VACIAS, type AgrupadoresParaLlegadas, type EntradaLlegadas, type NombresLlegadas } from "./llegadas";
import { aFilaDetalleApi, filaParaLlegadas, rutaDe, type RegistrosCompras } from "./modelo";
import { combinacionesDe, conMia, conRevisionDeFila, esDelNodo, obtenerFlujo, ordenarFilas, pasaArbol, pasaSolo, respuestaDeErrorFlujo, type FlujoCalculado } from "./servicio";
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

/** Los nombres que muestran las llegadas, del catálogo del flujo y de las compras leídas. */
function nombresDe(f: FlujoCalculado, compras: readonly CompraRegistro[]): NombresLlegadas {
  const n = f.configuracion.nombres;
  const oc = new Map(compras.map((c) => [c.id, c.numero_oc ?? null]));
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
 * Las entregas de compras CANCELADAS de las filas pedidas (solo con `incluir`), como las posibles: con la misma `ingresosPorFila`, sobre una
 * lectura aparte acotada al horizonte (mes de la entrega en `k'+1 … H`). Se leen como si nada se hubiera recibido ni cancelado (lo programado
 * es lo que se esperaba). Devuelve también los registros, para partir esas entregas por embarque.
 */
async function canceladasDe(d: Db, f: FlujoCalculado, claves: ReadonlySet<string>): Promise<Salida<{ porFila: Map<string, EntregaCandidata[]>; registros: RegistrosCompras }>> {
  const r = await leerRegistrosCompras(d, { estados: ["cancelada"] });
  if (r.error || !r.data) return fallaDb(r.error as NonNullable<typeof r.error>, "flujo: leer las compras canceladas");
  const registros: RegistrosCompras = { ...r.data, lineas: r.data.lineas.map((l) => ({ ...l, unidades_canceladas: 0 })), recepciones: [] };
  const desde: Mes = f.resultado.horizonte.desde;
  const hasta: Mes = f.resultado.horizonte.hasta;
  const ing = ingresosPorFila({ ...registros, kPrima: f.k_prima, hasta, resolver: f.configuracion.resolver, estados: ["cancelada"] });
  const porFila = new Map<string, EntregaCandidata[]>();
  for (const [clave, fila] of ing.filas) {
    if (!claves.has(clave)) continue;
    const enHorizonte = fila.candidatas.filter((c) => c.periodo >= desde && c.periodo <= hasta);
    if (enHorizonte.length > 0) porFila.set(clave, enHorizonte);
  }
  return listo({ porFila, registros });
}

const unir = (a: RegistrosCompras, b: RegistrosCompras | null): EntradaLlegadas["registros"] =>
  b === null ? a : { lineas: [...a.lineas, ...b.lineas], entregas: [...a.entregas, ...b.entregas], recepciones: [...a.recepciones, ...b.recepciones] };

// ─── GET /api/flujo/llegadas ───

export async function leerLlegadas(d: Db, usuario: UsuarioLlegadas, q: LlegadasQuery, hoy: string = hoyLima()): Promise<Salida<LlegadasApi>> {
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

  // Sin fila: aparte. Las partes con nodo conocido siguen los filtros de árbol, el grupo y la regla del comprador; las demás (un lote sin
  // reparto) no se pueden ubicar y se cuentan siempre. Las llegadas de UNA fila no traen «sin fila».
  const comboClave = new Set(combos.map((c) => `${c.genero_id}|${c.mundo_id}`));
  const soloSusGm = veSoloSusGmEnLlegadas(usuario.rol);
  const sinFila = unaFila
    ? []
    : f.resultado.sin_fila.filter((p) => {
        if (p.gml_id === null) return !q.mio && !sin_gm;
        const nodo = esDelNodo(f, p.gml_id);
        if (!nodo) return false;
        if (q.genero_id !== undefined && nodo.genero_id !== q.genero_id) return false;
        if (q.mundo_id !== undefined && nodo.mundo_id !== q.mundo_id) return false;
        if (q.linea_id !== undefined && nodo.linea_id !== q.linea_id) return false;
        if (grupo && !enGrupo(f, p.gml_id, grupo)) return false;
        const mia = comboClave.has(`${nodo.genero_id}|${nodo.mundo_id}`);
        if (q.mio && !mia) return false;
        if (soloSusGm && !mia) return false;
        return true;
      });

  const incluirCanceladas = q.incluir.includes("canceladas") || q.incluir.includes("desestimadas");
  const [agrupadores, canceladas] = await Promise.all([
    visibles.length === 0 ? Promise.resolve({ data: { embarques: [], paquetes: [], asignaciones: [] } as AgrupadoresParaLlegadas, error: null }) : leerAgrupadoresParaLlegadas(d),
    incluirCanceladas && visibles.length > 0 ? canceladasDe(d, f, new Set(visibles.map((x) => x.clave))) : Promise.resolve(null),
  ]);
  if (agrupadores.error || !agrupadores.data) return fallaDb(agrupadores.error as NonNullable<typeof agrupadores.error>, "flujo: leer los embarques de las llegadas");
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
    incluir: { recibidas: q.incluir.includes("recibidas"), canceladas: incluirCanceladas },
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
  });
}

// ─── GET /api/flujo/fila ───

/**
 * El detalle de una fila con sus llegadas (08h T3b): firmes, posibles y las recibidas en un mes sin publicar, con totales y cuadre contra el
 * «En camino» y el «Por confirmar» de la fila. Un comprador en una fila que no es de sus GM la ve igual (la matriz no cambia), pero sin
 * llegadas y con `entregas` vacío (`llegadas_ocultas: true`, decisión 297). `404 fila_no_encontrada` si la fila no está en el flujo de hoy.
 */
export async function leerFilaDetalle(d: Db, usuario: UsuarioLlegadas, q: FilaQuery, hoy: string = hoyLima()): Promise<Salida<FilaFlujoDetalleApi>> {
  const calculado = await obtenerFlujo(d);
  if (calculado.respuesta) return falla(calculado.respuesta);
  const f = calculado.data;
  const clave = claveDeFila({ gml_id: q.gml_id, equivalencia_id: q.equivalencia_id ?? null, agrupacion_marca_id: q.agrupacion_marca_id });
  const cruda = f.por_clave.get(clave);
  if (!cruda) return errorFila();
  const combos = combinacionesDe(f, usuario.id);
  const fila = conMia(f, cruda, combos);
  const { visibles } = filasVisiblesPorRol([fila], { rol: usuario.rol, tiene_gm: combos.length > 0 }, (x) => x.mia);
  const ocultas = visibles.length === 0;

  let llegadas = LLEGADAS_VACIAS;
  if (!ocultas) {
    const agrupadores = await leerAgrupadoresParaLlegadas(d);
    if (agrupadores.error || !agrupadores.data) return fallaDb(agrupadores.error as NonNullable<typeof agrupadores.error>, "flujo: leer los embarques de las llegadas");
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
  return listo({ ...detalle, conciliacion: conRevisionDeFila(f, detalle.conciliacion) });
}
