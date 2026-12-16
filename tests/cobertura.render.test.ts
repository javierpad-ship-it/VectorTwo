import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { apiPantalla, linea, sinCifrasPlan } from "./cobertura.pantalla.fixture";
import { conCompradores, entradaAg, OPCIONES_GHJ } from "./cobertura.agrupacion.fixture";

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
const { CoberturaInicioProvider } = await import("@/components/inicio/cobertura-inicio");
const { LineaDescuadre } = await import("@/components/inicio/linea-descuadre");
const { FranjaPendientes, ENLACE_NUEVA_COMPRA } = await import("@/components/inicio/franja-pendientes");
const { CLASE_BANDA, FONDO_BANDA, PASTILLA_BANDA, PASTILLA_CERO, TEXTO_BANDA, URL_COBERTURA } = await import("@/components/inicio/vista-cobertura");
const { IndicadorCobertura, TablaCobertura } = await import("@/components/inicio/indicador-cobertura");
const { BANDAS_IMI, indicador, indicadorPorComprador } = await import("@/lib/cobertura/calculo");
const { URL_RESUMEN_APROBACIONES } = await import("@/lib/compras/use-compras");
const { URL_RESUMEN_LLEGADAS } = await import("@/lib/compras/agrupadores/use-llegadas");
const { URL_RESUMEN_SEGUIMIENTO } = await import("@/components/seguimiento/vista-aviso");
const { urlPendientesMesa } = await import("@/components/mesa/vista-pendientes");
const { menuDe, puedeVerRuta } = await import("@/lib/nav");
const { armarCobertura } = await import("@/lib/cobertura/insumos");
const { hojasCobertura } = await import("@/lib/cobertura/excel");

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const listo = (datos: unknown): Lectura => ({ datos, cargando: false, error: null, codigo: null });
const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];

function pinta(rol: Rol, api: CoberturaApi | null, query = "", lectura?: Lectura): string {
  estado.query = query;
  if (lectura) estado.porRuta.set(URL_COBERTURA, lectura);
  else if (api) estado.porRuta.set(URL_COBERTURA, listo(api));
  // UX 8 (§3.1): la sección toma la lectura compartida de Inicio, así que va dentro de su proveedor.
  return renderToStaticMarkup(createElement(CoberturaInicioProvider, null, createElement(Cobertura, { rol })));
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
    expect(h).toContain("La mesa de 2026 no tiene corrida del motor por tienda: las láminas sin decisión no tienen venta.");
    expect(h).toContain("Cobertura de líneas por mes");
  });

  it("sin meses por cubrir: solo el aviso, sin controles ni tablas", () => {
    const h = pinta("planner", apiPantalla({ extra: { estado: "sin_corrida", meses: [], lineas: [] } }));
    expect(h).toContain("No quedan meses por cubrir");
    expect(h).not.toContain("Descargar Excel");
  });
});

describe("UX 8 · una sola lectura de la cobertura en Inicio (§3.1, regla 6)", () => {
  /** Inicio como lo arma `page.tsx`: el proveedor alrededor de la línea de la cabecera y de la sección. */
  const inicio = (rol: Rol, query = "") => {
    estado.query = query;
    return renderToStaticMarkup(
      createElement(CoberturaInicioProvider, null, createElement(LineaDescuadre, { rol }), createElement(Cobertura, { rol }))
    );
  };

  it("con la línea y la tarjeta montadas, una sola lectura de `/api/cobertura`", () => {
    estado.porRuta.set(URL_COBERTURA, listo(apiPantalla()));
    const h = inicio("admin");
    expect(estado.pedidas.filter((r) => r === URL_COBERTURA)).toHaveLength(1);
    expect(h).toContain('Tienes el <strong class="num">80%</strong> de tus líneas');
    expect(h).toContain('id="titulo-cobertura"');
    expect(h).toContain('id="cobertura-por-linea"');
    expect(h).toContain('href="/?banda=quiebre%2Cexceso#cobertura-por-linea"');
  });

  it("la línea no sigue `?mes=` de la sección (feb-27 tiene todas fuera de rango): sigue en dic-26", () => {
    estado.porRuta.set(URL_COBERTURA, listo(apiPantalla()));
    const h = inicio("admin", "mes=2027-02");
    expect(h).toContain("de 5 con IMI al cierre de dic-26");
    expect(h).toContain('<option value="2027-02" selected="">');
  });

  it("cargando: el renglón gris y el esqueleto de la sección; con error, sin línea y con «Reintentar»", () => {
    const cargando = inicio("admin");
    expect(cargando).not.toContain("%");
    expect(cargando).toContain("Cargando la cobertura de líneas…");
    estado.porRuta.set(URL_COBERTURA, { datos: null, cargando: false, error: "Sin red.", codigo: null });
    const conError = inicio("admin");
    expect(conError).not.toContain("Tienes");
    expect(conError).toContain("Reintentar");
  });

  it("estático: solo el proveedor lee `/api/cobertura` en Inicio; la sección y la línea toman el contexto; la página lo pone alrededor de todo", () => {
    const dir = "src/components/inicio";
    const lectores = readdirSync(path.join(RAIZ, dir)).filter((f) => /useLectura\b/.test(fuente(`${dir}/${f}`)));
    expect(lectores).toEqual(["cobertura-inicio.tsx"]);
    expect(fuente(`${dir}/cobertura-inicio.tsx`)).toContain("useLectura<CoberturaApi>(activo ? URL_COBERTURA : null, false, PLAZO_COBERTURA_MS)");
    expect(fuente(`${dir}/cobertura.tsx`)).toContain("const lectura = useCoberturaInicio();");
    expect(fuente(`${dir}/linea-descuadre.tsx`)).toContain("useCoberturaInicio()");
    const p = fuente("src/app/(app)/page.tsx");
    const abre = p.indexOf("<CoberturaInicioProvider activo={ok}>");
    const cierra = p.indexOf("</CoberturaInicioProvider>");
    for (const x of ["<CabeceraInicio", "<LineaDescuadre rol", "<SaludVivaInicio", "<FranjaPendientes", "<Cobertura rol"]) {
      const i = p.indexOf(x);
      expect(i > abre && i < cierra, x).toBe(true);
    }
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
    expect(h).toContain(">Salud general del inventario</h3>");
    expect(h).toContain('aria-label="Cobertura por género"');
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
    expect(h).toContain("Cuenta el valor real: 8.01 se ve «8.0» pero ya es exceso.");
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
    expect(h).toMatch(new RegExp(`class="num relative block rounded px-1.5 py-0.5 text-center bg-quiebre-suave text-quiebre"[^>]*>1.8<`));
    expect(h).toMatch(new RegExp(`class="num relative block rounded px-1.5 py-0.5 text-center bg-exito-suave text-exito"[^>]*>5.5<`));
    const exceso = CLASE_BANDA.exceso.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
    expect(h).toMatch(new RegExp(`class="num relative block rounded px-1.5 py-0.5 text-center ${exceso}"[^>]*>99\\+<`));
    expect(h).toMatch(new RegExp(`class="num relative block rounded px-1.5 py-0.5 text-center ${exceso}"[^>]*>sin venta<`));
    // En la grilla, ninguna celda en el azul de la escala vieja (el chip de conteo del indicador sí es `marca`).
    expect(h.slice(h.indexOf("Cobertura de líneas por mes"))).not.toContain("bg-marca-suave text-marca-oscura");
  });

  it("390 px: la grilla desplaza en su propio contenedor con la columna Línea fija; el indicador, 2 × 2 y una tarjeta por fila", () => {
    const h = pinta("comprador", apiPantalla());
    expect(h).toMatch(/<div class="[^"]*overflow-auto[^"]*" role="region" aria-label="Cobertura de líneas por mes \(desplazable\)" tabindex="0">/);
    expect(h).toMatch(/<td class="[^"]*sticky left-0/);
    expect(h).toContain('<ul class="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Líneas por banda de IMI">');
    expect(h).toContain('<ul class="space-y-2 md:hidden" aria-label="Cobertura por género">');
    expect(h).toContain('<div class="hidden md:block"><div class="overflow-x-auto rounded-lg border border-borde"><table class="w-full text-sm" aria-label="Cobertura por género">');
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
    expect(pinta("admin", api, "mes=2027-02")).toContain(">Compañía · Febrero 2027</p>");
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
    expect(h).toContain(">Mis GM · Diciembre 2026</p>");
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

  it("los cuatro roles: título con «Nueva compra» en su fila (UX 10 · M10); cada aviso pide lo suyo solo para quien puede verlo (mismas condiciones de antes)", () => {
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

describe("indicador rediseñado: resumen y dos tablas separadas (maqueta de Javier, 2026-12-11)", () => {
  const P = { banda_quiebre: 2, banda_min: 4, banda_max: 8, meses_promedio: 3 };
  type Calc = Parameters<typeof indicador>[0][number];
  const l = (id: string, grupo: Calc["grupo"], imi: number | "inf" | null, venta: number): Calc => ({ lamina_id: id, grupo, end: [1], avg: [1], imi: [imi], venta_siguiente: venta, completa: true, llega: [0] });
  // Hombre: una línea por banda (1,0 · 3,0 · 6,0 · 12,0) con venta 100 · 200 · 300 · 400, y una sin IMI («—»). Mujer: una sana. Infantil: nada.
  const lineas = [l("q", "hombre", 1, 100), l("b", "hombre", 3, 200), l("s", "hombre", 6, 300), l("e", "hombre", 12, 400), l("n", "hombre", null, 0), l("m", "mujer", 5, 100)];
  const ind = indicador(lineas, 0, P);
  const compradores = indicadorPorComprador(lineas, (id) => (id === "m" ? ["ana"] : id === "q" || id === "n" ? ["beto"] : []), [{ id: "ana", nombre: "Ana" }, { id: "beto", nombre: "Beto" }], 0, P);
  const pintaInd = (o: Partial<Parameters<typeof IndicadorCobertura>[0]> = {}) =>
    renderToStaticMarkup(createElement(IndicadorCobertura, { ind, p: P, hasta: "dic-27", periodo: "2026-12", compradores, ...o }));
  const h = pintaInd();
  /** Trozo del HTML desde el título de una tarjeta hasta el cierre de su `<section>`. */
  const tarjeta = (html: string, titulo: string) => {
    const i = html.indexOf(`>${titulo}</h3>`);
    expect(i, titulo).toBeGreaterThan(0);
    const desde = html.lastIndexOf("<section", i);
    return html.slice(desde, html.indexOf("</section>", i));
  };
  const resumen = tarjeta(h, "Salud general del inventario");
  const porComprador = tarjeta(h, "Desempeño por comprador");
  const porGenero = tarjeta(h, "Desempeño por género");
  const fila = (tabla: string, nombre: string) => {
    const i = tabla.indexOf(`>${nombre}</span>`);
    expect(i, nombre).toBeGreaterThan(0);
    return tabla.slice(tabla.lastIndexOf("<tr", i), tabla.indexOf("</tr>", i));
  };

  it("tres tarjetas en orden: resumen, por comprador y por género; cada tabla es independiente", () => {
    const orden = ["Salud general del inventario", "Desempeño por comprador", "Desempeño por género"].map((t) => h.indexOf(`>${t}</h3>`));
    expect(orden.every((x) => x > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(h.match(/<table class="w-full text-sm" aria-label="Cobertura por /g)).toHaveLength(2);
    expect(porComprador).toContain('aria-label="Cobertura por comprador"');
    expect(porGenero).toContain('aria-label="Cobertura por género"');
    expect(porComprador).toContain("Cobertura de inventario bajo responsabilidad comercial");
    expect(porGenero).toContain("Distribución de cobertura por segmento de negocio");
    expect(h).not.toMatch(/Por comprador<|Por género<|Indicador de cobertura por grupo/);
  });

  it("resumen: subtítulo con el mes elegido, líneas activas (las con IMI) y la ayuda del IMI", () => {
    expect(resumen).toContain(">Compañía · Diciembre 2026</p>");
    expect(resumen).toMatch(/<p class="num text-3xl[^"]*">5<\/p>/);
    expect(resumen).toContain("<span>líneas activas</span>");
    expect(resumen).toContain("Meses de venta que cubre el stock proyectado");
    expect(pintaInd({ periodo: "2027-02", ambito: "Mis GM" })).toContain(">Mis GM · Febrero 2027</p>");
  });

  it("resumen: cuatro tarjetas con borde superior de su banda, % de líneas grande en su color y % de venta debajo", () => {
    const tarjetas = BANDAS_IMI.map((b) => {
      const i = resumen.indexOf(`<li data-banda="${b}"`);
      expect(i, b).toBeGreaterThan(0);
      return resumen.slice(i, resumen.indexOf("</li>", i));
    });
    // Total: 5 líneas con IMI (4 de Hombre y 1 de Mujer, sana): 20 · 20 · 40 · 20 % de líneas; venta 100 · 200 · 400 · 400 de 1100.
    const esperado = [
      ["Quiebre", "&lt; 2 meses", "20.0", "9.1"],
      ["Bajo", "2–4 meses", "20.0", "18.2"],
      ["Sano", "4–8 meses", "40.0", "36.4"],
      ["Exceso", "&gt; 8 meses", "20.0", "36.4"],
    ];
    tarjetas.forEach((t, i) => {
      const b = BANDAS_IMI[i];
      const [nombre, rango, pct, venta] = esperado[i];
      expect(t, b).toContain(`<div aria-hidden="true" class="h-1.5 ${FONDO_BANDA[b]}"></div>`);
      expect(t, b).toContain(`<span>${nombre}</span>`);
      expect(t, b).toContain(`>${rango}</span>`);
      expect(t, b).toContain(`<p class="num mt-1 text-2xl font-semibold ${TEXTO_BANDA[b]}">${pct}%<span class="sr-only"> de las líneas</span></p>`);
      expect(t, b).toContain(`>${venta}% de la venta</p>`);
    });
    // El exceso se separa del quiebre por el rótulo y por el borde rayado, no solo por el tono.
    expect(FONDO_BANDA.exceso).toContain("repeating-linear-gradient");
  });

  it("celular (375 px): las cuatro tarjetas en 2 × 2 y en fila desde 768 px", () => {
    expect(resumen).toContain('<ul class="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Líneas por banda de IMI">');
    expect(resumen).not.toMatch(/(?<!md:)grid-cols-[3-9]|min-w-\[|w-\[\d{3}/);
  });

  it("barra de distribución proporcional con texto alternativo, el exceso rayado y el pie con las líneas sin IMI", () => {
    expect(resumen).toContain(
      'role="img" aria-label="Distribución de 5 líneas con IMI · 1 sin stock ni venta: Quiebre (&lt; 2) 20.0 %, Bajo (2–4) 20.0 %, Sano (4–8) 40.0 %, Exceso (&gt; 8) 20.0 %."'
    );
    for (const [b, w] of [["quiebre", 20], ["bajo", 20], ["sano", 40], ["exceso", 20]] as const) expect(resumen).toContain(`data-banda="${b}" class="${FONDO_BANDA[b]}" style="width:${w}%"`);
    expect(resumen).toContain("<span>Distribución del total de líneas</span>");
    expect(resumen).toContain('<span class="num">+1 sin stock ni venta</span>');
    const vacio = indicador([], 0, P);
    const sin = renderToStaticMarkup(createElement(IndicadorCobertura, { ind: vacio, p: P, hasta: "dic-27", periodo: "2026-12" }));
    expect(sin).toContain('aria-label="Sin líneas con IMI en el mes."');
    expect(sin).not.toContain("sin stock ni venta</span>");
  });

  it("encabezados agrupados: «Cobertura · % líneas» y «Cobertura · % venta» con colSpan y scope=colgroup, separados por una línea", () => {
    for (const t of [porComprador, porGenero]) {
      const thead = t.slice(t.indexOf("<thead"), t.indexOf("</thead>"));
      expect(thead.match(/<tr>/g)).toHaveLength(2);
      const grupos = [...thead.matchAll(/<th scope="colgroup" colSpan="4" class="([^"]*)">/g)];
      expect(grupos).toHaveLength(2);
      for (const g of grupos) expect(g[1]).toContain("text-center");
      expect(thead.indexOf("Cobertura · % líneas")).toBeLessThan(thead.indexOf("Cobertura · % venta"));
      // Un `<colgroup>` por tramo: nombre, líneas, 4 bandas de líneas, 4 de venta y «Hasta».
      expect(t).toContain('<colgroup></colgroup><colgroup></colgroup><colgroup span="4"></colgroup><colgroup span="4"></colgroup><colgroup></colgroup><thead');
      // Las columnas sin grupo ocupan los dos renglones; las de banda, el segundo, con su nombre y rango.
      expect(thead.match(/<th scope="col" rowSpan="2"/g)).toHaveLength(3);
      expect(thead.match(/<th scope="col" class=/g)).toHaveLength(8);
      for (const r of ["&lt; 2", "2–4", "4–8", "&gt; 8"]) expect(thead.split(`>${r}</span>`).length - 1).toBe(2);
      expect(thead).toContain("Hasta dic-27");
      // Separación: el grupo de venta, su primera columna y «Hasta» empiezan con `border-l`, en el encabezado y en cada fila.
      expect(thead.match(/border-l border-borde/g)).toHaveLength(5);
      const tbody = t.slice(t.indexOf("<tbody"), t.indexOf("</tbody>"));
      const filas = tbody.match(/<tr /g)?.length ?? 0;
      expect(tbody.match(/border-l border-borde/g)).toHaveLength(3 * filas);
      // Nombres accesibles de cada columna y la ayuda de cada grupo y de cada banda.
      expect(thead).toContain("Parte de las líneas con IMI que está en cada banda");
      expect(thead).toContain("Parte de la venta del año siguiente de las líneas con IMI");
      expect(thead).toContain("IMI menor que 2 meses");
      expect(thead).toContain("IMI mayor que 8 meses");
    }
  });

  it("pastillas: fondo suave de su banda (el exceso en rosa con la franja roja), un 0,0 neutro y «—» sin pastilla", () => {
    const hombre = fila(porGenero, "Hombre");
    const pastilla = (b: (typeof BANDAS_IMI)[number], clase: string, x: string) => `<span data-banda="${b}" class="num inline-block min-w-11 rounded px-1.5 py-0.5 text-center font-medium ${clase}">${x}</span>`;
    // Hombre: 25 % de líneas en cada banda; venta 10 · 20 · 30 · 40.
    expect(hombre).toContain(pastilla("quiebre", "bg-quiebre-suave text-quiebre", "25.0"));
    expect(hombre).toContain(pastilla("bajo", "bg-aviso-suave text-alerta", "20.0"));
    expect(hombre).toContain(pastilla("sano", "bg-exito-suave text-exito", "30.0"));
    expect(hombre).toContain(pastilla("exceso", "bg-exceso-suave shadow-[inset_3px_0_0_var(--color-quiebre)] text-quiebre", "40.0"));
    const mujer = fila(porGenero, "Mujer");
    expect(mujer).toContain(pastilla("quiebre", PASTILLA_CERO, "0.0"));
    expect(mujer).toContain(pastilla("sano", PASTILLA_BANDA.sano, "100.0"));
    const infantil = fila(porGenero, "Infantil");
    expect(infantil).not.toContain("data-banda=");
    expect(infantil.match(/<span class="num text-tinta-suave">—<\/span>/g)).toHaveLength(8);
    expect(new Set(Object.values(PASTILLA_BANDA)).size).toBe(4);
    expect(PASTILLA_BANDA.exceso).not.toContain("quiebre-suave");
  });

  it("«Líneas»: la cifra en negrita y, solo si hay, «+N s/c ni v.» debajo (que se lee entero)", () => {
    const hombre = fila(porGenero, "Hombre");
    expect(hombre).toContain('<span class="num font-semibold text-tinta">4</span>');
    expect(hombre).toContain('<span aria-hidden="true">+1 s/c ni v.</span><span class="sr-only">+1 sin stock ni venta</span>');
    expect(fila(porGenero, "Mujer")).not.toContain("s/c ni v.");
    expect(fila(porComprador, "Beto")).toContain("+1 s/c ni v.");
    expect(fila(porComprador, "Ana")).not.toContain("s/c ni v.");
  });

  it("chips de conteo: «2 compradores» (sin contar «Sin responsable»), «1 comprador» y «3 géneros»", () => {
    expect(porComprador).toContain('<span class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium bg-marca-suave text-marca-oscura">2 compradores</span>');
    expect(porGenero).toContain(">3 géneros</span>");
    const uno = compradores.filter((c) => c.id !== "ana");
    expect(tarjeta(pintaInd({ compradores: uno }), "Desempeño por comprador")).toContain(">1 comprador</span>");
  });

  it("por comprador: Ana, Beto y «Sin responsable» al final; por género: Hombre, Mujer e Infantil", () => {
    const orden = (t: string, nombres: string[]) => nombres.map((n) => t.indexOf(`>${n}</span>`));
    const c = orden(porComprador, ["Ana", "Beto", "Sin responsable"]);
    expect(c.every((x) => x > 0)).toBe(true);
    expect([...c].sort((a, b) => a - b)).toEqual(c);
    const g = orden(porGenero, ["Hombre", "Mujer", "Infantil"]);
    expect(g.every((x) => x > 0)).toBe(true);
    expect([...g].sort((a, b) => a - b)).toEqual(g);
    expect(porComprador).toContain("Una línea con dos compradores cuenta en los dos");
  });

  it("hover: resaltado azul suave en toda la fila, también en la primera columna fija", () => {
    for (const t of [porComprador, porGenero]) {
      const tbody = t.slice(t.indexOf("<tbody"), t.indexOf("</tbody>"));
      const filas = tbody.match(/<tr [^>]*>/g) ?? [];
      expect(filas.length).toBeGreaterThan(0);
      for (const f of filas) expect(f).toBe('<tr class="group hover:bg-marca-suave">');
      expect(tbody).toMatch(/<td class="[^"]*sticky left-0[^"]*bg-superficie group-hover:bg-marca-suave"/);
    }
  });

  it("desde 768 px, la tabla desplaza dentro de su tarjeta con la primera columna fija; en el celular (375 px), una tarjeta por fila", () => {
    for (const [t, etiqueta, nombres] of [
      [porComprador, "Cobertura por comprador", ["Ana", "Beto", "Sin responsable"]],
      [porGenero, "Cobertura por género", ["Hombre", "Mujer", "Infantil"]],
    ] as const) {
      expect(t).toContain(`<div class="hidden md:block"><div class="overflow-x-auto rounded-lg border border-borde"><table class="w-full text-sm" aria-label="${etiqueta}">`);
      expect(t).toMatch(/<th scope="col" rowSpan="2" class="[^"]*sticky left-0/);
      const movil = t.slice(t.indexOf(`<ul class="space-y-2 md:hidden" aria-label="${etiqueta}">`));
      expect(movil.length).toBeLessThan(t.length);
      expect(movil.match(/<li /g)).toHaveLength(3);
      for (const n of nombres) expect(movil).toContain(`aria-label="Cobertura de ${n} por banda"`);
      // Tabla corta: bandas con nombre y rango siempre visibles × (% líneas, % venta), y la cobertura completa; sin anchos fijos que desborden.
      const tarjeta = movil.slice(0, movil.indexOf("</li>"));
      expect(tarjeta).toMatch(/<th scope="col"[^>]*>% líneas<\/th><th scope="col"[^>]*>% venta<\/th>/);
      for (const [n, r] of [["Quiebre", "&lt; 2"], ["Bajo", "2–4"], ["Sano", "4–8"], ["Exceso", "&gt; 8"]]) expect(tarjeta).toContain(`${n} <span class="num text-tinta-suave">${r}</span>`);
      expect(tarjeta).toContain("Completa hasta dic-27");
      expect(tarjeta).toContain('<table class="mt-2 w-full text-xs"');
      expect(t).not.toMatch(/min-w-\[|w-\[\d{3}|grid-cols-[4-9]/);
    }
    const hombre = porGenero.slice(porGenero.indexOf('aria-label="Cobertura de Hombre por banda"'));
    expect(hombre.slice(0, hombre.indexOf("</table>"))).toContain(">25.0</span>");
    const beto = porComprador.slice(porComprador.lastIndexOf("<li", porComprador.indexOf('aria-label="Cobertura de Beto por banda"')));
    expect(beto).toContain('<span aria-hidden="true">+1 s/c ni v.</span><span class="sr-only">+1 sin stock ni venta</span>');
  });

  it("sin compradores (nadie tiene combinaciones): no se pinta la tarjeta por comprador; la de género sigue", () => {
    const sin = pintaInd({ compradores: [] });
    expect(sin).not.toContain("Desempeño por comprador");
    expect(sin).toContain("Desempeño por género");
  });

  it("tabla reutilizable: una tercera tarjeta (agrupación de marca) con las mismas columnas y el renglón `extra` bajo el nombre", () => {
    const t = renderToStaticMarkup(
      createElement(TablaCobertura, {
        titulo: "Desempeño por agrupación de marca",
        subtitulo: "Cobertura por agrupación",
        conteo: "1 agrupación",
        columnaNombre: "Agrupación",
        etiqueta: "Cobertura por agrupación de marca",
        filas: [{ clave: "x", nombre: "Urbanas", f: ind.hombre, extra: "3 marcas" }],
        p: P,
        hasta: "dic-27",
      })
    );
    expect(t).toContain(">Desempeño por agrupación de marca</h3>");
    expect(t).toContain('<span class="font-medium text-tinta">Urbanas</span><span class="block text-xs text-tinta-suave">3 marcas</span>');
    expect(t.match(/scope="colgroup"/g)).toHaveLength(2);
    expect(t).toContain(">1 agrupación</span>");
  });

  it("Inicio con responsables: las dos tablas salen para los cuatro roles y respetan «Mis GM»", () => {
    const api = apiPantalla({ mias: ["a", "d", "b"] });
    const conR: CoberturaApi = {
      ...api,
      responsables: [{ id: "beto", nombre: "Beto" }, { id: "ana", nombre: "Ana" }].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      lineas: api.lineas.map((x) => ({ ...x, responsables: x.grupo === "hombre" ? ["beto"] : x.grupo === "mujer" ? ["ana"] : [] })),
    };
    for (const rol of ROLES) {
      const todas = pinta(rol, conR, "mio=0");
      const c = tarjeta(todas, "Desempeño por comprador");
      expect(c, rol).toContain(">Ana</span>");
      expect(c, rol).toContain(">Sin responsable</span>");
      expect(c, rol).toContain(">2 compradores</span>");
      expect(todas, rol).toContain(">Compañía · Diciembre 2026</p>");
    }
    const mias = pinta("comprador", conR, "mio=1");
    const c = tarjeta(mias, "Desempeño por comprador");
    expect(c).toContain(">Beto</span>");
    expect(c).not.toContain(">Ana</span>");
    expect(mias).toContain(">Mis GM · Diciembre 2026</p>");
    // Sin responsables en la respuesta, no hay tarjeta por comprador.
    expect(pinta("admin", api)).not.toContain("Desempeño por comprador");
  });
});

describe("16c · «Desempeño por agrupación de marca» (A-12, A-18)", () => {
  const ghj = conCompradores(armarCobertura(entradaAg(OPCIONES_GHJ)).api);
  const idsSinR = (h: string) => h.replace(/_R_[a-z0-9]+_/g, "ID");
  /** La tarjeta, desde su `<section>` hasta su cierre (sus `Ayuda` no anidan secciones). */
  const tarjetaAg = (h: string) => {
    const i = h.indexOf(">Desempeño por agrupación de marca</h3>");
    expect(i, "tarjeta por agrupación").toBeGreaterThan(0);
    return h.slice(h.lastIndexOf("<section", i), h.indexOf("</section>", i));
  };
  const seccion = (h: string, t: string) => {
    const i = h.indexOf(`>${t}</h3>`);
    return idsSinR(h.slice(h.lastIndexOf("<section", i), h.indexOf("</section>", i)));
  };
  const escritorio = (t: string) => t.slice(t.indexOf('<div class="hidden md:block">'), t.indexOf('<ul class="space-y-2 md:hidden"'));
  const movil = (t: string) => t.slice(t.indexOf('<ul class="space-y-2 md:hidden"'));
  /** El `<tr>` de la tabla de escritorio cuyo nombre visible es `nombre` (después de `desde`, si llega). */
  const filaTr = (t: string, nombre: string, desde = 0) => {
    const e = escritorio(t);
    const i = e.indexOf(`>${nombre}</span>`, desde);
    expect(i, nombre).toBeGreaterThan(0);
    return e.slice(e.lastIndexOf("<tr", i), e.indexOf("</tr>", i));
  };
  const pastillas = (tr: string) => [...tr.matchAll(/<span data-banda="[a-z]+" class="[^"]*">([^<]*)<\/span>/g)].map((m) => m[1]);

  it("sin la prop `agrupacion`, el indicador sigue con tres tarjetas; con ella, la cuarta va después de «Desempeño por género», con su propia tabla", () => {
    const P = ghj.parametros;
    const ind = indicador([], 0, P);
    const sin = renderToStaticMarkup(createElement(IndicadorCobertura, { ind, p: P, hasta: "dic-27", periodo: "2026-12" }));
    expect(sin).not.toContain("Desempeño por agrupación de marca");
    const con = renderToStaticMarkup(
      createElement(IndicadorCobertura, { ind, p: P, hasta: "dic-27", periodo: "2026-12", agrupacion: { datos: { todas: ind.total, filas: [] }, cruce: "ninguno", opciones: ["ninguno", "genero"] } })
    );
    const orden = ["Salud general del inventario", "Desempeño por género", "Desempeño por agrupación de marca"].map((t) => con.indexOf(`>${t}</h3>`));
    expect(orden.every((x) => x > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(con).toContain('aria-label="Cobertura por agrupación de marca"');
    expect(tarjetaAg(con)).toContain(">0 agrupaciones</span>");
  });

  it("Inicio: título, subtítulo, chip «2 agrupaciones», «?» con §4.1 (partes chicas), «Todas» primero en negrita y el «% de la venta» bajo cada agrupación", () => {
    for (const rol of ROLES) {
      const t = tarjetaAg(pinta(rol, ghj, "mio=0"));
      expect(t, rol).toContain(">Cada línea, partida en sus agrupaciones de marca</p>");
      expect(t, rol).toContain(">2 agrupaciones</span>");
      expect(t, rol).toContain('aria-label="Qué es: Desempeño por agrupación de marca"');
      expect(t, rol).toContain("<strong>Esta tabla no suma el Total de arriba.</strong>");
      expect(t, rol).toContain("<strong>Las partes chicas pesan poco.</strong>");
      expect(t, rol).toContain("Aquí cada línea cuenta una vez por cada agrupación en la que tiene stock, llegadas o venta.");
    }
    const t = tarjetaAg(pinta("admin", ghj));
    const e = escritorio(t);
    const orden = ["Todas las agrupaciones", "AG-1", "AG-2"].map((n) => e.indexOf(`>${n}</span>`));
    expect(orden.every((x) => x > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    // «Todas»: 5 partes; 40 / 0 / 40 / 20 % de líneas y 31,8 / 0 / 45,5 / 22,7 % de venta (§12.7). Negrita y línea doble debajo.
    const todas = filaTr(t, "Todas las agrupaciones");
    expect(todas).toMatch(/^<tr class="group hover:bg-marca-suave font-semibold border-b-4 border-double [^"]*">/);
    expect(todas).toContain('<span class="font-semibold text-tinta">Todas las agrupaciones</span>');
    expect(todas).toContain('<span class="num font-semibold text-tinta">5</span>');
    expect(pastillas(todas)).toEqual(["40.0", "0.0", "40.0", "20.0", "31.8", "0.0", "45.5", "22.7"]);
    expect(todas).not.toContain("de la venta</span>");
    const ag1 = filaTr(t, "AG-1");
    expect(ag1).toContain('<span class="font-medium text-tinta">AG-1</span><span class="block text-xs text-tinta-suave">54.5% de la venta</span>');
    expect(pastillas(ag1)).toEqual(["33.3", "0.0", "33.3", "33.3", "16.7", "0.0", "41.7", "41.7"]);
    expect(filaTr(t, "AG-2")).toContain(">45.5% de la venta</span>");
    expect(pastillas(filaTr(t, "AG-2"))).toEqual(["50.0", "0.0", "50.0", "0.0", "50.0", "0.0", "50.0", "0.0"]);
    // Las mismas columnas de las otras dos tablas: encabezados agrupados, pastillas y «Hasta».
    expect(t.match(/scope="colgroup"/g)).toHaveLength(2);
    expect(t).toContain("Cobertura · % líneas");
    expect(t).toContain("Hasta dic-27");
    expect(e).toMatch(/<th scope="col" rowSpan="2" class="[^"]*sticky left-0[^"]*">Agrupación<\/th>/);
    // Celular: una tarjeta por fila, «Todas» primero, el «% de la venta» bajo el nombre.
    const m = movil(t);
    expect(m.match(/<li class="rounded-lg/g)).toHaveLength(3);
    expect(m.indexOf("Cobertura de Todas las agrupaciones por banda")).toBeLessThan(m.indexOf("Cobertura de AG-1 por banda"));
    expect(m).toContain('<span class="block text-xs text-tinta-suave">54.5% de la venta</span>');
  });

  it("selector «Cruzar con»: «—» marcado por defecto (nombre accesible «Sin cruce»), «Género» y «Comprador», con su «?»", () => {
    const t = tarjetaAg(pinta("admin", ghj));
    expect(t).toContain('<span aria-hidden="true" class="text-sm text-tinta-suave">Cruzar con</span><div role="group" aria-label="Cruzar con"');
    const botones = [...t.matchAll(/<button type="button" aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/g)].map((x) => [x[1], x[2]]);
    expect(botones).toEqual([
      ["true", '<span aria-hidden="true">—</span><span class="sr-only">Sin cruce</span>'],
      ["false", "Género"],
      ["false", "Comprador"],
    ]);
    expect(t).toContain('aria-label="Qué es: Cruzar con"');
    expect(t).toContain("Las subfilas cuentan partes, no líneas");
    // Sin cruce, no hay subfilas.
    expect(t).not.toContain('<span class="block pl-6');
    // `cruce=genero` marca «Género».
    expect(tarjetaAg(pinta("admin", ghj, "cruce=genero"))).toMatch(/aria-pressed="true"[^>]*>Género<\/button>/);
  });

  it("cruce por género: encabezado «Agrupación › Género», subfilas con sangría y el nombre de su agrupación para el lector, «Todas» sin subfilas", () => {
    const h = pinta("admin", ghj, "cruce=genero");
    const t = tarjetaAg(h);
    expect(t).toContain('<span class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium bg-marca-suave text-marca-oscura"><span class="flex flex-col items-end sm:flex-row sm:gap-1"><span>2 agrupaciones</span><span><span aria-hidden="true" class="hidden sm:inline">· </span>3 géneros</span></span></span>');
    const e = escritorio(t);
    expect(e).toMatch(/<th scope="col" rowSpan="2"[^>]*>Agrupación › Género<\/th>/);
    const subs = [...e.matchAll(/<span class="block pl-6 text-tinta"><span class="sr-only">([^<]*) › <\/span>([^<]*)<\/span>/g)].map((x) => `${x[1]} › ${x[2]}`);
    expect(subs).toEqual(["AG-1 › Hombre", "AG-1 › Mujer", "AG-1 › Infantil", "AG-2 › Hombre", "AG-2 › Infantil"]);
    // «Todas» va primera y su siguiente fila es AG-1, no una subfila.
    const iTodas = e.indexOf(">Todas las agrupaciones</span>");
    expect(e.slice(iTodas, e.indexOf(">AG-1</span>"))).not.toContain("pl-6");
    // Cifras de las subfilas (§12.7) y el bloque de AG-2 abre con una línea más marcada.
    expect(pastillas(filaTr(t, "Mujer"))).toEqual(["100.0", "0.0", "0.0", "0.0", "100.0", "0.0", "0.0", "0.0"]);
    expect(filaTr(t, "AG-2")).toMatch(/^<tr class="group hover:bg-marca-suave border-t-2 [^"]*">/);
    expect(filaTr(t, "AG-1")).toMatch(/^<tr class="group hover:bg-marca-suave">/);
    // «Todas» y las filas de agrupación no cambian con el cruce (R-A14).
    const sinCruce = tarjetaAg(pinta("admin", ghj));
    for (const n of ["Todas las agrupaciones", "AG-1", "AG-2"]) expect(pastillas(filaTr(t, n)), n).toEqual(pastillas(filaTr(sinCruce, n)));
    // Las otras tarjetas no dependen del selector.
    for (const s of ["Salud general del inventario", "Desempeño por comprador", "Desempeño por género"]) expect(seccion(h, s), s).toBe(seccion(pinta("admin", ghj), s));
  });

  it("celular con cruce (I2): las subfilas dentro de la tarjeta de su agrupación, en dos renglones («nombre · N líneas» y las cuatro pastillas con el % de venta debajo), sin columna «Líneas»", () => {
    const m = movil(tarjetaAg(pinta("admin", ghj, "cruce=genero")));
    const tarjetas = m.split('<li class="rounded-lg border border-borde bg-superficie p-3">').slice(1);
    expect(tarjetas).toHaveLength(3);
    const [todas, ag1, ag2] = tarjetas;
    expect(todas).not.toContain("Por género");
    expect(ag1).toContain('<p class="text-xs font-medium text-tinta">Por género</p>');
    expect(ag1).toContain('aria-label="AG-1, por género"');
    expect(ag1).toContain("Arriba, % de líneas; abajo, % de venta.");
    // Renglón 1: nombre · líneas; renglón 2: rejilla de cuatro columnas iguales (no desborda a ~275 px).
    expect(ag1).toContain('<span class="sr-only">AG-1 › </span><span class="font-medium text-tinta">Hombre</span><span class="text-tinta-suave"> · <span class="num">1</span> línea</span>');
    expect(ag1).toContain('<ul class="mt-1 grid grid-cols-4 gap-1 text-center" aria-label="Cobertura de AG-1 › Mujer por banda">');
    expect(ag1).toContain('<span class="sr-only">Quiebre: 100.0% de las líneas, 100.0% de la venta</span>');
    const sub = ag1.slice(ag1.indexOf('aria-label="AG-1, por género"'));
    expect(sub).not.toContain("<table");
    expect(sub).not.toContain("Completa hasta");
    expect(sub.match(/<li class="min-w-0">/g)).toHaveLength(12);
    expect(ag2).toContain('aria-label="AG-2, por género"');
    expect(ag2).not.toContain(">Mujer</span>");
    // Sin anchos fijos que desborden.
    expect(m).not.toMatch(/min-w-\[|w-\[\d{3}|grid-cols-[5-9]/);
  });

  it("cruce por comprador: «Agrupación › Comprador», orden por nombre y «Sin responsable» solo donde hay; sin compradores en el alcance no se ofrece y cae en «—»", () => {
    const t = tarjetaAg(pinta("admin", ghj, "cruce=comprador"));
    expect(t).toContain(">2 compradores</span>");
    const e = escritorio(t);
    expect(e).toMatch(/>Agrupación › Comprador<\/th>/);
    const subs = [...e.matchAll(/<span class="sr-only">([^<]*) › <\/span>([^<]*)<\/span>/g)].map((x) => `${x[1]} › ${x[2]}`);
    expect(subs).toEqual(["AG-1 › Ana", "AG-1 › Beto", "AG-1 › Sin responsable", "AG-2 › Ana", "AG-2 › Beto"]);
    expect(movil(t)).toContain('aria-label="AG-1, por comprador"');
    const sinCompradores = { ...ghj, responsables: [], lineas: ghj.lineas.map((l) => ({ ...l, responsables: [] })) };
    const s = tarjetaAg(pinta("admin", sinCompradores, "cruce=comprador"));
    expect(s).not.toContain(">Comprador</button>");
    expect(s).toMatch(/aria-pressed="true"[^>]*><span aria-hidden="true">—<\/span>/);
    expect(escritorio(s)).toMatch(/>Agrupación<\/th>/);
    expect(s).not.toContain("pl-6");
  });

  it("«Mis GM»: una agrupación sin partes en el alcance no sale y el chip cuenta solo las visibles", () => {
    const mias = { ...ghj, mis_gm: true, lineas: ghj.lineas.map((l) => ({ ...l, mia: l.lamina_id === "j" })) };
    const t = tarjetaAg(pinta("comprador", mias, "mio=1&cruce=genero"));
    expect(t).toContain("<span>1 agrupación</span>");
    expect(t).toContain("1 género</span>");
    expect(escritorio(t)).not.toContain(">AG-2</span>");
    // AG-1 tiene el 100 % de la venta del alcance.
    expect(filaTr(t, "AG-1")).toContain(">100.0% de la venta</span>");
  });

  it("sin proyección del Flujo: el aviso en lugar de la tabla, sin selector ni chip; la nota de reparto, solo con líneas del alcance en `reparto_de_grupo`", () => {
    const sin = { ...ghj, proyeccion: null, agrupaciones: [], reparto_de_grupo: [], lineas: ghj.lineas.map((l) => ({ ...l, por_agrupacion: [] })) };
    const t = tarjetaAg(pinta("admin", sin));
    expect(t).toContain('role="status"');
    expect(t).toContain("Sin proyección del Flujo no se puede repartir la venta por agrupación de marca.");
    expect(t).not.toContain("Cruzar con");
    expect(t).not.toContain("rounded-full px-2 py-0.5");
    expect(t).not.toContain("<table");
    // Respuesta sin los campos de la 16c (ausente = []), con proyección: el aviso no culpa a la proyección.
    const vieja = tarjetaAg(pinta("admin", apiPantalla()));
    expect(vieja).toContain("Ninguna línea tiene stock, llegadas ni venta por agrupación de marca.");
    expect(vieja).not.toContain("Cruzar con");
    // Nota de reparto (I3): H usó los pasos 4 a 7.
    const conReparto = { ...ghj, reparto_de_grupo: ["h"] };
    const nota = "1 línea no tiene venta proyectada por agrupación: su venta se repartió con el peso de su mundo o de su género, o, sin eso, con su stock y sus llegadas.";
    expect(tarjetaAg(pinta("admin", conReparto))).toContain(`<p class="mt-3 text-xs text-tinta-suave">${nota}</p>`);
    expect(tarjetaAg(pinta("admin", ghj))).not.toContain("venta proyectada por agrupación");
    const fueraDeAlcance = { ...conReparto, mis_gm: true, lineas: ghj.lineas.map((l) => ({ ...l, mia: l.lamina_id !== "h" })) };
    expect(tarjetaAg(pinta("comprador", fueraDeAlcance, "mio=1"))).not.toContain("venta proyectada por agrupación");
    // La grilla no lleva avisos nuevos por el reparto (R-A10): el mismo HTML de la grilla con y sin `reparto_de_grupo`.
    const grilla = (h: string) => idsSinR(h.slice(h.indexOf(">Cobertura por línea</h3>")));
    expect(grilla(pinta("admin", conReparto))).toBe(grilla(pinta("admin", ghj)));
  });

  it("se recalcula con el mes y con el interruptor «Incluir compras sin OC», como las otras tarjetas", () => {
    const a = tarjetaAg(pinta("admin", ghj, "cruce=genero"));
    const b = tarjetaAg(pinta("admin", ghj, `cruce=genero&mes=${ghj.meses[6]}`));
    expect(idsSinR(a)).not.toBe(idsSinR(b));
    // Llegadas sin OC grandes en el primer mes de cada parte: con el interruptor encendido, nada queda en quiebre.
    const conPosibles = {
      ...ghj,
      lineas: ghj.lineas.map((l) => ({
        ...l,
        llegadas: { ...l.llegadas, posibles: l.llegadas.posibles.map((x, i) => (i === 0 ? x + 100000 * (l.por_agrupacion?.length ?? 0) : x)) },
        por_agrupacion: (l.por_agrupacion ?? []).map((p): (typeof p) => [p[0], p[1], p[2], [[0, 100000]], p[4], p[5]]),
      })),
    };
    const apagado = tarjetaAg(pinta("admin", { ...conPosibles, parametros: { ...ghj.parametros, llegadas: "solo_firmes" } }));
    const encendido = tarjetaAg(pinta("admin", { ...conPosibles, parametros: { ...ghj.parametros, llegadas: "firmes_y_posibles" } }));
    expect(pastillas(filaTr(apagado, "Todas las agrupaciones")).slice(0, 4)).toEqual(["40.0", "0.0", "40.0", "20.0"]);
    expect(pastillas(filaTr(encendido, "Todas las agrupaciones")).slice(0, 4)).toEqual(["0.0", "0.0", "0.0", "100.0"]);
  });

  it("Excel de Inicio: la descarga usa `hojasCobertura`, que trae `por_agrupacion` y los bloques «Agrupación · …» en `indicador`", () => {
    expect(fuente("src/components/inicio/cobertura.tsx")).toMatch(/descargarLibro\(hojasCobertura\(api, \{ incluirPosibles, mes: iMes \}\)/);
    const libro = hojasCobertura(ghj, { incluirPosibles: true, mes: 0 });
    expect(Object.keys(libro)).toContain("por_agrupacion");
    expect(libro.indicador.some((f) => f[1] === "Agrupación · Todas")).toBe(true);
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

describe("el indicador se recalcula con el mes y con el interruptor sin OC (0.33.6, QA)", () => {
  const seccion = (html: string, t: string) => {
    const i = html.indexOf(`>${t}</h3>`);
    if (i < 0) return "";
    return html.slice(html.lastIndexOf("<section", i), html.indexOf("</section>", i)).replace(/_R_[a-z0-9]+_/g, "ID");
  };
  const tres = (h: string) => ["Salud general del inventario", "Desempeño por comprador", "Desempeño por género"].map((t) => seccion(h, t));
  const base = apiPantalla({ mias: ["a", "d", "b"] });
  const api: CoberturaApi = {
    ...base,
    responsables: [
      { id: "ana", nombre: "Ana" },
      { id: "beto", nombre: "Beto" },
    ],
    lineas: base.lineas.map((x) => ({ ...x, responsables: x.grupo === "hombre" ? ["beto"] : x.grupo === "mujer" ? ["ana"] : [] })),
  };

  it("cambiar el mes cambia las tres tarjetas", () => {
    const a = tres(pinta("admin", api));
    const b = tres(pinta("admin", api, `mes=${api.meses[2]}`));
    for (const s of [...a, ...b]) expect(s).not.toBe("");
    a.forEach((s, i) => expect(s, `tarjeta ${i}`).not.toBe(b[i]));
  });

  it("incluir las llegadas sin OC cambia las cifras del resumen", () => {
    const grande = { ...api, lineas: api.lineas.map((x) => ({ ...x, llegadas: { ...x.llegadas, posibles: x.llegadas.posibles.map(() => 100000) } })) };
    const q = `mes=${api.meses[1]}`;
    const sinOc = tres(pinta("admin", { ...grande, parametros: { ...api.parametros, llegadas: "solo_firmes" } }, q));
    const conOc = tres(pinta("admin", { ...grande, parametros: { ...api.parametros, llegadas: "firmes_y_posibles" } }, q));
    expect(sinOc[0]).not.toBe(conOc[0]);
    expect(sinOc[2]).not.toBe(conOc[2]);
  });
});
