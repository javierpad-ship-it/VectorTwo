import { calcularNecesidad, type EntradaNecesidad, type ParametrosNecesidad, type ResultadoNecesidad } from "@/lib/necesidades/calculo";
import type { CatalogoNecesidadesApi, Dispersa, FilaEntradaApi, GrupoNecesidades, Mes } from "@/lib/necesidades/tipos-api";
import type { LlegadaApi } from "@/lib/flujo/tipos-api";

/**
 * Fixtures del lote E2 de Necesidades (panel y Excel; ficha 08l, §4.6 y §4.7). Se apoyan en los de `necesidades.ts` (F-A … F-L) y les dan la
 * forma de `FilaEntradaApi`. Nombres y cifras inventados: ninguno es un dato de Lukers. Algunos nombres empiezan con `=`, `+`, `-` o `@` a
 * propósito, para probar que el Excel los neutraliza.
 */

export const MESES_E2: Mes[] = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08", "2027-09"];
export const EXTRA_E2: [Mes, Mes, Mes] = ["2027-10", "2027-11", "2027-12"];
export const K_PRIMA_E2: Mes = "2026-12";

export const CATALOGO_E2: CatalogoNecesidadesApi = {
  generos: [
    { id: "00000000-0000-4000-8000-0000000e0001", nombre: "HOMBRE" },
    { id: "00000000-0000-4000-8000-0000000e0002", nombre: "MUJER" },
  ],
  mundos: [
    { id: "00000000-0000-4000-8000-0000000e0011", nombre: "URBANO" },
    { id: "00000000-0000-4000-8000-0000000e0012", nombre: "@PLAYA" },
  ],
  lineas: [
    { id: "00000000-0000-4000-8000-0000000e0021", nombre: "DENIM" },
    { id: "00000000-0000-4000-8000-0000000e0022", nombre: '=HYPERLINK("http://ejemplo.invalido","clic")' },
    { id: "00000000-0000-4000-8000-0000000e0023", nombre: "POLO" },
  ],
  agrupaciones: [
    { id: "00000000-0000-4000-8000-0000000e0031", nombre: "RECONOCIDO" },
    { id: "00000000-0000-4000-8000-0000000e0032", nombre: "+PREMIUM*" },
  ],
  equivalencias: [
    { id: "00000000-0000-4000-8000-0000000e0041", nombre: "MANGA LARGA" },
    { id: "00000000-0000-4000-8000-0000000e0042", nombre: "-MANGA CORTA" },
  ],
};

const GML = (k: number) => `00000000-0000-4000-8000-0000000e1${String(k).padStart(3, "0")}`;

/** Un arreglo a serie dispersa (solo lo distinto de 0). */
export const dispersa = (xs: readonly number[] | undefined): Dispersa => (xs ?? []).flatMap((u, i) => (u !== 0 ? [[i, u] as [number, number]] : []));

/** Una fila de la API con las entradas de `calcularNecesidad`: las llegadas van como «con OC»; `posibles` es aparte (sin OC). */
export function filaE2(
  k: number,
  e: EntradaNecesidad,
  op: { posibles?: number[]; g?: number; m?: number; l?: number; a?: number; eqs?: number[]; grupo?: GrupoNecesidades; sin_decidir?: number[]; decision?: FilaEntradaApi["decision"] } = {},
): FilaEntradaApi {
  const gml = GML(k);
  const a = op.a ?? 0;
  return {
    clave: `${gml}|${CATALOGO_E2.agrupaciones[a].id}`,
    gml_id: gml,
    agrupacion_marca_id: CATALOGO_E2.agrupaciones[a].id as string,
    g: op.g ?? 0,
    m: op.m ?? 0,
    l: op.l ?? 0,
    a,
    ...(op.eqs ? { eqs: op.eqs } : {}),
    grupo: op.grupo ?? "hombre",
    decision: op.decision ?? { 2027: { estado: "decidida", venta_anio: e.venta.reduce((s, x) => s + x, 0) } },
    stock_ini: e.stock_ini,
    venta: [...e.venta],
    venta_extra: [...e.venta_extra] as [number, number, number],
    con_oc: dispersa(e.llegadas),
    posibles: dispersa(op.posibles),
    reposicion_ic: dispersa(e.reposicion_ic),
    ...(op.sin_decidir ? { sin_decidir: op.sin_decidir } : {}),
  };
}

/** La entrada de `calcularNecesidad` de una fila (lo mismo que hace `entradaDeFila` de la vista). */
export function entradaDeFilaE2(f: FilaEntradaApi, incluyeSinOc: boolean, ajuste?: readonly number[]): EntradaNecesidad {
  const n = f.venta.length;
  const exp = (d: Dispersa) => {
    const x = Array.from({ length: n }, () => 0);
    for (const [i, u] of d) if (i < n) x[i] += u;
    return x;
  };
  const conOc = exp(f.con_oc);
  const pos = exp(f.posibles);
  return {
    stock_ini: f.stock_ini,
    llegadas: conOc.map((x, i) => x + (incluyeSinOc ? pos[i] : 0)),
    reposicion_ic: exp(f.reposicion_ic),
    venta: f.venta,
    venta_extra: f.venta_extra,
    ...(ajuste ? { ajuste } : {}),
  };
}

export const calcularFilaE2 = (f: FilaEntradaApi, p: ParametrosNecesidad, incluyeSinOc: boolean, ajuste?: readonly number[]): ResultadoNecesidad =>
  calcularNecesidad(entradaDeFilaE2(f, incluyeSinOc, ajuste), p);

/** Una llegada sintética de `GET /api/flujo/llegadas`. */
export function llegadaE2(f: Pick<FilaEntradaApi, "gml_id" | "agrupacion_marca_id">, op: Partial<LlegadaApi> & { numero: string; unidades: number; llegada_esperada: Mes }): LlegadaApi {
  return {
    id: `ll-${op.numero}-${op.llegada_esperada}`,
    compra_id: `c-${op.numero}`,
    numero_oc: null,
    proveedor: "PROVEEDOR UNO",
    etapa: "oc_emitida",
    linea_id: "l1",
    entrega_id: "e1",
    tipo: "especifica",
    marca: "MARCA UNO",
    agrupacion_marca: "RECONOCIDO",
    gml: "HOMBRE · URBANO · DENIM",
    equivalencia: null,
    equivalencia_id: null,
    tallas: "S-M-L",
    fecha_llegada: op.llegada_esperada,
    fecha_llegada_dia: null,
    pendiente: op.unidades,
    firme: true,
    estado: "oc_sin_embarque",
    embarque: null,
    paquete: null,
    vencida: false,
    fuera_horizonte: false,
    recibida: null,
    ...op,
    gml_id: f.gml_id,
    agrupacion_marca_id: f.agrupacion_marca_id,
  };
}
