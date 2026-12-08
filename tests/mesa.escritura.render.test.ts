import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BarraEscritura, DialogoEscritura, DialogoHistorial, ListaLotes, VistaPreviaEscritura } from "../src/app/(app)/planificacion/mesa/escritura-mesa";
import { Lamina } from "../src/app/(app)/planificacion/mesa/lamina";
import { ListaLaminas } from "../src/app/(app)/planificacion/mesa/lista-laminas";
import { MesaPanel } from "../src/app/(app)/planificacion/mesa/mesa-panel";
import { calcularLamina, eleccionInicial, FILTROS_DEFECTO, SIN_EDICIONES } from "../src/app/(app)/planificacion/mesa/vista";
import { nombresTiendas } from "../src/app/(app)/planificacion/mesa/vista-escritura";
import type { LaminaDetalleApi } from "@/lib/mesa/tipos-api";
import { detalle, detalleAprobada, ID, lista, mesa, opciones, resumen, Y } from "./mesa.pantalla.fixture";
import { lotes, plan } from "./mesa.escritura.pantalla.fixture";

/**
 * Ficha 07j E2 · render de la escritura en la proyección (§4.7), los badges de la lista (§4.3) y la barra, sin red ni efectos. Un render de servidor
 * sale como en un teléfono de 390 px (las clases `sm:`/`lg:` no aplican).
 */
type Lectura = { datos: unknown; cargando: boolean; error: string | null; codigo: string | null };
const lecturas = new Map<string, Lectura>();
const url = { query: "" };

vi.mock("../src/app/(app)/planificacion/proyeccion/use-proyeccion", async (original) => {
  const real = await original<typeof import("../src/app/(app)/planificacion/proyeccion/use-proyeccion")>();
  return {
    ...real,
    useLectura: (ruta: string | null) => {
      const clave = ruta === null ? null : [...lecturas.keys()].find((k) => ruta === k || ruta.startsWith(`${k}?`));
      const l: Lectura = (clave ? lecturas.get(clave) : undefined) ?? { datos: null, cargando: ruta !== null, error: null, codigo: null };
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
const listo = (datos: unknown): Lectura => ({ datos, cargando: false, error: null, codigo: null });
const fuente = (ruta: string) => readFileSync(path.resolve(__dirname, "..", ruta), "utf8");
const TIENDAS = nombresTiendas([{ tienda_id: ID.T5, codigo: "R512", nombre: "Tienda Cinco" }]);

function renderLamina(d: LaminaDetalleApi, extra: Partial<Parameters<typeof Lamina>[0]> = {}) {
  const c = calcularLamina(d, SIN_EDICIONES, eleccionInicial(d), { anio: Y, apertura: "Tienda Cinco" });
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
      siguientePendiente: null,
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

const vistaPrevia = (extra: Partial<Parameters<typeof VistaPreviaEscritura>[0]> = {}) =>
  html(createElement(VistaPreviaEscritura, { plan: plan(), tiendas: TIENDAS, marcadas: new Set<string>(), onMarcar: noop, adoptando: false, onAdoptar: noop, ...extra }));

beforeEach(() => {
  lecturas.clear();
  url.query = "";
});

describe("badges de la lista (§4.3)", () => {
  it("cada ítem lleva «Escrita», «Adoptada» o «Escrita otra versión» junto al chip de estado; sin escribir, nada", () => {
    const laminas = [
      resumen({ id: "a", titulo: "A", estado: "aprobada", escritura: "escrita" }),
      resumen({ id: "b", titulo: "B", estado: "aprobada", escritura: "adoptada" }),
      resumen({ id: "c", titulo: "C", estado: "aprobada_con_cambios", escritura: "escrita_otra_version" }),
      resumen({ id: "d", titulo: "D", estado: "aprobada", escritura: "sin_escribir" }),
    ];
    const s = html(
      createElement(ListaLaminas, { laminas, total: 4, mundos: [], filtros: FILTROS_DEFECTO, texto: "", anio: Y, cargando: false, onTexto: noop, onCambiar: noop, onLimpiar: noop, onElegir: noop })
    );
    expect(s).toContain(">Escrita<");
    expect(s).toContain(">Adoptada<");
    expect(s).toContain(">Escrita otra versión<");
    expect(s.match(/>Escrita</g)).toHaveLength(1);
    // Los dos chips se apilan sin empujar el título (sin desborde en 390 px).
    expect(s).toContain("flex shrink-0 flex-col items-end gap-1");
  });
});

describe("la lámina aprobada (§4.7)", () => {
  it("con proyección en trabajo: «Escribir en Vector2» y el badge de escritura", () => {
    const s = renderLamina(detalleAprobada(), { escritura: "escrita_otra_version", onEscribir: noop });
    expect(s).toMatch(/<button[^>]*h-11[^>]*>Escribir en Vector2<\/button>/);
    expect(s).toContain("Escrita otra versión");
  });
  it("pendiente (o sin proyección): sin botón de escribir", () => {
    expect(renderLamina(detalle())).not.toContain("Escribir en Vector2");
    expect(renderLamina(detalleAprobada(), { onEscribir: null })).not.toContain("Escribir en Vector2");
  });
});

describe("barra de escritura", () => {
  it("con destino: «Escribir todas las aprobadas pendientes» e «Historial de escrituras», a lo ancho en el teléfono", () => {
    const s = html(createElement(BarraEscritura, { proyeccion: { id: ID.PROY, nombre: "Proyección 2026 en trabajo" }, anio: 2026, aprobadasSinEscribir: 1, onEscribirTodas: noop, onHistorial: noop }));
    expect(s).toContain("Destino: Proyección 2026 en trabajo · 1 aprobada sin escribir en este grupo");
    expect(s).toMatch(/<button[^>]*h-11[^>]*flex-1[^>]*>Escribir todas las aprobadas pendientes<\/button>/);
    expect(s).toContain("Historial de escrituras");
  });
  it("07k §4.6: con la viva, sin selector: «Escribe en: Proyección 2026–2027»", () => {
    const s = html(createElement(BarraEscritura, { proyeccion: { id: ID.PROY, nombre: "Lo que sea", anio_en_curso: 2026, es_viva: true }, anio: 2026, aprobadasSinEscribir: 2, onEscribirTodas: noop, onHistorial: noop }));
    expect(s).toContain("Escribe en: Proyección 2026–2027 · 2 aprobadas sin escribir en este grupo");
    expect(s).not.toContain("Destino:");
  });
  it("sin proyección en trabajo: lo dice y no ofrece escribir", () => {
    const s = html(createElement(BarraEscritura, { proyeccion: null, anio: 2026, aprobadasSinEscribir: 0, onEscribirTodas: noop, onHistorial: noop }));
    expect(s).toContain("No hay proyección en trabajo del año: no se puede escribir.");
    expect(s).not.toContain("Escribir todas");
  });
  it("la pantalla la muestra en la pestaña Mesa con la proyección de la lista", () => {
    lecturas.set("/api/mesa/opciones", listo(opciones()));
    lecturas.set("/api/mesa", listo(mesa({ laminas: lista() })));
    const s = html(createElement(MesaPanel));
    expect(s).toContain("Escribir todas las aprobadas pendientes");
    expect(s).toContain("1 aprobada sin escribir en este grupo");
  });
});

describe("vista previa (§4.7)", () => {
  it("las cinco secciones en orden, con el antes y el después por bloque", () => {
    const s = vistaPrevia();
    const orden = ["1. No cambió nada", "2. Láminas nuevas (2) y cambiadas (1)", "3. Adoptables", "4. Cifras fijadas a mano", "5. Avisos y rechazos"].map((t) => s.indexOf(t));
    expect(orden.every((i) => i >= 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(s).toContain("3 láminas ya escritas · 5 filas distintas");
    expect(s).toContain("2027 · R512 Tienda Cinco");
    expect(s).toContain("2,350 → 2,400");
    expect(s).toContain("escrita con la v2 · ahora v3");
  });
  it("deriva: una casilla por lámina (lista apilada, cabe a 390 px); sin marcar no se toca", () => {
    const s = vistaPrevia();
    expect(s).toContain('aria-label="Deriva"');
    expect(s).toContain("Sin marcar no se tocan");
    expect(s).toContain('aria-label="Reescribir Casacas con lo aprobado"');
    expect(s).toContain("overflow-x-auto");
  });
  it("adoptables con «Adoptar»; avisos, [D7] «no se toca» y rechazos con su texto", () => {
    const s = vistaPrevia();
    expect(s).toContain("1 lámina ya está escrita a mano igual que lo aprobado (±1 u por fila).");
    expect(s).toMatch(/<button[^>]*>Adoptar<\/button>/);
    expect(s).toContain("Alguna agrupación con mix no tiene filas en la proyección");
    expect(s).toContain("2026: fuente Vector2 sin cambios, no se toca.");
    expect(s).toContain("mezcla GML de dos mundos sin resolver");
  });
  it("admin: la casilla «Sobrescribir las 3 filas de Planner B»; planner: la lámina sale omitida, sin casilla [D4]", () => {
    const admin = vistaPrevia();
    expect(admin).toContain("Sobrescribir las 3 filas de Planner B");
    expect(admin).toContain('type="checkbox"');
    expect(admin).toContain("2 filas tuyas (se sobrescriben con la confirmación general)");
    const planner = vistaPrevia({ plan: plan({ puede_sobrescribir_ajeno: false }) });
    expect(planner).not.toContain("Sobrescribir las 3 filas");
    expect(planner).toContain("Omitida: tiene cifras fijadas por otra persona.");
  });
  it("sin escritas previas lo dice; un GML de más de 2 000 registros avisa", () => {
    const solo = plan();
    const s = vistaPrevia({ plan: { ...solo, laminas: solo.laminas.filter((l) => l.clase === "nueva"), excede: { lamina_id: "h-x", gml_id: "g", registros: 2400 } } });
    expect(s).toContain("Todavía no hay láminas escritas en esta proyección.");
    expect(s).toContain("Un GML tiene 2400 registros (más de 2 000)");
  });
});

describe("diálogo y historial", () => {
  it("al abrir simula (sin escribir nada todavía)", () => {
    const s = html(createElement(DialogoEscritura, { proyeccion: { id: ID.PROY, nombre: "P" }, alcance: { tipo: "pendientes" }, tiendas: TIENDAS, onCerrar: noop, onCambio: noop }));
    expect(s).toContain("Escribir todas las aprobadas pendientes");
    expect(s).toContain("Simulando la escritura…");
    expect(s).toContain("No se escribe nada hasta pulsar «Escribir».");
  });
  it("historial: más reciente primero, «Deshacer» solo en el lote mesa vivo", () => {
    const s = html(createElement(ListaLotes, { lotes: lotes(), titulos: { "h-urbano-polos": "Polos urbanos" }, ocupado: false, onDeshacer: noop }));
    expect(s.match(/>Deshacer<\/button>/g)).toHaveLength(1);
    expect(s).toContain("deshecho");
    expect(s).toContain("Polos urbanos v2 (escrita)");
    expect(s).toContain("registros: 48 · láminas: 2");
  });
  it("historial vacío y con error de lectura", () => {
    lecturas.set(`/api/mesa/escrituras`, listo({ lotes: [] }));
    expect(html(createElement(DialogoHistorial, { proyeccion: { id: ID.PROY, nombre: "P" }, titulos: {}, onCerrar: noop, onCambio: noop }))).toContain("Todavía no se escribió nada de la mesa en esta proyección.");
    lecturas.set(`/api/mesa/escrituras`, { datos: null, cargando: false, error: "No se pudo leer.", codigo: null });
    expect(html(createElement(DialogoHistorial, { proyeccion: { id: ID.PROY, nombre: "P" }, titulos: {}, onCerrar: noop, onCambio: noop }))).toContain("No se pudo leer.");
  });
  it("ningún archivo de la escritura llama a Supabase desde el cliente; deshacer pide confirmar", () => {
    for (const f of ["escritura-mesa.tsx", "vista-escritura.ts"]) expect(fuente(`src/app/(app)/planificacion/mesa/${f}`)).not.toMatch(/@supabase|supabaseAdmin/);
    expect(fuente("src/app/(app)/planificacion/mesa/escritura-mesa.tsx")).toContain("<DialogoConfirmar");
  });
});
