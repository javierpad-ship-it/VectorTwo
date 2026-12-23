import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_SECTIONS, esActivo, puedeVerRuta, seccionesVisibles } from "../src/lib/nav";

/**
 * Estructura de las pantallas de Compras de M8 (T3a): patrones obligatorios del frontend (página mínima de servidor con el panel de cliente
 * al lado, datos solo por /api, kit de UI, confirm en lo destructivo, errores con Alert), los hooks hablando con las rutas del contrato y el
 * menú: la sección la ven los tres roles y `/compras/registro` también (los botones de escritura se ocultan por rol).
 */

const RAIZ = path.resolve(__dirname, "..");
const DIRS = ["src/app/(app)/compras", "src/components/compras"];
const HOOKS = ["src/lib/flujo/use-flujo.ts", "src/lib/compras/use-compras.ts"];
const fuente = (ruta: string) => readFileSync(path.join(RAIZ, ruta), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

function archivosDe(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((f) => {
    const ruta = `${dir}/${f}`;
    if (statSync(path.join(RAIZ, ruta)).isDirectory()) return archivosDe(ruta);
    return /\.(ts|tsx)$/.test(f) ? [ruta] : [];
  });
}
const ARCHIVOS = [...DIRS.flatMap(archivosDe), ...HOOKS];
const PAGINAS = [
  { ruta: "src/app/(app)/compras/page.tsx", panel: "HuecosPanel", archivoPanel: "src/app/(app)/compras/huecos-panel.tsx" },
  { ruta: "src/app/(app)/compras/flujo/page.tsx", panel: "FlujoPanel", archivoPanel: "src/app/(app)/compras/flujo/flujo-panel.tsx" },
  { ruta: "src/app/(app)/compras/registro/page.tsx", panel: "RegistroPanel", archivoPanel: "src/app/(app)/compras/registro/registro-panel.tsx" },
];

describe("estructura de las tres pantallas", () => {
  it("cada página es un server component mínimo: obtiene el perfil, redirige si no hay y envuelve el panel en Suspense con el rol", () => {
    for (const p of PAGINAS) {
      const c = fuente(p.ruta);
      expect(c, p.ruta).not.toContain('"use client"');
      expect(c, p.ruta).toContain("perfilActual()");
      expect(c, p.ruta).toContain('redirect("/")');
      expect(c, p.ruta).toMatch(new RegExp(`<Suspense[\\s\\S]*<${p.panel} rol=\\{r\\.rol\\}`));
      expect(c, p.ruta).toContain("export const metadata");
    }
  });

  it("cada panel es de cliente, recibe el rol y guarda sus filtros en la URL con la API de historial", () => {
    for (const p of PAGINAS) {
      const c = fuente(p.archivoPanel);
      expect(c.startsWith('"use client"'), p.archivoPanel).toBe(true);
      expect(c, p.archivoPanel).toContain("useSearchParams");
      expect(c, p.archivoPanel).toMatch(/history\.(replaceState|pushState)/);
      expect(c, p.archivoPanel).toMatch(/\{ rol(?:, perfilId(?:, viajeActivoInicial)?)? \}: \{ rol: Rol/);
    }
  });

  it("el panel de Flujo y el de Compras ocultan la escritura al comprador (la API la exige con requirePlanner)", () => {
    for (const f of ["src/app/(app)/compras/flujo/flujo-panel.tsx", "src/app/(app)/compras/registro/registro-panel.tsx"]) {
      const c = fuente(f);
      expect(c, f).toContain("const puedeEscribir = puedeEditarMaestros(rol)");
    }
    // Importar (ficha 08b y decisión de Javier del 2026-11-04): el importador normal es de los tres roles, la carga inicial solo de admin y planner; lo decide `puedeImportar`.
    expect(fuente("src/app/(app)/compras/registro/registro-panel.tsx")).toMatch(/puedeImportarCompras && \(\s*<Button onClick=\{\(\) => irA\(\{ \.\.\.parametros, importar: true/);
    expect(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx")).toContain("puedeEscribir && datos");
    const detalle = fuente("src/components/compras/detalle-compra.tsx");
    expect(detalle).toContain("const puedeRecibir = puedeEscribir && compra.puede.recibir");
    expect(detalle).toContain("puedeEscribir && compra.puede.cancelar");
    // 08e: la Conciliación ya no escribe (sin «Aceptar sugerencia»), así que no tiene permisos que ocultar.
    expect(fuente("src/components/compras/pestana-conciliacion.tsx")).not.toContain("puedeEscribir");
  });

  it("el rol llega al panel de Huecos solo para decidir «Mis líneas» y el tono de «Comprar»: es un filtro, nunca un permiso", () => {
    // 00b (decisión 279) y UX 3 (406): «Mis líneas» por defecto para quien puede tener GM (comprador o gerente de compras) con combinaciones;
    // la regla vive una sola vez, en `alcanceInicial` del módulo común, y Huecos la usa con las combinaciones de su respuesta.
    expect(fuente("src/components/compras/filtros-compartidos.ts")).toContain("const ofrece = puedeSerResponsableGm(rol) && combinaciones > 0;");
    expect(fuente("src/components/compras/vista-huecos.ts")).toContain("return alcanceInicial(rol, combinaciones, p.mio).alcance;");
    expect(sinComentarios(fuente("src/app/(app)/compras/huecos-panel.tsx"))).toContain("alcanceInicial(rol, combinaciones.length, parametros.mio)");
    // 08i (decisiones 350 y 356, R-3): «Comprar» va en TODAS las tarjetas; el rol solo decide su tono.
    const panel = sinComentarios(fuente("src/app/(app)/compras/huecos-panel.tsx"));
    // 08j: además lleva el modo «Incluir compras sin OC» con el que se calculó el hueco.
    expect(panel).toContain("hrefComprar={hrefComprar(t, { meses, saldo: t.saldo_n_meses, mes: t.primer_mes_falta, volver, incluyeSinOc: huecos.datos!.datos.incluye_sin_oc })}");
    expect(panel).toContain("tonoComprar={botonComprar(rol, t.mia, t.senal).tono}");
    expect(panel).not.toMatch(/botonComprar\([^)]*\)\.visible/);
  });
});

describe("08i · recorrido «hueco → compra»", () => {
  const HUECO_TS = "src/components/compras/vista-hueco-compra.ts";

  it("R-1: ningún archivo manda `hueco_` a una ruta de la API (ni la API ni los hooks lo conocen)", () => {
    const deLaApi = [...archivosDe("src/app/api"), ...archivosDe("src/lib")];
    for (const f of deLaApi) expect(fuente(f), f).not.toMatch(/hueco_|volver=/);
    for (const f of ARCHIVOS.filter((x) => /hueco_/.test(fuente(x)))) {
      const c = sinComentarios(fuente(f));
      expect(c, f).not.toMatch(/\bapi\.(get|post|put|patch|delete)\b|["'`]\/api\//);
    }
    // El cuerpo de «Guardar compra» sale de `validarNuevaCompra(cabecera, líneas, forma de pago)` (08p: la forma de pago es obligatoria): el
    // contexto del hueco no entra.
    expect(sinComentarios(fuente("src/components/compras/nueva-compra.tsx"))).toMatch(/validarNuevaCompra\(\s*cabecera,\s*lineas\.map\(\(l\) => l\.cuerpo\),\s*formaPago\.cuerpo,?\s*\)/);
  });

  it("R-3: `vista-hueco-compra.ts` no compara roles con literales ni reutiliza el predicado de las llegadas (297)", () => {
    const c = sinComentarios(fuente(HUECO_TS));
    expect(c).toContain("limitaComprarASusGm(rol)");
    expect(c).not.toContain("veSoloSusGmEnLlegadas");
    expect(c).not.toMatch(/["'](?:admin|planner|comprador|gerente_compras)["']/);
  });

  it("R-10: nada del recuadro deshabilita «Guardar compra» (solo se deshabilita mientras envía)", () => {
    const nueva = sinComentarios(fuente("src/components/compras/nueva-compra.tsx"));
    expect(nueva).toMatch(/onClick=\{\(\) => void guardar\(\)\} disabled=\{accion\.ocupado\}/);
    expect(sinComentarios(fuente("src/components/compras/recuadro-hueco.tsx"))).not.toMatch(/disabled=/);
  });

  it("R-11: «Comprar» y «Volver al hueco» cambian de página con Link o router.push, nunca con `irA` del panel; el contexto se limpia explícitamente", () => {
    for (const f of ["src/components/compras/tarjeta-hueco.tsx", "src/components/compras/detalle-fila.tsx"]) {
      const c = sinComentarios(fuente(f));
      // UX 7 (§3.2.4): `EnlaceBoton` y `EnlaceFila` son `Link` del kit.
      expect(c, f).toMatch(/<(?:Link|EnlaceFila|EnlaceBoton)\s+href=\{hrefComprar\}/);
      expect(c, f).not.toContain("irA(");
    }
    const registro = sinComentarios(fuente("src/app/(app)/compras/registro/registro-panel.tsx"));
    expect(registro).toContain("router.push(huecoVolver)");
    // UX 7 (§3.2.4): los dos son `Link` del kit (`BotonVolver` con `href` pinta un `EnlaceBoton`).
    expect(registro).toContain("<BotonVolver href={huecoVolver}");
    expect(registro).toContain("<EnlaceBoton href={mensaje.volver}");
    expect(registro).not.toMatch(/irA\([^)]*huecoVolver/);
    // El aviso con «Volver al hueco» solo se pinta con el contexto vigente (los dos sitios usan `mensajeVisible`) y salir del recorrido lo suelta.
    expect(registro).toContain("const mensajeVisible = mensajeEnRecorrido(mensaje, huecoVolver);");
    expect(registro.match(/\{mensajeVisible && <AlertaMensaje mensaje=\{mensajeVisible\}/g)).toHaveLength(2);
    expect(registro).not.toMatch(/<AlertaMensaje mensaje=\{mensaje\}/);
    expect(registro).toContain("if (siguiente.hueco === null) soltarVolver();");
    // UX 3 (§3.2.2 punto 7): cerrar el detalle suma el `mio` de `alcanceTrasCerrarDetalle`, sin dejar de limpiar el hueco.
    for (const t of ["href({ compra: null, hueco: null, mio: mioAlCerrar })} onClick={soltarVolver}", "href({ importar: false, hueco: null })} onClick={soltarVolver}"]) expect(registro, t).toContain(t);
    // Toda transición que no es guardar lleva `hueco: null`; guardar lo conserva.
    for (const t of [
      "href({ compra: null, hueco: null, mio: mioAlCerrar })",
      "href({ importar: false, hueco: null })",
      "href({ compra: c.id, hueco: null })",
      "irA({ ...parametros, importar: true, compra: null, hueco: null }",
      "irA({ ...parametros, nueva: true, compra: null, importar: false, hueco: null }",
      "irA({ ...parametros, nueva: false, hueco: null }",
      "irA({ ...parametros, importar: false, hueco: null }",
    ])
      expect(registro, t).toContain(t);
    expect(registro).toContain("irA({ ...parametros, nueva: false, compra: r.compra.id }, \"replace\")");
    expect(sinComentarios(fuente("src/components/compras/vista-compras.ts"))).toContain("if (p.hueco && (p.nueva || p.compra))");
  });

  it("R-13: «cuándo cuenta» es una sola constante (`TEXTO_CUANDO_CUENTA`) que usan la ayuda, el mensaje de compra creada, el recuadro y el importador", async () => {
    const { TEXTO_CUANDO_CUENTA, TEXTO_CUANDO_CUENTAN, textoCompraCreada } = await import("../src/components/compras/vista-captura");
    // 08j (P-13): la frase empieza por «Hasta que se emita su OC, …»; el cuerpo se busca desde «se emita su OC».
    const cuerpo = TEXTO_CUANDO_CUENTA.slice(TEXTO_CUANDO_CUENTA.indexOf("se emita su OC"));
    const cuerpoPlural = TEXTO_CUANDO_CUENTAN.slice(TEXTO_CUANDO_CUENTAN.indexOf("se emita su OC"));
    expect(cuerpo.startsWith("se emita su OC")).toBe(true);
    expect(cuerpoPlural.startsWith("se emita su OC")).toBe(true);
    // Cualquier forma escrita del «cuándo cuenta»: la de antes de 08h, la de la ficha y la vigente («… y se emita su OC»).
    const formas = /hasta que la confirme|hasta que se emita|se emita (?:su|la) OC|hasta que se aprueben/;
    for (const f of archivosDe("src/components/compras").filter((x) => !x.endsWith("vista-captura.ts"))) {
      const c = fuente(f);
      expect(c, f).not.toContain(cuerpo);
      expect(c, f).not.toContain(cuerpoPlural);
      expect(c, f).not.toMatch(formas);
    }
    // En `vista-captura.ts` la frase se escribe una sola vez (singular y plural salen de la misma plantilla).
    expect(sinComentarios(fuente("src/components/compras/vista-captura.ts")).match(new RegExp(formas.source, "g"))).toHaveLength(1);
    expect(TEXTO_CUANDO_CUENTA).toBe("Hasta que se emita su OC, suma en el flujo como compra sin OC");
    expect(TEXTO_CUANDO_CUENTAN).toBe("Hasta que se emita su OC, suman en el flujo como compras sin OC");
    expect(textoCompraCreada("C-1")).toContain(cuerpo);
    expect(sinComentarios(fuente("src/components/compras/importar-compras.tsx")).match(/\$\{textoCuandoCuentanEnFrase\(\)\}/g)).toHaveLength(4);
    expect(sinComentarios(fuente("src/components/compras/nueva-compra.tsx"))).toContain("{TEXTO_CUANDO_CUENTA}");
    expect(sinComentarios(fuente("src/components/compras/recuadro-hueco.tsx"))).toContain("{TEXTO_CUANDO_CUENTA}");
  });

  it("R-14: sin base de datos ni rutas nuevas (nada en `supabase/migrations` ni en `src/app/api` habla del hueco de «Comprar»)", () => {
    for (const f of readdirSync(path.join(RAIZ, "supabase/migrations"))) expect(readFileSync(path.join(RAIZ, "supabase/migrations", f), "utf8"), f).not.toMatch(/hueco_origen|hueco_gml/);
    for (const f of archivosDe("src/app/api")) expect(f, f).not.toMatch(/hueco[-_]?compra|comprar|desde-hueco/i);
  });
});

describe("datos, kit de UI y errores", () => {
  it("ningún archivo habla con Supabase ni usa fetch directo: todo va por /api con `api` o los hooks", () => {
    for (const f of ARCHIVOS) {
      const c = fuente(f);
      expect(c, f).not.toMatch(/@supabase|supabase\/(browser|admin|server)/);
      expect(c, f).not.toMatch(/\bfetch\(/);
    }
  });

  it("los hooks hablan con las rutas del contrato de T0", () => {
    const flujo = sinComentarios(fuente("src/lib/flujo/use-flujo.ts"));
    for (const r of ["/api/flujo${", "/api/flujo/huecos", "/api/flujo/fila", "/api/flujo/conciliacion${", "/api/flujo/parametros"]) expect(flujo, r).toContain(r);
    expect(flujo).toContain("api.put<ParametrosFlujoApi>(URL_PARAMETROS");
    // 08e (R-23): «Aceptar sugerencia» se retiró: el hook ya no habla con esa ruta.
    expect(flujo).not.toContain("/api/flujo/conciliacion/aceptar");
    expect(flujo).not.toMatch(/URL_ACEPTAR_SUGERENCIA|aceptarSugerencia|RespuestaAceptarApi/);
    const compras = sinComentarios(fuente("src/lib/compras/use-compras.ts"));
    for (const r of ["/api/compras", "/api/compras/${id}", "/api/compras/proveedores", "/api/compras/importar", "/recibir", "/recepciones/${recepcionId}?revision=${revision}", "/cancelar", "/historial"]) expect(compras, r).toContain(r);
    expect(compras).toContain("api.post<CompraApi>(`${urlCompra(compraId)}/recibir`");
    expect(compras).toContain("api.delete<CompraApi>(");
    expect(compras).toContain("useLectura<CompraApi[]>(filtros === null ? null : urlCompras(filtros), true)");
    expect(compras).toContain("useColeccion<ProveedorApi>(URL_PROVEEDORES)");
  });

  it("08e (R-23, decisión 254): la Conciliación queda de lectura, sin «Aceptar sugerencia», y enlaza a «Por cerrar»", () => {
    const flujo = sinComentarios(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx"));
    expect(flujo).not.toMatch(/aceptar|Aceptar/);
    const pestana = sinComentarios(fuente("src/components/compras/pestana-conciliacion.tsx"));
    expect(pestana).not.toMatch(/Aceptar sugerencia|onAceptar|<Button/);
    expect(pestana).toContain("Para cerrar o reprogramar llegadas vencidas, usa");
    expect(pestana).toContain("Viajes y embarques › Por cerrar");
    expect(pestana).toContain("href={RUTA_POR_CERRAR}");
    // Ningún archivo de src/ llama a la ruta retirada.
    for (const f of [...ARCHIVOS, "src/lib/flujo/esquemas.ts", "src/lib/flujo/tipos-api.ts"]) {
      expect(sinComentarios(fuente(f)), f).not.toContain("/api/flujo/conciliacion/aceptar");
      expect(sinComentarios(fuente(f)), f).not.toMatch(/aceptarSugerenciaSchema|AceptarSugerenciaCuerpo|CodigoErrorAceptar/);
    }
  });

  it("08e (R-21): el aviso «Por confirmar» ya no existe; Huecos, Flujo mensual, Compras y Viajes y embarques muestran la alerta de llegadas vencidas solo a admin y planner", () => {
    for (const f of ARCHIVOS) expect(sinComentarios(fuente(f)), f).not.toMatch(/AvisoPorConfirmar|aviso-por-confirmar/);
    expect(() => fuente("src/components/compras/aviso-por-confirmar.tsx")).toThrow();
    expect(sinComentarios(fuente("src/app/(app)/compras/huecos-panel.tsx"))).toContain("{puedeCerrarLlegadas(rol) && <AvisoLlegadasVencidas />}");
    expect(sinComentarios(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx"))).toContain("{puedeEscribir && <AvisoLlegadasVencidas />}");
    expect(sinComentarios(fuente("src/app/(app)/compras/registro/registro-panel.tsx"))).toContain("{puedeEscribir && <AvisoLlegadasVencidas />}");
    expect(sinComentarios(fuente("src/app/(app)/compras/agrupadores/agrupadores-panel.tsx"))).toContain("useResumenLlegadas(puedeCerrarLlegadas(rol))");
    // M16 (ficha 16 §4.2): Inicio monta la franja de pendientes solo con sesión, y la franja la alerta con la misma condición de rol.
    expect(sinComentarios(fuente("src/app/(app)/page.tsx"))).toContain('r.estado === "ok" && <FranjaPendientes rol={r.rol} />');
    expect(sinComentarios(fuente("src/components/inicio/franja-pendientes.tsx"))).toContain("{puedeCerrarLlegadas(rol) && <AvisoLlegadasVencidas />}");
  });

  it("Excel: Flujo y Compras usan las hojas de `lib/flujo/excel.ts` y la descarga del navegador, sin import estático de xlsx", () => {
    const descarga = sinComentarios(fuente("src/components/compras/descarga.ts"));
    expect(descarga).toContain("hojasFlujo(");
    expect(descarga).toContain("hojasCompras(");
    expect(descarga).toContain("descargarLibro");
    expect(sinComentarios(fuente("src/app/(app)/compras/flujo/flujo-panel.tsx"))).toContain("descargarFlujo(");
    expect(sinComentarios(fuente("src/app/(app)/compras/registro/registro-panel.tsx"))).toContain("descargarCompras(visibles.map(");
  });

  it("los tipos de la API se importan de los contratos del módulo y no se duplican", () => {
    const todo = ARCHIVOS.map((f) => sinComentarios(fuente(f))).join("\n");
    expect(todo).toContain('from "@/lib/flujo/tipos-api"');
    expect(todo).toContain('from "@/lib/compras/tipos-api"');
    for (const tipo of ["FlujoApi", "HuecosApi", "CompraApi", "ConciliacionApi", "TarjetaHuecoApi", "ReporteImportacionComprasApi", "ParametrosFlujoApi"]) {
      expect(todo, tipo).not.toMatch(new RegExp(`(?:type|interface) ${tipo}\\s*[=<{]`));
    }
  });

  it("lo destructivo pide confirmación con el diálogo del kit: quitar un ingreso, cancelar y aplicar la importación", () => {
    const registro = fuente("src/app/(app)/compras/registro/registro-panel.tsx");
    expect(registro).toMatch(/await confirmar\(\{[^]*?mensaje: textoConfirmarQuitar\(compra, numero, r\)[^]*?peligro: true/);
    expect(registro).toContain("{dialogoConfirmar}");
    expect(sinComentarios(registro)).not.toMatch(/(?<![\w.])confirm\(/);
    expect(fuente("src/components/compras/dialogo-cancelar.tsx")).toMatch(/await confirmar\(\{[^]*?mensaje: textoConfirmarCancelar\(compra\)/);
    expect(fuente("src/components/compras/dialogo-cancelar.tsx")).toContain("{dialogoConfirmar}");
    expect(fuente("src/components/compras/use-importar-compras.ts")).toMatch(/await confirmar\(\{[^]*?mensaje: confirmarAplicar\(/);
    expect(fuente("src/components/compras/importar-compras.tsx")).toContain("{imp.dialogoConfirmar}");
  });

  it("los formularios se deshabilitan mientras envían, los errores de la API se muestran con Alert y las escrituras recargan", () => {
    for (const f of ["dialogo-ingreso", "dialogo-cancelar", "dialogo-parametros"]) {
      const c = fuente(`src/components/compras/${f}.tsx`);
      expect(c, f).toContain("disabled={accion.ocupado}");
      expect(c, f).toContain("cerrable={!accion.ocupado}");
      expect(c, f).toContain("<Alert");
      expect(c, f).toContain("accion.error");
    }
    const registro = fuente("src/app/(app)/compras/registro/registro-panel.tsx");
    expect(registro).toContain("<Alert");
    expect(registro).toMatch(/await recargarTodo\(\)/);
    expect(registro).toMatch(/Promise\.all\(\[compras\.recargar\(\), detalle\.recargar\(\), cabecera\.recargar\(\)\]\)/);
    const flujo = fuente("src/app/(app)/compras/flujo/flujo-panel.tsx");
    expect(flujo).toContain("<Alert");
    expect(flujo).toMatch(/await recargarTodo\(\)/);
  });

  it("los formularios son accesibles: etiquetas con Field, errores con role=alert (el Alert) y grupos de chips rotulados", () => {
    expect(fuente("src/components/compras/dialogo-ingreso.tsx")).toContain("<Field");
    expect(fuente("src/components/compras/dialogo-ingreso.tsx")).toContain("aria-invalid");
    expect(fuente("src/components/ui/alert.tsx")).toContain('role="alert"');
    expect(fuente("src/components/compras/barra-filtros-flujo.tsx")).toContain('etiqueta="Mostrar solo"');
    expect(fuente("src/components/compras/senal.tsx")).toContain('role="meter"');
    expect(fuente("src/components/compras/tabla-matriz.tsx")).toContain('scope="row"');
  });

  it("las tablas van dentro de DataTable o de un contenedor con scroll horizontal (nada fuera de pantalla en 390 px)", () => {
    expect(fuente("src/components/compras/tabla-matriz.tsx")).toContain("overflow-x-auto");
    expect(fuente("src/components/compras/pestana-conciliacion.tsx")).toContain("overflow-x-auto");
    for (const f of ["lista-filas", "lista-compras"]) expect(fuente(`src/components/compras/${f}.tsx`), f).toContain("<DataTable");
  });

  it("SheetJS solo se carga bajo demanda: ningún import estático de xlsx", () => {
    for (const f of ARCHIVOS) expect(fuente(f), f).not.toMatch(/from "xlsx"/);
  });

  it("no hay colores sueltos: solo los tokens del tema", () => {
    for (const f of ARCHIVOS.filter((x) => x.endsWith(".tsx"))) {
      const c = sinComentarios(fuente(f));
      expect(c, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(c, f).not.toMatch(/\b(?:bg|text|border|ring|fill|stroke)-(?:red|green|blue|yellow|gray|slate|zinc|amber|emerald|white|black|orange)\b/);
    }
  });

  it("los textos visibles no nombran los campos crudos de la API ni de la base", () => {
    for (const f of ARCHIVOS.filter((x) => x.endsWith(".tsx") || x.endsWith("vista-compras.ts") || x.endsWith("vista-flujo.ts") || x.endsWith("matriz.ts") || x.endsWith("vista-huecos.ts") || x.endsWith("vista-importar.ts") || x.endsWith("formato.ts"))) {
      const c = sinComentarios(fuente(f)).replace(/Pick<[^>]*>/g, "");
      const literales = [...c.matchAll(/"([^"\n]*)"|`([^`\n]*)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
      for (const literal of literales) {
        const t = literal.replace(/\$\{[^}]*\}/g, "");
        // Los nombres de propiedad de la API aparecen entre comillas solo como claves de código (`"imi_min"`); un texto de pantalla no debe llevarlos.
        if (/^[a-z_]+$/.test(t)) continue;
        expect(t, `${f}: «${t}»`).not.toMatch(/\b(?:imi_min|imi_max|pct_directo|ingreso_inferido|sin_registrar|sin_respaldo|recepciones_registradas|saldo_n_meses|k_prima|carga_id|revision)\b/);
      }
    }
  });

  it("los textos de pantalla llaman «ingreso» a lo que la API llama recepción", () => {
    for (const f of ["detalle-compra", "dialogo-ingreso", "pestana-conciliacion"]) {
      const c = sinComentarios(fuente(`src/components/compras/${f}.tsx`));
      const literales = [...c.matchAll(/"([^"\n]*)"|`([^`\n]*)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
      for (const t of literales) if (!/^[a-z_]+$/.test(t)) expect(t, `${f}: «${t}»`).not.toMatch(/\brecepci[oó]n(es)? (a confirmar|por confirmar)\b|\bConfirmar recepci[oó]n\b/i);
    }
  });
});

describe("menú y acceso por rol", () => {
  const compras = NAV_SECTIONS.find((s) => s.title === "Compras");

  it("la sección Compras trae Huecos, Flujo mensual, Necesidades de compra (08l), Compras, Viajes y embarques (08b), Proformas (08q), Fotos y Proveedores (08c), sin pendiente y para los tres roles", () => {
    expect(compras?.roles).toEqual(["admin", "planner", "comprador", "gerente_compras"]);
    expect(compras?.links.map((l) => [l.href, l.label])).toEqual([
      ["/compras", "Huecos"],
      ["/compras/flujo", "Flujo mensual"],
      ["/compras/necesidades", "Necesidades de compra"],
      ["/compras/registro", "Registro de compras"],
      ["/compras/pagos", "Pagos comprometidos"],
      ["/compras/agrupadores", "Viajes y embarques"],
      ["/compras/proformas", "Proformas"],
      ["/compras/fotos", "Fotos"],
      ["/compras/proveedores", "Proveedores"],
    ]);
    for (const l of compras?.links ?? []) {
      expect(l.pendiente).toBeUndefined();
      expect(l.roles).toBeUndefined();
    }
  });

  it("los tres roles ven la sección y pueden abrir sus rutas, también por URL directa", () => {
    for (const rol of ["admin", "planner", "comprador"] as const) {
      expect(seccionesVisibles(rol).find((s) => s.title === "Compras")?.links).toHaveLength(9);
      for (const ruta of ["/compras", "/compras/flujo", "/compras/necesidades", "/compras/registro", "/compras/registro/", "/compras/pagos", "/compras/agrupadores", "/compras/proformas", "/compras/fotos", "/compras/proveedores"]) expect(puedeVerRuta(rol, ruta), `${rol} ${ruta}`).toBe(true);
    }
  });

  it("«Huecos» solo se marca activo en la ruta exacta; las otras, también en sus subrutas", () => {
    const [huecos, flujo, necesidades, registro] = compras!.links;
    expect(esActivo("/compras", huecos)).toBe(true);
    expect(esActivo("/compras/flujo", huecos)).toBe(false);
    expect(esActivo("/compras/flujo", flujo)).toBe(true);
    expect(esActivo("/compras/necesidades", necesidades)).toBe(true);
    expect(esActivo("/compras/registro", registro)).toBe(true);
  });

  it("las secciones de planificación siguen vedadas al comprador", () => {
    expect(puedeVerRuta("comprador", "/planificacion/proyeccion")).toBe(false);
    expect(puedeVerRuta("comprador", "/maestros/intercompany")).toBe(false);
  });
});
