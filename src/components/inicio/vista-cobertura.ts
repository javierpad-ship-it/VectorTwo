import { cuentaSoloSusLineasEnInicio, puedeSerResponsableGm, veSoloSusGmEnLlegadas, type Rol } from "@/lib/auth/roles";
import { puedeVerRuta } from "@/lib/nav";
import {
  agregar,
  BANDAS_IMI,
  bandaDe,
  calcularLinea,
  CLAVE_TODAS_AGRUPACIONES,
  conteoAgrupaciones,
  etiquetaImi,
  indicador,
  NOMBRE_TODAS_AGRUPACIONES,
  pctVentaAgrupacion,
  redondearImi,
  type Banda,
  type FilaAgrupacion,
  type FilaIndicador,
  type LineaCalculada,
} from "@/lib/cobertura/calculo";
import type { BandaImi, CodigoAvisoLinea, CoberturaApi, GrupoCobertura, Imi, LineaCoberturaApi } from "@/lib/cobertura/tipos-api";
import { formatearDecimal, formatearNumero, MESES_CORTOS } from "@/lib/formato";
import { coincideBusqueda } from "@/lib/mesa/laminas";
import { consultaFlujo, PARAMETROS_FLUJO_VACIOS } from "@/components/compras/vista-flujo";
import { alcanceInicial, type Alcance } from "@/components/compras/filtros-compartidos";
import { consultaCon, type CambiosUrl } from "@/lib/url/parametros-url";

/**
 * Lógica PURA de la cobertura de líneas de Inicio (M16, ficha 16 §4.3 y §4.4): filtros de la URL, formato y clase de la celda de IMI, jerarquía
 * y orden de la grilla, y enlaces a la Mesa y al Flujo por rol. Sin React ni reloj. Los números de la cobertura salen de la MISMA función pura
 * del servidor (`src/lib/cobertura/calculo.ts`); aquí solo se ordenan, se suman con `agregar` (Σ end ÷ Σ avg, nunca se promedian IMI) y se pintan.
 */

export const URL_COBERTURA = "/api/cobertura";

export const TITULO_COBERTURA = "Cobertura de líneas · IMI a 3 meses";

export const GRUPOS_COBERTURA: readonly { id: GrupoCobertura; label: string }[] = [
  { id: "hombre", label: "Hombre" },
  { id: "mujer", label: "Mujer" },
  { id: "infantil", label: "Infantil" },
];

export const etiquetaGrupo = (g: GrupoCobertura): string => GRUPOS_COBERTURA.find((x) => x.id === g)?.label ?? g;

/** Con el filtro dejando hasta estas líneas, los subtotales abren desplegados (§4.4). */
export const LINEAS_PARA_ABRIR = 40;

// ─── Formato ───

/** `2026-12` → `dic-26` (el formato corto de mes de la app, con «set»). Texto tal cual si no es `aaaa-mm`. */
export function mesPantalla(periodo: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(periodo);
  if (!m) return periodo;
  const mes = MESES_CORTOS[Number(m[2]) - 1];
  return mes ? `${mes}-${m[1].slice(2)}` : periodo;
}

const MESES_LARGOS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Setiembre", "Octubre", "Noviembre", "Diciembre"] as const;

/** `2026-12` → «Diciembre 2026» (subtítulo del resumen del indicador). Texto tal cual si no es `aaaa-mm`. */
export function mesLargo(periodo: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(periodo);
  const mes = m ? MESES_LARGOS[Number(m[2]) - 1] : undefined;
  return m && mes ? `${mes} ${m[1]}` : periodo;
}

/** «2 compradores», «1 comprador», «3 géneros»: el chip de conteo de cada tabla del indicador. */
export const contar = (n: number, singular: string, plural: string): string => `${n} ${n === 1 ? singular : plural}`;

/** Unidades enteras con el separador de miles de la app. */
export const unidades = (n: number): string => formatearNumero(Math.round(n) || 0);
export const unidadesU = (n: number): string => `${unidades(n)} u`;

/** Porcentaje con un decimal (sin el signo: la unidad va en el encabezado); «—» si no hay divisor. */
export const porcentaje = (x: number | null): string => (x === null ? "—" : formatearDecimal(x, 1));

/**
 * Recorrido de Cowork (Inicio): el indicador cuenta solo las líneas con IMI en el mes elegido; la grilla, todas («Total (212)»). Las que no
 * tienen IMI («—»: sin stock al cierre ni venta en los meses siguientes) se dicen aparte para que «210» frente a «212» no parezca un descuadre.
 * Sin ninguna así, el texto de siempre («210 líneas»).
 */
export function textoLineasIndicador(f: Pick<FilaIndicador, "lineas" | "sin_imi">): string {
  const base = `${f.lineas} ${f.lineas === 1 ? "línea" : "líneas"}`;
  return f.sin_imi > 0 ? `${base} con IMI · ${f.sin_imi} sin stock ni venta` : base;
}

/** El pie de la barra del resumen del indicador: «+2 sin stock ni venta», o `null` si no hay. */
export const notaSinImi = (f: Pick<FilaIndicador, "sin_imi">): string | null => (f.sin_imi > 0 ? `+${f.sin_imi} sin stock ni venta` : null);

/**
 * La misma nota, corta, bajo la cifra de la columna «Líneas» de las tablas por comprador y por género (maqueta de Javier, 2026-12-11):
 * «+1 s/c ni v.». Se ve corta y se lee entera (la abreviatura va `aria-hidden` y `notaSinImi` en `sr-only`). `null` si no hay.
 */
export const notaSinImiCorta = (f: Pick<FilaIndicador, "sin_imi">): string | null => (f.sin_imi > 0 ? `+${f.sin_imi} s/c ni v.` : null);

/**
 * Texto de la celda de IMI: «—» nulo, «sin venta» ∞, «99+» si el redondeado es ≥ 99 (las tres reglas de `etiquetaImi` del cálculo, que decide
 * sobre el valor redondeado) y, si no, el valor redondeado a un decimal con el formato numérico de la app (el mismo del IMI del Flujo).
 */
export function textoImi(imi: Imi): string {
  const e = etiquetaImi(imi);
  if (imi === null || imi === "inf" || e === "99+") return e;
  return formatearDecimal(redondearImi(imi), 1);
}

/** Factor de escala de Infantil: `×0.70`. */
export const textoFactor = (k: number): string => `×${formatearDecimal(k, 2)}`;

// ─── Bandas del IMI: una sola escala para el indicador, la grilla, la leyenda y el Excel (ajuste de Javier, 2026-12-11) ───

/** Nombre de cada banda, siempre visible junto a su color (las dos rojas, quiebre y exceso, no se distinguen solo por el color). */
export const NOMBRE_BANDA: Record<BandaImi, string> = { quiebre: "Quiebre", bajo: "Bajo", sano: "Sano", exceso: "Exceso" };

/**
 * UX 10 · A2 (decisión 497): glifo de cada banda junto a la cifra, para que la banda no dependa solo del color. Quiebre `▼▼` (lo más urgente, la
 * marca más fuerte), bajo `▼` y exceso `▲` (el vocabulario de la 358), sano sin glifo (el hueco es la señal). U+25BC y U+25B2, sin selector de
 * variación: no tienen presentación de emoji por defecto.
 */
export const GLIFO_BANDA: Record<BandaImi, "" | "▼" | "▼▼" | "▲"> = { quiebre: "▼▼", bajo: "▼", sano: "", exceso: "▲" };

/** Glifo de la celda de IMI: sale de `bandaDe` (valor real, sin redondear: decisión 480). `""` sin banda o en sano. */
export function glifoCeldaImi(imi: Imi, p: Banda): string {
  const b = bandaDe(imi, p);
  return b === null ? "" : GLIFO_BANDA[b];
}

/** Lectura de la celda para el lector de pantalla: el nombre de la banda o «sin IMI». */
export function lecturaCeldaImi(imi: Imi, p: Banda): string {
  const b = bandaDe(imi, p);
  return b === null ? "sin IMI" : NOMBRE_BANDA[b];
}

/** Rango corto de la banda con los parámetros: «< 2», «2–4», «4–8», «> 8». */
export function rangoBanda(b: BandaImi, p: Banda): string {
  switch (b) {
    case "quiebre":
      return `< ${p.banda_quiebre}`;
    case "bajo":
      return `${p.banda_quiebre}–${p.banda_min}`;
    case "sano":
      return `${p.banda_min}–${p.banda_max}`;
    case "exceso":
      return `> ${p.banda_max}`;
  }
}

/** «Quiebre < 2», «Bajo 2–4», «Sano 4–8», «Exceso > 8»: el rótulo de las columnas del indicador y del Excel. */
export const rotuloBanda = (b: BandaImi, p: Banda): string => `${NOMBRE_BANDA[b]} ${rangoBanda(b, p)}`;

/**
 * Rayados del exceso (solo tokens del tema): el segundo rojo se distingue del quiebre por el patrón, no solo por el tono. En la celda, rosa del
 * quiebre con líneas blancas finas (el texto `quiebre` mide 6,6:1 sobre el rosa y 8,2:1 sobre el blanco: AA en las dos franjas); en la barra y en
 * la muestra del indicador, rojo del quiebre con franjas rosas.
 */
export const RAYADO_EXCESO_CELDA = "bg-[repeating-linear-gradient(135deg,var(--color-quiebre-suave)_0_5px,var(--color-superficie)_5px_7px)]";
export const RAYADO_EXCESO_BARRA = "bg-[repeating-linear-gradient(135deg,var(--color-quiebre)_0_3px,var(--color-quiebre-suave)_3px_5px)]";

/**
 * Celda de la grilla y muestra de la leyenda: quiebre rojo, bajo naranja (`aviso`, 4,5:1 sobre su fondo), sano verde y exceso rojo rayado.
 * Solo tokens del tema.
 */
export const CLASE_BANDA: Record<BandaImi, string> = {
  quiebre: "bg-quiebre-suave text-quiebre",
  bajo: "bg-aviso-suave text-aviso",
  sano: "bg-exito-suave text-exito",
  // El rayado solo se nota de cerca: la franja roja a la izquierda (QA 0.33.4) separa el exceso del quiebre en la grilla de un vistazo.
  exceso: `${RAYADO_EXCESO_CELDA} shadow-[inset_3px_0_0_var(--color-quiebre)] text-quiebre`,
};

/**
 * Cifra grande de cada tarjeta del resumen del indicador, sobre `superficie` (blanco): quiebre y exceso en `quiebre` (8,2:1), bajo en `aviso`
 * (ámbar, 5,0:1), sano en `exito` (5,4:1). Las dos rojas se separan por el rótulo (siempre visible) y por el borde superior (el del exceso, rayado).
 */
export const TEXTO_BANDA: Record<BandaImi, string> = { quiebre: "text-quiebre", bajo: "text-aviso", sano: "text-exito", exceso: "text-quiebre" };

/**
 * «Pastillas» de las tablas del indicador (semáforo suave de la maqueta de Javier, 2026-12-11): fondo suave de la banda y texto oscuro, AA medido
 * con la fórmula de luminancia: quiebre `quiebre` sobre `quiebre-suave` 6,7:1; bajo `alerta` sobre `aviso-suave` 5,1:1 (`aviso` daría 4,51:1,
 * al filo); sano `exito` sobre `exito-suave` 4,8:1; exceso `quiebre` sobre `exceso-suave` (rosa, distinto del quiebre) 6,9:1, con la franja roja
 * a la izquierda de la grilla para no depender solo del tono.
 */
export const PASTILLA_BANDA: Record<BandaImi, string> = {
  quiebre: "bg-quiebre-suave text-quiebre",
  bajo: "bg-aviso-suave text-alerta",
  sano: "bg-exito-suave text-exito",
  exceso: "bg-exceso-suave shadow-[inset_3px_0_0_var(--color-quiebre)] text-quiebre",
};

/** Pastilla de un 0,0 (redondeado): neutra, para que el semáforo pinte solo lo que pesa («leer fácil sin saturar»). `tinta-suave` sobre `neutro-suave`, 5,2:1. */
export const PASTILLA_CERO = "bg-neutro-suave text-tinta-suave";

/** Clase de la pastilla de un porcentaje de la banda (`null` no lleva pastilla: «—»). */
export function clasePastilla(x: number, b: BandaImi): string {
  return Math.round(x * 10) === 0 ? PASTILLA_CERO : PASTILLA_BANDA[b];
}

/**
 * Texto alternativo de la barra de distribución del resumen: «Distribución de 210 líneas con IMI · 2 sin stock ni venta: Quiebre (< 2) 15.2 %,
 * Bajo (2–4) 11.4 %, Sano (4–8) 27.1 %, Exceso (> 8) 46.2 %.» Sin líneas con IMI, lo dice.
 */
export function textoBarraBandas(f: Pick<FilaIndicador, "lineas" | "sin_imi" | "pct">, p: Banda): string {
  if (f.lineas === 0) return f.sin_imi > 0 ? `Sin líneas con IMI en el mes (${f.sin_imi} sin stock ni venta).` : "Sin líneas con IMI en el mes.";
  const partes = BANDAS_IMI.map((b) => `${NOMBRE_BANDA[b]} (${rangoBanda(b, p)}) ${porcentaje(f.pct[b])} %`);
  return `Distribución de ${textoLineasIndicador(f)}: ${partes.join(", ")}.`;
}

/** Tramos de la barra apilada y su muestra en la tarjeta: los mismos tonos de la grilla, más intensos; el exceso, rayado. */
export const FONDO_BANDA: Record<BandaImi, string> = { quiebre: "bg-quiebre", bajo: "bg-aviso", sano: "bg-exito", exceso: RAYADO_EXCESO_BARRA };

/** Clase de la celda (vacía sin dato: sin color). */
export function claseCeldaImi(imi: Imi, p: Banda): string {
  const b = bandaDe(imi, p);
  return b === null ? "" : CLASE_BANDA[b];
}

/** Tooltip de la celda: «dic-26: stock fin de mes 900 u · venta prom. 3 meses siguientes 500 u». */
export function tituloCeldaImi(mes: string, end: number, avg: number, mesesPromedio: number): string {
  return `${mesPantalla(mes)}: stock fin de mes ${unidadesU(end)} · venta prom. ${mesesPromedio} meses siguientes ${unidadesU(avg)}`;
}

/** Detalle de «Llega»: «Firmes 1,200 u · sin OC 800 u · de meses vencidos: 100 u con OC, 50 u sin OC» (lo vencido solo si hay). */
export function detalleLlegadas(l: SumaLlegadas): string {
  const base = `Firmes ${unidadesU(l.firmes)} · sin OC ${unidadesU(l.posibles)}`;
  if (l.vencidas_firmes <= 0 && l.vencidas_posibles <= 0) return base;
  return `${base} · de meses vencidos: ${unidadesU(l.vencidas_firmes)} con OC, ${unidadesU(l.vencidas_posibles)} sin OC`;
}

/** Textos de los avisos por línea (punto de aviso de la columna Línea). */
export function textoAvisoLinea(codigo: CodigoAvisoLinea, anio: number): string {
  switch (codigo) {
    case "sin_plan":
      return "Sin plan: la mesa no tiene decisión ni propuesta del motor por tienda para esta línea; su venta es 0.";
    case "cierre_menor_que_vendido":
      return `El cierre de ${anio} es menor que lo ya vendido: el resto del año va en 0.`;
    case "apertura_sin_valor":
      return "Una tienda que abre (apertura) no tiene cifra: suma 0.";
    case "aprobacion_desactualizada":
      return "Tiene aprobación, pero su composición cambió después: se usa la propuesta del motor por tienda.";
    case "curva_de_grupo":
      return `Sus GML no tienen venta proyectada en ${anio + 1}: la venta se reparte con la curva de su mundo.`;
    case "curva_plana":
      return "Sin curva en la proyección: la venta se reparte en partes iguales.";
    case "gml_inactivo":
      return "Tiene un GML desactivado: su stock y sus llegadas suman igual.";
  }
}

/** ¿La respuesta trae las cifras del plan? (Pregunta 3: si Javier dice «no», el servidor las omite al comprador y la columna «Venta Mesa» no se pinta.) */
export function veCifrasPlan(api: Pick<CoberturaApi, "infantil" | "lineas">): boolean {
  return api.infantil !== undefined || api.lineas.some((l) => l.fuente !== undefined);
}

// ─── Filtros en la URL (§4.4) ───

export type FiltrosCobertura = {
  genero: GrupoCobertura | null;
  /** Clave de `claveMundo`, solo ids (en Infantil, `<genero_id>~<mundo_id>`). Solo cuenta con un género elegido. */
  mundo: string | null;
  q: string;
  /** Mes del indicador (`aaaa-mm`); `null` = el primero de la grilla. */
  mes: string | null;
  /** `true` = «Mis GM» elegido, `false` = «Todas» elegido, `null` = sin elegir (rige `alcanceInicial`). */
  mio: boolean | null;
  /** 16c §12.2: el cruce de la tarjeta por agrupación de marca (`cruce=genero|comprador`); `null` = «—» (también ante un valor desconocido). */
  cruce: CruceUrl | null;
  /**
   * UX 9 §4.2 (decisión 496): bandas de IMI de la grilla (`?banda=quiebre,exceso`), siempre en el orden de `BANDAS_IMI` y sin repetidas;
   * `[]` = todas (sin filtro).
   */
  bandas: BandaImi[];
};

export const FILTROS_COBERTURA_VACIOS: FiltrosCobertura = { genero: null, mundo: null, q: "", mes: null, mio: null, cruce: null, bandas: [] };

const MAX_Q = 120;
const UUID_MUNDO = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Forma de la clave de mundo en la URL, solo ids: Hombre y Mujer `<mundo_id>|varios`; Infantil `<genero_id>|sin` `~` `<mundo_id>|varios`. */
const FORMA_MUNDO = new RegExp(`^(?:${UUID_MUNDO}|varios)$`, "i");
const FORMA_MUNDO_INFANTIL = new RegExp(`^(?:${UUID_MUNDO}|sin)~(?:${UUID_MUNDO}|varios)$`, "i");

/** ¿La clave de mundo tiene la forma que corresponde al género? Un enlace viejo (con el nombre del subgénero) no la tiene y se ignora. */
export function esClaveMundo(genero: GrupoCobertura, clave: string): boolean {
  return (genero === "infantil" ? FORMA_MUNDO_INFANTIL : FORMA_MUNDO).test(clave);
}

export function leerFiltrosCobertura(get: (clave: string) => string | null): FiltrosCobertura {
  const genero = get("genero");
  const g = GRUPOS_COBERTURA.some((x) => x.id === genero) ? (genero as GrupoCobertura) : null;
  const mundo = get("mundo");
  const mes = get("mes");
  const mio = get("mio");
  const cruce = get("cruce");
  return {
    genero: g,
    mundo: g !== null && mundo !== null && esClaveMundo(g, mundo) ? mundo : null,
    q: (get("q") ?? "").slice(0, MAX_Q),
    mes: mes !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : null,
    mio: mio === "1" ? true : mio === "0" ? false : null,
    cruce: cruce === "genero" || cruce === "comprador" ? cruce : null,
    bandas: leerBandas(get("banda")),
  };
}

// ─── Filtro por banda de IMI (UX 9 §4.1 y §4.2, decisión 496) ───

/** Orden canónico (el de `BANDAS_IMI`), sin repetidas ni valores desconocidos. */
const canonicas = (bs: Iterable<string>): BandaImi[] => {
  const vistas = new Set(bs);
  return BANDAS_IMI.filter((b) => vistas.has(b));
};

/**
 * `?banda=` separado por comas (`URLSearchParams` ya decodifica `quiebre%2Cexceso`). Sin mayúsculas ni espacios: lo desconocido se ignora
 * (`?banda=foo` da `[]`), las repetidas se eliminan y el orden se normaliza.
 */
function leerBandas(valor: string | null): BandaImi[] {
  return valor === null || valor === "" ? [] : canonicas(valor.split(","));
}

/** Valor del parámetro `banda`: `null` sin bandas (no se escribe); si no, en orden canónico separado por comas. */
export function valorBandas(bandas: readonly BandaImi[]): string | null {
  const c = canonicas(bandas);
  return c.length === 0 ? null : c.join(",");
}

/** Marca o desmarca `b`, en orden canónico. */
export function alternarBanda(bandas: readonly BandaImi[], b: BandaImi): BandaImi[] {
  return canonicas(bandas.includes(b) ? bandas.filter((x) => x !== b) : [...bandas, b]);
}

/**
 * La banda de una línea para el filtro: `bandaDe` sobre el IMI del primer mes de la grilla (`meses[0]`, no el del selector), con el cálculo del
 * interruptor de la grilla. ∞ es exceso; sin IMI (o sin cálculo), `null`.
 */
export const bandaFiltroDe = (l: Pick<LineaCoberturaApi, "lamina_id">, calc: ReadonlyMap<string, LineaCalculada>, p: Banda): BandaImi | null =>
  bandaDe(calc.get(l.lamina_id)?.imi[0] ?? null, p);

/**
 * Las líneas de las bandas elegidas. Sin bandas, las mismas líneas en el mismo orden («—» incluidas); con alguna, solo las que tienen IMI en
 * `meses[0]` y caen en una de ellas (marcar las cuatro deja las líneas con IMI, el denominador del saludo).
 */
export function filtrarPorBanda<L extends Pick<LineaCoberturaApi, "lamina_id">>(lineas: readonly L[], calc: ReadonlyMap<string, LineaCalculada>, p: Banda, bandas: readonly BandaImi[]): L[] {
  if (bandas.length === 0) return [...lineas];
  return lineas.filter((l) => {
    const b = bandaFiltroDe(l, calc, p);
    return b !== null && bandas.includes(b);
  });
}

export type ConteoBandasGrilla = Record<BandaImi, number> & { sin_imi: number };

/** Cuántas líneas hay en cada banda en `meses[0]` (y cuántas sin IMI): la cifra junto a cada casilla. */
export function conteoBandasGrilla(lineas: readonly Pick<LineaCoberturaApi, "lamina_id">[], calc: ReadonlyMap<string, LineaCalculada>, p: Banda): ConteoBandasGrilla {
  const c: ConteoBandasGrilla = { quiebre: 0, bajo: 0, sano: 0, exceso: 0, sin_imi: 0 };
  for (const l of lineas) {
    const b = bandaFiltroDe(l, calc, p);
    if (b === null) c.sin_imi += 1;
    else c[b] += 1;
  }
  return c;
}

/** Índice del mes del indicador: el de la URL si está en la grilla; si no, el primero. */
export function indiceMes(meses: readonly string[], mes: string | null): number {
  const i = mes === null ? -1 : meses.indexOf(mes);
  return i >= 0 ? i : 0;
}

/** «Mis GM» / «Todas»: se ofrece a comprador y gerente con combinaciones (`mis_gm`); abren en «Mis GM» salvo que la URL diga `mio=0`. */
export function alcanceCobertura(rol: Rol, misGm: boolean, mio: boolean | null): { alcance: Alcance; ofrece: boolean } {
  return alcanceInicial(rol, misGm ? 1 : 0, mio);
}

/** Id del subgénero de una línea infantil: el género de sus GML (un GML solo entra en una lámina de su género, decisión 184). */
const generoDeLinea = (l: Pick<LineaCoberturaApi, "gml">): string | null => l.gml[0]?.genero_id ?? null;

/**
 * Clave del subtotal de una línea y del filtro `?mundo=`, SOLO con ids (un enlace compartido sigue filtrando aunque se renombre un género o un
 * mundo): el `mundo_id` (o «varios») y, en Infantil, el id del subgénero delante (`<genero_id>~<mundo_id>`; «sin» si la línea no tiene GML propios).
 */
export function claveMundo(l: Pick<LineaCoberturaApi, "grupo" | "mundo_id" | "gml">): string {
  const m = l.mundo_id ?? "varios";
  return l.grupo === "infantil" ? `${generoDeLinea(l) ?? "sin"}~${m}` : m;
}

/**
 * El mundo del filtro si existe entre las opciones del género; si no (un enlace viejo, un mundo sin líneas en el alcance), `null` = «Todos»: la
 * grilla nunca queda vacía por un filtro que no se puede elegir en el selector.
 */
export function mundoVigente(mundo: string | null, opciones: readonly { id: string }[]): string | null {
  return mundo !== null && opciones.some((o) => o.id === mundo) ? mundo : null;
}

/** Rótulo del subtotal: el mundo o, en Infantil, «subgénero · mundo» (p. ej. «NIÑAS · URBANO»). */
export function rotuloMundo(l: Pick<LineaCoberturaApi, "grupo" | "subgenero" | "mundo">): string {
  return l.grupo === "infantil" ? `${l.subgenero ?? "Sin subgénero"} · ${l.mundo}` : l.mundo;
}

/** Opciones del filtro de mundo para un género, en el orden de los subtotales (Infantil por orden del subgénero; VARIOS al final). */
export function opcionesMundo(lineas: readonly LineaCoberturaApi[], genero: GrupoCobertura | null): { id: string; label: string }[] {
  if (genero === null) return [];
  const vistas = new Map<string, { label: string; orden: number; varios: boolean }>();
  for (const l of lineas) {
    if (l.grupo !== genero) continue;
    const id = claveMundo(l);
    if (!vistas.has(id)) vistas.set(id, { label: rotuloMundo(l), orden: l.subgenero_orden ?? 0, varios: l.mundo_id === null });
  }
  return [...vistas.entries()]
    .sort(([, a], [, b]) => a.orden - b.orden || Number(a.varios) - Number(b.varios) || a.label.localeCompare(b.label, "es"))
    .map(([id, v]) => ({ id, label: v.label }));
}

/** Las líneas del alcance («Mis GM» o todas): lo que miran el indicador y la grilla. */
export const lineasDelAlcance = (lineas: readonly LineaCoberturaApi[], alcance: Alcance): LineaCoberturaApi[] => (alcance === "mias" ? lineas.filter((l) => l.mia) : [...lineas]);

/** Filtros de la grilla: género, mundo (dentro del género) y texto (título, subgénero, mundo y nombres de GML, sin mayúsculas ni acentos). */
export function filtrarLineas(lineas: readonly LineaCoberturaApi[], f: Pick<FiltrosCobertura, "genero" | "mundo" | "q">): LineaCoberturaApi[] {
  return lineas.filter(
    (l) =>
      (f.genero === null || l.grupo === f.genero) &&
      (f.genero === null || f.mundo === null || claveMundo(l) === f.mundo) &&
      coincideBusqueda({ titulo: l.titulo, mundo: l.subgenero ? `${l.subgenero} ${l.mundo}` : l.mundo, gml_nombres: l.gml.map((g) => g.nombre) }, f.q)
  );
}

/** ¿Hay algún filtro de la grilla? Género, mundo, texto o (UX 9) alguna banda; sin la clave `bandas`, como `[]`. */
export const hayFiltrosGrilla = (f: Pick<FiltrosCobertura, "genero" | "mundo" | "q"> & { bandas?: readonly BandaImi[] }): boolean =>
  f.genero !== null || f.mundo !== null || f.q.trim() !== "" || (f.bandas?.length ?? 0) > 0;

// ─── Cálculo en el navegador ───

/** Cada línea calculada con el interruptor de llegadas (la misma función del servidor). */
export function calcularLineas(api: Pick<CoberturaApi, "lineas" | "meses" | "anio" | "parametros">, incluirPosibles: boolean): Map<string, LineaCalculada> {
  return new Map(api.lineas.map((l) => [l.lamina_id, calcularLinea(l, api.meses, api.anio, api.parametros, incluirPosibles)]));
}

// ─── Jerarquía de la grilla (§4.4) ───

export type SumaLlegadas = { firmes: number; posibles: number; vencidas_firmes: number; vencidas_posibles: number; suma: number };

export type FilaGrilla = {
  clave: string;
  nivel: "total" | "grupo" | "subtotal" | "linea";
  titulo: string;
  stock: number;
  llega: SumaLlegadas;
  /** Σ de la venta de la grilla («Venta Mesa»). */
  venta: number;
  end: number[];
  avg: number[];
  imi: Imi[];
  /** Líneas que suma la fila (1 en una línea). */
  lineas: number;
  /** Solo en las filas de línea. */
  linea?: LineaCoberturaApi;
  /** Solo en los subtotales: si sus líneas se ven. */
  abierto?: boolean;
};

const sumar = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

function llegadasDe(ls: readonly LineaCoberturaApi[], incluirPosibles: boolean): SumaLlegadas {
  let firmes = 0;
  let posibles = 0;
  let vf = 0;
  let vp = 0;
  for (const l of ls) {
    firmes += sumar(l.llegadas.firmes);
    posibles += sumar(l.llegadas.posibles);
    vf += l.llegadas_vencidas.firmes;
    vp += l.llegadas_vencidas.posibles;
  }
  return { firmes, posibles, vencidas_firmes: vf, vencidas_posibles: vp, suma: firmes + (incluirPosibles ? posibles : 0) };
}

const ventaDe = (l: LineaCoberturaApi): number => sumar(l.venta);

function filaAgregada(clave: string, nivel: FilaGrilla["nivel"], titulo: string, ls: readonly LineaCoberturaApi[], calc: ReadonlyMap<string, LineaCalculada>, n: number, incluirPosibles: boolean): FilaGrilla {
  const a = agregar(
    ls.map((l) => calc.get(l.lamina_id)).filter((x): x is LineaCalculada => x !== undefined),
    n
  );
  return { clave, nivel, titulo, stock: sumar(ls.map((l) => l.stock_ini)), llega: llegadasDe(ls, incluirPosibles), venta: sumar(ls.map(ventaDe)), end: a.end, avg: a.avg, imi: a.imi, lineas: ls.length };
}

function filaLinea(l: LineaCoberturaApi, calc: ReadonlyMap<string, LineaCalculada>, n: number, incluirPosibles: boolean): FilaGrilla {
  const c = calc.get(l.lamina_id);
  const vacio = Array.from({ length: n }, () => 0);
  return {
    clave: `l:${l.lamina_id}`,
    nivel: "linea",
    titulo: l.titulo,
    stock: l.stock_ini,
    llega: llegadasDe([l], incluirPosibles),
    venta: ventaDe(l),
    end: c?.end ?? vacio,
    avg: c?.avg ?? vacio,
    imi: c?.imi ?? vacio.map(() => null),
    lineas: 1,
    linea: l,
  };
}

/** Clave estable de un subtotal (la que recuerda si se plegó a mano). */
export const claveSubtotal = (grupo: GrupoCobertura, mundo: string): string => `m:${grupo}:${mundo}`;

/**
 * Filas de la grilla, en una sola tabla: Total (del género o de todo), y por cada género (si no hay uno elegido) su fila; dentro, un subtotal por
 * mundo (en Infantil, por subgénero · mundo, ordenados por el orden del subgénero y luego por venta) y, si está abierto, sus líneas de mayor a
 * menor venta. `abierto(clave, porDefecto)` dice si un subtotal se ve desplegado; por defecto, si el filtro deja hasta `LINEAS_PARA_ABRIR` líneas
 * o, si viene, `abrirPorDefecto` (UX 9 §4.3: con alguna banda marcada, todos abiertos). Lo elegido a mano sigue mandando.
 */
export function filasGrilla(
  lineas: readonly LineaCoberturaApi[],
  calc: ReadonlyMap<string, LineaCalculada>,
  n: number,
  opciones: { genero: GrupoCobertura | null; incluirPosibles: boolean; abierto?: (clave: string, porDefecto: boolean) => boolean; abrirPorDefecto?: boolean }
): FilaGrilla[] {
  if (lineas.length === 0) return [];
  const { genero, incluirPosibles } = opciones;
  const porDefecto = opciones.abrirPorDefecto ?? lineas.length <= LINEAS_PARA_ABRIR;
  const abierto = opciones.abierto ?? ((_: string, d: boolean) => d);
  const filas: FilaGrilla[] = [filaAgregada("total", "total", genero === null ? "Total" : `Total ${etiquetaGrupo(genero)}`, lineas, calc, n, incluirPosibles)];
  const porVenta = (a: LineaCoberturaApi, b: LineaCoberturaApi) => ventaDe(b) - ventaDe(a) || a.titulo.localeCompare(b.titulo, "es") || a.lamina_id.localeCompare(b.lamina_id);
  for (const g of GRUPOS_COBERTURA) {
    const delGrupo = lineas.filter((l) => l.grupo === g.id);
    if (delGrupo.length === 0) continue;
    if (genero === null) filas.push(filaAgregada(`g:${g.id}`, "grupo", g.label, delGrupo, calc, n, incluirPosibles));
    const mundos = new Map<string, LineaCoberturaApi[]>();
    for (const l of delGrupo) {
      const k = claveMundo(l);
      const lista = mundos.get(k);
      if (lista) lista.push(l);
      else mundos.set(k, [l]);
    }
    const subtotales = [...mundos.entries()].map(([k, ls]) => ({ k, ls, venta: sumar(ls.map(ventaDe)), orden: ls[0].subgenero_orden ?? 0 }));
    subtotales.sort((a, b) => (g.id === "infantil" ? a.orden - b.orden : 0) || b.venta - a.venta || rotuloMundo(a.ls[0]).localeCompare(rotuloMundo(b.ls[0]), "es"));
    for (const s of subtotales) {
      const clave = claveSubtotal(g.id, s.k);
      const fila = filaAgregada(clave, "subtotal", rotuloMundo(s.ls[0]), s.ls, calc, n, incluirPosibles);
      fila.abierto = abierto(clave, porDefecto);
      filas.push(fila);
      if (fila.abierto) for (const l of [...s.ls].sort(porVenta)) filas.push(filaLinea(l, calc, n, incluirPosibles));
    }
  }
  return filas;
}

// ─── Enlaces por rol (§4.1 y §4.4) ───

/** La lámina en la Mesa (`leerFiltrosUrl` de la Mesa entiende `grupo` y `lamina`; el año solo si no es el que la Mesa abre por defecto). */
export function enlaceMesa(l: Pick<LineaCoberturaApi, "grupo" | "lamina_id">, api: Pick<CoberturaApi, "anio" | "anio_origen">): string {
  const q = new URLSearchParams();
  if (api.anio_origen !== "derivado") q.set("anio", String(api.anio));
  q.set("grupo", l.grupo);
  q.set("lamina", l.lamina_id);
  return `/planificacion/mesa?${q.toString()}`;
}

export type EnlaceFlujo = {
  href: string;
  rotulo: string;
  /** Lleva `llegadas=` (abre la sección de llegadas de su único GML). */
  conLlegadas: boolean;
  /** Excepción de la 297: línea de GM ajeno para quien solo ve las llegadas de sus GM. */
  excepcion: boolean;
};

/**
 * Destino en el Flujo (contrato de URL por id de UX 3, armado con `consultaFlujo`): con un GML, su género, mundo y línea y `llegadas=linea:<gml>`;
 * con varios, el Flujo filtrado por género (y mundo si la lámina tiene uno). Excepción de la decisión 297 (`veSoloSusGmEnLlegadas`): con una línea
 * de GM ajeno, sin `llegadas=` y con el rótulo que lo explica. Para quien puede tener GM, una línea ajena abre en «Todas» (`mio=0`): si no, el
 * Flujo abriría en «Mis líneas» y la escondería. 08j §5.5: con «Incluir compras sin OC» apagado en Inicio, el Flujo abre también apagado (`sin_oc=0`).
 */
export function enlaceFlujo(l: Pick<LineaCoberturaApi, "gml" | "mundo_id" | "mia">, rol: Rol, incluyeSinOc = true): EnlaceFlujo {
  const ajena = !l.mia;
  const excepcion = veSoloSusGmEnLlegadas(rol) && ajena;
  const rotulo = excepcion ? "Ver en el Flujo (las llegadas las ve su responsable)" : "Ver llegadas en el Flujo";
  const mio = puedeSerResponsableGm(rol) && ajena ? false : null;
  if (l.gml.length === 0) return { href: incluyeSinOc ? "/compras/flujo" : "/compras/flujo?sin_oc=0", rotulo, conLlegadas: false, excepcion };
  const g = l.gml[0];
  const uno = l.gml.length === 1;
  const llegadas = uno && !excepcion ? `linea:${g.id}` : null;
  const q = consultaFlujo({
    ...PARAMETROS_FLUJO_VACIOS,
    mio,
    genero: g.genero_id,
    mundo: uno ? g.mundo_id : l.mundo_id,
    linea: uno ? g.linea_id : null,
    llegadas,
    incluyeSinOc,
  });
  return { href: q === "" ? "/compras/flujo" : `/compras/flujo?${q}`, rotulo, conLlegadas: llegadas !== null, excepcion };
}

/** ¿El título de la línea abre la Mesa? Quien puede abrirla (admin, planner y gerente); el comprador va al Flujo. */
export const tituloAbreMesa = (rol: Rol): boolean => puedeVerRuta(rol, "/planificacion/mesa");

// ─── Por agrupación de marca y sus cruces (ficha 16c §4 y §12) ───

/** Valor del parámetro `cruce` de la URL (sin cruce no se escribe). */
export type CruceUrl = "genero" | "comprador";
/** Las tres opciones del selector «Cruzar con»: «—» (`ninguno`), «Género» y «Comprador». */
export type CruceVista = "ninguno" | CruceUrl;

/**
 * Opciones del selector «Cruzar con» (R-A11): sin agrupaciones (sin proyección del Flujo, R-A7) no hay selector; «Comprador» solo si la tarjeta
 * «Desempeño por comprador» se muestra (algún comprador con líneas en el alcance, decisión 478).
 */
export function opcionesCruce(hayAgrupaciones: boolean, hayCompradores: boolean): CruceVista[] {
  if (!hayAgrupaciones) return [];
  return hayCompradores ? ["ninguno", "genero", "comprador"] : ["ninguno", "genero"];
}

/** El cruce que rige: el de la URL si está entre las opciones; si no (o sin URL), «—». */
export function cruceVigente(cruce: CruceUrl | null, opciones: readonly CruceVista[]): CruceVista {
  return cruce !== null && opciones.includes(cruce) ? cruce : "ninguno";
}

/** Encabezado de la primera columna: «Agrupación», «Agrupación › Género» o «Agrupación › Comprador». */
export function columnaAgrupacion(cruce: CruceVista): string {
  return cruce === "genero" ? "Agrupación › Género" : cruce === "comprador" ? "Agrupación › Comprador" : "Agrupación";
}

/** Rótulo de la lista de subfilas en el celular: «Por género» o «Por comprador». */
export const rotuloCruce = (cruce: CruceUrl): string => (cruce === "genero" ? "Por género" : "Por comprador");

/**
 * Chip de la tarjeta (16c §4): las agrupaciones visibles, sin «Todas» («5 agrupaciones»); con cruce, además los géneros o los compradores que
 * aparecen en alguna subfila, sin contar «Sin responsable» («5 agrupaciones · 3 géneros», «5 agrupaciones · 4 compradores»).
 */
export function textoConteoAgrupaciones(filas: readonly FilaAgrupacion[], cruce: CruceVista): string {
  const c = conteoAgrupaciones(filas);
  const base = contar(c.agrupaciones, "agrupación", "agrupaciones");
  if (cruce === "genero") return `${base} · ${contar(c.generos, "género", "géneros")}`;
  if (cruce === "comprador") return `${base} · ${contar(c.compradores, "comprador", "compradores")}`;
  return base;
}

/** «12.3% de la venta» bajo el nombre de cada agrupación (I1); «< 0.1% de la venta» si es menor; `null` si «Todas» no tiene venta. */
export function textoPctVentaAgrupacion(x: number | null): string | null {
  if (x === null) return null;
  if (x > 0 && x < 0.1) return `< ${porcentaje(0.1)}% de la venta`;
  return `${porcentaje(x)}% de la venta`;
}

/**
 * Una fila de la tarjeta por agrupación, lista para `TablaCobertura` (la misma forma de `FilaTablaCobertura`, sin depender de React):
 * «Todas» `nivel: "total"`; cada agrupación sin `nivel` y con su «% de la venta» en `extra`; cada subfila `nivel: "sub"` con la `clave` de su
 * agrupación en `padre` (claves `a:todas`, `a:<id>` y `${padre}|${sub}`, únicas aunque un comprador se repita bajo varias agrupaciones, M3).
 */
export type FilaAgrupacionVista = { clave: string; nombre: string; f: FilaIndicador; extra?: string; nivel?: "total" | "sub"; padre?: string };

export function filasTablaAgrupacion(r: { todas: FilaIndicador; filas: readonly FilaAgrupacion[] }): FilaAgrupacionVista[] {
  const filas: FilaAgrupacionVista[] = [{ clave: CLAVE_TODAS_AGRUPACIONES, nombre: NOMBRE_TODAS_AGRUPACIONES, f: r.todas, nivel: "total" }];
  for (const a of r.filas) {
    const extra = textoPctVentaAgrupacion(pctVentaAgrupacion(a.f, r.todas));
    filas.push({ clave: a.clave, nombre: a.nombre, f: a.f, ...(extra !== null ? { extra } : {}) });
    for (const s of a.sub) filas.push({ clave: s.clave, nombre: s.nombre, f: s.f, nivel: "sub", padre: a.clave });
  }
  return filas;
}

/** Líneas del alcance cuya venta se repartió con el peso de su grupo (pasos 4 a 7 de §2.2; I3): una nota bajo la tabla, no un aviso por línea. */
export function lineasConRepartoDeGrupo(lineas: readonly Pick<LineaCoberturaApi, "lamina_id">[], reparto: readonly string[] | undefined): number {
  if (!reparto || reparto.length === 0) return 0;
  const ids = new Set(reparto);
  return lineas.filter((l) => ids.has(l.lamina_id)).length;
}

/** La nota de reparto (16c §4), en singular o plural; `null` sin líneas así. */
export function notaRepartoDeGrupo(n: number): string | null {
  if (n <= 0) return null;
  const sujeto = n === 1 ? "1 línea no tiene" : `${n} líneas no tienen`;
  return `${sujeto} venta proyectada por agrupación: su venta se repartió con el peso de su mundo o de su género, o, sin eso, con su stock y sus llegadas.`;
}

// ─── Línea de descuadre de la cabecera de Inicio (UX 8, §3.3; decisión 494 propuesta) ───

/**
 * Cómo se llaman las líneas en los extremos del IMI. Javier, 2026-12-13: «fuera de rangos aceptables» (antes se propuso «descuadradas»; otras
 * alternativas: «por ajustar»). `plural` va tras «de tus líneas»; `singular`, tras «Ninguna de tus líneas está».
 */
export const PALABRA_DESCUADRE = { plural: "fuera de rangos aceptables", singular: "fuera de rangos aceptables" } as const;

/** El resumen fijo de la cabecera: líneas en quiebre y en exceso (∞ incluido) sobre las que tienen IMI en `meses[0]`. */
export type ResumenDescuadre = {
  /** 0 a 100, sin redondear. */
  pct: number;
  quiebre: number;
  exceso: number;
  /** Líneas con IMI en el mes (el denominador; las «—» quedan fuera). */
  lineas: number;
  /** El mes del cálculo (`meses[0]`). */
  mes: string;
  banda_quiebre: number;
  banda_max: number;
};

/**
 * «Tus líneas» (§3.3, pregunta 5): el comprador cuenta solo las suyas (`mia`); admin, planner y gerente, todas (aunque el gerente con
 * combinaciones abra la grilla en «Mis GM»). La regla vive en `cuentaSoloSusLineasEnInicio` (roles.ts).
 */
export function lineasDeDescuadre(rol: Rol, lineas: readonly LineaCoberturaApi[]): LineaCoberturaApi[] {
  return cuentaSoloSusLineasEnInicio(rol) ? lineas.filter((l) => l.mia) : [...lineas];
}

/** El resumen sobre líneas ya calculadas, con el IMI del índice `i`; `null` si ninguna tiene IMI (no hay porcentaje sin dato). */
export function resumenDeCalculadas(calculadas: readonly LineaCalculada[], i: number, p: Banda, mes: string): ResumenDescuadre | null {
  const t = indicador(calculadas, i, p).total;
  if (t.lineas === 0) return null;
  const { quiebre, exceso } = t.conteo;
  return { pct: (100 * (quiebre + exceso)) / t.lineas, quiebre, exceso, lineas: t.lineas, mes, banda_quiebre: p.banda_quiebre, banda_max: p.banda_max };
}

/**
 * El resumen de la cabecera: mes = `meses[0]` (el que la tarjeta destaca al abrir), llegadas = el defecto de `parametros.llegadas`, sin seguir
 * `?mes=`, «Mis GM/Todas», filtros ni el interruptor. `null` (no se pinta) con `estado` ≠ `"ok"`, sin proyección, sin meses o sin líneas con IMI.
 */
export function resumenDescuadre(api: CoberturaApi, rol: Rol): ResumenDescuadre | null {
  if (api.estado !== "ok" || api.proyeccion === null || api.meses.length === 0) return null;
  const incluirPosibles = api.parametros.llegadas === "firmes_y_posibles";
  const calculadas = lineasDeDescuadre(rol, api.lineas).map((l) => calcularLinea(l, api.meses, api.anio, api.parametros, incluirPosibles));
  return resumenDeCalculadas(calculadas, 0, api.parametros, api.meses[0]);
}

/**
 * La cifra de la frase: entero redondeado («el 23%»); `0 < X < 1` → «menos del 1%»; `99 < X < 100` → «más del 99%»; `X = 0` → `null` (la frase
 * pasa a «Ninguna de tus líneas está …»). Nunca un «0%».
 */
export function cifraDescuadre(pct: number): { antes: string; cifra: string } | null {
  if (pct <= 0) return null;
  if (pct < 1) return { antes: "", cifra: "menos del 1%" };
  if (pct > 99 && pct < 100) return { antes: "", cifra: "más del 99%" };
  return { antes: "el ", cifra: `${Math.round(pct)}%` };
}

/** La frase entera en texto plano (la pantalla pone en negrita la cifra y la palabra). */
export function textoDescuadre(pct: number): string {
  const c = cifraDescuadre(pct);
  if (c === null) return `Ninguna de tus líneas está ${PALABRA_DESCUADRE.singular}`;
  return `Tienes ${c.antes}${c.cifra} de tus líneas ${PALABRA_DESCUADRE.plural}`;
}

/** El desglose: «N con poco stock (IMI < 2) · M con exceso (IMI > 8), de T con IMI al cierre de dic-26». */
export function desgloseDescuadre(r: ResumenDescuadre): string {
  return `${unidades(r.quiebre)} con poco stock (IMI < ${r.banda_quiebre}) · ${unidades(r.exceso)} con exceso (IMI > ${r.banda_max}), de ${unidades(r.lineas)} con IMI al cierre de ${mesPantalla(r.mes)}`;
}

// ─── «Ver cobertura»: la grilla filtrada en Quiebre y Exceso (UX 9 §4.5, decisión 496) ───

/** Las bandas que forman el porcentaje del saludo. */
export const BANDAS_DESCUADRE: readonly BandaImi[] = ["quiebre", "exceso"];

/** El `id` del `<h2>` de la sección de cobertura (también en el esqueleto). */
export const ID_TITULO_COBERTURA = "titulo-cobertura";

/**
 * El ancla de «Ver cobertura» (QA de UX 9): el `<h3>` «Cobertura por línea», justo sobre los filtros y las casillas de banda. Si bajara al `<h2>`
 * de la sección, lo visible serían la intro y el indicador, y las casillas marcadas y el Total quedarían ~1 200 px más abajo.
 */
export const ID_GRILLA_COBERTURA = "cobertura-por-linea";

/**
 * Lo que «Ver cobertura» cambia en la URL de Inicio: `banda=quiebre,exceso`, sin género, mundo ni búsqueda, y el `mio` que iguala el universo del
 * saludo (gerente `mio=0`, «Todas», porque su porcentaje cuenta todas las líneas; comprador sin `mio`, «Mis GM»; admin y planner sin `mio`).
 * `mes` y `cruce` no se tocan: no cambian qué líneas se ven.
 */
export function cambiosVerCobertura(rol: Rol): CambiosUrl {
  const gerente = puedeSerResponsableGm(rol) && !cuentaSoloSusLineasEnInicio(rol);
  return { genero: null, mundo: null, q: null, banda: valorBandas(BANDAS_DESCUADRE), mio: gerente ? "0" : null };
}

/** El `href` completo de «Ver cobertura» (abre ya filtrado en otra pestaña): `/?banda=quiebre%2Cexceso[&mio=0]#cobertura-por-linea`. */
export function enlaceVerCobertura(rol: Rol): string {
  const q = consultaCon("", cambiosVerCobertura(rol));
  return `/${q === "" ? "" : `?${q}`}#${ID_GRILLA_COBERTURA}`;
}
