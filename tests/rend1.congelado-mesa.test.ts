import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { congeladoEnProfundidad, huellaProfunda } from "./rend1.huella";
import { NextRequest } from "next/server";

/**
 * REND 1 · P5 (R5) para la Mesa: sus GET reciben los maestros CONGELADOS (como los sirve la caché de `leerMaestros`, el mismo objeto en todas
 * las peticiones) y responden igual que con los maestros sin congelar (la referencia de C-12, `cobertura.igualdad-mesa.golden.json`), sin mutarlos.
 * Cobertura entra por el mismo `leerCtx` y de los maestros solo lee `mundos` y `nodos` (tipos `readonly` en `cobertura/insumos.ts`); su ruta
 * necesita la base de `cobertura.servicio.test.ts` y no se repite aquí. Mismo mundo y misma base simulada que `cobertura.igualdad-mesa.test.ts`.
 *
 * Origen del mundo (de C-12): M16 T1, C-12 (ficha 16 §3.4 condición 3): extraer `resumenesDeLaminas` de `leerMesa` no cambia la Mesa. Hasta esta tanda ninguna prueba ejercitaba
 * `leerMesa`; esta la recorre con el servicio real y `@/lib/mesa/consultas` simulada (la base en memoria de `mesa.qa.mundo.ts`) y compara la salida de
 * los tres grupos y de varios filtros con la referencia guardada ANTES de la extracción (`cobertura.igualdad-mesa.golden.json`, generada una sola vez
 * sobre ac2c806; no se regenera). Cifras inventadas.
 *
 * El mundo: corrida de Claudio de nov-26; «Polos Alfa» aprobada; «Jeans y bermudas» aprobada y después con un GML más (desactualizada); «Otras líneas
 * menores» con ajustes; «Blusas» (Mujer) pendiente. Los ids que el mundo crea al azar (corridas y decisiones) se reemplazan por rótulos estables.
 */

const rolActual = vi.hoisted(() => ({ rol: "planner" as "admin" | "planner" }));
vi.mock("@/lib/auth/guard", async () => {
  const { USUARIOS } = await import("./mesa.qa.mundo");
  const pasa = () => {
    const u = USUARIOS[rolActual.rol];
    return { user: { id: u.id }, perfil: { id: u.id, email: u.email, nombre: u.nombre, rol: u.rol, activo: true }, rol: u.rol, response: null };
  };
  return { requireUser: async () => pasa(), requirePlanner: async () => pasa(), requireAdmin: async () => pasa() };
});
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));
vi.mock("@/lib/tiendas/estado", async (original) => {
  const { base } = await import("./mesa.qa.mundo");
  return { ...(await original<object>()), hoyLima: () => base.hoy };
});
vi.mock("@/lib/curvas/consultas", async () => {
  const { base, TIENDAS } = await import("./mesa.qa.mundo");
  return { leerCargasPublicadas: async () => ({ data: { ...base.cargas }, error: null }), leerTiendas: async () => ({ data: TIENDAS, error: null }) };
});
const maestros = vi.hoisted(() => ({ valor: null as unknown, llamadas: [] as unknown[] }));
vi.mock("@/lib/direccion/contexto", async () => {
  const { NODOS, MUNDOS, GENEROS } = await import("./mesa.qa.mundo");
  const { congelar } = await import("@/lib/direccion/cache");
  // El mismo objeto, congelado en profundidad, en todas las llamadas: lo que entrega la caché por época.
  maestros.valor = congelar({
    generos: GENEROS.map((g) => ({ id: g.id, nombre: g.nombre, es_resto: false })),
    mundos: MUNDOS.map((m) => ({ ...m })),
    nodos: NODOS.map((n) => ({ ...n })),
    agrupacionesMarca: [],
    unidadesMarca: [],
    tiendas: [],
    huella: "maestros-qa",
    tablero: { nombres: { linea: new Map() } },
  });
  return {
    leerMaestros: async (_d: unknown, o?: unknown) => {
      maestros.llamadas.push(o ?? null);
      return { respuesta: null, data: maestros.valor };
    },
  };
});
vi.mock("@/lib/proyeccion/consultas", async () => {
  const { base } = await import("./mesa.qa.mundo");
  return { listarProyeccionesDb: async () => ({ data: base.proyecciones.map((p) => ({ ...p })), error: null }) };
});
vi.mock("@/lib/seguimiento/consultas", async () => {
  const { ventaSeguimientoFalsa } = await import("./mesa.qa.mundo");
  return { leerVentaSeguimiento: async (_d: unknown, p: Parameters<typeof ventaSeguimientoFalsa>[0]) => ({ data: ventaSeguimientoFalsa(p), error: null }) };
});
vi.mock("@/lib/arbol/consultas", async () => {
  const { GENEROS, MUNDOS, LINEAS, NODOS } = await import("./mesa.qa.mundo");
  return {
    cargarEstadoArbol: async () => ({ estado: { generos: GENEROS, mundos: MUNDOS, lineas: LINEAS, nodos: NODOS.map((n) => ({ id: n.id, genero_id: n.genero_id, mundo_id: n.mundo_id, linea_id: n.linea_id, activo: n.activo })), equivalencias: [] }, error: null }),
    leerTodo: async () => ({ data: [], error: null }),
  };
});
vi.mock("@/lib/mesa/consultas", async () => (await import("./mesa.qa.mundo")).consultasFalsas);
vi.mock("@/lib/mesa/servicio-stock", async (original) => ({ ...(await original<object>()), leerContextoStock: async () => ({ data: null, respuesta: null }) }));

const { base, reiniciar, NODOS, M_URB, PROY, T1, T5 } = await import("./mesa.qa.mundo");
const { POST: postCorridas } = await import("@/app/api/mesa/corridas/route");
const { GET: getLamina } = await import("@/app/api/mesa/laminas/[id]/route");
const { POST: postAjustes } = await import("@/app/api/mesa/laminas/[id]/ajustes/route");
const { POST: postAprobar } = await import("@/app/api/mesa/laminas/[id]/aprobar/route");
const { leerMesa, vaciarCachesMesa } = await import("@/lib/mesa/servicio");
const { GET: getMesa } = await import("@/app/api/mesa/route");
const { GET: getOpciones } = await import("@/app/api/mesa/opciones/route");
const { GET: getEstado } = await import("@/app/api/mesa/estado/route");
const { GET: getVersiones } = await import("@/app/api/mesa/laminas/[id]/versiones/route");
const { GET: getPendientes } = await import("@/app/api/mesa/pendientes/route");
const { GET: getEscrituras } = await import("@/app/api/mesa/escrituras/route");
const { GET: getExportar } = await import("@/app/api/mesa/exportar/route");
const { mesaQuerySchema } = await import("@/lib/mesa/esquemas");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- respuestas JSON de la API en la prueba
const pedir = (ruta: string, cuerpo?: unknown) =>
  new NextRequest(`http://localhost${ruta}`, cuerpo === undefined ? { method: "GET" } : { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const leer = async (r: Response) => ({ s: r.status, j: (await r.json()) as Json });
const lamina = async (id: string) => (await leer(await getLamina(pedir(`/api/mesa/laminas/${id}`), ctx(id)))).j.data as Json;
const visto = (d: Json) => ({
  cierre: { claudio: d.cierre.claudio, vector2: d.cierre.vector2, luis: d.cierre.luis },
  siguiente: { claudio: d.siguiente.claudio, vector2: d.siguiente.vector2, luis: d.siguiente.luis },
  aperturas: Object.fromEntries((d.aperturas as Json[]).map((a) => [a.tienda_id, a.vector2])),
});
const cuerpo = (d: Json, extra: Json = {}) => ({
  anio: 2026,
  version_vista: d.version,
  corrida_id: d.corrida.id,
  proyeccion_id: PROY,
  tiendas: { cierre: {}, siguiente: {} },
  mix: {},
  cierre: { fuente: "claudio", valor_manual: null },
  siguiente: { fuente: "claudio", valor_manual: null },
  visto: visto(d),
  nota: null,
  ...extra,
});

const GOLDEN = new URL("./cobertura.igualdad-mesa.golden.json", import.meta.url);

/** Reemplaza los ids al azar del mundo (corridas, decisiones, vínculos) por rótulos estables, en orden de aparición. */
function estable(valor: unknown): unknown {
  let texto = JSON.stringify(valor);
  const azar = [...base.corridas.map((c) => String(c.id)), ...base.decisiones.map((d) => String(d.id)), ...base.vinculos.map((v) => String(v.id))];
  azar.forEach((id, i) => {
    texto = texto.split(id).join(`id-${i}`);
  });
  return JSON.parse(texto) as unknown;
}

const CONSULTAS: Record<string, Record<string, string>> = {
  hombre: { grupo: "hombre" },
  mujer: { grupo: "mujer" },
  infantil: { grupo: "infantil" },
  hombre_con_anio: { grupo: "hombre", anio: "2026" },
  hombre_proyeccion: { grupo: "hombre", proyeccion: PROY },
  hombre_pendientes: { grupo: "hombre", estado: "pendientes" },
  hombre_aprobadas: { grupo: "hombre", estado: "aprobadas" },
  hombre_con_luis: { grupo: "hombre", estado: "con_luis" },
  hombre_mundo: { grupo: "hombre", mundo: M_URB },
  hombre_busqueda_otras: { grupo: "hombre", q: "casacas" },
  hombre_busqueda_polos: { grupo: "hombre", q: "polos" },
};

let huellaInicial = "";

beforeAll(async () => {
  reiniciar("mesa");
  vaciarCachesMesa();
  rolActual.rol = "planner";
  huellaInicial = huellaProfunda(maestros.valor);
  expect((await leer(await postCorridas(pedir("/api/mesa/corridas", { anio: 2026 })))).s).toBe(201);
  const polos = await lamina("polos-alfa");
  expect((await leer(await postAprobar(pedir("/api/mesa/laminas/polos-alfa/aprobar", cuerpo(polos)), ctx("polos-alfa")))).s).toBe(201);
  const jeans = await lamina("jeans-bermudas");
  const apJ = await leer(await postAprobar(pedir("/api/mesa/laminas/jeans-bermudas/aprobar", cuerpo(jeans, { tiendas: { cierre: {}, siguiente: { [T5]: 50 } } })), ctx("jeans-bermudas")));
  expect(apJ.s).toBe(201);
  base.vinculos.push({ id: "00000000-0000-4000-8000-00000000ff01", lamina_id: "jeans-bermudas", gml_id: NODOS[4].id, rol: "propio", destino_gml_id: null, activo: true });
  const otras = await lamina("otras-urbano");
  const aj = await leer(
    await postAjustes(
      pedir("/api/mesa/laminas/otras-urbano/ajustes", { anio: 2026, version_vista: otras.version, corrida_id: otras.corrida.id, proyeccion_id: PROY, tiendas: { cierre: {}, siguiente: { [T1]: 70 } }, mix: {}, nota: null }),
      ctx("otras-urbano")
    )
  );
  expect(aj.s).toBe(201);
  vaciarCachesMesa();
});

describe("P5 · la Mesa y Cobertura con los maestros congelados (R5)", () => {
  it("los maestros que reciben están congelados en profundidad", () => {
    expect(congeladoEnProfundidad(maestros.valor)).toBe(true);
  });

  it("leerMesa responde lo mismo que con los maestros sin congelar (la referencia de C-12)", async () => {
    const golden = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, unknown>;
    for (const [nombre, q] of Object.entries(CONSULTAS)) {
      const r = await leerMesa(mesaQuerySchema.parse(q));
      expect(r.respuesta, nombre).toBeNull();
      expect(estable(r.data), nombre).toEqual(golden[nombre]);
    }
  });

  it("los GET de la Mesa no fallan con los maestros congelados y no los tocan", async () => {
    const respuestas = await Promise.all([
      getMesa(pedir("/api/mesa?grupo=hombre")),
      getOpciones(pedir("/api/mesa/opciones")),
      getEstado(pedir("/api/mesa/estado")),
      getLamina(pedir("/api/mesa/laminas/polos-alfa"), ctx("polos-alfa")),
      getVersiones(pedir("/api/mesa/laminas/polos-alfa/versiones"), ctx("polos-alfa")),
      getPendientes(pedir("/api/mesa/pendientes")),
      getEscrituras(pedir("/api/mesa/escrituras")),
      getExportar(pedir("/api/mesa/exportar?grupo=hombre")),
    ]);
    for (const [i, r] of respuestas.entries()) expect(r.status, `${i}: ${(await r.clone().text()).slice(0, 200)}`).toBeLessThan(500);
    expect(huellaProfunda(maestros.valor)).toBe(huellaInicial);
    // Los GET piden los maestros sin `fresco` (de la caché); los POST de arriba, con `fresco: true` (R4).
    expect(maestros.llamadas).toContainEqual({ fresco: true });
    expect(maestros.llamadas).toContainEqual({ fresco: undefined });
  });
});
