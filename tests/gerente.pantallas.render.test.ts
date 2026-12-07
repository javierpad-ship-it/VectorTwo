import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UsuariosPanel } from "../src/app/(app)/usuarios/usuarios-panel";
import { etiquetaAsignableGm } from "../src/app/(app)/maestros/responsables/vista-asignables";
import { muestraDecidir } from "../src/app/(app)/planificacion/aprobacion-direccion/barra-decision";
import { PARAMETROS_HUECOS_VACIOS, alcanceEfectivo } from "../src/components/compras/vista-huecos";
import { etiquetaAsignable, mioEfectivo, puedeCerrarLlegadas, puedeCerrarOCancelar } from "../src/components/compras/agrupadores/vista-agrupadores";
import { filtroPorDefecto } from "../src/components/precios-objetivo/vista";
import { esAdmin, type Rol } from "../src/lib/auth/roles";
import { tablero } from "./direccion.pantalla.fixture";

/**
 * Pantallas del rol «Gerente de compras» (ficha 00b, T3; decisiones 275 a 282): `/usuarios` en solo lectura, el selector de rol con el rol
 * nuevo, los selectores de responsable de GM y de viaje con su etiqueta, el tablero de dirección sin decidir y las aperturas en «Mis…».
 * Render de servidor sin red: `useColeccion` se sustituye por una colección fija.
 */
const coleccion: { datos: unknown[] } = { datos: [] };
vi.mock("../src/lib/use-coleccion", () => ({
  useColeccion: () => ({ datos: coleccion.datos, cargando: false, error: null, setError: () => {}, recargar: () => Promise.resolve() }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/usuarios",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  redirect: () => {},
}));

const ADMIN = "00000000-0000-4000-8000-000000000001";
const GERENTE = "00000000-0000-4000-8000-000000000002";
const C1 = "00000000-0000-4000-8000-000000000003";
const perfil = (id: string, nombre: string, rol: string, responsabilidades = 0) => ({
  id,
  email: `${nombre.toLowerCase().replace(/\s+/g, ".")}@ejemplo.test`,
  nombre,
  rol,
  activo: true,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  responsabilidades,
});

const html = (soloLectura: boolean, actorId = soloLectura ? GERENTE : ADMIN) =>
  renderToStaticMarkup(createElement(UsuariosPanel, { actorId, soloLectura }));

describe("/usuarios para el gerente de compras (§4.2, decisión 277)", () => {
  beforeEach(() => {
    coleccion.datos = [perfil(ADMIN, "Admin A", "admin"), perfil(GERENTE, "Gerente G", "gerente_compras", 2), perfil(C1, "Comprador C1", "comprador", 3)];
  });

  it("ve la tabla completa con el aviso de solo lectura", () => {
    const h = html(true);
    expect(h).toContain("Vista de solo lectura: solo un administrador gestiona usuarios.");
    for (const t of ["Admin A", "Gerente G", "Comprador C1", "admin.a@ejemplo.test", "Administrador", "Gerente de compras", "Comprador", "Activo"]) {
      expect(h, t).toContain(t);
    }
    expect(h).toContain("2 combinaciones");
    expect(h).toContain("3 combinaciones");
    expect(h).toContain(`/maestros/responsables?responsable=${C1}`);
  });

  it("sin alta ni controles de rol, estado, clave o eliminar", () => {
    const h = html(true);
    for (const t of ["Nuevo usuario", "Crear usuario", "Contraseña", ">Clave<", "Desactivar", "Reactivar", "Eliminar"]) expect(h, t).not.toContain(t);
    expect(h).not.toContain("<select");
    expect(h).not.toContain("<form");
  });

  it("el admin sigue con todo y el selector ofrece «Gerente de compras» con su descripción (§4.3)", () => {
    const h = html(false);
    expect(h).not.toContain("Vista de solo lectura");
    for (const t of ["Nuevo usuario", "Crear usuario", ">Clave<", "Desactivar", "Eliminar"]) expect(h, t).toContain(t);
    expect(h).toContain('<option value="gerente_compras">Gerente de compras</option>');
    // Un selector de rol por fila más el del formulario, todos con el rol nuevo.
    expect(h.match(/<option value="gerente_compras"/g)?.length).toBe(4);
    // El formulario arranca en planner (§0.1 D); al elegir gerente la pista es su descripción (la de `DESCRIPCION_ROL`).
    expect(h).toContain("Edita maestros y trabaja la planificación.");
  });
});

describe("selectores de responsable con el gerente (decisión 279)", () => {
  it("matriz de GM: el gerente lleva su rol al lado; el comprador solo el nombre", () => {
    expect(etiquetaAsignableGm({ nombre: "MARÍA PÉREZ", email: "m@ejemplo.test", rol: "gerente_compras" })).toBe("MARÍA PÉREZ · gerente de compras");
    expect(etiquetaAsignableGm({ nombre: "ANA RAMOS", email: "a@ejemplo.test", rol: "comprador" })).toBe("ANA RAMOS");
  });

  it("viajes, embarques y paquetes: «(gerente de compras)» y «(administrador)»", () => {
    expect(etiquetaAsignable({ perfil_id: GERENTE, nombre: "Gerente G", email: "g@ejemplo.test", rol: "gerente_compras" })).toBe("Gerente G (gerente de compras)");
    expect(etiquetaAsignable({ perfil_id: ADMIN, nombre: "Admin A", email: "a@ejemplo.test", rol: "admin" })).toBe("Admin A (administrador)");
    expect(etiquetaAsignable({ perfil_id: C1, nombre: null, email: "c1@ejemplo.test", rol: "comprador" })).toBe("c1@ejemplo.test");
  });
});

describe("botones y aperturas por rol (§4.5, §4.6)", () => {
  const roles: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];

  it("tablero de dirección: el gerente lo ve sin el botón de decidir (decisión 280)", () => {
    expect(esAdmin("gerente_compras")).toBe(false);
    expect(muestraDecidir(esAdmin("gerente_compras"), tablero())).toBe(false);
    expect(muestraDecidir(esAdmin("admin"), tablero())).toBe(muestraDecidir(true, tablero()));
  });

  it("viajes: el gerente cierra, cancela y cierra llegadas como el planner; el comprador no", () => {
    expect(roles.map(puedeCerrarOCancelar)).toEqual([true, true, false, true]);
    expect(roles.map(puedeCerrarLlegadas)).toEqual([true, true, false, true]);
  });

  it("con GM o embarques propios, el gerente abre en «Mis…» como el comprador; sin ellos, en «Todas»", () => {
    const sinAlcance = PARAMETROS_HUECOS_VACIOS;
    expect(roles.map((r) => alcanceEfectivo(sinAlcance, r, 2))).toEqual(["todas", "todas", "mias", "mias"]);
    expect(alcanceEfectivo(sinAlcance, "gerente_compras", 0)).toBe("todas");
    expect(roles.map((r) => mioEfectivo(null, r, true))).toEqual([false, false, true, true]);
    expect(mioEfectivo(null, "gerente_compras", false)).toBe(false);
  });

  it("precios objetivo: el gerente entra como el planner, no en «Definidas»", () => {
    expect(filtroPorDefecto("gerente_compras", true)).toBe(filtroPorDefecto("planner", true));
    expect(filtroPorDefecto("comprador", true)).toBe("definidas");
  });
});
