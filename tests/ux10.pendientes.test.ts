import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Rol } from "@/lib/auth/roles";

/**
 * UX 10 · M10 (ficha `docs/modulos/ux10-tanda1-diagnostico-diseno.md` §4.12, decisión 502): «Pendientes» de Inicio con «Nueva compra» en la fila
 * del título y «Sin pendientes» solo cuando todas las lecturas terminaron en cero. R13. `useLectura` simulado por ruta (como
 * `tests/cobertura.render.test.ts`).
 */
type Lectura = { datos: unknown; cargando: boolean; error: string | null; codigo: string | null };
const estado = vi.hoisted(() => ({ porRuta: new Map<string, unknown>() }));

vi.mock("@/app/(app)/planificacion/proyeccion/use-proyeccion", async (original) => {
  const real = await original<typeof import("@/app/(app)/planificacion/proyeccion/use-proyeccion")>();
  return {
    ...real,
    useLectura: (ruta: string | null) => {
      const l = (ruta === null ? undefined : estado.porRuta.get(ruta)) as Lectura | undefined;
      return { ...(l ?? { datos: null, cargando: ruta !== null, error: null, codigo: null }), setError: () => {}, recargar: () => Promise.resolve() };
    },
  };
});
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
}));

const { FranjaPendientes, ENLACE_NUEVA_COMPRA } = await import("@/components/inicio/franja-pendientes");
const { URL_RESUMEN_APROBACIONES } = await import("@/lib/compras/use-compras");
const { URL_RESUMEN_LLEGADAS } = await import("@/lib/compras/agrupadores/use-llegadas");
const { URL_RESUMEN_SEGUIMIENTO } = await import("@/components/seguimiento/vista-aviso");
const { urlPendientesMesa } = await import("@/components/mesa/vista-pendientes");

const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];
const listo = (datos: unknown): Lectura => ({ datos, cargando: false, error: null, codigo: null });
const franja = (rol: Rol) => renderToStaticMarkup(createElement(FranjaPendientes, { rol }));
const SIN_PENDIENTES =
  '<p class="text-sm text-tinta-suave group-has-[[data-pendiente]]/pendientes:hidden group-has-[[data-pendiente-estado]]/pendientes:hidden">Sin pendientes</p>';

/** Todas las lecturas terminadas en cero. */
function todoVacio() {
  estado.porRuta.set(URL_RESUMEN_APROBACIONES, listo({ mias: { jpa: 0, sa: 0 }, por_emitir: 0, por_etapa: {} }));
  estado.porRuta.set(URL_RESUMEN_SEGUIMIENTO, listo({ sin_revisar: 0 }));
  estado.porRuta.set(urlPendientesMesa(), listo({ pendientes: 0, laminas: [], proyeccion: null, aviso: null }));
  estado.porRuta.set(URL_RESUMEN_LLEGADAS, listo({ estado: "ok", llegadas: 0, unidades: 0 }));
}

beforeEach(() => {
  estado.porRuta.clear();
});

describe("R13 · «Pendientes»", () => {
  it.each(ROLES)("%s: «Nueva compra» en la fila del `<h2>` y no después de los avisos; la sección lleva `group/pendientes`", (rol) => {
    todoVacio();
    const h = franja(rol);
    expect(h).toMatch(/^<section aria-labelledby="titulo-pendientes" class="group\/pendientes space-y-2">/);
    expect(h).toMatch(
      new RegExp(`<div class="flex items-center justify-between gap-2"><h2 id="titulo-pendientes"[^>]*>Pendientes</h2><a [^>]*href="${ENLACE_NUEVA_COMPRA.replace(/[?]/g, "\\?")}"[^>]*>Nueva compra</a></div>`)
    );
    expect(h.match(/>Nueva compra</g)).toHaveLength(1);
    expect(h.indexOf(">Nueva compra<")).toBeLessThan(h.indexOf("Sin pendientes"));
  });

  it.each(ROLES)("%s: con todo vacío no hay marcas y sí «Sin pendientes» con sus clases", (rol) => {
    todoVacio();
    const h = franja(rol);
    // Sin marcas (solo atributos: las clases de «Sin pendientes» nombran los atributos).
    expect(h).not.toMatch(/\sdata-pendiente(-estado)?="/);
    expect(h).toContain(SIN_PENDIENTES);
  });

  it("con la Mesa cargando, su marca `data-pendiente-estado=\"cargando\"` (y «Sin pendientes» queda oculto por CSS)", () => {
    todoVacio();
    estado.porRuta.delete(urlPendientesMesa());
    const h = franja("planner");
    expect(h.match(/<span hidden="" data-pendiente-estado="cargando"><\/span>/g)).toHaveLength(1);
    expect(h).toContain(SIN_PENDIENTES);
  });

  it("con la lectura de la Mesa fallida, la marca `error`", () => {
    todoVacio();
    estado.porRuta.set(urlPendientesMesa(), { datos: null, cargando: false, error: "Sin red.", codigo: null });
    expect(franja("admin")).toContain('<span hidden="" data-pendiente-estado="error"></span>');
  });

  it("con un pendiente de la Mesa, `data-pendiente` en su raíz", () => {
    todoVacio();
    estado.porRuta.set(urlPendientesMesa(), listo({ pendientes: 3, laminas: [], proyeccion: { id: "p", nombre: "Proyección 2026–2027", anio: 2026 }, aviso: null }));
    const h = franja("planner");
    expect(h).toMatch(/<div data-pendiente=""><div role="status"[^>]*>[\s\S]*Abrir la mesa/);
    expect(h).not.toMatch(/\sdata-pendiente-estado="/);
  });

  it("el error de aprobaciones (que sí se dice) cuenta como algo que se muestra: `data-pendiente`", () => {
    todoVacio();
    estado.porRuta.set(URL_RESUMEN_APROBACIONES, { datos: null, cargando: false, error: "Sin red.", codigo: null });
    const h = franja("comprador");
    expect(h).toMatch(/<div data-pendiente=""><div role="status"[^>]*>[\s\S]*No pudimos revisar si tienes compras por aprobar: Sin red\./);
  });

  it("sin datos todavía (cargando), cada aviso de su rol deja su marca", () => {
    const h = franja("admin");
    expect(h.match(/data-pendiente-estado="cargando"/g)).toHaveLength(4);
    expect(franja("comprador").match(/data-pendiente-estado="cargando"/g)).toHaveLength(1);
  });
});
