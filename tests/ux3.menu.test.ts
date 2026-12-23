import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PerfilCliente, Rol } from "@/lib/auth/roles";
import {
  alternarBloque,
  aperturaAlNavegar,
  BLOQUES_MENU,
  bloqueDeRuta,
  bloquesAbiertosPorDefecto,
  claveMenu,
  estadoMenu,
  leerPlegado,
  menuDe,
  NAV_SECTIONS,
  navegacionDelMenu,
  puedeVerRuta,
  type BloqueMenu,
} from "@/lib/nav";
import { crearAlmacenMenu } from "@/components/layout/menu-plegado";
import { Sidebar } from "@/components/layout/sidebar";

/**
 * UX 3 · menú por rol con bloques plegables (ficha `docs/modulos/ux3-filtros-y-menu.md`, §5): R-10 (lo que se pinta y la migración fuera del
 * menú), R-11 (plegado y `localStorage`) y R-12 (render accesible). La comparación del guard ruta por ruta con la 0.29.0 está en
 * `ux3.menu.guard.test.ts`.
 */
const nav = vi.hoisted(() => ({ pathname: "/", busqueda: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));

const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];

/** Lo que se pinta por rol (§5.2): bloque → grupos [subtítulo, etiquetas]. */
type Pintado = [BloqueMenu, [string | null, string[]][]][];
const INICIO: [string | null, string[]][] = [[null, ["Inicio"]]];
const COMPRAS: [string | null, string[]][] = [[null, ["Huecos", "Flujo mensual", "Necesidades de compra", "Registro de compras", "Pagos comprometidos", "Viajes y embarques", "Proformas", "Fotos", "Proveedores"]]];
const PLANIFICACION: [string | null, string[]][] = [
  ["Decidir", ["Mesa de decisión anual", "Seguimiento mensual", "Aprobación de dirección"]],
  ["Proyección", ["Proyección de unidades", "Crecimiento por género y mundo", "Marcas al barrer por línea"]],
  ["Datos", ["Carga de venta y stock", "Curvas de estacionalidad"]],
];
const CONSULTA = ["Árbol de producto", "Responsables género-mundo", "Precios objetivo"];
const MAESTROS: [string | null, string[]][] = [
  ["Consulta", CONSULTA],
  ["Configuración", ["Marcas y agrupaciones", "Agrupaciones de estacionalidad", "Revisión de estacionalidad por línea", "Tiendas y aperturas", "Intercompany"]],
];
const MENU_ESPERADO: Record<Rol, Pintado> = {
  admin: [
    ["general", INICIO],
    ["compras", COMPRAS],
    ["planificacion", PLANIFICACION],
    ["maestros", MAESTROS],
    ["administracion", [[null, ["Usuarios", "Aprobadores de compras", "Motor de IA"]]]],
  ],
  planner: [
    ["general", INICIO],
    ["compras", COMPRAS],
    ["planificacion", PLANIFICACION],
    ["maestros", MAESTROS],
  ],
  gerente_compras: [
    ["general", INICIO],
    ["compras", COMPRAS],
    ["planificacion", PLANIFICACION],
    ["maestros", MAESTROS],
    ["administracion", [[null, ["Usuarios", "Aprobadores de compras"]]]],
  ],
  comprador: [
    ["general", INICIO],
    ["compras", COMPRAS],
    ["maestros", [[null, CONSULTA]]],
  ],
};
const TOTAL_ESPERADO: Record<Rol, number> = { admin: 29, planner: 26, gerente_compras: 28, comprador: 13 };
const VISIBLES_PRIMERA_VEZ: Record<Rol, number> = { admin: 18, planner: 9, gerente_compras: 10, comprador: 10 };

const pintado = (rol: Rol): Pintado => menuDe(rol).map((b) => [b.id, b.grupos.map((g) => [g.subtitulo, g.links.map((l) => l.label)] as [string | null, string[]])]);

afterEach(() => {
  vi.unstubAllGlobals();
  nav.pathname = "/";
  nav.busqueda = "";
});

describe("R-10: menuDe por rol (§5.2)", () => {
  for (const rol of ROLES) {
    it(`${rol}: bloques, grupos, subtítulos y entradas en orden`, () => {
      expect(pintado(rol)).toEqual(MENU_ESPERADO[rol]);
      expect(menuDe(rol).reduce((n, b) => n + b.total, 0)).toBe(TOTAL_ESPERADO[rol]);
    });
  }

  it("el orden de los bloques es el mismo para todos los roles (Inicio, Compras, Planificación, Maestros, Administración)", () => {
    const orden = BLOQUES_MENU.map((b) => b.id);
    for (const rol of ROLES) {
      const ids = menuDe(rol).map((b) => b.id);
      expect(ids, rol).toEqual(orden.filter((id) => ids.includes(id)));
    }
    expect(BLOQUES_MENU.find((b) => b.id === "general")).toMatchObject({ titulo: null, plegable: false });
    expect(BLOQUES_MENU.filter((b) => b.plegable).map((b) => b.titulo)).toEqual(["Compras", "Planificación", "Maestros", "Administración"]);
  });

  it("el comprador ve Maestros sin subtítulo (un solo grupo visible)", () => {
    const maestros = menuDe("comprador").find((b) => b.id === "maestros");
    expect(maestros?.grupos).toHaveLength(1);
    expect(maestros?.grupos[0].subtitulo).toBeNull();
  });

  it("entradas visibles la primera vez, sin contar títulos: admin 18, planner 9, gerente 10, comprador 10", () => {
    for (const rol of ROLES) {
      const abiertos = estadoMenu(rol, {}, null);
      const visibles = menuDe(rol).reduce((n, b) => n + (b.id === "general" || abiertos[b.id as Exclude<BloqueMenu, "general">] ? b.total : 0), 0);
      expect(visibles, rol).toBe(VISIBLES_PRIMERA_VEZ[rol]);
    }
  });

  it("/administracion/mesa-importar sigue abierta al admin y cerrada al resto, pero no aparece en el menú de nadie y no tiene bloque", () => {
    expect(puedeVerRuta("admin", "/administracion/mesa-importar")).toBe(true);
    for (const rol of ["planner", "comprador", "gerente_compras"] as const) expect(puedeVerRuta(rol, "/administracion/mesa-importar"), rol).toBe(false);
    for (const rol of ROLES) {
      const hrefs = menuDe(rol).flatMap((b) => b.grupos.flatMap((g) => g.links.map((l) => l.href)));
      expect(hrefs, rol).not.toContain("/administracion/mesa-importar");
      expect(bloqueDeRuta(rol, "/administracion/mesa-importar"), rol).toBeNull();
      expect(bloqueDeRuta(rol, "/administracion/mesa-importar/algo"), rol).toBeNull();
    }
    const entrada = NAV_SECTIONS.flatMap((s) => s.links).find((l) => l.href === "/administracion/mesa-importar");
    expect(entrada?.enMenu).toBe(false);
    // El comentario sobre su retiro se conserva.
    expect(readFileSync(path.join(process.cwd(), "src/lib/nav.ts"), "utf8")).toContain("Se retira en la entrega siguiente a publicar enero de Y+1");
  });

  it("solo la migración, «Acerca de Vector2» (M16) y «Mi cuenta» (SEG 1, en el pie del menú) están fuera de la lista; ninguna otra entrada lleva enMenu", () => {
    expect(NAV_SECTIONS.flatMap((s) => s.links).filter((l) => l.enMenu === false).map((l) => l.href)).toEqual(["/acerca", "/cuenta", "/administracion/mesa-importar"]);
  });

  it("bloqueDeRuta sigue la regla de esActivo, también con la pestaña de curvas y las subrutas", () => {
    expect(bloqueDeRuta("admin", "/")).toBe("general");
    expect(bloqueDeRuta("admin", "/compras")).toBe("compras");
    expect(bloqueDeRuta("comprador", "/compras/registro")).toBe("compras");
    expect(bloqueDeRuta("admin", "/planificacion/proyeccion/fotos")).toBe("planificacion");
    expect(bloqueDeRuta("admin", "/planificacion/curvas-estacionalidad", "genero-mundo")).toBe("planificacion");
    expect(bloqueDeRuta("admin", "/planificacion/curvas-estacionalidad", null, true)).toBe("planificacion");
    expect(bloqueDeRuta("admin", "/maestros/tiendas")).toBe("maestros");
    expect(bloqueDeRuta("admin", "/usuarios")).toBe("administracion");
    expect(bloqueDeRuta("comprador", "/maestros/tiendas")).toBeNull();
    expect(bloqueDeRuta("admin", "/login")).toBeNull();
  });
});

describe("R-11: plegado (§5.3)", () => {
  it("bloquesAbiertosPorDefecto: comprador y gerente, Compras; planner, Planificación; admin, Compras y Planificación", () => {
    expect(bloquesAbiertosPorDefecto("comprador")).toEqual(["compras"]);
    expect(bloquesAbiertosPorDefecto("gerente_compras")).toEqual(["compras"]);
    expect(bloquesAbiertosPorDefecto("planner")).toEqual(["planificacion"]);
    expect(bloquesAbiertosPorDefecto("admin")).toEqual(["compras", "planificacion"]);
    expect(estadoMenu("admin", {}, null)).toEqual({ compras: true, planificacion: true, maestros: false, administracion: false });
  });

  it("leerPlegado tolera JSON roto, null, tipos equivocados y claves desconocidas", () => {
    expect(leerPlegado(null)).toEqual({});
    expect(leerPlegado(undefined)).toEqual({});
    expect(leerPlegado("")).toEqual({});
    expect(leerPlegado("{roto")).toEqual({});
    expect(leerPlegado("null")).toEqual({});
    expect(leerPlegado("42")).toEqual({});
    expect(leerPlegado('"compras"')).toEqual({});
    expect(leerPlegado("[true, false]")).toEqual({});
    expect(leerPlegado('{"compras": "si", "maestros": 1, "planificacion": null}')).toEqual({});
    expect(leerPlegado('{"general": true, "otro": false, "__proto__": true, "maestros": true, "compras": false}')).toEqual({ maestros: true, compras: false });
  });

  it("estadoMenu abre el bloque activo sobre lo guardado (sin tocar el resto) y General no cuenta", () => {
    const guardado = { compras: false, maestros: false, administracion: true };
    expect(estadoMenu("admin", guardado, "maestros")).toEqual({ compras: false, planificacion: true, maestros: true, administracion: true });
    expect(estadoMenu("admin", guardado, "general")).toEqual({ compras: false, planificacion: true, maestros: false, administracion: true });
    expect(estadoMenu("admin", guardado, null)).toEqual({ compras: false, planificacion: true, maestros: false, administracion: true });
  });

  it("aperturaAlNavegar: escribe solo si el bloque activo está plegado, y conserva lo guardado del resto", () => {
    expect(aperturaAlNavegar("admin", { maestros: false, compras: false }, "maestros")).toEqual({ compras: false, planificacion: true, maestros: true, administracion: false });
    expect(aperturaAlNavegar("admin", {}, "compras")).toBeNull();
    expect(aperturaAlNavegar("admin", {}, "general")).toBeNull();
    expect(aperturaAlNavegar("admin", {}, null)).toBeNull();
    expect(alternarBloque({ compras: true, planificacion: true, maestros: false, administracion: false }, "compras")).toEqual({ compras: false, planificacion: true, maestros: false, administracion: false });
  });

  it("la clave lleva el id del perfil: dos personas en el mismo navegador no se pisan", () => {
    expect(claveMenu("p-1")).toBe("vector2.menu.bloques.v1.p-1");
    const datos = new Map<string, string>();
    const almacen = crearAlmacenMenu(() => almacenFalso(datos, []).storage);
    almacen.escribir(claveMenu("p-1"), { compras: false, planificacion: true, maestros: false, administracion: false });
    expect(almacen.leer(claveMenu("p-2"))).toBe("");
    expect(leerPlegado(almacen.leer(claveMenu("p-1")))).toMatchObject({ compras: false });
  });

  it("con un localStorage que lanza en getItem y setItem (o al pedirlo), el menú usa el defecto y plegar sigue funcionando en memoria", () => {
    const lanza = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("lleno"); } } as unknown as Storage;
    for (const obtener of [() => lanza, () => { throw new Error("SecurityError"); }]) {
      const almacen = crearAlmacenMenu(obtener);
      const clave = claveMenu("p-1");
      expect(almacen.leer(clave)).toBe("");
      const guardado = leerPlegado(almacen.leer(clave));
      expect(estadoMenu("comprador", guardado, null)).toEqual(estadoMenu("comprador", {}, null));
      let avisos = 0;
      const soltar = almacen.suscribir(() => avisos++);
      expect(() => almacen.escribir(clave, alternarBloque(estadoMenu("comprador", guardado, null), "maestros"))).not.toThrow();
      expect(avisos).toBe(1);
      expect(leerPlegado(almacen.leer(clave))).toMatchObject({ maestros: true });
      soltar();
    }
  });

  it("con un estado guardado distinto del defecto, el montaje no llama a setItem antes de getItem y lo guardado se conserva tras abrir el bloque activo", () => {
    const clave = claveMenu("p-admin");
    const datos = new Map([[clave, JSON.stringify({ compras: false, planificacion: false, maestros: false, administracion: true })]]);
    const llamadas: string[] = [];
    const falso = almacenFalso(datos, llamadas);
    vi.stubGlobal("window", { localStorage: falso.storage, location: new URL("http://localhost/maestros/tiendas") });
    nav.pathname = "/maestros/tiendas";
    nav.busqueda = "";

    // 1) Primer pintado (servidor e hidratación): el defecto del rol, sin tocar el navegador. Los efectos no corren aquí.
    const h = renderToStaticMarkup(createElement(Sidebar, { perfil: perfil("p-admin", "admin"), abierto: false, onCerrar: () => {} }));
    expect(llamadas).toEqual([]);
    expect(botonDe(h, "compras")).toContain('aria-expanded="true"');
    expect(botonDe(h, "maestros")).toContain('aria-expanded="true"'); // el bloque activo, abierto desde el primer pintado

    // 2) Lo que hace `useMenuPlegado` tras montar: lee (getItem) y solo entonces abre el bloque activo sobre lo leído y lo guarda.
    const almacen = crearAlmacenMenu(() => falso.storage);
    const leido = leerPlegado(almacen.leer(clave));
    const bloque = bloqueDeRuta("admin", nav.pathname);
    const nuevo = aperturaAlNavegar("admin", leido, bloque);
    expect(nuevo).not.toBeNull();
    almacen.escribir(clave, nuevo!);
    expect(llamadas).toEqual(["getItem", "setItem"]);
    expect(JSON.parse(datos.get(clave)!)).toEqual({ compras: false, planificacion: false, maestros: true, administracion: true });
  });

  it("estático: el hook lee con useSyncExternalStore (foto del servidor null) y su efecto no escribe hasta haber leído", () => {
    const s = readFileSync(path.join(process.cwd(), "src/components/layout/menu-plegado.ts"), "utf8");
    expect(s).toMatch(/useSyncExternalStore\(\s*almacen\.suscribir,\s*\(\) => almacen\.leer\(clave\),\s*\(\) => null\s*\)/);
    expect(s).toMatch(/useEffect\(\(\) => \{\s*if \(!leido \|\| plegadoAMano\) return;/);
    expect(s).toMatch(/function alternar\([^)]*\) \{[^}]*if \(!leido\) return;/);
    // Toda llamada a localStorage va dentro de un try. Desde UX 7 (§3.3.2) el acceso vive en `src/lib/almacen-local.ts` y el menú lo envuelve
    // sin tocar `localStorage` por su cuenta: el mismo invariante, comprobado donde está el código.
    expect(s.match(/\.(getItem|setItem)\(/g)).toBeNull();
    expect(s).toMatch(/crearAlmacenLocal\(obtener\)/);
    const local = readFileSync(path.join(process.cwd(), "src/lib/almacen-local.ts"), "utf8");
    expect(local.match(/\.(getItem|setItem)\(/g)).toHaveLength(2);
    expect(local).toMatch(/try \{\s*return obtener\(\)\?\.getItem\(clave\)/);
    expect(local).toMatch(/try \{\s*obtener\(\)\?\.setItem\(clave, texto\)/);
  });
});

describe("R-12: render del menú (§5.4)", () => {
  const render = (rol: Rol, pathname = "/", busqueda = "") => {
    nav.pathname = pathname;
    nav.busqueda = busqueda;
    return renderToStaticMarkup(createElement(Sidebar, { perfil: perfil(`p-${rol}`, rol), abierto: false, onCerrar: () => {} }));
  };

  for (const rol of ROLES) {
    it(`${rol}: cada bloque plegable tiene un botón con aria-expanded y aria-controls hacia una lista existente; plegada, la lista lleva inert (UX 8: se anima la altura en vez de quitarla)`, () => {
      const h = render(rol);
      const botones = [...h.matchAll(/<button type="button" aria-expanded="(true|false)" aria-controls="(menu-bloque-[a-z]+)"/g)];
      const plegables = menuDe(rol).filter((b) => b.plegable);
      expect(botones.map((m) => m[2])).toEqual(plegables.map((b) => `menu-bloque-${b.id}`));
      const abiertos = estadoMenu(rol, {}, bloqueDeRuta(rol, "/"));
      for (const [, expandido, id] of botones) {
        const bloque = id.replace("menu-bloque-", "") as keyof typeof abiertos;
        expect(expandido, id).toBe(String(abiertos[bloque]));
        const lista = h.match(new RegExp(`<div id="${id}"([^>]*)>`));
        expect(lista, id).not.toBeNull();
        expect(lista![1].includes('inert=""'), id).toBe(!abiertos[bloque]);
        expect(lista![1].includes("grid-rows-[0fr]"), id).toBe(!abiertos[bloque]);
        expect(lista![1]).not.toContain('hidden=""');
      }
      // Sin encabezados en el menú, y General (Inicio) sin botón.
      expect(h).not.toMatch(/<h[1-6][\s>]/);
      expect(h).not.toContain("menu-bloque-general");
      expect(h).not.toContain("Migración del prototipo");
    });
  }

  it("el título va en un span con id, icono y chevrón son SVG aria-hidden y el bloque plegado muestra su número de entradas", () => {
    const h = render("admin");
    // UX 8: icono del bloque, título, número de entradas (con «entradas» solo para el lector) y chevrón girado a la derecha.
    expect(botonDe(h, "maestros")).toMatch(
      /<svg aria-hidden="true"[^>]*>.*?<\/svg><span id="menu-titulo-maestros">Maestros<\/span><span[^>]*>8<span class="sr-only"> entradas<\/span><\/span><svg aria-hidden="true"[^>]*-rotate-90[^>]*>/
    );
    expect(botonDe(h, "administracion")).toContain('>3<span class="sr-only"> entradas</span>');
    // Abierto: sin número y el chevrón sin girar.
    expect(botonDe(h, "compras")).toMatch(/<span id="menu-titulo-compras">Compras<\/span><svg aria-hidden="true"(?![^>]*-rotate-90)[^>]*>.*?<\/svg><\/button>/);
    expect(botonDe(h, "compras")).toContain("tactil:min-h-11");
    expect(botonDe(h, "compras")).toContain("focus-visible:outline-marca");
  });

  it("subtítulos como <p> con id y cada lista etiquetada por su subtítulo o por el título del bloque", () => {
    const h = render("planner");
    for (const s of ["decidir", "proyeccion", "datos"]) {
      expect(h).toMatch(new RegExp(`<p id="menu-grupo-planificacion-${s}"[^>]*>`));
      expect(h).toContain(`aria-labelledby="menu-grupo-planificacion-${s}"`);
    }
    expect(h).toContain('aria-labelledby="menu-titulo-compras"');
    const c = render("comprador");
    expect(c).not.toContain("menu-grupo-maestros-consulta");
    expect(c).toContain('aria-labelledby="menu-titulo-maestros"');
  });

  it("la entrada activa lleva aria-current y su bloque está abierto aunque por defecto no lo esté", () => {
    const h = render("admin", "/maestros/tiendas");
    expect(h).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/maestros\/tiendas"[^>]*>Tiendas y aperturas<\/a>/);
    expect(h.match(/aria-current="page"/g)).toHaveLength(1);
    expect(botonDe(h, "maestros")).toContain('aria-expanded="true"');
    const curvas = render("planner", "/planificacion/curvas-estacionalidad", "pestana=genero-mundo");
    expect(curvas).toMatch(/<a[^>]*aria-current="page"[^>]*>Crecimiento por género y mundo<\/a>/);
    expect(curvas.match(/aria-current="page"/g)).toHaveLength(1);
  });

  it("en la migración del prototipo nada queda marcado ni se despliega fuera del defecto", () => {
    const h = render("admin", "/administracion/mesa-importar");
    expect(h).not.toContain('aria-current="page"');
    expect(botonDe(h, "administracion")).toContain('aria-expanded="false"');
  });
});

describe("R-5 (parte del menú, T9): las entradas de Huecos, Flujo y Registro llevan los filtros compartidos validados", () => {
  const G = "11111111-1111-4111-8111-111111111111";
  const M = "33333333-3333-4333-8333-333333333333";
  const L = "55555555-5555-4555-8555-555555555555";
  const A = "77777777-7777-4777-8777-777777777777";
  const LLENA = `mio=1&genero=${G}&mundo=${M}&linea=${L}&agrupacion=${A}&estado=falta&solo=falta&meses=12&q=x&orden=saldo&dir=asc&gml=${L}&compra=${A}&viaje=todos&marca=${A}&pestana=conciliacion`;
  const render = (rol: Rol, pathname: string, busqueda = "") => {
    nav.pathname = pathname;
    nav.busqueda = busqueda;
    return renderToStaticMarkup(createElement(Sidebar, { perfil: perfil(`p-${rol}`, rol), abierto: false, onCerrar: () => {} }));
  };
  /** `href` (sin escapar) y `aria-current` de cada enlace del menú, por etiqueta. */
  const enlaces = (html: string) =>
    new Map(
      [...html.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map((m) => [
        m[2],
        { href: (m[1].match(/href="([^"]*)"/)?.[1] ?? "").replaceAll("&amp;", "&"), actual: m[1].includes('aria-current="page"') },
      ])
    );
  const COMPARTIDOS_FLUJO = `mio=1&genero=${G}&mundo=${M}&linea=${L}&agrupacion=${A}`;
  const COMPARTIDOS_REGISTRO = `mio=1&genero=${G}&mundo=${M}&linea=${L}`;

  for (const rol of ROLES) {
    it(`${rol}: en Huecos, Flujo y Registro llevan los compartidos (agrupación solo entre Huecos y Flujo) y la pantalla actual va limpia`, () => {
      const huecos = enlaces(render(rol, "/compras", LLENA));
      expect(huecos.get("Huecos")).toEqual({ href: "/compras", actual: true });
      expect(huecos.get("Flujo mensual")).toEqual({ href: `/compras/flujo?${COMPARTIDOS_FLUJO}`, actual: false });
      expect(huecos.get("Registro de compras")).toEqual({ href: `/compras/registro?${COMPARTIDOS_REGISTRO}`, actual: false });

      const flujo = enlaces(render(rol, "/compras/flujo", LLENA));
      expect(flujo.get("Flujo mensual")).toEqual({ href: "/compras/flujo", actual: true });
      expect(flujo.get("Huecos")).toEqual({ href: `/compras?${COMPARTIDOS_FLUJO}`, actual: false });
      expect(flujo.get("Registro de compras")?.href).toBe(`/compras/registro?${COMPARTIDOS_REGISTRO}`);

      const registro = enlaces(render(rol, "/compras/registro", LLENA));
      expect(registro.get("Registro de compras")).toEqual({ href: "/compras/registro", actual: true });
      expect(registro.get("Huecos")?.href).toBe(`/compras?${COMPARTIDOS_REGISTRO}`);
      expect(registro.get("Flujo mensual")?.href).toBe(`/compras/flujo?${COMPARTIDOS_REGISTRO}`);

      // Necesidades de compra (08l): como Huecos y Flujo, con la agrupación; nada propio entra ni sale.
      expect(huecos.get("Necesidades de compra")).toEqual({ href: `/compras/necesidades?${COMPARTIDOS_FLUJO}`, actual: false });
      expect(flujo.get("Necesidades de compra")?.href).toBe(`/compras/necesidades?${COMPARTIDOS_FLUJO}`);
      expect(registro.get("Necesidades de compra")?.href).toBe(`/compras/necesidades?${COMPARTIDOS_REGISTRO}`);
      const necesidades = enlaces(render(rol, "/compras/necesidades", `${LLENA}&objetivo=7&min_llegada=100&grupo=mujer`));
      expect(necesidades.get("Necesidades de compra")).toEqual({ href: "/compras/necesidades", actual: true });
      expect(necesidades.get("Huecos")?.href).toBe(`/compras?${COMPARTIDOS_FLUJO}`);
      expect(necesidades.get("Flujo mensual")?.href).toBe(`/compras/flujo?${COMPARTIDOS_FLUJO}`);
      expect(necesidades.get("Registro de compras")?.href).toBe(`/compras/registro?${COMPARTIDOS_REGISTRO}`);

      // El resto de entradas no cambia, y nunca viaja la señal ni nada propio.
      for (const mapa of [huecos, flujo, registro, necesidades]) {
        for (const [etiqueta, { href }] of mapa) {
          const consulta = new URLSearchParams(href.split("?")[1] ?? "");
          for (const k of consulta.keys()) expect(["mio", "genero", "mundo", "linea", "agrupacion", "pestana"], `${etiqueta}: ${k}`).toContain(k);
          if (!["Huecos", "Flujo mensual", "Registro de compras", "Necesidades de compra"].includes(etiqueta)) {
            const l = NAV_SECTIONS.flatMap((x) => x.links).find((x) => x.label === etiqueta)!;
            expect(href, etiqueta).toBe(l.pestana ? `${l.href}?pestana=${l.pestana}` : l.href);
          }
        }
      }
    });
  }

  it("con valores no validados en la URL (id que no es UUID, mio=2, texto con & o /) no copia nada", () => {
    const sucia = `genero=hombre&mundo=${encodeURIComponent("a&b/c")}&linea=${encodeURIComponent(`${L}/x`)}&agrupacion=${A.slice(0, 30)}&mio=2`;
    for (const desde of ["/compras", "/compras/flujo", "/compras/registro"]) {
      const h = render("comprador", desde, sucia);
      const e = enlaces(h);
      expect(e.get("Huecos")?.href, desde).toBe("/compras");
      expect(e.get("Flujo mensual")?.href, desde).toBe("/compras/flujo");
      expect(e.get("Registro de compras")?.href, desde).toBe("/compras/registro");
      expect(h, desde).not.toContain("hombre");
      expect(h, desde).not.toMatch(/a%26b|a&amp;b/);
    }
    // Copia lo válido y suelta lo inválido, campo a campo.
    const mixta = enlaces(render("comprador", "/compras", `genero=${G}&mundo=no-es-uuid&mio=2`));
    expect(mixta.get("Flujo mensual")?.href).toBe(`/compras/flujo?genero=${G}`);
  });

  it("fuera de las tres pantallas los enlaces son los de siempre, aunque la URL traiga filtros", () => {
    for (const desde of ["/", "/compras/embarques", "/compras/proveedores", "/maestros/arbol", "/compras/flujo/otra"]) {
      const e = enlaces(render("admin", desde, LLENA));
      expect(e.get("Huecos")?.href, desde).toBe("/compras");
      expect(e.get("Flujo mensual")?.href, desde).toBe("/compras/flujo");
      expect(e.get("Registro de compras")?.href, desde).toBe("/compras/registro");
    }
  });

  it("aria-current y el bloque abierto no cambian con o sin filtros", () => {
    for (const desde of ["/compras", "/compras/flujo", "/compras/registro"]) {
      const limpio = render("comprador", desde);
      const conFiltros = render("comprador", desde, LLENA);
      const actuales = (h: string) => [...enlaces(h)].filter(([, v]) => v.actual).map(([k]) => k);
      expect(actuales(conFiltros), desde).toEqual(actuales(limpio));
      expect(actuales(conFiltros), desde).toHaveLength(1);
      expect(botonDe(conFiltros, "compras"), desde).toContain('aria-expanded="true"');
    }
  });
});

describe("§5.3: la pestaña solo cuenta como navegación del menú en curvas (arreglo de QA del bloque A)", () => {
  it("navegacionDelMenu: en la Mesa y en el Flujo la pestaña no cambia la clave; en curvas sí, también el `gm`", () => {
    expect(navegacionDelMenu("/planificacion/mesa", "laminas")).toBe(navegacionDelMenu("/planificacion/mesa", null));
    expect(navegacionDelMenu("/planificacion/mesa", null, true)).toBe("/planificacion/mesa");
    expect(navegacionDelMenu("/compras/flujo", "conciliacion")).toBe(navegacionDelMenu("/compras/flujo", null));
    const curvas = "/planificacion/curvas-estacionalidad";
    expect(navegacionDelMenu(curvas, "genero-mundo")).not.toBe(navegacionDelMenu(curvas, null));
    expect(navegacionDelMenu(curvas, null, true)).not.toBe(navegacionDelMenu(curvas, null));
    expect(navegacionDelMenu("/planificacion/mesa")).not.toBe(navegacionDelMenu("/compras"));
  });
});

function perfil(id: string, rol: Rol): PerfilCliente {
  return { id, email: `${id}@ejemplo.test`, nombre: id, rol };
}

/** El `<button>` del título de un bloque, de la apertura al cierre. */
function botonDe(html: string, bloque: string): string {
  const m = html.match(new RegExp(`<button type="button"[^>]*aria-controls="menu-bloque-${bloque}"[^>]*>.*?</button>`));
  if (!m) throw new Error(`sin botón para ${bloque}`);
  return m[0];
}

/** `localStorage` de mentira que anota el orden de las llamadas. */
function almacenFalso(datos: Map<string, string>, llamadas: string[]) {
  const storage = {
    getItem: (k: string) => {
      llamadas.push("getItem");
      return datos.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      llamadas.push("setItem");
      datos.set(k, v);
    },
  } as unknown as Storage;
  return { storage };
}
