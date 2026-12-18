"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorApi } from "@/lib/api-client";
import { leerArchivoTabular, type TablaLeida } from "@/lib/arbol/leer-archivo";
import type { ReporteImportacionComprasApi } from "@/lib/compras/tipos-api";
import { importarCompras } from "@/lib/compras/use-compras";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { formatearNumero, mensajeError } from "@/lib/formato";
import { detectarMapeo, filasMapeadas, firmaImportacion, mapeoCompleto, mapeoVacio } from "@/components/importador/mapeo";
import type { ArchivoImportacion, CampoImportador, Mapeo, ModoImportacion } from "@/components/importador/tipos";
import { conResolucion, sinResolucion } from "./vista-importar";
import {
  claveDe,
  conCorreccion,
  correccionesDe,
  crearProgramadorPrevia,
  crearTurnos,
  cuerpoImportar,
  firmaCorrecciones,
  firmasPorClave,
  pendientesDeRevisar,
  previaAutomatica,
  previaNoSeRehizo,
  resolucionesDe,
  sinCorreccion,
  type CorreccionImportacion,
  type CorreccionPantalla,
} from "./vista-correcciones";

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

/** La vista previa vigente: su firma, el reporte y lo que se había corregido al pedirla (para contar las pendientes de revisar). */
type Previa = { firma: string; reporte: ReporteImportacionComprasApi; firmas: Record<string, string>; epoca: number };

/**
 * Flujo de cuatro pasos (archivo → mapeo → previsualizar → aplicar) del importador de compras (ficha 08 §4.7). Es hermano de
 * `useImportador`, que no sirve tal cual porque este endpoint recibe además `carga_inicial` (la casilla: solo admin y planner; sin ella es el
 * importador normal, en borrador, de los tres roles) y devuelve el reporte en los dos modos. Aplicar solo se habilita con una
 * previsualización vigente (el archivo, la hoja y el mapeo no cambiaron desde que se previsualizó). Se aplica tras confirmar con el diálogo
 * del kit (`useConfirmar`): la pantalla pinta `dialogoConfirmar`.
 *
 * 08k (§3.4 y §4.6): las resoluciones de proveedor (`resolver`, `quitarResolucion`) viven aquí mientras dure la importación, viajan en
 * `resoluciones_proveedor` y entran en la firma. Al aplicar se guarda lo previsto (`previsto`) para comparar con lo aplicado.
 *
 * 08n (§4.5): una sola lista de correcciones (`correcciones`) que incluye las de proveedor; al enviar, las de proveedor van en
 * `resoluciones_proveedor` y las demás en `correcciones`, y la firma de la vista previa incluye todas (`firmaCorrecciones`). Crear un maestro
 * (marca, viaje o embarque) sube la `epoca`, que también entra en la firma: la vista previa anterior deja de valer. Cada cambio pide una
 * vista previa nueva con 800 ms de espera (varias seguidas van en una sola petición) y solo se pinta la respuesta de la más reciente. Con
 * más de 2 000 filas (`UMBRAL_PREVIA_AUTOMATICA`) no se pide sola: quedan `pendientes` y la pantalla ofrece [Revisar de nuevo (n)].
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
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [final, setFinal] = useState<ReporteImportacionComprasApi | null>(null);
  /** 08k: lo que mostraba la vista previa al aplicar (para decir si lo aplicado difiere). */
  const [previsto, setPrevisto] = useState<ReporteImportacionComprasApi | null>(null);
  const [correcciones, setCorrecciones] = useState<CorreccionImportacion[]>([]);
  /** 08n: sube cada vez que se crea un maestro desde un corrector (la vista previa anterior deja de valer). */
  const [epoca, setEpoca] = useState(0);
  /** QA H5 de la 08n: la firma de la última vista previa que falló (429, 413, 400…); la pantalla deja de decir «Rehaciendo…». */
  const [firmaFallida, setFirmaFallida] = useState<string | null>(null);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();

  const completo = mapeoCompleto(mapeo, campos);
  // La casilla y (08k, 08n) las correcciones y la época de los maestros entran en la firma: cambiarlas obliga a previsualizar de nuevo.
  const baseFirma = `${firmaImportacion(archivo, mapeo)}|${cargaInicial ? "ci" : "no"}|`;
  const firmaCon = (lista: readonly CorreccionImportacion[], ep: number) => `${baseFirma}${firmaCorrecciones(lista)}|e${ep}`;
  const firmaActual = firmaCon(correcciones, epoca);
  const previaVigente = previa !== null && previa.firma === firmaActual ? previa : null;
  // La vista previa con las correcciones de ahora se pidió y falló: la anterior sigue desactualizada (Aplicar deshabilitado) y se dice.
  const noSeRehizo = previaNoSeRehizo(firmaFallida, firmaActual);
  // 08n: mientras se rehace tras una corrección (o con más de 2 000 filas, hasta [Revisar de nuevo]), se sigue viendo la vista previa anterior,
  // marcada como desactualizada, si es del mismo archivo, hoja, mapeo y modo. Aplicar y la descarga siguen exigiendo la vigente.
  const previaMostrada = previaVigente ?? (previa !== null && final === null && previa.firma.startsWith(baseFirma) ? previa : null);
  const automatica = previaAutomatica(archivo?.filas.length ?? 0);
  // Con más de 2 000 filas: cuántas correcciones cambiaron desde la vista previa vigente (y un maestro creado cuenta como una).
  const pendientes = previa === null ? 0 : pendientesDeRevisar(previa.firmas, firmasPorClave(correcciones)) + (previa.epoca === epoca ? 0 : 1);
  // Las correcciones hechas y sin aplicar (el aviso al salir, §4.5).
  const sinAplicar = final === null ? correcciones.length : 0;

  // Turnos (solo se pinta la vista previa más reciente) y la espera de 800 ms. El programador llama siempre al `enviar` de la última pintada.
  const [turnos] = useState(crearTurnos);
  const ultimoEnviar = useRef<(lista: readonly CorreccionImportacion[], ep: number) => void>(() => {});
  const [programador] = useState(() => crearProgramadorPrevia<{ lista: readonly CorreccionImportacion[]; ep: number }>((v) => ultimoEnviar.current(v.lista, v.ep)));
  useEffect(() => {
    ultimoEnviar.current = (lista, ep) => void enviar("previsualizar", lista, ep);
  });
  useEffect(() => () => programador.cancelar(), [programador]);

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
    setPrevisto(null);
    // Las correcciones son de esta importación: otro archivo (u otra hoja) empieza sin ellas, y no se pinta una vista previa que iba en camino.
    setCorrecciones([]);
    setEpoca(0);
    setFirmaFallida(null);
    programador.cancelar();
    turnos.invalidar();
    setEnviando(null);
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

  async function enviar(modo: ModoImportacion, lista: readonly CorreccionImportacion[] = correcciones, ep: number = epoca) {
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
    programador.cancelar();
    const turno = turnos.nuevo();
    setEnviando(modo);
    setError(null);
    if (modo === "previsualizar") setFirmaFallida(null);
    try {
      const reporte = await importarCompras({
        modo,
        carga_inicial: cargaInicial,
        filas: filasMapeadas(archivo, mapeo, campos),
        archivo_nombre: archivo.nombre.slice(0, 120),
        ...(cargaInicial ? { motivo: motivoCarga } : {}),
        ...cuerpoImportar(lista),
      });
      // Una vista previa vieja que llega tarde no se pinta: ya salió otra con las correcciones más recientes.
      if (!turnos.vigente(turno)) return;
      if (modo === "previsualizar") {
        setPrevia({ firma: firmaCon(lista, ep), reporte, firmas: firmasPorClave(lista), epoca: ep });
        setFinal(null);
        setPrevisto(null);
      } else {
        setPrevisto(previaVigente?.reporte ?? null);
        setFinal(reporte);
        alAplicar?.();
      }
    } catch (e) {
      if (turnos.vigente(turno)) {
        setError(textoErrorImportar(e));
        if (modo === "previsualizar") setFirmaFallida(firmaCon(lista, ep));
      }
    } finally {
      if (turnos.vigente(turno)) setEnviando(null);
    }
  }

  /** Pide la vista previa tras un cambio: con espera hasta 2 000 filas; con más, queda pendiente para [Revisar de nuevo (n)]. */
  function pedirPrevia(lista: readonly CorreccionImportacion[], ep: number) {
    if (!automatica) return;
    programador.programar({ lista, ep });
  }

  function cambiarLista(siguientes: CorreccionImportacion[]) {
    setCorrecciones(siguientes);
    pedirPrevia(siguientes, epoca);
  }

  /** 08k: usar este proveedor para ese nombre del archivo y volver a previsualizar sola (mismo archivo y mapeo). */
  function resolver(nombre: string, proveedor: { id: string; nombre: string }) {
    const [r] = conResolucion([], nombre, proveedor);
    cambiarLista(conCorreccion(correcciones, { campo: "proveedor", ...r }));
  }

  /** 08k: «Cambiar» una resolución: se quita y se vuelve a previsualizar (la tarjeta vuelve a ofrecer elegir). */
  function quitarResolucion(nombre: string) {
    const quedan = sinResolucion(resolucionesDe(correcciones), nombre);
    const claves = new Set(quedan.map((r) => claveDe({ campo: "proveedor", ...r })));
    cambiarLista(correcciones.filter((c) => c.campo !== "proveedor" || claves.has(claveDe(c))));
  }

  /** 08n: guarda una o varias correcciones (cada una reemplaza la del mismo lugar) y pide la vista previa. */
  function corregir(nuevas: CorreccionPantalla | readonly CorreccionPantalla[]) {
    cambiarLista(conCorreccion(correcciones, nuevas));
  }

  /** 08n: «Quitar corrección»: las filas vuelven a lo que dice el archivo. */
  function quitarCorreccion(clave: string) {
    cambiarLista(sinCorreccion(correcciones, clave));
  }

  /**
   * 08n: se creó un maestro desde un corrector (marca, viaje o embarque). Sube la época (la vista previa anterior deja de valer) y, con `nuevas`,
   * guarda además sus correcciones. M7: la marca creada con el mismo texto del archivo llega sin correcciones y solo pide la vista previa.
   */
  function maestroCreado(nuevas: readonly CorreccionPantalla[] = []) {
    const ep = epoca + 1;
    const siguientes = nuevas.length > 0 ? conCorreccion(correcciones, nuevas) : correcciones;
    setEpoca(ep);
    setCorrecciones(siguientes);
    pedirPrevia(siguientes, ep);
  }

  /** 08k: «Volver a previsualizar» (p. ej. tras completar un contacto) y 08n [Revisar de nuevo (n)]: una sola vista previa con todo lo vigente. */
  const reprevisualizar = () => void enviar("previsualizar");

  return {
    archivo,
    leyendo,
    mapeo,
    setMapeo,
    error,
    setError,
    enviando,
    previa,
    previaVigente,
    previaMostrada,
    /** La vista previa del mismo archivo, hoja, mapeo y modo (sin las correcciones): la `key` del reporte, que no se rehace en cada corrección. */
    clavePrevia: baseFirma,
    final,
    previsto,
    correcciones,
    /** 08k: las resoluciones de proveedor (la parte de la lista que va en `resoluciones_proveedor`). */
    resoluciones: resolucionesDe(correcciones),
    correccionesPantalla: correccionesDe(correcciones),
    resolver,
    quitarResolucion,
    corregir,
    quitarCorreccion,
    maestroCreado,
    reprevisualizar,
    automatica,
    noSeRehizo,
    pendientes,
    sinAplicar,
    mapeoCompleto: completo,
    elegirArchivo,
    cambiarHoja,
    enviar,
    dialogoConfirmar,
  };
}
