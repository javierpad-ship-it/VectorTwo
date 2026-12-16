import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TablaCompras, TablaEntregasSinEmbarque } from "../src/components/compras/agrupadores/tablas-sin-agrupador";
import { sinAgrupadorApi } from "./agrupadores.fixture";

/** Pedido de Javier (2026-12-16): en «Sin agrupador» poder marcar de una vez todo lo filtrado para asignarlo a un embarque. */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};

describe("marcar todo lo filtrado en las tablas de Sin agrupador", () => {
  it("con onMarcarTodas, el encabezado de entregas lleva una casilla que marca todas las filas que se ven", () => {
    const d = sinAgrupadorApi();
    const n = d.entregas.length;
    expect(n).toBeGreaterThan(0);
    const h = html(createElement(TablaEntregasSinEmbarque, { entregas: d.entregas, seleccion: new Set<string>(), onAlternar: noop, onMarcarTodas: noop }));
    expect(h).toContain(`aria-label="Marcar todas las entregas filtradas (${n})"`);
  });

  it("con todas marcadas, la casilla del encabezado sale marcada y ofrece desmarcar", () => {
    const d = sinAgrupadorApi();
    const todas = new Set(d.entregas.map((e) => e.entrega_id));
    const h = html(createElement(TablaEntregasSinEmbarque, { entregas: d.entregas, seleccion: todas, onAlternar: noop, onMarcarTodas: noop }));
    expect(h).toContain(`aria-label="Desmarcar todas las entregas filtradas (${d.entregas.length})"`);
  });

  it("sin onMarcarTodas no cambia nada: el título «Seleccionar» queda oculto y no hay casilla en el encabezado", () => {
    const d = sinAgrupadorApi();
    const h = html(createElement(TablaEntregasSinEmbarque, { entregas: d.entregas, seleccion: new Set<string>(), onAlternar: noop }));
    expect(h).not.toContain("filtradas");
    expect(h).toContain('<span class="sr-only">Seleccionar</span>');
  });

  it("la tabla de compras también la lleva, y sin filas no muestra casilla", () => {
    const d = sinAgrupadorApi();
    const h = html(createElement(TablaCompras, { compras: d.compras_sin_viaje, seleccion: new Set<string>(), onAlternar: noop, onMarcarTodas: noop }));
    expect(h).toContain(`aria-label="Marcar todas las compras filtradas (${d.compras_sin_viaje.length})"`);
    const vacia = html(createElement(TablaCompras, { compras: [], seleccion: new Set<string>(), onAlternar: noop, onMarcarTodas: noop }));
    expect(vacia).not.toContain("filtradas");
  });
});
