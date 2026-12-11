import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListaLotes, textoPreviaDeshacer, VistaPreviaEscritura } from "../src/app/(app)/planificacion/mesa/escritura-mesa";
import {
  cuerpoDeshacer,
  cuerpoSimular,
  etiquetaResultado,
  leerVistaPreviaDeshacer,
  listaDeriva,
  lotesConParcial,
  nombresTiendas,
  pideResimular,
  seccionesPlan,
  tandasAEscribir,
  TEXTO_LAMINA_DESACTUALIZADA,
  textoAntesDespues,
  textoBotonEscribir,
  textoFijaVigente,
  textoRechazo,
  textoVistaPreviaDeshacer,
} from "../src/app/(app)/planificacion/mesa/vista-escritura";
import { BloqueDecision } from "../src/app/(app)/planificacion/proyeccion/bloque-decision";
import {
  ayudaDecisionMesa,
  BadgeDecisionMesa,
  CeldaDecision,
  decisionLoteDe,
  decisionMesaDe,
  enlaceLaminaMesa,
  textoDecisionMesa,
} from "../src/app/(app)/planificacion/proyeccion/celda-decision";
import { AccesoMesaVista, AvisoMesaPrevioVista } from "../src/components/mesa/aviso-mesa";
import { avisoMesaDe, enlaceMesa, textoAvisoPrevioMesa, urlPendientesMesa, vistaAccesoMesa, type PendientesMesaApi } from "../src/components/mesa/vista-pendientes";
import { puedeVerRuta } from "../src/lib/nav";
import type { DecisionLoteApi } from "../src/lib/aprobacion/tipos-api";
import type { DecisionMesaApi } from "../src/lib/proyeccion/tipos-api";
import { ID } from "./mesa.pantalla.fixture";
import { DEC, GML, laminaPlan, lotes, plan } from "./mesa.escritura.pantalla.fixture";
import { registro, Y } from "./proyeccion.pantalla.fixture";

/**
 * Ficha 07j E2 · pantallas que faltaban de la escritura de la mesa: «Deriva» con casilla (`incluir_deriva` en simular y en cada tanda), la base de
 * `Y+1` que «se fija en lo vigente de hoy», el rechazo `lamina_desactualizada`, `escrita_parcial` en el historial, `filas_inactivas` en la vista previa
 * del deshacer, el badge «Mesa · {lámina}» de Por línea, el aviso de Cerrar y Archivar y el acceso de Inicio. Render de servidor = teléfono de 390 px.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");
const fuente = (ruta: string) => readFileSync(path.resolve(__dirname, "..", ruta), "utf8");
const noop = () => {};
const sinAsync = async () => true;
const TIENDAS = nombresTiendas([{ tienda_id: ID.T5, codigo: "R512", nombre: "Tienda Cinco" }]);

let n = 0;
const ids = () => ({ confirmacion: "c-1", nuevoId: () => `lote-${++n}` });

/** El plan de la fixture con la lámina de «Deriva» (Casacas) en una tanda propia, como la arma el servidor cuando viene en `incluir_deriva`. */
function planConDeriva() {
  const p = plan();
  return { ...p, tandas: [...p.tandas, { laminas: ["h-deriva"], registros: 5, unidades: [{ lamina_id: "h-deriva", gml_id: GML.D, registros: 5, huella: "d".repeat(64) }] }] };
}

describe("«Deriva»: incluir_deriva en simular y en cada tanda", () => {
  it("simular manda la lista sin repetidos y ordenada", () => {
    expect(cuerpoSimular(ID.PROY, { tipo: "pendientes" }, ["h-b", "h-a", "h-b"])).toEqual({ proyeccion_id: ID.PROY, laminas: "pendientes", incluir_deriva: ["h-a", "h-b"] });
    expect(listaDeriva(new Set(["z", "a"]))).toEqual(["a", "z"]);
  });
  it("sin marcar, la lámina de «Deriva» no va aunque el plan la traiga; marcada, va con la MISMA lista en todas las tandas", () => {
    const p = planConDeriva();
    const sinMarcar = tandasAEscribir(p, new Set(), ids());
    expect(sinMarcar.flatMap((t) => t.cuerpo.laminas.map((l) => l.lamina_id))).not.toContain("h-deriva");
    expect(sinMarcar.every((t) => t.cuerpo.incluir_deriva.length === 0)).toBe(true);

    const marcada = tandasAEscribir(p, new Set(["h-urbano-jeans"]), ids(), ["h-deriva"]);
    expect(marcada).toHaveLength(3);
    expect(marcada[2].cuerpo.laminas).toEqual([{ lamina_id: "h-deriva", decision_id: DEC.L5, sobrescribir_manual: "no" }]);
    expect(marcada[2].cuerpo.gml_ids).toEqual([GML.D]);
    expect(marcada.map((t) => t.cuerpo.incluir_deriva)).toEqual([["h-deriva"], ["h-deriva"], ["h-deriva"]]);
    expect(new Set(marcada.map((t) => t.cuerpo.confirmacion_id)).size).toBe(1);
    expect(textoBotonEscribir(marcada)).toBe("Escribir 4 láminas (77 registros en 3 tandas)");
  });
  it("una de «Deriva» marcada con cifras fijadas a mano entra en «Cifras fijadas a mano»", () => {
    const p = plan();
    const conManual = { ...p, laminas: p.laminas.map((l) => (l.lamina_id === "h-deriva" ? { ...l, manual: { propias: 1, mesa_copiada: 0, ajenas: [] } } : l)) };
    expect(seccionesPlan(conManual).conManual.map((l) => l.lamina_id)).not.toContain("h-deriva");
    expect(seccionesPlan(conManual, new Set(["h-deriva"])).conManual.map((l) => l.lamina_id)).toContain("h-deriva");
  });
  it("render: casilla por lámina en «Deriva»; marcada muestra su antes → después; planner con cifras ajenas: deshabilitada y explicada", () => {
    const base = { plan: plan(), tiendas: TIENDAS, marcadas: new Set<string>(), onMarcar: noop, adoptando: false, onAdoptar: null };
    const s = html(createElement(VistaPreviaEscritura, { ...base, deriva: new Set(["h-deriva"]), onDeriva: noop }));
    const casilla = (h: string) => h.match(/<input[^>]*aria-label="Reescribir Casacas con lo aprobado"[^>]*>/)?.[0] ?? "";
    expect(casilla(s)).toContain('checked=""');
    expect(casilla(s)).not.toContain('disabled=""');
    expect(s).toContain("escrita con la v2 · ahora v2 · 5 filas distintas");
    expect(s).toContain("2,350 → 2,400");
    expect(s).toContain("min-h-11");

    const p = plan({ puede_sobrescribir_ajeno: false });
    const ajena = { ...p, laminas: p.laminas.map((l) => (l.lamina_id === "h-deriva" ? { ...l, omitida_manual_ajeno: true } : l)) };
    const planner = html(createElement(VistaPreviaEscritura, { ...base, plan: ajena, deriva: new Set(["h-deriva"]), onDeriva: noop }));
    expect(casilla(planner)).toContain('disabled=""');
    expect(casilla(planner)).not.toContain('checked=""');
    expect(planner).toContain("solo un admin puede reescribirla");
  });
  it("la pantalla manda la lista de la simulación que está a la vista en cada tanda", () => {
    const c = fuente("src/app/(app)/planificacion/mesa/escritura-mesa.tsx");
    expect(c).toMatch(/useSimulacion\(proyeccion\.id, alcance, deriva\)/);
    expect(c).toMatch(/tandasAEscribir\(plan, marcadas, \{ confirmacion: nuevoId\(\), nuevoId \}, incluir\)/);
    expect(c).toMatch(/disabled=\{!revise \|\| sim\.cargando/);
  });
});

describe("[D7] con B2: la base de Y+1 «se fija en lo vigente de hoy»", () => {
  const fija = { clave: "2027:base", anio: 2027, tienda_id: null, apertura: false, total: 1000, antes: 1000, despues: 1000, escribe: true, fija_vigente: true };
  it("textos del bloque", () => {
    expect(textoAntesDespues(fija)).toBe("1,000 (se fija lo vigente de hoy)");
    expect(textoAntesDespues({ ...fija, fija_vigente: undefined })).toBe("1,000 → 1,000");
    expect(textoFijaVigente(fija)).toBe("2027: se fija lo vigente de hoy (la cifra no cambia; así escribir 2026 no la mueve).");
  });
  it("render: en la tabla y en «Avisos y rechazos»", () => {
    const l = laminaPlan({ bloques: [laminaPlan().bloques[0], fija] });
    const p = plan({ laminas: [l] });
    const s = html(createElement(VistaPreviaEscritura, { plan: p, tiendas: TIENDAS, marcadas: new Set<string>(), onMarcar: noop, adoptando: false, onAdoptar: null }));
    expect(s).toContain("1,000 (se fija lo vigente de hoy)");
    expect(s).toContain("2027: se fija lo vigente de hoy (la cifra no cambia; así escribir 2026 no la mueve).");
    expect(seccionesPlan(p).conAvisos).toHaveLength(1);
  });
});

describe("lamina_desactualizada", () => {
  it("en la vista previa, con el texto de la pantalla; tras escribir, vuelve a simular (no reintenta)", () => {
    const rechazada = laminaPlan({ clase: "rechazada", rechazo: { codigo: "lamina_desactualizada", mensaje: "sus GML cambiaron…" } });
    expect(textoRechazo(rechazada)).toBe("La lámina cambió de GML después de aprobarse: vuelve a aprobarla.");
    expect(textoRechazo(laminaPlan({ rechazo: { codigo: "sin_filas", mensaje: "no tiene filas." } }))).toBe("no tiene filas.");
    expect(pideResimular("lamina_desactualizada")).toBe(true);
    const s = html(createElement(VistaPreviaEscritura, { plan: plan({ laminas: [rechazada] }), tiendas: TIENDAS, marcadas: new Set<string>(), onMarcar: noop, adoptando: false, onAdoptar: null }));
    expect(s).toContain(TEXTO_LAMINA_DESACTUALIZADA);
    expect(fuente("src/app/(app)/planificacion/mesa/escritura-mesa.tsx")).toMatch(/corrida\.error\.codigo === "lamina_desactualizada"/);
  });
});

describe("historial: escrita a medias", () => {
  it("etiqueta y aviso en el lote", () => {
    expect(etiquetaResultado("escrita_parcial")).toBe("escrita a medias");
    expect(etiquetaResultado("omitida_manual_ajeno")).toBe("omitida (cifras de otra persona)");
    const [, escrito] = lotes();
    const parcial = { ...escrito, laminas: [{ lamina_id: "h-ri-camisas", version: 3, resultado: "escrita_parcial", valor: 900 }] };
    expect(lotesConParcial(parcial)).toBe(1);
    expect(lotesConParcial(escrito)).toBe(0);
    const s = html(createElement(ListaLotes, { lotes: [parcial], titulos: { "h-ri-camisas": "Camisas RI" }, ocupado: false, onDeshacer: noop }));
    expect(s).toContain("Camisas RI v3 (escrita a medias)");
    expect(s).toContain("Sigue pendiente; vuelve a escribirla para completarla.");
  });
});

describe("deshacer: vista previa con filas inactivas", () => {
  it("pide simular y lee la respuesta", () => {
    expect(cuerpoDeshacer({ lote: "l", confirmacion: "c" }, true)).toEqual({ lote_id: "l", confirmacion_id: "c", simular: true });
    const v = leerVistaPreviaDeshacer({ simulado: true, registros: 40, cambiadas_despues: 3, filas_inactivas: 2, tiendas: 1 });
    expect(v).toEqual({ registros: 40, cambiadas_despues: 3, filas_inactivas: 2, tiendas: 1 });
    expect(leerVistaPreviaDeshacer({ lote: {} })).toBeNull();
    expect(textoVistaPreviaDeshacer(v!)).toBe("Se restauran 40 registros y 1 total de tienda. 3 filas cambiadas después se conservan («cambiada después»). 2 filas ya no están activas: no se restauran.");
    expect(textoVistaPreviaDeshacer({ registros: 1, cambiadas_despues: 0, filas_inactivas: 1, tiendas: 0 })).toBe("Se restaura 1 registro. 1 fila ya no está activa: no se restaura.");
  });
  it("en la confirmación: calculando, el resultado o el error (no se traga)", () => {
    expect(textoPreviaDeshacer(null)).toBe("Calculando lo que se restaura…");
    expect(textoPreviaDeshacer({ vista: null, error: "El lote ya no se puede deshacer." })).toBe("No se pudo calcular la vista previa: El lote ya no se puede deshacer.");
    expect(textoPreviaDeshacer({ vista: { registros: 2, cambiadas_despues: 0, filas_inactivas: 0, tiendas: 0 }, error: null })).toBe("Se restauran 2 registros.");
    const c = fuente("src/app/(app)/planificacion/mesa/escritura-mesa.tsx");
    expect(c).toMatch(/cuerpoDeshacer\(\{ lote: nuevoId\(\), confirmacion: nuevoId\(\) \}, true\)/);
    expect(c).toContain("<DialogoConfirmar");
  });
});

describe("Por línea: «Mesa · {lámina}»", () => {
  const mesa: DecisionMesaApi = { lote_id: "lm-1", created_at: "2026-12-02T15:00:00.000Z", usuario_nombre: "Ana Planner", lamina_id: "h-urbano-polos", lamina_titulo: "Polos urbanos", version: 3 };
  const lote: DecisionLoteApi = { lote_id: "lote-1", tipo: "aprobar", created_at: "2026-11-03T15:20:00.000Z", usuario_nombre: "Ana Planner", fuente: "metodo" };
  const props = { anio: Y + 1, anioEnCurso: Y, bloqueada: false, ocupado: false, onDecidir: sinAsync, etiqueta: "POLOS, decidido 2027" };

  it("textos, quién y cuándo, y el enlace a la lámina en la mesa", () => {
    expect(textoDecisionMesa(mesa)).toBe("Mesa · Polos urbanos");
    expect(textoDecisionMesa({ ...mesa, lamina_titulo: null })).toBe("Mesa · h-urbano-polos");
    expect(ayudaDecisionMesa(mesa)).toBe("Escrita desde la mesa de decisión: Polos urbanos v3 · 02/12/2026 · Ana Planner");
    expect(ayudaDecisionMesa({ ...mesa, version: null, usuario_nombre: null })).toBe("Escrita desde la mesa de decisión: Polos urbanos · 02/12/2026");
    expect(enlaceLaminaMesa("h-urbano-polos", 2026)).toBe("/planificacion/mesa?anio=2026&lamina=h-urbano-polos");
    expect(enlaceLaminaMesa("h-a")).toBe("/planificacion/mesa?lamina=h-a");
  });
  it("un registro de la mesa nunca sale «Aprobada en bloque»", () => {
    const r = registro(Y + 1, { decidido: 100, origen: "manual", decision_mesa: mesa, decision_lote: lote });
    expect(decisionMesaDe(r)?.lote_id).toBe("lm-1");
    expect(decisionLoteDe(r)).toBeNull();
    expect(decisionMesaDe(registro(Y + 1, { decidido: 100 }))).toBeNull();
  });
  it("la celda muestra el badge con enlace y título; sin decidir, nada", () => {
    const s = html(createElement(CeldaDecision, { ...props, registro: registro(Y + 1, { decidido: 17600, origen: "manual", decision_mesa: mesa, decision_lote: lote }) }));
    expect(s).toContain("Mesa · Polos urbanos");
    expect(s).not.toContain("En bloque");
    expect(s).toContain('href="/planificacion/mesa?anio=2026&amp;lamina=h-urbano-polos"');
    expect(s).toContain('title="Escrita desde la mesa de decisión: Polos urbanos v3 · 02/12/2026 · Ana Planner"');
    expect(s).toContain("truncate");
    expect(html(createElement(CeldaDecision, { ...props, registro: registro(Y + 1, { decidido: null, decision_mesa: mesa }) }))).not.toContain("Mesa ·");
    expect(html(createElement(BadgeDecisionMesa, { decision: mesa }))).not.toContain("href=");
  });
  it("el bloque «Tu decisión» dice quién, cuándo y con qué versión, y enlaza a la lámina", () => {
    const base = { anio: Y + 1, anioEnCurso: Y, bloqueada: false, ocupado: false, factoresMes: undefined, onDecidir: sinAsync, onAplicarCurva: sinAsync };
    const s = html(createElement(BloqueDecision, { ...base, registro: registro(Y + 1, { decidido: 17600, origen: "manual", decision_mesa: mesa }), enlaceLote: "/x" }));
    expect(s).toContain("Escrita desde la mesa de decisión con la lámina Polos urbanos (v3) el 02/12/2026 por Ana Planner.");
    expect(s).toContain("Ver la lámina en la mesa");
    expect(s).not.toContain("Ver el lote");
  });
});

const pendientes = (extra: Partial<PendientesMesaApi> = {}): PendientesMesaApi => ({
  proyeccion: { id: ID.PROY, nombre: "Proyección 2026 en trabajo", anio: 2026 },
  pendientes: 2,
  laminas: [
    { lamina_id: "h-a", titulo: "Polos", estado_escritura: "sin_escribir" },
    { lamina_id: "h-b", titulo: "Jeans", estado_escritura: "escrita_otra_version" },
  ],
  aviso: "2 láminas aprobadas en la mesa de decisión no están escritas en esta proyección.",
  ...extra,
});

describe("Inicio: «Mesa de decisión: n pendientes»", () => {
  it("URL, texto y enlace; sin ruido con 0 o sin proyección", () => {
    expect(urlPendientesMesa()).toBe("/api/mesa/pendientes");
    expect(urlPendientesMesa(ID.PROY)).toBe(`/api/mesa/pendientes?proyeccion=${ID.PROY}`);
    expect(vistaAccesoMesa(pendientes())).toEqual({
      tipo: "acceso",
      texto: "Mesa de decisión: 2 pendientes",
      detalle: "2 láminas aprobadas sin escribir en Proyección 2026 en trabajo.",
      enlace: `/planificacion/mesa?anio=2026&proyeccion=${ID.PROY}`,
    });
    expect(vistaAccesoMesa(pendientes({ pendientes: 1 }))).toMatchObject({ tipo: "acceso", texto: "Mesa de decisión: 1 pendiente" });
    expect(vistaAccesoMesa(pendientes({ pendientes: 0 }))).toEqual({ tipo: "nada" });
    expect(vistaAccesoMesa(pendientes({ proyeccion: null }))).toEqual({ tipo: "nada" });
    expect(vistaAccesoMesa(null)).toEqual({ tipo: "nada" });
    expect(enlaceMesa(null)).toBe("/planificacion/mesa");
  });
  it("render: el acceso con su enlace; con 0 pendientes no pinta nada", () => {
    const s = html(createElement(AccesoMesaVista, { pendientes: pendientes() }));
    expect(s).toContain("Mesa de decisión: 2 pendientes");
    expect(s).toContain("Abrir la mesa");
    expect(html(createElement(AccesoMesaVista, { pendientes: pendientes({ pendientes: 0 }) }))).toBe("");
  });
  it("solo admin y planner: Inicio lo monta con el permiso de la mesa", () => {
    expect(puedeVerRuta("admin", "/planificacion/mesa")).toBe(true);
    expect(puedeVerRuta("planner", "/planificacion/mesa")).toBe(true);
    expect(puedeVerRuta("comprador", "/planificacion/mesa")).toBe(false);
    // M16 (ficha 16 §4.2): en la franja de pendientes de Inicio, con la misma condición.
    expect(fuente("src/components/inicio/franja-pendientes.tsx")).toMatch(/puedeVerRuta\(rol, "\/planificacion\/mesa"\) && <AccesoMesa \/>/);
    expect(fuente("src/components/mesa/aviso-mesa.tsx")).not.toMatch(/@supabase|supabaseAdmin/);
  });
});

describe("Cerrar y Archivar: aviso de la mesa (no bloquea)", () => {
  it("aviso_mesa de la respuesta", () => {
    expect(avisoMesaDe({ aviso_mesa: { laminas_sin_escribir: 2, mensaje: "2 láminas…" } })).toEqual({ laminas_sin_escribir: 2, mensaje: "2 láminas…" });
    expect(avisoMesaDe({ aviso_mesa: null })).toBeNull();
    expect(avisoMesaDe({})).toBeNull();
    expect(avisoMesaDe(null)).toBeNull();
    expect(avisoMesaDe({ aviso_mesa: { laminas_sin_escribir: 0, mensaje: "x" } })).toBeNull();
  });
  it("aviso previo: el texto del servidor y hasta 5 títulos", () => {
    expect(textoAvisoPrevioMesa(pendientes())).toEqual({ texto: "2 láminas aprobadas en la mesa de decisión no están escritas en esta proyección.", laminas: "Polos · Jeans" });
    const muchas = pendientes({ pendientes: 7, laminas: Array.from({ length: 7 }, (_, i) => ({ lamina_id: `l${i}`, titulo: `L${i}`, estado_escritura: "sin_escribir" as const })) });
    expect(textoAvisoPrevioMesa(muchas)?.laminas).toBe("L0 · L1 · L2 · L3 · L4 y 2 más");
    expect(textoAvisoPrevioMesa(pendientes({ pendientes: 0, laminas: [], aviso: null }))).toBeNull();
  });
  it("render del aviso previo y del error de lectura", () => {
    const s = html(createElement(AvisoMesaPrevioVista, { pendientes: pendientes() }));
    expect(s).toContain("2 láminas aprobadas en la mesa de decisión no están escritas en esta proyección.");
    expect(s).toContain("Es un aviso: no impide seguir.");
    expect(s).toContain("Ir a la mesa");
    expect(html(createElement(AvisoMesaPrevioVista, { pendientes: pendientes({ pendientes: 0 }) }))).toBe("");
    expect(html(createElement(AvisoMesaPrevioVista, { pendientes: null, error: "Sin conexión." }))).toContain("No se pudo revisar si quedan láminas de la mesa de decisión sin escribir: Sin conexión.");
  });
  it("los modales lo leen antes de confirmar y el botón no depende de él; el panel muestra el aviso_mesa de la respuesta", () => {
    for (const f of ["cerrar-modal.tsx", "archivar-modal.tsx"]) {
      const c = fuente(`src/app/(app)/planificacion/proyeccion/${f}`);
      expect(c, f).toContain("<AvisoMesaPrevio proyeccionId={proyeccion.id}");
      const boton = c.split("\n").filter((l) => l.includes("<Button") && l.includes("disabled="));
      for (const l of boton) expect(l, f).not.toMatch(/[Mm]esa|pendientes/);
    }
    // 07k (E1): antes del paso a la viva el panel sigue montando «Cerrar» y «Archivar» con su aviso de la mesa (decisión de construcción: 410 solo
    // con viva); con viva, las láminas sin escribir van al chip de salud «Láminas sin escribir».
    const panel = fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx");
    expect(panel.match(/setAvisoMesa\(avisoMesaDe\(/g)).toHaveLength(3);
    expect(panel).toContain("leerAvisoPrevioMesa(proyeccion.id)");
    expect(panel).toMatch(/<Alert tono="aviso" onCerrar=\{\(\) => setAvisoMesa\(null\)\}>/);
    expect(panel).toMatch(/dialogo\?\.tipo === "archivar" && viva === null && proyeccion && \(\s*<ArchivarModal/);
    expect(panel).toMatch(/dialogo\?\.tipo === "cerrar" && viva === null && proyeccion && \(\s*<CerrarModal/);
  });
});
