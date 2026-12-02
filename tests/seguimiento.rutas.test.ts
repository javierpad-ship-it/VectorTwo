import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./seguimiento.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});
vi.mock("@/lib/direccion/contexto", async (original) => {
  const real = await original<typeof import("@/lib/direccion/contexto")>();
  const fx = await import("./seguimiento.fake-db");
  return { ...real, leerMaestros: async () => ({ data: fx.maestrosSeguimiento(), respuesta: null }) };
});
vi.mock("@/lib/tiendas/estado", async (original) => {
  const soporte = await import("./direccion.soporte");
  return { ...(await original<typeof import("@/lib/tiendas/estado")>()), hoyLima: () => soporte.relojDePrueba.hoy };
});

import { NextRequest } from "next/server";
import { GET as detalle } from "@/app/api/seguimiento/detalle/route";
import { GET as opciones } from "@/app/api/seguimiento/opciones/route";
import { GET as resumen } from "@/app/api/seguimiento/resumen/route";
import { GET as revisionesGet, POST as revisionesPost } from "@/app/api/seguimiento/revisiones/route";
import { GET as seguimiento } from "@/app/api/seguimiento/route";
import { vaciarCachesSeguimiento } from "@/lib/seguimiento/servicio";
import { estadoRol } from "./direccion.fake-db";
import { relojDePrueba } from "./direccion.soporte";
import { base, reiniciar, sembrarCaso } from "./seguimiento.fake-db";
import { POLOS, REF } from "./seguimiento.fixture";

/** Ficha 07i · rutas del seguimiento con los guards falsos: roles, validación de la consulta y del cuerpo antes de leer datos. Sintético. */

const URL = "http://localhost/api/seguimiento";
const pedir = (ruta: string, consulta = "") => new NextRequest(`${URL}${ruta}${consulta}`);
const enviar = (cuerpo: string, tipo = "application/json") => new NextRequest(`${URL}/revisiones`, { method: "POST", body: cuerpo, headers: { "content-type": tipo } });
const leer = async (r: Response) => (await r.json()) as { data?: unknown; error?: string; codigo?: string };

const LECTURAS: [string, (r: NextRequest) => Promise<Response>][] = [
  ["", seguimiento],
  ["/detalle", detalle],
  ["/revisiones", revisionesGet],
];

beforeEach(() => {
  reiniciar();
  vaciarCachesSeguimiento();
  relojDePrueba.hoy = "2026-12-05";
  estadoRol.rol = "planner";
  sembrarCaso();
});

describe("roles", () => {
  it("el comprador recibe 403 y sin sesión 401 en las seis; nada se escribe", async () => {
    for (const rol of ["comprador", "sin_sesion"] as const) {
      estadoRol.rol = rol;
      const esperado = rol === "comprador" ? 403 : 401;
      for (const [ruta, h] of LECTURAS) expect((await h(pedir(ruta, `?referencia=${REF}&gml_id=${POLOS}`))).status, `${rol} ${ruta}`).toBe(esperado);
      expect((await opciones()).status).toBe(esperado);
      expect((await resumen()).status).toBe(esperado);
      expect((await revisionesPost(enviar("{}"))).status).toBe(esperado);
    }
    expect(base.tablas.revisiones_seguimiento ?? []).toEqual([]);
  });

  it("admin y planner leen", async () => {
    for (const rol of ["admin", "planner"] as const) {
      estadoRol.rol = rol;
      expect((await seguimiento(pedir(""))).status, rol).toBe(200);
      expect((await opciones()).status, rol).toBe(200);
    }
  });
});

describe("validación (400 antes de leer datos)", () => {
  it("parámetro repetido, desconocido o mal formado", async () => {
    const repetido = await seguimiento(pedir("", "?segmento=red&segmento=mismas"));
    expect(repetido.status).toBe(400);
    expect((await leer(repetido)).error).toMatch(/repetido/);
    expect((await seguimiento(pedir("", "?otro=1"))).status).toBe(400);
    expect((await seguimiento(pedir("", "?referencia=no-es-uuid"))).status).toBe(400);
    expect((await detalle(pedir("/detalle", ""))).status).toBe(400);
    expect((await revisionesGet(pedir("/revisiones", `?referencia=${REF}&clave=total`))).status).toBe(400);
  });

  it("POST: el cuerpo no admite foto ni autor; tipo de contenido JSON; nota corta con su código", async () => {
    const valido = { referencia_id: REF, ambito: "gml", clave: POLOS, accion: "ajustar", hasta_ventana: "2026-11", huella_cargas: "a".repeat(32) };
    for (const extra of [{ foto: {} }, { usuario_nombre: "Otro" }, { perfil_id: REF }]) {
      const r = await revisionesPost(enviar(JSON.stringify({ ...valido, ...extra })));
      expect(r.status, JSON.stringify(extra)).toBe(400);
    }
    expect((await revisionesPost(enviar(JSON.stringify(valido), "text/plain"))).status).toBe(415);
    expect((await revisionesPost(enviar("no es json"))).status).toBe(400);
    // Con la huella de otra ventana, el servicio responde `datos_cambiados` (pasó la validación de la forma).
    const r = await revisionesPost(enviar(JSON.stringify(valido)));
    expect(r.status).toBe(409);
    expect((await leer(r)).codigo).toBe("datos_cambiados");
  });
});
