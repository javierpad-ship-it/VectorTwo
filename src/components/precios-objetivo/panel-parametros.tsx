"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useAccion } from "@/app/(app)/planificacion/proyeccion/use-proyeccion";
import { api } from "@/lib/api-client";
import { formatearNumero, plural } from "@/lib/formato";
import { calcularObjetivos } from "@/lib/precios-objetivo/calculo";
import { ORIGENES, SIMBOLO_MONEDA } from "@/lib/precios-objetivo/origenes";
import type { GuardarParametrosApi, ParametrosPreciosApi, ParametrosTeoricosApi } from "@/lib/precios-objetivo/tipos-api";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import {
  CAMPOS_PARAMETROS,
  CODIGOS_RECARGAR,
  formatearFactor,
  formatearFecha,
  formatearFechaHora,
  formatearIgv,
  formatearMonto,
  formatearTipoCambio,
  parametrosSinCambios,
  textoError,
  validarParametros,
  valoresDeParametros,
  type CampoParametro,
  type FilaVista,
  type ValoresParametros,
} from "./vista";

/** Compras → Proveedores, donde se completa el país (el origen de la E2 sale de ahí, ficha 15 §2.8). */
export const RUTA_PROVEEDORES = "/compras/proveedores";

/**
 * Pestaña «Parámetros teóricos» (ficha 15 §4.3): la versión vigente (cinco orígenes con su moneda fija, los dos tipos de cambio y el
 * IGV), el aviso de proveedores sin país, [Guardar nueva versión] para admin y planner y la tabla de versiones (no se edita ninguna).
 */
export function PanelParametros({
  datos,
  cargando,
  error,
  puedeEditar,
  definidas,
  ejemplo,
  onGuardado,
  onRecargar,
}: {
  datos: ParametrosPreciosApi | null;
  cargando: boolean;
  error: string | null;
  puedeEditar: boolean;
  /** Combinaciones definidas: todas cambian su objetivo con una versión nueva. */
  definidas: number;
  /** La primera combinación definida, para el ejemplo antes → después. */
  ejemplo: FilaVista | null;
  onGuardado: (r: GuardarParametrosApi) => void | Promise<void>;
  onRecargar: () => void;
}) {
  const [editando, setEditando] = useState(false);

  if (error) return <Alert>{error}</Alert>;
  if (!datos) return <p className="py-6 text-center text-sm text-tinta-suave">{cargando ? "Cargando…" : "Sin datos."}</p>;

  const v = datos.vigente;
  return (
    <div className="space-y-4">
      <Card
        titulo={`Versión vigente: v${v.version}`}
        descripcion={`Guardada${v.usuario_nombre ? ` por ${v.usuario_nombre}` : ""} el ${formatearFecha(v.created_at)}${v.nota ? ` · ${v.nota}` : ""}`}
        acciones={puedeEditar ? <Button onClick={() => setEditando(true)}>Guardar nueva versión</Button> : undefined}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <table className="w-full text-sm" aria-label="Factor de importación por origen">
            <thead className="text-left text-xs uppercase tracking-wide text-tinta-suave">
              <tr>
                <th className="py-1 pr-3 font-medium">Origen</th>
                <th className="py-1 pr-3 font-medium">Moneda</th>
                <th className="py-1 text-right font-medium">Factor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {ORIGENES.map((o) => (
                <tr key={o.clave}>
                  <td className="py-1 pr-3">{o.nombre}</td>
                  <td className="py-1 pr-3 text-tinta-suave">
                    {o.moneda} ({SIMBOLO_MONEDA[o.moneda]})
                  </td>
                  <td className="py-1 text-right font-mono tabular-nums">{formatearFactor(v[o.columnaFactor])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-sm">
            <dt className="text-tinta-suave">Tipo de cambio USD</dt>
            <dd className="text-right font-mono tabular-nums">{formatearTipoCambio(v.tipo_cambio_usd)}</dd>
            <dt className="text-tinta-suave">Tipo de cambio EUR</dt>
            <dd className="text-right font-mono tabular-nums">{formatearTipoCambio(v.tipo_cambio_eur)}</dd>
            <dt className="text-tinta-suave">IGV</dt>
            <dd className="text-right font-mono tabular-nums">{formatearIgv(v.igv_pct)} %</dd>
          </dl>
        </div>
        <p className="mt-3 text-xs text-tinta-suave">La moneda de cada origen es fija: Perú en soles; Panamá, USA y Asia en dólares; Europa en euros.</p>
      </Card>

      <Card titulo="Países de los proveedores">
        {datos.proveedores_sin_pais > 0 ? (
          <Alert tono="aviso">
            {plural(datos.proveedores_sin_pais, "proveedor activo sin país", "proveedores activos sin país")}: completa su país para que la alerta de compras sepa su origen.{" "}
            <Link href={RUTA_PROVEEDORES} className="font-medium underline underline-offset-2">
              Ver proveedores
            </Link>
          </Alert>
        ) : (
          <p className="text-sm text-tinta">Todos los proveedores activos tienen país.</p>
        )}
        <p className="mt-2 text-xs text-tinta-suave">La asignación de países a orígenes llega en la siguiente entrega.</p>
      </Card>

      <Card titulo="Versiones" descripcion="La más reciente primero. Ninguna se edita ni se borra: guardar crea la siguiente.">
        <TablaVersiones versiones={datos.versiones} />
      </Card>

      {editando && (
        <FormularioParametros
          vigente={v}
          definidas={definidas}
          ejemplo={ejemplo}
          onCerrar={() => setEditando(false)}
          onRecargar={() => {
            setEditando(false);
            onRecargar();
          }}
          onGuardado={async (r) => {
            setEditando(false);
            await onGuardado(r);
          }}
        />
      )}
    </div>
  );
}

export function TablaVersiones({ versiones }: { versiones: ParametrosTeoricosApi[] }) {
  const columnas: Columna<ParametrosTeoricosApi>[] = [
    { clave: "version", titulo: "Versión", render: (p) => <span className="font-mono">v{p.version}</span> },
    ...ORIGENES.map(
      (o): Columna<ParametrosTeoricosApi> => ({ clave: o.clave, titulo: o.nombre, className: "text-right", render: (p) => <span className="font-mono tabular-nums">{formatearFactor(p[o.columnaFactor])}</span> })
    ),
    { clave: "usd", titulo: SIMBOLO_MONEDA.USD, className: "text-right", render: (p) => <span className="font-mono tabular-nums">{formatearTipoCambio(p.tipo_cambio_usd)}</span> },
    { clave: "eur", titulo: SIMBOLO_MONEDA.EUR, className: "text-right", render: (p) => <span className="font-mono tabular-nums">{formatearTipoCambio(p.tipo_cambio_eur)}</span> },
    { clave: "igv", titulo: "IGV %", className: "text-right", render: (p) => <span className="font-mono tabular-nums">{formatearIgv(p.igv_pct)}</span> },
    { clave: "nota", titulo: "Nota", render: (p) => <span className="text-tinta-suave">{p.nota ?? "—"}</span> },
    {
      clave: "quien",
      titulo: "Quién y cuándo",
      render: (p) => (
        <span className="whitespace-nowrap text-xs text-tinta-suave">
          {p.usuario_nombre ?? "—"}
          <br />
          {formatearFechaHora(p.created_at)}
        </span>
      ),
    },
  ];
  return <DataTable etiqueta="Versiones de parámetros" columnas={columnas} filas={versiones} claveFila={(p) => String(p.version)} vacio="Sin versiones." />;
}

/** Formulario de una versión nueva: los ocho valores precargados, nota opcional y el efecto antes de guardar. */
export function FormularioParametros({
  vigente,
  definidas,
  ejemplo,
  onGuardado,
  onRecargar,
  onCerrar,
}: {
  vigente: ParametrosTeoricosApi;
  definidas: number;
  ejemplo: FilaVista | null;
  onGuardado: (r: GuardarParametrosApi) => void | Promise<void>;
  onRecargar: () => void;
  onCerrar: () => void;
}) {
  const idForm = useId();
  const accion = useAccion();
  const [valores, setValores] = useState<ValoresParametros>(() => valoresDeParametros(vigente));
  const [intentado, setIntentado] = useState(false);

  const validacion = validarParametros(valores, vigente.version);
  const errores = intentado && !validacion.ok ? validacion.errores : {};
  const sinCambios = validacion.ok && parametrosSinCambios(validacion.cuerpo, vigente);
  const def = ejemplo?.fila.definicion && ejemplo.fila.definicion.activo ? ejemplo.fila.definicion : null;
  const antes = def ? calcularObjetivos(def, vigente) : null;
  const despues = def && validacion.ok ? calcularObjetivos(def, validacion.cuerpo) : null;

  const cambiar = (campo: CampoParametro | "nota", valor: string) => setValores((v) => ({ ...v, [campo]: valor }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setIntentado(true);
    if (!validacion.ok) return;
    const r = await accion.ejecutar(() => api.post<GuardarParametrosApi>("/api/precios-objetivo/parametros", validacion.cuerpo));
    if (r.ok) await onGuardado(r.valor);
  }

  return (
    <Modal
      titulo="Guardar nueva versión de parámetros"
      descripcion={`Parte de la v${vigente.version}. Guardar crea la v${vigente.version + 1}; la vigente no se modifica.`}
      ancho="max-w-3xl"
      cerrable={!accion.ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar} disabled={accion.ocupado}>
            Cancelar
          </Button>
          <Button type="submit" form={idForm} disabled={accion.ocupado}>
            {accion.ocupado ? "Guardando…" : "Guardar versión"}
          </Button>
        </>
      }
    >
      <form id={idForm} onSubmit={(e) => void guardar(e)} className="space-y-4" noValidate>
        {accion.error && (
          <Alert onCerrar={accion.limpiar}>
            {textoError(accion.error)}
            {accion.error.codigo && CODIGOS_RECARGAR.has(accion.error.codigo) && (
              <>
                {" "}
                <button type="button" onClick={onRecargar} className="font-medium underline underline-offset-2">
                  Recargar
                </button>
              </>
            )}
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          {CAMPOS_PARAMETROS.map(({ campo, etiqueta, hint }) => (
            <Field key={campo} label={etiqueta} hint={hint} error={errores[campo]}>
              <Input inputMode="decimal" autoComplete="off" value={valores[campo]} onChange={(e) => cambiar(campo, e.target.value)} />
            </Field>
          ))}
        </div>
        <Field label="Nota (opcional)" error={errores.nota}>
          <Textarea rows={2} value={valores.nota} onChange={(e) => cambiar("nota", e.target.value)} placeholder="Tipo de cambio de diciembre" />
        </Field>

        {sinCambios ? (
          <Alert tono="neutro">No cambiaste ningún valor: guardar así no crea una versión nueva.</Alert>
        ) : (
          <Alert tono="info">Cambia los precios objetivo de las {formatearNumero(definidas)} combinaciones definidas.</Alert>
        )}

        {ejemplo && antes && (
          <section aria-label="Ejemplo antes y después" className="rounded-lg border border-borde bg-fondo p-3">
            <h3 className="text-sm font-semibold text-tinta">Ejemplo: {ejemplo.combinacion}</h3>
            <p className="text-xs text-tinta-suave">Objetivo máximo y mínimo, antes → después.</p>
            <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              {antes.map((o, i) => {
                const d = despues?.[i];
                return (
                  <div key={o.clave} className="contents">
                    <dt className="text-tinta-suave">
                      {o.nombre} ({SIMBOLO_MONEDA[o.moneda]})
                    </dt>
                    <dd className="text-right font-mono tabular-nums text-tinta">
                      {formatearMonto(o.max)} – {formatearMonto(o.min)} → {d ? `${formatearMonto(d.max)} – ${formatearMonto(d.min)}` : "—"}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        )}
      </form>
    </Modal>
  );
}
