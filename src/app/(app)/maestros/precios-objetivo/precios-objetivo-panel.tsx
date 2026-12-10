"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAccion, useLectura } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { api } from "@/lib/api-client";
import { puedeEditarMaestros, type Rol } from "@/lib/auth/roles";
import { mensajeError } from "@/lib/formato";
import type {
  GuardarParametrosApi,
  GuardarPrecioObjetivoApi,
  ParametrosPreciosApi,
  QuitarPrecioObjetivoApi,
  TablaPreciosObjetivoApi,
} from "@/lib/precios-objetivo/tipos-api";
import { descargarPrecios } from "@/components/precios-objetivo/descarga";
import { FormularioPrecio, type ModoFormulario } from "@/components/precios-objetivo/formulario-precio";
import { ImportarPrecios } from "@/components/precios-objetivo/importar-precios";
import { PanelHistorial, type FiltroHistorial } from "@/components/precios-objetivo/panel-historial";
import { PanelParametros } from "@/components/precios-objetivo/panel-parametros";
import { FiltrosTabla, TablaPrecios } from "@/components/precios-objetivo/tabla-precios";
import {
  CODIGOS_RECARGAR,
  consultaUrl,
  contarPorEstado,
  cumpleEstado,
  filasVista,
  filtrarSinEstado,
  FILTROS_VACIOS,
  filtroPorDefecto,
  leerParametrosUrl,
  opcionesFiltro,
  resumenGrupos,
  textoAvisoParametros,
  textoBandaParametros,
  textoConfirmarQuitar,
  textoContador,
  textoError,
  TEXTO_SIN_PLAN,
  type AccionFila,
  type FilaVista,
  type FiltrosPrecios,
  type ParametrosUrl,
  type Pestana,
} from "@/components/precios-objetivo/vista";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

const CONSULTA_ANCHA = "(min-width: 768px)";

function suscribirAncho(alCambiar: () => void): () => void {
  const m = window.matchMedia(CONSULTA_ANCHA);
  m.addEventListener("change", alCambiar);
  return () => m.removeEventListener("change", alCambiar);
}

/** ¿768 px o más? En el servidor (y hasta hidratar) cuenta como angosta: el celular es el caso base (tarjetas). */
function usePantallaAncha(): boolean {
  return useSyncExternalStore(
    suscribirAncho,
    () => window.matchMedia(CONSULTA_ANCHA).matches,
    () => false
  );
}

const TEXTO_GUARDADO: Record<GuardarPrecioObjetivoApi["accion"], string> = {
  crear: "Precio objetivo definido",
  editar: "Precio objetivo actualizado",
  reactivar: "Precio objetivo reactivado",
  sin_cambios: "No cambiaste ningún valor",
};

type Aviso = { tono: "exito" | "aviso" | "info" | "neutro"; mensaje: string };

/**
 * Pantalla /maestros/precios-objetivo (M15, ficha 15 §4): pestañas Precios, Parámetros teóricos e Historial (`?pestana=`; el
 * historial filtrado lleva `?precio=` o `?lote=`), con la API de historial del navegador que Next integra con `useSearchParams`.
 * Los tres roles ven todo; definir, editar, quitar, importar y guardar parámetros solo se muestran a admin y planner. Los datos vienen
 * de /api con `useLectura`; nunca se habla con Supabase desde aquí.
 */
export function PreciosObjetivoPanel({ rol }: { rol: Rol }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const url = leerParametrosUrl((k) => search.get(k));
  const puedeEditar = puedeEditarMaestros(rol);
  const ancha = usePantallaAncha();

  const tabla = useLectura<TablaPreciosObjetivoApi>("/api/precios-objetivo");
  const parametros = useLectura<ParametrosPreciosApi>(url.pestana === "parametros" ? "/api/precios-objetivo/parametros" : null);
  const quitar = useAccion();

  const [filtros, setFiltros] = useState<FiltrosPrecios>(FILTROS_VACIOS);
  const [formulario, setFormulario] = useState<ModoFormulario | null>(null);
  const [quitando, setQuitando] = useState<FilaVista | null>(null);
  const [importando, setImportando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [errorDescarga, setErrorDescarga] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const irA = useCallback(
    (siguiente: ParametrosUrl, modo: "push" | "replace") => {
      const q = consultaUrl(siguiente);
      const destino = q === "" ? pathname : `${pathname}?${q}`;
      if (modo === "push") window.history.pushState(null, "", destino);
      else window.history.replaceState(null, "", destino);
    },
    [pathname]
  );
  const cambiarPestana = (p: Pestana) => irA({ pestana: p, precio: null, lote: null }, "push");
  const filtrarHistorial = (f: FiltroHistorial) => irA({ pestana: "historial", ...f }, "push");

  const datos = tabla.datos;
  const vista = useMemo(() => (datos ? filasVista(datos) : []), [datos]);
  const estado = filtros.estado ?? filtroPorDefecto(rol, datos?.plan != null);
  const base = useMemo(() => filtrarSinEstado(vista, filtros), [vista, filtros]);
  const conteos = useMemo(() => contarPorEstado(base), [base]);
  const visibles = useMemo(() => base.filter((x) => cumpleEstado(x.fila, estado)), [base, estado]);
  const resumen = useMemo(() => resumenGrupos(vista), [vista]);
  const opciones = useMemo(() => opcionesFiltro(vista, filtros.genero), [vista, filtros.genero]);
  const agrupaciones = useMemo(() => {
    const presentes = new Set(vista.map((x) => x.fila.agrupacion_marca_id));
    return (datos?.catalogos.agrupaciones ?? []).filter((a) => presentes.has(a.id)).sort((a, b) => a.orden - b.orden);
  }, [datos, vista]);
  const nombres = useMemo(() => new Map(vista.map((x) => [x.clave, x.combinacion])), [vista]);
  const ejemplo = useMemo(() => vista.find((x) => x.estado === "definida") ?? null, [vista]);
  const nombrePrecio = url.precio ? (vista.find((x) => x.fila.definicion?.id === url.precio)?.combinacion ?? null) : null;

  function alAccion(a: AccionFila, f: FilaVista) {
    setAviso(null);
    quitar.limpiar();
    if (a === "definir" || a === "editar" || a === "reactivar") setFormulario({ tipo: a, fila: f });
    else if (a === "quitar") setQuitando(f);
    else if (f.fila.definicion) filtrarHistorial({ precio: f.fila.definicion.id, lote: null });
  }

  async function guardado(r: GuardarPrecioObjetivoApi, modo: ModoFormulario) {
    setFormulario(null);
    setAviso(
      r.aviso_parametros
        ? { tono: "aviso", mensaje: `${TEXTO_GUARDADO[r.accion]}: ${modo.fila.combinacion}. ${textoAvisoParametros(r.aviso_parametros)}` }
        : { tono: r.accion === "sin_cambios" ? "neutro" : "exito", mensaje: `${TEXTO_GUARDADO[r.accion]}: ${modo.fila.combinacion}.` }
    );
    await tabla.recargar();
  }

  async function confirmarQuitar() {
    const f = quitando;
    const d = f?.fila.definicion;
    if (!f || !d) return;
    const r = await quitar.ejecutar(() => api.post<QuitarPrecioObjetivoApi>(`/api/precios-objetivo/${d.id}/quitar`, { revision: d.revision }));
    setQuitando(null);
    if (r.ok) {
      setAviso({ tono: "exito", mensaje: `Precio objetivo quitado: ${f.combinacion}. Vuelve a «Sin definir»; los valores quedan en el historial.` });
      await tabla.recargar();
    }
  }

  async function descargar() {
    if (!datos) return;
    setDescargando(true);
    setErrorDescarga(null);
    try {
      await descargarPrecios(visibles, datos.parametros);
    } catch (e) {
      setErrorDescarga(`No se pudo generar el Excel: ${mensajeError(e)}`);
    } finally {
      setDescargando(false);
    }
  }

  async function parametrosGuardados(r: GuardarParametrosApi) {
    setAviso(
      r.accion === "sin_cambios"
        ? { tono: "neutro", mensaje: "No cambiaste ningún valor: no se creó una versión nueva." }
        : { tono: "exito", mensaje: `Parámetros guardados como v${r.vigente.version}. Los precios objetivo ya usan la nueva versión.` }
    );
    await Promise.all([parametros.recargar(), tabla.recargar()]);
  }

  async function recargarTodo() {
    setFormulario(null);
    quitar.limpiar();
    await Promise.all([tabla.recargar(), parametros.recargar()]);
  }

  const cargando = tabla.cargando && !datos;
  const vacio = vista.length === 0 ? "No hay combinaciones de GML × agrupación de marca vigentes." : "Ninguna combinación coincide con los filtros.";

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Precios objetivo</h1>
        <IntroPantalla pantalla="maestros.precios-objetivo" resumen="Para cada GML × agrupación de marca, el PVP máximo y mínimo (soles, con IGV) y el marcaje.">
          Con los parámetros teóricos se calcula cuánto se puede pagar como máximo y como mínimo en Perú, Panamá, USA, Europa y Asia. Los objetivos no se guardan: cambian solos al guardar otra versión de parámetros.
        </IntroPantalla>
      </div>

      {aviso && (
        <Alert tono={aviso.tono} onCerrar={() => setAviso(null)}>
          {aviso.mensaje}
        </Alert>
      )}
      {tabla.error && <Alert onCerrar={() => tabla.setError(null)}>{tabla.error}</Alert>}
      {quitar.error && (
        <Alert onCerrar={quitar.limpiar}>
          {textoError(quitar.error)}
          {quitar.error.codigo && CODIGOS_RECARGAR.has(quitar.error.codigo) && (
            <>
              {" "}
              <button type="button" onClick={() => void recargarTodo()} className="font-medium underline underline-offset-2">
                Recargar
              </button>
            </>
          )}
        </Alert>
      )}

      <Tabs
        activa={url.pestana}
        onCambiar={cambiarPestana}
        idBase="precios-objetivo"
        etiqueta="Secciones de precios objetivo"
        items={[
          { id: "precios", label: "Precios" },
          { id: "parametros", label: "Parámetros teóricos" },
          { id: "historial", label: "Historial" },
        ]}
      />

      <TabPanel idBase="precios-objetivo" activa={url.pestana} className="space-y-6">
        {url.pestana === "precios" && (
          <div className="space-y-4">
            {datos && (
              <div className="space-y-2">
                <p className="rounded-md border border-borde bg-neutro-suave px-3 py-2 text-xs text-tinta">
                  {textoBandaParametros(datos.parametros)} ·{" "}
                  <button type="button" onClick={() => cambiarPestana("parametros")} className="font-medium text-marca-oscura underline underline-offset-2">
                    Ver parámetros
                  </button>
                </p>
                <p className="text-sm text-tinta">{textoContador(datos.totales)}</p>
                {datos.plan === null && <Alert tono="info">{TEXTO_SIN_PLAN}</Alert>}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" onClick={() => void descargar()} disabled={!datos || descargando}>
                {descargando ? "Generando…" : "Descargar Excel"}
              </Button>
              {puedeEditar && (
                <Button variante="secundario" onClick={() => setImportando(true)} disabled={!datos}>
                  Importar Excel
                </Button>
              )}
            </div>
            {errorDescarga && <Alert onCerrar={() => setErrorDescarga(null)}>{errorDescarga}</Alert>}

            {datos && (
              <FiltrosTabla
                filtros={filtros}
                estado={estado}
                conteos={conteos}
                generos={opciones.generos}
                mundos={opciones.mundos}
                agrupaciones={agrupaciones}
                onCambiar={(c) => setFiltros((f) => ({ ...f, ...c }))}
              />
            )}
            {cargando ? (
              <p className="py-6 text-center text-sm text-tinta-suave">Cargando…</p>
            ) : (
              datos && <TablaPrecios filas={visibles} resumen={resumen} puedeEditar={puedeEditar} ancha={ancha} vacio={vacio} onAccion={alAccion} />
            )}
          </div>
        )}

        {url.pestana === "parametros" && (
          <PanelParametros
            datos={parametros.datos}
            cargando={parametros.cargando}
            error={parametros.error}
            puedeEditar={puedeEditar}
            definidas={datos?.totales.definidas ?? 0}
            ejemplo={ejemplo}
            onGuardado={parametrosGuardados}
            onRecargar={() => void recargarTodo()}
          />
        )}

        {url.pestana === "historial" && <PanelHistorial key={`${url.precio ?? ""}|${url.lote ?? ""}`} filtro={{ precio: url.precio, lote: url.lote }} nombrePrecio={nombrePrecio} onFiltrar={filtrarHistorial} />}
      </TabPanel>

      {formulario && datos && (
        <FormularioPrecio
          modo={formulario}
          parametros={datos.parametros}
          onGuardado={(r, m) => void guardado(r, m)}
          onRecargar={() => void recargarTodo()}
          onCerrar={() => setFormulario(null)}
        />
      )}
      {quitando && (
        <DialogoConfirmar
          titulo="Quitar precio objetivo"
          mensaje={textoConfirmarQuitar(quitando.combinacion)}
          confirmar="Quitar"
          ocupado={quitar.ocupado}
          onConfirmar={() => void confirmarQuitar()}
          onCancelar={() => setQuitando(null)}
        />
      )}
      {importando && (
        <ImportarPrecios
          nombres={nombres}
          onAplicado={() => tabla.recargar()}
          onCerrar={() => setImportando(false)}
        />
      )}
    </div>
  );
}
