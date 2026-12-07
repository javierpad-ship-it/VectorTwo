import type { DefinicionApi, FilaPrecioObjetivoApi, ParametrosTeoricosApi, TablaPreciosObjetivoApi } from "../src/lib/precios-objetivo/tipos-api";

/**
 * Datos SINTÉTICOS de la pantalla de precios objetivo (M15, ficha 15): GML de la ficha (HOMBRE · URBANO · DENIM, MUJER · CASUAL ·
 * BLUSAS), agrupaciones de la semilla de M2 y parámetros v1 de Javier. Ids inventados; nada de datos reales de Lukers.
 */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const IDS = {
  hombre: id(1),
  mujer: id(2),
  urbano: id(10),
  casual: id(11),
  denim: id(20),
  blusas: id(21),
  polo: id(22),
  gmlDenim: id(30),
  gmlBlusas: id(31),
  gmlPolo: id(32),
  ultraLow: id(40),
  reconocido: id(41),
  defDenimReconocido: id(50),
  defBlusasReconocido: id(51),
  defBlusasUltra: id(52),
  defPolo: id(53),
};

export const PARAMETROS_V1: ParametrosTeoricosApi = {
  version: 1,
  factor_peru: 1,
  factor_panama: 1.25,
  factor_usa: 1.35,
  factor_europa: 1.3,
  factor_asia: 1.3,
  tipo_cambio_usd: 3.5,
  tipo_cambio_eur: 4.1,
  igv_pct: 18,
  nota: "Valores de Javier (2026-12-05)",
  usuario_nombre: "Sistema",
  created_at: "2026-12-05T15:00:00.000000+00:00",
};

const definicion = (n: string, d: Partial<DefinicionApi>): DefinicionApi => ({
  id: n,
  pvp_maximo: 99.9,
  pvp_minimo: 49.9,
  marcaje: 2.5,
  nota: null,
  activo: true,
  revision: 1,
  updated_at: "2026-12-06T10:00:00.000000+00:00",
  updated_by_nombre: "Planner P",
  ...d,
});

const fila = (gml: string, genero: string, mundo: string, linea: string, agrupacion: string, f: Partial<FilaPrecioObjetivoApi>): FilaPrecioObjetivoApi => ({
  gml_id: gml,
  genero_id: genero,
  mundo_id: mundo,
  linea_id: linea,
  agrupacion_marca_id: agrupacion,
  vigente: true,
  en_plan: false,
  definicion: null,
  ...f,
});

/** Cinco combinaciones: definida del plan, sin definir del plan, quitada del plan, definida con marcaje de tres decimales y una fuera de vigencia. */
export function tablaEjemplo(plan = true): TablaPreciosObjetivoApi {
  return {
    parametros: PARAMETROS_V1,
    catalogos: {
      generos: [
        { id: IDS.mujer, codigo: "MUJER", nombre: "MUJER", activo: true },
        { id: IDS.hombre, codigo: "HOMBRE", nombre: "HOMBRE", activo: true },
      ],
      mundos: [
        { id: IDS.urbano, codigo: "URBANO", nombre: "URBANO", activo: true },
        { id: IDS.casual, codigo: "CASUAL", nombre: "CASUAL", activo: true },
      ],
      lineas: [
        { id: IDS.denim, codigo: "DENIM", nombre: "DENIM", activo: true },
        { id: IDS.blusas, codigo: "BLUSAS", nombre: "BLUSAS", activo: true },
        { id: IDS.polo, codigo: "POLO", nombre: "POLO", activo: false },
      ],
      agrupaciones: [
        { id: IDS.reconocido, codigo: "RECONOCIDO", nombre: "RECONOCIDO", activo: true, orden: 4 },
        { id: IDS.ultraLow, codigo: "ULTRA_LOW", nombre: "ULTRA LOW", activo: true, orden: 1 },
      ],
    },
    filas: [
      fila(IDS.gmlDenim, IDS.hombre, IDS.urbano, IDS.denim, IDS.reconocido, { en_plan: plan, definicion: definicion(IDS.defDenimReconocido, {}) }),
      fila(IDS.gmlDenim, IDS.hombre, IDS.urbano, IDS.denim, IDS.ultraLow, { en_plan: plan }),
      fila(IDS.gmlBlusas, IDS.mujer, IDS.casual, IDS.blusas, IDS.reconocido, {
        en_plan: plan,
        definicion: definicion(IDS.defBlusasReconocido, { pvp_maximo: 129.9, pvp_minimo: 39.9, marcaje: 2.6, activo: false, revision: 3, nota: "solo outlet" }),
      }),
      fila(IDS.gmlBlusas, IDS.mujer, IDS.casual, IDS.blusas, IDS.ultraLow, { definicion: definicion(IDS.defBlusasUltra, { marcaje: 2.569, revision: 2 }) }),
      fila(IDS.gmlPolo, IDS.hombre, IDS.urbano, IDS.polo, IDS.reconocido, { vigente: false, definicion: definicion(IDS.defPolo, { pvp_maximo: 79.9, pvp_minimo: 59.9 }) }),
    ],
    plan: plan ? { proyeccion_id: id(90), anio: 2026, horizonte: { desde: "2026-12", hasta: "2027-11" } } : null,
    totales: { combinaciones: 2_950, definidas: 2, sin_definir: 2_948, en_plan_sin_definir: plan ? 2 : 0, no_vigentes: 1 },
  };
}
