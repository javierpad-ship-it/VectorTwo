/* Caso sintético del importador «solo decisiones» (ficha E1c «Láminas desde Vector2», §6.1). Cifras, nombres y usuarios INVENTADOS, con la forma
 * real del archivo: archivo único `{ id: documento }`, documentos con `gen`, `mundo`, `titulo`, claves de año `d{aa}` / `d{aa+1}`, `tiendas`
 * con `c{aa}` y `p{aa+1}` (solo las ajustadas), `mix`, `eqmix`, `nota`, `nota_split`, `at`/`por` y `ajustado_at`/`ajustado_por`.
 * Se monta sobre el mundo de QA (`mesa.qa.mundo.ts`): T1–T4 actuales, T5 la apertura de 2027 y una tienda cerrada T8 (se agrega aquí). */
import { GEN_M, LINEAS, M_URB, MUNDOS, NODOS, TIENDAS } from "./mesa.qa.mundo";

export const M_RI = "00000000-0000-4000-8000-00000000e004";
export const GM_RI_PIJ = "00000000-0000-4000-8000-0000000000d2"; // Mujer · RI · PIJAMAS (la lámina del caso [D9])
export const GM_URB_PIJ = "00000000-0000-4000-8000-0000000000d3"; // Mujer · URBANO · PIJAMAS (el mal clasificado del caso [D9])
export const T8 = "00000000-0000-4000-8000-0000000000a8"; // tienda cerrada en 2024

/** Agrega al mundo de QA lo que el caso necesita (idempotente): el mundo RI, los dos GML de pijamas de Mujer y la tienda cerrada T8. */
export function extenderMundo(): void {
  if (!MUNDOS.some((m) => m.id === M_RI)) MUNDOS.push({ id: M_RI, codigo: "RI", nombre: "ROPA INTERIOR", activo: true });
  const pij = LINEAS.find((l) => l.codigo === "PIJAMAS")!.id;
  if (!NODOS.some((n) => n.id === GM_RI_PIJ)) NODOS.push({ id: GM_RI_PIJ, genero_id: GEN_M, mundo_id: M_RI, linea_id: pij, activo: true, nombre: "ROPA INTERIOR · PIJAMAS" });
  if (!NODOS.some((n) => n.id === GM_URB_PIJ)) NODOS.push({ id: GM_URB_PIJ, genero_id: GEN_M, mundo_id: M_URB, linea_id: pij, activo: true, nombre: "URBANO · PIJAMAS" });
  if (!TIENDAS.some((t) => t.id === T8)) TIENDAS.push({ id: T8, codigo: "T8", nombre: "Tienda T8", tipo: "Tienda", activo: false, fecha_apertura: "2012-01-01", fecha_cierre: "2024-06-30" });
}

const AT = "2026-11-20T15:00:00Z";

/** El archivo de decisiones de 2026 (claves d26/d27, c26/p27). */
export const ARCHIVO_DECISIONES = {
  version: 2, // las entradas que no son objeto se ignoran con nota (M2)
  // Aprobada con fuente Claudio y T2 ajustada; el id del prototipo NO es el de la lámina (R44); fijadas que suman 120 → normalizadas (R48).
  "polos-alfa-v1": {
    gen: "HOMBRE",
    mundo: "URBANO",
    titulo: "Pólos",
    d26: { src: "claudio", val: 3000 },
    d27: { src: "claudio", tiendas: 2600, benavides: 200, val: 2800 },
    tiendas: { c26: { T2: 700 }, p27: { T2: 800 } },
    mix: { "Mid Value": 70, Valor: 50 },
    nota: "Aprobada en la reunión de noviembre",
    por: "javier",
    at: AT,
  },
  // Fuente Vector2 (Vector2 de hoy distinto → vector2_distinto), eqmix con un «Resto» (R-I7); su GML está en la «Otras» de Hombre → se promueve.
  "h-casacas-urbano": {
    gen: "HOMBRE",
    mundo: "HOMBRE · URBANO",
    titulo: "CASACAS",
    d26: { src: "vector2", val: 400 },
    d27: { src: "vector2", tiendas: 420, benavides: 0, val: 420 },
    eqmix: { Básicos: 60, "Resto de casacas": 40 },
    por: "luisa",
    at: AT,
  },
  // Título en singular frente a la línea «SHORTS» → plural («verificar»); fuente Luis; ajustes que suman justo el total (repartidas en 0); ajusta la apertura T5.
  "h-short": {
    gen: "HOMBRE",
    mundo: "URBANO",
    titulo: "SHORT",
    d26: { src: "luis", val: 150 },
    d27: { src: "luis", tiendas: 160, benavides: 20, val: 180 },
    tiendas: { p27: { T1: 100, T2: 60, T5: 20 } },
    nota_split: "Se separó de la lámina de polos y shorts",
    por: "javier",
    at: AT,
  },
  // «Solo ajustes» sin `at`: versión `ajustes` con fecha_origen = ajustado_at y autor = ajustado_por.
  "h-poleras-ajustes": { gen: "HOMBRE", mundo: "URBANO", titulo: "POLERAS", tiendas: { p27: { T1: 30 } }, ajustado_por: "luisa", ajustado_at: "2026-11-22T10:00:00Z" },
  // Dos láminas del prototipo ya divididas (mundo con «+»): huérfanas `mundo_compuesto`, sin candidatos.
  "h-compuesta-1": { gen: "HOMBRE", mundo: "CASUAL + URBANO", titulo: "CASACAS", d26: { src: "claudio", val: 10 }, d27: { src: "claudio", tiendas: 10, benavides: 0, val: 10 }, por: "javier", at: AT },
  "h-compuesta-2": { gen: "HOMBRE", mundo: "FORMAL + CASUAL + URBANO", titulo: "POLERAS", d26: { src: "claudio", val: 10 }, d27: { src: "claudio", tiendas: 10, benavides: 0, val: 10 }, por: "javier", at: AT },
  // Dos decisiones al mismo GML: gana la más reciente; la ganadora trae ajustes que exceden lo aprobado y se ajustó después de aprobarse.
  "h-poleras-casual-a": { gen: "HOMBRE", mundo: "CASUAL", titulo: "POLERAS", d26: { src: "claudio", val: 90 }, d27: { src: "claudio", tiendas: 90, benavides: 0, val: 90 }, por: "javier", at: "2026-10-01T10:00:00Z" },
  "h-poleras-casual-b": {
    gen: "HOMBRE",
    mundo: "CASUAL",
    titulo: "POLERAS",
    d26: { src: "claudio", val: 100 },
    d27: { src: "claudio", tiendas: 100, benavides: 0, val: 100 },
    tiendas: { p27: { T1: 500 } },
    por: "javier",
    at: "2026-11-25T10:00:00Z",
    ajustado_por: "luisa",
    ajustado_at: "2026-11-28T10:00:00Z",
  },
  // Pijamas de Hombre existe en URBANO y CASUAL, pero no está en MAL_CLASIFICADOS_D9: no se premarca nada. Ajusta una tienda cerrada (T8).
  "h-pijamas-casual": { gen: "HOMBRE", mundo: "CASUAL", titulo: "PIJAMAS", d26: { src: "claudio", val: 80 }, d27: { src: "claudio", tiendas: 80, benavides: 0, val: 80 }, tiendas: { c26: { T8: 5 } }, por: "javier", at: AT },
  // El caso [D9]: pijamas de RI de Mujer; el GML de pijamas de URBANO va premarcado como mal clasificado.
  "m-pijamas-ri": { gen: "MUJER", mundo: "ROPA INTERIOR", titulo: "PIJAMAS", d26: { src: "claudio", val: 60 }, d27: { src: "claudio", tiendas: 60, benavides: 0, val: 60 }, por: "luisa", at: AT },
  // Su GML está en una lámina propia de dos GML (jeans y bermudas): no se toca.
  "h-jeans": { gen: "HOMBRE", mundo: "URBANO", titulo: "JEANS", d26: { src: "claudio", val: 50 }, d27: { src: "claudio", tiendas: 50, benavides: 0, val: 50 }, por: "javier", at: AT },
  // Título que no es el nombre de ninguna línea: huérfana con candidatos.
  "h-buzos": { gen: "HOMBRE", mundo: "URBANO", titulo: "BUZOS", d26: { src: "claudio", val: 50 }, d27: { src: "claudio", tiendas: 50, benavides: 0, val: 50 }, por: "javier", at: AT },
  // La «Otras» del prototipo no tiene equivalente.
  "otras-hombre": { gen: "HOMBRE", mundo: "URBANO", titulo: "Otras líneas menores", d26: { src: "claudio", val: 50 }, d27: { src: "claudio", tiendas: 50, benavides: 0, val: 50 }, por: "javier", at: AT },
};

/** Lo que el archivo debe dar en la vista previa. */
export const ESPERADO = {
  decisiones: ["h-casacas-urbano", "h-pijamas-casual", "h-poleras-ajustes", "h-poleras-casual-b", "h-short", "m-pijamas-ri", "polos-alfa-v1"],
  huerfanas: [
    ["h-buzos", "linea_no_encontrada"],
    ["h-compuesta-1", "mundo_compuesto"],
    ["h-compuesta-2", "mundo_compuesto"],
    ["h-jeans", "lamina_de_varios_gml"],
    ["h-poleras-casual-a", "duplicada"],
    ["otras-hombre", "otras_sin_equivalente"],
  ],
};
