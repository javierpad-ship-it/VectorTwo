import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/database.types";

/**
 * Lecturas compartidas del árbol (solo servidor). PostgREST corta en 1000
 * filas por defecto, así que todo lo que pueda crecer se lee con `range()` en
 * bucle hasta que una página venga corta.
 */

export const TAMANO_PAGINA = 1000;

type Pagina<T> = { data: T[] | null; error: PostgrestError | null };

/**
 * Lee todas las filas de una consulta paginando. `pagina(desde, hasta)` debe
 * construir la consulta con un `order` estable y aplicar `range(desde, hasta)`.
 */
export async function leerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<Pagina<T>>
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const todo: T[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const { data, error } = await pagina(desde, desde + TAMANO_PAGINA - 1);
    if (error) return { data: todo, error };
    const filas = data ?? [];
    todo.push(...filas);
    if (filas.length < TAMANO_PAGINA) return { data: todo, error: null };
  }
}

/** Páginas que `leerTodoEnParalelo` pide a la vez (no satura el pool de PostgREST con una lectura grande). */
export const PAGINAS_SIMULTANEAS = 6;

/**
 * Como `leerTodo`, pero sin ir de a una página (QA 07k E2a H2): pide la cuenta (`contar`, un `count: "exact", head: true` con los MISMOS
 * filtros) junto con la primera página; si hay más, pide las demás en tandas de `simultaneas` en paralelo y las une en su orden (el `order`
 * estable de `pagina` se conserva). Si la última página llega llena (entraron filas después de contar), sigue en serie como `leerTodo`.
 * El caso común (una sola página) cuesta una ronda, igual que `leerTodo`.
 */
export async function leerTodoEnParalelo<T>(
  contar: () => PromiseLike<{ count: number | null; error: PostgrestError | null }>,
  pagina: (desde: number, hasta: number) => PromiseLike<Pagina<T>>,
  simultaneas = PAGINAS_SIMULTANEAS
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const [cuenta, primera] = await Promise.all([contar(), pagina(0, TAMANO_PAGINA - 1)]);
  if (primera.error) return { data: [], error: primera.error };
  const todo: T[] = [...(primera.data ?? [])];
  if (todo.length < TAMANO_PAGINA) return { data: todo, error: null };
  if (cuenta.error) return { data: todo, error: cuenta.error };
  const paginas = Math.max(1, Math.ceil((cuenta.count ?? 0) / TAMANO_PAGINA));
  const desdes = Array.from({ length: paginas - 1 }, (_, i) => (i + 1) * TAMANO_PAGINA);
  let ultimaLlena = true;
  for (let i = 0; i < desdes.length; i += Math.max(1, simultaneas)) {
    const tanda = desdes.slice(i, i + Math.max(1, simultaneas));
    const leidas = await Promise.all(tanda.map((desde) => pagina(desde, desde + TAMANO_PAGINA - 1)));
    for (const { data, error } of leidas) {
      if (error) return { data: todo, error };
      const filas = data ?? [];
      todo.push(...filas);
      ultimaLlena = filas.length === TAMANO_PAGINA;
    }
  }
  for (let desde = paginas * TAMANO_PAGINA; ultimaLlena; desde += TAMANO_PAGINA) {
    const { data, error } = await pagina(desde, desde + TAMANO_PAGINA - 1);
    if (error) return { data: todo, error };
    const filas = data ?? [];
    todo.push(...filas);
    ultimaLlena = filas.length === TAMANO_PAGINA;
  }
  return { data: todo, error: null };
}

export type EstadoArbol = {
  generos: Tables<"generos">[];
  mundos: Tables<"mundos">[];
  lineas: Tables<"lineas">[];
  nodos: Tables<"genero_mundo_linea">[];
  equivalencias: Tables<"equivalencias">[];
};

type Db = SupabaseClient<Database>;

export function leerLineas(db: Db) {
  return leerTodo<Tables<"lineas">>((d, h) => db.from("lineas").select("*").order("id").range(d, h));
}

export function leerNodos(db: Db) {
  return leerTodo<Tables<"genero_mundo_linea">>((d, h) =>
    db.from("genero_mundo_linea").select("*").order("id").range(d, h)
  );
}

/**
 * Todas las equivalencias (`select *`). REND 1: con `paginasSimultaneas` pide la cuenta junto con la primera página y las demás de a tantas a la
 * vez (`leerTodoEnParalelo`, como mucho 3); sin la opción, pagina en serie como siempre.
 */
export function leerEquivalencias(db: Db, opciones: { paginasSimultaneas?: number } = {}) {
  const pagina = (d: number, h: number) => db.from("equivalencias").select("*").order("id").range(d, h);
  if (opciones.paginasSimultaneas === undefined) return leerTodo<Tables<"equivalencias">>(pagina);
  return leerTodoEnParalelo<Tables<"equivalencias">>(() => db.from("equivalencias").select("id", { count: "exact", head: true }), pagina, Math.min(3, opciones.paginasSimultaneas));
}

/** Lo que el catálogo de M7 necesita de cada equivalencia (REND 1, §3.1): sin `codigo`, `es_generica` ni las fechas. */
export type EquivalenciaCatalogo = Pick<Tables<"equivalencias">, "id" | "nombre" | "genero_mundo_linea_id" | "agrupacion_estacionalidad_id" | "activo">;

/** Las equivalencias para `cargarCatalogo` (REND 1): solo sus columnas y con 2 páginas a la vez (más de 2 000 filas son 3 páginas). */
export function leerEquivalenciasCatalogo(db: Db) {
  return leerTodoEnParalelo<EquivalenciaCatalogo>(
    () => db.from("equivalencias").select("id", { count: "exact", head: true }),
    (d, h) => db.from("equivalencias").select("id, nombre, genero_mundo_linea_id, agrupacion_estacionalidad_id, activo").order("id").range(d, h),
    2
  );
}

/** Las cinco tablas del árbol, completas (activas e inactivas). REND 1: las equivalencias (más de 2 000 filas), con 2 páginas a la vez. */
export async function cargarEstadoArbol(
  db: Db
): Promise<{ estado: EstadoArbol; error: null } | { estado: null; error: PostgrestError }> {
  const [generos, mundos, lineas, nodos, equivalencias] = await Promise.all([
    db.from("generos").select("*").order("orden").order("nombre"),
    db.from("mundos").select("*").order("orden").order("nombre"),
    leerLineas(db),
    leerNodos(db),
    leerEquivalencias(db, { paginasSimultaneas: 2 }),
  ]);

  const fallo = generos.error ?? mundos.error ?? lineas.error ?? nodos.error ?? equivalencias.error;
  if (fallo) return { estado: null, error: fallo };

  return {
    estado: {
      generos: generos.data ?? [],
      mundos: mundos.data ?? [],
      lineas: lineas.data,
      nodos: nodos.data,
      equivalencias: equivalencias.data,
    },
    error: null,
  };
}
