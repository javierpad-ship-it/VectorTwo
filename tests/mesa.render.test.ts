import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BloqueDecision } from "../src/app/(app)/planificacion/mesa/bloque-decision";
import { DialogoGuardar, DialogoRetirar } from "../src/app/(app)/planificacion/mesa/dialogos-lamina";
import { ErrorLamina, Lamina } from "../src/app/(app)/planificacion/mesa/lamina";
import { ListaLaminas } from "../src/app/(app)/planificacion/mesa/lista-laminas";
import { MesaPanel } from "../src/app/(app)/planificacion/mesa/mesa-panel";
import { PestanaCorridas } from "../src/app/(app)/planificacion/mesa/pestana-corridas";
import { TablaAgrupaciones } from "../src/app/(app)/planificacion/mesa/tabla-agrupaciones";
import { TablaTiendas } from "../src/app/(app)/planificacion/mesa/tabla-tiendas";
import { calcularLamina, eleccionInicial, FILTROS_DEFECTO, SIN_EDICIONES, TEXTO_SIN_CORRIDA_GUARDADO, type Ediciones } from "../src/app/(app)/planificacion/mesa/vista";
import { Importador, VistaPrevia } from "../src/app/(app)/administracion/mesa-importar/importador";
import type { LaminaDetalleApi, VistaPreviaImportacionApi } from "@/lib/mesa/tipos-api";
import { detalle, detalleAprobada, ID, lista, mesa, opciones, Y } from "./mesa.pantalla.fixture";
import { CeldaLlegadas, TablaVentana } from "../src/app/(app)/planificacion/mesa/ventana-llegadas";
import { TEXTO_AVISO_INFANTIL, TEXTO_SIN_STOCK, ventanaAgrupacion, ventanaTotal } from "../src/app/(app)/planificacion/mesa/vista-stock";
import { detalleConStock, detalleInfantil, STOCK } from "./mesa.stock.pantalla.fixture";

/**
 * Ficha 07j E1a · render de la «Mesa de decisión anual» y del importador sin red ni efectos: `useLectura` se sustituye por lecturas falsas por ruta y
 * la URL por una de prueba. Un render de servidor no corre efectos ni mide el ancho: la pantalla sale como en un teléfono de 390 px (las clases `lg:`
 * no aplican), que es lo que se comprueba en las pruebas de «teléfono».
 */
type Lectura = { datos: unknown; cargando: boolean; error: string | null; codigo: string | null };
const lecturas: { porRuta: Map<string, Lectura>; pedidas: string[] } = { porRuta: new Map(), pedidas: [] };
const url = { query: "" };

vi.mock("../src/app/(app)/planificacion/proyeccion/use-proyeccion", async (original) => {
  const real = await original<typeof import("../src/app/(app)/planificacion/proyeccion/use-proyeccion")>();
  return {
    ...real,
    useLectura: (ruta: string | null) => {
      if (ruta !== null) lecturas.pedidas.push(ruta);
      const clave = ruta === null ? null : [...lecturas.porRuta.keys()].find((k) => ruta === k || ruta.startsWith(`${k}?`));
      const l: Lectura = (clave ? lecturas.porRuta.get(clave) : undefined) ?? { datos: null, cargando: ruta !== null, error: null, codigo: null };
      return { ...l, setError: () => {}, recargar: () => Promise.resolve() };
    },
  };
});
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(url.query),
  usePathname: () => "/planificacion/mesa",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  redirect: () => {},
}));

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const RAIZ = path.resolve(__dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const listo = (datos: unknown): Lectura => ({ datos, cargando: false, error: null, codigo: null });
const CTX = { anio: Y, apertura: "Tienda Cinco" };

function renderLamina(d: LaminaDetalleApi, e: Ediciones = SIN_EDICIONES, extra: Partial<Parameters<typeof Lamina>[0]> = {}) {
  const c = calcularLamina(d, e, eleccionInicial(d), CTX);
  return html(
    createElement(Lamina, {
      d,
      c,
      anio: Y,
      apertura: "Tienda Cinco",
      kPrima: "2026-11",
      eleccion: eleccionInicial(d),
      comparar: false,
      anterior: null,
      siguientePendiente: "h-urbano-jeans",
      ocupado: false,
      error: null,
      aviso: null,
      mensaje: null,
      onCelda: noop,
      onMix: noop,
      onEleccion: noop,
      onVolverPropuesta: noop,
      onVolverMixBase: noop,
      onGuardar: noop,
      onAprobar: noop,
      onRetirar: noop,
      onVersiones: noop,
      onComparar: noop,
      onIr: noop,
      onVolver: noop,
      onRecargar: noop,
      onRecalcular: noop,
      onCerrarError: noop,
      onCerrarMensaje: noop,
      ...extra,
    })
  );
}

beforeEach(() => {
  lecturas.porRuta.clear();
  lecturas.pedidas.length = 0;
  url.query = "";
});

describe("roles (§4.1)", () => {
  it("la página de la mesa deja entrar solo a admin y planner (el comprador vuelve a Inicio)", () => {
    const s = fuente("src/app/(app)/planificacion/mesa/page.tsx");
    expect(s).toMatch(/puedeEditarMaestros\(r\.rol\)\)\s*redirect\("\/"\)/);
    expect(s).toContain("<Suspense");
  });
  it("el importador es solo del admin", () => {
    expect(fuente("src/app/(app)/administracion/mesa-importar/page.tsx")).toMatch(/r\.rol !== "admin"\)\s*redirect\("\/"\)/);
  });
  it("Corridas: el admin ve «Recalcular con otros parámetros»; el planner, el texto de que es del admin y «Repetir» solo con los vigentes", () => {
    const admin = html(createElement(PestanaCorridas, { opciones: opciones({ puede_cambiar_parametros: true }), ocupado: false, onRecalcular: noop }));
    expect(admin).toContain("Recalcular con otros parámetros");
    const planner = html(createElement(PestanaCorridas, { opciones: opciones(), ocupado: false, onRecalcular: noop }));
    expect(planner).not.toContain(">Recalcular con otros parámetros<");
    expect(planner).toContain("Solo un admin puede recalcular Claudio con otros parámetros.");
    // La corrida vigente se repite; la del prototipo, nunca.
    expect(planner.match(/Repetir con los mismos parámetros/g)).toHaveLength(1);
  });
  it("ninguna pantalla de la mesa llama a Supabase desde el cliente; el Excel pide la ruta exportar y arma el libro en el navegador (E1b)", () => {
    for (const f of ["mesa-panel.tsx", "lamina.tsx", "tabla-agrupaciones.tsx", "ventana-llegadas.tsx", "lista-laminas.tsx", "bloque-decision.tsx", "vista.ts", "vista-stock.ts", "descarga-excel.ts"]) {
      const s = fuente(`src/app/(app)/planificacion/mesa/${f}`);
      expect(s).not.toMatch(/@supabase|supabaseAdmin/);
      expect(s).not.toMatch(/siguiente entrega|E1a: sin stock/);
    }
    expect(fuente("src/lib/mesa/excel.ts")).not.toMatch(/from "xlsx"|@supabase/);
    expect(fuente("src/app/(app)/planificacion/mesa/mesa-panel.tsx")).toContain("api.get<MesaExportarApi>(urlExportar(");
  });
});

describe("la lámina: botones según el estado (§4.4)", () => {
  it("pendiente y editable: Aprobar, Guardar ajustes (deshabilitado sin cambios), Volver a la propuesta, Versiones; sin Retirar", () => {
    const s = renderLamina(detalle());
    expect(s).toContain("Aprobar lámina");
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Guardar ajustes<\/button>/);
    expect(s).toContain("Volver a la propuesta");
    expect(s).toContain("Versiones");
    expect(s).not.toContain("Retirar aprobación");
    expect(s).toContain("Sin aprobar todavía.");
  });
  it("con un ajuste: «Guardar ajustes» se habilita; la celda cambiada lleva «ajustado» para lectores de pantalla", () => {
    const s = renderLamina(detalle(), { ...SIN_EDICIONES, siguiente: { [ID.T1]: "1100" } });
    expect(s).toMatch(/<button(?![^>]*disabled="")[^>]*>Guardar ajustes<\/button>/);
    expect(s).toContain('<span class="sr-only">ajustado</span>');
    expect(s).toContain("2,300");
  });
  it("aprobada: «Retirar aprobación», quién aprobó, «Comparar con la corrida vigente» y la columna «Mix base hoy»", () => {
    const s = renderLamina(detalleAprobada());
    expect(s).toContain("Retirar aprobación");
    expect(s).toContain("Aprobada por Planner A (planner) el 01 dic 2026, 10:00.");
    expect(s).toContain("Comparar con la corrida vigente");
    expect(s).toContain("Mix base hoy");
    expect(s).toContain("Mix y unidades de la aprobación del 01 dic 2026");
  });
  it("solo lectura (año anterior): sin Aprobar, Guardar, Retirar ni celdas editables", () => {
    const s = renderLamina(detalleAprobada({ solo_lectura: true, puede_editar: false }));
    expect(s).not.toContain("Aprobar lámina");
    expect(s).not.toContain("Guardar ajustes");
    expect(s).not.toContain("Retirar aprobación");
    expect(s).not.toContain('inputMode="numeric"');
    expect(s).toContain("solo lectura");
  });
  it("sin corrida motor con la que guardar (QA #1): «Aprobar» y «Guardar ajustes» deshabilitados con el motivo, que envuelve a 390 px", () => {
    const s = renderLamina(detalle({ corrida_guardado: null }), { ...SIN_EDICIONES, siguiente: { [ID.T1]: "1100" } });
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Aprobar lámina<\/button>/);
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Guardar ajustes<\/button>/);
    expect(s).toContain(TEXTO_SIN_CORRIDA_GUARDADO);
    expect(s).toMatch(/<p class="[^"]*break-words[^"]*">Para ajustar o aprobar esta lámina/);
  });
  it("importada vista con Claudio del prototipo (QA #1): aviso informativo junto a «Aprobar» y «Ver la comparación»; se puede guardar", () => {
    const base = detalleAprobada();
    const d = detalleAprobada({
      corrida: { ...base.corrida!, id: ID.CORRIDA_PROTO, origen: "prototipo", parametros: null, vigente: false },
      corrida_guardado: { id: ID.CORRIDA, k_prima: "2026-11", es_la_mostrada: false },
    });
    const s = renderLamina(d, { ...SIN_EDICIONES, siguiente: { [ID.T1]: "1100" } });
    expect(s).toContain("Esta lámina se ve con Claudio del prototipo. Al guardar o aprobar se usa la corrida vigente de Claudio (nov-26); las cifras pueden cambiar.");
    expect(s).toMatch(/<span class="block min-w-0 break-words">Esta lámina se ve con Claudio del prototipo/);
    expect(s).toContain(">Ver la comparación<");
    expect(s).toMatch(/<button(?![^>]*disabled="")[^>]*>Guardar ajustes<\/button>/);
    expect(s).not.toContain(TEXTO_SIN_CORRIDA_GUARDADO);
  });
  it("sin Vector2 de la apertura: su caja pide la cifra y «Aprobar» queda deshabilitado (I7)", () => {
    const d = detalle({ aperturas: [{ tienda_id: ID.T5, codigo: "T5", nombre: "Tienda Cinco", abre: null, vector2: null, ajustado: null, final: null, aprobado: null }] });
    const s = renderLamina(d);
    expect(s).toContain("Escribe la cifra de Tienda Cinco: no hay Vector2.");
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Aprobar lámina<\/button>/);
  });
  it("sin stock leído: las columnas de stock salen «—» con su nota (no «siguiente entrega»); GMLE de solo lectura «por definir»", () => {
    const d = detalle({ grupos_gmle: [{ id: ID.Ga, grupo: "Básicos", descripcion: "Polos lisos", es_resto: false, por_definir: true, venta: null, mix: 40, fijada: true, unidades_siguiente: 1119 }] });
    const s = renderLamina(d);
    expect(s).toContain(TEXTO_SIN_STOCK);
    expect(s).not.toContain("siguiente entrega");
    expect(s).toContain("Stock hoy (est.)");
    expect(s).toContain("Los grupos de GMLE se definen y se editan en una entrega posterior (0.22.3).");
    expect(s).toContain("por definir");
  });
});

describe("409 lamina_cambio y otros errores (§3.5, §4.5)", () => {
  it("lamina_cambio: el mensaje del servidor y «Recargar la lámina»", () => {
    const s = html(createElement(ErrorLamina, { error: { mensaje: "Planner B guardó esta lámina a las 10:42. Recarga para ver sus cambios (perderás los tuyos).", codigo: "lamina_cambio" }, onRecargar: noop, onRecalcular: noop, onCerrar: noop }));
    expect(s).toContain("Planner B guardó esta lámina a las 10:42.");
    expect(s).toContain("Recargar la lámina");
  });
  it("sin_corrida ofrece «Recalcular Claudio»; anio_solo_lectura no ofrece nada", () => {
    expect(html(createElement(ErrorLamina, { error: { mensaje: "No hay corrida", codigo: "sin_corrida" }, onRecargar: noop, onRecalcular: noop, onCerrar: noop }))).toContain("Recalcular Claudio");
    const s = html(createElement(ErrorLamina, { error: { mensaje: "La mesa de 2025 quedó cerrada", codigo: "anio_solo_lectura" }, onRecargar: noop, onRecalcular: noop, onCerrar: noop }));
    expect(s).not.toContain("Recargar");
    expect(s).not.toContain("Recalcular");
  });
  it("sin_corrida con corrida_id (hay vigente; se recarga la lámina): el mensaje del servidor, sin «Recalcular Claudio»", () => {
    const s = html(createElement(ErrorLamina, { error: { mensaje: "No hay corrida de Claudio", codigo: "sin_corrida", detalle: { corrida_id: ID.CORRIDA } }, onRecargar: noop, onRecalcular: noop, onCerrar: noop }));
    expect(s).toContain("No hay corrida de Claudio");
    expect(s).not.toContain("Recalcular Claudio");
  });
  it("el aviso de §4.5 (otra persona guardó y aquí hay cambios) se ve en la lámina con «Recargar la lámina»", () => {
    const s = renderLamina(detalle(), SIN_EDICIONES, { aviso: "Otra persona guardó esta lámina mientras la mirabas." });
    expect(s).toContain("Otra persona guardó esta lámina mientras la mirabas.");
    expect(s).toContain("Recargar la lámina");
  });
});

describe("diálogos (§5.3)", () => {
  it("guardar sobre una aprobada: «Guardar y volver a aprobar» y «Guardar sin aprobar»", () => {
    const s = html(createElement(DialogoGuardar, { titulo: "Polos urbanos", ocupado: false, onReaprobar: noop, onSinAprobar: noop, onCancelar: noop }));
    expect(s).toContain("La lámina está aprobada");
    expect(s).toContain("Guardar y volver a aprobar");
    expect(s).toContain("Guardar sin aprobar");
    expect(s).toContain("Cancelar");
  });
  it("guardar sin corrida motor con la que guardar: los dos botones deshabilitados con el motivo; con otra corrida, el aviso informativo", () => {
    const bloqueado = html(createElement(DialogoGuardar, { titulo: "Polos urbanos", ocupado: false, bloqueo: TEXTO_SIN_CORRIDA_GUARDADO, onReaprobar: noop, onSinAprobar: noop, onCancelar: noop }));
    expect(bloqueado).toMatch(/<button[^>]*disabled=""[^>]*>Guardar sin aprobar<\/button>/);
    expect(bloqueado).toMatch(/<button[^>]*disabled=""[^>]*>Guardar y volver a aprobar<\/button>/);
    expect(bloqueado).toContain("pulsa «Recalcular Claudio».");
    const aviso = html(createElement(DialogoGuardar, { titulo: "Polos urbanos", ocupado: false, aviso: "Esta lámina se ve con Claudio del prototipo.", onReaprobar: noop, onSinAprobar: noop, onCancelar: noop }));
    expect(aviso).toMatch(/<button(?![^>]*disabled="")[^>]*>Guardar sin aprobar<\/button>/);
    expect(aviso).toContain("Esta lámina se ve con Claudio del prototipo.");
  });
  it("retirar pide la nota y deshabilita el botón hasta tener 10 caracteres; dice que los ajustes se conservan", () => {
    const s = html(createElement(DialogoRetirar, { titulo: "Polos urbanos", ocupado: false, error: null, onRetirar: noop, onCancelar: noop }));
    expect(s).toContain("Los ajustes guardados (tiendas y mix) se conservan");
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Retirar aprobación<\/button>/);
  });
});

describe("teléfono de 390 px (§4.3, §4.4.3)", () => {
  it("sin lámina en la URL: la lista es la primera vista y la lámina queda oculta en el teléfono", () => {
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones()));
    lecturas.porRuta.set("/api/mesa", listo(mesa()));
    const s = html(createElement(MesaPanel));
    expect(s).toMatch(/class="min-w-0" data-columna="lista"/);
    expect(s).toMatch(/class="hidden min-w-0 lg:block" data-columna="lamina"/);
    expect(s).toContain("Polos urbanos");
    expect(s).toContain("2027 tiendas: C 2,497 · V 2,400");
    expect(s).toContain("Aprobadas");
  });
  it("con lámina en la URL: la lista se oculta, la lámina ocupa la pantalla con «← Volver» (solo en el teléfono)", () => {
    url.query = "lamina=h-urbano-polos";
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones()));
    lecturas.porRuta.set("/api/mesa", listo(mesa()));
    lecturas.porRuta.set("/api/mesa/laminas/h-urbano-polos", listo(detalle()));
    const s = html(createElement(MesaPanel));
    expect(s).toMatch(/class="hidden lg:block" data-columna="lista"/);
    expect(s).toMatch(/class="min-w-0" data-columna="lamina"/);
    expect(s).toMatch(/<button[^>]*lg:hidden[^>]*>← Volver<\/button>/);
    expect(s).toContain("Siguiente pendiente");
  });
  it("tabla por tienda: columna Tienda fija, celdas de 44 px con teclado numérico, dentro del scroll horizontal de DataTable", () => {
    const d = detalle();
    const c = calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), CTX);
    const s = html(createElement(TablaTiendas, { d, viva: c.viva, anio: Y, editable: true, comparar: false, onCelda: noop }));
    expect(s).toContain('class="overflow-x-auto rounded-lg border border-borde"');
    expect(s).toContain("sticky left-0");
    expect(s).toMatch(/<input class="[^"]*h-11 w-24[^"]*"[^>]*inputMode="numeric"/);
    expect(s).toContain('aria-label="Cierre 2026 de T1"');
    expect(s).toContain("Total tiendas actuales");
    expect(s).toContain("Total con Tienda Cinco");
    expect(s).toContain("—"); // historia de T4 en 2023
  });
  it("tabla de agrupaciones: mix editable con 44 px y total en rojo si no suma 100", () => {
    const d = detalle();
    const c = calcularLamina(d, { ...SIN_EDICIONES, mix: { [ID.RECONOCIDO]: "10", [ID.VALOR]: "15", [ID.MID]: "70" } }, eleccionInicial(d), CTX);
    const s = html(createElement(TablaAgrupaciones, { d, vivas: c.agrupaciones, total: c.total, anio: Y, kPrima: "2026-11", editable: true, aprobadaEl: null, onMix: noop, onVolverMixBase: noop }));
    expect(s).toMatch(/<input class="[^"]*h-11 w-20[^"]*"[^>]*inputMode="decimal"/);
    expect(s).toContain("text-alerta");
    expect(s).toContain("no suma 100 %");
    expect(s).toContain("Volver al mix 2026");
  });
  it("lista: cada ítem es un botón de al menos 44 px y marca la abierta", () => {
    const s = html(
      createElement(ListaLaminas, {
        laminas: lista(),
        total: 4,
        mundos: mesa().mundos,
        filtros: { ...FILTROS_DEFECTO, lamina: "h-ri-camisas" },
        texto: "",
        anio: Y,
        cargando: false,
        onTexto: noop,
        onCambiar: noop,
        onLimpiar: noop,
        onElegir: noop,
      })
    );
    expect(s).toMatch(/<button type="button" aria-current="true" class="block min-h-11/);
    expect(s).toContain("Otras líneas menores");
  });
});

describe("barra y estados de la página", () => {
  it("sin corrida motor: estado vacío con «Recalcular Claudio»; mes nuevo con su aviso", () => {
    lecturas.porRuta.set(
      "/api/mesa/opciones",
      listo(opciones({ corridas: opciones().corridas.filter((c) => c.origen === "prototipo"), avisos: [{ codigo: "mes_nuevo", texto: "Hay un mes nuevo publicado (dic-26): recalcular Claudio", nivel: "atencion" }] }))
    );
    lecturas.porRuta.set("/api/mesa", listo(mesa()));
    const s = html(createElement(MesaPanel));
    expect(s).toContain("Todavía no hay una corrida de Claudio con la venta de Vector2");
    expect(s).toContain("Hay un mes nuevo publicado (dic-26): recalcular Claudio");
    expect(s).toContain(">Descargar Excel<");
  });
  it("año anterior: badge «solo lectura», sin «Recalcular Claudio» y el texto de §3.5", () => {
    url.query = "anio=2025";
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones({ anio: 2025, anios: [2025, 2026], solo_lectura: true })));
    lecturas.porRuta.set("/api/mesa", listo(mesa({ anio: 2025, solo_lectura: true })));
    const s = html(createElement(MesaPanel));
    expect(s).toContain("solo lectura");
    expect(s).not.toContain("Recalcular Claudio");
    expect(s).toContain("La mesa de 2025 quedó cerrada al publicarse enero de 2026");
    expect(lecturas.pedidas).toContain("/api/mesa/opciones?anio=2025");
    expect(lecturas.pedidas).toContain("/api/mesa?anio=2025&grupo=hombre");
  });
  it("error de la lista con proyección que ya no está en trabajo: ofrece la más reciente", () => {
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones()));
    lecturas.porRuta.set("/api/mesa", { datos: null, cargando: false, error: "La proyección ya no está en trabajo.", codigo: "proyeccion_no_editable" });
    const s = html(createElement(MesaPanel));
    expect(s).toContain("La proyección ya no está en trabajo.");
    expect(s).toContain("Usar la proyección en trabajo más reciente");
  });
  it("bloque de decisión: Luis deshabilitado con su motivo y la apertura aparte", () => {
    const d = detalle();
    const c = calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), CTX);
    const s = html(
      createElement(BloqueDecision, {
        anio: Y,
        apertura: "Tienda Cinco",
        opcionesCierre: c.opcionesCierre,
        opcionesSiguiente: c.opcionesSiguiente,
        eleccion: eleccionInicial(d),
        aperturas: c.viva.aperturas,
        editable: true,
        motivos: [],
        textoAprobacion: "Sin aprobar todavía.",
        hayAprobacion: false,
        avisoGuardado: null,
        ocupado: false,
        onEleccion: noop,
        onVerComparacion: null,
        onAprobar: noop,
        onRetirar: noop,
        onVersiones: noop,
      })
    );
    expect(s).toContain("Cierre 2026");
    expect(s).toContain("2027 · tiendas actuales");
    expect(s).toContain("sin plan");
    expect(s).toContain("Vector2 propone 300");
    expect(s).toMatch(/<input id="fuente-siguiente-luis"[^>]*disabled=""/);
  });
});

describe("importador (§4.6)", () => {
  it("sin archivos: selector de datos.json y de varios .json, vista previa deshabilitada", () => {
    lecturas.porRuta.set("/api/mundos", listo([{ id: ID.MUNDO_URB, nombre: "Urbano", activo: true }]));
    const s = html(createElement(Importador));
    expect(s).toContain("datos.json del prototipo");
    expect(s).toMatch(/<input type="file" multiple=""/);
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Ver la vista previa<\/button>/);
  });
  it("la vista previa muestra láminas, «Otras», decisiones con mix normalizado, Luis, GMLE y la corrida", () => {
    const p: VistaPreviaImportacionApi = {
      laminas: {
        nuevas: 5,
        iguales: 0,
        cambiadas: [],
        no_resueltas: [{ id: "h-urbano-x", motivo: "gml_no_resuelto", gml: ["URBANO · X"] }],
        otras: [{ id: "n-otras", gml_resueltos: 2, gml_no_resueltos: ["NIÑAS ·  · LÍNEA X"] }],
        mundos_mezclados: ["h-mixta"],
        mundo_vacio: [{ nombre: "NIÑAS ·  · LÍNEA X", lamina: "n-otras" }],
        mal_clasificados_propuestos: [],
        gml_de_otro_mundo: [],
        gml_resueltos: [],
      },
      grupos_gmle: [{ lamina: "h-urbano-polos", grupo: "Básicos", descripcion: "texto libre" }],
      luis: { nuevos: 3, iguales: 0, cambiados: 0 },
      decisiones: { a_importar: 4, ya_importadas: 1, huerfanas: [{ id: "h-vieja", motivo: "lámina inexistente" }], con_versiones_posteriores: [], descuadres: [], mix_normalizado: [{ id: "h-bermudas", suma_fijadas: 110 }] },
      usuarios: [],
      perfiles: [],
      corrida_prototipo: { corte: "2026-11-12", laminas: 6, valores: 30, ya_existe: false },
      gml_a_otras: {
        agregar: [{ gml_id: "g1", nombre: "CASUAL · POLERAS", genero: "HOMBRE", venta: 120, lamina_id: "h-otras" }],
        bloqueados: [],
        otras_nuevas: ["h-otras"],
        sacados_de_otras: [],
        otras_retiradas: [],
      },
      huella_previa: "e".repeat(64),
    };
    const s = html(createElement(VistaPrevia, { p }));
    expect(s).toContain("GML sin lámina que van a Otras");
    expect(s).toContain("CASUAL · POLERAS (HOMBRE) → h-otras · venta 120 u");
    expect(s).toContain("Se crea «Otras líneas menores»: h-otras");
    expect(s).toContain("5 nuevas · 0 iguales");
    expect(s).toContain("No resuelta: h-urbano-x");
    expect(s).toContain("n-otras: se crea con 2 GML");
    expect(s).toContain("Mix normalizado: h-bermudas (las fijadas sumaban 110.0 %)");
    expect(s).toContain("Huérfana: h-vieja");
    expect(s).toContain("3 nuevos · 0 iguales · 0 cambiados");
    expect(s).toContain("Básicos");
    expect(s).toContain("Corte 2026-11-12");
  });
});

describe("stock, llegadas y ventana flotante (E1b, §4.4.5 y §4.4.6)", () => {
  it("las cuatro columnas con sus cifras, el rótulo del stock con sus fechas y las notas del servidor", () => {
    const s = renderLamina(detalleConStock());
    for (const t of ["Stock hoy (est.)", `Por llegar a dic ${Y}`, `Por llegar ${Y + 1} en adelante`, `Cobertura (meses de venta ${Y + 1})`]) expect(s).toContain(t);
    expect(s).toContain(STOCK.rotulo);
    expect(s).toContain(STOCK.notas[0]);
    expect(s).toContain(">900<");
    expect(s).toContain(">7.7<");
    expect(s).toContain(">960<");
    expect(s).not.toContain(TEXTO_SIN_STOCK);
  });
  it("cada cifra de llegadas > 0 es un botón que abre la ventana (teclado y toque, 44 px en el teléfono); las de 0, solo texto", () => {
    const s = renderLamina(detalleConStock());
    expect(s).toMatch(/<button type="button" class="min-h-11[^"]*" aria-haspopup="dialog" aria-expanded="false" aria-label="300: ver las 2 líneas de compra de Por llegar a dic 2026 · Mid Value">300<\/button>/);
    expect(s).toContain('aria-label="150: ver la línea de compra de Por llegar 2027 en adelante · Mid Value"');
    // Fila Total: las líneas de todas las agrupaciones.
    expect(s).toContain('aria-label="300: ver las 2 líneas de compra de Por llegar a dic 2026 · todas las agrupaciones"');
    expect(s.match(/aria-haspopup="dialog"/g)).toHaveLength(4);
    // Todo dentro del scroll horizontal de DataTable: sin desbordes a 390 px.
    expect(s).toContain('class="overflow-x-auto rounded-lg border border-borde"');
  });
  it("la ventana: Llega (con «por ingresar»), Compra / OC, Embarque, Marca, Estado, Unidades y un Total igual a la celda", () => {
    const mid = detalleConStock().agrupaciones.find((a) => a.agrupacion_marca_id === ID.MID)!;
    const s = html(createElement(TablaVentana, { v: ventanaAgrupacion(mid, "dic", Y)!, conGml: false }));
    for (const t of ["Llega", "Compra / OC", "Embarque", "Marca", "Estado", "Unidades"]) expect(s).toContain(`>${t}<`);
    expect(s).not.toContain(">GML<");
    expect(s).not.toContain(">Agrupación<");
    expect(s).toContain("por ingresar");
    expect(s).toContain("C-0001 · OC 9001");
    expect(s).toContain("En almacén, sin ingresar");
    expect(s).toContain("En tránsito");
    expect(s).toMatch(/Total<\/span>.*<span class="font-semibold">300<\/span>/);
    const t = html(createElement(TablaVentana, { v: ventanaTotal(detalleConStock().agrupaciones, "dic", Y)!, conGml: true }));
    expect(t).toContain(">Agrupación<");
    expect(t).toContain(">GML<");
  });
  it("hallazgo QA: la vista previa con muchas líneas muestra las primeras, «y k líneas más» y el Total de TODAS (= la celda)", () => {
    const fila = (i: number) => ({ clave: `l${i}`, llega: "dic 2026", porIngresar: false, compra: `C-${i}`, embarque: "—", agrupacion: null, marca: "Marca", gml: "G", estado: "En tránsito", unidades: 10 });
    const v = { titulo: "Por llegar", filas: Array.from({ length: 9 }, (_, i) => fila(i)), total: 90 };
    const s = html(createElement(TablaVentana, { v, conGml: false, maxLineas: 6 }));
    expect(s).toContain("C-5");
    expect(s).not.toContain("C-6");
    expect(s).toContain("y 3 líneas más · clic para ver todas");
    expect(s).toMatch(/Total<\/span>.*<span class="font-semibold">90<\/span>/);
    expect(html(createElement(TablaVentana, { v, conGml: false }))).toContain("C-8");
  });
  it("una cifra sin líneas o en 0 no abre nada", () => {
    expect(html(createElement(CeldaLlegadas, { valor: 0, ventana: null, conGml: false }))).toBe("0");
    expect(html(createElement(CeldaLlegadas, { valor: 50, ventana: { titulo: "x", filas: [], total: 0 }, conGml: false }))).toBe("50");
  });
  it("Infantil sin subgénero: el aviso en las columnas de llegadas, no ceros; el stock sí se muestra", () => {
    const s = renderLamina(detalleInfantil());
    expect(s).toContain(TEXTO_AVISO_INFANTIL);
    // Una sola vez (cierre de E1b: antes salía también en un Alert bajo la tabla).
    expect(s.split(TEXTO_AVISO_INFANTIL)).toHaveLength(2);
    expect(s).toContain(">sin subgénero<");
    expect(s).not.toContain('aria-haspopup="dialog"');
    expect(s).toContain(">900<");
  });
  it("«Descargar Excel» en la barra superior del planner, también en el año de solo lectura", () => {
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones()));
    lecturas.porRuta.set("/api/mesa", listo(mesa()));
    expect(html(createElement(MesaPanel))).toMatch(/<button[^>]*>Descargar Excel<\/button>/);
    url.query = "anio=2025";
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones({ anio: 2025, anios: [2025, 2026], solo_lectura: true })));
    lecturas.porRuta.set("/api/mesa", listo(mesa({ anio: 2025, solo_lectura: true })));
    expect(html(createElement(MesaPanel))).toContain(">Descargar Excel<");
  });
  it("sin la mesa cargada, «Descargar Excel» está deshabilitado", () => {
    lecturas.porRuta.set("/api/mesa/opciones", listo(opciones()));
    expect(html(createElement(MesaPanel))).toMatch(/<button[^>]*disabled=""[^>]*>Descargar Excel<\/button>/);
  });
});
