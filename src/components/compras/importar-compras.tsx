"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Textarea } from "@/components/ui/form";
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
  type ReporteImportacionComprasApi,
} from "@/lib/compras/tipos-api";
import { formatearNumero, plural } from "@/lib/formato";
import { useProveedoresActivos } from "@/lib/compras/use-compras";
import { ATRIBUTO_FOCO_BLOQUE, ATRIBUTO_FOCO_TARJETA, ID_BLOQUE_POR_RESOLVER, ID_VISTA_PREVIA_IMPORTAR, ResolverProveedoresImportacion } from "./resolver-proveedores-importacion";
import { useRecomprobarContacto } from "./use-recomprobar-contacto";
import { mesCorto, unidades } from "./formato";
import { ReporteAgrupadoresCompras } from "./reporte-agrupadores-compras";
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
  textoAplicar,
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

/** 08k: el importador ya no crea proveedores, así que el resumen deja de decir «y N proveedores». */
function resumen(r: ReporteImportacionComprasApi): string {
  const verbo = r.modo === "aplicar" ? "Se crearon" : "Se crearán";
  const lineasNuevas = r.compras_a_crear.reduce((a, c) => a + c.lineas_nuevas, 0);
  return `${verbo} ${plural(r.compras_a_crear.length, "compra", "compras")} con ${plural(lineasNuevas, "línea nueva", "líneas nuevas")}.`;
}

function mensajeConfirmarAplicar(nombre: string, r: ReporteImportacionComprasApi, cargaInicial: boolean, esComprador: boolean): string {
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
 */
export function ImportarCompras({ onAplicado, onImportado, puedeCargaInicial = true }: { onAplicado: () => void; onImportado?: () => void; puedeCargaInicial?: boolean }) {
  // 08h: la casilla arranca desmarcada (la carga inicial se salta JPA y SA); quien no puede nunca manda `carga_inicial`.
  const [marcada, setMarcada] = useState(false);
  const [motivo, setMotivo] = useState("");
  const cargaInicial = puedeCargaInicial && marcada;
  const imp = useImportarCompras({ campos: CAMPOS, cargaInicial, motivo, confirmarAplicar: (nombre, r) => mensajeConfirmarAplicar(nombre, r, cargaInicial, !puedeCargaInicial), alAplicar: onImportado });
  const { archivo, previa, previaVigente, final } = imp;
  const plantilla = usePlantillaCompras();
  const porResolver = useMemo(() => previaVigente?.reporte.proveedores_por_resolver ?? [], [previaVigente]);
  // Los activos para «Elegir otro proveedor…», solo si hay algo por resolver.
  const activos = useProveedoresActivos(porResolver.length > 0 && !final);
  const opcionesActivos = useMemo(() => (activos.datos ? activos.datos.map((p) => ({ id: p.id, nombre: p.nombre, contacto_compras: p.contacto_compras })) : null), [activos.datos]);
  // §4.1: al volver a la pestaña, una lectura de los proveedores sin contacto de la tarjeta; si alguno lo completó, se ofrece volver a
  // previsualizar (nunca se reenvía el archivo solo). Se guarda la firma de la previsualización en la que se vio el cambio.
  const [cambioEn, setCambioEn] = useState<string | null>(null);
  const idsSinContacto = porResolver.flatMap((p) => (p.motivo === "sin_contacto" && p.proveedor ? [p.proveedor.id] : []));
  useRecomprobarContacto(final ? [] : idsSinContacto, () => setCambioEn(previaVigente?.firma ?? null));
  const ocupado = imp.enviando !== null;
  const diferencias = final && imp.previsto ? compararAplicadoConPrevisto(imp.previsto, final) : [];

  // QA 08k (§4.1): cada resolución cambia la firma y desmonta el bloque (o deshabilita el botón que tenía el foco). El foco no se pierde: mientras
  // se rehace la vista previa espera en el contenedor estable (`tabIndex=-1`, `aria-busy`) y, al volver, va a la tarjeta siguiente por resolver,
  // al encabezado del bloque o al resumen. Se anota la tarjeta resuelta y el orden de la lista en ese momento; el efecto corre tras cada
  // pintada (después de que el diálogo que se cerró intentara devolver el foco) y solo mueve el foco si se perdió o sigue en el contenedor.
  const focoPendiente = useRef<{ nombre: string | null; antes: string[] } | null>(null);
  const anotarFoco = (nombre: string | null) => {
    focoPendiente.current = { nombre, antes: porResolver.map((p) => p.nombre) };
  };
  useEffect(() => {
    const pendiente = focoPendiente.current;
    if (!pendiente) return;
    const contenedor = document.getElementById(ID_VISTA_PREVIA_IMPORTAR);
    const activo = document.activeElement;
    const focoPerdido = !activo || activo === document.body || !activo.isConnected || (activo instanceof HTMLButtonElement && activo.disabled);
    const accion = accionFocoImportador({ pendiente: true, ocupado, hayVistaPrevia: previaVigente !== null, focoPerdido, focoEnContenedor: activo !== null && activo === contenedor });
    if (!ocupado) focoPendiente.current = null;
    if (accion === "contenedor") contenedor?.focus();
    else if (accion === "destino") (destinoFocoTrasResolver(pendiente.nombre, pendiente.antes, porResolver.map((p) => p.nombre)) ?? contenedor)?.focus();
  });
  // Recalcula tras una resolución: la vista previa anterior ya no vale y la nueva no llegó.
  const recalculando = imp.enviando === "previsualizar" && previa !== null && previaVigente === null;

  const bloquePorResolver: ReactNode = previaVigente ? (
    <ResolverProveedoresImportacion
      porResolver={porResolver}
      resoluciones={imp.resoluciones}
      proveedores={opcionesActivos}
      ocupado={ocupado}
      cambioExterno={cambioEn !== null && cambioEn === previaVigente.firma}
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

  return (
    <div className="space-y-6">
      {imp.error && <Alert onCerrar={() => imp.setError(null)}>{imp.error}</Alert>}

      <Card
        titulo="Plantilla y modo"
        descripcion="Descarga la plantilla, llénala con las compras y súbela. Trae la hoja COMPRAS para llenar, una hoja INSTRUCCIONES con qué poner en cada columna y hojas con los valores válidos (géneros, mundos y líneas, marcas, agrupaciones, proveedores, destinos, viajes y embarques). Cada línea necesita proveedor, fecha, referencia y número de línea: con eso, reimportar el mismo archivo no duplica nada. VIAJE, EMBARQUE y PAQUETE son opcionales: ponen el viaje y el embarque de compras nuevas con códigos que ya existen en Viajes y embarques."
      >
        <div className="space-y-3">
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
        hintHoja="El libro tiene varias hojas; elige la que contiene las compras (la hoja MEZCLA de varias marcas se activa con la herramienta del comprador)."
        onElegir={imp.elegirArchivo}
        onCambiarHoja={imp.cambiarHoja}
      />

      {archivo && (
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
            previaDesactualizada={previa !== null && previaVigente === null}
            aplicado={final !== null}
            onEnviar={(modo) => void imp.enviar(modo)}
            textoAplicar={previaVigente ? textoAplicar(porResolver) : "Aplicar"}
          />
        </PasoMapeo>
      )}

      {archivo && (
        // Contenedor estable de la vista previa y del resultado (QA 08k, §4.1): no se desmonta al resolver un proveedor; el foco espera aquí.
        <div id={ID_VISTA_PREVIA_IMPORTAR} tabIndex={-1} role="region" aria-label="Previsualización de la importación" aria-busy={ocupado} className="space-y-6 outline-none">
          {recalculando && <p className="text-sm text-tinta-suave">Rehaciendo la previsualización…</p>}

          {previaVigente && !final && (
            <ReporteImportacionCompras key={previaVigente.firma} titulo="3. Previsualización" reporte={previaVigente.reporte} nombreArchivo={archivo.nombre} porResolver={bloquePorResolver} />
          )}

          {final && (
            <>
              <Alert tono={final.no_aplicadas.length === 0 && totalesAgrupadores(final.agrupadores ?? []).no_asignado === 0 ? "exito" : "alerta"}>
                {final.no_aplicadas.length === 0 ? "Importación aplicada. " : `Importación aplicada con ${plural(final.no_aplicadas.length, "compra sin aplicar", "compras sin aplicar")}: pulsa Previsualizar otra vez y aplica de nuevo; se completará lo que falte. `}
                {resumen(final)}
                <span className="ml-3">
                  <Button tamano="sm" onClick={onAplicado}>
                    Ver las compras
                  </Button>
                </span>
              </Alert>
              {diferencias.length > 0 && (
                <Alert tono="aviso">
                  {diferencias.map((t) => (
                    <span key={t} className="block">
                      {t}
                    </span>
                  ))}
                </Alert>
              )}
              <ReporteImportacionCompras titulo="4. Resultado" reporte={final} nombreArchivo={archivo.nombre} />
            </>
          )}
        </div>
      )}
      {imp.dialogoConfirmar}
    </div>
  );
}

export function ReporteImportacionCompras({
  titulo,
  reporte,
  nombreArchivo,
  porResolver = null,
}: {
  titulo: string;
  reporte: ReporteImportacionComprasApi;
  nombreArchivo: string;
  /** 08k: el bloque «Proveedores por resolver» (solo en la previsualización), antes de las tablas. */
  porResolver?: ReactNode;
}) {
  const aplicado = reporte.modo === "aplicar";
  const lineasNuevas = reporte.compras_a_crear.reduce((a, c) => a + c.lineas_nuevas, 0);

  const columnasCompras: Columna<CompraImportacionApi>[] = [
    { clave: "proveedor", titulo: "Proveedor", render: (c) => <span className="font-medium">{c.proveedor}</span> },
    { clave: "referencia", titulo: "Referencia", render: (c) => c.referencia },
    { clave: "fecha", titulo: "Fecha", render: (c) => c.fecha_compra },
    { clave: "moneda", titulo: "Moneda", render: (c) => c.moneda },
    { clave: "lineas", titulo: "Líneas", className: "text-right", render: (c) => <span className="num">{c.lineas}</span> },
    { clave: "nuevas", titulo: "Nuevas", className: "text-right", render: (c) => <span className="num">{c.lineas_nuevas}</span> },
    { clave: "existente", titulo: "Compra", render: (c) => (c.existente ? <span className="text-xs">se agregan a {c.existente.numero}</span> : <Badge tono="exito">Compra nueva</Badge>) },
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
            <span>
              <Badge tono={c.tono}>{c.texto}</Badge>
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
    <Card titulo={titulo} descripcion={descripcionTotales(reporte.totales)}>
      <div className="space-y-5">
        {/* QA 08k (§4.1): el resumen de la vista previa, adonde va el foco tras resolver el último proveedor si ya no queda el bloque. */}
        {!aplicado && porResolver !== null && (
          <p id={ID_RESUMEN_VISTA_PREVIA} tabIndex={-1} className="text-sm font-medium text-tinta outline-none">
            {resumen(reporte)}
          </p>
        )}
        {reporte.totales.nuevas === 0 && reporte.omitidas.length === 0 && <Alert tono="info">Nada que cargar: todas las líneas del archivo ya existen con el mismo contenido.</Alert>}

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
        {reporte.k_prima && <p className="-mt-3 text-xs text-tinta-suave">Último mes publicado: {mesCorto(reporte.k_prima)}. Las entregas hasta ese mes sin unidades recibidas quedarán vencidas y la conciliación las mostrará.</p>}

        {porResolver}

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

        {reporte.avisos.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Avisos ({reporte.avisos.length})</h3>
            <ul className="space-y-1 text-xs text-alerta">
              {reporte.avisos.map((a, i) => (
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
