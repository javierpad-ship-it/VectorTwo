import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CifraImi } from "../src/components/compras/senal";
import { tonoImi } from "../src/components/compras/formato";
import { TablaMatriz } from "../src/components/compras/tabla-matriz";
import { columnasTotales, filasMatrizTotales } from "../src/components/compras/matriz";
import {
  consultaFlujo,
  filasDeLista,
  leerOrdenLista,
  leerParametrosFlujo,
  ORDEN_GRUPOS_INICIAL,
  ORDEN_INICIAL,
  ordenarGrupos,
  PARAMETROS_FLUJO_VACIOS,
  siguienteOrden,
  totalesPorGrupo,
  type GrupoTotales,
} from "../src/components/compras/vista-flujo";
import { Alert } from "../src/components/ui/alert";
import { DataTable } from "../src/components/ui/data-table";
import { api, CODIGO_SIN_CONEXION, ErrorApi, MENSAJE_SIN_CONEXION, mensajePorEstado } from "../src/lib/api-client";
import { esFalloDeRed, mensajeError } from "../src/lib/formato";
import { anchoDeRuta, NAV_SECTIONS } from "../src/lib/nav";
import { readFileSync } from "node:fs";
import { crearConfirmacionDiferida, esValorPropio, estadoTextoInicial, sincronizarTextoDiferido } from "../src/lib/use-texto-diferido";
import { flujoEjemplo } from "./flujo.fixture";

/** Tanda 1 del informe de UX (2026-12-07): lógica pura y humo de render de los arreglos rápidos 1 a 9. */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const RANGO = { min: 4, max: 8 };
/** Las props de `Alert` sin `children` (van como tercer argumento de `createElement`). */
type PropsAlert = Parameters<typeof Alert>[0];

describe("A5 · una sola regla para el tono del IMI", () => {
  it("rojo y ▼ bajo el mínimo; azul y ▲ sobre el máximo; sin color dentro del rango", () => {
    expect(tonoImi(2.9, RANGO)).toMatchObject({ posicion: "bajo", tono: "alerta", flecha: "▼", lectura: "bajo el mínimo (4)" });
    expect(tonoImi(2.9, RANGO).clase).toContain("text-alerta");
    expect(tonoImi(8.3, RANGO)).toMatchObject({ posicion: "sobre", tono: "marca", flecha: "▲", lectura: "sobre el máximo (8)" });
    expect(tonoImi(8.3, RANGO).clase).toContain("text-marca-oscura");
    expect(tonoImi(6, RANGO)).toEqual({ posicion: "en_rango", tono: null, clase: "", flecha: null, lectura: null });
    // Los bordes del rango están dentro.
    expect(tonoImi(4, RANGO).posicion).toBe("en_rango");
    expect(tonoImi(8, RANGO).posicion).toBe("en_rango");
  });

  it("sin IMI no lleva color ni flecha", () => {
    expect(tonoImi(null, RANGO).posicion).toBe("sin_dato");
    expect(tonoImi(undefined, RANGO).flecha).toBeNull();
  });

  it("la marca del servidor manda sobre la comparación; la comparación solo decide el lado", () => {
    expect(tonoImi(3, RANGO, false).posicion).toBe("en_rango");
    expect(tonoImi(4, RANGO, true).posicion).toBe("bajo");
    expect(tonoImi(8, RANGO, true).posicion).toBe("sobre");
    expect(tonoImi(9, RANGO, true).posicion).toBe("sobre");
  });

  it("CifraImi escribe la cifra, la flecha decorativa y el lado en texto para el lector de pantalla", () => {
    const bajo = html(createElement(CifraImi, { valor: 2.94, min: 4, max: 8 }));
    expect(bajo).toContain("2.9");
    expect(bajo).toContain("text-alerta");
    expect(bajo).toMatch(/aria-hidden="true"[^>]*>▼/);
    expect(bajo).toContain('<span class="sr-only">, bajo el mínimo (4)</span>');
    const sobre = html(createElement(CifraImi, { valor: 9.1, min: 4, max: 8 }));
    expect(sobre).toContain("text-marca-oscura");
    expect(sobre).toContain("▲");
    const enRango = html(createElement(CifraImi, { valor: 5, min: 4, max: 8 }));
    expect(enRango).not.toContain("text-alerta");
    expect(enRango).not.toContain("sr-only");
  });
});

describe("A4 · la tabla del flujo: color solo para lo excepcional y señal sin palabra repetida", () => {
  const flujo = flujoEjemplo();
  const columnas = columnasTotales(flujo.datos.periodos);
  const filas = filasMatrizTotales(flujo.totales, columnas, { imiMin: 4, imiMax: 8 });

  it("saldo y exceso en tinta normal con un punto de color en el renglón; el stock negativo sigue en rojo", () => {
    const saldo = filas.find((f) => f.clave === "saldo")!;
    const exceso = filas.find((f) => f.clave === "exceso")!;
    expect(saldo.punto).toBe("alerta");
    expect(exceso.punto).toBe("marca");
    expect(saldo.celdas.every((c) => c.tono === undefined || c.tono === "suave")).toBe(true);
    expect(exceso.celdas.every((c) => c.tono === undefined || c.tono === "suave")).toBe(true);
    const negativo = filasMatrizTotales({ ...flujo.totales, stock: flujo.totales.stock.map(() => -5) }, columnas, { imiMin: 4, imiMax: 8 });
    expect(negativo.find((f) => f.clave === "stock")?.celdas.every((c) => c.tono === "alerta")).toBe(true);
  });

  it("la señal va primera, como franja: el texto queda solo para el lector de pantalla y hay una leyenda única", () => {
    expect(filas[0].clave).toBe("senal");
    const h = html(createElement(TablaMatriz, { columnas, filas, titulo: "Totales" }));
    expect(h).toContain("Señal del mes:");
    expect(h.match(/Señal del mes:/g)).toHaveLength(1);
    // Cada palabra de señal de las celdas va en sr-only, no visible.
    // UX 7: cada ítem de la leyenda es una `Ayuda`; su recuadro (oculto hasta que se abre) repite la palabra en su título y no cuenta como visible.
    const visibles = h
      .replace(/<span class="sr-only">[^<]*<\/span>/g, "")
      .replace(/<div [^>]*popover="auto"[^>]*><p class="font-medium">[^<]*<\/p>(?:<div class="mt-1">[^<]*<\/div>)?<\/div>/g, "");
    const senales = filas[0].celdas.filter((c) => c.senal !== undefined);
    expect(senales.length).toBeGreaterThan(0);
    for (const c of senales) expect(h).toContain(`<span class="sr-only">${c.texto}</span>`);
    // La palabra «falta» solo aparece visible una vez (en la leyenda), no mes a mes.
    expect((visibles.match(/>Falta</g) ?? []).length).toBeLessThanOrEqual(1);
    expect(visibles).not.toMatch(/>falta</);
  });

  it("las etiquetas largas se acortan y la unidad va en el encabezado", () => {
    expect(filas.find((f) => f.clave === "ingresos")?.etiqueta).toBe("Ingresos (con OC)"); // 08j §5.1
    expect(filas.find((f) => f.clave === "ingresos")?.ayuda).toMatch(/entregas programadas/);
    expect(filas.find((f) => f.clave === "imi")?.etiqueta).toBe("IMI en meses (sin las filas sin curva)");
    expect(html(createElement(TablaMatriz, { columnas, filas, titulo: "Totales" }))).toContain("en unidades, salvo el IMI (meses)");
  });
});

describe("A1 · ancho de las pantallas de tabla", () => {
  it("las siete pantallas de tabla (y sus subrutas) usan el ancho amplio", () => {
    for (const ruta of [
      "/compras/flujo",
      "/compras/registro",
      "/compras/registro/nueva",
      "/compras/agrupadores",
      "/planificacion/proyeccion",
      "/planificacion/mesa",
      "/planificacion/seguimiento",
      "/planificacion/aprobacion-direccion",
    ]) {
      expect(anchoDeRuta(ruta), ruta).toBe("amplio");
    }
  });

  it("el resto mantiene la columna de lectura", () => {
    for (const ruta of ["/", "/compras", "/compras/fotos", "/compras/proveedores", "/usuarios", "/maestros/arbol", "/planificacion/venta-stock", "/compras/flujos", "/no-existe"]) {
      expect(anchoDeRuta(ruta), ruta).toBe("normal");
    }
  });
});

describe("A6 · nombres del menú sin siglas ni repeticiones", () => {
  const links = NAV_SECTIONS.flatMap((s) => s.links);

  it("dentro de Compras, la entrada del registro se llama «Registro de compras» (la ruta no cambia)", () => {
    const compras = NAV_SECTIONS.find((s) => s.title === "Compras")!;
    expect(compras.links.find((l) => l.href === "/compras/registro")?.label).toBe("Registro de compras");
    expect(compras.links.some((l) => l.label === "Compras")).toBe(false);
  });

  it("ninguna etiqueta usa las siglas GM, GML ni GMLE (quedan en la ayuda)", () => {
    for (const l of links) expect(l.label, l.label).not.toMatch(/\bGML?E?\b/);
    expect(links.find((l) => l.href === "/planificacion/curvas-estacionalidad" && l.pestana === "genero-mundo")?.ayuda).toMatch(/GM/);
    expect(links.find((l) => l.href === "/maestros/agrupacion-gmle")?.ayuda).toMatch(/GMLE/);
  });

  it("como mucho una entrada por sección empieza por «Agrupaci…»", () => {
    for (const s of NAV_SECTIONS) expect(s.links.filter((l) => /^Agrupaci/.test(l.label)).length, s.title).toBeLessThanOrEqual(1);
  });

  it("no hay dos etiquetas iguales en el menú", () => {
    const etiquetas = links.map((l) => l.label);
    expect(new Set(etiquetas).size).toBe(etiquetas.length);
  });
});

describe("M6 · orden y búsqueda de la lista del flujo en la URL", () => {
  const leer = (q: string) => {
    const u = new URLSearchParams(q);
    return leerParametrosFlujo((k) => u.get(k));
  };

  it("sin parámetros: saldo de mayor a menor y sin texto; la consulta no los escribe", () => {
    const p = leer("");
    expect(p.orden).toEqual(ORDEN_INICIAL);
    expect(p.q).toBe("");
    expect(consultaFlujo(p)).toBe("");
  });

  it("ida y vuelta: orden, sentido y texto sobreviven a la URL (con espacios)", () => {
    const p = { ...PARAMETROS_FLUJO_VACIOS, q: "denim ", orden: { clave: "imi" as const, dir: "asc" as const } };
    const q = consultaFlujo(p);
    expect(q).toContain("orden=imi");
    expect(q).toContain("dir=asc");
    const vuelta = leer(q);
    expect(vuelta.q).toBe("denim ");
    expect(vuelta.orden).toEqual({ clave: "imi", dir: "asc" });
  });

  it("una clave desconocida vuelve al orden inicial; sin sentido, el natural de la columna", () => {
    expect(leerOrdenLista("hackeo", "asc")).toEqual(ORDEN_INICIAL);
    expect(leerOrdenLista("fila", null)).toEqual({ clave: "fila", dir: "asc" });
    expect(leerOrdenLista("stock", "x")).toEqual({ clave: "stock", dir: "desc" });
  });

  it("un texto solo de espacios no se escribe; en Conciliación no se lee ni se escribe", () => {
    expect(consultaFlujo({ ...PARAMETROS_FLUJO_VACIOS, q: "   " })).toBe("");
    expect(leer("pestana=conciliacion&q=denim&orden=imi").q).toBe("");
    expect(consultaFlujo({ ...PARAMETROS_FLUJO_VACIOS, pestana: "conciliacion", q: "denim" })).toBe("pestana=conciliacion");
  });

  it("abrir una fila conserva el orden y el texto en el enlace, para que «Volver a la lista» los recupere", () => {
    const p = { ...PARAMETROS_FLUJO_VACIOS, q: "denim", orden: { clave: "stock" as const, dir: "asc" as const } };
    const conFila = consultaFlujo({ ...p, fila: { gml_id: "11111111-1111-4111-8111-111111111111", equivalencia_id: null, agrupacion_marca_id: "22222222-2222-4222-8222-222222222222" } });
    const vuelta = leer(conFila);
    expect(vuelta.q).toBe("denim");
    expect(vuelta.orden).toEqual({ clave: "stock", dir: "asc" });
  });
});

describe("M3 · orden por columna", () => {
  it("siguienteOrden: la misma columna invierte; otra empieza por texto A→Z o cifras de mayor a menor", () => {
    expect(siguienteOrden({ clave: "saldo", dir: "desc" }, "saldo")).toEqual({ clave: "saldo", dir: "asc" });
    expect(siguienteOrden({ clave: "saldo", dir: "desc" }, "fila")).toEqual({ clave: "fila", dir: "asc" });
    expect(siguienteOrden({ clave: "fila", dir: "asc" }, "imi")).toEqual({ clave: "imi", dir: "desc" });
    expect(siguienteOrden<string>(null, "grupo")).toEqual({ clave: "grupo", dir: "asc" });
  });

  const g = (nombre: string, x: Partial<GrupoTotales>): GrupoTotales => ({
    clave: nombre,
    nombre,
    filas: 1,
    stock: 0,
    stockCd: 0,
    imi: null,
    saldo: 0,
    enCamino: 0,
    posibles: 0,
    grupoLlegadas: null,
    enFalta: 0,
    enExceso: 0,
    sinCurva: 0,
    porConfirmar: 0,
    ...x,
  });
  const grupos = [g("B", { imi: 3, enFalta: 2, saldo: 10 }), g("A", { imi: null, enFalta: 5, saldo: 10 }), g("C", { imi: 9, enFalta: 0, saldo: 50 })];

  it("los totales se ordenan por cualquier columna; sin IMI siempre al final; empate por nombre", () => {
    expect(ordenarGrupos(grupos, ORDEN_GRUPOS_INICIAL).map((x) => x.nombre)).toEqual(["C", "A", "B"]);
    expect(ordenarGrupos(grupos, { clave: "falta", dir: "desc" }).map((x) => x.nombre)).toEqual(["A", "B", "C"]);
    expect(ordenarGrupos(grupos, { clave: "imi", dir: "asc" }).map((x) => x.nombre)).toEqual(["B", "C", "A"]);
    expect(ordenarGrupos(grupos, { clave: "imi", dir: "desc" }).map((x) => x.nombre)).toEqual(["C", "B", "A"]);
    expect(ordenarGrupos(grupos, { clave: "grupo", dir: "asc" }).map((x) => x.nombre)).toEqual(["A", "B", "C"]);
  });

  it("el orden inicial coincide con el de totalesPorGrupo (saldo de mayor a menor)", () => {
    const flujo = flujoEjemplo();
    const t = totalesPorGrupo(filasDeLista(flujo.filas, flujo.catalogo), "mundo");
    expect(ordenarGrupos(t, ORDEN_GRUPOS_INICIAL).map((x) => x.clave)).toEqual(t.map((x) => x.clave));
  });
});

describe("M5 · unidades en los encabezados de DataTable", () => {
  it("la unidad va en un segundo renglón, también en columnas ordenables", () => {
    const h = html(
      createElement(DataTable<{ id: string }>, {
        columnas: [
          { clave: "a", titulo: "Saldo por comprar", unidad: "u · próx. 6 meses", ordenable: true, render: () => "1" },
          { clave: "b", titulo: "IMI", unidad: "meses", render: () => "2" },
        ],
        filas: [{ id: "x" }],
        claveFila: (f) => f.id,
        ordenActual: { clave: "a", dir: "desc" },
        onOrdenar: () => {},
      })
    );
    expect(h).toContain('normal-case tracking-normal">u · próx. 6 meses</span>');
    expect(h).toContain('normal-case tracking-normal">meses</span>');
  });
});

describe("M8 · mensajes de red en español y «Reintentar»", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("los estados sin mensaje se traducen", () => {
    expect(mensajePorEstado(401)).toMatch(/sesión venció/);
    expect(mensajePorEstado(403)).toMatch(/rol/);
    expect(mensajePorEstado(413)).toMatch(/demasiado grandes/);
    expect(mensajePorEstado(504)).toMatch(/tardó demasiado/);
    expect(mensajePorEstado(502)).toMatch(/servidor tuvo un problema/);
    expect(mensajePorEstado(418)).toBe("La solicitud no se pudo completar (error 418).");
  });

  it("sin conexión: ErrorApi con status 0, código sin_conexion y el mensaje en español", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const e = await api.get("/api/x").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorApi);
    expect((e as ErrorApi).message).toBe(MENSAJE_SIN_CONEXION);
    expect((e as ErrorApi).status).toBe(0);
    expect((e as ErrorApi).codigo).toBe(CODIGO_SIN_CONEXION);
  });

  it("un aborto pedido por quien llama no se disfraza de fallo de red", async () => {
    const aborto = new DOMException("cancelada", "AbortError");
    vi.stubGlobal("fetch", () => Promise.reject(aborto));
    await expect(api.get("/api/x")).rejects.toBe(aborto);
  });

  it("un 504 sin cuerpo da el mensaje en español; un error de la API conserva su mensaje y su código", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("<html>Gateway Timeout</html>", { status: 504 })));
    await expect(api.get("/api/x")).rejects.toMatchObject({ status: 504, message: mensajePorEstado(504) });
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify({ error: "La compra cambió.", codigo: "compra_cambio" }), { status: 409 })));
    await expect(api.get("/api/x")).rejects.toMatchObject({ status: 409, message: "La compra cambió.", codigo: "compra_cambio" });
  });

  it("mensajeError traduce el error crudo de fetch de otros clientes", () => {
    expect(esFalloDeRed(new TypeError("Failed to fetch"))).toBe(true);
    expect(esFalloDeRed(new TypeError("NetworkError when attempting to fetch resource."))).toBe(true);
    expect(esFalloDeRed(new Error("Failed to fetch"))).toBe(false);
    expect(mensajeError(new TypeError("Load failed"))).toBe(MENSAJE_SIN_CONEXION);
    expect(mensajeError(new Error("Otro"))).toBe("Otro");
  });

  it("Alert ofrece «Reintentar» cuando se le pasa la acción", () => {
    const h = html(createElement(Alert, { onReintentar: () => {}, onCerrar: () => {} } as PropsAlert, "No se pudo conectar"));
    expect(h).toContain(">Reintentar</button>");
    expect(h).toContain('aria-label="Cerrar"');
    expect(html(createElement(Alert, {} as PropsAlert, "x"))).not.toContain("Reintentar");
  });
});

describe("M10 · búsqueda con espera", () => {
  it("lo escrito se conserva cuando vuelve por la URL el valor que confirmó el propio campo", () => {
    let e = estadoTextoInicial("");
    e = { ...e, texto: "deni" };
    e = { ...e, propio: "den" }; // se confirmó «den» y se siguió escribiendo
    const s = sincronizarTextoDiferido(e, "den");
    expect(s.texto).toBe("deni");
    expect(s.visto).toBe("den");
    expect(s.propio).toBeNull();
  });

  it("un cambio que viene de fuera (atrás, «Quitar filtros») reemplaza lo escrito", () => {
    const e = { texto: "denim", visto: "denim", propio: null };
    expect(sincronizarTextoDiferido(e, "").texto).toBe("");
  });

  it("sin cambio externo devuelve el mismo estado (no provoca otro render)", () => {
    const e = { texto: "de", visto: "", propio: null };
    expect(sincronizarTextoDiferido(e, "")).toBe(e);
  });

  it("un valor propio de solo espacios no vacía el campo cuando la URL vuelve sin `q`", () => {
    expect(esValorPropio("  ", "")).toBe(true);
    expect(esValorPropio("ab", "")).toBe(false);
    expect(esValorPropio(null, "")).toBe(false);
    const e = { texto: "  ", visto: "denim", propio: "  " };
    expect(sincronizarTextoDiferido(e, "").texto).toBe("  ");
  });
});

describe("M10 · confirmación con espera (relojes falsos)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("confirma solo lo último escrito, tras la espera", () => {
    vi.useFakeTimers();
    const confirmados: string[] = [];
    const d = crearConfirmacionDiferida("", 250);
    d.programar("d", (v) => confirmados.push(v));
    vi.advanceTimersByTime(100);
    d.programar("de", (v) => confirmados.push(v));
    vi.advanceTimersByTime(249);
    expect(confirmados).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(confirmados).toEqual(["de"]);
  });

  it("un cambio externo ajeno (Quitar filtros, Atrás) descarta lo pendiente: no reescribe el texto viejo", () => {
    vi.useFakeTimers();
    const confirmados: string[] = [];
    const d = crearConfirmacionDiferida("denim", 250);
    d.programar("denimx", (v) => confirmados.push(v));
    d.externoCambio("");
    vi.advanceTimersByTime(1000);
    expect(confirmados).toEqual([]);
  });

  it("su propio valor de vuelta por la URL no cancela lo que se sigue escribiendo", () => {
    vi.useFakeTimers();
    const confirmados: string[] = [];
    const d = crearConfirmacionDiferida("", 250);
    d.programar("de", (v) => confirmados.push(v));
    vi.advanceTimersByTime(250);
    d.programar("den", (v) => confirmados.push(v));
    d.externoCambio("de"); // llega la confirmación anterior
    vi.advanceTimersByTime(250);
    expect(confirmados).toEqual(["de", "den"]);
  });

  it("descartar cancela lo pendiente (al desmontar)", () => {
    vi.useFakeTimers();
    const confirmados: string[] = [];
    const d = crearConfirmacionDiferida("", 250);
    d.programar("x", (v) => confirmados.push(v));
    d.descartar();
    vi.advanceTimersByTime(1000);
    expect(confirmados).toEqual([]);
  });
});

describe("QA de la tanda 1", () => {
  const fuente = (f: string) => readFileSync(f, "utf8");

  it("«Reintentar» de Registro de compras vuelve a pedir también los catálogos de la captura (si no, «Nueva compra» se queda en «Cargando…»)", () => {
    const captura = fuente("src/components/compras/use-catalogo-captura.ts");
    expect(captura).toMatch(/const recargar = \(\) => Promise\.all\(\[arbol\.recargar\(\), marcas\.recargar\(\), agrupaciones\.recargar\(\), tiendas\.recargar\(\), proveedores\.recargar\(\), repartos\.recargar\(\)\]\)/);
    expect(captura).toMatch(/return \{[^}]*\brecargar,/);
    expect(fuente("src/app/(app)/compras/registro/registro-panel.tsx")).toMatch(/const reintentar = \(\) => \{[^]*?captura\.recargar\(\)[^]*?\};/);
  });

  it("el inicio nombra el módulo M2 como el menú", () => {
    // M16 (ficha 16 §4.2): el estado de los módulos pasó de Inicio a «Acerca de Vector2».
    expect(fuente("src/app/(app)/acerca/page.tsx")).toContain('nombre: "Marcas y agrupaciones"');
  });
});
