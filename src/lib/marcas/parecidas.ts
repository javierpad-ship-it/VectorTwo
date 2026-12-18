import { aCodigo, normalizarNombre } from "@/lib/arbol/normalizar";
import { similitud } from "@/lib/ventas/sugerir-mapeo";
import { esMarcaGenerica, unidadDeMarca } from "./conjuntos/reglas";
import type { MarcaExistenteApi, MarcaParecidaApi, ModalidadEfectiva } from "./tipos-api";

/**
 * 08n (§3.3, R12): marcas parecidas a un nombre, para el alta rápida (`POST /api/marcas/alta-rapida`) y para el corrector del importador de
 * compras. PURA y determinista; nunca escribe. `similitud` se IMPORTA de `src/lib/ventas/sugerir-mapeo.ts` (Dice sobre bigramas de `aCodigo`),
 * como `conjuntos/similitud.ts`: aquí no se reimplementa.
 *
 * Señales, de la más fuerte a la más débil (una marca lleva solo la primera que cumple):
 *  - `mismo_codigo`: el código que se derivaría del nombre (`aCodigo`) es el de otra marca con otro nombre (I6). Va siempre primera.
 *  - `contiene`: el nombre sin tildes ni signos es una palabra entera dentro del otro («BRISA» en «BRISA KIDS»), o al revés. Solo con 3 letras o más.
 *  - `similar`: Dice ≥ `UMBRAL_MARCA_PARECIDA` (0,75), o Dice ≥ `UMBRAL_PREFIJO` (0,6) con las primeras `MIN_PREFIJO` (4) letras iguales.
 *    La segunda forma es un desvío de la ficha: R12 pide que «BRISOL» aparezca para «BRISA» y su Dice es 0,67.
 *
 * Orden: `mismo_codigo` primero; después las activas antes que las desactivadas; después por similitud (de mayor a menor) y por nombre. Nunca más
 * de `MAX_MARCAS_PARECIDAS`. La marca que se llama igual (sin contar tildes ni signos) no es una parecida: es la misma (`marca_existente`).
 * `cuenta_como` y `admite_lote` se calculan para los cuatro roles (I5): la unidad de la marca (`unidadDeMarca`) y su modalidad efectiva.
 */

export const UMBRAL_MARCA_PARECIDA = 0.75;
export const UMBRAL_PREFIJO = 0.6;
export const MIN_PREFIJO = 4;
export const MAX_MARCAS_PARECIDAS = 5;
const MIN_CONTIENE = 3;

/** Lo que hace falta saber de cada marca (activas e inactivas: TODAS, para resolver la unidad de un conjunto). */
export type MarcaParaParecidas = {
  id: string;
  nombre: string;
  codigo: string | null;
  activo: boolean;
  agrupacion_marca_id: string;
  conjunto_marca_id: string | null;
  /** `modalidadEfectiva(marca)` de 02b: `null` sin tratamiento especial. */
  modalidad_efectiva: ModalidadEfectiva | null;
};

export type AgrupacionParaParecidas = { id: string; nombre: string };

/** El nombre sin tildes ni signos, sin el corte de 40 caracteres de `aCodigo` (I6): «BRISSA.» y «BRÍSSA» son «BRISSA». */
export function nombreSinSignos(nombre: string): string {
  return normalizarNombre(nombre)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/Ñ/g, "N")
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** `true` si los dos nombres son el mismo: iguales normalizados o iguales sin tildes ni signos. */
export function mismoNombreDeMarca(a: string, b: string): boolean {
  const na = normalizarNombre(a);
  const nb = normalizarNombre(b);
  if (na === "" || nb === "") return false;
  return na === nb || nombreSinSignos(a) === nombreSinSignos(b);
}

const contienePalabra = (largo: string, corto: string) => corto.length >= MIN_CONTIENE && largo !== corto && `_${largo}_`.includes(`_${corto}_`);

const prefijoComun = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** La marca con su agrupación, su cabeza (si cuenta como otra) y si admite un lote, en la forma de la API. */
export function marcaParecidaApi(
  m: MarcaParaParecidas,
  marcas: readonly MarcaParaParecidas[],
  agrupaciones: readonly AgrupacionParaParecidas[],
  extra: Pick<MarcaParecidaApi, "similitud" | "motivo">,
): MarcaParecidaApi {
  const u = unidadDeMarca(m, marcas);
  const unidad = u.unidad_marca_id === m.id ? m : (marcas.find((x) => x.id === u.unidad_marca_id) ?? m);
  return {
    id: m.id,
    nombre: m.nombre,
    codigo: m.codigo ?? "",
    agrupacion: { id: m.agrupacion_marca_id, nombre: agrupaciones.find((a) => a.id === m.agrupacion_marca_id)?.nombre ?? "" },
    activo: m.activo,
    cuenta_como: unidad.id === m.id ? null : unidad.nombre,
    admite_lote: unidad.modalidad_efectiva === "barrido" || unidad.modalidad_efectiva === "mixta",
    ...extra,
  };
}

/** Hasta 5 marcas parecidas a `nombre` (R12). Vacío si el nombre no tiene letras ni números. */
export function buscarMarcasParecidas(
  nombre: string,
  marcas: readonly MarcaParaParecidas[],
  agrupaciones: readonly AgrupacionParaParecidas[],
): MarcaParecidaApi[] {
  const cod = aCodigo(nombre);
  const sinSignos = nombreSinSignos(nombre);
  if (sinSignos === "") return [];
  const candidatas: MarcaParecidaApi[] = [];
  for (const m of marcas) {
    if (mismoNombreDeMarca(m.nombre, nombre)) continue;
    const s = similitud(nombre, m.nombre);
    const otro = nombreSinSignos(m.nombre);
    let motivo: MarcaParecidaApi["motivo"] | null = null;
    if (cod !== "" && m.codigo !== null && m.codigo.toUpperCase() === cod) motivo = "mismo_codigo";
    else if (contienePalabra(otro, sinSignos) || contienePalabra(sinSignos, otro)) motivo = "contiene";
    else if (s >= UMBRAL_MARCA_PARECIDA || (s >= UMBRAL_PREFIJO && prefijoComun(otro, sinSignos) >= MIN_PREFIJO)) motivo = "similar";
    if (motivo === null) continue;
    candidatas.push(marcaParecidaApi(m, marcas, agrupaciones, { similitud: s, motivo }));
  }
  return candidatas
    .sort(
      (a, b) =>
        Number(b.motivo === "mismo_codigo") - Number(a.motivo === "mismo_codigo") ||
        Number(b.activo) - Number(a.activo) ||
        b.similitud - a.similitud ||
        comparar(a.nombre, b.nombre) ||
        comparar(a.id, b.id),
    )
    .slice(0, MAX_MARCAS_PARECIDAS);
}

// ─── Alta rápida (§3.3): la decisión, pura; la ruta solo lee, decide y escribe ───

/** La marca en la forma de `409 marca_existente` y `409 codigo_en_uso`. */
export function marcaExistenteApi(m: MarcaParaParecidas, agrupaciones: readonly AgrupacionParaParecidas[]): MarcaExistenteApi {
  return {
    id: m.id,
    nombre: m.nombre,
    agrupacion: { id: m.agrupacion_marca_id, nombre: agrupaciones.find((a) => a.id === m.agrupacion_marca_id)?.nombre ?? "" },
    activo: m.activo,
  };
}

export const MENSAJE_MARCA_PARECIDA = "Hay marcas parecidas. ¿Es alguna de estas?";
export const MENSAJE_MARCA_CAMBIO = "Otra persona estaba creando marcas. Vuelve a intentarlo.";
export const MENSAJE_SIN_CODIGO = "El nombre de la marca necesita al menos una letra o un número.";

/** «BRISSA ya existe (VALOR): se usará esa.» o, desactivada, que elija otra o pida a un planner que la reactive. */
export function mensajeMarcaExistente(m: MarcaExistenteApi): string {
  return m.activo
    ? `${m.nombre} ya existe (${m.agrupacion.nombre}): se usará esa.`
    : `${m.nombre} existe pero está desactivada. Elige otra marca o pide a un planner que la reactive.`;
}

export function mensajeMarcaGenerica(nombre: string): string {
  return `"${normalizarNombre(nombre)}" no es una marca: elige la marca real. Si de verdad hace falta, la crea un planner en Maestros.`;
}

export function mensajeCodigoEnUso(codigo: string, duena: MarcaExistenteApi | null): string {
  const de = duena ? ` ya es de la marca ${duena.nombre}` : " ya es de otra marca";
  return (
    `El código ${codigo}${de}. Si es la misma, elígela; si es otra marca, cambia el nombre o pide a un planner que la cree en Maestros ` +
    "con otro código."
  );
}

/** La marca dueña de un código (sin distinguir mayúsculas), o `null`. */
export function duenaDelCodigo(codigo: string, marcas: readonly MarcaParaParecidas[]): MarcaParaParecidas | null {
  const c = codigo.toUpperCase();
  return marcas.find((m) => m.codigo !== null && m.codigo.toUpperCase() === c) ?? null;
}

export type DecisionAltaRapida =
  | { tipo: "existente"; marca: MarcaExistenteApi }
  | { tipo: "generica" }
  | { tipo: "sin_codigo" }
  | { tipo: "codigo_en_uso"; marca: MarcaExistenteApi }
  | { tipo: "parecidas"; parecidas: MarcaParecidaApi[] }
  | { tipo: "crear" };

/**
 * Pasos 2 a 5 de §3.3 sobre el estado FRESCO de las marcas (la agrupación ya se comprobó): la misma marca por nombre (normalizado o sin tildes ni
 * signos) → `existente`; un nombre genérico que no existe → `generica`; sin letras ni números → `sin_codigo`; el código derivado es de otra marca
 * → con `confirmar_parecida`, `codigo_en_uso`, y sin él va primera en las parecidas (I6); parecidas sin confirmar → `parecidas`; si no, `crear`.
 */
export function decidirAltaRapida(
  pedido: { nombre: string; codigo: string; confirmar_parecida: boolean },
  marcas: readonly MarcaParaParecidas[],
  agrupaciones: readonly AgrupacionParaParecidas[],
): DecisionAltaRapida {
  const misma =
    marcas.find((m) => normalizarNombre(m.nombre) === normalizarNombre(pedido.nombre)) ??
    marcas.find((m) => mismoNombreDeMarca(m.nombre, pedido.nombre));
  if (misma) return { tipo: "existente", marca: marcaExistenteApi(misma, agrupaciones) };
  if (esMarcaGenerica(pedido.nombre)) return { tipo: "generica" };
  if (pedido.codigo === "") return { tipo: "sin_codigo" };
  const duena = duenaDelCodigo(pedido.codigo, marcas);
  if (duena && pedido.confirmar_parecida) return { tipo: "codigo_en_uso", marca: marcaExistenteApi(duena, agrupaciones) };
  if (!pedido.confirmar_parecida) {
    const parecidas = buscarMarcasParecidas(pedido.nombre, marcas, agrupaciones);
    if (parecidas.length > 0) return { tipo: "parecidas", parecidas };
  }
  return { tipo: "crear" };
}
