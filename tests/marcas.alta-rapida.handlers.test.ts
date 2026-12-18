import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", async () => (await import("./direccion.fake-db")).guardFalso());
vi.mock("@/lib/supabase/admin", async () => {
  const { clienteFalso } = await import("./proyeccion.fake-db");
  return { supabaseAdmin: () => clienteFalso() };
});

import { POST as altaRapida } from "@/app/api/marcas/alta-rapida/route";
import { POST as crearMarca } from "@/app/api/marcas/route";
import { POST as importarMarcas } from "@/app/api/marcas/importar/route";
import { POST as marcasNuevas } from "@/app/api/ventas/marcas-nuevas/route";
import { epocaMaestros, tieneEpoca } from "@/lib/api/epoca-maestros";
import { crearMarcaSchema, editarMarcaSchema, MENSAJE_NOMBRE_FORMULA } from "@/lib/marcas/esquemas";
import { reiniciarLimites } from "@/lib/seguridad/limites-rutas";
import type { MarcaFila, MarcaParecidaApi } from "@/lib/marcas/tipos-api";
import { estadoRol } from "./direccion.fake-db";
import { estado as base, reiniciar, sembrar, type ErrorFalso, type Fila } from "./proyeccion.fake-db";
import { AGR_08N, MARCA_08N } from "./fixtures/compras-08n";

/**
 * 08n · R13 (alta rápida de marca, `POST /api/marcas/alta-rapida`) y R14 (autoría en los tres caminos de siempre), de punta a punta por las
 * rutas con la base falsa de M7. Marcas parecidas de §5.0: BRISSA (VALOR), BRISA KIDS (MID VALUE), BRISOL (desactivada) y CORAL MODA (código
 * CORAL, que no sale de su nombre). Más una cabeza de conjunto al barrer (ALFA) con un miembro parecido a «BRISA» (BRISA SPORT), para
 * `cuenta_como` y `admite_lote`. Todo inventado.
 */

type Json = { data?: unknown; error?: string; codigo?: string; marca?: { id: string; nombre: string; activo: boolean; agrupacion: { id: string; nombre: string } }; parecidas?: MarcaParecidaApi[] };

const AGR_INACTIVA = "90000000-0000-4000-8000-000000000099";
const AGR_INEXISTENTE = "90000000-0000-4000-8000-000000000098";
const ALFA = "b0000000-0000-4000-8000-000000000090";
const BRISA_SPORT = "b0000000-0000-4000-8000-000000000091";

const enviar = (ruta: string, cuerpo: unknown) =>
  new NextRequest(`http://localhost${ruta}`, { method: "POST", body: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });
const alta = (cuerpo: unknown) => altaRapida(enviar("/api/marcas/alta-rapida", cuerpo));
const cuerpo = async (r: Response) => (await r.json()) as Json;
const marcas = () => base.tablas.marcas ?? [];
const marcaLlamada = (nombre: string) => marcas().find((m) => m.nombre === nombre);

const marca = (id: string, nombre: string, codigo: string, agrupacion: string, extra: Fila = {}): Fila => ({
  id,
  nombre,
  codigo,
  agrupacion_marca_id: agrupacion,
  activo: true,
  tratamiento_especial: false,
  modalidad_tratamiento: null,
  nota_tratamiento: null,
  resto_al_barrer: false,
  conjunto_marca_id: null,
  origen: null,
  perfil_id: null,
  usuario_nombre: null,
  ...extra,
});

function sembrarEscenario(): void {
  reiniciar();
  sembrar("agrupaciones_marca", [
    { id: AGR_08N.valor, codigo: "VALOR", nombre: "VALOR", orden: 1, activo: true },
    { id: AGR_08N.midValue, codigo: "MID_VALUE", nombre: "MID VALUE", orden: 2, activo: true },
    { id: AGR_INACTIVA, codigo: "VIEJA", nombre: "VIEJA", orden: 3, activo: false },
  ]);
  sembrar("marcas", [
    marca(MARCA_08N.brissa, "BRISSA", "BRISSA", AGR_08N.valor),
    marca(MARCA_08N.brisaKids, "BRISA KIDS", "BRISA_KIDS", AGR_08N.midValue),
    marca(MARCA_08N.brisol, "BRISOL", "BRISOL", AGR_08N.valor, { activo: false }),
    marca(MARCA_08N.coralModa, "CORAL MODA", "CORAL", AGR_08N.valor),
    marca(ALFA, "ALFA", "ALFA", AGR_08N.valor, { tratamiento_especial: true, modalidad_tratamiento: "barrido" }),
    marca(BRISA_SPORT, "BRISA SPORT", "BRISA_SPORT", AGR_08N.valor, { conjunto_marca_id: ALFA }),
  ]);
}

beforeEach(() => {
  sembrarEscenario();
  reiniciarLimites();
  estadoRol.rol = "planner";
  estadoRol.perfil = { id: "a0000008-0000-4000-8000-000000000001", email: "planner@example.com", nombre: "Paula Planner", activo: true };
});

describe("R13 · alta rápida de marca", () => {
  it.each(["admin", "planner", "gerente_compras", "comprador"] as const)("%s crea «BRISA NUEVA» con VALOR y `confirmar_parecida` → 201 con autoría", async (rol) => {
    estadoRol.rol = rol;
    const r = await alta({ nombre: "brisa  nueva", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const fila = (await cuerpo(r)).data as MarcaFila;
    expect(fila.nombre).toBe("BRISA NUEVA");
    expect(fila.codigo).toBe("BRISA_NUEVA");
    expect(fila.agrupacion_marca_id).toBe(AGR_08N.valor);
    const guardada = marcaLlamada("BRISA NUEVA");
    expect(guardada).toMatchObject({
      codigo: "BRISA_NUEVA",
      agrupacion_marca_id: AGR_08N.valor,
      tratamiento_especial: false,
      origen: "importador_compras",
      perfil_id: estadoRol.perfil.id,
      usuario_nombre: "Paula Planner",
    });
    // Modalidad, nota y conjunto: ni se mandan (quedan en el valor por defecto de la columna, nulo).
    expect(guardada?.modalidad_tratamiento ?? null).toBeNull();
    expect(guardada?.nota_tratamiento ?? null).toBeNull();
    expect(guardada?.conjunto_marca_id ?? null).toBeNull();
  });

  it("el comprador recibe la fila sin configuración de planificación; el planner, con autoría", async () => {
    estadoRol.rol = "comprador";
    const delComprador = (await cuerpo(await alta({ nombre: "MARCA UNO", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true }))).data as MarcaFila;
    expect(delComprador).toMatchObject({ origen: null, creada_por: null, creada_at: null, gml_asignados: 0, gml_vigentes: 0, conjunto: null, miembros: 0, modalidad_efectiva: null });
    estadoRol.rol = "planner";
    const delPlanner = (await cuerpo(await alta({ nombre: "MARCA DOS", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true }))).data as MarcaFila;
    expect(delPlanner).toMatchObject({ origen: "importador_compras", creada_por: "Paula Planner" });
    expect(delPlanner.creada_at).toEqual(expect.any(String));
  });

  it("sin nombre en el perfil, firma con el correo", async () => {
    estadoRol.perfil = { ...estadoRol.perfil, nombre: null };
    expect((await alta({ nombre: "MARCA TRES", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true })).status).toBe(201);
    expect(marcaLlamada("MARCA TRES")?.usuario_nombre).toBe("planner@example.com");
  });

  it("«BRISA» sin `confirmar_parecida` → 409 marca_parecida con BRISSA y BRISA KIDS; con `confirmar_parecida` → 201", async () => {
    const antes = marcas().length;
    const r = await alta({ nombre: "BRISA", agrupacion_marca_id: AGR_08N.valor });
    expect(r.status).toBe(409);
    const c = await cuerpo(r);
    expect(c.codigo).toBe("marca_parecida");
    expect(c.error).toBe("Hay marcas parecidas. ¿Es alguna de estas?");
    const nombres = (c.parecidas ?? []).map((p) => p.nombre);
    expect(nombres).toEqual(expect.arrayContaining(["BRISSA", "BRISA KIDS"]));
    expect(marcas().length).toBe(antes);
    const otra = await alta({ nombre: "BRISA", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(otra.status).toBe(201);
    expect(marcaLlamada("BRISA")?.origen).toBe("importador_compras");
  });

  it("las parecidas traen `cuenta_como` y `admite_lote` también para el comprador (I5)", async () => {
    estadoRol.rol = "comprador";
    const c = await cuerpo(await alta({ nombre: "BRISA", agrupacion_marca_id: AGR_08N.valor }));
    const sport = (c.parecidas ?? []).find((p) => p.nombre === "BRISA SPORT");
    expect(sport).toMatchObject({ cuenta_como: "ALFA", admite_lote: true, motivo: "contiene", agrupacion: { id: AGR_08N.valor, nombre: "VALOR" } });
    const brissa = (c.parecidas ?? []).find((p) => p.nombre === "BRISSA");
    expect(brissa).toMatchObject({ cuenta_como: null, admite_lote: false });
  });

  it.each(["brissa", "BRÍSSA", "BRISSA."])("«%s» → 409 marca_existente con BRISSA (mismo nombre sin tildes ni signos)", async (nombre) => {
    const r = await alta({ nombre, agrupacion_marca_id: AGR_08N.midValue, confirmar_parecida: true });
    expect(r.status).toBe(409);
    const c = await cuerpo(r);
    expect(c.codigo).toBe("marca_existente");
    expect(c.marca).toEqual({ id: MARCA_08N.brissa, nombre: "BRISSA", agrupacion: { id: AGR_08N.valor, nombre: "VALOR" }, activo: true });
    expect(c.error).toBe("BRISSA ya existe (VALOR): se usará esa.");
  });

  it("«BRISOL» → 409 marca_existente con `activo: false` y el texto de la desactivada", async () => {
    const c = await cuerpo(await alta({ nombre: "BRISOL", agrupacion_marca_id: AGR_08N.valor }));
    expect(c.codigo).toBe("marca_existente");
    expect(c.marca).toMatchObject({ id: MARCA_08N.brisol, activo: false });
    expect(c.error).toBe("BRISOL existe pero está desactivada. Elige otra marca o pide a un planner que la reactive.");
  });

  it("«CORAL» → 409 marca_parecida con CORAL MODA primera y `motivo: mismo_codigo` (no se usa sola, I6); con `confirmar_parecida` → 409 codigo_en_uso", async () => {
    const c = await cuerpo(await alta({ nombre: "CORAL", agrupacion_marca_id: AGR_08N.valor }));
    expect(c.codigo).toBe("marca_parecida");
    expect(c.parecidas?.[0]).toMatchObject({ id: MARCA_08N.coralModa, nombre: "CORAL MODA", motivo: "mismo_codigo" });
    const r = await alta({ nombre: "CORAL", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status).toBe(409);
    const d = await cuerpo(r);
    expect(d.codigo).toBe("codigo_en_uso");
    expect(d.marca).toMatchObject({ id: MARCA_08N.coralModa, nombre: "CORAL MODA" });
    expect(d.error).toBe(
      "El código CORAL ya es de la marca CORAL MODA. Si es la misma, elígela; si es otra marca, cambia el nombre o pide a un planner que la cree en Maestros con otro código."
    );
    expect(marcaLlamada("CORAL")).toBeUndefined();
  });

  it("«VARIOS» (no sembrada) → 409 marca_generica, aun con `confirmar_parecida`", async () => {
    const r = await alta({ nombre: "varios", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status).toBe(409);
    const c = await cuerpo(r);
    expect(c.codigo).toBe("marca_generica");
    expect(c.error).toBe('"VARIOS" no es una marca: elige la marca real. Si de verdad hace falta, la crea un planner en Maestros.');
    expect(marcaLlamada("VARIOS")).toBeUndefined();
  });

  it("un nombre sin letras ni números → 400", async () => {
    const r = await alta({ nombre: "...", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status).toBe(400);
    expect((await cuerpo(r)).error).toBe("El nombre de la marca necesita al menos una letra o un número.");
  });

  it.each(["=SUMA(A1)", "+ALFA", "@marca", "  =hiperv", "\t+X", "\r\n@X", "\t\t=1+1"])("«%s» empieza como una fórmula → 400 y no se crea (seguridad H1)", async (nombre) => {
    const antes = marcas().length;
    const r = await alta({ nombre, agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status).toBe(400);
    expect((await cuerpo(r)).error).toBe(MENSAJE_NOMBRE_FORMULA);
    expect(MENSAJE_NOMBRE_FORMULA).toBe("El nombre de la marca no puede empezar con =, + o @.");
    expect(marcas().length).toBe(antes);
  });

  it("con =, + o @ en medio se crea; el esquema compartido de Maestros no cambia", async () => {
    const r = await alta({ nombre: "A+B @ C=D", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    expect(marcaLlamada("A+B @ C=D")).toBeDefined();
    expect(crearMarcaSchema.safeParse({ nombre: "=OTRA", agrupacion_marca_id: AGR_08N.valor }).success).toBe(true);
  });

  it("agrupación inexistente → 404; desactivada → 409 agrupacion_inactiva", async () => {
    const r = await alta({ nombre: "MARCA X", agrupacion_marca_id: AGR_INEXISTENTE, confirmar_parecida: true });
    expect(r.status).toBe(404);
    expect((await cuerpo(r)).error).toBe("La agrupación de marca ya no existe.");
    const s = await alta({ nombre: "MARCA X", agrupacion_marca_id: AGR_INACTIVA, confirmar_parecida: true });
    expect(s.status).toBe(409);
    const c = await cuerpo(s);
    expect(c.codigo).toBe("agrupacion_inactiva");
    expect(c.error).toBe("La agrupación VIEJA está inactiva: reactívala antes de asignarle marcas.");
  });

  it.each([{ codigo: "MX" }, { tratamiento_especial: true }, { modalidad_tratamiento: "barrido" }, { conjunto_marca_id: ALFA }])("un cuerpo con %o → 400 (estricto)", async (extra) => {
    const r = await alta({ nombre: "MARCA X", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true, ...extra });
    expect(r.status).toBe(400);
    expect(marcaLlamada("MARCA X")).toBeUndefined();
  });

  it("un 23505 de `marcas_nombre_uniq`: si otra persona la creó, 409 marca_existente con esa; si no aparece, 409 marca_cambio", async () => {
    const otra = "b0000000-0000-4000-8000-000000000095";
    const unico = (restriccion: string): ErrorFalso => ({ code: "23505", message: `duplicate key value violates unique constraint "${restriccion}"`, details: null, hint: null });
    base.falloDeEscritura = (tabla, modo) => {
      if (tabla !== "marcas" || modo !== "insert") return null;
      base.tablas.marcas.push(marca(otra, "MARCA CARRERA", "MARCA_CARRERA", AGR_08N.midValue));
      return unico("marcas_nombre_uniq");
    };
    const r = await alta({ nombre: "MARCA CARRERA", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status).toBe(409);
    const c = await cuerpo(r);
    expect(c.codigo).toBe("marca_existente");
    expect(c.marca).toMatchObject({ id: otra, agrupacion: { id: AGR_08N.midValue, nombre: "MID VALUE" } });

    base.falloDeEscritura = (tabla, modo) => (tabla === "marcas" && modo === "insert" ? unico("marcas_nombre_uniq") : null);
    const s = await alta({ nombre: "MARCA FANTASMA", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(s.status).toBe(409);
    const d = await cuerpo(s);
    expect(d.codigo).toBe("marca_cambio");
    expect(d.error).toBe("Otra persona estaba creando marcas. Vuelve a intentarlo.");
  });

  it("un 23505 de `marcas_codigo_uniq` → 409 codigo_en_uso (con la dueña si ya se ve)", async () => {
    const otra = "b0000000-0000-4000-8000-000000000096";
    base.falloDeEscritura = (tabla, modo) => {
      if (tabla !== "marcas" || modo !== "insert") return null;
      base.tablas.marcas.push(marca(otra, "MARCA PISTA OTRA", "MARCA_PISTA", AGR_08N.valor));
      return { code: "23505", message: 'duplicate key value violates unique constraint "marcas_codigo_uniq"', details: null, hint: null };
    };
    const r = await alta({ nombre: "MARCA PISTA", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true });
    expect(r.status).toBe(409);
    const c = await cuerpo(r);
    expect(c.codigo).toBe("codigo_en_uso");
    expect(c.marca).toMatchObject({ id: otra, nombre: "MARCA PISTA OTRA" });
  });

  it("la llamada 31 en 10 minutos → 429 con Retry-After (freno `alta_rapida` por perfil)", async () => {
    for (let i = 0; i < 30; i++) {
      const r = await alta({ nombre: "BRISSA", agrupacion_marca_id: AGR_08N.valor });
      expect(r.status).toBe(409);
    }
    const r = await alta({ nombre: "BRISSA", agrupacion_marca_id: AGR_08N.valor });
    expect(r.status).toBe(429);
    expect((await cuerpo(r)).codigo).toBe("demasiadas_solicitudes");
    expect(Number(r.headers.get("Retry-After"))).toBeGreaterThan(0);
    // Otro perfil no comparte el contador.
    estadoRol.perfil = { ...estadoRol.perfil, id: "a0000008-0000-4000-8000-000000000002" };
    expect((await alta({ nombre: "BRISSA", agrupacion_marca_id: AGR_08N.valor })).status).toBe(409);
  });

  it("sin sesión → 401 y no sube la época; la ruta está envuelta en `conEpocaMaestros` y su escritura sube la época (P3a)", async () => {
    expect(tieneEpoca(altaRapida)).toBe(true);
    estadoRol.rol = "sin_sesion";
    const antes = epocaMaestros();
    expect((await alta({ nombre: "MARCA X", agrupacion_marca_id: AGR_08N.valor })).status).toBe(401);
    expect(epocaMaestros()).toBe(antes);
    estadoRol.rol = "comprador";
    expect((await alta({ nombre: "MARCA X", agrupacion_marca_id: AGR_08N.valor, confirmar_parecida: true })).status).toBe(201);
    expect(epocaMaestros()).toBeGreaterThan(antes);
  });

  it("el guard y el freno son las dos primeras instrucciones del handler", () => {
    const src = readFileSync(path.join(__dirname, "../src/app/api/marcas/alta-rapida/route.ts"), "utf8");
    expect(src).toMatch(
      /async function POST\(request: NextRequest\) \{\s*const \{ perfil, rol, response \} = await requireUser\(\);\s*if \(response\) return response;\s*const freno = frenoDeFrecuencia\("alta_rapida", perfil\.id\);\s*if \(freno\) return freno;/
    );
  });
});

describe("R14 · autoría en los tres caminos de siempre", () => {
  it("POST /api/marcas guarda `origen = 'maestros'` con autor", async () => {
    const r = await crearMarca(enviar("/api/marcas", { nombre: "MARCA MAESTROS", agrupacion_marca_id: AGR_08N.valor }));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    expect(marcaLlamada("MARCA MAESTROS")).toMatchObject({ origen: "maestros", perfil_id: estadoRol.perfil.id, usuario_nombre: "Paula Planner" });
  });

  it("POST /api/marcas/importar (aplicar) guarda `origen = 'maestros'` con autor", async () => {
    const r = await importarMarcas(
      enviar("/api/marcas/importar", { modo: "aplicar", filas: [{ marca: "MARCA ARCHIVO", agrupacion: "VALOR", tratamiento_especial: "" }] })
    );
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(marcaLlamada("MARCA ARCHIVO")).toMatchObject({ origen: "maestros", perfil_id: estadoRol.perfil.id, usuario_nombre: "Paula Planner" });
  });

  it("POST /api/ventas/marcas-nuevas guarda `origen = 'carga_venta'` con autor", async () => {
    const r = await marcasNuevas(enviar("/api/ventas/marcas-nuevas", { nombres: ["MARCA VENTA"], agrupacion_marca_id: AGR_08N.valor }));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    expect(marcaLlamada("MARCA VENTA")).toMatchObject({ origen: "carga_venta", perfil_id: estadoRol.perfil.id, usuario_nombre: "Paula Planner" });
  });

  it("PATCH /api/marcas/[id] no cambia ninguna de las tres columnas: el esquema no las admite y la ruta no las nombra", () => {
    const parseado = editarMarcaSchema.safeParse({ nombre: "OTRA", origen: "maestros", perfil_id: "x", usuario_nombre: "y" });
    expect(parseado.success).toBe(true);
    if (parseado.success) expect(Object.keys(parseado.data).sort()).toEqual(["nombre"]);
    const src = readFileSync(path.join(__dirname, "../src/app/api/marcas/[id]/route.ts"), "utf8");
    expect(src).not.toMatch(/\borigen\b|\bperfil_id\b|\busuario_nombre\b|autoriaDeMarca/);
  });
});
