import { describe, expect, it } from "vitest";
import { esActivo, NAV_SECTIONS, puedeVerRuta, SECCION_DATOS, SECCION_DECIDIR, SECCION_PROYECCION, seccionesVisibles } from "@/lib/nav";

/**
 * Ficha 07j E2 §4.8 [D1]: menú de la opción B. Planificación se parte en tres grupos con el mismo rol, sin quitar ni renombrar rutas, y
 * `puedeVerRuta` autoriza exactamente lo mismo que con la sección única.
 */
const RUTAS_PLANIFICACION = [
  "/planificacion/mesa",
  "/planificacion/seguimiento",
  "/planificacion/aprobacion-direccion",
  "/planificacion/proyeccion",
  "/planificacion/curvas-estacionalidad",
  "/planificacion/marcas-barrer",
  "/planificacion/venta-stock",
];

describe("menú de la opción B (07j §4.8)", () => {
  it("tres grupos en el orden de la ficha, cada uno con sus ítems y sus etiquetas de siempre", () => {
    const grupo = (t: string) => NAV_SECTIONS.find((s) => s.title === t)?.links.map((l) => l.label);
    expect(grupo(SECCION_DECIDIR)).toEqual(["Mesa de decisión anual", "Seguimiento mensual", "Aprobación de dirección"]);
    expect(grupo(SECCION_PROYECCION)).toEqual(["Proyección de unidades", "Crecimiento por género y mundo", "Marcas al barrer por línea"]);
    expect(grupo(SECCION_DATOS)).toEqual(["Carga de venta y stock", "Curvas de estacionalidad"]);
  });

  it("los tres grupos van juntos donde estaba Planificación (entre Compras y Maestros) y son de admin, planner y gerente de compras (00b)", () => {
    const titulos = NAV_SECTIONS.map((s) => s.title);
    const i = titulos.indexOf("Compras");
    expect(titulos.slice(i + 1, i + 4)).toEqual([SECCION_DECIDIR, SECCION_PROYECCION, SECCION_DATOS]);
    expect(titulos[i + 4]).toBe("Maestros");
    for (const t of [SECCION_DECIDIR, SECCION_PROYECCION, SECCION_DATOS]) expect(NAV_SECTIONS.find((s) => s.title === t)?.roles).toEqual(["admin", "planner", "gerente_compras"]);
  });

  it("ninguna ruta se quitó ni cambió: las ocho entradas siguen, sin pendiente, con sus rutas y pestañas", () => {
    const links = NAV_SECTIONS.filter((s) => s.title.startsWith("Planificación")).flatMap((s) => s.links);
    expect(links).toHaveLength(8);
    expect(new Set(links.map((l) => l.href))).toEqual(new Set(RUTAS_PLANIFICACION));
    expect(links.every((l) => !l.pendiente)).toBe(true);
    expect(links.find((l) => l.label === "Crecimiento por género y mundo")?.pestana).toBe("genero-mundo");
    expect(links.find((l) => l.label === "Curvas de estacionalidad")?.sinPestanas).toEqual(["genero-mundo"]);
  });

  it("puedeVerRuta autoriza lo mismo: admin y planner entran a todas (y sus subrutas); el comprador a ninguna", () => {
    for (const ruta of RUTAS_PLANIFICACION) {
      for (const rol of ["admin", "planner"] as const) {
        expect(puedeVerRuta(rol, ruta)).toBe(true);
        expect(puedeVerRuta(rol, `${ruta}/algo`)).toBe(true);
      }
      expect(puedeVerRuta("comprador", ruta)).toBe(false);
    }
    expect(seccionesVisibles("comprador").some((s) => s.title.startsWith("Planificación"))).toBe(false);
  });

  it("la página de curvas marca un solo ítem activo según la pestaña, aunque ahora vivan en grupos distintos", () => {
    const links = NAV_SECTIONS.flatMap((s) => s.links);
    const curvas = links.find((l) => l.label === "Curvas de estacionalidad")!;
    const gm = links.find((l) => l.label === "Crecimiento por género y mundo")!;
    expect(esActivo("/planificacion/curvas-estacionalidad", curvas, null)).toBe(true);
    expect(esActivo("/planificacion/curvas-estacionalidad", gm, null)).toBe(false);
    expect(esActivo("/planificacion/curvas-estacionalidad", curvas, "genero-mundo")).toBe(false);
    expect(esActivo("/planificacion/curvas-estacionalidad", gm, "genero-mundo")).toBe(true);
  });
});
