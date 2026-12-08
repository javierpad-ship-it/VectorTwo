"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAccion } from "@/lib/compras/agrupadores/use-agrupadores";
import { useEmbarque, useEmbarques, type FiltrosEmbarques as FiltrosApi } from "@/lib/compras/agrupadores/use-agrupadores";
import { plural } from "@/lib/formato";
import type { ContextoAgrupadores } from "./contexto";
import { DetalleEmbarque } from "./detalle-embarque";
import { descargarEmbarques } from "./descarga";
import { FiltrosEmbarques } from "./filtros-embarques";
import { ListaTarjetas } from "./lista-tarjetas";
import { ModalEmbarque } from "./modal-embarque";
import { textoErrorAccion } from "./vista-errores";
import { mioEfectivo, esMio, filtrarEmbarques, viajeParaApi } from "./vista-agrupadores";
import { textoVencidoSinEmbarque } from "./vista-por-cerrar";
import { conteosPendiente, filtrarTarjetas, muestraSinEmbarque, opcionesMesIngreso, partesCabecera, resumenTarjetas } from "./vista-tarjetas";

const VACIO_POR_FILTRO = {
  con: { titulo: "No hay embarques con unidades por ingresar.", detalle: "Cambia el filtro a Todos para ver el resto." },
  sin: { titulo: "No hay embarques sin pendiente con estos filtros." },
  cancelados: { titulo: "No hay embarques cancelados con estos filtros." },
  todos: { titulo: "Ningún embarque con estos filtros." },
} as const;

/**
 * La pestaña Embarques (ficha 08f §5; antes 08b §4.1): tarjetas con lo que falta ingresar al stock por contenedor y el detalle de un embarque
 * (`?embarque=`). La API trae la lista en el orden de las tarjetas, con `k'` y el resumen «Sin embarque»; el viaje activo va al servidor y el
 * resto de filtros (chip de pendiente, mes de ingreso, «Mis embarques» y texto) se aplica en el navegador para contar cada chip. El comprador
 * responsable de alguno abre con «Mis embarques» activo. Los tres roles crean y editan; cancelar, validar y quitar la validación son de admin
 * y planner. El Excel conserva todas las columnas y la línea de tiempo.
 */
export function PanelEmbarques({ ctx }: { ctx: ContextoAgrupadores }) {
  const { parametros, rol, perfilId } = ctx;
  const enLista = parametros.embarque === null;
  const filtros: FiltrosApi = { viaje_id: viajeParaApi(ctx.viajeActivo) };
  const lista = useEmbarques(enLista && ctx.viajeActivoListo ? filtros : null);
  const detalle = useEmbarque(parametros.embarque);
  const accion = useAccion();
  const [creando, setCreando] = useState(false);
  const [exportando, setExportando] = useState(false);

  const embarques = useMemo(() => lista.datos?.embarques ?? [], [lista.datos]);
  const hayMios = embarques.some((e) => esMio(e.responsable_efectivo, perfilId));
  const mio = mioEfectivo(parametros.mio, rol, hayMios);
  const visibles = useMemo(() => filtrarTarjetas(embarques, parametros, perfilId, mio), [embarques, parametros, perfilId, mio]);
  // El Excel lleva todo lo que trajo la API (el viaje activo) con el texto y «Mis embarques»; no aplica el chip de pendiente ni el mes.
  const paraExcel = useMemo(() => filtrarEmbarques(embarques, parametros, perfilId, mio), [embarques, parametros, perfilId, mio]);
  const conteos = useMemo(() => conteosPendiente(embarques, parametros, perfilId, mio), [embarques, parametros, perfilId, mio]);
  const meses = useMemo(() => opcionesMesIngreso(embarques, parametros.mesIngreso), [embarques, parametros.mesIngreso]);
  const cabecera = partesCabecera(resumenTarjetas(visibles), lista.datos?.k_prima ?? null, parametros.pendiente);
  const sinEmbarque = lista.datos && muestraSinEmbarque(lista.datos.sin_embarque, parametros, mio) ? lista.datos.sin_embarque : null;

  // 08e: la insignia «Ingreso vencido» y la línea de «Sin embarque» llevan a «Por cerrar».
  const hrefPorCerrar = ctx.href({ pestana: "por-cerrar", embarque: null, viaje: null });
  const vencidoSinEmbarque = textoVencidoSinEmbarque(sinEmbarque);
  const asignables = ctx.opciones?.asignables ?? ctx.viajes?.asignables ?? [];
  const errorCarga = lista.error ?? detalle.error;
  const limpiarErrores = () => {
    lista.setError(null);
    detalle.setError(null);
  };
  const reintentar = () => {
    limpiarErrores();
    void recargarTodo();
  };
  async function recargarTodo() {
    await Promise.all([lista.recargar(), detalle.recargar(), ctx.recargarBase()]);
  }

  async function exportar() {
    ctx.setMensaje(null);
    accion.limpiar();
    setExportando(true);
    const r = await accion.ejecutar(() => descargarEmbarques({ embarques: paraExcel, viajes: ctx.viajes?.viajes ?? [], asignables, viajeId: viajeParaApi(ctx.viajeActivo) }));
    setExportando(false);
    if (r.ok) ctx.setMensaje({ tono: "exito", texto: `Excel descargado: ${plural(paraExcel.length, "embarque", "embarques")} con sus paquetes, asignaciones y línea de tiempo.` });
  }

  // ── Detalle ──
  if (parametros.embarque) {
    return (
      <div className="space-y-5">
        <Link href={ctx.href({ embarque: null })} className="inline-flex h-8 items-center rounded-md border border-borde bg-superficie px-3 text-sm font-medium text-tinta hover:bg-neutro-suave">
          ← Volver a los embarques
        </Link>
        {errorCarga && (
          <Alert onCerrar={limpiarErrores} onReintentar={reintentar}>
            {errorCarga}
          </Alert>
        )}
        {detalle.cargando && !detalle.datos && <p className="py-8 text-center text-sm text-tinta-suave">Cargando el embarque…</p>}
        {detalle.datos && (
          <DetalleEmbarque
            embarque={detalle.datos.embarque}
            rol={rol}
            opciones={ctx.opciones}
            viajes={ctx.viajes?.viajes ?? []}
            asignables={asignables}
            codigosEmbarque={(ctx.opciones?.embarques ?? []).map((e) => e.codigo)}
            codigosPaquete={(ctx.opciones?.paquetes ?? []).map((p) => p.codigo)}
            hrefViaje={(id) => ctx.href({ pestana: "viajes", viaje: id, embarque: null })}
            onRecargar={recargarTodo}
            onMensaje={ctx.setMensaje}
          />
        )}
      </div>
    );
  }

  // ── Lista ──
  const cargandoLista = (lista.cargando && !lista.datos) || !ctx.viajeActivoListo;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl space-y-1">
          {lista.datos ? (
            <p className="break-words text-sm text-tinta" aria-live="polite">
              <strong>{cabecera.destacado}</strong>
              {cabecera.resto.map((t) => (
                <span key={t} className="text-tinta-suave">
                  {" · "}
                  {t}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-sm text-tinta-suave">Cuánto falta entrar al stock en cada contenedor y en qué mes, según «Por recibir».</p>
          )}
          <p className="text-xs text-tinta-suave">
            {plural(visibles.length, "embarque", "embarques")}
            {visibles.length !== embarques.length ? ` de ${embarques.length}` : ""}
            {lista.cargando && embarques.length > 0 ? " · actualizando…" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variante="secundario" onClick={() => void exportar()} disabled={exportando || lista.cargando || paraExcel.length === 0} title="Descarga en Excel todos los embarques del viaje activo (con la búsqueda y «Mis embarques», sin el filtro de pendiente ni el mes), con todas sus columnas, paquetes, asignaciones y línea de tiempo">
            {exportando ? "Preparando Excel…" : "Excel"}
          </Button>
          <Button onClick={() => setCreando(true)}>Nuevo embarque</Button>
        </div>
      </div>

      {errorCarga && (
        <Alert onCerrar={limpiarErrores} onReintentar={reintentar}>
          {errorCarga}
        </Alert>
      )}
      {accion.error && <Alert onCerrar={accion.limpiar}>{textoErrorAccion(accion.error)}</Alert>}

      <FiltrosEmbarques parametros={parametros} mio={mio} onCambiar={ctx.cambiar} meses={meses} conteos={lista.datos ? conteos : undefined} />

      <ListaTarjetas
        embarques={visibles}
        enlace={(e) => ctx.href({ embarque: e.id })}
        sinEmbarque={sinEmbarque}
        hrefSinEmbarque={ctx.href({ pestana: "sin-agrupador", embarque: null, viaje: null })}
        mes={parametros.mesIngreso}
        cargando={cargandoLista}
        vacio={VACIO_POR_FILTRO[parametros.pendiente]}
        hrefVencido={hrefPorCerrar}
        porCerrarSinEmbarque={vencidoSinEmbarque === null ? null : { texto: vencidoSinEmbarque, href: hrefPorCerrar }}
      />

      {creando && (
        <ModalEmbarque
          embarque={null}
          viajes={ctx.opciones?.viajes ?? []}
          asignables={asignables}
          puertos={ctx.opciones?.puertos ?? []}
          origenes={ctx.opciones?.origenes ?? []}
          codigosExistentes={(ctx.opciones?.embarques ?? []).map((e) => e.codigo)}
          viajeInicial={/^[0-9a-f-]{36}$/i.test(ctx.viajeActivo) ? ctx.viajeActivo : null}
          onCerrar={() => setCreando(false)}
          onRecargar={recargarTodo}
          onGuardado={async (e, _creado, aviso) => {
            setCreando(false);
            ctx.setMensaje(aviso ? { tono: "alerta", texto: aviso } : { tono: "exito", texto: `Embarque ${e.codigo} creado. Agrega compras para asignarle mercadería.` });
            await recargarTodo();
            ctx.navegar({ embarque: e.id });
          }}
        />
      )}
    </div>
  );
}
