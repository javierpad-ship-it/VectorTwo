import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COLUMNAS_SET_REGISTRO, COLUMNAS_SET_TIENDA } from "@/lib/proyeccion/deshacer-reglas";

/**
 * Pendiente aceptado de la E2b (07k), cerrado en 0.32.1: la lista fija de columnas del `set` que arma TypeScript (`COLUMNAS_SET_REGISTRO`,
 * `COLUMNAS_SET_TIENDA`) tiene que ser la misma que la de la `0057` en los dos sitios donde la función la usa: la lista que valida las claves
 * (`v_cols_reg`, `v_cols_ti`; una clave fuera da `DE001`) y el `update` que las aplica (`col = case when v_set ? 'col' …`). Si TypeScript manda una
 * columna que el `update` no asigna, se perdería en silencio; si el `update` asigna una que la lista no deja pasar, nunca llegaría. Se lee el `.sql`
 * con `fs` y se compara como conjuntos.
 */

const SQL_RUTA = path.join(process.cwd(), "supabase/migrations/0057_deshacer_evento.sql");
/** El `.sql` sin comentarios de línea (`-- …`), para que la cabecera, que repite la lista, no cuente. */
const sql = readFileSync(SQL_RUTA, "utf8")
  .split("\n")
  .map((l) => l.replace(/--.*$/, ""))
  .join("\n");

/** Los literales de `<nombre> constant text[] := array[ … ];`. */
function arregloConstante(nombre: string): string[] {
  const m = sql.match(new RegExp(`\\b${nombre}\\s+constant\\s+text\\[\\]\\s*:=\\s*array\\[([^\\]]*)\\]`));
  if (!m) throw new Error(`No se encontró ${nombre} en la 0057.`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
}

/**
 * Del `update public.<tabla> <alias> set … where <alias>.id`, las columnas cuya asignación mira `v_set ? '<la misma columna>'`. Falla si hay más de un
 * `update` de la tabla, si una asignación mira la clave de otra columna, o si una asignación no mira `v_set` y no es de las permitidas (`evento_id`).
 */
function columnasDelUpdate(tabla: string, alias: string): string[] {
  const bloques = [...sql.matchAll(new RegExp(`update\\s+public\\.${tabla}\\s+${alias}\\s+set\\b([\\s\\S]*?)\\bwhere\\s+${alias}\\.id\\b`, "g"))];
  if (bloques.length !== 1) throw new Error(`Se esperaba un solo update de ${tabla} en la 0057 y hay ${bloques.length}.`);
  const cuerpo = bloques[0][1];
  // Cada asignación empieza en una línea con `<columna> =` (la primera, justo después de `set`).
  const inicios = [...cuerpo.matchAll(/(?:^|\n)\s*([a-z_]+)\s*=(?!=)/g)].map((m) => ({ col: m[1], desde: m.index ?? 0 }));
  const columnas: string[] = [];
  const errores: string[] = [];
  inicios.forEach(({ col, desde }, i) => {
    const texto = cuerpo.slice(desde, inicios[i + 1]?.desde ?? cuerpo.length);
    const miradas = new Set([...texto.matchAll(/v_set\s*\?\s*'([a-z_]+)'/g)].map((m) => m[1]));
    if (miradas.size === 0) {
      if (col !== "evento_id") errores.push(`${col} se asigna sin mirar v_set`);
      return;
    }
    if (miradas.size !== 1 || !miradas.has(col)) errores.push(`${col} mira v_set ? ${[...miradas].join(", ")}`);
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

describe("lista fija de columnas del set: TypeScript frente a la 0057", () => {
  it("registros: COLUMNAS_SET_REGISTRO = v_cols_reg = columnas del update de proyeccion_fila_anios", () => {
    const lista = arregloConstante("v_cols_reg");
    const update = columnasDelUpdate("proyeccion_fila_anios", "a");
    expect(lista.length).toBeGreaterThan(0);
    compararConjuntos("COLUMNAS_SET_REGISTRO", COLUMNAS_SET_REGISTRO, "v_cols_reg", lista);
    compararConjuntos("v_cols_reg", lista, "el update de proyeccion_fila_anios", update);
  });

  it("tiendas: COLUMNAS_SET_TIENDA = v_cols_ti = columnas del update de proyeccion_tiendas", () => {
    const lista = arregloConstante("v_cols_ti");
    const update = columnasDelUpdate("proyeccion_tiendas", "t");
    expect(lista.length).toBeGreaterThan(0);
    compararConjuntos("COLUMNAS_SET_TIENDA", COLUMNAS_SET_TIENDA, "v_cols_ti", lista);
    compararConjuntos("v_cols_ti", lista, "el update de proyeccion_tiendas", update);
  });

  it("el lector detecta lo que tiene que detectar (columna de más o de menos)", () => {
    expect(() => compararConjuntos("A", ["x", "y"], "B", ["x"])).toThrow(/están en A y faltan en B: y/);
    expect(() => compararConjuntos("A", ["x"], "B", ["x", "z"])).toThrow(/están en B y faltan en A: z/);
  });
});
