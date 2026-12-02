import { huellaCargas } from "@/lib/curvas/huellas";
import { aPeriodo } from "@/lib/ventas/periodo";
import { bloquesDeAnio, clasificarTienda, claveIncluye, clavesPertenencia, esMisma, idsDe } from "./bloques";
import { indiceMes, partesDeFecha } from "./calendario";
import { proponerCierre, pruebaPorAvance } from "./cierre";
import { proponerCierreTienda } from "./cierres-tienda";
import { composicionPromedio, composicionTienda, tieneHistoria, type ComposicionTienda, type HechoTiendaFila } from "./composicion";
import { claveGM, crearCrecimientoDe, MATRIZ_SIN_CELDAS } from "./crecimientos";
import { temporadasDeEquivalencias } from "./desactualizado";
import { correccionMaterial } from "./factor-nino";
import { huellaDeMatriz } from "./huellas-crecimientos";
import { aColaLargaApi, avisosColaLarga, disponibilidadFila, proponerPorDemandaCorregida, type FilaDisponibilidad } from "./cola-larga";
import { curvaFila, type ResultadoCurvaFila } from "./curva-fila";
import {
  aplicarDecisionTienda,
  armarRegistro,
  crecimientoDeTienda,
  pesosDeTienda,
  recalcularBaseSiguiente,
  registroDe,
  type ContextoModelo,
  type InfoTienda,
} from "./decision";
import { explicar, textoCurva } from "./explicar";
import { factoresMes, normalizar, UNOS } from "./nino";
import { participacionesFila } from "./participaciones";
import { conteosResumen } from "./resumen";
import { soloReales } from "./reparto";
import {
  anioMaduroSoles,
  fraccionAnioApertura,
  maduroDeVigente,
  mesesCompletos,
  perfilApertura,
  proponerFilaTienda,
  sumaSConCurva,
  unidadesMadurasDeFila,
  unidadesMadurasEntero,
  ventaAnioApertura,
} from "./tiendas-nuevas";
import {
  claveBaseDe,
  claveFila,
  DISPONIBILIDAD_MINIMA,
  SIN_PREVIAS,
  UMBRAL_APERTURA_TARDIA,
  VENTA_ESPERADA_RANGO,
  VERSION_METODO,
  type AvisoFila,
  type ColaLargaApi,
  type DetalleW12,
  type EntradaCalculo,
  type FilaModelo,
  type FilaVenta,
  type FilaVentaTienda,
  type HistoricoAnio,
  type HistoricoFila,
  type Metodo,
  type NodoProy,
  type OrigenComposicion,
  type RegistroModelo,
  type ResumenProyeccion,
  type SalidaCalculo,
  type TiendaModelo,
  type TiendaProy,
} from "./tipos";

/**
 * `calcularProyeccion(entrada)` (ficha 07, regla 40). Determinista: nunca lee el reloj ni meses posteriores a
 * `hasta_periodo`; recibe `k` y `hoy`. Devuelve los bloques, las filas base y de tienda con sus registros por año,
 * las decisiones por tienda y el resumen. Conserva las decisiones previas (`previas`) y propaga la base del año
 * siguiente en el orden: tiendas de `Y` → filas base de `Y` → tiendas de `Y+1` → filas base de `Y+1` (B2).
 */

type Serie = { u: number[]; s: number[]; st: number[] };
const nuevaSerie = (): Serie => ({ u: Array<number>(12).fill(0), s: Array<number>(12).fill(0), st: Array<number>(12).fill(0) });

type AcumBase = {
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  filas: FilaVenta[];
  /** `M(Z)`: lo vendido por los tiendas con `1` en la posición de `Z`. */
  ser: Map<number, Serie>;
  /** `M(Y−1) ∩ M(Y)` para `Y−2` y `Y−1` (tendencia). */
  tend: Map<number, number[]>;
};

const anioMes = (periodo: string) => ({ anio: Number(periodo.slice(0, 4)), mes: Number(periodo.slice(5, 7)) });
const claveBase = (gml: string, eq: string | null, agm: string) => claveFila(null, gml, eq, agm);

type CtxUnidad = {
  nodo: NodoProy;
  curva: number[] | null;
  curva_origen: ResultadoCurvaFila["curva_origen"];
  avisos: AvisoFila[];
  agrupacion_estacionalidad_id: string | null;
  temporada: string | null;
  phi: Map<number, number[]>;
  mesesAtipicos: Map<number, string[]>;
  factores_mes: Record<number, number[]> | null;
  pesos_equivalencias: { equivalencia_id: string; peso: number }[];
  eat_m6: number | null;
  /** 06c. Peso (0 a 1) de la unidad cuyas agrupaciones traen backtesting de M6; `eat_m6` es `null` si es menor que 1. */
  eat_m6_cobertura: number;
};

/**
 * 06c. EAT de M6 de una unidad dejando `anio` fuera: el promedio ponderado por el peso de cada agrupación, SOLO si
 * todas traen su backtesting (`eat_por_pliegue` de ese año). Una curva del usuario (`U`), una `F` sin backtesting
 * honesto o una curva de la 0.9.6 no lo traen: con `cobertura < 1` el EAT queda `null` ("sin backtesting (cubre 70 %)")
 * en vez de promediar solo una parte y aparentar que cubre la unidad.
 */
export function eatM6ConCobertura(
  origen: ReadonlyArray<{ agrupacion_id: string; peso: number }>,
  vigentes: ReadonlyMap<string, { eat_por_pliegue?: { anio: number; eat: number }[] }>,
  anio: number
): { eat: number | null; cobertura: number } {
  let pesoEat = 0;
  let sumaEat = 0;
  for (const o of origen) {
    const pliegue = vigentes.get(o.agrupacion_id)?.eat_por_pliegue?.find((p) => p.anio === anio);
    if (pliegue) {
      sumaEat += pliegue.eat * o.peso;
      pesoEat += o.peso;
    }
  }
  const cobertura = Math.min(1, pesoEat);
  return { eat: pesoEat > 0 && cobertura >= 1 - 1e-9 ? sumaEat / pesoEat : null, cobertura };
}

/**
 * Agrega a nivel de línea el EAT de M6 de sus filas (06c, hallazgo de QA): la cobertura se pondera por el real del año
 * anterior y, si es menor que 1 (alguna fila no tiene backtesting: p. ej. una curva del usuario), el EAT queda `null`
 * en vez de promediar solo la parte que sí lo tiene. Las filas guardadas antes de `eat_m6_cobertura` cubren por
 * completo si traen EAT y nada si no.
 */
export function eatM6DeLinea(
  pruebas: ReadonlyArray<{ real: number; eat_m6: number | null; eat_m6_cobertura?: number | null }>
): { eat_m6: number | null; cobertura: number } {
  let real = 0;
  let cubierto = 0;
  const eats: number[] = [];
  for (const pr of pruebas) {
    real += pr.real;
    cubierto += pr.real * (pr.eat_m6_cobertura ?? (pr.eat_m6 !== null ? 1 : 0));
    if (pr.eat_m6 !== null) eats.push(pr.eat_m6);
  }
  const cobertura = real > 0 ? cubierto / real : 0;
  const completa = cobertura >= 1 - 1e-9;
  return { eat_m6: eats.length > 0 && completa ? eats.reduce((a, c) => a + c, 0) / eats.length : null, cobertura };
}

function ventanaW12(anio: number, k: number): string[] {
  const fin = indiceMes(anio, k);
  return Array.from({ length: 12 }, (_, i) => {
    const idx = fin - 11 + i;
    return aPeriodo(Math.floor(idx / 12), (idx % 12) + 1);
  });
}

export function calcularProyeccion(e: EntradaCalculo): SalidaCalculo {
  const Y = e.anio;
  const Y1 = Y + 1;
  const k = e.k;
  const previas = e.previas ?? SIN_PREVIAS;
  const umbralCola = e.parametros.umbral_cola_larga;
  const umbralDisponibilidad = e.parametros.umbral_disponibilidad;
  const disponibilidadMinima = e.parametros.disponibilidad_minima ?? DISPONIBILIDAD_MINIMA;
  const gDefecto = e.parametros.crecimiento_pct_defecto;
  const matriz = e.crecimientos ?? MATRIZ_SIN_CELDAS;

  // ── 0. Bloques de tiendas ──
  const claves = clavesPertenencia(e.tiendas, Y);
  const bloques = { [Y]: bloquesDeAnio(e.tiendas, Y, claves), [Y1]: bloquesDeAnio(e.tiendas, Y1, claves) };
  const tiendaPorId = new Map(e.tiendas.map((t) => [t.id, t]));
  const mismasSiguiente = idsDe(bloques[Y1].mismas);
  const mismasEnCurso = idsDe(bloques[Y].mismas);
  const infoTiendas = new Map<string, InfoTienda>(
    e.tiendas.map((t) => [
      t.id,
      {
        codigo: t.codigo,
        nombre: t.nombre,
        fecha_apertura: t.fecha_apertura,
        fecha_cierre: t.fecha_cierre,
        venta_esperada: t.venta_esperada,
        referente_codigo: t.referente_id ? (tiendaPorId.get(t.referente_id)?.codigo ?? null) : null,
        rampa: previas.tiendas.get(`${t.id}#${Y}`)?.rampa ?? previas.tiendas.get(`${t.id}#${Y1}`)?.rampa ?? t.rampa ?? null,
      },
    ])
  );
  const ventana = ventanaW12(Y, k);
  const enVentana = new Set(ventana);

  // ── 1. Contexto por unidad (curva, factores del Niño) ──
  const nodos = new Map(e.nodos.map((n) => [n.gml_id, n]));
  const vigentes = new Map(e.vigentes.map((v) => [v.agrupacion_id, v]));
  const agrupaciones = new Map(e.agrupaciones.map((a) => [a.id, a]));
  const pesosPorNodo = new Map<string, Map<string, number>>();
  for (const p of e.venta.equivalencias) {
    if (p.equivalencia_id === null) continue;
    const m = pesosPorNodo.get(p.gml_id) ?? new Map<string, number>();
    m.set(p.equivalencia_id, (m.get(p.equivalencia_id) ?? 0) + p.unidades);
    pesosPorNodo.set(p.gml_id, m);
  }
  const nombresCurva = new Map(e.agrupaciones.map((a) => [a.id, a.nombre]));

  const unidades = new Map<string, CtxUnidad | null>();
  const unidadDe = (gml: string, eq: string | null): CtxUnidad | null => {
    const clave = `${gml}|${eq ?? ""}`;
    const guardado = unidades.get(clave);
    if (guardado !== undefined) return guardado;
    const nodo = nodos.get(gml);
    if (!nodo || (nodo.nivel === "GMLE") !== (eq !== null)) {
      unidades.set(clave, null);
      return null;
    }
    const equivalencias = nodo.equivalencias.map((x) => ({ id: x.id, agrupacion_estacionalidad_id: x.agrupacion_estacionalidad_id }));
    const pesos = pesosPorNodo.get(gml) ?? new Map<string, number>();
    const cf = curvaFila({ nivel: nodo.nivel, equivalencia_id: eq }, equivalencias, vigentes, agrupaciones, pesos);
    const phi = new Map<number, number[]>();
    const atipicos = new Map<number, string[]>();
    const avisos = new Set<AvisoFila>(cf.avisos);
    for (let z = Y - 3; z <= Y1; z++) {
      const r = factoresMes(cf.componentes, e.periodos, e.factores, z, { objetivo: z === Y1 });
      phi.set(z, r.factores);
      atipicos.set(z, r.mesesAtipicos);
      if (z >= Y - 1) for (const a of r.avisos) avisos.add(a);
    }
    const hayNino = [...phi.values()].some((f) => f.some((x) => Math.abs(x - 1) > 1e-9));
    const factores_mes: Record<number, number[]> | null = hayNino ? Object.fromEntries([...phi].map(([z, f]) => [z, f])) : null;

    // Pesos de las equivalencias (solo un GML con varias).
    const pesosEq: { equivalencia_id: string; peso: number }[] = [];
    if (nodo.nivel === "GML") {
      const total = [...pesos.values()].reduce((a, b) => a + b, 0);
      if (total > 0) for (const [id, u] of [...pesos].sort((a, b) => a[0].localeCompare(b[0]))) if (u > 0) pesosEq.push({ equivalencia_id: id, peso: u / total });
    }
    // EAT de M6 dejando `Y−1` fuera: promedio ponderado por el peso de cada agrupación, solo si TODAS traen backtesting (06c).
    const { eat, cobertura: eatCobertura } = eatM6ConCobertura(cf.curva_origen, vigentes, Y - 1);

    const ctx: CtxUnidad = {
      nodo,
      curva: cf.curva,
      curva_origen: cf.curva_origen,
      avisos: [...avisos],
      agrupacion_estacionalidad_id: cf.dominante?.id ?? null,
      temporada: cf.dominante?.temporada ?? null,
      phi,
      mesesAtipicos: atipicos,
      factores_mes,
      pesos_equivalencias: pesosEq,
      eat_m6: eat,
      eat_m6_cobertura: eatCobertura,
    };
    unidades.set(clave, ctx);
    return ctx;
  };
  const phiDe = (u: CtxUnidad, z: number) => u.phi.get(z) ?? UNOS;

  // ── 2. Venta por fila base y por tienda ──
  const bases = new Map<string, AcumBase>();
  let totalTodasY = 0;
  let totalMY = 0;
  for (const f of e.venta.filas) {
    const { anio, mes } = anioMes(f.periodo);
    const clave = claveBase(f.gml_id, f.equivalencia_id, f.agrupacion_marca_id);
    let acum = bases.get(clave);
    if (!acum) {
      acum = { gml_id: f.gml_id, equivalencia_id: f.equivalencia_id, agrupacion_marca_id: f.agrupacion_marca_id, filas: [], ser: new Map(), tend: new Map() };
      bases.set(clave, acum);
    }
    acum.filas.push(f);
    if (claveIncluye(f.clave, Y, anio)) {
      const s = acum.ser.get(anio) ?? nuevaSerie();
      s.u[mes - 1] += f.unidades;
      s.s[mes - 1] += f.venta_soles;
      s.st[mes - 1] += f.stock_unidades;
      acum.ser.set(anio, s);
    }
    if ((anio === Y - 1 || anio === Y - 2) && claveIncluye(f.clave, Y, Y - 1) && claveIncluye(f.clave, Y, Y)) {
      const t = acum.tend.get(anio) ?? Array<number>(12).fill(0);
      t[mes - 1] += f.unidades;
      acum.tend.set(anio, t);
    }
    if (anio === Y && mes <= k) {
      totalTodasY += f.unidades;
      if (claveIncluye(f.clave, Y, Y)) totalMY += f.unidades;
    }
  }

  const porTienda = new Map<string, Map<string, FilaVentaTienda[]>>();
  let totalTiendasNuevasCierres = 0;
  const idsNC = new Set([...bloques[Y].nuevas, ...bloques[Y].cierres].map((t) => t.tienda_id));
  for (const r of e.venta.por_tienda) {
    const clave = claveBase(r.gml_id, r.equivalencia_id, r.agrupacion_marca_id);
    const m = porTienda.get(r.tienda_id) ?? new Map<string, FilaVentaTienda[]>();
    const lista = m.get(clave) ?? [];
    lista.push(r);
    m.set(clave, lista);
    porTienda.set(r.tienda_id, m);
    const { anio, mes } = anioMes(r.periodo);
    if (idsNC.has(r.tienda_id) && anio === Y && mes <= k) totalTiendasNuevasCierres += r.unidades;
  }
  const fueraBloque = Math.max(0, totalTodasY - totalMY - totalTiendasNuevasCierres);

  /** Unidades mensuales de una tienda en una fila base durante un año. */
  const serieTienda = (tiendaId: string, clave: string, anio: number): number[] => {
    const serie = Array<number>(12).fill(0);
    for (const r of porTienda.get(tiendaId)?.get(clave) ?? []) {
      const p = anioMes(r.periodo);
      if (p.anio === anio) serie[p.mes - 1] += r.unidades;
    }
    return serie;
  };

  // Contexto del modelo (lo comparten el cálculo y las decisiones).
  const planNombre = e.planAnterior?.nombre ?? null;
  const ctxModelo: ContextoModelo = {
    anio: Y,
    k,
    crecimiento_pct_defecto: gDefecto,
    umbral_cola_larga: umbralCola,
    rampa_maduracion: e.parametros.rampa_maduracion,
    nombresCurva,
    mismasSiguiente,
    tiendas: infoTiendas,
    // 0.10.8 (07c): fila con % propio > celda género × mundo > Resto (`crecimiento_pct_defecto`); 0.14.0 (06e): cada % lleva su `sobre_base`.
    crecimientoDe: crearCrecimientoDe({
      matriz,
      resto: gDefecto,
      gmDe: (gml) => {
        const n = nodos.get(gml);
        return n ? { genero_id: n.genero_id, mundo_id: n.mundo_id, nombre: `${n.genero} · ${n.mundo}` } : undefined;
      },
      pctFilaDe: (cb) => previas.filas.get(`${cb}#${Y1}`)?.crecimiento_pct,
    }),
    planAnteriorNombre: planNombre,
  };

  const textoCurvaDe = (u: CtxUnidad) =>
    textoCurva(u.curva_origen.map((o) => ({ nombre: nombresCurva.get(o.agrupacion_id) ?? "curva", version: o.version, peso: o.peso })));

  // ── 3. Tiendas nuevas y cierres: año en curso ──
  const filasTienda = new Map<string, FilaModelo>();
  const tiendasModelo: TiendaModelo[] = [];
  const perfiles: { tienda: string; ratios: number[] }[] = [];

  // Composición de una tienda sobre `W12` con sus propios hechos.
  const composicionDeTienda = (tiendaId: string): ComposicionTienda => {
    const hechos: HechoTiendaFila[] = [];
    for (const [clave, rows] of porTienda.get(tiendaId) ?? []) {
      for (const r of rows) hechos.push({ fila: clave, periodo: r.periodo.slice(0, 7), unidades: r.unidades, venta_soles: r.venta_soles });
    }
    return composicionTienda(hechos, ventana, (clave, periodo) => {
      const a = bases.get(clave);
      const u = a ? unidadDe(a.gml_id, a.equivalencia_id) : null;
      const { anio, mes } = anioMes(periodo);
      return u ? (phiDe(u, anio)[mes - 1] ?? 1) : 1;
    });
  };
  const composicionesCache = new Map<string, ComposicionTienda>();
  const composicionCacheada = (id: string) => {
    let c = composicionesCache.get(id);
    if (!c) {
      c = composicionDeTienda(id);
      composicionesCache.set(id, c);
    }
    return c;
  };
  // Promedio de las tiendas de `M(Z)` con igual peso; si ninguna trae detalle, la composición agregada de `M(Z)`.
  const composicionRed = (z: number): ComposicionTienda => {
    const ids = e.tiendas.filter((t) => esMisma(t, z) && porTienda.has(t.id)).map((t) => t.id);
    if (ids.length > 0) return composicionPromedio(ids.map(composicionCacheada));
    const hechos: HechoTiendaFila[] = [];
    for (const [clave, a] of bases) {
      for (const f of a.filas) {
        const periodo = f.periodo.slice(0, 7);
        if (enVentana.has(periodo) && claveIncluye(f.clave, Y, z)) hechos.push({ fila: clave, periodo, unidades: f.unidades, venta_soles: f.venta_soles });
      }
    }
    return composicionTienda(hechos, ventana, (clave, periodo) => {
      const a = bases.get(clave);
      const u = a ? unidadDe(a.gml_id, a.equivalencia_id) : null;
      const { anio, mes } = anioMes(periodo);
      return u ? (phiDe(u, anio)[mes - 1] ?? 1) : 1;
    });
  };

  type PlanTienda = {
    tienda: TiendaProy;
    rampa: number[];
    origen: OrigenComposicion;
    comp: Map<number, ComposicionTienda>;
    avisos: AvisoFila[];
  };

  const planDeTienda = (t: TiendaProy, anios: number[]): PlanTienda => {
    const rampa =
      previas.tiendas.get(`${t.id}#${Y}`)?.rampa ?? previas.tiendas.get(`${t.id}#${Y1}`)?.rampa ?? t.rampa ?? [...e.parametros.rampa_maduracion];
    const avisos: AvisoFila[] = [];
    let origen: OrigenComposicion = "red";
    let refComp: ComposicionTienda | null = null;
    const referente = t.referente_id ? tiendaPorId.get(t.referente_id) : undefined;
    if (referente && referente.id !== t.id) {
      const c = composicionCacheada(referente.id);
      if (tieneHistoria(c)) {
        refComp = c;
        origen = "referente";
      } else {
        avisos.push("referente_sin_historia");
      }
    } else {
      avisos.push("sin_referente");
    }
    const comp = new Map<number, ComposicionTienda>();
    for (const z of anios) comp.set(z, refComp ?? composicionRed(z));
    return { tienda: t, rampa, origen, comp, avisos };
  };

  const filaDeTienda = (t: TiendaProy, clave: string, a: AcumBase, u: CtxUnidad, comp: ComposicionTienda | null, origen: OrigenComposicion, md: number | null): FilaModelo => {
    const cb = clave;
    const clv = claveFila(t.id, a.gml_id, a.equivalencia_id, a.agrupacion_marca_id);
    const existente = filasTienda.get(clv);
    if (existente) return existente;
    const cf = comp?.filas.find((f) => f.fila === cb);
    const fila: FilaModelo = {
      clave: clv,
      tienda_id: t.id,
      gml_id: a.gml_id,
      equivalencia_id: a.equivalencia_id,
      agrupacion_marca_id: a.agrupacion_marca_id,
      nivel: u.nodo.nivel,
      agrupacion_estacionalidad_id: u.agrupacion_estacionalidad_id,
      temporada: u.temporada,
      curva: u.curva,
      curva_origen: u.curva_origen,
      factores_mes: u.factores_mes,
      historico: null,
      participaciones: null,
      composicion: cf ? { origen, s: cf.s, p: cf.p, unidades_maduras: md ?? 0 } : null,
      avisos: [...u.avisos],
      activo: true,
      registros: [],
    };
    filasTienda.set(clv, fila);
    return fila;
  };

  const registrar = (fila: FilaModelo, reg: RegistroModelo) => {
    fila.registros = [...fila.registros.filter((r) => r.anio !== reg.anio), reg].sort((x, y) => x.anio - y.anio);
  };

  // Estado por (tienda, año): filas y método.
  const estadoTienda = new Map<string, { filas: FilaModelo[]; metodo: Metodo; plan: PlanTienda | null; unidadesMaduras: number | null; avisos: Set<AvisoFila>; maduro: number | null; vendidoNormalizado: number | null; fraccion: number | null; anioMaduro: number | null; ventaApertura: number | null }>();

  /** Venta anual media en soles de una tienda de la red (media de `total_S` de las composiciones `W12` de las mismas tiendas de `Y`), o `null`. */
  let ventaAnualRed: number | null | undefined;
  const ventaAnualMediaRed = (): number | null => {
    if (ventaAnualRed !== undefined) return ventaAnualRed;
    const totales = e.tiendas
      .filter((t) => esMisma(t, Y) && porTienda.has(t.id))
      .map((t) => composicionCacheada(t.id).total_S)
      .filter((x) => x > 0);
    ventaAnualRed = totales.length > 0 ? totales.reduce((a, b) => a + b, 0) / totales.length : null;
    return ventaAnualRed;
  };

  const procesarTienda = (t: TiendaProy, z: number) => {
    const c = clasificarTienda(t, z);
    if (c.bloque !== "nuevas" && c.bloque !== "cierres") return;
    const esY = z === Y;
    const anios = [z];
    const plan = c.bloque === "nuevas" ? planDeTienda(t, anios) : null;
    const comp = plan ? (plan.comp.get(z) ?? null) : null;
    const info = infoTiendas.get(t.id) as InfoTienda;
    const rampa = plan?.rampa ?? [...e.parametros.rampa_maduracion];
    // `V`: venta MENSUAL promedio esperada, en régimen y sin IGV (07d, método 4).
    const V = t.venta_esperada;
    const avisosT = new Set<AvisoFila>(plan?.avisos ?? []);
    const filasDeEstaTienda: FilaModelo[] = [];
    let metodoTienda: Metodo = "sin_propuesta";
    let unidadesMaduras: number | null = V === null ? null : 0;
    // Total maduro `A` de la tienda (suma de sus filas) y el `V'` normalizado del que sale, para la frase (regla 27).
    let maduroTienda: number | null = null;
    let vendidoNormTienda: number | null = null;

    // Universo de filas: composición ∪ ventas propias del año.
    const claves = new Set<string>();
    if (comp) for (const f of comp.filas) claves.add(f.fila);
    for (const [clave, rows] of porTienda.get(t.id) ?? []) {
      const hayVenta = rows.some((r) => {
        const p = anioMes(r.periodo);
        if (c.bloque === "cierres" && z === Y1) return enVentana.has(r.periodo.slice(0, 7)) && r.unidades > 0;
        return p.anio === Y && p.mes <= k && r.unidades > 0;
      });
      if (hayVenta) claves.add(clave);
    }
    // `0.10.8` (07d): `S = 12 V` se estacionaliza en los meses abiertos. `s̃_f = s_f ÷ Σ s con curva`, `A_f = Σ_{m∈Z_0} c_m r_m φ_m` y
    // `F = Σ_f s̃_f A_f` (solo se muestra y avisa). Una fila sin curva no se puede estacionalizar: queda sin propuesta y fuera de `s̃`.
    let fraccion: number | null = null;
    let anioMaduro: number | null = null;
    let ventaApertura: number | null = null;
    let sumaS = 0;
    const conCurva = new Set<string>();
    if (V !== null && comp && c.bloque === "nuevas" && t.fecha_apertura) {
      const z0 = partesDeFecha(t.fecha_apertura).anio;
      const rZ0 = pesosDeTienda(info, "nuevas", rampa, z0);
      const filasF: { s: number; curva: number[]; phi: readonly number[] }[] = [];
      for (const cf of comp.filas) {
        const a = bases.get(cf.fila);
        const u = a ? unidadDe(a.gml_id, a.equivalencia_id) : null;
        if (!u || !u.curva) continue;
        conCurva.add(cf.fila);
        filasF.push({ s: cf.s, curva: u.curva, phi: phiDe(u, z0) });
      }
      fraccion = fraccionAnioApertura(filasF, rZ0);
      sumaS = sumaSConCurva(filasF);
      anioMaduro = anioMaduroSoles(V);
      ventaApertura = ventaAnioApertura(V, fraccion);
      if (filasF.length > 0 && fraccion < UMBRAL_APERTURA_TARDIA) avisosT.add("apertura_tardia");
      // Informativo: `12 V` fuera de `[0,3, 3]` veces la venta anual media de una tienda de la red.
      const media = V > 0 ? ventaAnualMediaRed() : null;
      if (media !== null && (anioMaduro < VENTA_ESPERADA_RANGO.min * media || anioMaduro > VENTA_ESPERADA_RANGO.max * media)) avisosT.add("venta_esperada_fuera_de_rango");
    }
    const maduras = (f: { fila: string; s: number; p: number } | undefined): number | null => {
      if (V === null) return null;
      return f && conCurva.has(f.fila) ? unidadesMadurasDeFila({ V, s: f.s, p: f.p, sumaSConCurva: sumaS }) : 0;
    };
    if (V !== null && comp) unidadesMaduras = comp.filas.reduce((s, f) => s + (maduras(f) ?? 0), 0);

    for (const clave of [...claves].sort()) {
      const a = bases.get(clave);
      if (!a) continue;
      const u = unidadDe(a.gml_id, a.equivalencia_id);
      if (!u) continue;
      const cf = comp?.filas.find((f) => f.fila === clave);
      const md = maduras(cf);
      const fila = filaDeTienda(t, clave, a, u, comp, plan?.origen ?? "propia", md);
      const phi = phiDe(u, z);
      const real = esY ? serieTienda(t.id, clave, Y) : Array<number>(12).fill(0);
      const realK = soloReales(real, k);
      const vendido = esY ? realK.reduce((s, x) => s + x, 0) : 0;

      let base: Omit<RegistroModelo, "curva_origen_usada" | "curva_origen_propuesta" | "vigente" | "decidido" | "origen" | "propuesta_al_decidir" | "nota" | "decidido_por_nombre" | "decidido_at" | "meses" | "meses_propuestos" | "origen_meses" | "crecimiento_pct">;
      let pesosExtra: number[];
      if (c.bloque === "cierres") {
        const cierre = t.fecha_cierre as string;
        const r = proponerCierreTienda({ vendido, fechaCierre: cierre, anio: z, anioEnCurso: Y, k });
        const q = pesosDeTienda(info, "cierres", rampa, z);
        pesosExtra = q;
        metodoTienda = "cierre";
        for (const x of r.avisos) avisosT.add(x);
        base = {
          anio: z,
          bloque: "cierres",
          subbloque: null,
          vendido,
          propuesto: r.propuesto,
          metodo: "cierre",
          referencia_alternativa: null,
          referencia_tres_meses: null,
          explicacion: "",
          avance: null,
          avisos: r.avisos,
        };
      } else {
        const r = pesosDeTienda(info, "nuevas", rampa, z);
        pesosExtra = r;
        const regY = registroDe(fila, Y);
        // El % efectivo de la fila (fila > celda GM > Resto) y su `sobre_base`: el total maduro de `Y` se calcula sin el Niño (`A'`) si el % es sobre `Y` corregido.
        const efectivo = ctxModelo.crecimientoDe?.(clave);
        let maduroPrevio: number | null = null;
        if (!esY && c.subbloque === "nuevas_anterior" && regY) {
          maduroPrevio = maduroDeVigente({ vigente: regY.vigente, curva: u.curva, rampa: pesosDeTienda(info, "nuevas", rampa, Y), phi: phiDe(u, Y), sobreBase: efectivo?.sobre_base ?? "corregida" });
        }
        const g = efectivo?.pct ?? gDefecto;
        const res = proponerFilaTienda({
          esAnioEnCurso: esY,
          k: esY ? k : 0,
          subbloque: c.subbloque ?? "aperturas",
          nCompletos: t.fecha_apertura ? mesesCompletos(t.fecha_apertura, Y, k) : 0,
          real: realK,
          curva: u.curva,
          rampa: r,
          phi,
          maduras: md,
          maduroPrevio,
          crecimiento: g,
        });
        if ((res.metodo === "avance_propio" || res.metodo === "maduro_propio") && res.maduro_propio !== null) maduroTienda = (maduroTienda ?? 0) + res.maduro_propio;
        if (res.metodo === "avance_propio" && res.vendido_normalizado !== null) vendidoNormTienda = (vendidoNormTienda ?? 0) + res.vendido_normalizado;
        if (metodoTienda === "sin_propuesta" || res.metodo !== "sin_propuesta") metodoTienda = res.metodo === "sin_propuesta" ? metodoTienda : res.metodo;
        for (const x of res.avisos) avisosT.add(x);
        base = {
          anio: z,
          bloque: "nuevas",
          subbloque: c.subbloque ?? null,
          vendido: res.vendido,
          propuesto: res.propuesto,
          metodo: res.metodo,
          referencia_alternativa: res.referencia_alternativa,
          referencia_tres_meses: res.referencia_tres_meses,
          explicacion: "",
          avance: null,
          avisos: res.avisos,
        };
      }

      // Cifra fijada a mano de la fila (sobrevive al recálculo): solo `manual`.
      const previaFila = previas.filas.get(`${fila.clave}#${z}`);
      const fijada = previaFila && previaFila.origen === "manual" && previaFila.decidido !== null ? previaFila : null;
      const reg = armarRegistro(base, fijada, {
        anio: z,
        anioEnCurso: Y,
        k: esY ? k : 0,
        curva: u.curva,
        curva_origen: u.curva_origen,
        phi,
        pesosExtra,
        real: realK,
      });
      registrar(fila, reg);
      filasDeEstaTienda.push(fila);
    }
    estadoTienda.set(`${t.id}#${z}`, { filas: filasDeEstaTienda, metodo: metodoTienda, plan, unidadesMaduras, avisos: avisosT, maduro: maduroTienda, vendidoNormalizado: vendidoNormTienda, fraccion, anioMaduro, ventaApertura });
  };

  const tiendasConBloque = e.tiendas.filter((t) => ["nuevas", "cierres"].includes(clasificarTienda(t, Y).bloque) || ["nuevas", "cierres"].includes(clasificarTienda(t, Y1).bloque));

  // Cierre de la decisión de una tienda y año: escala sus filas y arma `TiendaModelo`.
  const cerrarTienda = (t: TiendaProy, z: number) => {
    const st = estadoTienda.get(`${t.id}#${z}`);
    const c = clasificarTienda(t, z);
    if (!st || (c.bloque !== "nuevas" && c.bloque !== "cierres")) return;
    const previa = previas.tiendas.get(`${t.id}#${z}`);
    let filas = st.filas;
    let decidido: number | null = null;
    let origen: "propuesta" | "manual" | null = null;
    const avisos = new Set<AvisoFila>(st.avisos);
    if (st.unidadesMaduras !== null && unidadesMadurasEntero(st.unidadesMaduras) === null) avisos.add("cifra_excesiva");
    // 07d: abre y cierra dentro de `Y+1`: no se proyecta (sin filas) y un total que se escriba no llega a la Matriz ni a M8.
    if (c.bloque === "cierres" && z === Y1 && t.fecha_apertura && partesDeFecha(t.fecha_apertura).anio === Y1) avisos.add("apertura_y_cierre");
    if (previa && previa.decidido !== null) {
      const r = aplicarDecisionTienda({
        filas: st.filas,
        tiendaId: t.id,
        anio: z,
        decision: { decidido: previa.decidido, origen: "manual", nota: previa.nota, decidido_por_nombre: previa.decidido_por_nombre, decidido_at: previa.decidido_at },
        ctx: ctxModelo,
      });
      filas = r.filas;
      for (const f of r.filas) filasTienda.set(f.clave, f);
      for (const a of r.tienda.avisos) avisos.add(a);
      decidido = previa.decidido;
      origen = previa.origen ?? "manual";
    }
    const registros = filas.map((f) => registroDe(f, z)).filter((r): r is RegistroModelo => r !== undefined);
    const vendido = registros.reduce((s, r) => s + r.vendido, 0);
    const propuesto = registros.some((r) => r.propuesto !== null) ? registros.reduce((s, r) => s + (r.propuesto ?? 0), 0) : null;
    const propuestaAlDecidir = decidido === null ? null : (previa?.propuesta_al_decidir ?? propuesto);
    if (decidido !== null && propuestaAlDecidir !== propuesto) avisos.add("propuesta_cambio");
    const refAlt = registros.some((r) => r.referencia_alternativa !== null) ? registros.reduce((s, r) => s + (r.referencia_alternativa ?? 0), 0) : null;
    const ref3 = registros.some((r) => r.referencia_tres_meses !== null) ? registros.reduce((s, r) => s + (r.referencia_tres_meses ?? 0), 0) : null;
    const maduro = c.bloque === "nuevas" ? st.maduro : null;
    // Todas las curvas que usan sus filas (una tienda con líneas distintas no usa una sola).
    const curvasDeLaTienda = [...new Set(filas.map((f) => textoCurvaDe(unidadDe(f.gml_id, f.equivalencia_id) as CtxUnidad)).filter((x): x is string => x !== null))];
    const info = infoTiendas.get(t.id) as InfoTienda;
    const metodo = c.bloque === "cierres" ? "cierre" : st.metodo;
    // El % (bruto) con que se explica una tienda `maduro_propio`: el efectivo de sus combinaciones, no el de la proyección.
    const crecTienda = c.bloque === "nuevas" && metodo === "maduro_propio" ? crecimientoDeTienda(filas, z, info, st.plan?.rampa ?? null, ctxModelo) : null;
    const explicacion = explicar({
      metodo,
      anio: z,
      anioEnCurso: Y,
      k: z === Y ? k : 0,
      vendido,
      propuesto,
      curvaTexto: curvasDeLaTienda.length > 0 ? curvasDeLaTienda.join("; ") : null,
      tienda: { codigo: info.codigo, nombre: info.nombre },
      referente: info.referente_codigo,
      origenComposicion: st.plan?.origen ?? "propia",
      ventaEsperada: t.venta_esperada,
      unidadesMaduras: st.unidadesMaduras,
      rampa: st.plan?.rampa,
      apertura: t.fecha_apertura,
      fechaCierre: t.fecha_cierre,
      mesesCompletos: t.fecha_apertura ? mesesCompletos(t.fecha_apertura, Y, k) : 0,
      referenciaAlternativa: refAlt,
      referenciaTresMeses: ref3,
      totalMaduro: maduro,
      vendidoNormalizado: c.bloque === "nuevas" ? st.vendidoNormalizado : null,
      fraccionAnioApertura: c.bloque === "nuevas" ? st.fraccion : null,
      anioMaduroSoles: c.bloque === "nuevas" ? st.anioMaduro : null,
      ventaAnioApertura: c.bloque === "nuevas" ? st.ventaApertura : null,
      crecimiento: crecTienda?.pct ?? gDefecto,
      ...(crecTienda
        ? {
            crecimientoOrigen: { origen: crecTienda.origen, celda: crecTienda.celda, version: crecTienda.version, provisional: crecTienda.provisional },
            crecimientoPonderado: crecTienda.ponderado,
            sobreBase: crecTienda.sobre_base,
          }
        : {}),
    });
    tiendasModelo.push({
      tienda_id: t.id,
      anio: z,
      bloque: c.bloque,
      subbloque: c.bloque === "nuevas" ? (c.subbloque ?? null) : null,
      fecha_usada: (c.bloque === "cierres" ? t.fecha_cierre : t.fecha_apertura) as string,
      venta_esperada_usada: t.venta_esperada,
      referente_id_usado: t.referente_id,
      origen_composicion: st.plan?.origen ?? "propia",
      rampa: st.plan?.rampa ?? [...e.parametros.rampa_maduracion],
      unidades_maduras: unidadesMadurasEntero(st.unidadesMaduras),
      vendido,
      propuesto,
      metodo,
      decidido,
      origen,
      propuesta_al_decidir: propuestaAlDecidir,
      nota: previa?.nota ?? null,
      decidido_por_nombre: previa?.decidido_por_nombre ?? null,
      decidido_at: previa?.decidido_at ?? null,
      explicacion,
      referencia_alternativa: refAlt,
      referencia_tres_meses: ref3,
      avisos: [...avisos],
    });
  };

  // Año en curso.
  for (const t of tiendasConBloque) procesarTienda(t, Y);
  for (const t of tiendasConBloque) cerrarTienda(t, Y);

  // ── 4. Filas base del año en curso ──
  const filasBase: FilaModelo[] = [];
  const mismasPorAnio = new Map<number, string[]>();
  for (let z = Y - 3; z <= Y; z++) {
    mismasPorAnio.set(z, e.tiendas.filter((t) => esMisma(t, z)).map((t) => t.codigo).sort((a, b) => a.localeCompare(b, "es")));
  }
  const detallePorBase = new Map<string, DetalleW12[]>();
  for (const d of e.venta.detalle_w12) {
    const cb = claveBase(d.gml_id, d.equivalencia_id, d.agrupacion_marca_id);
    const l = detallePorBase.get(cb) ?? [];
    l.push(d);
    detallePorBase.set(cb, l);
  }
  const dispPorBase = new Map<string, FilaDisponibilidad[]>();
  for (const d of e.venta.disponibilidad) {
    if (!enVentana.has(d.periodo.slice(0, 7))) continue;
    const cb = claveBase(d.gml_id, d.equivalencia_id, d.agrupacion_marca_id);
    const l = dispPorBase.get(cb) ?? [];
    l.push(d);
    dispPorBase.set(cb, l);
  }
  // `normalizado_nino: false` a propósito: `detalle_w12` no trae el mes de cada hecho, así que las participaciones son sobre unidades
  // reales de `W12` (ver `PeriodoReferencia` en tipos-api.ts). Poner `true` sin normalizar sería afirmar algo falso a M8.
  const periodoReferencia = { desde: ventana[0], hasta: ventana[ventana.length - 1], meses: ventana.length, tiendas: "mismas" as const, anio: Y, normalizado_nino: false };
  const salientesIds = [...mismasEnCurso].filter((id) => !mismasSiguiente.has(id));
  let sumaPropuestaPrueba = 0;
  let sumaRealPrueba = 0;

  for (const [clave, a] of [...bases].sort((x, y) => x[0].localeCompare(y[0]))) {
    const u = unidadDe(a.gml_id, a.equivalencia_id);
    if (!u) continue;
    const avisos = new Set<AvisoFila>(u.avisos);
    // Meses negativos: se truncan a 0 después de sumar las tiendas (M6, regla 2b).
    const aSerie = (z: number) => {
      const s = a.ser.get(z) ?? nuevaSerie();
      const u2 = s.u.map((x) => (x < 0 ? 0 : x));
      if (s.u.some((x) => x < 0) && z >= Y - 1) avisos.add("mes_negativo");
      return { ...s, u: u2 };
    };
    const sY = aSerie(Y);
    const phiY = phiDe(u, Y);
    const planAnt = e.planAnterior?.totales.get(clave) ?? null;
    const ventaPrev = aSerie(Y - 1).u.reduce((x, y) => x + y, 0) > 0;
    const cierreAvance = proponerCierre({ serie: sY.u, k, curva: u.curva, factoresMes: phiY, umbralAvance: e.parametros.umbral_avance, planAnterior: planAnt, ventaAnioAnterior: ventaPrev });
    // Cola larga con disponibilidad (0.10.1): bajo el umbral se mide la disponibilidad. Método 6 (07h §8.1 a): en una fila para revisión la corrección va solo al
    // resto del año (`max(porAvance, vendido + round(A_f · S_resto))`); bajo `disponibilidad_minima` no se corrige (`bajo_minimo`).
    let colaLarga: ColaLargaApi | null = null;
    let cierre = cierreAvance;
    if (cierreAvance.propuesto !== null && cierreAvance.propuesto < umbralCola) {
      const medida = disponibilidadFila({
        disponibilidad: dispPorBase.get(clave) ?? [],
        ventana,
        curva: u.curva,
        factoresMes: (z) => phiDe(u, z),
        nTiendas: mismasEnCurso.size,
        umbrales: { cola_larga: umbralCola, disponibilidad: umbralDisponibilidad, minima: disponibilidadMinima },
      });
      colaLarga = aColaLargaApi(medida);
      cierre = proponerPorDemandaCorregida({ cierre: cierreAvance, resultado: medida, serie: sY.u, k, curva: u.curva, factoresMes: phiY });
    }
    for (const x of cierre.avisos) avisos.add(x);
    for (const x of avisosColaLarga(colaLarga?.veredicto ?? null, cierre.propuesto, umbralCola)) avisos.add(x);

    // Histórico por año con la red de cada año.
    const anios: HistoricoAnio[] = [];
    for (let z = Y - 3; z <= Y; z++) {
      const s = aSerie(z);
      const phi = phiDe(u, z);
      const atip = new Set(u.mesesAtipicos.get(z) ?? []);
      const limite = z === Y ? k : 12;
      const meses = Array.from({ length: 12 }, (_, i) => {
        const unidadesMes = i < limite ? s.u[i] : 0;
        const stock = i < limite ? s.st[i] : 0;
        const cobertura = unidadesMes > 0 ? stock / unidadesMes : null;
        const quiebre = cobertura !== null && cobertura < e.parametros.umbral_cobertura;
        if (quiebre && z === Y) avisos.add("quiebre");
        const periodo = aPeriodo(z, i + 1);
        return { periodo, unidades: unidadesMes, venta_soles: i < limite ? s.s[i] : 0, stock_fin: stock, cobertura, quiebre, atipico: atip.has(periodo) };
      });
      const total = meses.reduce((x, m) => x + m.unidades, 0);
      anios.push({
        anio: z,
        clase: z === Y ? "en_curso" : atip.size > 0 ? "atipico" : "normal",
        meses_atipicos: [...atip].sort(),
        total,
        total_normalizado: normalizar(meses.map((m) => m.unidades), phi).reduce((x, y) => x + y, 0),
        tiendas: mismasPorAnio.get(z) ?? [],
        meses,
      });
    }

    // Tendencia sobre `M(Y−1) ∩ M(Y)`, normalizada.
    let tendencia: number | null = null;
    const t1 = a.tend.get(Y - 1);
    const t2 = a.tend.get(Y - 2);
    if (t1 && t2) {
      const n1 = normalizar(t1, phiDe(u, Y - 1)).reduce((x, y) => x + y, 0);
      const n2 = normalizar(t2, phiDe(u, Y - 2)).reduce((x, y) => x + y, 0);
      if (n2 > 0) tendencia = n1 / n2 - 1;
    }

    // Prueba con el año anterior (dentro de muestra).
    let prueba: HistoricoFila["prueba_anterior"] = null;
    const sPrev = aSerie(Y - 1);
    const realPrev = sPrev.u.reduce((x, y) => x + y, 0);
    const propPrev = pruebaPorAvance({ serie: sPrev.u, k, curva: u.curva, factoresMes: phiDe(u, Y - 1) });
    if (propPrev !== null && realPrev > 0) {
      prueba = { anio: Y - 1, propuesto: propPrev, real: realPrev, desvio_pct: (propPrev / realPrev - 1) * 100, dentro_de_muestra: true, eat_m6: u.eat_m6, eat_m6_cobertura: u.eat_m6_cobertura };
      sumaPropuestaPrueba += propPrev;
      sumaRealPrueba += realPrev;
    }

    const salientes = salientesIds
      .map((id) => {
        const serie = soloReales(serieTienda(id, clave, Y), k);
        return { tienda_id: id, vendido: serie.reduce((x, y) => x + y, 0), meses: serie };
      })
      .filter((s) => s.vendido > 0);

    const historico: HistoricoFila = {
      anios,
      tendencia,
      prueba_anterior: prueba,
      pesos_equivalencias: u.pesos_equivalencias,
      cola_larga: colaLarga,
      salientes,
    };

    const resto = cierre.meses;
    const explicacion = explicar({
      metodo: cierre.metodo,
      anio: Y,
      anioEnCurso: Y,
      k,
      vendido: cierre.vendido,
      propuesto: cierre.propuesto,
      curvaTexto: textoCurvaDe(u),
      tiendas: mismasEnCurso.size,
      avance: cierre.avance,
      phi: phiY,
      restoMeses: resto,
      planAnterior: planAnt !== null && planNombre && cierreAvance.metodo === "plan_anterior" ? { nombre: planNombre, total: planAnt } : null,
      referenciaAlternativa: cierre.referencia_alternativa,
      colaLarga:
        (colaLarga?.veredicto === "revision" || colaLarga?.veredicto === "bajo_minimo") && colaLarga.demanda_corregida !== null && colaLarga.disponibilidad !== null
          ? {
              veredicto: colaLarga.veredicto,
              demandaCorregida: colaLarga.demanda_corregida,
              disponibilidad: colaLarga.disponibilidad,
              tiendaMesesConStock: colaLarga.tienda_meses_con_stock,
              tiendaMeses: colaLarga.tienda_meses,
              umbral: umbralCola,
              minima: disponibilidadMinima,
            }
          : null,
    });

    const reg = armarRegistro(
      {
        anio: Y,
        bloque: "mismas",
        subbloque: null,
        vendido: cierre.vendido,
        propuesto: cierre.propuesto,
        metodo: cierre.metodo,
        referencia_alternativa: cierre.referencia_alternativa,
        referencia_tres_meses: null,
        explicacion,
        avance: cierre.avance,
        avisos: [...avisos],
      },
      previas.filas.get(`${clave}#${Y}`),
      { anio: Y, anioEnCurso: Y, k, curva: u.curva, curva_origen: u.curva_origen, phi: phiY, real: sY.u }
    );

    const detalle = detallePorBase.get(clave) ?? [];
    filasBase.push({
      clave,
      tienda_id: null,
      gml_id: a.gml_id,
      equivalencia_id: a.equivalencia_id,
      agrupacion_marca_id: a.agrupacion_marca_id,
      nivel: u.nodo.nivel,
      agrupacion_estacionalidad_id: u.agrupacion_estacionalidad_id,
      temporada: u.temporada,
      curva: u.curva,
      curva_origen: u.curva_origen,
      factores_mes: u.factores_mes,
      historico,
      participaciones: e.configFlujo ? participacionesFila(detalle, e.configFlujo, periodoReferencia) : null,
      composicion: null,
      avisos: [...avisos],
      activo: true,
      registros: [reg],
    });
  }

  // ── 5. Tiendas nuevas y cierres: año siguiente (usan lo vigente de `Y`) ──
  for (const t of tiendasConBloque) procesarTienda(t, Y1);
  for (const t of tiendasConBloque) cerrarTienda(t, Y1);

  // ── 6. Filas base del año siguiente (B2) ──
  const tiendasPorBase = new Map<string, FilaModelo[]>();
  for (const f of filasTienda.values()) {
    const cb = claveBaseDe(f.clave);
    const l = tiendasPorBase.get(cb) ?? [];
    l.push(f);
    tiendasPorBase.set(cb, l);
  }
  const filasBaseFinal = filasBase.map((f) => recalcularBaseSiguiente(f, tiendasPorBase.get(f.clave) ?? [], ctxModelo, previas.filas.get(`${f.clave}#${Y1}`) ?? null));

  // ── 7. Perfil de las aperturas históricas (referencia de la rampa) ──
  for (const t of e.tiendas) {
    if (!t.fecha_apertura || t.tipo !== "Tienda" || !porTienda.has(t.id)) continue;
    const { anio: aa, mes: am } = partesDeFecha(t.fecha_apertura);
    const inicio = indiceMes(aa, am);
    const ultimo = indiceMes(Y, k);
    if (inicio + 12 > ultimo + 1) continue;
    const unidadesMes = Array<number>(12).fill(0);
    const curvaMes = Array<number>(12).fill(0);
    const pesoMes = Array<number>(12).fill(0);
    let completo = true;
    for (const [clave, rows] of porTienda.get(t.id) ?? []) {
      const a = bases.get(clave);
      const u = a ? unidadDe(a.gml_id, a.equivalencia_id) : null;
      for (const r of rows) {
        const p = anioMes(r.periodo);
        const j = indiceMes(p.anio, p.mes) - inicio;
        if (j < 0 || j >= 12) continue;
        unidadesMes[j] += r.unidades;
        if (u?.curva) {
          curvaMes[j] += r.unidades * u.curva[p.mes - 1];
          pesoMes[j] += r.unidades;
        }
      }
    }
    for (let j = 0; j < 12; j++) if (!(pesoMes[j] > 0)) completo = false;
    if (!completo) continue;
    const ratios = perfilApertura(unidadesMes, curvaMes.map((c, j) => c / pesoMes[j]));
    if (ratios) perfiles.push({ tienda: t.codigo, ratios });
  }

  // ── 8. Resumen ──
  const resumen = armarResumen({
    filas: [...filasBaseFinal, ...filasTienda.values()],
    filasBase: filasBaseFinal,
    anio: Y,
    huellaCargas: huellaCargas(e.venta.cargas),
    curvasUsadas: e.vigentes.map((v) => ({ agrupacion_id: v.agrupacion_id, curva_id: v.curva_id, version: v.version })),
    desvio: sumaRealPrueba > 0 ? (sumaPropuestaPrueba / sumaRealPrueba - 1) * 100 : null,
    perfiles,
    fueraBloque,
  });
  // 07c: con qué matriz se calculó y a qué GM pertenecía cada nodo con filas base (para detectar `crecimientos_cambiados` sin leer filas).
  resumen.huella_crecimientos = huellaDeMatriz(matriz, gDefecto);
  const gm_gml: Record<string, string> = {};
  for (const f of filasBaseFinal) {
    const n = nodos.get(f.gml_id);
    if (n) gm_gml[f.gml_id] = claveGM(n.genero_id, n.mundo_id);
  }
  resumen.gm_gml = gm_gml;
  // 06e (R15): qué GM (y el Resto) tienen Niño material en la base de `Y+1` y cuántas unidades de `Y` quedan fuera de la base de M7 (M8).
  const nino = ninoPorGM(
    filasBaseFinal.map((f) => ({
      gml_id: f.gml_id,
      base_siguiente: registroDe(f, Y1)?.base_siguiente ?? null,
      base_normalizada: registroDe(f, Y1)?.base_normalizada ?? null,
      vendido: registroDe(f, Y)?.vendido ?? 0,
    })),
    (gml) => {
      const n = nodos.get(gml);
      return n ? (matriz.generos.has(n.genero_id) ? claveGM(n.genero_id, n.mundo_id) : "resto") : null;
    }
  );
  resumen.gm_con_nino = nino.gm_con_nino;
  resumen.gm_correccion_nino_pct = nino.gm_correccion_nino_pct;
  resumen.gm_fuera_base = nino.gm_fuera_base;
  // 06e (D5, M6): qué temporadas con Niño entran en la composición de alguna fila base y cómo estaban asignadas las equivalencias de invierno y verano
  // (para `factor_faltante` y `temporada_cambiada`). Fotos internas: la API no las entrega.
  const temporadasFilas = new Set<string>();
  for (const f of filasBaseFinal) for (const o of f.curva_origen) temporadasFilas.add(agrupaciones.get(o.agrupacion_id)?.temporada ?? "");
  resumen.temporadas_filas = [...temporadasFilas].filter((t) => t === "invierno" || t === "verano").sort();
  resumen.temporada_equivalencias = temporadasDeEquivalencias(e.nodos, e.agrupaciones);

  return {
    bloques,
    claves,
    filas: [...filasBaseFinal, ...[...filasTienda.values()].sort((x, y) => x.clave.localeCompare(y.clave))],
    tiendas: tiendasModelo.sort((x, y) => x.tienda_id.localeCompare(y.tienda_id) || x.anio - y.anio),
    resumen,
  };
}

/** Lo que `ninoPorGM` necesita de una fila base: su nodo, `B` y `B'` de `Y+1` (los guardados, ya redondeados) y lo vendido de `Y`. */
export type FilaParaNino = { gml_id: string; base_siguiente: number | null; base_normalizada: number | null; vendido: number };

/**
 * 06e R15. Por GM (clave `genero_id|mundo_id` si el género es de la matriz, `resto` si no): `gm_con_nino` lista exactamente los que cumplen
 * `correccionMaterial(Σ B, Σ B')` (la ÚNICA función de umbral: la misma que usa la pantalla de GM para `hay_nino`), `gm_correccion_nino_pct` su
 * `Σ B' ÷ Σ B − 1` en % y `gm_fuera_base` las filas con `B` nulo (`sin_propuesta` o `sin_curva`) con su venta de `Y`, que quedan fuera de `Σ B`.
 * Una fila con `B` y sin `B'` cuenta con `B' = B`. `claveDe` devuelve `null` para un nodo desconocido (la fila no cuenta).
 */
export function ninoPorGM(
  filas: readonly FilaParaNino[],
  claveDe: (gmlId: string) => string | null
): { gm_con_nino: string[]; gm_correccion_nino_pct: Record<string, number>; gm_fuera_base: Record<string, { filas: number; unidades: number }> } {
  const sumas = new Map<string, { b: number; bc: number }>();
  const fuera: Record<string, { filas: number; unidades: number }> = {};
  for (const f of filas) {
    const clave = claveDe(f.gml_id);
    if (clave === null) continue;
    if (f.base_siguiente === null) {
      const x = fuera[clave] ?? { filas: 0, unidades: 0 };
      x.filas += 1;
      x.unidades += f.vendido;
      fuera[clave] = x;
      continue;
    }
    const x = sumas.get(clave) ?? { b: 0, bc: 0 };
    x.b += f.base_siguiente;
    x.bc += f.base_normalizada ?? f.base_siguiente;
    sumas.set(clave, x);
  }
  const conNino = [...sumas].filter(([, x]) => correccionMaterial(x.b, x.bc)).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const orden = (o: Record<string, { filas: number; unidades: number }>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return {
    gm_con_nino: conNino.map(([k]) => k),
    gm_correccion_nino_pct: Object.fromEntries(conNino.map(([k, x]) => [k, (x.bc / x.b - 1) * 100])),
    gm_fuera_base: orden(fuera),
  };
}

function armarResumen(args: {
  filas: FilaModelo[];
  filasBase: FilaModelo[];
  anio: number;
  huellaCargas: string;
  curvasUsadas: ResumenProyeccion["curvas_usadas"];
  desvio: number | null;
  perfiles: ResumenProyeccion["perfiles_apertura"];
  fueraBloque: number;
}): ResumenProyeccion {
  const c = conteosResumen(args.filas, args.anio);
  return {
    filas: args.filasBase.length,
    filas_por_anio: c.filas_por_anio,
    decididas: c.decididas,
    totales: c.totales,
    avisos: c.avisos,
    huella_cargas: args.huellaCargas,
    curvas_usadas: args.curvasUsadas,
    desvio_prueba_anterior_pct: args.desvio,
    perfiles_apertura: args.perfiles,
    fuera_bloque: args.fueraBloque,
    filas_para_revision: c.filas_para_revision,
    version_metodo: VERSION_METODO,
    duracion_ms: null,
  };
}

