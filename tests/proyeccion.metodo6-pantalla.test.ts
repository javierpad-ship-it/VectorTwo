import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BloqueDecision } from "../src/app/(app)/planificacion/proyeccion/bloque-decision";
import { CabeceraProyeccion } from "../src/app/(app)/planificacion/proyeccion/cabecera-proyeccion";
import { ColaLargaDetalle } from "../src/app/(app)/planificacion/proyeccion/cola-larga";
import { esMetodoCincoAnterior, textoCerradaMetodoAnterior, textoMetodoAnterior } from "../src/app/(app)/planificacion/proyeccion/crecimientos-vista";
import { ListaFactores } from "../src/app/(app)/planificacion/proyeccion/factores-tab";
import { avisoFactorGuardado, avisosFactorCabecera, desvioAplicado, estaLejos, insigniasFactor, textoFactorLejos } from "../src/app/(app)/planificacion/proyeccion/factores-vista";
import { FormularioProyeccion } from "../src/app/(app)/planificacion/proyeccion/formulario-proyeccion";
import {
  ETIQUETA_VEREDICTO,
  PESTANAS,
  PROPUESTA_IA_VISIBLE,
  ROTULO_REFERENCIA_BAJO_MINIMO,
  TEXTO_AVISO,
  disponibilidadMinimaDe,
  estaBajoMinimo,
  leerDisponibilidadMinima,
  pestanaVisibleDe,
  pestanasVisibles,
  resumenColaLarga,
  textoAvisoBajoMinimo,
  textoMotivoDesactualizada,
  textosAvisoColaLarga,
} from "../src/app/(app)/planificacion/proyeccion/vista";
import { DISPONIBILIDAD_MINIMA, VERSION_METODO, type FactorApi } from "../src/lib/proyeccion/tipos-api";
import { colaLarga, factores, fila, proyeccion, respuestaProyeccion } from "./proyeccion.pantalla.fixture";

/** `0.20.0 · M7 i` (ficha 07h §8.1 a, d y e) en pantalla: disponibilidad mínima, aviso y veredicto «bajo el mínimo», textos por versión, factor lejos y la IA oculta. Cifras inventadas. */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");
const noop = () => {};
const sinAsync = async () => true;

const bajo = colaLarga({ veredicto: "bajo_minimo", disponibilidad: 0.18, demanda_corregida: 240.4 });

describe("disponibilidad mínima (parámetro)", () => {
  it("se lee de 0 al umbral; más que el umbral o fuera de 0..1 se rechaza con un motivo claro", () => {
    expect(leerDisponibilidadMinima("0,25", 0.75)).toEqual({ ok: true, valor: 0.25 });
    expect(leerDisponibilidadMinima("0", 0.75)).toEqual({ ok: true, valor: 0 });
    expect(leerDisponibilidadMinima("0.75", 0.75)).toEqual({ ok: true, valor: 0.75 });
    const alto = leerDisponibilidadMinima("0.8", 0.75);
    expect(alto.ok).toBe(false);
    if (!alto.ok) expect(alto.motivo).toBe("La disponibilidad mínima (80.0 %) no puede superar el umbral de disponibilidad (75.0 %): baja la mínima o sube el umbral.");
    expect(leerDisponibilidadMinima("", 0.75).ok).toBe(false);
    expect(leerDisponibilidadMinima("-0.1", 0.75).ok).toBe(false);
    expect(leerDisponibilidadMinima("abc", 0.75).ok).toBe(false);
    expect(leerDisponibilidadMinima("1.5", null).ok).toBe(false);
  });

  it("una proyección anterior sin el parámetro toma 25 %", () => {
    expect(DISPONIBILIDAD_MINIMA).toBe(0.25);
    expect(disponibilidadMinimaDe(proyeccion())).toBe(proyeccion().parametros.disponibilidad_minima ?? 0.25);
    const p = proyeccion();
    expect(disponibilidadMinimaDe({ parametros: { ...p.parametros, disponibilidad_minima: undefined } })).toBe(0.25);
    expect(disponibilidadMinimaDe({ parametros: { ...p.parametros, disponibilidad_minima: 0.3 } })).toBe(0.3);
  });

  it("el formulario la ofrece junto a los umbrales, al crear (0.25) y al editar (la guardada)", () => {
    const estado = respuestaProyeccion();
    const nueva = html(createElement(FormularioProyeccion, { estado, bloques: estado.bloques_hoy, perfiles: [], onCerrar: noop, onGuardada: noop }));
    expect(nueva).toContain("Disponibilidad mínima (0 al umbral)");
    expect(nueva).toContain('aria-label="Disponibilidad mínima"');
    expect(nueva).toMatch(/aria-label="Disponibilidad mínima"[^>]*value="0.25"/);
    expect(nueva).toContain("Umbral de disponibilidad (0 a 1)");
    const p = proyeccion();
    const editar = html(createElement(FormularioProyeccion, { estado, proyeccion: { ...p, parametros: { ...p.parametros, disponibilidad_minima: 0.3 } }, bloques: p.bloques, perfiles: [], onCerrar: noop, onGuardada: noop }));
    expect(editar).toMatch(/aria-label="Disponibilidad mínima"[^>]*value="0.3"/);
  });
});

describe("aviso y veredicto «bajo el mínimo»", () => {
  it("el texto definitivo lleva disponibilidad, mínimo y demanda corregida", () => {
    expect(textoAvisoBajoMinimo(bajo, 0.25)).toBe("Disponibilidad 18.0 %, bajo el mínimo de 25.0 %: no se corrige por quiebres; la demanda corregida sería 240");
    expect(textoAvisoBajoMinimo(null, 0.25)).toBe(TEXTO_AVISO.disponibilidad_bajo_minimo.texto);
    expect(textosAvisoColaLarga(bajo, 0.3).disponibilidad_bajo_minimo).toContain("bajo el mínimo de 30.0 %");
    expect(TEXTO_AVISO.disponibilidad_bajo_minimo.tono).toBe("alerta");
    expect(TEXTO_AVISO.revision_cola_larga.texto).toContain("solo los meses que faltan");
  });

  it("veredicto, resumen de la tabla y detección", () => {
    expect(ETIQUETA_VEREDICTO.bajo_minimo).toBe("Disponibilidad bajo el mínimo: no se corrige por quiebres, se propone el avance");
    expect(resumenColaLarga(bajo)).toBe("Bajo el mínimo de disponibilidad · disponibilidad 18.0 % · la corrección habría dado 240");
    expect(estaBajoMinimo({ avisos: ["disponibilidad_bajo_minimo"], cola_larga: null })).toBe(true);
    expect(estaBajoMinimo({ avisos: [], cola_larga: bajo })).toBe(true);
    expect(estaBajoMinimo({ avisos: ["revision_cola_larga"], cola_larga: colaLarga() })).toBe(false);
  });

  it("el detalle de la validación explica que no corrige y usa la mínima de la proyección", () => {
    const s = html(createElement(ColaLargaDetalle, { cola: bajo, minima: 0.2 }));
    expect(s).toContain(ETIQUETA_VEREDICTO.bajo_minimo);
    expect(s).toContain("Disponibilidad 18.0 %, bajo el mínimo de 20.0 %");
    expect(s).toContain("lo que habría propuesto la corrección");
    expect(s).not.toContain("Ojo: si esta línea la llevan solo algunas tiendas");
    const rev = html(createElement(ColaLargaDetalle, { cola: colaLarga() }));
    expect(rev).toContain("solo los meses que faltan");
    expect(rev).toContain("Bajo la disponibilidad mínima (25.0 %) no se corrige.");
  });

  it("«Tu decisión» rotula la referencia como «lo que habría propuesto la corrección» y lleva el aviso con cifras", () => {
    const f = fila({ nombre: "BASICO", id: "fb", hist: [40, 50, 55], vendido: 45, p26: 60, p27: 64 });
    const r = { ...f.anios[0], propuesto: 60, vigente: 60, metodo: "avance" as const, referencia_alternativa: 240, avisos: ["disponibilidad_bajo_minimo" as const], cola_larga: bajo };
    const s = html(createElement(BloqueDecision, { anioEnCurso: 2026, bloqueada: false, ocupado: false, factoresMes: null, onDecidir: sinAsync, onAplicarCurva: sinAsync, anio: 2026, registro: r, disponibilidadMinima: 0.25 }));
    expect(s).toContain(ROTULO_REFERENCIA_BAJO_MINIMO);
    expect(s).toContain("Disponibilidad 18.0 %, bajo el mínimo de 25.0 %: no se corrige por quiebres; la demanda corregida sería 240. La propuesta es la del avance normal (60)");
    expect(s).toContain('title="Disponibilidad 18.0 %, bajo el mínimo de 25.0 %');
    expect(s).not.toContain("Con el avance normal saldrían");
    expect(s).not.toContain("Hay que decidir esta fila para poder cerrar");
  });

  it("con método plan_anterior la referencia es la cifra por avance: «Por avance saldrían», no la de la corrección", () => {
    const f = fila({ nombre: "BASICO", id: "fp", hist: [40, 50, 55], vendido: 5, p26: 70, p27: 72 });
    const r = { ...f.anios[0], propuesto: 70, vigente: 70, metodo: "plan_anterior" as const, referencia_alternativa: 30, avisos: ["disponibilidad_bajo_minimo" as const, "plan_anterior" as const], cola_larga: bajo };
    const s = html(createElement(BloqueDecision, { anioEnCurso: 2026, bloqueada: false, ocupado: false, factoresMes: null, onDecidir: sinAsync, onAplicarCurva: sinAsync, anio: 2026, registro: r }));
    expect(s).toContain("Por avance saldrían");
    expect(s).not.toContain(ROTULO_REFERENCIA_BAJO_MINIMO);
  });
});

describe("textos por versión de método (07h §8.1 d)", () => {
  it("método 5: la cola larga sin mínimo; anterior a 5, como siempre; el vigente, nada", () => {
    expect(VERSION_METODO).toBe(6);
    expect(textoMetodoAnterior(true, 5)).toContain("Recalcula una proyección en trabajo para aplicar el método nuevo.");
    expect(textoMetodoAnterior(false, 5)).toContain("Compras la sigue usando tal cual.");
    expect(textoMetodoAnterior(false, 5)).not.toContain("antes de 0.14.0");
    expect(textoMetodoAnterior(false, 3)).toContain("antes de 0.14.0");
    expect(textoCerradaMetodoAnterior(5)).toContain("la corrección de cola larga no tenía mínimo y corregía el año entero");
    expect(textoCerradaMetodoAnterior(6)).toBeNull();
    expect(esMetodoCincoAnterior(5)).toBe(true);
    expect(esMetodoCincoAnterior(6)).toBe(false);
    expect(esMetodoCincoAnterior(4)).toBe(false);
  });

  it("«desactualizada» por método nuevo dice qué cambió en el 6", () => {
    expect(textoMotivoDesactualizada({ codigo: "version_metodo", mensaje: "x" })).toBe(
      "El método de cálculo cambió (método nuevo (6): la corrección de cola larga tiene mínimo de disponibilidad y solo corrige el resto del año): recalcula para aplicarlo. Tus decisiones se conservan."
    );
  });
});

describe("factor aplicado lejos del calculado (07h §8.1 e)", () => {
  it("más de 15 % avisa con las dos cifras; 15 % exacto no", () => {
    expect(desvioAplicado(1, 1.3)).toBeCloseTo(30);
    expect(desvioAplicado(null, 1.3)).toBeNull();
    expect(desvioAplicado(0, 1.3)).toBeNull();
    expect(estaLejos(desvioAplicado(1, 1.15))).toBe(false);
    expect(estaLejos(desvioAplicado(1, 0.8))).toBe(true);
    expect(textoFactorLejos(1, 1.3)).toBe("Aplicado 1.30 frente al calculado 1.00 (+30.0 %): se aparta más de 15 % del calculado. Revísalo antes de confirmar; no bloquea.");
    expect(textoFactorLejos(1, 0.8)).toContain("(−20.0 %)");
    expect(textoFactorLejos(1, 1.1)).toBeNull();
  });

  const verano: FactorApi = { ...factores()[1], temporada: "verano", ratio_calculado: 1.5, ratio_aplicado: 1.0, ratio_efectivo: 1.0, estado: "ok", avisos: ["factor_aplicado_lejos"], desvio_aplicado_pct: -33.3 };

  it("guardado: respeta lo que dice el servidor; insignia, cabecera y tarjeta lo muestran", () => {
    expect(avisoFactorGuardado(verano)).toContain("Aplicado 1.00 frente al calculado 1.50");
    expect(avisoFactorGuardado({ ...verano, avisos: [] })).toBeNull();
    expect(avisoFactorGuardado({ ...verano, avisos: undefined })).not.toBeNull();
    expect(insigniasFactor(verano).map((i) => i.clave)).toContain("lejos");
    expect(avisosFactorCabecera([verano, { ...verano, anio: 2023 }], 2026)).toEqual([
      "Factor del Niño de verano 2026: aplicado 1.00 frente al calculado 1.50 (−33.3 %), más de 15 % de diferencia. No bloquea: revísalo en Factores del Niño.",
    ]);
    const tarjeta = html(createElement(ListaFactores, { filas: [verano], soloLectura: false, ocupado: false, onGuardar: async () => true }));
    expect(tarjeta).toContain("Aplicado 1.00 frente al calculado 1.50");
    expect(tarjeta).toContain("Calculado 1.50");
    expect(tarjeta).toContain("aplicado lejos del calculado");
    const acciones = { calculandoLocal: false, ocupado: false, onRecalcular: noop, onParametros: noop, onCerrar: noop, onArchivar: noop, onEliminar: noop, onCopiar: noop };
    const cab = html(createElement(CabeceraProyeccion, { ...acciones, proyeccion: proyeccion(), factores: [verano] }));
    expect(cab).toContain("Factor del Niño de verano 2026: aplicado 1.00");
    expect(html(createElement(CabeceraProyeccion, { ...acciones, proyeccion: proyeccion() }))).not.toContain("Factor del Niño de verano");
  });
});

describe("«Propuesta con IA» oculta con una sola constante", () => {
  it("la constante está apagada y la pestaña sale de la lista visible, no de PESTANAS", () => {
    expect(PROPUESTA_IA_VISIBLE).toBe(false);
    expect(PESTANAS.some((p) => p.id === "ia")).toBe(true);
    expect(pestanasVisibles().some((p) => p.id === "ia")).toBe(false);
    expect(pestanasVisibles(true).map((p) => p.id)).toEqual(PESTANAS.map((p) => p.id));
    expect(pestanaVisibleDe("ia")).toBe("linea");
    expect(pestanaVisibleDe("ia", true)).toBe("ia");
    expect(pestanaVisibleDe("aprobacion")).toBe("aprobacion");
    expect(pestanaVisibleDe("x")).toBe("linea");
  });
});
