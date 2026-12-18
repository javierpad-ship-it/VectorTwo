import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_MARCAS_PARECIDAS, UMBRAL_MARCA_PARECIDA, buscarMarcasParecidas, mismoNombreDeMarca, nombreSinSignos, type MarcaParaParecidas } from "@/lib/marcas/parecidas";
import { MARCA_M8 } from "./compras.fixture";
import { AGR_08N, MARCA_08N, estado08n } from "./fixtures/compras-08n";

/**
 * 08n · R12: marcas parecidas (`buscarMarcasParecidas`, puro). Para «BRISA»: BRISSA (similar), BRISA KIDS (contiene) y BRISOL desactivada;
 * nunca más de 5; activas primero, después por similitud y por nombre; «ALFA» no trae a BRISSA; el mismo código con otro nombre va primero
 * (`mismo_codigo`, I6). Sintético: §5.0.
 */

const estado = estado08n();
const marcas: MarcaParaParecidas[] = estado.marcas;
const agrupaciones = estado.agrupaciones;

describe("R12 · buscarMarcasParecidas", () => {
  it("para «BRISA»: BRISSA (similar, ≥ 0,75), BRISA KIDS (contiene) y BRISOL desactivada, en ese orden", () => {
    const p = buscarMarcasParecidas("BRISA", marcas, agrupaciones);
    expect(p.map((x) => [x.nombre, x.motivo, x.activo])).toEqual([
      ["BRISSA", "similar", true],
      ["BRISA KIDS", "contiene", true],
      ["BRISOL", "similar", false],
    ]);
    expect(p[0].similitud).toBeGreaterThanOrEqual(UMBRAL_MARCA_PARECIDA);
    expect(p[0]).toMatchObject({ id: MARCA_08N.brissa, codigo: "BRISSA", agrupacion: { id: AGR_08N.valor, nombre: "VALOR" }, cuenta_como: null, admite_lote: false });
  });

  it("«ALFA» no trae a BRISSA; la comparación es sin tildes ni signos y la misma marca no es parecida", () => {
    expect(buscarMarcasParecidas("ALFA", marcas, agrupaciones).map((x) => x.nombre)).not.toContain("BRISSA");
    expect(buscarMarcasParecidas("Brísa", marcas, agrupaciones).map((x) => x.nombre)).toEqual(["BRISSA", "BRISA KIDS", "BRISOL"]);
    expect(buscarMarcasParecidas("BRISSA.", marcas, agrupaciones).map((x) => x.nombre)).not.toContain("BRISSA");
    expect(mismoNombreDeMarca("BRÍSSA", "brissa.")).toBe(true);
    expect(nombreSinSignos("  Brissa. ")).toBe("BRISSA");
    expect(buscarMarcasParecidas("--", marcas, agrupaciones)).toEqual([]);
  });

  it("el mismo código con otro nombre va primero, con `mismo_codigo` (I6)", () => {
    const p = buscarMarcasParecidas("CORAL", marcas, agrupaciones);
    expect(p[0]).toMatchObject({ id: MARCA_08N.coralModa, nombre: "CORAL MODA", motivo: "mismo_codigo" });
  });

  it("nunca más de 5; activas primero, después por similitud y por nombre", () => {
    const muchas: MarcaParaParecidas[] = ["BRISA UNO", "BRISA DOS", "BRISA TRES", "BRISA CUATRO", "BRISA CINCO", "BRISA SEIS"].map((nombre, i) => ({
      id: `m${i}`,
      nombre,
      codigo: nombre.replace(/ /g, "_"),
      activo: i !== 0,
      agrupacion_marca_id: AGR_08N.valor,
      conjunto_marca_id: null,
      modalidad_efectiva: null,
    }));
    const p = buscarMarcasParecidas("BRISA", muchas, agrupaciones);
    expect(p).toHaveLength(MAX_MARCAS_PARECIDAS);
    expect(p.every((x) => x.activo)).toBe(true);
    const claves = p.map((x) => [-x.similitud, x.nombre] as const);
    expect([...claves].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))).toEqual(claves);
  });

  it("«cuenta como» la cabeza de un conjunto y `admite_lote` por la modalidad de la unidad", () => {
    const p = buscarMarcasParecidas("JOHNN", marcas, agrupaciones);
    const john = p.find((x) => x.id === MARCA_M8.john);
    expect(john).toMatchObject({ cuenta_como: "JOHN HOLDEN", admite_lote: false });
    const beta = buscarMarcasParecidas("BETAS", marcas, agrupaciones).find((x) => x.id === MARCA_M8.beta);
    expect(beta).toMatchObject({ cuenta_como: null, admite_lote: true });
  });
});

describe("R24 · parecidas.ts es puro", () => {
  const src = readFileSync(path.join(__dirname, "../src/lib/marcas/parecidas.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  it("no importa Supabase, next ni react; no escribe; sin reloj ni azar; `similitud` se importa de M5", () => {
    for (const m of src.matchAll(/(?:from|import)\s+["']([^"']+)["']/g)) expect(m[1]).not.toMatch(/supabase|^next(\/|$)|^react|flujo/);
    expect(src).not.toMatch(/\.from\(|\.rpc\(|supabaseAdmin|new Date\(\)|Date\.now\(|Math\.random\(/);
    expect(src).toMatch(/import \{ similitud \} from "@\/lib\/ventas\/sugerir-mapeo"/);
    expect(src).not.toMatch(/function similitud|const similitud/);
  });
});
