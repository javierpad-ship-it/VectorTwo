import { describe, expect, it } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import { NAV_SECTIONS, puedeVerRuta } from "@/lib/nav";

/**
 * UX 3 · R-10 (ficha `docs/modulos/ux3-filtros-y-menu.md`, §5.1 y §6): el menú por bloques solo cambia la presentación. `puedeVerRuta` tiene que
 * autorizar exactamente lo mismo que en la `0.29.0 · M7 q`, ruta por ruta (y una subruta de cada una), para los cuatro roles. La tabla de abajo se
 * sacó del `nav.ts` de la 0.29.0 antes de tocarlo: no se recalcula a partir del `nav.ts` actual.
 */
const ROLES: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];
const TODOS: Rol[] = ROLES;
const PLAN: Rol[] = ["admin", "planner", "gerente_compras"];
const ADMIN_GERENTE: Rol[] = ["admin", "gerente_compras"];
const SOLO_ADMIN: Rol[] = ["admin"];
const NADIE: Rol[] = [];

const GUARD_0_29_0: Record<string, Rol[]> = {
  "/compras": TODOS,
  "/compras/flujo": TODOS,
  "/compras/registro": TODOS,
  "/compras/agrupadores": TODOS,
  "/compras/fotos": TODOS,
  "/compras/proveedores": TODOS,
  "/planificacion/mesa": PLAN,
  "/planificacion/seguimiento": PLAN,
  "/planificacion/aprobacion-direccion": PLAN,
  "/planificacion/proyeccion": PLAN,
  "/planificacion/curvas-estacionalidad": PLAN,
  "/planificacion/marcas-barrer": PLAN,
  "/planificacion/venta-stock": PLAN,
  "/maestros/arbol": TODOS,
  "/maestros/responsables": TODOS,
  "/maestros/marcas": PLAN,
  "/maestros/precios-objetivo": TODOS,
  "/maestros/estacionalidad": PLAN,
  "/maestros/agrupacion-gmle": PLAN,
  "/maestros/tiendas": PLAN,
  "/maestros/intercompany": PLAN,
  "/usuarios": ADMIN_GERENTE,
  "/administracion/aprobadores": ADMIN_GERENTE,
  "/administracion/ia": SOLO_ADMIN,
  "/administracion/mesa-importar": SOLO_ADMIN,
  // M16 (ficha 16 §4.2, decisión 299): ruta nueva, posterior a la 0.29.0. Fuera del menú (`enMenu: false`) y abierta a los cuatro roles.
  "/acerca": TODOS,
  // M8 (ficha 08l §4.1): ruta nueva, posterior a la 0.29.0. Entrada de Compras, para los cuatro roles (ya cubierta por el prefijo /compras).
  "/compras/necesidades": TODOS,
  // M8 (ficha 08p §4.5): «Pagos comprometidos», ruta nueva posterior a la 0.29.0. Entrada de Compras, para los cuatro roles (prefijo /compras).
  "/compras/pagos": TODOS,
  // M8 (ficha 08q §5.1): «Proformas», ruta nueva posterior a la 0.29.0. Entrada de Compras, para los cuatro roles (prefijo /compras).
  "/compras/proformas": TODOS,
  // SEG 1 (§4.1, decisión 509): «Mi cuenta», ruta nueva posterior a la 0.29.0. Fuera de la lista del menú (`enMenu: false`; su entrada va en el
  // pie, junto a «Cerrar sesión») y abierta a los cuatro roles.
  "/cuenta": TODOS,
};

/** Rutas que no son entradas del menú: lo que daban en la 0.29.0 (por prefijo). */
const OTRAS_0_29_0: Record<string, Rol[]> = {
  "/": TODOS,
  "/compras/otra": TODOS,
  "/planificacion": NADIE,
  "/maestros": NADIE,
  "/administracion": NADIE,
  "/maestrosx": NADIE,
  "/usuariosx": NADIE,
  "/login": NADIE,
};

describe("R-10: puedeVerRuta igual que en la 0.29.0 · M7 q", () => {
  it("la tabla cubre todas las rutas del menú (ninguna nueva ni perdida)", () => {
    const rutas = new Set(NAV_SECTIONS.flatMap((s) => s.links.map((l) => l.href)).filter((h) => h !== "/"));
    expect([...rutas].sort()).toEqual(Object.keys(GUARD_0_29_0).sort());
  });

  for (const [ruta, roles] of Object.entries(GUARD_0_29_0)) {
    it(`${ruta} y una subruta`, () => {
      for (const rol of ROLES) {
        expect(puedeVerRuta(rol, ruta), `${rol} ${ruta}`).toBe(roles.includes(rol));
        expect(puedeVerRuta(rol, `${ruta}/algo`), `${rol} ${ruta}/algo`).toBe(roles.includes(rol));
      }
    });
  }

  it("rutas que no son entradas del menú", () => {
    for (const [ruta, roles] of Object.entries(OTRAS_0_29_0)) {
      for (const rol of ROLES) expect(puedeVerRuta(rol, ruta), `${rol} ${ruta}`).toBe(roles.includes(rol));
    }
  });
});
