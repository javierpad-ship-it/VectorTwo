import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { PostgrestError } from "@supabase/supabase-js";
import { LARGO_MAXIMO_MENSAJE_LOG, datosParaLogDb, datosParaLogError, describirErrorDb, sanearMensajeDb } from "@/lib/api/errores-db";

/**
 * SEG 1 (D-12 y R11; D-11, decisión 509): los logs de errores de base no citan valores de fila, y el trigger del último admin se traduce a
 * `409 ultimo_admin`.
 */

describe("sanearMensajeDb (pura)", () => {
  it("Key (col)=(valor) → Key (col)=(…), también con paréntesis dentro del valor", () => {
    expect(sanearMensajeDb("Key (email)=(ana@ejemplo.test) already exists.")).toBe("Key (email)=(…) already exists.");
    expect(sanearMensajeDb('Key (a, b)=(x, (y)) is not present in table "t".')).toBe('Key (a, b)=(…) is not present in table "t".');
    expect(sanearMensajeDb("Key (id)=(42)")).toBe("Key (id)=(…)");
  });

  it("Failing row contains (…cualquier cosa…) → Failing row contains (…)", () => {
    const m = 'new row for relation "compras" violates check constraint "c"\nFailing row contains (1, ana@ejemplo.test, (2), DENIM, null).';
    expect(sanearMensajeDb(m)).toBe('new row for relation "compras" violates check constraint "c"\nFailing row contains (…).');
  });

  it('invalid input syntax for type X: "valor" → : "…" (y el valor de un enum)', () => {
    expect(sanearMensajeDb('invalid input syntax for type uuid: "abc-123"')).toBe('invalid input syntax for type uuid: "…"');
    expect(sanearMensajeDb('invalid input syntax for type integer: "12 "x""')).toBe('invalid input syntax for type integer: "…"');
    expect(sanearMensajeDb('invalid input value for enum rol: "hacker"')).toBe('invalid input value for enum rol: "…"');
  });

  it("recorta a 300 caracteres", () => {
    const r = sanearMensajeDb("x".repeat(1000));
    expect(r.length).toBe(LARGO_MAXIMO_MENSAJE_LOG);
    expect(r.endsWith("…")).toBe(true);
  });

  it("los mensajes propios pasan intactos; sin mensaje, cadena vacía", () => {
    for (const m of [
      "calculo_en_curso",
      "objetivo_no_encontrado",
      "perfiles_conserva_admin: el sistema debe conservar al menos un administrador activo",
      'duplicate key value violates unique constraint "perfiles_email_key"',
    ]) {
      expect(sanearMensajeDb(m)).toBe(m);
    }
    expect(sanearMensajeDb(undefined)).toBe("");
    expect(sanearMensajeDb(null)).toBe("");
  });
});

describe("datosParaLogDb y datosParaLogError: nunca details", () => {
  const err = { code: "23505", message: "Key (email)=(ana@ejemplo.test) already exists.", details: "Failing row contains (secreto)", hint: null, name: "PostgrestError" } as unknown as PostgrestError;

  it("datosParaLogDb: code, hint y message saneado", () => {
    expect(datosParaLogDb(err, "crear usuario")).toEqual({ code: "23505", hint: null, message: "Key (email)=(…) already exists." });
  });

  it("datosParaLogError acepta cualquier cosa", () => {
    expect(datosParaLogError(err)).toEqual({ code: "23505", hint: null, message: "Key (email)=(…) already exists." });
    expect(datosParaLogError(new Error('invalid input syntax for type uuid: "x"'))).toEqual({ code: null, hint: null, message: 'invalid input syntax for type uuid: "…"' });
    expect(datosParaLogError("texto")).toEqual({ tipo: "string" });
    expect(JSON.stringify(datosParaLogError(err))).not.toContain("secreto");
  });
});

describe("D-11: perfiles_conserva_admin → 409 ultimo_admin", () => {
  it("el check_violation del trigger no cae en el 400 genérico", () => {
    expect(describirErrorDb("23514", "perfiles_conserva_admin: el sistema debe conservar al menos un administrador activo")).toEqual({
      status: 409,
      mensaje: "El sistema debe conservar al menos un administrador activo.",
      codigo: "ultimo_admin",
    });
  });

  it("otro check sigue en 400", () => {
    expect(describirErrorDb("23514", 'new row violates check constraint "x"').status).toBe(400);
  });
});

// ─── R11: estática sobre todo src/ ───

const RAIZ = path.resolve(__dirname, "..");
const archivos = (dir: string): string[] =>
  readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    return statSync(path.join(RAIZ, rel)).isDirectory() ? archivos(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
  });

/** Lista cerrada: errores de Auth que no traen valores de fila (al deshacer el usuario, al revertir el bloqueo y la traducción de Auth). */
const MENSAJES_DE_AUTH: ReadonlySet<string> = new Set([
  "src/app/api/usuarios/route.ts",
  "src/app/api/usuarios/[id]/route.ts",
  "src/lib/usuarios/errores-auth.ts",
]);

/** Fin de la llamada que empieza en `desde` (el índice de la `(` de apertura), saltando cadenas y plantillas. */
function finDeLlamada(t: string, desde: number): number {
  let nivel = 0;
  for (let i = desde; i < t.length; i++) {
    const c = t[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      i++;
      while (i < t.length && t[i] !== q) {
        if (t[i] === "\\") i++;
        i++;
      }
      continue;
    }
    if (c === "(") nivel++;
    else if (c === ")" && --nivel === 0) return i + 1;
  }
  return t.length;
}

/** Todas las llamadas `console.error|warn|info|log(…)` del texto, completas aunque ocupen varias líneas. */
function llamadasConsole(t: string): { linea: number; texto: string }[] {
  const salida: { linea: number; texto: string }[] = [];
  for (const m of t.matchAll(/console\.(?:error|warn|info|log)\s*\(/g)) {
    const abre = m.index + m[0].length - 1;
    salida.push({ linea: t.slice(0, m.index).split("\n").length, texto: t.slice(m.index, finDeLlamada(t, abre)) });
  }
  return salida;
}

/** El texto de la llamada sin lo que va dentro de `sanearMensajeDb(…)` o `datosParaLogDb(…)`. */
function sinSaneados(texto: string): string {
  let s = texto;
  for (;;) {
    const m = /\b(?:sanearMensajeDb|datosParaLogDb)\s*\(/.exec(s);
    if (!m) return s;
    const abre = m.index + m[0].length - 1;
    s = s.slice(0, m.index) + "SANEADO" + s.slice(finDeLlamada(s, abre));
  }
}

const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("R11 (estática): ningún console.* de src/ lleva details ni un .message sin sanear", () => {
  const todos = archivos("src").filter((a) => a !== "src/lib/supabase/database.types.ts");
  const llamadas = todos.flatMap((archivo) => llamadasConsole(sinComentarios(readFileSync(path.join(RAIZ, archivo), "utf8"))).map((l) => ({ archivo, ...l })));

  it("hay llamadas que revisar (el recorrido funciona)", () => {
    expect(llamadas.length).toBeGreaterThan(50);
    expect(llamadas.filter((l) => l.texto.includes("sanearMensajeDb(")).length).toBeGreaterThanOrEqual(21);
  });

  it("todo .message dentro de un console.* pasa por sanearMensajeDb o datosParaLogDb (salvo MENSAJES_DE_AUTH)", () => {
    const malas = llamadas
      .filter((l) => !MENSAJES_DE_AUTH.has(l.archivo))
      .filter((l) => /\.message\b/.test(sinSaneados(l.texto)))
      .map((l) => `${l.archivo}:${l.linea}`);
    expect(malas).toEqual([]);
  });

  it("ningún .error.message en un console.* fuera de sanearMensajeDb, ni siquiera en la lista de Auth", () => {
    const malas = llamadas.filter((l) => /\.error\.message\b/.test(sinSaneados(l.texto))).map((l) => `${l.archivo}:${l.linea}`);
    expect(malas).toEqual([]);
  });

  it("ningún details dentro de un console.*", () => {
    const malas = llamadas.filter((l) => /\.details\b|\bdetails\s*:/.test(l.texto)).map((l) => `${l.archivo}:${l.linea}`);
    expect(malas).toEqual([]);
  });

  it("la lista de Auth no está obsoleta: cada archivo sigue teniendo su .message de Auth en un console.*", () => {
    for (const archivo of MENSAJES_DE_AUTH) {
      const propias = llamadas.filter((l) => l.archivo === archivo && /\.message\b/.test(sinSaneados(l.texto)));
      expect(propias.length, archivo).toBeGreaterThan(0);
    }
  });

  it("el detector caza los casos de la regla (autoprueba)", () => {
    const t = 'console.error("x", err.message);\nconsole.warn(\n  "y",\n  r.error.message\n);\nconsole.error("z", sanearMensajeDb(e.message));\nconsole.log("d", { details: e.details });';
    const ls = llamadasConsole(t);
    expect(ls).toHaveLength(4);
    expect(ls.map((l) => /\.message\b/.test(sinSaneados(l.texto)))).toEqual([true, true, false, false]);
    expect(/\.details\b/.test(ls[3].texto)).toBe(true);
  });
});
