import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COLUMNAS_SET_REGISTRO, COLUMNAS_SET_TIENDA } from "@/lib/proyeccion/deshacer-reglas";

/**
 * Pendiente aceptado de la E2b (07k), cerrado en 0.32.1: la lista fija de columnas del `set` que arma TypeScript (`COLUMNAS_SET_REGISTRO`,
 * `COLUMNAS_SET_TIENDA`) tiene que ser la misma que la de la función `deshacer_evento_proyeccion` en los dos sitios donde la usa: la lista que valida
 * las claves (`v_cols_reg`, `v_cols_ti`; una clave fuera da `DE001`) y el `update` que las aplica (`col = case when v_set ? 'col' then v_s.col …`). Si
 * TypeScript manda una columna que el `update` no asigna, se perdería en silencio; si el `update` asigna una que la lista no deja pasar, nunca llegaría.
 *
 * Se compara contra la migración vigente de la función: la de número más alto en `supabase/migrations/` que la crea o reemplaza (hoy la `0057`). Una
 * migración posterior que la redefina pasa a ser la referencia sin tocar esta prueba.
 */

const DIR_MIGRACIONES = path.join(process.cwd(), "supabase/migrations");
const CREA_FUNCION = /create\s+or\s+replace\s+function\s+public\.deshacer_evento_proyeccion\b/i;
/** Nombre de columna o de variable en SQL. */
const IDENT = "[a-z_][a-z0-9_]*";

type Migracion = { nombre: string; texto: string };

/** El texto sin comentarios de línea (`-- …`), para que una cabecera que repite la lista no cuente. */
const sinComentarios = (texto: string) =>
  texto
    .split("\n")
    .map((l) => l.replace(/--.*$/, ""))
    .join("\n");

/** De las migraciones dadas, la de número más alto (prefijo `NNNN_`) que crea o reemplaza `deshacer_evento_proyeccion`. */
function migracionVigente(migraciones: readonly Migracion[]): Migracion {
  const candidatas = migraciones
    .map((m) => ({ ...m, numero: Number(/^(\d+)_/.exec(m.nombre)?.[1] ?? Number.NaN) }))
    .filter((m) => Number.isFinite(m.numero) && CREA_FUNCION.test(sinComentarios(m.texto)))
    .sort((a, b) => b.numero - a.numero);
  if (candidatas.length === 0) throw new Error("Ninguna migración crea public.deshacer_evento_proyeccion (se buscó `create or replace function`).");
  return { nombre: candidatas[0].nombre, texto: candidatas[0].texto };
}

function leerMigraciones(): Migracion[] {
  return readdirSync(DIR_MIGRACIONES)
    .filter((n) => n.endsWith(".sql"))
    .map((nombre) => ({ nombre, texto: readFileSync(path.join(DIR_MIGRACIONES, nombre), "utf8") }));
}

/** Los literales de `<nombre> constant text[] := array[ … ];`. */
function arregloConstante(sqlCrudo: string, nombre: string): string[] {
  const sql = sinComentarios(sqlCrudo);
  const m = sql.match(new RegExp(`\\b${nombre}\\s+constant\\s+text\\[\\]\\s*:=\\s*array\\[([^\\]]*)\\]`));
  if (!m) throw new Error(`No se encontró ${nombre} en la migración.`);
  return [...m[1].matchAll(new RegExp(`'(${IDENT})'`, "g"))].map((x) => x[1]);
}

/**
 * Del `update public.<tabla> <alias> set … where <alias>.id`, las columnas asignadas desde el `set`. Cada asignación tiene que ser
 * `col = case when v_set ? 'col' then <fuente>.col else <alias>.col end` (la clave que mira, el valor que toma y el que conserva, todos de la misma
 * columna). Excepciones explícitas: `evento_id`, que no mira `v_set`, y `decidido_por_id`, que tiene su `case` propio (si el perfil ya no existe, nulo),
 * pero conserva `<alias>.decidido_por_id` sin la clave y toma `<fuente>.decidido_por_id` con ella. Falla si hay más o menos de un `update` de la tabla.
 */
function columnasDelUpdate(sqlCrudo: string, tabla: string, alias: string, fuente: string): string[] {
  const sql = sinComentarios(sqlCrudo);
  const bloques = [...sql.matchAll(new RegExp(`update\\s+public\\.${tabla}\\s+${alias}\\s+set\\b([\\s\\S]*?)\\bwhere\\s+${alias}\\.id\\b`, "g"))];
  if (bloques.length !== 1) throw new Error(`Se esperaba un solo update de ${tabla} y hay ${bloques.length}.`);
  const cuerpo = bloques[0][1];
  // Cada asignación empieza en una línea con `<columna> =` (la primera, justo después de `set`).
  const inicios = [...cuerpo.matchAll(new RegExp(`(?:^|\\n)\\s*(${IDENT})\\s*=(?!=)`, "g"))].map((m) => ({ col: m[1], desde: m.index ?? 0 }));
  const columnas: string[] = [];
  const errores: string[] = [];
  inicios.forEach(({ col, desde }, i) => {
    const texto = cuerpo.slice(desde, inicios[i + 1]?.desde ?? cuerpo.length);
    const miradas = new Set([...texto.matchAll(new RegExp(`v_set\\s*\\?\\s*'(${IDENT})'`, "g"))].map((m) => m[1]));
    if (miradas.size === 0) {
      if (col !== "evento_id") errores.push(`${col} se asigna sin mirar v_set`);
      return;
    }
    if (miradas.size !== 1 || !miradas.has(col)) {
      errores.push(`${col} mira v_set ? ${[...miradas].join(", ")}`);
      return;
    }
    if (col === "decidido_por_id") {
      const conserva = new RegExp(`when\\s+not\\s*\\(\\s*v_set\\s*\\?\\s*'${col}'\\s*\\)\\s*then\\s+${alias}\\.${col}\\b`).test(texto);
      const toma = new RegExp(`else\\s+${fuente}\\.${col}\\s+end\\b`).test(texto);
      if (!conserva || !toma) errores.push(`${col} no conserva ${alias}.${col} sin la clave o no toma ${fuente}.${col} con ella`);
    } else {
      const forma = new RegExp(`^\\s*,?\\s*${col}\\s*=\\s*case\\s+when\\s+v_set\\s*\\?\\s*'${col}'\\s+then\\s+(${IDENT})\\.(${IDENT})\\s+else\\s+(${IDENT})\\.(${IDENT})\\s+end\\s*,?\\s*$`);
      const m = forma.exec(texto.trim());
      if (!m) errores.push(`${col} no tiene la forma case when v_set ? '${col}' then ${fuente}.${col} else ${alias}.${col} end`);
      else if (m[1] !== fuente || m[2] !== col || m[3] !== alias || m[4] !== col) errores.push(`${col} toma ${m[1]}.${m[2]} y conserva ${m[3]}.${m[4]}`);
    }
    columnas.push(col);
  });
  if (errores.length) throw new Error(`update de ${tabla}: ${errores.join("; ")}`);
  return columnas;
}

/** Compara dos listas como conjuntos, con un mensaje que dice qué sobra y qué falta en cada lado. */
function compararConjuntos(nombreA: string, a: readonly string[], nombreB: string, b: readonly string[]) {
  const sa = new Set(a);
  const sb = new Set(b);
  const faltanEnB = [...sa].filter((x) => !sb.has(x)).sort();
  const faltanEnA = [...sb].filter((x) => !sa.has(x)).sort();
  const mensaje = [
    faltanEnB.length ? `están en ${nombreA} y faltan en ${nombreB}: ${faltanEnB.join(", ")}` : "",
    faltanEnA.length ? `están en ${nombreB} y faltan en ${nombreA}: ${faltanEnA.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  expect(mensaje, mensaje).toBe("");
  expect(a.length, `${nombreA} tiene columnas repetidas`).toBe(sa.size);
  expect(b.length, `${nombreB} tiene columnas repetidas`).toBe(sb.size);
}

describe("lista fija de columnas del set: TypeScript frente a la migración vigente de deshacer_evento_proyeccion", () => {
  const vigente = migracionVigente(leerMigraciones());

  it("la referencia es la migración de número más alto que crea la función (hoy la 0057)", () => {
    expect(vigente.nombre).toMatch(/^\d+_.*\.sql$/);
    expect(Number(vigente.nombre.slice(0, 4))).toBeGreaterThanOrEqual(57);
  });

  it("registros: COLUMNAS_SET_REGISTRO = v_cols_reg = columnas del update de proyeccion_fila_anios", () => {
    const lista = arregloConstante(vigente.texto, "v_cols_reg");
    const update = columnasDelUpdate(vigente.texto, "proyeccion_fila_anios", "a", "v_s");
    expect(lista.length).toBeGreaterThan(0);
    compararConjuntos("COLUMNAS_SET_REGISTRO", COLUMNAS_SET_REGISTRO, `v_cols_reg (${vigente.nombre})`, lista);
    compararConjuntos(`v_cols_reg (${vigente.nombre})`, lista, "el update de proyeccion_fila_anios", update);
  });

  it("tiendas: COLUMNAS_SET_TIENDA = v_cols_ti = columnas del update de proyeccion_tiendas", () => {
    const lista = arregloConstante(vigente.texto, "v_cols_ti");
    const update = columnasDelUpdate(vigente.texto, "proyeccion_tiendas", "t", "v_ts");
    expect(lista.length).toBeGreaterThan(0);
    compararConjuntos("COLUMNAS_SET_TIENDA", COLUMNAS_SET_TIENDA, `v_cols_ti (${vigente.nombre})`, lista);
    compararConjuntos(`v_cols_ti (${vigente.nombre})`, lista, "el update de proyeccion_tiendas", update);
  });
});

describe("el lector de la prueba de columnas detecta lo que tiene que detectar", () => {
  const funcion = (cuerpo = "") => `create or replace function public.deshacer_evento_proyeccion(p jsonb) returns jsonb as $$ ${cuerpo} $$;`;

  it("migracionVigente: elige la de número más alto que crea la función, ignora comentarios y falla claro si no hay ninguna", () => {
    const lista: Migracion[] = [
      { nombre: "0057_deshacer_evento.sql", texto: funcion("-- v1") },
      { nombre: "0063_otra_cosa.sql", texto: "create table x (id int);" },
      { nombre: "0061_deshacer_v2.sql", texto: funcion("-- v2") },
      { nombre: "0070_solo_comentario.sql", texto: "-- create or replace function public.deshacer_evento_proyeccion" },
      { nombre: "sin_numero.sql", texto: funcion() },
    ];
    expect(migracionVigente(lista).nombre).toBe("0061_deshacer_v2.sql");
    expect(migracionVigente(lista.slice(0, 2)).nombre).toBe("0057_deshacer_evento.sql");
    expect(() => migracionVigente([{ nombre: "0001_x.sql", texto: "select 1;" }])).toThrow(/Ninguna migración crea public\.deshacer_evento_proyeccion/);
    expect(() => migracionVigente([])).toThrow(/Ninguna migración/);
  });

  it("arregloConstante: lee los literales (también con dígitos) y falla si no está", () => {
    const sql = `v_cols_x constant text[] := array[\n  'vendido', 'col_2', -- 'comentada'\n  'nota'\n];`;
    expect(arregloConstante(sql, "v_cols_x")).toEqual(["vendido", "col_2", "nota"]);
    expect(() => arregloConstante(sql, "v_cols_y")).toThrow(/No se encontró v_cols_y/);
  });

  const update = (asignaciones: string[]) =>
    `update public.proyeccion_tiendas t\n   set ${asignaciones.join(",\n       ")}\n where t.id = (v_r ->> 'id')::uuid;`;
  const bien = (c: string) => `${c} = case when v_set ? '${c}' then v_ts.${c} else t.${c} end`;
  const porId =
    "decidido_por_id = case\n when not (v_set ? 'decidido_por_id') then t.decidido_por_id\n when v_ts.decidido_por_id is not null and not exists (select 1 from public.perfiles pe where pe.id = v_ts.decidido_por_id) then null\n else v_ts.decidido_por_id\n end";
  const evento = "evento_id = case when v_restaura then v_nuevo else t.evento_id end";

  it("columnasDelUpdate: la forma buena, con decidido_por_id y evento_id como excepciones", () => {
    expect(columnasDelUpdate(update([bien("nota"), bien("origen"), bien("col_2"), porId, evento]), "proyeccion_tiendas", "t", "v_ts")).toEqual([
      "nota",
      "origen",
      "col_2",
      "decidido_por_id",
    ]);
  });

  it("columnasDelUpdate: una asignación de menos sale en la comparación", () => {
    const cols = columnasDelUpdate(update([bien("nota"), evento]), "proyeccion_tiendas", "t", "v_ts");
    expect(() => compararConjuntos("v_cols_ti", ["nota", "origen"], "el update", cols)).toThrow(/están en v_cols_ti y faltan en el update: origen/);
  });

  it("columnasDelUpdate: una clave cruzada (nota mirando v_set ? 'origen')", () => {
    const cruzada = "nota = case when v_set ? 'origen' then v_ts.nota else t.nota end";
    expect(() => columnasDelUpdate(update([cruzada, bien("origen")]), "proyeccion_tiendas", "t", "v_ts")).toThrow(/nota mira v_set \? origen/);
  });

  it("columnasDelUpdate: el valor de otra columna, de otra fuente o sin mirar v_set", () => {
    const otraCol = "nota = case when v_set ? 'nota' then v_ts.origen else t.nota end";
    expect(() => columnasDelUpdate(update([otraCol]), "proyeccion_tiendas", "t", "v_ts")).toThrow(/nota toma v_ts\.origen/);
    const otraFuente = "nota = case when v_set ? 'nota' then v_s.nota else t.nota end";
    expect(() => columnasDelUpdate(update([otraFuente]), "proyeccion_tiendas", "t", "v_ts")).toThrow(/nota toma v_s\.nota/);
    expect(() => columnasDelUpdate(update(["nota = t.nota"]), "proyeccion_tiendas", "t", "v_ts")).toThrow(/nota se asigna sin mirar v_set/);
    const porIdMal = porId.replace("else v_ts.decidido_por_id", "else v_s.decidido_por_id");
    expect(() => columnasDelUpdate(update([porIdMal]), "proyeccion_tiendas", "t", "v_ts")).toThrow(/decidido_por_id no conserva/);
  });

  it("columnasDelUpdate: un update repetido o ausente", () => {
    const uno = update([bien("nota")]);
    expect(() => columnasDelUpdate(`${uno}\n${uno}`, "proyeccion_tiendas", "t", "v_ts")).toThrow(/un solo update de proyeccion_tiendas y hay 2/);
    expect(() => columnasDelUpdate("select 1;", "proyeccion_tiendas", "t", "v_ts")).toThrow(/y hay 0/);
  });

  it("compararConjuntos: columna de más o de menos en cada lado", () => {
    expect(() => compararConjuntos("A", ["x", "y"], "B", ["x"])).toThrow(/están en A y faltan en B: y/);
    expect(() => compararConjuntos("A", ["x"], "B", ["x", "z"])).toThrow(/están en B y faltan en A: z/);
  });
});
