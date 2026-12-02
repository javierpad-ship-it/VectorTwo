"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { formatearNumero } from "@/lib/formato";
import { notaParaEditar } from "@/lib/proyeccion/nota-mesa";
import { DISPONIBILIDAD_MINIMA, type AnioFilaApi } from "@/lib/proyeccion/tipos-api";
import type { DecisionFila } from "./celda-decision";
import { BadgeDecisionLote, BadgeDecisionMesa, decisionLoteDe, decisionMesaDe, enlaceLaminaMesa, textoDecisionLote, textoPropuestaCambio } from "./celda-decision";
import { BadgeDecisionIa, BotonAceptarIa, fechaCorta, textoDecisionIa, type AceptarIa } from "./columnas-ia";
import { Avisos, NUM } from "./comunes";
import { ayudaCrecimientoFila, equivalenteDeCrecimiento, textoEquivalente, textosDetalleCrecimiento } from "./crecimientos-vista";
import { ETIQUETA_METODO, ROTULO_REFERENCIA_BAJO_MINIMO, estaBajoMinimo, textoAvisoBajoMinimo, textosAvisoColaLarga, formatearAvance, leerEntero, leerPorcentaje, minimoDecision, motivoCifraInvalida, nombreMes, textoFactoresMes, unidades } from "./vista";

/** Reparto guardado y reparto con la curva vigente, uno junto al otro (I8). */
function ComparacionRepartos({ registro }: { registro: AnioFilaApi }) {
  if (!registro.meses || !registro.meses_propuestos) return null;
  const propuestos = registro.meses_propuestos;
  const guardados = registro.meses;
  return (
    <div className="overflow-x-auto rounded-md border border-borde">
      <table className="w-full text-xs">
        <thead className="bg-neutro-suave text-left uppercase tracking-wide text-tinta-suave">
          <tr>
            <th className="px-2 py-1 font-medium">Reparto</th>
            {guardados.map((_, i) => (
              <th key={i} className="px-2 py-1 text-right font-medium">
                {nombreMes(i + 1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-borde">
          <tr>
            <td className="px-2 py-1 font-medium">Guardado (curva anterior)</td>
            {guardados.map((m, i) => (
              <td key={i} className={`px-2 py-1 ${NUM}`}>
                {formatearNumero(m)}
              </td>
            ))}
          </tr>
          <tr>
            <td className="px-2 py-1 font-medium">Con la curva nueva</td>
            {propuestos.map((m, i) => (
              <td key={i} className={`px-2 py-1 ${NUM} ${m !== guardados[i] ? "bg-marca-suave font-semibold" : ""}`}>
                {formatearNumero(m)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * «Tu decisión {año}» de una fila (ficha 07, paso 4): la cifra con su explicación delante (método, propuesta frente a
 * decisión, cierre por avance, crecimiento, base de mismas tiendas), Aceptar, Guardar esta cifra, nota y Volver a la
 * propuesta. En el año en curso el mínimo es lo vendido. Con «la curva cambió» muestra los dos repartos y el botón
 * Aplicar curva nueva. Se monta con `key` = la decisión vigente para reiniciar el borrador cuando el servidor responde.
 */
export function BloqueDecision({
  registro,
  anio,
  anioEnCurso,
  bloqueada,
  ocupado,
  factoresMes,
  onDecidir,
  onAplicarCurva,
  aceptarIa,
  enlaceLote,
  disponibilidadMinima = DISPONIBILIDAD_MINIMA,
}: {
  registro: AnioFilaApi | undefined;
  anio: number;
  anioEnCurso: number;
  bloqueada: boolean;
  ocupado: boolean;
  factoresMes: readonly number[] | null | undefined;
  onDecidir: (d: DecisionFila) => Promise<boolean>;
  onAplicarCurva: (registroId: string) => Promise<boolean>;
  /** 07e: «Aceptar IA (cifra)» entre los botones; solo en `Y+1`, con la propuesta de la IA a la vista y la fila sin decidir. */
  aceptarIa?: AceptarIa;
  /** 07g: enlace a la pestaña Aprobación (donde está el historial del lote); solo se pinta si la cifra la decidió un lote. */
  enlaceLote?: string;
  /** 07h §8.1 a: la `disponibilidad_minima` de la proyección, para el texto del aviso `disponibilidad_bajo_minimo`. */
  disponibilidadMinima?: number;
}) {
  const [texto, setTexto] = useState(registro?.decidido === null || registro?.decidido === undefined ? "" : String(registro.decidido));
  // 07j E2 (QA final): la nota «Mesa de decisión…» no se precarga; si se guardara tal cual, la fila editada a mano seguiría pareciendo de la mesa.
  const [nota, setNota] = useState(notaParaEditar(registro?.nota));
  const [crec, setCrec] = useState(registro?.crecimiento_pct === null || registro?.crecimiento_pct === undefined ? "" : String(registro.crecimiento_pct));
  const [motivo, setMotivo] = useState<string | null>(null);

  if (!registro) return null;
  const esActual = anio === anioEnCurso;
  const minimo = minimoDecision(anio, anioEnCurso, registro.vendido);
  const decidida = registro.decidido !== null;
  const deshabilitada = bloqueada || ocupado;
  const cambio = textoPropuestaCambio(registro);
  const lote = decidida ? decisionLoteDe(registro) : null;
  const mesa = decidida ? decisionMesaDe(registro) : null;
  const normal = textoFactoresMes(factoresMes);
  const paraRevision = registro.avisos.includes("revision_cola_larga");
  const bajoMinimo = estaBajoMinimo(registro);
  const detalleCrecimiento = textosDetalleCrecimiento(registro, anio, anioEnCurso);
  // Mientras se escribe el %, lo que daría sobre la base corregida y su equivalente sobre lo vendido (la aritmética del método 5: round(B' × (1 + g))).
  const gEscrito = crec.trim() === "" ? null : leerPorcentaje(crec);
  const equivalente = gEscrito && gEscrito.ok ? equivalenteDeCrecimiento({ real: registro.base_siguiente, corregida: registro.base_normalizada }, gEscrito.valor) : null;
  const hayCurvaNueva = registro.meses_propuestos !== null && registro.meses_propuestos !== undefined;

  async function guardar() {
    if (!registro) return;
    const cuerpo: DecisionFila = { origen: "manual", nota: nota.trim() === "" ? null : nota.trim() };
    if (texto.trim() !== "") {
      const m = motivoCifraInvalida(texto, minimo);
      if (m) {
        setMotivo(m);
        return;
      }
      const l = leerEntero(texto);
      if (l.ok) cuerpo.decidido = l.valor;
    } else if (decidida) {
      cuerpo.decidido = null;
    }
    if (!esActual) {
      if (crec.trim() === "") {
        if (registro.crecimiento_pct !== null) cuerpo.crecimiento_pct = null;
      } else {
        const g = leerPorcentaje(crec);
        if (!g.ok) {
          setMotivo(g.motivo);
          return;
        }
        cuerpo.crecimiento_pct = g.valor;
      }
    }
    if (cuerpo.decidido === undefined && cuerpo.crecimiento_pct === undefined) {
      setMotivo(esActual ? "Escribe el total o acepta la propuesta." : "Escribe el total, el crecimiento o acepta la propuesta.");
      return;
    }
    setMotivo(null);
    await onDecidir(cuerpo);
  }

  return (
    <section className="space-y-3 rounded-lg border border-borde bg-superficie p-4" aria-label={`Tu decisión ${anio}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold">Tu decisión {anio}</h4>
        <span className="text-xs text-tinta-suave">{ETIQUETA_METODO[registro.metodo]}</span>
      </header>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        {esActual && (
          <div>
            <dt className="text-xs text-tinta-suave">Vendido a la fecha</dt>
            <dd className={NUM}>{unidades(registro.vendido)}</dd>
          </div>
        )}
        {esActual && (
          <div>
            <dt className="text-xs text-tinta-suave">Avance de la curva</dt>
            <dd className={NUM}>{formatearAvance(registro.avance)}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-tinta-suave">Propuesta</dt>
          <dd className={NUM}>{unidades(registro.propuesto)}</dd>
        </div>
        <div>
          <dt className="text-xs text-tinta-suave">Decidido</dt>
          <dd className={NUM}>{decidida ? unidades(registro.decidido) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-tinta-suave">Vigente</dt>
          <dd className={`${NUM} font-semibold`}>{unidades(registro.vigente)}</dd>
        </div>
        {registro.referencia_alternativa !== null && (
          <div>
            <dt className="text-xs text-tinta-suave">{bajoMinimo && !paraRevision && registro.metodo !== "plan_anterior" ? ROTULO_REFERENCIA_BAJO_MINIMO : paraRevision && esActual ? "Con el avance normal saldrían" : registro.metodo === "plan_anterior" ? "Por avance saldrían" : "Cifra alternativa"}</dt>
            <dd className={NUM}>{unidades(registro.referencia_alternativa)}</dd>
          </div>
        )}
      </dl>

      {paraRevision && esActual && (
        <p className="rounded-md border border-alerta/30 bg-alerta-suave px-3 py-2 text-sm text-alerta">
          Para revisión: la propuesta corrige solo los meses que faltan con la demanda corregida por disponibilidad ({unidades(registro.propuesto)}); el avance normal ({unidades(registro.referencia_alternativa)}) queda como referencia y es el piso. Hay que decidir esta fila para poder cerrar.
        </p>
      )}
      {paraRevision && !esActual && (
        <p className="rounded-md border border-alerta/30 bg-alerta-suave px-3 py-2 text-sm text-alerta">
          Para revisión: la propuesta es la base de {anioEnCurso} de las mismas tiendas, corregida del Niño, × (1 + crecimiento), y esa base lleva la corrección de cola larga de {anioEnCurso}. Decide primero {anioEnCurso}; esta fila también hay que decidirla para poder cerrar.
        </p>
      )}
      {registro.explicacion && <p className="rounded-md bg-fondo px-3 py-2 text-sm leading-relaxed text-tinta">{registro.explicacion}</p>}
      {!esActual && detalleCrecimiento.length > 0 && (
        <ul className="space-y-0.5 text-sm text-tinta-suave">
          {detalleCrecimiento.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {normal && (
        <p className="text-xs text-tinta-suave">
          Factor del Niño por mes en {anio}: <span className="font-mono">{normal}</span>.
        </p>
      )}
      {cambio && <p className="text-xs text-alerta">{cambio}</p>}
      {decidida && registro.decision_ia && (
        <p className="flex flex-wrap items-center gap-2 rounded-md border border-marca/30 bg-marca-suave px-3 py-2 text-sm text-marca-oscura">
          <BadgeDecisionIa decision={registro.decision_ia} />
          <span>
            La cifra decidida salió de la IA: {textoDecisionIa(registro.decision_ia)}. «Volver a la propuesta» la quita y deja la propuesta del método.
          </span>
        </p>
      )}
      {mesa && (
        <p className="flex flex-wrap items-center gap-2 rounded-md border border-marca/30 bg-marca-suave px-3 py-2 text-sm text-marca-oscura">
          <BadgeDecisionMesa decision={mesa} />
          <span className="min-w-0 break-words">
            Escrita desde la mesa de decisión con la lámina {mesa.lamina_titulo ?? mesa.lamina_id}
            {mesa.version !== null ? ` (v${mesa.version})` : ""} el {fechaCorta(mesa.created_at)}
            {mesa.usuario_nombre ? ` por ${mesa.usuario_nombre}` : ""}. Si la cambias a mano, la lámina queda en «Deriva» en la mesa.
          </span>
          <Link href={enlaceLaminaMesa(mesa.lamina_id, anioEnCurso)} className="font-medium underline underline-offset-2 hover:text-marca">
            Ver la lámina en la mesa
          </Link>
        </p>
      )}
      {lote && (
        <p className="flex flex-wrap items-center gap-2 rounded-md border border-borde bg-fondo px-3 py-2 text-sm">
          <BadgeDecisionLote decision={lote} />
          <span>
            {textoDecisionLote(lote)}
            {lote.usuario_nombre ? ` por ${lote.usuario_nombre}` : ""}. Si la cambias a mano, deja de ser parte del lote; «Volver a la propuesta» la quita.
          </span>
          {enlaceLote && (
            <Link href={enlaceLote} className="font-medium text-marca-oscura underline underline-offset-2 hover:text-marca">
              Ver el lote
            </Link>
          )}
        </p>
      )}
      {bajoMinimo && esActual && !paraRevision && (
        <p className="rounded-md border border-borde bg-fondo px-3 py-2 text-sm text-tinta">
          {textoAvisoBajoMinimo(registro.cola_larga, disponibilidadMinima)}. La propuesta es la del avance normal ({unidades(registro.propuesto)}); no bloquea el cierre por sí sola.
        </p>
      )}
      <Avisos avisos={registro.avisos} textos={textosAvisoColaLarga(registro.cola_larga, disponibilidadMinima)} />

      {hayCurvaNueva && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-alerta">La curva cambió: el reparto decidido conserva la curva anterior hasta que lo apliques.</p>
          <ComparacionRepartos registro={registro} />
          <Button variante="secundario" tamano="sm" disabled={deshabilitada || !registro.id} onClick={() => {
              if (registro.id) void onAplicarCurva(registro.id);
            }}
          >
            Aplicar curva nueva
          </Button>
        </div>
      )}

      {!bloqueada && (
        <div className="space-y-3 border-t border-borde pt-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={`Total ${anio}`} hint={esActual ? `Mínimo: lo vendido (${formatearNumero(minimo)})` : "Unidades del año, mismas tiendas"}>
              <Input
                inputMode="numeric"
                value={texto}
                disabled={ocupado}
                placeholder={registro.propuesto === null ? "—" : formatearNumero(registro.propuesto)}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setMotivo(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void guardar();
                  }
                }}
                className="font-mono tabular-nums"
              />
            </Field>
            {!esActual && (
              <Field label={`Crecimiento (%) sobre ${anioEnCurso} corregido`} hint={ayudaCrecimientoFila(registro.crecimiento_efectivo, anio, anioEnCurso)}>
                <Input
                  inputMode="decimal"
                  value={crec}
                  disabled={ocupado}
                  onChange={(e) => {
                    setCrec(e.target.value);
                    setMotivo(null);
                  }}
                  className="font-mono tabular-nums"
                />
              </Field>
            )}
            <Field label="Nota" hint="Opcional, hasta 300 caracteres" className={esActual ? "sm:col-span-2" : ""}>
              <Input value={nota} maxLength={300} disabled={ocupado} onChange={(e) => setNota(e.target.value)} />
            </Field>
          </div>
          {equivalente && <p className="text-sm text-tinta-suave">{textoEquivalente(equivalente, anio, anioEnCurso)}</p>}
          {motivo && <p className="text-xs text-alerta">{motivo}</p>}
          <div className="flex flex-wrap gap-2">
            <Button tamano="sm" disabled={deshabilitada || registro.propuesto === null} onClick={() => void onDecidir({ origen: "propuesta", nota: nota.trim() === "" ? null : nota.trim() })}>
              Aceptar la propuesta
            </Button>
            <Button variante="secundario" tamano="sm" disabled={deshabilitada} onClick={() => void guardar()}>
              Guardar esta cifra
            </Button>
            {aceptarIa && !decidida && <BotonAceptarIa aceptar={aceptarIa} deshabilitada={deshabilitada} etiqueta={`${anio}`} />}
            {decidida && (
              <Button variante="fantasma" tamano="sm" disabled={deshabilitada} onClick={() => void onDecidir({ decidido: null, origen: "manual" })}>
                Volver a la propuesta
              </Button>
            )}
          </div>
          {registro.decidido_por_nombre && (
            <p className="text-xs text-tinta-suave">
              Decidió {registro.decidido_por_nombre}
              {registro.decidido_at ? ` el ${registro.decidido_at.slice(0, 10)}` : ""}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
