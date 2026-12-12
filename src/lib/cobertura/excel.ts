import type { Celda, Hoja } from "@/lib/proyeccion/excel";
import { mesCorto } from "@/lib/mesa/avisos";
import { celdaSegura } from "@/lib/mesa/excel";
import {
  BANDAS_IMI,
  calcularLinea,
  expandirLlegadas,
  indicador,
  indicadorPorAgrupacion,
  indicadorPorComprador,
  nombreAgrupacion,
  partesDeLineas,
  redondearImi,
  SIN_RESPONSABLE,
  sumarLlegadas,
  type FilaIndicador,
} from "./calculo";
import type { BandaImi, CoberturaApi, GrupoCobertura, Imi } from "./tipos-api";

/**
 * Hojas del Excel de la cobertura de líneas (ficha 16 §4.6, decisión 312). PURO: arma filas con lo que devolvió `GET /api/cobertura` y la MISMA
 * función de cálculo que la pantalla (`calculo.ts`); el navegador carga SheetJS bajo demanda y descarga (`descargarLibro`). Lo usan Inicio
 * («Descargar Excel», tres hojas) y la Mesa de decisión (la hoja `cobertura` dentro de su libro, pregunta 8). Textos con `celdaSegura`.
 */

export type OpcionesExcelCobertura = {
  /** El interruptor «Incluir compras sin OC» tal como está en pantalla. */
  incluirPosibles: boolean;
  /** Índice del mes del indicador (por defecto, el primero de la grilla). */
  mes?: number;
};

const GRUPO: Record<GrupoCobertura, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };
const ORIGEN_ANIO: Record<CoberturaApi["anio_origen"], string> = {
  derivado: "derivado del último mes publicado",
  parametro: "fijado en los parámetros",
  anterior: "el anterior (la mesa del año del corte aún no tiene corrida con aprobaciones)",
};

/** Nombre de la banda en el Excel, el mismo de la pantalla (las cuatro bandas del ajuste de Javier del 2026-12-11). */
const NOMBRE_BANDA: Record<BandaImi, string> = { quiebre: "quiebre", bajo: "bajo", sano: "sano", exceso: "exceso" };

/** «quiebre < 2», «bajo 2–4», «sano 4–8», «exceso > 8» (los rangos salen de los parámetros). */
function rotuloBandaExcel(b: BandaImi, p: CoberturaApi["parametros"]): string {
  const rango = { quiebre: `< ${p.banda_quiebre}`, bajo: `${p.banda_quiebre}–${p.banda_min}`, sano: `${p.banda_min}–${p.banda_max}`, exceso: `> ${p.banda_max}` }[b];
  return `${NOMBRE_BANDA[b]} ${rango}`;
}

/** `Cobertura 2026-12-11.xlsx` (`hoy` en `aaaa-mm-dd`). */
export const nombreArchivoCobertura = (hoy: string): string => `Cobertura ${hoy}.xlsx`;

/** IMI en el Excel: número redondeado a un decimal SIN tope de 99 (la celda «99+» de la pantalla es 99,0 o más), «sin venta» o vacío. */
export function celdaImi(imi: Imi): Celda {
  if (imi === null) return null;
  if (imi === "inf") return "sin venta";
  return redondearImi(imi);
}

/** ¿Viajan las cifras del plan? Si el servidor las omitió (pregunta 3), el libro va sin «Venta Mesa». */
const conCifrasPlan = (api: Pick<CoberturaApi, "infantil" | "lineas">): boolean => api.infantil !== undefined || api.lineas.some((l) => l.fuente !== undefined);

const sumar = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const pct = (x: number | null): Celda => (x === null ? null : Math.round(x * 10) / 10);

/** Hoja `cobertura`: una fila por línea, TODAS (los filtros de pantalla no recortan), en el orden de la respuesta. */
export function hojaCobertura(api: CoberturaApi, o: OpcionesExcelCobertura): Hoja {
  const plan = conCifrasPlan(api);
  const primero = api.meses[0];
  const ultimo = api.meses[api.meses.length - 1];
  const rango = primero && ultimo ? `${mesCorto(primero)} a ${mesCorto(ultimo)}` : "";
  const cabecera: Celda[] = ["Género", "Subgénero", "Mundo", "Línea", `Stock cierre ${mesCorto(api.k_prima)}`, `Llega ${rango}`.trim()];
  if (plan) cabecera.push(`Venta Mesa ${rango}`.trim());
  for (const m of api.meses) cabecera.push(`IMI ${mesCorto(m)}`);
  const filas: Hoja = [cabecera];
  for (const l of api.lineas) {
    const c = calcularLinea(l, api.meses, api.anio, api.parametros, o.incluirPosibles);
    const fila: Celda[] = [GRUPO[l.grupo], l.grupo === "infantil" ? l.subgenero : null, l.mundo, l.titulo, Math.round(l.stock_ini), Math.round(sumar(sumarLlegadas(l.llegadas, o.incluirPosibles)))];
    if (plan) fila.push(Math.round(sumar(l.venta)));
    for (const imi of c.imi) fila.push(celdaImi(imi));
    filas.push(fila);
  }
  return filas.map((f) => f.map(celdaSegura));
}

/**
 * Hoja `indicador` del mes elegido: Total, una fila por comprador («Comprador · nombre», y «Comprador · Sin responsable» si hay líneas sin
 * responsable), Hombre, Mujer e Infantil, sobre TODAS las líneas y con el interruptor de pantalla. Una línea de dos compradores cuenta en los dos.
 * Con partes por agrupación (16c §4.3 y §12.6), después: «Agrupación · Todas», «Agrupación · nombre» y SIEMPRE los dos cruces, sea cual sea el
 * selector de la pantalla: «Agrupación × género · nombre · Hombre», … y «Agrupación × comprador · nombre · comprador», ….
 */
export function hojaIndicador(api: CoberturaApi, o: OpcionesExcelCobertura): Hoja {
  const i = o.mes !== undefined && o.mes >= 0 && o.mes < api.meses.length ? o.mes : 0;
  const p = api.parametros;
  const hasta = mesCorto(api.cobertura_hasta);
  const cabecera: Celda[] = [
    "IMI al cierre de",
    "Grupo",
    "Líneas",
    ...BANDAS_IMI.map((b) => `% líneas ${rotuloBandaExcel(b, p)}`),
    ...BANDAS_IMI.map((b) => `% venta ${rotuloBandaExcel(b, p)}`),
    `Cobertura completa hasta ${hasta} (% líneas)`,
    `Cobertura completa hasta ${hasta} (% venta)`,
  ];
  if (api.meses.length === 0) return [cabecera].map((f) => f.map(celdaSegura));
  const calc = api.lineas.map((l) => calcularLinea(l, api.meses, api.anio, p, o.incluirPosibles));
  const ind = indicador(calc, i, p);
  const mes = mesCorto(api.meses[i]);
  const fila = (nombre: string, f: FilaIndicador): Celda[] => [
    mes,
    nombre,
    f.lineas,
    ...BANDAS_IMI.map((b) => pct(f.pct[b])),
    ...BANDAS_IMI.map((b) => pct(f.pct_venta[b])),
    pct(f.completa.pct_lineas),
    pct(f.completa.pct_venta),
  ];
  const responsablesDe = new Map(api.lineas.map((l) => [l.lamina_id, l.responsables ?? []]));
  const de = (id: string) => responsablesDe.get(id) ?? [];
  const compradores = indicadorPorComprador(calc, de, api.responsables ?? [], i, p).map((c) => fila(`Comprador · ${c.nombre}`, c.f));
  const agrupacion: Celda[][] = [];
  const ags = api.agrupaciones ?? [];
  if (ags.length > 0) {
    const partes = partesDeLineas(api.lineas, api.meses, api.anio, p, o.incluirPosibles);
    const sola = indicadorPorAgrupacion(partes, ags, i, p);
    agrupacion.push(fila("Agrupación · Todas", sola.todas), ...sola.filas.map((f) => fila(`Agrupación · ${f.nombre}`, f.f)));
    for (const f of indicadorPorAgrupacion(partes, ags, i, p, { tipo: "genero" }).filas) for (const s of f.sub) agrupacion.push(fila(`Agrupación × género · ${f.nombre} · ${s.nombre}`, s.f));
    const cruceComprador = { tipo: "comprador" as const, responsablesDe: de, responsables: api.responsables ?? [] };
    for (const f of indicadorPorAgrupacion(partes, ags, i, p, cruceComprador).filas) for (const s of f.sub) agrupacion.push(fila(`Agrupación × comprador · ${f.nombre} · ${s.nombre}`, s.f));
  }
  return [cabecera, fila("Total", ind.total), ...compradores, fila("Hombre", ind.hombre), fila("Mujer", ind.mujer), fila("Infantil", ind.infantil), ...agrupacion].map((f) =>
    f.map(celdaSegura)
  );
}

/**
 * Hoja `por_agrupacion` (16c §4.3, respuesta 4 de Javier): una fila por parte (lámina × agrupación), de TODAS las líneas, con el interruptor de
 * pantalla: Género · Subgénero · Mundo · Línea · Agrupación · Compradores · Stock · Llega · Venta (solo si viajan las cifras del plan) · IMI por mes.
 * «Compradores»: los nombres de los compradores de la línea unidos con « · » (nunca el correo), o «Sin responsable». Sirve para auditar una fila o
 * una subfila de la tarjeta (un autofiltro «contiene Ana» da la subfila «PREMIUM › Ana»). Textos con `celdaSegura`.
 */
export function hojaPorAgrupacion(api: CoberturaApi, o: OpcionesExcelCobertura): Hoja {
  const plan = conCifrasPlan(api);
  const primero = api.meses[0];
  const ultimo = api.meses[api.meses.length - 1];
  const rango = primero && ultimo ? `${mesCorto(primero)} a ${mesCorto(ultimo)}` : "";
  const cabecera: Celda[] = ["Género", "Subgénero", "Mundo", "Línea", "Agrupación", "Compradores", `Stock cierre ${mesCorto(api.k_prima)}`, `Llega ${rango}`.trim()];
  if (plan) cabecera.push(`Venta ${rango}`.trim());
  for (const m of api.meses) cabecera.push(`IMI ${mesCorto(m)}`);
  const filas: Hoja = [cabecera];
  const ags = api.agrupaciones ?? [];
  const nombrePerfil = new Map((api.responsables ?? []).map((r, i) => [r.id, { nombre: r.nombre, i }]));
  const n = api.meses.length;
  for (const l of api.lineas) {
    const ids = [...new Set(l.responsables ?? [])].sort((a, b) => (nombrePerfil.get(a)?.i ?? Infinity) - (nombrePerfil.get(b)?.i ?? Infinity) || a.localeCompare(b));
    const compradores = ids.length > 0 ? ids.map((id) => nombrePerfil.get(id)?.nombre ?? "Sin nombre").join(" · ") : SIN_RESPONSABLE;
    for (const parte of l.por_agrupacion ?? []) {
      const [indice, stock, firmes, posibles, venta] = parte;
      const a = ags[indice];
      const c = calcularLinea(
        { lamina_id: l.lamina_id, grupo: l.grupo, stock_ini: stock, llegadas: { firmes: expandirLlegadas(firmes, n), posibles: expandirLlegadas(posibles, n) }, venta, venta_extra: parte[5] },
        api.meses,
        api.anio,
        api.parametros,
        o.incluirPosibles
      );
      const fila: Celda[] = [
        GRUPO[l.grupo],
        l.grupo === "infantil" ? l.subgenero : null,
        l.mundo,
        l.titulo,
        a ? nombreAgrupacion(a) : "Sin nombre",
        compradores,
        Math.round(stock),
        Math.round(sumar(c.llega)),
      ];
      if (plan) fila.push(Math.round(sumar(venta)));
      for (const imi of c.imi) fila.push(celdaImi(imi));
      filas.push(fila);
    }
  }
  return filas.map((f) => f.map(celdaSegura));
}

/** Hoja `parametros`: con qué se calculó (versión, las cuatro bandas y la sana, promedio, objetivo de Infantil, llegadas, corte, año, corrida, proyección y hora). */
export function hojaParametros(api: CoberturaApi, o: OpcionesExcelCobertura): Hoja {
  const p = api.parametros;
  const filas: Hoja = [
    ["Parámetro", "Valor"],
    ["Versión de los parámetros", p.version === null ? "constante (valores de la spec)" : p.version],
    ["Bandas del IMI (meses)", `quiebre < ${p.banda_quiebre} · bajo ${p.banda_quiebre} a < ${p.banda_min} · sano ${p.banda_min} a ${p.banda_max} · exceso > ${p.banda_max} o sin venta`],
    ["Banda sana (meses)", `${p.banda_min} a ${p.banda_max}`],
    ["Meses del promedio", p.meses_promedio],
    ["Objetivo de Infantil (u, con aperturas)", p.objetivo_infantil],
    ["Año del objetivo de Infantil", p.objetivo_infantil_anio],
    ["Llegadas", o.incluirPosibles ? "con OC y compras sin OC" : "solo con OC (firmes)"],
    ["Corte (último mes publicado)", mesCorto(api.k_prima)],
    ["Año de la mesa", api.anio],
    ["Origen del año", ORIGEN_ANIO[api.anio_origen]],
    ["Corrida de Claudio", api.corrida ? `${mesCorto(api.corrida.k_prima)}${api.corrida.vigente ? " (vigente)" : " (no vigente)"}` : "sin corrida"],
    ["Proyección del Flujo", api.proyeccion ? api.proyeccion.nombre : "sin proyección"],
  ];
  if (api.infantil?.aplicado && api.infantil.k !== null) filas.push(["Factor de Infantil (líneas sin decisión)", Math.round(api.infantil.k * 100) / 100]);
  filas.push(["Calculado", api.calculado_at]);
  return filas.map((f) => f.map(celdaSegura));
}

/**
 * Las hojas del libro de Inicio, en orden: `cobertura`, `indicador`, `por_agrupacion` (16c; solo si la respuesta trae `agrupaciones`, que en
 * producción siempre viene, aunque sea `[]`) y `parametros`.
 */
export function hojasCobertura(api: CoberturaApi, o: OpcionesExcelCobertura): Record<string, Hoja> {
  return {
    cobertura: hojaCobertura(api, o),
    indicador: hojaIndicador(api, o),
    ...(api.agrupaciones !== undefined ? { por_agrupacion: hojaPorAgrupacion(api, o) } : {}),
    parametros: hojaParametros(api, o),
  };
}
