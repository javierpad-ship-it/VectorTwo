import { esAdmin, esRol, puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { estaEnAprobacion, etapaDeCompra, puedeEtapa, type AprobadorDesignado } from "./etapas";
import { puedeCorreoSa } from "./etapas-correo";
import { transicion } from "./reglas";
import type { EstadoCompra, EtapaCompra } from "./tipos";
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
 * `POST /api/compras/importar` (decisión de Javier, 2026-11-04): el importador normal (`carga_inicial = false`: compras en negociación, origen
 * `comprador`) lo usan todos los roles. La CARGA INICIAL (`carga_inicial = true`: compras ya hechas, que nacen con la OC emitida SIN pasar por
 * JPA ni SA) es, desde 08h (decisión 293, R-26), SOLO del admin y con motivo; `importar_compra` lo vuelve a exigir leyendo `perfiles`
 * (`solo_admin`). No depende de la fase.
 */
export function puedeImportar(rol: Rol, cargaInicial: boolean): boolean {
  return cargaInicial ? esAdmin(rol) : true;
}

/** Mensaje de `403` de `POST /api/compras/importar` cuando `puedeImportar` da `false` (la carga inicial sin ser admin). */
export const MENSAJE_IMPORTAR_SIN_PERMISO = "La carga inicial de compras ya hechas solo la hace el administrador.";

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

// ─── Forma de pago (08p §5.1, decisiones 575 y 576) ───

type CompraParaPagos = { estado: EstadoCompra; perfil_id?: string | null; etapa?: EtapaCompra | string | null; confirmada_at?: string | null; origen?: string | null };

/**
 * Quién guarda la forma de pago (`PUT …/pagos`): cancelada (desestimada o cancelada con OC), nadie; en propuesta o aprobación, solo para
 * COMPLETAR una compra sin partes (quien podría editarla en negociación); en lo demás, `puedeEditarCompra` (gestores cualquiera, con motivo si
 * no es borrador; el comprador, solo su borrador: no cambia la forma de pago de una compra con OC emitida, §12.5). `guardar_pagos_compra` lo
 * repite bajo candado leyendo el rol de `perfiles`.
 */
export function puedeEditarPagos(rol: Rol, compra: CompraParaPagos, perfilId: string | null | undefined, tienePartes: boolean): boolean {
  if (compra.estado === "cancelada") return false;
  if (estaEnAprobacion(etapaDeCompra(compra)) && tienePartes) return false;
  return puedeEditarCompra(rol, compra, perfilId);
}

/**
 * Por qué no se puede guardar la forma de pago, en el orden de `guardar_pagos_compra` (sin la revisión ni el motivo, que mira el servicio):
 * `compra_cancelada`, `solo_borrador_propio` (el comprador fuera de su borrador) y `en_aprobacion` (en propuesta o aprobación con partes ya
 * guardadas). `null` si `puedeEditarPagos` lo permite.
 */
export function rechazoEditarPagos(
  rol: Rol,
  compra: CompraParaPagos,
  perfilId: string | null | undefined,
  tienePartes: boolean,
): "compra_cancelada" | "solo_borrador_propio" | "en_aprobacion" | null {
  if (compra.estado === "cancelada") return "compra_cancelada";
  if (!puedeEditarCompra(rol, compra, perfilId)) return "solo_borrador_propio";
  if (estaEnAprobacion(etapaDeCompra(compra)) && tienePartes) return "en_aprobacion";
  return null;
}

/**
 * Marcar pagado (decisión 576): cualquiera de los cuatro roles, en una compra con OC emitida (`etapa = 'oc_emitida'`: confirmada, recibida o
 * cancelada DESPUÉS de la OC). `marcar_pago_compra` lo repite (perfil activo leído de `perfiles` y la etapa bajo candado).
 */
export function puedeMarcarPagado(rol: Rol, compra: CompraParaPagos): boolean {
  return esRol(rol) && etapaDeCompra(compra) === "oc_emitida";
}

/** Desmarcar pagado: admin, planner y gerente de compras (la ruta usa `requirePlanner` y `desmarcar_pago_compra` lo exige en la base). */
export const puedeDesmarcarPagado = (rol: Rol): boolean => esPlanner(rol);

/**
 * Qué puede hacer `usuario` sobre una compra (`CompraApi.puede`): el estado y la ETAPA mandan (`transicion`, `transicionEtapa`) y el rol, la
 * propiedad, la designación de aprobador y la fase lo limitan.
 *  - `editar` (desde `0.13.1`): en M8, `puedeEditarCompra` (gestores cualquiera no cancelada; el comprador, sus borradores); en M9a,
 *    cualquiera con escritura. 08h (R-5): nunca en propuesta ni en las aprobaciones (el contenido está congelado).
 *  - `emitir_oc` (08h, = confirmar de 08g): gestores, una compra en «Aprobación SA» con líneas. `confirmar` es su ALIAS (ventana de despliegue).
 *  - `cancelar`: solo con la OC emitida; antes de la OC se DESESTIMA (`desestimar`).
 *  - `aplicar_reparto` solo si la compra está `confirmada` (hay entregas por repartir) y el rol es de gestión.
 *  - `proponer`, `aprobar`, `aprobar_en_sustitucion`, `devolver`, `desestimar` y `mover_llegada`: `puedeEtapa` (§3.1). Sin `aprobacion`, nadie
 *    está designado.
 *  - `enviar_sa_correo` y `registrar_sa_correo` (08h §12): `puedeCorreoSa` (gestores, en Aprobación JPA, con algún SA externo).
 *  - `editar_pagos`, `marcar_pagado` y `desmarcar_pagado` (08p §5.1): `puedeEditarPagos`, `puedeMarcarPagado` y `puedeDesmarcarPagado`.
 * Sin `compra.etapa` (filas anteriores a la `0054`), la etapa se deriva de `estado` (`etapaDeCompra`).
 */
export function puede(
  compra: {
    estado: EstadoCompra;
    cancelada_at: string | null;
    unidades_recibidas?: number;
    lineas_activas?: number;
    perfil_id?: string | null;
    etapa?: EtapaCompra | string | null;
    confirmada_at?: string | null;
    origen?: string | null;
    /** 08p: partes de pago guardadas (para `editar_pagos`: en aprobación solo se completa una compra sin partes). Sin el dato, 0. */
    partes_pago?: number;
  },
  usuario: { rol: Rol; id?: string | null },
  opciones: {
    fase?: FaseEscritura;
    disponibles?: FuncionesDisponibles;
    /** `sa_externo` (08h §12): hay algún SA externo activo designado (habilita `enviar_sa_correo` y `registrar_sa_correo`). */
    aprobacion?: { aprobadores: readonly AprobadorDesignado[]; ultima_aprobacion_jpa: string | null; sa_externo?: boolean };
  } = {},
): CompraApi["puede"] {
  const fase = opciones.fase ?? "m8";
  const escribe = puedeEscribirCompras(usuario.rol, fase);
  const disp = opciones.disponibles ?? FUNCIONES_DISPONIBLES_0_13_0;
  const ctx = { lineas_activas: compra.lineas_activas ?? 1, unidades_recibidas: compra.unidades_recibidas ?? 0 };
  const admite = (accion: Parameters<typeof transicion>[1]) => transicion(compra, accion, ctx).ok;
  const edita = fase === "m9a" ? escribe : puedeEditarCompra(usuario.rol, compra, usuario.id);
  const etapa = etapaDeCompra(compra);
  const pe = puedeEtapa(
    { estado: compra.estado, etapa, perfil_id: compra.perfil_id ?? null, lineas_activas: ctx.lineas_activas },
    { id: usuario.id ?? "", rol: usuario.rol },
    opciones.aprobacion ?? { aprobadores: [], ultima_aprobacion_jpa: null },
  );
  const correo = puedeCorreoSa({ estado: compra.estado, etapa }, usuario, opciones.aprobacion?.sa_externo === true);
  const emitir = puedeConfirmarCompra(usuario.rol) && disp.confirmar && admite("confirmar") && pe.emitir_oc;
  return {
    editar: edita && disp.editar && admite("editar") && !estaEnAprobacion(etapa),
    confirmar: emitir,
    recibir: escribe && admite("recibir"),
    cancelar: escribe && admite("cancelar") && etapa === "oc_emitida",
    aplicar_reparto: esPlanner(usuario.rol) && disp.aplicar_reparto && compra.estado === "confirmada",
    proponer: pe.proponer,
    aprobar: pe.aprobar,
    aprobar_en_sustitucion: pe.aprobar_en_sustitucion,
    emitir_oc: emitir,
    devolver: pe.devolver,
    desestimar: pe.desestimar,
    mover_llegada: pe.mover_llegada,
    enviar_sa_correo: correo.enviar_sa_correo,
    registrar_sa_correo: correo.registrar_sa_correo,
    editar_pagos: puedeEditarPagos(usuario.rol, { ...compra, etapa }, usuario.id, (compra.partes_pago ?? 0) > 0),
    marcar_pagado: puedeMarcarPagado(usuario.rol, { ...compra, etapa }),
    desmarcar_pagado: puedeDesmarcarPagado(usuario.rol),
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
