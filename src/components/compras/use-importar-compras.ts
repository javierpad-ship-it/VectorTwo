"use client";

import { useState } from "react";
import { ErrorApi } from "@/lib/api-client";
import { leerArchivoTabular, type TablaLeida } from "@/lib/arbol/leer-archivo";
import type { ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { importarCompras } from "@/lib/compras/use-compras";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { formatearNumero, mensajeError } from "@/lib/formato";
import { detectarMapeo, filasMapeadas, firmaImportacion, mapeoCompleto, mapeoVacio } from "@/components/importador/mapeo";
import type { ArchivoImportacion, CampoImportador, Mapeo, ModoImportacion } from "@/components/importador/tipos";

/** Mismo tope que la API (`MAX_FILAS_IMPORTACION` de compras). */
const MAX_FILAS = 10_000;

export type CampoCompra =
  | "proveedor"
  | "fecha_compra"
  | "referencia"
  | "linea_ordinal"
  | "tipo"
  | "genero"
  | "mundo"
  | "linea"
  | "equivalencia"
  | "marca"
  | "agrupacion_marca"
  | "tallas"
  | "unidades"
  | "costo_unitario"
  | "moneda"
  | "llegada"
  | "entregas"
  | "recibidas"
  | "destino"
  | "alcance"
  | "viaje"
  | "embarque"
  | "paquete"
  | "oc"
  | "nota";

/**
 * El texto del error de la API. `403`: el comprador pidió la carga inicial, que es de administración y planeamiento (la pantalla no se la
 * ofrece, pero la API manda; si el mensaje ya lo dice, no se repite). Los demás salen con el mensaje de la API tal cual.
 */
export function textoErrorImportar(e: unknown): string {
  if (e instanceof ErrorApi && e.status === 403) {
    return /carga inicial/i.test(e.message) ? e.message : `${e.message} La carga inicial es de administración y planeamiento.`;
  }
  return mensajeError(e);
}

/**
 * Flujo de cuatro pasos (archivo → mapeo → previsualizar → aplicar) del importador de compras (ficha 08 §4.7). Es hermano de
 * `useImportador`, que no sirve tal cual porque este endpoint recibe además `carga_inicial` (la casilla: solo admin y planner; sin ella es el
 * importador normal, en borrador, de los tres roles) y devuelve el reporte en los dos modos. Aplicar solo se habilita con una
 * previsualización vigente (el archivo, la hoja y el mapeo no cambiaron desde que se previsualizó). Se aplica tras confirmar con el diálogo
 * del kit (`useConfirmar`): la pantalla pinta `dialogoConfirmar`.
 */
export function useImportarCompras({
  campos,
  cargaInicial,
  motivo = "",
  confirmarAplicar,
  alAplicar,
}: {
  campos: CampoImportador<CampoCompra>[];
  cargaInicial: boolean;
  /** 08h (decisión 293, R-26): por qué se cargan compras sin JPA ni SA. Obligatorio (1 a 300) con la carga inicial; sin ella no viaja. */
  motivo?: string;
  confirmarAplicar: (nombreArchivo: string, reporte: ReporteImportacionComprasApi) => string;
  /** Se llama cuando la API terminó de aplicar (con o sin compras sin aplicar): la pantalla relee su lista. */
  alAplicar?: () => void;
}) {
  const [archivo, setArchivo] = useState<ArchivoImportacion | null>(null);
  const [original, setOriginal] = useState<File | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [mapeo, setMapeo] = useState<Mapeo<CampoCompra>>(() => mapeoVacio(campos));
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<ModoImportacion | null>(null);
  const [previa, setPrevia] = useState<{ firma: string; reporte: ReporteImportacionComprasApi } | null>(null);
  const [final, setFinal] = useState<ReporteImportacionComprasApi | null>(null);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();

  const completo = mapeoCompleto(mapeo, campos);
  // La casilla entra en la firma: cambiarla obliga a previsualizar de nuevo.
  const firmaActual = `${firmaImportacion(archivo, mapeo)}|${cargaInicial ? "ci" : "no"}`;
  const previaVigente = previa !== null && previa.firma === firmaActual ? previa : null;

  function elegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setOriginal(f);
    void cargar(f);
  }

  function cambiarHoja(hoja: string) {
    if (original) void cargar(original, hoja);
  }

  async function cargar(f: File, hoja?: string) {
    setError(null);
    setPrevia(null);
    setFinal(null);
    setLeyendo(true);
    try {
      const tabla: TablaLeida = await leerArchivoTabular(f, hoja);
      if (tabla.columnas.length === 0 || tabla.filas.length === 0) {
        setArchivo(null);
        setError(tabla.hojas.length > 1 ? `La hoja "${tabla.hoja}" no tiene cabecera o está vacía. Prueba con otra hoja.` : "El archivo no tiene cabecera o está vacío.");
        return;
      }
      if (tabla.filas.length > MAX_FILAS) {
        setArchivo(null);
        setError(`El archivo tiene ${formatearNumero(tabla.filas.length)} filas; el máximo por importación es ${formatearNumero(MAX_FILAS)}.`);
        return;
      }
      setArchivo({ nombre: f.name, tamano: f.size, columnas: tabla.columnas, filas: tabla.filas, hojas: tabla.hojas, hoja: tabla.hoja });
      setMapeo(detectarMapeo(tabla.columnas, campos));
    } catch (err) {
      setArchivo(null);
      setError(`No se pudo leer el archivo: ${mensajeError(err)}`);
    } finally {
      setLeyendo(false);
    }
  }

  async function enviar(modo: ModoImportacion) {
    if (!archivo || !completo) return;
    const motivoCarga = motivo.trim();
    if (cargaInicial && motivoCarga === "") {
      setError("Escribe el motivo de la carga inicial: estas compras entran como OC emitida sin pasar por JPA ni SA.");
      return;
    }
    if (modo === "aplicar") {
      if (!previaVigente) return;
      if (!(await confirmar({ titulo: "Aplicar la importación", mensaje: confirmarAplicar(archivo.nombre, previaVigente.reporte), confirmar: "Aplicar", peligro: false }))) return;
    }
    setEnviando(modo);
    setError(null);
    try {
      const reporte = await importarCompras({
        modo,
        carga_inicial: cargaInicial,
        filas: filasMapeadas(archivo, mapeo, campos),
        archivo_nombre: archivo.nombre.slice(0, 120),
        ...(cargaInicial ? { motivo: motivoCarga } : {}),
      });
      if (modo === "previsualizar") {
        setPrevia({ firma: firmaActual, reporte });
        setFinal(null);
      } else {
        setFinal(reporte);
        alAplicar?.();
      }
    } catch (e) {
      setError(textoErrorImportar(e));
    } finally {
      setEnviando(null);
    }
  }

  return { archivo, leyendo, mapeo, setMapeo, error, setError, enviando, previa, previaVigente, final, mapeoCompleto: completo, elegirArchivo, cambiarHoja, enviar, dialogoConfirmar };
}
