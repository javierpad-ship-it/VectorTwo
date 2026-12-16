import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ETIQUETA_ESTADO_FILTRO, ETIQUETA_FUENTE, textoCorridaTabla } from "@/app/(app)/planificacion/mesa/vista";
import { TEXTO_RECALCULA_PRIMERO } from "@/app/(app)/planificacion/mesa/vista-composicion";
import { ROTULOS_FUENTE } from "@/lib/mesa/fuentes";
import { ETIQUETA_PESTANA } from "@/components/compras/agrupadores/vista-agrupadores";

/**
 * UX 10 · M9, fuera la jerga visible (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md`, §4.13 y R14).
 *
 * R14: en `src/`, fuera de los comentarios, no aparecen códigos de módulo («M3»–«M8») ni «Claudio», «Luis» o «Javier» como palabra
 * suelta. La búsqueda es sobre el fuente sin comentarios (un superconjunto de «literales de texto y texto JSX»): con `\b`, los
 * identificadores como `textoClaudioHoy`, `con_luis` o `claudio_siguiente` no cuentan. Lista blanca explícita: `/acerca` (la lista de
 * módulos, decisión 299), `lib/supabase/`, los trazos SVG (`"M6 7h12…"`) y el segundo argumento de `fallaDb`/`fallaBase` (registro de
 * errores, no se ve).
 */
const raiz = process.cwd();
const leer = (r: string) => readFileSync(path.join(raiz, r), "utf8");

function archivos(dir: string): string[] {
  const fuera: string[] = [];
  for (const nombre of readdirSync(path.join(raiz, dir))) {
    const rel = path.join(dir, nombre);
    if (statSync(path.join(raiz, rel)).isDirectory()) fuera.push(...archivos(rel));
    else if (/\.(ts|tsx)$/.test(nombre)) fuera.push(rel);
  }
  return fuera;
}

/**
 * Quita los comentarios (`//` y `/* *\/`, también los `{/* *\/}` de JSX) y conserva los textos: dentro de comillas o de una plantilla
 * no se corta nada. A diferencia de `limpiar` (`api.guards.analizador`), no vacía los literales, que son justo lo que se revisa.
 */
export function sinComentarios(t: string): string {
  let out = "";
  let i = 0;
  let modo: string | null = null;
  while (i < t.length) {
    const c = t[i];
    const d = t[i + 1];
    if (modo === null) {
      if (c === "/" && d === "*") {
        const fin = t.indexOf("*/", i + 2);
        const j = fin < 0 ? t.length : fin + 2;
        out += t.slice(i, j).replace(/[^\n]/g, " ");
        i = j;
        continue;
      }
      // `//` precedido de «:» es una URL en texto JSX («https://…»), no un comentario.
      if (c === "/" && d === "/" && t[i - 1] !== ":") {
        const fin = t.indexOf("\n", i);
        i = fin < 0 ? t.length : fin;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") modo = c;
      out += c;
      i++;
      continue;
    }
    if (c === "\\") {
      out += c + (d ?? "");
      i += 2;
      continue;
    }
    if (c === modo) modo = null;
    out += c;
    i++;
  }
  return out;
}

const JERGA = /\bClaudio\b|\bLuis\b|\bJavier\b|\bM[3-8]\b/;
const LISTA_BLANCA = [/^src\/app\/\(app\)\/acerca\/page\.tsx$/, /^src\/lib\/supabase\//];
/** Un trazo SVG entre comillas: solo comandos de trazo, números y separadores. */
const TRAZO_SVG = /(["'])[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]*\d[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]*\1/g;
/** El contexto del registro de errores: `fallaDb(x, "…")` / `fallaBase(x, "…")`. */
const CONTEXTO_REGISTRO = /\bfalla(?:Db|Base)\(\s*[^,()]+,\s*(["'`])(?:(?!\1)[^\\]|\\.)*\1/g;

function jergaEn(rel: string): string[] {
  const limpio = sinComentarios(leer(rel)).replace(CONTEXTO_REGISTRO, "falla(x, «registro»").replace(TRAZO_SVG, '""');
  return limpio
    .split("\n")
    .map((l, i) => [l, i + 1] as const)
    .filter(([l]) => JERGA.test(l))
    .map(([l, n]) => `${rel}:${n}: ${l.trim().slice(0, 140)}`);
}

describe("R14 · sin jerga en lo visible (UX 10, M9)", () => {
  it("el quitado de comentarios conserva los textos y quita los comentarios", () => {
    expect(sinComentarios('const a = "M7"; // M8\n/* Claudio */ <p>{/* Luis */}Hola</p>')).toContain('"M7"');
    expect(sinComentarios('const a = "M7"; // M8\n/* Claudio */ <p>{/* Luis */}Hola</p>')).not.toMatch(/M8|Claudio|Luis/);
    expect(sinComentarios('const u = "https://x.test/a"; <a href="https://x.test">https://x.test</a>')).toContain("https://x.test/a");
    expect(sinComentarios("const t = `a ${b} // no es comentario`;")).toContain("// no es comentario");
  });

  it("la búsqueda detecta un texto con jerga y respeta la lista blanca (sin esto, la prueba de abajo no probaría nada)", () => {
    const prueba = (s: string) => JERGA.test(sinComentarios(s).replace(CONTEXTO_REGISTRO, "falla(x, «registro»").replace(TRAZO_SVG, '""'));
    expect(prueba('<p>Ir a Faltantes (M3)</p>')).toBe(true);
    expect(prueba('const t = "Recalcular Claudio";')).toBe(true);
    expect(prueba("const t = `Plan de Luis`;")).toBe(true);
    expect(prueba('title="lo escribió Javier"')).toBe(true);
    expect(prueba('return fallaDb(e, "mesa: leer el plan de Luis");')).toBe(false);
    expect(prueba('return fallaBase(e, "leer el plan de Luis");')).toBe(false);
    expect(prueba('compras: ["M6 7h12a1 1 0 0 1 1 1l-1 12", "M8 7V6a4 4 0 0 1 8 0v1"],')).toBe(false);
    expect(prueba("const textoClaudioHoy = conClaudio(x); const r = { con_luis: 1, claudio_siguiente: 2 };")).toBe(false);
  });

  it("ningún fuente de src/ (fuera de la lista blanca) muestra M3–M8, «Claudio», «Luis» o «Javier»", () => {
    const revisados = archivos("src").filter((f) => !LISTA_BLANCA.some((r) => r.test(f.split(path.sep).join("/"))));
    expect(revisados.length).toBeGreaterThan(300);
    expect(revisados.flatMap(jergaEn)).toEqual([]);
  });

  it("/acerca conserva los códigos de módulo (decisión 299) y dice «Carga de venta y stock»", () => {
    const s = leer("src/app/(app)/acerca/page.tsx");
    expect(s).toMatch(/id: "M6"/);
    expect(s).toContain('nombre: "Carga de venta y stock"');
    expect(s).not.toContain("Carga de venta, costo y stock");
  });
});

describe("M9 · nombres nuevos clave (§4.13)", () => {
  it("«Recalcular el motor» en la Mesa (barra, estado vacío, lámina y Corridas) y ya no «Recalcular Claudio»", () => {
    const mesa = "src/app/(app)/planificacion/mesa";
    expect(leer(`${mesa}/mesa-panel.tsx`).split("Recalcular el motor").length - 1).toBe(3);
    expect(leer(`${mesa}/lamina.tsx`)).toContain("Recalcular el motor");
    expect(leer(`${mesa}/pestana-corridas.tsx`)).toContain('"Recalcular el motor"');
    expect(TEXTO_RECALCULA_PRIMERO).toBe("Recalcula el motor primero");
  });

  it("«Motor vigente» en la tabla por tienda; «Motor» y «Plan comercial» como fuentes; «Motor con venta hasta…»", () => {
    expect(leer("src/app/(app)/planificacion/mesa/tabla-tiendas.tsx")).toContain('titulo: "Motor vigente"');
    expect(ETIQUETA_FUENTE).toMatchObject({ claudio: "Motor", luis: "Plan comercial" });
    expect(ROTULOS_FUENTE).toMatchObject({ claudio: "Motor con ajustes", luis: "Plan comercial" });
    expect(textoCorridaTabla(null)).toBe("Sin corrida del motor");
  });

  it("«Con plan comercial» en el filtro de estado; la clave `con_luis` no cambia (no se rompen enlaces guardados)", () => {
    expect(ETIQUETA_ESTADO_FILTRO.con_luis).toBe("Con plan comercial");
  });

  it("«Carga de venta y stock» en el <h1> de Venta y stock", () => {
    expect(leer("src/app/(app)/planificacion/venta-stock/venta-stock-panel.tsx")).toMatch(/<h1[^>]*>Carga de venta y stock<\/h1>/);
  });

  it("«escrito a mano» / «confirmado a mano» en Curvas, en lugar de «escrito por Javier»", () => {
    const s = leer("src/app/(app)/planificacion/curvas-estacionalidad/genero-mundo/vista.ts");
    expect(s).toContain('"escrito a mano"');
    expect(s).toContain('"factor parcial · confirmado a mano"');
    expect(s).not.toMatch(/(escrito|confirmado) por Javier/);
  });

  it("los Excel de la Mesa y de Cobertura dicen «Corrida del motor» y «Plan comercial»", () => {
    const x = leer("src/lib/mesa/excel.ts");
    expect(x).toContain("`Cierre ${Y} motor con ajustes`");
    expect(x).toContain("`${Y + 1} tiendas plan comercial`");
    expect(x).toContain('"Corrida del motor"');
    expect(leer("src/lib/cobertura/excel.ts")).toContain('"Corrida del motor"');
  });
});

describe("M9 · «agrupador» (§4.13.4)", () => {
  it("la intro de Viajes y embarques explica la palabra y nombra «Sin agrupador»", () => {
    expect(leer("src/app/(app)/compras/agrupadores/agrupadores-panel.tsx")).toContain(
      "Las compras se agrupan en viajes, embarques y paquetes: el viaje (dónde y cuándo se compró), el embarque (qué llega junto y cuándo) y el paquete (una parte del embarque), cada uno con su comprador responsable. Las compras que no están en ninguno salen en «Sin agrupador»."
    );
  });

  it("la pestaña sigue diciendo «Sin agrupador», y la tarjeta que la nombra también", () => {
    expect(ETIQUETA_PESTANA["sin-agrupador"]).toBe("Sin agrupador");
    expect(leer("src/components/compras/agrupadores/tarjeta-embarque.tsx")).toContain("Asignar en «Sin agrupador» →");
  });

  it("las cuatro frases reemplazadas ya no están y las nuevas sí", () => {
    const casos: [string, string, string][] = [
      ["src/app/(app)/compras/agrupadores/agrupadores-panel.tsx", "Los agrupadores de las compras", "Las compras se agrupan en viajes, embarques y paquetes"],
      ["src/components/compras/reporte-agrupadores-compras.tsx", "Omitidas por su agrupador", "Omitidas por su viaje o embarque"],
      ["src/components/compras/importar-compras.tsx", "la compra queda sin ese agrupador", "la compra queda sin ese viaje o embarque"],
      ["src/components/compras/agrupadores/pestana-importar.tsx", "contiene los agrupadores (la hoja", "contiene los viajes y embarques (la hoja"],
    ];
    for (const [f, antes, despues] of casos) {
      const s = sinComentarios(leer(f));
      expect(s, f).not.toContain(antes);
      expect(s, f).toContain(despues);
    }
  });
});
