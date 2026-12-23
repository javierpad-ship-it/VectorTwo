import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Analizador estático de los route handlers (M-7 de la auditoría de seguridad).
 * Lee el código como texto, sin ejecutarlo: quita comentarios y literales
 * (para que ni una mención en un comentario cuente como guard ni una llave en
 * una cadena desajuste el cuerpo) y mira la PRIMERA sentencia de cada handler
 * exportado. Esa sentencia debe ser el guard:
 *
 *   const { response } = await requireUser();   // o requirePlanner / requireAdmin / requireVerUsuarios
 *   if (response) return response;
 *
 * o bien delegar con `return f(...)` en una función de la lista blanca
 * (`DELEGADOS`), cuyo propio cuerpo se comprueba aparte con la misma regla.
 */

export const METODOS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

/** Funciones que los route handlers pueden invocar como único cuerpo porque ellas aplican el guard. */
export const DELEGADOS: Readonly<Record<string, string>> = {
  listarCatalogo: "src/lib/api/catalogo.ts",
  crearEnCatalogo: "src/lib/api/catalogo.ts",
  editarEnCatalogo: "src/lib/api/catalogo.ts",
  eliminarDeCatalogo: "src/lib/api/catalogo.ts",
  listarAgrupaciones: "src/lib/estacionalidad/agrupaciones.ts",
  crearAgrupacion: "src/lib/estacionalidad/agrupaciones.ts",
  editarAgrupacion: "src/lib/estacionalidad/agrupaciones.ts",
};

function saltarPlantilla(texto: string, desde: number): number {
  // `desde` apunta a la primera posición tras la comilla invertida de apertura; devuelve el índice del cierre.
  let i = desde;
  const n = texto.length;
  while (i < n && texto[i] !== "`") {
    if (texto[i] === "\\") {
      i += 2;
    } else if (texto[i] === "$" && texto[i + 1] === "{") {
      i = saltarExpresion(texto, i + 2);
    } else {
      i++;
    }
  }
  return i;
}

/** `desde` apunta tras `${`; devuelve el índice posterior a la `}` que la cierra. */
function saltarExpresion(texto: string, desde: number): number {
  let i = desde;
  let nivel = 0;
  const n = texto.length;
  while (i < n) {
    const c = texto[i];
    if (c === "`") {
      i = saltarPlantilla(texto, i + 1) + 1;
    } else if (c === '"' || c === "'") {
      i++;
      while (i < n && texto[i] !== c) i += texto[i] === "\\" ? 2 : 1;
      i++;
    } else if (c === "{") {
      nivel++;
      i++;
    } else if (c === "}") {
      if (nivel === 0) return i + 1;
      nivel--;
      i++;
    } else {
      i++;
    }
  }
  return n;
}

/** Texto sin comentarios y con el contenido de las cadenas y plantillas vaciado (las comillas se conservan). */
export function limpiar(texto: string): string {
  let salida = "";
  let i = 0;
  const n = texto.length;
  while (i < n) {
    const c = texto[i];
    const d = texto[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && texto[i] !== "\n") i++;
    } else if (c === "/" && d === "*") {
      i += 2;
      while (i < n && !(texto[i] === "*" && texto[i + 1] === "/")) i++;
      i += 2;
    } else if (c === "`") {
      i = saltarPlantilla(texto, i + 1) + 1;
      salida += "``";
    } else if (c === '"' || c === "'") {
      salida += c;
      i++;
      while (i < n && texto[i] !== c) {
        if (texto[i] === "\\") i++;
        i++;
      }
      salida += c;
      i++;
    } else {
      salida += c;
      i++;
    }
  }
  return salida;
}

/** Índice del cierre que corresponde al `abre` de la posición `desde` (que debe ser el carácter de apertura). */
function cierre(texto: string, desde: number, abre: string, cierra: string): number {
  let nivel = 0;
  for (let i = desde; i < texto.length; i++) {
    if (texto[i] === abre) nivel++;
    else if (texto[i] === cierra && --nivel === 0) return i;
  }
  return -1;
}

/**
 * Primera `{` tras los parámetros que abre el cuerpo y no un tipo literal del
 * retorno (`): Promise<{ a: 1 }> {`). Una `{` precedida de `:`, `|`, `&`, `<`,
 * `,` o `(` es de tipo; se salta entera.
 */
function buscarAperturaDeCuerpo(texto: string, desde: number): number {
  let i = desde;
  while (i < texto.length) {
    if (texto[i] === "{") {
      const previo = texto.slice(desde, i).trimEnd().slice(-1);
      if (!previo || !/[:|&<,(]/.test(previo)) return i;
      const fin = cierre(texto, i, "{", "}");
      if (fin < 0) return -1;
      i = fin + 1;
    } else {
      i++;
    }
  }
  return -1;
}

/**
 * REND 1 (§2.4, R10): las escrituras de los maestros se exportan envueltas, `export const POST = conEpocaMaestros(async function POST(...) {...});`.
 * El envoltorio solo sube la época al terminar; el guard sigue siendo la primera sentencia del cuerpo de la función envuelta, que se analiza igual.
 */
const ENVUELTA = (nombre: string) => String.raw`export\s+const\s+${nombre}\s*=\s*conEpocaMaestros\(\s*async\s+function\s+${nombre}\s*\(`;

/** Cuerpo (entre llaves) de `export [async] function nombre(...)` (o de la función envuelta en `conEpocaMaestros`), o `null` si no existe. */
export function cuerpoDeFuncion(limpio: string, nombre: string): string | null {
  const m = new RegExp(`export\\s+(?:async\\s+)?function\\s+${nombre}\\s*(?:<[^()]*>)?\\s*\\(|${ENVUELTA(nombre)}`).exec(limpio);
  if (!m) return null;
  const abreParams = m.index + m[0].length - 1;
  const cierraParams = cierre(limpio, abreParams, "(", ")");
  if (cierraParams < 0) return null;
  const abreCuerpo = buscarAperturaDeCuerpo(limpio, cierraParams + 1);
  if (abreCuerpo < 0) return null;
  const cierraCuerpo = cierre(limpio, abreCuerpo, "{", "}");
  if (cierraCuerpo < 0) return null;
  return limpio.slice(abreCuerpo + 1, cierraCuerpo);
}

const CIERRE_GUARD = String.raw`\s*;\s*if\s*\(\s*response\s*\)\s*return\s+response\s*;`;
const DESESTRUCTURA = String.raw`^\s*const\s*\{[^}]*\bresponse\b[^}]*\}\s*=\s*await\s+`;
// `requireVerUsuarios` (00b, decisión 277) es un guard más: solo lo usa `GET /api/usuarios` (admin y gerente de compras).
const GUARD_DIRECTO = new RegExp(`${DESESTRUCTURA}(requireUser|requirePlanner|requireAdmin|requireVerUsuarios)\\(\\s*\\)${CIERRE_GUARD}`);
const GUARD_DE_CATALOGO = new RegExp(`${DESESTRUCTURA}cfg\\.(guardLectura|guardEscritura)\\(\\s*\\)${CIERRE_GUARD}`);
const DELEGACION = /^\s*return\s+(?:await\s+)?([A-Za-z_$][\w$]*)\s*\(/;

export type PrimeraSentencia =
  | { tipo: "guard"; guard: string }
  | { tipo: "delegado"; funcion: string }
  | { tipo: "sin_guard" };

export function primeraSentencia(cuerpo: string, permitirConfigCatalogo = false): PrimeraSentencia {
  const g = GUARD_DIRECTO.exec(cuerpo);
  if (g) return { tipo: "guard", guard: g[1] };
  if (permitirConfigCatalogo) {
    const c = GUARD_DE_CATALOGO.exec(cuerpo);
    if (c) return { tipo: "guard", guard: `cfg.${c[1]}` };
  }
  const d = DELEGACION.exec(cuerpo);
  if (d) return { tipo: "delegado", funcion: d[1] };
  return { tipo: "sin_guard" };
}

export type Violacion = { archivo: string; metodo: string; motivo: string };

/** Módulo (alias `@/`) desde el que debe importarse cada función de la lista blanca. */
const moduloDe = (funcion: string): string | null => {
  const archivo = DELEGADOS[funcion];
  return archivo ? "@/" + archivo.replace(/^src\//, "").replace(/\.ts$/, "") : null;
};

const importaDe = (texto: string, funcion: string, modulo: string) =>
  new RegExp(`import\\s*\\{[^}]*\\b${funcion}\\b[^}]*\\}\\s*from\\s*["']${modulo.replace(/[/.]/g, "\\$&")}["']`).test(texto);

/**
 * Revisa el texto de un `route.ts`. `delegadoValido(f)` dice si `f` está en la
 * lista blanca; su cuerpo se comprueba en otro lado (`violacionesDeDelegados`).
 */
export function analizarRuta(
  archivo: string,
  texto: string,
  delegadoValido: (funcion: string) => boolean = (f) => f in DELEGADOS
): Violacion[] {
  const limpio = limpiar(texto);
  const violaciones: Violacion[] = [];
  const metodos = METODOS.join("|");

  // Si las llaves no cuadran, la limpieza se desincronizó (p. ej. una regex con comillas): no fiarse del análisis.
  const abre = limpio.split("{").length - 1;
  const cierra = limpio.split("}").length - 1;
  if (abre !== cierra) {
    violaciones.push({ archivo, metodo: "*", motivo: "no se pudo analizar el archivo (llaves desbalanceadas tras quitar comentarios y cadenas)" });
    return violaciones;
  }

  // Formas que este analizador no sabe leer: mejor fallar que dejar pasar un handler sin mirar.
  const raras = [
    ...[...limpio.matchAll(new RegExp(`export\\s+(?:const|let|var)\\s+(${metodos})\\b`, "g"))].filter((r) => !envueltaValida(limpio, texto, r.index, r[1])),
    ...limpio.matchAll(new RegExp(`export\\s+(?:const|let|var)\\s*\\{[^}]*\\b(${metodos})\\b[^}]*\\}`, "g")),
    ...limpio.matchAll(new RegExp(`export\\s*\\{[^}]*\\b(${metodos})\\b[^}]*\\}`, "g")),
    ...limpio.matchAll(new RegExp(`export\\s+(?:async\\s+)?function\\s*\\*\\s*(${metodos})\\b`, "g")),
  ];
  for (const r of raras) violaciones.push({ archivo, metodo: r[1], motivo: "forma de export no soportada: usa `export async function`" });
  if (/export\s*\*/.test(limpio)) {
    violaciones.push({ archivo, metodo: "*", motivo: "`export * from` reexporta handlers que no se pueden revisar: usa `export async function`" });
  }

  const declarados = metodosDeclarados(limpio, texto);
  if (declarados.length === 0 && raras.length === 0) {
    violaciones.push({ archivo, metodo: "*", motivo: "el route.ts no exporta ningún método HTTP reconocible (GET, POST, ...)" });
  }

  for (const metodo of declarados) {
    const cuerpo = cuerpoDeFuncion(limpio, metodo);
    if (cuerpo === null) {
      violaciones.push({ archivo, metodo, motivo: "no se pudo leer el cuerpo del handler" });
      continue;
    }
    const primera = primeraSentencia(cuerpo);
    if (primera.tipo === "sin_guard") {
      violaciones.push({ archivo, metodo, motivo: "la primera sentencia no es el guard (requireUser / requirePlanner / requireAdmin)" });
    } else if (primera.tipo === "delegado") {
      const modulo = moduloDe(primera.funcion);
      if (!delegadoValido(primera.funcion)) {
        violaciones.push({ archivo, metodo, motivo: `delega en ${primera.funcion}, que no está en la lista blanca de funciones con guard` });
      } else if (modulo && !importaDe(texto, primera.funcion, modulo)) {
        violaciones.push({ archivo, metodo, motivo: `delega en ${primera.funcion}, pero no la importa de ${modulo} (¿una copia local sin guard?)` });
      }
    }
  }
  return violaciones;
}

/** `true` si en `desde` empieza una exportación envuelta en `conEpocaMaestros` importado de `@/lib/api/epoca-maestros` (no una copia local). */
function envueltaValida(limpio: string, texto: string, desde: number, metodo: string): boolean {
  const m = new RegExp(`^${ENVUELTA(metodo)}`).exec(limpio.slice(desde));
  return m !== null && importaDe(texto, "conEpocaMaestros", "@/lib/api/epoca-maestros");
}

/** Los métodos exportados como `export [async] function` o envueltos en `conEpocaMaestros` (en el orden del archivo). */
function metodosDeclarados(limpio: string, texto: string): string[] {
  const metodos = METODOS.join("|");
  const funciones = [...limpio.matchAll(new RegExp(`export\\s+(?:async\\s+)?function\\s+(${metodos})\\b`, "g"))].map((m) => ({ i: m.index, metodo: m[1] }));
  const envueltas = [...limpio.matchAll(new RegExp(`export\\s+const\\s+(${metodos})\\b`, "g"))]
    .filter((m) => envueltaValida(limpio, texto, m.index, m[1]))
    .map((m) => ({ i: m.index, metodo: m[1] }));
  return [...funciones, ...envueltas].sort((a, b) => a.i - b.i).map((x) => x.metodo);
}

/** Texto legible de las violaciones, una por línea, para el mensaje del test. */
export function describirViolaciones(violaciones: readonly Violacion[]): string {
  return violaciones.map((v) => `  - ${v.archivo} -> ${v.metodo}: ${v.motivo}`).join("\n");
}

/** Todos los `route.*` (ts, tsx, js, mjs...) bajo `dir` (ordenados, rutas con `/`). */
export function rutasDeApi(dir: string): string[] {
  const salida: string[] = [];
  const recorrer = (d: string) => {
    for (const nombre of readdirSync(d).sort()) {
      const p = path.join(d, nombre);
      if (statSync(p).isDirectory()) recorrer(p);
      else if (/^route\.(?:[cm]?[jt]sx?)$/.test(nombre)) salida.push(p);
    }
  };
  recorrer(dir);
  return salida;
}

export function escanearRutas(dir: string, raiz: string = dir, delegadoValido?: (f: string) => boolean): Violacion[] {
  return rutasDeApi(dir).flatMap((p) =>
    analizarRuta(path.relative(raiz, p).split(path.sep).join("/"), readFileSync(p, "utf8"), delegadoValido)
  );
}

/**
 * Regla «el comprador solo escribe lo decidido» (auditoría de seguridad, pendiente de 0.9.2).
 *
 * `requireUser` deja pasar a los tres roles, comprador incluido. Para que nadie
 * abra una escritura al comprador por descuido, toda ruta cuyo handler abra con
 * `requireUser` debe estar en una de estas dos listas, con la decisión que la
 * justifica. Una ruta nueva con `requireUser` hace fallar el test hasta que
 * alguien la registre aquí a propósito (y el cambio sale en la revisión).
 *
 * Clave: `src/app/api/<ruta>/route.ts#MÉTODO`. Una entrada que ya no
 * corresponde a un handler con `requireUser` también falla (lista obsoleta).
 */
export const METODOS_DE_ESCRITURA = ["POST", "PUT", "PATCH", "DELETE"] as const;

/**
 * Escrituras con `requireUser`: el comprador gestiona el flujo de lo que compra
 * (viajes, embarques, paquetes, agrupadores y su borrador de compra) por las
 * decisiones 92 (el comprador escribe agrupadores), 95 (un viaje cerrado sigue
 * aceptando compras y embarques de los tres roles) y 108 (importar compras: el
 * comprador solo crea borradores propios; `carga_inicial` y estados siguen
 * restringidos dentro del servicio), más la captura manual de 08g (crear compra
 * y editar sus borradores, D-08g-1). Cerrar, reabrir, cancelar y confirmar van
 * con `requirePlanner` y no figuran aquí.
 */
export const ESCRITURAS_ABIERTAS_A_COMPRADOR: ReadonlySet<string> = new Set([
  "src/app/api/compras/[id]/etapa/route.ts#POST", // 08h §3.1, decisiones 286 y 292 (el comprador propone, devuelve y desestima SUS compras y aprueba si está designado; lo decide el servicio y la función)
  "src/app/api/compras/[id]/oc/route.ts#PUT", // decisión 121 (los tres roles editan la OC de una compra no cancelada, una a una; por archivo rige la 109)
  "src/app/api/compras/agrupadores/importar/route.ts#POST", // decisión 92
  "src/app/api/compras/embarques/route.ts#POST", // decisión 92
  "src/app/api/compras/embarques/[id]/route.ts#PATCH", // decisión 92
  "src/app/api/compras/embarques/[id]/asignar/route.ts#POST", // decisión 92
  "src/app/api/compras/embarques/[id]/estado/route.ts#POST", // decisión 92; `puedeCambiarEstado(rol, accion)` tras el guard
  "src/app/api/compras/embarques/[id]/fecha/route.ts#POST", // decisión 92 (alias de /fechas por una versión)
  "src/app/api/compras/embarques/[id]/fechas/route.ts#POST", // decisión 92 (planner y comprador cambian las fechas; 08b-1b §3.1)
  "src/app/api/compras/embarques/[id]/paquete/route.ts#POST", // decisión 92
  "src/app/api/compras/embarques/[id]/paquetes/route.ts#POST", // decisión 92
  "src/app/api/compras/embarques/[id]/pasar-pendientes/route.ts#POST", // decisión 92
  "src/app/api/compras/embarques/[id]/mover-oc/route.ts#POST", // 08m, decisión 534 (los cuatro roles mueven OCs enteras, como agregar y quitar compras)
  "src/app/api/compras/embarques/[id]/partir/route.ts#POST", // 08m, decisión 534 (los cuatro roles parten el ingreso; permiso por rol, no por responsable)
  "src/app/api/compras/embarques/[id]/quitar/route.ts#POST", // decisión 92
  "src/app/api/compras/[id]/lineas/[lineaId]/ficha/route.ts#PATCH", // 08c, decisión 88 (los tres roles editan descripción y modelo de la línea, con `antes`)
  "src/app/api/compras/[id]/lineas/[lineaId]/fotos/route.ts#POST", // 08c, decisión 100 (los tres roles suben fotos; compra cancelada 409)
  "src/app/api/compras/[id]/lineas/[lineaId]/fotos/[fotoId]/route.ts#DELETE", // 08c, decisión 100 (compra cancelada: solo admin, lo decide la función)
  "src/app/api/compras/[id]/lineas/[lineaId]/fotos/traer/route.ts#POST", // 08c, decisión 104 (traer las fotos de la versión cancelada)
  "src/app/api/compras/importar/route.ts#POST", // decisión 108 (solo borrador propio; carga_inicial 403)
  "src/app/api/compras/llegadas/reprogramar/route.ts#POST", // 08e §4.2, decisión 252 (el comprador reprograma lo vencido, como las fechas; cerrar y deshacer exigen rol)
  "src/app/api/compras/paquetes/[id]/route.ts#PATCH", // decisión 92
  "src/app/api/compras/paquetes/[id]/ingreso/route.ts#POST", // decisión 92 (ingreso al stock propio del paquete; 08b-1b §3.1)
  "src/app/api/compras/paquetes/[id]/mover/route.ts#POST", // decisión 92
  "src/app/api/compras/viaje-activo/route.ts#PUT", // decisión 92 (preferencia; sin efecto en permisos)
  "src/app/api/compras/proveedores/route.ts#POST", // 08c, decisión 28 (cualquiera crea proveedores; intercompany solo planner, lo decide el servicio)
  "src/app/api/compras/proveedores/[id]/route.ts#PATCH", // 08c, decisión 28 y 103 (cualquiera edita; deja historial; intercompany solo planner)
  "src/app/api/compras/viajes/route.ts#POST", // decisión 92
  "src/app/api/compras/viajes/[id]/route.ts#PATCH", // decisión 92
  "src/app/api/compras/viajes/[id]/compras/route.ts#POST", // decisión 92
  // 08g §3.1 (D-08g-1, extensión de la decisión 109): los tres roles crean compras en borrador; el comprador edita SOLO sus borradores
  // (`403 solo_borrador_propio`, lo comprueban el servicio con `puedeEditarCompra` y la función SQL bajo candado). Confirmar sigue en requirePlanner.
  "src/app/api/compras/route.ts#POST", // 08g, D-08g-1 (crear: nace en borrador, a nombre de quien la crea)
  "src/app/api/compras/[id]/route.ts#PATCH", // 08g, D-08g-1 y decisión 109 (cabecera: el comprador, solo sus borradores)
  "src/app/api/compras/[id]/lineas/route.ts#POST", // 08g, D-08g-1 y decisión 109 (agregar línea: el comprador, solo a sus borradores)
  "src/app/api/compras/[id]/lineas/[lineaId]/route.ts#PATCH", // 08g, D-08g-1 y decisión 109 (editar línea: el comprador, solo en sus borradores)
  "src/app/api/compras/[id]/lineas/[lineaId]/route.ts#DELETE", // 08g, D-08g-1 y decisión 109 (quitar línea: el comprador, solo de sus borradores)
  // 08p §3.3 y §3.4: la forma de pago. Los cuatro roles la guardan (el comprador, solo en su borrador: `puedeEditarPagos` y la función SQL
  // bajo candado) y marcan una parte como pagada en una compra con la OC emitida. Desmarcar sigue en requirePlanner.
  "src/app/api/compras/[id]/pagos/route.ts#PUT", // 08p, decisión 575
  "src/app/api/compras/[id]/pagos/[pagoId]/pagado/route.ts#POST", // 08p, decisión 576
  // SEG 1, decisión 509: «Mi cuenta», cada persona cambia SU propia contraseña (los cuatro roles); pide la actual y frena a 5 por 15 minutos.
  "src/app/api/cuenta/clave/route.ts#POST",
  // 08n §3.3, decisión 541 (matiza M2): alta rápida de marcas para los cuatro roles, solo nombre y agrupación, con freno de 30 cada 10 minutos.
  "src/app/api/marcas/alta-rapida/route.ts#POST",
]);

/**
 * Lecturas con `requireUser`: lo que el comprador ve por diseño (PLAN §3,
 * `src/lib/nav.ts`, decisión 99 para venta y stock del flujo). Una lectura nueva
 * obliga a decidir qué ve el comprador cuando nace la ruta.
 */
export const LECTURAS_ABIERTAS_A_COMPRADOR: ReadonlySet<string> = new Set([
  "src/app/api/arbol/route.ts#GET",
  "src/app/api/cobertura/route.ts#GET", // M16, decisión 310: la cobertura de Inicio la ven los cuatro roles (si se apaga COMPRADOR_VE_CIFRAS_PLAN, el servicio recorta las cifras del plan)
  "src/app/api/auth/me/route.ts#GET",
  "src/app/api/compras/[id]/historial/route.ts#GET",
  "src/app/api/compras/[id]/route.ts#GET",
  "src/app/api/compras/agrupadores/historial/route.ts#GET",
  "src/app/api/compras/agrupadores/opciones/route.ts#GET",
  "src/app/api/compras/agrupadores/sin-asignar/route.ts#GET",
  "src/app/api/compras/embarques/[id]/route.ts#GET",
  "src/app/api/compras/embarques/route.ts#GET",
  "src/app/api/compras/fotos/route.ts#GET", // 08c: Compras → Fotos (solo lectura; los tres roles)
  "src/app/api/compras/fotos/[fotoId]/route.ts#GET", // 08c: la foto grande firmada a demanda
  "src/app/api/compras/fotos/[fotoId]/miniatura/route.ts#GET", // 08c: la miniatura servida por la API
  "src/app/api/compras/aprobaciones/resumen/route.ts#GET", // 08h R-18: sus propios pendientes de aprobación y el conteo por etapa
  "src/app/api/compras/aprobadores/route.ts#GET", // 08h §3.2: todos saben quién aprueba; `candidatos` solo para el admin
  "src/app/api/compras/llegadas/route.ts#GET", // 08e: la pestaña «Por cerrar» la ven los tres roles (decisión 252); el resumen de la alerta exige rol
  "src/app/api/compras/proveedores/route.ts#GET",
  "src/app/api/compras/proveedores/[id]/route.ts#GET", // 08c
  "src/app/api/compras/proveedores/[id]/historial/route.ts#GET", // 08c, decisión 103
  "src/app/api/compras/route.ts#GET",
  "src/app/api/compras/pagos/route.ts#GET", // 08p §3.6, decisión 578 (hoja «Pagos comprometidos»: los cuatro roles)
  "src/app/api/compras/proformas/route.ts#GET", // 08q §5.6, decisión 602 (Proformas y Compras por viaje: los cuatro roles)
  "src/app/api/compras/viajes/[id]/route.ts#GET",
  "src/app/api/compras/viajes/route.ts#GET",
  "src/app/api/equivalencias/route.ts#GET",
  "src/app/api/estacionalidad/equivalencias/route.ts#GET",
  "src/app/api/estacionalidad/faltantes/route.ts#GET",
  "src/app/api/flujo/conciliacion/route.ts#GET",
  "src/app/api/flujo/fila/route.ts#GET",
  "src/app/api/flujo/huecos/route.ts#GET",
  "src/app/api/flujo/llegadas/route.ts#GET", // 08h T3b: las llegadas las ven todos; el comprador, solo las de sus GM (decisión 297, en el servicio)
  "src/app/api/flujo/parametros/route.ts#GET",
  "src/app/api/flujo/route.ts#GET",
  "src/app/api/marcas/route.ts#GET",
  "src/app/api/necesidades/route.ts#GET", // 08l: Necesidades de compra la ven los cuatro roles, como el Flujo (decisión 99); el comprador recibe la decisión sin autor ni fecha
  "src/app/api/necesidades/parametros/route.ts#GET", // 08l: Necesidades de compra la ven los cuatro roles, como el Flujo (decisión 99); el comprador recibe la decisión sin autor ni fecha (y el historial de predeterminados sin autores ni notas, seguridad H2)
  "src/app/api/precios-objetivo/historial/route.ts#GET", // M15, decisión 270: el comprador ve el historial
  "src/app/api/precios-objetivo/parametros/route.ts#GET", // M15, decisión 270: los parámetros teóricos
  "src/app/api/precios-objetivo/route.ts#GET", // M15, decisión 270: la tabla de precios objetivo (lo necesita para negociar)
  "src/app/api/responsables/route.ts#GET",
  "src/app/api/responsables/mias/route.ts#GET", // UX 3 §3.4.1, decisión 409: solo las combinaciones activas de quien llama
  "src/app/api/tiendas/aperturas/route.ts#GET",
  "src/app/api/tiendas/route.ts#GET",
]);

export type ListasDeApertura = {
  escrituras: ReadonlySet<string>;
  lecturas: ReadonlySet<string>;
};

/** Los métodos de `texto` cuyo handler abre con `requireUser` (el análisis es el mismo que el de `analizarRuta`). */
export function metodosConRequireUser(texto: string): string[] {
  const limpio = limpiar(texto);
  const salida: string[] = [];
  for (const metodo of metodosDeclarados(limpio, texto)) {
    const cuerpo = cuerpoDeFuncion(limpio, metodo);
    if (cuerpo === null) continue;
    const primera = primeraSentencia(cuerpo);
    if (primera.tipo === "guard" && primera.guard === "requireUser") salida.push(metodo);
  }
  return salida;
}

const esEscritura = (metodo: string) => (METODOS_DE_ESCRITURA as readonly string[]).includes(metodo);

/**
 * Handlers con `requireUser` que no están en la lista que les corresponde
 * (escrituras o lecturas). `archivo` es la ruta relativa a la raíz del repo.
 */
export function analizarAperturas(archivo: string, texto: string, listas: ListasDeApertura): Violacion[] {
  const violaciones: Violacion[] = [];
  for (const metodo of metodosConRequireUser(texto)) {
    const clave = `${archivo}#${metodo}`;
    if (esEscritura(metodo)) {
      if (!listas.escrituras.has(clave)) {
        violaciones.push({
          archivo,
          metodo,
          motivo:
            "escritura con requireUser sin registrar: el comprador podría escribir. Usa requirePlanner/requireAdmin o añádela a ESCRITURAS_ABIERTAS_A_COMPRADOR citando la decisión",
        });
      }
    } else if (!listas.lecturas.has(clave)) {
      violaciones.push({
        archivo,
        metodo,
        motivo: "lectura con requireUser sin registrar: decide qué ve el comprador y añádela a LECTURAS_ABIERTAS_A_COMPRADOR",
      });
    }
  }
  return violaciones;
}

/** Recorre las rutas y devuelve las aperturas sin registrar y las entradas de las listas que ya no corresponden a nada. */
export function escanearAperturas(dir: string, raiz: string, listas: ListasDeApertura): Violacion[] {
  const vistas = new Set<string>();
  const violaciones: Violacion[] = [];
  for (const p of rutasDeApi(dir)) {
    const archivo = path.relative(raiz, p).split(path.sep).join("/");
    const texto = readFileSync(p, "utf8");
    for (const metodo of metodosConRequireUser(texto)) vistas.add(`${archivo}#${metodo}`);
    violaciones.push(...analizarAperturas(archivo, texto, listas));
  }
  for (const [lista, nombre] of [
    [listas.escrituras, "ESCRITURAS_ABIERTAS_A_COMPRADOR"],
    [listas.lecturas, "LECTURAS_ABIERTAS_A_COMPRADOR"],
  ] as const) {
    for (const clave of lista) {
      if (vistas.has(clave)) continue;
      const [archivo, metodo] = clave.split("#");
      violaciones.push({ archivo, metodo, motivo: `entrada obsoleta de ${nombre}: la ruta ya no existe o su handler ya no abre con requireUser` });
    }
  }
  return violaciones;
}
