import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Prueba estática de las pantallas del rol «Gerente de compras» (ficha 00b, T3). Las pantallas (`src/app/(app)` y `src/components`) no
 * comparan un rol con un literal: usan los predicados de `src/lib/auth/roles.ts` (R-8 de la ficha; la prueba general sobre todo `src/` la
 * lleva `backend`). Además fija cómo deciden el acceso las páginas que tocó la ficha.
 */
const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");

function archivos(dir: string): string[] {
  const abs = path.join(RAIZ, dir);
  return readdirSync(abs).flatMap((n) => {
    const rel = path.join(dir, n);
    return statSync(path.join(RAIZ, rel)).isDirectory() ? archivos(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
  });
}

const ROL = String.raw`"(?:admin|planner|comprador|gerente_compras)"`;
const COMPARACIONES = [
  new RegExp(String.raw`\brol\s*[!=]==?\s*${ROL}`),
  new RegExp(String.raw`${ROL}\s*[!=]==?\s*[\w.?]*\brol\b`),
  /\.includes\(\s*[\w.?]*\brol\s*\)/,
  /\.in\(\s*"rol"/,
  /"admin"\s*\?\s*"admin"\s*:\s*"planner"/,
];

describe("pantallas sin comparaciones de rol a mano (00b R-8, zona de pantallas)", () => {
  const lista = [...archivos("src/app/(app)"), ...archivos("src/components")];

  it("recorre las pantallas", () => {
    expect(lista.length).toBeGreaterThan(100);
  });

  it("ninguna compara un rol de usuario con un literal", () => {
    const hallazgos = lista.flatMap((f) =>
      fuente(f)
        .split("\n")
        .flatMap((linea, i) => (COMPARACIONES.some((re) => re.test(linea)) ? [`${f}:${i + 1}: ${linea.trim()}`] : []))
    );
    expect(hallazgos).toEqual([]);
  });
});

describe("acceso de las páginas tocadas por la ficha", () => {
  it("/usuarios deja entrar a quien puede verla y pasa solo lectura a quien no gestiona (decisión 277)", () => {
    const f = fuente("src/app/(app)/usuarios/page.tsx");
    expect(f).toMatch(/!puedeVerUsuarios\(r\.rol\)\) redirect\("\/"\)/);
    expect(f).toContain("soloLectura={!puedeGestionarUsuarios(r.rol)}");
  });

  it("el panel de usuarios no renderiza alta ni acciones en solo lectura", () => {
    const f = fuente("src/app/(app)/usuarios/usuarios-panel.tsx");
    expect(f).toContain("{!soloLectura && (");
    expect(f).toContain("if (!soloLectura) {");
    expect(f).toContain("puedeSerResponsableGm(normalizarRol(p.rol)) && !puedeSerResponsableGm(rol)");
  });

  it("Motor de IA y Migración del prototipo siguen siendo del admin (decisión 281)", () => {
    for (const f of ["src/app/(app)/administracion/ia/page.tsx", "src/app/(app)/administracion/mesa-importar/page.tsx"]) {
      expect(fuente(f), f).toMatch(/!esAdmin\(r\.rol\)\) redirect\("\/"\)/);
    }
  });

  it("el tablero de dirección y la proyección solo dan poderes de admin al admin (decisión 280)", () => {
    for (const f of ["src/app/(app)/planificacion/aprobacion-direccion/page.tsx", "src/app/(app)/planificacion/proyeccion/page.tsx"]) {
      expect(fuente(f), f).toContain("esAdmin={esAdmin(r.rol)}");
      expect(fuente(f), f).toContain("!puedeEditarMaestros(r.rol)");
    }
  });

  it("la matriz de responsables usa `asignables` (compradores y gerentes) y abre en «Mis…» para quien puede tener GM", () => {
    const f = fuente("src/app/(app)/maestros/responsables/responsables-panel.tsx");
    expect(f).toContain("datos?.asignables");
    expect(f).not.toContain("datos?.compradores");
    expect(f).toContain("puedeSerResponsableGm(rol) && conteos.mias > 0");
    expect(f).toContain("puedeVerUsuarios(rol) ?");
  });
});
