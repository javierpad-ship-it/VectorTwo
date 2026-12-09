import { describe, expect, it } from "vitest";
import { NAV_SECTIONS, puedeVerRuta, seccionesVisibles } from "@/lib/nav";

describe("puedeVerRuta", () => {
  it("el comprador ve el árbol de producto (solo lectura)", () => {
    expect(puedeVerRuta("comprador", "/maestros/arbol")).toBe(true);
  });
  it("el comprador ve la matriz de responsables género-mundo (M1b): puede ver todo, es un filtro", () => {
    expect(puedeVerRuta("comprador", "/maestros/responsables")).toBe(true);
    expect(puedeVerRuta("planner", "/maestros/responsables")).toBe(true);
    expect(puedeVerRuta("admin", "/maestros/responsables")).toBe(true);
  });
  it("el comprador no entra a los otros maestros", () => {
    expect(puedeVerRuta("comprador", "/maestros/marcas")).toBe(false);
    expect(puedeVerRuta("comprador", "/maestros/estacionalidad")).toBe(false);
    expect(puedeVerRuta("comprador", "/maestros/tiendas")).toBe(false);
    expect(puedeVerRuta("comprador", "/maestros/agrupacion-gmle")).toBe(false);
  });
  it("admin y planner entran al reporte de agrupación GMLE (M11); el comprador no, ni por URL", () => {
    expect(puedeVerRuta("admin", "/maestros/agrupacion-gmle")).toBe(true);
    expect(puedeVerRuta("planner", "/maestros/agrupacion-gmle")).toBe(true);
    expect(puedeVerRuta("comprador", "/maestros/agrupacion-gmle")).toBe(false);
  });
  it("las subrutas heredan el permiso del padre", () => {
    expect(puedeVerRuta("comprador", "/maestros/arbol/catalogos")).toBe(true);
    expect(puedeVerRuta("planner", "/maestros/arbol/catalogos")).toBe(true);
  });
  it("admin y planner entran a agrupaciones y marcas (M2); el comprador no", () => {
    expect(puedeVerRuta("admin", "/maestros/marcas")).toBe(true);
    expect(puedeVerRuta("planner", "/maestros/marcas")).toBe(true);
    expect(puedeVerRuta("comprador", "/maestros/marcas")).toBe(false);
  });
  it("admin y planner entran a agrupaciones de estacionalidad (M3); el comprador no, ni por URL", () => {
    expect(puedeVerRuta("admin", "/maestros/estacionalidad")).toBe(true);
    expect(puedeVerRuta("planner", "/maestros/estacionalidad")).toBe(true);
    expect(puedeVerRuta("comprador", "/maestros/estacionalidad")).toBe(false);
  });
  it("admin y planner entran a tiendas y aperturas (M4); el comprador no, ni por URL", () => {
    expect(puedeVerRuta("admin", "/maestros/tiendas")).toBe(true);
    expect(puedeVerRuta("planner", "/maestros/tiendas")).toBe(true);
    expect(puedeVerRuta("comprador", "/maestros/tiendas")).toBe(false);
  });
  it("admin y planner entran a Planificación (carga de venta, curvas de estacionalidad y proyección de unidades); el comprador no, ni por URL", () => {
    for (const ruta of ["/planificacion/venta-stock", "/planificacion/curvas-estacionalidad", "/planificacion/proyeccion"]) {
      expect(puedeVerRuta("admin", ruta)).toBe(true);
      expect(puedeVerRuta("planner", ruta)).toBe(true);
      expect(puedeVerRuta("comprador", ruta)).toBe(false);
    }
  });
  it("la proyección de unidades (M7) está en el menú de Planificación, sin pendiente, para admin, planner y gerente de compras", () => {
    const l = NAV_SECTIONS.flatMap((s) => s.links).find((x) => x.href === "/planificacion/proyeccion");
    expect(l?.label).toBe("Proyección de unidades");
    expect(l?.pendiente).toBeUndefined();
    const planificacion = NAV_SECTIONS.filter((s) => s.title.startsWith("Planificación"));
    expect(planificacion).toHaveLength(3);
    for (const s of planificacion) expect(s.roles).toEqual(["admin", "planner", "gerente_compras"]);
    expect(puedeVerRuta("comprador", "/planificacion/proyeccion/")).toBe(false);
    expect(seccionesVisibles("comprador").flatMap((s) => s.links).some((x) => x.href === "/planificacion/proyeccion")).toBe(false);
  });
  it("el menú del comprador no muestra la sección Planificación; admin y planner sí", () => {
    expect(seccionesVisibles("comprador").some((s) => s.title.startsWith("Planificación"))).toBe(false);
    expect(seccionesVisibles("planner").filter((s) => s.title.startsWith("Planificación"))).toHaveLength(3);
    expect(seccionesVisibles("admin").filter((s) => s.title.startsWith("Planificación"))).toHaveLength(3);
  });
  it("un item marcado pendiente no se puede abrir aunque el rol lo vea en el menú (ya no queda ninguno en la Fase 1)", () => {
    const pendientes = NAV_SECTIONS.flatMap((s) => s.links).filter((l) => l.pendiente);
    expect(pendientes).toHaveLength(0);
    for (const l of pendientes) expect(puedeVerRuta("admin", l.href)).toBe(false);
  });
  it("solo el admin entra a usuarios", () => {
    expect(puedeVerRuta("admin", "/usuarios")).toBe(true);
    expect(puedeVerRuta("planner", "/usuarios")).toBe(false);
    expect(puedeVerRuta("comprador", "/usuarios")).toBe(false);
  });
  it("el inicio es de todos", () => {
    expect(puedeVerRuta("comprador", "/")).toBe(true);
  });
});

describe("seccionesVisibles", () => {
  it("al comprador la sección Maestros solo le muestra el árbol, los responsables y los precios objetivo (M15, solo lectura)", () => {
    const maestros = seccionesVisibles("comprador").find((s) => s.title === "Maestros");
    expect(maestros?.links.map((l) => l.href)).toEqual(["/maestros/arbol", "/maestros/responsables", "/maestros/precios-objetivo"]);
  });
  it("el planner y el admin ven los ocho maestros, desde UX 3 en dos secciones: «Consulta» (árbol, responsables y precios objetivo) y «Configuración» (las cinco de planificación, con el reporte GMLE tras la estacionalidad e Intercompany al final)", () => {
    for (const rol of ["planner", "admin"] as const) {
      const maestros = seccionesVisibles(rol).filter((s) => s.bloque === "maestros");
      expect(maestros.map((s) => s.title)).toEqual(["Maestros", "Maestros · Configuración"]);
      const hrefs = maestros.flatMap((s) => s.links.map((l) => l.href));
      expect(hrefs).toHaveLength(8);
      expect(maestros[0].links.map((l) => l.href)).toEqual(["/maestros/arbol", "/maestros/responsables", "/maestros/precios-objetivo"]);
      expect(maestros[1].links.map((l) => l.href)).toEqual(["/maestros/marcas", "/maestros/estacionalidad", "/maestros/agrupacion-gmle", "/maestros/tiendas", "/maestros/intercompany"]);
      expect(hrefs.indexOf("/maestros/agrupacion-gmle")).toBe(hrefs.indexOf("/maestros/estacionalidad") + 1);
      expect(maestros[0].links.slice(0, 2).map((l) => l.label)).toEqual(["Árbol de producto", "Responsables género-mundo"]);
    }
  });
  it("la entrada de responsables no tiene restricción de rol ni está pendiente", () => {
    const l = NAV_SECTIONS.flatMap((s) => s.links).find((x) => x.href === "/maestros/responsables");
    expect(l).toBeDefined();
    expect(l?.roles).toBeUndefined();
    expect(l?.pendiente).toBeUndefined();
  });
});
