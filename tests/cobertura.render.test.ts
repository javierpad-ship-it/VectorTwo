import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { apiPantalla, linea, sinCifrasPlan } from "./cobertura.pantalla.fixture";

/**
 * M16 · T2 (ficha 16 §4): render de Inicio sin red ni efectos. `useLectura` se sustituye por lecturas falsas por ruta y la URL por una de prueba.
 * Un render de servidor no mide el ancho: sale como en un teléfono de 390 px (las clases `md:` no aplican), así que lo que se comprueba es que
 * la grilla desplaza dentro de su propio contenedor y que el indicador trae su versión de tarjetas.
 */
type Lectura = { datos: unknown; cargando: boolean; error: string | null; codigo: string | null };
const estado = vi.hoisted(() => ({ porRuta: new Map<string, unknown>(), pedidas: [] as string[], query: "" }));

vi.mock("@/app/(app)/planificacion/proyeccion/use-proyeccion", async (original) => {
  const real = await original<typeof import("@/app/(app)/planificacion/proyeccion/use-proyeccion")>();
  return {
    ...real,
    useLectura: (ruta: string | null) => {
      if (ruta !== null) estado.pedidas.push(ruta);
      const l = (ruta === null ? undefined : estado.porRuta.get(ruta)) as Lectura | undefined;
      return { ...(l ?? { datos: null, cargando: ruta !== null, error: null, codigo: null }), setError: () => {}, recargar: () => Promise.resolve() };
    },
  };
});
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(estado.query),
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  redirect: () => {},
}));

const { Cobertura, CoberturaCargando } = await import("@/components/inicio/cobertura");
const { FranjaPendientes, ENLACE_NUEVA_COMPRA } = await import("@/components/inicio/franja-pendientes");
const { CLASE_BANDA, FONDO_BANDA, URL_COBERTURA } = await import("@/components/inicio/vista-cobertura");
const { IndicadorCobertura } = await import("@/components/inicio/indicador-cobertura");
const { BANDAS_IMI, indicador, indicadorPorComprador } = await import("@/lib/cobertura/calculo");
const { URL_RESUMEN_APROBACIONES } = await import("@/lib/compras/use-compras");
const { URL_RESUMEN_LLEGADAS } = await import("@/lib/compras/agrupadores/use-llegadas");
const { URL_RESUMEN_SEGUIMIENTO } = await import("@/components/seguimiento/vista-aviso");
const { urlPendientesMesa } = await import("@/components/mesa/vista-pendientes");
const { menuDe, puedeVerRuta } = await import("@/lib/nav");

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const listo = (datos: unknown): Lectura => ({ datos, cargando: false, error: null, codigo: null });
const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];

function pinta(rol: Rol, api: CoberturaApi | null, query = "", lectura?: Lectura): string {
  estado.query = query;
  if (lectura) estado.porRuta.set(URL_COBERTURA, lectura);
  else if (api) estado.porRuta.set(URL_COBERTURA, listo(api));
  return renderToStaticMarkup(createElement(Cobertura, { rol }));
}

beforeEach(() => {
  estado.porRuta.clear();
  estado.pedidas.length = 0;
  estado.query = "";
});

describe("estados de la lectura (§4.2 punto 4)", () => {
  it("cargando: el título y un esqueleto con un solo estado anunciado", () => {
    const h = pinta("admin", null);
    expect(estado.pedidas).toContain(URL_COBERTURA);
    expect(h).toContain("Cobertura de líneas · IMI a 3 meses");
    expect(h).toContain("Cargando la cobertura de líneas…");
    expect(h.match(/role="status"/g)).toHaveLength(1);
    expect(renderToStaticMarkup(createElement(CoberturaCargando))).toContain('aria-busy="true"');
  });

  it("503 stock_no_disponible: el texto de la API y «Reintentar», nunca un tablero con todo en «quiebre»", () => {
    const h = pinta("admin", null, "", { datos: null, cargando: false, error: "No se pudo leer el stock y las llegadas. Vuelve a intentarlo.", codigo: "stock_no_disponible" });
    expect(h).toContain("No se pudo calcular la cobertura de líneas: No se pudo leer el stock y las llegadas. Vuelve a intentarlo.");
    expect(h).toContain("Reintentar");
    expect(h).toContain('role="alert"');
    expect(h).not.toContain("Cobertura de líneas por mes");
  });

  it("sin láminas: sin tablero; el aviso y, para quien abre la Mesa, el enlace", () => {
    const vacia = apiPantalla({ extra: { estado: "sin_laminas", lineas: [], avisos: [] } });
    for (const rol of ROLES) {
      const h = pinta(rol, vacia);
      expect(h, rol).toContain("La mesa de decisión aún no tiene láminas: la cobertura de líneas aparece cuando existan.");
      expect(h, rol).not.toContain("Cobertura de líneas por mes");
      expect(h.includes('href="/planificacion/mesa"'), rol).toBe(rol !== "comprador");
    }
  });

  it("sin corrida: el aviso de la Mesa sin corrida de Claudio y la grilla sigue", () => {
    const h = pinta("planner", apiPantalla({ extra: { estado: "sin_corrida" } }));
    expect(h).toContain("La mesa de 2026 no tiene corrida de Claudio: las láminas sin decisión no tienen venta.");
    expect(h).toContain("Cobertura de líneas por mes");
  });

  it("sin meses por cubrir: solo el aviso, sin controles ni tablas", () => {
    const h = pinta("planner", apiPantalla({ extra: { estado: "sin_corrida", meses: [], lineas: [] } }));
    expect(h).toContain("No quedan meses por cubrir");
    expect(h).not.toContain("Descargar Excel");
  });
});

describe("el tablero con datos (§4.3 y §4.4)", () => {
  it("título, explicación plegable, datos del cálculo con la proyección del Flujo, controles y las dos vistas", () => {
    const api = apiPantalla();
    const h = pinta("admin", api);
    expect(h).toContain("Cuántos meses de venta cubre el stock proyectado de cada línea al cierre de cada mes.");
    expect(h).toContain("¿Cómo se lee esta pantalla?");
    expect(h).toContain(`Proyección del Flujo: ${api.proyeccion!.nombre}`);
    expect(h).toContain("Corte: nov-26");
    expect(h).toContain("Indicador de IMI al cierre de");
    expect(h).toMatch(/role="switch" aria-checked="true"/);
    expect(h).toContain("Incluir compras sin OC");
    expect(h).toContain("Descargar Excel");
    expect(h).toContain("Indicador de cobertura por grupo");
    expect(h).toContain("Cobertura de líneas por mes");
  });

  it("IMI de las celdas: «99+» de E, «sin venta» de B, «—» de C, el quiebre con su color y el tooltip", () => {
    const h = pinta("admin", apiPantalla());
    expect(h).toContain(">99+<");
    expect(h).toContain(">sin venta<");
    expect(h).toContain("bg-quiebre-suave text-quiebre");
    expect(h).toContain('title="dic-26: stock fin de mes 9,900 u · venta prom. 3 meses siguientes 100 u"');
  });

  it("definiciones con `Ayuda`: IMI, quiebre, bajo, sano y exceso", () => {
    const h = pinta("admin", apiPantalla());
    expect(h).toContain("Meses de venta que cubre el stock proyectado al cierre de cada mes");
    expect(h).toContain("IMI menor que 2 meses: el stock no alcanza");
    expect(h).toContain("Cuenta el valor real: 8,01 se ve «8,0» pero ya es exceso.");
    expect(h).toContain("IMI desde 2 hasta menos de 4 meses");
    expect(h).toContain("IMI entre 4 y 8 meses, ambos incluidos");
    expect(h).toContain("IMI mayor que 8 meses, o stock sin venta");
    expect(h).toContain("Sano: 4 a 8 meses");
    expect(h).not.toMatch(/[Cc]orto|[Ss]obrestock|IMI menor que 1 mes/);
    expect(h).toMatch(/popover="auto"/);
  });

  it("leyenda de la grilla: las cuatro bandas con nombre y rango siempre visibles, con los colores de la celda", () => {
    const h = pinta("admin", apiPantalla());
    const leyenda = h.slice(h.indexOf('aria-label="Colores del IMI"'));
    const rotulos = ["Quiebre (&lt; 2)", "Bajo (2 a &lt; 4)", "Sano (4 a 8)", "Exceso (&gt; 8 o sin venta)"];
    const pos = rotulos.map((r) => leyenda.indexOf(r));
    expect(pos.every((x) => x >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    for (const b of BANDAS_IMI) expect(leyenda).toContain(`inline-block h-3 w-5 rounded-sm ${CLASE_BANDA[b]}`);
    expect(leyenda).not.toMatch(/Corto|Sobrestock|bg-marca-suave/);
  });

  it("celdas de la grilla con la escala nueva: A (1,8 en dic-26) en quiebre, D (5,5) sano, E (99+) y B («sin venta») en exceso rayado", () => {
    const h = pinta("admin", apiPantalla());
    expect(h).toMatch(new RegExp(`class="num block rounded px-1.5 py-0.5 text-center bg-quiebre-suave text-quiebre"[^>]*>1.8<`));
    expect(h).toMatch(new RegExp(`class="num block rounded px-1.5 py-0.5 text-center bg-exito-suave text-exito"[^>]*>5.5<`));
    const exceso = CLASE_BANDA.exceso.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
    expect(h).toMatch(new RegExp(`class="num block rounded px-1.5 py-0.5 text-center ${exceso}"[^>]*>99\\+<`));
    expect(h).toMatch(new RegExp(`class="num block rounded px-1.5 py-0.5 text-center ${exceso}"[^>]*>sin venta<`));
    expect(h).not.toContain("bg-marca-suave text-marca-oscura");
  });

  it("390 px: la grilla desplaza en su propio contenedor con la columna Línea fija; el indicador trae tarjetas para el celular", () => {
    const h = pinta("comprador", apiPantalla());
    expect(h).toMatch(/<div class="[^"]*overflow-auto[^"]*" role="region" aria-label="Cobertura de líneas por mes \(desplazable\)" tabindex="0">/);
    expect(h).toMatch(/<td class="[^"]*sticky left-0/);
    expect(h).toMatch(/<div class="hidden md:block">/);
    expect(h).toMatch(/<ul class="space-y-2 md:hidden" aria-label="Indicador de cobertura por grupo">/);
  });

  it("objetivos táctiles: el punto de aviso mide al menos 24 × 24 px y va separado del título; «Llegadas» llega a 44 px en táctil", () => {
    const h = pinta("admin", apiPantalla());
    // B (Casacas) tiene avisos: su punto va en el disparador de la Ayuda con el objetivo mínimo, y el título queda a 8 px (`gap-2`).
    expect(h).toMatch(/<div class="flex items-start gap-2"><button type="button"[^>]*class="[^"]*\bmin-h-6 min-w-6\b[^"]*"[^>]*><span aria-hidden="true" class="inline-block h-2 w-2/);
    expect(h).toMatch(/<button type="button"[^>]*class="[^"]*tactil:min-h-11[^"]*min-h-6 min-w-6[^"]*"[^>]*><span aria-hidden="true" class="inline-block h-2 w-2/);
    expect(h).toMatch(/<a class="inline-flex items-center text-xs tactil:min-h-11 [^"]*" href="\/compras\/flujo\?[^"]*">Llegadas</);
  });

  it("Infantil: el filtro de mundo va por ids; un enlace viejo con el nombre del subgénero no falla y cae en «Todos»", () => {
    const api = apiPantalla();
    const f = linea(api, "f");
    const nueva = pinta("admin", api, `genero=infantil&mundo=${f.gml[0].genero_id}~${f.mundo_id}`);
    expect(nueva).toContain(`<option value="${f.gml[0].genero_id}~${f.mundo_id}" selected="">NIÑAS · URBANO</option>`);
    expect(nueva).toContain(">Niñas urbano<");
    const vieja = pinta("admin", api, `genero=infantil&mundo=${encodeURIComponent(`NIÑAS~${f.mundo_id}`)}`);
    expect(vieja).toContain('<option value="" selected="">Todos</option>');
    expect(vieja).toContain(">Niñas urbano<");
    expect(vieja).not.toContain("Ninguna línea con este filtro.");
  });

  it("filtros de la URL: género, búsqueda sin resultados y mes del indicador", () => {
    const api = apiPantalla();
    const mujer = pinta("admin", api, "genero=mujer");
    expect(mujer).toContain("Total Mujer");
    expect(mujer).not.toContain(">Polos<");
    expect(mujer).toContain("Quitar filtros");
    expect(pinta("admin", api, "q=zzz")).toContain("Ninguna línea con este filtro.");
    expect(pinta("admin", api, "mes=2027-02")).toMatch(/al cierre de feb-27/);
    expect(pinta("admin", api)).not.toContain("Quitar filtros");
  });

  it("avisos generales plegados: «Por cerrar» solo para quien puede cerrar llegadas; el texto, para todos", () => {
    const api = apiPantalla();
    const aviso = api.avisos.find((a) => a.codigo === "vencidas_firmes_al_primer_mes")!;
    expect(aviso).toBeDefined();
    for (const rol of ROLES) {
      const h = pinta(rol, api);
      expect(h, rol).toContain("<details");
      expect(h, rol).toContain(aviso.texto);
      expect(h.includes("Revisar en «Por cerrar»"), rol).toBe(rol !== "comprador");
    }
  });

  it("sin las cifras del plan (pregunta 3 = «no»): ni «Venta Mesa» ni «Aprobada», y el IMI sigue", () => {
    const api = apiPantalla();
    expect(pinta("comprador", api)).toContain("Venta Mesa");
    expect(pinta("comprador", api)).toContain(">Aprobada<");
    const h = pinta("comprador", sinCifrasPlan(api));
    expect(h).not.toContain("Venta Mesa");
    expect(h).not.toContain(">Aprobada<");
    expect(h).toContain(">99+<");
  });
});

describe("qué ve cada rol (§4.1)", () => {
  const ida = (h: string, href: string) => h.includes(`href="${href.replace(/&/g, "&amp;")}"`);

  it("admin y planner: todo en «Todas», sin chips de alcance; el título abre la lámina en la Mesa y «Llegadas» el Flujo", () => {
    const api = apiPantalla();
    for (const rol of ["admin", "planner"] as const) {
      const h = pinta(rol, api);
      expect(h, rol).not.toContain("Mis GM");
      expect(ida(h, "/planificacion/mesa?grupo=hombre&lamina=a"), rol).toBe(true);
      expect(h, rol).toMatch(/>Llegadas<span class="sr-only">: Ver llegadas en el Flujo<\/span>/);
      expect(h, rol).toContain(">Polos<");
      expect(h, rol).toContain(">Faldas<");
    }
  });

  it("comprador con GM: abre en «Mis GM» (solo sus líneas) y el título va al Flujo", () => {
    const api = apiPantalla({ mias: ["a"] });
    const h = pinta("comprador", api);
    expect(h).toMatch(/aria-pressed="true"[^>]*>Mis GM/);
    expect(h).toContain(">Polos");
    expect(h).not.toContain(">Faldas");
    expect(h).not.toContain("/planificacion/mesa?");
    expect(h).toContain("/compras/flujo?");
    expect(h).toContain("al cierre de dic-26 · mis GM");
  });

  it("comprador en «Todas»: una línea de GM ajeno va al Flujo sin llegadas y lo dice (decisión 297)", () => {
    const api = apiPantalla({ mias: ["a"] });
    const h = pinta("comprador", api, "mio=0");
    expect(h).toMatch(/aria-pressed="true"[^>]*>Todas/);
    expect(h).toContain(">Faldas");
    expect(h).toContain("Las llegadas las ve su responsable.");
    expect(h).toContain(", Ver en el Flujo (las llegadas las ve su responsable)");
    const e = linea(api, "e");
    expect(h).not.toContain(`llegadas=linea%3A${e.gml[0].id}`);
  });

  it("gerente con GM: abre en «Mis GM», el título abre la Mesa y una línea ajena abre el Flujo en «Todas» con sus llegadas", () => {
    const api = apiPantalla({ mias: ["a"] });
    const h = pinta("gerente_compras", api);
    expect(h).toMatch(/aria-pressed="true"[^>]*>Mis GM/);
    expect(ida(h, "/planificacion/mesa?grupo=hombre&lamina=a")).toBe(true);
    const todas = pinta("gerente_compras", api, "mio=0");
    const d = linea(api, "d");
    expect(todas).toContain(`llegadas=linea%3A${d.gml[0].id}`);
    expect(todas).not.toContain("Las llegadas las ve su responsable.");
  });
});

describe("franja «Pendientes» (§4.2 punto 3)", () => {
  const franja = (rol: Rol) => renderToStaticMarkup(createElement(FranjaPendientes, { rol }));

  it("los cuatro roles: título y «Nueva compra»; cada aviso pide lo suyo solo para quien puede verlo (mismas condiciones de antes)", () => {
    const pide: Record<Rol, string[]> = {
      admin: [URL_RESUMEN_APROBACIONES, URL_RESUMEN_SEGUIMIENTO, urlPendientesMesa(), URL_RESUMEN_LLEGADAS],
      planner: [URL_RESUMEN_APROBACIONES, URL_RESUMEN_SEGUIMIENTO, urlPendientesMesa(), URL_RESUMEN_LLEGADAS],
      gerente_compras: [URL_RESUMEN_APROBACIONES, URL_RESUMEN_SEGUIMIENTO, urlPendientesMesa(), URL_RESUMEN_LLEGADAS],
      comprador: [URL_RESUMEN_APROBACIONES],
    };
    for (const rol of ROLES) {
      estado.pedidas.length = 0;
      const h = franja(rol);
      expect(h, rol).toContain(">Pendientes<");
      expect(h, rol).toContain(`href="${ENLACE_NUEVA_COMPRA}"`);
      expect(h, rol).toContain(">Nueva compra<");
      expect([...estado.pedidas].sort(), rol).toEqual([...pide[rol]].sort());
    }
  });

  it("con pendientes de la Mesa, el acceso sale en la franja", () => {
    estado.porRuta.set(urlPendientesMesa(), listo({ pendientes: 3, laminas: [], proyeccion: { id: "p", nombre: "Proyección 2026–2027", anio: 2026 }, aviso: null }));
    const h = franja("planner");
    expect(h).toContain("Abrir la mesa");
  });

  it("Inicio: cabecera sin la frase de construcción, salud de la viva, franja y cobertura en ese orden; sin las tarjetas de módulos", () => {
    const p = fuente("src/app/(app)/page.tsx");
    expect(p).not.toContain("módulo por módulo");
    expect(p).not.toContain("MODULOS");
    const orden = ["<SaludVivaInicio", "<FranjaPendientes", "<Cobertura rol"].map((x) => p.indexOf(x));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(p).toMatch(/<Suspense fallback=\{<CoberturaCargando \/>\}>/);
    // `puedeCerrarLlegadas` sigue importándose de donde estaba (ficha 16 §10.4), ahora desde la franja.
    expect(fuente("src/components/inicio/franja-pendientes.tsx")).toContain('import { puedeCerrarLlegadas } from "@/components/compras/agrupadores/vista-agrupadores";');
  });
});

describe("«Acerca de Vector2» y el menú (§4.2 punto 5)", () => {
  it("/acerca no se pinta en el menú de ningún rol, pero `puedeVerRuta` la admite para los cuatro", () => {
    for (const rol of ROLES) {
      const hrefs = menuDe(rol).flatMap((b) => b.grupos.flatMap((g) => g.links.map((l) => l.href)));
      expect(hrefs, rol).not.toContain("/acerca");
      expect(puedeVerRuta(rol, "/acerca"), rol).toBe(true);
    }
  });

  it("la página lleva las tarjetas de módulos tal cual y la versión del pie del menú la enlaza", () => {
    const acerca = fuente("src/app/(app)/acerca/page.tsx");
    expect(acerca).toContain("const MODULOS: Modulo[]");
    expect(acerca).toContain("const MODULOS_FASE_2: Modulo[]");
    expect(acerca).toContain('puedeVerRuta(r.rol, "/planificacion/venta-stock")');
    expect(acerca).toContain("Acerca de Vector2");
    expect(fuente("src/components/layout/sidebar.tsx")).toMatch(/<EnlaceMenu\s+href="\/acerca"[^]*?<span className="sr-only">Acerca de Vector2, <\/span>v\{APP_VERSION\}/);
  });
});

describe("indicador de cuatro bandas (ajuste de Javier, 2026-12-11)", () => {
  const P = { banda_quiebre: 2, banda_min: 4, banda_max: 8, meses_promedio: 3 };
  type Calc = Parameters<typeof indicador>[0][number];
  const l = (id: string, imi: number | "inf", venta: number): Calc => ({ lamina_id: id, grupo: "hombre", end: [1], avg: [1], imi: [imi], venta_siguiente: venta, completa: true, llega: [0] });
  // Hombre: una línea por banda (1,0 · 3,0 · 6,0 · 12,0) con venta 100 · 200 · 300 · 400.
  const ind = indicador([l("q", 1, 100), l("b", 3, 200), l("s", 6, 300), l("e", 12, 400)], 0, P);
  const h = renderToStaticMarkup(createElement(IndicadorCobertura, { ind, p: P, hasta: "dic-27" }));
  const escritorio = h.slice(0, h.indexOf("md:hidden"));
  const celular = h.slice(h.indexOf("md:hidden"));

  it("escritorio: 4 columnas de % líneas y 4 de % venta, con nombre y rango de cada banda, y las cifras de cada una", () => {
    for (const t of ["Quiebre (&lt; 2), % de líneas", "Bajo (2–4), % de líneas", "Sano (4–8), % de líneas", "Exceso (&gt; 8), % de líneas"]) expect(escritorio).toContain(t);
    for (const r of ["Quiebre &lt; 2", "Bajo 2–4", "Sano 4–8", "Exceso &gt; 8"]) expect(escritorio.split(r).length - 1).toBe(2);
    expect(escritorio.match(/% líneas/g)?.length).toBe(5);
    expect(escritorio.match(/% venta/g)?.length).toBe(5);
    expect(escritorio).not.toMatch(/Corto|Sobrestock/);
    // Hombre: 25 % de líneas en cada banda; venta 10 · 20 · 30 · 40.
    for (const [clase, x] of [
      ["text-quiebre", "10.0"],
      ["text-alerta", "20.0"],
      ["text-exito", "30.0"],
      ["text-quiebre", "40.0"],
    ])
      expect(escritorio).toContain(`<span class="num ${clase}">${x}</span>`);
    expect(escritorio.match(/<span class="num text-quiebre">25.0<\/span>/g)?.length).toBe(4); // Total y Hombre, quiebre y exceso
  });

  it("celular: barra de 4 tramos (el exceso rayado) y una tabla corta bandas × (% líneas, % venta) con los rótulos siempre visibles", () => {
    const tarjeta = celular.slice(0, celular.indexOf("</li>"));
    for (const b of BANDAS_IMI) expect(tarjeta).toContain(`data-banda="${b}" class="${FONDO_BANDA[b]}" style="width:25%"`);
    expect(tarjeta).toContain('aria-label="Indicador de Total por banda"');
    expect(tarjeta).toMatch(/<th scope="col"[^>]*>% líneas<\/th><th scope="col"[^>]*>% venta<\/th>/);
    for (const [nombre, rango] of [
      ["Quiebre", "&lt; 2"],
      ["Bajo", "2–4"],
      ["Sano", "4–8"],
      ["Exceso", "&gt; 8"],
    ])
      expect(tarjeta).toContain(`${nombre} <span class="num text-tinta-suave">${rango}</span>`);
    expect(tarjeta).toContain(">25.0 %<");
    expect(tarjeta).toContain(">40.0 %<");
    expect(tarjeta).toContain("Completa hasta dic-27");
    // 375 px: tres columnas de texto corto en una tabla de ancho completo, sin anchos fijos que desborden.
    expect(tarjeta).toContain('<table class="mt-2 w-full text-xs"');
    expect(tarjeta).not.toMatch(/grid-cols-[4-9]|min-w-\[|w-\[\d{3}/);
  });

  it("un grupo sin líneas: barra vacía y «—» en las cuatro bandas", () => {
    const infantil = celular.slice(celular.lastIndexOf("<li"));
    expect(infantil).toContain('<div aria-hidden="true" class="mt-2 h-3 rounded-full bg-neutro-suave"></div>');
    expect(infantil.match(/>—</g)?.length).toBe(10);
  });
});

describe("bloque «Por comprador» (pedido de Javier, 2026-12-11)", () => {
  const P = { banda_quiebre: 2, banda_min: 4, banda_max: 8, meses_promedio: 3 };
  type Calc = Parameters<typeof indicador>[0][number];
  const l = (id: string, grupo: Calc["grupo"], imi: number): Calc => ({ lamina_id: id, grupo, end: [1], avg: [1], imi: [imi], venta_siguiente: 100, completa: true, llega: [0] });
  const lineas = [l("h1", "hombre", 1), l("h2", "hombre", 6), l("m1", "mujer", 12)];
  const ind = indicador(lineas, 0, P);
  const compradores = indicadorPorComprador(lineas, (id) => (id === "m1" ? ["ana"] : id === "h1" ? ["beto"] : []), [{ id: "ana", nombre: "Ana" }, { id: "beto", nombre: "Beto" }], 0, P);
  const h = renderToStaticMarkup(createElement(IndicadorCobertura, { ind, p: P, hasta: "dic-27", compradores }));
  const escritorio = h.slice(0, h.indexOf("md:hidden"));
  const celular = h.slice(h.indexOf("md:hidden"));

  it("escritorio: Total, «Por comprador» (Ana, Beto, Sin responsable), «Por género» y Hombre, Mujer, Infantil, en ese orden", () => {
    const orden = ["Total", "Por comprador", ">Ana<", ">Beto<", ">Sin responsable<", "Por género", ">Hombre<", ">Mujer<", ">Infantil<"].map((t) => escritorio.indexOf(t));
    expect(orden.every((x) => x >= 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(escritorio).toContain('class="bg-fondo text-xs font-semibold text-tinta-suave"');
    expect(escritorio).toContain("Una línea con dos compradores cuenta en los dos");
  });

  it("celular: tarjetas con los mismos títulos de sección y una tarjeta (con su barra y su tabla) por comprador", () => {
    expect(celular).toContain('<h4 class="text-xs font-semibold text-tinta-suave">Por comprador</h4>');
    expect(celular).toContain('<h4 class="text-xs font-semibold text-tinta-suave">Por género</h4>');
    for (const n of ["Ana", "Beto", "Sin responsable"]) expect(celular).toContain(`aria-label="Indicador de ${n} por banda"`);
    expect(celular.indexOf("Indicador de Total por banda")).toBeLessThan(celular.indexOf("Indicador de Ana por banda"));
    expect(celular.indexOf("Indicador de Sin responsable por banda")).toBeLessThan(celular.indexOf("Indicador de Hombre por banda"));
  });

  it("sin compradores (nadie tiene combinaciones), ni secciones ni filas por comprador", () => {
    const sin = renderToStaticMarkup(createElement(IndicadorCobertura, { ind, p: P, hasta: "dic-27" }));
    expect(sin).not.toMatch(/Por comprador|Por género/);
  });

  it("Inicio con responsables: el bloque sale para los cuatro roles y respeta «Mis GM»", () => {
    const api = apiPantalla({ mias: ["a", "d", "b"] });
    const conR: CoberturaApi = {
      ...api,
      responsables: [{ id: "beto", nombre: "Beto" }, { id: "ana", nombre: "Ana" }].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      lineas: api.lineas.map((x) => ({ ...x, responsables: x.grupo === "hombre" ? ["beto"] : x.grupo === "mujer" ? ["ana"] : [] })),
    };
    for (const rol of ROLES) {
      const todas = pinta(rol, conR, "mio=0");
      expect(todas, rol).toContain("Por comprador");
      expect(todas, rol).toContain("Indicador de Ana por banda");
      expect(todas, rol).toContain("Indicador de Sin responsable por banda");
    }
    const mias = pinta("comprador", conR, "mio=1");
    expect(mias).toContain("Indicador de Beto por banda");
    expect(mias).not.toContain("Indicador de Ana por banda");
  });
});

describe("estático", () => {
  const DIR = "src/components/inicio";
  const archivos = readdirSync(path.join(RAIZ, DIR)).map((f) => `${DIR}/${f}`);

  it("sin Supabase en el cliente: los datos vienen de /api", () => {
    for (const f of archivos) expect(fuente(f), f).not.toMatch(/@supabase|supabaseAdmin/);
  });

  it("movimiento reducido: ninguna animación ni transición propia (el esqueleto del kit ya se apaga con `motion-reduce`)", () => {
    for (const f of archivos) expect(fuente(f), f).not.toMatch(/\banimate-|\btransition\b|transition-/);
  });

  it("los números van con `num` y los colores del quiebre son tokens del tema (sin colores sueltos)", () => {
    const css = fuente("src/app/globals.css");
    expect(css).toMatch(/--quiebre: #9b1c12;/);
    expect(css).toMatch(/--quiebre-suave: #fbe3e1;/);
    expect(css).toContain("--color-quiebre: var(--quiebre);");
    expect(css).toContain("--color-quiebre-suave: var(--quiebre-suave);");
    for (const f of archivos) expect(fuente(f), f).not.toMatch(/#[0-9a-fA-F]{6}\b|\b(red|green|blue|orange)-\d{2,3}\b/);
    expect(fuente(`${DIR}/grilla-cobertura.tsx`)).toMatch(/className=\{`num /);
  });
});
