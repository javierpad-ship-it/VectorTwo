import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { transicion } from "./reglas";
import type { EstadoCompra } from "./tipos";
import type { CompraApi } from "./tipos-api";

/**
 * Permisos de las compras (ficha 08, §5.10, decisión 28 y sección «Guards»). Pura.
 *
 * Decisión 28: NO hay propiedad. Cualquier usuario con escritura edita, recibe o cancela CUALQUIER compra: `puede` mira el ESTADO de
 * la compra y el ROL de quien pregunta, nunca quién la creó (no existe `403 no_es_tuya`). Quién tiene escritura depende de la fase:
 *  - M8 (`0.13.0` y `0.13.1`): solo `admin` y `planner` (la ruta usa `requirePlanner`); el comprador solo lee, salvo lo que abrió
 *    08g: crear compras (borrador) y editar SUS borradores (`puedeEditarCompra`, D-08g-1).
 *  - M9a: también el comprador (`requireUser`), salvo aplicar reparto, carga inicial y desactivar proveedores (siempre planner).
 * El guard de la ruta sigue siendo la barrera real; `puede` sirve para que la pantalla oculte lo que daría `403` o `409`.
 */

export type FaseEscritura = "m8" | "m9a";

/** `true` si el rol puede escribir compras en esa fase. */
export function puedeEscribirCompras(rol: Rol, fase: FaseEscritura = "m8"): boolean {
  if (puedeEditarMaestros(rol)) return true;
  return fase === "m9a";
}

/** Aplicar reparto, carga inicial, parámetros y desactivar proveedores: siempre planner, gerente de compras o admin (`puedeEditarMaestros`). */
export const esPlanner = (rol: Rol): boolean => puedeEditarMaestros(rol);

/**
 * `POST /api/compras/importar` (decisión de Javier, 2026-11-04): el importador normal (`carga_inicial = false`: compras en borrador, origen
 * `comprador`) lo usan los tres roles; la CARGA INICIAL (`carga_inicial = true`: compras ya hechas, confirmadas, con recibidas) sigue siendo
 * solo de planner y admin. No depende de la fase: es independiente del resto de escrituras de compras (que siguen con `puedeEscribirCompras`).
 */
export function puedeImportar(rol: Rol, cargaInicial: boolean): boolean {
  return cargaInicial ? esPlanner(rol) : true;
}

/** Mensaje de `403` de `POST /api/compras/importar` cuando `puedeImportar` da `false` (hoy solo: comprador con carga inicial). */
export const MENSAJE_IMPORTAR_SIN_PERMISO = "La carga inicial de compras ya hechas solo la hacen el planner, el gerente de compras o el administrador.";

/** Funciones de escritura que ya existen: en `0.13.0` solo recibir y cancelar (editar, confirmar y reparto llegan en `0.13.1`). */
export type FuncionesDisponibles = { editar: boolean; confirmar: boolean; aplicar_reparto: boolean };
export const FUNCIONES_DISPONIBLES_0_13_0: FuncionesDisponibles = { editar: false, confirmar: false, aplicar_reparto: false };
export const FUNCIONES_DISPONIBLES_0_13_1: FuncionesDisponibles = { editar: true, confirmar: true, aplicar_reparto: true };

/**
 * Captura manual (08g §3.1, D-08g-1): quién edita la cabecera y las líneas de una compra. Una `cancelada` nadie; admin y planner, cualquier
 * otra (con motivo si no es borrador: lo exige el servicio); el comprador, SOLO sus propios borradores (`compras.perfil_id = yo`, extensión
 * de la decisión 109). El servicio lo comprueba con esta función y la función SQL otra vez bajo candado (`restringido`).
 */
export function puedeEditarCompra(rol: Rol, compra: { estado: EstadoCompra; perfil_id?: string | null }, perfilId: string | null | undefined): boolean {
  if (compra.estado === "cancelada") return false;
  if (esPlanner(rol)) return true;
  return compra.estado === "borrador" && perfilId !== null && perfilId !== undefined && (compra.perfil_id ?? null) === perfilId;
}

/** Confirmar una compra (borrador → confirmada): solo planner o admin (08g §3.1; la ruta usa `requirePlanner`). */
export const puedeConfirmarCompra = (rol: Rol): boolean => esPlanner(rol);

/**
 * Qué puede hacer `usuario` sobre una compra (`CompraApi.puede`): el estado manda (`transicion`) y el rol y la fase lo limitan.
 *  - `editar` (desde `0.13.1`): en M8, `puedeEditarCompra` (admin y planner cualquiera no cancelada; el comprador, sus borradores: hace
 *    falta `compra.perfil_id` y `usuario.id`); en M9a, cualquiera con escritura.
 *  - `confirmar` (desde `0.13.1`): solo planner o admin, y un borrador con líneas.
 *  - `aplicar_reparto` solo si la compra está `confirmada` (hay entregas por repartir) y el rol es planner o admin.
 */
export function puede(
  compra: { estado: EstadoCompra; cancelada_at: string | null; unidades_recibidas?: number; lineas_activas?: number; perfil_id?: string | null },
  usuario: { rol: Rol; id?: string | null },
  opciones: { fase?: FaseEscritura; disponibles?: FuncionesDisponibles } = {},
): CompraApi["puede"] {
  const fase = opciones.fase ?? "m8";
  const escribe = puedeEscribirCompras(usuario.rol, fase);
  const disp = opciones.disponibles ?? FUNCIONES_DISPONIBLES_0_13_0;
  const ctx = { lineas_activas: compra.lineas_activas ?? 1, unidades_recibidas: compra.unidades_recibidas ?? 0 };
  const admite = (accion: Parameters<typeof transicion>[1]) => transicion(compra, accion, ctx).ok;
  const edita = fase === "m9a" ? escribe : puedeEditarCompra(usuario.rol, compra, usuario.id);
  return {
    editar: edita && disp.editar && admite("editar"),
    confirmar: puedeConfirmarCompra(usuario.rol) && disp.confirmar && admite("confirmar"),
    recibir: escribe && admite("recibir"),
    cancelar: escribe && admite("cancelar"),
    aplicar_reparto: esPlanner(usuario.rol) && disp.aplicar_reparto && compra.estado === "confirmada",
  };
}

// ─── «Mis líneas»: un filtro, nunca un permiso ───

export type CombinacionGeneroMundo = { genero_id: string; mundo_id: string };
export type NodoGeneroMundo = { genero_id: string; mundo_id: string };

const clave = (c: CombinacionGeneroMundo) => `${c.genero_id}|${c.mundo_id}`;

/**
 * Una línea es mía si su GML pertenece a una combinación género × mundo de la que soy responsable (M1b); un lote (sin GML propio) es
 * mío si alguno de los GML de su reparto lo es. `nodos` traduce `genero_mundo_linea_id` → género y mundo.
 */
export function lineaEsMia(
  linea: { genero_mundo_linea_id: string | null; reparto_gml_ids?: readonly string[] },
  combinaciones: readonly CombinacionGeneroMundo[],
  nodos: ReadonlyMap<string, NodoGeneroMundo>,
): boolean {
  if (combinaciones.length === 0) return false;
  const mias = new Set(combinaciones.map(clave));
  const ids = linea.genero_mundo_linea_id !== null ? [linea.genero_mundo_linea_id] : (linea.reparto_gml_ids ?? []);
  return ids.some((id) => {
    const n = nodos.get(id);
    return n !== undefined && mias.has(clave(n));
  });
}

/** Una compra es mía si alguna de sus líneas lo es. */
export function compraEsMia(
  lineas: readonly { genero_mundo_linea_id: string | null; reparto_gml_ids?: readonly string[] }[],
  combinaciones: readonly CombinacionGeneroMundo[],
  nodos: ReadonlyMap<string, NodoGeneroMundo>,
): boolean {
  return lineas.some((l) => lineaEsMia(l, combinaciones, nodos));
}
