import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { IDS, llamadasA, reiniciarEscenario, tabla } from "./e1.fake-db";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./e1.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./e1.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});

import { GET as listar, POST as crear } from "@/app/api/compras/proveedores/route";
import { PATCH as editar } from "@/app/api/compras/proveedores/[id]/route";
import type { ProveedorFichaApi, ProveedorListadoApi } from "@/lib/proveedores/tipos-api";

/**
 * Ficha 08k: el alta rápida acepta un contacto (R21), el listado y la ficha traen `contacto_compras` (R15) y se puede completar el contacto
 * de un proveedor inactivo (R13). Base en memoria de `e1.fake-db.ts`. Todo inventado.
 */

const URL_BASE = "http://localhost/api/compras/proveedores";
const get = () => new NextRequest(URL_BASE);
const enviar = (metodo: string, ruta: string, cuerpo: unknown) =>
  new NextRequest(`${URL_BASE}${ruta}`, { method: metodo, headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const leer = async <T>(r: Response) => ({ status: r.status, ...((await r.json()) as { data: T; error?: string; codigo?: string; parecidos?: { id: string; nombre: string }[] }) });

const CONTACTO = { nombre: "Rita Rápida", telefono: "+51 999 222 333", correo: "rita@hilados.ejemplo.pe" };

beforeEach(() => {
  reiniciarEscenario(); // planner
});

describe("R21 · crear con contacto en el alta rápida", () => {
  it("crea el proveedor y su contacto principal en UNA llamada a guardar_proveedor; la ficha trae contacto_compras: true", async () => {
    const r = await leer<ProveedorFichaApi>(await crear(enviar("POST", "", { modo: "rapido", nombre: "Hilados Andinos SAC", contacto: CONTACTO })));
    expect(r.status).toBe(201);
    expect(r.data.contacto_compras).toBe(true);
    expect(r.data.faltan).not.toContain("contacto");
    expect(r.data.contactos).toEqual([expect.objectContaining({ ...CONTACTO, es_principal: true })]);
    const llamadas = llamadasA("guardar_proveedor");
    expect(llamadas).toHaveLength(1);
    expect(JSON.stringify(llamadas[0].args)).toContain(CONTACTO.correo);
  });

  it.each([
    ["teléfono vacío", { ...CONTACTO, telefono: "" }],
    ["teléfono de 5 dígitos", { ...CONTACTO, telefono: "12-345" }],
    ["correo sin formato", { ...CONTACTO, correo: "rita-sin-arroba" }],
    ["sin correo", { nombre: CONTACTO.nombre, telefono: CONTACTO.telefono }],
    ["nombre vacío", { ...CONTACTO, nombre: "  " }],
  ])("un contacto con %s → 400 y no se crea nada", async (_caso, contacto) => {
    const antes = tabla("proveedores").length;
    const r = await leer(await crear(enviar("POST", "", { modo: "rapido", nombre: "Hilados Andinos SAC", contacto })));
    expect(r.status).toBe(400);
    expect(llamadasA("guardar_proveedor")).toHaveLength(0);
    expect(tabla("proveedores")).toHaveLength(antes);
  });

  it("sin contacto, todo como hoy (08c R12): crea con «Ficha incompleta» y contacto_compras: false", async () => {
    const r = await leer<ProveedorFichaApi>(await crear(enviar("POST", "", { modo: "rapido", nombre: "Hilados Andinos SAC" })));
    expect(r.status).toBe(201);
    expect(r.data.contactos).toEqual([]);
    expect(r.data.contacto_compras).toBe(false);
    expect(r.data.faltan).toContain("contacto");
  });

  it("con un parecido y sin confirmar_parecido → 409 nombre_parecido, también con contacto", async () => {
    const r = await leer(await crear(enviar("POST", "", { modo: "rapido", nombre: "Feria Sure", contacto: CONTACTO })));
    expect([r.status, r.codigo]).toEqual([409, "nombre_parecido"]);
    expect(llamadasA("guardar_proveedor")).toHaveLength(0);
  });
});

describe("R15 · el listado trae contacto_compras con la misma regla que la ficha", () => {
  it("«Proveedor Norte» (Ana Prueba, con teléfono de 6 dígitos o más y correo) sí; los que no tienen contacto, no", async () => {
    const r = await leer<ProveedorListadoApi[]>(await listar(get()));
    expect(r.status).toBe(200);
    for (const p of r.data) expect(typeof p.contacto_compras, p.nombre).toBe("boolean");
    expect(r.data.find((p) => p.nombre === "Proveedor Norte")?.contacto_compras).toBe(true);
    expect(r.data.find((p) => p.nombre === "Feria Sur")?.contacto_compras).toBe(false);
  });
});

describe("R13 · se puede completar el contacto de un proveedor inactivo", () => {
  it("PATCH sobre un inactivo con un contacto válido → 200 y contacto_compras: true", async () => {
    const delta = tabla("proveedores").find((p) => p.id === IDS.provDelta);
    expect(delta?.activo).toBe(false);
    const cuerpo = { nombre: "Textiles Delta Ltd.", codigo: "DELTA", pais: "China", revision: Number(delta?.revision ?? 0), contactos: [{ ...CONTACTO, es_principal: true }] };
    const r = await leer<ProveedorFichaApi>(await editar(enviar("PATCH", `/${IDS.provDelta}`, cuerpo), ctx(IDS.provDelta)));
    expect(r.status, JSON.stringify(r)).toBe(200);
    expect(r.data.contacto_compras).toBe(true);
  });
});
