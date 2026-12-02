import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvisoColaLargaHeredada, CabeceraAprobacion, ListaAprobacion } from "../src/app/(app)/planificacion/proyeccion/aprobacion-tab";
import {
  ETIQUETA_TIPO_LOTE,
  MOTIVO_IA_OCULTA,
  PARAMETROS_APROBACION_INICIALES,
  TEXTO_EXCLUSION,
  TEXTO_RECHAZO,
  itemDeFila,
  lotesDevolverDeConfirmacion,
  lotesRevertibles,
  etiquetaRevertirConfirmacion,
  tandasPorRevertir,
  motivoNoSeleccionable,
  puedeRevertirLote,
  textoLoteDevolver,
  textoPorFuente,
  textoResultadoAprobar,
  textoSimulacionDeshacer,
  traducirErrorAprobacion,
  CODIGOS_RELEER,
} from "../src/app/(app)/planificacion/proyeccion/aprobacion-vista";
import { VistaDevolucion, VistaPreviaDevolucion, type VistaDevolucionProps } from "../src/app/(app)/planificacion/proyeccion/devolver-cola-larga-modal";
import {
  ESPERA_REINTENTO_DEVOLVER_MS,
  aplicarDevolucion,
  cuerpoDevolver,
  hayColaLargaHeredada,
  lotesEscritos,
  simularDevolucion,
  tandasDeAnio,
  tandasEnOrden,
  textoAvisoHeredada,
  textoConfirmarDevolver,
  textoResultadoDevolver,
  textoTotalAnio,
  textoRechazoDevolver,
  totalesPorAnio,
  urlDevolverColaLarga,
  type Post,
  type SimulacionDevolver,
} from "../src/app/(app)/planificacion/proyeccion/devolver-cola-larga-vista";
import { HistorialLotes } from "../src/app/(app)/planificacion/proyeccion/historial-lotes";
import { DEVOLUCION_INICIAL, type EstadoDevolucion } from "../src/app/(app)/planificacion/proyeccion/use-aprobacion";
import { ErrorApi } from "../src/lib/api-client";
import { devolverColaLargaSchema } from "../src/lib/aprobacion/esquemas";
import { MAX_FILAS_LOTE, type CandidataColaLargaApi, type ColaLargaDevolverApi, type NoSeTocaColaLargaApi, type ResultadoDevolverApi } from "../src/lib/aprobacion/tipos-api";
import { GM_HU, GM_NI, PROYECCION_ID, Y, Y1, datos, fila, fila2026, gm, lote, resultado, resultadoFila, uuid } from "./aprobacion.pantalla.fixture";

/** «Devolver a la propuesta la cola larga heredada» y el resto de la pestaña Aprobación de `0.20.0 · M7 i` (ficha 07h §8.1 b y c). Cifras y nombres inventados. */

const nada = () => {};
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");
const CONF = uuid("c0");

function candidata(n: number, o: Partial<CandidataColaLargaApi> = {}): CandidataColaLargaApi {
  return {
    fila_id: uuid(`d${n}`),
    anio: Y,
    gm_clave: GM_HU,
    genero: "HOMBRE",
    mundo: "URBANO",
    linea: `LINEA ${n}`,
    agrupacion_marca: "MARCA UNO",
    equivalencia: null,
    decidido: 100 + n,
    propuesto: 40 + n,
    aviso: "revision_cola_larga",
    con_lote: false,
    ...o,
  };
}

function noSeToca(n: number, o: Partial<NoSeTocaColaLargaApi> = {}): NoSeTocaColaLargaApi {
  return { ...candidata(n), anio: Y1, motivo: "manual", decidido_por_nombre: "Luis Planner", decidido_at: "2026-10-20T15:00:00.000Z", ...o };
}

function vista(anio: number, candidatas: CandidataColaLargaApi[], o: Partial<ColaLargaDevolverApi> = {}): ColaLargaDevolverApi {
  return { anio, candidatas, no_se_tocan: [], sin_cambio: 0, ...o };
}

const respuesta = (cola: ColaLargaDevolverApi | null, o: Partial<ResultadoDevolverApi> = {}): ResultadoDevolverApi => ({ ...resultado([], { efecto_gm: [] }), cola_larga: cola, ...o });

type Llamada = { url: string; cuerpo: Record<string, unknown> };

function apiFalsa(responder: (l: Llamada, n: number) => unknown): { post: Post; llamadas: Llamada[] } {
  const llamadas: Llamada[] = [];
  const post: Post = async <T,>(url: string, cuerpo: unknown) => {
    const l = { url, cuerpo: cuerpo as Record<string, unknown> };
    llamadas.push(l);
    const r = responder(l, llamadas.length - 1);
    if (r instanceof Error) throw r;
    return r as T;
  };
  return { post, llamadas };
}

const error409 = (codigo: string, mensaje = "x") => new ErrorApi(mensaje, 409, codigo, { error: mensaje, codigo });

function idsSecuenciales() {
  let n = 0;
  return () => uuid(`e${++n}`);
}

/** Un servidor de mentira: sin `items` responde la vista del año; con `items`, una huella propia de la tanda; al aplicar, el lote. */
function servidor(vistas: Record<number, ColaLargaDevolverApi>, fallo?: (l: Llamada, n: number) => Error | null) {
  return apiFalsa((l, n) => {
    const f = fallo?.(l, n);
    if (f) return f;
    const anio = l.cuerpo.anio as number;
    const items = l.cuerpo.items as { fila_id: string }[] | undefined;
    if (l.cuerpo.simular && !items) return respuesta(vistas[anio] ?? null);
    const huella = `${anio}a${items?.length ?? 0}`.padEnd(64, "0");
    if (l.cuerpo.simular) return respuesta({ ...vistas[anio], no_se_tocan: [] }, { huella_simulacion: huella });
    const filas = (items ?? []).map((i) => resultadoFila(0, { fila_id: i.fila_id, anio, fuente: "devolver", valor: null, brecha_u: null }));
    return respuesta(null, { simulado: false, huella_simulacion: huella, filas, totales: { pedidas: filas.length, aplicadas: filas.length, rechazadas: 0, unidades: 0, por_fuente: { ia: { filas: 0, unidades: 0 }, metodo: { filas: 0, unidades: 0 } } }, lote: lote(anio, { tipo: "devolver_cola_larga", anio, confirmacion_id: CONF }) });
  });
}

describe("plan de llamadas (vista previa y aplicar)", () => {
  it("simula Y y Y+1 sin ítems, después cada tanda con sus ítems; todos los cuerpos cumplen el esquema", async () => {
    const vistas = { [Y]: vista(Y, [candidata(1), candidata(2)], { no_se_tocan: [noSeToca(9, { anio: Y })], sin_cambio: 3 }), [Y1]: vista(Y1, [candidata(3, { anio: Y1 })]) };
    const { post, llamadas } = servidor(vistas);
    const r = await simularDevolucion({ proyeccionId: PROYECCION_ID, anioEnCurso: Y, confirmacionId: CONF, post, nuevoId: idsSecuenciales() });
    expect(r.ok).toBe(true);
    expect(llamadas.map((l) => [l.cuerpo.anio, l.cuerpo.simular, Array.isArray(l.cuerpo.items) ? (l.cuerpo.items as unknown[]).length : null])).toEqual([
      [Y, true, null],
      [Y1, true, null],
      [Y, true, 2],
      [Y1, true, 1],
    ]);
    for (const l of llamadas) {
      expect(l.url).toBe(urlDevolverColaLarga(PROYECCION_ID));
      expect(l.cuerpo.confirmacion_id).toBe(CONF);
      expect(devolverColaLargaSchema.safeParse(l.cuerpo).success).toBe(true);
    }
    expect(new Set(llamadas.map((l) => l.cuerpo.lote_id)).size).toBe(4);
    if (!r.ok) return;
    expect(r.sim.anios.map((a) => a.huellas)).toEqual([[`${Y}a2`.padEnd(64, "0")], [`${Y1}a1`.padEnd(64, "0")]]);
    expect(r.sim.anios[0].tandas[0].items[0]).toEqual({ fila_id: uuid("d1"), gm_clave: GM_HU, decidido_esperado: 101 });
  });

  it("trocea en tandas de ≤ 300 sin partir un GM", () => {
    const muchas = [...Array.from({ length: 200 }, (_, i) => candidata(i, { gm_clave: GM_HU })), ...Array.from({ length: 150 }, (_, i) => candidata(500 + i, { gm_clave: GM_NI }))];
    const t = tandasDeAnio(Y, muchas, idsSecuenciales());
    expect(MAX_FILAS_LOTE).toBe(300);
    expect(t.map((x) => x.items.length)).toEqual([200, 150]);
    expect(t.every((x) => new Set(x.items.map((i) => i.gm_clave)).size === 1)).toBe(true);
  });

  it("aplica primero las tandas de Y y después las de Y+1, con la huella de cada una y el mismo confirmacion_id", async () => {
    const vistas = { [Y]: vista(Y, [candidata(1)]), [Y1]: vista(Y1, [candidata(3, { anio: Y1 })]) };
    const s = servidor(vistas);
    const r = await simularDevolucion({ proyeccionId: PROYECCION_ID, anioEnCurso: Y, confirmacionId: CONF, post: s.post, nuevoId: idsSecuenciales() });
    if (!r.ok) throw new Error("debía simular");
    // Aunque la simulación viniera en otro orden, se aplica Y antes que Y+1.
    const invertida: SimulacionDevolver = { anios: [...r.sim.anios].reverse() };
    expect(tandasEnOrden(invertida).map((t) => t.tanda.anio)).toEqual([Y, Y1]);
    const a = servidor(vistas);
    const hechas: Record<number, ResultadoDevolverApi> = {};
    const ok = await aplicarDevolucion({ proyeccionId: PROYECCION_ID, confirmacionId: CONF, sim: invertida, hechas, alTanda: (i, x) => (hechas[i] = x), post: a.post, esperar: async () => {} });
    expect(ok).toEqual({ ok: true });
    expect(a.llamadas.map((l) => [l.cuerpo.anio, l.cuerpo.simular, l.cuerpo.huella_simulacion])).toEqual([
      [Y, false, `${Y}a1`.padEnd(64, "0")],
      [Y1, false, `${Y1}a1`.padEnd(64, "0")],
    ]);
    expect(a.llamadas.every((l) => l.cuerpo.confirmacion_id === CONF && devolverColaLargaSchema.safeParse(l.cuerpo).success)).toBe(true);
    expect(lotesEscritos(hechas)).toBe(2);
    expect(textoResultadoDevolver(Object.values(hechas))).toBe("2026: 1 registro devuelto · 2027: 1 registro devuelto");
  });

  it("conflicto_reintentar se reintenta una vez con el mismo lote_id; otro error se detiene y un reintento retoma donde quedó", async () => {
    const vistas = { [Y]: vista(Y, [candidata(1)]), [Y1]: vista(Y1, [candidata(3, { anio: Y1 })]) };
    const s = servidor(vistas);
    const r = await simularDevolucion({ proyeccionId: PROYECCION_ID, anioEnCurso: Y, confirmacionId: CONF, post: s.post, nuevoId: idsSecuenciales() });
    if (!r.ok) throw new Error("debía simular");
    const esperas: number[] = [];
    const a = servidor(vistas, (_l, n) => (n === 0 ? error409("conflicto_reintentar") : n === 2 ? error409("simulacion_distinta", "El resultado cambió") : null));
    const hechas: Record<number, ResultadoDevolverApi> = {};
    const res = await aplicarDevolucion({ proyeccionId: PROYECCION_ID, confirmacionId: CONF, sim: r.sim, hechas, alTanda: (i, x) => (hechas[i] = x), post: a.post, esperar: async (ms) => void esperas.push(ms) });
    expect(esperas).toEqual([ESPERA_REINTENTO_DEVOLVER_MS]);
    expect(a.llamadas[0].cuerpo.lote_id).toBe(a.llamadas[1].cuerpo.lote_id);
    expect(res).toEqual({ ok: false, tanda: 1, error: { mensaje: "El resultado cambió", codigo: "simulacion_distinta", detalle: { error: "El resultado cambió", codigo: "simulacion_distinta" } } });
    const b = servidor(vistas);
    await aplicarDevolucion({ proyeccionId: PROYECCION_ID, confirmacionId: CONF, sim: r.sim, hechas, alTanda: (i, x) => (hechas[i] = x), post: b.post, esperar: async () => {} });
    expect(b.llamadas).toHaveLength(1);
    expect(b.llamadas[0].cuerpo.anio).toBe(Y1);
    expect(b.llamadas[0].cuerpo.lote_id).toBe(a.llamadas[2].cuerpo.lote_id);
  });

  it("un error al simular (p. ej. método anterior) vuelve entero, con la invitación a recalcular", async () => {
    const { post } = apiFalsa(() => error409("proyeccion_desactualizada", "La proyección se calculó con un método anterior: recalcúlala antes de devolver la cola larga (las decisiones se conservan)."));
    const r = await simularDevolucion({ proyeccionId: PROYECCION_ID, anioEnCurso: Y, confirmacionId: CONF, post, nuevoId: idsSecuenciales() });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.codigo).toBe("proyeccion_desactualizada");
    expect(traducirErrorAprobacion(r.error).accion).toBe("recalcular");
    expect(traducirErrorAprobacion(r.error).detalleServidor).toContain("método anterior");
  });

  it("los errores propios de devolver y confirmacion_ajena tienen mensaje y acción; obligan a releer", () => {
    for (const c of ["confirmacion_ajena", "fila_no_devuelta", "anio_no_admitido", "sin_filas_aplicables", "datos_cambiaron", "simulacion_distinta", "calculo_en_curso", "cerrada", "archivada", "lote_ajeno"]) {
      expect(traducirErrorAprobacion({ mensaje: "m", codigo: c }).accion).not.toBeNull();
    }
    expect(traducirErrorAprobacion({ mensaje: "Ese identificador de confirmación ya se usó en otra operación: vuelve a abrir la vista previa.", codigo: "confirmacion_ajena" }).mensaje).toContain("vuelve a abrir la vista previa");
    expect(CODIGOS_RELEER).toContain("confirmacion_ajena");
    expect(traducirErrorAprobacion({ mensaje: "m", codigo: "conflicto_reintentar" }).accion).toBe("reintentar");
  });

  it("cuerpo sin ítems para simular el año entero; con ítems y huella para aplicar", () => {
    expect(cuerpoDevolver({ loteId: uuid("e1"), confirmacionId: CONF, anio: Y, simular: true })).toEqual({ lote_id: uuid("e1"), confirmacion_id: CONF, anio: Y, simular: true });
    const c = cuerpoDevolver({ loteId: uuid("e1"), confirmacionId: CONF, anio: Y, simular: false, huella: "f".repeat(64), items: [{ fila_id: uuid("d1"), gm_clave: GM_HU, decidido_esperado: 101 }] });
    expect(c.items).toEqual([{ fila_id: uuid("d1"), decidido_esperado: 101 }]);
    expect(devolverColaLargaSchema.safeParse(c).success).toBe(true);
  });
});

const simEjemplo = (): SimulacionDevolver => ({
  anios: [
    { anio: Y, vista: vista(Y, [candidata(1), candidata(2, { aviso: "disponibilidad_bajo_minimo", con_lote: true, equivalencia: "EQ A" })], { sin_cambio: 2 }), tandas: [], huellas: [], simulaciones: [] },
    { anio: Y1, vista: vista(Y1, [candidata(3, { anio: Y1, decidido: 50, propuesto: 70 })], { no_se_tocan: [noSeToca(9), noSeToca(10, { motivo: "editada", decidido_por_nombre: null, decidido_at: null })] }), tandas: [], huellas: [], simulaciones: [] },
  ],
});

describe("totales y textos", () => {
  it("totales por año: registros, decidido → propuesta y diferencia", () => {
    const t = totalesPorAnio(simEjemplo());
    expect(t).toEqual([
      { anio: Y, registros: 2, decidido: 203, propuesto: 83, diferencia: -120, noSeTocan: 0, sinCambio: 2 },
      { anio: Y1, registros: 1, decidido: 50, propuesto: 70, diferencia: 20, noSeTocan: 2, sinCambio: 0 },
    ]);
    expect(textoTotalAnio(t[0])).toBe("2026: 2 registros · decidido 203 → propuesta 83 (−120)");
    expect(textoTotalAnio(t[1])).toBe("2027: 1 registro · decidido 50 → propuesta 70 (+20)");
    expect(textoTotalAnio({ ...t[1], registros: 0 })).toBe("2027: nada que devolver");
    expect(textoConfirmarDevolver(simEjemplo())).toContain("¿Devolver a la propuesta 3 registros de cola larga (2026: 2 · 2027: 1)?");
  });

  it("aviso de la pestaña: solo con candidatas", () => {
    expect(hayColaLargaHeredada({ y: 0, y1: 0 })).toBe(false);
    expect(hayColaLargaHeredada({ y: 0, y1: 4 })).toBe(true);
    expect(textoAvisoHeredada({ y: 120, y1: 80 }, Y)).toBe(
      "Hay 200 registros de cola larga aceptados tal cual (120 de 2026 y 80 de 2027) cuya cifra ya no es la propuesta del método vigente: se pueden devolver a la propuesta. Lo fijado a mano no se toca."
    );
    const s = html(createElement(AvisoColaLargaHeredada, { cuenta: { y: 1, y1: 0 }, anioEnCurso: Y, onDevolver: nada }));
    expect(s).toContain("Hay 1 registro de cola larga");
    expect(s).toContain("Devolver a la propuesta la cola larga heredada");
  });

  it("textos definitivos de rechazos, exclusión y tipos de lote", () => {
    expect(TEXTO_EXCLUSION.cola_larga_revision).toBe("Cola larga corregida por quiebres de stock: no se aprueba en bloque, decídela en Por línea.");
    expect(TEXTO_RECHAZO.no_devolvible).toContain("no se toca");
    expect(TEXTO_RECHAZO.ya_revertida).toContain("Deshacer");
    expect(ETIQUETA_TIPO_LOTE.devolver_cola_larga).toBe("Cola larga devuelta a la propuesta");
    expect(textoResultadoAprobar({ aplicadas: 3, rechazadas: 1 }, "devolver_cola_larga")).toBe("3 devueltas a la propuesta · 1 no devueltas");
    expect(textoResultadoAprobar({ aplicadas: 2, rechazadas: 0 }, "revertir_cola_larga")).toBe("2 con su decisión restaurada");
    expect(textoSimulacionDeshacer({ aplicadas: 2, rechazadas: 1 })).toBe("2 registros recuperan la decisión que tenía antes de devolverlo · 1 no se toca (decididos después, ya restaurados o inactivos)");
    expect(textoPorFuente({ pedidas: 3, aplicadas: 3, rechazadas: {}, por_fuente: { ia: { filas: 0, unidades: 0 }, metodo: { filas: 0, unidades: 0 }, devolver: { filas: 3, unidades: 0 } } })).toBe("Devuelta a la propuesta 3");
  });
});

describe("vista previa y modal", () => {
  it("candidatas por año, totales y la tabla aparte «Fijadas a mano: no se tocan»", () => {
    const s = html(createElement(VistaPreviaDevolucion, { sim: simEjemplo() }));
    expect(s).toContain("2026: 2 registros · decidido 203 → propuesta 83 (−120)");
    expect(s).toContain("2 ya coinciden con la propuesta");
    expect(s).toContain("2026: vuelven a la propuesta (2 registros)");
    expect(s).toContain("HOMBRE · URBANO · LINEA 1");
    expect(s).toContain("MARCA UNO · EQ A");
    expect(s).toContain("101 → 41");
    expect(s).toContain("para revisión (corregida)");
    expect(s).toContain("bajo el mínimo");
    expect(s).toContain("aprobada en bloque");
    expect(s).toContain("Fijadas a mano: no se tocan (2 registros)");
    expect(s).toContain("Luis Planner");
    expect(s).toContain("cifra escrita a mano");
    expect(s).toContain("aceptada y después cambiada");
    expect(s).toContain("Quién y cuándo");
  });

  const props = (estado: EstadoDevolucion): VistaDevolucionProps => ({ estado, onAplicar: nada, onReintentar: nada, onResimular: nada, onCerrar: nada, onDeshacer: nada, onRecalcular: nada });

  it("cada fase pinta lo suyo: simulando, error con «Recalcular», listo con confirmación, terminada con «Deshacer»", () => {
    expect(html(createElement(VistaDevolucion, props(DEVOLUCION_INICIAL)))).toContain("Preparando la vista previa");
    const err = html(createElement(VistaDevolucion, props({ ...DEVOLUCION_INICIAL, fase: "listo", errorSim: { mensaje: "método anterior", codigo: "proyeccion_desactualizada" } })));
    expect(err).toContain("Recalcular la proyección");
    expect(err).toContain("Detalle: método anterior");
    const listo = html(createElement(VistaDevolucion, props({ ...DEVOLUCION_INICIAL, fase: "listo", sim: simEjemplo() })));
    expect(listo).toContain("Devolver 3 registros");
    expect(listo).toContain("Fijadas a mano: no se tocan");
    const conError = html(createElement(VistaDevolucion, props({ ...DEVOLUCION_INICIAL, fase: "listo", sim: simEjemplo(), errorAplicar: { mensaje: "x", codigo: "conflicto_reintentar" } })));
    expect(conError).toContain("Reintentar");
    const hecha = respuesta(null, { simulado: false, lote: lote(1, { tipo: "devolver_cola_larga", anio: Y }), filas: [resultadoFila(1, { anio: Y, fuente: "devolver" }), resultadoFila(2, { anio: Y, fuente: "devolver", resultado: "rechazada", codigo: "cambiada_despues" })], totales: { pedidas: 2, aplicadas: 1, rechazadas: 1, unidades: 0, por_fuente: { ia: { filas: 0, unidades: 0 }, metodo: { filas: 0, unidades: 0 } } } });
    const fin = html(createElement(VistaDevolucion, props({ ...DEVOLUCION_INICIAL, fase: "terminada", sim: simEjemplo(), hechas: { 0: hecha } })));
    expect(fin).toContain("2026: 1 registro devuelto · 1 no se tocó");
    expect(fin).toContain(">Deshacer</button>");
    expect(fin).toContain("Alguien la cambió después del lote");
    // Devolver no se compara con la meta: no hay tablas de efecto por GM vacías.
    expect(fin).not.toContain("Efecto por género × mundo");
  });
});

describe("historial con lotes de cola larga", () => {
  const nombres = { gm: new Map([[GM_HU, "HOMBRE · URBANO"]]), fila: new Map<string, string>() };
  const resumenDev = { pedidas: 120, aplicadas: 118, rechazadas: { cambiada_despues: 2 }, por_fuente: { ia: { filas: 0, unidades: 0 }, metodo: { filas: 0, unidades: 0 }, devolver: { filas: 118, unidades: 0 } } };
  const devY = lote(5, { tipo: "devolver_cola_larga", anio: Y, confirmacion_id: CONF, resumen: resumenDev, propuestas_gm: [], created_at: "2026-12-01T15:00:00.000Z" });
  const devY1 = lote(6, { tipo: "devolver_cola_larga", anio: Y1, confirmacion_id: CONF, resumen: { ...resumenDev, aplicadas: 40 }, propuestas_gm: [], created_at: "2026-12-01T15:00:05.000Z" });
  const deshecho = lote(7, { tipo: "revertir_cola_larga", anio: Y, deshace_lote_id: devY.id, estado: null, resumen: { ...resumenDev, aplicadas: 10 }, confirmacion_id: uuid("c9") });

  it("se lee «Cola larga devuelta a la propuesta · N registros · quién · cuándo», con «Deshacer»; el «Deshacer» no se deshace", () => {
    expect(textoLoteDevolver(devY, () => "01/12/2026 10:00")).toBe("Cola larga devuelta a la propuesta · 118 registros · Ana Planner · 01/12/2026 10:00");
    const s = html(createElement(HistorialLotes, { proyeccionId: PROYECCION_ID, lotes: [deshecho, devY1, devY], cargando: false, error: null, editable: true, nombres, onRecargar: nada, onCambio: nada, onIrACrecimientos: nada }));
    expect(s).toContain("Cola larga devuelta a la propuesta · 118 registros");
    expect(s).toContain(">Deshacer</button>");
    expect(s).toContain("Deshacer la devolución completa");
    expect(s).toContain("Deshecha la devolución de cola larga");
    expect(s).not.toContain("Revertir lote");
    expect(puedeRevertirLote(deshecho, true)).toBe(false);
    expect(lotesDevolverDeConfirmacion([deshecho, devY1, devY], CONF).map((l) => l.id)).toEqual([devY1.id, devY.id]);
    expect(lotesRevertibles([devY1, devY], CONF)).toEqual([]);
  });

  it("en solo lectura no hay «Deshacer»", () => {
    const s = html(createElement(HistorialLotes, { proyeccionId: PROYECCION_ID, lotes: [devY], cargando: false, error: null, editable: false, nombres, onRecargar: nada, onCambio: nada, onIrACrecimientos: nada }));
    expect(s).not.toContain(">Deshacer</button>");
  });
});

describe("Aprobar y Reaprobar: cola larga en revisión y la IA oculta", () => {
  const SIN_FILTRO = { genero: "", mundo: "", linea: "", agrupacion_marca: "" };
  const P = PARAMETROS_APROBACION_INICIALES;

  it("la fila con cola_larga_revision se ve con su motivo y sin casilla, también en Reaprobar", () => {
    const excl = fila2026(1, { excluida: "cola_larga_revision", motivo_exclusion: null, fuente_sugerida: null, badge: null, motivo_cierre: "umbral", decidido: 300 });
    expect(motivoNoSeleccionable(excl, "reaprobar")).toBe(TEXTO_EXCLUSION.cola_larga_revision);
    const d = datos({ anio: Y, modo: "reaprobar", filas: [excl, fila2026(2, { decidido: 90 })] });
    const s = html(createElement(ListaAprobacion, { datos: d, filtro: SIN_FILTRO, parametros: P, editable: true, onRevisar: nada }));
    expect(s).toContain("decídela en Por línea");
    expect(s).toContain("para revisión");
  });

  it("con la IA oculta, la fila con fuente «IA» no se marca y no hay columnas, filtros ni aviso de la IA", () => {
    const f = fila(1);
    expect(motivoNoSeleccionable(f, "aprobar", false)).toBe(MOTIVO_IA_OCULTA);
    expect(itemDeFila(f, "aprobar", false)).toBeNull();
    expect(itemDeFila(f, "aprobar", true)).not.toBeNull();
    const oculta = html(createElement(ListaAprobacion, { datos: datos(), filtro: SIN_FILTRO, parametros: P, editable: true, onRevisar: nada, iaVisible: false }));
    expect(oculta).not.toContain("IA con meta");
    expect(oculta).not.toContain("Natural IA");
    expect(oculta).toContain(MOTIVO_IA_OCULTA);
    const visible = html(createElement(ListaAprobacion, { datos: datos(), filtro: SIN_FILTRO, parametros: P, editable: true, onRevisar: nada, iaVisible: true }));
    expect(visible).toContain("IA con meta");
    const cab = (iaVisible: boolean) =>
      html(createElement(CabeceraAprobacion, { datos: datos({ gms: [gm()] }), anio: Y1, anioEnCurso: Y, bloqueada: false, onAnio: nada, onReaprobar: nada, onVolverAAprobar: nada, onRecalcular: nada, onIrAFactores: nada, onIrACrecimientos: nada, onIrATiendas: nada, iaVisible }));
    expect(cab(false)).toContain("2027 · Método");
    expect(cab(false)).not.toContain("IA encendida");
    expect(cab(true)).toContain("2027 · IA");
    expect(cab(true)).toContain("IA encendida");
  });
});

describe("«Revertir confirmación» de 07g (corrección de QA)", () => {
  const nombres = { gm: new Map([[GM_HU, "HOMBRE · URBANO"]]), fila: new Map<string, string>() };
  const C = uuid("c5");
  const t = (n: number, o: Partial<ReturnType<typeof lote>> = {}) => lote(n, { confirmacion_id: C, created_at: `2026-11-03T15:00:0${n}.000Z`, ...o });
  const historial = (lotes: ReturnType<typeof lote>[]) =>
    html(createElement(HistorialLotes, { proyeccionId: PROYECCION_ID, lotes, cargando: false, error: null, editable: true, nombres, onRecargar: nada, onCambio: nada, onIrACrecimientos: nada }));

  it("(a) tres tandas con una ya revertida: se cuentan las tres (un lote_id por cada una) y el botón dice cuántas quedan", () => {
    const lotes = [t(1), t(2, { estado: "revertido", filas_revertidas: 2 }), t(3)];
    expect(lotesRevertibles(lotes, C)).toHaveLength(3);
    expect(tandasPorRevertir(lotesRevertibles(lotes, C))).toHaveLength(2);
    expect(etiquetaRevertirConfirmacion(lotesRevertibles(lotes, C))).toBe("la confirmación completa (2 de 3 tandas por revertir)");
    expect(historial(lotes)).toContain("Revertir confirmación");
  });

  it("(b) una tanda sin nada aplicado no se cuenta", () => {
    const lotes = [t(1), t(2, { resumen: { pedidas: 2, aplicadas: 0, rechazadas: { ya_decidida: 2 }, por_fuente: {} } }), t(3)];
    expect(lotesRevertibles(lotes, C).map((l) => l.id)).toEqual([lotes[0].id, lotes[2].id]);
    expect(etiquetaRevertirConfirmacion(lotesRevertibles(lotes, C))).toBe("la confirmación completa (2 tandas)");
  });

  it("(c) todas revertidas: sin botón", () => {
    const lotes = [t(1, { estado: "revertido" }), t(2, { estado: "revertido" })];
    expect(lotesRevertibles(lotes, C)).toHaveLength(2);
    expect(historial(lotes)).not.toContain("Revertir confirmación");
  });
});

describe("«sin cambio» al devolver tiene texto propio", () => {
  it("dice que la cifra ya coincide con la propuesta, sin cambiar el texto de 07g", () => {
    expect(textoRechazoDevolver("sin_cambio")).toBe("La cifra decidida ya coincide con la propuesta de hoy: no hay nada que devolver.");
    expect(TEXTO_RECHAZO.sin_cambio).toBe("Su cifra de hoy ya es la aprobada.");
    expect(textoRechazoDevolver("cambiada_despues")).toBe(TEXTO_RECHAZO.cambiada_despues);
    const sim = simEjemplo();
    sim.anios[0].simulaciones = [respuesta(null, { filas: [resultadoFila(1, { anio: Y, fuente: "devolver", resultado: "rechazada", codigo: "sin_cambio", valor: null })] })];
    const s = html(createElement(VistaDevolucion, { estado: { ...DEVOLUCION_INICIAL, fase: "listo", sim }, onAplicar: nada, onReintentar: nada, onResimular: nada, onCerrar: nada, onDeshacer: nada, onRecalcular: nada }));
    expect(s).toContain("No se devolverían");
    expect(s).toContain("La cifra decidida ya coincide con la propuesta de hoy: no hay nada que devolver.");
    expect(s).not.toContain("Su cifra de hoy ya es la aprobada.");
  });
});
