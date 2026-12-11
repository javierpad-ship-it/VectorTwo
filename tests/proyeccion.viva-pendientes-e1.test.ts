import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BloqueosCierreApi } from "../src/lib/direccion/tipos-api";
import type { ProyeccionVivaApi, SaludApi } from "../src/lib/proyeccion/tipos-viva";
import { armarSalud } from "../src/lib/proyeccion/salud";
import { fraseBloqueos, vistaBloqueos } from "../src/app/(app)/planificacion/aprobacion-direccion/vista-tablero";
import { BloqueosCierre } from "../src/app/(app)/planificacion/aprobacion-direccion/alertas-tablero";
import { textoDestinoEscritura, textoFlujoTrasEscribir, TEXTO_FLUJO, TEXTO_FLUJO_VIVA } from "../src/app/(app)/planificacion/mesa/vista-escritura";
import { SellosProyeccion } from "../src/components/compras/lista-filas";
import { proyeccion } from "./proyeccion.pantalla.fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

const { SaludVivaInicioVista } = await import("../src/components/proyeccion/salud-inicio");

/**
 * 07k (E1): los pendientes de pantalla de la entrega (QA del coordinador): la Mesa sobre la viva (§4.6), la línea de salud de Inicio (§4.6), los
 * cinco chips en «Bloqueos» de M14 (§3.6, §5.7) y los sellos en el detalle de la fila del Flujo (§3.3, §4.4). Cifras inventadas.
 */

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);
const fuente = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");
const sinExtras = { calculoIncompleto: false, filasBajoVendido: 0, laminasSinEscribir: 0, kPrima: "2026-11", hastaPeriodo: "2026-09-01" };

/** Salud armada por el servidor (con sus enlaces de verdad). */
const saludServidor = (): SaludApi[] =>
  armarSalud([{ codigo: "filas_sin_decidir", mensaje: "", detalle: { total_filas_sin_decidir: 4 } }, { codigo: "meses_descuadrados", mensaje: "", detalle: { meses_descuadrados: [{ anio: 2026, filas: 2 }] } }], sinExtras);

describe("Mesa sobre la viva (§4.6)", () => {
  it("«Escribe en: Proyección 2026–2027» con la viva; antes del paso, «Destino: …»", () => {
    expect(textoDestinoEscritura({ id: "v", nombre: "x", anio_en_curso: 2026, es_viva: true }, 2026, 3)).toBe("Escribe en: Proyección 2026–2027 · 3 aprobadas sin escribir en este grupo");
    expect(textoDestinoEscritura({ id: "v", nombre: "x", es_viva: true }, 2027, 1)).toBe("Escribe en: Proyección 2027–2028 · 1 aprobada sin escribir en este grupo");
    expect(textoDestinoEscritura({ id: "p", nombre: "Proyección en trabajo" }, 2026, 0)).toBe("Destino: Proyección en trabajo · 0 aprobadas sin escribir en este grupo");
  });

  it("al terminar de escribir en la viva: «Listo: el Flujo y las compras ya leen estas cifras.»; antes del paso, el texto de siempre", () => {
    expect(TEXTO_FLUJO_VIVA).toBe("Listo: el Flujo y las compras ya leen estas cifras.");
    expect(textoFlujoTrasEscribir({ es_viva: true })).toBe(TEXTO_FLUJO_VIVA);
    expect(textoFlujoTrasEscribir({})).toBe(TEXTO_FLUJO);
    const dialogo = fuente("src/app/(app)/planificacion/mesa/escritura-mesa.tsx");
    expect(dialogo).toContain("{textoFlujoTrasEscribir(proyeccion)}");
    expect(dialogo).toContain("textoDestinoEscritura(proyeccion, anio, aprobadasSinEscribir)");
    // La API de la mesa dice si el destino es la viva (aditivo). Desde M16 `leerMesa` recibe la proyección de `resumenesDeLaminas`.
    expect(fuente("src/lib/mesa/servicio.ts")).toContain("es_viva: proyeccion.es_viva === true");
  });
});

describe("Inicio: la línea de salud de la viva (§4.6)", () => {
  const viva = (extra: Partial<ProyeccionVivaApi> = {}): ProyeccionVivaApi => ({
    ...proyeccion({ estado: "en_trabajo", hasta_periodo: "2026-09-01", es_viva: true, anio_en_curso: 2026, anio_siguiente: 2027 }),
    es_viva: true,
    revision: 3,
    calculo_incompleto: false,
    salud: saludServidor(),
    foto_referencia: null,
    cambios_desde_foto: [],
    ultimo_evento: null,
    k_prima: "2026-11",
    ...extra,
  });

  it("título de la viva, sus chips como enlaces del servidor y «Abrir la proyección»", () => {
    const s = html(createElement(SaludVivaInicioVista, { viva: viva() }));
    expect(s).toContain("Proyección 2026–2027 · datos hasta set-26");
    expect(s).toMatch(/<a [^>]*href="\/planificacion\/proyeccion\?pestana=aprobacion"[^>]*>.*Filas sin decidir · 4/);
    expect(s).toMatch(/<a [^>]*href="\/planificacion\/proyeccion\?pestana=mensual"[^>]*>.*Meses que no suman · 2/);
    expect(s).toMatch(/<a [^>]*href="\/planificacion\/proyeccion\?accion=avanzar_corte"[^>]*>.*Al día/);
    expect(s).toContain("Abrir la proyección");
    expect(s).not.toContain("<button");
  });

  it("sin pendientes, «nada pendiente»; calculando, se revisa al terminar", () => {
    expect(html(createElement(SaludVivaInicioVista, { viva: viva({ salud: [] }) }))).toContain("Salud: nada pendiente.");
    expect(html(createElement(SaludVivaInicioVista, { viva: viva({ calculando: true }) }))).toContain("se revisa al terminar el cálculo");
  });

  it("solo para quien planifica (el comprador no ve el detalle) y nada antes del paso (404 sin_viva)", () => {
    const inicio = fuente("src/app/(app)/page.tsx");
    expect(inicio).toMatch(/puedeVerRuta\(r\.rol, "\/planificacion\/proyeccion"\) && <SaludVivaInicio puedeAbrirAnio=\{puedeEditarMaestros\(r\.rol\)\} \/>/);
    const c = fuente("src/components/proyeccion/salud-inicio.tsx");
    expect(c).toContain('if (lectura.codigo === "sin_viva") return null;');
    expect(c).toMatch(/<Alert tono="neutro" onReintentar=/);
  });

  it("?accion=avanzar_corte abre «Actualizar con la venta hasta …» al entrar (el modal pide confirmar) y se limpia al cerrarlo", () => {
    const p = fuente("src/app/(app)/planificacion/proyeccion/proyeccion-panel.tsx");
    // E3 suma `?accion=abrir_anio` al mismo inicializador (sin efecto).
    expect(p).toMatch(/useState<Dialogo>\(\(\) => \{\s*const a = params\.get\("accion"\);\s*return a === ACCION_URL_AVANZAR_CORTE \? \{ tipo: "avanzar_corte" \} : a === ACCION_URL_ABRIR_ANIO \? \{ tipo: "abrir_anio" \} : null;\s*\}\)/);
    expect(p).toContain('cambiarUrl({ accion: null }, "replace")');
  });
});

describe("M14 «Bloqueos» = la salud en la viva (§3.6, §5.7)", () => {
  type BloqueosAplica = Extract<BloqueosCierreApi, { aplica: true }>;
  const conSalud = (salud: SaludApi[]): BloqueosAplica => ({
    aplica: true,
    puede_cerrar: false,
    puede_forzar: false,
    bloqueos: [{ codigo: "filas_sin_decidir", mensaje: "Hay filas sin decidir.", forzable: false }],
    filas: [{ anio: 2027, n: 4, u: 900, por_motivo: { umbral: 4, revision_cola_larga: 0 } }],
    salud,
  });

  it("con salud: título de salud, cinco chips como enlaces del servidor y el detalle de M7 plegado", () => {
    const v = vistaBloqueos({ enTrabajo: true, datos: conSalud(saludServidor()), cargando: false, error: null });
    if (v.estado !== "listo") throw new Error("se esperaba listo");
    expect(v.titulo).toBe("Salud de la proyección: 3 pendientes");
    expect(fraseBloqueos(v)).toBe("pendiente en la salud: meses que no suman, filas sin decidir, al día");
    const s = html(createElement(BloqueosCierre, { bloqueos: v }));
    expect(s).toContain('aria-label="Salud de la proyección viva"');
    expect(s).toMatch(/<a [^>]*href="\/planificacion\/proyeccion\?pestana=aprobacion"[^>]*>.*Filas sin decidir · 4/);
    expect(s).toContain("Ver el detalle");
    expect(s).toContain("Hay filas sin decidir.");
    expect(s).not.toContain("bloquearía el cierre");
  });

  it("con salud vacía: nada pendiente; sin salud (no es la viva): lo de siempre", () => {
    const nada = vistaBloqueos({ enTrabajo: true, datos: { ...conSalud([]), bloqueos: [], filas: [] }, cargando: false, error: null });
    expect(nada).toMatchObject({ estado: "listo", titulo: "Salud de la proyección: nada pendiente", salud: [] });
    expect(html(createElement(BloqueosCierre, { bloqueos: nada }))).toContain("Salud: nada pendiente.");
    const sinSalud: BloqueosAplica = { ...conSalud([]) };
    delete sinSalud.salud;
    const antes = vistaBloqueos({ enTrabajo: true, datos: sinSalud, cargando: false, error: null });
    expect(antes).toMatchObject({ estado: "listo", titulo: "1 causa bloquearía el cierre", salud: null });
  });
});

describe("Flujo: los sellos en el detalle de la fila (§3.3, §4.4)", () => {
  it("el detalle muestra «Cambió ±N u» y «Sin decidir» con el mismo componente que la lista", () => {
    const s = html(createElement(SellosProyeccion, { fila: { fila: { cambio_vs_foto_u: 250, sin_decidir: true } }, fotoReferencia: { periodo: "2026-11" }, fuente: "viva" }));
    expect(s).toContain("Cambió +250 u");
    expect(s).toContain("Sin decidir");
    expect(html(createElement(SellosProyeccion, { fila: { fila: { cambio_vs_foto_u: 0, sin_decidir: false } }, fotoReferencia: null }))).toBe("");
    const detalle = fuente("src/components/compras/detalle-fila.tsx");
    expect(detalle).toContain("<SellosProyeccion fila={{ fila: detalle }} fotoReferencia={fotoReferencia} fuente={fuente} />");
    // En el detalle, la foto y la fuente salen de la cabecera que se ve (la lista o, fuera de ella, Huecos).
    expect(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx")).toContain("fotoReferencia={datos?.proyeccion?.foto_referencia ?? null}");
    expect(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx")).toContain("fuente={datos?.proyeccion?.fuente ?? null}");
    // El servidor: `/api/flujo/fila` usa el MISMO `sellosDe` que la lista.
    expect(fuente("src/lib/flujo/servicio-llegadas.ts")).toContain("...sellosDe(f, fila.clave)");
  });

  it("antes del paso (cerrada_transicion) o sin fuente, «Sin decidir» no se pinta aunque llegue: el Flujo se ve como siempre", () => {
    for (const f of ["cerrada_transicion", null] as const) {
      const s = html(createElement(SellosProyeccion, { fila: { fila: { cambio_vs_foto_u: 0, sin_decidir: true } }, fotoReferencia: null, fuente: f }));
      expect(s, String(f)).toBe("");
    }
    expect(html(createElement(SellosProyeccion, { fila: { fila: { sin_decidir: true } }, fotoReferencia: null, fuente: "foto_referencia" }))).toContain("Sin decidir");
    const tarjeta = fuente("src/components/compras/tarjeta-hueco.tsx");
    expect(tarjeta).toContain("const sinDecidir = t.sin_decidir === true && conSellosDeViva(fuente);");
    expect(tarjeta).not.toMatch(/\{t\.sin_decidir &&/);
    expect(fuente("src/app/(app)/compras/huecos-panel.tsx")).toContain("fuente={huecos.datos!.datos.proyeccion?.fuente ?? null}");
  });

  it("los enlaces de la línea de origen y de la banda miden 44 px en el celular (variante `tactil`)", () => {
    const origen = fuente("src/components/compras/origen-proyeccion.tsx");
    expect(origen.match(/<Link [^>]*tactil:inline-flex tactil:min-h-11 tactil:items-center/g)).toHaveLength(2);
    expect(origen.match(/<Link /g)).toHaveLength(2);
  });
});
