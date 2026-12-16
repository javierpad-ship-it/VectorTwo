import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Toda `DataTable` de `src/` lleva `etiqueta` (UX 10 §14, «Quedan abiertos» 3: unas 75 tablas secundarias seguían sin ella). Con la etiqueta, la
 * tabla tiene nombre (`aria-label`) para quien salta de tabla en tabla con el lector de pantalla y, si desborda, la región que desplaza se
 * anuncia «{etiqueta} (desplazable)» en lugar del genérico «Tabla (desplazable)». Sin lista de excepciones: una tabla nueva sin etiqueta
 * hace fallar esta prueba.
 */
const RAIZ = path.resolve(__dirname, "..");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx$/.test(n) ? [p] : [];
  });
}

/** Fin de la etiqueta de apertura JSX que empieza en `desde`: el primer `>` fuera de llaves y de cadenas. */
function finApertura(t: string, desde: number): number {
  let llaves = 0;
  let cadena: string | null = null;
  for (let i = desde; i < t.length; i++) {
    const c = t[i];
    if (cadena) {
      if (c === "\\") i++;
      else if (c === cadena) cadena = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") cadena = c;
    else if (c === "{") llaves++;
    else if (c === "}") llaves--;
    else if (c === ">" && llaves === 0) return i;
  }
  return -1;
}

/** Cada `<DataTable …>` del código (sin comentarios), con sus props y dónde está. */
function usosDataTable(): { donde: string; props: string }[] {
  const usos: { donde: string; props: string }[] = [];
  for (const f of archivos(path.join(RAIZ, "src"))) {
    const t = readFileSync(f, "utf8");
    for (const m of t.matchAll(/<DataTable\b/g)) {
      const linea = t.slice(0, m.index).split("\n").length;
      const renglon = t.split("\n")[linea - 1].trim();
      if (renglon.startsWith("*") || renglon.startsWith("//")) continue;
      let ini = m.index + m[0].length;
      // Genérico explícito: `<DataTable<Fila>`.
      if (t[ini] === "<") ini = t.indexOf(">", ini) + 1;
      const fin = finApertura(t, ini);
      usos.push({ donde: `${path.relative(RAIZ, f)}:${linea}`, props: t.slice(ini, fin) });
    }
  }
  return usos;
}

describe("Accesibilidad · toda DataTable lleva etiqueta", () => {
  const usos = usosDataTable();

  it("encuentra las tablas (la búsqueda no se quedó corta)", () => {
    expect(usos.length).toBeGreaterThan(120);
  });

  it("ninguna `DataTable` sin `etiqueta`", () => {
    const sin = usos.filter((u) => !/(^|\s)etiqueta=/.test(u.props)).map((u) => u.donde);
    expect(sin).toEqual([]);
  });

  it("las etiquetas escritas tal cual no están vacías, empiezan en mayúscula y no usan la jerga de módulos", () => {
    const literales = usos.flatMap((u) => [...u.props.matchAll(/(?:^|\s)etiqueta="([^"]*)"/g)].map((m) => ({ donde: u.donde, texto: m[1] })));
    expect(literales.length).toBeGreaterThan(60);
    for (const { donde, texto } of literales) {
      expect(texto.trim(), donde).not.toBe("");
      expect(texto, donde).toMatch(/^[A-ZÁÉÍÓÚÑ¿]/);
      expect(texto, donde).not.toMatch(/\bM\d+\b|\(desplazable\)/);
    }
  });
});
