import type { Celda, Hoja } from "@/lib/proyeccion/excel";
import { mesCorto } from "./avisos";
import type { EstadoLamina, Fuente, LaminaExportarApi, MesaExportarApi, Temporada } from "./tipos-api";

/**
 * Hojas del Excel de la mesa de decisión (ficha 07j §8; spec §9). PURO: arma filas y cabeceras con lo que devuelve `GET /api/mesa/exportar`; el
 * navegador carga SheetJS bajo demanda y descarga (`descarga-excel.ts` de la pantalla, con `descargarLibro`, como las demás descargas del repo).
 *
 *  - `plan`: una fila por lámina (cifras de cada fuente, lo aprobado, ajustes, mix fijado, quién y cuándo).
 *  - `tiendas`: lámina × tienda, y una fila por apertura marcada «apertura» (las aperturas no suman en tiendas actuales).
 *  - `agrupaciones`: lámina × agrupación con stock, llegadas y cobertura; omite las agrupaciones en cero en todo.
 *  - `gmle`: lámina × grupo de GMLE.
 *  - `notas`: corrida y parámetros, proyección de Vector2, plan de Luis, fecha del stock y meses puente, y la convención de aperturas.
 *
 * Ningún año ni nombre de apertura va fijo: `{Y}`, `{Y+1}` y las aperturas salen de los datos. Las cifras van como números; «—» es celda vacía.
 */

export const nombreArchivoMesa = (anio: number): string => `mesa-decision-${anio + 1}.xlsx`;

const ETIQUETA_FUENTE: Record<Fuente, string> = { claudio: "Claudio", vector2: "Vector2", luis: "Luis", manual: "Otra cifra" };
const ETIQUETA_ESTADO: Record<EstadoLamina, string> = {
  pendiente: "Pendiente",
  con_ajustes: "Pendiente · con ajustes",
  aprobada: "Aprobada",
  aprobada_con_cambios: "Aprobada · con cambios sin aprobar",
  desactualizada: "Aprobada · desactualizada",
};
const ETIQUETA_TEMPORADA: Record<Temporada, string> = { invierno: "invierno", verano: "verano", todo_el_ano: "todo el año" };
const ETIQUETA_GRUPO: Record<string, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };
export const TEXTO_CELDA_INFANTIL_EXCEL = "sin subgénero";

const sumaONull = (xs: readonly (number | null)[]): number | null => (xs.some((x) => x !== null) ? xs.reduce<number>((s, x) => s + (x ?? 0), 0) : null);
const redondear = (n: number | null | undefined, decimales: number): number | null => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n * 10 ** decimales) / 10 ** decimales);
/** Fracción (0,12) → porcentaje con un decimal (12,0). */
const pct = (f: number | null | undefined): number | null => redondear(f === null || f === undefined ? null : f * 100, 1);
const coberturaCelda = (c: number | "inf" | null): Celda => (c === "inf" ? "∞" : c);
const fuente = (f: Fuente | null | undefined): string | null => (f ? ETIQUETA_FUENTE[f] : null);

/** Nombre de las aperturas del libro (las mismas en todas las láminas): «Tienda Cinco» o «A + B»; «Aperturas» si no hay ninguna. */
export function nombreAperturasLibro(laminas: readonly Pick<LaminaExportarApi, "aperturas">[]): string {
  const nombres = [...new Set(laminas.flatMap((l) => l.aperturas.map((a) => a.nombre)))];
  return nombres.length > 0 ? nombres.join(" + ") : "Aperturas";
}

function ajustesTexto(l: LaminaExportarApi): string {
  const partes: string[] = [];
  for (const t of l.tiendas) {
    if (t.cierre.ajustado !== null) partes.push(`${t.codigo} cierre ${t.cierre.ajustado}`);
    if (t.siguiente.ajustado !== null) partes.push(`${t.codigo} ${l.anio + 1} ${t.siguiente.ajustado}`);
  }
  for (const a of l.aperturas) if (a.ajustado !== null) partes.push(`${a.codigo} ${l.anio + 1} ${a.ajustado}`);
  return partes.join("; ");
}

const mixFijadoTexto = (l: LaminaExportarApi): string =>
  l.agrupaciones
    .filter((a) => a.fijada)
    .map((a) => `${a.nombre} ${redondear(a.mix, 1)} %`)
    .join("; ");

function hojaPlan(e: MesaExportarApi, apertura: string): Hoja {
  const Y = e.anio;
  const cab: Celda[] = [
    "Grupo",
    "Género",
    "Mundo",
    "Lámina",
    "GML",
    "Temporada",
    `${Y - 1} real`,
    `${Y} al corte`,
    `Cierre ${Y} Claudio con ajustes`,
    `Cierre ${Y} Vector2`,
    `Cierre ${Y} Luis`,
    `Cierre ${Y} aprobado`,
    `Fuente cierre ${Y}`,
    `${Y + 1} tiendas Claudio con ajustes`,
    `${Y + 1} tiendas Vector2 (sin aperturas)`,
    `${Y + 1} tiendas Luis`,
    `${apertura} ${Y + 1} Vector2`,
    `${apertura} ${Y + 1} final`,
    `Aprobado ${Y + 1} tiendas`,
    `Aprobado ${Y + 1} aperturas`,
    `Aprobado ${Y + 1} total`,
    `Fuente ${Y + 1}`,
    "Ajustes por tienda",
    "Mix fijado",
    "Nota",
    "Quién",
    "Rol",
    "Cuándo",
    "Versión",
    "Estado",
  ];
  const filas = e.laminas.map((l): Celda[] => {
    const ap = l.aprobacion_vigente;
    const temporadas = [...new Set(l.gml.map((g) => (g.temporada_motor ? ETIQUETA_TEMPORADA[g.temporada_motor] : null)).filter((t): t is string => t !== null))];
    return [
      ETIQUETA_GRUPO[l.grupo] ?? l.grupo,
      l.genero,
      l.es_otras ? "Otras líneas menores" : l.mundo,
      l.titulo,
      l.gml.map((g) => g.nombre).join(", "),
      temporadas.join(", "),
      l.cierre.base_pct,
      sumaONull(l.tiendas.filter((t) => !t.cierra_en_y).map((t) => t.historia[3] ?? null)),
      l.cierre.claudio,
      l.cierre.vector2,
      l.cierre.luis,
      ap ? ap.cierre.valor : null,
      fuente(ap?.cierre.fuente),
      l.siguiente.claudio,
      l.siguiente.vector2,
      l.siguiente.luis,
      sumaONull(l.aperturas.map((a) => a.vector2)),
      sumaONull(l.aperturas.map((a) => a.final)),
      ap ? ap.siguiente.tiendas : null,
      ap ? ap.siguiente.aperturas : null,
      ap ? ap.siguiente.valor : null,
      fuente(ap?.siguiente.fuente),
      ajustesTexto(l),
      mixFijadoTexto(l),
      l.decision?.nota ?? null,
      l.decision?.por ?? null,
      l.decision?.rol ?? null,
      l.decision ? (l.decision.fecha_origen ?? l.decision.at) : null,
      l.version > 0 ? l.version : null,
      ETIQUETA_ESTADO[l.estado] ?? l.estado,
    ];
  });
  return [cab, ...filas];
}

function hojaTiendas(e: MesaExportarApi): Hoja {
  const Y = e.anio;
  const cab: Celda[] = [
    "Grupo",
    "Lámina",
    "Código",
    "Tienda",
    "Tipo",
    String(Y - 3),
    String(Y - 2),
    String(Y - 1),
    `${Y} al corte`,
    `vs ${Y - 1} mismo periodo (%)`,
    `Margen ${Y} (%)`,
    `Cierre ${Y} propuesto`,
    `Cierre ${Y} final`,
    `${Y + 1} propuesto`,
    `${Y + 1} final`,
  ];
  const filas: Celda[][] = [];
  for (const l of e.laminas) {
    const g = ETIQUETA_GRUPO[l.grupo] ?? l.grupo;
    for (const t of l.tiendas) {
      const tipo = t.cierra_en_y ? `cierra en ${Y}` : t.tratamiento_y === "nueva" ? "nueva" : "actual";
      filas.push([g, l.titulo, t.codigo, t.nombre, tipo, t.historia[0] ?? null, t.historia[1] ?? null, t.historia[2] ?? null, t.historia[3] ?? null, pct(t.vs_mismo_periodo), pct(t.margen), t.cierre.propuesto, t.cierre.final, t.siguiente.propuesto, t.siguiente.final]);
    }
    for (const a of l.aperturas) filas.push([g, l.titulo, a.codigo, a.nombre, "apertura", null, null, null, null, null, null, null, null, a.vector2, a.final]);
  }
  return [cab, ...filas];
}

/** Una agrupación está «en cero en todo» si no tiene venta, mix, u de `Y+1`, stock ni llegadas: se omite (§8). */
export function agrupacionEnCero(a: LaminaExportarApi["agrupaciones"][number]): boolean {
  return a.venta.every((v) => v === 0) && a.mix === 0 && a.mix_base === 0 && a.unidades_siguiente === 0 && !a.stock_hoy && !a.llegadas_dic && !a.llegadas_siguiente;
}

function hojaAgrupaciones(e: MesaExportarApi): Hoja {
  const Y = e.anio;
  const corte = e.corrida?.k_prima ?? e.stock?.k_prima ?? null;
  // Como la cabecera de la pantalla (tabla-agrupaciones): «2026 ene–nov», no «2026 ene–2026-11».
  const ytd = corte ? `${Y} ene–${mesCorto(corte).slice(0, 3)}` : `${Y} al corte`;
  const cab: Celda[] = [
    "Grupo",
    "Lámina",
    "Agrupación",
    `${Y - 2} u`,
    `${Y - 2} %`,
    `${Y - 1} u`,
    `${Y - 1} %`,
    `${ytd} u`,
    `${ytd} %`,
    `Mix ${Y + 1} %`,
    `${Y + 1} u`,
    "Stock hoy (est.)",
    `Por llegar a dic ${Y}`,
    `Por llegar ${Y + 1} en adelante`,
    `Cobertura (meses de venta ${Y + 1})`,
    `Mix base ${Y} %`,
    "Mix fijado",
    "Mix aprobado",
  ];
  const filas: Celda[][] = [];
  for (const l of e.laminas) {
    const infantil = l.stock?.aviso_infantil ?? false;
    const llegada = (n: number | null): Celda => (n === null && infantil ? TEXTO_CELDA_INFANTIL_EXCEL : n);
    for (const a of l.agrupaciones) {
      if (agrupacionEnCero(a)) continue;
      filas.push([
        ETIQUETA_GRUPO[l.grupo] ?? l.grupo,
        l.titulo,
        a.nombre,
        a.venta[0],
        redondear(a.pct[0], 1),
        a.venta[1],
        redondear(a.pct[1], 1),
        a.venta[2],
        redondear(a.pct[2], 1),
        redondear(a.mix, 1),
        a.unidades_siguiente,
        a.stock_hoy,
        llegada(a.llegadas_dic),
        llegada(a.llegadas_siguiente),
        coberturaCelda(a.cobertura),
        redondear(a.mix_base, 1),
        a.fijada ? "sí" : "no",
        a.origen_mix === "foto" ? "sí" : "no",
      ]);
    }
  }
  return [cab, ...filas];
}

function hojaGmle(e: MesaExportarApi): Hoja {
  const cab: Celda[] = ["Grupo", "Lámina", "Grupo de GMLE", "Descripción", "Estado", "Mix guardado %", `${e.anio + 1} u`];
  const filas: Celda[][] = [];
  for (const l of e.laminas)
    for (const g of l.grupos_gmle ?? [])
      filas.push([ETIQUETA_GRUPO[l.grupo] ?? l.grupo, l.titulo, g.grupo, g.descripcion, g.por_definir ? "por definir" : g.es_resto ? "resto" : "", redondear(g.mix, 1), g.unidades_siguiente]);
  return [cab, ...filas];
}

function hojaNotas(e: MesaExportarApi, apertura: string): Hoja {
  const filas: Celda[][] = [["Concepto", "Detalle"]];
  filas.push(["Generado", e.generado_at]);
  filas.push(["Año de la mesa", e.anio]);
  filas.push(["Grupo", e.grupo ? (ETIQUETA_GRUPO[e.grupo] ?? e.grupo) : "Todos"]);
  filas.push(["Láminas", e.laminas.length]);
  filas.push(["Fuentes", "Claudio (motor por tienda con los ajustes guardados), Vector2 (proyección en trabajo), Luis (plan del planner) u otra cifra con nota."]);
  if (e.corrida) {
    filas.push(["Corrida de Claudio", `${e.corrida.origen === "prototipo" ? "del prototipo" : "motor"}, venta hasta ${e.corrida.k_prima}`]);
    if (e.corrida.parametros) filas.push(["Parámetros de Claudio", Object.entries(e.corrida.parametros).map(([k, v]) => `${k} = ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join("; ")]);
  } else filas.push(["Corrida de Claudio", "sin corrida"]);
  filas.push(["Proyección de Vector2", e.proyeccion ? `${e.proyeccion.nombre}${e.proyeccion.calculado_at ? ` (calculada el ${e.proyeccion.calculado_at})` : ""}` : "sin proyección en trabajo del año"]);
  const archivos = [...new Set(e.laminas.map((l) => l.luis?.archivo).filter((a): a is string => Boolean(a)))];
  filas.push(["Plan de Luis", archivos.length > 0 ? archivos.join(", ") : "sin plan de Luis"]);
  if (e.stock) {
    filas.push(["Stock publicado", `cierre de ${e.stock.k_prima}; hoy ${e.stock.hoy}`]);
    filas.push(["Stock hoy (est.)", e.stock.rotulo]);
    filas.push(["Meses puente", e.stock.puente.length > 0 ? e.stock.puente.join(", ") : "ninguno"]);
    if (e.stock.puente_sin_venta.length > 0) filas.push(["Meses puente sin venta descontada", e.stock.puente_sin_venta.join(", ")]);
  } else filas.push(["Stock publicado", "no se pudo leer: stock, llegadas y cobertura van vacíos"]);
  filas.push(["Por llegar", `entregas pendientes de compras en borrador (estimado), confirmadas y recibidas; «a dic ${e.anio}» incluye las vencidas por ingresar`]);
  filas.push(["Cobertura", `(stock hoy + por llegar) ÷ (${e.anio + 1} u ÷ 12); ∞ sin ${e.anio + 1} u y con stock o llegadas`]);
  filas.push(["Agrupaciones", "la hoja agrupaciones omite las agrupaciones en cero en todo"]);
  filas.push(["Convención", `${apertura} no suma en tiendas actuales; total = tiendas actuales + ${apertura}.`]);
  const notasStock = [...new Set(e.laminas.flatMap((l) => l.stock?.notas ?? []))];
  for (const n of notasStock) filas.push(["Nota del stock", n]);
  return filas;
}

/**
 * Neutraliza la inyección de fórmulas: un texto que empieza por `=`, `+`, `-`, `@`, tabulador o retorno de carro (la nota de una decisión, un
 * nombre) se escribe con un apóstrofo delante. Hoy SheetJS ya escribe los textos como texto (`aoa_to_sheet`, `t: "s"`), pero así el libro no
 * depende de eso si mañana se exporta a CSV o se cambia de escritor.
 */
export const celdaSegura = (c: Celda): Celda => (typeof c === "string" && /^[=+\-@\t\r]/.test(c) ? `'${c}` : c);
const hojaSegura = (h: Hoja): Hoja => h.map((fila) => fila.map(celdaSegura));

/** Las cinco hojas del libro, en orden (con los textos neutralizados, `celdaSegura`). */
export function hojasMesa(e: MesaExportarApi): Record<"plan" | "tiendas" | "agrupaciones" | "gmle" | "notas", Hoja> {
  const apertura = nombreAperturasLibro(e.laminas);
  const h = { plan: hojaPlan(e, apertura), tiendas: hojaTiendas(e), agrupaciones: hojaAgrupaciones(e), gmle: hojaGmle(e), notas: hojaNotas(e, apertura) };
  return { plan: hojaSegura(h.plan), tiendas: hojaSegura(h.tiendas), agrupaciones: hojaSegura(h.agrupaciones), gmle: hojaSegura(h.gmle), notas: hojaSegura(h.notas) };
}
