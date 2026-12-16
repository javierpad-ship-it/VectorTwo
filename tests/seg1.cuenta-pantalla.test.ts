import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  MENSAJE_FALTA_ACTUAL,
  MENSAJE_MIN_PASSWORD,
  MENSAJE_NO_COINCIDEN,
  cuerpoClavePropia,
  destinoErrorClavePropia,
  erroresClaveNueva,
  erroresClavePropia,
  problemaLargoClave,
  validarClaveNueva,
} from "@/lib/usuarios/clave-nueva";
import { MAX_PASSWORD, MENSAJE_CLAVE_IGUAL, MENSAJE_MAX_PASSWORD, MIN_PASSWORD } from "@/lib/usuarios/esquemas";
import { AVISO_SESIONES_PROPIAS, EXITO_CLAVE_PROPIA } from "@/lib/usuarios/textos-clave";

/**
 * SEG 1 · «Mi cuenta» (ficha `docs/modulos/seg1-correcciones-diagnostico.md` §4.1 y §6.1, decisión 509): la validación pura que se movió a
 * `src/lib/usuarios/clave-nueva.ts`, adónde va cada error de `POST /api/cuenta/clave`, y la vista pintada en el servidor (aviso fijo sin
 * casilla, `autocomplete`, topes y que la pantalla no navega ni cierra la sesión).
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/cuenta",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  redirect: () => {},
}));

const { CuentaPanel, TEXTO_PEDIR_CAMBIO_DATOS, camposClavePropia } = await import("@/app/(app)/cuenta/cuenta-panel");

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const texto = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

/** La etiqueta `<input …>` que contiene `marca` (los atributos salen en el orden de React, no en el del fuente). */
const etiqueta = (h: string, marca: string): string => {
  const e = [...h.matchAll(/<input [^>]*>/g)].map((m) => m[0]).find((x) => x.includes(marca));
  if (!e) throw new Error(`no está el control ${marca}`);
  return e;
};

const pinta = (nombre: string | null = "Ana Ríos") => renderToStaticMarkup(createElement(CuentaPanel, { perfil: { nombre, email: "ana@ejemplo.test", rol: "comprador" } }));

describe("validación en pantalla (pura, compartida con el diálogo de Usuarios)", () => {
  const largo = (n: number) => "a".repeat(n);

  it("el archivo se movió a src/lib/usuarios y ya no queda en la carpeta de la pantalla", () => {
    expect(() => fuente("src/app/(app)/usuarios/clave-nueva.ts")).toThrow();
    expect(fuente("src/lib/usuarios/clave-nueva.ts")).toContain("export function validarClaveNueva");
  });

  it("largo de la contraseña nueva entre MIN_PASSWORD (8) y MAX_PASSWORD (72)", () => {
    expect([MIN_PASSWORD, MAX_PASSWORD]).toEqual([8, 72]);
    expect(problemaLargoClave(largo(7))).toBe(MENSAJE_MIN_PASSWORD);
    expect(problemaLargoClave(largo(8))).toBeNull();
    expect(problemaLargoClave(largo(72))).toBeNull();
    expect(problemaLargoClave(largo(73))).toBe(MENSAJE_MAX_PASSWORD);
  });

  it("diálogo de Usuarios: el primer problema, y por campo", () => {
    expect(validarClaveNueva(largo(73), largo(73))).toBe(MENSAJE_MAX_PASSWORD);
    expect(validarClaveNueva("larga-123", "larga-124")).toBe(MENSAJE_NO_COINCIDEN);
    expect(erroresClaveNueva("corta", "corta")).toEqual({ clave: MENSAJE_MIN_PASSWORD });
    expect(erroresClaveNueva("larga-123", "otra")).toEqual({ repetida: MENSAJE_NO_COINCIDEN });
    expect(erroresClaveNueva("larga-123", "larga-123")).toEqual({});
  });

  it("Mi cuenta: actual obligatoria, nueva de 8 a 72 y distinta de la actual, y las dos copias iguales", () => {
    expect(erroresClavePropia({ actual: "", nueva: "", repetida: "" })).toEqual({ actual: MENSAJE_FALTA_ACTUAL, nueva: MENSAJE_MIN_PASSWORD });
    expect(erroresClavePropia({ actual: largo(73), nueva: "nueva-123", repetida: "nueva-123" })).toEqual({ actual: MENSAJE_MAX_PASSWORD });
    expect(erroresClavePropia({ actual: "vieja-123", nueva: largo(73), repetida: largo(73) })).toEqual({ nueva: MENSAJE_MAX_PASSWORD });
    expect(erroresClavePropia({ actual: "misma-123", nueva: "misma-123", repetida: "misma-123" })).toEqual({ nueva: MENSAJE_CLAVE_IGUAL });
    expect(erroresClavePropia({ actual: "vieja-123", nueva: "nueva-123", repetida: "nueva-124" })).toEqual({ repetida: MENSAJE_NO_COINCIDEN });
    expect(erroresClavePropia({ actual: "x", nueva: "nueva-123", repetida: "nueva-123" })).toEqual({});
  });

  it("el cuerpo del POST lleva solo clave_actual y clave_nueva (la API es estricta)", () => {
    expect(cuerpoClavePropia({ actual: "vieja-123", nueva: "nueva-123", repetida: "nueva-123" })).toEqual({ clave_actual: "vieja-123", clave_nueva: "nueva-123" });
  });
});

describe("adónde va cada error de POST /api/cuenta/clave", () => {
  it.each([
    ["clave_actual_incorrecta", "actual"],
    ["clave_debil", "nueva"],
    ["misma_clave", "nueva"],
    ["reautenticacion_requerida", null],
    ["demasiadas_solicitudes", null],
    ["sesion_vencida", null],
    ["origen_no_permitido", null],
    ["sin_conexion", null],
    [null, null],
  ])("%s → %s", (codigo, campo) => {
    expect(destinoErrorClavePropia(codigo)).toEqual({ campo });
  });
});

describe("la vista de «Mi cuenta»", () => {
  it("«Tus datos» en solo lectura: nombre, correo y rol, con la línea para pedir cambios", () => {
    const t = texto(pinta());
    for (const x of ["Mi cuenta", "Tus datos", "Ana Ríos", "ana@ejemplo.test", "Comprador", TEXTO_PEDIR_CAMBIO_DATOS]) expect(t, x).toContain(x);
    expect(TEXTO_PEDIR_CAMBIO_DATOS).toBe("Para cambiar tu nombre o tu correo, pídeselo a un administrador.");
    expect(texto(pinta(null))).toContain("Sin nombre");
  });

  it("muestra el aviso fijo de sesiones encima del botón y no tiene casilla", () => {
    const h = pinta();
    expect(AVISO_SESIONES_PROPIAS).toBe("Se cerrarán tus sesiones en otros dispositivos; este equipo sigue conectado.");
    expect(h).toContain(AVISO_SESIONES_PROPIAS);
    expect(h).not.toContain('type="checkbox"');
    expect(h).not.toContain('role="switch"');
    // El aviso va antes del botón y el botón lo cita en `aria-describedby`.
    const aviso = h.match(/<p id="([^"]+)"[^>]*>Se cerrarán tus sesiones/);
    expect(aviso).not.toBeNull();
    expect(h.indexOf(AVISO_SESIONES_PROPIAS)).toBeLessThan(h.indexOf("Guardar contraseña"));
    expect(h).toMatch(new RegExp(`<button type="submit"[^>]*aria-describedby="${aviso![1]}"[^>]*>Guardar contraseña</button>`));
  });

  it("tres campos ocultos con su autocomplete, el tope de 72 y la pista del mínimo", () => {
    const h = pinta();
    expect(h.match(/type="password"/g)).toHaveLength(3);
    expect(h.match(/autoComplete="current-password"/gi)).toHaveLength(1);
    expect(h.match(/autoComplete="new-password"/gi)).toHaveLength(2);
    expect(h.match(/maxLength="72"/gi)).toHaveLength(3);
    expect(h).toContain(`Mínimo ${MIN_PASSWORD} caracteres.`);
    for (const r of ["Contraseña actual", "Contraseña nueva", "Repite la contraseña nueva"]) expect(h, r).toContain(r);
    // Cada campo, con nombre (rótulo) y obligatorio; la leyenda de los «*».
    expect(h.match(/aria-required="true"/g)).toHaveLength(3);
    expect(h).toContain("Los campos con * son obligatorios.");
    // El correo, oculto, para el gestor de contraseñas.
    const usuario = etiqueta(h, 'name="username"');
    for (const a of ['type="email"', 'autoComplete="username"', 'hidden=""', 'readOnly=""', 'aria-label="Correo de la cuenta"']) expect(usuario, a).toContain(a);
  });

  it("los ids del resumen (A5) apuntan a los controles, con el mensaje enlazado por idMensaje", () => {
    const campos = camposClavePropia("b");
    expect(campos.map((c) => [c.clave, c.destino])).toEqual([
      ["actual", "b-actual"],
      ["nueva", "b-nueva"],
      ["repetida", "b-repetida"],
    ]);
    const h = pinta();
    // La pista de la nueva lleva el id de su mensaje y el control la cita.
    const nueva = etiqueta(h, 'name="clave_nueva"');
    const idNueva = nueva.match(/id="([^"]+)"/)![1];
    expect(nueva).toContain(`aria-describedby="${idNueva}-mensaje"`);
    expect(h).toContain(`<span id="${idNueva}-mensaje"`);
  });

  it("al guardar bien no navega ni cierra la sesión: sin router, sin signOut y sin tocar window.location", () => {
    const c = sinComentarios(fuente("src/app/(app)/cuenta/cuenta-panel.tsx"));
    expect(c).not.toMatch(/useRouter|router\.|signOut|window\.location|supabase/i);
    expect(c).toContain('api.post<ClaveCambiadaApi>("/api/cuenta/clave", cuerpoClavePropia(form))');
    expect(c).toContain("setForm(VACIO)");
    expect(c).toContain("setExito(EXITO_CLAVE_PROPIA)");
    expect(EXITO_CLAVE_PROPIA).toBe("Listo: tu contraseña cambió. Este equipo sigue conectado; tus sesiones en otros dispositivos se cerraron.");
    // Tras un 429, el botón espera lo que pide Retry-After.
    expect(c).toMatch(/error\.status === 429\) setEspera\(\{ ms: \(esperaDeError\(error\) \?\? ESPERA_429_DEFECTO_SEGUNDOS\) \* 1000 \}\)/);
    expect(c).toContain("disabled={enviando || espera !== null}");
  });

  it("la página la abre cualquier rol con perfil activo y le pasa solo nombre, correo y rol", () => {
    const p = sinComentarios(fuente("src/app/(app)/cuenta/page.tsx"));
    expect(p).toContain('if (r.estado !== "ok") redirect("/");');
    expect(p).toContain("perfil={{ nombre: r.perfil.nombre, email: r.perfil.email, rol: r.rol }}");
  });
});
