import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_SECTIONS, puedeVerRuta, seccionesVisibles } from "../src/lib/nav";

/** Estructura de la pantalla /maestros/precios-objetivo (M15, ficha 15 §4 y R18): patrones del frontend y escritura oculta al comprador. */

const RAIZ = path.resolve(__dirname, "..");
const PAGINA = "src/app/(app)/maestros/precios-objetivo/";
const COMPONENTES = "src/components/precios-objetivo/";
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const listar = (dir: string) => readdirSync(path.join(RAIZ, dir)).filter((f) => /\.(ts|tsx)$/.test(f) && statSync(path.join(RAIZ, dir, f)).isFile()).map((f) => `${dir}${f}`);
const archivos = [...listar(PAGINA), ...listar(COMPONENTES)];
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("estructura de la pantalla /maestros/precios-objetivo", () => {
  it("existen la página, el panel y los componentes de la ficha", () => {
    for (const f of ["page.tsx", "precios-objetivo-panel.tsx"]) expect(archivos).toContain(`${PAGINA}${f}`);
    for (const f of ["tabla-precios.tsx", "formulario-precio.tsx", "panel-parametros.tsx", "panel-historial.tsx", "importar-precios.tsx", "descarga.ts"]) expect(archivos).toContain(`${COMPONENTES}${f}`);
  });

  it("la página es un server component mínimo: valida la sesión con perfilActual, deja entrar a los tres roles y envuelve el panel en Suspense", () => {
    const p = fuente(`${PAGINA}page.tsx`);
    expect(p).not.toContain('"use client"');
    expect(p).toContain("perfilActual()");
    expect(p).toContain('redirect("/")');
    expect(p).not.toContain("puedeEditarMaestros");
    expect(p).toMatch(/<Suspense[\s\S]*<PreciosObjetivoPanel rol=\{r\.rol\}/);
  });

  it("el panel es cliente, guarda la pestaña en la URL y decide la escritura con puedeEditarMaestros", () => {
    const p = fuente(`${PAGINA}precios-objetivo-panel.tsx`);
    expect(p.startsWith('"use client"')).toBe(true);
    expect(p).toMatch(/history\.pushState/);
    expect(p).toContain("puedeEditarMaestros(rol)");
    expect(p).toContain("filtroPorDefecto(rol,");
  });

  it("ningún archivo habla con Supabase ni usa fetch directo: todo va por /api con `api` o los hooks", () => {
    for (const f of archivos) {
      const c = fuente(f);
      expect(c, f).not.toMatch(/@supabase|supabase\/(browser|admin|server)/);
      expect(c, f).not.toMatch(/\bfetch\(/);
    }
  });

  it("las escrituras son los POST de la ficha y ninguna usa PUT, PATCH ni DELETE", () => {
    expect(fuente(`${COMPONENTES}formulario-precio.tsx`)).toContain('api.post<GuardarPrecioObjetivoApi>("/api/precios-objetivo"');
    expect(fuente(`${PAGINA}precios-objetivo-panel.tsx`)).toMatch(/api\.post<QuitarPrecioObjetivoApi>\(`\/api\/precios-objetivo\/\$\{d\.id\}\/quitar`, \{ revision: d\.revision \}\)/);
    expect(fuente(`${COMPONENTES}importar-precios.tsx`)).toContain('api.post<ReporteImportacionPreciosApi>("/api/precios-objetivo/importar"');
    expect(fuente(`${COMPONENTES}panel-parametros.tsx`)).toContain('api.post<GuardarParametrosApi>("/api/precios-objetivo/parametros"');
    for (const f of archivos) expect(fuente(f), f).not.toMatch(/api\.(put|patch|delete)/);
  });

  it("guardar manda parametros_version_vista; reactivar manda la revisión de la fila (I4, I10)", () => {
    const c = fuente(`${COMPONENTES}formulario-precio.tsx`);
    expect(c).toContain("parametros_version_vista: parametros.version");
    expect(c).toMatch(/revision: modo\.tipo === "definir" \? null : \(def\?\.revision \?\? null\)/);
    expect(fuente(`${PAGINA}precios-objetivo-panel.tsx`)).toContain("textoAvisoParametros(r.aviso_parametros)");
  });

  it("los tipos y la lógica salen del contrato del módulo (T0), no se duplican", () => {
    const todo = archivos.map(fuente).join("\n");
    expect(todo).toContain('from "@/lib/precios-objetivo/tipos-api"');
    expect(todo).toContain('from "@/lib/precios-objetivo/calculo"');
    expect(todo).toContain('from "@/lib/precios-objetivo/origenes"');
    expect(todo).toContain('from "@/lib/precios-objetivo/esquemas"');
    const s = sinComentarios(todo);
    expect(s).not.toMatch(/type (TablaPreciosObjetivoApi|DefinicionApi|ParametrosTeoricosApi)\s*=/);
    expect(s).not.toMatch(/function (calcularObjetivos|redondearMitadArriba)\b/);
  });

  it("quitar y aplicar la importación piden confirmación con DialogoConfirmar; los errores de la API se muestran con Alert", () => {
    const p = fuente(`${PAGINA}precios-objetivo-panel.tsx`);
    expect(p).toContain("<DialogoConfirmar");
    expect(p).toContain("textoConfirmarQuitar(");
    expect(p).toContain("{textoError(quitar.error)}");
    const i = fuente(`${COMPONENTES}importar-precios.tsx`);
    expect(i).toContain("<DialogoConfirmar");
    expect(i).toContain("disabled={!aplicable || enviando !== null}");
    for (const f of ["formulario-precio.tsx", "panel-parametros.tsx", "panel-historial.tsx", "importar-precios.tsx"]) expect(fuente(`${COMPONENTES}${f}`), f).toContain("<Alert");
  });

  it("los formularios se deshabilitan mientras envían y no se cierran a medias", () => {
    for (const f of ["formulario-precio.tsx", "panel-parametros.tsx"]) {
      const c = fuente(`${COMPONENTES}${f}`);
      expect(c, f).toContain("disabled={accion.ocupado}");
      expect(c, f).toContain("cerrable={!accion.ocupado}");
    }
  });

  it("la importación manda solo las ocho columnas mapeadas y exige vista previa antes de aplicar", () => {
    const i = fuente(`${COMPONENTES}importar-precios.tsx`);
    expect(i).toContain("filasMapeadas(archivo, mapeo, CAMPOS_IMPORTACION)");
    expect(i).toContain("huella_previa: previa.huella");
    expect(i).toContain("parametros_version_vista: previa.parametros_version");
    expect(i).toMatch(/if \(modo === "aplicar" && !previaVigente\) return;/);
  });

  it("los botones de escritura solo salen con puedeEditar (R18)", () => {
    const p = fuente(`${PAGINA}precios-objetivo-panel.tsx`);
    expect(p).toMatch(/\{puedeEditar && \(\s*<Button[^>]*onClick=\{\(\) => setImportando\(true\)\}/);
    expect(fuente(`${COMPONENTES}panel-parametros.tsx`)).toMatch(/puedeEditar \? <Button onClick=\{\(\) => setEditando\(true\)\}>Guardar nueva versión<\/Button>/);
    expect(fuente(`${COMPONENTES}tabla-precios.tsx`)).toContain("accionesFila(fila.fila, puedeEditar)");
  });

  it("el historial pagina por cursor con [Ver más] y se filtra por combinación o lote", () => {
    const h = fuente(`${COMPONENTES}panel-historial.tsx`);
    expect(h).toContain("urlHistorial(filtro, siguiente)");
    expect(h).toContain("Ver más");
    expect(h).toContain("Ver esta importación");
    expect(h).toContain("Quitar filtro");
  });

  it("SheetJS solo se carga bajo demanda: ningún import estático de xlsx y la descarga usa descargarLibro", () => {
    for (const f of archivos) expect(fuente(f), f).not.toMatch(/from "xlsx"/);
    expect(fuente(`${COMPONENTES}descarga.ts`)).toContain("descargarLibro(");
  });

  it("sin setState síncrono en efectos: la pantalla no usa useEffect", () => {
    for (const f of archivos) expect(sinComentarios(fuente(f)), f).not.toContain("useEffect(");
  });

  it("la pantalla no usa colores sueltos: solo los tokens del tema", () => {
    for (const f of archivos) {
      const c = sinComentarios(fuente(f));
      expect(c, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(c, f).not.toMatch(/\b(?:bg|text|border)-(?:red|green|blue|yellow|gray|slate|zinc|amber|emerald|white|black)\b/);
    }
  });
});

describe("menú y acceso por rol", () => {
  it("«Precios objetivo» está en Maestros, grupo «Consulta», después de los responsables (UX 3, §5.1), sin roles ni pendiente", () => {
    const maestros = NAV_SECTIONS.find((s) => s.title === "Maestros");
    const hrefs = maestros?.links.map((l) => l.href) ?? [];
    expect(maestros?.subtitulo).toBe("Consulta");
    expect(hrefs.indexOf("/maestros/precios-objetivo")).toBe(hrefs.indexOf("/maestros/responsables") + 1);
    const l = maestros?.links.find((x) => x.href === "/maestros/precios-objetivo");
    expect(l?.label).toBe("Precios objetivo");
    expect(l?.roles).toBeUndefined();
    expect(l?.pendiente).toBeUndefined();
  });

  it("los tres roles lo ven en el menú y entran por URL", () => {
    for (const rol of ["admin", "planner", "comprador"] as const) {
      expect(seccionesVisibles(rol).flatMap((s) => s.links).some((x) => x.href === "/maestros/precios-objetivo"), rol).toBe(true);
      expect(puedeVerRuta(rol, "/maestros/precios-objetivo"), rol).toBe(true);
    }
  });
});

describe("seguridad de la pantalla de precios objetivo", () => {
  it("ningún archivo de la pantalla pinta HTML crudo (notas y resúmenes del historial van como texto)", () => {
    for (const f of archivos) expect(sinComentarios(fuente(f)), f).not.toContain("dangerouslySetInnerHTML");
  });

  it("el importador rechaza archivos de más de 5 MB antes de leerlos", () => {
    const s = sinComentarios(fuente(`${COMPONENTES}importar-precios.tsx`));
    expect(s).toContain("MAX_BYTES_ARCHIVO = 5 * 1024 * 1024");
    expect(s.indexOf("f.size > MAX_BYTES_ARCHIVO")).toBeGreaterThan(-1);
    expect(s.indexOf("f.size > MAX_BYTES_ARCHIVO")).toBeLessThan(s.indexOf("void cargar(f)"));
  });
});
