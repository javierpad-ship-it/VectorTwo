import { aCodigo, normalizarNombre } from "@/lib/arbol/normalizar";
import { similitud } from "@/lib/ventas/sugerir-mapeo";
import { unidadDeMarca } from "./conjuntos/reglas";
import type { MarcaParecidaApi, ModalidadEfectiva } from "./tipos-api";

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
