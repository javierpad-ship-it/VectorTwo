/* eslint-disable @typescript-eslint/no-explicit-any -- base falsa en memoria: filas heterogéneas como las de PostgREST. */
/* Mundo sintético de QA 07j (cifras inventadas, caso §6.1 de la ficha). Base falsa en memoria de `@/lib/mesa/consultas` para `mesa.qa.test.ts`. */
import { createHash, randomUUID } from "node:crypto";
import { cubetasCasoA, G1, G5, GA, GB, T1, T2, T3, T4, T5, TIENDAS, PREMIUM, RECONOCIDO, VALOR, MID, ULTRA } from "./mesa.fixture";

export { G1, G5, GA, GB, T1, T2, T3, T4, T5 };
export const GEN_H = "00000000-0000-4000-8000-00000000f001";
export const GEN_M = "00000000-0000-4000-8000-00000000f002";
export const M_URB = "00000000-0000-4000-8000-00000000e001";
export const M_CAS = "00000000-0000-4000-8000-00000000e002";
export const M_FEM = "00000000-0000-4000-8000-00000000e003";
export const GM1 = "00000000-0000-4000-8000-0000000000d1"; // Mujer · FEMENINO · BLUSAS
export const PROY = "00000000-0000-4000-8000-00000000aa01";
export const USUARIOS = {
  admin: { id: "a0000008-0000-4000-8000-000000000001", email: "admin@example.com", rol: "admin", nombre: "Admin A." },
  planner: { id: "a0000008-0000-4000-8000-000000000002", email: "planner@example.com", rol: "planner", nombre: "Planner P." },
  comprador: { id: "a0000008-0000-4000-8000-000000000003", email: "comprador@example.com", rol: "comprador", nombre: "Comprador C." },
  plannerB: { id: "a0000008-0000-4000-8000-000000000004", email: "plannerb@example.com", rol: "planner", nombre: "Planner B" },
} as const;
const lin = (n: number) => `00000000-0000-4000-8000-0000000c${String(n).padStart(4, "0")}`;
export const LINEAS = ["POLOS", "CASACAS", "JEANS", "BERMUDAS", "SHORTS", "POLERAS", "PIJAMAS", "BLUSAS"].map((l, i) => ({ id: lin(i + 1), codigo: l, nombre: l, activo: true }));
const L = (n: string) => LINEAS.find((x) => x.codigo === n)!.id;
let nn = 0;
const nid = () => `00000000-0000-4000-8000-0000000b${String(++nn).padStart(4, "0")}`;
export const NODOS = [
  { id: G1, genero_id: GEN_H, mundo_id: M_URB, linea_id: L("POLOS"), activo: true, nombre: "URBANO · POLOS" },
  { id: G5, genero_id: GEN_H, mundo_id: M_URB, linea_id: L("CASACAS"), activo: true, nombre: "URBANO · CASACAS" },
  { id: GA, genero_id: GEN_H, mundo_id: M_URB, linea_id: L("JEANS"), activo: true, nombre: "URBANO · JEANS" },
  { id: GB, genero_id: GEN_H, mundo_id: M_URB, linea_id: L("BERMUDAS"), activo: true, nombre: "URBANO · BERMUDAS" },
  { id: nid(), genero_id: GEN_H, mundo_id: M_URB, linea_id: L("SHORTS"), activo: true, nombre: "URBANO · SHORTS" },
  { id: nid(), genero_id: GEN_H, mundo_id: M_URB, linea_id: L("POLERAS"), activo: true, nombre: "URBANO · POLERAS" },
  { id: nid(), genero_id: GEN_H, mundo_id: M_URB, linea_id: L("PIJAMAS"), activo: true, nombre: "URBANO · PIJAMAS" },
  { id: nid(), genero_id: GEN_H, mundo_id: M_CAS, linea_id: L("POLERAS"), activo: true, nombre: "CASUAL · POLERAS" },
  { id: nid(), genero_id: GEN_H, mundo_id: M_CAS, linea_id: L("PIJAMAS"), activo: true, nombre: "CASUAL · PIJAMAS" },
  { id: nid(), genero_id: GEN_H, mundo_id: M_CAS, linea_id: L("CASACAS"), activo: true, nombre: "CASUAL · CASACAS" },
  { id: GM1, genero_id: GEN_M, mundo_id: M_FEM, linea_id: L("BLUSAS"), activo: true, nombre: "FEMENINO · BLUSAS" },
];
export const GENEROS = [
  { id: GEN_H, codigo: "H", nombre: "HOMBRE", activo: true },
  { id: GEN_M, codigo: "M", nombre: "MUJER", activo: true },
];
export const MUNDOS = [
  { id: M_URB, codigo: "URBANO", nombre: "URBANO", activo: true },
  { id: M_CAS, codigo: "CASUAL", nombre: "CASUAL", activo: true },
  { id: M_FEM, codigo: "FEMENINO", nombre: "FEMENINO", activo: true },
];
export const AGRUP = [
  { id: PREMIUM, codigo: "PRE", nombre: "Premium" },
  { id: RECONOCIDO, codigo: "REC", nombre: "Reconocido" },
  { id: VALOR, codigo: "VAL", nombre: "Valor" },
  { id: MID, codigo: "MID", nombre: "Mid Value" },
  { id: ULTRA, codigo: "ULT", nombre: "Ultra Low" },
];
export { TIENDAS, PREMIUM, RECONOCIDO, VALOR, MID, ULTRA };

type Fila = Record<string, any>;
export const base = {
  hoy: "2026-12-02",
  cargas: {} as Record<string, string>,
  laminas: [] as Fila[],
  vinculos: [] as Fila[],
  grupos: [] as Fila[],
  plan: [] as Fila[],
  corridas: [] as Fila[],
  valoresMotor: new Map<string, Fila[]>(),
  valoresProto: new Map<string, Fila[]>(),
  decisiones: [] as Fila[],
  proyecciones: [] as Fila[],
  v2: [] as Fila[],
  /** GML con filas en la proyección en trabajo además de los de `v2` (alcance de «todo GML en una lámina»). */
  gmlProyeccion: [] as string[],
  llamadas: [] as string[],
  reloj: 0,
  /** E1c: simula que el insert de vínculos falla (compensación de moverGml). */
  fallarInsertarVinculo: false,
};
const ahora = () => new Date(Date.parse("2026-12-02T15:00:00Z") + ++base.reloj * 1000).toISOString();

function meses(desdeAnio: number, hastaAnio: number, hastaMes: number) {
  const o: Record<string, string> = {};
  for (let y = desdeAnio; y <= hastaAnio; y++) for (let m = 1; m <= (y === hastaAnio ? hastaMes : 12); m++) o[`${y}-${String(m).padStart(2, "0")}`] = `carga-${y}-${m}`;
  return o;
}

export function reiniciar(escenario: string) {
  base.hoy = "2026-12-02";
  base.cargas = meses(2023, 2026, 11);
  base.laminas = [];
  base.vinculos = [];
  base.grupos = [];
  base.plan = [];
  base.corridas = [];
  base.valoresMotor = new Map();
  base.valoresProto = new Map();
  base.decisiones = [];
  base.gmlProyeccion = [];
  base.llamadas = [];
  base.fallarInsertarVinculo = false;
  base.proyecciones = [
    { id: PROY, nombre: "Trabajo dic-26", activo: true, estado: "en_trabajo", anio_en_curso: 2026, updated_at: "2026-12-01T10:00:00Z", calculado_at: "2026-12-01T09:00:00Z" },
  ];
  base.v2 = [
    { gml_id: G1, anio: 2026, tienda_id: null, bloque: "base", subbloque: null, u: 2100 },
    { gml_id: G1, anio: 2026, tienda_id: T4, bloque: "nuevas", subbloque: "nuevas_anterior", u: 450 },
    { gml_id: G1, anio: 2027, tienda_id: null, bloque: "base", subbloque: null, u: 2400 },
    { gml_id: G1, anio: 2027, tienda_id: T5, bloque: "nuevas", subbloque: "aperturas", u: 300 },
    { gml_id: GA, anio: 2026, tienda_id: null, bloque: "base", subbloque: null, u: 500 },
    { gml_id: GA, anio: 2027, tienda_id: null, bloque: "base", subbloque: null, u: 520 },
    { gml_id: GB, anio: 2026, tienda_id: null, bloque: "base", subbloque: null, u: 600 },
    { gml_id: GB, anio: 2027, tienda_id: null, bloque: "base", subbloque: null, u: 640 },
  ];
  if (escenario === "sin_proyeccion") base.proyecciones = [];
  if (escenario === "importar") return;
  const lam = (id: string, titulo: string, genero_id: string, mundo_id: string | null, gml: string[], extra: Fila = {}) => {
    base.laminas.push({ id, genero_id, mundo_id, titulo, es_otras: false, nota: null, luis_grupo: null, orden: base.laminas.length + 1, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true, ...extra });
    for (const g of gml) base.vinculos.push({ id: randomUUID(), lamina_id: id, gml_id: g, rol: "propio", destino_gml_id: null, activo: true });
  };
  lam("polos-alfa", "Polos Alfa", GEN_H, M_URB, [G1], { luis_grupo: "polos-alfa" });
  lam("jeans-bermudas", "Jeans y bermudas", GEN_H, M_URB, [GA, GB]);
  lam("otras-urbano", "Otras líneas menores", GEN_H, null, [G5], { es_otras: true });
  lam("blusas", "Blusas", GEN_M, M_FEM, [GM1]);
  base.plan.push({ id: randomUUID(), luis_grupo: "polos-alfa", anio: 2026, real_anterior: 1900, real_ytd: 2100, cierre: 2500, siguiente: 2600, incluye_aperturas: "desconocido", archivo: "plan-luis.xlsx", activo: true });
}

// ─── Venta (motor y por agrupación) ───
export function cubetasMundo() {
  const m = cubetasCasoA() as Map<string, Map<string, any>>;
  const v = (u: Record<string, number>) => ({ u, soles: 10 * (u.A ?? 0), costo: 6 * (u.A ?? 0), stock: 500 });
  m.set(GA, new Map([[T1, v({ y23: 250, y24: 280, y25: 300, H25: 150, W25: 120, R25: 30, I25: 270, C25: 50, H26: 160, W26: 130, C26: 55, A: 290 })], [T2, v({ y23: 180, y24: 190, y25: 200, H25: 100, W25: 80, R25: 20, I25: 180, C25: 30, H26: 90, W26: 70, C26: 30, A: 160 })]]));
  m.set(GB, new Map([[T1, v({ y23: 90, y24: 95, y25: 100, H25: 50, W25: 40, R25: 10, I25: 90, C25: 15, H26: 50, W26: 45, C26: 15, A: 95 })], [T2, v({ y23: 380, y24: 390, y25: 400, H25: 200, W25: 160, R25: 40, I25: 360, C25: 60, H26: 210, W26: 170, C26: 60, A: 380 })]]));
  m.set(GM1, new Map([[T1, v({ y23: 700, y24: 750, y25: 800, H25: 400, W25: 300, R25: 90, I25: 710, C25: 120, H26: 420, W26: 310, C26: 125, A: 730 })]]));
  // historia y23/y24 de G1/G5 (el caso A no las trae)
  for (const g of [G1, G5]) for (const [, x] of m.get(g)!) { x.u.y23 ??= Math.round((x.u.y25 ?? 0) * 0.9); x.u.y24 ??= Math.round((x.u.y25 ?? 0) * 0.95); x.soles = 10 * (x.u.A ?? 0); x.costo = 6 * (x.u.A ?? 0); }
  return m;
}

/** Venta por GML y agrupación: [Y−2, Y−1, Y ene–k']. */
export const VENTA_AG: Record<string, Record<string, [number, number, number]>> = {
  [G1]: { [RECONOCIDO]: [240, 250, 200], [VALOR]: [300, 350, 300], [MID]: [1300, 1400, 1500] },
  [GA]: { [PREMIUM]: [60, 70, 80], [VALOR]: [20, 20, 20] },
  [GB]: { [VALOR]: [380, 390, 400] },
  [G5]: { [VALOR]: [100, 110, 120] },
  [GM1]: { [RECONOCIDO]: [300, 320, 340], [MID]: [400, 420, 390] },
};

// ─── Funciones falsas de consultas.ts ───
const omitir = (f: Fila, claves: string[]): Fila => Object.fromEntries(Object.entries(f).filter(([k]) => !claves.includes(k)));
const ok = <T>(data: T) => ({ data, error: null });
const perfil = (id: string | null) => Object.values(USUARIOS).find((u) => u.id === id && (u.rol === "admin" || u.rol === "planner")) ?? null;

export const consultasFalsas = {
  MENSAJE_MESA_LENTA: "lenta",
  MENSAJE_MOTOR_LENTO: "lento",
  leerLaminas: async () => ok([...base.laminas].sort((a, b) => (a.id < b.id ? -1 : 1)).map((l) => ({ ...l }))),
  leerLamina: async (_d: unknown, id: string) => ok(base.laminas.find((l) => l.id === id) ? { ...base.laminas.find((l) => l.id === id) } : null),
  actualizarLamina: async (_d: unknown, id: string, cambio: Fila) => {
    const l = base.laminas.find((x) => x.id === id);
    if (!l) return ok(null);
    Object.assign(l, cambio);
    return ok({ ...l });
  },
  crearLaminaOtras: async (_d: unknown, l: { id: string; genero_id: string; titulo: string }) => {
    base.llamadas.push(`crearOtras:${l.id}`);
    // Como la 0044: PK por id y una «Otras» activa por género (laminas_otras_activa_uniq).
    if (base.laminas.some((x) => x.id === l.id || (x.activo && x.es_otras && x.genero_id === l.genero_id))) return { data: null, error: { code: "23505", message: "duplicate key", details: "", hint: "" } };
    const fila = { id: l.id, genero_id: l.genero_id, mundo_id: null, titulo: l.titulo, es_otras: true, nota: null, luis_grupo: null, orden: null, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true };
    base.laminas.push(fila);
    return ok({ ...fila });
  },
  agregarVinculos: async (_d: unknown, filas: { lamina_id: string; gml_id: string }[]) => {
    let n = 0;
    for (const f of filas) {
      // Único «un GML en una sola lámina activa» (lamina_gml_gml_activo_uniq): los repetidos se saltan, como el reintento de a uno.
      if (base.vinculos.some((v) => v.activo && v.gml_id === f.gml_id)) continue;
      base.vinculos.push({ id: randomUUID(), lamina_id: f.lamina_id, gml_id: f.gml_id, rol: "propio", destino_gml_id: null, activo: true });
      n += 1;
    }
    base.llamadas.push(`agregarVinculos:${n}`);
    return ok(n);
  },
  cambiarActivoVinculos: async (_d: unknown, ids: string[], activo: boolean) => {
    let n = 0;
    for (const id of ids) {
      const v = base.vinculos.find((x) => x.id === id);
      if (!v) continue;
      // Como la 0044: un GML en a lo sumo una lámina activa (lamina_gml_gml_activo_uniq, también para service_role).
      if (activo && base.vinculos.some((x) => x !== v && x.activo && x.gml_id === v.gml_id)) return { data: n, error: { code: "23505", message: "duplicate key", details: "", hint: "" } };
      v.activo = activo;
      v.updated_at = ahora();
      n += 1;
    }
    base.llamadas.push(`cambiarActivoVinculos:${activo}:${n}`);
    return ok(n);
  },
  // ─── E1c ───
  crearLaminas: async (_d: unknown, filas: Fila[]) => {
    base.llamadas.push(`crearLaminas:${filas.map((f) => f.id).join(",")}`);
    const dup = (l: Fila) =>
      base.laminas.some(
        (x) =>
          x.id === l.id ||
          (l.es_otras && x.activo && x.es_otras && x.genero_id === l.genero_id) ||
          (!l.es_otras && x.activo && !x.es_otras && x.genero_id === l.genero_id && x.mundo_id === l.mundo_id && String(x.titulo).toUpperCase() === String(l.titulo).toUpperCase())
      );
    if (filas.some(dup)) return { data: [], error: { code: "23505", message: "duplicate key", details: "", hint: "" } };
    const nuevas = filas.map((l) => ({ id: l.id, genero_id: l.genero_id, mundo_id: l.mundo_id, titulo: l.titulo, es_otras: l.es_otras, nota: l.nota, luis_grupo: null, orden: null, origen: "mesa", dividida_de: null, version_composicion: 1, activo: true }));
    base.laminas.push(...nuevas);
    return ok(nuevas.map((x) => ({ ...x })));
  },
  insertarVinculos: async (_d: unknown, filas: Fila[]) => {
    const hechos: string[] = [];
    for (const f of filas) {
      if (base.fallarInsertarVinculo || base.vinculos.some((v) => v.activo && v.gml_id === f.gml_id)) continue;
      base.vinculos.push({ id: randomUUID(), lamina_id: f.lamina_id, gml_id: f.gml_id, rol: f.rol, destino_gml_id: f.destino_gml_id, activo: true, updated_at: ahora() });
      hechos.push(f.gml_id);
    }
    base.llamadas.push(`insertarVinculos:${hechos.length}`);
    return ok(hechos);
  },
  desactivarVinculos: async (_d: unknown, ids: string[]) => {
    let n = 0;
    for (const v of base.vinculos) if (ids.includes(v.id) && v.activo) { v.activo = false; v.updated_at = ahora(); n++; }
    base.llamadas.push(`desactivarVinculos:${n}`);
    return ok(n);
  },
  reactivarVinculo: async (_d: unknown, id: string) => {
    const v = base.vinculos.find((x) => x.id === id);
    if (!v || base.vinculos.some((x) => x !== v && x.activo && x.gml_id === v.gml_id)) return ok(0);
    v.activo = true;
    base.llamadas.push("reactivarVinculo");
    return ok(1);
  },
  desactivarLamina: async (_d: unknown, id: string) => {
    const l = base.laminas.find((x) => x.id === id);
    if (!l) return ok(0);
    l.activo = false;
    base.llamadas.push(`desactivarLamina:${id}`);
    return ok(1);
  },
  subirVersionComposicion: async (_d: unknown, ids: string[]) => {
    for (const l of base.laminas) if (ids.includes(l.id)) l.version_composicion += 1;
    return ok(ids.length);
  },
  crearGruposGmle: async (_d: unknown, laminaId: string, grupos: Fila[]) => {
    const ids = new Map<string, string>(base.grupos.filter((g) => g.lamina_id === laminaId).map((g) => [String(g.grupo).toUpperCase(), g.id]));
    let creados = 0;
    for (const g of grupos) {
      if (ids.has(String(g.grupo).toUpperCase())) continue;
      const fila = { id: randomUUID(), lamina_id: laminaId, grupo: g.grupo, es_resto: g.es_resto, descripcion: null, orden: g.orden };
      base.grupos.push(fila);
      ids.set(String(g.grupo).toUpperCase(), fila.id);
      creados++;
    }
    return ok({ ids, creados });
  },
  leerDecisionesResumen: async () => ok(base.decisiones.map((d) => ({ lamina_id: d.lamina_id, anio: d.anio, version: d.version, tipo: d.tipo, origen: d.origen, fecha_origen: d.fecha_origen ?? null }))),
  leerVinculosInactivos: async (_d: unknown, id: string) =>
    ok(base.vinculos.filter((v) => v.lamina_id === id && !v.activo).sort((a, b) => ((a.updated_at ?? "") < (b.updated_at ?? "") ? 1 : -1)).map((v) => ({ ...v }))),
  leerDecisionesDeLaminas: async (_d: unknown, ids: string[]) =>
    ok(base.decisiones.filter((d) => ids.includes(d.lamina_id)).map((d) => ({ lamina_id: d.lamina_id, anio: d.anio, version: d.version, tipo: d.tipo }))),
  leerGmlDeProyecciones: async (_d: unknown, ids: string[]) =>
    ok(new Set(base.proyecciones.some((p) => ids.includes(p.id)) ? [...base.v2.map((f) => f.gml_id as string), ...base.gmlProyeccion] : [])),
  leerVinculos: async (_d: unknown, ids?: string[]) => ok(base.vinculos.filter((v) => v.activo && (!ids || ids.includes(v.lamina_id))).map((v) => ({ ...v }))),
  leerGruposGmle: async (_d: unknown, ids: string[]) => ok(base.grupos.filter((g) => ids.includes(g.lamina_id)).map((g) => ({ ...g, equivalencias: 0 }))),
  leerPlanLuis: async (_d: unknown, anio: number) => ok(base.plan.filter((p) => p.anio === anio && p.activo)),
  leerCorridasDelAnio: async (_d: unknown, anio: number) =>
    ok(base.corridas.filter((c) => c.anio === anio && c.activo).sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id < b.id ? 1 : -1)).slice(0, 30)),
  leerCorridaPorId: async (_d: unknown, id: string) => ok(base.corridas.find((c) => c.id === id) ?? null),
  leerAniosConCorridas: async () => ok([...new Set(base.corridas.filter((c) => c.activo).map((c) => c.anio))].sort((a, b) => b - a)),
  existeCorridaPrototipo: async (_d: unknown, anio: number, huella: string) => ok(base.corridas.some((c) => c.anio === anio && c.origen === "prototipo" && c.huella === huella)),
  leerVersionesLamina: async (_d: unknown, id: string, anio: number) =>
    ok(base.decisiones.filter((d) => d.lamina_id === id && d.anio === anio).sort((a, b) => b.version - a.version).map((d) => omitir(d, ["foto", "huella_origen"]))),
  leerFotoDecision: async (_d: unknown, id: string) => ok(base.decisiones.find((d) => d.id === id)?.foto ?? null),
  leerOrigenesDecisiones: async (_d: unknown, anio: number) => ok(base.decisiones.filter((d) => d.anio === anio).map((d) => ({ lamina_id: d.lamina_id, origen: d.origen, huella_origen: d.huella_origen ?? null }))),
  leerPerfilesAsignables: async () => ok(Object.values(USUARIOS).filter((u) => u.rol !== "comprador").map((u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol }))),
  leerGenerosConCodigo: async () => ok(GENEROS),
  leerAgrupacionesActivas: async () => ok(AGRUP),
  leerVentaMotor: async (_d: unknown, p: { anio: number; k_prima: string; cubetas: unknown[] }) => {
    base.llamadas.push("mesa_venta_motor");
    if (p.cubetas.length > 16) return ok(null);
    const v = cubetasMundo();
    const temporadas = new Map([...v.keys()].map((g) => [g, { temporada: g === G1 || g === G5 ? "todo_el_ano" : "verano", pct_minoritaria: 0 }]));
    const k = p.k_prima.slice(0, 7);
    const cargas: Record<string, string> = {};
    for (const [m, id] of Object.entries(base.cargas)) if (m >= `${p.anio - 3}-01` && m <= k) cargas[m] = id;
    return ok({ cargas, v, temporadas });
  },
  leerVector2: async (_d: unknown, p: { proyeccion_id: string; gml_ids: string[] | null }) => {
    const pr = base.proyecciones.find((x) => x.id === p.proyeccion_id);
    return ok({ proyeccion: pr ? { id: pr.id, anio: pr.anio_en_curso, estado: pr.estado, calculado_at: pr.calculado_at } : null, filas: base.v2.filter((f) => !p.gml_ids || p.gml_ids.includes(f.gml_id)).map((f) => ({ ...f })), q_sin_stock: new Map(), puente: [] });
  },
  leerNumerosOc: async () => ok(new Map<string, string | null>()),
  leerValoresCorrida: async (_d: unknown, p: { corrida_id: string }) => {
    const c = base.corridas.find((x) => x.id === p.corrida_id) ?? null;
    return ok({ corrida: c, motor: (base.valoresMotor.get(p.corrida_id) ?? []).map((v) => ({ ...v })), prototipo: (base.valoresProto.get(p.corrida_id) ?? []).map((v) => ({ ...v })) });
  },
  leerEstadoLaminas: async (_d: unknown, p: { anio: number; lamina_ids: string[] | null }) => {
    const ds = base.decisiones.filter((d) => d.anio === p.anio && (!p.lamina_ids || p.lamina_ids.includes(d.lamina_id)));
    const ids = [...new Set(ds.map((d) => d.lamina_id))].sort();
    return ok(
      ids.map((id) => {
        const de = ds.filter((d) => d.lamina_id === id).sort((a, b) => b.version - a.version);
        const ul = de[0];
        const ap = de.find((d) => d.tipo === "aprobacion" && !de.some((r) => r.tipo === "retiro" && r.version > d.version)) ?? null;
        const aj = de.find((d) => d.tipo === "ajustes") ?? null;
        return {
          lamina_id: id,
          ultima: { id: ul.id, version: ul.version, tipo: ul.tipo, origen: ul.origen, corrida_id: ul.corrida_id, proyeccion_id: ul.proyeccion_id, gml_ids: ul.gml_ids, tiendas: ul.tiendas, mix: ul.mix, eqmix: ul.eqmix, perfil_id: ul.perfil_id, usuario_nombre: ul.usuario_nombre, rol: ul.rol, created_at: ul.created_at, fecha_origen: ul.fecha_origen },
          aprobacion: ap ? { id: ap.id, version: ap.version, origen: ap.origen, corrida_id: ap.corrida_id, proyeccion_id: ap.proyeccion_id, gml_ids: ap.gml_ids, d_cierre: ap.d_cierre, d_siguiente: ap.d_siguiente, nota: ap.nota, perfil_id: ap.perfil_id, usuario_nombre: ap.usuario_nombre, rol: ap.rol, created_at: ap.created_at, fecha_origen: ap.fecha_origen } : null,
          ultimo_ajuste: aj ? { version: aj.version, perfil_id: aj.perfil_id, usuario_nombre: aj.usuario_nombre, rol: aj.rol, created_at: aj.created_at, fecha_origen: aj.fecha_origen } : null,
          ajustes_posteriores: !!(aj && ap && aj.version > ap.version),
        };
      })
    );
  },
  guardarCorrida: async (_d: unknown, p: Fila) => {
    const pf = perfil(p.perfil_id);
    if (!pf) return ok({ codigo: "perfil_no_valido" });
    if (!Array.isArray(p.valores) || p.valores.length === 0) return ok({ codigo: "sin_valores" });
    if (p.valores.length > 12000) return ok({ codigo: "demasiados_valores" });
    const vig = base.corridas.filter((c) => c.activo && c.origen === "motor" && c.anio === p.anio && c.k_prima === p.k_prima).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    if (vig && vig.huella === p.huella) return ok({ repetida: true, corrida: vig, valores: 0 });
    const fila = { id: randomUUID(), anio: p.anio, k_prima: p.k_prima, parametros: p.parametros, version_motor: p.version_motor, origen: "motor", archivo_prototipo: null, bloques: p.bloques, huella_cargas: p.huella_cargas, huella_maestros: p.huella_maestros, huella: p.huella, resumen: p.resumen, usuario_nombre: pf.nombre, perfil_id: pf.id, activo: true, created_at: ahora() };
    base.corridas.push(fila);
    base.valoresMotor.set(fila.id, JSON.parse(JSON.stringify(p.valores)));
    return ok({ repetida: false, corrida: fila, valores: p.valores.length });
  },
  registrarDecision: async (_d: unknown, p: Fila) => {
    base.llamadas.push(`registrar:${p.tipo}:${p.lamina_id}:${p.version_vista}`);
    const pf = perfil(p.perfil_id);
    if (!pf) return ok({ codigo: "perfil_no_valido" });
    const lam = base.laminas.find((l) => l.id === p.lamina_id && l.activo);
    if (!lam) return ok({ codigo: "lamina_no_encontrada" });
    const de = base.decisiones.filter((d) => d.lamina_id === p.lamina_id && d.anio === p.anio).sort((a, b) => b.version - a.version);
    const max = de[0]?.version ?? 0;
    if (p.version_vista !== max) return ok({ codigo: "lamina_cambio", version: max, usuario_nombre: de[0]?.usuario_nombre ?? null, created_at: de[0]?.created_at ?? null });
    const fila: Fila = { id: randomUUID(), lamina_id: p.lamina_id, anio: p.anio, version: max + 1, tipo: p.tipo, origen: "mesa", proyeccion_id: p.proyeccion_id ?? null, nota: p.nota ?? null, perfil_id: pf.id, usuario_nombre: pf.nombre, rol: pf.rol, fecha_origen: p.fecha_origen ?? null, created_at: ahora(), huella_origen: null, d_cierre: null, d_siguiente: null, foto: null };
    if (p.tipo === "retiro") {
      const ap = de.find((d) => d.tipo === "aprobacion" && !de.some((r) => r.tipo === "retiro" && r.version > d.version));
      if (!de.length || !ap) return ok({ codigo: "sin_aprobacion" });
      if (!p.nota || String(p.nota).trim().length < 10) return ok({ codigo: "nota_requerida" });
      Object.assign(fila, { corrida_id: de[0].corrida_id, gml_ids: de[0].gml_ids, tiendas: de[0].tiendas, mix: de[0].mix, eqmix: de[0].eqmix });
    } else {
      const c = base.corridas.find((x) => x.id === p.corrida_id && x.origen === "motor" && x.activo && x.anio === p.anio);
      if (!c) return ok({ codigo: "sin_corrida" });
      const comp = base.vinculos.filter((v) => v.lamina_id === p.lamina_id && v.activo).map((v) => v.gml_id);
      const sobran = (p.gml_ids as string[]).filter((g) => !comp.includes(g));
      const faltan = comp.filter((g) => !(p.gml_ids as string[]).includes(g));
      if (sobran.length || faltan.length) return ok({ codigo: "gml_fuera_de_lamina", sobran, faltan });
      Object.assign(fila, { corrida_id: p.corrida_id, gml_ids: p.gml_ids, tiendas: p.tiendas, mix: p.mix, eqmix: p.eqmix ?? {} });
      if (p.tipo === "aprobacion") {
        const ds = p.d_siguiente;
        const ent = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 100_000_000;
        if (!p.d_cierre || !ds || !p.foto) return ok({ codigo: "decision_invalida", detalle: "aprobacion_incompleta" });
        if (![p.d_cierre.valor, ds.valor, ds.tiendas, ds.aperturas].every(ent)) return ok({ codigo: "decision_invalida", detalle: "valores" });
        if (ds.valor !== ds.tiendas + ds.aperturas) return ok({ codigo: "decision_invalida", detalle: "d_siguiente_valor" });
        if ((p.d_cierre.fuente === "manual" || ds.fuente === "manual") && (!p.nota || String(p.nota).trim().length < 10)) return ok({ codigo: "nota_requerida" });
        Object.assign(fila, { d_cierre: p.d_cierre, d_siguiente: ds, foto: p.foto });
      }
    }
    base.decisiones.push(fila);
    return ok({ decision: omitir(fila, ["foto"]) });
  },
  importarPrototipo: async (_d: unknown, p: Fila) => {
    const pf = perfil(p.perfil_id);
    if (!pf || pf.rol !== "admin") return ok({ codigo: "perfil_no_valido" });
    const conteos: Fila = { laminas_creadas: 0, laminas_existentes: 0, vinculos: 0, grupos: 0, plan_luis_nuevos: 0, plan_luis_iguales: 0, plan_luis_reemplazados: 0, corrida_creada: false, valores: 0, decisiones: 0, decisiones_ya_importadas: 0 };
    const omitidos: Fila[] = [];
    for (const l of p.laminas) {
      if (base.laminas.some((x) => x.id === l.id)) { conteos.laminas_existentes++; continue; }
      // Como la RPC: un GML con vínculo activo en cualquier lámina → la lámina se omite; una «Otras» activa del género → lamina_duplicada.
      if (l.gml.some((g: Fila) => base.vinculos.some((v) => v.activo && v.gml_id === g.gml_id))) { omitidos.push({ tipo: "lamina", id: l.id, motivo: "gml_en_otra_lamina" }); continue; }
      if (l.es_otras && base.laminas.some((x) => x.activo && x.es_otras && x.genero_id === l.genero_id)) { omitidos.push({ tipo: "lamina", id: l.id, motivo: "lamina_duplicada" }); continue; }
      base.laminas.push({ id: l.id, genero_id: l.genero_id, mundo_id: l.mundo_id, titulo: l.titulo, es_otras: l.es_otras, nota: l.nota, luis_grupo: l.luis_grupo, orden: l.orden, origen: "prototipo", dividida_de: null, version_composicion: 1, activo: true });
      conteos.laminas_creadas++;
      for (const g of l.gml) { base.vinculos.push({ id: randomUUID(), lamina_id: l.id, gml_id: g.gml_id, rol: g.rol, destino_gml_id: g.destino_gml_id, activo: true }); conteos.vinculos++; }
      for (const g of l.grupos) { base.grupos.push({ id: randomUUID(), lamina_id: l.id, grupo: g.grupo, es_resto: g.es_resto, descripcion: g.descripcion, orden: g.orden }); conteos.grupos++; }
    }
    for (const pl of p.plan_luis) {
      const prev = base.plan.find((x) => x.luis_grupo === pl.luis_grupo && x.anio === p.anio && x.activo);
      if (prev && prev.cierre === pl.cierre && prev.siguiente === pl.siguiente && prev.real_anterior === pl.real_anterior && prev.real_ytd === pl.real_ytd) { conteos.plan_luis_iguales++; continue; }
      if (prev) { prev.activo = false; conteos.plan_luis_reemplazados++; } else conteos.plan_luis_nuevos++;
      base.plan.push({ id: randomUUID(), anio: p.anio, activo: true, ...pl });
    }
    let corrida = base.corridas.find((c) => c.anio === p.anio && c.origen === "prototipo" && c.huella === p.corrida.huella);
    if (!corrida) {
      corrida = { id: randomUUID(), anio: p.anio, k_prima: p.corrida.k_prima, parametros: {}, version_motor: null, origen: "prototipo", archivo_prototipo: p.corrida.archivo_prototipo, bloques: p.corrida.bloques, huella_cargas: "proto", huella_maestros: "proto", huella: p.corrida.huella, resumen: p.corrida.resumen, usuario_nombre: pf.nombre, perfil_id: pf.id, activo: true, created_at: ahora() };
      base.corridas.push(corrida);
      base.valoresProto.set(corrida.id, JSON.parse(JSON.stringify(p.corrida.valores)));
      conteos.corrida_creada = true;
      conteos.valores = p.corrida.valores.length;
    }
    for (const d of p.decisiones) {
      if (!base.laminas.some((l) => l.id === d.lamina_id)) { omitidos.push({ tipo: "decision", id: d.lamina_id, motivo: "lamina_fuera_del_archivo" }); continue; }
      if (base.decisiones.some((x) => x.lamina_id === d.lamina_id && x.huella_origen === d.huella_origen)) { conteos.decisiones_ya_importadas++; continue; }
      const de = base.decisiones.filter((x) => x.lamina_id === d.lamina_id && x.anio === p.anio);
      const autor = perfil(d.perfil_id);
      if (!autor) { omitidos.push({ tipo: "decision", id: d.lamina_id, motivo: "usuarios_sin_perfil" }); continue; }
      base.decisiones.push({ id: randomUUID(), lamina_id: d.lamina_id, anio: p.anio, version: (de.reduce((m, x) => Math.max(m, x.version), 0)) + 1, tipo: d.tipo, origen: "prototipo", corrida_id: corrida.id, proyeccion_id: null, gml_ids: d.gml_ids, tiendas: d.tiendas, mix: d.mix, eqmix: d.eqmix, d_cierre: d.d_cierre, d_siguiente: d.d_siguiente, foto: d.foto, nota: d.nota, perfil_id: autor.id, usuario_nombre: autor.nombre, rol: autor.rol, fecha_origen: d.fecha_origen, created_at: ahora(), huella_origen: d.huella_origen });
      conteos.decisiones++;
    }
    const nada = conteos.laminas_creadas + conteos.vinculos + conteos.grupos + conteos.plan_luis_nuevos + conteos.plan_luis_reemplazados + conteos.valores + conteos.decisiones === 0 && !conteos.corrida_creada;
    return ok({ repetida: nada, corrida_id: corrida.id, conteos, omitidos });
  },
};

/** `venta_seguimiento` falsa: claves [gml, nodo, agrupación] y u [ci, -, -, uAct, uAnt]. */
export function ventaSeguimientoFalsa(p: { gml_ids: string[]; desde: string; desde_ant?: string }) {
  const y = Number(p.desde.slice(0, 4));
  const esY2 = p.desde === p.desde_ant;
  const claves: unknown[] = [];
  const u: unknown[] = [];
  for (const g of p.gml_ids) for (const [am, v] of Object.entries(VENTA_AG[g] ?? {})) {
    claves.push([g, null, am]);
    u.push([claves.length - 1, null, null, esY2 ? v[0] : v[2], esY2 ? v[0] : v[1]]);
  }
  void y;
  return { cargas: {}, claves, grupos: [], u };
}
export const sha = (t: string) => createHash("sha256").update(t).digest("hex");
