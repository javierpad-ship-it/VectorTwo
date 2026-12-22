import "server-only";
import { falla, fallaDb, fallaMensaje, listo, type Db, type Salida } from "@/lib/proyeccion/servicio-base";
import { sumarMesesAFecha } from "@/lib/curvas/red";
import { hoyLima } from "@/lib/tiendas/estado";
import { actorCaptura } from "./captura";
import {
  leerDatosHojaPagos,
  leerFormaPagoDeCompra,
  leerIgvVigente,
  leerParametrosPagoVigentes,
  rpcDesmarcarPagoCompra,
  rpcGuardarPagosCompra,
  rpcMarcarPagoCompra,
  type FormaPagoDeCompraDb,
  type RespuestaRpc,
} from "./consultas";
import { etapaDeCompra } from "./etapas";
import type { DesmarcarPago, GuardarPagos, HojaPagosQuery, MarcarPago } from "./esquemas";
import { armarHojaPagos, type CompraParaHoja } from "./pagos-hoja";
import { calcularFormaPago, errorDeMotivoPago, errorDePago, interpretarResultadoPago, llegadasDeCompra, pagosApi, redondear2, resumenEdicionPagos, type ErrorPago } from "./pagos";
import { compraEsMia, puedeDesmarcarPagado, puedeMarcarPagado, rechazoEditarPagos } from "./permisos";
import { contextoMisCompras, errorDeRpcPago, fallaPago, payloadFormaPago, type UsuarioCompras } from "./servicio";
import { ESTADOS_COMPRA, MESES_PAGADOS_HOJA, type EstadoCompra, type Moneda } from "./tipos";
import type { FormaPagoApi, HojaPagosApi, PagoApi, RespuestaDesmarcarPagoApi, RespuestaGuardarPagosApi, RespuestaMarcarPagoApi } from "./tipos-api";

/**
 * Servicio de la forma de pago (ficha 08p, §3.3 a §3.6): guardar la lista de partes, marcar y desmarcar una parte como pagada y leer la hoja
 * «Pagos comprometidos». Comprueba en TypeScript lo que puede (permiso fino, revisión, parte de la compra) para responder sin abrir una
 * transacción; las funciones de la `0065` lo repiten bajo candado leyendo el rol de `perfiles`. Datos solo por `consultas.ts`.
 */

const estadoDe = (e: string): EstadoCompra => ((ESTADOS_COMPRA as readonly string[]).includes(e) ? (e as EstadoCompra) : "confirmada");
const monedaDe = (m: string): Moneda => (m === "USD" ? "USD" : "PEN");

/** Lo que piden las reglas puras de una fila de `compras`. */
const compraParaReglas = (c: FormaPagoDeCompraDb["compra"]) => ({
  estado: estadoDe(c.estado),
  perfil_id: c.perfil_id,
  etapa: c.etapa,
  confirmada_at: c.confirmada_at,
  origen: c.origen,
});

/** Partes y forma de pago de una compra leída (con el IGV vigente). */
function armarFormaPago(f: FormaPagoDeCompraDb, igvPct: number | null, hoy: string): { pagos: PagoApi[]; forma_pago: FormaPagoApi } {
  const etapa = etapaDeCompra(compraParaReglas(f.compra));
  const forma_pago = calcularFormaPago({
    partes: f.pagos,
    con_igv: f.compra.pagos_con_igv === true,
    igv_pct: igvPct,
    lineas: f.lineas.filter((l) => l.activo),
    etapa,
    moneda: monedaDe(f.compra.moneda),
    hoy,
    fecha_compra: f.compra.fecha_compra,
    // La lectura solo trae las entregas de las líneas activas.
    llegadas: llegadasDeCompra(f.entregas),
  });
  return { pagos: pagosApi(f.pagos, hoy), forma_pago };
}

/** Relee la compra después de escribir, con el IGV vigente (la respuesta trae las partes y la forma de pago nuevas). */
async function releerFormaPago(d: Db, id: string): Promise<Salida<{ f: FormaPagoDeCompraDb; pagos: PagoApi[]; forma_pago: FormaPagoApi }>> {
  const [f, igv] = await Promise.all([leerFormaPagoDeCompra(d, id), leerIgvVigente(d)]);
  if (f.error) return fallaDb(f.error, "compras: releer la forma de pago");
  if (igv.error) return fallaDb(igv.error, "compras: leer el IGV vigente");
  if (!f.data) return fallaPago(errorDePago("compra_no_encontrada"));
  return listo({ f: f.data, ...armarFormaPago(f.data, igv.data, hoyLima()) });
}

/** El rechazo de una llamada a `marcar_pago_compra` o `desmarcar_pago_compra` (o `null` si fue bien). */
function rechazoDeRpcPago(r: RespuestaRpc, contexto: string): Salida<never> | { ok: true; pagos_revision: number } {
  if (r.error) return fallaDb(r.error, contexto);
  const x = interpretarResultadoPago(r.data);
  if (x.ok) return { ok: true, pagos_revision: x.pagos_revision };
  const e = errorDeMotivoPago(x.motivo);
  if (e) return fallaPago(e);
  return inesperada(contexto, x.motivo);
}

/** Un `{ ok: false }` que la API no conoce: se registra y responde `500` sin detalles. */
function inesperada(contexto: string, motivo: string): Salida<never> {
  console.error(`${contexto}: respuesta inesperada de la base (${motivo})`);
  return fallaMensaje("No pudimos completar la operación. Intenta de nuevo en un momento.", 500);
}

const esSalida = (v: Salida<never> | { ok: true; pagos_revision: number }): v is Salida<never> => !("ok" in v);

/**
 * `PUT /api/compras/[id]/pagos`: guarda la lista COMPLETA de partes y la casilla «Pagos con IGV» con `guardar_pagos_compra` (R-6, R-9, R-14 a
 * R-16, R-26). Antes de llamar: la compra existe, `rechazoEditarPagos` (cancelada, borrador ajeno, en aprobación con partes), la
 * `pagos_revision` vista y el motivo si la compra no es borrador. Una parte pagada que cambia o falta la rechaza la base (`409 pago_pagado`).
 * No cuadrar no impide guardar: la respuesta trae el aviso `pagos_no_cuadran` en `forma_pago.avisos`.
 */
export async function guardarPagos(d: Db, usuario: UsuarioCompras, id: string, cuerpo: GuardarPagos): Promise<Salida<RespuestaGuardarPagosApi>> {
  const previa = await leerFormaPagoDeCompra(d, id);
  if (previa.error) return fallaDb(previa.error, "compras: leer la forma de pago");
  if (!previa.data) return fallaPago(errorDePago("compra_no_encontrada"));
  const { compra, pagos } = previa.data;
  const reglas = compraParaReglas(compra);
  const rechazo = rechazoEditarPagos(usuario.rol, reglas, usuario.id, pagos.length > 0);
  if (rechazo) return fallaPago(errorDePago(rechazo, undefined, rechazo === "en_aprobacion" ? { detalle: { etapa: etapaDeCompra(reglas) } } : undefined));
  if (compra.pagos_revision !== cuerpo.pagos_revision) return fallaPago(errorDePago("pagos_cambio"));
  if (reglas.estado !== "borrador" && cuerpo.motivo === null) return fallaPago(errorDePago("motivo_requerido"));

  const resumen = resumenEdicionPagos(
    { con_igv: compra.pagos_con_igv === true, partes: pagos.map((p) => ({ id: p.id, tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota })) },
    { con_igv: cuerpo.pagos_con_igv, partes: cuerpo.pagos.map((p) => ({ id: p.id, tipo: p.tipo, fecha: p.fecha, monto: p.monto, nota: p.nota })) },
  );
  const rpc = await rpcGuardarPagosCompra(d, {
    p_compra: id,
    p_pagos_revision: cuerpo.pagos_revision,
    p_con_igv: cuerpo.pagos_con_igv,
    p_pagos: payloadFormaPago(cuerpo, true).pagos,
    p_motivo: cuerpo.motivo,
    p_actor: actorCaptura(usuario),
    p_resumen: resumen,
  });
  const pago = errorDeRpcPago(rpc);
  if (pago) return fallaPago(pago);
  if (rpc.error) return fallaDb(rpc.error, "compras: guardar la forma de pago");
  const x = interpretarResultadoPago(rpc.data);
  if (!x.ok) {
    const e: ErrorPago | null = errorDeMotivoPago(x.motivo);
    if (e) return fallaPago(x.motivo === "en_aprobacion" && x.detalle ? { ...e, detalle: { detalle: x.detalle } } : e);
    return inesperada("compras: guardar la forma de pago", x.motivo);
  }
  const r = await releerFormaPago(d, id);
  if (r.respuesta) return falla(r.respuesta);
  return listo({ compra_id: id, pagos_revision: x.pagos_revision, pagos: r.data.pagos, forma_pago: r.data.forma_pago });
}

/**
 * `POST /api/compras/[id]/pagos/[pagoId]/pagado` (R-7, R-15): marca la parte como pagada con la fecha real, con `marcar_pago_compra`.
 * Cualquiera de los cuatro roles en una compra con la OC emitida (también cancelada después de la OC). No pide `pagos_revision`: `esperado`
 * (fecha y monto vistos) evita marcar una parte que otra persona cambió, sin chocar con quien marca otra parte de la misma compra.
 */
export async function marcarPago(d: Db, usuario: UsuarioCompras, id: string, pagoId: string, cuerpo: MarcarPago): Promise<Salida<RespuestaMarcarPagoApi>> {
  const previa = await leerFormaPagoDeCompra(d, id);
  if (previa.error) return fallaDb(previa.error, "compras: leer la forma de pago");
  if (!previa.data) return fallaPago(errorDePago("compra_no_encontrada"));
  const parte = previa.data.pagos.find((p) => p.id === pagoId);
  if (!parte) return fallaPago(errorDePago("pago_no_encontrado"));
  if (!puedeMarcarPagado(usuario.rol, compraParaReglas(previa.data.compra))) return fallaPago(errorDePago("sin_oc_emitida"));
  if (parte.pagado_el !== null) return fallaPago(errorDePago("ya_pagado"));
  if (parte.fecha.slice(0, 10) !== cuerpo.esperado.fecha || redondear2(Number(parte.monto)) !== redondear2(cuerpo.esperado.monto)) return fallaPago(errorDePago("pago_cambio"));

  const rpc = await rpcMarcarPagoCompra(d, {
    p_compra: id,
    p_pago: pagoId,
    p_fecha: cuerpo.fecha,
    p_esperado: { fecha: cuerpo.esperado.fecha, monto: cuerpo.esperado.monto },
    p_actor: { perfil_id: usuario.id, nombre: usuario.nombre },
  });
  const res = rechazoDeRpcPago(rpc, "compras: marcar el pago");
  if (esSalida(res)) return res;
  const r = await releerFormaPago(d, id);
  if (r.respuesta) return falla(r.respuesta);
  const pago = r.data.pagos.find((p) => p.id === pagoId);
  if (!pago) return fallaPago(errorDePago("pago_no_encontrado"));
  return listo({ compra_id: id, pagos_revision: res.pagos_revision, pago, forma_pago: r.data.forma_pago, puede_desmarcar: puedeDesmarcarPagado(usuario.rol) });
}

/**
 * `POST /api/compras/[id]/pagos/[pagoId]/desmarcar` (R-8): quita la marca de pagado, con motivo, con `desmarcar_pago_compra`. La ruta ya
 * exige admin, planner o gerente de compras (`requirePlanner`) y la base lo vuelve a exigir leyendo `perfiles`. El motivo vacío lo frena zod
 * (`400`); si aun así la base dijera `motivo_requerido`, también es `400`.
 */
export async function desmarcarPago(d: Db, usuario: UsuarioCompras, id: string, pagoId: string, cuerpo: DesmarcarPago): Promise<Salida<RespuestaDesmarcarPagoApi>> {
  const previa = await leerFormaPagoDeCompra(d, id);
  if (previa.error) return fallaDb(previa.error, "compras: leer la forma de pago");
  if (!previa.data) return fallaPago(errorDePago("compra_no_encontrada"));
  const parte = previa.data.pagos.find((p) => p.id === pagoId);
  if (!parte) return fallaPago(errorDePago("pago_no_encontrado"));
  if (parte.fecha.slice(0, 10) !== cuerpo.esperado.fecha || redondear2(Number(parte.monto)) !== redondear2(cuerpo.esperado.monto)) return fallaPago(errorDePago("pago_cambio"));
  if (parte.pagado_el === null) return fallaPago(errorDePago("no_pagado"));

  const rpc = await rpcDesmarcarPagoCompra(d, {
    p_compra: id,
    p_pago: pagoId,
    p_motivo: cuerpo.motivo,
    p_esperado: { fecha: cuerpo.esperado.fecha, monto: cuerpo.esperado.monto },
    p_actor: { perfil_id: usuario.id, nombre: usuario.nombre },
  });
  if (!rpc.error) {
    const x = interpretarResultadoPago(rpc.data);
    if (!x.ok && x.motivo === "motivo_requerido") return fallaPago({ ...errorDePago("motivo_requerido", "Escribe el motivo para quitar la marca de pagado (hasta 300 caracteres)."), status: 400 });
  }
  const res = rechazoDeRpcPago(rpc, "compras: desmarcar el pago");
  if (esSalida(res)) return res;
  const r = await releerFormaPago(d, id);
  if (r.respuesta) return falla(r.respuesta);
  const pago = r.data.pagos.find((p) => p.id === pagoId);
  if (!pago) return fallaPago(errorDePago("pago_no_encontrado"));
  return listo({ compra_id: id, pagos_revision: res.pagos_revision, pago, forma_pago: r.data.forma_pago });
}

/**
 * `GET /api/compras/pagos` (R-20 a R-24): las partes SIN PAGAR de las compras no canceladas y las compras sin forma de pago, con «Mis compras»
 * y los permisos de quien pregunta. Los filtros y la agregación por moneda, tipo y mes los hace la pantalla (`agregarHojaPagos`). E2: siempre el
 * tipo de cambio vigente (`tc_usd`); con `pagados`, además lo pagado en los últimos 12 meses por su fecha REAL (R-35), también de compras
 * canceladas.
 */
export async function leerHojaPagos(d: Db, usuario: UsuarioCompras, consulta: HojaPagosQuery = { pagados: false }): Promise<Salida<HojaPagosApi>> {
  const hoy = hoyLima();
  const [datos, igv, mias] = await Promise.all([leerDatosHojaPagos(d, { con_canceladas: consulta.pagados }), leerParametrosPagoVigentes(d), contextoMisCompras(d, usuario)]);
  if (datos.error) return fallaDb(datos.error, "compras: leer la hoja de pagos");
  if (igv.error) return fallaDb(igv.error, "compras: leer el IGV vigente");
  if (mias.respuesta) return falla(mias.respuesta);

  const lineasPorCompra = new Map<string, (typeof datos.data.lineas)[number][]>();
  for (const l of datos.data.lineas) if (l.activo) lineasPorCompra.set(l.compra_id, [...(lineasPorCompra.get(l.compra_id) ?? []), l]);
  const entregasPorLinea = new Map<string, (typeof datos.data.entregas)[number][]>();
  for (const e of datos.data.entregas) entregasPorLinea.set(e.linea_id, [...(entregasPorLinea.get(e.linea_id) ?? []), e]);
  const gmlPorLinea = new Map<string, Set<string>>();
  for (const r of datos.data.repartos) gmlPorLinea.set(r.linea_id, (gmlPorLinea.get(r.linea_id) ?? new Set()).add(r.genero_mundo_linea_id));
  const pagosPorCompra = new Map<string, (typeof datos.data.pagos)[number][]>();
  for (const p of datos.data.pagos) pagosPorCompra.set(p.compra_id, [...(pagosPorCompra.get(p.compra_id) ?? []), p]);
  const proveedores = new Map(datos.data.proveedores.map((p) => [p.id, p]));

  const compras: CompraParaHoja[] = datos.data.compras.map((c) => {
    const lineas = lineasPorCompra.get(c.id) ?? [];
    const prov = proveedores.get(c.proveedor_id);
    return {
      compra: {
        id: c.id,
        numero: c.numero,
        numero_oc: c.numero_oc,
        estado: c.estado,
        etapa: c.etapa,
        confirmada_at: c.confirmada_at,
        origen: c.origen,
        moneda: c.moneda,
        pagos_con_igv: c.pagos_con_igv === true,
        usuario_nombre: c.usuario_nombre,
        fecha_compra: c.fecha_compra,
        referencia: c.referencia,
      },
      llegadas: llegadasDeCompra(lineas.flatMap((l) => entregasPorLinea.get(l.id) ?? [])),
      proveedor: { id: c.proveedor_id, nombre: prov?.nombre ?? "Proveedor", es_intercompany: prov?.es_intercompany === true },
      lineas,
      pagos: pagosPorCompra.get(c.id) ?? [],
      mia: compraEsMia(
        lineas.map((l) => ({ genero_mundo_linea_id: l.genero_mundo_linea_id, reparto_gml_ids: [...(gmlPorLinea.get(l.id) ?? [])] })),
        mias.data.combinaciones,
        mias.data.nodos,
      ),
    };
  });
  const pagadosDesde = consulta.pagados ? sumarMesesAFecha(hoy, -MESES_PAGADOS_HOJA) : null;
  return listo({ ...armarHojaPagos(compras, { hoy, igv_pct: igv.data.igv_pct, usuario: { rol: usuario.rol }, pagados_desde: pagadosDesde }), tc_usd: igv.data.tc_usd });
}
