import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AsignableApi, OpcionViajeApi } from "../src/lib/compras/agrupadores/tipos-api";
import { DialogoComprasViaje } from "../src/components/compras/agrupadores/dialogo-compras-viaje";
import { ModalEmbarque } from "../src/components/compras/agrupadores/modal-embarque";
import { TITULO_NUEVO_VIAJE } from "../src/components/compras/agrupadores/use-alta-viaje";
import { conViajesCreados } from "../src/components/compras/agrupadores/vista-agrupadores";
import { DialogoViajeCompra } from "../src/components/compras/dialogo-viaje-compra";
import { CamposCabecera } from "../src/components/compras/formulario-cabecera";
import { NuevaCompra } from "../src/components/compras/nueva-compra";
import { cabeceraVacia } from "../src/components/compras/vista-captura";
import { COMPRA_AGR, embarqueApi261101, PERFIL_AGR, sinAgrupadorApi, VIAJE_AGR, viajeApi261001 } from "./agrupadores.fixture";
import { catalogoCaptura } from "./compras.captura.pantalla.fixture";
import { PROVEEDOR } from "./compras.fixture";

/**
 * «Nuevo viaje» junto a los selectores de viaje (pedido de Javier del 2026-12-11: «no se pueden crear viajes»): en el formulario de embarque
 * (también el que se abre desde «Asignar a embarque → Nuevo embarque»), en «Asignar a viaje», en el viaje de una compra y en la cabecera de
 * la compra nueva. El formulario de viaje no se abre solo y se pinta como hermano del formulario de fondo, nunca dentro de su `<form>`.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");

const asignables: AsignableApi[] = [{ perfil_id: PERFIL_AGR.c1, nombre: "Comprador C1", email: "c1@ejemplo.com", rol: "comprador" }];
const viajes: OpcionViajeApi[] = [{ id: VIAJE_AGR.v261001, codigo: "261001", nombre: "Feria Sur · oct-2026", estado: "abierto", fecha_inicio: "2026-10-05" }];

/** El botón «Nuevo viaje» (secundario, con su título); `deshabilitado` exige o prohíbe `disabled`. */
const boton = (deshabilitado: boolean) =>
  new RegExp(`<button type="button" class="[^"]*border-borde[^"]*"${deshabilitado ? ' disabled=""' : ""} title="${TITULO_NUEVO_VIAJE}">Nuevo viaje</button>`);
const veces = (h: string, t: string) => h.split(t).length - 1;

/** El formulario de viaje no está pintado: ni su botón «Crear viaje» ni un segundo `<form>`. */
function sinFormularioDeViaje(h: string, formularios = 1) {
  expect(h).not.toContain("Crear viaje");
  expect(h).not.toContain("Elige un responsable");
  expect(veces(h, "<form")).toBe(formularios);
}

describe("«Nuevo viaje» junto a los selectores de viaje", () => {
  it("formulario de embarque (crear): el botón va junto al viaje y el formulario de viaje no se abre solo", () => {
    const h = html(createElement(ModalEmbarque, { embarque: null, viajes, asignables, perfilId: PERFIL_AGR.c1, puertos: [], codigosExistentes: [], viajeInicial: VIAJE_AGR.v261001, onCerrar: noop, onGuardado: noop }));
    expect(h).toMatch(boton(false));
    expect(veces(h, "Nuevo viaje")).toBe(1);
    // El selector sigue con el viaje inicial y la pista debajo.
    expect(h).toContain(`<option value="${VIAJE_AGR.v261001}" selected="">261001 · Feria Sur · oct-2026</option>`);
    expect(h).toContain("Los viajes cerrados aparecen al final.");
    sinFormularioDeViaje(h);
  });

  it("formulario de embarque (editar): también está; un embarque local no lleva viaje y el botón queda deshabilitado", () => {
    const e = embarqueApi261101();
    expect(html(createElement(ModalEmbarque, { embarque: e, viajes, asignables, perfilId: PERFIL_AGR.c1, puertos: [], codigosExistentes: [], onCerrar: noop, onGuardado: noop }))).toMatch(boton(false));
    const local = html(createElement(ModalEmbarque, { embarque: { ...e, tipo: "local", viaje: null }, viajes, asignables, perfilId: PERFIL_AGR.c1, puertos: [], codigosExistentes: [], onCerrar: noop, onGuardado: noop }));
    expect(local).toMatch(boton(true));
    expect(local).toContain("Un embarque local no lleva viaje.");
  });

  it("asignar compras a un viaje: el botón solo al elegir el viaje; al agregar o quitar el viaje ya está elegido", () => {
    const sin = sinAgrupadorApi().compras_sin_viaje;
    const a = html(createElement(DialogoComprasViaje, { modo: { tipo: "asignar", compras: sin, viajes: [viajeApi261001()], asignables, perfilId: PERFIL_AGR.c1 }, onHecho: noop, onCerrar: noop }));
    expect(a).toMatch(boton(false));
    expect(a).toContain("Viaje de destino");
    sinFormularioDeViaje(a);
    const agregar = html(createElement(DialogoComprasViaje, { modo: { tipo: "agregar", viaje: viajeApi261001(), candidatas: sin }, onHecho: noop, onCerrar: noop }));
    expect(agregar).not.toContain("Nuevo viaje");
  });

  it("viaje de una compra: el botón junto al selector y el formulario de viaje cerrado", () => {
    const compra = { id: COMPRA_AGR.c101, numero: "C-000101", revision: 3, viaje: null };
    const h = html(createElement(DialogoViajeCompra, { compra, viajes, asignables, perfilId: PERFIL_AGR.c1, onHecho: noop, onCerrar: noop }));
    expect(h).toMatch(boton(false));
    expect(h).toContain("Hoy la compra no tiene viaje.");
    sinFormularioDeViaje(h);
  });

  it("cabecera de la compra: «Nuevo viaje» solo con `altaViaje` y con el campo Viaje (compra nueva); la edición de la cabecera no lo lleva", () => {
    const props = { valor: cabeceraVacia("2026-12-04", ""), onCambiar: noop, proveedores: [], errores: {}, conOc: true };
    const con = html(createElement(CamposCabecera, { ...props, viajes, altaViaje: { asignables, perfilId: PERFIL_AGR.c1 } }));
    expect(con).toMatch(/<button type="button" class="[^"]*h-11! sm:h-10![^"]*" title="[^"]*">Nuevo viaje<\/button>/);
    expect(con).toContain("Por defecto, el viaje activo.");
    sinFormularioDeViaje(con, 0);
    expect(html(createElement(CamposCabecera, { ...props, viajes }))).not.toContain("Nuevo viaje");
    expect(html(createElement(CamposCabecera, { ...props, viajes: null, altaViaje: { asignables, perfilId: PERFIL_AGR.c1 } }))).not.toContain("Nuevo viaje");
  });

  it("compra nueva: el botón junto al viaje de la cabecera, con el viaje activo elegido", () => {
    const h = html(
      createElement(NuevaCompra, {
        catalogo: catalogoCaptura(),
        proveedores: [{ id: PROVEEDOR.norte, nombre: "Proveedor Norte", moneda: "USD", contacto_compras: true }],
        viajes,
        altaViaje: { asignables, perfilId: PERFIL_AGR.c1 },
        viajeInicial: VIAJE_AGR.v261001,
        hoy: "2026-12-04",
        onCreada: noop,
        onSalir: noop,
      }),
    );
    expect(h).toMatch(/title="[^"]*">Nuevo viaje<\/button>/);
    expect(h).toContain(`<option value="${VIAJE_AGR.v261001}" selected="">261001 · Feria Sur · oct-2026</option>`);
    expect(h).not.toContain("Crear viaje");
  });

  it("el viaje recién creado entra en las opciones sin repetirse cuando el padre ya lo releyó", () => {
    const nuevo: OpcionViajeApi = { id: "b0a30000-0000-4000-8000-0000000000aa", codigo: "261201", nombre: "Nuevo", estado: "abierto", fecha_inicio: "2026-12-01" };
    expect(conViajesCreados(viajes, [nuevo]).map((v) => v.codigo)).toEqual(["261001", "261201"]);
    const releido = { ...nuevo, nombre: "Nuevo (releído)" };
    expect(conViajesCreados([...viajes, releido], [nuevo])).toEqual([...viajes, releido]);
    expect(conViajesCreados(viajes, [])).toEqual(viajes);
  });

  it("el formulario de viaje se pinta como hermano del formulario de fondo, no dentro de su <form>", () => {
    for (const f of ["agrupadores/modal-embarque", "agrupadores/dialogo-compras-viaje", "dialogo-viaje-compra"]) {
      const c = fuente(`src/components/compras/${f}.tsx`);
      expect(c, f).toMatch(/<\/ModalFormulario>\s*\{\/\*[^]*?\*\/\}\s*\{altaViaje\.modal\}\s*<\/>/);
    }
    const cab = fuente("src/components/compras/formulario-cabecera.tsx");
    expect(cab).toMatch(/<\/div>\s*\{alta\.modal\}\s*<\/>/);
    // La edición de la cabecera va dentro de un <form>: no ofrece viaje ni, por tanto, «Nuevo viaje».
    expect(cab).toMatch(/<CamposCabecera [^>]*conOc=\{false\} viajes=\{null\}/);
  });

  it("quien abre los formularios pasa los responsables posibles y su perfil (el responsable propuesto)", () => {
    const registro = fuente("src/app/(app)/compras/registro/registro-panel.tsx");
    expect(registro).toContain("altaViaje={{ asignables: opcionesAgrupadores.datos?.asignables ?? viajes.datos?.asignables ?? [], perfilId, onRecargar: recargarViajes }}");
    expect(veces(registro, "perfilId={perfilId}")).toBeGreaterThanOrEqual(2);
    expect(fuente("src/components/compras/agrupadores/dialogo-asignar.tsx")).toContain("perfilId={perfilId}");
    expect(fuente("src/components/compras/agrupadores/pestana-sin-agrupador.tsx")).toContain("asignables: opciones?.asignables ?? [], perfilId }}");
    expect(fuente("src/app/(app)/compras/agrupadores/agrupadores-panel.tsx")).toContain("perfilId={perfilId}");
  });
});
