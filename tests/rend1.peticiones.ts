import { readFileSync } from "node:fs";
import path from "node:path";
import { GET as estadoInicial } from "@/app/api/proyeccion/route";
import { GET as viva } from "@/app/api/proyeccion/viva/route";
import { GET as leerUna } from "@/app/api/proyeccion/proyecciones/[id]/route";
import { GET as lineas } from "@/app/api/proyeccion/proyecciones/[id]/lineas/route";
import { GET as matriz } from "@/app/api/proyeccion/proyecciones/[id]/matriz/route";
import { GET as mensual } from "@/app/api/proyeccion/proyecciones/[id]/mensual/route";
import { GET as segOpciones } from "@/app/api/seguimiento/opciones/route";
import { GET as seguimiento } from "@/app/api/seguimiento/route";
import { GET as segDetalle } from "@/app/api/seguimiento/detalle/route";
import { GET as segResumen } from "@/app/api/seguimiento/resumen/route";
import { GET as marcas } from "@/app/api/marcas/route";
import { GET as gmlEspecial } from "@/app/api/marcas/gml-especial/route";
import { GET as gmlVigentes } from "@/app/api/marcas/gml-especial/vigentes/route";
import { GET as arbol } from "@/app/api/arbol/route";
import { GET as agrupacionesMarca } from "@/app/api/agrupaciones-marca/route";
import { GET as tiendas } from "@/app/api/tiendas/route";
import { FORMAL, LINEA_E, MARCAS, VIVA, base, conteo, ctxId, get, type Grabada } from "./rend1.escenario";
import { ALFA, GEN_H, LINEA_POLOS, POLOS, REF, URB } from "./seguimiento.fixture";


/**
 * REND 1 (§6.1): las peticiones de §3 que comparan P0/P1 (Proyección, Seguimiento, marcas y árbol), los grupos de P2 y la medida de rondas. Lo
 * importan las pruebas después de sus `vi.mock` (base falsa del escenario de `rend1.escenario.ts`).
 */

export const ARCHIVO_PROYECCION = path.join(__dirname, "rend1.igualdad-proyeccion.golden.json");

export type Conteo = ReturnType<typeof conteo>;
export type GoldenProyeccion = {
  respuestas: Record<string, Grabada>;
  antes: {
    porRuta: Record<string, Conteo>;
    grupos: Record<string, { frio: Conteo; caliente: Conteo; rondasFrio: number }>;
    maxEnVuelo: Record<string, number>;
  };
};

const URL_P = "/api/proyeccion/proyecciones";
export const PETICIONES: Record<string, () => Promise<Response>> = {
  "GET /api/proyeccion": () => estadoInicial(),
  "GET /api/proyeccion/viva": () => viva(),
  "GET /proyecciones/[viva]": () => leerUna(get(`${URL_P}/${VIVA}`), ctxId(VIVA)),
  "GET /proyecciones/[ref]": () => leerUna(get(`${URL_P}/${REF}`), ctxId(REF)),
  "GET /lineas": () => lineas(get(`${URL_P}/${VIVA}/lineas`), ctxId(VIVA)),
  "GET /lineas?genero&mundo": () => lineas(get(`${URL_P}/${VIVA}/lineas`, { genero_id: GEN_H, mundo_id: URB }), ctxId(VIVA)),
  "GET /lineas?linea=polos": () => lineas(get(`${URL_P}/${VIVA}/lineas`, { genero_id: GEN_H, mundo_id: URB, linea_id: LINEA_POLOS }), ctxId(VIVA)),
  "GET /lineas?linea=camisas": () => lineas(get(`${URL_P}/${VIVA}/lineas`, { genero_id: GEN_H, mundo_id: FORMAL, linea_id: LINEA_E }), ctxId(VIVA)),
  "GET /lineas?q": () => lineas(get(`${URL_P}/${VIVA}/lineas`, { q: "pol" }), ctxId(VIVA)),
  "GET /lineas [ref]": () => lineas(get(`${URL_P}/${REF}/lineas`, { genero_id: GEN_H }), ctxId(REF)),
  "GET /matriz": () => matriz(get(`${URL_P}/${VIVA}/matriz`), ctxId(VIVA)),
  "GET /matriz?por=agrupacion_marca": () => matriz(get(`${URL_P}/${VIVA}/matriz`, { por: "agrupacion_marca", temporada: "invierno" }), ctxId(VIVA)),
  "GET /mensual": () => mensual(get(`${URL_P}/${VIVA}/mensual`), ctxId(VIVA)),
  "GET /mensual?mismas&por_agrupacion": () => mensual(get(`${URL_P}/${VIVA}/mensual`, { bloque: "mismas", por_agrupacion: "1", genero_id: GEN_H }), ctxId(VIVA)),
  "GET /api/seguimiento/opciones": () => segOpciones(),
  "GET /api/seguimiento": () => seguimiento(get("/api/seguimiento")),
  "GET /api/seguimiento?referencia=ref": () => seguimiento(get("/api/seguimiento", { referencia: REF })),
  "GET /api/seguimiento?referencia=ref&segmento=mismas": () => seguimiento(get("/api/seguimiento", { referencia: REF, segmento: "mismas" })),
  "GET /api/seguimiento/detalle": () => segDetalle(get("/api/seguimiento/detalle", { referencia: REF, gml_id: POLOS })),
  "GET /api/seguimiento/detalle (nodo inexistente)": () => segDetalle(get("/api/seguimiento/detalle", { referencia: REF, gml_id: "99999999-0000-4000-8000-000000000001" })),
  "GET /api/seguimiento/detalle (segmento inexistente)": () => segDetalle(get("/api/seguimiento/detalle", { referencia: REF, gml_id: POLOS, segmento: "99999999-0000-4000-8000-000000000002" })),
  "GET /api/seguimiento/resumen": () => segResumen(),
  "GET /api/marcas": () => marcas(get("/api/marcas")),
  "GET /api/marcas?incluir_inactivos": () => marcas(get("/api/marcas", { incluir_inactivos: "1" })),
  "GET /api/marcas?agrupacion_id": () => marcas(get("/api/marcas", { agrupacion_id: ALFA })),
  "GET /api/marcas/gml-especial": () => gmlEspecial(get("/api/marcas/gml-especial")),
  "GET /api/marcas/gml-especial?incluir_inactivas&marca_id": () => gmlEspecial(get("/api/marcas/gml-especial", { incluir_inactivas: "1", marca_id: MARCAS[0] })),
  "GET /api/marcas/gml-especial/vigentes": () => gmlVigentes(),
  "GET /api/arbol": () => arbol(get("/api/arbol")),
  "GET /api/arbol?incluir_inactivos": () => arbol(get("/api/arbol", { incluir_inactivos: "1" })),
};

/** P8: `GET /api/marcas` con cada rol (el comprador recibe la vista sin configuración de planificación). */
export const ROLES_MARCAS = ["admin", "planner", "gerente_compras", "comprador"] as const;

/** P2: los grupos de peticiones simultáneas de cada pantalla. */
export const GRUPOS: Record<string, string[]> = {
  // La primera carga de Proyección: el estado (con la salud de la viva), la viva, «Por línea» y la Matriz.
  proyeccion: ["GET /api/proyeccion", "GET /proyecciones/[viva]", "GET /lineas", "GET /matriz"],
  seguimiento: ["GET /api/seguimiento/opciones", "GET /api/seguimiento", "GET /api/seguimiento/resumen"],
  maestros: ["GET /api/arbol", "GET /api/marcas", "GET /maestros/agrupaciones-marca", "GET /maestros/tiendas"],
};
export const EXTRA: Record<string, () => Promise<Response>> = {
  "GET /maestros/agrupaciones-marca": () => agrupacionesMarca(get("/api/agrupaciones-marca")),
  "GET /maestros/tiendas": () => tiendas(get("/api/tiendas")),
};
export const pedir = (nombre: string) => (PETICIONES[nombre] ?? EXTRA[nombre])();

/** Cuántas rondas de consultas hizo una carga: con `DEMORA_RONDAS` ms por consulta, el tiempo total dividido por la demora. */
const DEMORA_RONDAS = 40;
export async function rondas(nombres: string[]): Promise<number> {
  base.demoraMs = DEMORA_RONDAS;
  const t0 = performance.now();
  await Promise.all(nombres.map(pedir));
  const t = performance.now() - t0;
  base.demoraMs = 0;
  return Math.round(t / DEMORA_RONDAS);
}


export const goldenProyeccion = (): GoldenProyeccion => JSON.parse(readFileSync(ARCHIVO_PROYECCION, "utf8")) as GoldenProyeccion;
export { marcas as rutaMarcas };
