import type { EstadoArbol } from "@/lib/arbol/consultas";
import { UMBRAL_LAMINA_PROPIA } from "./esquemas";
import type { DesgloseGmlApi, GrupoPantalla, LaminaPropiaPosibleApi, LaminaResumenApi } from "./tipos-api";

/**
 * Reglas puras de las láminas (ficha 07j, §5.4 y S2). Sin base ni reloj.
 */

/** Códigos de género del maestro por grupo de pantalla (Q10, 2026-12-02). `OTROS` no entra a la mesa. */
export const CODIGOS_HOMBRE: readonly string[] = ["H"];
export const CODIGOS_MUJER: readonly string[] = ["M"];
export const CODIGOS_INFANTIL: readonly string[] = ["JOVENCITOS", "JOVENCITAS", "NINOS", "NINAS", "BEBE"];

export const NOMBRES_GRUPO: Record<GrupoPantalla, string> = { hombre: "Hombre", mujer: "Mujer", infantil: "Infantil" };

/** H → hombre, M → mujer, subgéneros infantiles → infantil; `OTROS` (o desconocido) → `null`. */
export function grupoPantallaDe(codigoGenero: string): GrupoPantalla | null {
  const c = codigoGenero.trim().toUpperCase();
  if (CODIGOS_HOMBRE.includes(c)) return "hombre";
  if (CODIGOS_MUJER.includes(c)) return "mujer";
  if (CODIGOS_INFANTIL.includes(c)) return "infantil";
  return null;
}

/**
 * Cobertura (R10): los GML con venta que no están en ninguna lámina activa (`sinLamina`) y los que están en dos láminas activas a la vez (`enDos`,
 * que el índice único impide; se comprueba igual por si un dato viejo lo trae). Orden por id.
 */
export function coberturaLaminas(
  vinculos: readonly { lamina_id: string; gml_id: string; activo: boolean }[],
  gmlConVenta: ReadonlySet<string>
): { sinLamina: string[]; enDos: string[] } {
  const laminasDe = new Map<string, Set<string>>();
  for (const v of vinculos) {
    if (!v.activo) continue;
    const s = laminasDe.get(v.gml_id) ?? new Set<string>();
    s.add(v.lamina_id);
    laminasDe.set(v.gml_id, s);
  }
  const sinLamina = [...gmlConVenta].filter((g) => !laminasDe.has(g)).sort();
  const enDos = [...laminasDe].filter(([, s]) => s.size > 1).map(([g]) => g).sort();
  return { sinLamina, enDos };
}

/** Orden de la lista (§4.3): volumen de `Y+1` de mayor a menor, «Otras» al final, luego título y id. */
export function ordenarLista(l: readonly LaminaResumenApi[]): LaminaResumenApi[] {
  return [...l].sort(
    (a, b) =>
      Number(a.es_otras) - Number(b.es_otras) ||
      b.orden_volumen - a.orden_volumen ||
      a.titulo.localeCompare(b.titulo, "es") ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * ¿Mezcla mundos? (§5.4.4): una lámina que no es «Otras» con GML propios de más de un mundo. Un GML `mal_clasificado` no cuenta (el mundo de la
 * lámina es el de su destino).
 */
export function mezclaMundos(esOtras: boolean, gml: readonly { rol: "propio" | "mal_clasificado"; mundo_id: string; activo: boolean }[]): boolean {
  if (esOtras) return false;
  return new Set(gml.filter((g) => g.activo && g.rol === "propio").map((g) => g.mundo_id)).size > 1;
}

/** Umbral de los avisos de «Otras» según el grupo (§5.4.2). */
export const umbralOtras = (grupo: GrupoPantalla, u: { adultos: number; infantil: number }): number => (grupo === "infantil" ? u.infantil : u.adultos);

/**
 * Avisos de tamaño (§5.4.2): en una «Otras», los GML que vendieron ≥ umbral en `Y−1` (`otras_gml_grande`); en una lámina propia de un GML, si
 * vendió menos (`lamina_chica`). `ventaAnterior`: venta de tiendas de `Y−1` por GML.
 */
export function avisosTamano(a: { esOtras: boolean; gml: readonly string[]; ventaAnterior: ReadonlyMap<string, number>; umbral: number }): {
  otras_gml_grande: string[];
  lamina_chica: boolean;
} {
  if (a.esOtras) return { otras_gml_grande: a.gml.filter((g) => (a.ventaAnterior.get(g) ?? 0) >= a.umbral).sort(), lamina_chica: false };
  return { otras_gml_grande: [], lamina_chica: a.gml.length === 1 && (a.ventaAnterior.get(a.gml[0]) ?? 0) < a.umbral };
}

/** Filtro de texto (§4.3): título, mundo y nombres de GML, sin mayúsculas ni acentos. */
export function coincideBusqueda(l: Pick<LaminaResumenApi, "titulo" | "mundo" | "gml_nombres">, q: string | undefined): boolean {
  if (!q) return true;
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const aguja = n(q.trim());
  if (!aguja) return true;
  return [l.titulo, l.mundo ?? "", ...l.gml_nombres].some((t) => n(t).includes(aguja));
}

// ─── «Todo GML en una lámina» (regla de Javier, 2026-12-02) ───

export const TITULO_OTRAS = "Otras líneas menores";

/** Un GML del alcance: activo, de un género de la mesa, con venta de tiendas en `Y−1` o `Y` o con filas en la proyección en trabajo del año. */
export type GmlAlcance = { gml_id: string; genero_id: string; venta: number };

/** Lo que hay que hacer para que todo GML del alcance esté en una lámina activa. */
export type PlanOtras = {
  /** «Otras» que no existen y se crean (una por género, sin decisiones). */
  crear: { id: string; genero_id: string; titulo: string }[];
  /** GML sin lámina → la «Otras» de su género (existente o de `crear`). */
  agregar: { gml_id: string; lamina_id: string; venta: number }[];
  /** GML sin lámina cuya «Otras» tiene una aprobación vigente: NO se agregan (la dejarían desactualizada); quedan como error visible. */
  bloqueados: { gml_id: string; lamina_id: string; venta: number }[];
  /**
   * GML cuyo vínculo activo es de una lámina RETIRADA (dato de antes de que retirar desactivara los vínculos, H1 de QA): el índice único
   * `lamina_gml_gml_activo_uniq` rechazaría el insert, así que NUNCA van a `agregar`; se avisan como error junto con `bloqueados`. `lamina_id` = la
   * lámina retirada.
   */
  en_lamina_retirada: { gml_id: string; lamina_id: string; venta: number }[];
};

/**
 * ¿El catálogo de láminas está inicializado? = existe al menos una lámina activa que no es «Otras» (H2 de QA). Sin catálogo (producción hoy: 0
 * láminas, a la espera de «Crear láminas desde Vector2» o del importador) la auto-agregación NO corre: mandaría todos los GML a `{genero}-otras` y
 * después el importador o el creador de láminas los vería «en otra lámina».
 */
export function catalogoInicializado(laminas: readonly { es_otras: boolean; activo: boolean }[]): boolean {
  return laminas.some((l) => l.activo && !l.es_otras);
}

/**
 * Láminas con una aprobación vigente (H5 de QA): por (lámina, año), la última `aprobacion` sin un `retiro` de versión mayor (la misma regla que
 * `mesa_estado_laminas`, I3). Con `anio` (lo que usan E1c y el auto-agregado), solo cuenta la aprobación de ESE año: la de un año cerrado es
 * historia y no bloquea (R-C3, I3 de la revisión). Sin `anio` cuenta cualquier año (solo para diagnóstico).
 */
export function laminasConAprobacionVigente(decisiones: readonly { lamina_id: string; anio: number; version: number; tipo: string }[], anio?: number): Set<string> {
  const porClave = new Map<string, { aprob: number; retiro: number }>();
  for (const d of decisiones) {
    // E1c (I3 de la revisión, R-C3): con `anio`, solo cuenta la aprobación del año de la mesa; la de un año cerrado es historia y no bloquea.
    if (anio !== undefined && d.anio !== anio) continue;
    const k = `${d.lamina_id}|${d.anio}`;
    const x = porClave.get(k) ?? { aprob: 0, retiro: 0 };
    if (d.tipo === "aprobacion") x.aprob = Math.max(x.aprob, d.version);
    if (d.tipo === "retiro") x.retiro = Math.max(x.retiro, d.version);
    porClave.set(k, x);
  }
  const r = new Set<string>();
  for (const [k, x] of porClave) if (x.aprob > 0 && x.retiro < x.aprob) r.add(k.slice(0, k.lastIndexOf("|")));
  return r;
}

/** Slug del código de un género para el id de su «Otras» («H» → «h», «NIÑAS» → «ninas»). */
export function slugCodigo(codigo: string): string {
  return codigo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Id de la «Otras» nueva de un género: `{genero}-otras` como las del prototipo («h-otras»); si ya está tomado (aun inactiva), `-2`, `-3`… */
export function idOtras(codigoGenero: string, ocupados: ReadonlySet<string>): string {
  const raiz = `${slugCodigo(codigoGenero) || "genero"}-otras`;
  if (!ocupados.has(raiz)) return raiz;
  for (let i = 2; ; i++) if (!ocupados.has(`${raiz}-${i}`)) return `${raiz}-${i}`;
}

/**
 * Todo GML del alcance tiene que estar en una lámina activa (regla de Javier, 2026-12-02). Destino: la «Otras líneas menores» activa de su género
 * (la base admite UNA por género, `laminas_otras_activa_uniq`, con `mundo_id` nulo); si no hay, se crea. Un GML con lámina activa no se toca
 * (idempotente: con el plan aplicado, la segunda vuelta sale vacía). Solo géneros de la mesa (`codigoGenero` con grupo de pantalla): `OTROS` no entra.
 * `bloqueadas`: «Otras» con aprobación vigente en cualquier año; agregarles un GML las dejaría `desactualizada`, así que esos GML se informan y no se agregan.
 * Orden estable por id de GML.
 */
export function planOtras(a: {
  alcance: readonly GmlAlcance[];
  conLamina: ReadonlySet<string>;
  laminas: readonly { id: string; genero_id: string; es_otras: boolean; activo: boolean }[];
  codigoGenero: ReadonlyMap<string, string>;
  bloqueadas: ReadonlySet<string>;
  /** GML con vínculo activo hacia una lámina inactiva → esa lámina (van a `en_lamina_retirada`, nunca a `agregar`). */
  enRetirada?: ReadonlyMap<string, string>;
}): PlanOtras {
  const plan: PlanOtras = { crear: [], agregar: [], bloqueados: [], en_lamina_retirada: [] };
  const otrasDe = new Map<string, string>();
  for (const l of [...a.laminas].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))) if (l.activo && l.es_otras && !otrasDe.has(l.genero_id)) otrasDe.set(l.genero_id, l.id);
  const ocupados = new Set(a.laminas.map((l) => l.id));
  const vistos = new Set<string>();
  for (const g of [...a.alcance].sort((x, y) => (x.gml_id < y.gml_id ? -1 : x.gml_id > y.gml_id ? 1 : 0))) {
    if (vistos.has(g.gml_id) || a.conLamina.has(g.gml_id)) continue;
    vistos.add(g.gml_id);
    const codigo = a.codigoGenero.get(g.genero_id);
    if (codigo === undefined || grupoPantallaDe(codigo) === null) continue;
    const retirada = a.enRetirada?.get(g.gml_id);
    if (retirada !== undefined) {
      plan.en_lamina_retirada.push({ gml_id: g.gml_id, lamina_id: retirada, venta: g.venta });
      continue;
    }
    let destino = otrasDe.get(g.genero_id);
    if (destino === undefined) {
      destino = idOtras(codigo, ocupados);
      ocupados.add(destino);
      otrasDe.set(g.genero_id, destino);
      plan.crear.push({ id: destino, genero_id: g.genero_id, titulo: TITULO_OTRAS });
    }
    (a.bloqueadas.has(destino) ? plan.bloqueados : plan.agregar).push({ gml_id: g.gml_id, lamina_id: destino, venta: g.venta });
  }
  return plan;
}

/** GML con venta de tiendas en `Y−1` o `Y` (≠ 0) según los valores de una corrida (`historia` = `[Y−3, Y−2, Y−1, Y]`): la suma de los dos años por GML. */
export function ventaDeValores(valores: readonly { gml_id: string; historia: readonly (number | null)[] }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of valores) {
    const ant = v.historia[2] ?? 0;
    const act = v.historia[3] ?? 0;
    if (ant !== 0 || act !== 0) m.set(v.gml_id, (m.get(v.gml_id) ?? 0) + ant + act);
  }
  return m;
}

/** Lo mismo con la venta del motor recién leída (cubetas `y25` = `Y−1` completo y `A` = `Y` ene–`k'`, solo tiendas tipo Tienda). */
export function ventaDeCubetas(v: ReadonlyMap<string, ReadonlyMap<string, { u: Record<string, number> }>>): Map<string, number> {
  const m = new Map<string, number>();
  for (const [g, porTienda] of v) {
    let total = 0;
    let alguna = false;
    for (const x of porTienda.values()) {
      const ant = x.u.y25 ?? 0;
      const act = x.u.A ?? 0;
      if (ant !== 0 || act !== 0) alguna = true;
      total += ant + act;
    }
    if (alguna) m.set(g, total);
  }
  return m;
}

// ─── E1c · Catálogo de láminas desde Vector2 (ficha «Láminas desde Vector2», §2.1 y §5.1) ───

export { UMBRAL_LAMINA_PROPIA };
/** Topes del catálogo (§6.3): vínculos nuevos por operación y GML por «Otras» (la `0044` admite 1..200 GML por decisión). */
export const MAX_VINCULOS_CATALOGO = 2000;
export const MAX_GML_OTRAS = 200;

/** Marcas fijas al inicio de `laminas.nota` (§2.1): dicen de dónde salió cada lámina. «Deshacer catálogo» solo toca las de `MARCA_CATALOGO`. */
export const MARCA_CATALOGO = "Creada desde Vector2";
export const MARCA_IMPORTACION = "Creada al importar la decisión del prototipo";
export const MARCA_PROPIA = "Lámina propia creada por";
const MAX_NOTA_LAMINA = 300;
const recortarNota = (t: string): string => (t.length <= MAX_NOTA_LAMINA ? t : `${t.slice(0, MAX_NOTA_LAMINA - 1)}…`);

export function notaCatalogo(a: { fecha: string; anio: number; umbral: number; motivo: "anterior" | "crecimiento"; venta: number; kPrima: string }): string {
  return recortarNota(
    a.motivo === "anterior"
      ? `${MARCA_CATALOGO} el ${a.fecha}: vendió ${a.venta} u en tiendas en ${a.anio - 1} (umbral ${a.umbral})`
      : `${MARCA_CATALOGO} el ${a.fecha} por crecimiento en ${a.anio}: ${a.venta} u en ene–${a.kPrima} (umbral ${a.umbral})`
  );
}
export const notaImportacion = (tituloPrototipo: string): string => recortarNota(`${MARCA_IMPORTACION} «${tituloPrototipo}»`);
export const notaPropia = (a: { nombre: string; fecha: string; otras: string }): string => recortarNota(`${MARCA_PROPIA} ${a.nombre} el ${a.fecha}: salió de ${a.otras}`);
export const esDelCatalogo = (nota: string | null): boolean => (nota ?? "").startsWith(MARCA_CATALOGO);

/** Título de la lámina = nombre de la línea en tipo oración, locale `es` («JEAN DENIM» → «Jean denim»). Es una foto: no sigue al maestro. */
export function tituloDeLinea(nombre: string): string {
  const t = nombre.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
  const r = t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
  return (r || "Sin nombre").slice(0, 80);
}

/** Código del mundo para el slug: el código si es corto (≤ 12, da `ri` y no `ropa-interior`); si no, el nombre. */
const slugMundo = (m: { codigo: string; nombre: string }): string => slugCodigo(m.codigo.trim().length <= 12 && slugCodigo(m.codigo) ? m.codigo : m.nombre) || "mundo";

/**
 * Id (slug) de la lámina propia de un GML (§2.1): `h-{mundo}-{linea}`, `m-{mundo}-{linea}`, `i-{subgenero}-{mundo}-{linea}`. ≤ 80 cortando por la
 * línea (dejando sitio para el sufijo). Si el slug ya existe en CUALQUIER lámina (activa o no), `-2`, `-3`… `base` = el slug sin sufijo.
 */
export function slugLamina(a: { codigoGenero: string; mundo: { codigo: string; nombre: string }; linea: { nombre: string } }, ocupados: ReadonlySet<string>): { id: string; base: string } {
  const grupo = grupoPantallaDe(a.codigoGenero);
  const g = slugCodigo(a.codigoGenero) || "genero";
  const prefijo = grupo === "infantil" ? `i-${g}-${slugMundo(a.mundo)}` : `${grupo === "mujer" ? "m" : grupo === "hombre" ? "h" : g}-${slugMundo(a.mundo)}`;
  const linea = slugCodigo(a.linea.nombre) || "linea";
  const armar = (sufijo: string): string => {
    const max = 80 - sufijo.length;
    let id = `${prefijo}-${linea}`;
    if (id.length > max) id = id.slice(0, max).replace(/-+$/g, "");
    return `${id}${sufijo}`;
  };
  const base = armar("");
  if (!ocupados.has(base)) return { id: base, base };
  for (let i = 2; ; i++) {
    const id = armar(`-${i}`);
    if (!ocupados.has(id)) return { id, base };
  }
}

/** Título libre frente a las láminas activas del mismo género y mundo (índice único `upper(titulo)`): « (2)», « (3)»… */
export function tituloLibre(titulo: string, ocupados: ReadonlySet<string>): string {
  const clave = (t: string) => t.toLocaleUpperCase("es");
  if (!ocupados.has(clave(titulo))) return titulo;
  for (let i = 2; ; i++) {
    const s = ` (${i})`;
    const t = `${titulo.slice(0, 80 - s.length)}${s}`;
    if (!ocupados.has(clave(t))) return t;
  }
}

/** Un GML candidato al catálogo (alcance R-C1, con la venta de R-C2 de la corrida vigente). */
export type GmlCatalogo = {
  gml_id: string;
  genero_id: string;
  mundo_id: string;
  /** Nombre «Mundo · Línea» para la pantalla. */
  nombre: string;
  mundo: { codigo: string; nombre: string };
  linea: { nombre: string };
  /** Venta de tiendas del motor en `Y−1` y en `Y` ene–`k'` (historia de la corrida vigente). */
  venta_anterior: number;
  venta_anio: number;
};

export type LaminaCatalogo = { id: string; genero_id: string; mundo_id: string | null; titulo: string; es_otras: boolean; activo: boolean; origen: string; nota: string | null };

export type PropiaPlan = {
  gml_id: string;
  lamina_id: string;
  base: string;
  titulo: string;
  genero_id: string;
  mundo_id: string;
  nombre: string;
  venta_anterior: number;
  venta_anio: number;
  motivo: "anterior" | "crecimiento";
  desde: "sin_lamina" | "otras";
  otras_id: string | null;
  /** Lámina vacía de un intento cortado (clave natural): no se crea, se completa. */
  reutiliza: boolean;
};

export type PlanCatalogo = {
  propias: PropiaPlan[];
  crecimiento: { gml_id: string; nombre: string; id_propuesto: string; venta_anterior: number; venta_anio: number; otras_id: string | null; marcado: boolean }[];
  a_otras: { gml_id: string; nombre: string; genero_id: string; otras_id: string; venta_anterior: number; venta_anio: number; nueva: boolean }[];
  otras_crear: { id: string; genero_id: string; titulo: string }[];
  otras_vacias: string[];
  otras_grandes: { id: string; gml: number }[];
  bloqueados: { gml_id: string; nombre: string; lamina_id: string; motivo: "otras_con_versiones" | "otras_aprobada"; venta_anterior: number }[];
  ya_en_lamina: { gml_id: string; genero_id: string }[];
  fuera_de_mesa: { gml: number; venta_anterior: number };
  slugs_ajustados: { gml_id: string; id: string; base: string }[];
  grupos: Record<GrupoPantalla, { propias_nuevas: number; promovidas: number; por_crecimiento: number; a_otras: number; otras_nuevas: number; ya_en_lamina: number; bloqueados: number }>;
};

const porId = <T extends { gml_id: string }>(a: T, b: T) => (a.gml_id < b.gml_id ? -1 : a.gml_id > b.gml_id ? 1 : 0);
const clavNatural = (genero: string, mundo: string | null, titulo: string) => `${genero}|${mundo ?? ""}|${titulo.toLocaleUpperCase("es")}`;
/** El título sin el sufijo « (n)» que se le pone cuando choca (R-C6): la clave natural de reutilización compara la base. */
export const tituloBase = (titulo: string): string => titulo.replace(/ \(\d+\)$/, "");

/** Lo que reutiliza la clave natural: lámina activa `origen = 'mesa'` que no es «Otras», sin vínculos activos ni versiones (R-C6). */
export function laminasReutilizables(laminas: readonly LaminaCatalogo[], conVinculos: ReadonlySet<string>, conVersiones: ReadonlySet<string>): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of [...laminas].sort((a, b) => (a.id < b.id ? -1 : 1)))
    if (l.activo && !l.es_otras && l.origen === "mesa" && !conVinculos.has(l.id) && !conVersiones.has(l.id)) {
      const k = clavNatural(l.genero_id, l.mundo_id, tituloBase(l.titulo));
      if (!m.has(k)) m.set(k, l.id);
    }
  return m;
}

/**
 * Destino de lámina propia para un GML: reutiliza por clave natural una lámina vacía o reserva un id nuevo con `slugLamina` (y un título libre).
 * Muta `ocupados` y `titulos` (reserva). La usan el catálogo, el importador y «Darle lámina propia» (mismo id para el mismo GML).
 */
export function destinoPropio(
  g: Pick<GmlCatalogo, "genero_id" | "mundo_id" | "mundo" | "linea">,
  codigoGenero: string,
  r: { ocupados: Set<string>; titulos: Set<string>; reutilizables: Map<string, string> }
): { lamina_id: string; base: string; titulo: string; reutiliza: boolean } {
  const titulo0 = tituloDeLinea(g.linea.nombre);
  const k = clavNatural(g.genero_id, g.mundo_id, titulo0);
  const reuso = r.reutilizables.get(k);
  if (reuso !== undefined) {
    r.reutilizables.delete(k);
    return { lamina_id: reuso, base: reuso, titulo: titulo0, reutiliza: true };
  }
  const { id, base } = slugLamina({ codigoGenero, mundo: g.mundo, linea: g.linea }, r.ocupados);
  r.ocupados.add(id);
  // El título es lo que sigue al prefijo «género|mundo|» (puede contener «|»: no se parte por el separador).
  const prefijo = `${g.genero_id}|${g.mundo_id ?? ""}|`;
  const titulo = tituloLibre(titulo0, new Set([...r.titulos].filter((t) => t.startsWith(prefijo)).map((t) => t.slice(prefijo.length))));
  r.titulos.add(clavNatural(g.genero_id, g.mundo_id, titulo));
  return { lamina_id: id, base, titulo, reutiliza: false };
}

/** Títulos activos por (género, mundo) para `destinoPropio`. */
export const titulosActivos = (laminas: readonly LaminaCatalogo[]): Set<string> => new Set(laminas.filter((l) => l.activo).map((l) => clavNatural(l.genero_id, l.mundo_id, l.titulo)));

const grupoVacio = () => ({ propias_nuevas: 0, promovidas: 0, por_crecimiento: 0, a_otras: 0, otras_nuevas: 0, ya_en_lamina: 0, bloqueados: 0 });

/**
 * Plan del catálogo (R-C3 a R-C12), puro y determinista (orden por id de GML). Lámina propia ⇔ venta `Y−1` ≥ umbral, o `Y` ene–`k'` ≥ umbral (por
 * crecimiento, premarcado, salvo los de `excluir`). Desde una «Otras» solo se promueve si NO tiene versiones en `Y`; si las tiene, bloqueado
 * (`otras_aprobada` si está aprobada en `Y`). Sin lámina y bajo el umbral → a la «Otras» de su género (bloqueado si está aprobada en `Y`). Nunca se
 * degrada una lámina propia ni se renombra un id. OTROS (sin grupo de pantalla) queda fuera de la mesa.
 */
export function planCatalogo(a: {
  umbral: number;
  alcance: readonly GmlCatalogo[];
  laminas: readonly LaminaCatalogo[];
  /** Vínculos activos. */
  vinculos: readonly { lamina_id: string; gml_id: string }[];
  codigoGenero: ReadonlyMap<string, string>;
  /** Láminas con alguna versión en `Y`. */
  conVersionesY: ReadonlySet<string>;
  /** Láminas con aprobación vigente en `Y`. */
  aprobadasY: ReadonlySet<string>;
  /** Láminas con versiones en cualquier año (no se reutilizan). */
  conVersiones: ReadonlySet<string>;
  excluir: ReadonlySet<string>;
}): PlanCatalogo {
  const plan: PlanCatalogo = {
    propias: [],
    crecimiento: [],
    a_otras: [],
    otras_crear: [],
    otras_vacias: [],
    otras_grandes: [],
    bloqueados: [],
    ya_en_lamina: [],
    fuera_de_mesa: { gml: 0, venta_anterior: 0 },
    slugs_ajustados: [],
    grupos: { hombre: grupoVacio(), mujer: grupoVacio(), infantil: grupoVacio() },
  };
  const lam = new Map(a.laminas.map((l) => [l.id, l]));
  const activa = (id: string) => lam.get(id)?.activo === true;
  const enLamina = new Map<string, string>();
  const enRetirada = new Set<string>();
  const cuenta = new Map<string, number>();
  for (const v of a.vinculos) {
    if (activa(v.lamina_id)) {
      enLamina.set(v.gml_id, v.lamina_id);
      cuenta.set(v.lamina_id, (cuenta.get(v.lamina_id) ?? 0) + 1);
    } else if (lam.has(v.lamina_id)) enRetirada.add(v.gml_id);
  }
  const otrasDe = new Map<string, string>();
  for (const l of [...a.laminas].sort((x, y) => (x.id < y.id ? -1 : 1))) if (l.activo && l.es_otras && !otrasDe.has(l.genero_id)) otrasDe.set(l.genero_id, l.id);
  const r = {
    ocupados: new Set(a.laminas.map((l) => l.id)),
    titulos: titulosActivos(a.laminas),
    reutilizables: laminasReutilizables(a.laminas, new Set(cuenta.keys()), a.conVersiones),
  };
  const vistos = new Set<string>();
  for (const g of [...a.alcance].sort(porId)) {
    if (vistos.has(g.gml_id)) continue;
    vistos.add(g.gml_id);
    const codigo = a.codigoGenero.get(g.genero_id);
    const grupo = codigo === undefined ? null : grupoPantallaDe(codigo);
    if (codigo === undefined || grupo === null) {
      plan.fuera_de_mesa.gml += 1;
      plan.fuera_de_mesa.venta_anterior += g.venta_anterior;
      continue;
    }
    if (enRetirada.has(g.gml_id) && !enLamina.has(g.gml_id)) continue; // atado a una lámina retirada: lo avisa E1b, el índice único rechazaría el insert
    const cont = plan.grupos[grupo];
    const actual = enLamina.get(g.gml_id);
    const actualL = actual === undefined ? undefined : lam.get(actual);
    if (actualL && !actualL.es_otras) {
      plan.ya_en_lamina.push({ gml_id: g.gml_id, genero_id: g.genero_id });
      cont.ya_en_lamina += 1;
      continue;
    }
    const porAnterior = g.venta_anterior >= a.umbral;
    const crece = !porAnterior && g.venta_anio >= a.umbral;
    const marcado = crece && !a.excluir.has(g.gml_id);
    const grande = porAnterior || marcado;
    const otrasActual = actualL ? actualL.id : null;
    const otrasBloqueada = otrasActual !== null && a.conVersionesY.has(otrasActual);
    if (crece && !otrasBloqueada) {
      // El id propuesto se calcula sin reservar (si se desmarca, no ocupa un id).
      const prop = slugLamina({ codigoGenero: codigo, mundo: g.mundo, linea: g.linea }, r.ocupados).id;
      plan.crecimiento.push({ gml_id: g.gml_id, nombre: g.nombre, id_propuesto: prop, venta_anterior: g.venta_anterior, venta_anio: g.venta_anio, otras_id: otrasActual, marcado });
    }
    if (grande) {
      if (otrasActual !== null && otrasBloqueada) {
        plan.bloqueados.push({ gml_id: g.gml_id, nombre: g.nombre, lamina_id: otrasActual, motivo: a.aprobadasY.has(otrasActual) ? "otras_aprobada" : "otras_con_versiones", venta_anterior: g.venta_anterior });
        cont.bloqueados += 1;
        continue;
      }
      const d = destinoPropio(g, codigo, r);
      if (d.base !== d.lamina_id && !d.reutiliza) plan.slugs_ajustados.push({ gml_id: g.gml_id, id: d.lamina_id, base: d.base });
      plan.propias.push({
        gml_id: g.gml_id,
        lamina_id: d.lamina_id,
        base: d.base,
        titulo: d.titulo,
        genero_id: g.genero_id,
        mundo_id: g.mundo_id,
        nombre: g.nombre,
        venta_anterior: g.venta_anterior,
        venta_anio: g.venta_anio,
        motivo: porAnterior ? "anterior" : "crecimiento",
        desde: otrasActual ? "otras" : "sin_lamina",
        otras_id: otrasActual,
        reutiliza: d.reutiliza,
      });
      if (!porAnterior) cont.por_crecimiento += 1;
      else if (otrasActual) cont.promovidas += 1;
      else cont.propias_nuevas += 1;
      if (otrasActual) cuenta.set(otrasActual, (cuenta.get(otrasActual) ?? 0) - 1);
      continue;
    }
    if (otrasActual !== null) {
      plan.ya_en_lamina.push({ gml_id: g.gml_id, genero_id: g.genero_id });
      cont.ya_en_lamina += 1;
      continue;
    }
    let destino = otrasDe.get(g.genero_id);
    let nueva = false;
    if (destino === undefined) {
      destino = idOtras(codigo, r.ocupados);
      r.ocupados.add(destino);
      otrasDe.set(g.genero_id, destino);
      plan.otras_crear.push({ id: destino, genero_id: g.genero_id, titulo: TITULO_OTRAS });
      cont.otras_nuevas += 1;
      nueva = true;
    } else nueva = plan.otras_crear.some((o) => o.id === destino);
    if (a.aprobadasY.has(destino)) {
      plan.bloqueados.push({ gml_id: g.gml_id, nombre: g.nombre, lamina_id: destino, motivo: "otras_aprobada", venta_anterior: g.venta_anterior });
      cont.bloqueados += 1;
      continue;
    }
    plan.a_otras.push({ gml_id: g.gml_id, nombre: g.nombre, genero_id: g.genero_id, otras_id: destino, venta_anterior: g.venta_anterior, venta_anio: g.venta_anio, nueva });
    cuenta.set(destino, (cuenta.get(destino) ?? 0) + 1);
    cont.a_otras += 1;
  }
  // «Otras» que quedan sin GML tras promover (R-C4) y las que pasarían de 200 (R-C12). Una «Otras» a crear sin GML no se crea.
  // Toda «Otras» activa sin GML y sin versiones en `Y`, no solo las que vacía esta pasada: si un intento anterior se cortó entre sacar los GML y
  // desactivarla, repetir lo completa (R41).
  plan.otras_vacias = a.laminas.filter((l) => l.activo && l.es_otras && (cuenta.get(l.id) ?? 0) <= 0 && !a.conVersionesY.has(l.id)).map((l) => l.id).sort();
  plan.otras_crear = plan.otras_crear.filter((o) => (cuenta.get(o.id) ?? 0) > 0);
  for (const g of Object.values(plan.grupos)) g.otras_nuevas = 0;
  for (const o of plan.otras_crear) {
    const c = a.codigoGenero.get(o.genero_id);
    const gr = c === undefined ? null : grupoPantallaDe(c);
    if (gr) plan.grupos[gr].otras_nuevas += 1;
  }
  plan.otras_grandes = [...cuenta].filter(([id, n]) => n > MAX_GML_OTRAS && (lam.get(id)?.es_otras || plan.otras_crear.some((o) => o.id === id))).map(([id, n]) => ({ id, gml: n })).sort((x, y) => (x.id < y.id ? -1 : 1));
  return plan;
}

/** ¿El plan no cambia nada? (segunda pasada, R40). */
export const planCatalogoVacio = (p: PlanCatalogo): boolean => p.propias.length === 0 && p.a_otras.length === 0 && p.otras_vacias.length === 0;

/**
 * «Deshacer catálogo» (R-C13): las propias activas con `MARCA_CATALOGO` y sin versiones en NINGÚN año vuelven a la «Otras» de su género (se crea si
 * no existe; no se deshace si esa «Otras» está aprobada en `Y`). `pedidas`: solo esas (las demás pedidas salen como `no_es_del_catalogo`).
 */
export function planDeshacer(a: {
  laminas: readonly LaminaCatalogo[];
  vinculos: readonly { id: string; lamina_id: string; gml_id: string }[];
  codigoGenero: ReadonlyMap<string, string>;
  conVersiones: ReadonlySet<string>;
  aprobadasY: ReadonlySet<string>;
  pedidas?: readonly string[];
}): {
  deshacibles: { id: string; titulo: string; gml: { vinculo_id: string; gml_id: string }[]; genero_id: string; otras_destino: string; otras_nueva: boolean }[];
  no_deshacibles: { id: string; motivo: "con_versiones" | "otras_aprobada" | "no_es_del_catalogo" }[];
  otras_crear: { id: string; genero_id: string; titulo: string }[];
} {
  const r = { deshacibles: [] as ReturnType<typeof planDeshacer>["deshacibles"], no_deshacibles: [] as ReturnType<typeof planDeshacer>["no_deshacibles"], otras_crear: [] as { id: string; genero_id: string; titulo: string }[] };
  const ocupados = new Set(a.laminas.map((l) => l.id));
  const otrasDe = new Map<string, string>();
  for (const l of [...a.laminas].sort((x, y) => (x.id < y.id ? -1 : 1))) if (l.activo && l.es_otras && !otrasDe.has(l.genero_id)) otrasDe.set(l.genero_id, l.id);
  const pedidas = a.pedidas ? new Set(a.pedidas) : null;
  const candidatas = [...a.laminas].filter((l) => l.activo && !l.es_otras && (pedidas ? pedidas.has(l.id) : esDelCatalogo(l.nota))).sort((x, y) => (x.id < y.id ? -1 : 1));
  if (pedidas) for (const id of [...pedidas].sort()) if (!candidatas.some((l) => l.id === id)) r.no_deshacibles.push({ id, motivo: "no_es_del_catalogo" });
  for (const l of candidatas) {
    if (!esDelCatalogo(l.nota)) {
      r.no_deshacibles.push({ id: l.id, motivo: "no_es_del_catalogo" });
      continue;
    }
    if (a.conVersiones.has(l.id)) {
      r.no_deshacibles.push({ id: l.id, motivo: "con_versiones" });
      continue;
    }
    let destino = otrasDe.get(l.genero_id);
    let nueva = false;
    if (destino === undefined) {
      const c = a.codigoGenero.get(l.genero_id) ?? "genero";
      destino = idOtras(c, ocupados);
      ocupados.add(destino);
      otrasDe.set(l.genero_id, destino);
      r.otras_crear.push({ id: destino, genero_id: l.genero_id, titulo: TITULO_OTRAS });
      nueva = true;
    } else nueva = r.otras_crear.some((o) => o.id === destino);
    if (a.aprobadasY.has(destino)) {
      r.no_deshacibles.push({ id: l.id, motivo: "otras_aprobada" });
      continue;
    }
    const gml = a.vinculos.filter((v) => v.lamina_id === l.id).map((v) => ({ vinculo_id: v.id, gml_id: v.gml_id })).sort((x, y) => (x.gml_id < y.gml_id ? -1 : 1));
    r.deshacibles.push({ id: l.id, titulo: l.titulo, gml, genero_id: l.genero_id, otras_destino: destino, otras_nueva: nueva });
  }
  r.otras_crear = r.otras_crear.filter((o) => r.deshacibles.some((d) => d.otras_destino === o.id));
  return r;
}

/** Versiones por lámina: con alguna versión en `Y`, con alguna en cualquier año, y aprobadas en `Y`. */
export function versionesPorLamina(decisiones: readonly { lamina_id: string; anio: number; version: number; tipo: string }[], anio: number): {
  conVersionesY: Set<string>;
  conVersiones: Set<string>;
  aprobadasY: Set<string>;
  maxVersionY: Map<string, number>;
} {
  const conVersionesY = new Set<string>();
  const conVersiones = new Set<string>();
  const maxVersionY = new Map<string, number>();
  for (const d of decisiones) {
    conVersiones.add(d.lamina_id);
    if (d.anio === anio) {
      conVersionesY.add(d.lamina_id);
      maxVersionY.set(d.lamina_id, Math.max(maxVersionY.get(d.lamina_id) ?? 0, d.version));
    }
  }
  return { conVersionesY, conVersiones, aprobadasY: laminasConAprobacionVigente(decisiones, anio), maxVersionY };
}

/** Venta de tiendas del motor por GML (R-C2): `[Y−1, Y ene–k']` = Σ `historia[2]` y `historia[3]` sobre las tiendas dadas. */
export function ventaCatalogo(valores: readonly { gml_id: string; tienda_id: string; historia: readonly (number | null)[] }[], tiendas: ReadonlySet<string>): Map<string, [number, number]> {
  const m = new Map<string, [number, number]>();
  for (const v of valores) {
    if (!tiendas.has(v.tienda_id)) continue;
    const x = m.get(v.gml_id) ?? [0, 0];
    x[0] += v.historia[2] ?? 0;
    x[1] += v.historia[3] ?? 0;
    m.set(v.gml_id, x);
  }
  return m;
}

/**
 * Aviso derivado y persistente `ajustes_otra_composicion` (R-P4): la última versión (no retiro) de la lámina en el año guardó ajustes por tienda con
 * un conjunto de GML distinto de la composición activa. Desaparece con la siguiente versión guardada (que lleva la composición de hoy).
 */
export function ajustesOtraComposicion(
  versiones: readonly { version: number; tipo: string; gml_ids: readonly string[]; tiendas: { cierre: Readonly<Record<string, number>>; siguiente: Readonly<Record<string, number>> } }[],
  composicion: readonly string[]
): { version: number; antes: number; ahora: number } | null {
  const ultima = [...versiones].filter((v) => v.tipo !== "retiro").sort((a, b) => b.version - a.version)[0];
  if (!ultima) return null;
  const conAjustes = Object.keys(ultima.tiendas.cierre ?? {}).length + Object.keys(ultima.tiendas.siguiente ?? {}).length > 0;
  if (!conAjustes) return null;
  const a = new Set(ultima.gml_ids);
  const b = new Set(composicion);
  const iguales = a.size === b.size && [...a].every((g) => b.has(g));
  return iguales ? null : { version: ultima.version, antes: a.size, ahora: b.size };
}

// ─── Desglose por GML y «Darle lámina propia» posible (E1c, §4.4, R-P8) ───

/** Si a un GML de la lámina se le puede dar lámina propia y, si no, por qué (la misma regla que aplica `darLaminaPropia`). */
export function laminaPropiaPosible(a: {
  esOtras: boolean;
  soloLectura: boolean;
  gmlActivo: boolean;
  rol: "propio" | "mal_clasificado";
  aprobadaY: boolean;
  idPropuesto: string;
  /** Título propuesto (`tituloDeLinea` del nombre de la línea) y mundo del GML, para «Se crea la lámina {id} («{título}», {mundo})». */
  titulo?: string;
  mundo?: string;
}): LaminaPropiaPosibleApi {
  const motivo: LaminaPropiaPosibleApi["motivo"] = !a.esOtras ? "no_es_otras" : a.soloLectura ? "solo_lectura" : !a.gmlActivo || a.rol !== "propio" ? "gml_inactivo" : a.aprobadaY ? "otras_aprobada" : null;
  return { puede: motivo === null, id_propuesto: a.idPropuesto, titulo: a.titulo ?? "", mundo: a.mundo ?? "", motivo };
}

/** Mayor resto de una fracción de enteros (suman `total`). */
function mayorResto(total: number, pesos: ReadonlyMap<string, number>): Map<string, number> {
  const claves = [...pesos.keys()].sort();
  const suma = claves.reduce((s, k) => s + Math.max(0, pesos.get(k) ?? 0), 0);
  const base = claves.map((k) => (suma > 0 ? (Math.max(0, pesos.get(k) ?? 0) * total) / suma : total / Math.max(1, claves.length)));
  const ent = base.map((x) => Math.floor(x));
  let resto = total - ent.reduce((s, x) => s + x, 0);
  const orden = base.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((x, y) => y.r - x.r || x.i - y.i);
  for (let j = 0; resto > 0 && orden.length > 0; j = (j + 1) % orden.length, resto--) ent[orden[j].i] += 1;
  return new Map(claves.map((k, i) => [k, ent[i]]));
}

/**
 * Desglose por GML (R-P8), puro. `venta` = `[Y−1, Y ene–k']` de la historia de la corrida mostrada sobre las tiendas del motor (la MISMA fuente que el
 * catálogo, R-C2); `claudio_siguiente` = Σ `siguiente` en las tiendas actuales de `Y+1`; `vector2_*` = filas vigentes de `Y+1` (sin aperturas y
 * las aperturas aparte); `parte` = con aprobación vigente sin ajustes posteriores, los pesos de la foto (lo que escribirá E2); si no, en vivo: el
 * final de cada tienda actual (ajuste ?? Claudio) repartido por el Claudio de cada GML en esa tienda (§5.7 paso 2; sin Claudio, partes iguales);
 * `unidades_siguiente` = parte × total de tiendas actuales con mayor resto (suman el total). Orden: venta `Y−1` descendente, luego nombre.
 */
export function desgloseGml(a: {
  gml: readonly { gml_id: string; nombre: string; mundo: string; linea: string; rol: "propio" | "mal_clasificado"; activo: boolean; lamina_propia: LaminaPropiaPosibleApi }[];
  valores: readonly { gml_id: string; tienda_id: string; historia: readonly (number | null)[]; siguiente: number | null }[];
  tiendasMotor: ReadonlySet<string>;
  tiendasSiguiente: readonly string[];
  ajustesSiguiente: Readonly<Record<string, number>>;
  pesosFoto: ReadonlyMap<string, number> | null;
  /** La parte sale de la aprobación vigente (sin ajustes posteriores): con un solo GML la foto no trae pesos, pero la parte (1) es la aprobada. */
  origenFoto?: boolean;
  totalTiendas: number;
  vector2: ReadonlyMap<string, { siguiente: number; aperturas: number }> | null;
}): DesgloseGmlApi[] {
  const ids = [...new Set(a.gml.map((g) => g.gml_id))].sort();
  const venta = ventaCatalogo(a.valores, a.tiendasMotor);
  const conHistoria = new Set(a.valores.filter((v) => a.tiendasMotor.has(v.tienda_id)).map((v) => v.gml_id));
  const sig = new Set(a.tiendasSiguiente);
  const claudioGt = new Map<string, Map<string, number>>();
  const claudio = new Map<string, number>();
  const conClaudio = new Set<string>();
  for (const v of a.valores) {
    if (!sig.has(v.tienda_id) || v.siguiente === null) continue;
    conClaudio.add(v.gml_id);
    claudio.set(v.gml_id, (claudio.get(v.gml_id) ?? 0) + v.siguiente);
    const t = claudioGt.get(v.tienda_id) ?? new Map<string, number>();
    t.set(v.gml_id, (t.get(v.gml_id) ?? 0) + v.siguiente);
    claudioGt.set(v.tienda_id, t);
  }
  let pesos: Map<string, number>;
  let origen: "foto" | "vivo";
  if (a.pesosFoto && ids.some((g) => (a.pesosFoto?.get(g) ?? 0) > 0)) {
    pesos = new Map(ids.map((g) => [g, Math.max(0, a.pesosFoto?.get(g) ?? 0)]));
    origen = "foto";
  } else {
    origen = a.origenFoto === true && ids.length <= 1 ? "foto" : "vivo";
    pesos = new Map(ids.map((g) => [g, 0]));
    for (const t of a.tiendasSiguiente) {
      const porG = claudioGt.get(t) ?? new Map<string, number>();
      const lam = ids.reduce((s, g) => s + Math.max(0, porG.get(g) ?? 0), 0);
      const fin = Object.prototype.hasOwnProperty.call(a.ajustesSiguiente, t) ? a.ajustesSiguiente[t] : lam;
      if (fin <= 0) continue;
      for (const g of ids) pesos.set(g, (pesos.get(g) ?? 0) + (lam > 0 ? (fin * Math.max(0, porG.get(g) ?? 0)) / lam : fin / ids.length));
    }
  }
  const sumaP = [...pesos.values()].reduce((s, x) => s + x, 0);
  const parte = new Map(ids.map((g) => [g, sumaP > 0 ? (pesos.get(g) ?? 0) / sumaP : 1 / Math.max(1, ids.length)]));
  const unidades = mayorResto(Math.max(0, Math.round(a.totalTiendas)), parte);
  return a.gml
    .map((g) => {
      const v = venta.get(g.gml_id);
      const v2 = a.vector2 ? a.vector2.get(g.gml_id) : undefined;
      return {
        gml_id: g.gml_id,
        nombre: g.nombre,
        mundo: g.mundo,
        linea: g.linea,
        rol: g.rol,
        activo: g.activo,
        venta: conHistoria.has(g.gml_id) ? ([v?.[0] ?? 0, v?.[1] ?? 0] as [number, number]) : ([null, null] as [null, null]),
        claudio_siguiente: conClaudio.has(g.gml_id) ? Math.round(claudio.get(g.gml_id) ?? 0) : null,
        vector2_siguiente: a.vector2 ? (v2?.siguiente ?? 0) : null,
        vector2_aperturas: a.vector2 ? (v2?.aperturas ?? 0) : null,
        parte: Math.round((parte.get(g.gml_id) ?? 0) * 1_000_000) / 1_000_000,
        unidades_siguiente: unidades.get(g.gml_id) ?? 0,
        parte_origen: origen,
        lamina_propia: g.lamina_propia,
      };
    })
    .sort((x, y) => (y.venta[0] ?? -1) - (x.venta[0] ?? -1) || x.nombre.localeCompare(y.nombre, "es") || (x.gml_id < y.gml_id ? -1 : 1));
}


/** GML del árbol con lo que necesitan el slug y la pantalla: nombre «Mundo · Línea», mundo (código y nombre) y línea. */
export function gmlDelArbol(arbol: EstadoArbol): Map<string, Omit<GmlCatalogo, "venta_anterior" | "venta_anio"> & { activo: boolean; linea_id: string }> {
  const mundos = new Map(arbol.mundos.map((m) => [m.id, m]));
  const lineas = new Map(arbol.lineas.map((l) => [l.id, l]));
  const m = new Map<string, Omit<GmlCatalogo, "venta_anterior" | "venta_anio"> & { activo: boolean; linea_id: string }>();
  for (const n of arbol.nodos) {
    const mu = mundos.get(n.mundo_id);
    const li = lineas.get(n.linea_id);
    const mundo = { codigo: mu?.codigo ?? "", nombre: mu?.nombre ?? "" };
    const linea = { nombre: li?.nombre ?? "" };
    m.set(n.id, { gml_id: n.id, genero_id: n.genero_id, mundo_id: n.mundo_id, nombre: `${mundo.nombre || mundo.codigo} · ${linea.nombre}`, mundo, linea, activo: n.activo, linea_id: n.linea_id });
  }
  return m;
}

