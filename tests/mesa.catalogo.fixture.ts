/* Caso sintético de E1c (ficha «Láminas desde Vector2», §6.1). Cifras INVENTADAS, con la forma real de los datos. Sin base ni reloj. */
import type { GmlCatalogo, LaminaCatalogo } from "@/lib/mesa/laminas";

export const GEN = { H: "gen-h", M: "gen-m", NINAS: "gen-ninas", OTROS: "gen-otros" } as const;
export const CODIGO_GENERO = new Map<string, string>([
  [GEN.H, "H"],
  [GEN.M, "M"],
  [GEN.NINAS, "NINAS"],
  [GEN.OTROS, "OTROS"],
]);
export const MUNDO = {
  U: { id: "mun-u", codigo: "URBANO", nombre: "URBANO" },
  R: { id: "mun-r", codigo: "RETRO", nombre: "RETRO" },
  RI: { id: "mun-ri", codigo: "RI", nombre: "ROPA INTERIOR" },
} as const;

const g = (gml_id: string, genero_id: string, mundo: { id: string; codigo: string; nombre: string }, linea: string, venta_anterior: number, venta_anio: number): GmlCatalogo => ({
  gml_id,
  genero_id,
  mundo_id: mundo.id,
  nombre: `${mundo.nombre} · ${linea}`,
  mundo: { codigo: mundo.codigo, nombre: mundo.nombre },
  linea: { nombre: linea },
  venta_anterior,
  venta_anio,
});

/** GML del alcance: 900, 500, 499 (crece a 600), 120 (crece a 520, la prueba lo desmarca), 300 (499 en Y: a Otras), 0 (filas en proyección) y 800 de OTROS. */
export const G = {
  POLOS: g("g01", GEN.H, MUNDO.U, "POLOS", 900, 700),
  JEANS: g("g02", GEN.H, MUNDO.U, "JEAN DENIM", 500, 100),
  CASACAS: g("g03", GEN.H, MUNDO.R, "CASACAS", 499, 600),
  SHORTS: g("g04", GEN.H, MUNDO.U, "SHORTS", 120, 520),
  BERMUDAS: g("g05", GEN.H, MUNDO.R, "BERMUDAS", 300, 499),
  PIJ_RI: g("g06", GEN.M, MUNDO.RI, "PIJAMAS", 700, 400),
  PIJ_U: g("g07", GEN.M, MUNDO.U, "PIJAMAS", 40, 10),
  NINAS_POLOS: g("g08", GEN.NINAS, MUNDO.U, "POLOS", 650, 200),
  NUEVO: g("g09", GEN.H, MUNDO.U, "CHALECOS", 0, 0),
  OTROS: g("g10", GEN.OTROS, MUNDO.U, "VARIOS", 800, 300),
  CHICO: g("g11", GEN.H, MUNDO.U, "GORROS", 50, 20),
} as const;

export const ALCANCE: GmlCatalogo[] = Object.values(G);

const lam = (id: string, genero_id: string, mundo_id: string | null, titulo: string, es_otras: boolean, extra: Partial<LaminaCatalogo> = {}): LaminaCatalogo => ({
  id,
  genero_id,
  mundo_id,
  titulo,
  es_otras,
  activo: true,
  origen: "mesa",
  nota: null,
  ...extra,
});

/** Láminas previas: la `h-otras` de E1b, sin versiones, con dos de esos GML (JEANS ≥ umbral y CHICO). */
export function laminasPrevias(): { laminas: LaminaCatalogo[]; vinculos: { id: string; lamina_id: string; gml_id: string }[] } {
  return {
    laminas: [lam("h-otras", GEN.H, null, "Otras líneas menores", true)],
    vinculos: [
      { id: "v1", lamina_id: "h-otras", gml_id: G.JEANS.gml_id },
      { id: "v2", lamina_id: "h-otras", gml_id: G.CHICO.gml_id },
    ],
  };
}
export { lam };
