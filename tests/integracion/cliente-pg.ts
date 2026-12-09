import type { Client } from "pg";
import { listaIn, parsearOr, type NodoOr } from "../postgrest-or";

/**
 * Un cliente con la forma del de Supabase (`from(...).select(...).eq(...)...`, `rpc(...)`) que corre contra el Postgres REAL de las pruebas de
 * integración, para ejercitar los SERVICIOS (no solo las funciones SQL) sin PostgREST. Cubre SOLO lo que leen los servicios de la escritura de
 * la mesa (07j E2): `select` con columnas, `*`, alias `a:col->clave` y un recurso embebido conocido (`proyeccion_fila_anios(...)` de
 * `proyeccion_filas`, `decisiones_lamina(...)` de `proyeccion_lote_filas`), filtros `eq`/`neq`/`gt`/`gte`/`lt`/`lte`/`in`/`is`/`not is`, un filtro
 * sobre el embebido (`eq("proyeccion_fila_anios.anio", …)`, que filtra los hijos y no la fila, como PostgREST), `order`, `range`, `limit`,
 * `maybeSingle`, `single`, `returns` y `abortSignal` (sin efecto), `select(…, { count: "exact", head: true })` (solo la cuenta), `select(…, { count: "exact" })` (filas y cuenta) y `rpc` con argumentos con nombre. Las escrituras directas (`insert`, `update`…)
 * fallan a propósito: la mesa escribe solo por `aplicar_decision_mesa` (más el `insert` de su evento en `proyeccion_eventos`, 07k R8, siempre
 * admitido). Excepción explícita (`conexion.escrituras = true`, recheck de QA H1):
 * `crearProyeccion({ copiar_de })` de M7, que escribe la proyección copiada con `insert`/`upsert` (`onConflict`)/`update`/borrado filtrados y
 * `select` de vuelta (devuelve la fila entera, un superconjunto de lo pedido); solo mientras dura esa llamada.
 *
 * Cada sentencia corre como `service_role` (el rol con que la API llama de verdad) dentro de un savepoint de la transacción de la prueba: un
 * error de Postgres vuelve como `{ data: null, error }` (como PostgREST) y la transacción sigue sana. Las filas salen de `row_to_json` con la
 * zona horaria en UTC: los `timestamptz` llegan como texto ISO con microsegundos y los `numeric` como números, igual que por PostgREST. Las
 * sentencias van de a una (cola), aunque el servicio las lance en paralelo.
 */

export const conexion: { c: Client | null; escrituras?: boolean } = { c: null };

type ErrorPg = { code: string; message: string; details: string | null; hint: string | null };
type Respuesta = { data: unknown; error: ErrorPg | null; count?: number | null };
type Filtro = { col: string; sql: (col: string, p: (v: unknown) => string) => string };
type Relacion = { tabla: string; tipo: "hijos" | "padre"; local: string; remota: string };

const RELACIONES: Record<string, Record<string, Relacion>> = {
  proyeccion_filas: { proyeccion_fila_anios: { tabla: "proyeccion_fila_anios", tipo: "hijos", local: "id", remota: "fila_id" } },
  proyeccion_lote_filas: { decisiones_lamina: { tabla: "decisiones_lamina", tipo: "padre", local: "decision_lamina_id", remota: "id" } },
  proyeccion_fila_anios: { proyeccion_filas: { tabla: "proyeccion_filas", tipo: "padre", local: "fila_id", remota: "id" } },
};

const ident = (x: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/.test(x)) throw new Error(`cliente-pg: identificador no admitido «${x}»`);
  return `"${x}"`;
};

/** Parte una lista de `select` por comas de primer nivel (respeta paréntesis). */
function partes(sel: string): string[] {
  const salida: string[] = [];
  let nivel = 0;
  let actual = "";
  for (const ch of sel) {
    if (ch === "(") nivel++;
    if (ch === ")") nivel--;
    if (ch === "," && nivel === 0) {
      salida.push(actual.trim());
      actual = "";
    } else actual += ch;
  }
  if (actual.trim() !== "") salida.push(actual.trim());
  return salida;
}

function errorDe(e: unknown): ErrorPg {
  const x = e as { code?: string; message?: string; detail?: string; hint?: string };
  return { code: x.code ?? "XX000", message: x.message ?? String(e), details: x.detail ?? null, hint: x.hint ?? null };
}

/** Los servicios leen en paralelo (`Promise.all`): las sentencias se encolan una tras otra para que cada savepoint y su `set local role` sean suyos. */
let cola: Promise<unknown> = Promise.resolve();

function correr(sql: string, params: unknown[]): Promise<{ filas: Record<string, unknown>[]; error: ErrorPg | null }> {
  const turno = cola.then(() => correrUna(sql, params));
  cola = turno.catch(() => undefined);
  return turno;
}

async function correrUna(sql: string, params: unknown[]): Promise<{ filas: Record<string, unknown>[]; error: ErrorPg | null }> {
  const c = conexion.c;
  if (!c) throw new Error("cliente-pg: no hay conexión (conexion.c)");
  await c.query("savepoint cliente_pg");
  try {
    await c.query("set local role service_role");
    const r = await c.query(sql, params);
    await c.query("reset role");
    await c.query("release savepoint cliente_pg");
    return { filas: r.rows as Record<string, unknown>[], error: null };
  } catch (e) {
    await c.query("rollback to savepoint cliente_pg");
    await c.query("release savepoint cliente_pg");
    await c.query("reset role");
    return { filas: [], error: errorDe(e) };
  }
}

type Escritura = { tipo: "insert"; filas: Record<string, unknown>[]; onConflict: string | null; ignorar?: boolean } | { tipo: "update"; valores: Record<string, unknown> } | { tipo: "borrar" };

class Consulta implements PromiseLike<Respuesta> {
  private escritura: Escritura | null = null;
  private devolver = false;
  private seleccion = "*";
  private filtros: Filtro[] = [];
  private orden: string[] = [];
  private desde: number | null = null;
  private cuantos: number | null = null;
  private modo: "lista" | "una" | "unaONula" = "lista";
  /** `select(…, { count: "exact", head: true })` (QA E2a H2): solo la cuenta, sin filas (`data: null`), como PostgREST. */
  private soloCuenta = false;
  /** `select(…, { count: "exact" })` sin `head` (p. ej. `leerMarcaAgrupadores` de M8): filas y además la cuenta total de lo filtrado, sin rango. */
  private conCuenta = false;

  constructor(private readonly tabla: string) {
    ident(tabla);
  }

  select(sel = "*", o: { count?: "exact"; head?: boolean } = {}): this {
    this.seleccion = sel;
    if (o.count !== undefined || o.head !== undefined) {
      if (o.count !== "exact" || this.escritura) throw new Error("cliente-pg: solo se admite select(…, { count: \"exact\" [, head: true] }) en una lectura");
      if (o.head === true) this.soloCuenta = true;
      else this.conCuenta = true;
    }
    if (this.escritura) this.devolver = true;
    return this;
  }
  private filtro(col: string, sql: Filtro["sql"]): this {
    this.filtros.push({ col, sql });
    return this;
  }
  eq(col: string, v: unknown): this {
    return this.filtro(col, (c, p) => `${c} = ${p(v)}`);
  }
  neq(col: string, v: unknown): this {
    return this.filtro(col, (c, p) => `${c} <> ${p(v)}`);
  }
  gt(col: string, v: unknown): this {
    return this.filtro(col, (c, p) => `${c} > ${p(v)}`);
  }
  gte(col: string, v: unknown): this {
    return this.filtro(col, (c, p) => `${c} >= ${p(v)}`);
  }
  lt(col: string, v: unknown): this {
    return this.filtro(col, (c, p) => `${c} < ${p(v)}`);
  }
  lte(col: string, v: unknown): this {
    return this.filtro(col, (c, p) => `${c} <= ${p(v)}`);
  }
  in(col: string, vs: readonly unknown[]): this {
    return this.filtro(col, (c, p) => `${c} = any(${p([...vs])})`);
  }
  is(col: string, v: null | boolean): this {
    return this.filtro(col, (c) => `${c} is ${v === null ? "null" : v ? "true" : "false"}`);
  }
  not(col: string, op: string, v: unknown): this {
    // 08h: `not(col, "in", "(a,b)")` (la forma de PostgREST) para `reemplazarAprobadores`.
    if (op === "in" && typeof v === "string" && /^\(.*\)$/.test(v)) {
      const lista = v.slice(1, -1).split(",").map((x) => x.trim()).filter((x) => x !== "");
      return this.filtro(col, (c, p) => `${c} <> all(${p(lista)})`);
    }
    if (op !== "is" || v !== null) throw new Error(`cliente-pg: not(${op}) no admitido`);
    return this.filtro(col, (c) => `${c} is not null`);
  }
  /**
   * `or(...)` con el árbol lógico de PostgREST (`tests/postgrest-or.ts`): comas de primer nivel, `and(...)`/`or(...)` anidados y hojas
   * `col.[not.]op.valor` con `eq`, `neq`, `lt`, `lte`, `gt`, `gte`, `is` (null/true/false) e `in.(…)` sobre columnas de la fila.
   */
  or(expr: string): this {
    const arbol = parsearOr(expr);
    const ops: Record<string, string> = { eq: "=", neq: "<>", lt: "<", lte: "<=", gt: ">", gte: ">=" };
    const aSql = (n: NodoOr, p: (v: unknown) => string): string => {
      if ("y" in n) return `(${n.hijos.map((h) => aSql(h, p)).join(n.y === "and" ? " and " : " or ")})`;
      const col = `t.${ident(n.col)}`;
      let sql: string;
      if (n.op === "is") {
        if (!["null", "true", "false"].includes(n.valor)) throw new Error(`cliente-pg: or(${expr}) no admitido`);
        sql = `${col} is ${n.valor}`;
      } else if (n.op === "in") sql = `${col} = any(${p(listaIn(n.valor))})`;
      else sql = `${col} ${ops[n.op]} ${p(n.valor)}`;
      return n.negado ? `not (${sql})` : sql;
    };
    this.filtros.push({ col: "_or", sql: (_c, p) => aSql(arbol, p) });
    return this;
  }
  order(col: string, o: { ascending?: boolean } = {}): this {
    this.orden.push(`t.${ident(col)} ${o.ascending === false ? "desc" : "asc"}`);
    return this;
  }
  range(desde: number, hasta: number): this {
    this.desde = desde;
    this.cuantos = hasta - desde + 1;
    return this;
  }
  limit(n: number): this {
    this.cuantos = n;
    return this;
  }
  maybeSingle(): this {
    this.modo = "unaONula";
    return this;
  }
  single(): this {
    this.modo = "una";
    return this;
  }
  returns(): this {
    return this;
  }
  abortSignal(): this {
    return this;
  }
  private permitir(): void {
    if (!conexion.escrituras) throw new Error("cliente-pg: la prueba no admite escrituras directas");
  }
  insert(filas: Record<string, unknown> | Record<string, unknown>[]): this {
    // 07k (R8): el evento de cada acto sobre la proyección se inserta directo (`registrarEvento`) justo antes de la función SQL que escribe; es
    // la única escritura directa que admite siempre (solo `insert` en `proyeccion_eventos`, que no tiene `update` ni `delete` desde la API).
    if (this.tabla !== "proyeccion_eventos") this.permitir();
    this.escritura = { tipo: "insert", filas: Array.isArray(filas) ? filas : [filas], onConflict: null };
    return this;
  }
  upsert(filas: Record<string, unknown> | Record<string, unknown>[], o: { onConflict?: string; ignoreDuplicates?: boolean } = {}): this {
    this.permitir();
    this.escritura = { tipo: "insert", filas: Array.isArray(filas) ? filas : [filas], onConflict: o.onConflict ?? null, ignorar: o.ignoreDuplicates === true };
    return this;
  }
  update(valores: Record<string, unknown>): this {
    this.permitir();
    this.escritura = { tipo: "update", valores };
    return this;
  }
  delete(): this {
    this.permitir();
    this.escritura = { tipo: "borrar" };
    return this;
  }

  private sqlEscritura(w: Escritura): { sql: string; params: unknown[] } {
    const params: unknown[] = [];
    const p = (v: unknown): string => {
      params.push(v);
      return `$${params.length}`;
    };
    const t = `public.${ident(this.tabla)}`;
    const donde = this.filtros.map((f) => f.sql(`t.${ident(f.col)}`, p));
    const where = donde.length > 0 ? ` where ${donde.join(" and ")}` : "";
    let cuerpo: string;
    if (w.tipo === "insert") {
      const cols = [...new Set(w.filas.flatMap((f) => Object.keys(f)))].map(ident);
      const datos = p(JSON.stringify(w.filas));
      const destino = w.onConflict ? `(${w.onConflict.split(",").map((x) => ident(x.trim())).join(", ")})` : "";
      const conflicto = !w.onConflict ? "" : w.ignorar ? ` on conflict ${destino} do nothing` : ` on conflict ${destino} do update set ${cols.map((c) => `${c} = excluded.${c}`).join(", ")}`;
      cuerpo = `insert into ${t} as t (${cols.join(", ")}) select ${cols.join(", ")} from json_populate_recordset(null::${t}, ${datos}::json)${conflicto} returning t.*`;
    } else if (w.tipo === "update") {
      const cols = Object.keys(w.valores).map(ident);
      const datos = p(JSON.stringify(w.valores));
      cuerpo = `update ${t} as t set ${cols.map((c) => `${c} = v.${c}`).join(", ")} from json_populate_record(null::${t}, ${datos}::json) v${where} returning t.*`;
    } else {
      cuerpo = `delete from ${t} as t${where} returning t.*`;
    }
    return { sql: `with w as (${cuerpo}) select coalesce(json_agg(row_to_json(w)), '[]'::json) as r from w`, params };
  }

  private sql(): { sql: string; params: unknown[] } {
    const params: unknown[] = [];
    const p = (v: unknown): string => {
      params.push(v);
      return `$${params.length}`;
    };
    const columnas = (sel: string, alias: string, tabla: string, embebidos: Filtro[]): string[] =>
      partes(sel).map((x) => {
        if (x === "*") return `${alias}.*`;
        const emb = /^([a-z_]+)(?:!inner)?\(([^]*)\)$/.exec(x);
        if (emb) {
          const rel = RELACIONES[tabla]?.[emb[1]];
          if (!rel) throw new Error(`cliente-pg: relación no conocida ${tabla} -> ${emb[1]}`);
          const hijo = `e_${emb[1]}`;
          const propios = embebidos.filter((f) => f.col.startsWith(`${emb[1]}.`));
          const donde = [`${hijo}.${ident(rel.remota)} = ${alias}.${ident(rel.local)}`, ...propios.map((f) => f.sql(`${hijo}.${ident(f.col.slice(emb[1].length + 1))}`, p))].join(" and ");
          const cols = columnas(emb[2], hijo, rel.tabla, []).join(", ");
          return rel.tipo === "hijos"
            ? `(select coalesce(json_agg(row_to_json(s)), '[]'::json) from (select ${cols} from public.${ident(rel.tabla)} ${hijo} where ${donde}) s) as ${ident(emb[1])}`
            : `(select row_to_json(s) from (select ${cols} from public.${ident(rel.tabla)} ${hijo} where ${donde}) s) as ${ident(emb[1])}`;
        }
        const conAlias = /^([a-z_]+):([a-z_]+)(?:->([a-z_]+))?$/.exec(x);
        if (conAlias) return conAlias[3] ? `${alias}.${ident(conAlias[2])} -> '${conAlias[3]}' as ${ident(conAlias[1])}` : `${alias}.${ident(conAlias[2])} as ${ident(conAlias[1])}`;
        return `${alias}.${ident(x)}`;
      });
    const deFila = this.filtros.filter((f) => !f.col.includes("."));
    const embebidos = this.filtros.filter((f) => f.col.includes("."));
    const donde = deFila.map((f) => f.sql(`t.${ident(f.col)}`, p));
    if (this.soloCuenta)
      return { sql: `select count(*)::int as r from public.${ident(this.tabla)} t` + (donde.length > 0 ? ` where ${donde.join(" and ")}` : ""), params };
    const cols = columnas(this.seleccion, "t", this.tabla, embebidos).join(", ");
    const sql =
      `select coalesce(json_agg(row_to_json(x)), '[]'::json) as r from (select ${cols} from public.${ident(this.tabla)} t` +
      (donde.length > 0 ? ` where ${donde.join(" and ")}` : "") +
      (this.orden.length > 0 ? ` order by ${this.orden.join(", ")}` : "") +
      (this.desde !== null ? ` offset ${this.desde}` : "") +
      (this.cuantos !== null ? ` limit ${this.cuantos}` : "") +
      ") x";
    return { sql, params };
  }

  private async ejecutar(): Promise<Respuesta> {
    const { sql, params } = this.escritura ? this.sqlEscritura(this.escritura) : this.sql();
    const r = await correr(sql, params);
    if (r.error) return { data: null, error: r.error };
    if (this.soloCuenta) return { data: null, error: null, count: Number(r.filas[0]?.r ?? 0) };
    const filas = (r.filas[0]?.r ?? []) as unknown[];
    if (this.escritura && !this.devolver) return { data: null, error: null };
    if (this.modo === "lista") {
      if (!this.conCuenta) return { data: filas, error: null };
      this.soloCuenta = true;
      const c = this.sql();
      this.soloCuenta = false;
      const rc = await correr(c.sql, c.params);
      if (rc.error) return { data: null, error: rc.error };
      return { data: filas, error: null, count: Number(rc.filas[0]?.r ?? 0) };
    }
    if (filas.length > 1) return { data: null, error: { code: "PGRST116", message: "más de una fila", details: null, hint: null } };
    if (this.modo === "una" && filas.length === 0) return { data: null, error: { code: "PGRST116", message: "ninguna fila", details: null, hint: null } };
    return { data: filas[0] ?? null, error: null };
  }

  then<A = Respuesta, B = never>(ok?: ((v: Respuesta) => A | PromiseLike<A>) | null, mal?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.ejecutar().then(ok, mal);
  }
}

class Llamada implements PromiseLike<Respuesta> {
  constructor(
    private readonly nombre: string,
    private readonly args: Record<string, unknown>
  ) {
    ident(nombre);
  }
  abortSignal(): this {
    return this;
  }
  private async ejecutar(): Promise<Respuesta> {
    const claves = Object.keys(this.args);
    const params = claves.map((k) => {
      const v = this.args[k];
      return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
    });
    const r = await correr(`select public.${ident(this.nombre)}(${claves.map((k, i) => `${ident(k)} => $${i + 1}`).join(", ")}) as r`, params);
    if (r.error) return { data: null, error: r.error };
    return { data: r.filas[0]?.r ?? null, error: null };
  }
  then<A = Respuesta, B = never>(ok?: ((v: Respuesta) => A | PromiseLike<A>) | null, mal?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.ejecutar().then(ok, mal);
  }
}

/** Lo que devuelve el `supabaseAdmin()` falso de la prueba. */
export function clienteSupabasePg(): { from: (t: string) => Consulta; rpc: (n: string, a?: Record<string, unknown>) => Llamada } {
  return { from: (t) => new Consulta(t), rpc: (n, a = {}) => new Llamada(n, a) };
}
