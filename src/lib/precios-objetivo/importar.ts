import { createHash } from "node:crypto";
import { CELDA_INVALIDA, leerDecimalCelda } from "@/lib/api/celdas";
import type { Tables } from "@/lib/supabase/database.types";
import { marcajeBajo } from "./calculo";
import { LIMITES_PRECIO, MENSAJES_PRECIO, type FilaImportacionPrecios } from "./esquemas";
import { clavePar, type FilaPrecioDb } from "./reglas";
import type {
  AvisoPrecio,
  FilaReporteImportacionPreciosApi,
  MotivoFilaImportacion,
  ResumenImportacionPreciosApi,
  ValoresPrecioApi,
} from "./tipos-api";

/**
 * Planificador de la importación de M15 (docs/modulos/15-precios-objetivo.md, §4.2 «Importar Excel», I5 y R10). Lógica pura (salvo el md5
 * de la huella, que es determinista): recibe las filas del archivo como texto y el estado de la base, y clasifica cada fila en este orden:
 *
 *   1. `sin_valores`: PVP máximo, PVP mínimo y marcaje vacíos (se ignora; no es error, aunque traiga nota).
 *   2. Formato: `fila_incompleta`, `numero_invalido`, `minimo_mayor_que_maximo`, `marcaje_fuera_de_rango`, `pvp_fuera_de_rango`, `nota_larga`.
 *   3. Resolución, buscando también entre GML y agrupaciones inactivos: `gml_desconocido`, `agrupacion_desconocida` (solo si no existen).
 *   4. `duplicada`: la combinación aparece en más de una fila con valores; error en todas.
 *   5. `sin_cambios`: igual a la definición ACTIVA guardada, aunque la combinación ya no esté vigente.
 *   6. Vigencia, solo si la fila trae un cambio: `gml_no_vigente`, `agrupacion_inactiva`.
 *   7. `crear` (sin fila), `editar` (fila activa) o `reactivar` (fila quitada).
 *
 * Importar nunca quita (R10 j). La `huella` es el md5 de las `(clave, revisión)` ordenadas de las filas que cambiarían: `aplicar` la vuelve a
 * calcular en el servidor y la compara con la de la vista previa (R10 g).
 */

type Pieza = { id: string; codigo: string; nombre: string; activo: boolean };

export type ContextoImportacion = {
  /** Todos, activos e inactivos. */
  generos: readonly Pieza[];
  mundos: readonly Pieza[];
  lineas: readonly Pieza[];
  nodos: readonly Pick<Tables<"genero_mundo_linea">, "id" | "genero_id" | "mundo_id" | "linea_id" | "activo">[];
  agrupaciones: readonly Pieza[];
  definiciones: readonly FilaPrecioDb[];
};

/** Lo que recibe `importar_precios_objetivo` por cada fila que cambia. */
export type FilaRpcImportacion = {
  gml_id: string;
  agrupacion_marca_id: string;
  revision_esperada: number | null;
  pvp_maximo: number;
  pvp_minimo: number;
  marcaje: number;
  nota: string | null;
};

export type PlanImportacion = {
  filas: FilaReporteImportacionPreciosApi[];
  resumen: ResumenImportacionPreciosApi;
  huella: string;
  /** Solo las filas que crean, editan o reactivan, en el orden del archivo. */
  cambios: FilaRpcImportacion[];
};

export const MENSAJES_FILA_IMPORTACION: Record<Exclude<MotivoFilaImportacion, "numero_invalido" | "gml_desconocido" | "agrupacion_desconocida" | "duplicada">, string> = {
  fila_incompleta: "Faltan valores: llena PVP máximo, PVP mínimo y marcaje, o deja los tres vacíos.",
  minimo_mayor_que_maximo: MENSAJES_PRECIO.minimoMayor,
  marcaje_fuera_de_rango: "El marcaje debe ser mayor que 0 y no superar 20.",
  pvp_fuera_de_rango: "El PVP debe ser mayor que 0 y no superar 99,999.99.",
  nota_larga: MENSAJES_PRECIO.notaLarga,
  gml_no_vigente: "El GML no está vigente y la fila trae cambios.",
  agrupacion_inactiva: "La agrupación de marca está inactiva y la fila trae cambios.",
};

/** Mayúsculas, sin tildes y con espacios colapsados: «Niñas» = «NINAS», «urbano » = «URBANO». */
export function normalizarClave(texto: string): string {
  return texto
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/** Índice nombre-o-código normalizado → ids (un nombre de uno podría ser el código de otro: se juntan). */
function indexar(piezas: readonly Pieza[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const poner = (k: string, id: string) => {
    if (k === "") return;
    let s = m.get(k);
    if (!s) m.set(k, (s = new Set()));
    s.add(id);
  };
  for (const p of piezas) {
    poner(normalizarClave(p.nombre), p.id);
    poner(normalizarClave(p.codigo), p.id);
  }
  return m;
}

/** «filas 12 y 40», «filas 3, 7 y 12». */
export function textoFilas(numeros: readonly number[]): string {
  const n = [...numeros].sort((a, b) => a - b).map(String);
  return n.length <= 1 ? `fila ${n[0] ?? ""}` : `filas ${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

const ETIQUETA_CAMPO = { pvp_maximo: "PVP máximo", pvp_minimo: "PVP mínimo", marcaje: "marcaje" } as const;

type Formato =
  | { tipo: "sin_valores" }
  | { tipo: "error"; motivo: MotivoFilaImportacion; mensaje: string }
  | { tipo: "ok"; valores: Omit<ValoresPrecioApi, "activo"> };

/** Pasos 1 y 2: valores vacíos, números y rangos (iguales a zod y a los `check`, R5). */
function leerFormato(f: FilaImportacionPrecios): Formato {
  const crudos = { pvp_maximo: f.pvp_maximo.trim(), pvp_minimo: f.pvp_minimo.trim(), marcaje: f.marcaje.trim() };
  const vacios = Object.values(crudos).filter((v) => v === "").length;
  if (vacios === 3) return { tipo: "sin_valores" };
  if (vacios > 0) return { tipo: "error", motivo: "fila_incompleta", mensaje: MENSAJES_FILA_IMPORTACION.fila_incompleta };

  const numeros = {} as Record<keyof typeof crudos, number>;
  for (const campo of ["pvp_maximo", "pvp_minimo", "marcaje"] as const) {
    const decimales = campo === "marcaje" ? LIMITES_PRECIO.decimalesMarcaje : LIMITES_PRECIO.decimalesPvp;
    const n = leerDecimalCelda(crudos[campo], decimales);
    if (n === null || n === CELDA_INVALIDA) {
      return { tipo: "error", motivo: "numero_invalido", mensaje: `«${crudos[campo].slice(0, 40)}» no es un número válido en ${ETIQUETA_CAMPO[campo]}.` };
    }
    numeros[campo] = n;
  }
  const { pvp_maximo, pvp_minimo, marcaje } = numeros;
  if (pvp_minimo > pvp_maximo) return { tipo: "error", motivo: "minimo_mayor_que_maximo", mensaje: MENSAJES_FILA_IMPORTACION.minimo_mayor_que_maximo };
  if (!(marcaje > 0 && marcaje <= LIMITES_PRECIO.marcajeMaximo)) {
    return { tipo: "error", motivo: "marcaje_fuera_de_rango", mensaje: MENSAJES_FILA_IMPORTACION.marcaje_fuera_de_rango };
  }
  const pvpEnRango = (v: number) => v > 0 && v <= LIMITES_PRECIO.pvpMaximo;
  if (!pvpEnRango(pvp_maximo) || !pvpEnRango(pvp_minimo)) {
    return { tipo: "error", motivo: "pvp_fuera_de_rango", mensaje: MENSAJES_FILA_IMPORTACION.pvp_fuera_de_rango };
  }
  const nota = f.nota.trim();
  if (nota.length > LIMITES_PRECIO.notaMaxima) return { tipo: "error", motivo: "nota_larga", mensaje: MENSAJES_FILA_IMPORTACION.nota_larga };
  return { tipo: "ok", valores: { pvp_maximo, pvp_minimo, marcaje, nota: nota === "" ? null : nota } };
}

type Resolucion =
  | { tipo: "error"; motivo: "gml_desconocido" | "agrupacion_desconocida"; mensaje: string }
  | { tipo: "ok"; gmlId: string; gmlVigente: boolean; agrupacionId: string; agrupacionActiva: boolean };

/** Diferencia exacta de los valores guardables (ya redondeados a la precisión de cada columna). */
const mismosValores = (d: FilaPrecioDb, v: Omit<ValoresPrecioApi, "activo">): boolean =>
  Number(d.pvp_maximo) === v.pvp_maximo && Number(d.pvp_minimo) === v.pvp_minimo && Number(d.marcaje) === v.marcaje && (d.nota ?? null) === v.nota;

const valoresDeFila = (d: FilaPrecioDb): ValoresPrecioApi => ({
  pvp_maximo: Number(d.pvp_maximo),
  pvp_minimo: Number(d.pvp_minimo),
  marcaje: Number(d.marcaje),
  nota: d.nota,
  activo: d.activo,
});

/** md5 de las `(clave, revisión)` ordenadas de las filas que cambiarían (revisión vacía si la combinación no tiene fila). */
export function huellaDeCambios(cambios: readonly Pick<FilaRpcImportacion, "gml_id" | "agrupacion_marca_id" | "revision_esperada">[]): string {
  const lineas = cambios.map((c) => `${clavePar(c.gml_id, c.agrupacion_marca_id)}|${c.revision_esperada ?? ""}`).sort();
  return createHash("md5").update(lineas.join("\n")).digest("hex");
}

export function planificarImportacion(filas: readonly FilaImportacionPrecios[], ctx: ContextoImportacion): PlanImportacion {
  const generos = indexar(ctx.generos);
  const mundos = indexar(ctx.mundos);
  const lineas = indexar(ctx.lineas);
  const agrupaciones = indexar(ctx.agrupaciones);
  const vivo = {
    genero: new Map(ctx.generos.map((g) => [g.id, g.activo])),
    mundo: new Map(ctx.mundos.map((m) => [m.id, m.activo])),
    linea: new Map(ctx.lineas.map((l) => [l.id, l.activo])),
    agrupacion: new Map(ctx.agrupaciones.map((a) => [a.id, a.activo])),
  };
  const nodoDe = new Map(ctx.nodos.map((n) => [`${n.genero_id}|${n.mundo_id}|${n.linea_id}`, n]));
  const definicionDe = new Map(ctx.definiciones.map((d) => [clavePar(d.genero_mundo_linea_id, d.agrupacion_marca_id), d]));

  const resolver = (f: FilaImportacionPrecios): Resolucion => {
    const g = f.genero.trim();
    const m = f.mundo.trim();
    const l = f.linea.trim();
    if (g === "" || m === "" || l === "") return { tipo: "error", motivo: "gml_desconocido", mensaje: "Falta GENERO, MUNDO o LINEA." };
    const candidatos: Pick<Tables<"genero_mundo_linea">, "id" | "genero_id" | "mundo_id" | "linea_id" | "activo">[] = [];
    for (const gi of generos.get(normalizarClave(g)) ?? []) {
      for (const mi of mundos.get(normalizarClave(m)) ?? []) {
        for (const li of lineas.get(normalizarClave(l)) ?? []) {
          const n = nodoDe.get(`${gi}|${mi}|${li}`);
          if (n) candidatos.push(n);
        }
      }
    }
    const vigenteDe = (n: (typeof candidatos)[number]) =>
      n.activo && vivo.genero.get(n.genero_id) === true && vivo.mundo.get(n.mundo_id) === true && vivo.linea.get(n.linea_id) === true;
    // Con más de un candidato (un nombre que es el código de otro), manda el vigente si hay uno solo.
    const nodo = candidatos.length === 1 ? candidatos[0] : candidatos.filter(vigenteDe).length === 1 ? candidatos.filter(vigenteDe)[0] : null;
    if (!nodo) return { tipo: "error", motivo: "gml_desconocido", mensaje: `No existe el GML ${g} · ${m} · ${l}.`.slice(0, 300) };

    const a = f.agrupacion_marca.trim();
    const ids = [...(agrupaciones.get(normalizarClave(a)) ?? [])];
    const agrupacionId = ids.length === 1 ? ids[0] : ids.filter((id) => vivo.agrupacion.get(id) === true).length === 1 ? ids.filter((id) => vivo.agrupacion.get(id) === true)[0] : null;
    if (!agrupacionId) {
      return { tipo: "error", motivo: "agrupacion_desconocida", mensaje: a === "" ? "Falta AGRUPACION_MARCA." : `No existe la agrupación de marca ${a}.`.slice(0, 300) };
    }
    return { tipo: "ok", gmlId: nodo.id, gmlVigente: vigenteDe(nodo), agrupacionId, agrupacionActiva: vivo.agrupacion.get(agrupacionId) === true };
  };

  // Pasos 1 a 3 de cada fila; la resolución se calcula aunque haya error de formato, para el paso 4 y la `clave` del reporte.
  const previas = filas.map((f) => {
    const formato = leerFormato(f);
    const resolucion = formato.tipo === "sin_valores" ? null : resolver(f);
    return { formato, resolucion };
  });

  // Paso 4: combinaciones repetidas entre las filas con valores.
  const filasDeClave = new Map<string, number[]>();
  previas.forEach((p, i) => {
    if (p.resolucion?.tipo !== "ok") return;
    const k = clavePar(p.resolucion.gmlId, p.resolucion.agrupacionId);
    const lista = filasDeClave.get(k);
    if (lista) lista.push(i + 1);
    else filasDeClave.set(k, [i + 1]);
  });

  const reporte: FilaReporteImportacionPreciosApi[] = [];
  const cambios: FilaRpcImportacion[] = [];
  const resumen: ResumenImportacionPreciosApi = { crear: 0, editar: 0, reactivar: 0, sin_cambios: 0, sin_valores: 0, errores: 0 };

  previas.forEach(({ formato, resolucion }, i) => {
    const fila_archivo = i + 1;
    const clave = resolucion?.tipo === "ok" ? clavePar(resolucion.gmlId, resolucion.agrupacionId) : null;
    const error = (motivo: MotivoFilaImportacion, mensaje: string, extra: Partial<FilaReporteImportacionPreciosApi> = {}) => {
      resumen.errores++;
      reporte.push({ fila_archivo, clave, accion: "error", motivo, mensaje, avisos: [], ...extra });
    };

    if (formato.tipo === "sin_valores") {
      resumen.sin_valores++;
      reporte.push({ fila_archivo, clave: null, accion: "sin_valores", avisos: [] });
      return;
    }
    if (formato.tipo === "error") return error(formato.motivo, formato.mensaje);
    if (!resolucion || resolucion.tipo === "error") return error(resolucion?.motivo ?? "gml_desconocido", resolucion?.mensaje ?? "");

    const k = clave as string;
    const repetidas = filasDeClave.get(k) ?? [];
    if (repetidas.length > 1) return error("duplicada", `La combinación está repetida en el archivo (${textoFilas(repetidas)}).`);

    const avisos: AvisoPrecio[] = marcajeBajo(formato.valores.marcaje) ? ["marcaje_menor_que_uno"] : [];
    const despues: ValoresPrecioApi = { ...formato.valores, activo: true };
    const d = definicionDe.get(k);
    const antes = d ? valoresDeFila(d) : undefined;

    if (d && d.activo && mismosValores(d, formato.valores)) {
      resumen.sin_cambios++;
      reporte.push({ fila_archivo, clave, accion: "sin_cambios", antes, despues, avisos });
      return;
    }
    if (!resolucion.gmlVigente) return error("gml_no_vigente", MENSAJES_FILA_IMPORTACION.gml_no_vigente, { antes, despues, avisos });
    if (!resolucion.agrupacionActiva) return error("agrupacion_inactiva", MENSAJES_FILA_IMPORTACION.agrupacion_inactiva, { antes, despues, avisos });

    const accion = !d ? "crear" : d.activo ? "editar" : "reactivar";
    resumen[accion]++;
    reporte.push({ fila_archivo, clave, accion, ...(antes ? { antes } : {}), despues, avisos });
    cambios.push({
      gml_id: resolucion.gmlId,
      agrupacion_marca_id: resolucion.agrupacionId,
      revision_esperada: d ? d.revision : null,
      pvp_maximo: formato.valores.pvp_maximo,
      pvp_minimo: formato.valores.pvp_minimo,
      marcaje: formato.valores.marcaje,
      nota: formato.valores.nota,
    });
  });

  return { filas: reporte, resumen, huella: huellaDeCambios(cambios), cambios };
}
