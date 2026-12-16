import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ListaTarjetas } from "../src/components/compras/agrupadores/lista-tarjetas";
import { MiniLineaTiempo } from "../src/components/compras/agrupadores/mini-linea-tiempo";
import { PorIngresar } from "../src/components/compras/agrupadores/por-ingresar";
import { LeyendaColorMes, TarjetaEmbarque, TarjetaSinEmbarque } from "../src/components/compras/agrupadores/tarjeta-embarque";
import { colorDeMes, colorMesEmbarque, mesClaveEntraAlStock, mesEntraAlStock, puntosMiniLinea, TEXTO_LEYENDA_COLOR_MES } from "../src/components/compras/agrupadores/vista-tarjetas";
import type { EmbarqueApi, IngresoEmbarqueApi, SinEmbarqueApi } from "../src/lib/compras/agrupadores/tipos-api";
import { embarqueApi261101, embarqueDetalleApi261101, EMBARQUE_AGR } from "./agrupadores.fixture";

/**
 * UX 12 · color por mes de ingreso al stock en las tarjetas de embarques (pedido de Javier con maqueta): la función pura del índice, la
 * paleta de globals.css con su contraste, la banda y `data-color-mes` en la tarjeta, la leyenda sobre la rejilla y que el detalle y
 * «Por cerrar» siguen como estaban. Render estático, sin red ni navegador.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const HOY = "2026-12-04";
const ingreso = (op: Partial<IngresoEmbarqueApi> = {}): IngresoEmbarqueApi => ({ ...embarqueApi261101().ingreso, ...op });
const embarque = (op: Partial<EmbarqueApi> = {}, ing: Partial<IngresoEmbarqueApi> = {}): EmbarqueApi => ({ ...embarqueApi261101(), ...op, ingreso: ingreso(ing) });

describe("colorDeMes: (año·12 + mes − 1) mod 5, de 1 a 5", () => {
  it("dos meses consecutivos nunca comparten color, a lo largo de varios años", () => {
    const meses: string[] = [];
    for (let a = 2024; a <= 2030; a++) for (let m = 1; m <= 12; m++) meses.push(`${a}-${String(m).padStart(2, "0")}`);
    for (let i = 1; i < meses.length; i++) expect(colorDeMes(meses[i]), `${meses[i - 1]} → ${meses[i]}`).not.toBe(colorDeMes(meses[i - 1]));
    // Usa los cinco colores en secuencia y vuelve a empezar al sexto mes.
    expect(meses.slice(0, 5).map(colorDeMes).sort()).toEqual(["1", "2", "3", "4", "5"]);
    expect(colorDeMes(meses[5])).toBe(colorDeMes(meses[0]));
  });

  it("dic → ene cambia de color (la cuenta sigue de un año al otro)", () => {
    for (const a of [2025, 2026, 2027, 2028]) expect(colorDeMes(`${a + 1}-01`), String(a)).not.toBe(colorDeMes(`${a}-12`));
    expect(colorDeMes("2026-12")).toBe("4");
    expect(colorDeMes("2027-01")).toBe("5");
  });

  it("el mismo mes da siempre el mismo color (con o sin día) y dic-2026 cae en el azul de la marca (`--mes-4`), como en la maqueta", () => {
    expect(colorDeMes("2027-03")).toBe(colorDeMes("2027-03"));
    expect(colorDeMes("2027-03-15")).toBe(colorDeMes("2027-03"));
    expect(colorDeMes("2026-12")).toBe("4");
  });

  it("sin mes (o un mes que no existe): neutro", () => {
    for (const m of [null, undefined, "", "2027", "2027-13", "2027-00", "mar-2027"]) expect(colorDeMes(m), String(m)).toBe("neutro");
  });

  it("el color del embarque es el de «Entra al stock» (primer mes con pendiente o la llegada); cancelado o sin mes, neutro", () => {
    const conPendiente = embarque({ periodo_llegada: "2027-02" }, { primer_mes: "2027-03" });
    expect(mesClaveEntraAlStock(conPendiente)).toBe("2027-03");
    expect(mesEntraAlStock(conPendiente)).toBe("mar-2027");
    expect(colorMesEmbarque(conPendiente)).toBe(colorDeMes("2027-03"));
    const sinPendiente = embarque({ periodo_llegada: "2027-05" }, { primer_mes: null, por_ingresar: 0 });
    expect(colorMesEmbarque(sinPendiente)).toBe(colorDeMes("2027-05"));
    expect(colorMesEmbarque(embarque({ estado: "cancelado", periodo_llegada: "2027-05" }, { estado: "cancelado", primer_mes: null }))).toBe("neutro");
    const sinMes = embarque({ periodo_llegada: "" }, { primer_mes: null });
    expect(colorMesEmbarque(sinMes)).toBe("neutro");
    expect(mesEntraAlStock(sinMes)).toBe("—");
  });
});

describe("la paleta en globals.css", () => {
  const CSS = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
  const raiz = CSS.match(/:root \{([^}]*)\}/)![1];
  const hex = (nombre: string) => {
    const v = raiz.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6});`));
    if (!v) throw new Error(`falta --${nombre}`);
    return v[1];
  };
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  it.each(["1", "2", "3", "4", "5"])("mes-%s: el blanco encima ≥ 4,5:1; la tinta y la tinta suave sobre su tinte ≥ 4,5:1", (n) => {
    expect(contraste("#ffffff", hex(`mes-${n}`))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(hex("tinta"), hex(`mes-${n}-suave`))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(hex("tinta-suave"), hex(`mes-${n}-suave`))).toBeGreaterThanOrEqual(4.5);
  });

  it("cinco colores distintos, ni el rojo de quiebre o alerta ni el ámbar de aviso; el neutro lleva el título en tinta", () => {
    const colores = ["1", "2", "3", "4", "5"].map((n) => hex(`mes-${n}`).toLowerCase());
    expect(new Set(colores).size).toBe(5);
    for (const t of ["quiebre", "alerta", "aviso"]) expect(colores).not.toContain(hex(t).toLowerCase());
    expect(contraste(hex("tinta"), hex("mes-neutro"))).toBeGreaterThanOrEqual(4.5);
    // Expuestos a Tailwind y con el color vigente de la tarjeta por `data-color-mes`.
    for (const n of ["1", "2", "3", "4", "5", "neutro"]) {
      expect(CSS).toContain(`--color-mes-${n}: var(--mes-${n});`);
      expect(CSS).toContain(`--color-mes-${n}-suave: var(--mes-${n}-suave);`);
      expect(CSS).toContain(`[data-color-mes="${n}"] {`);
    }
    for (const t of ["mes", "mes-suave", "mes-banda", "mes-tinta"]) expect(CSS).toContain(`--color-${t}: var(--${t});`);
  });
});

describe("la tarjeta con la banda del mes", () => {
  const dic = embarque({ codigo: "260701", nombre: "Close out 2", periodo_llegada: "2026-12" }, { primer_mes: "2026-12", estado: "retrasado", en_cd_desde: "2026-07-07" });

  it("banda arriba con el ícono de caja y el título-enlace; `data-color-mes` del mes de «Entra al stock»", () => {
    const h = html(createElement(TarjetaEmbarque, { embarque: dic, href: "/compras/agrupadores?embarque=x", hoy: HOY }));
    expect(h).toMatch(/^<div [^>]*data-embarque="260701"[^>]*data-color-mes="4"/);
    expect(h).toContain("@container");
    const banda = /<header [^>]*data-banda-mes=""[^>]*>([\s\S]*?)<\/header>/.exec(h);
    expect(banda).not.toBeNull();
    expect(banda![0]).toContain("bg-mes-banda");
    expect(banda![0]).toContain("text-mes-tinta");
    expect(banda![1]).toContain('data-icono="caja"');
    expect(banda![1]).toMatch(/<a [^>]*after:absolute after:inset-0[^>]*href="\/compras\/agrupadores\?embarque=x"[^>]*>260701 · Close out 2<\/a>/);
    // El foco del título se ve sobre el color (contorno en la tinta de la banda) y la tarjeta lleva anillo al pasar el foco por dentro.
    expect(banda![1]).toContain("focus-visible:outline-mes-tinta");
    expect(h).toContain("focus-within:ring-mes");
    expect(h).toContain("hover:shadow-md");
    // La insignia va debajo de la banda, en el cuerpo, tal como es hoy.
    expect(banda![1]).not.toContain("data-estado-tarjeta");
    expect(h.indexOf('data-estado-tarjeta="retrasado"')).toBeGreaterThan(h.indexOf("</header>"));
    expect(h).toContain("Retrasado · en CD desde 07-jul-26");
  });

  it("cifras en recuadros tintados con calendario y cubos; desglose con calendario y etiqueta; pie gris con ícono de información", () => {
    const h = html(createElement(TarjetaEmbarque, { embarque: dic, href: "/x", hoy: HOY }));
    expect(h.match(/rounded-lg bg-mes-suave/g)).toHaveLength(2);
    for (const i of ["calendario", "cubos", "etiqueta", "info"]) expect(h, i).toContain(`data-icono="${i}"`);
    expect(h).toContain("@min-[460px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]");
    expect(h).toContain("@min-[460px]:divide-x");
    expect(h).toMatch(/<footer [^>]*bg-neutro-suave[^>]*>[\s\S]*Sin validar/);
    // Todos los íconos son decorativos.
    expect(h.match(/<svg /g)!.length).toBe(h.match(/<svg aria-hidden="true"/g)!.length);
    // Las cifras siguen siendo una lista de definiciones válida: el ícono va dentro del <dt>.
    expect(h).toMatch(/<dt [^>]*><span [^>]*><svg [^>]*data-icono="calendario"/);
  });

  it("la mini línea: puntos y tramo cumplido en el color del mes, Stock en una pastilla tintada; el texto para lectores intacto", () => {
    const h = html(createElement(MiniLineaTiempo, { puntos: puntosMiniLinea(embarqueDetalleApi261101(), "2026-11-06") }));
    expect(h).toContain("border-mes");
    expect(h).toContain("ring-mes/30");
    expect(h).toMatch(/data-pastilla-stock=""/);
    expect(h).toMatch(/class="mt-1 flex w-full flex-col items-center rounded-md bg-mes-suave py-0.5" data-pastilla-stock=""><span [^>]*>Stock<\/span>/);
    expect(h.match(/class="sr-only"/g)).toHaveLength(5);
    // Con puntos cumplidos hay tramo en color; sin ninguno, solo la raya gris.
    const todosHuecos = puntosMiniLinea(embarqueDetalleApi261101(), "2026-11-06").map((p) => ({ ...p, forma: p.forma === "lleno" ? ("hueco" as const) : p.forma }));
    expect(html(createElement(MiniLineaTiempo, { puntos: todosHuecos }))).not.toContain("data-tramo-cumplido");
  });

  it("cancelado: banda neutra y el título tachado; sin mes: neutra", () => {
    const c = html(createElement(TarjetaEmbarque, { embarque: embarque({ estado: "cancelado", codigo: "261199", periodo_llegada: "2026-10" }, { estado: "cancelado", primer_mes: null, por_ingresar: 0, por_mes: [] }), href: "/x", hoy: HOY }));
    expect(c).toContain('data-color-mes="neutro"');
    expect(c).toMatch(/<h3 class="[^"]*line-through/);
    expect(html(createElement(TarjetaEmbarque, { embarque: embarque({ periodo_llegada: "" }, { primer_mes: null }), href: "/x", hoy: HOY }))).toContain('data-color-mes="neutro"');
  });

  it("«Sin embarque»: sin color de mes, borde punteado y su ícono", () => {
    const sinEmb: SinEmbarqueApi = { por_ingresar: 150, compras: 4, por_mes: [{ mes: "2026-11", unidades: 150 }], compras_vencidas: 0, unidades_vencidas: 0 };
    const s = html(createElement(TarjetaSinEmbarque, { sinEmbarque: sinEmb, href: "/s" }));
    expect(s).not.toContain("data-color-mes");
    expect(s).not.toContain("bg-mes");
    expect(s).toContain("border-dashed");
    expect(s).toContain('data-icono="caja"');
  });
});

describe("la leyenda y las otras vistas", () => {
  it("la lista de Embarques lleva la leyenda sobre la rejilla; vacía o cargando, no", () => {
    const e1 = embarque({ periodo_llegada: "2026-12" }, { primer_mes: "2026-12" });
    const e2 = embarque({ id: EMBARQUE_AGR.e261201, codigo: "270101", periodo_llegada: "2027-01" }, { primer_mes: "2027-01" });
    const h = html(createElement(ListaTarjetas, { embarques: [e1, e2], enlace: (e: EmbarqueApi) => `/e/${e.id}`, hrefSinEmbarque: "/s", vacio: { titulo: "x" }, hoy: HOY }));
    expect(TEXTO_LEYENDA_COLOR_MES).toBe("El color de cada tarjeta indica el mes en que entra al stock.");
    expect(h).toContain(TEXTO_LEYENDA_COLOR_MES);
    expect(h.indexOf("data-leyenda-color-mes")).toBeLessThan(h.indexOf('aria-label="Embarques"'));
    expect(h).toContain('data-color-mes="4"');
    expect(h).toContain('data-color-mes="5"');
    expect(html(createElement(ListaTarjetas, { embarques: [], enlace: () => "/x", hrefSinEmbarque: "/s", vacio: { titulo: "x" }, hoy: HOY }))).not.toContain("data-leyenda-color-mes");
    expect(html(createElement(ListaTarjetas, { embarques: [], enlace: () => "/x", hrefSinEmbarque: "/s", vacio: { titulo: "x" }, cargando: true }))).not.toContain("data-leyenda-color-mes");
    // La muestra de colores es decorativa: el texto lo dice todo.
    expect(html(createElement(LeyendaColorMes))).toMatch(/<span aria-hidden="true" class="inline-flex gap-0.5">/);
  });

  it("el bloque «Por ingresar» del detalle conserva sus cifras sin el estilo de la tarjeta", () => {
    const h = html(createElement(PorIngresar, { embarque: embarqueDetalleApi261101() }));
    for (const t of ["Entra al stock", "Por ingresar"]) expect(h, t).toContain(t);
    expect(h).not.toContain("bg-mes");
    expect(h).not.toContain("data-icono");
  });

  it("«Por cerrar» pinta su leyenda y usa la misma tarjeta (con el pie)", () => {
    const panel = readFileSync(path.join(process.cwd(), "src/components/compras/agrupadores/panel-por-cerrar.tsx"), "utf8");
    expect(panel).toContain("<LeyendaColorMes");
    expect(panel).toContain("<TarjetaEmbarque");
    const h = html(createElement(TarjetaEmbarque, { embarque: embarque(), href: "/e", hoy: HOY, pie: createElement("button", { type: "button" }, "Cerrar") }));
    expect(h).toMatch(/<div class="relative z-10 -mx-4 -mb-4[^"]*"><button type="button">Cerrar<\/button><\/div>/);
  });
});

describe("UX 12 · QA: los recuadros y la mini línea no tapan el enlace de la tarjeta", () => {
  const fuente = (f: string) => readFileSync(path.resolve(__dirname, "..", "src", "components", "compras", "agrupadores", f), "utf8");
  it("el recuadro de cifra y la mini línea, ambos `relative`, llevan `pointer-events-none`", () => {
    expect(fuente("tarjeta-embarque.tsx")).toContain('className="pointer-events-none relative min-w-0 rounded-lg bg-mes-suave');
    expect(fuente("mini-linea-tiempo.tsx")).toContain('<div className="pointer-events-none relative">');
  });
  it("«Por cerrar» tiene su h2 oculto antes de los h3 de las tarjetas", () => {
    expect(fuente("panel-por-cerrar.tsx")).toContain('<h2 className="sr-only">Llegadas por cerrar</h2>');
  });
});
