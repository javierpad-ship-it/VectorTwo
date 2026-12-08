"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { useConfirmar } from "@/components/ui/use-confirmar";
import type { OpcionViajeApi } from "@/lib/compras/agrupadores/tipos-api";
import type { LineaCapturaCuerpo } from "@/lib/compras/esquemas";
import { MAX_LINEAS_COMPRA } from "@/lib/compras/tipos";
import type { RespuestaCrearCompraApi } from "@/lib/compras/tipos-api";
import { crearCompra, useAccion } from "@/lib/compras/use-compras";
import type { ProveedorFichaApi } from "@/lib/proveedores/tipos-api";
import { dinero, mesLargo, unidades } from "./formato";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { useGuardiaSalida } from "./use-guardia-salida";
import { CamposCabecera, type ProveedorCaptura } from "./formulario-cabecera";
import { DialogoLinea } from "./formulario-linea";
import {
  cabeceraVacia,
  lineaDelError,
  lineaVacia,
  mesesLlegada,
  mesInicialLinea,
  resumenLinea,
  totalesCaptura,
  validarNuevaCompra,
  type BorradorCabecera,
  type BorradorLinea,
  type CatalogoCaptura,
} from "./vista-captura";

type LineaLista = { borrador: BorradorLinea; cuerpo: LineaCapturaCuerpo };

/**
 * «Nueva compra» (ficha 08g §4.1; los tres roles): una sola página con la cabecera, las líneas (una tarjeta por línea con su resumen en dos
 * renglones, [Editar] y [Quitar], y «+ Agregar línea» que abre el formulario de línea) y el total de unidades y de costo. «Guardar compra»
 * manda todo en UNA petición (`POST /api/compras`): una sola compra en negociación, sin compras a medias; el botón se deshabilita mientras envía para no
 * crear dos con un doble toque. Un rechazo de una línea (`detalle.linea`) marca su tarjeta y abre su formulario con el texto de la API. Salir
 * con cambios sin guardar pide confirmación por cualquier camino: «Volver», Atrás del navegador, un enlace del menú o cerrar la pestaña
 * (`useGuardiaSalida`).
 */
export function NuevaCompra({
  catalogo,
  proveedores,
  onProveedorCreado,
  viajes,
  viajeInicial,
  hoy,
  onCreada,
  onSalir,
}: {
  catalogo: CatalogoCaptura;
  proveedores: readonly ProveedorCaptura[];
  onProveedorCreado?: (ficha: ProveedorFichaApi) => void | Promise<void>;
  viajes: readonly OpcionViajeApi[] | null;
  /** El viaje activo (id) o `""` («Sin viaje»). */
  viajeInicial: string;
  hoy: string;
  onCreada: (r: RespuestaCrearCompraApi) => void | Promise<void>;
  onSalir: () => void;
}) {
  const accion = useAccion();
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();
  const [cabecera, setCabecera] = useState<BorradorCabecera>(() => cabeceraVacia(hoy, viajeInicial));
  const [lineas, setLineas] = useState<LineaLista[]>([]);
  /** 08h (§2.9): «Llegada esperada (todas las líneas)»: solo prellena la entrega única de cada línea nueva; no se guarda aparte. */
  const [llegadaComun, setLlegadaComun] = useState("");
  /** El formulario abierto: `indice` de la línea que se edita, o `null` para una nueva. */
  const [dialogo, setDialogo] = useState<{ indice: number | null } | null>(null);
  const [lineaConError, setLineaConError] = useState<number | null>(null);
  const [intento, setIntento] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const vacia = cabeceraVacia(hoy, viajeInicial);
  const hayCambios = lineas.length > 0 || (Object.keys(vacia) as (keyof BorradorCabecera)[]).some((k) => vacia[k] !== cabecera[k]);
  const validacion = validarNuevaCompra(
    cabecera,
    lineas.map((l) => l.cuerpo),
  );
  const totales = totalesCaptura(lineas.map((l) => l.borrador));

  const guardia = useGuardiaSalida(hayCambios);

  /** Salir por «Volver» (sin cambios o tras confirmar): primero se quita la entrada de la guardia del historial. */
  async function volver() {
    setSaliendo(false);
    await guardia.retirar();
    onSalir();
  }

  async function guardar() {
    if (accion.ocupado) return;
    setIntento(true);
    if (!validacion.cuerpo) return;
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
      <Button variante="secundario" tamano="sm" onClick={() => (hayCambios ? setSaliendo(true) : void volver())} disabled={accion.ocupado}>
        ← Volver a Compras
      </Button>
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Nueva compra</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Nace en Negociación: no cuenta en el flujo hasta que se envíe a aprobación, la aprueben JPA y SA y se emita su OC. Mientras esté en negociación podrás corregirla; en
          cualquier etapa, asignarla a un embarque y agregar fotos desde su detalle.
        </p>
      </div>

      {accion.error && !errorEnDialogo && <AlertaErrorCompra error={accion.error} onCerrar={accion.limpiar} />}
      {intento && validacion.errores.general && <Alert>{validacion.errores.general}</Alert>}

      <Card titulo="Cabecera">
        <CamposCabecera valor={cabecera} onCambiar={setCabecera} proveedores={proveedores} onProveedorCreado={onProveedorCreado} conOc viajes={viajes} errores={intento ? validacion.errores : {}} />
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
          {lineas.length === 0 ? (
            <EmptyState titulo="Todavía no hay líneas" detalle="Cada línea es un producto con sus unidades y su llegada esperada.">
              <Button onClick={() => setDialogo({ indice: null })}>+ Agregar línea</Button>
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
          {intento && validacion.errores.lineas && <p className="text-xs font-medium text-alerta">{validacion.errores.lineas}</p>}
        </div>
      </Card>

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
          key={abierta ?? "nueva"}
          titulo={abierta === null ? "Agregar línea" : `Editar línea ${abierta + 1}`}
          inicial={abierta === null ? lineaVacia(mesInicialLinea(cabecera.fecha, llegadaComun)) : lineas[abierta].borrador}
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
      {dialogoConfirmar}
    </div>
  );
}
