import type { FilaFlujoDetalleApi, LlegadaApi, MesFlujoApi, Senal, SubflujoApi } from "../src/lib/flujo/tipos-api";
import type { AgrupacionMarcaFila, MarcaFila } from "../src/lib/marcas/tipos-api";
import { lineaVacia, nodosCaptura, type BorradorLinea, type CatalogoCaptura } from "../src/components/compras/vista-captura";
import type { ContextoHueco } from "../src/components/compras/vista-hueco-compra";
import { AGR_M8, EQ, MARCA_M8, NODO_M8 } from "./compras.fixture";
import { arbolCaptura, marca, tiendasCaptura } from "./compras.captura.pantalla.fixture";
import { filaDenimEjemplo, sumarMes } from "./flujo.fixture";

/**
 * Datos SINTÉTICOS del recorrido «hueco → compra» (ficha 08i): la fila HOMBRE · URBANO · DENIM × VALOR con `k' = dic-26` y el saldo de R-7
 * (ene 300 · feb 200 · mar 0 · abr 700 · may 0 · jun 0 · jul 0 · ago 900, horizonte de 8 meses, `N = 6`); marcas ALFA (RECONOCIDO), GAMA
 * (VALOR, con subflujo en la variante), BETA (VALOR, al barrer) y MIEMBRO (de RECONOCIDO pero miembro del conjunto de GAMA: cuenta para VALOR);
 * la agrupación VIEJA está inactiva. Proveedor «Proveedor Norte». Nada de datos reales.
 */

const uuid = (grupo: string, n: number) => `${grupo}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const HUECO = {
  gama: uuid("f", 40),
  betaValor: uuid("f", 41),
  miembro: uuid("f", 42),
  vieja: uuid("9", 9),
  compraPosible1: uuid("4", 81),
  compraPosible2: uuid("4", 82),
};

export const K_HUECO = "2026-12";
export const FECHA_COMPRA = "2026-12-08";
export const SALDOS_R7 = [300, 200, 0, 700, 0, 0, 0, 900];

const SELLO = "2026-01-01T00:00:00.000Z";
const agr = (id: string, nombre: string, activo = true) => ({ id, codigo: nombre.slice(0, 3), nombre, orden: 1, activo });

export function catalogoHueco(): CatalogoCaptura {
  const valor = agr(AGR_M8.valor, "VALOR");
  const reconocido = agr(AGR_M8.reconocido, "RECONOCIDO");
  const vieja = agr(HUECO.vieja, "VIEJA", false);
  const conAgr = (a: ReturnType<typeof agr>): Partial<MarcaFila> => ({ agrupacion_marca_id: a.id, agrupacion_marca: a });
  const marcas: MarcaFila[] = [
    marca(MARCA_M8.alfa, "ALFA", conAgr(reconocido)),
    marca(HUECO.gama, "GAMA", { ...conAgr(valor), miembros: 1 }),
    marca(HUECO.betaValor, "BETA", { ...conAgr(valor), tratamiento_especial: true, modalidad_tratamiento: "barrido", modalidad_efectiva: "barrido" }),
    marca(HUECO.miembro, "MIEMBRO", { ...conAgr(reconocido), conjunto_marca_id: HUECO.gama, unidad_marca_id: HUECO.gama }),
  ];
  const agrupaciones: AgrupacionMarcaFila[] = [valor, reconocido, vieja].map((a) => ({ ...a, created_at: SELLO, updated_at: SELLO, marcas: 1, marcas_activas: 1 }));
  return { nodos: nodosCaptura(arbolCaptura()), marcas, agrupaciones, tiendas: tiendasCaptura(), conReparto: null };
}

export const contextoDenim = (c: Partial<ContextoHueco> = {}): ContextoHueco => ({
  gml: NODO_M8.urbano,
  agr: AGR_M8.valor,
  eq: null,
  meses: 6,
  saldoVisto: 1200,
  mesVisto: "2027-01",
  volver: "/compras?estado=falta",
  ...c,
  incluyeSinOc: c.incluyeSinOc ?? true,
});

export const contextoCamisa = (c: Partial<ContextoHueco> = {}): ContextoHueco => contextoDenim({ gml: NODO_M8.camisa, eq: EQ.larga, ...c });

const base = filaDenimEjemplo();
const mesBase = base.meses[1];

export const mesesDe = (k: string, saldos: readonly number[], senal?: (s: number) => Senal): MesFlujoApi[] => [
  { ...base.meses[0], periodo: k, saldo: 0, senal: "al_dia" },
  ...saldos.map((s, i) => ({ ...mesBase, periodo: sumarMes(k, i + 1), saldo: s, senal: senal ? senal(s) : s > 0 ? ("falta" as const) : ("al_dia" as const) })),
];

export function llegadaPosible(compraId: string, numero: string, periodo: string, unidades: number, extra: Partial<LlegadaApi> = {}): LlegadaApi {
  return {
    ...base.llegadas[0],
    id: `posible|${compraId}|${periodo}`,
    compra_id: compraId,
    numero,
    proveedor: "Proveedor Norte",
    etapa: "negociacion",
    marca: "GAMA",
    agrupacion_marca: "VALOR",
    agrupacion_marca_id: AGR_M8.valor,
    llegada_esperada: periodo,
    fecha_llegada: periodo,
    unidades,
    pendiente: unidades,
    firme: false,
    estado: "negociacion",
    ...extra,
  };
}

/** El detalle de la fila DENIM × VALOR que devolvería `GET /api/flujo/fila` (las cifras de R-7). */
/** `incluyeSinOc` (08j): el modo con que el servidor calculó la fila; por defecto encendido, como el producto. */
export function detalleHueco(op: { saldos?: readonly number[]; posibles?: Record<string, number>; llegadas?: LlegadaApi[]; ocultas?: boolean; mia?: boolean; subflujos?: SubflujoApi[]; resto?: readonly number[]; incluyeSinOc?: boolean } = {}): FilaFlujoDetalleApi {
  const saldos = op.saldos ?? SALDOS_R7;
  const meses = mesesDe(K_HUECO, saldos);
  const primer = meses.slice(1).find((m) => m.saldo > 0)?.periodo ?? null;
  const tramo = meses.slice(1, 7);
  return {
    ...base,
    agrupacion_marca_id: AGR_M8.valor,
    agrupacion_marca: "VALOR",
    responsable: { perfil_id: uuid("6", 9), nombre: "C2" },
    mia: op.mia ?? true,
    meses,
    resumen: { ...base.resumen, senal: tramo.some((m) => m.saldo > 0) ? "falta" : "al_dia", saldo_n_meses: tramo.reduce((a, m) => a + m.saldo, 0), en_camino: 300, primer_mes_falta: primer },
    subflujos: op.subflujos ?? [],
    resto: op.resto ? { meses: mesesDe(K_HUECO, op.resto) } : null,
    posibles_por_mes: meses.slice(1).map((m) => ({ periodo: m.periodo, unidades: op.posibles?.[m.periodo] ?? 0 })),
    llegadas: op.ocultas ? [] : (op.llegadas ?? []),
    llegadas_ocultas: op.ocultas ?? false,
    avisos: [],
    incluye_sin_oc: op.incluyeSinOc ?? true,
  };
}

/** Un subflujo mínimo (solo lo que lee la referencia del hueco: marca y saldo por mes). */
export function subflujoDe(marcaId: string, nombre: string, saldos: readonly number[]): SubflujoApi {
  return { marca_id: marcaId, marca: nombre, meses: mesesDe(K_HUECO, saldos) } as unknown as SubflujoApi;
}

/** Una línea específica de la fila con una sola entrega. */
export function lineaHueco(c: Partial<BorradorLinea> & { unidades: string; mes: string }): BorradorLinea {
  return { ...lineaVacia(c.mes), tipo: "especifica", nodo: NODO_M8.urbano, quien: "marca", marca: HUECO.gama, ...c };
}
