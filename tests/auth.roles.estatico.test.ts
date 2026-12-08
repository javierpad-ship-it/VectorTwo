import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { limitaComprarASusGm, ROLES, veSoloSusGmEnLlegadas } from "../src/lib/auth/roles";

/**
 * 00b R-8: sin comparaciones de rol a mano. Prueba estática sobre TODO `src/` (sin `database.types.ts`), fuera de `src/lib/auth/roles.ts` y
 * `src/lib/nav.ts` (la única lista de roles permitida fuera de `roles.ts`, §4.1): nadie compara un rol de usuario con un literal; se usan los
 * predicados de `roles.ts` (`esAdmin`, `puedeEditarMaestros`, `veTodo`, `puedeVerUsuarios`, `puedeGestionarUsuarios`, `puedeSerResponsableGm`,
 * `puedeSerResponsableViaje`, `esRestringidoEnCompras`).
 *
 * Dos capas:
 *   1. COMPARACIONES: `rol ===`/`!==` con un literal de `ROLES` (en cualquier orden), `.includes(rol)` / `.includes(x.rol)`, `.in("rol", […])`
 *      con una lista literal (con una lista derivada de `ROLES`, como `ROLES_EDITAN_MAESTROS`, sí vale) y la conversión
 *      `"admin" ? "admin" : "planner"`. Ninguna, sin excepciones.
 *   2. LITERALES: cualquier `"admin"`, `"planner"` o `"gerente_compras"` (y `"comprador"` en una línea que hable de `rol`) tiene que estar en la
 *      lista EXPLÍCITA de excepciones de abajo (los usos de §0.1 D: no son comparaciones). Así una comparación escrita de otra forma (un `switch`,
 *      una lista armada a mano, una constante) también salta. `"comprador"` suelto queda fuera porque es además un `origen` de compra.
 *   El campo `rol` de `lamina_gml` (`propio`/`mal_clasificado`) no usa literales de `ROLES`, así que no entra en ninguna de las dos.
 */

const RAIZ = path.resolve(__dirname, "..");
const PERMITIDOS = new Set(["src/lib/auth/roles.ts", "src/lib/nav.ts", "src/lib/supabase/database.types.ts"]);

function archivos(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    return statSync(path.join(RAIZ, rel)).isDirectory() ? archivos(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
  });
}

const ROL = String.raw`["'](?:admin|planner|comprador|gerente_compras)["']`;
const COMPARACIONES: RegExp[] = [
  new RegExp(String.raw`\brol\s*[!=]==?\s*${ROL}`),
  new RegExp(String.raw`${ROL}\s*[!=]==?\s*[\w.?!]*\brol\b`),
  /\.includes\(\s*[\w.?!]*\brol\s*\)/,
  /\.in\(\s*["']rol["']\s*,\s*\[\s*["']/,
  /["']admin["']\s*\?\s*["']admin["']\s*:\s*["']planner["']/,
];
// Entre comillas simples o dobles (código). Entre acentos graves es prosa de los comentarios (`admin`), no un literal.
const LITERAL_FUERTE = /["'](?:admin|planner|gerente_compras)["']/;
const LITERAL_COMPRADOR_CON_ROL = /(?=.*\brol\b).*["']comprador["']/;

/** Literales de rol legítimos (§0.1 D de la ficha 00b): archivo, fragmento exacto de la línea, cuántas veces aparece y por qué no es una comparación. */
const EXCEPCIONES: { archivo: string; fragmento: string; veces: number; motivo: string }[] = [
  { archivo: "src/lib/responsables/matriz.ts", fragmento: 'return esRol(valor) ? valor : "planner";', veces: 1, motivo: "rolDeCelda: un valor desconocido se muestra como planner para que NO sea asignable" },
  { archivo: "src/app/(app)/usuarios/usuarios-panel.tsx", fragmento: 'rol: "planner" as Rol', veces: 1, motivo: "valor por defecto del formulario de alta" },
  { archivo: "src/lib/direccion/aprobacion.ts", fragmento: 'rol: "admin",', veces: 1, motivo: "M14: aprobaciones_direccion.rol es siempre admin (decisión 280)" },
  { archivo: "src/lib/direccion/servicio.ts", fragmento: 'rol: "admin",', veces: 1, motivo: "M14: aprobaciones_direccion.rol es siempre admin (decisión 280)" },
  { archivo: "src/lib/direccion/tipos-api.ts", fragmento: 'rol: "admin";', veces: 3, motivo: "M14: tipos de la decisión de dirección, que solo registra el admin" },
  { archivo: "src/lib/auth/guard.ts", fragmento: 'Promise<Resultado<"admin">>', veces: 1, motivo: "el tipo del rol que garantiza requireAdmin" },
];

const lista = archivos("src").filter((f) => !PERMITIDOS.has(f));
const lineas = lista.flatMap((archivo) =>
  readFileSync(path.join(RAIZ, archivo), "utf8")
    .split("\n")
    .map((texto, i) => ({ archivo, n: i + 1, texto }))
);

describe("00b R-8: sin comparaciones de rol a mano en src/", () => {
  it("recorre todo src/ (lib, app, components) salvo roles.ts, nav.ts y database.types.ts", () => {
    expect(lista.length).toBeGreaterThan(400);
    expect(lista.some((f) => f.startsWith("src/app/api/"))).toBe(true);
    expect(lista.some((f) => f.startsWith("src/components/"))).toBe(true);
    expect(lista.some((f) => f.startsWith("src/app/(app)/"))).toBe(true);
  });

  it("ninguna comparación de un rol de usuario con un literal, ninguna lista de roles armada a mano, ninguna conversión a planner", () => {
    const hallazgos = lineas.filter((l) => COMPARACIONES.some((re) => re.test(l.texto))).map((l) => `${l.archivo}:${l.n}: ${l.texto.trim()}`);
    expect(hallazgos).toEqual([]);
  });

  it("todo literal de rol fuera de roles.ts y nav.ts está en la lista de excepciones (§0.1 D)", () => {
    const hallazgos = lineas
      .filter((l) => LITERAL_FUERTE.test(l.texto) || LITERAL_COMPRADOR_CON_ROL.test(l.texto))
      .filter((l) => !EXCEPCIONES.some((e) => e.archivo === l.archivo && l.texto.includes(e.fragmento)))
      .map((l) => `${l.archivo}:${l.n}: ${l.texto.trim()}`);
    expect(hallazgos).toEqual([]);
  });

  it("la lista de excepciones está al día (cada una sigue existiendo, tantas veces como dice)", () => {
    const obsoletas = EXCEPCIONES.filter((e) => lineas.filter((l) => l.archivo === e.archivo && l.texto.includes(e.fragmento)).length !== e.veces).map(
      (e) => `${e.archivo}: «${e.fragmento}» (${e.motivo})`
    );
    expect(obsoletas).toEqual([]);
  });

  it("las pruebas de los patrones detectan lo que deben (y no lo que no)", () => {
    const detecta = (t: string) => COMPARACIONES.some((re) => re.test(t));
    for (const t of [
      'if (rol === "admin")',
      'perfil.rol !== "comprador"',
      '"planner" === usuario.rol',
      'r.rol === "gerente_compras"',
      'ROLES_X.includes(perfil.rol)',
      '.in("rol", ["admin", "planner"])',
      ".in('rol', ['admin'])",
      'rol: rol === "admin" ? "admin" : "planner"',
      'p.rol === "admin" ? "admin" : "planner"',
    ]) {
      expect(detecta(t), t).toBe(true);
    }
    for (const t of ['x.rol === "propio"', "esAdmin(rol)", 'origen: "comprador"', 'estado === "admitida"', '.in("rol", [...ROLES_EDITAN_MAESTROS])']) {
      expect(detecta(t), t).toBe(false);
    }
    expect(LITERAL_FUERTE.test('switch (rol) { case "planner":')).toBe(true);
    expect(LITERAL_COMPRADOR_CON_ROL.test('const ROL_RESPONSABLE: Rol = "comprador";')).toBe(false);
    expect(LITERAL_COMPRADOR_CON_ROL.test('if (u.rol == "comprador")')).toBe(true);
  });
});

describe("08i R-3: el predicado de «Comprar» vive en roles.ts", () => {
  it("`limitaComprarASusGm`: true solo para el comprador; es un predicado propio, no el de las llegadas (297)", () => {
    expect(Object.fromEntries(ROLES.map((r) => [r, limitaComprarASusGm(r)]))).toEqual({ admin: false, planner: false, comprador: true, gerente_compras: false });
    expect(limitaComprarASusGm).not.toBe(veSoloSusGmEnLlegadas);
    const fuente = readFileSync(path.join(RAIZ, "src/lib/auth/roles.ts"), "utf8");
    expect(fuente).toContain("export function limitaComprarASusGm(rol: Rol): boolean");
  });

  it("fuera de roles.ts nadie decide el tono de «Comprar» con un literal: lo usa `vista-hueco-compra.ts`", () => {
    const usos = lista.filter((f) => readFileSync(path.join(RAIZ, f), "utf8").includes("limitaComprarASusGm("));
    expect(usos).toContain("src/components/compras/vista-hueco-compra.ts");
    expect(usos.every((f) => !lineas.some((l) => l.archivo === f && LITERAL_FUERTE.test(l.texto)))).toBe(true);
  });
});
