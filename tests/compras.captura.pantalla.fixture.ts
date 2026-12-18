import type { ArbolRespuesta } from "../src/lib/arbol/tipos-api";
import type { CompraApi, VistaPreviaConfirmarApi } from "../src/lib/compras/tipos-api";
import type { AgrupacionMarcaFila, MarcaFila } from "../src/lib/marcas/tipos-api";
import type { TiendaFila } from "../src/lib/tiendas/tipos-api";
import { nodosCaptura, type CatalogoCaptura } from "../src/components/compras/vista-captura";
import { AGR_M8, EQ, GEN, LIN, LIN_M8, LINEA, MARCA_M8, MUN, NODO_M8, TIENDA, compraApiC12, compraApiC20Lote } from "./compras.fixture";

/**
 * Datos SINTÉTICOS de la pantalla de captura manual (ficha 08g): el árbol HOMBRE/MUJER con DENIM (GML), CAMISA (GMLE con MANGA LARGA y
 * MANGA CORTA), POLO y SANDALIA; marcas ALFA (por GML), BETA (al barrer, con reparto vigente), DELTA (al barrer, SIN reparto), JOHN (miembro
 * del conjunto de JOHN HOLDEN); agrupación RECONOCIDO; tiendas T01 y T02. Los ids son los de `compras.fixture.ts`.
 */

const SELLO = "2026-01-01T00:00:00.000Z";

const nodo = (nodoId: string, lineaId: string, nombre: string, nivel: "GML" | "GMLE" = "GML", equivalencias: { id: string; nombre: string }[] = []) => ({
  nodo_id: nodoId,
  linea_id: lineaId,
  codigo: nombre,
  nombre,
  temporada: "TODO_ANIO" as never,
  activo_linea: true,
  activo_nodo: true,
  vigente: true,
  nivel_planificacion: nivel,
  equivalencias: equivalencias.map((e) => ({ id: e.id, codigo: e.nombre, nombre: e.nombre, es_generica: false, activo: true, agrupacion_estacionalidad: null })),
});

export function arbolCaptura(): ArbolRespuesta {
  const mundo = (id: string, nombre: string, lineas: ReturnType<typeof nodo>[]) => ({ id, codigo: nombre, nombre, orden: 1, activo: true, lineas });
  return {
    generos: [
      {
        id: GEN.hombre,
        codigo: "H",
        nombre: "HOMBRE",
        orden: 1,
        activo: true,
        mundos: [
          mundo(MUN.formal, "FORMAL", [nodo(NODO_M8.camisa, LIN.camisa, "CAMISA", "GMLE", [{ id: EQ.larga, nombre: "MANGA LARGA" }, { id: EQ.corta, nombre: "MANGA CORTA" }])]),
          mundo(MUN.casual, "CASUAL", [nodo(NODO_M8.polo, LIN.polo, "POLO")]),
          mundo(MUN.urbano, "URBANO", [nodo(NODO_M8.urbano, LIN.denim, "DENIM")]),
        ],
      },
      { id: GEN.mujer, codigo: "M", nombre: "MUJER", orden: 2, activo: true, mundos: [mundo(MUN.casual, "CASUAL", [nodo(NODO_M8.sandalia, LIN_M8.sandalia, "SANDALIA")])] },
    ],
    resumen: { generos: 2, mundos: 3, lineas: 4, nodos: 4, equivalencias: 2, equivalencias_sin_agrupacion: 2, nodos_gmle: 1, equivalencias_en_gmle: 2 },
  };
}

const agrupacion = { id: AGR_M8.reconocido, codigo: "REC", nombre: "RECONOCIDO", orden: 1, activo: true };

export function marca(id: string, nombre: string, extra: Partial<MarcaFila> = {}): MarcaFila {
  return {
    id,
    codigo: nombre,
    nombre,
    agrupacion_marca_id: AGR_M8.reconocido,
    tratamiento_especial: false,
    nota_tratamiento: null,
    activo: true,
    created_at: SELLO,
    updated_at: SELLO,
    agrupacion_marca: agrupacion,
    vigente: true,
    modalidad_tratamiento: null,
    modalidad_efectiva: null,
    gml_asignados: 0,
    gml_vigentes: 0,
    conjunto_marca_id: null,
    conjunto: null,
    unidad_marca_id: id,
    miembros: 0,
    avisos_conjunto: [],
    origen: null,
    creada_por: null,
    creada_at: null,
    ...extra,
  };
}

export const marcasCaptura = (): MarcaFila[] => [
  marca(MARCA_M8.alfa, "ALFA", { tratamiento_especial: true, modalidad_tratamiento: "por_gml", modalidad_efectiva: "por_gml" }),
  marca(MARCA_M8.beta, "BETA", { tratamiento_especial: true, modalidad_tratamiento: "barrido", modalidad_efectiva: "barrido" }),
  marca(MARCA_M8.delta, "DELTA", { tratamiento_especial: true, modalidad_tratamiento: "por_gml", modalidad_efectiva: "mixta" }),
  marca(MARCA_M8.jh, "JOHN HOLDEN", { miembros: 1 }),
  marca(MARCA_M8.john, "JOHN", { conjunto_marca_id: MARCA_M8.jh, unidad_marca_id: MARCA_M8.jh }),
];

export const agrupacionesCaptura = (): AgrupacionMarcaFila[] => [{ ...agrupacion, created_at: SELLO, updated_at: SELLO, marcas: 5, marcas_activas: 5 }];

const tienda = (id: string, codigo: string, nombre: string, tipo: TiendaFila["tipo"] = "Tienda"): TiendaFila => ({
  id,
  codigo,
  nombre,
  tipo,
  zona: null,
  razon_social: null,
  fecha_apertura: null,
  fecha_cierre: null,
  venta_esperada_promedio: null,
  activo: true,
  created_at: SELLO,
  updated_at: SELLO,
  estado: "Activa",
});

export const tiendasCaptura = (): TiendaFila[] => [tienda(TIENDA.t01, "T01", "Tienda Centro"), tienda(TIENDA.t02, "T02", "Tienda Norte"), tienda(TIENDA.cd, "CD1", "CD Lima", "Centro de Distribución")];

/**
 * El árbol con un nodo que ya NO está vigente (HOMBRE · FORMAL · TERNO, desactivado, con la equivalencia «TERNO SLIM» también inactiva): el
 * de una línea vieja que se edita sin cambiar el producto.
 */
export function arbolConNodoNoVigente(): ArbolRespuesta {
  const a = arbolCaptura();
  const formal = a.generos[0].mundos.find((m) => m.id === MUN.formal);
  if (!formal) throw new Error("falta FORMAL");
  formal.lineas.push({ ...nodo(NODO_M8.terno, LIN.terno, "TERNO", "GMLE", [{ id: EQ.ternoX, nombre: "TERNO SLIM" }]), activo_nodo: false, vigente: false, equivalencias: [{ id: EQ.ternoX, codigo: "TERNO SLIM", nombre: "TERNO SLIM", es_generica: false, activo: false, agrupacion_estacionalidad: null }] });
  return a;
}

/** El catálogo de la captura: BETA tiene reparto vigente y DELTA no (con `conReparto = null`, como lo ve el comprador, no se sabe). */
export function catalogoCaptura(conReparto: boolean = true): CatalogoCaptura {
  return {
    nodos: nodosCaptura(arbolCaptura()),
    marcas: marcasCaptura(),
    agrupaciones: agrupacionesCaptura(),
    tiendas: tiendasCaptura(),
    conReparto: conReparto ? new Set([MARCA_M8.beta]) : null,
  };
}

/** C-000012 en borrador, sin embarques, como la ve quien puede editarla y confirmarla (planner). */
export function borradorC12(puede: Partial<CompraApi["puede"]> = {}): CompraApi {
  const c = compraApiC12();
  return { ...c, estado: "borrador", confirmada_por: null, puede: { ...c.puede, editar: true, confirmar: true, recibir: false, cancelar: true, ...puede } };
}

/** C-000012 confirmada con la entrega de nov asignada al embarque 261101 (300 u) y 200 u ya recibidas. */
export function c12ConEmbarque(): CompraApi {
  const c = compraApiC12();
  const l = c.lineas[0];
  const entrega = { ...l.entregas[0], asignaciones: [{ id: "as-1", embarque: { id: "emb-1", codigo: "261101" }, paquete: null, unidades: 300 }], sin_embarque: 200 };
  return { ...c, lineas: [{ ...l, unidades_recibidas: 200, entregas: [entrega] }], viaje: null };
}

/** C-000020 (lote BETA al barrer) en borrador. */
export function borradorC20(): CompraApi {
  const c = compraApiC20Lote();
  return { ...c, estado: "borrador", confirmada_por: null, puede: { ...c.puede, editar: true, confirmar: true, recibir: false } };
}

export const vistaPreviaConExceso = (): VistaPreviaConfirmarApi => ({
  proveedor_sin_contacto: null,
  excede_tope: [{ linea_id: LINEA.c12, fila: "HOMBRE · URBANO · DENIM × RECONOCIDO", periodo: "2026-11", imi: 15.1, exceso: 1127 }],
  exceso_evaluado: true,
  sin_reparto: [],
  reparto_actualizado: [],
  avisos: [],
  unidades: 1200,
  llegadas: { desde: "2026-11", hasta: "2027-01" },
});
