import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 07k (E1), pruebas estáticas:
 *   - R13: «la que usa Compras», «la en trabajo por defecto» y el destino de la Mesa salen de un solo sitio (`viva.ts` / `viva-reglas.ts`).
 *     Las elecciones de antes (`buscarCerrada`, `proyeccionQueUsaCompras`, `proyeccionesDestino`) ya no existen; `leerCerradaDeAnio` queda solo
 *     para el resolutor en modo de transición y para dos usos históricos de M7 (el plan anterior del cálculo y el archivado al cerrar).
 *   - R8 (parcial): cada camino que escribe decisiones en la proyección registra su evento antes de escribir y pasa su id.
 *   - El paso a la viva y su vuelta (`pasar_a_proyeccion_viva`, `revertir_paso_a_viva`) son acciones del dueño: ningún archivo de `src/` las llama.
 *   - Las rutas nuevas y las retiradas empiezan por el guard.
 */

const RAIZ = process.cwd();
function archivos(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...archivos(ruta));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, ruta));
  }
  return salida;
}
const SRC = archivos(join(RAIZ, "src")).filter((f) => !f.endsWith("database.types.ts"));
const fuente = (ruta: string) => readFileSync(join(RAIZ, ruta), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const conPatron = (re: RegExp) => SRC.filter((f) => re.test(sinComentarios(fuente(f))));

describe("R13: una sola elección de la proyección", () => {
  it("las elecciones de antes ya no existen en src/", () => {
    expect(conPatron(/\bbuscarCerrada\b/)).toEqual([]);
    expect(conPatron(/\bproyeccionQueUsaCompras\b(?!DeLista)/)).toEqual([]);
    expect(conPatron(/\bproyeccionesDestino\b/)).toEqual([]);
    expect(existsSync(join(RAIZ, "src/lib/direccion/por-defecto.ts"))).toBe(false);
  });

  it("leerCerradaDeAnio solo en el resolutor (transición) y en los dos usos históricos de M7", () => {
    const usos = SRC.flatMap((f) => [...sinComentarios(fuente(f)).matchAll(/\bleerCerradaDeAnio\(/g)].map(() => f)).filter((f) => f !== "src/lib/proyeccion/consultas.ts");
    expect(usos.sort()).toEqual(["src/lib/proyeccion/servicio.ts", "src/lib/proyeccion/servicio.ts", "src/lib/proyeccion/viva.ts"]);
    const servicio = sinComentarios(fuente("src/lib/proyeccion/servicio.ts"));
    const cuerpo = (nombre: string) => {
      const i = servicio.indexOf(`async function ${nombre}(`);
      return i < 0 ? "" : servicio.slice(i, servicio.indexOf("\n}\n", i));
    };
    expect(cuerpo("leerPlanAnterior")).toContain("leerCerradaDeAnio(");
    expect(cuerpo("cerrarProyeccion")).toContain("leerCerradaDeAnio(");
  });

  it("los lectores de Compras, la Mesa, M14 y 07i usan el resolutor", () => {
    const servicio = sinComentarios(fuente("src/lib/proyeccion/servicio.ts"));
    for (const fn of ["leerProyeccionCerrada", "leerCerradaParaFlujo", "leerParticipacionesDeCerrada"]) {
      const i = servicio.indexOf(`export async function ${fn}(`);
      expect(servicio.slice(i, servicio.indexOf("\n}\n", i)), fn).toContain("proyeccionDeCompras(d, anio)");
    }
    expect(sinComentarios(fuente("src/lib/precios-objetivo/consultas.ts"))).toContain("proyeccionDeCompras(d, plan.anio)");
    expect(sinComentarios(fuente("src/lib/mesa/servicio.ts"))).toContain("destinosDeEscritura(");
    expect(sinComentarios(fuente("src/lib/mesa/servicio-pendientes.ts"))).toContain("destinosDeEscritura(");
    const direccion = sinComentarios(fuente("src/lib/direccion/servicio.ts"));
    expect(direccion).toContain("proyeccionQueUsaComprasDeLista(");
    expect(direccion).toContain("enTrabajoPorDefecto(");
    const seguimiento = sinComentarios(fuente("src/lib/seguimiento/servicio.ts"));
    expect(seguimiento).toContain("proyeccionQueUsaComprasDeLista(");
    expect(seguimiento).toContain("enTrabajoPorDefecto(");
    expect(seguimiento).toContain("asegurarFotoReferencia(");
  });

  it("la viva se busca solo en consultas.ts", () => {
    expect(conPatron(/\.eq\(\s*["']es_viva["']/)).toEqual(["src/lib/proyeccion/consultas.ts"]);
  });
});

describe("R8 (parcial): cada escritura de decisiones lleva su evento", () => {
  it("los lotes de 07g, la cola larga y la mesa registran el evento y pasan evento_id a su función SQL", () => {
    for (const ruta of ["src/lib/aprobacion/servicio.ts", "src/lib/aprobacion/servicio-cola-larga.ts", "src/lib/mesa/servicio-escribir.ts"]) {
      const t = sinComentarios(fuente(ruta));
      expect(t, ruta).toContain("registrarEvento(");
      expect(t, ruta).toMatch(/evento_id: (evento|ev)\.data/);
    }
  });

  it("decisiones de fila y de tienda, aplicar curva, parámetros, recalcular y avanzar el corte registran su evento", () => {
    const edicion = sinComentarios(fuente("src/lib/proyeccion/servicio-edicion.ts"));
    for (const tipo of ['"decision"', '"ia"', '"decision_tienda"', '"aplicar_curva"']) expect(edicion, tipo).toContain(tipo);
    expect(edicion).toContain("actor.evento_id");
    const servicio = sinComentarios(fuente("src/lib/proyeccion/servicio.ts"));
    for (const tipo of ['"parametros"', '"recalcular"', '"avanzar_corte"']) expect(servicio, tipo).toContain(tipo);
  });

  it("registrarEvento solo inserta en proyeccion_eventos desde viva.ts", () => {
    expect(conPatron(/from\(\s*["']proyeccion_eventos["']\s*\)/)).toEqual(["src/lib/proyeccion/viva.ts"]);
  });
});

describe("el paso a la viva es del dueño", () => {
  it("ningún archivo de src/ llama a pasar_a_proyeccion_viva ni a revertir_paso_a_viva", () => {
    expect(conPatron(/rpc\(\s*["'](pasar_a_proyeccion_viva|revertir_paso_a_viva)["']/)).toEqual([]);
    expect(conPatron(/["'](pasar_a_proyeccion_viva|revertir_paso_a_viva)["']/)).toEqual([]);
  });
});

describe("rutas de 07k: el guard es la primera línea", () => {
  const RUTAS: Record<string, string[]> = {
    "src/app/api/proyeccion/viva/route.ts": ["GET"],
    "src/app/api/proyeccion/fotos/route.ts": ["GET", "POST"],
    "src/app/api/proyeccion/proyecciones/[id]/avanzar-corte/route.ts": ["POST"],
    "src/app/api/proyeccion/proyecciones/[id]/cerrar/route.ts": ["POST"],
    "src/app/api/proyeccion/proyecciones/[id]/archivar/route.ts": ["POST"],
    "src/app/api/proyeccion/cambio-de-anio/route.ts": ["POST"],
    // E2a (R31, rutas de lectura).
    "src/app/api/proyeccion/proyecciones/[id]/eventos/route.ts": ["GET"],
    "src/app/api/proyeccion/proyecciones/[id]/filas/[filaId]/historial/route.ts": ["GET"],
    "src/app/api/proyeccion/fotos/comparar/route.ts": ["GET"],
    // E2b (R31, deshacer).
    "src/app/api/proyeccion/eventos/[eventoId]/deshacer/route.ts": ["POST"],
  };
  it("cada handler abre con requirePlanner y responde su error antes de nada", () => {
    for (const [ruta, metodos] of Object.entries(RUTAS)) {
      const t = fuente(ruta);
      for (const m of metodos) {
        const i = t.indexOf(`export async function ${m}(`);
        expect(i, `${ruta} ${m}`).toBeGreaterThan(-1);
        const cuerpo = t.slice(t.indexOf("{", t.indexOf(")", i)) + 1).trimStart();
        expect(cuerpo, `${ruta} ${m}`).toMatch(/^const \{[^}]*response[^}]*\} = await requirePlanner\(\);\s*if \(response\) return response;/);
      }
    }
  });

  it("cerrar y archivar: decisión de construcción, 410 solo con viva (la regla vive en el servicio, antes de leer la proyección)", () => {
    const servicio = sinComentarios(fuente("src/lib/proyeccion/servicio.ts"));
    expect(servicio).toMatch(/async function retiradaSiHayViva\(d: Db\)[\s\S]*?leerViva\(d\)[\s\S]*?fallaMensaje\(MENSAJES_VIVA\.retirada, 410, "retirada"\)/);
    for (const nombre of ["cerrarProyeccion", "archivarProyeccion"]) {
      const i = servicio.indexOf(`export async function ${nombre}(`);
      const cuerpo = servicio.slice(i, servicio.indexOf("proyeccionOr404", i));
      expect(cuerpo, nombre).toContain("await retiradaSiHayViva(d)");
    }
    expect(fuente("src/app/api/proyeccion/proyecciones/[id]/cerrar/route.ts")).toContain("decisión de construcción: 410 solo con viva");
    expect(fuente("src/app/api/proyeccion/proyecciones/[id]/archivar/route.ts")).toContain("decisión de construcción: 410 solo con viva");
  });
});

describe("07k E2a: el Historial y Comparar son de solo lectura y no importan el motor de cálculo (R20, R31)", () => {
  const LECTORES = [
    "src/lib/proyeccion/servicio-historial.ts",
    "src/lib/proyeccion/historial-reglas.ts",
    "src/lib/proyeccion/servicio-comparar.ts",
    "src/lib/proyeccion/comparar.ts",
  ];

  it("R20: servicio-historial.ts, servicio-comparar.ts y sus reglas no importan el cálculo, la venta ni el contexto del modelo", () => {
    for (const ruta of LECTORES) {
      const t = sinComentarios(fuente(ruta));
      expect(t, ruta).not.toMatch(/from\s+["'][^"']*\/calculo["']/);
      expect(t, ruta).not.toContain("venta_proyeccion");
      expect(t, ruta).not.toContain("contextoModelo");
      expect(t, ruta).not.toContain("cargarContextoCalculo");
    }
  });

  it("R31: nada escribe en las rutas de lectura del Historial y de Comparar ni inserta un deshacer con deshace_evento_id", () => {
    for (const ruta of LECTORES) {
      const t = sinComentarios(fuente(ruta));
      expect(t, ruta).not.toMatch(/\.(insert|update|upsert|delete)\(/);
      expect(t, ruta).not.toMatch(/\.rpc\(/);
    }
    // E2b: solo el payload de la función SQL lleva `deshace_evento_id:` (lo inserta `deshacer_evento_proyeccion`, nunca TypeScript).
    expect(conPatron(/deshace_evento_id\s*:/)).toEqual(["src/lib/proyeccion/deshacer-reglas.ts"]);
  });
});

describe("07k E2b: el deshacer (R31, R8)", () => {
  const RUTA = "src/app/api/proyeccion/eventos/[eventoId]/deshacer/route.ts";
  const SERVICIO = "src/lib/proyeccion/servicio-deshacer.ts";

  it("R31 (M8): la ruta abre con requirePlanner, no toca datos y el servicio responde no_es_viva antes de planificar", () => {
    const ruta = sinComentarios(fuente(RUTA));
    expect(ruta).not.toMatch(/supabaseAdmin|\.from\(|\.rpc\(/);
    const s = sinComentarios(fuente(SERVICIO));
    const i = s.indexOf("export async function deshacerEvento(");
    const cuerpo = s.slice(i, s.indexOf("\n}\n", i));
    const viva = cuerpo.indexOf('"no_es_viva"');
    expect(viva).toBeGreaterThan(-1);
    for (const despues of ["leerDeshaceresDe(", "cambiosDelEvento(", "planificar(", "asegurarFotoReferencia(", ".rpc("]) {
      expect(cuerpo.indexOf(despues), despues).toBeGreaterThan(viva);
    }
    // La huella se compara antes de tomar la foto y de llamar a la función (vista_previa_vieja no escribe nada).
    expect(cuerpo.indexOf('"vista_previa_vieja"')).toBeLessThan(cuerpo.indexOf("asegurarFotoReferencia("));
  });

  it("R8: el deshacer escribe solo por deshacer_evento_proyeccion (que inserta su evento) y no escribe tablas desde TypeScript", () => {
    const s = sinComentarios(fuente(SERVICIO));
    expect(s.match(/\.rpc\(\s*"([a-z_]+)"/g)).toEqual(['.rpc("deshacer_evento_proyeccion"']);
    expect(s).not.toMatch(/\.(insert|update|upsert|delete)\(/);
    expect(s).not.toContain("registrarEvento(");
    expect(s).toContain("refrescarResumen(d, p)");
    const reglas = sinComentarios(fuente("src/lib/proyeccion/deshacer-reglas.ts"));
    expect(reglas).not.toMatch(/supabaseAdmin|\.from\(|\.rpc\(/);
  });
});
