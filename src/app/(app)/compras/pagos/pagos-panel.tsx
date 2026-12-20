"use client";

import { useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Rol } from "@/lib/auth/roles";
import { mensajeError } from "@/lib/formato";
import { useMisCombinaciones } from "@/lib/responsables/use-mis-combinaciones";
import { useHojaPagos } from "@/lib/compras/use-compras";
import { resumenSinFormaPago } from "@/lib/compras/pagos-hoja";
import { hojaPagosExcel, NOMBRE_HOJA_PAGOS, nombreArchivoPagos } from "@/lib/compras/pagos-excel";
import {
  consultaHojaPagos,
  filtrosDeParametros,
  hayFiltrosHojaPagos,
  HREF_REGISTRO_SIN_FORMA_PAGO,
  leerParametrosHojaPagos,
  quitarFiltrosHojaPagos,
  rotuloParteHoja,
  textoAvisoSinFormaPago,
  textoFiltrosHojaPagos,
  vistaHojaPagos,
  type ParametrosHojaPagos,
  type PartesMarcadas,
} from "@/lib/compras/pagos-vista";
import { MONEDAS, TIPOS_PAGO, VENTANAS_HOJA_PAGOS, type Moneda, type TipoPago, type VentanaHojaPagos } from "@/lib/compras/tipos";
import { ETIQUETA_TIPO_PAGO, type HojaPagosApi, type PagoApi, type PagoHojaApi } from "@/lib/compras/tipos-api";
import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Button } from "@/components/ui/button";
import { ChipsMultiples } from "@/components/ui/chips-multiples";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { EmptyState } from "@/components/ui/empty-state";
import { EsqueletoTabla } from "@/components/ui/esqueleto";
import { Field, Input, Select } from "@/components/ui/form";
import { IntroPantalla } from "@/components/ui/intro-pantalla";
import { Switch } from "@/components/ui/switch";
import { BarraFiltros, BotonQuitarFiltros, FiltroAlcance } from "@/components/compras/barra-filtros";
import { alcanceInicial, necesitaCombinaciones } from "@/components/compras/filtros-compartidos";
import { DialogoDesmarcarPago, DialogoMarcarPago } from "@/components/compras/dialogos-pagos";
import { TEXTO_PAGOS_CAMBIARON } from "@/components/compras/vista-pagos";
import { KpisPagos } from "./celdas-pagos";
import { CuadroPorMes, DetallePorProveedor, type AccionesParteHoja } from "./cuadro-pagos";
import { DetalleProveedorModal, TarjetasPorMes } from "./tarjetas-pagos";

export const TITULO_HOJA_PAGOS = "Pagos comprometidos";
export const ROTULO_SIN_OC_EMITIDA = "Incluir compras sin OC emitida";
const NOMBRE_MONEDA: Record<Moneda, string> = { PEN: "Soles (S/)", USD: "Dólares (US$)" };

type DialogoProveedor = { tipo: "proveedor"; moneda: Moneda; proveedorId: string };
/** Marcar o desmarcar; desde el detalle de un proveedor en el celular, `volver` lo reabre al terminar o cancelar. */
type Dialogo = { tipo: "marcar" | "desmarcar"; parte: PagoHojaApi; volver: DialogoProveedor | null } | DialogoProveedor | null;
type Mensaje = { tono: "exito" | "aviso" | "alerta"; texto: string };
const SIN_MARCAS: PartesMarcadas = new Map();

/**
 * `/compras/pagos` (ficha 08p §4.5): lo que falta pagar a los proveedores, por moneda (nunca se suman), tipo y mes. Los cuatro roles la ven y
 * marcan pagado en las compras con OC emitida (`puede_marcar`); solo admin, planner y gerente desmarcan (`puede_desmarcar`). Los filtros viven
 * en la URL y se aplican en el navegador; las cifras salen de `agregarHojaPagos` (la pantalla no suma). Una parte marcada desde aquí queda como
 * «Pagado el …» hasta recargar y deja de sumar al instante.
 */
export function PagosPanel({ rol, perfilId }: { rol: Rol; perfilId: string }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const p = useMemo(() => leerParametrosHojaPagos((k) => search.get(k)), [search]);
  const combos = useMisCombinaciones({ id: perfilId, rol });
  const esperaAlcance = necesitaCombinaciones(rol, p.mio) && combos.cargando;
  const { alcance, ofrece } = alcanceInicial(rol, combos.combinaciones.length, p.mio);
  const mias = alcance === "mias";

  const lectura = useHojaPagos();
  const hoja = lectura.datos;
  // Las marcas de la visita valen para la lectura en la que se hicieron: al releer, la API ya trae la verdad.
  const [marcas, setMarcas] = useState<{ base: HojaPagosApi | null; mapa: PartesMarcadas }>({ base: null, mapa: SIN_MARCAS });
  const marcadas = hoja !== null && marcas.base === hoja ? marcas.mapa : SIN_MARCAS;
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [descargando, setDescargando] = useState(false);

  const filtros = useMemo(() => filtrosDeParametros(p, mias), [p, mias]);
  const vista = useMemo(() => (hoja ? vistaHojaPagos(hoja, marcadas, filtros) : null), [hoja, marcadas, filtros]);
  const sinForma = hoja ? resumenSinFormaPago(hoja.sin_forma_pago, { mias, moneda: p.moneda }) : null;
  const avisoSinForma = sinForma ? textoAvisoSinFormaPago(sinForma) : null;

  const cambiar = (c: Partial<ParametrosHojaPagos>, modo: "push" | "replace" = "push") => {
    const q = consultaHojaPagos({ ...p, ...c });
    const destino = q === "" ? pathname : `${pathname}?${q}`;
    if (modo === "push") window.history.pushState(null, "", destino);
    else window.history.replaceState(null, "", destino);
  };

  function anotar(pago: PagoApi) {
    if (!hoja) return;
    const mapa = new Map(marcadas);
    mapa.set(pago.id, pago);
    setMarcas({ base: hoja, mapa });
  }

  async function releerPorConflicto(texto: string) {
    setDialogo(null);
    setMensaje({ tono: "aviso", texto: `${TEXTO_PAGOS_CAMBIARON} ${texto}` });
    await lectura.recargar();
  }

  const volverA = dialogo?.tipo === "proveedor" ? dialogo : null;
  const acciones: AccionesParteHoja = {
    onMarcar: (parte) => {
      setMensaje(null);
      setDialogo({ tipo: "marcar", parte, volver: volverA });
    },
    onDesmarcar: (parte) => {
      setMensaje(null);
      setDialogo({ tipo: "desmarcar", parte, volver: volverA });
    },
  };

  async function descargarExcel() {
    if (!vista || !hoja) return;
    setDescargando(true);
    setMensaje(null);
    try {
      await descargarLibro({ [NOMBRE_HOJA_PAGOS]: hojaPagosExcel(vista, textoFiltrosHojaPagos(p, mias)) }, nombreArchivoPagos(hoja.hoy));
    } catch (e) {
      setMensaje({ tono: "alerta", texto: `No se pudo generar el Excel: ${mensajeError(e)}` });
    } finally {
      setDescargando(false);
    }
  }

  const proveedorAbierto =
    dialogo?.tipo === "proveedor" && vista ? (vista.detalle.get(dialogo.moneda) ?? []).find((pr) => pr.proveedor.id === dialogo.proveedorId) ?? null : null;
  const cargandoPrimera = esperaAlcance || (lectura.cargando && hoja === null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">{TITULO_HOJA_PAGOS}</h1>
          <IntroPantalla pantalla="compras.pagos" resumen="Lo que falta pagar a los proveedores, mes a mes, según la forma de pago de cada compra.">
            Cuenta cada parte sin marcar como pagada de las compras no canceladas, en la moneda de la compra (nunca se suman soles con dólares). Firme es
            lo que tiene OC emitida; lo demás va aparte, en el tono claro del mes, como «sin OC emitida». Vencido es lo que tenía fecha probable anterior
            a hoy y nadie marcó como pagado. Los montos son lo que se gira al proveedor: con IGV en las compras locales que lo llevan.
          </IntroPantalla>
        </div>
        <Button variante="secundario" onClick={() => void descargarExcel()} disabled={!vista || descargando}>
          {descargando ? "Generando…" : "Descargar Excel"}
        </Button>
      </div>

      <BarraFiltros
        chips={
          <>
            <FiltroAlcance ofrece={ofrece} alcance={alcance} etiquetaMias="Mis compras" etiquetaTodas="Todas" onCambiar={(mio) => cambiar({ mio })} />
            <span className="inline-flex items-center gap-1.5">
              <Switch checked={p.incluirSinOc} onChange={(v) => cambiar({ incluirSinOc: v })} label={ROTULO_SIN_OC_EMITIDA} className="tactil:min-h-11" />
              <Ayuda titulo={ROTULO_SIN_OC_EMITIDA}>
                Compras en negociación, propuesta o aprobación, todavía sin OC emitida. Encendido, sus pagos suman en el tono claro del mes; apagado, ves
                solo lo firme.
              </Ayuda>
            </span>
            <Switch checked={p.incluirIntercompany} onChange={(v) => cambiar({ incluirIntercompany: v })} label="Incluir intercompany" className="tactil:min-h-11" />
          </>
        }
        campos={
          <>
            <Field label="Buscar" className="col-span-2 md:col-span-1">
              <Input type="search" value={p.q} onChange={(e) => cambiar({ q: e.target.value }, "replace")} placeholder="Proveedor, compra u OC" />
            </Field>
            <Field label="Moneda">
              <Select value={p.moneda ?? ""} onChange={(e) => cambiar({ moneda: (e.target.value || null) as Moneda | null })}>
                <option value="">Todas</option>
                {MONEDAS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ventana">
              <Select value={String(p.ventana)} onChange={(e) => cambiar({ ventana: Number(e.target.value) as VentanaHojaPagos })}>
                {VENTANAS_HOJA_PAGOS.map((v) => (
                  <option key={v} value={v}>
                    {v} meses
                  </option>
                ))}
              </Select>
            </Field>
            <div className="col-span-2 flex flex-col gap-1 md:col-span-1">
              <span className="text-sm font-medium text-tinta">Tipo</span>
              <ChipsMultiples
                etiqueta="Tipo de pago"
                items={TIPOS_PAGO.map((t) => ({ id: t, label: ETIQUETA_TIPO_PAGO[t] }))}
                valor={p.tipos}
                onCambiar={(ids) => cambiar({ tipos: TIPOS_PAGO.filter((t) => ids.includes(t)) as TipoPago[] })}
              />
            </div>
          </>
        }
        pie={<BotonQuitarFiltros hay={hayFiltrosHojaPagos(p)} onQuitar={() => cambiar(quitarFiltrosHojaPagos(p))} />}
      />

      {lectura.error && (
        <Alert tono="alerta">
          {lectura.error}{" "}
          <Button tamano="sm" variante="secundario" onClick={() => void lectura.recargar()}>
            Reintentar
          </Button>
        </Alert>
      )}
      {mensaje && <Alert tono={mensaje.tono}>{mensaje.texto}</Alert>}

      {avisoSinForma && (
        <div data-aviso-sin-forma-pago="">
          <Alert tono="aviso">
            <span className="block">{avisoSinForma}</span>
            <span className="mt-2 block">
              <EnlaceBoton href={HREF_REGISTRO_SIN_FORMA_PAGO} variante="secundario" tamano="sm">
                Ver en Registro
              </EnlaceBoton>
            </span>
          </Alert>
        </div>
      )}

      {cargandoPrimera && <EsqueletoTabla columnas={8} etiqueta="Cargando los pagos comprometidos" />}

      {vista && !esperaAlcance && vista.bloques.length === 0 && (
        <EmptyState
          titulo="No hay pagos comprometidos con estos filtros."
          detalle={hayFiltrosHojaPagos(p) || p.q.trim() !== "" ? "Prueba quitando filtros o cambiando la búsqueda." : "Ninguna compra tiene partes sin pagar."}
        />
      )}

      {vista &&
        !esperaAlcance &&
        vista.bloques.map((b) => (
          <section key={b.moneda} className="space-y-4" aria-labelledby={`pagos-${b.moneda}`} data-bloque-moneda={b.moneda}>
            <h2 id={`pagos-${b.moneda}`} className="text-lg font-semibold">
              {NOMBRE_MONEDA[b.moneda]}
            </h2>
            <KpisPagos bloque={b} />
            <div className="hidden space-y-4 md:block" data-vista-pc="">
              <div className="space-y-2">
                <h3 className="text-base font-semibold">Por mes</h3>
                <CuadroPorMes bloque={b} meses={vista.meses} />
              </div>
              <DetallePorProveedor key={`${b.moneda}`} bloque={b} proveedores={vista.detalle.get(b.moneda) ?? []} meses={vista.meses} hoy={vista.hoy} acciones={acciones} />
            </div>
            <div className="md:hidden" data-vista-celular="">
              <TarjetasPorMes bloque={b} meses={vista.meses} onAbrirProveedor={(proveedorId) => setDialogo({ tipo: "proveedor", moneda: b.moneda, proveedorId })} />
            </div>
          </section>
        ))}

      {proveedorAbierto && dialogo?.tipo === "proveedor" && vista && (
        <DetalleProveedorModal proveedor={proveedorAbierto} moneda={dialogo.moneda} hoy={vista.hoy} acciones={acciones} onCerrar={() => setDialogo(null)} />
      )}
      {dialogo?.tipo === "marcar" && hoja && (
        <DialogoMarcarPago
          compraId={dialogo.parte.compra.id}
          compraNumero={dialogo.parte.compra.numero}
          moneda={dialogo.parte.compra.moneda}
          pago={dialogo.parte}
          hoy={hoja.hoy}
          onCerrar={() => setDialogo(dialogo.volver)}
          onConflicto={releerPorConflicto}
          onHecho={(r) => {
            anotar(r.pago);
            setDialogo(dialogo.volver);
            setMensaje({ tono: "exito", texto: `${rotuloParteHoja(r.pago)} de ${dialogo.parte.compra.numero} marcado como pagado. Ya no suma; queda en el historial.` });
          }}
        />
      )}
      {dialogo?.tipo === "desmarcar" && (
        <DialogoDesmarcarPago
          compraId={dialogo.parte.compra.id}
          compraNumero={dialogo.parte.compra.numero}
          moneda={dialogo.parte.compra.moneda}
          pago={dialogo.parte}
          onCerrar={() => setDialogo(dialogo.volver)}
          onConflicto={releerPorConflicto}
          onHecho={(r) => {
            anotar(r.pago);
            setDialogo(dialogo.volver);
            setMensaje({ tono: "exito", texto: `${rotuloParteHoja(r.pago)} de ${dialogo.parte.compra.numero} vuelve a estar por pagar. Queda en el historial con el motivo.` });
          }}
        />
      )}
    </div>
  );
}
