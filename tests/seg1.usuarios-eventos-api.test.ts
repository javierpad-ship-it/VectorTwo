import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * SEG 1 (§3.5.5, decisión 509): `GET /api/usuarios/eventos`. Una base falsa en memoria que entiende lo que usa la ruta (`eq`, el `.or()` del
 * cursor, `order`, `limit`, `range`, `in`, `maybeSingle`). El guard se simula: admin pasa; el gerente de compras recibe 403.
 */

type Fila = Record<string, unknown> & { id: string; created_at: string; objetivo_id: string; objetivo_email: string; accion: string };

const s = vi.hoisted(() => ({ rol: "admin", eventos: [] as Record<string, unknown>[], perfiles: [] as { id: string }[], consultas: [] as string[] }));

vi.mock("@/lib/auth/guard", async () => {
  const { error } = await import("@/lib/api/respuestas");
  return {
    requireAdmin: async () =>
      s.rol === "admin"
        ? { user: { id: "a" }, perfil: { id: "a" }, rol: "admin", response: null }
        : { user: null, perfil: null, rol: null, response: error("Requiere permisos de administrador.", 403) },
  };
});

function consulta(tabla: string) {
  let filas = [...(tabla === "usuario_eventos" ? (s.eventos as Fila[]) : (s.perfiles as unknown as Fila[]))];
  const orden: [string, boolean][] = [];
  let tope: number | null = null;
  let rango: [number, number] | null = null;
  const q = {
    select: (cols: string) => {
      s.consultas.push(`${tabla}:${cols}`);
      return q;
    },
    eq: (col: string, v: unknown) => {
      filas = filas.filter((f) => f[col] === v);
      return q;
    },
    in: (col: string, vs: unknown[]) => {
      filas = filas.filter((f) => vs.includes(f[col]));
      return q;
    },
    or: (expr: string) => {
      const m = /^created_at\.lt\.(.+),and\(created_at\.eq\.(.+),id\.lt\.(.+)\)$/.exec(expr);
      if (!m) throw new Error(`or inesperado: ${expr}`);
      const [, c, , id] = m;
      filas = filas.filter((f) => f.created_at < c || (f.created_at === c && f.id < id));
      return q;
    },
    order: (col: string, o: { ascending: boolean }) => {
      orden.push([col, o.ascending]);
      return q;
    },
    limit: (n: number) => {
      tope = n;
      return q;
    },
    range: (a: number, b: number) => {
      rango = [a, b];
      return q;
    },
    maybeSingle: async () => ({ data: filas[0] ?? null, error: null }),
    then: (res: (v: unknown) => unknown) => {
      const ordenadas = [...filas].sort((x, y) => {
        for (const [col, asc] of orden) {
          const a = String(x[col]);
          const b = String(y[col]);
          if (a !== b) return (a < b ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
      let salida = ordenadas;
      if (rango) salida = salida.slice(rango[0], rango[1] + 1);
      if (tope !== null) salida = salida.slice(0, tope);
      return res({ data: salida, error: null });
    },
  };
  return q;
}

vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from: consulta }) }));

import { GET } from "@/app/api/usuarios/eventos/route";
import type { HistorialUsuariosApi } from "@/lib/usuarios/tipos-api";

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = U(1);
const ANA = U(2);
const BORRADO = U(3);

function evento(n: number, accion: string, objetivo: string, email: string, extra: Record<string, unknown> = {}): Fila {
  return {
    id: U(100 + n),
    created_at: `2026-12-16T10:00:${String(n).padStart(2, "0")}.000000+00:00`,
    solicitud_id: U(500 + n),
    accion,
    objetivo_id: objetivo,
    objetivo_email: email,
    actor_id: ADMIN,
    actor_email: "admin@ejemplo.test",
    actor_nombre: "Admin",
    actor_rol: "admin",
    antes: null,
    despues: null,
    ...extra,
  };
}

const pedir = async (q = "") => {
  const r = await GET(new Request(`http://localhost/api/usuarios/eventos${q}`) as never);
  return { status: r.status, cuerpo: (await r.json()) as { data?: HistorialUsuariosApi; error?: string } };
};

beforeEach(() => {
  s.rol = "admin";
  s.consultas = [];
  s.perfiles = [{ id: ADMIN }, { id: ANA }];
  s.eventos = [
    evento(1, "crear", BORRADO, "viejo@ejemplo.test", { despues: { email: "viejo@ejemplo.test", nombre: null, rol: "comprador", activo: true } }),
    evento(2, "crear", ANA, "ana@ejemplo.test", { despues: { email: "ana@ejemplo.test", nombre: "Ana", rol: "planner", activo: true } }),
    evento(3, "cambiar_rol", ANA, "ana@ejemplo.test", { antes: { rol: "planner" }, despues: { rol: "comprador" } }),
    evento(4, "eliminar", BORRADO, "borrado@ejemplo.test", { antes: { email: "borrado@ejemplo.test", nombre: null, rol: "comprador", activo: true } }),
    evento(5, "cambiar_clave", ANA, "ana@ejemplo.test"),
  ];
});

describe("GET /api/usuarios/eventos", () => {
  it("primera página: de lo más nuevo a lo más viejo, con objetivos (el eliminado marcado vigente: false, con su correo más reciente)", async () => {
    const { status, cuerpo } = await pedir();
    expect(status).toBe(200);
    const d = cuerpo.data!;
    expect(d.eventos.map((e) => e.accion)).toEqual(["cambiar_clave", "eliminar", "cambiar_rol", "crear", "crear"]);
    expect(d.siguiente).toBeNull();
    expect(d.objetivos).toEqual([
      { id: ANA, email: "ana@ejemplo.test", vigente: true },
      { id: BORRADO, email: "borrado@ejemplo.test", vigente: false },
    ]);
    const eliminado = d.eventos.find((e) => e.accion === "eliminar")!;
    expect(eliminado).toMatchObject({ objetivo_id: BORRADO, objetivo_vigente: false, antes: { email: "borrado@ejemplo.test", rol: "comprador" }, actor_rol: "admin" });
    expect(d.eventos.find((e) => e.accion === "cambiar_rol")).toMatchObject({ antes: { rol: "planner" }, despues: { rol: "comprador" }, objetivo_vigente: true });
  });

  it("pagina con cursor: siguiente es el id del último; la página siguiente trae objetivos null", async () => {
    const p1 = (await pedir("?limite=2")).cuerpo.data!;
    expect(p1.eventos.map((e) => e.id)).toEqual([U(105), U(104)]);
    expect(p1.siguiente).toBe(U(104));
    expect(p1.objetivos).not.toBeNull();
    const p2 = (await pedir(`?limite=2&antes=${p1.siguiente}`)).cuerpo.data!;
    expect(p2.eventos.map((e) => e.id)).toEqual([U(103), U(102)]);
    expect(p2.objetivos).toBeNull();
    const p3 = (await pedir(`?limite=2&antes=${p2.siguiente}`)).cuerpo.data!;
    expect(p3.eventos.map((e) => e.id)).toEqual([U(101)]);
    expect(p3.siguiente).toBeNull();
  });

  it("filtra por objetivo y por acción (los objetivos del filtro siguen siendo los de toda la tabla)", async () => {
    const porAna = (await pedir(`?objetivo=${ANA}`)).cuerpo.data!;
    expect(porAna.eventos.every((e) => e.objetivo_id === ANA)).toBe(true);
    expect(porAna.eventos).toHaveLength(3);
    expect(porAna.objetivos).toHaveLength(2);
    const porBorrado = (await pedir(`?objetivo=${BORRADO}&accion=eliminar`)).cuerpo.data!;
    expect(porBorrado.eventos.map((e) => e.accion)).toEqual(["eliminar"]);
  });

  it("cursor inexistente → 404 con el mensaje de recargar", async () => {
    const r = await pedir(`?antes=${U(999)}`);
    expect(r.status).toBe(404);
    expect(r.cuerpo.error).toBe("Ese punto del historial ya no está; vuelve a cargar.");
  });

  it("consulta inválida → 400", async () => {
    for (const q of ["?limite=0", "?limite=201", "?accion=cerrar_sesiones", "?objetivo=x", "?otro=1"]) expect((await pedir(q)).status, q).toBe(400);
  });

  it("el gerente de compras (o cualquiera que no sea admin) recibe 403 sin tocar la base", async () => {
    s.rol = "gerente_compras";
    const r = await pedir();
    expect(r.status).toBe(403);
    expect(s.consultas).toEqual([]);
  });

  it("vacío: eventos [], siguiente null y objetivos []", async () => {
    s.eventos = [];
    const d = (await pedir()).cuerpo.data!;
    expect(d).toEqual({ eventos: [], siguiente: null, objetivos: [] });
  });
});
