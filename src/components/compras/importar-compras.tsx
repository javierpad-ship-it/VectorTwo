"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { Field, Textarea } from "@/components/ui/form";
import { TarjetasDeColumnas } from "@/components/ui/tarjetas-columnas";
import { MAX_MOTIVO_EVENTO } from "@/lib/compras/tipos";
import { PasoArchivo } from "@/components/importador/paso-archivo";
import { BotonesImportar, PasoMapeo } from "@/components/importador/paso-mapeo";
import { TablaErrores, Tarjeta, descripcionTotales } from "@/components/importador/reporte";
import type { ColumnaOmitida } from "@/components/importador/tipos";
import {
  ETIQUETA_TIPO_LINEA,
  type AplicadaImportacionApi,
  type AvisoImportacionCompra,
  type ClasificacionLineaImportada,
  type CompraImportacionApi,
  type FilaOmitidaCompra,
  type LineaImportacionApi,
  type NoAplicadaImportacionApi,
  type OcImportacionApi,
  type PorCorregirApi,
  type ReporteImportacionComprasApi,
} from "@/lib/compras/tipos-api";
import { formatearNumero, mensajeError, plural } from "@/lib/formato";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { useProveedoresActivos } from "@/lib/compras/use-compras";
import { ATRIBUTO_FOCO_BLOQUE, ATRIBUTO_FOCO_TARJETA, ID_BLOQUE_POR_RESOLVER, ID_VISTA_PREVIA_IMPORTAR, ResolverProveedoresImportacion } from "./resolver-proveedores-importacion";
import type { ContextoCorrector } from "./corrector-comun";
import { descargarArchivoCorregido } from "./descarga-corregido";
import { ENCABEZADO_MODALIDADES_GUIA, FILAS_MODALIDADES_GUIA, PUNTOS_GUIA_IMPORTAR, PUNTOS_GUIA_PAGOS, TITULO_GUIA_IMPORTAR, TITULO_GUIA_PAGOS, type PuntoGuia } from "./guia-importar";
import { ATRIBUTO_FOCO_GRUPO, CeldaCorregir, claveFocoFila, CorrectorDeGrupo, PorCorregirImportacion, type Apertura } from "./por-corregir-importacion";
import { useGuardiaSalida } from "./use-guardia-salida";
import {
  correccionesPorFila,
  filasCorregiblesAqui,
  gruposEnTarjeta,
  gruposPorFila,
  textoAplicarImportacion,
  textoAvisoSalida,
  textoCorreccionesAplicadas,
  textoFechasLeidas,
  textoPreviaRehaciendo,
  textoResumenErrores,
  textoRevisarDeNuevo,
  UMBRAL_PREVIA_AUTOMATICA,
  type CorreccionPantalla,
} from "./vista-correcciones";
import { useRecomprobarContacto } from "./use-recomprobar-contacto";
import { mesCorto, unidades } from "./formato";
import { ReporteAgrupadoresCompras } from "./reporte-agrupadores-compras";
import { SinFormaPagoImportacion } from "./sin-forma-pago-importacion";
import { SIN_HOJA_COMPRAS, textoFaltanColumnasPagos, type ArchivoCompras } from "./leer-archivo-compras";
import { PagosImportacion } from "./pagos-importacion";
import { textoModalidad } from "./vista-pagos";
import {
  compararPagosAplicados,
  formasDePagoQueEntran,
  lineasConfirmarPagos,
  mensajeConfirmarPagos,
  textoAplicarPagos,
  textoPagosFuera,
  textoResumenPagos,
  textoSinFormaDePagoPrevista,
  resumenPagosImportacion,
} from "./vista-pagos-importacion";
import { CAMPOS_COMPRAS, plantillaCompras } from "./plantilla-compras";
import { useImportarCompras } from "./use-importar-compras";
import { usePlantillaCompras } from "./use-plantilla-compras";
import { textoCuandoCuentanEnFrase } from "./vista-captura";
import { totalesAgrupadores } from "./vista-agrupadores-compras";
import {
  accionFocoImportador,
  compararAplicadoConPrevisto,
  ETIQUETA_ACCION_OC,
  ETIQUETA_MOTIVO_OC,
  ETIQUETA_MOTIVO_OMISION_COMPRA,
  filasPorResolver,
  siguientePorResolver,
  totalesOc,
} from "./vista-importar";

/** Los campos y la hoja COMPRAS de la plantilla viven en `plantilla-compras.ts` (puro); se re-exportan para las pruebas del mapeo automático. */
const CAMPOS = CAMPOS_COMPRAS;
export { CAMPOS_COMPRAS, plantillaCompras };

const COLUMNAS_FILA: ColumnaOmitida<FilaOmitidaCompra>[] = [
  { clave: "proveedor", titulo: "Proveedor", valor: (f) => f.proveedor },
  { clave: "referencia", titulo: "Referencia", valor: (f) => f.referencia },
  { clave: "linea", titulo: "Línea n.º", valor: (f) => f.linea_ordinal },
];

const MOTIVOS_CORREGIBLES: ReadonlySet<string> = new Set(Object.keys(ETIQUETA_MOTIVO_OMISION_COMPRA));

const ETIQUETA_CLASIFICACION: Record<ClasificacionLineaImportada, { texto: string; tono: "exito" | "neutro" | "alerta" }> = {
  nueva: { texto: "Nueva", tono: "exito" },
  igual: { texto: "Igual (no hace nada)", tono: "neutro" },
  cambiada: { texto: "Cambiada (se omite)", tono: "alerta" },
};

const ETIQUETA_AVISO: Record<AvisoImportacionCompra, string> = {
  sin_reparto: "sin reparto vigente",
  entrega_pasada: "entrega en un mes ya publicado sin ingreso: quedará vencida",
  directo_con_regla: "directo con regla: se suma a la reposición esperada",
  directo_sin_regla: "directo sin regla de intercompany",
  exceso: "deja el IMI sobre el máximo (informativo)",
  miembro_resuelto: "miembro de agrupación resuelto",
  fecha_leida_como_mes: "una fecha se leyó como su mes",
  llegada_antes_de_compra: "la llegada es anterior al mes de la compra: revisa la fecha",
  agrupacion_ignorada: "la agrupación de la fila no es la de la marca: se usa la de la marca",
};

/** `id` del resumen de la vista previa: adonde va el foco tras una resolución si ya no queda el bloque «Proveedores por resolver». */
export const ID_RESUMEN_VISTA_PREVIA = "importar-resumen-vista-previa";

/**
 * QA 08k (§4.1): el elemento adonde va el foco al volver la vista previa tras resolver la tarjeta `resuelto`: la tarjeta siguiente por
 * resolver, si no el encabezado del bloque y, si el bloque ya no está, el resumen de la vista previa.
 */
function destinoFocoTrasResolver(resuelto: string | null, antes: readonly string[], ahora: readonly string[]): HTMLElement | null {
  const nombre = siguientePorResolver(antes, resuelto, ahora);
  const tarjeta = nombre === null ? undefined : [...document.querySelectorAll<HTMLElement>(`[${ATRIBUTO_FOCO_TARJETA}]`)].find((el) => el.getAttribute(ATRIBUTO_FOCO_TARJETA) === nombre);
  return tarjeta ?? document.getElementById(ID_BLOQUE_POR_RESOLVER)?.querySelector<HTMLElement>(`[${ATRIBUTO_FOCO_BLOQUE}]`) ?? document.getElementById(ID_RESUMEN_VISTA_PREVIA);
}

/** 08p E2: el archivo solo trajo la hoja `PAGOS` (completa la forma de pago de compras que ya existen): nada de «0 compras» en los textos. */
const esSoloPagos = (r: Pick<ReporteImportacionComprasApi, "totales" | "pagos">): boolean => r.totales.recibidas === 0 && (r.pagos?.filas ?? 0) > 0;

/** 08k: el importador ya no crea proveedores, así que el resumen deja de decir «y N proveedores». */
function resumen(r: ReporteImportacionComprasApi): string {
  if (esSoloPagos(r) && r.pagos) return textoResumenPagos(r.pagos, r.modo === "aplicar");
  const verbo = r.modo === "aplicar" ? "Se crearon" : "Se crearán";
  const lineasNuevas = r.compras_a_crear.reduce((a, c) => a + c.lineas_nuevas, 0);
  return `${verbo} ${plural(r.compras_a_crear.length, "compra", "compras")} con ${plural(lineasNuevas, "línea nueva", "líneas nuevas")}.`;
}

function mensajeConfirmarAplicar(nombre: string, r: ReporteImportacionComprasApi, cargaInicial: boolean, esComprador: boolean): string {
  if (esSoloPagos(r) && r.pagos) return mensajeConfirmarPagos(nombre, r.pagos);
  const partes = [`¿Aplicar ${cargaInicial ? "la carga inicial de" : "la importación de"} ${nombre}? ${resumen({ ...r, modo: "previsualizar" })}`];
  if (cargaInicial) {
    partes.push(
      "Las compras entran como OC emitida sin pasar por JPA ni SA, quedan marcadas «Sin aprobación» con tu motivo y, desde ahora, cuentan en el flujo. Se aplican una por una: si algo se corta, reimporta el archivo y se completará lo que falte.",
    );
  } else {
    partes.push(
      esComprador
        ? `Las compras nuevas entran en Negociación, a tu nombre: ${textoCuandoCuentanEnFrase()}. Si la referencia ya existe y es una compra tuya en negociación, se le agregan las líneas nuevas; si está en aprobación, tiene la OC emitida o es de otra persona, esas filas se omiten. Se aplican una por una: si algo se corta, reimporta el archivo y se completará lo que falte.`
        : `Las compras nuevas entran en Negociación, a tu nombre: ${textoCuandoCuentanEnFrase()}. Si la referencia ya existe y está en negociación, se le agregan las líneas nuevas; si está en aprobación o tiene la OC emitida, esas filas se omiten. Se aplican una por una: si algo se corta, reimporta el archivo y se completará lo que falte.`,
    );
  }
  partes.push(...lineasConfirmarPagos(r.pagos));
  const ag = totalesAgrupadores(r.agrupadores ?? []);
  if (ag.asignado > 0) partes.push(`Se asignará viaje o embarque a ${plural(ag.asignado, "fila", "filas")} del archivo (dos pasos más por compra: si uno falla, la compra queda sin ese viaje o embarque y reimportar lo completa).`);
  const oc = totalesOc(r.oc ?? []);
  if (oc.aplicables > 0) partes.push(`Se pondrá o cambiará la OC de ${plural(oc.aplicables, "compra", "compras")}${oc.cambiadas > 0 ? ` (${oc.cambiadas} ya tenían otra OC: queda en el historial como «Importado de ${nombre}»)` : ""}.`);
  if (oc.omitidas > 0) partes.push(`La OC de ${plural(oc.omitidas, "compra", "compras")} no se aplicará (el reporte dice por qué); sus líneas siguen su regla.`);
  if (r.omitidas.length > 0) partes.push(`Quedarán fuera ${plural(r.omitidas.length, "fila omitida", "filas omitidas")}: no se cargarán.`);
  const porResolver = filasPorResolver(r.proveedores_por_resolver ?? []);
  if (porResolver > 0) partes.push(`De ellas, ${plural(porResolver, "fila espera", "filas esperan")} a que resuelvas su proveedor: puedes resolverlo antes de aplicar.`);
  return partes.join("\n");
}

/**
 * Importar compras (ficha 08 §4.7 y ficha 08b §3.9): las compras desde una plantilla Excel o CSV, en cuatro pasos (archivo, mapeo,
 * previsualizar, aplicar). Dos modos:
 *  - **Carga inicial de compras ya hechas** (casilla; desde 08h solo el admin, `puedeCargaInicial`, decisión 293): origen `carga_inicial`,
 *    con `RECIBIDAS`; entran como OC emitida SIN pasar por JPA ni SA, marcadas «Sin aprobación», y piden **Motivo** (1 a 300). Arranca
 *    desmarcada: saltarse las aprobaciones tiene que ser una elección a propósito.
 *  - **Importador normal** (sin la casilla; lo usan todos los roles): compras en Negociación a nombre de quien importa, sin `RECIBIDAS`.
 *    Solo agrega líneas a una compra en negociación (R-26 c).
 * Idempotente por la clave proveedor + referencia + línea: reimportar el mismo archivo no duplica nada, insertar o corregir filas solo
 * afecta a esas filas, y las líneas cambiadas se omiten (para corregirlas se cancela la compra y se reimporta). Nunca crea marcas, árbol de
 * producto ni agrupadores: las columnas VIAJE, EMBARQUE y PAQUETE solo asignan los que ya existen.
 *
 * 08k (§4.6, decisión 511): tampoco crea proveedores por su cuenta. Un nombre que no existe o un proveedor sin contacto para compras deja
 * sus filas fuera y aparece en «Proveedores por resolver», donde se elige un parecido u otro activo, se crea ahí mismo con su contacto o se
 * completa su contacto; la previsualización se rehace sola. «Aplicar» sigue habilitado (esas filas no entran) y, al aplicar, se dice si lo
 * aplicado difiere de lo previsto.
 *
 * 08p E2 (§4.4): la hoja `PAGOS` trae la forma de pago de las compras del archivo o de compras que ya existen. Un archivo solo con esa hoja no
 * tiene columnas que mapear y se previsualiza y se aplica igual (`archivo.soloPagos`).
 */
export function ImportarCompras({
  onAplicado,
  onImportado,
  puedeCargaInicial = true,
  perfilId = "",
  veModalidadMarcas = false,
}: {
  onAplicado: () => void;
  onImportado?: () => void;
  puedeCargaInicial?: boolean;
  /** 08n: quien importa (el responsable propuesto al crear un viaje desde un corrector). */
  perfilId?: string;
  /** 08n: admin, planner y gerente (el buscador de marcas puede decir «no admite UNA_MARCA»). */
  veModalidadMarcas?: boolean;
}) {
  // 08h: la casilla arranca desmarcada (la carga inicial se salta JPA y SA); quien no puede nunca manda `carga_inicial`.
  const [marcada, setMarcada] = useState(false);
  const [motivo, setMotivo] = useState("");
  const cargaInicial = puedeCargaInicial && marcada;
  const imp = useImportarCompras({ campos: CAMPOS, cargaInicial, motivo, confirmarAplicar: (nombre, r) => mensajeConfirmarAplicar(nombre, r, cargaInicial, !puedeCargaInicial), alAplicar: onImportado });
  const { archivo, previaVigente, previaMostrada, final } = imp;
  const plantilla = usePlantillaCompras();
  // 08n: mientras se rehace tras una corrección se sigue viendo la vista previa anterior (desactualizada), con sus proveedores por resolver.
  const porResolver = useMemo(() => previaMostrada?.reporte.proveedores_por_resolver ?? [], [previaMostrada]);
  // Los activos para «Elegir otro proveedor…», solo si hay algo por resolver.
  const activos = useProveedoresActivos(porResolver.length > 0 && !final);
  const opcionesActivos = useMemo(() => (activos.datos ? activos.datos.map((p) => ({ id: p.id, nombre: p.nombre, contacto_compras: p.contacto_compras })) : null), [activos.datos]);
  // §4.1: al volver a la pestaña, una lectura de los proveedores sin contacto de la tarjeta; si alguno lo completó, se ofrece volver a
  // previsualizar (nunca se reenvía el archivo solo). Se guarda la firma de la previsualización en la que se vio el cambio.
  const [cambioEn, setCambioEn] = useState<string | null>(null);
  const idsSinContacto = porResolver.flatMap((p) => (p.motivo === "sin_contacto" && p.proveedor ? [p.proveedor.id] : []));
  useRecomprobarContacto(final ? [] : idsSinContacto, () => setCambioEn(previaVigente?.firma ?? null));
  const ocupado = imp.enviando !== null;
  const diferencias = final && imp.previsto ? [...compararAplicadoConPrevisto(imp.previsto, final), ...compararPagosAplicados(imp.previsto.pagos, final.pagos)] : [];
  const soloPagos = archivo?.soloPagos === true;
  const faltanEnPagos = textoFaltanColumnasPagos(archivo?.pagos ?? null);
  // 08n (§4.5): con correcciones hechas y sin aplicar, salir de la pantalla pregunta antes.
  const guardia = useGuardiaSalida(imp.sinAplicar > 0);
  const [descargando, setDescargando] = useState(false);
  const [abierto, setAbierto] = useState<Apertura | null>(null);

  const reporteMostrado = previaMostrada?.reporte ?? null;
  const porCorregir = useMemo(() => reporteMostrado?.por_corregir ?? [], [reporteMostrado]);
  // El orden de lo enfocable tras una corrección: las tarjetas de «Por corregir» y luego las filas de la tabla con algo que corregir aquí.
  const ordenFoco = useMemo(() => ordenFocoGrupos(porCorregir, reporteMostrado?.omitidas ?? []), [porCorregir, reporteMostrado]);

  // QA 08k (§4.1): cada resolución cambia la firma y desmonta el bloque (o deshabilita el botón que tenía el foco). El foco no se pierde: mientras
  // se rehace la vista previa espera en el contenedor estable (`tabIndex=-1`, `aria-busy`) y, al volver, va a la tarjeta siguiente por resolver,
  // al encabezado del bloque o al resumen. Se anota la tarjeta resuelta y el orden de la lista en ese momento; el efecto corre tras cada
  // pintada (después de que el diálogo que se cerró intentara devolver el foco) y solo mueve el foco si se perdió o sigue en el contenedor.
  // 08n (§4.5): lo mismo tras cada corrección, con las claves de grupo (`anotarFocoGrupo`): va a la tarjeta o a la fila siguiente.
  const focoPendiente = useRef<{ nombre: string | null; antes: string[]; grupo?: boolean } | null>(null);
  const anotarFoco = (nombre: string | null) => {
    focoPendiente.current = { nombre, antes: porResolver.map((p) => p.nombre) };
  };
  const anotarFocoGrupo = (clave: string | null) => {
    focoPendiente.current = { nombre: clave, antes: ordenFoco, grupo: true };
  };
  useEffect(() => {
    const pendiente = focoPendiente.current;
    if (!pendiente) return;
    const contenedor = document.getElementById(ID_VISTA_PREVIA_IMPORTAR);
    const activo = document.activeElement;
    const focoPerdido = !activo || activo === document.body || !activo.isConnected || (activo instanceof HTMLButtonElement && activo.disabled);
    const accion = accionFocoImportador({ pendiente: true, ocupado, hayVistaPrevia: previaVigente !== null, focoPerdido, focoEnContenedor: activo !== null && activo === contenedor });
    if (!ocupado && previaVigente !== null) focoPendiente.current = null;
    if (accion === "contenedor") contenedor?.focus();
    else if (accion === "destino") {
      const destino = pendiente.grupo ? destinoFocoGrupo(pendiente.nombre, pendiente.antes, ordenFoco) : destinoFocoTrasResolver(pendiente.nombre, pendiente.antes, porResolver.map((p) => p.nombre));
      (destino ?? contenedor)?.focus();
    }
  });
  // La vista previa que se ve ya no incluye lo último que se corrigió (se está rehaciendo o, con más de 2 000 filas, espera [Revisar de nuevo]).
  const desactualizada = previaMostrada !== null && previaVigente === null;

  const bloquePorResolver: ReactNode = previaMostrada ? (
    <ResolverProveedoresImportacion
      porResolver={porResolver}
      resoluciones={imp.resoluciones}
      proveedores={opcionesActivos}
      ocupado={ocupado}
      cambioExterno={cambioEn !== null && cambioEn === previaMostrada.firma}
      onResolver={(nombre, proveedor) => {
        anotarFoco(nombre);
        imp.resolver(nombre, proveedor);
      }}
      onQuitarResolucion={(nombre) => {
        anotarFoco(nombre);
        imp.quitarResolucion(nombre);
      }}
      onContactoCompletado={(nombre) => {
        anotarFoco(nombre);
        imp.reprevisualizar();
      }}
      onReprevisualizar={() => {
        anotarFoco(null);
        imp.reprevisualizar();
      }}
    />
  ) : null;

  const columnaMapeada = imp.mapeo.unidades;
  const ctx: ContextoCorrector = {
    archivoNombre: archivo?.nombre ?? "",
    perfilId,
    veModalidadMarcas,
    omitidas: reporteMostrado?.omitidas ?? [],
    porCorregir,
    unidadesDeFila: (fila) => {
      const v = columnaMapeada ? archivo?.filas[fila - 1]?.[columnaMapeada] : undefined;
      return v !== undefined && /^\d+$/.test(v.trim()) ? Number(v.trim()) : null;
    },
    ocupado,
    onCorregir: (l) => {
      anotarFocoGrupo(abierto?.foco ?? null);
      imp.corregir(l);
    },
    onMaestroCreado: (l) => {
      anotarFocoGrupo(abierto?.foco ?? null);
      imp.maestroCreado(l);
    },
  };

  async function descargarCorregido(r: ReporteImportacionComprasApi) {
    if (!archivo) return;
    setDescargando(true);
    try {
      await descargarArchivoCorregido({ archivo, mapeo: imp.mapeo, campos: CAMPOS, celdas: r.celdas_corregidas ?? [], pagos: archivo.pagos, resoluciones: imp.resoluciones.map((x) => ({ nombre: x.nombre, proveedor: x.proveedor.nombre })) });
    } catch (e) {
      imp.setError(`No se pudo armar el archivo corregido: ${mensajeError(e)}`);
    } finally {
      setDescargando(false);
    }
  }
  const reporteDescarga = final ?? previaVigente?.reporte ?? null;
  const puedeDescargar = reporteDescarga !== null && (reporteDescarga.celdas_corregidas ?? []).length > 0;
  const aplicadasTexto = final ? textoCorreccionesAplicadas(final.correcciones?.aplicadas ?? []) : null;

  return (
    <div className="space-y-6">
      {imp.error && <Alert onCerrar={() => imp.setError(null)}>{imp.error}</Alert>}

      <Card
        titulo="Plantilla y modo"
        descripcion="Descarga la plantilla, llénala con las compras y súbela. Trae la hoja COMPRAS para llenar, la hoja PAGOS para la forma de pago (también de compras que ya existen), una hoja INSTRUCCIONES con qué poner en cada columna y hojas con los valores válidos (géneros, mundos y líneas, marcas, proveedores, destinos, viajes y embarques). Cada línea necesita proveedor, fecha, referencia y número de línea: con eso, reimportar el mismo archivo no duplica nada. VIAJE, EMBARQUE y PAQUETE son opcionales: si un código no existe, al previsualizar lo eliges o lo creas."
      >
        <div className="space-y-3">
          <GuiaImportar />
          <div className="flex flex-wrap items-center gap-3">
            <Button variante="secundario" className="w-full sm:w-auto" onClick={() => void plantilla.descargar(cargaInicial)} disabled={plantilla.descargando}>
              {plantilla.descargando ? "Preparando plantilla…" : "Descargar plantilla (Excel)"}
            </Button>
          </div>
          {plantilla.aviso && (
            <Alert tono={plantilla.aviso.tono} onCerrar={plantilla.limpiarAviso}>
              {plantilla.aviso.texto}
            </Alert>
          )}
          {puedeCargaInicial ? (
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={marcada} onChange={setMarcada} label="Carga inicial de compras ya hechas" className="mt-0.5" />
              <span>
                <strong>Carga inicial de compras ya hechas.</strong> Solo para compras que ya se hicieron fuera de Vector2: entran a nombre de quien importa, con las unidades que ya
                recibieron (RECIBIDAS), y cuentan en el flujo desde ahora. Sin marcar, es el importador normal: las compras nuevas entran en Negociación.
              </span>
            </label>
          ) : null}
          {cargaInicial && (
            <>
              <Alert tono="aviso">Estas compras entran como OC emitida sin pasar por JPA ni SA y quedan marcadas «Sin aprobación».</Alert>
              <Field label="Motivo de la carga inicial*" hint={`Obligatorio; queda en el historial de cada compra (hasta ${MAX_MOTIVO_EVENTO} caracteres).`}>
                <Textarea rows={2} value={motivo} maxLength={MAX_MOTIVO_EVENTO} onChange={(e) => setMotivo(e.target.value)} aria-required />
              </Field>
            </>
          )}
          {!cargaInicial && (
            <Alert tono="info">
              {puedeCargaInicial
                ? `Las compras nuevas entran en Negociación, a tu nombre y con origen comprador: ${textoCuandoCuentanEnFrase()}. Si la referencia ya existe y está en negociación, se le agregan las líneas nuevas; si está en aprobación o tiene la OC emitida, esas filas se omiten (agrégale líneas desde la compra). La columna RECIBIDAS no aplica: solo es de la carga inicial.`
                : `Las compras nuevas entran en Negociación, a tu nombre y con origen comprador: ${textoCuandoCuentanEnFrase()}. Si la referencia ya existe y es una compra tuya en negociación, se le agregan las líneas nuevas; si está en aprobación, tiene la OC emitida o es de otra persona, esas filas se omiten (usa otra referencia o agrégale líneas desde la compra). La columna RECIBIDAS no aplica (solo es de la carga inicial, que hace el administrador).`}
            </Alert>
          )}
        </div>
      </Card>

      <PasoArchivo
        archivo={archivo}
        leyendo={imp.leyendo}
        descripcion="CSV o Excel (.xlsx, .xls) con la cabecera de la plantilla. Se lee en tu navegador; solo se envían las columnas mapeadas."
        hintHoja="El libro tiene varias hojas; elige la que contiene las compras. La hoja PAGOS se lee siempre."
        opcionNinguna={archivo?.pagos && archivo.pagos.conDatos > 0 ? { valor: SIN_HOJA_COMPRAS, texto: "Ninguna (solo la hoja PAGOS)" } : undefined}
        resumen={archivo ? resumenArchivo(archivo) : undefined}
        onElegir={imp.elegirArchivo}
        onCambiarHoja={imp.cambiarHoja}
      />

      {faltanEnPagos && <Alert tono="aviso">{faltanEnPagos} Por ahora se importarían solo las compras, sin forma de pago.</Alert>}

      {archivo && soloPagos && (
        <Card titulo="2. Revisar" descripcion="Este archivo no trae compras nuevas: solo completa la forma de pago de compras que ya existen, buscándolas por PROVEEDOR y REFERENCIA. No hay columnas que elegir.">
          <div className="flex flex-wrap items-center gap-2">
            <BotonesImportar
              mapeoCompleto
              enviando={imp.enviando}
              previaVigente={previaVigente !== null}
              previaDesactualizada={imp.previa !== null && previaVigente === null}
              aplicado={final !== null}
              nadaQueAplicar={previaVigente !== null && formasDePagoQueEntran(previaVigente.reporte.pagos) === 0}
              onEnviar={(modo) => void imp.enviar(modo)}
              textoAplicar={previaVigente ? textoAplicarPagos(previaVigente.reporte.pagos) : "Aplicar"}
            />
          </div>
        </Card>
      )}

      {archivo && !soloPagos && (
        <PasoMapeo
          campos={CAMPOS}
          columnas={archivo.columnas}
          mapeo={imp.mapeo}
          onCambiar={imp.setMapeo}
          descripcion="Detectado por nombre; corrígelo si hace falta. Proveedor, fecha, referencia, número de línea y unidades son obligatorios; el resto depende del tipo de línea. Si tu archivo repite el encabezado LINEA (el número y la línea de producto), renombra el primero a LINEA_ORDINAL."
        >
          <BotonesImportar
            mapeoCompleto={imp.mapeoCompleto}
            enviando={imp.enviando}
            previaVigente={previaVigente !== null}
            previaDesactualizada={imp.previa !== null && previaVigente === null}
            aplicado={final !== null}
            onEnviar={(modo) => void imp.enviar(modo)}
            textoAplicar={previaVigente ? textoAplicarImportacion(previaVigente.reporte) : "Aplicar"}
          />
        </PasoMapeo>
      )}

      {archivo && (
        // Contenedor estable de la vista previa y del resultado (QA 08k, §4.1): no se desmonta al resolver un proveedor; el foco espera aquí.
        <div id={ID_VISTA_PREVIA_IMPORTAR} tabIndex={-1} role="region" aria-label="Previsualización de la importación" aria-busy={ocupado} className="space-y-6 outline-none">
          {desactualizada && imp.automatica && <AvisoPreviaRehaciendo fallo={imp.noSeRehizo} />}
          {desactualizada && !imp.automatica && (
            <Alert tono="aviso">
              La previsualización no incluye tus últimas correcciones: con más de {formatearNumero(UMBRAL_PREVIA_AUTOMATICA)} filas no se rehace sola.{" "}
              {imp.pendientes > 0 && (
                <Button tamano="sm" className="mt-2 w-full tactil:min-h-11 sm:ml-2 sm:mt-0 sm:w-auto" disabled={ocupado} onClick={imp.reprevisualizar}>
                  {textoRevisarDeNuevo(imp.pendientes)}
                </Button>
              )}
            </Alert>
          )}
          {puedeDescargar && (
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" disabled={descargando} onClick={() => reporteDescarga && void descargarCorregido(reporteDescarga)}>
                {descargando ? "Preparando el archivo…" : "Descargar archivo corregido"}
              </Button>
              <span className="text-xs text-tinta-suave">Tu archivo con las celdas corregidas y una columna CORRECCIONES que dice qué cambió.</span>
            </div>
          )}

          {previaMostrada && !final && (
            <ReporteImportacionCompras
              key={imp.clavePrevia}
              titulo="3. Previsualización"
              reporte={previaMostrada.reporte}
              nombreArchivo={archivo.nombre}
              porResolver={bloquePorResolver}
              correccion={{
                correcciones: imp.correccionesPantalla,
                ocupado,
                onAbrir: setAbierto,
                onQuitar: (clave, foco) => {
                  anotarFocoGrupo(foco);
                  imp.quitarCorreccion(clave);
                },
              }}
            />
          )}

          {final && (
            <>
              <Alert tono={final.no_aplicadas.length === 0 && totalesAgrupadores(final.agrupadores ?? []).no_asignado === 0 && !(final.pagos?.avisos ?? []).some((a) => a.codigo === "pago_no_aplicado") ? "exito" : "alerta"}>
                {final.no_aplicadas.length === 0 ? "Importación aplicada. " : `Importación aplicada con ${plural(final.no_aplicadas.length, "compra sin aplicar", "compras sin aplicar")}: pulsa Previsualizar otra vez y aplica de nuevo; se completará lo que falte. `}
                {resumen(final)}
                {!esSoloPagos(final) && final.pagos && final.pagos.filas > 0 && <> {textoResumenPagos(final.pagos, true)}</>}
                <span className="mt-2 flex flex-wrap gap-2">
                  <Button tamano="sm" className="tactil:min-h-11" onClick={onAplicado}>
                    Ver las compras
                  </Button>
                  {formasDePagoQueEntran(final.pagos) > 0 && (
                    <EnlaceBoton href="/compras/pagos" variante="secundario" tamano="sm" className="tactil:min-h-11">
                      Ver Pagos comprometidos
                    </EnlaceBoton>
                  )}
                </span>
              </Alert>
              {aplicadasTexto && <Alert tono="info">{aplicadasTexto}</Alert>}
              {diferencias.length > 0 && (
                <Alert tono="aviso">
                  {diferencias.map((t) => (
                    <span key={t} className="block">
                      {t}
                    </span>
                  ))}
                </Alert>
              )}
              <SinFormaPagoImportacion compras={final.sin_forma_de_pago} />
              <ReporteImportacionCompras titulo="4. Resultado" reporte={final} nombreArchivo={archivo.nombre} />
            </>
          )}
        </div>
      )}
      {abierto && reporteMostrado && !final && <CorrectorDeGrupo key={abierto.grupo.clave} grupo={abierto.grupo} ctx={ctx} onCerrar={() => setAbierto(null)} />}
      {guardia.pedido && (
        <DialogoConfirmar
          titulo="¿Salir sin aplicar?"
          mensaje={textoAvisoSalida(imp.sinAplicar)}
          confirmar="Salir sin aplicar"
          cancelar="Seguir corrigiendo"
          onConfirmar={() => void guardia.salir()}
          onCancelar={guardia.seguir}
        />
      )}
      {imp.dialogoConfirmar}
    </div>
  );
}

/**
 * Sobre la vista previa desactualizada (hasta 2 000 filas): «Rehaciendo…» mientras va la petición y, si falló (QA H5 de la 08n: 429, 413,
 * 400…), que no se pudo rehacer; el motivo sale en el recuadro de error de arriba y «Aplicar» sigue deshabilitado (la firma no cambió).
 */
export function AvisoPreviaRehaciendo({ fallo }: { fallo: boolean }) {
  return (
    <p className={fallo ? "text-sm text-aviso" : "text-sm text-tinta-suave"} aria-live="polite">
      {textoPreviaRehaciendo(fallo)}
    </p>
  );
}

/** Lo leído del archivo, para la línea bajo el selector: «plantilla.xlsx · hoja COMPRAS · 12 filas · hoja PAGOS · 34 filas». */
function resumenArchivo(a: ArchivoCompras): ReactNode {
  return (
    <>
      <strong className="break-all text-tinta">{a.nombre}</strong>
      {!a.soloPagos && (
        <>
          {a.hoja && (
            <>
              {" "}
              · hoja <strong className="text-tinta">{a.hoja}</strong>
            </>
          )}{" "}
          · {plural(a.filas.length, "fila", "filas")}
        </>
      )}
      {a.pagos && a.pagos.faltan.length === 0 && (
        <>
          {" "}
          · hoja <strong className="text-tinta">{a.pagos.hoja}</strong> · {plural(a.pagos.conDatos, "pago", "pagos")}
          {a.pagos.ejemplos > 0 && " (sin contar las filas de ejemplo)"}
        </>
      )}
    </>
  );
}

function ListaGuia({ puntos }: { puntos: readonly PuntoGuia[] }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-5">
      {puntos.map((p) => (
        <li key={p.texto}>
          {p.texto}
          {p.sub && (
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {p.sub.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

const COLUMNAS_MODALIDADES: Columna<readonly string[]>[] = ENCABEZADO_MODALIDADES_GUIA.map((titulo, i) => ({ clave: String(i), titulo, render: (f) => (i === 0 ? <span className="font-medium">{f[i]}</span> : <span className="text-xs">{f[i]}</span>) }));

/** «¿Cómo lleno el archivo?» (ficha 08n §4.1 y 08p §4.4): el mismo texto de la hoja INSTRUCCIONES, plegado bajo el título. */
export function GuiaImportar() {
  return (
    <details className="rounded-lg border border-borde bg-superficie">
      <summary className="cursor-pointer px-4 py-2 text-sm font-medium tactil:min-h-11">¿Cómo lleno el archivo?</summary>
      <div className="space-y-2 px-4 pb-4 text-sm">
        <p className="font-semibold">{TITULO_GUIA_IMPORTAR}</p>
        <ListaGuia puntos={PUNTOS_GUIA_IMPORTAR} />
        <p className="pt-3 font-semibold">{TITULO_GUIA_PAGOS}</p>
        <ListaGuia puntos={PUNTOS_GUIA_PAGOS} />
        <div className="hidden md:block">
          <DataTable etiqueta="Las cinco formas de pago" columnas={COLUMNAS_MODALIDADES} filas={[...FILAS_MODALIDADES_GUIA]} claveFila={(f) => f[0]} />
        </div>
        <TarjetasDeColumnas className="space-y-2 md:hidden" etiqueta="Las cinco formas de pago" columnas={COLUMNAS_MODALIDADES} filas={FILAS_MODALIDADES_GUIA} claveFila={(f) => f[0]} ancho={{ "0": 3, "1": 3, "2": 3 }} />
      </div>
    </details>
  );
}

/** QA 08k generalizado (08n §4.5): las claves de foco en el orden de la pantalla, las tarjetas y luego las filas con algo que corregir aquí. */
export function ordenFocoGrupos(porCorregir: readonly PorCorregirApi[], omitidas: readonly FilaOmitidaCompra[]): string[] {
  const conGrupo = gruposPorFila(porCorregir);
  return [...gruposEnTarjeta(porCorregir).map((g) => g.clave), ...omitidas.filter((o) => conGrupo.has(o.fila)).map((o) => claveFocoFila(o.fila))];
}

/** Adónde va el foco al volver la vista previa tras una corrección: la tarjeta o fila siguiente, el encabezado de «Por corregir» o el resumen. */
function destinoFocoGrupo(resuelto: string | null, antes: readonly string[], ahora: readonly string[]): HTMLElement | null {
  const clave = siguientePorResolver(antes, resuelto, ahora);
  const todos = [...document.querySelectorAll<HTMLElement>(`[${ATRIBUTO_FOCO_GRUPO}]`)];
  const el = clave === null ? undefined : todos.find((x) => x.getAttribute(ATRIBUTO_FOCO_GRUPO) === clave);
  return el ?? todos.find((x) => x.getAttribute(ATRIBUTO_FOCO_GRUPO) === "bloque") ?? document.getElementById(ID_RESUMEN_VISTA_PREVIA);
}

/** Lo que la vista previa suma con las correcciones de la 08n: el bloque «Por corregir» y la columna «Corregir» de la tabla. */
export type CorreccionReporte = {
  bloque: ReactNode;
  columnaAccion: { titulo: string; render: (o: FilaOmitidaCompra) => ReactNode };
  filtroExtra: { id: string; label: string; pasa: (o: FilaOmitidaCompra) => boolean };
  aviso: ReactNode;
};

export const AVISO_FILAS_CORREGIBLES: ReactNode = (
  <>
    <strong>Estas filas NO se cargarán todavía.</strong> Las que tienen un botón en «Corregir» se arreglan aquí mismo; las demás, en el archivo. También puedes aplicar ahora para cargar
    solo las válidas.
  </>
);

/** Lo que la pantalla le pasa al reporte para las correcciones (las hechas, si hay algo en vuelo y qué hacer al abrir o quitar). */
export type EntradaCorreccionReporte = {
  correcciones: readonly CorreccionPantalla[];
  ocupado: boolean;
  onAbrir: (a: Apertura) => void;
  onQuitar: (clave: string, foco: string) => void;
};

/** Arma el bloque «Por corregir», la columna «Corregir», el chip «Se corrigen aquí (n)» y el aviso de la tabla (puro salvo los callbacks). */
export function armarCorreccionReporte({
  reporte,
  correcciones,
  ocupado,
  onAbrir,
  onQuitar,
}: {
  reporte: ReporteImportacionComprasApi;
  correcciones: readonly CorreccionPantalla[];
  ocupado: boolean;
  onAbrir: (a: Apertura) => void;
  onQuitar: (clave: string, foco: string) => void;
}): CorreccionReporte {
  const porCorregir = reporte.por_corregir ?? [];
  const porFila = gruposPorFila(porCorregir);
  const hechasPorFila = correccionesPorFila(correcciones);
  const aqui = filasCorregiblesAqui(reporte);
  return {
    bloque: <PorCorregirImportacion porCorregir={porCorregir} correcciones={correcciones} descartadas={reporte.correcciones?.descartadas ?? []} ocupado={ocupado} onAbrir={onAbrir} onQuitar={onQuitar} />,
    columnaAccion: {
      titulo: "Corregir",
      render: (o) => <CeldaCorregir fila={o} grupos={porFila.get(o.fila) ?? []} hechas={hechasPorFila.get(o.fila) ?? []} ocupado={ocupado} onAbrir={onAbrir} />,
    },
    filtroExtra: { id: "se_corrigen_aqui", label: "Se corrigen aquí", pasa: (o) => aqui.has(o.fila) },
    aviso: AVISO_FILAS_CORREGIBLES,
  };
}

export function ReporteImportacionCompras({
  titulo,
  reporte,
  nombreArchivo,
  porResolver = null,
  correccion,
}: {
  titulo: string;
  reporte: ReporteImportacionComprasApi;
  nombreArchivo: string;
  /** 08k: el bloque «Proveedores por resolver» (solo en la previsualización), antes de las tablas. */
  porResolver?: ReactNode;
  /** 08n: las correcciones hechas y qué hacer al abrir o quitar una: «Por corregir», la columna «Corregir» y su chip (solo en la previsualización). */
  correccion?: EntradaCorreccionReporte;
}) {
  const aplicado = reporte.modo === "aplicar";
  const acciones = correccion ? armarCorreccionReporte({ reporte, ...correccion }) : undefined;
  const resumenErrores = aplicado ? null : textoResumenErrores(reporte);
  // §3.1 (I2): los avisos «una fecha se leyó como su mes» van en una sola línea plegable, no uno por fila.
  const fechasLeidas = reporte.avisos.filter((a) => a.aviso === "fecha_leida_como_mes");
  const nFechasLeidas = reporte.resumen?.fechas_leidas_como_mes ?? fechasLeidas.length;
  const otrosAvisos = reporte.avisos.filter((a) => a.aviso !== "fecha_leida_como_mes");
  const lineasNuevas = reporte.compras_a_crear.reduce((a, c) => a + c.lineas_nuevas, 0);
  // 08p E2: la hoja PAGOS. `traePagos`: el archivo la trae con algo escrito; `soloPagos`: no trae compras.
  const pagos = reporte.pagos;
  const traePagos = (pagos?.filas ?? 0) > 0;
  const soloPagos = esSoloPagos(reporte);
  const sinForma = aplicado ? null : textoSinFormaDePagoPrevista(reporte, traePagos);
  const pagosFuera = !aplicado && pagos ? textoPagosFuera(resumenPagosImportacion(pagos), false) : null;

  const columnasCompras: Columna<CompraImportacionApi>[] = [
    { clave: "proveedor", titulo: "Proveedor", render: (c) => <span className="font-medium">{c.proveedor}</span> },
    { clave: "referencia", titulo: "Referencia", render: (c) => c.referencia },
    { clave: "fecha", titulo: "Fecha", render: (c) => c.fecha_compra },
    { clave: "moneda", titulo: "Moneda", render: (c) => c.moneda },
    { clave: "lineas", titulo: "Líneas", className: "text-right", render: (c) => <span className="num">{c.lineas}</span> },
    { clave: "nuevas", titulo: "Nuevas", className: "text-right", render: (c) => <span className="num">{c.lineas_nuevas}</span> },
    { clave: "existente", titulo: "Compra", render: (c) => (c.existente ? <span className="text-xs">se agregan a {c.existente.numero}</span> : <Badge tono="exito">Compra nueva</Badge>) },
    // 08p E2: con la que QUEDA la compra. `undefined`: otra persona la definió entretanto.
    ...(reporte.compras_a_crear.some((c) => c.forma_pago !== undefined)
      ? [{ clave: "forma_pago", titulo: "Forma de pago", render: (c) => (c.forma_pago ? <span className="text-xs">{textoModalidad(c.forma_pago)}</span> : c.forma_pago === null ? <span className="text-xs text-aviso">{aplicado ? "sin forma de pago" : "se importará sin forma de pago"}</span> : "—") } satisfies Columna<CompraImportacionApi>]
      : []),
  ];

  const columnasLineas: Columna<LineaImportacionApi>[] = [
    { clave: "fila", titulo: "Fila", render: (l) => <span className="font-mono text-xs">{l.fila}</span> },
    { clave: "clave", titulo: "Compra · línea", render: (l) => <span className="text-xs">{l.clave.split("|").join(" · ")}</span> },
    {
      clave: "clasificacion",
      titulo: "Estado",
      render: (l) => {
        const c = ETIQUETA_CLASIFICACION[l.clasificacion];
        return (
          <span className="flex flex-col gap-0.5">
            <span className="flex flex-wrap gap-1">
              <Badge tono={c.tono}>{c.texto}</Badge>
              {l.corregida && l.corregida.length > 0 && <Badge tono="marca">corregida</Badge>}
            </span>
            {l.cambios.length > 0 && <span className="text-[11px] text-tinta-suave">{l.cambios.join("; ")}</span>}
          </span>
        );
      },
    },
    { clave: "tipo", titulo: "Tipo", render: (l) => <span className="text-xs">{ETIQUETA_TIPO_LINEA[l.tipo]}</span> },
    {
      clave: "donde",
      titulo: "GML / marca",
      render: (l) => (
        <span className="text-xs">
          {l.ruta ?? "al barrer"}
          <span className="block text-tinta-suave">{l.marca ?? l.agrupacion_marca ?? "—"}</span>
        </span>
      ),
    },
    { clave: "unidades", titulo: "Unidades", className: "text-right", render: (l) => <span className="num">{unidades(l.unidades)}</span> },
    { clave: "recibidas", titulo: "Recibidas", className: "text-right", render: (l) => <span className="num">{unidades(l.recibidas)}</span> },
    { clave: "entregas", titulo: "Entregas", render: (l) => <span className="whitespace-nowrap text-xs">{l.entregas.map((e) => `${mesCorto(e.periodo)} · ${unidades(e.unidades)}`).join(" | ") || "—"}</span> },
    { clave: "avisos", titulo: "Avisos", render: (l) => (l.avisos.length === 0 ? <span className="text-tinta-suave">—</span> : <span className="flex flex-col gap-0.5 text-[11px] text-alerta">{l.avisos.map((a) => <span key={a}>⚠ {ETIQUETA_AVISO[a]}</span>)}</span>) },
  ];

  const columnasAplicadas: Columna<AplicadaImportacionApi>[] = [
    { clave: "numero", titulo: "Compra", render: (a) => <span className="font-medium">{a.numero}</span> },
    { clave: "clave", titulo: "Clave", render: (a) => <span className="text-xs">{a.clave.split("|").join(" · ")}</span> },
    { clave: "lineas", titulo: "Líneas", className: "text-right", render: (a) => <span className="num">{a.lineas}</span> },
  ];
  const columnasNoAplicadas: Columna<NoAplicadaImportacionApi>[] = [
    { clave: "proveedor", titulo: "Proveedor", render: (n) => n.proveedor },
    { clave: "referencia", titulo: "Referencia", render: (n) => n.referencia },
    { clave: "motivo", titulo: "Motivo", render: (n) => <span className="text-xs text-alerta">{n.mensaje}</span> },
  ];

  return (
    <Card titulo={titulo} descripcion={soloPagos && pagos ? `${plural(pagos.filas, "fila leída", "filas leídas")} de la hoja PAGOS` : descripcionTotales(reporte.totales)}>
      <div className="space-y-5">
        {/* QA 08k (§4.1): el resumen de la vista previa, adonde va el foco tras resolver el último proveedor si ya no queda el bloque. */}
        {!aplicado && (porResolver !== null || soloPagos) && (
          <p id={ID_RESUMEN_VISTA_PREVIA} tabIndex={-1} className="text-sm font-medium text-tinta outline-none">
            {resumen(reporte)}
            {!soloPagos && traePagos && pagos && <> {textoResumenPagos(pagos, false)}</>}
          </p>
        )}
        {pagosFuera && <p className="-mt-3 text-sm text-tinta">{pagosFuera} Más abajo está el motivo de cada una.</p>}
        {resumenErrores && <p className="-mt-3 text-sm text-tinta">{resumenErrores}</p>}
        {!soloPagos && reporte.totales.nuevas === 0 && reporte.omitidas.length === 0 && (
          <Alert tono="info">{traePagos ? "Todas las líneas de compra del archivo ya existen con el mismo contenido: solo queda por mirar su forma de pago." : "Nada que cargar: todas las líneas del archivo ya existen con el mismo contenido."}</Alert>
        )}
        {sinForma && <Alert tono="aviso">{sinForma}</Alert>}

        {!soloPagos && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Tarjeta
            titulo={aplicado ? "Se crearon" : "Se crearán"}
            tono="exito"
            filas={[
              ["Compras", reporte.compras_a_crear.filter((c) => !c.existente).length],
              ["Líneas nuevas", lineasNuevas],
            ]}
          />
          <Tarjeta
            titulo="Ya existían"
            tono="neutro"
            filas={[
              ["Líneas iguales", reporte.totales.iguales],
              ["Líneas cambiadas", reporte.totales.cambiadas],
            ]}
          />
          <Tarjeta titulo="Omitidas" tono={reporte.omitidas.length > 0 ? "alerta" : "neutro"} filas={[["Filas", reporte.omitidas.length]]} />
        </div>
        )}
        {!soloPagos && reporte.k_prima && <p className="-mt-3 text-xs text-tinta-suave">Último mes publicado: {mesCorto(reporte.k_prima)}. Las entregas hasta ese mes sin unidades recibidas quedarán vencidas y la conciliación las mostrará.</p>}

        {porResolver}

        {acciones?.bloque}

        {pagos && <PagosImportacion pagos={pagos} aplicado={aplicado} nombreArchivo={nombreArchivo} />}

        {reporte.compras_a_crear.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Compras ({formatearNumero(reporte.compras_a_crear.length)})</h3>
            <DataTable etiqueta="Compras del archivo" columnas={columnasCompras} filas={reporte.compras_a_crear} claveFila={(c) => c.clave} />
          </div>
        )}

        {reporte.lineas.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Líneas ({formatearNumero(reporte.lineas.length)})</h3>
            <DataTable etiqueta="Líneas del archivo" columnas={columnasLineas} filas={reporte.lineas} claveFila={(l) => l.clave} />
          </div>
        )}

        {nFechasLeidas > 0 && (
          <details className="text-xs text-tinta-suave">
            <summary className="cursor-pointer">
              {textoFechasLeidas(nFechasLeidas)}: revisa que sea el correcto (la fecha venía en otra forma, como 15/12/2026 o dic-26).
            </summary>
            {fechasLeidas.length > 0 && <p className="mt-1">Filas: {fechasLeidas.map((a) => a.fila).join(", ")}.</p>}
          </details>
        )}

        {otrosAvisos.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Avisos ({otrosAvisos.length})</h3>
            <ul className="space-y-1 text-xs text-alerta">
              {otrosAvisos.map((a, i) => (
                <li key={`${a.fila}-${a.aviso}-${i}`}>
                  ⚠ Fila {a.fila}: {ETIQUETA_AVISO[a.aviso]}
                  {a.detalle ? ` (${a.detalle})` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}

        <ReporteAgrupadoresCompras filas={reporte.agrupadores ?? []} aplicado={aplicado} />

        <ReporteOcCompras filas={reporte.oc ?? []} aplicado={aplicado} />

        {aplicado && reporte.aplicadas.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Compras aplicadas ({reporte.aplicadas.length})</h3>
            <DataTable etiqueta="Compras aplicadas" columnas={columnasAplicadas} filas={reporte.aplicadas} claveFila={(a) => a.compra_id} />
          </div>
        )}
        {aplicado && reporte.no_aplicadas.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Compras que no se aplicaron ({reporte.no_aplicadas.length})</h3>
            <DataTable etiqueta="Compras que no se aplicaron" columnas={columnasNoAplicadas} filas={reporte.no_aplicadas} claveFila={(n) => n.clave} />
          </div>
        )}

        {reporte.omitidas.length > 0 && (
          <TablaErrores
            errores={reporte.omitidas}
            todas={reporte.omitidas}
            aplicado={aplicado}
            nombreArchivo={nombreArchivo}
            columnasFila={COLUMNAS_FILA}
            etiquetas={ETIQUETA_MOTIVO_OMISION_COMPRA}
            motivosCorregibles={MOTIVOS_CORREGIBLES}
            columnaAccion={acciones?.columnaAccion}
            filtroExtra={acciones?.filtroExtra}
            aviso={acciones?.aviso}
          />
        )}
      </div>
    </Card>
  );
}

/**
 * La columna `OC` del archivo, por compra (ficha 08b-1b §3.7): «OC registrada», «OC cambiada: A → B», «sin cambio» u «omitida» con su motivo.
 * Una OC omitida no frena la compra ni sus líneas. Los avisos (`oc_de_otro_proveedor`) no bloquean. Sin filas (el archivo no trae `OC`),
 * no se muestra nada.
 */
export function ReporteOcCompras({ filas, aplicado }: { filas: readonly OcImportacionApi[]; aplicado: boolean }) {
  if (filas.length === 0) return null;
  const t = totalesOc(filas);
  const columnas: Columna<OcImportacionApi>[] = [
    { clave: "compra", titulo: "Compra", render: (f) => (f.compra ? <span className="font-medium">{f.compra.numero}</span> : <span className="text-xs text-tinta-suave">compra nueva</span>) },
    {
      clave: "origen",
      titulo: "Proveedor · referencia",
      render: (f) => (
        <span className="break-words text-xs">
          {f.proveedor}
          <span className="block text-tinta-suave">{f.referencia}</span>
        </span>
      ),
    },
    {
      clave: "oc",
      titulo: "OC",
      render: (f) => (
        <span className="break-all text-xs">
          {f.antes !== null && f.numero_oc !== null && f.antes !== f.numero_oc ? (
            <>
              <span className="text-tinta-suave">{f.antes}</span> → <span className="font-medium">{f.numero_oc}</span>
            </>
          ) : (
            <span className="font-medium">{f.numero_oc ?? f.antes ?? "—"}</span>
          )}
        </span>
      ),
    },
    {
      clave: "resultado",
      titulo: "Resultado",
      render: (f) => {
        const a = ETIQUETA_ACCION_OC[f.accion];
        return (
          <span className="flex flex-col items-start gap-0.5">
            <Badge tono={a.tono}>{aplicado ? a.aplicado : a.previsto}</Badge>
            {f.accion === "omitida" && f.motivo && <span className="text-xs text-alerta">{ETIQUETA_MOTIVO_OC[f.motivo]}</span>}
            {f.detalle && <span className="max-w-72 text-[11px] text-tinta-suave">{f.detalle}</span>}
            {f.avisos.map((av) => (
              <span key={av.aviso + av.detalle} className="max-w-72 text-[11px] text-alerta">
                ⚠ {av.detalle}
              </span>
            ))}
          </span>
        );
      },
    },
  ];
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Números de OC ({filas.length})</h3>
      <p className="text-xs text-tinta-suave">
        {aplicado ? "Registradas" : "Se registrarán"}: {t.registradas} · {aplicado ? "cambiadas" : "se cambiarán"}: {t.cambiadas} · sin cambio: {t.sinCambio} · {aplicado ? "no se aplicaron" : "no se aplicarán"}: {t.omitidas}. Una OC que no se
        aplica no frena la compra ni sus líneas.
      </p>
      <DataTable etiqueta="Números de OC" columnas={columnas} filas={[...filas]} claveFila={(f) => f.compra_clave} />
    </div>
  );
}
