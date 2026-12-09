/**
 * El árbol lógico de un `.or()` de PostgREST (`a.eq.1,and(b.lt.2,or(c.is.null,d.in.(x,y)))`), para que las bases de prueba (la falsa en memoria y el
 * cliente contra Postgres de `tests/integracion/cliente-pg.ts`) lo entiendan igual que PostgREST: comas de primer nivel separan ramas (respetando
 * paréntesis), `and(...)`/`or(...)` anidan, cada hoja es `columna.[not.]operador.valor` y el valor llega hasta la coma de su nivel (puede llevar puntos y
 * dos puntos, como una fecha ISO). Un `.or()` mal formado lanza: la prueba falla en voz alta.
 */

export type HojaOr = { col: string; op: "eq" | "neq" | "lt" | "lte" | "gt" | "gte" | "is" | "in"; valor: string; negado: boolean };
export type NodoOr = { y: "or" | "and"; hijos: NodoOr[] } | HojaOr;

const OPS = new Set(["eq", "neq", "lt", "lte", "gt", "gte", "is", "in"]);

/** Parte por comas de primer nivel (respeta paréntesis). */
export function dividirPrimerNivel(s: string): string[] {
  const salida: string[] = [];
  let nivel = 0;
  let actual = "";
  for (const ch of s) {
    if (ch === "(") nivel++;
    if (ch === ")") nivel--;
    if (nivel < 0) throw new Error(`or mal formado (paréntesis): ${s}`);
    if (ch === "," && nivel === 0) {
      salida.push(actual);
      actual = "";
    } else actual += ch;
  }
  if (nivel !== 0) throw new Error(`or mal formado (paréntesis): ${s}`);
  salida.push(actual);
  return salida;
}

function nodo(item: string): NodoOr {
  const grupo = /^(and|or)\(([\s\S]*)\)$/.exec(item);
  if (grupo) return { y: grupo[1] as "and" | "or", hijos: dividirPrimerNivel(grupo[2]).map(nodo) };
  const m = /^([a-z_][a-z0-9_]*)\.(not\.)?([a-z]+)\.([\s\S]*)$/.exec(item);
  if (!m || !OPS.has(m[3])) throw new Error(`or no admitido: «${item}»`);
  return { col: m[1], negado: m[2] !== undefined, op: m[3] as HojaOr["op"], valor: m[4] };
}

/** El `.or(expr)` completo: una disyunción de sus ramas de primer nivel. */
export function parsearOr(expr: string): NodoOr {
  return { y: "or", hijos: dividirPrimerNivel(expr).map(nodo) };
}

/** Los valores de `in.(a,b,c)`. */
export function listaIn(valor: string): string[] {
  const m = /^\(([\s\S]*)\)$/.exec(valor);
  if (!m) throw new Error(`in sin paréntesis: ${valor}`);
  return m[1] === "" ? [] : m[1].split(",").map((x) => x.trim());
}

/** Evalúa el árbol sobre una fila en memoria (base falsa). Las fechas ISO se comparan por instante; los números, como números. */
export function evaluarOr(n: NodoOr, fila: Record<string, unknown>): boolean {
  if ("y" in n) return n.y === "and" ? n.hijos.every((h) => evaluarOr(h, fila)) : n.hijos.some((h) => evaluarOr(h, fila));
  const v = fila[n.col];
  const nulo = v === null || v === undefined;
  let r: boolean;
  if (n.op === "is") {
    r = n.valor === "null" ? nulo : n.valor === "true" ? v === true : n.valor === "false" ? v === false : false;
  } else if (n.op === "in") {
    r = !nulo && listaIn(n.valor).includes(String(v));
  } else if (nulo) {
    r = false;
  } else {
    const cmp = comparar(v, n.valor);
    r = n.op === "eq" ? cmp === 0 : n.op === "neq" ? cmp !== 0 : n.op === "lt" ? cmp < 0 : n.op === "lte" ? cmp <= 0 : n.op === "gt" ? cmp > 0 : cmp >= 0;
  }
  return n.negado ? !r : r;
}

const ISO = /^\d{4}-\d{2}-\d{2}T/;

function comparar(v: unknown, valor: string): number {
  if (typeof v === "number" && Number.isFinite(Number(valor))) return v - Number(valor);
  const s = String(v);
  if (ISO.test(s) && ISO.test(valor)) {
    const a = Date.parse(s);
    const b = Date.parse(valor);
    // Date.parse corta en milisegundos: con el mismo milisegundo se comparan los microsegundos del texto.
    if (a !== b) return a - b;
    const micro = (x: string) => Number((/\.(\d+)/.exec(x)?.[1] ?? "0").padEnd(6, "0").slice(0, 6));
    return micro(s) - micro(valor);
  }
  return s < valor ? -1 : s > valor ? 1 : 0;
}
