import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Requisitos, ResultadoImportacion, UsuariosPrototipo, VistaPreviaDecisiones } from "../src/app/(app)/administracion/mesa-importar/importador";
import {
  anioDelArchivo,
  avisosAgregados,
  candidatosAsignables,
  claveVistaPrevia,
  cuerpoImportar,
  decisionesDeArchivos,
  elegirHuerfana,
  ELECCIONES_VACIAS,
  entradasDeArchivo,
  erroresDeArchivos,
  grupoDeHuerfana,
  hayDatosJson,
  malClasificadoBloqueado,
  malMarcado,
  marcarMalClasificado,
  motivosNoImportar,
  motivosNoPrevisualizar,
  NO_IMPORTAR,
  nombreDelCuerpo,
  pideVerificar,
  quitarAsignacion,
  recordarCandidatos,
  requisitosImportar,
  resumenArchivo,
  textoAprobado,
  textoAvisoDecision,
  textoMotivoHuerfana,
  textoResultado,
  usuariosSinPerfil,
  type ArchivoDecisiones,
  type Elecciones,
} from "../src/app/(app)/administracion/mesa-importar/vista";
import { TablaTiendas, TEXTO_REPARTIDA } from "../src/app/(app)/planificacion/mesa/tabla-tiendas";
import { calcularLamina, eleccionInicial, SIN_EDICIONES } from "../src/app/(app)/planificacion/mesa/vista";
import { umbralSinVistaPrevia } from "../src/app/(app)/planificacion/mesa/vista-composicion";
import { importarDecisionesSchema } from "@/lib/mesa/esquemas";
import type { DecisionPreviaApi, VistaPreviaDecisionesApi } from "@/lib/mesa/tipos-api";
import { detalle, ID, opciones, TIENDAS_L1, Y } from "./mesa.pantalla.fixture";

/**
 * 07j E1c · pantalla «Migración del prototipo (una vez)» (ficha «Láminas desde Vector2», §4.2) y cambios de la mesa (§4.3): lógica pura de
 * `mesa-importar/vista.ts`, render de servidor (como un teléfono de 390 px) de los requisitos, la vista previa, los usuarios y el resultado, el
 * rótulo «repartida al importar» y comprobaciones estáticas. Cifras y nombres inventados.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const G_POLOS = "00000000-0000-4000-8000-0000000000c1";
const G_RI_PIJ = "00000000-0000-4000-8000-0000000000c2";
const G_URB_PIJ = "00000000-0000-4000-8000-0000000000c3";
const G_CAMISA = "00000000-0000-4000-8000-0000000000c4";
const G_CAMISA_2 = "00000000-0000-4000-8000-0000000000c5";
const P_ANA = "00000000-0000-4000-8000-0000000000d1";
const AA = String(Y).slice(2);
const AA1 = String(Y + 1).slice(2);

/** Un documento del prototipo con la forma real (claves de año por patrón). */
const doc = (extra: Record<string, unknown> = {}) => ({
  gen: "HOMBRE",
  mundo: "URBANO",
  titulo: "POLOS",
  [`d${AA}`]: { src: "claudio", val: 1200 },
  [`d${AA1}`]: { src: "claudio", tiendas: 1300, benavides: 80, val: 1380 },
  tiendas: { [`c${AA}`]: { T2: 300 }, [`p${AA1}`]: { T2: 320 } },
  por: "ana",
  at: `${Y}-11-20T15:00:00Z`,
  ...extra,
});

function archivo(nombre: string, json: unknown, huella = "a".repeat(64)): ArchivoDecisiones {
  return { nombre, tamano: 2048, huella, entradas: entradasDeArchivo(nombre, json), error: null };
}

function decision(extra: Partial<DecisionPreviaApi> = {}): DecisionPreviaApi {
  return {
    id: "h-urbano-polos-proto",
    titulo_prototipo: "POLOS",
    lamina_id: "h-urbano-polos",
    lamina_nueva: false,
    gml: { id: G_POLOS, nombre: "Urbano · Polos" },
    mal_clasificado: null,
    resolucion: "exacta",
    tipo: "aprobacion",
    fuente: { cierre: "claudio", siguiente: "vector2" },
    aprobado: { cierre: 1200, tiendas: 1300, aperturas: 80 },
    claudio_hoy: { cierre: 1180, siguiente: 1250 },
    vector2_hoy: { cierre: 1150, siguiente: 1260 },
    ajustadas: { cierre: 1, siguiente: 2 },
    repartidas: { cierre: 3, siguiente: 3 },
    metodo: "claudio",
    por_tienda: {
      cierre: [
        { tienda_id: ID.T1, codigo: "T1", nombre: "Tienda T1", u: 600, origen: "repartida" },
        { tienda_id: ID.T2, codigo: "T2", nombre: "Tienda T2", u: 300, origen: "ajustada" },
      ],
      siguiente: [
        { tienda_id: ID.T1, codigo: "T1", nombre: "Tienda T1", u: 980, origen: "repartida" },
        { tienda_id: ID.T5, codigo: "T5", nombre: "Tienda Cinco", u: 80, origen: "apertura" },
      ],
    },
    avisos: ["vector2_distinto"],
    fecha_origen: `${Y}-11-20T15:00:00Z`,
    por: "ana",
    ...extra,
  };
}

function vista(extra: Partial<VistaPreviaDecisionesApi> = {}): VistaPreviaDecisionesApi {
  return {
    anio: Y,
    corrida: { id: ID.CORRIDA, k_prima: `${Y}-11` },
    decisiones: [
      decision(),
      decision({
        id: "m-ri-pijamas",
        titulo_prototipo: "PIJAMAS",
        lamina_id: "m-ri-pijamas",
        lamina_nueva: true,
        gml: { id: G_RI_PIJ, nombre: "Ropa interior · Pijamas" },
        mal_clasificado: { gml_id: G_URB_PIJ, nombre: "Urbano · Pijamas", premarcado: true },
        resolucion: "plural",
        avisos: ["lamina_chica", "lejos_de_claudio"],
      }),
    ],
    ya_importadas: ["h-urbano-jeans"],
    con_versiones_posteriores: [],
    huerfanas: [
      { id: "m-casual-formal-vestidos", gen: "MUJER", mundo: "CASUAL+FORMAL", titulo: "VESTIDOS", motivo: "mundo_compuesto", candidatos: [] },
      {
        id: "h-urbano-camisas-x",
        gen: "HOMBRE",
        mundo: "URBANO",
        titulo: "CAMISAS X",
        motivo: "varios_candidatos",
        candidatos: [
          { gml_id: G_CAMISA, nombre: "Urbano · Camisas" },
          { gml_id: G_CAMISA_2, nombre: "Urbano · Camisas MC" },
        ],
      },
      { id: "i-ninas-polos", gen: "INFANTIL", mundo: "Niñas · URBANO", titulo: "POLOS", motivo: "duplicada", candidatos: [] },
    ],
    laminas: { nuevas: 1, promovidas: 1, otras_vacias: [] },
    usuarios: [
      { por: "ana", decisiones: 2, perfil_id: P_ANA },
      { por: "luisa", decisiones: 1, perfil_id: null },
    ],
    perfiles: [{ id: P_ANA, nombre: "Ana Admin", rol: "admin" }],
    repetida: false,
    huella_previa: "f".repeat(64),
    ...extra,
  };
}

describe("archivo de decisiones (§4.2 punto 2, §3.2)", () => {
  it("el archivo único da una decisión por documento, con su año por las claves; un documento suelto toma el nombre del archivo", () => {
    const a = archivo("decisiones.json", { "h-urbano-polos": doc(), "m-ri-pijamas": doc({ gen: "MUJER", mundo: "RI", titulo: "PIJAMA" }), version: 2 });
    const ds = decisionesDeArchivos([a]);
    expect(ds.map((d) => d.decision.id)).toEqual(["h-urbano-polos", "m-ri-pijamas"]);
    expect(resumenArchivo(a)).toEqual({ decisiones: 2, anio: String(Y) });
    expect(anioDelArchivo(ds)).toEqual({ anio: Y, error: null });
    // La entrada «version» no es un documento: se omite con su etiqueta «archivo › id».
    expect(erroresDeArchivos([a])).toEqual([expect.stringMatching(/^decisiones\.json › version: /)]);
    const suelto = archivo("h-casual-poleras.json", doc());
    expect(decisionesDeArchivos([suelto]).map((d) => d.decision.id)).toEqual(["h-casual-poleras"]);
  });
  it("un documento que repite el id de otro se omite y se dice cuál (gana el último leído)", () => {
    const a = archivo("decisiones.json", { "h-urbano-polos": doc() });
    const b = archivo("h-urbano-polos.json", doc({ titulo: "JEAN" }));
    expect(decisionesDeArchivos([a, b]).map((d) => [d.decision.id, d.decision.titulo])).toEqual([["h-urbano-polos", "JEAN"]]);
    expect(erroresDeArchivos([a, b])).toEqual(["decisiones.json › h-urbano-polos: se omite porque repite el id «h-urbano-polos»; se usa la de h-urbano-polos.json."]);
  });
  it("un datos.json da el mensaje de «ya no se importa» y bloquea la vista previa", () => {
    const a = archivo("datos.json", { meta: { corte: "x" }, laminas: [] });
    expect(hayDatosJson([a])).toBe(true);
    expect(erroresDeArchivos([a])[0]).toBe("datos.json: Este archivo es el datos.json del prototipo: ya no se importa. Sube el archivo de decisiones.");
    expect(motivosNoPrevisualizar({ puedeSeguir: true, decisiones: 0, anioError: null, datosJson: true })).toEqual(["Este archivo es el datos.json del prototipo: ya no se importa. Sube el archivo de decisiones."]);
  });
  it("sin claves de año o con años mezclados, el error de R-I10", () => {
    const sin = decisionesDeArchivos([archivo("d.json", { "h-a": { gen: "HOMBRE", mundo: "URBANO", titulo: "POLOS", por: "ana" } })]);
    expect(anioDelArchivo(sin)).toEqual({ anio: null, error: "El archivo no dice de qué año son las decisiones." });
    const otro = { [`d${Number(AA) + 1}`]: { src: "claudio", val: 10 } };
    const mezcla = decisionesDeArchivos([archivo("d.json", { "h-a": doc(), "h-b": { gen: "HOMBRE", mundo: "URBANO", titulo: "X", ...otro } })]);
    expect(anioDelArchivo(mezcla).error).toMatch(/años distintos/);
  });
  it("varios documentos sueltos: un id repetido cuenta una vez (gana el último); el nombre del cuerpo une los nombres hasta 200", () => {
    const a = archivo("h-a.json", doc({ titulo: "UNO" }));
    const b = archivo("h-a.json", doc({ titulo: "DOS" }), "b".repeat(64));
    expect(decisionesDeArchivos([a, b]).map((d) => d.decision.titulo)).toEqual(["DOS"]);
    expect(nombreDelCuerpo([a, b])).toBe("h-a.json, h-a.json");
    expect(nombreDelCuerpo(Array.from({ length: 30 }, () => a)).length).toBeLessThanOrEqual(200);
  });
});

describe("requisitos (§4.2 punto 1)", () => {
  it("catálogo y corrida vigente, en ese orden, con enlace a lo que falta", () => {
    const ok = requisitosImportar(opciones());
    expect(ok.puedeSeguir).toBe(true);
    expect(ok.requisitos.map((r) => [r.clave, r.ok])).toEqual([
      ["catalogo", true],
      ["corrida", true],
    ]);
    expect(ok.requisitos[1].texto).toBe("Corrida del motor vigente: venta hasta nov-26.");
    const sinCat = requisitosImportar(opciones({ avisos: [{ codigo: "mesa_sin_laminas", texto: "x", nivel: "atencion" }] }));
    expect(sinCat.puedeSeguir).toBe(false);
    expect(sinCat.requisitos[0]).toMatchObject({ ok: false, texto: "Crea las láminas desde Vector2 primero.", enlace: { href: "/planificacion/mesa?pestana=laminas" } });
    const sinCorrida = requisitosImportar(opciones({ mes_nuevo: true }));
    expect(sinCorrida.requisitos[1]).toMatchObject({ ok: false, texto: "Recalcula el motor en la mesa antes de importar.", enlace: { href: "/planificacion/mesa" } });
    expect(requisitosImportar(opciones({ solo_lectura: true })).puedeSeguir).toBe(false);
  });
  it("render: badges «listo»/«falta» y el enlace a la pestaña Láminas, de 44 px", () => {
    const s = html(createElement(Requisitos, { opciones: opciones({ avisos: [{ codigo: "mesa_sin_laminas", texto: "x", nivel: "atencion" }] }) }));
    expect(s).toContain(">falta<");
    expect(s).toContain(">listo<");
    expect(s).toMatch(/<a class="inline-flex min-h-11[^"]*" href="\/planificacion\/mesa\?pestana=laminas">Ir a la pestaña Láminas<\/a>/);
  });
});

describe("elecciones y cuerpo (§3.2, R-I8)", () => {
  const ds = decisionesDeArchivos([archivo("decisiones.json", { "h-urbano-polos-proto": doc(), "m-ri-pijamas": doc({ gen: "MUJER", mundo: "RI", titulo: "PIJAMA" }), "h-urbano-camisas-x": doc({ titulo: "CAMISAS X" }) })]);
  const arch = { nombre: "decisiones.json", huella: "a".repeat(64) };
  it("el cuerpo pasa el esquema del servidor: documentos, usuarios (elegidos o propuestos) y asignaciones ordenadas", () => {
    const p = vista();
    let e: Elecciones = { ...ELECCIONES_VACIAS, usuarios: { luisa: P_ANA } };
    e = elegirHuerfana(e, "h-urbano-camisas-x", G_CAMISA);
    e = marcarMalClasificado(e, p.decisiones[1], false);
    const c = cuerpoImportar({ archivo: arch, decisiones: ds, elecciones: e, usuariosVista: p.usuarios, simular: false, huellaPrevia: p.huella_previa });
    expect(c.huella_previa).toBe(p.huella_previa);
    expect(c.usuarios).toEqual([
      { por: "ana", perfil_id: P_ANA },
      { por: "luisa", perfil_id: P_ANA },
    ]);
    expect(c.asignaciones).toEqual([
      { decision_id: "h-urbano-camisas-x", gmls: [{ gml_id: G_CAMISA, rol: "propio" }] },
      { decision_id: "m-ri-pijamas", gmls: [{ gml_id: G_RI_PIJ, rol: "propio" }] },
    ]);
    expect(importarDecisionesSchema.safeParse(c).success).toBe(true);
    // La vista previa no lleva huella.
    expect(cuerpoImportar({ archivo: arch, decisiones: ds, elecciones: e, usuariosVista: null, simular: true })).not.toHaveProperty("huella_previa");
  });
  it("[D9]: desmarcar manda solo el propio; volver a marcar quita la asignación (el servidor lo premarca) y «verificar» se conserva", () => {
    const d = vista().decisiones[1];
    const des = marcarMalClasificado(ELECCIONES_VACIAS, d, false);
    expect(des.asignaciones["m-ri-pijamas"]).toEqual({ gml_id: G_RI_PIJ, mal: null, origen: "d9", verificar: true });
    // La siguiente vista previa la trae «asignada» y con el mal clasificado desmarcado: sigue pidiendo verificar.
    const asignada = { ...d, resolucion: "asignada" as const, mal_clasificado: { ...d.mal_clasificado!, premarcado: false } };
    expect(pideVerificar(asignada, des)).toBe(true);
    expect(marcarMalClasificado(des, asignada, true).asignaciones).toEqual({});
    // La casilla sigue la elección del admin antes de la siguiente vista previa.
    expect(malMarcado(d, ELECCIONES_VACIAS)).toBe(true);
    expect(malMarcado(d, des)).toBe(false);
    expect(malMarcado(asignada, ELECCIONES_VACIAS)).toBe(false);
    // Ya en la lámina (importación anterior cortada): va marcado aunque se haya desmarcado, y la casilla no se toca.
    const enLamina = { ...asignada, mal_clasificado: { ...d.mal_clasificado!, premarcado: true }, avisos: ["mal_clasificado_en_lamina" as const] };
    expect(malMarcado(enLamina, des)).toBe(true);
    expect(malClasificadoBloqueado(enLamina)).toBe(true);
  });
  it("[D9] sobre una huérfana asignada: marcarlo manda el mal clasificado explícito", () => {
    const e = elegirHuerfana(ELECCIONES_VACIAS, "m-ri-pijamas", G_RI_PIJ);
    const d = { ...vista().decisiones[1], resolucion: "asignada" as const, mal_clasificado: { gml_id: G_URB_PIJ, nombre: "Urbano · Pijamas", premarcado: false } };
    expect(marcarMalClasificado(e, d, true).asignaciones["m-ri-pijamas"]).toMatchObject({ gml_id: G_RI_PIJ, mal: G_URB_PIJ, origen: "huerfana" });
  });
  it("«Asignar a…»: un GML, «No importar» (null) o sin asignar; quitar la asignación", () => {
    let e = elegirHuerfana(ELECCIONES_VACIAS, "x", NO_IMPORTAR);
    expect(e.asignaciones.x).toBeNull();
    e = elegirHuerfana(e, "x", "");
    expect(e.asignaciones).toEqual({});
    e = elegirHuerfana(e, "x", G_CAMISA);
    expect(quitarAsignacion(e, "x").asignaciones).toEqual({});
  });
  it("las compuestas nunca ofrecen «Asignar a…»; la marcada «No importar» recupera sus candidatos recordados", () => {
    const p = vista();
    const [compuesta, varios, dup] = p.huerfanas;
    const recordados = recordarCandidatos({}, p);
    expect(candidatosAsignables(compuesta, recordados)).toEqual([]);
    expect(candidatosAsignables({ ...compuesta, motivo: "linea_no_encontrada", candidatos: [{ gml_id: G_CAMISA, nombre: "x" }] }, recordados)).toEqual([]);
    expect(candidatosAsignables(varios, recordados)).toHaveLength(2);
    expect(candidatosAsignables(dup, recordados)).toEqual([]);
    expect(candidatosAsignables({ ...varios, motivo: "no_importar", candidatos: [] }, recordados)).toHaveLength(2);
  });
  it("la vista previa queda vieja si cambian el archivo o las asignaciones, no los perfiles (no entran en la huella)", () => {
    const base = claveVistaPrevia({ archivo: arch, decisiones: ds, elecciones: ELECCIONES_VACIAS });
    expect(claveVistaPrevia({ archivo: arch, decisiones: ds, elecciones: { ...ELECCIONES_VACIAS, usuarios: { ana: P_ANA } } })).toBe(base);
    expect(claveVistaPrevia({ archivo: arch, decisiones: ds, elecciones: elegirHuerfana(ELECCIONES_VACIAS, "x", G_CAMISA) })).not.toBe(base);
    expect(claveVistaPrevia({ archivo: { huella: "b".repeat(64) }, decisiones: ds, elecciones: ELECCIONES_VACIAS })).not.toBe(base);
  });
  it("importar pide vista previa al día, todos los perfiles y «Revisé»", () => {
    const p = vista();
    expect(usuariosSinPerfil(p, ELECCIONES_VACIAS)).toEqual(["luisa"]);
    expect(motivosNoImportar({ vistaPrevia: null, vieja: false, revisado: true, elecciones: ELECCIONES_VACIAS })).toEqual(["Primero pide la vista previa."]);
    expect(motivosNoImportar({ vistaPrevia: p, vieja: true, revisado: false, elecciones: ELECCIONES_VACIAS })).toEqual([
      "Cambiaste el archivo o las asignaciones: vuelve a pedir la vista previa.",
      "Asigna un perfil a luisa.",
      "Marca «Revisé la vista previa».",
    ]);
    expect(motivosNoImportar({ vistaPrevia: p, vieja: false, revisado: true, elecciones: { ...ELECCIONES_VACIAS, usuarios: { luisa: P_ANA } } })).toEqual([]);
    // «Sin asignar» explícito sobre una propuesta del servidor también falta.
    expect(usuariosSinPerfil(p, { usuarios: { ana: "", luisa: P_ANA } })).toEqual(["ana"]);
  });
});

describe("textos de la vista previa y del resultado", () => {
  it("motivos y avisos en español; un código desconocido no se traga", () => {
    expect(textoMotivoHuerfana("mundo_compuesto")).toMatch(/ya se dividió/);
    expect(textoMotivoHuerfana("otro_codigo")).toBe("Motivo no reconocido: «otro_codigo».");
    const d = decision();
    expect(textoAvisoDecision("vector2_distinto", d, Y)).toBe(`Fuente Vector2 (${Y + 1}: aprobado 1,300, Vector2 hoy 1,260): se respetará lo aprobado.`);
    expect(textoAprobado(d, Y, "Tienda Cinco")).toBe(`${Y}: 1,200 · ${Y + 1}: 1,300 + Tienda Cinco 80`);
    expect(avisosAgregados(vista()).map((a) => [a.codigo, a.n, a.tono])).toEqual([
      ["lejos_de_claudio", 1, "aviso"],
      ["vector2_distinto", 1, "aviso"],
      ["lamina_chica", 1, "neutro"],
    ]);
  });
  it("grupo de las huérfanas por género (Infantil por el subgénero del mundo)", () => {
    expect(grupoDeHuerfana({ gen: "HOMBRE", mundo: "URBANO" })).toBe("Hombre");
    expect(grupoDeHuerfana({ gen: "MUJER", mundo: null })).toBe("Mujer");
    expect(grupoDeHuerfana({ gen: "INFANTIL", mundo: "Niñas · URBANO" })).toBe("Infantil · Ninas");
    expect(grupoDeHuerfana({ gen: "OTROS", mundo: "X" })).toBe("Otros");
  });
  it("resultado: conteos o «No había nada nuevo que importar»", () => {
    const r = { repetida: false, decisiones: 3, laminas_creadas: 2, promovidos: 1, mal_clasificados: 1, otras_desactivadas: 0, grupos: 2, ya_importadas: 1, omitidas: [] };
    expect(textoResultado(r)).toBe("Importadas 3 decisiones · 2 láminas nuevas · 1 GML promovido desde Otras · 1 mal clasificado · 2 grupos de GMLE · 1 ya estaba importada.");
    expect(textoResultado({ ...r, repetida: true })).toBe("No había nada nuevo que importar.");
  });
});

describe("render de la vista previa (390 px, teclado)", () => {
  const props = (e: Elecciones = ELECCIONES_VACIAS) => ({ p: vista(), elecciones: e, apertura: "Tienda Cinco", recordados: {}, ocupado: false, onElecciones: noop });
  it("decisiones agrupadas y plegadas, con «nueva», «verificar», el [D9] premarcado y el reparto por tienda desplegable", () => {
    const s = html(createElement(VistaPreviaDecisiones, props()));
    expect(s).toMatch(/<details open=""[^>]*><summary[^>]*>Hombre <span[^>]*>\(1\)<\/span><\/summary>/);
    expect(s).toMatch(/<summary[^>]*>Mujer <span[^>]*>\(1\)<\/span><\/summary>/);
    expect(s).toContain(">nueva<");
    expect(s).toContain(">verificar<");
    expect(s).toMatch(/<input type="checkbox" aria-label="Urbano · Pijamas como mal clasificado de m-ri-pijamas"[^>]*checked=""\/>/);
    expect(s).toContain("+ Urbano · Pijamas como mal clasificado");
    expect(s).toContain('<summary class="min-h-11 cursor-pointer py-2.5 text-xs font-medium text-marca">Ver tiendas</summary>');
    expect(s).toContain("Las no ajustadas, repartidas con el motor por tienda.");
    // Primera columna fija y todo dentro del scroll horizontal de DataTable.
    expect(s).toContain("sticky left-0");
    expect(s).toContain("overflow-x-auto");
    expect(s).toContain("Ya importadas (1)");
  });
  it("el [D9] que no se puede mover sale desmarcado y deshabilitado", () => {
    const p = vista({ decisiones: [decision({ mal_clasificado: { gml_id: G_URB_PIJ, nombre: "Urbano · Pijamas", premarcado: false }, avisos: ["mal_clasificado_no_movible"] })] });
    const s = html(createElement(VistaPreviaDecisiones, { ...props(), p }));
    expect(s).toMatch(/<input type="checkbox" disabled=""[^>]*aria-label="Urbano · Pijamas como mal clasificado/);
  });
  it("huérfanas: «Asignar a…» solo en la de varios candidatos; la compuesta, sin selector", () => {
    const s = html(createElement(VistaPreviaDecisiones, props()));
    expect(s).toContain('aria-label="Asignar h-urbano-camisas-x a un GML"');
    expect(s).not.toContain('aria-label="Asignar m-casual-formal-vestidos a un GML"');
    expect(s).toContain("No importar");
    expect(s).toMatch(/Infantil · Ninas/);
  });
  it("una decisión asignada desde huérfana ofrece «Quitar asignación»", () => {
    const e = elegirHuerfana(ELECCIONES_VACIAS, "h-urbano-polos-proto", G_POLOS);
    const p = vista({ decisiones: [decision({ resolucion: "asignada" })] });
    const s = html(createElement(VistaPreviaDecisiones, { ...props(e), p }));
    expect(s).toContain(">Quitar asignación<");
    expect(s).toContain(">asignada<");
  });
  it("usuarios: un selector por identificador con la propuesta y «Sin perfil» para los que faltan", () => {
    const s = html(createElement(UsuariosPrototipo, { p: vista(), elecciones: ELECCIONES_VACIAS, ocupado: false, onElecciones: noop }));
    expect(s).toContain('aria-label="Perfil de ana"');
    expect(s).toMatch(/<option value="00000000-0000-4000-8000-0000000000d1" selected="">Ana Admin \(Administrador\)<\/option>/);
    expect(s).toContain("Sin perfil: luisa.");
  });
  it("resultado con las omitidas y su texto", () => {
    const r = { repetida: false, decisiones: 1, laminas_creadas: 1, promovidos: 0, mal_clasificados: 0, otras_desactivadas: 0, grupos: 0, ya_importadas: 0, omitidas: [{ id: "h-x", motivo: "lamina_cambio", texto: "Otra persona la guardó." }] };
    const s = html(createElement(ResultadoImportacion, { r, onCerrar: noop }));
    expect(s).toContain("No se importaron (1):");
    expect(s).toContain("Otra persona la guardó.");
    expect(s).toContain(">Abrir la mesa<");
  });
});

describe("mesa (§4.3): «repartida al importar» en la tabla por tienda", () => {
  const tiendas = TIENDAS_L1.map((t) =>
    t.tienda_id === ID.T1 ? { ...t, siguiente: { ...t.siguiente, ajustado: 1300, final: 1300 } } : t.tienda_id === ID.T2 ? { ...t, siguiente: { ...t.siguiente, ajustado: 500, final: 500 } } : t
  );
  const d = detalle({ tiendas, repartidas_al_importar: { cierre: [], siguiente: [ID.T2] } });
  const render = (editable: boolean, ed = SIN_EDICIONES) => {
    const c = calcularLamina(d, ed, eleccionInicial(d), { anio: Y, apertura: "Tienda Cinco" });
    return html(createElement(TablaTiendas, { d, viva: c.viva, anio: Y, editable, comparar: false, onCelda: noop }));
  };
  it("la tienda que el prototipo no ajustó lleva el rótulo gris; la ajustada sigue como «ajustado»", () => {
    for (const editable of [false, true]) {
      const s = render(editable);
      expect(s.match(new RegExp(`>${TEXTO_REPARTIDA}</span>`, "g"))).toHaveLength(1);
      expect(s).toContain("En gris, «repartida al importar»");
    }
    expect(render(true).match(/<span class="sr-only">ajustado<\/span>/g)).toHaveLength(1);
  });
  it("al editarla pasa a ser un ajuste como cualquier otro", () => {
    const s = render(true, { ...SIN_EDICIONES, siguiente: { [ID.T2]: "510" } });
    expect(s.match(new RegExp(`>${TEXTO_REPARTIDA}</span>`, "g"))).toBeNull();
  });
});

describe("catálogo: «Crear láminas» con el umbral de la vista previa (§4.1)", () => {
  it("si el umbral tecleado no es el de la vista previa, dice por qué", () => {
    expect(umbralSinVistaPrevia(null, 500)).toBeNull();
    expect(umbralSinVistaPrevia({ umbral: 500 }, 500)).toBeNull();
    expect(umbralSinVistaPrevia({ umbral: 500 }, 700)).toBe("La vista previa es de 500 u: espera la de 700 u antes de crear.");
    expect(umbralSinVistaPrevia({ umbral: 500 }, null)).toBe("Escribe un umbral válido para crear las láminas.");
  });
});

describe("estático (E1c, retiro del prototipo en pantalla)", () => {
  const leer = (r: string) => readFileSync(path.join(process.cwd(), r), "utf8");
  const mesa = "src/app/(app)/planificacion/mesa";
  it("la pantalla del importador llama a la API con api-client, nunca a Supabase ni al datos.json", () => {
    for (const f of ["importador.tsx", "vista.ts", "page.tsx"]) {
      const s = leer(`src/app/(app)/administracion/mesa-importar/${f}`);
      expect(s, f).not.toMatch(/supabase/i);
      expect(s, f).not.toMatch(/normalizarPrototipo|importarSchema|@\/lib\/mesa\/importar"/);
    }
  });
  it("sin corrida prototipo, sin aviso infantil ni desglose reducido en las pantallas de la mesa y el Excel", () => {
    const archivos = readdirSync(path.join(process.cwd(), mesa)).filter((f) => /\.(ts|tsx)$/.test(f));
    for (const f of archivos) {
      const s = leer(`${mesa}/${f}`);
      expect(s, f).not.toMatch(/(Claudio|[Mm]otor) del prototipo|archivo_prototipo|textoOrigenCorrida/);
      expect(s, f).not.toMatch(/TEXTO_AVISO_INFANTIL|TEXTO_CELDA_INFANTIL|aviso_infantil|sin subgénero/);
      expect(s, f).not.toMatch(/TEXTO_DESGLOSE_REDUCIDO/);
    }
    expect(leer("src/lib/mesa/excel.ts")).not.toMatch(/del prototipo"|TEXTO_CELDA_INFANTIL_EXCEL/);
    // El badge «del prototipo» de Versiones usa la regla de «importada».
    expect(leer(`${mesa}/dialogos-lamina.tsx`)).toMatch(/\{v\.importada && <Badge tono="marca">del prototipo<\/Badge>\}/);
  });
});
