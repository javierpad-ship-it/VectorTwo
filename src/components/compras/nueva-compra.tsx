"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { BotonVolver } from "@/components/ui/boton-volver";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { EmptyState } from "@/components/ui/empty-state";
import { idCampo, type CampoFormulario } from "@/components/ui/errores-formulario";
import { Field, LeyendaObligatorios, Select } from "@/components/ui/form";
import { ResumenErrores } from "@/components/ui/resumen-errores";
import { useFocoAlFallar } from "@/components/ui/use-foco-al-fallar";
import { useConfirmar } from "@/components/ui/use-confirmar";
import type { OpcionViajeApi } from "@/lib/compras/agrupadores/tipos-api";
import type { LineaCapturaCuerpo } from "@/lib/compras/esquemas";
import { MAX_LINEAS_COMPRA } from "@/lib/compras/tipos";
import type { RespuestaCrearCompraApi } from "@/lib/compras/tipos-api";
import { llegadasDeCompra } from "@/lib/compras/pagos";
import { crearCompra, useAccion, useFichaProveedorPagos, useIgvVigente } from "@/lib/compras/use-compras";
import { useFilaFlujo } from "@/lib/flujo/use-flujo";
import type { ProveedorFichaApi } from "@/lib/proveedores/tipos-api";
import { dinero, mesLargo, unidades } from "./formato";
import { DialogoContactoProveedor } from "@/components/proveedores/dialogo-contacto-proveedor";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { AvisoContactoProveedor } from "./aviso-contacto-proveedor";
import { useRecomprobarContacto } from "./use-recomprobar-contacto";
import { textoAvisoNuevaCompra } from "./vista-contacto-proveedor";
import { useGuardiaSalida } from "./use-guardia-salida";
import { usePlantillaCompras } from "./use-plantilla-compras";
import { CamposCabecera, camposCabecera, type AltaViajeCaptura, type ProveedorCaptura } from "./formulario-cabecera";
import { DialogoLinea, type ReferenciaLinea } from "./formulario-linea";
import { RecuadroHueco } from "./recuadro-hueco";
import { destinoErrorPagos, EditorPagos } from "./editor-pagos";
import { borradorInicial, propuestaConIgv, validarPagos, valorDeLineasNuevas, valorDelBorrador, type BorradorPagos } from "./vista-pagos";
import {
  cabeceraVacia,
  lineaDelError,
  lineaVacia,
  mesesLlegada,
  mesInicialLinea,
  resumenLinea,
  TEXTO_CUANDO_CUENTA,
  totalesCaptura,
  validarNuevaCompra,
  type BorradorCabecera,
  type BorradorLinea,
  type CatalogoCaptura,
} from "./vista-captura";
import {
  agrupacionDelHueco,
  aporteAlHueco,
  aporteConPosibles,
  claveDeContexto,
  entregasComoSaldo,
  estadoReferencia,
  lineaPropuesta,
  normalizarContexto,
  referenciaHueco,
  resumenPropuesta,
  TEXTO_ENLACE_INVALIDO,
  textoReferenciaLinea,
  type ContextoHueco,
} from "./vista-hueco-compra";

/**
 * Ficha 08i (§4.2): la compra nueva que nace desde «Comprar» en un hueco. `contexto` viene de la URL (ya validado); `mesesTarjeta`, los `N`
 * meses por defecto si el enlace no los trae; `rolLimitado`, si quien mira es el comprador (para «Responsable: …»).
 */
export type HuecoCaptura = { contexto: ContextoHueco; mesesTarjeta: number; rolLimitado: boolean };

type LineaLista = { borrador: BorradorLinea; cuerpo: LineaCapturaCuerpo };

/**
 * «Nueva compra» (ficha 08g §4.1; los tres roles): una sola página con la cabecera, las líneas (una tarjeta por línea con su resumen en dos
 * renglones, [Editar] y [Quitar], y «+ Agregar línea» que abre el formulario de línea) y el total de unidades y de costo. «Guardar compra»
 * manda todo en UNA petición (`POST /api/compras`): una sola compra en negociación, sin compras a medias; el botón se deshabilita mientras envía para no
 * crear dos con un doble toque. Un rechazo de una línea (`detalle.linea`) marca su tarjeta y abre su formulario con el texto de la API. Salir
 * con cambios sin guardar pide confirmación por cualquier camino: «Volver», Atrás del navegador, un enlace del menú o cerrar la pestaña
 * (`useGuardiaSalida`).
 *
 * 08k (§4.2): al elegir (o crear al vuelo) un proveedor sin contacto para compras, el aviso bajo el selector (tono `aviso`) con [Completar
 * contacto]; «Guardar compra» sigue habilitado (crear el borrador no se bloquea: el bloqueo llega al emitir la OC).
 */
export function NuevaCompra({
  catalogo,
  proveedores,
  onProveedorCreado,
  onProveedorActualizado,
  viajes,
  altaViaje = null,
  viajeInicial,
  hoy,
  onCreada,
  onSalir,
  hueco = null,
  huecoInvalido = false,
  subirExcel = null,
}: {
  /**
   * «Subir desde Excel» y «Descargar plantilla» junto al título: la vía del importador para la misma compra. Solo lo pasa quien puede importar
   * (`puedeImportar(rol, false)`); `null` no lo ofrece. `onSubir` lleva al importador (ya sin la guardia de salida).
   */
  subirExcel?: { onSubir: () => void } | null;
  /** Ficha 08i: contexto del hueco de «Comprar» (recuadro de referencia, línea propuesta y «Volver al hueco»). */
  hueco?: HuecoCaptura | null;
  /** El enlace traía un hueco que no se pudo leer: abre en blanco con un aviso. */
  huecoInvalido?: boolean;
  catalogo: CatalogoCaptura;
  proveedores: readonly ProveedorCaptura[];
  onProveedorCreado?: (ficha: ProveedorFichaApi) => void | Promise<void>;
  /** 08k: tras completar el contacto de un proveedor (en el diálogo o desde otro dispositivo): relee la lista de proveedores. */
  onProveedorActualizado?: () => void | Promise<void>;
  viajes: readonly OpcionViajeApi[] | null;
  /** «Nuevo viaje» junto al campo Viaje de la cabecera (crea el viaje sin salir de la compra); `null` no lo ofrece. */
  altaViaje?: AltaViajeCaptura | null;
  /** El viaje activo (id) o `""` («Sin viaje»). */
  viajeInicial: string;
  hoy: string;
  onCreada: (r: RespuestaCrearCompraApi) => void | Promise<void>;
  onSalir: () => void;
}) {
  const accion = useAccion();
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const plantilla = usePlantillaCompras();
  // UX 10 · A5 (decisión 498): ids de los controles para el resumen de errores y el foco al fallar.
  const base = useId();
  const { ref: refResumen, fallo, visibles } = useFocoAlFallar();
  const [cabecera, setCabecera] = useState<BorradorCabecera>(() => cabeceraVacia(hoy, viajeInicial));
  const [lineas, setLineas] = useState<LineaLista[]>([]);
  /**
   * 08p (§4.1): la forma de pago, obligatoria desde el borrador. La casilla «Pagos con IGV» se propone por la moneda de la cabecera mientras la
   * persona no la toque (`conIgvElegido = null`); después vale lo que eligió.
   */
  const [pagos, setPagos] = useState<BorradorPagos>(() => borradorInicial("PEN"));
  const [conIgvElegido, setConIgvElegido] = useState<boolean | null>(null);
  /**
   * 08h (§2.9): «Llegada esperada (todas las líneas)»: solo prellena la entrega única de cada línea nueva; no se guarda aparte. `null` = la
   * persona no lo tocó: con un hueco (08i §8) vale el mes propuesto de la línea; si no, vacío.
   */
  const [llegadaElegida, setLlegadaComun] = useState<string | null>(null);
  /** El formulario abierto: `indice` de la línea que se edita, o `null` para una nueva; `propuesta`, la línea propuesta desde el hueco. */
  const [dialogo, setDialogo] = useState<{ indice: number | null; propuesta?: boolean } | null>(null);
  const [lineaConError, setLineaConError] = useState<number | null>(null);
  const [intento, setIntento] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  /** 08k: el proveedor cuyo contacto se completa en el diálogo. */
  const [contacto, setContacto] = useState<{ id: string; nombre: string } | null>(null);
  const elegido = proveedores.find((p) => p.id === cabecera.proveedorId) ?? null;
  const sinContacto = elegido !== null && !elegido.contacto_compras ? elegido : null;
  const idAvisoContacto = idCampo(base, "aviso-contacto");
  useRecomprobarContacto(sinContacto && contacto === null ? [sinContacto.id] : [], () => onProveedorActualizado?.());

  const vacia = cabeceraVacia(hoy, viajeInicial);
  const hayCambios = lineas.length > 0 || pagos.filas.length > 0 || (Object.keys(vacia) as (keyof BorradorCabecera)[]).some((k) => vacia[k] !== cabecera[k]);
  // 08p: el valor para pagar sale de las líneas (unidades × costo) y del IGV vigente de M15; el país y las condiciones, de la ficha del proveedor.
  const igv = useIgvVigente();
  const fichaProveedor = useFichaProveedorPagos(cabecera.proveedorId === "" ? null : cabecera.proveedorId);
  const pagosVigentes: BorradorPagos = { ...pagos, conIgv: conIgvElegido ?? propuestaConIgv(cabecera.moneda) };
  const valorPagos = valorDeLineasNuevas(
    lineas.map((l) => ({ unidades: l.cuerpo.unidades, costo: l.cuerpo.costo_unitario ?? null })),
    igv.igvPct,
  );
  const formaPago = validarPagos(pagosVigentes, valorDelBorrador(pagosVigentes, valorPagos), hoy);
  const validacionBase = validarNuevaCompra(
    cabecera,
    lineas.map((l) => l.cuerpo),
    formaPago.cuerpo,
  );
  // Sin forma de pago válida, el resumen dice el primer error del editor (no solo «Indica la forma de pago.»).
  const validacion = formaPago.cuerpo === null ? { ...validacionBase, errores: { ...validacionBase.errores, pagos: formaPago.primerError ?? validacionBase.errores.pagos } } : validacionBase;
  const totales = totalesCaptura(lineas.map((l) => l.borrador));
  const idLineas = idCampo(base, "lineas");
  const idMensajeLineas = `${idLineas}-mensaje`;
  const errorLineas = intento ? validacion.errores.lineas : undefined;
  /** Los campos en el orden en que se ven; el destino de «Líneas» es el botón principal del vacío («+ Agregar línea» o «Completar la línea»). */
  const campos: CampoFormulario[] = [
    ...camposCabecera(base, { conOc: true }),
    { clave: "lineas", etiqueta: "Líneas", destino: idLineas },
    { clave: "pagos", etiqueta: "Forma de pago", destino: destinoErrorPagos(base, pagosVigentes, formaPago.errores) },
  ];

  // ── 08i: contexto del hueco (la referencia se lee SIEMPRE del servidor; el contexto no viaja en el cuerpo) ──
  const ctx = hueco ? normalizarContexto(hueco.contexto, catalogo) : null;
  const agrHueco = ctx ? agrupacionDelHueco(ctx, catalogo) : null;
  // Sin agrupación válida (B1) no se pide la fila.
  const claveFila = ctx && agrHueco ? claveDeContexto(ctx) : null;
  const fila = useFilaFlujo(claveFila);
  const mesesTramo = ctx?.meses ?? hueco?.mesesTarjeta ?? 6;
  const estado = ctx ? estadoReferencia({ conAgrupacion: claveFila !== null, datos: fila.datos, cargando: fila.cargando, error: fila.error, codigo: fila.codigo }) : null;
  const detalleFila = estado?.tipo === "lista" ? estado.detalle : null;
  const referencia = detalleFila ? referenciaHueco(detalleFila, mesesTramo) : null;
  const borradores = lineas.map((l) => l.borrador);
  const aporte = referencia && ctx ? aporteAlHueco(referencia, borradores, ctx, catalogo) : null;
  const conPosibles = referencia && aporte ? aporteConPosibles(referencia, aporte) : null;
  const propuesta = ctx ? lineaPropuesta(ctx, referencia, catalogo, cabecera.fecha) : null;
  const conCifras = referencia !== null && !referencia.sinEstimacion;
  const referenciaLinea: ReferenciaLinea | undefined = propuesta
    ? {
        texto: conCifras ? textoReferenciaLinea(referencia) : null,
        saldoTramo: conCifras ? referencia.saldoTramo : null,
        entregas: conCifras ? entregasComoSaldo(referencia, cabecera.fecha) : [],
        agrupacion: agrHueco,
        mes: propuesta.borrador.mes,
      }
    : undefined;
  const mesHueco = propuesta?.borrador.mes ?? "";
  // 08i §8: con un hueco, «Llegada esperada (todas las líneas)» nace con el mes propuesto (solo si la persona no lo tocó).
  const llegadaComun = llegadaElegida ?? (mesHueco !== "" && mesesLlegada(cabecera.fecha).includes(mesHueco) ? mesHueco : "");

  const guardia = useGuardiaSalida(hayCambios);

  /** Salir por «Volver» (sin cambios o tras confirmar): primero se quita la entrada de la guardia del historial. */
  async function volver() {
    setSaliendo(false);
    await guardia.retirar();
    onSalir();
  }

  /** «Subir desde Excel»: con algo escrito pide confirmar (se pierde), suelta la guardia y va al importador. */
  async function irAExcel() {
    if (!subirExcel) return;
    if (
      hayCambios &&
      !(await confirmar({
        titulo: "¿Subir desde Excel?",
        mensaje: "La compra nueva todavía no se guardó: si vas al importador, se pierde lo que escribiste aquí.",
        confirmar: "Ir al importador",
      }))
    )
      return;
    await guardia.retirar();
    subirExcel.onSubir();
  }

  async function guardar() {
    if (accion.ocupado) return;
    setIntento(true);
    if (!validacion.cuerpo) {
      fallo(validacion.errores, campos);
      return;
    }
    const cuerpo = validacion.cuerpo;
    const r = await accion.ejecutar(() => crearCompra(cuerpo));
    if (r.ok) {
      await guardia.retirar();
      await onCreada(r.valor);
      return;
    }
    const i = lineaDelError(r.error.detalle);
    if (i !== null && i < lineas.length) {
      setLineaConError(i);
      setDialogo({ indice: i });
    }
  }

  async function quitar(i: number) {
    if (!(await confirmar({ titulo: "Quitar línea", mensaje: `¿Quitar la línea ${i + 1} de esta compra nueva? Todavía no se guardó.`, confirmar: "Quitar línea" }))) return;
    setLineas((ls) => ls.filter((_, j) => j !== i));
    setLineaConError(null);
    accion.limpiar();
  }

  const abierta = dialogo?.indice ?? null;
  const errorEnDialogo = dialogo !== null && abierta !== null && abierta === lineaConError && accion.error ? accion.error : null;

  return (
    <div className="space-y-5">
      <BotonVolver onClick={() => (hayCambios ? setSaliendo(true) : void volver())} disabled={accion.ocupado}>
        {hueco ? "Volver al hueco" : "Volver a Compras"}
      </BotonVolver>
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Nueva compra</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Nace en Negociación. {TEXTO_CUANDO_CUENTA}. Mientras esté en negociación podrás corregirla; en cualquier etapa, asignarla a un embarque y agregar fotos desde su
          detalle.
        </p>
        <LeyendaObligatorios className="mt-1" />
      </div>
      {subirExcel && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-sm text-tinta-suave">¿Tienes la compra en Excel?</span>
          <Button variante="secundario" tamano="sm" className="w-full sm:w-auto" onClick={() => void irAExcel()} disabled={accion.ocupado}>
            Subir desde Excel
          </Button>
          <Button variante="fantasma" tamano="sm" className="w-full sm:w-auto" onClick={() => void plantilla.descargar(false)} disabled={plantilla.descargando}>
            {plantilla.descargando ? "Preparando plantilla…" : "Descargar plantilla"}
          </Button>
        </div>
      )}
      {plantilla.aviso && (
        <Alert tono={plantilla.aviso.tono} onCerrar={plantilla.limpiarAviso}>
          {plantilla.aviso.texto}
        </Alert>
      )}
      {huecoInvalido && <Alert tono="aviso">{TEXTO_ENLACE_INVALIDO}</Alert>}
      {ctx && estado && hueco && (
        <RecuadroHueco
          estado={estado}
          contexto={ctx}
          referencia={referencia}
          aporte={aporte}
          conPosibles={conPosibles}
          hayLineas={lineas.length > 0}
          rolLimitado={hueco.rolLimitado}
          onActualizar={() => {
            fila.setError(null);
            void fila.recargar();
          }}
        />
      )}

      <Card titulo="Cabecera">
        <CamposCabecera
          base={base}
          valor={cabecera}
          onCambiar={setCabecera}
          proveedores={proveedores}
          onProveedorCreado={onProveedorCreado}
          conOc
          viajes={viajes}
          altaViaje={altaViaje}
          errores={intento ? validacion.errores : {}}
          bajoProveedor={
            sinContacto ? (
              <AvisoContactoProveedor id={idAvisoContacto} tono="aviso" texto={textoAvisoNuevaCompra(sinContacto.nombre)} onCompletar={() => setContacto({ id: sinContacto.id, nombre: sinContacto.nombre })} />
            ) : null
          }
        />
        <div className="mt-4 max-w-xs">
          <Field label="Llegada esperada (todas las líneas)" hint="Opcional: prellena el mes de cada línea nueva. Cada línea guarda el suyo y se puede cambiar.">
            <Select value={llegadaComun} onChange={(e) => setLlegadaComun(e.target.value)}>
              <option value="">El mes siguiente a la compra</option>
              {mesesLlegada(cabecera.fecha).map((m) => (
                <option key={m} value={m}>
                  {mesLargo(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      <Card
        titulo={`Líneas (${lineas.length})`}
        acciones={
          lineas.length > 0 && lineas.length < MAX_LINEAS_COMPRA ? (
            <Button variante="secundario" tamano="sm" className="hidden sm:inline-flex" onClick={() => setDialogo({ indice: null })} disabled={accion.ocupado}>
              + Agregar línea
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-3">
          {lineas.length === 0 && propuesta ? (
            // 08i (decisión 351): la línea propuesta NO se agrega sola; se completa en el formulario.
            <div className="rounded-lg border border-dashed border-marca/40 bg-marca-suave/40 px-3 py-3">
              <p className="text-sm font-medium text-tinta">Línea propuesta desde el hueco</p>
              <p className="mt-0.5 break-words text-xs text-tinta-suave">{resumenPropuesta(propuesta.borrador, catalogo, agrHueco)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  id={idLineas}
                  aria-describedby={errorLineas ? idMensajeLineas : undefined}
                  className="w-full sm:w-auto"
                  onClick={() => setDialogo({ indice: null, propuesta: true })}
                  disabled={accion.ocupado}
                >
                  Completar la línea
                </Button>
                <Button variante="fantasma" tamano="sm" className="w-full sm:w-auto" onClick={() => setDialogo({ indice: null })} disabled={accion.ocupado}>
                  o agrega otra línea
                </Button>
              </div>
            </div>
          ) : lineas.length === 0 ? (
            <EmptyState titulo="Todavía no hay líneas" detalle="Cada línea es un producto con sus unidades y su llegada esperada.">
              <Button id={idLineas} aria-describedby={errorLineas ? idMensajeLineas : undefined} onClick={() => setDialogo({ indice: null })}>
                + Agregar línea
              </Button>
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {lineas.map((l, i) => {
                const [uno, dos] = resumenLinea(i + 1, l.borrador, catalogo, cabecera.moneda);
                const conError = i === lineaConError && accion.error !== null;
                return (
                  <li key={i} className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3 py-2 ${conError ? "border-alerta bg-alerta-suave" : "border-borde"}`}>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-tinta">{uno}</p>
                      <p className="break-words text-xs text-tinta-suave">{dos}</p>
                      {conError && <p className="mt-1 text-xs font-medium text-alerta">{accion.error?.mensaje}</p>}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button variante="secundario" tamano="sm" onClick={() => setDialogo({ indice: i })} disabled={accion.ocupado}>
                        Editar
                      </Button>
                      <Button variante="peligro" tamano="sm" onClick={() => void quitar(i)} disabled={accion.ocupado}>
                        Quitar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {lineas.length > 0 && lineas.length < MAX_LINEAS_COMPRA && (
            <Button variante="secundario" className="h-11! w-full sm:hidden" onClick={() => setDialogo({ indice: null })} disabled={accion.ocupado}>
              + Agregar línea
            </Button>
          )}
          {errorLineas && (
            <p id={idMensajeLineas} className="text-xs font-medium text-alerta">
              {errorLineas}
            </p>
          )}
        </div>
      </Card>

      {/* 08p (§4.1): la forma de pago, después de las líneas (el valor para pagar sale de ellas) y antes de guardar. */}
      <Card titulo="Forma de pago" descripcion="Cómo y cuándo se le paga al proveedor: fechas y montos a mano, por lo que realmente se le gira.">
        <EditorPagos
          base={base}
          borrador={pagosVigentes}
          onCambiar={(b) => {
            if (b.conIgv !== pagosVigentes.conIgv) setConIgvElegido(b.conIgv);
            setPagos(b);
          }}
          moneda={cabecera.moneda}
          valor={valorPagos}
          hoy={hoy}
          fechas={{ fecha_compra: cabecera.fecha, llegadas: llegadasDeCompra(lineas.flatMap((l) => l.cuerpo.entregas)) }}
          pais={fichaProveedor.pais}
          condiciones={fichaProveedor.condiciones}
          errores={intento ? formaPago.errores : null}
          confirmar={confirmar}
          deshabilitado={accion.ocupado}
        />
      </Card>

      {/* UX 10 · A5 (decisión 498): un solo lugar de errores, justo encima de «Guardar compra», que se ve sin desplazar desde el botón. El
          rechazo de la API que no apunta a una línea conserva su `role="alert"` (se anuncia solo) y no recibe el foco. */}
      <ResumenErrores ref={refResumen} items={visibles(validacion.errores, campos)} />
      {accion.error && !errorEnDialogo && <AlertaErrorCompra error={accion.error} onCerrar={accion.limpiar} />}

      <div className="flex flex-col gap-3 rounded-xl border border-borde bg-superficie p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-tinta">
          <span className="font-semibold">Total:</span> {unidades(totales.unidades)} u · {dinero(cabecera.moneda, totales.costo)}
        </p>
        <Button className="h-11! w-full sm:h-10! sm:w-auto" onClick={() => void guardar()} disabled={accion.ocupado}>
          {accion.ocupado ? "Guardando…" : "Guardar compra"}
        </Button>
      </div>

      {dialogo && (
        <DialogoLinea
          key={abierta ?? (dialogo.propuesta ? "propuesta" : "nueva")}
          titulo={abierta === null ? (dialogo.propuesta && propuesta ? "Completar la línea propuesta" : "Agregar línea") : `Editar línea ${abierta + 1}`}
          inicial={abierta === null ? (dialogo.propuesta && propuesta ? propuesta.borrador : lineaVacia(mesInicialLinea(cabecera.fecha, llegadaComun))) : lineas[abierta].borrador}
          referencia={referenciaLinea && dialogo.propuesta && propuesta ? { ...referenciaLinea, avisos: propuesta.avisos.map((a) => a.texto) } : referenciaLinea}
          catalogo={catalogo}
          moneda={cabecera.moneda}
          fechaCompra={cabecera.fecha}
          nueva
          textoGuardar={abierta === null ? "Agregar línea" : "Guardar línea"}
          error={errorEnDialogo && <Alert>{errorEnDialogo.mensaje}</Alert>}
          onGuardar={(cuerpo, borrador) => {
            setLineas((ls) => (abierta === null ? [...ls, { borrador, cuerpo }] : ls.map((l, j) => (j === abierta ? { borrador, cuerpo } : l))));
            if (abierta !== null && abierta === lineaConError) {
              setLineaConError(null);
              accion.limpiar();
            }
            setDialogo(null);
          }}
          onCerrar={() => setDialogo(null)}
        />
      )}

      {(saliendo || guardia.pedido) && (
        <DialogoConfirmar
          titulo="¿Salir sin guardar?"
          mensaje="La compra nueva todavía no se guardó: si sales, se pierde lo que escribiste."
          confirmar="Salir sin guardar"
          cancelar="Seguir editando"
          onConfirmar={() => void (guardia.pedido ? guardia.salir() : volver())}
          onCancelar={() => {
            setSaliendo(false);
            if (guardia.pedido) guardia.seguir();
          }}
        />
      )}
      {contacto && (
        <DialogoContactoProveedor
          proveedor={contacto}
          focoAlCerrar={() => document.getElementById(idCampo(base, "proveedor"))}
          onCerrar={() => setContacto(null)}
          onGuardado={async () => {
            await onProveedorActualizado?.();
            setContacto(null);
          }}
        />
      )}
      {dialogoConfirmar}
    </div>
  );
}
