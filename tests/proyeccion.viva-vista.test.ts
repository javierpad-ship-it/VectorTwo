import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MAX_NOMBRE_FOTO as MAX_NOMBRE_ESQUEMA, MAX_NOTA_FOTO as MAX_NOTA_ESQUEMA } from "../src/lib/proyeccion/esquemas";
import type { FotoApi, OrigenProyeccionFlujoApi, ProyeccionVivaApi, SaludApi } from "../src/lib/proyeccion/tipos-viva";
import {
  accionDeCodigoViva,
  ayudaChipSalud,
  bandaFotoEnUso,
  bandaMesesNoSuman,
  conSigno,
  deltaFrenteALaViva,
  destinoChipSalud,
  esFoto,
  etiquetaAvanzarCorte,
  etiquetaTipoFoto,
  fechaLima,
  fraseAvanzarCorte,
  listaDeMeses,
  MAX_NOMBRE_FOTO,
  MAX_NOTA_FOTO,
  mesCorto,
  mesesQuePasanAReales,
  momentoCorto,
  nombreFotoPorDefecto,
  nombreMesLargo,
  quienTomoFoto,
  resumenAvance,
  selloCambio,
  textoCambiosDesdeFoto,
  textoChipSalud,
  textoOrigenProyeccion,
  tituloViva,
  totalesPorAnio,
} from "../src/lib/proyeccion/viva-vista";
import { BandaSoloLectura, CabeceraViva } from "../src/app/(app)/planificacion/proyeccion/cabecera-viva";
import { ChipsSalud } from "../src/components/proyeccion/chips-salud";
import { AlertaError } from "../src/app/(app)/planificacion/proyeccion/comunes";
import { SellosProyeccion } from "../src/components/compras/lista-filas";
import { soloLasQueCambiaron, type FilaDeLista } from "../src/components/compras/vista-flujo";
import { etiquetaProyeccion, gruposComparar, textoCabecera } from "../src/app/(app)/planificacion/aprobacion-direccion/vista-tablero";
import { opcionesReferencia, textoContexto } from "../src/app/(app)/planificacion/seguimiento/vista";
import type { OpcionesSeguimientoApi, SeguimientoApi } from "../src/lib/seguimiento/tipos-api";
import { proyeccion } from "./proyeccion.pantalla.fixture";
import { proyeccion as proyeccionTablero } from "./direccion.pantalla.fixture";

/**
 * 07k (E1, T2'): lo que las pantallas dicen de la proyección viva y sus fotos. Cifras inventadas (sin datos reales).
 */

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
const noop = () => {};
const RAIZ = process.cwd();
const fuente = (ruta: string) => readFileSync(join(RAIZ, ruta), "utf8");

const totales = (t: Record<number, number>) =>
  Object.fromEntries(Object.entries(t).map(([a, total]) => [a, { mismas: total, nuevas_anterior: 0, aperturas: 0, cierres: 0, total }])) as NonNullable<ReturnType<typeof proyeccion>["resumen"]>["totales"];

function viva(extra: Partial<ProyeccionVivaApi> = {}): ProyeccionVivaApi {
  const p = proyeccion({ estado: "en_trabajo", hasta_periodo: "2026-09-01", es_viva: true });
  return {
    ...p,
    resumen: p.resumen ? { ...p.resumen, totales: totales({ 2026: 1000, 2027: 1200 }) } : p.resumen,
    es_viva: true,
    revision: 7,
    calculo_incompleto: false,
    salud: [],
    foto_referencia: { id: "foto-nov", nombre: "Foto nov-26", periodo: "2026-11", es_la_viva: false },
    cambios_desde_foto: [
      { anio: 2026, delta_u: 120 },
      { anio: 2027, delta_u: -45 },
    ],
    ultimo_evento: { tipo: "decision", usuario_nombre: "Planner P.", created_at: "2026-12-08T01:12:00Z" },
    k_prima: "2026-11",
    ...extra,
  };
}

const salud = (grupo: SaludApi["grupo"], codigos: string[], extra: Partial<SaludApi> = {}): SaludApi => ({
  grupo,
  gravedad: grupo === "meses" || grupo === "aprobaciones" ? "critico" : "aviso",
  texto: { sin_decidir: "Filas sin decidir", meses: "Meses que no suman", aprobaciones: "Crecimientos o factor sin aprobar", mesa: "Láminas sin escribir", al_dia: "Al día" }[grupo],
  cuantas: null,
  enlace: null,
  codigos,
  ...extra,
});

function origen(extra: Partial<OrigenProyeccionFlujoApi> = {}): OrigenProyeccionFlujoApi {
  return {
    id: "viva",
    nombre: "Proyección 2026–2027",
    fuente: "viva",
    motivo_foto: null,
    cubre: "en_curso",
    revision: 7,
    actualizada_at: "2026-12-08T01:12:00Z",
    hasta_periodo: "2026-09-01",
    foto_referencia: { id: "foto-nov", nombre: "Foto nov-26", periodo: "2026-11" },
    cambio_vs_foto_u: [
      { anio: 2026, delta_u: 0 },
      { anio: 2027, delta_u: 640 },
    ],
    salud_barata: { meses_descuadrados: 0, sin_decidir: 0, corte_atrasado: true },
    ...extra,
  };
}

describe("formatos cortos", () => {
  it("mesCorto, nombreMesLargo y conSigno", () => {
    expect(mesCorto("2026-11")).toBe("nov-26");
    expect(mesCorto("2026-09-01")).toBe("set-26");
    expect(mesCorto(null)).toBe("—");
    expect(nombreMesLargo("2026-11")).toBe("noviembre");
    expect(conSigno(16717)).toBe("+16,717");
    expect(conSigno(-2000.4)).toBe("−2,000");
    expect(conSigno(0.3)).toBe("0");
  });

  it("fecha de Lima y momento corto (hoy, ayer, otro día)", () => {
    expect(fechaLima(new Date("2026-12-08T03:00:00Z"))).toBe("2026-12-07");
    expect(momentoCorto("2026-12-08T01:12:00Z", "2026-12-07")).toBe("hoy 20:12");
    expect(momentoCorto("2026-12-07T01:12:00Z", "2026-12-07")).toBe("ayer 20:12");
    expect(momentoCorto("2026-12-03T23:40:00Z", "2026-12-07")).toBe("03-dic 18:40");
    expect(momentoCorto(null, "2026-12-07")).toBe("—");
  });

  it("los topes de «Guardar foto» son los del esquema del servidor", () => {
    expect(MAX_NOMBRE_FOTO).toBe(MAX_NOMBRE_ESQUEMA);
    expect(MAX_NOTA_FOTO).toBe(MAX_NOTA_ESQUEMA);
    expect(nombreFotoPorDefecto("2026-12-08")).toBe("Foto 08-12-2026");
    expect(nombreFotoPorDefecto("2026-12-08").length).toBeLessThanOrEqual(MAX_NOMBRE_FOTO);
  });
});

describe("viva y fotos", () => {
  it("una foto se reconoce por foto_motivo y se rotula con los cuatro tipos (la cerrada anterior es «Mensual»)", () => {
    expect(esFoto({ foto_motivo: "manual" })).toBe(true);
    expect(esFoto({ foto_motivo: null })).toBe(false);
    expect(esFoto(null)).toBe(false);
    expect(etiquetaTipoFoto("cerrada_anterior")).toBe("Mensual");
    expect(etiquetaTipoFoto("aprobacion")).toBe("Aprobación de dirección");
    expect(etiquetaTipoFoto(null)).toBeNull();
  });

  it("título y cambios desde la foto de referencia", () => {
    expect(tituloViva(viva())).toBe("Proyección 2026–2027 · datos hasta set-26");
    expect(textoCambiosDesdeFoto(viva().foto_referencia, viva().cambios_desde_foto)).toBe("Desde la foto de nov-26: 2026 +120 u · 2027 −45 u");
    expect(textoCambiosDesdeFoto({ periodo: "2026-11", es_la_viva: true }, [])).toBe("Sin cambios desde que se publicó nov-26.");
    expect(textoCambiosDesdeFoto({ periodo: "2026-11", es_la_viva: false }, [{ anio: 2026, delta_u: 0 }])).toBe("Sin cambios desde la foto de nov-26.");
    expect(textoCambiosDesdeFoto(null, [])).toBeNull();
  });

  it("avanzar el corte: meses que pasan a reales, botón y frase", () => {
    expect(mesesQuePasanAReales("2026-09-01", "2026-11")).toEqual(["2026-10", "2026-11"]);
    expect(mesesQuePasanAReales("2026-11-01", "2026-11")).toEqual([]);
    expect(mesesQuePasanAReales("2026-11-01", null)).toEqual([]);
    expect(mesesQuePasanAReales("2026-11-01", "2027-01")).toEqual(["2026-12", "2027-01"]);
    expect(listaDeMeses(["2026-10", "2026-11", "2026-12"])).toBe("oct, nov y dic");
    expect(etiquetaAvanzarCorte("2026-09-01", "2026-11")).toBe("Actualizar con la venta hasta nov-26");
    expect(etiquetaAvanzarCorte("2026-11-01", "2026-11")).toBeNull();
    expect(fraseAvanzarCorte("2026-09-01", "2026-11")).toBe("Oct y nov pasan a reales; lo no decidido recalcula su propuesta; lo decidido no cambia.");
    expect(fraseAvanzarCorte("2026-10-01", "2026-11")).toBe("Nov pasa a real; lo no decidido recalcula su propuesta; lo decidido no cambia.");
  });

  it("totales por año, resumen del avance y Δ frente a la viva", () => {
    const antes = viva().resumen;
    const despues = antes ? { ...antes, totales: totales({ 2026: 1010, 2027: 1190 }) } : antes;
    expect(totalesPorAnio(antes)).toEqual([
      { anio: 2026, total: 1000 },
      { anio: 2027, total: 1200 },
    ]);
    expect(resumenAvance(antes, despues)).toEqual([
      { anio: 2026, antes: 1000, despues: 1010, delta: 10 },
      { anio: 2027, antes: 1200, despues: 1190, delta: -10 },
    ]);
    const foto = { totales: [{ anio: 2026, total: 900 }, { anio: 2027, total: 1250 }] } as Pick<FotoApi, "totales">;
    expect([...deltaFrenteALaViva(foto, totalesPorAnio(antes)).entries()]).toEqual([
      [2026, 100],
      [2027, -50],
    ]);
    expect(deltaFrenteALaViva(foto, null).size).toBe(0);
    expect(quienTomoFoto({ foto_por_nombre: "", foto_tomada_at: "x" }, (s) => s)).toBe("Automática · x");
  });
});

describe("salud en cinco chips", () => {
  it("cada chip lleva a donde se arregla (la misma regla con la que el servidor arma su enlace)", () => {
    expect(destinoChipSalud(salud("sin_decidir", ["filas_sin_decidir"]))).toEqual({ tipo: "pestana", pestana: "aprobacion" });
    expect(destinoChipSalud(salud("meses", ["meses_descuadrados"]))).toEqual({ tipo: "pestana", pestana: "mensual" });
    expect(destinoChipSalud(salud("meses", ["meses_descuadrados", "calculo_incompleto"]))).toEqual({ tipo: "accion", accion: "recalcular" });
    expect(destinoChipSalud(salud("aprobaciones", ["crecimientos_sin_aprobar"]))).toEqual({ tipo: "pestana", pestana: "crecimientos" });
    expect(destinoChipSalud(salud("aprobaciones", ["crecimientos_cambiados", "bloqueos_nino"]))).toEqual({ tipo: "pestana", pestana: "factores" });
    expect(destinoChipSalud(salud("aprobaciones", ["metodo_viejo"]))).toEqual({ tipo: "accion", accion: "recalcular" });
    expect(destinoChipSalud(salud("mesa", ["laminas_sin_escribir"]))).toEqual({ tipo: "enlace", href: "/planificacion/mesa" });
    expect(destinoChipSalud(salud("al_dia", ["corte_atrasado"]))).toEqual({ tipo: "accion", accion: "avanzar_corte" });
    expect(destinoChipSalud(salud("al_dia", ["desactualizada"]))).toEqual({ tipo: "accion", accion: "recalcular" });
  });

  it("texto con conteo y ayuda en palabras", () => {
    expect(textoChipSalud(salud("sin_decidir", ["filas_sin_decidir"], { cuantas: 1234 }))).toBe("Filas sin decidir · 1,234");
    expect(textoChipSalud(salud("al_dia", ["corte_atrasado"]))).toBe("Al día");
    expect(ayudaChipSalud(salud("sin_decidir", ["filas_sin_decidir", "filas_bajo_vendido"]))).toBe("filas con propuesta sin decidir; filas decididas por debajo de lo ya vendido");
  });

  it("render: solo los chips que tienen algo; la mesa es enlace, el resto botón; sin nada, «nada pendiente»", () => {
    const s = html(createElement(ChipsSalud, { salud: [salud("meses", ["meses_descuadrados"], { cuantas: 3 }), salud("mesa", ["laminas_sin_escribir"], { cuantas: 2 })], calculando: false, onDestino: noop }));
    expect(s).toContain("Meses que no suman · 3");
    expect(s).toMatch(/<a [^>]*href="\/planificacion\/mesa"[^>]*>.*Láminas sin escribir · 2/);
    expect(s).toMatch(/<button type="button"[^>]*>.*Meses que no suman/);
    expect(s).toContain("tactil:min-h-11");
    expect(html(createElement(ChipsSalud, { salud: [], calculando: false, onDestino: noop }))).toContain("Salud: nada pendiente.");
    expect(html(createElement(ChipsSalud, { salud: [salud("meses", ["x"])], calculando: true, onDestino: noop }))).toContain("se revisa al terminar el cálculo");
  });

  it("fuera de Proyección (sin onDestino): cada chip es un enlace al `enlace` de la API; sin enlace, solo texto", () => {
    const s = html(
      createElement(ChipsSalud, {
        salud: [salud("sin_decidir", ["filas_sin_decidir"], { cuantas: 4, enlace: "/planificacion/proyeccion?pestana=aprobacion" }), salud("al_dia", ["corte_atrasado"])],
      })
    );
    expect(s).toMatch(/<a [^>]*href="\/planificacion\/proyeccion\?pestana=aprobacion"[^>]*>.*Filas sin decidir · 4/);
    expect(s).not.toContain("<button");
    expect(s).toMatch(/<span [^>]*>.*Al día<\/span>/);
  });

  it("una sola verdad: viva-vista reexporta el destino de salud-destino.ts y no tiene copia propia", () => {
    const v = fuente("src/lib/proyeccion/viva-vista.ts");
    expect(v).toContain('export { destinoChipSalud, enlaceDeDestino, type DestinoChip } from "./salud-destino";');
    expect(v).not.toMatch(/function destinoChipSalud/);
    const srv = fuente("src/lib/proyeccion/salud.ts");
    expect(srv).toContain("enlaceChipSalud({ grupo, codigos })");
    expect(srv).not.toMatch(/por-linea|ENLACE/);
  });
});

describe("cabecera de la viva y banda de solo lectura", () => {
  it("dice que Compras la lee, ofrece avanzar el corte, guardar foto y Fotos, y no tiene cerrar, archivar, eliminar ni copiar", () => {
    const s = html(createElement(CabeceraViva, { viva: viva(), calculando: false, ocupado: false, hoy: "2026-12-07", onAvanzarCorte: noop, onGuardarFoto: noop, onDestinoChip: noop }));
    expect(s).toContain("Proyección 2026–2027 · datos hasta set-26");
    expect(s).toContain("Compras, Huecos y la Mesa leen esta proyección.");
    expect(s).toContain("Actualizar con la venta hasta nov-26");
    expect(s).toContain("Desde la foto de nov-26: 2026 +120 u · 2027 −45 u");
    expect(s).toContain("Último cambio: hoy 20:12 · Planner P. · decisión");
    expect(s).toContain("Guardar foto");
    expect(s).toContain('href="/planificacion/proyeccion/fotos"');
    for (const no of ["Cerrar proyección", "Archivar", "Eliminar", "Copiar", "Nueva proyección"]) expect(s).not.toContain(no);
  });

  it("al día no muestra el botón de avanzar; con el cálculo incompleto avisa que Compras lee la foto", () => {
    const s = html(createElement(CabeceraViva, { viva: viva({ hasta_periodo: "2026-11-01", calculo_incompleto: true }), calculando: false, ocupado: false, hoy: "2026-12-07", onAvanzarCorte: noop, onGuardarFoto: noop, onDestinoChip: noop }));
    expect(s).not.toContain("Actualizar con la venta");
    expect(s).toContain("El último cálculo no terminó: mientras tanto Compras lee la foto de nov-26.");
  });

  it("con el cálculo incompleto y SIN foto de referencia (es_la_viva, R6) no dice que Compras lee una foto: sigue leyendo la viva", () => {
    for (const foto of [{ id: "v", nombre: "Viva", periodo: "2026-11", es_la_viva: true }, null]) {
      const s = html(createElement(CabeceraViva, { viva: viva({ calculo_incompleto: true, foto_referencia: foto }), calculando: false, ocupado: false, hoy: "2026-12-07", onAvanzarCorte: noop, onGuardarFoto: noop, onDestinoChip: noop }));
      expect(s).not.toContain("lee la foto");
      expect(s).toContain("Compras sigue leyendo esta proyección");
    }
  });

  it("banda gris: una foto dice su tipo; una del archivo anterior, que es archivada; las dos con «Volver a la viva»", () => {
    const foto = html(createElement(BandaSoloLectura, { proyeccion: proyeccion({ estado: "archivada", nombre: "Foto nov-26", foto_motivo: "mensual", hasta_periodo: "2026-09-01" }), onVolver: noop }));
    expect(foto).toContain("Foto nov-26 · Mensual · datos hasta set-26 · solo lectura");
    expect(foto).toContain("Volver a la viva");
    const vieja = html(createElement(BandaSoloLectura, { proyeccion: proyeccion({ estado: "archivada", nombre: "Vieja" }), onVolver: noop }));
    expect(vieja).toContain("Vieja · archivada (archivo anterior) · solo lectura");
  });
});

describe("errores nuevos de 07k (409 y 410)", () => {
  it("cada código tiene su salida y el mensaje es el del servidor", () => {
    expect(accionDeCodigoViva("retirada")).toBe("guardar_foto");
    expect(accionDeCodigoViva("una_sola_viva")).toBe("guardar_foto");
    expect(accionDeCodigoViva("no_se_elimina")).toBe("volver_a_la_viva");
    expect(accionDeCodigoViva("ya_al_dia")).toBe("recargar");
    expect(accionDeCodigoViva("nombre_repetido")).toBeNull();
    expect(accionDeCodigoViva(null)).toBeNull();
    const s = html(createElement(AlertaError, { error: { mensaje: "Ya no se cierra ni se archiva.", codigo: "retirada" }, onCerrar: noop, onGuardarFoto: noop }));
    expect(s).toContain("Ya no se cierra ni se archiva.");
    expect(s).toContain("Guardar foto");
    const t = html(createElement(AlertaError, { error: { mensaje: "La proyección viva y las fotos no se eliminan.", codigo: "no_se_elimina" }, onCerrar: noop, onVolverALaViva: noop }));
    expect(t).toContain("Volver a la viva");
    // Los códigos de siempre conservan su acción (archivada → actualizar pantalla).
    expect(html(createElement(AlertaError, { error: { mensaje: "Es una foto: solo lectura.", codigo: "archivada" }, onCerrar: noop, onRecargar: noop }))).toContain("Actualizar pantalla");
  });
});

describe("Flujo, Huecos y Compras: origen, bandas y sellos", () => {
  it("línea de origen con la viva, con la foto en uso y antes del paso", () => {
    expect(textoOrigenProyeccion(origen(), "2026-12-07")).toBe("Proyección 2026–2027 · datos hasta set-26 · actualizada hoy 20:12 · 2027 +640 u desde la foto de nov-26");
    expect(textoOrigenProyeccion(origen({ cambio_vs_foto_u: [] }), "2026-12-07")).toBe("Proyección 2026–2027 · datos hasta set-26 · actualizada hoy 20:12");
    expect(textoOrigenProyeccion(origen({ fuente: "foto_referencia", nombre: "Foto nov-26", motivo_foto: "calculando" }), "2026-12-07")).toBe("Foto nov-26 · foto de nov-26 · datos hasta set-26");
    expect(textoOrigenProyeccion(origen({ fuente: "cerrada_transicion", nombre: "Cierre set", foto_referencia: null }), "2026-12-07")).toBe("Proyección cerrada «Cierre set» · datos hasta set-26");
  });

  it("banda ámbar de la foto en uso y banda de meses que no suman (el comprador, sin detalle)", () => {
    expect(bandaFotoEnUso(origen())).toBeNull();
    expect(bandaFotoEnUso(origen({ fuente: "foto_referencia", motivo_foto: "calculando" }))).toBe("La proyección se está recalculando: ves la foto de nov-26.");
    expect(bandaFotoEnUso(origen({ fuente: "foto_referencia", motivo_foto: "calculo_incompleto" }))).toContain("no terminó");
    const conMeses = origen({ salud_barata: { meses_descuadrados: 2, sin_decidir: 0, corte_atrasado: false } });
    expect(bandaMesesNoSuman(conMeses, true)).toContain("2 registros de la proyección tienen meses que no suman");
    expect(bandaMesesNoSuman(conMeses, false)).toBe("Planificación tiene pendientes en la proyección.");
    expect(bandaMesesNoSuman(origen(), true)).toBeNull();
    expect(bandaMesesNoSuman({ ...conMeses, fuente: "cerrada_transicion" }, true)).toBeNull();
  });

  it("sellos por fila «Cambió» y «Sin decidir», y el filtro «Solo lo que cambió»", () => {
    expect(selloCambio(0, null)).toBeNull();
    expect(selloCambio(undefined, null)).toBeNull();
    expect(selloCambio(-300, { periodo: "2026-11" })).toEqual({ texto: "Cambió −300 u", ayuda: "La demanda del horizonte cambió −300 u desde la foto de nov-26." });
    const fila = (cambio: number | undefined, sinDecidir?: boolean) => ({ clave: String(cambio), fila: { cambio_vs_foto_u: cambio, sin_decidir: sinDecidir } }) as unknown as FilaDeLista;
    const s = html(createElement(SellosProyeccion, { fila: fila(250, true), fotoReferencia: { periodo: "2026-11" }, fuente: "viva" }));
    expect(s).toContain("Cambió +250 u");
    expect(s).toContain("Sin decidir");
    expect(s).not.toContain("<a ");
    expect(html(createElement(SellosProyeccion, { fila: fila(0), fotoReferencia: null }))).toBe("");
    expect(soloLasQueCambiaron([fila(0), fila(5), fila(undefined), fila(-1)]).map((f) => f.clave)).toEqual(["5", "-1"]);
  });
});

describe("M14: «Comparar con» incluye las fotos", () => {
  it("rotula la viva y las fotos y las separa en dos grupos sin la mostrada", () => {
    const vivaT = proyeccionTablero({ id: "v", nombre: "Proyección 2026–2027", estado: "en_trabajo", es_viva: true, usa_compras: true });
    const foto = proyeccionTablero({ id: "f1", nombre: "Aprobación 05-dic", estado: "archivada", foto_motivo: "aprobacion", foto_tomada_at: "2026-12-05T10:00:00Z", hasta_periodo: "2026-09" });
    const foto2 = proyeccionTablero({ id: "f2", nombre: "Foto nov-26", estado: "archivada", foto_motivo: "mensual", foto_tomada_at: "2026-12-01T10:00:00Z", hasta_periodo: "2026-09" });
    const vieja = proyeccionTablero({ id: "c", nombre: "Cierre set", estado: "archivada" });
    expect(etiquetaProyeccion(vivaT)).toBe("Proyección 2026–2027 · viva · usa Compras");
    expect(etiquetaProyeccion(foto)).toContain("Aprobación 05-dic · Aprobación de dirección · datos hasta");
    expect(textoCabecera(vivaT)).toMatch(/^Proyección 2026–2027 · viva · datos hasta .* · la que usa Compras$/);
    expect(textoCabecera(foto)).toMatch(/^Foto «Aprobación 05-dic» · aprobación de dirección · datos hasta .* · solo lectura$/);
    const g = gruposComparar([vivaT, foto2, foto, vieja], "v");
    expect(g.proyecciones.map((p) => p.id)).toEqual(["c"]);
    expect(g.fotos.map((p) => p.id)).toEqual(["f1", "f2"]);
  });
});

describe("07i: la referencia puede ser una foto o la viva", () => {
  const ventana = { meses: ["2026-10", "2026-11"], k_prima: "2026-11", hasta_ventana: "2026-11" } as unknown as SeguimientoApi["ventana"];
  const ref = (extra: Partial<SeguimientoApi["referencia"]>) =>
    ({ id: "r", nombre: "Foto nov-26", estado: "archivada", anio: 2026, hasta_periodo: "2026-09-01", k: 9, cerrada_at: "", cerrada_por_nombre: null, usa_compras: true, es_por_defecto: true, ...extra }) as SeguimientoApi["referencia"];

  it("contexto: foto por defecto (lo que leía Compras), otra foto, la viva y una cerrada de antes", () => {
    expect(textoContexto({ referencia: ref({ foto_motivo: "mensual" }), ventana })).toBe("Comparar contra: «Foto nov-26» (lo que Compras leía al publicarse noviembre) · comparado con la venta publicada de oct–nov 2026");
    expect(textoContexto({ referencia: ref({ foto_motivo: "manual", es_por_defecto: false }), ventana })).toContain("(guardada a mano, datos hasta set 2026)");
    expect(textoContexto({ referencia: ref({ nombre: "Proyección 2026–2027", es_viva: true, estado: "cerrada" }), ventana })).toContain("la proyección viva «Proyección 2026–2027»");
    expect(textoContexto({ referencia: ref({ nombre: "Cierre set", estado: "cerrada", cerrada_at: "2026-11-07T10:00:00Z" }), ventana })).toMatch(/^Plan: «Cierre set» \(cerrado el/);
  });

  it("selector: la foto por defecto primero, con su tipo; la viva dice que es la viva", () => {
    const op: OpcionesSeguimientoApi = {
      k_prima: "2026-11",
      por_defecto: { proyeccion_id: "f", motivo: "usa_compras" },
      elegibles: [
        { id: "c", nombre: "Cierre set", estado: "archivada", hasta_periodo: "2026-09", cerrada_at: "2026-11-07T10:00:00Z", usa_compras: false },
        { id: "f", nombre: "Foto nov-26", estado: "archivada", hasta_periodo: "2026-09", cerrada_at: "", usa_compras: true, foto_motivo: "mensual", foto_tomada_at: "2026-12-01T10:00:00Z" },
      ],
    };
    const o = opcionesReferencia(op);
    expect(o[0]).toMatchObject({ id: "f", porDefecto: true });
    expect(o[0].etiqueta).toMatch(/^Foto nov-26 · Mensual · datos hasta set 2026 · tomada el .* · lo que leía Compras$/);
    expect(o[1].etiqueta).toContain("Cierre set · archivada");
    const conViva = opcionesReferencia({ ...op, por_defecto: { proyeccion_id: "v", motivo: "usa_compras" }, elegibles: [{ id: "v", nombre: "Proyección 2026–2027", estado: "cerrada", hasta_periodo: "2026-09", cerrada_at: "", usa_compras: true, es_viva: true }] });
    expect(conViva[0].etiqueta).toBe("Proyección 2026–2027 · proyección viva · datos hasta set 2026 · la que usa Compras");
  });
});

describe("estático: el frontend de 07k", () => {
  const NUEVOS = [
    "src/app/(app)/planificacion/proyeccion/cabecera-viva.tsx",
    "src/app/(app)/planificacion/proyeccion/viva-modales.tsx",
    "src/app/(app)/planificacion/proyeccion/fotos/fotos-panel.tsx",
    "src/app/(app)/planificacion/proyeccion/fotos/page.tsx",
    "src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx",
    "src/components/compras/origen-proyeccion.tsx",
    "src/lib/proyeccion/viva-vista.ts",
  ];

  it("nada de confirm()/prompt() nativos, ni Supabase, ni fetch directo; nunca el paso a la viva ni su vuelta", () => {
    for (const f of NUEVOS) {
      const t = fuente(f);
      expect(t, f).not.toMatch(/(^|[^.\w])(confirm|prompt)\(/m);
      expect(t, f).not.toMatch(/@supabase|\bfetch\(/);
      expect(t, f).not.toMatch(/pasar_a_proyeccion_viva|revertir_paso_a_viva/);
    }
  });

  it("la página de Fotos es del mismo rol que Proyección y el panel lee por /api", () => {
    const pagina = fuente("src/app/(app)/planificacion/proyeccion/fotos/page.tsx");
    expect(pagina).toContain("perfilActual()");
    expect(pagina).toContain('puedeEditarMaestros(r.rol)) redirect("/")');
    const panel = fuente("src/app/(app)/planificacion/proyeccion/fotos/fotos-panel.tsx");
    expect(panel.startsWith('"use client"')).toBe(true);
    expect(panel).toContain('"/api/proyeccion/viva"');
    expect(panel).toContain("/api/proyeccion/fotos");
  });

  it("el panel: con viva, sin «Nueva proyección» ni selector; «Cerrar», «Archivar», «Eliminar» y «Copiar» solo sin viva; la foto se abre con ?foto=", () => {
    const p = fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx");
    expect(p).toContain('params.get("foto")');
    expect(p).toMatch(/estado\.datos && viva === null && \(\s*<Button/);
    expect(p).toContain("estado.datos && viva === null && ordenadas.length > 0");
    expect(p).toMatch(/onEliminar=\{viva === null && !proyeccion\.es_viva && !proyeccion\.foto_motivo/);
    expect(p).toMatch(/onCopiar=\{viva === null && !proyeccion\.foto_motivo/);
    // Decisión de construcción: 410 solo con viva. Antes del paso, cerrar y archivar se ofrecen y sus modales se montan; con viva, no.
    expect(p).toMatch(/onCerrar=\{viva === null && !proyeccion\.foto_motivo/);
    expect(p).toMatch(/onArchivar=\{viva === null && !proyeccion\.foto_motivo/);
    expect(p).toMatch(/dialogo\?\.tipo === "cerrar" && viva === null/);
    expect(p).toMatch(/dialogo\?\.tipo === "archivar" && viva === null/);
  });
});
