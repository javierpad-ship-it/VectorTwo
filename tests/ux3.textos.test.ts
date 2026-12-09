import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { limpiar } from "./api.guards.analizador";

/**
 * UX 3 · arreglos rápidos 11 y 12 fuera de las tres pantallas de filtros de Compras (ficha `docs/modulos/ux3-filtros-y-menu.md`, §4.5, §4.6):
 * R-13 en Huecos, Embarques, Viajes, Por cerrar y Responsables (el Flujo y el Registro se cubren con la barra común, bloque B) y R-14.
 */
const raiz = process.cwd();
const leer = (r: string) => readFileSync(path.join(raiz, r), "utf8");

/** Las etiquetas de chips (`label: "…"`) en el orden en que aparecen justo después del ancla. */
function etiquetasTras(fuente: string, ancla: string, cuantas: number): string[] {
  const i = fuente.indexOf(ancla);
  if (i < 0) throw new Error(`sin ancla ${ancla}`);
  return [...fuente.slice(i, i + 800).matchAll(/label: "([^"]+)"/g)].slice(0, cuantas).map((m) => m[1]);
}

describe("R-13: «Mis…» primero en los grupos de alcance (arreglo 12, decisión 418)", () => {
  const casos: [string, string, string, string[]][] = [
    ["Embarques", "src/components/compras/agrupadores/filtros-embarques.tsx", 'etiqueta="Responsable"', ["Mis embarques", "Todos"]],
    ["Viajes", "src/components/compras/agrupadores/panel-viajes.tsx", 'etiqueta="Responsable"', ["Mis viajes", "Todos"]],
    ["Por cerrar", "src/components/compras/agrupadores/panel-por-cerrar.tsx", 'etiqueta="Responsable"', ["Mis embarques", "Todos"]],
    ["Responsables", "src/app/(app)/maestros/responsables/responsables-panel.tsx", 'etiqueta="Filtrar combinaciones"', ["Mis combinaciones", "Todas", "Faltantes"]],
  ];
  for (const [nombre, archivo, ancla, esperadas] of casos) {
    it(`${nombre}: ${esperadas.join(" · ")}`, () => {
      expect(etiquetasTras(leer(archivo), ancla, esperadas.length)).toEqual(esperadas);
    });
  }

  // T7: Huecos y Flujo pintan el alcance con la pieza común `FiltroAlcance` (que pone «Mis…» primero; su render se prueba en
  // ux3.barra-filtros.test.ts y el de las pantallas en ux3.huecos-flujo.pantalla.test.ts).
  for (const [nombre, archivo] of [
    ["Huecos", "src/app/(app)/compras/huecos-panel.tsx"],
    ["Flujo", "src/components/compras/barra-filtros-flujo.tsx"],
  ] as const) {
    it(`${nombre}: Mis líneas · Todas con la pieza común, sin chips de alcance propios`, () => {
      const s = leer(archivo);
      expect(s).toContain('<FiltroAlcance ofrece={ofrece} alcance={alcance} etiquetaMias="Mis líneas" etiquetaTodas="Todas"');
      expect(s).not.toMatch(/label: "Mis líneas"/);
    });
  }

  it("Por cerrar dice «Todos» (embarques), ya no «Todas»", () => {
    const s = leer("src/components/compras/agrupadores/panel-por-cerrar.tsx");
    expect(s).toContain('{ id: "todos", label: "Todos" }');
    expect(s).not.toContain('{ id: "todos", label: "Todas" }');
  });

  it("Responsables: «Mis combinaciones» solo se ofrece si hay alguna", () => {
    const s = leer("src/app/(app)/maestros/responsables/responsables-panel.tsx");
    expect(s).toContain('...(conteos.mias > 0 ? [{ id: "mias" as const, label: "Mis combinaciones", conteo: conteos.mias }] : []),');
  });
});

function archivos(dir: string): string[] {
  const abs = path.join(raiz, dir);
  const fuera: string[] = [];
  for (const nombre of readdirSync(abs)) {
    const rel = path.join(dir, nombre);
    if (statSync(path.join(raiz, rel)).isDirectory()) fuera.push(...archivos(rel));
    else if (/\.(ts|tsx)$/.test(nombre)) fuera.push(rel);
  }
  return fuera;
}

/** Patrón de §4.6: no confunde `useConfirmar(`, `confirmar(` ni un método `.confirm(` de otro objeto. */
const CONFIRM_O_PROMPT = /(?<![\w.])(window\.)?(confirm|prompt)\(/;

describe("R-14: textos y confirmaciones", () => {
  it("ningún «Limpiar filtros» en src/ (ni en comentarios): el único texto es «Quitar filtros»", () => {
    const con = archivos("src").filter((f) => /limpiar filtros/i.test(leer(f)));
    expect(con).toEqual([]);
  });

  it("los siete botones que decían «Limpiar filtros» dicen «Quitar filtros»", () => {
    const sitios: [string, number][] = [
      ["src/app/(app)/planificacion/aprobacion-direccion/tablero-panel.tsx", 2],
      ["src/app/(app)/planificacion/aprobacion-direccion/filtros-tablero.tsx", 2],
      ["src/app/(app)/planificacion/mesa/lista-laminas.tsx", 1],
      ["src/app/(app)/planificacion/seguimiento/seguimiento-panel.tsx", 1],
      ["src/app/(app)/maestros/agrupacion-gmle/barra-filtros.tsx", 1],
    ];
    for (const [f, n] of sitios) {
      const botones = limpiar(leer(f)).match(/>\s*Quitar filtros\s*</g) ?? [];
      expect(botones.length, f).toBeGreaterThanOrEqual(n);
    }
  });

  it("el patrón encuentra confirm() y prompt() de verdad y no confunde useConfirmar, confirmar ni .confirm()", () => {
    for (const si of ["if (confirm(\"¿Seguro?\"))", "window.confirm(x)", "const v = prompt(\"Clave\")", "(window.prompt(a))"]) expect(CONFIRM_O_PROMPT.test(limpiar(si)), si).toBe(true);
    for (const no of ["useConfirmar()", "await confirmar({ titulo })", "dialogo.confirm(x)", "reconfirm(x)", "// confirm() en un comentario", "/* prompt() */"]) expect(CONFIRM_O_PROMPT.test(limpiar(no)), no).toBe(false);
  });

  it("sin confirm() ni prompt() en Compras, Viajes y embarques, Proveedores, Fotos, Usuarios y Aprobadores (código sin comentarios)", () => {
    const carpetas = [
      "src/components/compras",
      "src/app/(app)/compras",
      "src/components/proveedores",
      "src/components/fotos",
      "src/app/(app)/usuarios",
      "src/app/(app)/administracion/aprobadores",
    ];
    const revisados = carpetas.flatMap(archivos);
    expect(revisados.length).toBeGreaterThan(20);
    expect(revisados).toContain(path.join("src/app/(app)/usuarios", "dialogo-clave.tsx"));
    const con = revisados.filter((f) => CONFIRM_O_PROMPT.test(limpiar(leer(f))));
    expect(con).toEqual([]);
    // Quitar comentarios no se traga el código: el diálogo del kit sigue a la vista, y el comentario de dialogo-clave.tsx no cuenta.
    expect(limpiar(leer("src/components/compras/nueva-compra.tsx"))).toContain("useConfirmar(");
    expect(leer("src/app/(app)/usuarios/dialogo-clave.tsx")).toMatch(CONFIRM_O_PROMPT);
  });
});
