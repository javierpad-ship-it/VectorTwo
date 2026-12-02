import type { TiendaMaestro } from "@/lib/curvas/tipos";
import type { TemporadaGml, TiendaMotor, VentaCubetas, VentaTiendaMotor } from "@/lib/mesa/motor";
import type { TiendasPorAnio, ValorTienda } from "@/lib/mesa/tipos-api";

/**
 * Caso sintético de la ficha 07j (§6.1). Todas las cifras son inventadas: tiendas T1–T5 y un CD, GML G1 y G5 (y Ga/Gb en la lámina L2),
 * agrupaciones Premium, Reconocido, Valor, Mid Value y Ultra Low. `Y = 2026`, `k'` = noviembre.
 */

export const Y = 2026;
export const K_PRIMA = 11;

export const T1 = "00000000-0000-4000-8000-0000000000a1";
export const T2 = "00000000-0000-4000-8000-0000000000a2";
export const T3 = "00000000-0000-4000-8000-0000000000a3";
export const T4 = "00000000-0000-4000-8000-0000000000a4";
export const T5 = "00000000-0000-4000-8000-0000000000a5";
export const CD = "00000000-0000-4000-8000-0000000000cd";

export const G1 = "00000000-0000-4000-8000-0000000000b1";
export const G5 = "00000000-0000-4000-8000-0000000000b5";
export const GA = "00000000-0000-4000-8000-0000000000ba";
export const GB = "00000000-0000-4000-8000-0000000000bb";

export const PREMIUM = "00000000-0000-4000-8000-0000000000c1";
export const RECONOCIDO = "00000000-0000-4000-8000-0000000000c2";
export const VALOR = "00000000-0000-4000-8000-0000000000c3";
export const MID = "00000000-0000-4000-8000-0000000000c4";
export const ULTRA = "00000000-0000-4000-8000-0000000000c5";
export const AGRUPACIONES = [PREMIUM, RECONOCIDO, VALOR, MID, ULTRA];

const tienda = (id: string, codigo: string, abre: string | null, cierra: string | null = null, tipo = "Tienda"): TiendaMaestro => ({
  id,
  codigo,
  nombre: `Tienda ${codigo}`,
  tipo,
  activo: true,
  fecha_apertura: abre,
  fecha_cierre: cierra,
});

/** Maestro de tiendas: T1–T3 antiguas, T4 abrió el 2025-11-20 (la «R511»), T5 abre el 2027-06-15 (la «Benavides»), un CD. */
export const TIENDAS: TiendaMaestro[] = [
  tienda(T1, "T1", "2015-03-01"),
  tienda(T2, "T2", "2016-05-01"),
  tienda(T3, "T3", "2018-08-01"),
  tienda(T4, "T4", "2025-11-20"),
  tienda(T5, "T5", "2027-06-15"),
  tienda(CD, "CD", "2010-01-01", null, "Centro de Distribución"),
];

export const TIENDAS_MOTOR: TiendaMotor[] = [
  { id: T1, codigo: "T1", tratamiento: "antigua", cierra_en_y: false, fecha_apertura: "2015-03-01", fecha_cierre: null },
  { id: T2, codigo: "T2", tratamiento: "antigua", cierra_en_y: false, fecha_apertura: "2016-05-01", fecha_cierre: null },
  { id: T3, codigo: "T3", tratamiento: "antigua", cierra_en_y: false, fecha_apertura: "2018-08-01", fecha_cierre: null },
  { id: T4, codigo: "T4", tratamiento: "nueva", cierra_en_y: false, fecha_apertura: "2025-11-20", fecha_cierre: null },
];

export const TIENDAS_POR_ANIO: TiendasPorAnio = { cierre: [T1, T2, T3, T4], siguiente: [T1, T2, T3, T4], aperturas: [T5] };

const venta = (u: VentaTiendaMotor["u"], stock = 1000): VentaTiendaMotor => ({ u, soles: 0, costo: 0, stock });

/**
 * Caso A: cubetas de G1 (todo el año) por tienda y de G5 (solo T1, misma temporada).
 * `W` = jul–nov, `C` = oct–nov, `R25` = dic 25, `I25` = ene–nov 25, `A` = ene–nov 26.
 */
export function cubetasCasoA(): VentaCubetas {
  const g1 = new Map<string, VentaTiendaMotor>([
    [T1, venta({ y25: 1200, H25: 500, W25: 500, R25: 200, I25: 1000, C25: 220, H26: 600, W26: 550, C26: 230, A: 1150 })],
    [T2, venta({ y25: 600, H25: 250, W25: 250, R25: 100, I25: 500, C25: 110, H26: 300, W26: 200, C26: 90, A: 500 })],
    [T3, venta({ y25: 120, H25: 50, W25: 50, R25: 20, I25: 100, C25: 22, H26: 50, W26: 70, C26: 30, A: 120 })],
    [T4, venta({ y25: 30, I25: 10, C25: 10, R25: 20, H26: 190, W26: 210, C26: 90, A: 400 })],
  ]);
  const g5 = new Map<string, VentaTiendaMotor>([[T1, venta({ y25: 500, H25: 200, W25: 200, R25: 60, I25: 440, C25: 80, H26: 200, W26: 180, C26: 70, A: 380 })]]);
  return new Map([
    [G1, g1],
    [G5, g5],
  ]);
}

export const TEMPORADAS_CASO_A = new Map<string, TemporadaGml>([
  [G1, { temporada: "todo_el_ano", pct_minoritaria: 0, genero_id: "gen-h" }],
  [G5, { temporada: "todo_el_ano", pct_minoritaria: 0, genero_id: "gen-h" }],
]);

/** Un valor del motor para las pruebas de cifras (solo lo que usan). */
export function valor(gml: string, tiendaId: string, cierre: number | null, siguiente: number | null, historia: (number | null)[] = [null, null, 0, 0]): ValorTienda {
  return {
    gml_id: gml,
    tienda_id: tiendaId,
    tratamiento: tiendaId === T4 ? "nueva" : "antigua",
    temporada: "todo_el_ano",
    historia,
    real_corte: historia[3] ?? null,
    mismo_periodo_ant: null,
    ritmo: null,
    ritmo_siguiente: null,
    cierre,
    siguiente,
    venta_soles: null,
    costo: null,
    avisos: [],
  };
}

/** Valores de L1 = G1 del caso A (lo que da el motor). */
export const VALORES_L1: ValorTienda[] = [
  valor(G1, T1, 1366, 1297, [null, null, 1200, 1150]),
  valor(G1, T2, 588, 528, [null, null, 600, 500]),
  valor(G1, T3, 142, 168, [null, null, 120, 120]),
  valor(G1, T4, 481, 504, [null, null, 30, 400]),
];
