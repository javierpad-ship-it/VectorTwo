"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { idCampo } from "@/components/ui/errores-formulario";
import { Field, Input, Select } from "@/components/ui/form";
import { TarjetaRadio } from "@/components/ui/opciones-grandes";
import { Segmentado } from "@/components/ui/segmentado";
import type { OpcionesConfirmar } from "@/components/ui/use-confirmar";
import { montoTexto, simboloMoneda } from "@/lib/compras/pagos";
import { MAX_NOTA_PAGO, MAX_PARTES_PAGO, type Moneda, type TipoPago } from "@/lib/compras/tipos";
import { ETIQUETA_MODALIDAD_PAGO, ETIQUETA_TIPO_PAGO } from "@/lib/compras/tipos-api";
import { fechaPantalla } from "@/lib/formato";
import {
  agregarFila,
  AYUDA_MODALIDAD,
  avisoPaisIgv,
  avisoAdelantoTarde,
  avisosFila,
  calcularPie,
  cambiarFila,
  cambiarModo,
  completarConSaldo,
  cuantasDeTipo,
  elegirModalidad,
  filaConDatos,
  filasQueQuitaContador,
  filasQueQuitaModalidad,
  fijarCantidad,
  maximoDeTipo,
  MODALIDADES_EDITOR,
  montoDeFila,
  puedeQuitarFila,
  quitarFila,
  razonNoModalidad,
  razonSinPorcentaje,
  rotuloFila,
  textoBaseValor,
  textoPie,
  partesPieCompacto,
  tiposDeModalidad,
  type BorradorPagos,
  type ErroresPagos,
  type FechasCompra,
  type FilaPago,
  type ValorCompra,
} from "./vista-pagos";

/** `id` del primer control del editor (la primera opción de modalidad): destino del resumen de errores cuando falta la forma de pago. */
export const idModalidadPagos = (base: string): string => idCampo(base, "pagos-modalidad");
export const idFechaPago = (base: string, clave: string): string => idCampo(base, `pago-${clave}-fecha`);
export const idMontoPago = (base: string, clave: string): string => idCampo(base, `pago-${clave}-monto`);

const SIN_FECHAS: FechasCompra = {};

/** Adónde lleva el resumen de errores: el primer campo con error de una fila o, si el error es general, la modalidad. */
export function destinoErrorPagos(base: string, b: BorradorPagos, e: ErroresPagos): string {
  if (e.general) return idModalidadPagos(base);
  for (const f of b.filas) {
    const ef = e.filas[f.clave];
    if (ef?.fecha) return idFechaPago(base, f.clave);
    if (ef?.monto) return idMontoPago(base, f.clave);
  }
  return idModalidadPagos(base);
}

/**
 * Editor de la forma de pago (ficha 08p, §4.1): el mismo componente en «Nueva compra» (tarjeta después de las líneas) y en el `Modal` del
 * detalle (M6). Controlado desde fuera: el borrador y su validación los guarda quien lo usa; aquí solo el foco de la última fila tocada (para
 * «Completar con el saldo») y qué notas están abiertas.
 *
 *  - «Pagos con IGV» arriba, propuesta por la moneda (la propone `borradorInicial`) y con el aviso del país si no es Perú (no bloquea).
 *  - Cinco opciones grandes de modalidad; cambiarla con filas llenas pide confirmar.
 *  - «¿En cuántas cuotas?» y «¿En cuántas partes el adelanto?» agregan o quitan filas vacías; contado, «+ Agregar parte».
 *  - Cada fila: tipo, fecha probable, monto con el selector «monto / %» (nunca se escribe «30 %»; se guarda el monto) y nota plegada.
 *  - Pie fijo abajo (también en el celular, compacto) con el valor para pagar, los pagos, la diferencia y el %; el cuadre SOLO avisa (verde o
 *    ámbar). Sin partes, el pie pide «Indica la forma de pago.» en vez del cuadre.
 *  - Celular: una tarjeta por fila, campos a todo el ancho, teclado decimal y objetivos de 44 px; sin scroll horizontal.
 */
export function EditorPagos({
  base,
  borrador: b,
  onCambiar,
  moneda,
  valor,
  hoy,
  fechas = SIN_FECHAS,
  pais = null,
  condiciones = null,
  errores,
  confirmar,
  deshabilitado = false,
}: {
  /** El `useId` del formulario (arma los `id` de los controles para el resumen de errores). */
  base: string;
  borrador: BorradorPagos;
  onCambiar: (b: BorradorPagos) => void;
  moneda: Moneda;
  valor: ValorCompra;
  hoy: string;
  /** E2 (§5.3): la fecha de la compra y sus meses de llegada, para avisar bajo cada parte (no bloquea). */
  fechas?: FechasCompra;
  /** País del proveedor (aviso del IGV) y sus condiciones de pago (recordatorio en gris). */
  pais?: string | null;
  condiciones?: string | null;
  /** Errores visibles (solo después de un intento de guardar); `null` = no se muestran. */
  errores: ErroresPagos | null;
  confirmar: (o: OpcionesConfirmar) => Promise<boolean>;
  deshabilitado?: boolean;
}) {
  const nombreGrupo = useId();
  const [foco, setFoco] = useState<string | null>(null);
  const [notas, setNotas] = useState<ReadonlySet<string>>(() => new Set());
  const [mensajeSaldo, setMensajeSaldo] = useState<string | null>(null);
  const [pieAbierto, setPieAbierto] = useState(false);
  const idDetallePie = useId();
  const pie = calcularPie(b, valor);
  const tonoPie =
    pie.sinPartes || pie.cuadra === null
      ? "text-tinta"
      : pie.cuadra
        ? "text-exito"
        : "rounded border-l-4 border-l-aviso bg-aviso-suave px-2 py-1 text-tinta";
  /** En la línea compacta, el ámbar va de fondo (sin el borde grueso, que le quitaría ancho a 390 px). */
  const tonoCompacto = pie.sinPartes || pie.cuadra === null ? "text-tinta" : pie.cuadra ? "text-exito" : "bg-aviso-suave text-tinta";
  const compacto = partesPieCompacto(pie, moneda);
  const sinPct = razonSinPorcentaje(b, valor);
  const aviso = avisoPaisIgv(b.conIgv, moneda, pais);
  const adelantoTarde = avisoAdelantoTarde(b);
  const s = simboloMoneda(moneda);

  async function elegir(m: NonNullable<BorradorPagos["modalidad"]>) {
    if (m === b.modalidad) return;
    const perdidas = filasQueQuitaModalidad(b, m).filter(filaConDatos);
    if (
      perdidas.length > 0 &&
      !(await confirmar({
        titulo: "¿Cambiar la modalidad?",
        mensaje: `Se quitan ${perdidas.length === 1 ? "1 parte ya escrita" : `${perdidas.length} partes ya escritas`} que no son de «${ETIQUETA_MODALIDAD_PAGO[m]}».`,
        confirmar: "Cambiar modalidad",
      }))
    )
      return;
    onCambiar(elegirModalidad(b, m));
  }

  async function cantidad(t: TipoPago, n: number) {
    const perdidas = filasQueQuitaContador(b, t, n).filter(filaConDatos);
    if (
      perdidas.length > 0 &&
      !(await confirmar({ titulo: "¿Quitar una parte?", mensaje: "La última parte ya tiene datos escritos: si bajas la cantidad, se pierden.", confirmar: "Quitar parte" }))
    )
      return;
    onCambiar(fijarCantidad(b, t, n));
  }

  function completar() {
    const r = completarConSaldo(b, foco, pie.valor);
    if ("error" in r) {
      setMensajeSaldo(r.error);
      return;
    }
    setMensajeSaldo(null);
    onCambiar(r.borrador);
    setFoco(r.clave);
  }

  const tipos = b.modalidad ? tiposDeModalidad(b.modalidad) : [];
  const combinada = tipos.length === 2;

  return (
    <div className="space-y-4">
      {condiciones && condiciones.trim() !== "" && <p className="text-sm text-tinta-suave">Condiciones del proveedor: {condiciones}</p>}

      <div className="space-y-2">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-borde px-3 py-2">
          <input
            type="checkbox"
            checked={b.conIgv}
            disabled={deshabilitado}
            onChange={(e) => onCambiar({ ...b, conIgv: e.target.checked })}
            className="mt-0.5 h-4 w-4 shrink-0 accent-marca tactil:h-5 tactil:w-5"
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-tinta">Pagos con IGV</span>
            <span className="block text-xs text-tinta-suave">Marca si lo que le pagas al proveedor incluye el IGV (compras locales).</span>
          </span>
        </label>
        {aviso && <Alert tono="aviso">{aviso}</Alert>}
      </div>

      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-1 text-sm font-medium text-tinta">
          Modalidad<span aria-hidden="true" className="ml-0.5 text-alerta">*</span>
        </legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {MODALIDADES_EDITOR.map((m, i) => {
            const razon = razonNoModalidad(b, m);
            return (
              <div key={m} id={i === 0 ? idModalidadPagos(base) : undefined} tabIndex={i === 0 ? -1 : undefined} className="min-w-0 outline-none">
                <TarjetaRadio
                  name={nombreGrupo}
                  valor={m}
                  elegido={b.modalidad === m}
                  onElegir={() => void elegir(m)}
                  titulo={ETIQUETA_MODALIDAD_PAGO[m]}
                  descripcion={razon ?? AYUDA_MODALIDAD[m]}
                  disabled={deshabilitado || razon !== null}
                />
              </div>
            );
          })}
        </div>
        {errores?.general && <p className="text-xs font-medium text-alerta">{errores.general}</p>}
      </fieldset>

      {b.modalidad && (
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {tipos.includes("adelanto") && (
            <Contador etiqueta="¿En cuántas partes el adelanto?" valor={cuantasDeTipo(b, "adelanto")} max={maximoDeTipo(b, "adelanto")} deshabilitado={deshabilitado} onCambiar={(n) => void cantidad("adelanto", n)} />
          )}
          {tipos.includes("credito") && (
            <Contador etiqueta="¿En cuántas cuotas?" valor={cuantasDeTipo(b, "credito")} max={maximoDeTipo(b, "credito")} deshabilitado={deshabilitado} onCambiar={(n) => void cantidad("credito", n)} />
          )}
        </div>
      )}

      {b.filas.length > 0 && (
        <ol className="space-y-3" aria-label="Partes de pago">
          {b.filas.map((f) => (
            <FilaEditor
              key={f.clave}
              base={base}
              fila={f}
              rotulo={rotuloFila(b, f.clave)}
              tiposElegibles={combinada ? tipos : null}
              moneda={moneda}
              valor={pie.valor}
              sinPct={sinPct}
              hoy={hoy}
              fechas={fechas}
              errores={errores?.filas[f.clave] ?? null}
              notaAbierta={notas.has(f.clave) || f.nota.trim() !== ""}
              puedeQuitar={puedeQuitarFila(b, f.clave)}
              deshabilitado={deshabilitado}
              onFoco={() => setFoco(f.clave)}
              onCambiar={(c) => onCambiar(cambiarFila(b, f.clave, c))}
              onModo={(modo) => onCambiar(cambiarModo(b, f.clave, modo, pie.valor))}
              onAbrirNota={() => setNotas((xs) => new Set([...xs, f.clave]))}
              onQuitar={() => onCambiar(quitarFila(b, f.clave))}
            />
          ))}
        </ol>
      )}
      {adelantoTarde && <p className="rounded border-l-4 border-l-aviso bg-aviso-suave px-2 py-1 text-xs text-tinta">{adelantoTarde}</p>}

      {b.modalidad && tipos.includes("contado") && (
        <Button variante="secundario" className="w-full sm:w-auto" disabled={deshabilitado || b.filas.length >= MAX_PARTES_PAGO} onClick={() => onCambiar(agregarFila(b, "contado"))}>
          + Agregar parte de contado
        </Button>
      )}

      {/* QA 2 (§4.1): el pie queda fijo abajo también en el celular, encima de Guardar. En el celular es compacto: una línea («Pagos X de Y ·
          Dif Z») que abre el detalle al tocarla; desde 640 px se ve siempre completo. */}
      <div data-pie-pagos="" className="sticky bottom-0 z-10 -mx-1 rounded-lg border border-borde bg-superficie px-3 py-2 shadow-sm">
        <button
          type="button"
          data-pie-compacto=""
          aria-expanded={pieAbierto}
          aria-controls={idDetallePie}
          onClick={() => setPieAbierto((x) => !x)}
          className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded px-1.5 text-left focus-visible:outline-2 focus-visible:outline-marca sm:hidden ${tonoCompacto}`}
        >
          <span aria-live="polite" className="num flex min-w-0 flex-1 items-baseline gap-1.5 whitespace-nowrap text-xs font-medium">
            <span className="min-w-0 truncate">{compacto.pagos}</span>
            {compacto.dif && (
              <span className="shrink-0">
                <span aria-hidden="true">· </span>
                {compacto.dif}
              </span>
            )}
          </span>
          <span aria-hidden="true" className="shrink-0 text-xs text-tinta-suave">
            {pieAbierto ? "▲" : "▼"}
          </span>
          <span className="sr-only">{pieAbierto ? "Ocultar el detalle del pie" : "Ver el detalle del pie"}</span>
        </button>
        <div id={idDetallePie} className={`space-y-1 ${pieAbierto ? "max-sm:mt-1 max-sm:border-t max-sm:border-borde max-sm:pt-2" : "max-sm:hidden"}`}>
          <p aria-live="polite" className={`num text-sm font-medium ${tonoPie}`}>
            {textoPie(pie, moneda)}
          </p>
          <p className="num text-xs text-tinta-suave">{textoBaseValor(b.conIgv, valor, moneda)}</p>
          {pie.cuadra === false && <p className="text-xs text-tinta">Los pagos no cuadran con el valor para pagar: se guarda igual, con el aviso.</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variante="secundario" tamano="sm" className="w-full sm:w-auto" disabled={deshabilitado || pie.valor === null || b.filas.length === 0} onClick={completar}>
              Completar con el saldo
            </Button>
            {pie.valor !== null && pie.diferencia !== null && pie.diferencia < 0 && <span className="num text-xs text-tinta-suave">Falta {s} {montoTexto(-pie.diferencia)}</span>}
          </div>
        </div>
        {mensajeSaldo && <p className="text-xs font-medium text-alerta">{mensajeSaldo}</p>}
      </div>
    </div>
  );
}

/** «−  3  +» con objetivos de 44 px en el celular; de 1 a `max`. */
function Contador({ etiqueta, valor, max, deshabilitado, onCambiar }: { etiqueta: string; valor: number; max: number; deshabilitado: boolean; onCambiar: (n: number) => void }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <p id={id} className="mb-1 text-sm font-medium text-tinta">
        {etiqueta}
      </p>
      <div role="group" aria-labelledby={id} className="inline-flex items-center gap-2">
        <Button variante="secundario" tamano="sm" aria-label={`Una menos (${etiqueta})`} disabled={deshabilitado || valor <= 1} onClick={() => onCambiar(valor - 1)}>
          −
        </Button>
        <output aria-live="polite" className="num inline-block min-w-8 text-center text-base font-semibold text-tinta">
          {valor}
        </output>
        <Button variante="secundario" tamano="sm" aria-label={`Una más (${etiqueta})`} disabled={deshabilitado || valor >= max} onClick={() => onCambiar(valor + 1)}>
          +
        </Button>
      </div>
    </div>
  );
}

/** Una fila del editor: una tarjeta apilada en el celular; tipo, fecha probable, monto (o %) y nota plegada. */
function FilaEditor({
  base,
  fila: f,
  rotulo,
  tiposElegibles,
  moneda,
  valor,
  sinPct,
  hoy,
  fechas,
  errores,
  notaAbierta,
  puedeQuitar,
  deshabilitado,
  onFoco,
  onCambiar,
  onModo,
  onAbrirNota,
  onQuitar,
}: {
  base: string;
  fila: FilaPago;
  rotulo: string;
  /** En una modalidad combinada, los dos tipos entre los que se elige; `null` = tipo fijo. */
  tiposElegibles: TipoPago[] | null;
  moneda: Moneda;
  valor: number | null;
  sinPct: string | null;
  hoy: string;
  fechas: FechasCompra;
  errores: { fecha?: string; monto?: string } | null;
  notaAbierta: boolean;
  puedeQuitar: boolean;
  deshabilitado: boolean;
  onFoco: () => void;
  onCambiar: (c: Partial<Pick<FilaPago, "tipo" | "fecha" | "monto" | "pct" | "nota">>) => void;
  onModo: (m: FilaPago["modo"]) => void;
  onAbrirNota: () => void;
  onQuitar: () => void;
}) {
  const pagada = f.pagada !== null;
  const bloqueada = deshabilitado || pagada;
  const s = simboloMoneda(moneda);
  const calculado = f.modo === "pct" ? montoDeFila(f, valor) : null;
  const avisos = avisosFila(f, hoy, fechas);
  return (
    <li onFocus={onFoco} className={`min-w-0 space-y-3 rounded-lg border p-3 ${errores ? "border-alerta" : "border-borde"} ${pagada ? "bg-neutro-suave" : "bg-superficie"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {tiposElegibles && !pagada ? (
            <Select aria-label={`Tipo de ${rotulo}`} className="w-auto!" value={f.tipo} disabled={bloqueada} onChange={(e) => onCambiar({ tipo: e.target.value as TipoPago })}>
              {tiposElegibles.map((t) => (
                <option key={t} value={t}>
                  {ETIQUETA_TIPO_PAGO[t]}
                </option>
              ))}
            </Select>
          ) : (
            <Badge tono="marca">{rotulo}</Badge>
          )}
          {f.pagada && <Badge tono="exito">{`Pagada el ${fechaPantalla(f.pagada.el)}`}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          {!notaAbierta && !bloqueada && (
            <Button variante="fantasma" tamano="sm" onClick={onAbrirNota}>
              + Nota
            </Button>
          )}
          {!pagada && (
            <Button variante="peligro" tamano="sm" disabled={deshabilitado || !puedeQuitar} title={puedeQuitar ? undefined : "Es la única parte de su tipo: cambia la modalidad o la cantidad."} onClick={onQuitar}>
              Quitar
            </Button>
          )}
        </div>
      </div>
      {pagada && <p className="text-xs text-tinta-suave">Pagada: para cambiarla, que admin, planner o gerente la desmarquen.</p>}

      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Field label="Fecha probable" obligatorio error={errores?.fecha} id={idFechaPago(base, f.clave)}>
          <Input type="date" value={f.fecha} disabled={bloqueada} onChange={(e) => onCambiar({ fecha: e.target.value })} />
        </Field>
        <div className="min-w-0">
          <div className="flex items-end gap-2">
            <Field className="min-w-0 flex-1" label={f.modo === "pct" ? "Porcentaje del valor" : `Monto (${s})`} obligatorio error={errores?.monto} id={idMontoPago(base, f.clave)}>
              <Input
                inputMode="decimal"
                autoComplete="off"
                placeholder={f.modo === "pct" ? "30" : "0.00"}
                value={f.modo === "pct" ? f.pct : f.monto}
                disabled={bloqueada}
                onChange={(e) => onCambiar(f.modo === "pct" ? { pct: e.target.value } : { monto: e.target.value })}
              />
            </Field>
            <Segmentado
              etiqueta={`Escribir ${rotulo} como`}
              className={errores?.monto ? "mb-5" : ""}
              deshabilitado={bloqueada}
              valor={f.modo}
              onCambiar={onModo}
              opciones={[
                { id: "monto", texto: s },
                { id: "pct", texto: "%", deshabilitada: sinPct !== null, titulo: sinPct ?? undefined },
              ]}
            />
          </div>
          {f.modo === "pct" && <p className="num mt-1 text-xs text-tinta-suave">{calculado === null ? "Monto sin calcular" : `= ${s} ${montoTexto(calculado)}`}</p>}
          {f.modo === "monto" && sinPct && !pagada && <p className="mt-1 text-xs text-tinta-suave">«%» no disponible: {sinPct}</p>}
        </div>
      </div>

      {notaAbierta && (
        <Field label="Nota" hint={`Opcional, hasta ${MAX_NOTA_PAGO} caracteres (p. ej. «contra copia de BL»).`}>
          <Input value={f.nota} maxLength={MAX_NOTA_PAGO} disabled={bloqueada} onChange={(e) => onCambiar({ nota: e.target.value })} />
        </Field>
      )}
      {avisos.map((a) => (
        <p key={a} className="rounded border-l-4 border-l-aviso bg-aviso-suave px-2 py-1 text-xs text-tinta">
          {a}
        </p>
      ))}
    </li>
  );
}
