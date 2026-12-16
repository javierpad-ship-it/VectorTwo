import { describe, expect, it } from "vitest";
import {
  ACCIONES_USUARIO,
  CLAVES_FOTO_PERFIL,
  NOMBRE_ACCION,
  describirEvento,
  esAccionUsuario,
  eventosDeCambio,
  fotoParcialDeJson,
  fotoPerfil,
  rolEnTexto,
} from "@/lib/usuarios/eventos";
import { filaEventoUsuario } from "@/lib/usuarios/registro-eventos";
import { leerResultadoGuardarPerfil } from "@/lib/usuarios/servicio";

/** SEG 1 (D-06, R5 y R9, decisión 509): el catálogo de ocho acciones, los eventos de un `editar` y la lista blanca de `antes`/`despues`. */

const ANTES = { nombre: "Ana", rol: "planner", activo: true };

describe("catálogo", () => {
  it("son exactamente las ocho acciones del trigger de la 0059", () => {
    expect([...ACCIONES_USUARIO]).toEqual(["crear", "editar_nombre", "cambiar_rol", "desactivar", "reactivar", "cambiar_clave", "eliminar", "cambiar_clave_propia"]);
    expect(Object.keys(NOMBRE_ACCION).sort()).toEqual([...ACCIONES_USUARIO].sort());
    expect(esAccionUsuario("cerrar_sesiones")).toBe(false);
    expect(esAccionUsuario("crear")).toBe(true);
  });
});

describe("eventosDeCambio (R5, espejo de guardar_perfil_usuario)", () => {
  it("nada cambia → ningún evento", () => {
    expect(eventosDeCambio(ANTES, {})).toEqual([]);
    expect(eventosDeCambio(ANTES, { nombre: "Ana", rol: "planner", activo: true })).toEqual([]);
    expect(eventosDeCambio(ANTES, { nombre: "  Ana  " })).toEqual([]);
    expect(eventosDeCambio({ ...ANTES, nombre: null }, { nombre: "   " })).toEqual([]);
    expect(eventosDeCambio({ ...ANTES, nombre: null }, { nombre: null })).toEqual([]);
  });

  it("un evento por cambio efectivo, en orden nombre, rol, estado, con solo la clave que cambió", () => {
    expect(eventosDeCambio(ANTES, { nombre: "Ana María", rol: "comprador", activo: false })).toEqual([
      { accion: "editar_nombre", antes: { nombre: "Ana" }, despues: { nombre: "Ana María" } },
      { accion: "cambiar_rol", antes: { rol: "planner" }, despues: { rol: "comprador" } },
      { accion: "desactivar", antes: { activo: true }, despues: { activo: false } },
    ]);
  });

  it("reactivar y vaciar el nombre (vacío = nulo)", () => {
    expect(eventosDeCambio({ ...ANTES, activo: false }, { activo: true })).toEqual([{ accion: "reactivar", antes: { activo: false }, despues: { activo: true } }]);
    expect(eventosDeCambio(ANTES, { nombre: "" })).toEqual([{ accion: "editar_nombre", antes: { nombre: "Ana" }, despues: { nombre: null } }]);
  });
});

describe("fotoPerfil y filas (R9: solo email, nombre, rol y activo)", () => {
  const filaCompleta = { id: "x", email: "a@ejemplo.test", nombre: "A", rol: "planner", activo: true, created_at: "t", updated_at: "t", password: "secreta-123" };

  it("fotoPerfil se queda solo con las cuatro claves aunque llegue la fila entera (o algo de más)", () => {
    const f = fotoPerfil(filaCompleta);
    expect(Object.keys(f).sort()).toEqual([...CLAVES_FOTO_PERFIL].sort());
    expect(JSON.stringify(f)).not.toContain("secreta");
  });

  it("fotoParcialDeJson descarta claves fuera de la lista blanca y tipos raros", () => {
    expect(fotoParcialDeJson({ rol: "planner", password: "x", token: "y" })).toEqual({ rol: "planner" });
    expect(fotoParcialDeJson({ activo: "si", nombre: null })).toEqual({ nombre: null });
    expect(fotoParcialDeJson(null)).toBeNull();
    expect(fotoParcialDeJson([1])).toBeNull();
  });

  it("filaEventoUsuario arma la fila sin ninguna clave de contraseña", () => {
    const fila = filaEventoUsuario({
      solicitud_id: "s",
      accion: "eliminar",
      objetivo: { id: "o", email: "o@ejemplo.test" },
      actor: { id: "a", email: "a@ejemplo.test", nombre: null, rol: "admin" },
      antes: fotoPerfil(filaCompleta),
    });
    expect(fila).toEqual({
      solicitud_id: "s",
      accion: "eliminar",
      objetivo_id: "o",
      objetivo_email: "o@ejemplo.test",
      actor_id: "a",
      actor_email: "a@ejemplo.test",
      actor_nombre: null,
      actor_rol: "admin",
      antes: { email: "a@ejemplo.test", nombre: "A", rol: "planner", activo: true },
      despues: null,
    });
    expect(JSON.stringify(fila)).not.toMatch(/password|clave|token|secreta/i);
  });
});

describe("describirEvento (las ocho acciones)", () => {
  const casos: [string, object | null, object | null, string][] = [
    ["crear", null, { email: "a@x.test", nombre: null, rol: "planner", activo: true }, "Creó el usuario (planner)"],
    ["cambiar_rol", { rol: "comprador" }, { rol: "planner" }, "Cambió el rol: comprador → planner"],
    ["editar_nombre", { nombre: null }, { nombre: "Ana" }, "Cambió el nombre: — → Ana"],
    ["desactivar", { activo: true }, { activo: false }, "Desactivó"],
    ["reactivar", { activo: false }, { activo: true }, "Reactivó"],
    ["cambiar_clave", null, null, "Cambió la contraseña"],
    ["eliminar", { email: "a@x.test", nombre: null, rol: "planner", activo: true }, null, "Eliminó el usuario"],
    ["cambiar_clave_propia", null, null, "Cambió su propia contraseña"],
  ];
  it.each(casos)("%s", (accion, antes, despues, texto) => {
    expect(describirEvento({ accion, antes, despues })).toBe(texto);
  });

  it("cubre las ocho y el rol sale en texto llano", () => {
    expect(new Set(casos.map((c) => c[0]))).toEqual(new Set(ACCIONES_USUARIO));
    expect(rolEnTexto("gerente_compras")).toBe("gerente de compras");
    expect(rolEnTexto("admin")).toBe("administrador");
    expect(describirEvento({ accion: "cambiar_rol", antes: { rol: "planner" }, despues: { rol: "gerente_compras" } })).toBe("Cambió el rol: planner → gerente de compras");
  });
});

describe("leerResultadoGuardarPerfil", () => {
  const perfil = { id: "x", email: "a@x.test", nombre: null, rol: "planner", activo: true, created_at: "t", updated_at: "t" };
  it("lee { perfil, eventos } y rechaza formas raras", () => {
    expect(leerResultadoGuardarPerfil({ perfil, eventos: 0 })).toEqual(perfil);
    expect(leerResultadoGuardarPerfil({ perfil: { ...perfil, extra: 1 }, eventos: 1 })).toEqual(perfil);
    expect(leerResultadoGuardarPerfil(null)).toBeNull();
    expect(leerResultadoGuardarPerfil({ perfil: null, eventos: 0 })).toBeNull();
    expect(leerResultadoGuardarPerfil({ perfil: { ...perfil, activo: "si" } })).toBeNull();
  });
});
