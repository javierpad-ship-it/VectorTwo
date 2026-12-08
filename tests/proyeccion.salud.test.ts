import { describe, expect, it } from "vitest";
import { armarSalud, grupoDeCausa, type CausaSalud, type ExtrasSalud } from "@/lib/proyeccion/salud";
import { destinoChipSalud, enlaceDeDestino } from "@/lib/proyeccion/salud-destino";

/** 07k §3.2 (decisión 338): las causas del cierre agrupadas en cinco chips que no bloquean nada. */

const sinExtras: ExtrasSalud = { calculoIncompleto: false, filasBajoVendido: 0, laminasSinEscribir: 0, kPrima: "2026-09", hastaPeriodo: "2026-09-01" };

describe("grupoDeCausa", () => {
  it("cada código de M7 a su chip; método viejo y Niño con su código de salud; el resto, fuera", () => {
    expect(grupoDeCausa("filas_sin_decidir")).toEqual({ grupo: "sin_decidir", codigo: "filas_sin_decidir" });
    expect(grupoDeCausa("tiendas_sin_decidir")?.grupo).toBe("sin_decidir");
    expect(grupoDeCausa("meses_descuadrados")?.grupo).toBe("meses");
    expect(grupoDeCausa("crecimientos_sin_aprobar")?.grupo).toBe("aprobaciones");
    expect(grupoDeCausa("crecimientos_cambiados")?.grupo).toBe("aprobaciones");
    expect(grupoDeCausa("version_metodo")).toEqual({ grupo: "aprobaciones", codigo: "metodo_viejo" });
    expect(grupoDeCausa("factor_faltante")).toEqual({ grupo: "aprobaciones", codigo: "bloqueos_nino" });
    expect(grupoDeCausa("anio_siguiente_atipico")).toEqual({ grupo: "aprobaciones", codigo: "bloqueos_nino" });
    expect(grupoDeCausa("desactualizada")?.grupo).toBe("al_dia");
    expect(grupoDeCausa("calculo_en_curso")).toBeNull();
    expect(grupoDeCausa("ya_cerrada")).toBeNull();
  });
});

describe("armarSalud", () => {
  it("sin causas ni extras: ningún chip", () => {
    expect(armarSalud([], sinExtras)).toEqual([]);
  });

  it("orden fijo (lo crítico primero), conteos y enlaces", () => {
    const salud = armarSalud(
      [
        { codigo: "filas_sin_decidir", mensaje: "", detalle: { total_filas_sin_decidir: 3, total_filas_para_revision: 2 } },
        { codigo: "tiendas_sin_decidir", mensaje: "", detalle: { tiendas_sin_decidir: [{}, {}] } },
        { codigo: "meses_descuadrados", mensaje: "", detalle: { meses_descuadrados: [{ anio: 2026, filas: 4 }, { anio: 2027, filas: 1 }] } },
        { codigo: "version_metodo", mensaje: "" },
        { codigo: "factor_faltante", mensaje: "" },
        { codigo: "desactualizada", mensaje: "" },
      ],
      { calculoIncompleto: true, filasBajoVendido: 6, laminasSinEscribir: 2, kPrima: "2026-11", hastaPeriodo: "2026-09-01" }
    );
    expect(salud.map((s) => s.grupo)).toEqual(["meses", "aprobaciones", "sin_decidir", "mesa", "al_dia"]);
    const de = Object.fromEntries(salud.map((s) => [s.grupo, s]));
    expect(de.meses).toMatchObject({ gravedad: "critico", cuantas: 5, codigos: ["meses_descuadrados", "calculo_incompleto"] });
    expect(de.aprobaciones).toMatchObject({ gravedad: "critico", cuantas: null, codigos: ["metodo_viejo", "bloqueos_nino"] });
    expect(de.sin_decidir).toMatchObject({ gravedad: "aviso", cuantas: 3 + 2 + 2 + 6, codigos: ["filas_sin_decidir", "revision_cola_larga", "tiendas_sin_decidir", "filas_bajo_vendido"] });
    expect(de.mesa).toMatchObject({ cuantas: 2, codigos: ["laminas_sin_escribir"], enlace: "/planificacion/mesa" });
    expect(de.al_dia).toMatchObject({ codigos: ["desactualizada", "corte_atrasado"] });
    expect(salud.every((s) => s.enlace !== null)).toBe(true);
    // Los destinos reales (pestañas y acciones que existen), no `pestana=por-linea&solo=…`.
    expect(de.meses.enlace).toBe("/planificacion/proyeccion"); // con el cálculo incompleto, recalcular (la cabecera ofrece «Recalcular»)
    expect(de.aprobaciones.enlace).toBe("/planificacion/proyeccion?pestana=factores");
    expect(de.sin_decidir.enlace).toBe("/planificacion/proyeccion?pestana=aprobacion");
    expect(de.al_dia.enlace).toBe("/planificacion/proyeccion?accion=avanzar_corte");
  });

  it("el enlace de cada chip sale de la misma regla que usa la pantalla (salud-destino.ts): una sola verdad", () => {
    const casos: [CausaSalud[], Partial<ExtrasSalud>, string, string][] = [
      [[{ codigo: "filas_sin_decidir", mensaje: "", detalle: { total_filas_sin_decidir: 1 } }], {}, "sin_decidir", "/planificacion/proyeccion?pestana=aprobacion"],
      [[{ codigo: "meses_descuadrados", mensaje: "", detalle: { meses_descuadrados: [{ anio: 2026, filas: 1 }] } }], {}, "meses", "/planificacion/proyeccion?pestana=mensual"],
      [[{ codigo: "crecimientos_sin_aprobar", mensaje: "" }], {}, "aprobaciones", "/planificacion/proyeccion?pestana=crecimientos"],
      [[{ codigo: "version_metodo", mensaje: "" }], {}, "aprobaciones", "/planificacion/proyeccion"],
      [[], { laminasSinEscribir: 3 }, "mesa", "/planificacion/mesa"],
      [[{ codigo: "desactualizada", mensaje: "" }], {}, "al_dia", "/planificacion/proyeccion"],
    ];
    for (const [causas, extras, grupo, enlace] of casos) {
      const [chip] = armarSalud(causas, { ...sinExtras, ...extras });
      expect(chip.grupo).toBe(grupo);
      expect(chip.enlace, grupo).toBe(enlace);
      expect(chip.enlace).toBe(enlaceDeDestino(destinoChipSalud(chip)));
    }
    const todo = JSON.stringify(armarSalud([{ codigo: "filas_sin_decidir", mensaje: "", detalle: { total_filas_sin_decidir: 1 } }], sinExtras));
    expect(todo).not.toMatch(/por-linea|solo=/);
  });

  it("sin enlaces para quien no puede verlos", () => {
    const salud = armarSalud([{ codigo: "filas_sin_decidir", mensaje: "", detalle: { total_filas_sin_decidir: 1 } }], sinExtras, false);
    expect(salud).toHaveLength(1);
    expect(salud[0].enlace).toBeNull();
  });

  it("corte atrasado solo si k' pasa el corte; láminas sin leer (null) no dan chip", () => {
    expect(armarSalud([], { ...sinExtras, kPrima: "2026-10" }).map((s) => s.codigos)).toEqual([["corte_atrasado"]]);
    expect(armarSalud([], { ...sinExtras, kPrima: null })).toEqual([]);
    expect(armarSalud([], { ...sinExtras, laminasSinEscribir: null })).toEqual([]);
  });

  it("las causas que no son de salud (cálculo en curso, ya cerrada) no aparecen", () => {
    expect(armarSalud([{ codigo: "calculo_en_curso", mensaje: "" }, { codigo: "ya_cerrada", mensaje: "" }], sinExtras)).toEqual([]);
  });
});
