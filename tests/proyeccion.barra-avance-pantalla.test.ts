import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarraProgreso } from "../src/components/ui/barra-progreso";
import { BarraAvanceCalculo } from "../src/app/(app)/planificacion/proyeccion/avance-calculo";
import {
  AVANCE_DETENIDO_MS,
  claveAvance,
  confirmarTrasCorte,
  notaBarraCalculo,
  releerCompletaTrasFallos,
  conAvance,
  recargarTrasSondeo,
  barraCalculo,
  decidirTrasError,
  errorDeTransporte,
  estadoSeguimiento,
  intervaloSondeo,
  SONDEO_CALCULO_AJENO_MS,
  SONDEO_CALCULO_PROPIO_MS,
  terminoSegunSondeo,
  textoTranscurrido,
  TEXTO_SIGUE_EN_SERVIDOR,
  type SeguimientoCalculo,
} from "../src/app/(app)/planificacion/proyeccion/avance-calculo-vista";
import { CabeceraProyeccion } from "../src/app/(app)/planificacion/proyeccion/cabecera-proyeccion";
import type { AvanceCalculo, AvanceProyeccionApi } from "../src/lib/proyeccion/tipos-api";
import { rutaAvanceProyeccion } from "../src/app/(app)/planificacion/proyeccion/use-proyeccion";
import { proyeccion } from "./proyeccion.pantalla.fixture";

/**
 * Pantalla de la barra de avance del recálculo (pedido de Javier, 2026-12-12): render accesible, sondeo y qué hacer si el `POST /calcular`
 * se corta con la pantalla del teléfono apagada. Las pruebas del servidor (escritura de `calculo_avance`) están en `proyeccion.avance-calculo.test.ts`.
 */

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
const DESDE = "2026-12-12T15:00:00.000Z";
const T0 = Date.parse(DESDE);
const venta = (hecho: number, total: number): AvanceCalculo => ({ etapa: "venta", hecho, total, desde: DESDE });
const noop = () => {};

describe("kit: BarraProgreso", () => {
  it("determinada: role, aria-valuenow redondeado y acotado, ancho y texto del valor", () => {
    const s = html(createElement(BarraProgreso, { porcentaje: 41.6, etiqueta: "Avance", textoValor: "Leyendo la venta: 7 de 20 (42 %)" }));
    expect(s).toContain('role="progressbar"');
    expect(s).toContain('aria-label="Avance"');
    expect(s).toContain('aria-valuemin="0"');
    expect(s).toContain('aria-valuemax="100"');
    expect(s).toContain('aria-valuenow="42"');
    expect(s).toContain('aria-valuetext="Leyendo la venta: 7 de 20 (42 %)"');
    expect(s).toContain("width:42%");
    expect(html(createElement(BarraProgreso, { porcentaje: 130, etiqueta: "x" }))).toContain('aria-valuenow="100"');
    expect(html(createElement(BarraProgreso, { porcentaje: -5, etiqueta: "x" }))).toContain('aria-valuenow="0"');
  });

  it("indeterminada: sin aria-valuenow, con el tramo animado solo si no se pidió movimiento reducido", () => {
    const s = html(createElement(BarraProgreso, { porcentaje: null, etiqueta: "Avance" }));
    expect(s).toContain('role="progressbar"');
    expect(s).not.toContain("aria-valuenow");
    expect(s).toContain('aria-busy="true"');
    expect(s).toContain("motion-safe:animate-barra-indeterminada");
    expect(s).toContain("motion-reduce:");
    expect(s).not.toMatch(/(?<!motion-safe:)animate-barra-indeterminada/);
  });

  it("la animación existe en el tema", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/--animate-barra-indeterminada:/);
    expect(css).toMatch(/@keyframes barra-indeterminada/);
  });
});

describe("barraCalculo y textoTranscurrido", () => {
  it("sin avance: indeterminada «Preparando…»", () => {
    expect(barraCalculo(null)).toEqual({ indeterminada: true, texto: "Preparando…", porcentaje: null });
    expect(barraCalculo(undefined).indeterminada).toBe(true);
  });

  it("con avance: el texto del servidor y el porcentaje entero", () => {
    const b = barraCalculo(venta(7, 20));
    expect(b.indeterminada).toBe(false);
    expect(b.texto).toBe("Leyendo la venta: 7 de 20");
    expect(b.porcentaje).toBe(26); // 5 + 60 · 7/20
    expect(barraCalculo({ etapa: "guardado", hecho: 12, total: 12, desde: DESDE }).porcentaje).toBe(100);
    expect(barraCalculo({ etapa: "preparando", hecho: 0, total: 0, desde: DESDE }).texto).toBe("Preparando…");
  });

  it("transcurrido en segundos, minutos y horas; el reloj atrasado no da negativo; sin fecha, null", () => {
    expect(textoTranscurrido(DESDE, T0 + 25_400)).toBe("hace 25 s");
    expect(textoTranscurrido(DESDE, T0 + 125_000)).toBe("hace 2 min 5 s");
    expect(textoTranscurrido(DESDE, T0 + 3_780_000)).toBe("hace 1 h 3 min");
    expect(textoTranscurrido(DESDE, T0 - 3000)).toBe("hace 0 s");
    expect(textoTranscurrido(T0, T0 + 9000)).toBe("hace 9 s");
    expect(textoTranscurrido(null, T0)).toBeNull();
    expect(textoTranscurrido("no es fecha", T0)).toBeNull();
  });
});

describe("BarraAvanceCalculo (cabecera)", () => {
  it("con avance: etapa, porcentaje, barra accesible y tiempo transcurrido", () => {
    const s = html(createElement(BarraAvanceCalculo, { avance: venta(7, 20), desde: null, ahora: T0 + 25_000 }));
    expect(s).toContain("Leyendo la venta: 7 de 20");
    expect(s).toContain("26 %");
    expect(s).toContain('role="progressbar"');
    expect(s).toContain('aria-label="Avance del cálculo de la proyección"');
    expect(s).toContain('aria-valuenow="26"');
    expect(s).toContain('aria-valuemin="0"');
    expect(s).toContain('aria-valuemax="100"');
    expect(s).toContain("Empezó hace 25 s");
    expect(s).toContain("se está calculando");
  });

  it("sin avance todavía: «Preparando…» indeterminada, con el tiempo desde `calculando_desde`", () => {
    const s = html(createElement(BarraAvanceCalculo, { avance: null, desde: DESDE, ahora: T0 + 3000 }));
    expect(s).toContain("Preparando…");
    expect(s).not.toContain("aria-valuenow");
    expect(s).not.toMatch(/\d+ %/);
    expect(s).toContain("Empezó hace 3 s");
  });

  it("la nota de «sigue en el servidor» sale bajo la barra", () => {
    const s = html(createElement(BarraAvanceCalculo, { avance: venta(1, 4), desde: null, ahora: T0, nota: TEXTO_SIGUE_EN_SERVIDOR }));
    expect(s).toContain("el cálculo sigue en el servidor");
  });
});

describe("CabeceraProyeccion con el cálculo en curso", () => {
  const acciones = { ocupado: false, onRecalcular: noop, onParametros: noop, onCerrar: noop, onArchivar: noop, onEliminar: noop, onCopiar: noop };

  it("calculando en otra sesión: barra con el avance del servidor", () => {
    const s = html(createElement(CabeceraProyeccion, { ...acciones, calculandoLocal: false, proyeccion: proyeccion({ calculando: true, calculando_desde: DESDE, avance: venta(7, 20) }) }));
    expect(s).toContain('aria-valuenow="26"');
    expect(s).toContain("Leyendo la venta: 7 de 20");
    expect(s).toContain("Calculando…");
  });

  it("el recálculo propio recién pedido (sin `avance` ni `calculando` del servidor): «Preparando…» indeterminada", () => {
    const s = html(createElement(CabeceraProyeccion, { ...acciones, calculandoLocal: true, proyeccion: proyeccion() }));
    expect(s).toContain("Preparando…");
    expect(s).toContain('role="progressbar"');
    expect(s).not.toContain("aria-valuenow");
    expect(s).toMatch(/Empezó hace \d+ s/);
  });

  it("con la nota del pedido cortado", () => {
    const s = html(createElement(CabeceraProyeccion, { ...acciones, calculandoLocal: false, notaCalculo: TEXTO_SIGUE_EN_SERVIDOR, proyeccion: proyeccion({ calculando: true, calculando_desde: DESDE, avance: null }) }));
    expect(s).toContain("el cálculo sigue en el servidor");
  });

  it("sin cálculo: no hay barra", () => {
    const s = html(createElement(CabeceraProyeccion, { ...acciones, calculandoLocal: false, proyeccion: proyeccion() }));
    expect(s).not.toContain('role="progressbar"');
    expect(s).not.toContain("data-avance-calculo");
  });
});

describe("sondeo mientras se calcula", () => {
  it("propio en curso o propio que siguió en el servidor: cada 2 s; otra sesión: cada 5 s; sin cálculo: no se relee", () => {
    expect(intervaloSondeo({ calculandoLocal: true, calculandoServidor: false, siguePorServidor: false })).toBe(SONDEO_CALCULO_PROPIO_MS);
    expect(intervaloSondeo({ calculandoLocal: true, calculandoServidor: true, siguePorServidor: false })).toBe(SONDEO_CALCULO_PROPIO_MS);
    expect(intervaloSondeo({ calculandoLocal: false, calculandoServidor: true, siguePorServidor: true })).toBe(SONDEO_CALCULO_PROPIO_MS);
    expect(intervaloSondeo({ calculandoLocal: false, calculandoServidor: true, siguePorServidor: false })).toBe(SONDEO_CALCULO_AJENO_MS);
    expect(intervaloSondeo({ calculandoLocal: false, calculandoServidor: false, siguePorServidor: true })).toBeNull();
    expect(intervaloSondeo({ calculandoLocal: false, calculandoServidor: false, siguePorServidor: false })).toBeNull();
    expect(SONDEO_CALCULO_PROPIO_MS).toBe(2000);
  });

  const seg = (fase: SeguimientoCalculo["fase"]): SeguimientoCalculo => ({ proyeccionId: "proy-1", calculadoAtAntes: "2026-10-15T15:00:00Z", fase });

  it("terminó según el sondeo: otra sesión, cuando deja de calcular; con el POST propio abierto, solo si cambió `calculado_at`", () => {
    const quieta = proyeccion();
    const nueva = proyeccion({ calculado_at: "2026-12-12T15:01:00Z" });
    expect(terminoSegunSondeo(proyeccion({ calculando: true }), { calculandoLocal: false, seguimiento: null })).toBe(false);
    expect(terminoSegunSondeo(quieta, { calculandoLocal: false, seguimiento: null })).toBe(true);
    // Primeras lecturas del propio: el servidor todavía no puso el candado. No es «terminó».
    expect(terminoSegunSondeo(quieta, { calculandoLocal: true, seguimiento: seg("enviando") })).toBe(false);
    expect(terminoSegunSondeo(nueva, { calculandoLocal: true, seguimiento: seg("enviando") })).toBe(true);
    expect(terminoSegunSondeo(null, { calculandoLocal: false, seguimiento: null })).toBe(false);
  });

  it("estadoSeguimiento: enviando, en el servidor, terminó bien o sin guardar; otra proyección, nada", () => {
    expect(estadoSeguimiento(null, proyeccion())).toBeNull();
    expect(estadoSeguimiento(seg("enviando"), null)).toBeNull();
    expect(estadoSeguimiento(seg("enviando"), proyeccion({ id: "otra" }))).toBeNull();
    expect(estadoSeguimiento(seg("enviando"), proyeccion())).toBe("enviando");
    expect(estadoSeguimiento(seg("enviando"), proyeccion({ calculando: true }))).toBe("enviando");
    expect(estadoSeguimiento(seg("enviando"), proyeccion({ calculado_at: "2026-12-12T15:01:00Z" }))).toBe("termino_bien");
    expect(estadoSeguimiento(seg("en_servidor"), proyeccion({ calculando: true }))).toBe("en_servidor");
    expect(estadoSeguimiento(seg("en_servidor"), proyeccion({ calculado_at: "2026-12-12T15:01:00Z" }))).toBe("termino_bien");
    expect(estadoSeguimiento(seg("en_servidor"), proyeccion())).toBe("termino_sin_guardar");
  });
});

describe("tras un error del POST /calcular", () => {
  const ANTES = "2026-10-15T15:00:00Z";
  const sinConexion = { codigo: "sin_conexion" };

  it("errores del camino: sin conexión, plazo agotado o sin código (502/504 del proxy); los de negocio, no", () => {
    expect(errorDeTransporte(sinConexion)).toBe(true);
    expect(errorDeTransporte({ codigo: "plazo_agotado" })).toBe(true);
    expect(errorDeTransporte({ codigo: null })).toBe(true);
    expect(errorDeTransporte({ codigo: "calculo_en_curso" })).toBe(false);
    expect(errorDeTransporte({ codigo: "prerrequisitos" })).toBe(false);
  });

  it("pantalla apagada y el servidor sigue calculando: sin error, sigue por el sondeo", () => {
    expect(decidirTrasError(sinConexion, proyeccion({ calculando: true, calculado_at: ANTES }), ANTES)).toBe("sigue_en_servidor");
    expect(decidirTrasError({ codigo: null }, proyeccion({ calculando: true }), ANTES)).toBe("sigue_en_servidor");
  });

  it("terminó mientras no mirábamos (cambió `calculado_at`): éxito, sin error falso", () => {
    expect(decidirTrasError(sinConexion, proyeccion({ calculado_at: "2026-12-12T15:02:00Z" }), ANTES)).toBe("termino_bien");
  });

  it("no calcula ni cambió nada: vale el error", () => {
    expect(decidirTrasError(sinConexion, proyeccion({ calculado_at: ANTES }), ANTES)).toBe("error");
  });

  it("QA 4: tampoco se pudo releer (el teléfono volvió sin red): sin confirmar, el sondeo decide; un error de negocio sigue siendo error", () => {
    expect(decidirTrasError(sinConexion, null, ANTES)).toBe("sin_confirmar");
    expect(decidirTrasError({ codigo: null }, null, ANTES)).toBe("sin_confirmar");
    expect(decidirTrasError({ codigo: "calculo_en_curso" }, null, ANTES)).toBe("error");
  });

  it("un error de negocio se muestra aunque la proyección esté calculando (p. ej. 409 calculo_en_curso de otra sesión)", () => {
    expect(decidirTrasError({ codigo: "calculo_en_curso" }, proyeccion({ calculando: true }), ANTES)).toBe("error");
    expect(decidirTrasError({ codigo: "datos_cambiaron" }, proyeccion({ calculado_at: "2026-12-12T15:02:00Z" }), ANTES)).toBe("error");
  });
});

describe("lectura ligera del avance (`GET …/[id]/avance`)", () => {
  const ANTES = "2026-10-15T15:00:00Z";
  const ligera = (extra: Partial<AvanceProyeccionApi> = {}): AvanceProyeccionApi => ({ calculando: true, calculando_desde: DESDE, calculado_at: ANTES, avance: venta(7, 20), ...extra });
  const PANEL = readFileSync("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx", "utf8");
  const HOOKS = readFileSync("src/app/(app)/planificacion/proyeccion/use-proyeccion.ts", "utf8");

  it("la ruta es la del endpoint ligero", () => {
    expect(rutaAvanceProyeccion("proy-1")).toBe("/api/proyeccion/proyecciones/proy-1/avance");
  });

  it("conAvance monta los campos del cálculo sobre la proyección completa, solo si es la misma", () => {
    const p = proyeccion();
    expect(conAvance(p, null)).toBe(p);
    expect(conAvance(null, { proyeccionId: "proy-1", datos: ligera() })).toBeNull();
    expect(conAvance(p, { proyeccionId: "otra", datos: ligera() })).toBe(p);
    const m = conAvance(p, { proyeccionId: "proy-1", datos: ligera() });
    expect(m?.calculando).toBe(true);
    expect(m?.calculando_desde).toBe(DESDE);
    expect(m?.avance).toEqual(venta(7, 20));
    expect(m?.nombre).toBe(p.nombre);
    // La cabecera pinta la barra con lo montado.
    const s = html(createElement(CabeceraProyeccion, { ocupado: false, onRecalcular: noop, onParametros: noop, calculandoLocal: false, proyeccion: m! }));
    expect(s).toContain('aria-valuenow="26"');
  });

  it("una sola recarga completa: cuando la ligera muestra el fin y la completa todavía no lo refleja", () => {
    const sinPropio = { calculandoLocal: false, seguimiento: null };
    // Otra sesión: sigue calculando -> nada; terminó y la completa decía «calculando» -> recargar.
    expect(recargarTrasSondeo({ id: "proy-1", ...ligera() }, proyeccion({ calculando: true }), sinPropio)).toBe(false);
    expect(recargarTrasSondeo({ id: "proy-1", ...ligera({ calculando: false, calculado_at: "2026-12-12T15:05:00Z" }) }, proyeccion({ calculando: true }), sinPropio)).toBe(true);
    // Ya recargada (la completa coincide): no se vuelve a recargar.
    const nueva = "2026-12-12T15:05:00Z";
    expect(recargarTrasSondeo({ id: "proy-1", ...ligera({ calculando: false, calculado_at: nueva }) }, proyeccion({ calculado_at: nueva }), sinPropio)).toBe(false);
    // POST propio abierto: el servidor todavía no puso el candado -> nada; terminó (cambió calculado_at) -> una vez.
    const propio = { calculandoLocal: true, seguimiento: { proyeccionId: "proy-1", calculadoAtAntes: ANTES, fase: "enviando" as const } };
    expect(recargarTrasSondeo({ id: "proy-1", ...ligera({ calculando: false }) }, proyeccion(), propio)).toBe(false);
    expect(recargarTrasSondeo({ id: "proy-1", ...ligera({ calculando: false, calculado_at: nueva }) }, proyeccion(), propio)).toBe(true);
    expect(recargarTrasSondeo({ id: "proy-1", ...ligera({ calculando: false, calculado_at: nueva }) }, proyeccion({ calculado_at: nueva }), propio)).toBe(false);
  });

  it("decidirTrasError funciona con la lectura ligera", () => {
    expect(decidirTrasError({ codigo: "sin_conexion" }, ligera(), ANTES)).toBe("sigue_en_servidor");
    expect(decidirTrasError({ codigo: "sin_conexion" }, ligera({ calculando: false, calculado_at: "2026-12-12T15:05:00Z", avance: null }), ANTES)).toBe("termino_bien");
    expect(decidirTrasError({ codigo: "sin_conexion" }, ligera({ calculando: false, avance: null }), ANTES)).toBe("error");
  });

  it("el panel sondea el endpoint ligero (no la proyección completa) y relee con él tras un POST fallido", () => {
    expect(HOOKS).toMatch(/rutaAvanceProyeccion = \(id: string\) => `\$\{rutaProyeccion\(id\)\}\/avance`/);
    expect(HOOKS).toMatch(/api\.get<AvanceProyeccionApi>\(rutaAvanceProyeccion\(id\)\)/);
    const sondear = PANEL.slice(PANEL.indexOf("const sondear = useCallback"), PANEL.indexOf("useSondeo(cadaMs"));
    expect(sondear).toMatch(/leerAvanceProyeccion\(idElegido\)/);
    // La completa solo si la ligera falla (para mostrar el error) o al terminar (recargarTodo).
    expect(sondear).toMatch(/datos === null\)[\s\S]*actual\.recargar\(\)/);
    expect(sondear).toMatch(/recargarTrasSondeo\([\s\S]*recargarTodo\(\)/);
    const recalcular = PANEL.slice(PANEL.indexOf("async function recalcular()"), PANEL.indexOf("async function archivar()"));
    expect(recalcular).toMatch(/const releida = await leerAvanceProyeccion\(id\)/);
    expect(PANEL).not.toMatch(/releerProyeccion/);
  });
});

describe("revisión de QA", () => {
  const ANTES = "2026-10-15T15:00:00Z";
  const ligera = (extra: Partial<AvanceProyeccionApi> = {}): AvanceProyeccionApi => ({ calculando: true, calculando_desde: DESDE, calculado_at: ANTES, avance: venta(7, 20), ...extra });
  const enServidor: SeguimientoCalculo = { proyeccionId: "proy-1", calculadoAtAntes: ANTES, fase: "en_servidor" };
  const sinConfirmar: SeguimientoCalculo = { ...enServidor, fase: "sin_confirmar" };

  it("1: en el servidor, un cálculo que se detiene sin guardar pide UNA recarga completa (se compara con la proyección mostrada)", () => {
    const antesDelPost = proyeccion({ calculando: false, calculado_at: ANTES });
    const ctx = { calculandoLocal: false, seguimiento: enServidor };
    const detenida = { id: "proy-1", calculando: false, calculado_at: ANTES };
    // La mostrada lleva encima la lectura ligera anterior (calculando): hay que recargar.
    const mostrada = conAvance(antesDelPost, { proyeccionId: "proy-1", datos: ligera() });
    expect(mostrada?.calculando).toBe(true);
    expect(recargarTrasSondeo(detenida, mostrada, ctx)).toBe(true);
    // Tras la recarga, la mostrada es la completa nueva (sin calcular, mismo calculado_at): no se vuelve a recargar…
    expect(recargarTrasSondeo(detenida, antesDelPost, ctx)).toBe(false);
    // …y la pantalla dice que se detuvo sin guardar.
    expect(estadoSeguimiento(enServidor, antesDelPost)).toBe("termino_sin_guardar");
  });

  it("2: sin cambios en el avance durante 90 s, la nota avisa que parece detenido (y reemplaza a «sigue en el servidor»)", () => {
    expect(AVANCE_DETENIDO_MS).toBe(90_000);
    expect(notaBarraCalculo(TEXTO_SIGUE_EN_SERVIDOR, T0, T0 + 89_000)).toBe(TEXTO_SIGUE_EN_SERVIDOR);
    expect(notaBarraCalculo(null, T0, T0 + 89_000)).toBeNull();
    const n = notaBarraCalculo(TEXTO_SIGUE_EN_SERVIDOR, T0, T0 + 125_000);
    expect(n).toBe("El cálculo parece detenido: no avanza hace 2 min 5 s. Si no avanza en unos minutos, vuelve a recalcular.");
    expect(notaBarraCalculo(null, null, T0 + 999_000)).toBeNull();
    // Lo que cuenta como avanzar: etapa y conteo.
    expect(claveAvance(venta(7, 20))).not.toBe(claveAvance(venta(8, 20)));
    expect(claveAvance({ ...venta(7, 20), desde: "2026-12-12T16:00:00Z" })).toBe(claveAvance(venta(7, 20)));
    expect(claveAvance(null)).toBe(claveAvance(undefined));
    const s = html(createElement(BarraAvanceCalculo, { avance: venta(7, 20), desde: null, ahora: T0 + 100_000, ultimoCambio: T0, nota: TEXTO_SIGUE_EN_SERVIDOR }));
    expect(s).toContain("parece detenido");
    expect(s).not.toContain("sigue en el servidor");
    expect(html(createElement(BarraAvanceCalculo, { avance: venta(7, 20), desde: null, ahora: T0 + 30_000, ultimoCambio: T0 }))).not.toContain("parece detenido");
  });

  it("3: la lectura completa (pesada) solo cada 3 fallos seguidos de la ligera", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(releerCompletaTrasFallos)).toEqual([false, false, false, true, false, false, true, false]);
  });

  it("4: sin confirmar, el sondeo sigue cada 2 s y la primera lectura que responde decide", () => {
    expect(intervaloSondeo({ calculandoLocal: false, calculandoServidor: false, siguePorServidor: false, verificando: true })).toBe(SONDEO_CALCULO_PROPIO_MS);
    // Mientras no responde, no es «terminó sin guardar» (la completa de antes del POST no prueba nada).
    expect(estadoSeguimiento(sinConfirmar, proyeccion({ calculado_at: ANTES }))).toBe("sin_confirmar");
    // Si entretanto la completa ya trae el cálculo nuevo, es éxito.
    expect(estadoSeguimiento(sinConfirmar, proyeccion({ calculado_at: "2026-12-12T15:05:00Z" }))).toBe("termino_bien");
    expect(confirmarTrasCorte(ligera(), ANTES)).toBe("sigue_en_servidor");
    expect(confirmarTrasCorte(ligera({ calculando: false, calculado_at: "2026-12-12T15:05:00Z", avance: null }), ANTES)).toBe("termino_bien");
    expect(confirmarTrasCorte(ligera({ calculando: false, avance: null }), ANTES)).toBe("no_calculo");
  });

  it("el panel: compara con la mostrada, cuenta los fallos y deja el seguimiento sin confirmar al fallar la relectura", () => {
    const PANEL = readFileSync("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx", "utf8");
    const sondear = PANEL.slice(PANEL.indexOf("const sondear = useCallback"), PANEL.indexOf("useSondeo(cadaMs"));
    expect(sondear).toMatch(/recargarTrasSondeo\(\{ id: idElegido, \.\.\.datos \}, proyeccion,/);
    expect(sondear).toMatch(/if \(releerCompletaTrasFallos\(fallosLigera\.current\)\) await actual\.recargar\(\)/);
    expect(sondear).toMatch(/confirmarTrasCorte\(datos, seguimiento\.calculadoAtAntes\)/);
    const recalcular = PANEL.slice(PANEL.indexOf("async function recalcular()"), PANEL.indexOf("async function archivar()"));
    expect(recalcular).toMatch(/decision === "sin_confirmar"[\s\S]*fase: "sin_confirmar"/);
  });
});
