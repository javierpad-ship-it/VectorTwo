"use client";

import { useState } from "react";
import { api, codigoDeError } from "@/lib/api-client";
import { leerArchivoTabular, type TablaLeida } from "@/lib/arbol/leer-archivo";
import { formatearNumero, mensajeError } from "@/lib/formato";
import { LIMITES_PRECIO } from "@/lib/precios-objetivo/esquemas";
import type { FilaReporteImportacionPreciosApi, ReporteImportacionPreciosApi } from "@/lib/precios-objetivo/tipos-api";
import { detectarMapeo, filasMapeadas, firmaImportacion, mapeoCompleto, mapeoVacio } from "@/components/importador/mapeo";
import { PasoArchivo } from "@/components/importador/paso-archivo";
import { PasoMapeo } from "@/components/importador/paso-mapeo";
import { Tarjeta } from "@/components/importador/reporte";
import type { ArchivoImportacion, CampoImportador, Mapeo, ModoImportacion } from "@/components/importador/tipos";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { Modal } from "@/components/ui/modal";
import {
  cambiosDelReporte,
  combinacionFilaReporte,
  cumpleFiltroReporte,
  ETIQUETA_ACCION_IMPORTACION,
  ETIQUETA_FILTRO_REPORTE,
  ETIQUETA_MOTIVO_IMPORTACION,
  FILTROS_REPORTE,
  MENSAJES_CODIGO,
  textoAvisoParametros,
  textoConfirmarAplicar,
  textoValores,
  type CampoImportacion,
  type FiltroReporte,
} from "./vista";

/** Tope de tamaño antes de leer el archivo en el navegador (seguridad M15, hallazgo 1). */
const MAX_BYTES_ARCHIVO = 5 * 1024 * 1024;

/**
 * Las ocho columnas del Excel (ficha 15 §4.2). `filasMapeadas` manda SOLO estos campos: `filaImportacionPreciosSchema` es estricto y
 * las columnas calculadas, `ESTADO`, `EN_PLAN` y la hoja `PARAMETROS` del Excel exportado no viajan.
 */
export const CAMPOS_IMPORTACION: CampoImportador<CampoImportacion>[] = [
  { campo: "genero", etiqueta: "Género", alias: ["GENERO"] },
  { campo: "mundo", etiqueta: "Mundo", alias: ["MUNDO"] },
  { campo: "linea", etiqueta: "Línea", alias: ["LINEA"] },
  { campo: "agrupacion_marca", etiqueta: "Agrupación de marca", alias: ["AGRUPACION_MARCA", "AGRUPACION"] },
  { campo: "pvp_maximo", etiqueta: "PVP máximo", alias: ["PVP_MAXIMO", "PVP_MAX"] },
  { campo: "pvp_minimo", etiqueta: "PVP mínimo", alias: ["PVP_MINIMO", "PVP_MIN"] },
  { campo: "marcaje", etiqueta: "Marcaje", alias: ["MARCAJE"] },
  { campo: "nota", etiqueta: "Nota", alias: ["NOTA"], opcional: true, hint: "Sin columna, la nota queda vacía." },
];

/** Las filas tal como viajaron a la API (texto de cada campo mapeado). */
type FilasEnviadas = Record<CampoImportacion, string>[];

/** Tope de filas que se pintan en el reporte (el conteo y el aplicar cubren todas). */
const MAX_FILAS_REPORTE = 1_000;

/** Cuerpo de `POST /api/precios-objetivo/importar`. Con `aplicar` lleva la huella y la versión de parámetros de la vista previa. */
export function cuerpoImportacion(
  modo: ModoImportacion,
  archivo: ArchivoImportacion,
  mapeo: Mapeo<CampoImportacion>,
  previa: ReporteImportacionPreciosApi | null
) {
  return {
    modo,
    archivo_nombre: archivo.nombre.slice(0, 200),
    filas: filasMapeadas(archivo, mapeo, CAMPOS_IMPORTACION),
    ...(modo === "aplicar" && previa ? { huella_previa: previa.huella, parametros_version_vista: previa.parametros_version } : {}),
  };
}

/** Aplicar exige una vista previa vigente (mismo archivo, hoja y mapeo), sin errores y con algo que cambiar: es todo o nada. */
export function puedeAplicar(previa: ReporteImportacionPreciosApi | null, aplicado: boolean): boolean {
  return previa !== null && !aplicado && previa.resumen.errores === 0 && cambiosDelReporte(previa.resumen) > 0;
}

/**
 * Importar Excel (ficha 15 §4.2): archivo → mapeo → vista previa → aplicar, con las piezas de `src/components/importador`. Es hermano
 * de `useImportador`, que no sirve tal cual porque este endpoint recibe además `archivo_nombre`, `huella_previa` y
 * `parametros_version_vista`. [Aplicar] queda deshabilitado sin vista previa vigente o con errores; se confirma con `DialogoConfirmar`.
 */
export function ImportarPrecios({ nombres, onAplicado, onCerrar }: { nombres: Map<string, string>; onAplicado: () => void | Promise<void>; onCerrar: () => void }) {
  const [archivo, setArchivo] = useState<ArchivoImportacion | null>(null);
  const [original, setOriginal] = useState<File | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [mapeo, setMapeo] = useState<Mapeo<CampoImportacion>>(() => mapeoVacio(CAMPOS_IMPORTACION));
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<ModoImportacion | null>(null);
  const [previa, setPrevia] = useState<{ firma: string; reporte: ReporteImportacionPreciosApi; filas: FilasEnviadas } | null>(null);
  const [final, setFinal] = useState<{ reporte: ReporteImportacionPreciosApi; filas: FilasEnviadas } | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const completo = mapeoCompleto(mapeo, CAMPOS_IMPORTACION);
  const firma = firmaImportacion(archivo, mapeo);
  const previaVigente = previa !== null && previa.firma === firma ? previa.reporte : null;
  const filasPrevia = previa !== null && previa.firma === firma ? previa.filas : undefined;
  const ocupado = leyendo || enviando !== null;

  function elegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_BYTES_ARCHIVO) {
      setArchivo(null);
      setPrevia(null);
      setFinal(null);
      setError(`El archivo pesa ${formatearNumero(Math.ceil(f.size / 1024))} KB; se admiten hasta ${formatearNumero(MAX_BYTES_ARCHIVO / 1024)} KB por importación.`);
      return;
    }
    setOriginal(f);
    void cargar(f);
  }

  async function cargar(f: File, hoja?: string) {
    setError(null);
    setPrevia(null);
    setFinal(null);
    setLeyendo(true);
    try {
      // El Excel exportado trae la hoja PRECIOS primero; si hay otra elegida, se respeta.
      const tabla: TablaLeida = await leerArchivoTabular(f, hoja);
      if (tabla.columnas.length === 0 || tabla.filas.length === 0) {
        setArchivo(null);
        setError(tabla.hojas.length > 1 ? `La hoja "${tabla.hoja}" no tiene cabecera o está vacía. Prueba con la hoja PRECIOS.` : "El archivo no tiene cabecera o está vacío.");
        return;
      }
      if (tabla.filas.length > LIMITES_PRECIO.filasImportacion) {
        setArchivo(null);
        setError(`El archivo tiene ${formatearNumero(tabla.filas.length)} filas; se admiten hasta ${formatearNumero(LIMITES_PRECIO.filasImportacion)} por importación.`);
        return;
      }
      setArchivo({ nombre: f.name, tamano: f.size, columnas: tabla.columnas, filas: tabla.filas, hojas: tabla.hojas, hoja: tabla.hoja });
      setMapeo(detectarMapeo(tabla.columnas, CAMPOS_IMPORTACION));
    } catch (err) {
      setArchivo(null);
      setError(`No se pudo leer el archivo: ${mensajeError(err)}`);
    } finally {
      setLeyendo(false);
    }
  }

  async function enviar(modo: ModoImportacion) {
    if (!archivo || !completo) return;
    if (modo === "aplicar" && !previaVigente) return;
    setConfirmando(false);
    setEnviando(modo);
    setError(null);
    try {
      const cuerpo = cuerpoImportacion(modo, archivo, mapeo, previaVigente);
      const reporte = await api.post<ReporteImportacionPreciosApi>("/api/precios-objetivo/importar", cuerpo);
      if (modo === "previsualizar") {
        setPrevia({ firma, reporte, filas: cuerpo.filas });
        setFinal(null);
      } else {
        setFinal({ reporte, filas: cuerpo.filas });
        await onAplicado();
      }
    } catch (e) {
      const codigo = codigoDeError(e);
      // Alguien cambió precios desde la vista previa: la previa ya no sirve, hay que volver a previsualizar.
      if (codigo === "precios_cambiaron") setPrevia(null);
      setError((codigo && MENSAJES_CODIGO[codigo]) || mensajeError(e));
    } finally {
      setEnviando(null);
    }
  }

  const reporte = final?.reporte ?? previaVigente;
  const filasReporte = final?.filas ?? filasPrevia;
  const aplicable = puedeAplicar(previaVigente, final !== null);

  return (
    <Modal titulo="Importar Excel de precios objetivo" ancho="max-w-5xl" cerrable={!ocupado} onCerrar={onCerrar}>
      <div className="space-y-4">
        <p className="text-sm text-tinta-suave">
          Columnas: GENERO, MUNDO, LINEA y AGRUPACION_MARCA (por nombre o código), PVP_MAXIMO, PVP_MINIMO, MARCAJE y NOTA (opcional). Las columnas calculadas, ESTADO y EN_PLAN se ignoran. Una
          fila con los tres valores vacíos no cambia nada; importar nunca quita.
        </p>
        {error && <Alert onCerrar={() => setError(null)}>{error}</Alert>}
        <PasoArchivo
          archivo={archivo}
          leyendo={leyendo}
          descripcion="El Excel que descargaste de esta pantalla (hoja PRECIOS) u otro con las mismas columnas."
          hintHoja="La hoja con las combinaciones (PRECIOS en el Excel descargado)."
          onElegir={elegirArchivo}
          onCambiarHoja={(h) => original && void cargar(original, h)}
        />
        {archivo && (
          <PasoMapeo campos={CAMPOS_IMPORTACION} columnas={archivo.columnas} mapeo={mapeo} onCambiar={setMapeo} descripcion="Se detectan por nombre; revisa que cada campo apunte a su columna.">
            <Button onClick={() => void enviar("previsualizar")} disabled={!completo || enviando !== null}>
              {enviando === "previsualizar" ? "Previsualizando…" : "Previsualizar"}
            </Button>
            <Button
              variante="secundario"
              onClick={() => setConfirmando(true)}
              disabled={!aplicable || enviando !== null}
              title={previaVigente ? (previaVigente.resumen.errores > 0 ? "Corrige los errores del archivo: es todo o nada." : undefined) : "Primero previsualiza este archivo con este mapeo."}
            >
              {enviando === "aplicar" ? "Aplicando…" : "Aplicar"}
            </Button>
            {previa && !previaVigente && <span className="text-xs text-tinta-suave">Cambiaste el archivo o el mapeo: vuelve a previsualizar antes de aplicar.</span>}
          </PasoMapeo>
        )}
        {reporte && <ReportePrecios reporte={reporte} nombres={nombres} filasArchivo={filasReporte} aplicado={final !== null} />}
      </div>
      {confirmando && archivo && previaVigente && (
        <DialogoConfirmar
          titulo="Aplicar importación"
          mensaje={textoConfirmarAplicar(archivo.nombre, previaVigente.resumen)}
          confirmar="Aplicar"
          peligro={false}
          ocupado={enviando !== null}
          onConfirmar={() => void enviar("aplicar")}
          onCancelar={() => setConfirmando(false)}
        />
      )}
    </Modal>
  );
}

/** Reporte previo (o final): conteos, aviso de parámetros y la tabla por fila con antes → después y el motivo de cada error. */
export function ReportePrecios({
  reporte,
  nombres,
  filasArchivo,
  aplicado,
}: {
  reporte: ReporteImportacionPreciosApi;
  nombres: Map<string, string>;
  /** Las filas enviadas (mismo orden que `fila_archivo`): dan el texto de la combinación cuando no está en la tabla. */
  filasArchivo?: FilasEnviadas;
  aplicado: boolean;
}) {
  const [filtro, setFiltro] = useState<FiltroReporte | null>(null);
  const r = reporte.resumen;
  const conteo = (f: FiltroReporte) => reporte.filas.filter((x) => cumpleFiltroReporte(x.accion, f)).length;
  const efectivo: FiltroReporte = filtro ?? (r.errores > 0 ? "error" : "cambios");
  const visibles = reporte.filas.filter((x) => cumpleFiltroReporte(x.accion, efectivo));

  const columnas: Columna<FilaReporteImportacionPreciosApi>[] = [
    { clave: "fila", titulo: "Fila", render: (f) => <span className="font-mono text-xs">{f.fila_archivo}</span> },
    { clave: "combinacion", titulo: "Combinación", render: (f) => <span>{combinacionFilaReporte(f, nombres, filasArchivo)}</span> },
    {
      clave: "accion",
      titulo: "Acción",
      render: (f) => <Badge tono={f.accion === "error" ? "alerta" : f.accion === "sin_cambios" || f.accion === "sin_valores" ? "neutro" : "exito"}>{ETIQUETA_ACCION_IMPORTACION[f.accion]}</Badge>,
    },
    {
      clave: "cambio",
      titulo: "Antes → después",
      render: (f) => (f.antes || f.despues ? <span className="text-xs">{textoValores(f.antes)} → {textoValores(f.despues)}</span> : <span className="text-tinta-suave">—</span>),
    },
    {
      clave: "motivo",
      titulo: "Motivo o aviso",
      render: (f) => (
        <span className="text-xs">
          {f.mensaje ?? (f.motivo ? ETIQUETA_MOTIVO_IMPORTACION[f.motivo] : "")}
          {f.avisos.includes("marcaje_menor_que_uno") && <span className="block text-tinta-suave">Marcaje menor que 1 (no bloquea).</span>}
        </span>
      ),
    },
  ];

  return (
    <section aria-label="Reporte de la importación" className="space-y-3">
      <h3 className="text-sm font-semibold text-tinta">{aplicado ? "Importación aplicada" : "Vista previa"} · parámetros v{reporte.parametros_version}</h3>
      {reporte.aviso_parametros && <Alert tono="aviso">{textoAvisoParametros(reporte.aviso_parametros)}</Alert>}
      {aplicado && <Alert tono="exito">Se aplicaron {formatearNumero(cambiosDelReporte(r))} cambios. Quedan en el historial como una importación.</Alert>}
      {!aplicado && r.errores > 0 && <Alert>El archivo tiene {formatearNumero(r.errores)} filas con errores: corrígelas y vuelve a previsualizar. Es todo o nada.</Alert>}
      {!aplicado && r.errores === 0 && cambiosDelReporte(r) === 0 && <Alert tono="neutro">El archivo no trae cambios: todo queda igual.</Alert>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Tarjeta
          titulo={aplicado ? "Cambios aplicados" : "Cambios"}
          tono="exito"
          filas={[
            ["Crear", r.crear],
            ["Editar", r.editar],
            ["Reactivar", r.reactivar],
          ]}
        />
        <Tarjeta
          titulo="Sin cambio"
          tono="neutro"
          filas={[
            ["Sin cambios", r.sin_cambios],
            ["Sin valores", r.sin_valores],
          ]}
        />
        <Tarjeta titulo="Errores" tono={r.errores > 0 ? "alerta" : "neutro"} filas={[["Filas con error", r.errores]]} />
      </div>
      <Chips etiqueta="Filtrar filas del reporte" activo={efectivo} onCambiar={setFiltro} items={FILTROS_REPORTE.map((f) => ({ id: f, label: ETIQUETA_FILTRO_REPORTE[f], conteo: conteo(f) }))} />
      <DataTable
        etiqueta="Filas del archivo"
        columnas={columnas}
        filas={visibles.slice(0, MAX_FILAS_REPORTE)}
        claveFila={(f) => String(f.fila_archivo)}
        vacio="Ninguna fila con este filtro."
        claseFila={(f) => (f.accion === "error" ? "bg-alerta-suave/40" : undefined)}
      />
      {visibles.length > MAX_FILAS_REPORTE && (
        <p className="text-xs text-tinta-suave">
          Se muestran las primeras {formatearNumero(MAX_FILAS_REPORTE)} de {formatearNumero(visibles.length)} filas.
        </p>
      )}
    </section>
  );
}
