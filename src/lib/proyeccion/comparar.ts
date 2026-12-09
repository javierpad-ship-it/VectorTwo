import { claveFila } from "./tipos";
import type { AnioFilaApi } from "./tipos-api";
import type { ComparacionApi, FilaComparacionApi, LadoComparacionApi, NivelComparacion } from "./tipos-viva";
import { tipoFotoDe } from "./viva-reglas";

/**
 * 07k E2a (§12.3.5): Comparar dos proyecciones, el chip «Cambió desde …» de Por línea (§12.3.6) y lo que comparten. Puro: el servicio
 * (`servicio-comparar.ts`, `servicio-lectura.ts`) lee y llama aquí. **Suma lo guardado, no recalcula** (R20): por registro activo de una fila activa,
 * `vigente = coalesce(decidido, propuesto)` y `meses` tal cual (R12 garantiza que suman).
 */

// ─── Mensajes y códigos ───

export const MENSAJES_COMPARAR = {
  sin_viva: "Todavía no hay proyección viva: elige las dos proyecciones que quieres comparar.",
  sin_fotos: "La proyección viva todavía no tiene fotos con las que compararse.",
  en_preparacion: "La proyección del año nuevo está en preparación: se podrá comparar cuando se abra el año.",
  anio_no_comun: "Ese año no está en las dos proyecciones: elige uno que tengan en común.",
  no_encontrada: "Proyección no encontrada.",
} as const;

export const TEXTO_FUERA_DEL_ARBOL = "Fuera del árbol de hoy";
export const CLAVE_FUERA = "fuera";

// ─── El agregado de una proyección (lo que se cachea) ───

export type RegistroParaComparar = { anio: number; decidido: number | null; propuesto: number | null; meses: unknown; activo: boolean | null };
export type FilaParaComparar = {
  clave: string;
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  tienda_id: string | null;
  activo: boolean | null;
  proyeccion_fila_anios: readonly RegistroParaComparar[];
};

/** Total y doce meses de un registro (índice 0 = enero). */
export type CifraAnio = { total: number; meses: number[] };
/** Una fila activa con sus registros activos, por año (`"2026"` → cifra). Objetos planos: la caché los congela en profundidad. */
export type FilaAgregada = {
  clave: string;
  gml_id: string;
  equivalencia_id: string | null;
  agrupacion_marca_id: string;
  tienda_id: string | null;
  anios: Record<string, CifraAnio>;
};
export type AgregadoComparar = { filas: FilaAgregada[] };

const doceCeros = (): number[] => Array.from({ length: 12 }, () => 0);

/** `meses` guardados (jsonb) → doce números; lo que falte o no sea número, 0. */
export function mesesDe(json: unknown): number[] {
  const m = doceCeros();
  if (!Array.isArray(json)) return m;
  for (let i = 0; i < 12; i++) {
    const v = Number(json[i]);
    m[i] = Number.isFinite(v) ? v : 0;
  }
  return m;
}

export const vigenteDeRegistro = (r: Pick<RegistroParaComparar, "decidido" | "propuesto">): number | null => r.decidido ?? r.propuesto;

/** Las filas leídas → el agregado (solo filas activas y, en ellas, registros activos). */
export function agregarProyeccion(filas: readonly FilaParaComparar[]): AgregadoComparar {
  const salida: FilaAgregada[] = [];
  for (const f of filas) {
    if (f.activo === false) continue;
    const anios: Record<string, CifraAnio> = {};
    for (const r of f.proyeccion_fila_anios) {
      if (r.activo === false) continue;
      anios[String(r.anio)] = { total: vigenteDeRegistro(r) ?? 0, meses: mesesDe(r.meses) };
    }
    salida.push({ clave: f.clave, gml_id: f.gml_id, equivalencia_id: f.equivalencia_id ?? null, agrupacion_marca_id: f.agrupacion_marca_id, tienda_id: f.tienda_id ?? null, anios });
  }
  return { filas: salida };
}

// ─── Caché, lados, años ───

/**
 * Clave del agregado en la caché (M6): una foto es inmutable (`foto|id`, sin caducidad); todo lo demás (la viva, una archivada o una cerrada de antes)
 * por `id|revision|updated_at`: la guardia sube `proyeccion_revision` en cualquier proyección que no sea foto y `updated_at` solo no ve las filas.
 */
export function claveCacheComparar(p: { id: string; foto_motivo?: string | null; updated_at: string }, revision: number): string {
  return (p.foto_motivo ?? null) !== null ? `foto|${p.id}` : `p|${p.id}|${revision}|${p.updated_at}`;
}

export type ProyeccionParaComparar = {
  id: string;
  nombre: string;
  es_viva: boolean | null;
  foto_motivo: string | null;
  anio_en_curso: number;
  hasta_periodo: string;
  foto_tomada_at: string | null;
};

export function ladoDe(p: ProyeccionParaComparar): LadoComparacionApi {
  return {
    id: p.id,
    nombre: p.nombre,
    tipo: p.es_viva === true ? "viva" : (tipoFotoDe(p.foto_motivo) ?? "archivo"),
    anio_en_curso: p.anio_en_curso,
    hasta_periodo: p.hasta_periodo.slice(0, 7),
    foto_tomada_at: p.foto_tomada_at,
  };
}

/** `{Y, Y+1}` de cada una, en común, de menor a mayor. */
export function aniosComunes(a: { anio_en_curso: number }, b: { anio_en_curso: number }): number[] {
  const deB = new Set([b.anio_en_curso, b.anio_en_curso + 1]);
  return [a.anio_en_curso, a.anio_en_curso + 1].filter((x) => deB.has(x)).sort((x, y) => x - y);
}

/**
 * El año de la comparación: el pedido (tiene que estar en los dos); sin pedir, el año en curso de la viva y, si no está en común (o no hay viva), el de
 * `b`. `null` = `400 anio_no_comun`.
 */
export function anioDeComparacion(pedido: number | undefined, comunes: readonly number[], anioViva: number | null, anioB: number): number | null {
  if (pedido !== undefined) return comunes.includes(pedido) ? pedido : null;
  if (anioViva !== null && comunes.includes(anioViva)) return anioViva;
  return comunes.includes(anioB) ? anioB : null;
}

// ─── El árbol de hoy ───

export type NodoNombrado = { nombre: string; activo: boolean };
/** El catálogo de hoy con TODOS los nodos (activos o no): una foto vieja puede tener una GML, una agrupación o una tienda que hoy no lo está (I5). */
export type ArbolComparar = {
  generos: ReadonlyMap<string, NodoNombrado>;
  mundos: ReadonlyMap<string, NodoNombrado>;
  /** `activo` = el nodo y su línea. */
  gml: ReadonlyMap<string, { genero_id: string; mundo_id: string; linea: string; activo: boolean }>;
  equivalencias: ReadonlyMap<string, NodoNombrado>;
  agrupaciones: ReadonlyMap<string, NodoNombrado>;
  tiendas: ReadonlyMap<string, { codigo: string; activo: boolean }>;
};

export type FiltroComparar = { genero_id?: string; mundo_id?: string; gml_id?: string };

type Ubicado = { clave: string; nombre: string; inactiva: boolean };

const FUERA: Ubicado = { clave: CLAVE_FUERA, nombre: TEXTO_FUERA_DEL_ARBOL, inactiva: false };

/**
 * Dónde cae una fila en el nivel pedido (clave, nombre e «inactiva»). Lo que pierde el padre en el catálogo de hoy va a «Fuera del árbol de hoy» en ese
 * nivel; así `Σ nodos = total` en cada nivel (R28). Los nombres omiten lo que ya fija el filtro (las migas lo dicen): sin filtro, «H · Urbano · Polos».
 */
function ubicar(f: FilaAgregada, nivel: NivelComparacion, arbol: ArbolComparar, filtro: FiltroComparar): Ubicado {
  if (nivel === "total") return { clave: "total", nombre: "Total", inactiva: false };
  const nodo = arbol.gml.get(f.gml_id);
  if (nivel === "fila") {
    const marca = arbol.agrupaciones.get(f.agrupacion_marca_id);
    const eq = f.equivalencia_id ? arbol.equivalencias.get(f.equivalencia_id) : undefined;
    const tienda = f.tienda_id ? arbol.tiendas.get(f.tienda_id) : undefined;
    const partes = [marca?.nombre ?? "—", ...(f.equivalencia_id ? [eq?.nombre ?? "—"] : []), ...(f.tienda_id ? [`Tienda ${tienda?.codigo ?? f.tienda_id.slice(0, 8)}`] : [])];
    const inactiva = (nodo !== undefined && !nodo.activo) || marca?.activo === false || eq?.activo === false || tienda?.activo === false;
    return { clave: f.clave, nombre: partes.join(" · "), inactiva };
  }
  const g = nodo ? arbol.generos.get(nodo.genero_id) : undefined;
  if (!nodo || !g) return FUERA;
  if (nivel === "genero") return { clave: nodo.genero_id, nombre: g.nombre, inactiva: !g.activo };
  const m = arbol.mundos.get(nodo.mundo_id);
  if (!m) return FUERA;
  const prefijo = (conGenero: boolean, conMundo: boolean) => [...(conGenero ? [g.nombre] : []), ...(conMundo ? [m.nombre] : [])];
  if (nivel === "genero_mundo") {
    return { clave: `${nodo.genero_id}.${nodo.mundo_id}`, nombre: [...prefijo(filtro.genero_id === undefined, true)].join(" · "), inactiva: !g.activo || !m.activo };
  }
  return {
    clave: f.gml_id,
    nombre: [...prefijo(filtro.genero_id === undefined && filtro.mundo_id === undefined, filtro.mundo_id === undefined), nodo.linea].join(" · "),
    inactiva: !nodo.activo || !g.activo || !m.activo,
  };
}

/** ¿Entra la fila en el alcance del filtro? (género y mundo por su GML en el catálogo de hoy; una GML fuera del árbol solo entra sin esos filtros). */
function enAlcance(f: FilaAgregada, arbol: ArbolComparar, filtro: FiltroComparar): boolean {
  if (filtro.gml_id !== undefined && f.gml_id !== filtro.gml_id) return false;
  if (filtro.genero_id === undefined && filtro.mundo_id === undefined) return true;
  const nodo = arbol.gml.get(f.gml_id);
  if (!nodo) return false;
  return (filtro.genero_id === undefined || nodo.genero_id === filtro.genero_id) && (filtro.mundo_id === undefined || nodo.mundo_id === filtro.mundo_id);
}

/** Las migas: el género, el mundo y la GML del filtro (si solo viene la GML, su género y su mundo), con nombre del catálogo de hoy. */
export function rutaDe(arbol: ArbolComparar, filtro: FiltroComparar): ComparacionApi["ruta"] {
  const nodo = filtro.gml_id !== undefined ? arbol.gml.get(filtro.gml_id) : undefined;
  const generoId = filtro.genero_id ?? nodo?.genero_id;
  const mundoId = filtro.mundo_id ?? nodo?.mundo_id;
  return {
    genero: generoId ? { id: generoId, nombre: arbol.generos.get(generoId)?.nombre ?? TEXTO_FUERA_DEL_ARBOL } : null,
    mundo: mundoId ? { id: mundoId, nombre: arbol.mundos.get(mundoId)?.nombre ?? TEXTO_FUERA_DEL_ARBOL } : null,
    gml: filtro.gml_id ? { id: filtro.gml_id, nombre: nodo?.linea ?? TEXTO_FUERA_DEL_ARBOL } : null,
  };
}

// ─── La comparación ───

type Acumulado = Ubicado & { total_a: number; total_b: number; meses_a: number[]; meses_b: number[]; en_a: boolean; en_b: boolean };

export const deltaPct = (a: number, b: number): number | null => (a === 0 ? null : (b / a - 1) * 100);

/** ¿Cambió? `Δ u` redondeado distinto de 0 o algún mes distinto (un cambio de curva mueve meses sin mover el total). */
export function cambio(f: Pick<FilaComparacionApi, "delta_u" | "meses_a" | "meses_b">): boolean {
  return Math.round(f.delta_u) !== 0 || f.meses_a.some((m, i) => m !== f.meses_b[i]);
}

function sumarMeses(destino: number[], meses: readonly number[]): void {
  for (let i = 0; i < 12; i++) destino[i] += meses[i] ?? 0;
}

export type EntradaComparar = {
  a: AgregadoComparar;
  b: AgregadoComparar;
  anio: number;
  nivel: NivelComparacion;
  filtro: FiltroComparar;
  soloCambios: boolean;
  arbol: ArbolComparar;
};

/**
 * Las filas del nivel (con `solo_en` y `inactiva`), los totales de TODO el alcance del filtro (también con `solo_cambios`) y las migas. Orden: `|Δ u|` de
 * mayor a menor, nombre (`es`) y clave; «Fuera del árbol de hoy» siempre al final.
 */
export function compararAgregados(e: EntradaComparar): Pick<ComparacionApi, "ruta" | "filas" | "totales"> {
  const anio = String(e.anio);
  const grupos = new Map<string, Acumulado>();
  const totales = { total_a: 0, total_b: 0, meses_a: doceCeros(), meses_b: doceCeros() };
  const sumar = (agregado: AgregadoComparar, lado: "a" | "b") => {
    for (const f of agregado.filas) {
      const cifra = f.anios[anio];
      if (!cifra || !enAlcance(f, e.arbol, e.filtro)) continue;
      const u = ubicar(f, e.nivel, e.arbol, e.filtro);
      let g = grupos.get(u.clave);
      if (!g) {
        g = { ...u, total_a: 0, total_b: 0, meses_a: doceCeros(), meses_b: doceCeros(), en_a: false, en_b: false };
        grupos.set(u.clave, g);
      }
      // Una fila de la GML marcada inactiva en un lado marca el grupo (el catálogo es el mismo para los dos: solo cambia en `fila`).
      g.inactiva = g.inactiva || u.inactiva;
      if (lado === "a") {
        g.total_a += cifra.total;
        sumarMeses(g.meses_a, cifra.meses);
        g.en_a = true;
        totales.total_a += cifra.total;
        sumarMeses(totales.meses_a, cifra.meses);
      } else {
        g.total_b += cifra.total;
        sumarMeses(g.meses_b, cifra.meses);
        g.en_b = true;
        totales.total_b += cifra.total;
        sumarMeses(totales.meses_b, cifra.meses);
      }
    }
  };
  sumar(e.a, "a");
  sumar(e.b, "b");
  const filas: FilaComparacionApi[] = [...grupos.values()].map((g) => ({
    clave_nivel: g.clave,
    nombre: g.nombre,
    inactiva: g.inactiva,
    total_a: g.total_a,
    total_b: g.total_b,
    delta_u: g.total_b - g.total_a,
    delta_pct: deltaPct(g.total_a, g.total_b),
    meses_a: g.meses_a,
    meses_b: g.meses_b,
    solo_en: g.en_a && !g.en_b ? "a" : g.en_b && !g.en_a ? "b" : null,
  }));
  const visibles = (e.soloCambios ? filas.filter(cambio) : filas).sort(
    (x, y) =>
      Number(x.clave_nivel === CLAVE_FUERA) - Number(y.clave_nivel === CLAVE_FUERA) ||
      Math.abs(y.delta_u) - Math.abs(x.delta_u) ||
      x.nombre.localeCompare(y.nombre, "es") ||
      (x.clave_nivel < y.clave_nivel ? -1 : x.clave_nivel > y.clave_nivel ? 1 : 0)
  );
  return {
    ruta: rutaDe(e.arbol, e.filtro),
    filas: visibles,
    totales: { ...totales, delta_u: totales.total_b - totales.total_a, delta_pct: deltaPct(totales.total_a, totales.total_b) },
  };
}

// ─── Chip «Cambió desde …» de Por línea (§12.3.6) ───

type IdentidadFila = Pick<FilaParaComparar, "tienda_id" | "gml_id" | "equivalencia_id" | "agrupacion_marca_id">;
const claveDeIdentidad = (f: IdentidadFila): string => claveFila(f.tienda_id ?? null, f.gml_id, f.equivalencia_id ?? null, f.agrupacion_marca_id);

/**
 * `clave#anio` → vigente de la foto (solo filas y registros activos; un registro sin cifra vale `null`). La clave sale de la identidad de la fila.
 *
 * Límite conocido (QA E2a H6, documentado en la ficha (07k, «Cambios respecto a la especificación (E2a)»)): una fila que la foto SÍ tenía pero inactiva, o con el registro inactivo o sin cifra, llega como
 * `null`, igual que una clave que no estaba; el chip dice entonces «Nueva desde …». Distinguirla («Sin cifra en …») no cabe limpio en el contrato:
 * `foto_comparacion` es solo `{ id, nombre, periodo }` y `vigente_foto` es `number | null`; haría falta un tercer estado por registro en `AnioFilaApi`
 * (p. ej. `en_foto: "no_estaba" | "sin_cifra" | "con_cifra"`) y que `chipCambioFila` lo lea. Se deja así a propósito.
 */
export function vigentesDeFoto(filas: readonly FilaParaComparar[]): Map<string, number | null> {
  const salida = new Map<string, number | null>();
  for (const f of filas) {
    if (f.activo === false) continue;
    const clave = claveDeIdentidad(f);
    for (const r of f.proyeccion_fila_anios) if (r.activo !== false) salida.set(`${clave}#${r.anio}`, vigenteDeRegistro(r));
  }
  return salida;
}

/** Pone `vigente_foto` en cada registro de cada fila (`null` = la clave/año no estaba en la foto). No toca las filas de entrada. */
export function conVigenteFoto<F extends IdentidadFila & { anios: AnioFilaApi[] }>(filas: readonly F[], foto: ReadonlyMap<string, number | null>): F[] {
  return filas.map((f) => {
    const clave = claveDeIdentidad(f);
    return { ...f, anios: f.anios.map((a) => ({ ...a, vigente_foto: foto.get(`${clave}#${a.anio}`) ?? null })) };
  });
}
