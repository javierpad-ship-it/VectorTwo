import { describe, expect, it } from "vitest";
import {
  DESCRIPCION_ROL,
  ETIQUETA_ROL,
  ROLES,
  ROLES_EDITAN_MAESTROS,
  esAdmin,
  esRestringidoEnCompras,
  esRol,
  normalizarRol,
  puedeEditarMaestros,
  puedeGestionarUsuarios,
  puedeSerResponsableGm,
  puedeSerResponsableViaje,
  puedeVerUsuarios,
  veTodo,
  type Rol,
} from "@/lib/auth/roles";
import { NAV_SECTIONS, puedeVerRuta, seccionesVisibles } from "@/lib/nav";
import { esAsignable } from "@/lib/compras/agrupadores/responsable";
import { puedeAgrupador, puedeCambiarEstado } from "@/lib/compras/agrupadores/permisos";
import { puede, puedeConfirmarCompra, puedeEditarCompra, puedeEscribirCompras, puedeImportar } from "@/lib/compras/permisos";
import { actorCaptura } from "@/lib/compras/captura";
import { actorImportarDe } from "@/lib/compras/servicio";
import { permisosProveedor } from "@/lib/proveedores/reglas";
import { permisosLineaFoto } from "@/lib/fotos/modulo";
import { motivoRechazo, quedaAlgunAdminActivo } from "@/lib/usuarios/reglas";
import { actorDe } from "@/lib/mesa/rutas";
import type { Tables } from "@/lib/supabase/database.types";

/** Ficha 00b (rol «Gerente de compras»), reglas R-1, R-2, R-3 (parte de servicio), R-4, R-7 y R-9. */

describe("R-1 catálogo de roles", () => {
  it("cuatro roles, el nuevo reconocido; un desconocido sigue normalizándose al más restringido", () => {
    expect(ROLES).toEqual(["admin", "planner", "comprador", "gerente_compras"]);
    expect(esRol("gerente_compras")).toBe(true);
    expect(normalizarRol("gerente_compras")).toBe("gerente_compras");
    expect(normalizarRol("gerente")).toBe("comprador");
    expect(normalizarRol(null)).toBe("comprador");
  });

  it("etiqueta y descripción para los cuatro", () => {
    for (const rol of ROLES) {
      expect(ETIQUETA_ROL[rol].trim()).not.toBe("");
      expect(DESCRIPCION_ROL[rol].trim()).not.toBe("");
    }
    expect(ETIQUETA_ROL.gerente_compras).toBe("Gerente de compras");
    expect(DESCRIPCION_ROL.gerente_compras).toBe("Ve todo y escribe lo mismo que el planner y el comprador; puede tener GM asignados; no gestiona usuarios.");
  });
});

describe("R-2 tabla de verdad de los predicados (rol × permiso)", () => {
  const T = true;
  const F = false;
  //                                          admin planner comprador gerente
  const MATRIZ: Record<string, [(r: Rol) => boolean, boolean, boolean, boolean, boolean]> = {
    esAdmin: [esAdmin, T, F, F, F],
    puedeEditarMaestros: [puedeEditarMaestros, T, T, F, T],
    veTodo: [veTodo, T, T, F, T],
    puedeVerUsuarios: [puedeVerUsuarios, T, F, F, T],
    puedeGestionarUsuarios: [puedeGestionarUsuarios, T, F, F, F],
    puedeSerResponsableGm: [puedeSerResponsableGm, F, F, T, T],
    puedeSerResponsableViaje: [puedeSerResponsableViaje, T, F, T, T],
    esRestringidoEnCompras: [esRestringidoEnCompras, F, F, T, F],
  };
  const ORDEN: Rol[] = ["admin", "planner", "comprador", "gerente_compras"];

  for (const [nombre, [fn, ...esperado]] of Object.entries(MATRIZ)) {
    for (const [i, rol] of ORDEN.entries()) {
      it(`${nombre}(${rol}) = ${esperado[i]}`, () => {
        expect(fn(rol)).toBe(esperado[i]);
      });
    }
  }

  it("la matriz cubre los cuatro roles de ROLES (32 casos: los 28 de la ficha más puedeGestionarUsuarios)", () => {
    expect([...ORDEN].sort()).toEqual([...ROLES].sort());
    expect(Object.keys(MATRIZ).length * ORDEN.length).toBe(32);
  });

  it("ROLES_EDITAN_MAESTROS sale de ROLES: admin, planner y gerente", () => {
    expect(ROLES_EDITAN_MAESTROS).toEqual(["admin", "planner", "gerente_compras"]);
  });

  it("esAsignable de 08b (responsable de viaje): verdadero para un gerente activo, falso para un planner o un gerente desactivado", () => {
    expect(esAsignable({ rol: "gerente_compras", activo: true })).toBe(true);
    expect(esAsignable({ rol: "gerente_compras", activo: false })).toBe(false);
    expect(esAsignable({ rol: "planner", activo: true })).toBe(false);
    expect(esAsignable({ rol: "comprador", activo: true })).toBe(true);
    expect(esAsignable({ rol: "admin", activo: true })).toBe(true);
  });
});

describe("R-3 (servicio): el gerente escribe como el planner y no se le aplica la regla del borrador propio", () => {
  const ajeno = { estado: "borrador" as const, perfil_id: "otro" };

  it("compras: escribe en las dos fases, confirma, edita borradores ajenos y confirmadas y aplica reparto; 08h: la carga inicial es solo del admin", () => {
    expect(puedeEscribirCompras("gerente_compras", "m8")).toBe(true);
    expect(puedeConfirmarCompra("gerente_compras")).toBe(true);
    expect(puedeEditarCompra("gerente_compras", ajeno, "g1")).toBe(true);
    expect(puedeEditarCompra("gerente_compras", { estado: "confirmada", perfil_id: "otro" }, "g1")).toBe(true);
    expect(puedeEditarCompra("gerente_compras", { estado: "cancelada", perfil_id: "g1" }, "g1")).toBe(false);
    expect(puedeImportar("gerente_compras", true)).toBe(false);
    expect(puedeImportar("gerente_compras", false)).toBe(true);
    const compra = { estado: "confirmada" as const, cancelada_at: null, perfil_id: "otro" };
    const disp = { editar: true, confirmar: true, aplicar_reparto: true };
    expect(puede(compra, { rol: "gerente_compras", id: "g1" }, { disponibles: disp })).toEqual(puede(compra, { rol: "planner", id: "p1" }, { disponibles: disp }));
  });

  it("el actor de la captura y del importador no va restringido para el gerente (sí para el comprador)", () => {
    expect(actorCaptura({ id: "g1", nombre: "G", rol: "gerente_compras" })).toEqual({ perfil_id: "g1", nombre: "G" });
    expect(actorImportarDe({ id: "g1", nombre: "G", rol: "gerente_compras" })).toEqual({ perfil_id: "g1", nombre: "G" });
    expect(actorCaptura({ id: "c1", nombre: "C", rol: "comprador" })).toMatchObject({ restringido: true });
  });

  it("agrupadores, proveedores y fotos: lo del planner; quitar fotos de una compra cancelada sigue siendo del admin", () => {
    for (const accion of ["cerrar_viaje", "reabrir_viaje", "cancelar", "validar_embarque", "revertir_recepcion"] as const) {
      expect(puedeAgrupador("gerente_compras", accion), accion).toBe(true);
    }
    expect(puedeCambiarEstado("gerente_compras", "cerrar")).toBe(true);
    expect(permisosProveedor("gerente_compras")).toEqual(permisosProveedor("planner"));
    expect(permisosLineaFoto("cancelada", "gerente_compras").quitar).toBe(false);
    expect(permisosLineaFoto("cancelada", "admin").quitar).toBe(true);
  });

  it("el actor de la mesa lleva el rol real (R-6), nunca planner", () => {
    const perfil = { id: "g1", nombre: " GERARDO ", email: "g@x.pe" } as Tables<"perfiles">;
    expect(actorDe(perfil, "gerente_compras")).toEqual({ id: "g1", nombre: "GERARDO", rol: "gerente_compras" });
    expect(actorDe(perfil, "admin").rol).toBe("admin");
  });
});

describe("R-9: el comprador queda exactamente como antes", () => {
  it("sigue restringido en compras y sin nada de planner", () => {
    expect(puedeEscribirCompras("comprador", "m8")).toBe(false);
    expect(puedeConfirmarCompra("comprador")).toBe(false);
    expect(puedeImportar("comprador", true)).toBe(false);
    expect(puedeEditarCompra("comprador", { estado: "borrador", perfil_id: "otro" }, "c1")).toBe(false);
    expect(puedeEditarCompra("comprador", { estado: "borrador", perfil_id: "c1" }, "c1")).toBe(true);
    expect(puedeAgrupador("comprador", "cerrar_viaje")).toBe(false);
    expect(permisosProveedor("comprador")).toEqual({ editar: true, cambiar_intercompany: false, desactivar: false, eliminar: false });
  });
});

describe("R-4: reglas de usuarios con el gerente", () => {
  type P = Pick<Tables<"perfiles">, "id" | "rol" | "activo">;
  const admin: P = { id: "a", rol: "admin", activo: true };
  const gerente: P = { id: "g", rol: "gerente_compras", activo: true };

  it("un gerente nunca cuenta como admin para «al menos un admin activo»", () => {
    expect(quedaAlgunAdminActivo([admin, gerente], admin, { activo: false })).toBe(false);
    expect(quedaAlgunAdminActivo([admin, gerente], admin, { rol: "gerente_compras" })).toBe(false);
    expect(quedaAlgunAdminActivo([admin, gerente], gerente, { eliminar: true })).toBe(true);
    expect(motivoRechazo(gerente, admin, [admin, gerente], { activo: false })).toBe("El sistema debe conservar al menos un administrador activo.");
  });

  it("el admin no puede quitarse el rol pasándose a gerente; nadie se desactiva ni se elimina a sí mismo", () => {
    const otroAdmin: P = { id: "a2", rol: "admin", activo: true };
    expect(motivoRechazo(admin, admin, [admin, otroAdmin, gerente], { rol: "gerente_compras" })).toBe("No puedes quitarte el rol de administrador.");
    expect(motivoRechazo(admin, admin, [admin, otroAdmin], { activo: false })).toBe("No puedes desactivar tu propio usuario.");
    expect(motivoRechazo(admin, admin, [admin, otroAdmin], { eliminar: true })).toBe("No puedes eliminar tu propio usuario.");
    expect(motivoRechazo(admin, gerente, [admin, gerente], { rol: "comprador" })).toBeNull();
  });
});

describe("R-7: menú del gerente", () => {
  const titulos = (rol: Rol) => seccionesVisibles(rol).map((s) => s.title);
  const enlaces = (rol: Rol, titulo: string) => seccionesVisibles(rol).find((s) => s.title === titulo)?.links.map((l) => l.href) ?? [];

  it("General, Compras, las tres de Planificación, Maestros completos y Administración con Usuarios y Aprobadores de compras (08h)", () => {
    expect(titulos("gerente_compras")).toEqual(titulos("admin"));
    // UX 3 (§5.1): los maestros completos están en dos secciones, «Maestros» (consulta) y «Maestros · Configuración».
    for (const t of ["Maestros", "Maestros · Configuración"]) {
      const maestrosAdmin = NAV_SECTIONS.find((s) => s.title === t)?.links.map((l) => l.href);
      expect(enlaces("gerente_compras", t), t).toEqual(maestrosAdmin);
    }
    expect(["Maestros", "Maestros · Configuración"].flatMap((t) => enlaces("gerente_compras", t))).toHaveLength(8);
    expect(enlaces("gerente_compras", "Administración")).toEqual(["/usuarios", "/administracion/aprobadores"]);
  });

  it("/usuarios sí, Motor de IA y Migración del prototipo no (ni por URL)", () => {
    expect(puedeVerRuta("gerente_compras", "/usuarios")).toBe(true);
    expect(puedeVerRuta("gerente_compras", "/administracion/aprobadores")).toBe(true);
    expect(puedeVerRuta("gerente_compras", "/administracion/ia")).toBe(false);
    expect(puedeVerRuta("gerente_compras", "/administracion/ia/evaluaciones")).toBe(false);
    expect(puedeVerRuta("gerente_compras", "/administracion/mesa-importar")).toBe(false);
    expect(puedeVerRuta("gerente_compras", "/planificacion/aprobacion-direccion")).toBe(true);
    expect(puedeVerRuta("gerente_compras", "/planificacion/venta-stock")).toBe(true);
    expect(puedeVerRuta("gerente_compras", "/maestros/intercompany")).toBe(true);
  });

  it("los demás roles ven lo de antes (más Aprobadores de compras para el admin, 08h)", () => {
    expect(enlaces("admin", "Administración")).toEqual(["/usuarios", "/administracion/aprobadores", "/administracion/ia", "/administracion/mesa-importar"]);
    expect(puedeVerRuta("planner", "/administracion/aprobadores")).toBe(false);
    expect(puedeVerRuta("comprador", "/administracion/aprobadores")).toBe(false);
    expect(titulos("planner")).not.toContain("Administración");
    expect(titulos("comprador")).toEqual(["General", "Compras", "Maestros"]);
    expect(enlaces("comprador", "Maestros")).toEqual(["/maestros/arbol", "/maestros/responsables", "/maestros/precios-objetivo"]);
    expect(puedeVerRuta("planner", "/usuarios")).toBe(false);
    expect(puedeVerRuta("comprador", "/usuarios")).toBe(false);
  });
});
