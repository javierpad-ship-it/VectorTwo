import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CambioApi, EstadoDecisionApi, EventoApi, HistorialFilaApi, NoRestaurableApi, ResultadoDeshacerApi, SimulacionDeshacerApi, UnidadDeshacerApi } from "../src/lib/proyeccion/tipos-viva";
import { ESTADO_INICIAL_DESHACER, VistaDeshacerModal, type EstadoDeshacer } from "../src/app/(app)/planificacion/proyeccion/deshacer-modal";
import { ListaEventos } from "../src/app/(app)/planificacion/proyeccion/historial-panel";
import { HistorialFilaVista } from "../src/app/(app)/planificacion/proyeccion/detalle-fila";
import { esEnlaceInterno } from "../src/lib/seguridad/enlaces";
import {
  accionErrorDeshacer,
  avisoTrasResimularDeshacer,
  botonDeshacerEvento,
  cambiosConDeshacer,
  cuerpoDeshacer,
  decisionesQueSeRestauran,
  enlaceLoteDeError,
  enlaceLoteEnContexto,
  esInformativoDeshacer,
  eventoDeCambio,
  lineasUnidadDeshacer,
  MAX_NOTA_DESHACER,
  puedeConfirmarDeshacer,
  quienCuandoNoRestaurable,
  TEXTO_DEMASIADO_GRANDE,
  TEXTO_NADA_QUE_DESHACER,
  textoCambioMientrasMirabas,
  textoDeltaDeshacer,
  textoDeshechoPor,
  textoEstadoDeshacer,
  textoListoDeshacer,
  textoResumenDeshecho,
  tituloNoRestaurables,
  tituloRestaurables,
  urlDeshacer,
  verboDeshacer,
} from "../src/app/(app)/planificacion/proyeccion/vista";

/**
 * 07k E2b, tarea B3 (frontend): R32 (modal) y las pantallas del Deshacer y Rehacer (§12.5.2 a §12.5.4): el modal en cada estado (cargando, vista previa
 * con restaurables y no restaurables, cero restaurables, enviando, cada error, repetida), los botones y la insignia del Historial y el botón del último
 * cambio en el detalle de fila. Vitest en node, sin DOM: lógica pura y `renderToStaticMarkup`. Cifras inventadas.
 */

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
const fuente = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");
const noop = () => {};
const HOY = "2026-12-09";
const LOTE = "11111111-2222-4333-8444-555555555555";
const HUELLA = "a".repeat(64);

/** La etiqueta de apertura del `<button>` (o `<a>`) que contiene `texto`. */
function etiquetaDe(s: string, texto: string, tag: "button" | "a" = "button"): string {
  const i = s.indexOf(`>${texto}</${tag}>`);
  expect(i, `no aparece el ${tag} «${texto}»`).toBeGreaterThanOrEqual(0);
  return s.slice(s.lastIndexOf(`<${tag}`, i), i + 1);
}
const deshabilitado = (etiqueta: string) => /\sdisabled=""/.test(etiqueta);

const estadoDe = (e: Partial<EstadoDecisionApi>): EstadoDecisionApi => ({ decidido: null, origen: null, vigente: null, nota: null, crecimiento_pct: null, decidido_por_nombre: null, ...e });
const manual = (n: number, por = "Javier") => estadoDe({ decidido: n, origen: "manual", vigente: n, decidido_por_nombre: por });
const sinDecidir = (propuesta: number) => estadoDe({ vigente: propuesta });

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
    deshacible: true,
    es_rehacer: false,
    motivo_no_deshacible: null,
    texto_no_deshacible: null,
    ...extra,
  };
}

const BASE: UnidadDeshacerApi = {
  forma: "base",
  clave: "k-denim",
  tienda_id: null,
  anio: 2027,
  nombre: "HOMBRE · URBANO · DENIM · RECONOCIDO · 2027",
  registros: [{ fila_anio_id: "r1", nombre: "HOMBRE · URBANO · DENIM · RECONOCIDO", ahora: manual(4650), vuelve_a: sinDecidir(4100) }],
  total_tienda: null,
  reescala_filas: 0,
};
const REESCALAR: UnidadDeshacerApi = {
  forma: "reescalar",
  clave: null,
  tienda_id: "t1",
  anio: 2026,
  nombre: "Tienda T01 · 2026",
  registros: [{ fila_anio_id: "r2", nombre: "DENIM · RECONOCIDO", ahora: manual(300), vuelve_a: manual(250, "Ana") }],
  total_tienda: { ahora: manual(1000), vuelve_a: manual(1200, "Ana") },
  reescala_filas: 4,
};
const MOVER: UnidadDeshacerApi = {
  forma: "mover",
  clave: null,
  tienda_id: "t2",
  anio: 2026,
  nombre: "Tienda T02 · 2026",
  registros: [{ fila_anio_id: "r3", nombre: "POLO · BÁSICO", ahora: manual(180), vuelve_a: manual(150) }],
  total_tienda: { ahora: manual(1230), vuelve_a: manual(1200) },
  reescala_filas: 0,
};
const NO_REST: NoRestaurableApi = {
  objetivo: "registro",
  clave: "k-polo",
  tienda_id: null,
  anio: 2027,
  nombre: "MUJER · POLO · BÁSICO · 2027",
  motivo: "cambiado_despues",
  texto: "Cambió después: lo cambió Ana el 9 dic., 21:00.",
  por: "Ana",
  cuando: "2026-12-09T21:00:00-05:00",
};
const NO_REST_SIN_NOMBRE: NoRestaurableApi = { ...NO_REST, clave: "k-otra", nombre: "MUJER · OTRA · 2027", texto: "Su decisión ya no es la que dejó este cambio.", por: "Luis", cuando: "2026-12-08T10:00:00-05:00" };

function simulacion(extra: Partial<SimulacionDeshacerApi> = {}): SimulacionDeshacerApi {
  return {
    evento: evento(),
    es_rehacer: false,
    restaurables: [BASE, REESCALAR],
    no_restaurables: [NO_REST],
    resumen: { registros: 2, tiendas: 1, delta_por_anio: [{ anio: 2026, delta_u: 200 }, { anio: 2027, delta_u: -550 }] },
    huella: HUELLA,
    demasiado_grande: false,
    ...extra,
  };
}

function modal(estado: Partial<EstadoDeshacer>, esRehacer = false, nota = ""): string {
  return html(
    createElement(VistaDeshacerModal, {
      estado: { ...ESTADO_INICIAL_DESHACER, simulando: false, ...estado },
      esRehacer,
      hoy: HOY,
      nota,
      onNota: noop,
      onConfirmar: noop,
      onVolverASimular: noop,
      onCerrar: noop,
      onIrALote: noop,
    })
  );
}

const errorConfirmar = (codigo: string | null, mensaje: string, detalle: Record<string, unknown> | null = null): Partial<EstadoDeshacer> => ({ sim: simulacion(), error: { de: "confirmar", e: { mensaje, codigo, detalle } } });

describe("modal Deshacer (§12.5.3): estados", () => {
  it("cargando: «Mirando qué se puede deshacer…» como estado anunciado y el botón deshabilitado", () => {
    const s = modal({ simulando: true });
    expect(s).toContain('role="status"');
    expect(s).toContain("Mirando qué se puede deshacer…");
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(true);
    expect(s).not.toContain("<textarea");
    // Mientras simula sí se puede cerrar (solo lee).
    expect(deshabilitado(etiquetaDe(s.replace(/>×</, ">X<"), "X"))).toBe(false);
  });

  it("vista previa: «Se restauran n decisiones», ahora → vuelve a (con «sin decidir (propuesta de hoy: …)»), reescalado, no restaurables con motivo y quién, Δ por año y nota", () => {
    const s = modal({ sim: simulacion({ no_restaurables: [NO_REST, NO_REST_SIN_NOMBRE] }) });
    expect(s).toContain("Deshacer este cambio");
    expect(s).toContain("HOMBRE · URBANO · DENIM · RECONOCIDO 2027: 4,300 → 4,650");
    expect(s).toContain("Se restauran 3 decisiones");
    expect(s).toContain("HOMBRE · URBANO · DENIM · RECONOCIDO · 2027");
    expect(s).toContain("4,650 · A mano");
    expect(s).toContain("sin decidir (propuesta de hoy: 4,100)");
    expect(s).toContain("Tienda T01 · 2026");
    expect(s).toContain("Total de la tienda: ");
    expect(s).toContain("y se reescalan 4 filas de la tienda");
    expect(s).toContain("No se pueden restaurar 2");
    expect(s).toContain("Cambió después: lo cambió Ana el 9 dic., 21:00.");
    expect(s).toContain("Su decisión ya no es la que dejó este cambio.");
    expect(s).toContain("Lo dejó así Luis · ayer 10:00");
    // Ana ya está en la frase del servidor: no se repite.
    expect(s).not.toContain("Lo dejó así Ana");
    expect(s).toContain("2026 +200 u · 2027 −550 u");
    expect(s).toContain("Nota (opcional)");
    expect(s).toContain(`maxLength="${MAX_NOTA_DESHACER}"`);
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(false);
    expect(s).not.toContain(TEXTO_NADA_QUE_DESHACER);
  });

  it("forma «mover»: el total de la tienda vuelve a su cifra y las demás filas no cambian", () => {
    const s = modal({ sim: simulacion({ restaurables: [MOVER], no_restaurables: [] }) });
    expect(s).toContain("el total de la tienda vuelve a 1,200; las demás filas no cambian");
    expect(s).toContain("POLO · BÁSICO: ");
    expect(s).not.toContain("No se puede");
  });

  it("cero restaurables: «Nada que deshacer: todo cambió después», el botón deshabilitado y sin nota", () => {
    const s = modal({ sim: simulacion({ restaurables: [], resumen: { registros: 0, tiendas: 0, delta_por_anio: [] } }) });
    expect(s).toContain(TEXTO_NADA_QUE_DESHACER);
    expect(s).toContain("No se puede restaurar 1");
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(true);
    expect(s).not.toContain("<textarea");
    expect(s).not.toContain("Se restaura");
  });

  it("R32: mientras envía el modal no se cierra (la × y Cancelar deshabilitados) y el botón evita el doble envío", () => {
    const s = modal({ sim: simulacion(), enviando: true }, false, "Me equivoqué de fila");
    expect(deshabilitado(etiquetaDe(s, "×"))).toBe(true);
    expect(deshabilitado(etiquetaDe(s, "Cancelar"))).toBe(true);
    expect(deshabilitado(etiquetaDe(s, "Deshaciendo…"))).toBe(true);
    expect(s).toContain("Me equivoqué de fila");
    expect(puedeConfirmarDeshacer(simulacion(), true)).toBe(false);
    const src = fuente("src/app/(app)/planificacion/proyeccion/deshacer-modal.tsx");
    expect(src).toContain("cerrable={!enviando}");
    expect(src).toContain("enviando.current");
  });

  it("listo (también con repetida): «Listo: se deshizo…», el resumen y, si fue un reintento, que no se escribió dos veces", () => {
    const resultado: ResultadoDeshacerApi = { evento: evento({ id: "ev-d", tipo: "deshacer" }), deshecho: evento({ deshacible: false }), resumen: { registros: 2, tiendas: 1, delta_por_anio: [{ anio: 2027, delta_u: -350 }] }, repetida: false };
    const s = modal({ sim: simulacion(), resultado });
    expect(s).toContain("Listo: se deshizo. El Flujo y las compras ya leen estas cifras.");
    expect(s).toContain("Volvieron 2 registros y 1 total de tienda · 2027 −350 u");
    expect(s).not.toContain("intento anterior");
    expect(s).toContain('role="status"');
    const r = modal({ sim: simulacion(), resultado: { ...resultado, repetida: true } });
    expect(r).toContain("Listo: se deshizo.");
    expect(r).toContain("Ya se había guardado en tu intento anterior: no se escribió dos veces.");
  });

  it("Rehacer: título, botón y textos con «rehacer»", () => {
    const s = modal({ sim: simulacion({ es_rehacer: true, evento: evento({ tipo: "deshacer" }) }) }, true);
    expect(s).toContain("Rehacer este cambio");
    expect(etiquetaDe(s, "Rehacer")).toContain("<button");
    expect(modal({ simulando: true }, true)).toContain("Mirando qué se puede rehacer…");
    expect(textoListoDeshacer(true)).toBe("Listo: se rehízo. El Flujo y las compras ya leen estas cifras.");
  });

  it("sin `title` ni confirm() nativo; usa el Modal del kit", () => {
    for (const s of [modal({ simulando: true }), modal({ sim: simulacion() }), modal(errorConfirmar("operacion_cruzada", "x"))]) expect(s).not.toMatch(/\stitle=/);
    const src = fuente("src/app/(app)/planificacion/proyeccion/deshacer-modal.tsx");
    expect(src).toContain('from "@/components/ui/modal"');
    expect(src).not.toMatch(/\bconfirm\(|title=/);
  });
});

describe("modal Deshacer: cada error", () => {
  it("vista_previa_vieja y datos_cambiaron: vuelve a simular solo y lo explica, con «Volver a simular»", () => {
    const aviso = "La proyección cambió mientras mirabas: esta es la vista previa de ahora.";
    const s = modal({ sim: simulacion(), aviso });
    expect(s).toContain(aviso);
    expect(etiquetaDe(s, "Volver a simular")).toContain("<button");
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(false);
    for (const c of ["vista_previa_vieja", "datos_cambiaron"]) expect(accionErrorDeshacer(c, true)).toEqual({ accion: "resimular", auto: true, refrescar: false, bloquea: false });
  });

  it("operacion_cruzada: el mensaje y «Reintentar» (no escribió nada)", () => {
    const s = modal(errorConfirmar("operacion_cruzada", "Otra operación se cruzó con el deshacer. No cambió nada: vuelve a intentarlo."));
    expect(s).toContain('role="alert"');
    expect(s).toContain("Otra operación se cruzó con el deshacer.");
    expect(deshabilitado(etiquetaDe(s, "Reintentar"))).toBe(false);
    expect(s).not.toContain("Volver a simular");
  });

  it("sin conexión al confirmar: «Reintentar» con la misma huella (si el primero escribió, llega `repetida`)", () => {
    const s = modal(errorConfirmar("sin_conexion", "No hay conexión."));
    expect(etiquetaDe(s, "Reintentar")).toContain("<button");
    expect(accionErrorDeshacer(null, true).accion).toBe("reintentar");
    expect(accionErrorDeshacer(null, false).accion).toBe("resimular");
  });

  it("Seguridad H2: 429 demasiadas_solicitudes muestra la frase del servidor, sin repetir solo ni bloquear el botón", () => {
    const m = "Has hecho demasiadas solicitudes de deshacer en poco tiempo. Espera 20 segundos y vuelve a intentarlo.";
    for (const alConfirmar of [true, false]) {
      const a = accionErrorDeshacer("demasiadas_solicitudes", alConfirmar);
      expect(a.auto).toBe(false);
      expect(a.bloquea).toBe(false);
    }
    const c = modal(errorConfirmar("demasiadas_solicitudes", m));
    expect(c).toContain(m);
    expect(deshabilitado(etiquetaDe(c, "Reintentar"))).toBe(false);
    const s = modal({ simulando: false, sim: null, error: { de: "simular", e: { mensaje: m, codigo: "demasiadas_solicitudes", detalle: null } } });
    expect(s).toContain(`No se pudo ver qué se puede deshacer: ${m}`);
    expect(etiquetaDe(s, "Volver a simular")).toContain("<button");
  });

  it("perfil_no_valido: el mensaje, sin acción", () => {
    const m = "Tu usuario no puede deshacer (perfil inactivo o sin rol). Pide a un admin que lo revise.";
    const s = modal(errorConfirmar("perfil_no_valido", m));
    expect(s).toContain(m);
    expect(s).not.toMatch(/>Reintentar<|>Volver a simular<|Ir a su deshacer/);
  });

  it("usar_deshacer_del_lote: «Ir a su deshacer» con el enlace al lote concreto", () => {
    const enlace = `/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}`;
    const s = modal(errorConfirmar("usar_deshacer_del_lote", "Se deshace desde su historial de lotes.", { enlace, lote: { id: LOTE } }));
    expect(etiquetaDe(s, "Ir a su deshacer", "a")).toContain(`href="/planificacion/proyeccion?pestana=aprobacion&amp;lote=${LOTE}"`);
    // Sin enlace válido, no hay enlace.
    expect(modal(errorConfirmar("usar_deshacer_del_lote", "x", { enlace: "https://otro.sitio" }))).not.toContain("Ir a su deshacer");
  });

  it("ya_deshecho: el mensaje del servidor (quién y cuándo) y el historial se relee", () => {
    const s = modal(errorConfirmar("ya_deshecho", "Este cambio ya se deshizo el 5-dic por Ana. Recarga el historial.", { deshecho_por: { id: "x", usuario_nombre: "Ana", created_at: "2026-12-05T10:00:00Z" } }));
    expect(s).toContain("Este cambio ya se deshizo el 5-dic por Ana.");
    expect(accionErrorDeshacer("ya_deshecho", true)).toEqual({ accion: "ninguna", auto: false, refrescar: true, bloquea: true });
  });

  it("al simular: el error con «Volver a simular» (calculo_en_curso, 500) o sin acción (no_es_viva, no_deshacible, nada_que_deshacer, evento_no_encontrado)", () => {
    const s = modal({ error: { de: "simular", e: { mensaje: "La proyección se está calculando. Espera a que termine y vuelve a intentarlo.", codigo: "calculo_en_curso" } } });
    expect(s).toContain("No se pudo ver qué se puede deshacer: La proyección se está calculando.");
    expect(etiquetaDe(s, "Volver a simular")).toContain("<button");
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(true);
    for (const c of ["no_es_viva", "no_deshacible", "nada_que_deshacer", "evento_no_encontrado"]) {
      const t = modal({ error: { de: "simular", e: { mensaje: `Mensaje de ${c}`, codigo: c } } });
      expect(t).toContain(`Mensaje de ${c}`);
      expect(t).not.toMatch(/>Reintentar<|>Volver a simular</);
    }
  });

  it("la tabla completa de códigos (CodigoDeshacer)", () => {
    const tabla: Record<string, string> = {
      evento_no_encontrado: "ninguna",
      perfil_no_valido: "ninguna",
      no_es_viva: "ninguna",
      no_deshacible: "ninguna",
      usar_deshacer_del_lote: "ir_al_lote",
      ya_deshecho: "ninguna",
      nada_que_deshacer: "resimular",
      demasiado_grande: "ninguna",
      calculo_en_curso: "resimular",
      vista_previa_vieja: "resimular",
      datos_cambiaron: "resimular",
      operacion_cruzada: "reintentar",
      payload_invalido: "resimular",
      meses_descuadrados: "resimular",
      tienda_descuadrada: "resimular",
    };
    for (const [c, a] of Object.entries(tabla)) expect(accionErrorDeshacer(c, true).accion, c).toBe(a);
    expect(accionErrorDeshacer("operacion_cruzada", false).accion).toBe("resimular");
    expect(enlaceLoteDeError({ enlace: "/planificacion/mesa?pestana=mesa&escritura=x" })).toBe("/planificacion/mesa?pestana=mesa&escritura=x");
    for (const malo of [null, {}, { enlace: 3 }, { enlace: "//evil" }, { enlace: "javascript:x" }]) expect(enlaceLoteDeError(malo)).toBeNull();
  });
});

describe("lógica pura del deshacer", () => {
  it("url y cuerpo: simular sin huella ni nota; confirmar con la huella y la nota recortada (≤ 300), sin nota vacía", () => {
    expect(urlDeshacer("ev-1")).toBe("/api/proyeccion/eventos/ev-1/deshacer");
    expect(cuerpoDeshacer(true, HUELLA, "x")).toEqual({ simular: true });
    expect(cuerpoDeshacer(false, HUELLA, "  ")).toEqual({ simular: false, huella: HUELLA });
    expect(cuerpoDeshacer(false, HUELLA, " por error ")).toEqual({ simular: false, huella: HUELLA, nota: "por error" });
    expect(cuerpoDeshacer(false, HUELLA, "x".repeat(400)).nota).toHaveLength(MAX_NOTA_DESHACER);
  });

  it("textos de la vista previa", () => {
    expect(verboDeshacer(false)).toBe("Deshacer");
    expect(textoEstadoDeshacer(sinDecidir(4100))).toBe("sin decidir (propuesta de hoy: 4,100)");
    expect(textoEstadoDeshacer(estadoDe({}))).toBe("sin decidir");
    expect(textoEstadoDeshacer(manual(4300))).toBe("4,300 · A mano");
    expect(textoEstadoDeshacer(estadoDe({ decidido: 10, origen: "propuesta", vigente: 10 }))).toBe("10 · Propuesta aceptada");
    expect(lineasUnidadDeshacer(BASE)).toEqual({ lineas: [{ etiqueta: null, ahora: "4,650 · A mano", vuelve: "sin decidir (propuesta de hoy: 4,100)" }], extra: null });
    expect(lineasUnidadDeshacer({ ...REESCALAR, reescala_filas: 1 }).extra).toBe("y se reescala 1 fila de la tienda");
    expect(lineasUnidadDeshacer({ ...REESCALAR, reescala_filas: 0 }).extra).toBeNull();
    expect(lineasUnidadDeshacer({ ...REESCALAR, forma: "fila_tienda", total_tienda: null, reescala_filas: 0 }).lineas.map((l) => l.etiqueta)).toEqual(["DENIM · RECONOCIDO"]);
    expect(decisionesQueSeRestauran([BASE, REESCALAR, MOVER])).toBe(5);
    expect(tituloRestaurables(1)).toBe("Se restaura 1 decisión");
    expect(tituloNoRestaurables(1)).toBe("No se puede restaurar 1");
    expect(tituloNoRestaurables(3)).toBe("No se pueden restaurar 3");
    expect(textoDeltaDeshacer([{ anio: 2026, delta_u: 0.2 }])).toBe("Los totales no cambian");
    expect(textoDeltaDeshacer([])).toBe("Los totales no cambian");
    expect(quienCuandoNoRestaurable({ texto: "x", por: null, cuando: null }, HOY)).toBeNull();
    expect(quienCuandoNoRestaurable({ texto: "x", por: "Ana", cuando: null }, HOY)).toBe("Lo dejó así Ana");
    expect(textoResumenDeshecho({ registros: 1, tiendas: 0, delta_por_anio: [{ anio: 2027, delta_u: 12 }] })).toBe("Volvió 1 registro · 2027 +12 u");
    expect(puedeConfirmarDeshacer(null, false)).toBe(false);
    expect(puedeConfirmarDeshacer({ restaurables: [] }, false)).toBe(false);
    expect(puedeConfirmarDeshacer({ restaurables: [BASE] }, false)).toBe(true);
  });
});

describe("R32: Historial con Deshacer y Rehacer (§12.5.2)", () => {
  const contexto = { foto: null, proyeccion: null };
  const eventos = [
    evento(),
    evento({ id: "ev-2", tipo: "deshacer", es_rehacer: true, descripcion: "Deshace: DENIM 2027" }),
    evento({ id: "ev-3", tipo: "recalcular", grupo: "calculo", deshacible: false, motivo_no_deshacible: "tipo", texto_no_deshacible: "No se deshace: no cambia decisiones." }),
    evento({
      id: "ev-4",
      deshacible: false,
      deshecho_por: { id: "ev-9", usuario_nombre: "Ana", created_at: "2026-12-05T15:00:00Z" },
      motivo_no_deshacible: "ya_deshecho",
      texto_no_deshacible: "Ya se deshizo el 5-dic por Ana.",
    }),
  ];

  it("en la viva: «Deshacer» y «Rehacer» en los deshacibles; la frase gris en los demás; la insignia «Deshecho por Ana el 5-dic» sin repetir la frase", () => {
    const s = html(createElement(ListaEventos, { eventos, hoy: HOY, contexto, viva: true, onDeshacer: noop }));
    expect(s.match(/>Deshacer<\/button>/g)).toHaveLength(1);
    expect(s.match(/>Rehacer<\/button>/g)).toHaveLength(1);
    expect(s).toContain("No se deshace: no cambia decisiones.");
    expect(s).toContain("Deshecho por Ana el 5-dic");
    expect(s).not.toContain("Ya se deshizo el 5-dic por Ana.");
    expect(etiquetaDe(s, "Deshacer")).toContain('aria-label="Deshacer: HOMBRE · URBANO · DENIM · RECONOCIDO 2027: 4,300 → 4,650"');
    // Botones del kit: 44 px en móvil.
    expect(etiquetaDe(s, "Rehacer")).toContain("tactil:min-h-11");
  });

  it("con una foto abierta (`viva = false`) no hay botones de deshacer, aunque llegaran deshacibles", () => {
    const s = html(createElement(ListaEventos, { eventos, hoy: HOY, contexto: { foto: "f1", proyeccion: null }, viva: false, onDeshacer: noop }));
    expect(s).not.toMatch(/>Deshacer<|>Rehacer<|<button/);
    expect(botonDeshacerEvento({ deshacible: true, es_rehacer: false }, false)).toBeNull();
    expect(botonDeshacerEvento({ deshacible: false, es_rehacer: false }, true)).toBeNull();
    expect(botonDeshacerEvento({ deshacible: true, es_rehacer: true }, true)).toBe("Rehacer");
  });

  it("la insignia: nombre y día corto en Lima; «Automática» sin nombre; nada si no está deshecho", () => {
    expect(textoDeshechoPor({ usuario_nombre: "Ana", created_at: "2026-12-06T03:00:00Z" })).toBe("Deshecho por Ana el 5-dic");
    expect(textoDeshechoPor({ usuario_nombre: "", created_at: "2026-12-05T15:00:00Z" })).toBe("Deshecho por Automática el 5-dic");
    expect(textoDeshechoPor(null)).toBeNull();
  });

  it("el panel abre el modal fuera de la lista, relee desde la primera página y avisa a la Proyección (viva y pestaña)", () => {
    const src = fuente("src/app/(app)/planificacion/proyeccion/historial-panel.tsx");
    expect(src).toContain("<DeshacerModal");
    expect(src).toContain("setMas(null);");
    expect(src).toContain("await Promise.all([primera.recargar(), onCambio?.()]);");
    const panel = fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx");
    expect(panel).toContain("onCambio={recargarTrasDeshacer}");
    expect(panel).toContain("<TabPanel key={vueltaPestana}");
  });
});

describe("detalle de la fila: «Deshacer» en el último cambio (§12.5.4)", () => {
  const cambio = (id: string, extra: Partial<CambioApi> = {}, ev: Partial<NonNullable<CambioApi["evento"]>> = {}): CambioApi => ({
    id,
    evento: { id: "ev-a", tipo: "decision", usuario_nombre: "Javier", deshacible: true, es_rehacer: false, ...ev },
    objetivo: "registro",
    anio: 2027,
    created_at: "2026-12-09T20:12:00-05:00",
    antes: sinDecidir(4100),
    despues: manual(4650),
    es_ultimo: false,
    ...extra,
  });
  const historial: HistorialFilaApi = {
    fila: { id: "f1", clave: "k", nombre: "RECONOCIDO", tienda: { id: "t1", codigo: "T01" } },
    cambios: [cambio("c1", { es_ultimo: true }), cambio("c2", { anio: 2026, es_ultimo: true }), cambio("c3", {}, { id: "ev-viejo" }), cambio("c4", { es_ultimo: true }, { id: "ev-no", deshacible: false })],
    cambios_tienda: [cambio("c5", { objetivo: "total_tienda", es_ultimo: true }), cambio("c6", { objetivo: "total_tienda", es_ultimo: true }, { id: "ev-r", tipo: "deshacer", es_rehacer: true })],
    en_fotos: [],
  };

  it("solo en el último cambio de un evento deshacible, uno por evento; «Rehacer» si el evento es un deshacer", () => {
    expect([...cambiosConDeshacer(historial, true)]).toEqual(["c1", "c6"]);
    expect(cambiosConDeshacer(historial, false).size).toBe(0);
    expect(eventoDeCambio(historial.cambios_tienda[1])).toEqual({ id: "ev-r", esRehacer: true });
    expect(eventoDeCambio({ evento: null })).toBeNull();
    const s = html(createElement(HistorialFilaVista, { historial, anioEnCurso: 2026, hoy: HOY, puedeDeshacer: true, onDeshacer: noop }));
    expect(s.match(/>Deshacer<\/button>/g)).toHaveLength(1);
    expect(s.match(/>Rehacer<\/button>/g)).toHaveLength(1);
    expect(s).toContain(">Acción<");
  });

  it("bloqueada (foto, archivo o cálculo) o sin `onDeshacer`: ni botones ni columna", () => {
    for (const props of [{ puedeDeshacer: false, onDeshacer: noop }, { puedeDeshacer: true }]) {
      const s = html(createElement(HistorialFilaVista, { historial, anioEnCurso: 2026, hoy: HOY, ...props }));
      expect(s).not.toMatch(/>Deshacer<|>Rehacer<|>Acción</);
    }
    const src = fuente("src/app/(app)/planificacion/proyeccion/detalle-fila.tsx");
    expect(src).toContain("puedeDeshacer={!bloqueada}");
    expect(src).toContain("await Promise.all([fila.recargar(), historial.recargar(), onCambio()]);");
  });
});

describe("QA E2b y Seguridad: arreglos del modal", () => {
  it("QA H4: nada_que_deshacer al confirmar se vuelve a simular sola (como vista_previa_vieja); al simular, sin acción", () => {
    expect(accionErrorDeshacer("nada_que_deshacer", true)).toEqual({ accion: "resimular", auto: true, refrescar: false, bloquea: false });
    expect(accionErrorDeshacer("nada_que_deshacer", false)).toEqual({ accion: "ninguna", auto: false, refrescar: false, bloquea: false });
    const src = fuente("src/app/(app)/planificacion/proyeccion/deshacer-modal.tsx");
    expect(src).toContain("if (r.auto) {");
  });

  it("QA H4: con ya_deshecho al confirmar el botón queda deshabilitado (y con los demás errores que no se arreglan confirmando otra vez)", () => {
    const s = modal(errorConfirmar("ya_deshecho", "Este cambio ya se deshizo el 5-dic por Ana. Recarga el historial."));
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(true);
    for (const c of ["no_deshacible", "no_es_viva", "perfil_no_valido", "demasiado_grande", "evento_no_encontrado"]) {
      expect(accionErrorDeshacer(c, true).bloquea, c).toBe(true);
      expect(deshabilitado(etiquetaDe(modal(errorConfirmar(c, `Mensaje de ${c}`)), "Deshacer")), c).toBe(true);
    }
    // operacion_cruzada y un corte de red sí se pueden reintentar.
    for (const c of ["operacion_cruzada", null]) {
      expect(accionErrorDeshacer(c, true).bloquea).toBe(false);
      expect(deshabilitado(etiquetaDe(modal(errorConfirmar(c, "x")), "Deshacer"))).toBe(false);
    }
    expect(puedeConfirmarDeshacer(simulacion(), false, true)).toBe(false);
  });

  it("QA H5: con cero restaurables «Nada que deshacer» sale una sola vez", () => {
    const s = modal({ sim: simulacion({ restaurables: [], resumen: { registros: 0, tiendas: 0, delta_por_anio: [] } }) });
    expect(s.split(TEXTO_NADA_QUE_DESHACER)).toHaveLength(2);
  });

  it("QA H6: nada_que_deshacer y no_es_viva al simular son información (tono info, sin «No se pudo ver…»); los demás siguen como fallo", () => {
    for (const c of ["nada_que_deshacer", "no_es_viva"]) {
      expect(esInformativoDeshacer(c)).toBe(true);
      const t = modal({ error: { de: "simular", e: { mensaje: `Mensaje de ${c}`, codigo: c } } });
      expect(t).toContain(`Mensaje de ${c}`);
      expect(t).not.toContain("No se pudo ver qué se puede deshacer");
      expect(t).not.toContain('role="alert"');
      expect(t).toContain("bg-marca-suave");
    }
    for (const c of ["no_deshacible", "evento_no_encontrado", "calculo_en_curso"]) {
      expect(esInformativoDeshacer(c)).toBe(false);
      expect(modal({ error: { de: "simular", e: { mensaje: "m", codigo: c } } })).toContain("No se pudo ver qué se puede deshacer: m");
    }
  });

  it("Seguridad H3: una vista previa demasiado grande no se puede confirmar y lo dice con lenguaje sencillo", () => {
    const sim = simulacion({ demasiado_grande: true });
    expect(puedeConfirmarDeshacer(sim, false)).toBe(false);
    const s = modal({ sim });
    expect(s).toContain(TEXTO_DEMASIADO_GRANDE);
    expect(TEXTO_DEMASIADO_GRANDE).toContain("Este cambio es demasiado grande para deshacerlo de una vez");
    expect(deshabilitado(etiquetaDe(s, "Deshacer"))).toBe(true);
    expect(s).not.toContain("<textarea");
    expect(modal({ sim: simulacion() })).not.toContain(TEXTO_DEMASIADO_GRANDE);
  });

  it("QA H3: el foco no cae en <body>: aviso «Deshaciendo…» enfocable mientras envía, aviso de «Listo» al terminar y foco de retorno al Historial", () => {
    const enviando = modal({ sim: simulacion(), enviando: true });
    expect(enviando).toMatch(/<p tabindex="-1" role="status"[^>]*>Deshaciendo…/);
    const resultado: ResultadoDeshacerApi = { evento: evento({ id: "ev-d", tipo: "deshacer" }), deshecho: evento({ deshacible: false }), resumen: { registros: 1, tiendas: 0, delta_por_anio: [] }, repetida: false };
    expect(modal({ sim: simulacion(), resultado })).toMatch(/<div tabindex="-1"[^>]*><div role="status"/);
    const src = fuente("src/app/(app)/planificacion/proyeccion/deshacer-modal.tsx");
    expect(src).toContain("avisoEnvio.current?.focus()");
    expect(src).toContain("avisoListo.current?.focus()");
    expect(src.match(/focoAlCerrar=\{focoAlCerrar\}/g)?.length).toBeGreaterThanOrEqual(3);
    // El kit: si el que abrió ya no está, `focoAlCerrar`.
    const kit = fuente("src/components/ui/modal.tsx");
    expect(kit).toContain("if (abridor instanceof HTMLElement && abridor.isConnected) abridor.focus();");
    expect(kit).toContain("else ultimaAlternativa.current?.()?.focus();");
    // El Historial vuelve a la entrada del evento (o a la lista) y el detalle de fila, a su encabezado «Historial».
    const panel = fuente("src/app/(app)/planificacion/proyeccion/historial-panel.tsx");
    expect(panel).toContain("focoAlCerrar={focoTrasDeshacer(deshaciendo.id)}");
    const lista = html(createElement(ListaEventos, { eventos: [evento()], hoy: HOY, contexto: { foto: null, proyeccion: null }, viva: true, onDeshacer: noop }));
    expect(lista).toMatch(/<ol data-lista-eventos="true" tabindex="-1"/);
    expect(lista).toMatch(/<li data-evento-id="[^"]+" tabindex="-1"/);
    const detalle = fuente("src/app/(app)/planificacion/proyeccion/detalle-fila.tsx");
    expect(detalle).toContain("focoAlCerrar={() => document.getElementById(`historial-fila-${filaId}`)}");
    expect(detalle).toMatch(/id=\{`historial-fila-\$\{filaId\}`\} tabIndex=\{-1\}/);
  });

  it("Seguridad H1: solo rutas internas en el enlace al lote (error del deshacer y lista del Historial)", () => {
    const malos = ["/\\evil.com", "/\\\\evil.com", "//evil.com", "/%5Cevil.com", "/%5cevil.com", "/%2Fevil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "javascript:alert(1)", " /x", ""];
    expect(malos[0]).toBe("/" + String.fromCharCode(92) + "evil.com");
    for (const e of malos) {
      expect(esEnlaceInterno(e), JSON.stringify(e)).toBe(false);
      expect(enlaceLoteDeError({ enlace: e }), JSON.stringify(e)).toBeNull();
      expect(enlaceLoteEnContexto(e, { foto: "f1", proyeccion: null }), JSON.stringify(e)).toBeNull();
    }
    expect(esEnlaceInterno(`/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}`)).toBe(true);
    expect(esEnlaceInterno("/planificacion/mesa?pestana=mesa&escritura=a%2Fb")).toBe(true);
    // La lista del Historial no pinta un enlace de lote que no sea interno.
    const conLote = (enlace: string) =>
      html(createElement(ListaEventos, { eventos: [evento({ id: "ev-l", tipo: "lote_aprobacion", grupo: "lotes", deshacible: false, lote: { id: LOTE, tipo: "aprobacion", enlace } })], hoy: HOY, contexto: { foto: null, proyeccion: null }, viva: true }));
    for (const e of malos) expect(conLote(e)).not.toContain("Ir a su deshacer");
    expect(conLote(`/planificacion/proyeccion?pestana=aprobacion&lote=${LOTE}`)).toContain("Ir a su deshacer");
    // El modal tampoco: sin enlace interno, sin «Ir a su deshacer».
    for (const e of malos) expect(modal(errorConfirmar("usar_deshacer_del_lote", "x", { enlace: e }))).not.toContain("Ir a su deshacer");
  });
});

describe("QA E2b, segunda revisión: foco tras un error y aviso sin repetir", () => {
  const src = () => fuente("src/app/(app)/planificacion/proyeccion/deshacer-modal.tsx");
  const sinRestaurables = () => simulacion({ restaurables: [], resumen: { registros: 0, tiendas: 0, delta_por_anio: [] } });

  it("N1: la alerta de un error al confirmar es enfocable (tabindex=-1) y el modal la enfoca", () => {
    for (const c of ["operacion_cruzada", "ya_deshecho", "perfil_no_valido", null]) {
      expect(modal(errorConfirmar(c, "Mensaje")), String(c)).toMatch(/<div tabindex="-1" role="alert" class="[^"]*outline-none[^"]*">/);
    }
    // También la informativa de simular (el foco cae ahí si una nueva simulación falla).
    expect(modal({ error: { de: "simular", e: { mensaje: "m", codigo: "nada_que_deshacer" } } })).toMatch(/<div tabindex="-1" role="status"/);
    expect(src()).toContain('if (error?.de === "confirmar") alertaError.current?.focus();');
    expect(src()).toContain("<Alert ref={alertaError} tabIndex={-1}");
  });

  it("N1: al volver a simular sola, el foco pasa por «Mirando qué se puede…» y luego al aviso (o al error, o al contenido)", () => {
    expect(modal({ simulando: true })).toMatch(/<p tabindex="-1" role="status"[^>]*>Mirando qué se puede deshacer…/);
    const aviso = textoCambioMientrasMirabas(false);
    expect(modal({ sim: simulacion(), aviso })).toMatch(new RegExp(`<div tabindex="-1" role="status"[^>]*><span><span class="block">${aviso}`));
    expect(modal({ sim: simulacion() })).toMatch(/<div tabindex="-1" class="min-w-0 space-y-4 outline-none">/);
    const s = src();
    expect(s).toContain("avisoSimulando.current?.focus();");
    expect(s).toContain("(avisoResimulo.current ?? alertaError.current ?? contenido.current)?.focus();");
    expect(s).toContain("<Alert ref={avisoResimulo} tabIndex={-1} tono=\"aviso\">");
    // La simulación al abrir no mueve el foco: solo una transición de «no simula» a «simula» lo toma.
    expect(s).toContain("const simulabaAntes = useRef(simulando);");
  });

  it("N2: nada_que_deshacer al confirmar → el aviso no repite «Nada que deshacer», que sale una sola vez", () => {
    expect(avisoTrasResimularDeshacer("nada_que_deshacer", TEXTO_NADA_QUE_DESHACER, false)).toBe("La proyección cambió mientras mirabas: esto es lo que se puede deshacer ahora.");
    expect(avisoTrasResimularDeshacer("nada_que_deshacer", TEXTO_NADA_QUE_DESHACER, true)).toBe("La proyección cambió mientras mirabas: esto es lo que se puede rehacer ahora.");
    // El mismo texto con otro código tampoco se repite; los demás mensajes del servidor pasan tal cual.
    expect(avisoTrasResimularDeshacer("datos_cambiaron", TEXTO_NADA_QUE_DESHACER, false)).toBe(textoCambioMientrasMirabas(false));
    const vieja = "La vista previa ya no es la de ahora: vuelve a mirarla y confirma.";
    expect(avisoTrasResimularDeshacer("vista_previa_vieja", vieja, false)).toBe(vieja);
    expect(avisoTrasResimularDeshacer("datos_cambiaron", "Otra cosa", false)).toBe("Otra cosa");
    // El modal tras volver a simular sin restaurables: el aviso y la frase del cuerpo, cada una una vez.
    const s = modal({ sim: sinRestaurables(), aviso: avisoTrasResimularDeshacer("nada_que_deshacer", TEXTO_NADA_QUE_DESHACER, false) });
    expect(s.split(TEXTO_NADA_QUE_DESHACER)).toHaveLength(2);
    expect(s.split(textoCambioMientrasMirabas(false))).toHaveLength(2);
    expect(src()).toContain("const aviso = avisoTrasResimularDeshacer(err.codigo, err.mensaje, sim.es_rehacer);");
  });
});
