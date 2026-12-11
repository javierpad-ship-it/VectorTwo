import { describe, expect, it } from "vitest";
import { BANDAS_IMI, calcularLinea, indicador, indicadorPorComprador, SIN_RESPONSABLE } from "@/lib/cobertura/calculo";
import { hojaIndicador } from "@/lib/cobertura/excel";
import { aplicarResponsables, nombrePerfil, responsablesDeLinea, type AsignacionCobertura } from "@/lib/cobertura/responsables";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { aplicarUsuario, recortarParaRol } from "@/lib/cobertura/servicio";
import { apiPantalla, linea } from "./cobertura.pantalla.fixture";

/**
 * Indicador «Por comprador» (pedido de Javier, 2026-12-11): a quién se asigna cada línea (la regla de `mia`: responsable de una combinación
 * género × mundo activa con alguno de sus GML), las filas por comprador con «Sin responsable», el Total sin doble conteo y la hoja del Excel.
 * Láminas de `cobertura.pantalla.fixture.ts`: a, d, b (Hombre · URBANO); e, c (Mujer · FEMENINO); f (Infantil · NIÑAS · URBANO).
 */

const ANA = "a0000000-0000-4000-8000-0000000000a1";
const BETO = "a0000000-0000-4000-8000-0000000000b2";
const PERFILES = [
  { id: ANA, nombre: "Ana" },
  { id: BETO, nombre: "Beto" },
];

const base = apiPantalla();
const combinacion = (id: string, i = 0) => ({ genero_id: linea(base, id).gml[i].genero_id, mundo_id: linea(base, id).gml[i].mundo_id });
const asignar = (perfil: string, id: string, activo = true): AsignacionCobertura => ({ ...combinacion(id), perfil_id: perfil, activo });

/** Beto es responsable de Hombre · URBANO; Ana, de Mujer · FEMENINO; nadie de Infantil. */
const conResponsables = (extra: AsignacionCobertura[] = []): CoberturaApi => aplicarResponsables(base, [asignar(BETO, "a"), asignar(ANA, "e"), ...extra], PERFILES);

describe("asignación de líneas a compradores", () => {
  it("una: cada línea es del responsable de la combinación de sus GML; ninguna: lista vacía", () => {
    const api = conResponsables();
    const r = Object.fromEntries(api.lineas.map((l) => [l.lamina_id, l.responsables]));
    expect(r).toEqual({ a: [BETO], d: [BETO], b: [BETO], e: [ANA], c: [ANA], f: [] });
    // Por nombre, solo los que tienen alguna línea.
    expect(api.responsables).toEqual([
      { id: ANA, nombre: "Ana" },
      { id: BETO, nombre: "Beto" },
    ]);
  });

  it("dos: una línea cuyos GML caen en combinaciones de dos responsables es de los dos (sin repetir)", () => {
    const l = { gml: [combinacion("a"), combinacion("e"), combinacion("a")] };
    const porCombinacion = new Map([
      [`${combinacion("a").genero_id}|${combinacion("a").mundo_id}`, BETO],
      [`${combinacion("e").genero_id}|${combinacion("e").mundo_id}`, ANA],
    ]);
    expect(responsablesDeLinea(l, porCombinacion)).toEqual([ANA, BETO].sort());
  });

  it("una asignación inactiva no cuenta; un responsable sin líneas no sale en la lista", () => {
    const api = aplicarResponsables(base, [asignar(BETO, "a", false), asignar(ANA, "e")], [...PERFILES, { id: "x", nombre: "Sin líneas" }]);
    expect(linea(api, "a").responsables).toEqual([]);
    expect(api.responsables.map((r) => r.nombre)).toEqual(["Ana"]);
  });

  it("nombre: el del perfil; sin nombre, «Sin nombre»; nunca el correo", () => {
    expect(nombrePerfil({ id: "1", nombre: " Ana " })).toBe("Ana");
    const conCorreo = { id: "1", nombre: null, email: "ana@example.com" };
    expect(nombrePerfil(conCorreo)).toBe("Sin nombre");
    const api = aplicarResponsables(base, [asignar(ANA, "a")], [{ ...conCorreo, id: ANA }]);
    expect(JSON.stringify(api)).not.toContain("@example.com");
    expect(nombrePerfil(undefined)).toBe("Sin nombre");
  });

  it("no muta lo cacheado; «mía» y el recorte por rol conservan los responsables", () => {
    const api = conResponsables();
    expect(base.lineas.every((l) => l.responsables.length === 0)).toBe(true);
    expect(base.responsables).toEqual([]);
    const usuario = aplicarUsuario(api, [combinacion("a")]);
    expect(linea(usuario, "a")).toMatchObject({ mia: true, responsables: [BETO] });
    const recortada = recortarParaRol(usuario, "comprador", false);
    expect(recortada.responsables).toEqual(api.responsables);
    expect(recortada.lineas.find((l) => l.lamina_id === "e")?.responsables).toEqual([ANA]);
  });
});

describe("indicador por comprador", () => {
  const calcular = (api: CoberturaApi) => api.lineas.map((l) => calcularLinea(l, api.meses, api.anio, api.parametros, true));
  const responsablesDe = (api: CoberturaApi) => {
    const m = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables]));
    return (id: string) => m.get(id) ?? [];
  };

  it("una fila por comprador (por nombre) y «Sin responsable» al final; cada una con la misma aritmética que el Total", () => {
    const api = conResponsables();
    const calc = calcular(api);
    const filas = indicadorPorComprador(calc, responsablesDe(api), api.responsables, 0, api.parametros);
    expect(filas.map((f) => [f.id, f.nombre])).toEqual([
      [ANA, "Ana"],
      [BETO, "Beto"],
      [null, SIN_RESPONSABLE],
    ]);
    const ind = indicador(calc, 0, api.parametros);
    // Ana = Mujer, Beto = Hombre, Sin responsable = Infantil (líneas, sin IMI, % y venta).
    expect(filas[0].f).toEqual(ind.mujer);
    expect(filas[1].f).toEqual(ind.hombre);
    expect(filas[2].f).toEqual(ind.infantil);
    for (const f of filas) {
      if (f.f.lineas === 0) continue;
      expect(BANDAS_IMI.reduce((t, b) => t + (f.f.pct[b] ?? 0), 0)).toBeCloseTo(100, 9);
    }
  });

  it("sin líneas sin responsable, no hay fila «Sin responsable»", () => {
    const api = conResponsables([asignar(ANA, "f")]);
    const filas = indicadorPorComprador(calcular(api), responsablesDe(api), api.responsables, 0, api.parametros);
    expect(filas.map((f) => f.nombre)).toEqual(["Ana", "Beto"]);
  });

  it("sin ningún comprador (nadie tiene combinaciones), no hay bloque: sería una copia del Total; tampoco en el Excel", () => {
    const api = aplicarResponsables(base, [], PERFILES);
    expect(indicadorPorComprador(calcular(api), responsablesDe(api), api.responsables, 0, api.parametros)).toEqual([]);
    expect(hojaIndicador(api, { incluirPosibles: true }).map((f) => f[1])).toEqual(["Grupo", "Total", "Hombre", "Mujer", "Infantil"]);
  });

  it("totales sin doble conteo: una línea de dos compradores cuenta en las dos filas, pero una sola vez en el Total", () => {
    const api = conResponsables();
    // «a» (Hombre) también cae en la combinación de Ana: se le agrega un GML de Mujer · FEMENINO.
    const doble = aplicarResponsables(
      { ...api, lineas: api.lineas.map((l) => (l.lamina_id === "a" ? { ...l, gml: [...l.gml, linea(api, "e").gml[0]] } : l)) },
      [asignar(BETO, "a"), asignar(ANA, "e")],
      PERFILES
    );
    expect(linea(doble, "a").responsables).toEqual([ANA, BETO].sort());
    const calc = calcular(doble);
    const filas = indicadorPorComprador(calc, responsablesDe(doble), doble.responsables, 0, doble.parametros);
    const total = indicador(calc, 0, doble.parametros).total;
    const lineasDe = (n: string) => filas.find((f) => f.nombre === n)!.f;
    expect(lineasDe("Ana").lineas + lineasDe("Ana").sin_imi).toBe(3); // e, c y a
    expect(lineasDe("Beto").lineas + lineasDe("Beto").sin_imi).toBe(3); // a, d y b
    const suma = filas.reduce((t, f) => t + f.f.lineas + f.f.sin_imi, 0);
    expect(total.lineas + total.sin_imi).toBe(6);
    expect(suma).toBe(7); // «a» dos veces en las filas, una en el Total
  });

  it("respeta el alcance: con solo las líneas de Beto («Mis GM»), solo sale Beto", () => {
    const api = conResponsables();
    const deBeto = calcular(api).filter((l) => ["a", "d", "b"].includes(l.lamina_id));
    const filas = indicadorPorComprador(deBeto, responsablesDe(api), api.responsables, 0, api.parametros);
    expect(filas.map((f) => f.nombre)).toEqual(["Beto"]);
  });

  it("Excel: la hoja `indicador` trae las filas por comprador entre Total y los géneros", () => {
    const h = hojaIndicador(conResponsables(), { incluirPosibles: true });
    expect(h.map((f) => f[1])).toEqual(["Grupo", "Total", "Comprador · Ana", "Comprador · Beto", "Comprador · Sin responsable", "Hombre", "Mujer", "Infantil"]);
    expect(h[3].slice(2)).toEqual(h[5].slice(2)); // Beto = Hombre
    expect(h.every((f) => f.length === 13)).toBe(true);
  });
});
