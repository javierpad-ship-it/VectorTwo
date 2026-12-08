import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { MotivoNoHeredada, ProyeccionVivaApi, SimulacionCambioDeAnioApi } from "../src/lib/proyeccion/tipos-viva";
import { MENSAJES_CAMBIO_DE_ANIO } from "../src/lib/proyeccion/cambio-de-anio-reglas";
import { cambioDeAnioSchema } from "../src/lib/proyeccion/esquemas";
import {
  ACCION_URL_ABRIR_ANIO,
  agruparNoHeredadas,
  anioNuevoDisponible,
  ETIQUETA_MOTIVO_NO_HEREDADA,
  esReintentableCambioDeAnio,
  etiquetaAbrirAnio,
  nombreFotoCierre,
  pideRecargarCambioDeAnio,
  proyeccionDeUrl,
  textoBajoVendido,
  textoBarraAnioNuevo,
  textoCasillaCambioDeAnio,
  textoExitoCambioDeAnio,
  textoFalloAbrir,
  textoHeredadas,
  textoNoHeredadas,
} from "../src/lib/proyeccion/cambio-de-anio-vista";
import { proyeccion } from "./proyeccion.pantalla.fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

const { BarraAnioNuevo, ENLACE_ABRIR_ANIO } = await import("../src/components/proyeccion/barra-anio-nuevo");
const { AbrirAnioModal, VistaPrevia, cuerpoCambioDeAnio, URL_CAMBIO_DE_ANIO } = await import("../src/app/(app)/planificacion/proyeccion/abrir-anio-modal");
const { AnioNuevoInicioVista, anioNuevoDeViva } = await import("../src/components/proyeccion/salud-inicio");

/**
 * 07k E3 (T2'): la barra «Año nuevo» (§4.1, §4.6) y el modal «Abrir 2027–2028» (§4.5). Cifras y nombres inventados (sin datos reales).
 */

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
const noop = () => {};
const fuente = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");

function viva(extra: Partial<ProyeccionVivaApi> = {}): ProyeccionVivaApi {
  return {
    ...proyeccion({ estado: "en_trabajo", hasta_periodo: "2026-12-01", es_viva: true, anio_en_curso: 2026, anio_siguiente: 2027 }),
    es_viva: true,
    revision: 9,
    calculo_incompleto: false,
    salud: [],
    foto_referencia: null,
    cambios_desde_foto: [],
    ultimo_evento: null,
    k_prima: "2027-01",
    ...extra,
  };
}

const nh = (nombre: string, motivo: MotivoNoHeredada, decidido = 100, decidido_nueva: number | null = null) => ({
  objetivo: "registro" as const,
  clave: `clave-${nombre}`,
  tienda_id: null,
  nombre,
  motivo,
  decidido,
  decidido_nueva,
});

function simulacion(extra: Partial<SimulacionCambioDeAnioApi> = {}): SimulacionCambioDeAnioApi {
  return {
    simulado: true,
    anio_nuevo: 2027,
    k: "2027-01",
    heredadas: 120,
    no_heredadas: [nh("Polos niño", "decidido_distinto", 400, 380), nh("Abrigos", "sin_fila"), nh("Bermudas", "decidido_distinto", 90, 95), nh("Gorros", "escalada")],
    bajo_vendido: [{ objetivo: "registro", clave: "c-1", tienda_id: null, nombre: "Casacas", decidido: 50, vendido: 64 }],
    por_motivo: { decidido_distinto: 2, sin_fila: 1, escalada: 1 },
    viva: { id: "viva-26", nombre: "Proyección 2026–2027", anio_en_curso: 2026 },
    en_preparacion: { id: "nueva-27", nombre: "Proyección 2027–2028", hasta_periodo: "2027-01", calculado_at: "2027-02-15T10:00:00Z", reutilizada: false },
    prerrequisitos: { bloquea: [], avisa: [{ codigo: "dudas_red", mensaje: "Hay una tienda con venta dudosa en enero." }] },
    ...extra,
  };
}

describe("textos del cambio de año (con los años del contrato, no fijos)", () => {
  it("barra, botón, casilla y nombre de la foto de cierre", () => {
    expect(textoBarraAnioNuevo(2027)).toBe("Ya se publicó enero de 2027: abre la proyección 2027–2028.");
    expect(etiquetaAbrirAnio(2027)).toBe("Abrir 2027–2028");
    expect(etiquetaAbrirAnio(2028)).toBe("Abrir 2028–2029");
    expect(textoCasillaCambioDeAnio(2027)).toBe("Entiendo que Compras pasará a la proyección nueva (2027–2028).");
    expect(nombreFotoCierre(2026)).toBe("Cierre 2026–2027");
    expect(textoFalloAbrir(2026)).toBe("Compras sigue con la 2026–2027.");
  });

  it("la casilla dice lo mismo que el servidor cuando falta la confirmación", () => {
    expect(MENSAJES_CAMBIO_DE_ANIO.confirmacion).toContain("Entiendo que Compras pasará a la proyección nueva");
    expect(textoCasillaCambioDeAnio(2027)).toContain("Entiendo que Compras pasará a la proyección nueva");
  });

  it("cada motivo de la base tiene su nombre en español y se agrupan en el orden de la base, por nombre dentro del grupo", () => {
    const motivos: MotivoNoHeredada[] = ["sin_fila", "fila_inactiva", "sin_registro", "registro_inactivo", "sin_decidir", "escalada", "decidido_distinto"];
    expect(Object.keys(ETIQUETA_MOTIVO_NO_HEREDADA).sort()).toEqual([...motivos].sort());
    for (const m of motivos) expect(ETIQUETA_MOTIVO_NO_HEREDADA[m]).not.toMatch(/_/);
    const g = agruparNoHeredadas(simulacion().no_heredadas);
    expect(g.map((x) => x.motivo)).toEqual(["sin_fila", "escalada", "decidido_distinto"]);
    expect(g[2].items.map((x) => x.nombre)).toEqual(["Bermudas", "Polos niño"]);
    expect(agruparNoHeredadas([])).toEqual([]);
  });

  it("heredadas, no heredadas, bajo lo vendido y éxito (con el nombre real de la foto)", () => {
    expect(textoHeredadas(120, 2027)).toBe("Se heredan 120 decisiones de 2027, con la misma cifra.");
    expect(textoHeredadas(1, 2027)).toBe("Se hereda 1 decisión de 2027, con la misma cifra.");
    expect(textoHeredadas(0, 2027)).toContain("No hay decisiones de 2027 que heredar");
    expect(textoNoHeredadas(0)).toBeNull();
    expect(textoNoHeredadas(4)).toContain("4 decisiones no se heredan");
    expect(textoBajoVendido([], "2027-01")).toBeNull();
    expect(textoBajoVendido([{ nombre: "x" }], "2027-01")).toContain("por debajo de lo ya vendido hasta ene-27");
    expect(textoExitoCambioDeAnio({ anioNuevo: 2027, fotoCierre: "Cierre 2026–2027 ab12", repetida: false })).toBe(
      "Listo: la proyección 2027–2028 es la viva y Compras ya la lee. La anterior quedó en Fotos como «Cierre 2026–2027 ab12»."
    );
    expect(textoExitoCambioDeAnio({ anioNuevo: 2027, fotoCierre: "Cierre 2026–2027", repetida: true })).toContain("ya estaba abierta: no cambió nada");
  });

  it("«Reintentar» para viva_cambio, datos_cambiaron y operacion_cruzada; «Actualizar pantalla» para los que piden volver a leer", () => {
    expect(esReintentableCambioDeAnio("viva_cambio")).toBe(true);
    expect(esReintentableCambioDeAnio("datos_cambiaron")).toBe(true);
    expect(esReintentableCambioDeAnio("operacion_cruzada")).toBe(true);
    for (const c of ["anio_no_disponible", "calculo_en_curso", "prerrequisitos", "poscondicion", null]) expect(esReintentableCambioDeAnio(c)).toBe(false);
    for (const c of ["anio_no_disponible", "en_preparacion", "sin_viva"]) expect(pideRecargarCambioDeAnio(c)).toBe(true);
    expect(pideRecargarCambioDeAnio("viva_cambio")).toBe(false);
  });

  it("disponibilidad: solo con disponible y su año", () => {
    expect(anioNuevoDisponible({ disponible: true, anio_nuevo: 2027 })).toBe(2027);
    expect(anioNuevoDisponible({ disponible: false, anio_nuevo: 2027 })).toBeNull();
    expect(anioNuevoDisponible({ disponible: true, anio_nuevo: null })).toBeNull();
    expect(anioNuevoDisponible(null)).toBeNull();
  });

  it("los cuerpos que se envían pasan el esquema del servidor (simular y abrir con confirmación)", () => {
    expect(URL_CAMBIO_DE_ANIO).toBe("/api/proyeccion/cambio-de-anio");
    expect(cuerpoCambioDeAnio("simular")).toEqual({ simular: true });
    expect(cuerpoCambioDeAnio("abrir")).toEqual({ simular: false, confirmacion: true });
    expect(cambioDeAnioSchema.safeParse(cuerpoCambioDeAnio("simular")).success).toBe(true);
    expect(cambioDeAnioSchema.safeParse(cuerpoCambioDeAnio("abrir")).success).toBe(true);
  });
});

describe("barra «Año nuevo» (§4.1 y §4.6)", () => {
  it("en la Proyección: texto y botón «Abrir 2027–2028»", () => {
    const s = html(createElement(BarraAnioNuevo, { anioNuevo: 2027, onAbrir: noop }));
    expect(s).toContain('aria-label="Año nuevo"');
    expect(s).toContain("Ya se publicó enero de 2027: abre la proyección 2027–2028.");
    expect(s).toContain("siguen leyendo la 2026–2027");
    expect(s).toMatch(/<button[^>]*>Abrir 2027–2028<\/button>/);
    expect(s).toContain("tactil:min-h-11");
  });

  it("en Inicio: enlace con aspecto de botón que abre el modal en la Proyección; sin permiso, solo informativa", () => {
    expect(ENLACE_ABRIR_ANIO).toBe(`/planificacion/proyeccion?accion=${ACCION_URL_ABRIR_ANIO}`);
    const con = html(createElement(AnioNuevoInicioVista, { viva: viva(), puedeAbrirAnio: true }));
    expect(con).toMatch(/<a [^>]*href="\/planificacion\/proyeccion\?accion=abrir_anio"[^>]*>Abrir 2027–2028<\/a>/);
    const sin = html(createElement(AnioNuevoInicioVista, { viva: viva(), puedeAbrirAnio: false }));
    expect(sin).toContain("Ya se publicó enero de 2027");
    expect(sin).not.toContain("Abrir 2027–2028");
  });

  it("en Inicio la regla es la del servidor con el k' de la viva: sin enero publicado no hay barra", () => {
    expect(anioNuevoDeViva(viva())).toBe(2027);
    expect(anioNuevoDeViva(viva({ k_prima: "2026-12" }))).toBeNull();
    expect(anioNuevoDeViva(viva({ k_prima: null }))).toBeNull();
    expect(html(createElement(AnioNuevoInicioVista, { viva: viva({ k_prima: "2026-11" }), puedeAbrirAnio: true }))).toBe("");
  });
});

describe("modal «Abrir 2027–2028» (§4.5)", () => {
  const props = { anioViva: 2026, anioNuevo: 2027, disponible: true, motivo: null, hayVistaPrevia: false, onCerrar: noop, onAbierto: noop, onRecargar: noop };

  it("paso 1: explica, dice que Compras sigue con la de hoy y ofrece «Ver qué pasa»; todavía sin casilla ni «Abrir»", () => {
    const s = html(createElement(AbrirAnioModal, props));
    expect(s).toContain("Abrir 2027–2028");
    expect(s).toContain("Ver qué pasa");
    expect(s).toContain("«Cierre 2026–2027»");
    expect(s).toContain("Compras sigue con la 2026–2027");
    expect(s).not.toContain('type="checkbox"');
    expect(s).not.toMatch(/<button[^>]*>Abrir 2027–2028<\/button>/);
  });

  it("con una vista previa preparada lo dice; sin año disponible, el motivo y «Ver qué pasa» deshabilitado", () => {
    expect(html(createElement(AbrirAnioModal, { ...props, hayVistaPrevia: true }))).toContain("Ya hay una vista previa preparada");
    const s = html(createElement(AbrirAnioModal, { ...props, disponible: false, motivo: "La proyección 2027–2028 se abre cuando se publique enero de 2027." }));
    expect(s).toContain("se abre cuando se publique enero de 2027");
    expect(s).toMatch(/<button[^>]*disabled=""[^>]*>Ver qué pasa<\/button>/);
  });

  it("paso 2 (vista previa): venta hasta ene-27, heredadas, no heredadas por motivo en español, bajo lo vendido como aviso y avisos del cálculo", () => {
    const s = html(createElement(VistaPrevia, { vista: simulacion(), anioSaliente: 2026 }));
    expect(s).toContain("se calcula con la venta hasta ene-27 (enero ya es real)");
    expect(s).toContain("Se heredan 120 decisiones de 2027");
    expect(s).toContain("4 decisiones no se heredan");
    for (const m of ["sin_fila", "escalada", "decidido_distinto"] as const) expect(s).toContain(ETIQUETA_MOTIVO_NO_HEREDADA[m]);
    expect(s).not.toContain(ETIQUETA_MOTIVO_NO_HEREDADA.sin_decidir);
    expect(s).toContain("Polos niño");
    expect(s).toMatch(/role="status"[^>]*>.*por debajo de lo ya vendido hasta ene-27/);
    expect(s).toContain("Casacas: decidido 50 u, vendido hasta ene-27 64 u");
    expect(s).toContain("Hay una tienda con venta dudosa en enero.");
    expect(s).toContain("«Cierre 2026–2027»");
    expect(s).not.toMatch(/sin_fila|decidido_distinto/);
  });

  it("todo heredado: sin lista de no heredadas ni aviso de bajo lo vendido", () => {
    const s = html(createElement(VistaPrevia, { vista: simulacion({ no_heredadas: [], bajo_vendido: [], por_motivo: {}, prerrequisitos: { bloquea: [], avisa: [] } }), anioSaliente: 2026 }));
    expect(s).not.toContain("no se heredan");
    expect(s).not.toContain("por debajo de lo ya vendido");
  });

  it("si llegara algo que bloquea: se muestra como alerta y «Abrir» queda deshabilitado", () => {
    const s = html(createElement(VistaPrevia, { vista: simulacion({ prerrequisitos: { bloquea: [{ codigo: "meses_faltantes", mensaje: "Faltan meses publicados: 2026-06." }], avisa: [] } }), anioSaliente: 2026 }));
    expect(s).toContain("Esto impide calcular la proyección nueva");
    expect(s).toContain("Faltan meses publicados: 2026-06.");
    const m = fuente("src/app/(app)/planificacion/proyeccion/abrir-anio-modal.tsx");
    expect(m).toContain("disabled={ocupado || !entiendo || vista.prerrequisitos.bloquea.length > 0}");
  });

  it("estático: ocupado no se puede cerrar ni reenviar; abrir exige la casilla; Reintentar repite el paso; los años salen del contrato", () => {
    const m = fuente("src/app/(app)/planificacion/proyeccion/abrir-anio-modal.tsx");
    expect(m).toContain("cerrable={!ocupado}");
    expect(m).toMatch(/<Button variante="fantasma" onClick=\{onCerrar\} disabled=\{ocupado\}>/);
    // Doble envío: la marca síncrona `enCurso` (useRef) además de `ocupado`, que llega un render tarde.
    expect(m).toContain("const enCurso = useRef(false);");
    expect(m).toContain("if (enCurso.current || ocupado) return;");
    expect(m).toMatch(/enCurso\.current = true;\s*try \{\s*await enviarPaso\(p\);\s*\} finally \{\s*enCurso\.current = false;/);
    expect(m).toContain('if (p === "abrir" && !entiendo) return;');
    expect(m).toContain("onReintentar={reintentable && fallo ? () => void ejecutar(fallo.paso) : undefined}");
    expect(m).toContain("<Checkbox checked={entiendo}");
    const sinComentarios = m.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
    expect(sinComentarios).not.toMatch(/20(26|27|28)/);
    expect(m).toContain("api.post<");
    expect(m).not.toMatch(/supabase/i);
  });

  it("con viva, ?proyeccion= no abre la del año nuevo en preparación (vuelve a la viva); sí la viva o una del archivo; sin viva, cualquiera", () => {
    const lista = [
      { id: "viva", estado: "en_trabajo", es_viva: true },
      { id: "prep", estado: "en_trabajo", es_viva: false },
      { id: "archivo", estado: "archivada", es_viva: false },
      { id: "cerrada", estado: "cerrada", es_viva: false },
    ];
    const v = { id: "viva" };
    expect(proyeccionDeUrl("prep", lista, v)).toBeNull();
    expect(proyeccionDeUrl("viva", lista, v)).toBe("viva");
    expect(proyeccionDeUrl("archivo", lista, v)).toBe("archivo");
    expect(proyeccionDeUrl("cerrada", lista, v)).toBe("cerrada");
    expect(proyeccionDeUrl("otra", lista, v)).toBeNull();
    expect(proyeccionDeUrl(null, lista, v)).toBeNull();
    expect(proyeccionDeUrl("prep", lista, null)).toBe("prep");
    const p = fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx");
    expect(p).toContain("proyeccionDeUrl(idUrl, lista, viva)");
    expect(p).toContain("const editable = puedeEditar(proyeccion, calculandoLocal) && !conVivaDeFondo;");
  });

  it("estático: el panel muestra la barra con disponible, abre el modal con ?accion=abrir_anio y al abrir vuelve a la viva y recarga", () => {
    const p = fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx");
    expect(p).toContain("const anioNuevo = viva ? anioNuevoDisponible(cambioDeAnio) : null;");
    expect(p).toContain('<BarraAnioNuevo anioNuevo={anioNuevo} onAbrir={() => setDialogo({ tipo: "abrir_anio" })}');
    expect(p).toContain('a === ACCION_URL_ABRIR_ANIO ? { tipo: "abrir_anio" }');
    expect(p).toContain("setAviso(mensaje);");
    expect(p).toMatch(/cambiarUrl\(\{ proyeccion: null, foto: null,[^}]*accion: null \}, "replace"\);\s*await recargarTodo\(\);/);
  });
});
