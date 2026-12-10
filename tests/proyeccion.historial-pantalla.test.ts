import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EventoApi, HistorialFilaApi, ProyeccionVivaApi } from "../src/lib/proyeccion/tipos-viva";
import type { LoteMesaApi } from "../src/lib/mesa/tipos-api";
import { BandaSoloLectura, CabeceraViva } from "../src/app/(app)/planificacion/proyeccion/cabecera-viva";
import { ListaEventos } from "../src/app/(app)/planificacion/proyeccion/historial-panel";
import { HistorialFilaVista } from "../src/app/(app)/planificacion/proyeccion/detalle-fila";
import { ChipCambio, TablaFilas } from "../src/app/(app)/planificacion/proyeccion/tabla-filas";
import {
  celdaEnFoto,
  chipCambioFila,
  enlaceLoteEnContexto,
  enlaceVerCambios,
  FILTROS_HISTORIAL,
  leerLoteUrl,
  textoEnlaceLote,
  textoEstadoCambio,
  textoMovimientoEvento,
  urlEventos,
  urlHistorialFila,
} from "../src/app/(app)/planificacion/proyeccion/vista";
import { consultaPagina, FILTROS_DEFECTO, leerFiltrosUrl } from "../src/app/(app)/planificacion/mesa/vista";
import { esEscrituraResaltada, ListaLotes } from "../src/app/(app)/planificacion/mesa/escritura-mesa";
import { filasDenim, proyeccion, registro, respuestaLineas, Y } from "./proyeccion.pantalla.fixture";

/**
 * 07k E2a, tarea A4 (frontend): R30 (chip «Cambió desde …», vista) y R32 (pantallas del Historial; el modal de deshacer de E2b se prueba en
 * `proyeccion.deshacer-pantalla.test.ts`). También la cabecera de la viva
 * (Historial, Ver cambios, tabla única de etiquetas), el detalle de fila con su sección Historial y el lote/la escritura abiertos por la URL (decisión 439).
 * Vitest en node, sin DOM: funciones puras y `renderToStaticMarkup`. Cifras inventadas.
 */

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
const fuente = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");
const noop = () => {};
const sinAsync = async () => true;
const HOY = "2026-12-09";
const LOTE = "11111111-2222-4333-8444-555555555555";
const FOTO = { id: "foto-nov", nombre: "Foto de nov-26", periodo: "2026-11" };

function evento(extra: Partial<EventoApi> = {}): EventoApi {
  return {
    id: "ev-1",
    proyeccion_id: "viva",
    tipo: "decision",
    grupo: "decisiones",
    created_at: "2026-12-09T20:12:00-05:00",
    usuario_nombre: "Javier",
    rol: "planner",
    nota: null,
    descripcion: "HOMBRE · URBANO · DENIM · RECONOCIDO 2027: 4,300 → 4,650",
    cambios: 1,
    delta_por_anio: [{ anio: 2027, delta_u: 350 }],
    rampa: null,
    lote: null,
    foto: null,
    deshace: null,
    deshecho_por: null,
    deshacible: false,
    es_rehacer: false,
    motivo_no_deshacible: null,
    texto_no_deshacible: null,
    ...extra,
  };
}

function viva(extra: Partial<ProyeccionVivaApi> = {}): ProyeccionVivaApi {
  const p = proyeccion({ estado: "en_trabajo", hasta_periodo: "2026-09-01", es_viva: true });
  return {
    ...p,
    id: "viva",
    es_viva: true,
    revision: 7,
    calculo_incompleto: false,
    salud: [],
    foto_referencia: { id: "foto-nov", nombre: "Foto nov-26", periodo: "2026-11", es_la_viva: false },
    cambios_desde_foto: [{ anio: 2026, delta_u: 120 }],
    ultimo_evento: { tipo: "paso_a_viva", usuario_nombre: "Automática", created_at: "2026-12-08T01:12:00Z" },
    k_prima: "2026-11",
    ...extra,
  };
}

describe("cabecera de la viva (§12.5.1)", () => {
  const props = { calculando: false, ocupado: false, hoy: "2026-12-07", onAvanzarCorte: noop, onGuardarFoto: noop, onDestinoChip: noop };

  it("«Historial» junto a «Guardar foto» y «Fotos»; «Ver cambios» abre Comparar con la foto de referencia, la viva, total y solo cambios", () => {
    const s = html(createElement(CabeceraViva, { ...props, viva: viva(), onHistorial: noop }));
    expect(s).toContain(">Historial</button>");
    expect(s).toContain("Ver cambios");
    expect(s).toContain('href="/planificacion/proyeccion/fotos/comparar?a=foto-nov&amp;b=viva&amp;nivel=total&amp;solo_cambios=1"');
    expect(enlaceVerCambios(viva())).toBe("/planificacion/proyeccion/fotos/comparar?a=foto-nov&b=viva&nivel=total&solo_cambios=1");
  });

  it("sin «Ver cambios» si la foto de referencia es la viva (R6) o no hay foto; sin «Historial» si no se pasa", () => {
    const esLaViva = viva({ foto_referencia: { id: "viva", nombre: "x", periodo: "2026-11", es_la_viva: true } });
    expect(enlaceVerCambios(esLaViva)).toBeNull();
    expect(enlaceVerCambios(viva({ foto_referencia: null }))).toBeNull();
    const s = html(createElement(CabeceraViva, { ...props, viva: esLaViva }));
    expect(s).not.toContain("Ver cambios");
    expect(s).not.toContain(">Historial</button>");
  });

  it("la etiqueta del último cambio sale de la tabla única (también los tipos que inserta SQL); la cabecera no tiene tabla propia", () => {
    const s = html(createElement(CabeceraViva, { ...props, viva: viva() }));
    expect(s).toContain("Último cambio: ");
    expect(s).toContain("· paso a la viva");
    const src = fuente("src/app/(app)/planificacion/proyeccion/cabecera-viva.tsx");
    expect(src).not.toMatch(/const TIPO_EVENTO/);
    expect(src).toContain("etiquetaTipoEvento(ev.tipo)");
  });

  it("una foto abierta muestra solo «Historial» (solo lectura) en su banda", () => {
    const foto = proyeccion({ foto_motivo: "mensual", estado: "archivada" } as Parameters<typeof proyeccion>[0]);
    const s = html(createElement(BandaSoloLectura, { proyeccion: foto, onVolver: noop, onHistorial: noop }));
    expect(s).toContain(">Historial</button>");
    expect(s).toContain("Volver a la viva");
    expect(s).not.toMatch(/Deshacer|Rehacer|Guardar foto/);
  });
});

describe("R32: panel Historial (lista)", () => {
  const contexto = { foto: null, proyeccion: null };

  it("una línea por evento: cuándo, quién, tipo, descripción y Δ por año", () => {
    const s = html(createElement(ListaEventos, { eventos: [evento()], hoy: HOY, contexto, viva: true }));
    expect(s).toContain("hoy 20:12");
    expect(s).toContain("Javier");
    expect(s).toContain(">decisión<");
    expect(s).toContain("HOMBRE · URBANO · DENIM · RECONOCIDO 2027: 4,300 → 4,650");
    expect(s).toContain("2027 +350 u");
  });

  it("sin `onDeshacer` (la lista de solo lectura) no hay botones de deshacer, aunque un evento llegara deshacible (ni en una foto)", () => {
    for (const ctx of [contexto, { foto: "f1", proyeccion: null }]) {
      const s = html(createElement(ListaEventos, { eventos: [evento({ deshacible: true }), evento({ id: "ev-2", tipo: "deshacer", deshacible: true, es_rehacer: true })], hoy: HOY, contexto: ctx, viva: ctx.foto === null }));
      expect(s).not.toMatch(/Deshacer<|Rehacer<|<button/);
    }
    // E2b: los botones salen de la regla pura `botonDeshacerEvento` (y del modal de §12.5.3); ningún confirm() nativo.
    expect(fuente("src/app/(app)/planificacion/proyeccion/historial-panel.tsx")).not.toMatch(/confirm\(/);
  });

  it("«Ir a su deshacer» lleva el id del lote concreto (Proyección y Mesa); en un lote, «n filas · se ve en su lote»", () => {
    const lote = evento({
      id: "ev-l",
      tipo: "lote_aprobacion",
      grupo: "lotes",
      descripcion: "Aprobación en bloque 2026",
      cambios: 1840,
      delta_por_anio: null,
      lote: { id: LOTE, tipo: "aprobacion", enlace: `/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}` },
      motivo_no_deshacible: "lote",
      texto_no_deshacible: "Se deshace desde su historial de lotes.",
    });
    const mesa = evento({ id: "ev-m", tipo: "lote_mesa", grupo: "lotes", delta_por_anio: null, cambios: 12, lote: { id: LOTE, tipo: "mesa", enlace: `/planificacion/mesa?pestana=mesa&escritura=${LOTE}` } });
    const s = html(createElement(ListaEventos, { eventos: [lote, mesa], hoy: HOY, contexto, viva: true }));
    expect(s).toContain(`href="/planificacion/proyeccion?pestana=aprobacion&amp;lote=${LOTE}"`);
    expect(s).toContain(`href="/planificacion/mesa?pestana=mesa&amp;escritura=${LOTE}"`);
    expect(s.match(/Ir a su deshacer/g)).toHaveLength(2);
    expect(s).toContain("1,840 filas · se ve en su lote");
    expect(s).toContain("Se deshace desde su historial de lotes.");
  });

  it("QA E2a H4: en el Historial de una foto (`viva = false`) un lote dice «Ver su lote», no «Ir a su deshacer»; el enlace es el mismo", () => {
    const lote = evento({
      id: "ev-l",
      tipo: "lote_aprobacion",
      grupo: "lotes",
      delta_por_anio: null,
      cambios: 10,
      lote: { id: LOTE, tipo: "aprobacion", enlace: `/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}` },
      motivo_no_deshacible: "no_es_viva",
      texto_no_deshacible: "Es de una foto: solo lectura.",
    });
    const s = html(createElement(ListaEventos, { eventos: [lote], hoy: HOY, contexto: { foto: "f1", proyeccion: null }, viva: false }));
    expect(s).toContain("Ver su lote");
    expect(s).not.toContain("Ir a su deshacer");
    expect(s).toContain(`href="/planificacion/proyeccion?pestana=aprobacion&amp;lote=${LOTE}&amp;foto=f1"`);
    expect(textoEnlaceLote(true)).toBe("Ir a su deshacer");
    expect(textoEnlaceLote(false)).toBe("Ver su lote");
    expect(fuente("src/app/(app)/planificacion/proyeccion/historial-panel.tsx")).toContain("viva={primera.datos.viva}");
  });

  it("con una foto abierta, el enlace a Proyección conserva la foto; el de la Mesa no cambia", () => {
    const e = `/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}`;
    expect(enlaceLoteEnContexto(e, { foto: "f1", proyeccion: null })).toBe(`/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}&foto=f1`);
    expect(enlaceLoteEnContexto(e, { foto: null, proyeccion: "p1" })).toBe(`/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}&proyeccion=p1`);
    expect(enlaceLoteEnContexto(e, { foto: null, proyeccion: null })).toBe(e);
    const m = `/planificacion/mesa?pestana=mesa&escritura=${LOTE}`;
    expect(enlaceLoteEnContexto(m, { foto: "f1", proyeccion: null })).toBe(m);
  });

  it("rampa de una decisión de tienda (decisión 438), la frase del porqué en gris y la nota", () => {
    const s = html(
      createElement(ListaEventos, {
        eventos: [
          evento({
            tipo: "decision_tienda",
            descripcion: "Tienda T01 2026: total 1,200 → 1,000",
            rampa: { antes: [0.7, 0.85, 1], despues: [1, 1, 1] },
            motivo_no_deshacible: "rampa",
            texto_no_deshacible: "Cambió la rampa de la tienda: se corrige a mano en Tiendas.",
            nota: "Apertura confirmada",
          }),
        ],
        hoy: HOY,
        contexto,
        viva: true,
      })
    );
    expect(s).toContain("Rampa 0.7 · 0.85 · 1 → 1 · 1 · 1");
    expect(s).toContain("Cambió la rampa de la tienda: se corrige a mano en Tiendas.");
    expect(s).toContain("Nota: Apertura confirmada");
    expect(s).toContain(">decisión de tienda<");
  });

  it("vacío: «Todavía no hay cambios registrados en esta proyección.»", () => {
    expect(html(createElement(ListaEventos, { eventos: [], hoy: HOY, contexto, viva: true }))).toContain("Todavía no hay cambios registrados en esta proyección.");
  });

  it("filtro Todos · Decisiones · Lotes · Cálculo · Fotos y las URL de la API (grupo y cursor)", () => {
    expect(FILTROS_HISTORIAL.map((f) => f.label)).toEqual(["Todos", "Decisiones", "Lotes", "Cálculo", "Fotos"]);
    expect(urlEventos("p1", "todos")).toBe("/api/proyeccion/proyecciones/p1/eventos");
    expect(urlEventos("p1", "lotes", "2026-12-09T15:00:00Z|abc")).toBe("/api/proyeccion/proyecciones/p1/eventos?grupo=lotes&cursor=2026-12-09T15%3A00%3A00Z%7Cabc");
    expect(urlHistorialFila("p1", "f1")).toBe("/api/proyeccion/proyecciones/p1/filas/f1/historial");
  });

  it("textoMovimientoEvento: sin años en cero; null sin nada que decir", () => {
    expect(textoMovimientoEvento({ cambios: 2, delta_por_anio: [{ anio: 2026, delta_u: 0 }, { anio: 2027, delta_u: -120 }], lote: null })).toBe("2027 −120 u");
    expect(textoMovimientoEvento({ cambios: 0, delta_por_anio: [], lote: null })).toBeNull();
    expect(textoMovimientoEvento({ cambios: 1, delta_por_anio: null, lote: { id: LOTE, tipo: "mesa", enlace: "/x" } })).toBe("1 fila · se ve en su lote");
  });

  it("el panel usa el Modal del kit (max-w-3xl), «Mostrar más», «Reintentar» y ningún confirm()", () => {
    const src = fuente("src/app/(app)/planificacion/proyeccion/historial-panel.tsx");
    expect(src).toContain('ancho="max-w-3xl"');
    expect(src).toContain("Mostrar más");
    expect(src).toContain("Reintentar");
    expect(src).toContain("<Chips<FiltroHistorial>");
  });
});

describe("detalle de la fila: sección Historial (§12.5.4)", () => {
  const cambio = (id: string, objetivo: "registro" | "total_tienda", anio: number) => ({
    id,
    evento: { id: "ev", tipo: "decision" as const, usuario_nombre: "Javier", deshacible: false, es_rehacer: false },
    objetivo,
    anio,
    created_at: "2026-12-09T20:12:00-05:00",
    antes: { decidido: null, origen: null, vigente: 4100, nota: null, crecimiento_pct: null, decidido_por_nombre: null },
    despues: { decidido: 4650, origen: "manual" as const, vigente: 4650, nota: "Sube por la campaña", crecimiento_pct: null, decidido_por_nombre: "Javier" },
    es_ultimo: true,
  });
  const historial: HistorialFilaApi = {
    fila: { id: "f1", clave: "k", nombre: "RECONOCIDO", tienda: { id: "t1", codigo: "T01" } },
    cambios: [cambio("c1", "registro", 2027), { ...cambio("c2", "registro", 2026), evento: null }],
    cambios_tienda: [cambio("c3", "total_tienda", 2027)],
    en_fotos: [
      { foto_id: "fa", nombre: "Foto de nov-26", tipo: "mensual", meses_referencia: ["2026-11"], foto_tomada_at: "2026-12-03T08:00:00-05:00", por_anio: [{ anio: 2026, vigente: 4300, decidido: 4300, origen: "propuesta" }] },
      { foto_id: "fb", nombre: "Antes de la reunión", tipo: "manual", meses_referencia: [], foto_tomada_at: "2026-11-20T08:00:00-05:00", por_anio: [] },
    ],
  };
  const s = html(createElement(HistorialFilaVista, { historial, anioEnCurso: 2026, hoy: HOY }));

  it("cada cambio con cuándo, quién, tipo, año, antes → después (vigente y cómo) y nota; un camino sin evento lo dice", () => {
    expect(s).toContain("hoy 20:12");
    expect(s).toContain(">decisión<");
    expect(s).toContain("4,100 · Sin decidir");
    expect(s).toContain("4,650 · A mano");
    expect(s).toContain("Sube por la campaña");
    expect(s).toContain("sin evento");
    expect(textoEstadoCambio({ vigente: 4300, decidido: 4300, origen: "propuesta" })).toBe("4,300 · Propuesta aceptada");
  });

  it("los del total de su tienda, aparte; «En las fotos» con «no estaba»; sin botón de deshacer en E2a", () => {
    expect(s).toContain("Total de la tienda T01");
    expect(s).toContain("En las fotos");
    expect(s).toContain("4,300 · Propuesta aceptada");
    expect(s).toContain("no estaba");
    expect(s).toContain("Guardada a mano");
    expect(s).not.toMatch(/Deshacer|Rehacer/);
    // Tabla grande con encabezado fijo (contrato §8.1 de UX 5).
    expect(s).toContain("Cambios de la fila (desplazable)");
    expect(celdaEnFoto({ por_anio: [{ anio: 2026, vigente: 10, decidido: null, origen: null }] }, 2027)).toBe("—");
  });
});

describe("R30: chip «Cambió desde …» en Por línea (vista)", () => {
  const foto = { periodo: "2026-11" };

  it("cambió: el chip y una línea por año que cambió (antes → hoy con Δ)", () => {
    const c = chipCambioFila([registro(Y, { vigente: 4650, vigente_foto: 4300 }), registro(Y + 1, { vigente: 5000, vigente_foto: 5000 })], foto);
    expect(c).toEqual({ tipo: "cambio", texto: "Cambió desde nov-26", lineas: ["2026 · nov-26: 4,300 → hoy 4,650 (+350 u)"] });
  });

  it("clave nueva (vigente_foto null en todos): «Nueva desde nov-26»; un año que no estaba, lo dice", () => {
    expect(chipCambioFila([registro(Y, { vigente: 100, vigente_foto: null }), registro(Y + 1, { vigente: 200, vigente_foto: null })], foto)?.texto).toBe("Nueva desde nov-26");
    const c = chipCambioFila([registro(Y, { vigente: 100, vigente_foto: 100 }), registro(Y + 1, { vigente: 200, vigente_foto: null })], foto);
    expect(c?.lineas).toEqual(["2027 · no estaba en nov-26 → hoy 200"]);
  });

  it("sin foto, sin vigente_foto (foto = viva) o sin cambio (redondeado): nada", () => {
    expect(chipCambioFila([registro(Y, { vigente: 4650, vigente_foto: 4300 })], null)).toBeNull();
    expect(chipCambioFila([registro(Y, { vigente: 4650 })], foto)).toBeNull();
    expect(chipCambioFila([registro(Y, { vigente: 4650.2, vigente_foto: 4649.8 })], foto)).toBeNull();
  });

  it("dentro de la th fija de Por línea, en el div CLASE_NOMBRE_FILA, con Ayuda (popover por clic), sin title", () => {
    const filas = filasDenim().map((f, i) => (i === 0 ? { ...f, anios: f.anios.map((a) => (a.anio === Y ? { ...a, vigente_foto: (a.vigente ?? 0) - 350 } : { ...a, vigente_foto: a.vigente })) } : { ...f, anios: f.anios.map((a) => ({ ...a, vigente_foto: a.vigente })) }));
    const datos = respuestaLineas({ filas, foto_comparacion: { id: "foto-nov", nombre: "Foto de nov-26", periodo: "2026-11" } });
    const s = html(createElement(TablaFilas, { filas: datos.filas, lineas: datos, secciones: [], anioEnCurso: Y, bloqueada: false, ocupado: false, filaSeleccionada: null, onSeleccionar: noop, onDecidir: sinAsync, onCsv: noop }));
    expect(s.match(/Cambió desde nov-26/g)?.length).toBeGreaterThanOrEqual(1);
    const i = s.indexOf("Cambió desde nov-26");
    const th = s.slice(s.lastIndexOf("<th", i), i);
    expect(th).toContain('scope="row"');
    expect(th).toContain("flex max-w-40 md:max-w-72 flex-wrap items-center gap-2");
    const boton = s.slice(s.lastIndexOf("<button", i), i);
    expect(boton).toContain("popoverTarget=");
    expect(boton).not.toContain("title=");
    expect(s).toContain('popover="auto"');
    expect(s).toContain("(+350 u)");
    // Una sola fila cambió: un solo chip (el texto sale dos veces: en el chip y en el título de su recuadro). UX 7: el encabezado «Crec.» también
    // es una `Ayuda`, así que se cuentan solo los recuadros del chip.
    expect(s.match(/popover="auto"[^>]*><p class="font-medium">Cambió desde nov-26</g)).toHaveLength(1);
  });

  it("sin foto_comparacion la tabla no pinta chips", () => {
    const datos = respuestaLineas({ foto_comparacion: null });
    const s = html(createElement(TablaFilas, { filas: datos.filas, lineas: datos, secciones: [], anioEnCurso: Y, bloqueada: false, ocupado: false, filaSeleccionada: null, onSeleccionar: noop, onDecidir: sinAsync, onCsv: noop }));
    expect(s).not.toMatch(/desde nov-26/);
    expect(html(createElement(ChipCambio, { registros: [registro(Y, { vigente_foto: null })], foto: FOTO }))).toContain("Nueva desde nov-26");
  });
});

describe("decisión 439: el lote y la escritura por la URL", () => {
  it("Proyección: `?lote=` solo con un uuid", () => {
    expect(leerLoteUrl(new URLSearchParams(`lote=${LOTE}`))).toBe(LOTE);
    for (const malo of ["x", "", `${LOTE},1`, "1 or 1=1"]) expect(leerLoteUrl(new URLSearchParams({ lote: malo }))).toBeNull();
    expect(leerLoteUrl(new URLSearchParams(""))).toBeNull();
    // La pestaña Aprobación lo pasa al historial de lotes, que lo abre en «Ver lote» (y lo lee por id si no está en la página).
    expect(fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx")).toContain("loteUrl={loteUrl}");
    const h = fuente("src/app/(app)/planificacion/proyeccion/historial-lotes.tsx");
    expect(h).toContain("const abierto = verId ?? (revertir === null ? loteUrl : null);");
    expect(h).toContain("if (silencioso && lote === null && lectura.error !== null) return null;");
  });

  it("Mesa: `?escritura=` solo con un uuid y se conserva en la URL", () => {
    expect(leerFiltrosUrl(new URLSearchParams(`pestana=mesa&escritura=${LOTE}`)).escritura).toBe(LOTE);
    expect(leerFiltrosUrl(new URLSearchParams("escritura=nope")).escritura).toBeNull();
    expect(consultaPagina({ ...FILTROS_DEFECTO, escritura: LOTE })).toBe(`escritura=${LOTE}`);
    expect(consultaPagina(FILTROS_DEFECTO)).toBe("");
  });

  it("Mesa: el historial resalta la escritura que contiene ese lote (y solo esa)", () => {
    const lote = (id: string, confirmacion: string): LoteMesaApi => ({ id, tipo: "mesa", deshace_lote_id: null, deshecho: false, confirmacion_id: confirmacion, created_at: "2026-12-09T15:00:00Z", usuario_nombre: "Javier", anio: 2026, resumen: {}, laminas: [] });
    const lotes = [lote(LOTE, "c1"), lote("22222222-2222-4333-8444-555555555555", "c2")];
    const s = html(createElement(ListaLotes, { lotes, titulos: {}, ocupado: false, onDeshacer: noop, resaltada: LOTE }));
    expect(s.match(/aria-current="true"/g)).toHaveLength(1);
    expect(s).toContain("La que buscabas");
    expect(html(createElement(ListaLotes, { lotes, titulos: {}, ocupado: false, onDeshacer: noop, resaltada: null }))).not.toContain("aria-current");
    expect(esEscrituraResaltada({ lotes: [lotes[0]] }, LOTE)).toBe(true);
    expect(esEscrituraResaltada({ lotes: [lotes[1]] }, LOTE)).toBe(false);
    expect(esEscrituraResaltada({ lotes: [lotes[0]] }, null)).toBe(false);
  });
});
