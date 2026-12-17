import type { Client } from "pg";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import {
  HAY_BASE,
  abrir,
  abrirConTransaccion,
  cerrarConRollback,
  comoRol,
  contar,
  escalar,
  esperarBloqueo,
  pendiente,
  pidDe,
  rpc,
  rpcEnTransaccion,
  sembrarBase,
  type Base,
} from "./ayudas";
import { clienteSupabasePg, conexion } from "./cliente-pg";
import {
  actorDe,
  guardarParametrosNecesidades,
  leerParametrosNecesidades,
} from "@/lib/necesidades/servicio";
import type { GuardarParametrosNecesidadesCuerpo } from "@/lib/necesidades/esquemas";

/**
 * 08l (0061) contra el Postgres real: `necesidades_parametros` y `guardar_parametros_necesidades` por los SERVICIOS de
 * `src/lib/necesidades/servicio.ts` (el cliente con forma de Supabase de `cliente-pg.ts`, como `service_role`, dentro de la transacción de la
 * prueba) y por la función directa: guardada, sin_cambios, 409 parametros_cambiaron con `detalle.version`, el `check` objetivo >= reposicion
 * (la igualdad vale, P0), inmutabilidad (update, delete y truncate) y `perfil_id` a NULL al borrar un usuario. La última prueba es de
 * CONCURRENCIA con dos conexiones (el candado consultivo serializa dos guardados): confirma datos en la base clonada que borra
 * `global-setup.ts`, por eso ninguna prueba supone que la vigente sea la v1. Datos inventados.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const NS = 161;
const db = () => clienteSupabasePg() as unknown as SupabaseClient<Database>;
const estado = async (r: { respuesta: Response | null }) =>
  r.respuesta
    ? {
        status: r.respuesta.status,
        ...((await r.respuesta.json()) as {
          error: string;
          codigo?: string;
          detalle?: { version: number | null };
        }),
      }
    : null;

type Valores = Omit<GuardarParametrosNecesidadesCuerpo, "base_version">;
const VALORES: Valores = {
  objetivo: 6,
  reposicion: 3,
  desde_offset: 1,
  hasta_offset: 7,
  lead_meses: 2,
  base_venta: "decidido_o_propuesto",
  nota: null,
};

const vigente = (c: Client) =>
  escalar<number>(c, "select max(version) from public.necesidades_parametros");
const valoresVigentes = async (c: Client): Promise<Valores> => {
  const r = await c.query<{ v: Valores }>(
    "select jsonb_build_object('objetivo', objetivo, 'reposicion', reposicion, 'desde_offset', desde_offset, 'hasta_offset', hasta_offset, 'lead_meses', lead_meses, 'base_venta', base_venta, 'nota', null) as v from public.necesidades_parametros order by version desc limit 1",
  );
  return r.rows[0].v;
};

describe.skipIf(!HAY_BASE)(
  "08l · predeterminados de Necesidades contra Postgres",
  () => {
    let c: Client;
    let b: Base;

    beforeEach(async () => {
      c = await abrirConTransaccion();
      conexion.c = c;
      b = await sembrarBase(c, NS);
    });
    afterEach(async () => {
      conexion.c = null;
      await cerrarConRollback(c);
    });

    const actor = () =>
      actorDe({
        id: b.planner,
        nombre: "IT Planner 61",
        email: "p61@example.invalid",
      });

    it("la semilla v1 existe (6 · 3 · 1 · 7 · 2 · decidido_o_propuesto · Sistema) y el GET la lee; el autor solo viaja a quien ve autores", async () => {
      expect(
        await contar(
          c,
          "necesidades_parametros",
          "version = 1 and objetivo = 6 and reposicion = 3 and desde_offset = 1 and hasta_offset = 7 and lead_meses = 2 and base_venta = 'decidido_o_propuesto' and usuario_nombre = 'Sistema' and perfil_id is null",
        ),
      ).toBe(1);
      const planner = await leerParametrosNecesidades(db(), "planner");
      expect(planner.respuesta).toBeNull();
      expect(planner.data?.historial.at(-1)).toMatchObject({
        version: 1,
        objetivo: 6,
        reposicion: 3,
        desde_offset: 1,
        hasta_offset: 7,
        lead_meses: 2,
        base_venta: "decidido_o_propuesto",
        nota: null,
        usuario_nombre: "Sistema",
      });
      expect(planner.data?.vigente.version).toBe(await vigente(c));
      const comprador = await leerParametrosNecesidades(db(), "comprador");
      expect(comprador.data?.vigente).not.toHaveProperty("usuario_nombre");
    });

    it("R25 por el servicio: guardada (version + 1, P0 objetivo = reposicion), sin_cambios (también por redondeo) y 409 parametros_cambiaron con detalle.version", async () => {
      const v = await vigente(c);
      const otros: Valores = {
        objetivo: 5,
        reposicion: 5,
        desde_offset: 0,
        hasta_offset: 6,
        lead_meses: 1,
        base_venta: "solo_decididas",
        nota: "IT igual vale",
      };

      const g = await guardarParametrosNecesidades(
        db(),
        { base_version: v, ...otros },
        actor(),
        "planner",
      );
      expect(g.respuesta).toBeNull();
      expect(g.data).toEqual({
        accion: "guardada",
        vigente: {
          version: v + 1,
          objetivo: 5,
          reposicion: 5,
          desde_offset: 0,
          hasta_offset: 6,
          lead_meses: 1,
          base_venta: "solo_decididas",
          // 08l2 (0063): sin las claves nuevas en el cuerpo, la función conserva las de la vigente.
          fin_verano: 4,
          fin_invierno: 9,
          objetivo_fuera: 5,
          nota: "IT igual vale",
          usuario_nombre: "IT Planner 61",
          created_at: expect.any(String),
        },
      });
      expect(
        await contar(
          c,
          "necesidades_parametros",
          "version = $1 and perfil_id = $2",
          [v + 1, b.planner],
        ),
      ).toBe(1);

      const igual = await guardarParametrosNecesidades(
        db(),
        { base_version: v + 1, ...otros, objetivo: 5.04, nota: "solo la nota" },
        actor(),
        "comprador",
      );
      expect(igual.data?.accion).toBe("sin_cambios");
      expect(igual.data?.vigente).toMatchObject({ version: v + 1, objetivo: 5 });
      // El comprador no ve autores: ni el nombre ni la nota de quien guardó (H2 de seguridad).
      expect(igual.data?.vigente).not.toHaveProperty("usuario_nombre");
      expect(igual.data?.vigente).not.toHaveProperty("nota");
      expect(await vigente(c)).toBe(v + 1);

      expect(
        await estado(
          await guardarParametrosNecesidades(
            db(),
            { base_version: v, ...VALORES },
            actor(),
            "planner",
          ),
        ),
      ).toMatchObject({
        status: 409,
        codigo: "parametros_cambiaron",
        detalle: { version: v + 1 },
      });
      expect(await vigente(c)).toBe(v + 1);
    });

    it("08l2 · R42 por el servicio: con las claves de temporada las guarda (redondeo a un decimal), sin ellas las conserva y con las nueve iguales da sin_cambios", async () => {
      const v = await vigente(c);
      const g = await guardarParametrosNecesidades(
        db(),
        { base_version: v, ...VALORES, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 },
        actor(),
        "planner",
      );
      expect(g.data).toMatchObject({ accion: "guardada", vigente: { version: v + 1, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 } });
      const sinClaves = await guardarParametrosNecesidades(db(), { base_version: v + 1, ...VALORES, objetivo: 7 }, actor(), "planner");
      expect(sinClaves.data).toMatchObject({ accion: "guardada", vigente: { version: v + 2, objetivo: 7, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 } });
      const nueveIguales = await guardarParametrosNecesidades(
        db(),
        { base_version: v + 2, ...VALORES, objetivo: 7, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 4.5 },
        actor(),
        "planner",
      );
      expect(nueveIguales.data?.accion).toBe("sin_cambios");
      const soloFuera = await guardarParametrosNecesidades(db(), { base_version: v + 2, ...VALORES, objetivo: 7, objetivo_fuera: 5 }, actor(), "planner");
      expect(soloFuera.data).toMatchObject({ accion: "guardada", vigente: { version: v + 3, objetivo_fuera: 5, fin_verano: 3 } });
      const leidos = await leerParametrosNecesidades(db(), "planner");
      expect(leidos.data?.vigente).toMatchObject({ version: v + 3, fin_verano: 3, fin_invierno: 8, objetivo_fuera: 5 });
      expect(leidos.data?.historial.at(-1)).toMatchObject({ version: 1, fin_verano: 4, fin_invierno: 9, objetivo_fuera: 5 });
    });

    it("la tabla rechaza objetivo < reposicion (23514) y acepta la igualdad; los demás check de conjunto; ningún rechazo escribe", async () => {
      const v = await vigente(c);
      const llamar = (p: Record<string, unknown>) =>
        rpc(
          c,
          "guardar_parametros_necesidades",
          [v, p, { perfil_id: b.planner, usuario_nombre: "IT" }],
          ["integer", "jsonb", "jsonb"],
        );
      const menor = await llamar({ ...VALORES, objetivo: 4.9, reposicion: 5 });
      expect(menor.error?.codigo).toBe("23514");
      expect(menor.error?.mensaje).toContain(
        "necesidades_parametros_objetivo_reposicion_check",
      );
      expect(
        (await llamar({ ...VALORES, desde_offset: 8 })).error?.codigo,
      ).toBe("23514");
      expect((await llamar({ ...VALORES, lead_meses: 8 })).error?.codigo).toBe(
        "23514",
      );
      expect(
        (await llamar({ ...VALORES, base_venta: "todas" })).error?.codigo,
      ).toBe("23514");
      expect(await vigente(c)).toBe(v);

      const igual = await llamar({ ...VALORES, objetivo: 4, reposicion: 4 });
      expect(igual.data).toMatchObject({
        ok: true,
        accion: "guardada",
        vigente: { version: v + 1, objetivo: 4, reposicion: 4 },
      });
    });

    it("inmutable: update, delete y truncate fallan para service_role (permiso) y para el dueño (trigger); borrar un usuario solo pone perfil_id en NULL", async () => {
      for (const sql of [
        "update public.necesidades_parametros set nota = 'x'",
        "delete from public.necesidades_parametros",
        "truncate table public.necesidades_parametros",
      ]) {
        expect(
          (await comoRol(c, "service_role", sql)).error?.codigo,
          `service_role: ${sql}`,
        ).toBe("42501");
        expect(
          (await comoRol(c, null, sql)).error?.codigo,
          `dueño: ${sql}`,
        ).toBe("23001");
      }
      for (const rol of ["anon", "authenticated"]) {
        expect(
          (
            await comoRol(
              c,
              rol,
              "select count(*) from public.necesidades_parametros",
            )
          ).error?.codigo,
          `${rol} leyendo`,
        ).toBe("42501");
      }

      const v = await vigente(c);
      const g = await guardarParametrosNecesidades(
        db(),
        { base_version: v, ...VALORES, objetivo: 7 },
        actor(),
        "planner",
      );
      expect(g.data?.accion).toBe("guardada");
      await c.query("delete from public.perfiles where id = $1", [b.planner]);
      expect(
        await contar(
          c,
          "necesidades_parametros",
          "version = $1 and perfil_id is null and usuario_nombre = 'IT Planner 61' and objetivo = 7",
          [v + 1],
        ),
      ).toBe(1);
    });
  },
);

describe.skipIf(!HAY_BASE)(
  "08l · concurrencia de guardar_parametros_necesidades (dos conexiones)",
  () => {
    const abiertas: Client[] = [];
    afterAll(async () => {
      for (const x of abiertas) {
        try {
          await x.query("rollback");
        } catch {
          // sin transaccion
        }
        await x.end();
      }
    });

    it("dos guardados con la misma base: el segundo espera el candado y, al confirmar el primero, recibe parametros_cambiaron con la versión nueva", async () => {
      const [S, A, B, M] = await Promise.all([
        abrir(),
        abrir(),
        abrir(),
        abrir(),
      ]);
      abiertas.push(S, A, B, M);
      const v = await vigente(S);
      const base = await valoresVigentes(S);
      const actorIt = { usuario_nombre: "IT concurrencia 61" };
      const tipos = ["integer", "jsonb", "jsonb"];

      const a = await rpcEnTransaccion(
        A,
        "guardar_parametros_necesidades",
        [v, { ...base, hasta_offset: 9 }, actorIt],
        tipos,
        false,
      );
      expect(a.data).toMatchObject({
        ok: true,
        accion: "guardada",
        vigente: { version: v + 1 },
      });

      const pidB = await pidDe(B);
      const pB = rpcEnTransaccion(
        B,
        "guardar_parametros_necesidades",
        [v, { ...base, hasta_offset: 10 }, actorIt],
        tipos,
      );
      const estadoB = pendiente(pB);
      await esperarBloqueo(M, pidB);
      expect(estadoB.esPendiente()).toBe(true);

      await A.query("commit");
      const b = await pB;
      expect(b.error).toBeNull();
      expect(b.data).toMatchObject({
        ok: false,
        motivo: "parametros_cambiaron",
        version: v + 1,
      });
      expect(await vigente(S)).toBe(v + 1);
      expect(
        await escalar<number>(
          S,
          "select hasta_offset from public.necesidades_parametros where version = $1",
          [v + 1],
        ),
      ).toBe(9);
    });
  },
);
