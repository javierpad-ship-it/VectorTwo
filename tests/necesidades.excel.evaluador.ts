import type { CellObject, WorkBook } from "xlsx";

/**
 * Evaluador de fórmulas que IMITA A EXCEL para la prueba del libro de Necesidades (ficha 08l, R28). Lo justo para las fórmulas del libro:
 * números, textos, referencias (`A1`, `$A$1`, `Hoja!A1`, `'Hoja con espacio'!A1`), rangos, nombres definidos, `+ - * / & = <> < > <= >=`
 * y las funciones IF, AND, OR, MAX, MIN, MOD, ROUND, AVERAGE, SUM, SUBTOTAL(9), COUNTIF y SUMIFS (MIN y MOD desde la 08l2, §4.7).
 *
 * Como Excel y LibreOffice:
 *   - `AND` (y `OR`) evalúan TODOS sus argumentos y propagan el primer error;
 *   - `IF` evalúa solo la rama elegida;
 *   - dividir por 0 da `#DIV/0!` y el error se propaga por toda operación que lo toque;
 *   - `MOD` toma el signo del divisor (`MOD(-3,12) = 9`; JavaScript da `-3 % 12 = -3`) y con divisor 0 da `#DIV/0!`.
 * Sin esto, la prueba de que el libro no tiene `#DIV/0!` no probaría nada.
 */

export type ErrorExcel = { error: "#DIV/0!" | "#VALUE!" | "#NAME?" | "#REF!" };
export type Valor = number | string | boolean | ErrorExcel | null;
type Rango = { rango: Valor[] };
type Resultado = Valor | Rango;

export const esError = (v: unknown): v is ErrorExcel => typeof v === "object" && v !== null && "error" in v;
const esRango = (v: Resultado): v is Rango => typeof v === "object" && v !== null && "rango" in v;
const DIV0: ErrorExcel = { error: "#DIV/0!" };
const VALOR: ErrorExcel = { error: "#VALUE!" };

// ─── Tokens ───

type Token =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "ref"; hoja: string | null; a: string; b: string | null }
  | { t: "id"; v: string }
  | { t: "op"; v: string }
  | { t: "("; }
  | { t: ")"; }
  | { t: ","; };

const RE_REF = /^(?:(?:'([^']+)'|([A-Za-z_][\w.]*))!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?(?![\w(])/;

function tokenizar(f: string): Token[] {
  const ts: Token[] = [];
  let i = 0;
  while (i < f.length) {
    const resto = f.slice(i);
    const c = f[i];
    if (c === " ") {
      i++;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(resto))) {
      ts.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (c === '"') {
      let j = i + 1;
      let s = "";
      while (j < f.length) {
        if (f[j] === '"' && f[j + 1] === '"') {
          s += '"';
          j += 2;
        } else if (f[j] === '"') break;
        else s += f[j++];
      }
      ts.push({ t: "str", v: s });
      i = j + 1;
    } else if ((m = RE_REF.exec(resto)) && !/^[A-Za-z_]\w*\(/.test(resto)) {
      const hoja = m[1] ?? m[2] ?? null;
      ts.push({ t: "ref", hoja, a: `${m[3]}${m[4]}`, b: m[5] ? `${m[5]}${m[6]}` : null });
      i += m[0].length;
    } else if ((m = /^[A-Za-z_][\w.]*/.exec(resto))) {
      ts.push({ t: "id", v: m[0] });
      i += m[0].length;
    } else if ((m = /^(<=|>=|<>|[+\-*/&=<>])/.exec(resto))) {
      ts.push({ t: "op", v: m[0] });
      i += m[0].length;
    } else if (c === "(" || c === ")" || c === ",") {
      ts.push({ t: c } as Token);
      i++;
    } else throw new Error(`carácter inesperado «${c}» en ${f}`);
  }
  return ts;
}

// ─── Árbol ───

type Nodo =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "ref"; hoja: string | null; a: string; b: string | null }
  | { k: "nombre"; v: string }
  | { k: "fn"; nombre: string; args: Nodo[] }
  | { k: "bin"; op: string; a: Nodo; b: Nodo }
  | { k: "neg"; a: Nodo };

function analizar(f: string): Nodo {
  const ts = tokenizar(f);
  let p = 0;
  const ver = () => ts[p];
  const tomar = () => ts[p++];
  const esOp = (...ops: string[]) => ver()?.t === "op" && ops.includes((ver() as { v: string }).v);

  function comparacion(): Nodo {
    let a = concatenacion();
    while (esOp("=", "<>", "<", ">", "<=", ">=")) {
      const op = (tomar() as { v: string }).v;
      a = { k: "bin", op, a, b: concatenacion() };
    }
    return a;
  }
  function concatenacion(): Nodo {
    let a = suma();
    while (esOp("&")) {
      tomar();
      a = { k: "bin", op: "&", a, b: suma() };
    }
    return a;
  }
  function suma(): Nodo {
    let a = producto();
    while (esOp("+", "-")) {
      const op = (tomar() as { v: string }).v;
      a = { k: "bin", op, a, b: producto() };
    }
    return a;
  }
  function producto(): Nodo {
    let a = unario();
    while (esOp("*", "/")) {
      const op = (tomar() as { v: string }).v;
      a = { k: "bin", op, a, b: unario() };
    }
    return a;
  }
  function unario(): Nodo {
    if (esOp("-")) {
      tomar();
      return { k: "neg", a: unario() };
    }
    if (esOp("+")) {
      tomar();
      return unario();
    }
    return primario();
  }
  function primario(): Nodo {
    const t = tomar();
    if (!t) throw new Error(`fórmula incompleta: ${f}`);
    if (t.t === "num") return { k: "num", v: t.v };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "ref") return { k: "ref", hoja: t.hoja, a: t.a, b: t.b };
    if (t.t === "(") {
      const n = comparacion();
      if (tomar()?.t !== ")") throw new Error(`falta «)» en ${f}`);
      return n;
    }
    if (t.t === "id") {
      if (ver()?.t === "(") {
        tomar();
        const args: Nodo[] = [];
        if (ver()?.t !== ")") {
          args.push(comparacion());
          while (ver()?.t === ",") {
            tomar();
            args.push(comparacion());
          }
        }
        if (tomar()?.t !== ")") throw new Error(`falta «)» en ${f}`);
        return { k: "fn", nombre: t.v.toUpperCase(), args };
      }
      if (/^(TRUE|FALSE)$/i.test(t.v)) return { k: "num", v: /^TRUE$/i.test(t.v) ? 1 : 0 };
      return { k: "nombre", v: t.v };
    }
    throw new Error(`token inesperado en ${f}`);
  }
  const n = comparacion();
  if (p !== ts.length) throw new Error(`sobran tokens en ${f}`);
  return n;
}

// ─── Evaluación ───

const colNum = (letras: string): number => [...letras].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const partir = (a: string): { c: number; r: number } => {
  const m = /^([A-Z]+)(\d+)$/.exec(a);
  if (!m) throw new Error(`referencia inválida ${a}`);
  return { c: colNum(m[1]), r: Number(m[2]) - 1 };
};
const letra = (c: number): string => {
  let s = "";
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Todas las funciones y nombres que aparecen en las fórmulas del libro (para la prueba de que ningún texto de datos va en una `f`). */
export function identificadores(f: string): { funciones: string[]; nombres: string[]; textos: string[] } {
  const funciones: string[] = [];
  const nombres: string[] = [];
  const textos: string[] = [];
  const recorrer = (n: Nodo) => {
    if (n.k === "fn") {
      funciones.push(n.nombre);
      n.args.forEach(recorrer);
    } else if (n.k === "nombre") nombres.push(n.v);
    else if (n.k === "str") textos.push(n.v);
    else if (n.k === "bin") {
      recorrer(n.a);
      recorrer(n.b);
    } else if (n.k === "neg") recorrer(n.a);
  };
  recorrer(analizar(f));
  return { funciones, nombres, textos };
}

export class Evaluador {
  private memo = new Map<string, Valor>();
  private enCurso = new Set<string>();
  private nombres = new Map<string, { hoja: string; a: string }>();
  private arboles = new Map<string, Nodo>();

  constructor(private libro: Pick<WorkBook, "Sheets" | "Workbook">) {
    for (const n of libro.Workbook?.Names ?? []) {
      const m = /^(?:'([^']+)'|([^!]+))!\$?([A-Z]+)\$?(\d+)$/.exec(n.Ref);
      if (m) this.nombres.set(n.Name, { hoja: m[1] ?? m[2], a: `${m[3]}${m[4]}` });
    }
  }

  /** Cambia el valor de una celda (como si se escribiera en Excel) y descarta lo calculado. */
  escribir(hoja: string, a: string, v: number | string): void {
    const ws = this.libro.Sheets[hoja];
    ws[a] = typeof v === "number" ? ({ t: "n", v } as CellObject) : ({ t: "s", v } as CellObject);
    this.memo.clear();
  }

  /** El valor de una celda, evaluando su fórmula si la tiene (el `v` en caché se IGNORA). */
  valor(hoja: string, a: string): Valor {
    const clave = `${hoja}!${a}`;
    if (this.memo.has(clave)) return this.memo.get(clave) as Valor;
    if (this.enCurso.has(clave)) throw new Error(`referencia circular en ${clave}`);
    const ws = this.libro.Sheets[hoja];
    if (!ws) return { error: "#REF!" };
    const celda = ws[a] as CellObject | undefined;
    let v: Valor;
    if (!celda) v = null;
    else if (celda.f) {
      this.enCurso.add(clave);
      try {
        let arbol = this.arboles.get(celda.f);
        if (!arbol) {
          arbol = analizar(celda.f);
          this.arboles.set(celda.f, arbol);
        }
        const r = this.evaluar(arbol, hoja);
        v = esRango(r) ? (r.rango[0] ?? null) : r;
      } finally {
        this.enCurso.delete(clave);
      }
    } else v = (celda.v as Valor) ?? null;
    this.memo.set(clave, v);
    return v;
  }

  private rango(hoja: string, a: string, b: string): Valor[] {
    const p = partir(a);
    const q = partir(b);
    const salida: Valor[] = [];
    for (let r = Math.min(p.r, q.r); r <= Math.max(p.r, q.r); r++) for (let c = Math.min(p.c, q.c); c <= Math.max(p.c, q.c); c++) salida.push(this.valor(hoja, `${letra(c)}${r + 1}`));
    return salida;
  }

  private evaluar(n: Nodo, hoja: string): Resultado {
    switch (n.k) {
      case "num":
        return n.v;
      case "str":
        return n.v;
      case "ref": {
        const h = n.hoja ?? hoja;
        return n.b ? { rango: this.rango(h, n.a, n.b) } : this.valor(h, n.a);
      }
      case "nombre": {
        const d = this.nombres.get(n.v);
        return d ? this.valor(d.hoja, d.a) : { error: "#NAME?" };
      }
      case "neg": {
        const a = this.escalar(this.evaluar(n.a, hoja));
        if (esError(a)) return a;
        const x = aNumero(a);
        return esError(x) ? x : -x;
      }
      case "bin":
        return this.binario(n.op, this.escalar(this.evaluar(n.a, hoja)), this.escalar(this.evaluar(n.b, hoja)));
      case "fn":
        return this.funcion(n.nombre, n.args, hoja);
    }
  }

  private escalar(r: Resultado): Valor {
    return esRango(r) ? (r.rango[0] ?? null) : r;
  }

  private binario(op: string, a: Valor, b: Valor): Valor {
    if (esError(a)) return a;
    if (esError(b)) return b;
    if (op === "&") return `${a ?? ""}${b ?? ""}`;
    if (["=", "<>", "<", ">", "<=", ">="].includes(op)) {
      const c = comparar(a, b);
      return op === "=" ? c === 0 : op === "<>" ? c !== 0 : op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0;
    }
    const x = aNumero(a);
    const y = aNumero(b);
    if (esError(x)) return x;
    if (esError(y)) return y;
    if (op === "+") return x + y;
    if (op === "-") return x - y;
    if (op === "*") return x * y;
    if (op === "/") return y === 0 ? DIV0 : x / y;
    throw new Error(`operador ${op}`);
  }

  private funcion(nombre: string, args: Nodo[], hoja: string): Valor {
    const ev = (i: number) => this.evaluar(args[i], hoja);
    switch (nombre) {
      case "IF": {
        const c = this.escalar(ev(0));
        if (esError(c)) return c;
        const verdad = verdadero(c);
        if (esError(verdad)) return verdad;
        if (verdad) return this.escalar(ev(1));
        return args.length > 2 ? this.escalar(ev(2)) : false;
      }
      case "AND":
      case "OR": {
        // Como Excel: evalúa TODOS los argumentos antes de decidir, y un error en cualquiera gana.
        const vs = args.map((_, i) => this.escalar(ev(i)));
        const err = vs.find(esError);
        if (err) return err;
        const bs = vs.map(verdadero);
        const errB = bs.find(esError);
        if (errB) return errB;
        return nombre === "AND" ? bs.every(Boolean) : bs.some(Boolean);
      }
      case "MOD": {
        const x = aNumero(this.escalar(ev(0)));
        const d = aNumero(this.escalar(ev(1)));
        if (esError(x)) return x;
        if (esError(d)) return d;
        if (d === 0) return DIV0;
        return x - d * Math.floor(x / d);
      }
      case "MAX":
      case "MIN":
      case "SUM":
      case "AVERAGE": {
        const nums: number[] = [];
        for (let i = 0; i < args.length; i++) {
          const r = ev(i);
          if (esRango(r)) {
            for (const v of r.rango) {
              if (esError(v)) return v;
              if (typeof v === "number") nums.push(v);
            }
          } else {
            if (esError(r)) return r;
            const x = aNumero(r);
            if (esError(x)) return x;
            nums.push(x);
          }
        }
        if (nombre === "SUM") return nums.reduce((s, x) => s + x, 0);
        if (nombre === "MAX") return nums.length === 0 ? 0 : Math.max(...nums);
        if (nombre === "MIN") return nums.length === 0 ? 0 : Math.min(...nums);
        return nums.length === 0 ? DIV0 : nums.reduce((s, x) => s + x, 0) / nums.length;
      }
      case "ROUND": {
        const x = aNumero(this.escalar(ev(0)));
        const d = aNumero(this.escalar(ev(1)));
        if (esError(x)) return x;
        if (esError(d)) return d;
        const k = 10 ** d;
        return (Math.sign(x) * Math.floor(Math.abs(x) * k + 0.5)) / k;
      }
      case "SUBTOTAL": {
        const tipo = this.escalar(ev(0));
        if (tipo !== 9) throw new Error("SUBTOTAL: solo 9");
        return this.funcion("SUM", args.slice(1), hoja);
      }
      case "COUNTIF": {
        const r = ev(0);
        const crit = this.escalar(ev(1));
        if (!esRango(r)) throw new Error("COUNTIF sin rango");
        if (esError(crit)) return crit;
        const cumple = criterio(crit);
        let n = 0;
        for (const v of r.rango) {
          if (esError(v)) continue;
          if (cumple(v)) n++;
        }
        return n;
      }
      case "SUMIFS": {
        const suma = ev(0);
        if (!esRango(suma)) throw new Error("SUMIFS sin rango");
        const pares: { rango: Valor[]; cumple: (v: Valor) => boolean }[] = [];
        for (let i = 1; i < args.length; i += 2) {
          const r = ev(i);
          const crit = this.escalar(ev(i + 1));
          if (!esRango(r)) throw new Error("SUMIFS sin rango de criterio");
          if (esError(crit)) return crit;
          pares.push({ rango: r.rango, cumple: criterio(crit) });
        }
        let s = 0;
        suma.rango.forEach((v, k) => {
          if (pares.every((p) => p.cumple(p.rango[k] ?? null))) {
            if (esError(v)) throw new Error("error dentro de SUMIFS");
            if (typeof v === "number") s += v;
          }
        });
        return s;
      }
      default:
        return { error: "#NAME?" };
    }
  }
}

function aNumero(v: Valor): number | ErrorExcel {
  if (esError(v)) return v;
  if (v === null || v === "") return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  const x = Number(v);
  return Number.isFinite(x) && v.trim() !== "" ? x : VALOR;
}

function verdadero(v: Valor): boolean | ErrorExcel {
  if (esError(v)) return v;
  if (typeof v === "boolean") return v;
  if (v === null) return false;
  if (typeof v === "number") return v !== 0;
  if (/^TRUE$/i.test(v)) return true;
  if (/^FALSE$/i.test(v)) return false;
  return VALOR;
}

/** Orden de Excel: números < textos < lógicos; los textos sin distinguir mayúsculas. Vacío es 0 o "". */
function comparar(a: Valor, b: Valor): number {
  const rango = (v: Valor) => (typeof v === "boolean" ? 2 : typeof v === "string" ? 1 : 0);
  const x = a === null ? (typeof b === "string" ? "" : 0) : a;
  const y = b === null ? (typeof a === "string" ? "" : 0) : b;
  if (rango(x as Valor) !== rango(y as Valor)) return rango(x as Valor) - rango(y as Valor);
  if (typeof x === "string" && typeof y === "string") return x.toLowerCase() < y.toLowerCase() ? -1 : x.toLowerCase() > y.toLowerCase() ? 1 : 0;
  const nx = Number(x);
  const ny = Number(y);
  return nx < ny ? -1 : nx > ny ? 1 : 0;
}

/** Criterio de COUNTIF/SUMIFS: «>0», «Quiebre» o un número (igualdad). */
function criterio(c: Valor): (v: Valor) => boolean {
  if (typeof c === "number") return (v) => typeof v === "number" && v === c;
  if (typeof c === "string") {
    const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(c) as RegExpExecArray;
    const op = m[1] ?? "=";
    const resto = m[2];
    const num = Number(resto);
    if (resto !== "" && Number.isFinite(num) && op !== "=") {
      return (v) => typeof v === "number" && (op === ">" ? v > num : op === "<" ? v < num : op === ">=" ? v >= num : op === "<=" ? v <= num : v !== num);
    }
    if (/[*?~]/.test(resto)) throw new Error("el evaluador no imita comodines: el libro no debería usarlos");
    return (v) => typeof v === "string" && v.toLowerCase() === resto.toLowerCase();
  }
  return () => false;
}

/** Recorre todas las celdas con fórmula del libro. */
export function* celdasConFormula(libro: Pick<WorkBook, "Sheets" | "SheetNames">): Generator<{ hoja: string; a: string; celda: CellObject }> {
  for (const hoja of libro.SheetNames) {
    const ws = libro.Sheets[hoja];
    for (const [a, celda] of Object.entries(ws)) {
      if (a.startsWith("!")) continue;
      if ((celda as CellObject).f) yield { hoja, a, celda: celda as CellObject };
    }
  }
}
