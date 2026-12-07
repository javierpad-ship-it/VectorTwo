import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, comoRol, escalar, filas, rpc, sembrarBase, uid, type Base } from "./ayudas";

/**
 * 00b (rol «Gerente de compras», migración 0053) contra Postgres real: lo que la base acepta y rechaza con el rol nuevo. Complementa
 * `scripts/humo-0053.sql` (de `datos`) desde el lado de las pruebas de la API:
 *   - `perfiles.rol` acepta `gerente_compras` (y sigue rechazando un valor desconocido);
 *   - el gerente puede ser responsable de un viaje (`agrupador_responsable_asignable`, decisión 279); el planner no;
 *   - las funciones de la mesa lo dejan pasar como autor (R-6: el historial guarda su rol real) y siguen rechazando al comprador;
 *   - `decisiones_lamina` y `revisiones_seguimiento` aceptan `gerente_compras`; `aprobaciones_direccion` no (decisión 280).
 */
describe.skipIf(!HAY_BASE)("rol gerente_compras (Postgres real, 0053)", () => {
  let c: Client;
  let b: Base;
  let gerente: string;

  beforeEach(async () => {
    c = await abrirConTransaccion();
    b = await sembrarBase(c, 62);
    gerente = uid(62, 9);
    await c.query("insert into auth.users (id, email) values ($1, 'it62g@example.invalid')", [gerente]);
    await c.query("insert into public.perfiles (id, email, nombre, rol, activo) values ($1, 'it62g@example.invalid', 'IT Gerente', 'gerente_compras', true)", [gerente]);
  });
  afterEach(async () => {
    await cerrarConRollback(c);
  });

  it("perfiles guarda el rol gerente_compras y sigue rechazando un rol desconocido", async () => {
    expect(await escalar<string>(c, "select rol from public.perfiles where id = $1", [gerente])).toBe("gerente_compras");
    const r = await comoRol(c, null, "update public.perfiles set rol = 'otro' where id = $1", [gerente]);
    expect(r.ok).toBe(false);
    expect(r.error?.codigo).toBe("23514");
  });

  it("agrupador_responsable_asignable: verdadero para el gerente activo, falso para el planner y para el gerente desactivado", async () => {
    const asignable = async (perfil: string) => (await rpc(c, "agrupador_responsable_asignable", [perfil], ["uuid"])).data as unknown as boolean;
    expect(await asignable(gerente)).toBe(true);
    expect(await asignable(b.comprador1)).toBe(true);
    expect(await asignable(b.admin)).toBe(true);
    expect(await asignable(b.planner)).toBe(false);
    await c.query("update public.perfiles set activo = false where id = $1", [gerente]);
    expect(await asignable(gerente)).toBe(false);
  });

  it("guardar_corrida_mesa y registrar_decision_lamina aceptan al gerente como autor; al comprador, perfil_no_valido", async () => {
    const corrida = (perfil: string) => ({ anio: 2026, k_prima: "2026-11-01", huella: "it62", perfil_id: perfil, valores: [] });
    expect((await rpc(c, "guardar_corrida_mesa", [corrida(gerente)], ["jsonb"])).data).toMatchObject({ codigo: "sin_valores" });
    expect((await rpc(c, "guardar_corrida_mesa", [corrida(b.comprador1)], ["jsonb"])).data).toMatchObject({ codigo: "perfil_no_valido" });

    const decision = (perfil: string) => ({ lamina_id: "no-existe-it62", anio: 2026, version_vista: 0, tipo: "ajustes", origen: "mesa", perfil_id: perfil });
    expect((await rpc(c, "registrar_decision_lamina", [decision(gerente)], ["jsonb"])).data).toMatchObject({ codigo: "lamina_no_encontrada" });
    expect((await rpc(c, "registrar_decision_lamina", [decision(b.comprador1)], ["jsonb"])).data).toMatchObject({ codigo: "perfil_no_valido" });
  });

  it("decisiones_lamina guarda rol = 'gerente_compras' y rechaza 'comprador' (R-6)", async () => {
    const gm = await filas<{ genero_id: string; mundo_id: string }>(c, "select genero_id, mundo_id from public.genero_mundo_linea where id = $1", [b.gml]);
    const lamina = "l-it62";
    await c.query("insert into public.laminas (id, genero_id, mundo_id, titulo, origen) values ($1, $2, $3, 'L IT62', 'mesa')", [lamina, gm[0].genero_id, gm[0].mundo_id]);
    await c.query("insert into public.lamina_gml (lamina_id, gml_id, rol) values ($1, $2, 'propio')", [lamina, b.gml]);
    const corrida = await escalar<string>(
      c,
      "insert into public.mesa_corridas (anio, k_prima, parametros, version_motor, origen, bloques, huella_cargas, huella_maestros, huella, resumen) values (2026, date '2026-11-01', '{}'::jsonb, 1, 'motor', '{}'::jsonb, 'c', 'm', 'it62', '{}'::jsonb) returning id"
    );
    const insertar = (rol: string) =>
      comoRol(
        c,
        null,
        `insert into public.decisiones_lamina (lamina_id, anio, version, tipo, origen, corrida_id, gml_ids, perfil_id, usuario_nombre, rol)
         values ($1, 2026, 1, 'ajustes', 'mesa', $2, array[$3::uuid], $4, 'IT Gerente', $5) returning rol`,
        [lamina, corrida, b.gml, gerente, rol]
      );
    const ok = await insertar("gerente_compras");
    expect(ok.error).toBeNull();
    expect(ok.filas[0]?.rol).toBe("gerente_compras");
    const mal = await insertar("comprador");
    expect(mal.ok).toBe(false);
    expect(mal.error?.codigo).toBe("23514");
  });

  it("los check de rol del historial: seguimiento y mesa con gerente_compras; dirección solo admin; uno solo por tabla", async () => {
    const defs = await filas<{ tabla: string; nombre: string; def: string }>(
      c,
      `select t.relname as tabla, k.conname as nombre, pg_get_constraintdef(k.oid) as def
         from pg_constraint k
         join pg_class t on t.oid = k.conrelid
         join pg_namespace n on n.oid = t.relnamespace
         join pg_attribute a on a.attrelid = t.oid and a.attname = 'rol'
        where n.nspname = 'public' and k.contype = 'c' and k.conkey = array[a.attnum]
          and t.relname in ('perfiles', 'revisiones_seguimiento', 'decisiones_lamina', 'aprobaciones_direccion')
        order by t.relname`
    );
    const de = (tabla: string) => defs.filter((d) => d.tabla === tabla);
    for (const tabla of ["perfiles", "revisiones_seguimiento", "decisiones_lamina"]) {
      expect(de(tabla), tabla).toHaveLength(1);
      expect(de(tabla)[0].def, tabla).toContain("gerente_compras");
    }
    expect(de("aprobaciones_direccion")).toHaveLength(1);
    expect(de("aprobaciones_direccion")[0].def).not.toContain("gerente_compras");
  });
});
