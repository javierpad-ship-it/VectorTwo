import type { AgrupacionLaminaApi, CifrasAnioApi, LaminaDetalleApi, LaminaResumenApi, MesaApi, OpcionesMesaApi, ParametrosMotorMesa, TiendaLaminaApi } from "@/lib/mesa/tipos-api";

/**
 * Fixture SINTÉTICO de la pantalla de la mesa (ficha 07j, §6.1 casos A a C): tiendas T1–T5 (T4 la nueva, T5 la apertura), GML G1, agrupaciones
 * Premium / Reconocido / Valor / Mid Value / Ultra Low, marcas Alfa y Beta. Todas las cifras son inventadas.
 */

export const Y = 2026;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ID = {
  T1: id(1),
  T2: id(2),
  T3: id(3),
  T4: id(4),
  T5: id(5),
  T6: id(6),
  G1: id(11),
  Ga: id(12),
  Gb: id(13),
  PREMIUM: id(21),
  RECONOCIDO: id(22),
  VALOR: id(23),
  MID: id(24),
  ULTRA: id(25),
  CORRIDA: id(31),
  CORRIDA_PROTO: id(32),
  PROY: id(41),
  PROY2: id(42),
  MUNDO_URB: id(51),
  MUNDO_RI: id(52),
  PERFIL_A: id(61),
  PERFIL_B: id(62),
} as const;

export const PARAMETROS: ParametrosMotorMesa = {
  K: 500,
  k: 150,
  K_resto: 300,
  ritmo_min: 0.25,
  ritmo_max: 6,
  mes_inicio_ritmo: 7,
  ts_ambito: "red",
  umbral_anualizar: 100,
  ventana_anualizar: "temporada",
  peso_anualizar: "red_gml",
  anualizar_cierre: false,
  meses_verano: [1, 6],
  corr_inv: { fuente: "motor" },
  corr_inv_en_cierre: false,
  meses_ventana_corta: 2,
  ritmo_nueva: "resto_red",
  redondeo: "mitad_arriba",
  umbral_otras: { adultos: 300, infantil: 500 },
};

function tienda(tid: string, codigo: string, historia: (number | null)[], cierre: number, siguiente: number, extra: Partial<TiendaLaminaApi> = {}): TiendaLaminaApi {
  return {
    tienda_id: tid,
    codigo,
    nombre: `Tienda ${codigo}`,
    tratamiento_y: "antigua",
    historia,
    vs_mismo_periodo: 0.1,
    margen: 0.45,
    cierre: { propuesto: cierre, ajustado: null, final: cierre },
    siguiente: { propuesto: siguiente, ajustado: null, final: siguiente, vs_cierre: null, vs_anterior: null },
    cierra_en_y: false,
    avisos: [],
    ...extra,
  };
}

/** Caso A: tiendas actuales L1 cierre 2 577 · 2027 2 497; T5 (la apertura) 300 de Vector2. */
export const TIENDAS_L1: TiendaLaminaApi[] = [
  tienda(ID.T1, "T1", [1000, 1100, 1200, 1150], 1366, 1297),
  tienda(ID.T2, "T2", [500, 550, 600, 500], 588, 528, { vs_mismo_periodo: -0.2 }),
  tienda(ID.T3, "T3", [100, 110, 120, 120], 142, 168, { vs_mismo_periodo: 0 }),
  tienda(ID.T4, "T4", [null, null, 60, 400], 481, 504, { tratamiento_y: "nueva", vs_mismo_periodo: null }),
];

function cifras(c: Partial<CifrasAnioApi>): CifrasAnioApi {
  return { claudio: null, claudio_sin_ajustes: null, vector2: null, luis: null, luis_nota: null, base_pct: null, base_pct_anterior: null, aprobado: null, fuente_aprobada: null, ...c };
}

function agrupacion(aid: string, nombre: string, ventaY: number, mixBase: number, unidades: number, extra: Partial<AgrupacionLaminaApi> = {}): AgrupacionLaminaApi {
  return {
    agrupacion_marca_id: aid,
    nombre,
    venta: [ventaY, ventaY, ventaY],
    pct: [mixBase, mixBase, mixBase],
    pp: 0,
    mix_base: mixBase,
    mix: mixBase,
    fijada: false,
    unidades_siguiente: unidades,
    origen_mix: "vivo",
    stock_hoy: null,
    llegadas_dic: null,
    llegadas_siguiente: null,
    cobertura: null,
    detalle: null,
    ...extra,
  };
}

/** Caso C: venta de 2026 ene–nov 0 / 200 / 300 / 1 500 / 0 ⇒ mix base 0 / 10 / 15 / 75 / 0 %; con 2 797 u: 0 / 280 / 419 / 2 098 / 0. */
export const AGRUPACIONES_L1: AgrupacionLaminaApi[] = [
  agrupacion(ID.PREMIUM, "Premium", 0, 0, 0),
  agrupacion(ID.RECONOCIDO, "Reconocido", 200, 10, 280),
  agrupacion(ID.VALOR, "Valor", 300, 15, 419),
  agrupacion(ID.MID, "Mid Value", 1500, 75, 2098),
  agrupacion(ID.ULTRA, "Ultra Low", 0, 0, 0),
];

export function resumen(extra: Partial<LaminaResumenApi> = {}): LaminaResumenApi {
  return {
    id: "h-urbano-polos",
    titulo: "Polos urbanos",
    grupo: "hombre",
    genero: "Hombre",
    mundo: "Urbano",
    mundo_id: ID.MUNDO_URB,
    es_otras: false,
    cierre: cifras({ claudio: 2577, claudio_sin_ajustes: 2577, vector2: 2500, base_pct: 1980 }),
    siguiente: cifras({ claudio: 2497, claudio_sin_ajustes: 2497, vector2: 2400, base_pct: 2577, base_pct_anterior: 1980 }),
    aperturas: [{ tienda_id: ID.T5, codigo: "T5", nombre: "Tienda Cinco", abre: "2027-06-15", vector2: 300, ajustado: null, final: 300, aprobado: null }],
    orden_volumen: 2497,
    estado: "pendiente",
    escritura: "sin_escribir",
    version: 0,
    tiene_luis: false,
    gml_nombres: ["URBANO · POLOS"],
    avisos: [],
    ...extra,
  };
}

export function detalle(extra: Partial<LaminaDetalleApi> = {}): LaminaDetalleApi {
  return {
    ...resumen(),
    anio: Y,
    solo_lectura: false,
    gml: [{ id: ID.G1, nombre: "URBANO · POLOS", rol: "propio", destino_gml_id: null, activo: true, temporada_motor: "todo_el_ano" }],
    nota_lamina: null,
    tiendas: TIENDAS_L1.map((t) => ({ ...t, cierre: { ...t.cierre }, siguiente: { ...t.siguiente } })),
    tiendas_que_cierran: [],
    totales: { actuales: { cierre: 2577, siguiente: 2497 }, aperturas: 300, total: { cierre: 2577, siguiente: 2797 } },
    agrupaciones: AGRUPACIONES_L1.map((a) => ({ ...a })),
    total_vigente_siguiente: { valor: 2797, rotulo: "Claudio con ajustes + Tienda Cinco" },
    venta_por_gml: null,
    mix_por_gml: null,
    mix_normalizado: false,
    stock: null,
    grupos_gmle: null,
    luis: null,
    decision: null,
    aprobacion_vigente: null,
    corrida: { id: ID.CORRIDA, k_prima: "2026-11", origen: "motor", parametros: PARAMETROS, vigente: true, de_la_foto: false },
    corrida_guardado: { id: ID.CORRIDA, k_prima: "2026-11", es_la_mostrada: true },
    comparacion: null,
    proyeccion: { id: ID.PROY, nombre: "Proyección 2026 en trabajo", calculado_at: "2026-11-30T15:00:00Z" },
    como_se_proyecta: ["Ritmo de julio a noviembre de 2026 frente a julio a noviembre de 2025."],
    puede_editar: true,
    ...extra,
  };
}

/** L1 aprobada (v1, Claudio / Claudio) con mix de la foto (Valor 20 % fijado). */
export function detalleAprobada(extra: Partial<LaminaDetalleApi> = {}): LaminaDetalleApi {
  const base = detalle();
  return detalle({
    estado: "aprobada",
    version: 1,
    cierre: { ...base.cierre, aprobado: 2577, fuente_aprobada: "claudio" },
    siguiente: { ...base.siguiente, aprobado: 2497, fuente_aprobada: "claudio" },
    agrupaciones: base.agrupaciones.map((a) => ({
      ...a,
      origen_mix: "foto" as const,
      ...(a.agrupacion_marca_id === ID.VALOR ? { mix: 20, fijada: true, unidades_siguiente: 560 } : {}),
      ...(a.agrupacion_marca_id === ID.RECONOCIDO ? { mix: 9.411764, unidades_siguiente: 263 } : {}),
      ...(a.agrupacion_marca_id === ID.MID ? { mix: 70.588235, unidades_siguiente: 1974 } : {}),
    })),
    decision: { version: 1, tipo: "aprobacion", origen: "mesa", importada: false, por: "Planner A", rol: "planner", at: "2026-12-01T15:00:00Z", fecha_origen: null, nota: null, corrida_id: ID.CORRIDA, tiendas: { cierre: {}, siguiente: {} }, mix: { [ID.VALOR]: 20 }, eqmix: {} },
    aprobacion_vigente: {
      version: 1,
      origen: "mesa",
      importada: false,
      por: "Planner A",
      rol: "planner",
      at: "2026-12-01T15:00:00Z",
      fecha_origen: null,
      corrida_id: ID.CORRIDA,
      cierre: { fuente: "claudio", valor: 2577 },
      siguiente: { fuente: "claudio", tiendas: 2497, aperturas: 300, valor: 2797 },
    },
    corrida: { id: ID.CORRIDA, k_prima: "2026-11", origen: "motor", parametros: PARAMETROS, vigente: true, de_la_foto: true },
    ...extra,
  });
}

export function lista(): LaminaResumenApi[] {
  return [
    resumen(),
    resumen({ id: "h-ri-camisas", titulo: "Camisas RI", mundo: "RI", mundo_id: ID.MUNDO_RI, estado: "aprobada", version: 2, orden_volumen: 1800, tiene_luis: true, gml_nombres: ["RI · CAMISAS"] }),
    resumen({ id: "h-urbano-jeans", titulo: "Jeans", mundo: "Urbano", mundo_id: ID.MUNDO_URB, estado: "con_ajustes", version: 1, orden_volumen: 900, gml_nombres: ["URBANO · DENIM ALFA"] }),
    resumen({ id: "h-otras", titulo: "Otras líneas menores", mundo: null, mundo_id: null, es_otras: true, orden_volumen: 100, gml_nombres: ["NIÑAS · BETA"] }),
  ];
}

export function mesa(extra: Partial<MesaApi> = {}): MesaApi {
  return {
    anio: Y,
    solo_lectura: false,
    kpis: { aprobadas: 1, total: 4, siguiente: { claudio: [12000, 1200], vector2: [11500, 1100], aprobado: [1800, 150] } },
    laminas: lista(),
    mundos: [
      { id: ID.MUNDO_RI, nombre: "RI" },
      { id: ID.MUNDO_URB, nombre: "Urbano" },
    ],
    corrida: { id: ID.CORRIDA, k_prima: "2026-11", vigente: true, origen: "motor" },
    proyeccion: { id: ID.PROY, nombre: "Proyección 2026 en trabajo", calculado_at: "2026-11-30T15:00:00Z" },
    ...extra,
  };
}

export function opciones(extra: Partial<OpcionesMesaApi> = {}): OpcionesMesaApi {
  const corrida = {
    id: ID.CORRIDA,
    anio: Y,
    k_prima: "2026-11",
    origen: "motor" as const,
    version_motor: 1,
    parametros: PARAMETROS,
    huella: "a".repeat(32),
    huella_cargas: "b".repeat(32),
    resumen: { totales: { hombre: { cierre: 13000, siguiente: 12000 } }, avisos: {}, duracion_ms: 900, historia_incompleta: false, corr_inv: null, valores: 40 },
    usuario_nombre: "Admin A",
    created_at: "2026-12-02T14:00:00Z",
    vigente: true,
    archivo_prototipo: null,
  };
  return {
    anio: Y,
    anios: [Y],
    solo_lectura: false,
    k_prima: "2026-11",
    corrida_vigente: corrida,
    mes_nuevo: false,
    corridas: [
      corrida,
      { ...corrida, id: ID.CORRIDA_PROTO, origen: "prototipo", version_motor: 0, parametros: null, vigente: false, usuario_nombre: "Admin A", archivo_prototipo: { nombre: "datos.json", corte: "2026-11-12" } },
    ],
    proyecciones: [{ id: ID.PROY, nombre: "Proyección 2026 en trabajo", calculado_at: "2026-11-30T15:00:00Z", updated_at: "2026-11-30T15:00:00Z" }],
    grupos: [{ grupo: "hombre", nombre: "Hombre", mundos: [] }],
    aperturas: [{ tienda_id: ID.T5, codigo: "T5", nombre: "Tienda Cinco", abre: "2027-06-15" }],
    parametros_vigentes: PARAMETROS,
    version_motor: 1,
    puede_cambiar_parametros: false,
    puede_sobrescribir_ajeno: false,
    avisos: [],
    gml_sin_lamina: [],
    ...extra,
  };
}
