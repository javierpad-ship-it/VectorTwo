import type { Client } from "pg";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, contar, escalar, sembrarBase, type Base } from "./ayudas";
import { clienteSupabasePg, conexion } from "./cliente-pg";
import {
  actorDe,
  guardarParametros,
  guardarPrecio,
  importarPrecios,
  leerHistorial,
  leerParametros,
  leerTabla,
  quitarPrecio,
} from "@/lib/precios-objetivo/servicio";
import type { GuardarPrecioObjetivoCuerpo } from "@/lib/precios-objetivo/esquemas";

/**
 * M15 por los SERVICIOS (no solo las funciones SQL de la 0052) contra el Postgres real: el cliente con forma de Supabase de `cliente-pg.ts`
 * corre como `service_role` dentro de la transacción de la prueba (rollback al final). Cubre I4 (reactivar), I10 (versión vista), la
 * importación previsualizar → aplicar con un lote, el historial por cursor y I3 («del plan» con la misma cerrada y horizonte que Flujo:
 * `flujo_huella_base()` real, `cargas_venta_stock` publicadas y una proyección cerrada). Datos inventados.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const NS = 152;
const db = () => clienteSupabasePg() as unknown as SupabaseClient<Database>;
const VALORES_V1 = { factor_peru: 1, factor_panama: 1.25, factor_usa: 1.35, factor_europa: 1.3, factor_asia: 1.3, tipo_cambio_usd: 3.5, tipo_cambio_eur: 4.1, igv_pct: 18 };

let c: Client;
let b: Base;
let reconocido: string;
let ultraLow: string;
let nombres: { genero: string; mundo: string; linea: string };

const actor = () => actorDe({ id: b.planner, nombre: "IT Planner", email: "p@example.invalid" }, "planner");
const cuerpo = (o: Partial<GuardarPrecioObjetivoCuerpo> = {}): GuardarPrecioObjetivoCuerpo => ({
  genero_mundo_linea_id: b.gml,
  agrupacion_marca_id: reconocido,
  revision: null,
  pvp_maximo: 99.9,
  pvp_minimo: 49.9,
  marcaje: 2.5,
  nota: null,
  parametros_version_vista: 1,
  ...o,
});
const estado = async (r: { respuesta: Response | null }) => (r.respuesta ? { status: r.respuesta.status, ...((await r.respuesta.json()) as { error: string; codigo?: string }) } : null);

describe.skipIf(!HAY_BASE)("M15 · servicio de precios objetivo contra Postgres", () => {
  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    b = await sembrarBase(c, NS);
    reconocido = await escalar<string>(c, "select id from public.agrupaciones_marca where codigo = 'RECONOCIDO'");
    ultraLow = await escalar<string>(c, "select id from public.agrupaciones_marca where codigo = 'ULTRA_LOW'");
    nombres = { genero: `GENERO it${NS}`, mundo: `MUNDO it${NS}`, linea: `LINEA it${NS}` };
  });
  afterEach(async () => {
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("I4 · crear, editar, sin cambios, quitar y reactivar la misma fila; historial por cursor", async () => {
    const creado = await guardarPrecio(db(), cuerpo(), actor());
    expect(creado.data).toMatchObject({ accion: "crear", aviso_parametros: null, definicion: { revision: 1, activo: true, pvp_maximo: 99.9, marcaje: 2.5, updated_by_nombre: "IT Planner" } });
    const id = creado.data?.definicion.id as string;

    expect((await guardarPrecio(db(), cuerpo({ revision: 1, pvp_maximo: 109.9 }), actor())).data).toMatchObject({ accion: "editar", definicion: { revision: 2, pvp_maximo: 109.9 } });
    expect((await guardarPrecio(db(), cuerpo({ revision: 2, pvp_maximo: 109.9 }), actor())).data).toMatchObject({ accion: "sin_cambios", definicion: { revision: 2 } });
    expect(await estado(await guardarPrecio(db(), cuerpo({ revision: 1 }), actor()))).toMatchObject({ status: 409, codigo: "precio_cambio" });

    expect((await quitarPrecio(db(), id, 2, actor())).data?.definicion).toMatchObject({ id, activo: false, revision: 3 });
    expect(await estado(await quitarPrecio(db(), id, 3, actor()))).toMatchObject({ status: 409, codigo: "ya_quitado" });
    expect(await estado(await guardarPrecio(db(), cuerpo({ revision: null }), actor()))).toMatchObject({ status: 409, codigo: "precio_cambio" });
    const reactivado = await guardarPrecio(db(), cuerpo({ revision: 3, pvp_maximo: 119.9 }), actor());
    expect(reactivado.data).toMatchObject({ accion: "reactivar", definicion: { id, revision: 4, activo: true, pvp_maximo: 119.9 } });
    expect(await contar(c, "precios_objetivo", "genero_mundo_linea_id = $1", [b.gml])).toBe(1);

    // En una sola transacción los cuatro eventos comparten `created_at` (now()): el cursor desempata por `id`, sin repetir ni saltar.
    const p1 = await leerHistorial(db(), { precio_objetivo_id: id, limite: 2 });
    expect(p1.data?.eventos).toHaveLength(2);
    expect(p1.data?.siguiente).toMatch(/\|/);
    const antes = p1.data?.siguiente?.split("|") as [string, string];
    const p2 = await leerHistorial(db(), { precio_objetivo_id: id, limite: 2, antes: { created_at: antes[0], id: antes[1] } });
    expect(p2.data?.siguiente).toBeNull();
    const todos = [...(p1.data?.eventos ?? []), ...(p2.data?.eventos ?? [])];
    expect(todos.map((e) => e.accion).sort()).toEqual(["crear", "editar", "quitar", "reactivar"]);
    expect(todos.map((e) => e.id)).toEqual([...todos.map((e) => e.id)].sort().reverse());
    expect(todos.find((e) => e.accion === "crear")).toMatchObject({ origen: "pantalla", combinacion: `${nombres.genero} · ${nombres.mundo} · ${nombres.linea} × RECONOCIDO`, parametros_version: 1, usuario_nombre: "IT Planner", antes: null });
  });

  it("404 / 409 de las funciones traducidos con su código", async () => {
    const otro = "00000000-0000-4000-8000-0000000009ff";
    expect(await estado(await guardarPrecio(db(), cuerpo({ genero_mundo_linea_id: otro }), actor()))).toMatchObject({ status: 404, codigo: "gml_no_encontrado" });
    await c.query("update public.agrupaciones_marca set activo = false where id = $1", [ultraLow]);
    expect(await estado(await guardarPrecio(db(), cuerpo({ agrupacion_marca_id: ultraLow }), actor()))).toMatchObject({ status: 409, codigo: "combinacion_no_vigente" });
    expect(await estado(await quitarPrecio(db(), otro, 1, actor()))).toMatchObject({ status: 404, codigo: "no_encontrado" });
  });

  it("I10 · parámetros: guardada (v2), sin cambios tras el redondeo, base vieja 409; guardar precio con la v1 vista avisa con la v2", async () => {
    const v2 = await guardarParametros(db(), { base_version: 1, ...VALORES_V1, tipo_cambio_usd: 3.6, nota: "TC dic" }, actor());
    expect(v2.data).toMatchObject({ accion: "guardada", vigente: { version: 2, tipo_cambio_usd: 3.6, nota: "TC dic", usuario_nombre: "IT Planner" } });
    expect((await guardarParametros(db(), { base_version: 2, ...VALORES_V1, tipo_cambio_usd: 3.60004, nota: "otra nota" }, actor())).data).toMatchObject({ accion: "sin_cambios" });
    expect(await estado(await guardarParametros(db(), { base_version: 1, ...VALORES_V1, nota: null }, actor()))).toMatchObject({ status: 409, codigo: "parametros_cambiaron" });

    const g = await guardarPrecio(db(), cuerpo({ parametros_version_vista: 1 }), actor());
    expect(g.data?.aviso_parametros).toMatchObject({ version: 2, tipo_cambio_usd: 3.6 });
    const lectura = await leerParametros(db());
    expect(lectura.data?.versiones.map((v) => v.version)).toEqual([2, 1]);
    expect(lectura.data?.proveedores_sin_pais).toBe(await contar(c, "proveedores", "activo and coalesce(btrim(pais), '') = ''"));
  });

  it("importar: previsualizar no escribe; aplicar escribe todo con un lote; si alguien guardó entre medio, 409 sin escribir", async () => {
    const filas = [
      { genero: nombres.genero.toLowerCase(), mundo: nombres.mundo, linea: nombres.linea, agrupacion_marca: "reconocido", pvp_maximo: "S/ 99.90", pvp_minimo: "49,90", marcaje: "2.4999999", nota: "" },
      { genero: nombres.genero, mundo: nombres.mundo, linea: nombres.linea, agrupacion_marca: "ULTRA_LOW", pvp_maximo: "79.9", pvp_minimo: "39.9", marcaje: "2.5", nota: "outlet" },
      { genero: nombres.genero, mundo: nombres.mundo, linea: nombres.linea, agrupacion_marca: "PREMIUM", pvp_maximo: "", pvp_minimo: "", marcaje: "", nota: "" },
    ];
    const previa = await importarPrecios(db(), { modo: "previsualizar", archivo_nombre: "precios.xlsx", filas }, actor());
    expect(previa.data?.resumen).toEqual({ crear: 2, editar: 0, reactivar: 0, sin_cambios: 0, sin_valores: 1, errores: 0 });
    expect(await contar(c, "precios_objetivo")).toBe(0);

    const aplicado = await importarPrecios(db(), { modo: "aplicar", archivo_nombre: "precios.xlsx", filas, huella_previa: previa.data?.huella, parametros_version_vista: 1 }, actor());
    expect(aplicado.respuesta).toBeNull();
    const lote = aplicado.data?.lote_id as string;
    expect(await contar(c, "precio_objetivo_eventos", "lote_id = $1 and origen = 'importacion' and archivo_nombre = 'precios.xlsx'", [lote])).toBe(2);
    expect((await leerHistorial(db(), { lote_id: lote, limite: 200 })).data?.eventos).toHaveLength(2);

    const otra = await importarPrecios(db(), { modo: "previsualizar", archivo_nombre: "precios.xlsx", filas }, actor());
    expect(otra.data?.resumen).toMatchObject({ sin_cambios: 2, sin_valores: 1, crear: 0 });

    const cambio = filas.map((f, i) => (i === 0 ? { ...f, pvp_maximo: "129.90" } : f));
    const previa2 = await importarPrecios(db(), { modo: "previsualizar", archivo_nombre: "b.xlsx", filas: cambio }, actor());
    expect(previa2.data?.resumen.editar).toBe(1);
    await guardarPrecio(db(), cuerpo({ revision: 1, pvp_maximo: 89.9 }), actor());
    const tarde = await importarPrecios(db(), { modo: "aplicar", archivo_nombre: "b.xlsx", filas: cambio, huella_previa: previa2.data?.huella, parametros_version_vista: 1 }, actor());
    expect(await estado(tarde)).toMatchObject({ status: 409, codigo: "precios_cambiaron" });
    expect(await escalar<number>(c, "select pvp_maximo::float from public.precios_objetivo where genero_mundo_linea_id = $1 and agrupacion_marca_id = $2", [b.gml, reconocido])).toBe(89.9);
  });

  it("I3 · «del plan» con la cerrada y el horizonte de Flujo y unidades > 0 (flujo_huella_base real)", async () => {
    await c.query("insert into public.cargas_venta_stock (periodo, estado, publicada_at) values (date '2026-10-01', 'publicada', now()), (date '2026-11-01', 'publicada', now())");
    const proy = async (anio: number) =>
      (
        await c.query<{ id: string }>(
          "insert into public.proyecciones (anio_en_curso, nombre, estado, hasta_periodo, parametros) values ($1, $2, 'cerrada', make_date($1, 9, 1), '{}'::jsonb) returning id",
          [anio, `IT CERRADA ${anio}`]
        )
      ).rows[0].id;
    const c2026 = await proy(2026);
    const c2025 = await proy(2025);
    const fila = async (proyeccion: string, agr: string, anio: number, meses: number[] | null, clave: string) => {
      const f = await c.query<{ id: string }>(
        "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico) values ($1, $2, $3, $4, 'GML', '{}'::jsonb) returning id",
        [proyeccion, b.gml, agr, clave]
      );
      await c.query("insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, meses) values ($1, $2, 'mismas', 0, 0, 'avance', $3)", [f.rows[0].id, anio, meses]);
    };
    const doce = (mes: number, u: number) => Array.from({ length: 12 }, (_, i) => (i + 1 === mes ? u : 0));
    await fila(c2026, reconocido, 2027, doce(4, 3), `IT${NS}-R`); // dentro del horizonte (2026-12 a 2027-12)
    await fila(c2026, ultraLow, 2026, doce(3, 50), `IT${NS}-U`); // marzo 2026: fuera del horizonte
    await fila(c2025, ultraLow, 2026, doce(12, 9), `IT${NS}-V`); // otra cerrada: no cuenta

    const t = await leerTabla(db(), "2026-12-07");
    expect(t.respuesta).toBeNull();
    expect(t.data?.plan).toEqual({ proyeccion_id: c2026, anio: 2026, horizonte: { desde: "2026-12", hasta: "2027-12" } });
    const mias = t.data?.filas.filter((f) => f.gml_id === b.gml) ?? [];
    expect(mias.filter((f) => f.en_plan).map((f) => f.agrupacion_marca_id)).toEqual([reconocido]);
    expect(mias).toHaveLength(await contar(c, "agrupaciones_marca", "activo"));

    const sinMes = await leerTabla(db(), "2026-10-15");
    expect(sinMes.data?.plan).toBeNull();
  });
});
