import type { LaminaPlanApi, LoteMesaApi, PlanEscrituraApi } from "@/lib/mesa/tipos-api";
import { ID } from "./mesa.pantalla.fixture";

/** Ficha 07j E2 · vista previa de escritura sintética (cifras inventadas; tiendas T1–T5, R512 = T5 «Tienda Cinco»). */
const uuid = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
export const DEC = { L1: uuid(1), L2: uuid(2), L3: uuid(3), L4: uuid(4), L5: uuid(5), L6: uuid(6), L7: uuid(7) } as const;
export const GML = { A: uuid(11), B: uuid(12), C: uuid(13), D: uuid(14) } as const;

export function laminaPlan(extra: Partial<LaminaPlanApi> = {}): LaminaPlanApi {
  return {
    lamina_id: "h-urbano-polos",
    titulo: "Polos urbanos",
    clase: "nueva",
    decision_id: DEC.L1,
    version: 2,
    escrita_con_version: null,
    rechazo: null,
    avisos: [],
    bloques: [
      { clave: "2026:base", anio: 2026, tienda_id: null, apertura: false, total: 2400, antes: 2350, despues: 2400, escribe: true },
      { clave: "2027:base", anio: 2027, tienda_id: null, apertura: false, total: 2500, antes: 2400, despues: 2500, escribe: true },
      { clave: `2027:${ID.T5}`, anio: 2027, tienda_id: ID.T5, apertura: true, total: 150, antes: 120, despues: 150, escribe: true },
    ],
    registros_a_escribir: 24,
    filas_distintas: 24,
    manual: { propias: 0, mesa_copiada: 0, ajenas: [] },
    omitida_manual_ajeno: false,
    valor_siguiente: 2650,
    huella: "h1",
    ...extra,
  };
}

export function plan(extra: Partial<PlanEscrituraApi> = {}): PlanEscrituraApi {
  const laminas: LaminaPlanApi[] = [
    laminaPlan(),
    laminaPlan({ lamina_id: "h-ri-camisas", titulo: "Camisas RI", clase: "cambiada", decision_id: DEC.L2, version: 3, escrita_con_version: 2, manual: { propias: 2, mesa_copiada: 0, ajenas: [] }, avisos: ["mix_sin_fila"] }),
    laminaPlan({
      lamina_id: "h-urbano-jeans",
      titulo: "Jeans",
      decision_id: DEC.L3,
      manual: { propias: 0, mesa_copiada: 0, ajenas: [{ nombre: "Planner B", filas: 3, unidades: 41 }] },
    }),
    laminaPlan({ lamina_id: "h-ya-escrita", titulo: "Shorts", clase: "sin_cambios", decision_id: DEC.L4, escrita_con_version: 2, registros_a_escribir: 0, filas_distintas: 0 }),
    laminaPlan({ lamina_id: "h-deriva", titulo: "Casacas", clase: "deriva", decision_id: DEC.L5, escrita_con_version: 2, registros_a_escribir: 5, filas_distintas: 5 }),
    laminaPlan({ lamina_id: "h-adoptable", titulo: "Bermudas", clase: "adoptable", decision_id: DEC.L6, registros_a_escribir: 0, filas_distintas: 0 }),
    laminaPlan({
      lamina_id: "h-otras",
      titulo: "Otras líneas menores",
      clase: "rechazada",
      decision_id: DEC.L7,
      rechazo: { codigo: "lamina_por_resolver", mensaje: "mezcla GML de dos mundos sin resolver: divídela o marca el GML mal clasificado antes de escribirla." },
    }),
    laminaPlan({
      lamina_id: "h-v2",
      titulo: "Medias",
      clase: "sin_cambios",
      decision_id: uuid(8),
      escrita_con_version: null,
      bloques: [{ clave: "2026:base", anio: 2026, tienda_id: null, apertura: false, total: 800, antes: 800, despues: 800, escribe: false }],
      registros_a_escribir: 0,
      filas_distintas: 0,
    }),
  ];
  return {
    proyeccion: { id: ID.PROY, nombre: "Proyección 2026 en trabajo", calculado_at: "2026-11-30T15:00:00Z" },
    anio: 2026,
    laminas,
    resumen: { nueva: 2, cambiada: 1, sin_cambios: 2, adoptable: 1, deriva: 1, rechazada: 1 },
    tandas: [
      {
        laminas: ["h-urbano-polos", "h-ri-camisas"],
        registros: 48,
        unidades: [
          { lamina_id: "h-urbano-polos", gml_id: GML.A, registros: 24 },
          { lamina_id: "h-ri-camisas", gml_id: GML.B, registros: 24 },
        ],
      },
      { laminas: ["h-urbano-jeans"], registros: 24, unidades: [{ lamina_id: "h-urbano-jeans", gml_id: GML.C, registros: 24 }] },
    ],
    excede: null,
    huella_simulacion: "s".repeat(64),
    huella_adopcion: "a".repeat(64),
    puede_sobrescribir_ajeno: true,
    ...extra,
  };
}

export function lotes(): LoteMesaApi[] {
  return [
    {
      id: uuid(21),
      tipo: "revertir_mesa",
      deshace_lote_id: uuid(20),
      deshecho: false,
      confirmacion_id: uuid(31),
      created_at: "2026-12-02T16:00:00Z",
      usuario_nombre: "Admin A",
      anio: 2026,
      resumen: { registros: 10 },
      laminas: [{ lamina_id: "h-deriva", version: 2, resultado: "deshecha", valor: null }],
    },
    {
      id: uuid(22),
      tipo: "mesa",
      deshace_lote_id: null,
      deshecho: false,
      confirmacion_id: uuid(32),
      created_at: "2026-12-02T15:00:00Z",
      usuario_nombre: "Planner A",
      anio: 2026,
      resumen: { registros: 48, laminas: 2 },
      laminas: [
        { lamina_id: "h-urbano-polos", version: 2, resultado: "escrita", valor: 2650 },
        { lamina_id: "h-adoptable", version: 1, resultado: "adoptada", valor: 900 },
      ],
    },
    {
      id: uuid(20),
      tipo: "mesa",
      deshace_lote_id: null,
      deshecho: true,
      confirmacion_id: uuid(30),
      created_at: "2026-12-01T15:00:00Z",
      usuario_nombre: "Planner A",
      anio: 2026,
      resumen: null,
      laminas: [{ lamina_id: "h-deriva", version: 2, resultado: "escrita", valor: 700 }],
    },
  ];
}
