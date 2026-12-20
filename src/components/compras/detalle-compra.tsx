import type { ReactNode } from "react";
import { Ayuda } from "@/components/ui/ayuda";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { RUTA_POR_CERRAR } from "./agrupadores/vista-por-cerrar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { TarjetasDeColumnas } from "@/components/ui/tarjetas-columnas";
import {
  ETIQUETA_ACCION_EVENTO,
  ETIQUETA_ORIGEN_COMPRA,
  ETIQUETA_TIPO_LINEA,
  type CompraApi,
  type EntregaLineaApi,
  type EventoCompraApi,
  type LineaCompraApi,
  type OrigenRecepcion,
  type RecepcionLineaApi,
  type AprobadoresApi,
} from "@/lib/compras/tipos-api";
import { ETIQUETA_CAUSA_FECHA, type EntregaSinEmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import type { AvisoOcApi } from "@/lib/compras/tipos-api";
import { fechaPantalla, instantePantalla } from "@/lib/formato";
import { FichaLinea } from "@/components/fotos/ficha-linea";
import { FotosLinea } from "@/components/fotos/fotos-linea";
import { EditorOc } from "./editor-oc";
import { LineaDeTiempoCompra } from "./linea-tiempo-compra";
import { LineaDePasos } from "./linea-pasos";
import { AYUDA_SIN_APROBACION, botonesEtapa, notaEtapa, rotuloCompra, type BotonEtapa } from "./vista-etapas";
import { textoOc } from "./vista-oc";
import { textoCorreoSaDetalle } from "./vista-correo-sa";
import { dinero, mesCorto, mesLargo, unidades } from "./formato";
import {
  admiteAsignarAgrupador,
  admiteCambiarViaje,
  embarquesDeCompra,
  entregaComoSinEmbarque,
  entregasSinEmbarqueDeCompra,
  hrefEmbarque,
  hrefViaje,
  textoChipAsignacion,
  textoSinEmbarque,
  textoViajeCompra,
  unidadesSinEmbarque,
} from "./vista-agrupadores-compras";
import { descripcionLinea, estadoEntrega, TEXTO_AVISO_LINEA, TEXTO_AVISO_RECEPCION, unidadesConfirmables } from "./vista-compras";
import { razonNoQuitar } from "./vista-captura";
import { AvisoContactoProveedor, irAlAvisoContacto } from "./aviso-contacto-proveedor";
import { TarjetaFormaPago, type AccionesPagos } from "./tarjeta-forma-pago";
import { avisoContactoDetalle, bloqueosContacto, ID_AVISO_CONTACTO } from "./vista-contacto-proveedor";

/** 08k: `id` de «+ Agregar línea» y de «Emitir OC» del detalle (adónde vuelve el foco tras «Completar contacto»). */
export const ID_BOTON_AGREGAR_LINEA = "detalle-compra-agregar-linea";
export const ID_BOTON_EMITIR_OC = "detalle-compra-emitir-oc";

/**
 * 08k (§4.3): un botón bloqueado por la falta de contacto sigue enfocable (`aria-disabled`, no `disabled`), cita el aviso con
 * `aria-describedby`, lleva su texto en `title` (escritorio) y su clic lleva el foco al aviso en lugar de abrir el diálogo.
 */
export function propsBloqueoContacto(bloqueado: boolean, texto: string | null, accion: () => void) {
  if (!bloqueado) return { onClick: accion };
  return { "aria-disabled": true, "aria-describedby": ID_AVISO_CONTACTO, title: texto ?? undefined, onClick: () => irAlAvisoContacto(ID_AVISO_CONTACTO) } as const;
}

/**
 * Ficha 08g (captura manual, `0.13.1`): las acciones de edición del detalle. Se muestran solo si la compra lo admite (`puede.editar`): admin y
 * planner, cualquier compra no cancelada (con motivo si no es borrador); el comprador, solo sus borradores. Los diálogos son del panel.
 */
export type AccionesCaptura = {
  onEditarCabecera: () => void;
  onAgregarLinea: () => void;
  onEditarLinea: (linea: LineaCompraApi, numeroLinea: number) => void;
  onQuitarLinea: (linea: LineaCompraApi, numeroLinea: number) => void;
};

/** 08e: «Vencida · se cierra con su embarque» (o «con su compra», si la entrega no está en ningún embarque). */
export const textoEntregaVencidaCerrada = (conEmbarque: boolean): string => `Vencida · se cierra con su ${conEmbarque ? "embarque" : "compra"}`;

const ETIQUETA_ORIGEN_INGRESO: Record<OrigenRecepcion, string> = { manual: "Manual", sugerencia: "Sugerencia aceptada", importada: "Importada", cierre: "Cerrada sin mover stock" };

/**
 * Detalle de una compra (ficha 08 §4.4): cabecera, saldo cerrado si lo hay, cada línea con su cronograma de entregas (con el pendiente
 * por entrega y las vencidas por confirmar), sus ingresos confirmados y, en un lote, su reparto guardado; y el historial de cambios con
 * quién, cuándo y qué. Las acciones (Confirmar ingreso, Quitar, Cancelar) solo aparecen si `puedeEscribir` y la compra lo permite; el
 * comprador ve todo sin botones. El diálogo y la llamada a la API son del panel.
 *
 * Ficha 08b (§4.5): «Viaje: 261101 · Feria Sur [Cambiar]» y, por entrega, los chips `Embarque 261101 · P 261101 · 300 u` y «120 u sin
 * embarque» con «Asignar a embarque…». El viaje y el embarque los asignan los TRES roles (decisión 92), así que esos botones no dependen de
 * `puedeEscribir`: dependen de que el panel pase `onCambiarViaje` y `onAsignarEmbarque` y de que la compra lo admita.
 */
export function DetalleCompra({
  compra,
  puedeEscribir,
  ocupado = false,
  onConfirmarIngreso,
  onQuitarIngreso,
  onCancelar,
  onCambiarViaje,
  onAsignarEmbarque,
  onOcGuardada,
  onOcLimpiarMensaje,
  onRecargar,
  hoy,
  fotos,
  captura,
  onConfirmarCompra,
  onEtapa,
  aprobadores = null,
  kPrima = null,
  onCompletarContacto,
  pagos,
}: {
  compra: CompraApi;
  /**
   * 08p (§4.2): editar o completar la forma de pago, marcar y desmarcar una parte (los diálogos son del panel). Los botones salen además de
   * `compra.puede` (`editar_pagos`, `marcar_pagado`, `desmarcar_pagado`): el comprador marca, pero no desmarca. Sin la prop, la tarjeta se lee.
   */
  pagos?: AccionesPagos;
  /**
   * 08k (§4.3): abre «Completar contacto» (la ficha del proveedor en un diálogo) desde el aviso de arriba. Sin él, el aviso sale sin botón.
   */
  onCompletarContacto?: () => void;
  /**
   * Ficha 08e: el último mes cargado (`k'`). Una entrega pendiente de un mes `≤ k'` ya no ofrece «Confirmar ingreso» (se cierra por embarque
   * o por compra en «Por cerrar»). Sin él (fixtures) se comporta como antes.
   */
  kPrima?: string | null;
  puedeEscribir: boolean;
  /** Ficha 08g: editar cabecera y líneas (sin él, solo lectura). Los botones dependen además de `compra.puede.editar`. */
  captura?: AccionesCaptura;
  /**
   * Abre «Emitir OC» (08h: el «Confirmar compra» de 08g; gestores, sobre una compra en «Aprobación SA»: `compra.puede.emitir_oc`, con
   * `confirmar` como alias).
   */
  onConfirmarCompra?: () => void;
  /**
   * 08h (§4.2): los botones de etapa (enviar a aprobación, aprobar, aprobar en sustitución, devolver, desestimar, mover la llegada esperada).
   * Se muestran solo los que diga `compra.puede`; sin la prop, ninguno (fixtures y pantallas que solo leen). «Emitir OC» va por
   * `onConfirmarCompra`.
   */
  onEtapa?: (boton: Exclude<BotonEtapa, "emitir_oc">) => void;
  /** 08h: quién aprueba como JPA y como SA, para la nota de la etapa («espera la aprobación de JPA (Ana)»). */
  aprobadores?: AprobadoresApi | null;
  ocupado?: boolean;
  /** Ficha 08b-1b: se llama tras guardar la OC (los tres roles pueden). Sin él no hay botón «Registrar OC» / «Cambiar OC». */
  onOcGuardada?: (texto: string, avisos: AvisoOcApi[]) => void | Promise<void>;
  /** Borra el mensaje de éxito anterior de la pantalla (al abrir el editor de la OC y cuando llega un conflicto `oc_cambio`). */
  onOcLimpiarMensaje?: () => void;
  /** Relee la compra cuando la OC cambió por fuera (`oc_cambio`). */
  onRecargar?: () => void | Promise<void>;
  /** Hoy en Lima (`aaaa-mm-dd`) para el «Debía ocurrir hace N días» de la línea de tiempo; sin él se omite. */
  hoy?: string;
  /**
   * Ficha 08c: con esta prop cada línea muestra su descripción y modelo (editables) y sus fotos, para los TRES roles (no dependen de
   * `puedeEscribir`; la API lo exige con requireUser). `esAdmin`: solo el admin puede quitar una foto de una compra cancelada (R6). Sin la
   * prop no hay nada de esto (fixtures y pantallas que solo leen).
   */
  fotos?: { esAdmin: boolean };
  /** Abre el diálogo del viaje de la compra (los tres roles). Sin él no hay botón. */
  onCambiarViaje?: () => void;
  /** Abre el diálogo de asignar esas entregas a un embarque (los tres roles). Sin él no hay botones. */
  onAsignarEmbarque?: (entregas: EntregaSinEmbarqueApi[]) => void;
  onConfirmarIngreso: (linea: LineaCompraApi, numeroLinea: number, entrega: EntregaLineaApi | null) => void;
  onQuitarIngreso: (linea: LineaCompraApi, numeroLinea: number, recepcion: RecepcionLineaApi) => void;
  onCancelar: () => void;
}) {
  const estado = rotuloCompra(compra);
  const puedeRecibir = puedeEscribir && compra.puede.recibir;
  const puedeQuitar = puedeEscribir && compra.estado !== "cancelada";
  const cancelada = compra.cancelada_por;
  const edita = captura !== undefined && compra.puede.editar ? captura : undefined;
  // 08h: los botones de etapa salen de `puede` (la API decide). «Emitir OC» reemplaza a «Confirmar compra» y sigue pidiendo rol de gestión.
  const botones = botonesEtapa(compra).filter((b) => (b.boton === "emitir_oc" ? puedeEscribir && onConfirmarCompra !== undefined : onEtapa !== undefined));
  const nota = notaEtapa(compra, aprobadores);
  // 08h §12.6: «Correo a SA: enviado hace N días…», «último envío fallido» o «sin enviar» (solo en «Aprobación JPA» con algún SA externo).
  const correoSa = textoCorreoSaDetalle(compra.correo_sa, hoy, compra.revision);
  // 08k (§4.3): `puede` no cambia; la pantalla lo combina con `contacto_compras` y `exigeContactoProveedor` (vía `bloqueosContacto`).
  const avisoContacto = avisoContactoDetalle(compra, { puedeEmitir: botones.some((b) => b.boton === "emitir_oc"), puedeEditar: compra.puede.editar });
  const lineasBloqueadas = edita !== undefined && avisoContacto !== null && bloqueosContacto(compra).lineas;
  // 08k (§4.3, QA): «Emitir OC» NO se bloquea en el detalle (abre su diálogo, donde está el bloqueo y se conserva la OC escrita), pero cita el
  // aviso con `aria-describedby` mientras falte el contacto, para que el lector de pantalla lo diga antes de abrir.
  const emitirCitaAviso = avisoContacto !== null && bloqueosContacto(compra).emitirOc;
  return (
    <div className="space-y-5">
      {avisoContacto && <AvisoContactoProveedor id={ID_AVISO_CONTACTO} tono={avisoContacto.tono} texto={avisoContacto.texto} onCompletar={onCompletarContacto} />}
      <LineaDePasos compra={compra} />
      <section className="rounded-xl border border-borde bg-superficie p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold">
              Compra {compra.numero} <span className="text-tinta-suave">·</span>{" "}
              <span className={compra.numero_oc === null ? "font-normal text-tinta-suave" : "break-all"}>{textoOc(compra.numero_oc)}</span>
            </h2>
            {onOcGuardada && (
              <div className="mt-1.5">
                <EditorOc compra={compra} onGuardada={onOcGuardada} onRecargar={onRecargar} ocupadoFuera={ocupado} onLimpiarMensaje={onOcLimpiarMensaje} />
              </div>
            )}
            <p className="mt-1 text-sm text-tinta-suave">
              {compra.proveedor.nombre}
              {compra.proveedor.es_intercompany && (
                <span className="ml-2 align-middle">
                  <Badge tono="marca">CD intercompany</Badge>
                </span>
              )}{" "}
              · {fechaPantalla(compra.fecha_compra)}
              {compra.referencia ? ` · ref. ${compra.referencia}` : ""} · {compra.moneda} · {ETIQUETA_ORIGEN_COMPRA[compra.origen]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tono={estado.tono}>{estado.texto}</Badge>
            {compra.sin_aprobacion && (
              <Ayuda forma="linea" titulo="Sin aprobación" disparador={<Badge tono="aviso">Sin aprobación</Badge>}>
                {AYUDA_SIN_APROBACION}
              </Ayuda>
            )}
            {botones.map((b) => (
              <Button
                key={b.boton}
                id={b.boton === "emitir_oc" ? ID_BOTON_EMITIR_OC : undefined}
                aria-describedby={b.boton === "emitir_oc" && emitirCitaAviso ? ID_AVISO_CONTACTO : undefined}
                tamano="sm"
                variante={b.variante}
                onClick={() => (b.boton === "emitir_oc" ? onConfirmarCompra?.() : onEtapa?.(b.boton))}
                disabled={ocupado}
              >
                {b.texto}
              </Button>
            ))}
            {edita && (
              <Button variante="secundario" tamano="sm" onClick={edita.onEditarCabecera} disabled={ocupado}>
                Editar cabecera
              </Button>
            )}
            {puedeEscribir && compra.puede.cancelar && (
              <Button variante="peligro" tamano="sm" onClick={onCancelar} disabled={ocupado}>
                Cancelar compra
              </Button>
            )}
          </div>
        </div>

        <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Dato titulo="Unidades" valor={unidades(compra.totales.unidades)} />
          <Dato titulo="Recibidas" valor={unidades(compra.totales.recibidas)} />
          <Dato titulo="Costo" valor={dinero(compra.moneda, compra.totales.costo)} />
          <Dato titulo="Entregas" valor={compra.llegadas ? `${mesCorto(compra.llegadas.desde)} a ${mesCorto(compra.llegadas.hasta)} (${compra.llegadas.entregas})` : "—"} />
          <Dato titulo="Creada por" valor={`${compra.creada_por.nombre ?? "—"} · ${instantePantalla(compra.creada_por.at)}`} />
          {compra.confirmada_por && <Dato titulo="Confirmada por" valor={`${compra.confirmada_por.nombre ?? "—"} · ${instantePantalla(compra.confirmada_por.at)}`} />}
          {compra.modificada_por && <Dato titulo="Último cambio" valor={`${compra.modificada_por.nombre ?? "—"} · ${instantePantalla(compra.modificada_por.at)}`} />}
          {compra.nota && <Dato titulo="Nota" valor={compra.nota} />}
        </dl>

        <AgrupadoresDeCompra compra={compra} ocupado={ocupado} onCambiarViaje={onCambiarViaje} onAsignarEmbarque={onAsignarEmbarque} />

        {cancelada && (
          <p className="mt-4 rounded-md bg-alerta-suave px-3 py-2 text-sm text-alerta">
            {compra.saldo_cerrado ? "Saldo cancelado" : "Cancelada"} por {cancelada.nombre ?? "—"} el {instantePantalla(cancelada.at)}: «{cancelada.motivo}».
            {compra.saldo_cerrado && " Los ingresos confirmados siguen valiendo y el saldo ya no se espera en el flujo."}
          </p>
        )}
        {nota && <p className="mt-4 rounded-md bg-neutro-suave px-3 py-2 text-sm text-tinta-suave">{nota}</p>}
        {correoSa && (
          <p
            data-correo-sa=""
            className={`mt-3 rounded-md px-3 py-2 text-sm ${correoSa.tono === "alerta" ? "bg-alerta-suave text-alerta" : correoSa.tono === "aviso" ? "border-l-4 border-l-aviso bg-aviso-suave text-tinta" : "bg-neutro-suave text-tinta-suave"}`}
          >
            {correoSa.texto}
          </p>
        )}
        {compra.justificacion_exceso && (
          <p className="mt-3 rounded-md bg-marca-suave px-3 py-2 text-sm text-marca-oscura">Justificación del exceso al confirmar: {compra.justificacion_exceso}</p>
        )}
      </section>

      <TarjetaFormaPago compra={compra} acciones={pagos} ocupado={ocupado} />

      {compra.linea_de_tiempo !== undefined && (
        <LineaDeTiempoCompra
          tramos={compra.linea_de_tiempo}
          hoy={hoy}
          cancelada={compra.estado === "cancelada"}
          onAsignarEmbarque={onAsignarEmbarque && admiteAsignarAgrupador(compra) && entregasSinEmbarqueDeCompra(compra).length > 0 ? () => onAsignarEmbarque(entregasSinEmbarqueDeCompra(compra)) : undefined}
        />
      )}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Líneas ({compra.lineas.length})</h3>
          {edita && (
            <Button id={ID_BOTON_AGREGAR_LINEA} variante="secundario" tamano="sm" disabled={ocupado} {...propsBloqueoContacto(lineasBloqueadas, avisoContacto?.texto ?? null, edita.onAgregarLinea)}>
              + Agregar línea
            </Button>
          )}
        </div>
        {compra.lineas.map((l, i) => (
          <BloqueLinea
            key={l.id}
            linea={l}
            numero={i + 1}
            compra={compra}
            fotos={fotos}
            kPrima={kPrima}
            puedeRecibir={puedeRecibir}
            puedeQuitar={puedeQuitar}
            ocupado={ocupado}
            edita={edita}
            bloqueoContacto={lineasBloqueadas ? (avisoContacto?.texto ?? "") : null}
            onConfirmarIngreso={onConfirmarIngreso}
            onQuitarIngreso={onQuitarIngreso}
            onAsignarEmbarque={onAsignarEmbarque}
          />
        ))}
      </div>

      <Historial eventos={compra.historial} />
    </div>
  );
}

/**
 * Viaje de la compra y resumen de sus embarques (ficha 08b §4.5). Solo aparece si la API trajo los agrupadores (`viaje` presente, aunque sea
 * nulo): una compra sin esa información (fixtures de M8) no muestra la franja.
 */
function AgrupadoresDeCompra({
  compra,
  ocupado,
  onCambiarViaje,
  onAsignarEmbarque,
}: {
  compra: CompraApi;
  ocupado: boolean;
  onCambiarViaje?: () => void;
  onAsignarEmbarque?: (entregas: EntregaSinEmbarqueApi[]) => void;
}) {
  if (compra.viaje === undefined) return null;
  const embarques = embarquesDeCompra(compra);
  const sin = unidadesSinEmbarque(compra);
  const pendientes = entregasSinEmbarqueDeCompra(compra);
  return (
    <div className="mt-4 space-y-2 border-t border-borde pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-xs font-medium uppercase tracking-wide text-tinta-suave">Viaje</span>
        {compra.viaje ? (
          <EnlaceFila href={hrefViaje(compra.viaje.id)} className="min-w-0 break-words font-medium text-marca-oscura underline-offset-2 hover:underline">
            {textoViajeCompra(compra.viaje)}
          </EnlaceFila>
        ) : (
          <span className="text-tinta-suave">Sin viaje</span>
        )}
        {compra.viaje?.estado === "cerrado" && <Badge tono="neutro">Viaje cerrado</Badge>}
        {onCambiarViaje && admiteCambiarViaje(compra) && (
          <Button variante="secundario" tamano="sm" onClick={onCambiarViaje} disabled={ocupado}>
            {compra.viaje ? "Cambiar" : "Asignar a viaje…"}
          </Button>
        )}
      </div>
      {(embarques.length > 0 || sin > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-xs font-medium uppercase tracking-wide text-tinta-suave">Embarques</span>
          {embarques.map((e) => (
            <EnlaceFila key={e.id} href={hrefEmbarque(e.id)} className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
              <Badge tono="marca">{`Embarque ${e.codigo} · ${unidades(e.unidades)} u`}</Badge>
            </EnlaceFila>
          ))}
          {sin > 0 && <Badge tono="neutro">{textoSinEmbarque(sin)}</Badge>}
          {onAsignarEmbarque && pendientes.length > 0 && (
            <Button variante="secundario" tamano="sm" onClick={() => onAsignarEmbarque(pendientes)} disabled={ocupado}>
              Asignar a embarque…
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-tinta-suave">{titulo}</dt>
      <dd className="mt-0.5 break-words text-tinta">{valor}</dd>
    </div>
  );
}

/** El vacío de entregas o ingresos de una línea: una sola vez, fuera de la tabla y de las tarjetas (UX 6 §3.4.2). */
function VacioBloque({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-borde px-3 py-4 text-center text-sm text-tinta-suave">{children}</p>;
}

const ETIQUETA_DESTINO = (l: LineaCompraApi) => (l.destino === "cd" ? "CD" : l.destino === "tienda" ? `Tienda ${l.tienda?.codigo ?? ""}`.trim() : "Directo a la marca (intercompany)");

function BloqueLinea({
  linea: l,
  numero,
  compra,
  fotos,
  kPrima,
  puedeRecibir,
  puedeQuitar,
  ocupado,
  edita,
  bloqueoContacto = null,
  onConfirmarIngreso,
  onQuitarIngreso,
  onAsignarEmbarque,
}: {
  /** 08k: el texto del aviso si «Editar» y «Quitar» quedan bloqueados por la falta de contacto del proveedor; `null` si no. */
  bloqueoContacto?: string | null;
  linea: LineaCompraApi;
  numero: number;
  compra: CompraApi;
  fotos?: { esAdmin: boolean };
  kPrima: string | null;
  puedeRecibir: boolean;
  puedeQuitar: boolean;
  ocupado: boolean;
  edita?: AccionesCaptura;
  onAsignarEmbarque?: (entregas: EntregaSinEmbarqueApi[]) => void;
  onConfirmarIngreso: (linea: LineaCompraApi, numeroLinea: number, entrega: EntregaLineaApi | null) => void;
  onQuitarIngreso: (linea: LineaCompraApi, numeroLinea: number, recepcion: RecepcionLineaApi) => void;
}) {
  const confirmables = unidadesConfirmables(l);
  const razonQuitar = edita ? razonNoQuitar(l, compra) : null;
  const columnasEntregas: Columna<EntregaLineaApi>[] = [
    { clave: "mes", titulo: "Llegada esperada", render: (e) => <span className="whitespace-nowrap">{mesCorto(e.periodo)}</span> },
    { clave: "unidades", titulo: "Unidades", className: "text-right", render: (e) => <span className="num">{unidades(e.unidades)}</span> },
    { clave: "asignadas", titulo: "Recibidas", className: "text-right", render: (e) => <span className="num">{unidades(e.asignadas)}</span> },
    { clave: "pendiente", titulo: "Pendiente", className: "text-right", render: (e) => <span className="num">{unidades(e.pendiente)}</span> },
    {
      clave: "estado",
      titulo: "Estado",
      render: (e) => {
        const s = estadoEntrega(e);
        return (
          <span className="flex flex-col gap-0.5">
            <span>
              <Badge tono={s.tono}>{s.texto}</Badge>
            </span>
            {e.sugerencia && (
              <span className="text-[11px] text-tinta-suave">
                La conciliación propone {unidades(e.sugerencia.unidades)} u en {mesCorto(e.sugerencia.periodo)}
              </span>
            )}
          </span>
        );
      },
    },
    { clave: "temporada", titulo: "Temporada", render: (e) => <span className="text-xs text-tinta-suave">{e.temporada === "verano" ? "Verano" : "Invierno"}</span> },
    ...(compra.viaje !== undefined
      ? [
          {
            clave: "embarque",
            titulo: "Embarque",
            render: (e: EntregaLineaApi) => {
              const asignaciones = e.asignaciones ?? [];
              const sin = admiteAsignarAgrupador(compra) ? (e.sin_embarque ?? 0) : 0;
              const pendiente = entregaComoSinEmbarque(compra, l, e);
              if (asignaciones.length === 0 && sin === 0) return <span className="text-tinta-suave">—</span>;
              return (
                <span className="flex flex-col items-start gap-1">
                  {asignaciones.map((a) => (
                    <EnlaceFila key={a.id} href={hrefEmbarque(a.embarque.id)} className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
                      <Badge tono="marca">{textoChipAsignacion(a)}</Badge>
                    </EnlaceFila>
                  ))}
                  {sin > 0 && <Badge tono="neutro">{textoSinEmbarque(sin)}</Badge>}
                  {onAsignarEmbarque && pendiente && (
                    <Button variante="fantasma" tamano="sm" onClick={() => onAsignarEmbarque([pendiente])} disabled={ocupado}>
                      Asignar a embarque…
                    </Button>
                  )}
                </span>
              );
            },
          } satisfies Columna<EntregaLineaApi>,
        ]
      : []),
    ...(puedeRecibir
      ? [
          {
            clave: "accion",
            titulo: "Acciones", tituloOculto: true,
            render: (e: EntregaLineaApi) =>
              e.pendiente <= 0 ? null : kPrima !== null && e.periodo <= kPrima ? (
                // 08e: un mes ya cargado no se confirma por línea: se cierra con su embarque o su compra en «Por cerrar».
                <EnlaceFila href={RUTA_POR_CERRAR} className="text-xs font-medium text-alerta underline underline-offset-2">
                  {textoEntregaVencidaCerrada((e.asignaciones ?? []).length > 0)}
                </EnlaceFila>
              ) : (
                <Button tamano="sm" variante={e.vencida ? "primario" : "secundario"} disabled={ocupado} onClick={() => onConfirmarIngreso(l, numero, e)}>
                  Confirmar ingreso
                </Button>
              ),
          } satisfies Columna<EntregaLineaApi>,
        ]
      : []),
  ];

  const columnasIngresos: Columna<RecepcionLineaApi>[] = [
    { clave: "mes", titulo: "Mes", render: (r) => <span className="whitespace-nowrap">{mesCorto(r.recibida_periodo)}</span> },
    { clave: "unidades", titulo: "Unidades", className: "text-right", render: (r) => <span className="num">{unidades(r.unidades)}</span> },
    { clave: "fecha", titulo: "Fecha", render: (r) => <span className="whitespace-nowrap">{fechaPantalla(r.fecha_recepcion)}</span> },
    { clave: "origen", titulo: "Origen", render: (r) => <span className="text-xs">{ETIQUETA_ORIGEN_INGRESO[r.origen]}</span> },
    { clave: "quien", titulo: "Quién", render: (r) => <span className="text-xs">{r.usuario_nombre ?? "—"}</span> },
    {
      clave: "avisos",
      titulo: "Avisos",
      render: (r) =>
        r.avisos.length === 0 && !r.nota ? (
          <span className="text-tinta-suave">—</span>
        ) : (
          <span className="flex flex-col gap-0.5 text-[11px] text-tinta-suave">
            {r.avisos.map((a) => (
              <span key={a}>{TEXTO_AVISO_RECEPCION[a]}</span>
            ))}
            {r.nota && <span>{r.nota}</span>}
          </span>
        ),
    },
    ...(puedeQuitar
      ? [
          {
            clave: "accion",
            titulo: "Acciones", tituloOculto: true,
            render: (r: RecepcionLineaApi) =>
              r.origen === "cierre" ? (
                // 08e: una recepción de cierre no se quita suelta (`409 recepcion_de_cierre`): se deshace el cierre entero.
                <EnlaceFila href={RUTA_POR_CERRAR} className="text-xs font-medium text-marca-oscura underline underline-offset-2">
                  Deshacer desde Por cerrar
                </EnlaceFila>
              ) : (
                <Button variante="peligro" tamano="sm" disabled={ocupado} onClick={() => onQuitarIngreso(l, numero, r)}>
                  Quitar
                </Button>
              ),
          } satisfies Columna<RecepcionLineaApi>,
        ]
      : []),
  ];

  return (
    <section aria-label={`Línea ${numero} de ${compra.numero}`} className="space-y-3 rounded-xl border border-borde bg-superficie p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">
            Línea {numero} · {ETIQUETA_TIPO_LINEA[l.tipo]}
          </h4>
          <p className="text-sm text-tinta-suave">{descripcionLinea(l)}</p>
        </div>
        {puedeRecibir && confirmables > 0 && l.unidades_canceladas > 0 && (
          <Button tamano="sm" variante="secundario" disabled={ocupado} onClick={() => onConfirmarIngreso(l, numero, null)}>
            Confirmar ingreso tardío
          </Button>
        )}
        {puedeRecibir && confirmables > 0 && l.unidades_canceladas === 0 && l.entregas.length === 0 && (
          <Button tamano="sm" variante="secundario" disabled={ocupado} onClick={() => onConfirmarIngreso(l, numero, null)}>
            Confirmar ingreso
          </Button>
        )}
        {edita && (
          <div className="flex flex-wrap gap-2">
            <Button
              tamano="sm"
              variante="secundario"
              disabled={ocupado || l.tipo === "barrer_mezcla"}
              title={l.tipo === "barrer_mezcla" ? "Los lotes de varias marcas se editan desde M9a." : undefined}
              {...propsBloqueoContacto(bloqueoContacto !== null, bloqueoContacto, () => edita.onEditarLinea(l, numero))}
            >
              Editar
            </Button>
            <Button
              tamano="sm"
              variante="peligro"
              disabled={ocupado || razonQuitar !== null}
              title={razonQuitar ?? undefined}
              {...propsBloqueoContacto(bloqueoContacto !== null && razonQuitar === null, bloqueoContacto, () => edita.onQuitarLinea(l, numero))}
            >
              Quitar
            </Button>
          </div>
        )}
      </div>
      {razonQuitar && <p className="text-xs text-tinta-suave">{razonQuitar}</p>}

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <Dato titulo="Marca / agrupación" valor={l.marca ?? l.agrupacion_marca ?? "—"} />
        <Dato titulo="Tallas" valor={l.tallas} />
        <Dato titulo="Unidades" valor={`${unidades(l.unidades)}${l.unidades_canceladas > 0 ? ` (${unidades(l.unidades_canceladas)} canceladas)` : ""}`} />
        <Dato titulo="Recibidas" valor={unidades(l.unidades_recibidas)} />
        <Dato titulo="Costo unitario" valor={dinero(compra.moneda, l.costo_unitario)} />
        <Dato titulo="Destino" valor={ETIQUETA_DESTINO(l)} />
      </dl>
      {l.nota && <p className="text-sm text-tinta-suave">Nota: {l.nota}</p>}

      {/* Ficha 08c: descripción, modelo y fotos de la línea. Los tres roles las editan (no dependen de `puedeEscribir`); la API lo exige con requireUser. */}
      {fotos && (
        <>
          <FichaLinea compraId={compra.id} lineaId={l.id} descripcion={l.descripcion ?? null} modelo={l.modelo ?? null} editable={compra.estado !== "cancelada"} etiqueta={`línea ${numero}`} />
          <FotosLinea compraId={compra.id} lineaId={l.id} fotos={l.fotos_activas ?? []} etiqueta={`línea ${numero}`} compraCancelada={compra.estado === "cancelada"} esAdmin={fotos.esAdmin} />
        </>
      )}

      {l.avisos.length > 0 && (
        <ul className="space-y-1 text-xs text-alerta">
          {l.avisos.map((a) => (
            <li key={a}>⚠ {TEXTO_AVISO_LINEA[a]}</li>
          ))}
        </ul>
      )}

      <div className="space-y-1">
        <h5 className="text-xs font-semibold uppercase tracking-wide text-tinta-suave">Entregas</h5>
        {l.entregas.length === 0 ? (
          <VacioBloque>Sin cronograma de entregas.</VacioBloque>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable etiqueta={`Entregas de la línea ${numero}`} columnas={columnasEntregas} filas={l.entregas} claveFila={(e) => e.id} vacio="Sin cronograma de entregas." />
            </div>
            <TarjetasDeColumnas
              className="space-y-2 md:hidden"
              etiqueta={`Entregas de la línea ${numero}`}
              columnas={columnasEntregas}
              filas={l.entregas}
              claveFila={(e) => e.id}
              primero={["mes", "estado"]}
              ancho={{ estado: 2, embarque: 3 }}
            />
          </>
        )}
      </div>
      <div className="space-y-1">
        <h5 className="text-xs font-semibold uppercase tracking-wide text-tinta-suave">Ingresos confirmados</h5>
        {l.recepciones.length === 0 ? (
          <VacioBloque>Todavía no se confirmó ningún ingreso de esta línea.</VacioBloque>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable etiqueta={`Ingresos confirmados de la línea ${numero}`} columnas={columnasIngresos} filas={l.recepciones} claveFila={(r) => r.id} vacio="Todavía no se confirmó ningún ingreso de esta línea." />
            </div>
            <TarjetasDeColumnas
              className="space-y-2 md:hidden"
              etiqueta={`Ingresos de la línea ${numero}`}
              columnas={columnasIngresos}
              filas={l.recepciones}
              claveFila={(r) => r.id}
              primero={["mes", "fecha"]}
              ancho={{ fecha: 2, avisos: 3 }}
            />
          </>
        )}
      </div>

      {l.tipo !== "especifica" && <RepartoLinea linea={l} />}
    </section>
  );
}

function RepartoLinea({ linea: l }: { linea: LineaCompraApi }) {
  if (!l.reparto) {
    return <p className="rounded-md bg-alerta-suave px-3 py-2 text-xs text-alerta">Sin reparto vigente: esta línea no cuenta en el flujo hasta que se apruebe un reparto de la marca en Marcas al barrer.</p>;
  }
  const r = l.reparto;
  return (
    <details className="rounded-md border border-borde">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
        Reparto guardado{r.version !== null ? ` · versión ${r.version}` : ""}
        {r.error_reparto_pp !== null ? ` · error histórico ${r.error_reparto_pp} pp` : ""}
        {!r.vigente && " · hay una versión más nueva"}
      </summary>
      <div className="space-y-3 px-3 pb-3">
        <ul className="grid gap-x-6 gap-y-0.5 text-sm sm:grid-cols-2">
          {r.filas.map((f) => (
            <li key={`${f.marca_id}|${f.gml_id}|${f.equivalencia_id ?? ""}`} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                {f.ruta} <span className="text-tinta-suave">({f.marca})</span>
              </span>
              <span className="num">{unidades(f.unidades)} u</span>
            </li>
          ))}
        </ul>
        {r.por_entrega.length > 1 && (
          <div className="space-y-1 text-xs text-tinta-suave">
            {r.por_entrega.map((pe) => {
              const entrega = l.entregas.find((e) => e.id === pe.entrega_id);
              return (
                <p key={pe.entrega_id}>
                  <strong className="text-tinta">{entrega ? mesLargo(entrega.periodo) : "Entrega"}</strong>
                  {pe.temporada ? ` (${pe.temporada})` : ""}: {pe.filas.map((f) => `${f.ruta} ${unidades(f.unidades)}`).join(" · ")}
                </p>
              );
            })}
          </div>
        )}
      </div>
    </details>
  );
}

/** 08e §5.5: la causa de un evento que la guarda (`reprogramar_suelta`): «causa: Producción». `null` si no tiene. */
export const textoCausaEvento = (e: Pick<EventoCompraApi, "causa">): string | null => (e.causa ? `causa: ${ETIQUETA_CAUSA_FECHA[e.causa] ?? e.causa}` : null);

function Historial({ eventos }: { eventos: readonly EventoCompraApi[] }) {
  const ordenados = [...eventos].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">Historial de cambios</h3>
      {ordenados.length === 0 ? (
        <p className="text-sm text-tinta-suave">Todavía sin movimientos registrados.</p>
      ) : (
        <ol className="divide-y divide-borde rounded-lg border border-borde bg-superficie">
          {ordenados.map((e) => (
            <li key={e.id} className="px-3 py-2 text-sm">
              <p>
                <strong>{ETIQUETA_ACCION_EVENTO[e.accion]}</strong>
                {e.resumen ? ` · ${e.resumen}` : ""}
              </p>
              <p className="text-xs text-tinta-suave">
                {e.usuario_nombre ?? "—"} · {instantePantalla(e.created_at)}
                {e.motivo ? ` · motivo: ${e.motivo}` : ""}
                {textoCausaEvento(e) ? ` · ${textoCausaEvento(e)}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
