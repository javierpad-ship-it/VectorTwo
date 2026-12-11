import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { compraApiC12, compraApiC12SaldoCerrado } from "./compras.fixture";
import { PasoAprobadores } from "../src/app/(app)/administracion/aprobadores/aprobadores-panel";
import { AvisoAprobacionesVista } from "../src/components/compras/aviso-aprobaciones";
import { DialogoEtapa } from "../src/components/compras/dialogo-etapa";
import { DialogoMoverLlegada } from "../src/components/compras/dialogo-mover-llegada";
import { LineaDePasos } from "../src/components/compras/linea-pasos";
import { mesInicialLinea } from "../src/components/compras/vista-captura";
import {
  accionDeBoton,
  avisosAprobacion,
  avisosSinAprobador,
  botonesEtapa,
  candidatosDePaso,
  conteosGrupoEtapa,
  contenidoCongelado,
  cuerpoMoverLlegada,
  enGrupoEtapa,
  entregasMovibles,
  errorMotivoEtapa,
  esAprobadorDesignado,
  ETIQUETA_ESTADO_SEGUN_OC,
  grupoDeEstadoViejo,
  HREF_POR_APROBAR,
  HREF_POR_EMITIR,
  idsDePaso,
  lineaDePasos,
  mesesParaMoverLlegada,
  notaEtapa,
  resumenParaAprobar,
  rotuloCompra,
  textoCambioEtapa,
  textoAprobadores,
  textoConfirmarQuitarAprobador,
  textoDiasEnEtapa,
  textoEtapaHecha,
  textoLlegadaMovida,
  textoPropuestaPor,
  textosDialogoEtapa,
} from "../src/components/compras/vista-etapas";
import { errorOcEmitir, MENSAJE_OC_INVALIDA, ocParaEmitir } from "../src/components/compras/vista-oc";
import { puedeDesignarAprobadores, puedeVerAprobadores, ROLES, type Rol } from "../src/lib/auth/roles";
import { puedeVerRuta, seccionesVisibles } from "../src/lib/nav";
import type { AprobadoresApi, CompraApi, EtapaCambioApi } from "../src/lib/compras/tipos-api";

/**
 * Ficha 08h, T3 (pantalla): rótulo único, días en la etapa, chips, línea de pasos, botones según `puede`, diálogos de etapa, mover la llegada
 * esperada, avisos de Inicio y Administración → Aprobadores. La API decide todo; aquí solo se comprueba lo que se muestra con lo que trae.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

let n = 0;
function cambio(x: Partial<EtapaCambioApi>): EtapaCambioApi {
  n += 1;
  return { id: `ec-${n}`, accion: "crear", desde: null, hacia: "negociacion", motivo: null, en_sustitucion: false, sin_aprobacion: false, revision: 1, usuario_nombre: "Comprador Uno", rol: "comprador", created_at: "2026-12-01T15:00:00Z", ...x };
}

/** C-000012 en una etapa previa a la OC (borrador), con permisos y su historial. */
function enEtapa(etapa: NonNullable<CompraApi["etapa"]>, extra: Partial<CompraApi> = {}, puede: Partial<CompraApi["puede"]> = {}): CompraApi {
  const c = compraApiC12();
  const previa = etapa !== "oc_emitida" && etapa !== "desestimada";
  return {
    ...c,
    estado: previa ? "borrador" : etapa === "desestimada" ? "cancelada" : "confirmada",
    confirmada_por: previa || etapa === "desestimada" ? null : c.confirmada_por,
    etapa,
    puede: { ...c.puede, confirmar: false, ...puede },
    ...extra,
  };
}

const PROPUESTA = cambio({ accion: "proponer", desde: "negociacion", hacia: "propuesta", usuario_nombre: "Comprador Uno" });
const APROBO_JPA = cambio({ accion: "aprobar_jpa", desde: "propuesta", hacia: "aprobacion_jpa", usuario_nombre: "Jefa JPA", rol: "planner" });

function aprobadores(extra: Partial<AprobadoresApi> = {}): AprobadoresApi {
  return {
    jpa: [{ id: "a-jpa", externo: false, perfil_id: "p-jpa", nombre: "Jefa JPA", email: "jpa@ejemplo.test", activo: true }],
    sa: [
      { id: "a-sa", externo: false, perfil_id: "p-sa", nombre: "Sub SA", email: "sa@ejemplo.test", activo: true },
      { id: "a-sa2", externo: false, perfil_id: "p-sa2", nombre: null, email: "sa2@ejemplo.test", activo: false },
    ],
    externos_sa: [],
    candidatos: [
      { id: "p-sa", nombre: "Sub SA", email: "sa@ejemplo.test", rol: "planner" },
      { id: "p-z", nombre: "Zoila", email: "z@ejemplo.test", rol: "comprador" },
      { id: "p-a", nombre: "Ana", email: "a@ejemplo.test", rol: "gerente_compras" },
    ],
    ...extra,
  };
}

describe("rótulo, días y chips de la lista (§4.1)", () => {
  it("un solo rótulo por compra con su tono; el saldo cerrado dice cuánto se canceló", () => {
    expect(rotuloCompra(enEtapa("negociacion"))).toMatchObject({ codigo: "negociacion", texto: "Negociación", tono: "neutro" });
    expect(rotuloCompra(enEtapa("aprobacion_jpa"))).toMatchObject({ texto: "Aprobación JPA", tono: "marca" });
    expect(rotuloCompra(enEtapa("desestimada"))).toMatchObject({ texto: "Desestimada", tono: "alerta" });
    expect(rotuloCompra(compraApiC12SaldoCerrado()).texto).toBe("Recibida · saldo cancelado (200 u)");
    // Sin `etapa` (fila anterior a la 0054) se deriva de `estado`.
    expect(rotuloCompra({ ...compraApiC12(), estado: "borrador", etapa: undefined }).texto).toBe("Negociación");
  });

  it("«hace N días» solo antes de la OC y con `etapa_desde`", () => {
    const c = enEtapa("propuesta", { etapa_desde: "2026-12-01T15:00:00Z" });
    expect(textoDiasEnEtapa(c, "2026-12-08")).toBe("hace 7 días");
    expect(textoDiasEnEtapa(c, "2026-12-02")).toBe("hace 1 día");
    expect(textoDiasEnEtapa(c, "2026-12-01")).toBe("en la etapa desde hoy");
    expect(textoDiasEnEtapa(c, undefined)).toBeNull();
    expect(textoDiasEnEtapa(enEtapa("propuesta"), "2026-12-08")).toBeNull();
    expect(textoDiasEnEtapa(enEtapa("oc_emitida", { etapa_desde: "2026-12-01T15:00:00Z" }), "2026-12-08")).toBeNull();
  });

  it("los grupos de chips: antes de la OC, por aprobar por mí (según `puede`), OC emitida, recibidas y cerradas", () => {
    const cs = [
      enEtapa("negociacion"),
      enEtapa("propuesta", {}, { aprobar: true }),
      enEtapa("aprobacion_jpa", {}, { aprobar_en_sustitucion: true }),
      enEtapa("oc_emitida"),
      compraApiC12SaldoCerrado(),
      enEtapa("desestimada"),
    ];
    expect(conteosGrupoEtapa(cs)).toEqual({ antes_oc: 3, por_aprobar: 2, oc_emitida: 1, recibidas: 1, cerradas: 1 });
    expect(enGrupoEtapa(cs[0], "por_aprobar")).toBe(false);
    expect(grupoDeEstadoViejo("borrador")).toBe("antes_oc");
    expect(grupoDeEstadoViejo("cancelada")).toBe("cerradas");
    expect(grupoDeEstadoViejo("otro")).toBeNull();
    expect(grupoDeEstadoViejo(null)).toBeNull();
  });

  it("las tablas que solo traen `estado` dicen «Sin OC emitida» y «OC emitida»", () => {
    expect(ETIQUETA_ESTADO_SEGUN_OC.borrador).toBe("Sin OC emitida");
    expect(ETIQUETA_ESTADO_SEGUN_OC.confirmada).toBe("OC emitida");
  });
});

describe("línea de pasos (§4.2)", () => {
  it("marca hechos, el actual y pendientes con quién movió cada uno", () => {
    const l = lineaDePasos(enEtapa("aprobacion_jpa", { etapas: [cambio({}), PROPUESTA, APROBO_JPA] }));
    expect(l.pasos.map((p) => p.estado)).toEqual(["hecho", "hecho", "actual", "pendiente", "pendiente"]);
    expect(l.pasos[2].quien).toMatch(/^Jefa JPA · /);
    expect(l.pasos[0].quien).toMatch(/^Comprador Uno · /);
    expect(l.desestimada).toBeNull();
    expect(l.devuelta).toBeNull();
  });

  it("después de una devolución vale la ronda nueva y se ve quién la devolvió y por qué", () => {
    const etapas = [cambio({}), PROPUESTA, APROBO_JPA, cambio({ accion: "devolver", desde: "aprobacion_jpa", hacia: "negociacion", motivo: "Precio alto", usuario_nombre: "Sub SA" })];
    const l = lineaDePasos(enEtapa("negociacion", { etapas }));
    expect(l.pasos.map((p) => p.estado)).toEqual(["actual", "pendiente", "pendiente", "pendiente", "pendiente"]);
    expect(l.pasos[2].quien).toBeNull();
    expect(l.pasos[0].quien).toMatch(/^Devuelta por Sub SA · /);
    expect(l.devuelta?.texto).toMatch(/^Devuelta a negociación por Sub SA · .*, desde Aprobación JPA$/);
    expect(l.devuelta?.motivo).toBe("Precio alto");
  });

  it("si la compra ya avanzó tras una devolución, Negociación vuelve a mostrar quién la creó (no quién la devolvió)", () => {
    const devolvio = cambio({ accion: "devolver", desde: "aprobacion_jpa", hacia: "negociacion", motivo: "Precio alto", usuario_nombre: "Sub SA" });
    const etapas = [cambio({}), PROPUESTA, APROBO_JPA, devolvio, PROPUESTA, APROBO_JPA];
    const l = lineaDePasos(enEtapa("aprobacion_jpa", { etapas }));
    expect(l.pasos[0].quien).toMatch(/^Comprador Uno · /);
    expect(l.pasos[0].quien).not.toContain("Devuelta");
    expect(l.devuelta).toBeNull();
  });

  it("una desestimada tacha lo que no hizo y lleva su motivo; la sustitución queda anotada", () => {
    const sust = cambio({ accion: "aprobar_jpa", desde: "propuesta", hacia: "aprobacion_jpa", en_sustitucion: true, motivo: "JPA de licencia", usuario_nombre: "Admin" });
    const etapas = [cambio({}), PROPUESTA, sust, cambio({ accion: "desestimar", desde: "aprobacion_jpa", hacia: "desestimada", motivo: "Ya no va", usuario_nombre: "Admin" })];
    const l = lineaDePasos(enEtapa("desestimada", { etapas }));
    expect(l.pasos.map((p) => p.estado)).toEqual(["hecho", "hecho", "hecho", "omitido", "omitido"]);
    expect(l.pasos[2].nota).toBe("En sustitución: JPA de licencia");
    expect(l.desestimada?.motivo).toBe("Ya no va");
    expect(l.desestimada?.texto).toContain("desde Aprobación JPA");
  });

  it("«Sin aprobación»: JPA y SA en gris con el texto de la carga inicial y su motivo", () => {
    const etapas = [cambio({ accion: "importar", hacia: "oc_emitida", sin_aprobacion: true, motivo: "Compras de octubre", usuario_nombre: "Admin" })];
    const l = lineaDePasos(enEtapa("oc_emitida", { etapas, sin_aprobacion: true, origen: "carga_inicial" }));
    expect(l.pasos.map((p) => p.estado)).toEqual(["hecho", "sin_aprobacion", "sin_aprobacion", "sin_aprobacion", "actual"]);
    expect(l.pasos[2].nota).toBe("Sin aprobación: carga inicial");
    expect(l.sinAprobacion).toEqual({ texto: "Sin aprobación: carga inicial", motivo: "Compras de octubre" });
    const migrada = lineaDePasos(enEtapa("oc_emitida", { etapas: [cambio({ accion: "migracion", hacia: "oc_emitida", sin_aprobacion: true })], sin_aprobacion: true }));
    expect(migrada.sinAprobacion?.texto).toBe("Sin aprobación: compra anterior a las etapas");
  });

  it("el render lleva el estado en texto, el paso actual con aria-current y el historial", () => {
    const h = html(createElement(LineaDePasos, { compra: enEtapa("propuesta", { etapas: [cambio({}), PROPUESTA] }) }));
    expect(h).toContain('aria-label="Etapas de la compra"');
    expect(h).toContain('aria-current="step"');
    expect(h).toContain("(etapa actual)");
    expect(h).toContain("Historial de etapas (2)");
    expect(h).toContain("Enviada a aprobación por Comprador Uno");
    expect(h).toContain("sm:grid-cols-5");
  });

  it("textos del historial", () => {
    expect(textoCambioEtapa(cambio({ accion: "devolver", motivo: "Precio", usuario_nombre: "S1" }))).toBe("Devuelta a negociación por S1: Precio");
    expect(textoCambioEtapa(cambio({ accion: "aprobar_sa", en_sustitucion: true, motivo: "SA fuera", usuario_nombre: "Admin" }))).toBe("Aprobada como SA por Admin (en sustitución): SA fuera");
    expect(textoCambioEtapa(cambio({ accion: "importar", hacia: "oc_emitida", sin_aprobacion: true, usuario_nombre: "Admin" }))).toBe("Carga inicial sin aprobación por Admin");
    expect(textoCambioEtapa(cambio({ accion: "migracion", hacia: "oc_emitida" }))).toBe("Etapa asignada al pasar a las etapas: OC emitida");
  });
});

describe("botones y notas del detalle (§4.2)", () => {
  it("solo lo que dice `puede`, en orden; «Emitir OC» con `emitir_oc` o con el alias `confirmar` en Aprobación SA", () => {
    const todo = { proponer: true, aprobar: true, aprobar_en_sustitucion: true, emitir_oc: true, mover_llegada: true, devolver: true, desestimar: true };
    expect(botonesEtapa({ ...enEtapa("propuesta", {}, todo), paso_pendiente: "jpa" }).map((b) => b.texto)).toEqual([
      "Enviar a aprobación",
      "Aprobar como JPA",
      "Aprobar en sustitución…",
      "Emitir OC",
      "Mover llegada esperada…",
      "Devolver a negociación",
      "Desestimar",
    ]);
    expect(botonesEtapa(enEtapa("aprobacion_jpa", {}, { aprobar: true })).map((b) => b.texto)).toEqual(["Aprobar como SA"]);
    expect(botonesEtapa(enEtapa("negociacion"))).toEqual([]);
    expect(botonesEtapa(enEtapa("aprobacion_sa", {}, { confirmar: true })).map((b) => b.boton)).toEqual(["emitir_oc"]);
    expect(botonesEtapa(enEtapa("negociacion", {}, { confirmar: true }))).toEqual([]);
    // `emitir_oc: false` explícito gana sobre el alias.
    expect(botonesEtapa(enEtapa("aprobacion_sa", {}, { confirmar: true, emitir_oc: false }))).toEqual([]);
    expect(botonesEtapa(enEtapa("desestimada", {}, { desestimar: true })).find((b) => b.boton === "desestimar")?.variante).toBe("peligro");
  });

  it("cada botón dispara su acción de la API (aprobar según el paso pendiente)", () => {
    expect(accionDeBoton("proponer", null)).toEqual({ accion: "proponer", sustitucion: false });
    expect(accionDeBoton("aprobar", "jpa")).toEqual({ accion: "aprobar_jpa", sustitucion: false });
    expect(accionDeBoton("aprobar_sustitucion", "sa")).toEqual({ accion: "aprobar_sa", sustitucion: true });
    expect(accionDeBoton("aprobar", "oc")).toBeNull();
    expect(accionDeBoton("emitir_oc", "oc")).toBeNull();
    expect(accionDeBoton("mover_llegada", null)).toBeNull();
  });

  it("la nota dice qué falta y quién aprueba; en aprobación, que el contenido está congelado", () => {
    expect(notaEtapa(enEtapa("negociacion", {}, { proponer: true }), null)).toBe("Negociación: suma en el flujo como compra sin OC. Cuando esté lista, envíala a aprobación.");
    expect(notaEtapa(enEtapa("negociacion", { lineas: [] }), null)).toContain("Agrega al menos una línea");
    const p = notaEtapa(enEtapa("propuesta"), aprobadores());
    expect(p).toContain("espera la aprobación de JPA (Jefa JPA)");
    expect(p).toContain("sus líneas y su cabecera no se editan");
    // El aprobador desactivado no cuenta.
    expect(notaEtapa(enEtapa("aprobacion_jpa"), aprobadores())).toContain("espera la aprobación de SA (Sub SA)");
    expect(notaEtapa(enEtapa("propuesta"), aprobadores({ jpa: [] }))).toContain("nadie designado: un administrador puede aprobar en sustitución");
    expect(notaEtapa(enEtapa("aprobacion_sa"), null)).toContain("lista para emitir la OC");
    expect(notaEtapa(enEtapa("oc_emitida"), null)).toBeNull();
    expect(contenidoCongelado(enEtapa("propuesta"))).toBe(true);
    expect(contenidoCongelado(enEtapa("negociacion"))).toBe(false);
  });
});

describe("diálogos de etapa (§4.2, R-11)", () => {
  it("motivo obligatorio en devolver, desestimar y toda sustitución; desestimar es peligro", () => {
    expect(textosDialogoEtapa("proponer", false, "C-1")).toMatchObject({ titulo: "Enviar C-1 a aprobación", pideMotivo: false, peligro: false });
    expect(textosDialogoEtapa("aprobar_jpa", false, "C-1")).toMatchObject({ titulo: "Aprobar C-1 como JPA", pideMotivo: false, aviso: null });
    expect(textosDialogoEtapa("aprobar_sa", true, "C-1")).toMatchObject({ titulo: "Aprobar C-1 como SA en sustitución", pideMotivo: true, boton: "Aprobar en sustitución" });
    expect(textosDialogoEtapa("devolver", false, "C-1")).toMatchObject({ pideMotivo: true, peligro: false });
    expect(textosDialogoEtapa("desestimar", false, "C-1")).toMatchObject({ pideMotivo: true, peligro: true });
    expect(textosDialogoEtapa("desestimar", false, "C-1").aviso).toContain("No se puede deshacer");
  });

  it("validación del motivo (1 a 300)", () => {
    expect(errorMotivoEtapa(true, "   ")).toBe("Escribe el motivo.");
    expect(errorMotivoEtapa(true, "Precio")).toBeNull();
    expect(errorMotivoEtapa(false, "")).toBeNull();
    expect(errorMotivoEtapa(true, "x".repeat(301))).toContain("300");
  });

  it("resumen de lo que se aprueba, quién la propuso y el aviso tras el cambio", () => {
    expect(resumenParaAprobar(compraApiC12())).toBe("1 línea · 500 u · S/ 19,000.00 · llegada esperada nov-26 (1 entrega)");
    expect(textoPropuestaPor({ etapas: [cambio({}), PROPUESTA] })).toMatch(/^Propuesta por Comprador Uno · /);
    expect(textoPropuestaPor({ etapas: [] })).toBeNull();
    expect(textoEtapaHecha("C-1", "aprobar_sa")).toBe("C-1 quedó en Aprobación SA: lista para emitir la OC. Queda en el historial.");
    expect(textoEtapaHecha("C-1", "devolver")).toContain("volvió a Negociación");
  });

  it("el diálogo de desestimar pide el motivo y avisa que no se deshace; el de aprobar muestra quién la propuso", () => {
    const base = { onHecho: noop, onRecargar: noop, onCerrar: noop };
    const d = html(createElement(DialogoEtapa, { ...base, compra: enEtapa("negociacion"), accion: "desestimar" }));
    for (const t of ["Desestimar C-000012", "Motivo*", "No se puede deshacer", "Volver", "1 línea · 500 u"]) expect(d, t).toContain(t);
    const a = html(createElement(DialogoEtapa, { ...base, compra: enEtapa("propuesta", { etapas: [cambio({}), PROPUESTA] }), accion: "aprobar_jpa" }));
    expect(a).toContain("Aprobar C-000012 como JPA");
    expect(a).toContain("Propuesta por Comprador Uno");
    expect(a).not.toContain("Motivo");
    const s = html(createElement(DialogoEtapa, { ...base, compra: enEtapa("propuesta"), accion: "aprobar_jpa", sustitucion: true }));
    expect(s).toContain("Motivo de la sustitución*");
  });
});

describe("Emitir OC (§4.2)", () => {
  it("la OC es obligatoria al emitir y viaja solo si cambia", () => {
    expect(errorOcEmitir("  ")).toBe("Escribe el número de OC para emitirla.");
    expect(errorOcEmitir("OC-77")).toBeNull();
    expect(errorOcEmitir("-mal")).toBe(MENSAJE_OC_INVALIDA);
    expect(ocParaEmitir("OC-77", "OC-77")).toBeNull();
    expect(ocParaEmitir("OC-77", " OC-78 ")).toBe("OC-78");
    expect(ocParaEmitir(null, "OC-1")).toBe("OC-1");
  });
});

describe("mover la llegada esperada antes de la OC (§2.9)", () => {
  const conEmbarque = (): CompraApi => {
    const c = enEtapa("aprobacion_jpa", {}, { mover_llegada: true });
    const l = c.lineas[0];
    const e = { ...l.entregas[0], asignaciones: [{ id: "as-1", embarque: { id: "emb-1", codigo: "261101" }, paquete: null, unidades: 300 }], sin_embarque: 200 };
    return { ...c, lineas: [{ ...l, entregas: [e] }] };
  };

  it("solo se ofrece la parte suelta; lo asignado se mueve desde el embarque", () => {
    expect(entregasMovibles(compraApiC12())).toEqual([{ entrega_id: "e0000000-0000-4000-8000-000000001200", rotulo: "Línea 1 · ALFA", periodo: "2026-11", sueltas: 500, enEmbarque: [] }]);
    expect(entregasMovibles(conEmbarque())[0]).toMatchObject({ sueltas: 200, enEmbarque: ["300 u en el embarque 261101"] });
  });

  it("los meses empiezan después de k' y nunca antes de la compra", () => {
    expect(mesesParaMoverLlegada("2026-11", "2026-10-14", 3)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(mesesParaMoverLlegada("2026-09", "2026-12-04", 2)).toEqual(["2026-12", "2027-01"]);
  });

  it("el cuerpo de la ruta de 08e con `entregas`, o qué falta", () => {
    const c = compraApiC12();
    const v = { entregas: ["e-1"], periodo: "2027-01", causa: "produccion" as const, motivo: " Atraso " };
    expect(cuerpoMoverLlegada(c, { ...v, entregas: [] }, "2026-11").pista).toBe("Elige al menos una llegada.");
    expect(cuerpoMoverLlegada(c, { ...v, periodo: "" }, "2026-11").pista).toBe("Elige el mes de llegada esperada.");
    expect(cuerpoMoverLlegada(c, { ...v, periodo: "2026-11" }, "2026-11").pista).toBe("El mes nuevo debe ser dic-2026 o posterior.");
    expect(cuerpoMoverLlegada(c, { ...v, causa: null }, "2026-11").pista).toBe("Elige la causa.");
    expect(cuerpoMoverLlegada(c, { ...v, motivo: " " }, "2026-11").pista).toBe("Escribe el motivo.");
    expect(cuerpoMoverLlegada(c, v, "2026-11")).toEqual({
      cuerpo: { tipo: "compra", compra_id: c.id, revision: c.revision, periodo: "2027-01", entregas: ["e-1"], motivo: "Atraso", causa: "produccion", k_prima: "2026-11" },
      pista: null,
    });
    expect(textoLlegadaMovida("C-1", { desde: ["2026-12", "2026-11", "2026-12"], hacia: "2027-01", unidades: 300 })).toBe(
      "C-1: 300 u de nov-2026, dic-2026 pasan a ene-2027 como llegada esperada. La etapa y las aprobaciones no cambian; queda en el historial.",
    );
  });

  it("el diálogo lista las llegadas, la entera en embarque sin casilla, y «Mover» espera a la vista previa", () => {
    const h = html(createElement(DialogoMoverLlegada, { compra: conEmbarque(), kPrima: "2026-11", onMovida: noop, onRecargar: noop, onCerrar: noop }));
    for (const t of ["Mover la llegada esperada de C-000012", "Llegadas que mueves*", "200 u sin embarque", "300 u en el embarque 261101: no se mueve desde aquí.", "Nuevo mes de llegada esperada*", "Causa*", "Motivo*", "Revisar", "Mover"]) expect(h, t).toContain(t);
    // 0.32.6: «Mover» no queda desactivado; sin cuerpo válido, pulsarlo dice qué falta al pie (el `title` no se ve en el celular).
    expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>Mover<\/button>/);
    expect(h).toContain('role="status"');
    expect(h).not.toContain("title=\"Primero revisa");
    const sinK = html(createElement(DialogoMoverLlegada, { compra: conEmbarque(), kPrima: null, onMovida: noop, onRecargar: noop, onCerrar: noop }));
    expect(sinK).toContain("Todavía no hay un mes publicado");
  });
});

describe("Inicio: avisos de aprobación (§4.3)", () => {
  const resumen = (mias: { jpa: number; sa: number }, por_emitir: number) => ({ mias, por_emitir, por_etapa: { negociacion: 0, propuesta: 0, aprobacion_jpa: 0, aprobacion_sa: 0, oc_emitida: 0, desestimada: 0 } });

  it("uno por paso y otro para quien emite; con todo en 0, nada", () => {
    expect(avisosAprobacion(resumen({ jpa: 3, sa: 1 }, 2))).toEqual([
      { texto: "Tienes 3 compras esperando tu aprobación como JPA", enlace: HREF_POR_APROBAR },
      { texto: "Tienes 1 compra esperando tu aprobación como SA", enlace: HREF_POR_APROBAR },
      { texto: "2 compras aprobadas por SA esperan su OC", enlace: HREF_POR_EMITIR },
    ]);
    expect(avisosAprobacion(resumen({ jpa: 0, sa: 0 }, 1))[0].texto).toBe("1 compra aprobada por SA espera su OC");
    expect(avisosAprobacion(resumen({ jpa: 0, sa: 0 }, 0))).toEqual([]);
    expect(avisosAprobacion(null)).toEqual([]);
    expect(HREF_POR_APROBAR).toContain("viaje=todos");
  });

  it("el render enlaza a la lista filtrada y no aparece si no hay nada", () => {
    const h = html(createElement(AvisoAprobacionesVista, { resumen: resumen({ jpa: 2, sa: 0 }, 0) }));
    expect(h).toContain("Tienes 2 compras esperando tu aprobación como JPA");
    expect(h).toContain(`href="${HREF_POR_APROBAR.replace(/&/g, "&amp;")}"`);
    expect(html(createElement(AvisoAprobacionesVista, { resumen: resumen({ jpa: 0, sa: 0 }, 0) }))).toBe("");
  });
});

describe("Administración → Aprobadores de compras (§4.3)", () => {
  it("la ve el admin y el gerente (solo lectura); el planner y el comprador no, ni por URL", () => {
    const ven = ROLES.filter((r: Rol) => puedeVerAprobadores(r));
    expect(ven.sort()).toEqual(["admin", "gerente_compras"]);
    expect(ROLES.filter((r: Rol) => puedeDesignarAprobadores(r))).toEqual(["admin"]);
    for (const r of ROLES) expect(puedeVerRuta(r, "/administracion/aprobadores"), r).toBe(puedeVerAprobadores(r));
    const enlace = seccionesVisibles("admin").flatMap((s) => s.links).find((l) => l.href === "/administracion/aprobadores");
    expect(enlace).toMatchObject({ label: "Aprobadores de compras" });
    expect(enlace?.ayuda).toContain("JPA");
  });

  it("candidatos sin repetir, el PUT reemplaza el conjunto y quitar al último avisa", () => {
    const a = aprobadores();
    expect(candidatosDePaso(a, "sa").map((c) => c.nombre)).toEqual(["Ana", "Zoila"]);
    expect(candidatosDePaso(a, "jpa").map((c) => c.nombre)).toEqual(["Ana", "Sub SA", "Zoila"]);
    expect(idsDePaso(a, "sa", { agregar: "p-z" })).toEqual(["p-sa", "p-sa2", "p-z"]);
    expect(idsDePaso(a, "sa", { agregar: "p-sa" })).toEqual(["p-sa", "p-sa2"]);
    expect(idsDePaso(a, "sa", { quitar: "p-sa2" })).toEqual(["p-sa"]);
    expect(textoConfirmarQuitarAprobador(a, "jpa", a.jpa[0])).toContain("No queda nadie más en JPA");
    // El otro SA está desactivado: quitar a Sub SA también deja el paso sin nadie que apruebe.
    expect(textoConfirmarQuitarAprobador(a, "sa", a.sa[0])).toContain("No queda nadie más en SA");
    expect(textoConfirmarQuitarAprobador(a, "sa", a.sa[1])).not.toContain("No queda nadie");
    expect(avisosSinAprobador(a)).toEqual([]);
    expect(avisosSinAprobador({ jpa: [], sa: [a.sa[1]] })).toHaveLength(2);
    expect(esAprobadorDesignado(a, "p-sa2")).toBe(true);
    expect(esAprobadorDesignado(a, "p-z")).toBe(false);
    expect(esAprobadorDesignado(null, "p-sa")).toBe(false);
  });

  it("cada paso lista a los designados, marca al desactivado y, en solo lectura, no ofrece quitar ni agregar", () => {
    const props = { paso: "sa" as const, datos: aprobadores(), ocupado: false, onQuitar: noop, onAgregar: noop };
    const admin = html(createElement(PasoAprobadores, { ...props, soloLectura: false }));
    for (const t of ["Aprobación SA", "Sub SA", "sa2@ejemplo.test", "Desactivado: no aprueba", "Quitar", "Agregar aprobador SA"]) expect(admin, t).toContain(t);
    const gerente = html(createElement(PasoAprobadores, { ...props, soloLectura: true }));
    expect(gerente).toContain("Sub SA");
    expect(gerente).not.toContain("Quitar");
    expect(gerente).not.toContain("Agregar aprobador");
    // El gerente recibe la lista sin correos (la API no se los manda): ve el nombre y, sin nombre, «Usuario sin nombre».
    const sinCorreos = aprobadores({ sa: aprobadores().sa.map((x) => ({ id: x.id, externo: false as const, perfil_id: x.perfil_id, nombre: x.nombre, activo: x.activo })) });
    const gerenteApi = html(createElement(PasoAprobadores, { ...props, datos: sinCorreos, soloLectura: true }));
    expect(gerenteApi).toContain("Sub SA");
    expect(gerenteApi).toContain("Usuario sin nombre");
    expect(gerenteApi).not.toContain("@ejemplo.test");
    expect(textoAprobadores(sinCorreos.sa)).toBe("Sub SA");
    const vacio = html(createElement(PasoAprobadores, { ...props, datos: aprobadores({ sa: [] }), soloLectura: true }));
    expect(vacio).toContain("Nadie designado");
  });
});

describe("captura: llegada esperada de la cabecera (§2.9)", () => {
  it("prellena las líneas nuevas si es un mes que el formulario ofrece; si no, el mes siguiente a la compra", () => {
    expect(mesInicialLinea("2026-10-14", "2027-02")).toBe("2027-02");
    expect(mesInicialLinea("2026-10-14", "")).toBe("2026-11");
    expect(mesInicialLinea("2026-10-14", "2020-01")).toBe("2026-11");
  });
});
