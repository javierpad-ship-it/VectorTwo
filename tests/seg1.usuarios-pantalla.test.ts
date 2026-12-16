import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCIONES_USUARIO, NOMBRE_ACCION, describirEvento, type AccionUsuario } from "@/lib/usuarios/eventos";
import { cuerpoCambioClave } from "@/lib/usuarios/clave-nueva";
import { AVISO_SESIONES_OTRO } from "@/lib/usuarios/textos-clave";
import type { ObjetivoHistorial, UsuarioEventoApi } from "@/lib/usuarios/tipos-api";

/**
 * SEG 1 · pantallas de Usuarios (ficha `docs/modulos/seg1-correcciones-diagnostico.md` §4.2, §4.3 y §6.1, decisión 509): el diálogo
 * «Cambiar contraseña» con el aviso de sesiones y sin casilla, el envío de solo `{ password }`, la fila propia con «Mi cuenta», la pestaña
 * «Historial» solo para el admin y su lógica pura. Render de servidor sin red: `useColeccion` se sustituye por una colección fija y los
 * efectos no corren (el Historial se pinta en su estado de carga).
 */

const coleccion = vi.hoisted(() => ({ datos: [] as unknown[] }));
const nav = vi.hoisted(() => ({ busqueda: "" }));
vi.mock("@/lib/use-coleccion", () => ({
  useColeccion: () => ({ datos: coleccion.datos, cargando: false, error: null, setError: () => {}, recargar: () => Promise.resolve() }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.busqueda),
  usePathname: () => "/usuarios",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  redirect: () => {},
}));

const { UsuariosPanel } = await import("@/app/(app)/usuarios/usuarios-panel");
const { DialogoClave, descripcionDialogoClave } = await import("@/app/(app)/usuarios/dialogo-clave");
const { COLUMNAS_HISTORIAL } = await import("@/app/(app)/usuarios/historial-usuarios");
const { DataTable } = await import("@/components/ui/data-table");
const { TarjetasDeColumnas } = await import("@/components/ui/tarjetas-columnas");
const vista = await import("@/app/(app)/usuarios/vista-historial");

const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const texto = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const ADMIN = "00000000-0000-4000-8000-000000000001";
const GERENTE = "00000000-0000-4000-8000-000000000002";
const C1 = "00000000-0000-4000-8000-000000000003";
const BORRADO = "00000000-0000-4000-8000-000000000009";
const perfil = (id: string, nombre: string, rol: string) => ({
  id,
  email: `${nombre.toLowerCase().replace(/\s+/g, ".")}@ejemplo.test`,
  nombre,
  rol,
  activo: true,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  responsabilidades: 0,
});

const html = (soloLectura: boolean, busqueda = "", actorId = soloLectura ? GERENTE : ADMIN) => {
  nav.busqueda = busqueda;
  return renderToStaticMarkup(createElement(UsuariosPanel, { actorId, soloLectura }));
};
/** La fila `<tr>` de la tabla que contiene `marca`. */
const fila = (h: string, marca: string): string => {
  const f = [...h.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => m[0]).find((x) => x.includes(marca));
  if (!f) throw new Error(`no está la fila de ${marca}`);
  return f;
};

beforeEach(() => {
  coleccion.datos = [perfil(ADMIN, "Admin A", "admin"), perfil(GERENTE, "Gerente G", "gerente_compras"), perfil(C1, "Comprador C1", "comprador")];
  nav.busqueda = "";
});

describe("describirEvento: la columna «Qué» para las ocho acciones (§4.3)", () => {
  const casos: [AccionUsuario, UsuarioEventoApi["antes"], UsuarioEventoApi["despues"], string][] = [
    ["crear", null, { email: "a@x.test", nombre: null, rol: "planner", activo: true }, "Creó el usuario (planner)"],
    ["cambiar_rol", { rol: "comprador" }, { rol: "planner" }, "Cambió el rol: comprador → planner"],
    ["editar_nombre", { nombre: null }, { nombre: "Ana" }, "Cambió el nombre: — → Ana"],
    ["desactivar", { activo: true }, { activo: false }, "Desactivó"],
    ["reactivar", { activo: false }, { activo: true }, "Reactivó"],
    ["cambiar_clave", null, null, "Cambió la contraseña"],
    ["eliminar", { email: "a@x.test", nombre: "Ana", rol: "planner", activo: true }, null, "Eliminó el usuario"],
    ["cambiar_clave_propia", null, null, "Cambió su propia contraseña"],
  ];
  it.each(casos)("%s", (accion, antes, despues, esperado) => {
    expect(describirEvento({ accion, antes, despues })).toBe(esperado);
  });
  it("cubre el catálogo entero", () => {
    expect(new Set(casos.map((c) => c[0]))).toEqual(new Set(ACCIONES_USUARIO));
  });
});

describe("diálogo «Cambiar contraseña» del admin sobre otra persona (§4.2)", () => {
  const pinta = () => renderToStaticMarkup(createElement(DialogoClave, { email: "ana@ejemplo.test", onGuardar: async () => {}, onCerrar: () => {} }));

  it("la descripción avisa que se cerrarán sus sesiones abiertas y no hay casilla", () => {
    expect(AVISO_SESIONES_OTRO).toBe("Se cerrarán sus sesiones abiertas.");
    expect(descripcionDialogoClave("ana@ejemplo.test")).toBe("Usuario ana@ejemplo.test. La contraseña anterior deja de valer en cuanto se guarda. Se cerrarán sus sesiones abiertas.");
    const h = pinta();
    expect(h).toContain(descripcionDialogoClave("ana@ejemplo.test"));
    expect(h).not.toContain('type="checkbox"');
    expect(h).not.toContain('role="switch"');
  });

  it("dos campos ocultos con new-password y el tope de 72", () => {
    const h = pinta();
    expect(h.match(/type="password"/g)).toHaveLength(2);
    expect(h.match(/autoComplete="new-password"/gi)).toHaveLength(2);
    expect(h.match(/maxLength="72"/gi)).toHaveLength(2);
  });

  it("el envío manda solo { password }, nunca junto con nombre, rol o estado", () => {
    expect(cuerpoCambioClave("nueva-123")).toEqual({ password: "nueva-123" });
    expect(Object.keys(cuerpoCambioClave("x"))).toEqual(["password"]);
    const panel = sinComentarios(fuente("src/app/(app)/usuarios/usuarios-panel.tsx"));
    expect(panel).toContain("await api.patch(`/api/usuarios/${p.id}`, cuerpoCambioClave(nueva));");
    // Ningún otro PATCH del panel lleva la contraseña.
    expect(panel).not.toMatch(/api\.patch\([^)]*password/);
  });
});

describe("fila propia: «Mi cuenta» en lugar de cambiar la clave (§4.2)", () => {
  it("la fila del admin que mira lleva el enlace a /cuenta y no la acción de cambiar la contraseña", () => {
    const propia = fila(html(false), "admin.a@ejemplo.test");
    expect(propia).toMatch(/<a [^>]*href="\/cuenta"[^>]*>Mi cuenta<\/a>/);
    expect(propia).not.toContain(">Clave<");
    expect(propia).not.toContain("Cambiar la clave");
  });

  it("las filas de los demás conservan «Clave», con nombre accesible que dice de quién", () => {
    const otra = fila(html(false), "comprador.c1@ejemplo.test");
    expect(otra).toContain('aria-label="Cambiar la clave de comprador.c1@ejemplo.test"');
    expect(otra).toContain(">Clave<");
    expect(otra).not.toContain('href="/cuenta"');
    expect(otra).toContain('aria-label="Desactivar a comprador.c1@ejemplo.test"');
    expect(otra).toContain('aria-label="Eliminar a comprador.c1@ejemplo.test"');
  });

  it("el gerente de compras (solo lectura) no ve acciones ni el enlace", () => {
    const h = html(true);
    expect(h).not.toContain('href="/cuenta"');
    expect(h).not.toContain(">Clave<");
  });
});

describe("pestaña «Historial» solo para el admin (§4.3)", () => {
  it("el admin ve la barra Usuarios · Historial, con nombre; arranca en Usuarios", () => {
    const h = html(false);
    expect(h).toContain('role="tablist" aria-label="Secciones de Usuarios"');
    expect(h).toMatch(/<button id="usuarios-tab-usuarios"[^>]*aria-selected="true"/);
    expect(h).toMatch(/<button id="usuarios-tab-historial"[^>]*aria-selected="false"[^>]*>Historial<\/button>/);
    expect(h).toContain('role="tabpanel" id="usuarios-panel" aria-labelledby="usuarios-tab-usuarios"');
    expect(h).toContain("Usuarios registrados");
  });

  it("con ?pestana=historial el admin ve los filtros, con «Todos» y «Todas», y la tabla cargando", () => {
    const h = html(false, "pestana=historial");
    expect(h).toMatch(/<button id="usuarios-tab-historial"[^>]*aria-selected="true"/);
    expect(h).toContain('aria-labelledby="usuarios-tab-historial"');
    expect(h).toContain("Historial de cambios");
    expect(h).not.toContain("Usuarios registrados");
    expect(h).not.toContain("Nuevo usuario");
    const t = texto(h);
    for (const x of ["Usuario", "Acción", "Todos", "Todas"]) expect(t, x).toContain(x);
    for (const a of ACCIONES_USUARIO) expect(h, a).toContain(`<option value="${a}">${NOMBRE_ACCION[a]}</option>`);
    // El filtro «Usuario» ya lista los perfiles de hoy (los del historial llegan con la primera página).
    expect(h).toContain(`<option value="${C1}">comprador.c1@ejemplo.test</option>`);
    expect(h).toContain('aria-label="Historial de usuarios"');
    expect(h).not.toContain("Quitar filtros");
  });

  it("el gerente no ve la barra; ?pestana=historial no le abre nada", () => {
    for (const q of ["", "pestana=historial"]) {
      const h = html(true, q);
      expect(h, q).not.toContain('role="tablist"');
      expect(h, q).not.toContain("Historial");
      expect(h, q).toContain("Usuarios registrados");
    }
  });

  it("la página envuelve el panel en Suspense (la pestaña va en la URL)", () => {
    const p = sinComentarios(fuente("src/app/(app)/usuarios/page.tsx"));
    expect(p).toContain("<Suspense fallback={<EsqueletoPagina />}>");
    expect(sinComentarios(fuente("src/app/(app)/usuarios/usuarios-panel.tsx"))).toContain('usePestanaUrl<PestanaUsuarios>({ visibles: soloLectura ? PESTANAS_LECTURA : PESTANAS_ADMIN, porDefecto: "usuarios" })');
  });
});

describe("vista pura del Historial", () => {
  const evento = (extra: Partial<UsuarioEventoApi> = {}): UsuarioEventoApi => ({
    id: "e1",
    created_at: "2026-12-16T15:04:00Z",
    solicitud_id: "s1",
    accion: "cambiar_rol",
    objetivo_id: C1,
    objetivo_email: "comprador.c1@ejemplo.test",
    objetivo_vigente: true,
    actor_id: ADMIN,
    actor_email: "admin.a@ejemplo.test",
    actor_nombre: "Admin A",
    actor_rol: "admin",
    antes: { rol: "comprador" },
    despues: { rol: "planner" },
    ...extra,
  });

  it("urlHistorial: filtros y cursor en la consulta; sin nada, la ruta sola", () => {
    expect(vista.urlHistorial(vista.FILTROS_HISTORIAL_VACIOS)).toBe("/api/usuarios/eventos");
    expect(vista.urlHistorial({ objetivo: C1, accion: "" })).toBe(`/api/usuarios/eventos?objetivo=${C1}`);
    expect(vista.urlHistorial({ objetivo: "", accion: "eliminar" }, "e9")).toBe("/api/usuarios/eventos?accion=eliminar&antes=e9");
    expect(vista.hayFiltrosHistorial(vista.FILTROS_HISTORIAL_VACIOS)).toBe(false);
    expect(vista.hayFiltrosHistorial({ objetivo: "", accion: "crear" })).toBe(true);
    expect(vista.accionDeFiltro("crear")).toBe("crear");
    expect(vista.accionDeFiltro("cerrar_sesiones")).toBe("");
  });

  it("filtro «Usuario»: unión de perfiles de hoy y del historial, sin repetir, por correo y con «(eliminado)» (M12)", () => {
    const perfiles = [
      { id: C1, email: "zeta@ejemplo.test" },
      { id: ADMIN, email: "admin@ejemplo.test" },
    ];
    const objetivos: ObjetivoHistorial[] = [
      { id: C1, email: "correo-viejo@ejemplo.test", vigente: true },
      { id: BORRADO, email: "borrado@ejemplo.test", vigente: false },
    ];
    expect(vista.opcionesUsuarioHistorial(perfiles, objetivos)).toEqual([
      { id: ADMIN, texto: "admin@ejemplo.test" },
      { id: BORRADO, texto: "borrado@ejemplo.test (eliminado)" },
      { id: C1, texto: "zeta@ejemplo.test" },
    ]);
    expect(vista.opcionesUsuarioHistorial(perfiles, null).map((o) => o.id)).toEqual([ADMIN, C1]);
  });

  it("«Quién», «A quién» y unir páginas sin repetir", () => {
    expect(vista.quienDelEvento(evento())).toEqual({ nombre: "Admin A", rol: "Administrador" });
    expect(vista.quienDelEvento(evento({ actor_nombre: null, actor_rol: "gerente_compras" }))).toEqual({ nombre: "admin.a@ejemplo.test", rol: "Gerente de compras" });
    expect(vista.aQuienDelEvento(evento())).toBe("comprador.c1@ejemplo.test");
    expect(vista.aQuienDelEvento(evento({ objetivo_vigente: false }))).toBe("comprador.c1@ejemplo.test (eliminado)");
    const a = evento({ id: "a" });
    const b = evento({ id: "b" });
    expect(vista.unirPagina([a, b], [b, evento({ id: "c" })]).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("los textos de vacío", () => {
    expect(vista.TEXTO_HISTORIAL_VACIO).toBe("Todavía no hay cambios registrados. El historial empieza con la versión 0.36.0.");
    expect(vista.TEXTO_HISTORIAL_SIN_COINCIDENCIAS).not.toBe(vista.TEXTO_HISTORIAL_VACIO);
  });

  it("tabla y tarjetas: cuándo en hora de Lima, quién con su rol, a quién con «(eliminado)» y qué; nunca una contraseña", () => {
    const filas = [evento(), evento({ id: "e2", accion: "eliminar", objetivo_vigente: false, antes: { email: "comprador.c1@ejemplo.test", nombre: "C1", rol: "comprador", activo: true }, despues: null })];
    const tabla = renderToStaticMarkup(createElement(DataTable<UsuarioEventoApi>, { etiqueta: "Historial de usuarios", columnas: COLUMNAS_HISTORIAL, filas, claveFila: (e) => e.id }));
    const tarjetas = renderToStaticMarkup(createElement(TarjetasDeColumnas<UsuarioEventoApi>, { etiqueta: "Historial de usuarios", columnas: COLUMNAS_HISTORIAL, filas, claveFila: (e) => e.id }));
    for (const h of [tabla, tarjetas]) {
      const t = texto(h);
      for (const x of ["Cuándo", "Quién", "A quién", "Qué", "16-dic-26 10:04", "Admin A", "Administrador", "Cambió el rol: comprador → planner", "Eliminó el usuario", "comprador.c1@ejemplo.test (eliminado)"]) {
        expect(t, x).toContain(x);
      }
      expect(h.toLowerCase()).not.toMatch(/password|contraseña:/);
    }
    expect(tabla).toContain('aria-label="Historial de usuarios"');
    expect(COLUMNAS_HISTORIAL.map((c) => c.clave)).toEqual(["cuando", "quien", "a_quien", "que"]);
  });

  it("«Mostrar más» usa el cursor `siguiente` y descarta una página que llega después de cambiar los filtros", () => {
    const c = sinComentarios(fuente("src/app/(app)/usuarios/historial-usuarios.tsx"));
    expect(c).toContain("api.get<HistorialUsuariosApi>(urlHistorial(filtros, pagina.siguiente))");
    expect(c).toContain("if (urlVigente.current !== base) return;");
    expect(c).toContain("Mostrar más");
    // Sin setState síncrono en el efecto: «cargando» lo ponen quien filtra y quien recarga.
    const efecto = c.match(/useEffect\(\(\) => \{\s*let vigente = true;[\s\S]*?\}, \[url, version\]\);/)?.[0] ?? "";
    expect(efecto).not.toBe("");
    expect(efecto.split(".then(")[0]).not.toMatch(/set[A-Z]\w*\(/);
  });
});
