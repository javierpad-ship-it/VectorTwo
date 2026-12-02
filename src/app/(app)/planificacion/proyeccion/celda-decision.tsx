"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { formatearNumero } from "@/lib/formato";
import type { DecisionLoteApi } from "@/lib/aprobacion/tipos-api";
import type { AnioFilaApi, DecisionMesaApi } from "@/lib/proyeccion/tipos-api";
import { BadgeDecisionIa, BotonAceptarIa, fechaCorta, textoDecisionIa, type AceptarIa } from "./columnas-ia";
import { ayudaCrecimientoFila, marcadorCrecimiento } from "./crecimientos-vista";
import { textoEstadoCelda, type EstadoGuardadoCelda } from "./guardado-celda-vista";
import { filaFijada, leerEntero, leerPorcentaje, minimoDecision, motivoCifraInvalida } from "./vista";

/** Lo que se envía a `PUT …/filas/[filaId]/anios/[anio]` (la `decisionSchema` de la ficha). */
export type DecisionFila = {
  decidido?: number | null;
  origen: "propuesta" | "manual";
  nota?: string | null;
  crecimiento_pct?: number | null;
};

/** ¿La propuesta se movió desde que decidiste? Texto para el aviso, o `null`. */
export function textoPropuestaCambio(r: AnioFilaApi | undefined): string | null {
  if (!r || r.decidido === null || r.propuesta_al_decidir === null || r.propuesta_al_decidir === r.propuesto) return null;
  return `Decidiste ${formatearNumero(r.decidido)} con la propuesta en ${formatearNumero(r.propuesta_al_decidir)}; hoy la propuesta es ${r.propuesto === null ? "—" : formatearNumero(r.propuesto)}.`;
}

/**
 * 07g: el lote en bloque que dejó la cifra decidida de un registro (`null` si se decidió a mano o no está decidido). Un registro que escribió la mesa
 * de decisión (07j E2, `decision_mesa`) nunca sale como «Aprobada en bloque»: lleva su propio badge.
 */
export function decisionLoteDe(r: AnioFilaApi | undefined): DecisionLoteApi | null {
  if (r?.decision_mesa) return null;
  return r?.decision_lote ?? null;
}

/** 07j E2: la escritura de la mesa de decisión que dejó la cifra decidida de un registro (`null` si no la dejó la mesa). */
export function decisionMesaDe(r: AnioFilaApi | undefined): DecisionMesaApi | null {
  return r?.decision_mesa ?? null;
}

/** «Mesa · Polos urbanos» (el id de la lámina si no llegó el título). */
export function textoDecisionMesa(d: Pick<DecisionMesaApi, "lamina_id" | "lamina_titulo">): string {
  return `Mesa · ${d.lamina_titulo ?? d.lamina_id}`;
}

/** Quién y cuándo: «Escrita desde la mesa de decisión: Polos urbanos v3 · 02/12/2026 · Ana Planner». */
export function ayudaDecisionMesa(d: DecisionMesaApi): string {
  const version = d.version !== null ? ` v${d.version}` : "";
  return `Escrita desde la mesa de decisión: ${d.lamina_titulo ?? d.lamina_id}${version} · ${fechaCorta(d.created_at)}${d.usuario_nombre ? ` · ${d.usuario_nombre}` : ""}`;
}

/** La lámina en la mesa de decisión, en el año de la proyección (la mesa abre la lámina por `?lamina=` aunque sea de otro grupo). */
export function enlaceLaminaMesa(laminaId: string, anio: number | null = null): string {
  const q = new URLSearchParams();
  if (anio !== null) q.set("anio", String(anio));
  q.set("lamina", laminaId);
  return `/planificacion/mesa?${q.toString()}`;
}

/** 07j E2 §4.7: «Mesa · {lámina}» junto a una cifra que escribió la mesa de decisión; quién y cuándo en el título. Con `enlace`, abre la lámina. */
export function BadgeDecisionMesa({ decision, enlace }: { decision: DecisionMesaApi; enlace?: string }) {
  const ayuda = ayudaDecisionMesa(decision);
  // A 390 px la celda es angosta: un título de lámina largo se corta con «…» (completo en el título).
  const badge = (
    <Badge tono="marca">
      <span className="max-w-36 truncate">{textoDecisionMesa(decision)}</span>
    </Badge>
  );
  if (enlace)
    return (
      <Link href={enlace} title={ayuda} aria-label={`${ayuda}. Abrir la lámina en la mesa`} className="inline-flex rounded-full hover:opacity-80">
        {badge}
      </Link>
    );
  return (
    <span title={ayuda} aria-label={ayuda} className="inline-flex">
      {badge}
    </span>
  );
}

const FUENTE_LOTE: Record<string, string> = { ia: "IA", metodo: "Método" };

/** «Aprobada en bloque (Método) · 03/11/2026»; una reaprobación dice «Reaprobada en bloque». Sin fuente, solo el verbo. */
export function textoDecisionLote(d: DecisionLoteApi): string {
  const verbo = d.tipo === "reaprobar" ? "Reaprobada en bloque" : "Aprobada en bloque";
  const fuente = d.fuente ? FUENTE_LOTE[d.fuente] : null;
  return `${verbo}${fuente ? ` (${fuente})` : ""} · ${fechaCorta(d.created_at)}`;
}

/** Quién y cuándo, para el cursor y los lectores de pantalla. */
export function ayudaDecisionLote(d: DecisionLoteApi): string {
  return `${textoDecisionLote(d)}${d.usuario_nombre ? ` · ${d.usuario_nombre}` : ""}`;
}

/** 07g §4.6: «En bloque · IA» / «En bloque · Método» junto a una cifra que decidió un lote de la pestaña Aprobación. El detalle va en el título. */
export function BadgeDecisionLote({ decision }: { decision: DecisionLoteApi }) {
  const fuente = decision.fuente ? FUENTE_LOTE[decision.fuente] : null;
  return (
    <span title={ayudaDecisionLote(decision)} aria-label={ayudaDecisionLote(decision)}>
      <Badge tono={decision.fuente === "ia" ? "marca" : "neutro"}>En bloque{fuente ? ` · ${fuente}` : ""}</Badge>
    </span>
  );
}

/**
 * Celda «decidido» editable en línea (ficha 07, paso 3): escribir y Enter guarda la cifra; ✓ acepta la propuesta tal
 * cual; ↺ vuelve a la propuesta; `n` marca que hay nota (se edita en el detalle). En el año en curso el mínimo es lo
 * vendido. Se monta con `key` = la decisión vigente, así el borrador se reinicia cuando el servidor responde.
 *
 * `estado` (Por línea): «Guardando…» / «Guardado» / el error del servidor junto al campo, en una región `aria-live`. Si el guardado falla, el
 * campo vuelve a la cifra que tenía antes de escribir.
 */
export function CeldaDecision({
  registro,
  anio,
  anioEnCurso,
  bloqueada,
  ocupado,
  onDecidir,
  etiqueta,
  filaDeTienda,
  notaCambio,
  aceptarIa,
  estado,
}: {
  registro: AnioFilaApi | undefined;
  anio: number;
  anioEnCurso: number;
  bloqueada: boolean;
  ocupado: boolean;
  onDecidir: (d: DecisionFila) => Promise<boolean>;
  etiqueta: string;
  /** Estado del último guardado de esta celda (`undefined` = la pantalla no lo lleva y no se pinta la región). */
  estado?: EstadoGuardadoCelda | null;
  /**
   * `0.10.7`: la celda es de una fila de apertura. Su cifra está «decidida» solo si se fijó a mano (`filaFijada`); la escalada con el
   * total de la tienda se ve en gris y se puede fijar escribiendo o con ✓ (que fija la propuesta).
   */
  filaDeTienda?: boolean;
  /** Nota que se muestra junto al campo según lo escrito (`null` = ninguna); para la fila de apertura: «el total de la tienda pasa a X». */
  notaCambio?: (nueva: number | null) => string | null;
  /** 07e: «Aceptar IA (cifra)» junto al ✓ del método; solo con las columnas IA a la vista y en una fila sin decidir. */
  aceptarIa?: AceptarIa;
}) {
  const textoInicial = registro?.decidido === null || registro?.decidido === undefined ? "" : String(registro.decidido);
  const [texto, setTexto] = useState(textoInicial);
  const [motivo, setMotivo] = useState<string | null>(null);

  if (!registro) return <span className="text-tinta-suave">—</span>;
  const minimo = minimoDecision(anio, anioEnCurso, registro.vendido);
  const escalada = filaDeTienda === true && registro.origen === "escalada";
  const decidida = filaDeTienda ? filaFijada(registro) : registro.decidido !== null;
  const cambio = textoPropuestaCambio(registro);
  const lote = decidida ? decisionLoteDe(registro) : null;
  const mesa = decidida ? decisionMesaDe(registro) : null;
  const deshabilitada = bloqueada || ocupado;
  const lectura = leerEntero(texto);
  const nota = notaCambio && texto.trim() !== "" ? notaCambio(lectura.ok ? lectura.valor : null) : null;
  const notaAceptar = notaCambio && registro.propuesto !== null ? notaCambio(registro.propuesto) : null;

  async function enviar() {
    if (!registro) return;
    if (texto.trim() === "") {
      setMotivo(null);
      if (decidida && !(await onDecidir({ decidido: null, origen: "manual" }))) setTexto(textoInicial);
      return;
    }
    const m = motivoCifraInvalida(texto, minimo);
    if (m) {
      setMotivo(m);
      return;
    }
    const l = leerEntero(texto);
    if (!l.ok) return;
    if ((decidida || escalada) && registro.decidido === l.valor) {
      setMotivo(null);
      return;
    }
    setMotivo(null);
    // Si el servidor la rechaza, el campo vuelve a la cifra de antes (el motivo se ve al lado, en `estado`).
    if (!(await onDecidir({ decidido: l.valor, origen: "manual" }))) setTexto(textoInicial);
  }

  return (
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center gap-1">
        <Input
          inputMode="numeric"
          value={texto}
          disabled={deshabilitada}
          placeholder={registro.propuesto === null ? "—" : formatearNumero(registro.propuesto)}
          aria-label={etiqueta}
          aria-invalid={motivo !== null}
          title={motivo ?? (escalada ? "Escalada desde el total de la tienda" : undefined)}
          onChange={(e) => {
            setTexto(e.target.value);
            setMotivo(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void enviar();
            }
          }}
          className={`h-8 w-24! text-right font-mono tabular-nums ${motivo ? "border-alerta!" : ""} ${escalada ? "text-tinta-suave" : ""}`}
        />
        {!decidida ? (
          <Button
            variante="secundario"
            tamano="sm"
            className="px-2"
            disabled={deshabilitada || registro.propuesto === null}
            title={registro.propuesto === null ? "No hay propuesta que aceptar" : `Aceptar la propuesta tal cual${notaAceptar ? `. ${notaAceptar}` : ""}`}
            aria-label={`Aceptar la propuesta: ${etiqueta}`}
            onClick={() => void onDecidir({ origen: "propuesta" })}
          >
            ✓
          </Button>
        ) : (
          <>
            <span className="text-exito" title={`Decidido (${registro.decision_ia ? `cifra aceptada de la IA: ${textoDecisionIa(registro.decision_ia)}` : registro.origen === "manual" ? "cifra escrita" : "propuesta aceptada"})`} aria-label="Decidido">
              ✓
            </span>
            {mesa ? (
              <BadgeDecisionMesa decision={mesa} enlace={enlaceLaminaMesa(mesa.lamina_id, anioEnCurso)} />
            ) : lote ? (
              <BadgeDecisionLote decision={lote} />
            ) : (
              registro.decision_ia && <BadgeDecisionIa decision={registro.decision_ia} />
            )}
            <Button
              variante="fantasma"
              tamano="sm"
              className="px-2"
              disabled={deshabilitada}
              title={filaDeTienda ? "Dejar de fijar la cifra (vuelve a escalarse con el total de la tienda)" : "Volver a la propuesta"}
              aria-label={`${filaDeTienda ? "Dejar de fijar" : "Volver a la propuesta"}: ${etiqueta}`}
              onClick={() => void onDecidir({ decidido: null, origen: "manual" })}
            >
              ↺
            </Button>
          </>
        )}
        {registro.nota && (
          <span className="rounded bg-neutro-suave px-1 font-mono text-xs text-tinta-suave" title={registro.nota}>
            n
          </span>
        )}
        {cambio && (
          <span className="text-alerta" title={cambio} aria-label={cambio}>
            ▲
          </span>
        )}
      </div>
      {aceptarIa && !decidida && !filaDeTienda && <BotonAceptarIa aceptar={aceptarIa} deshabilitada={deshabilitada} etiqueta={etiqueta} />}
      {motivo && <span className="max-w-48 text-right text-xs text-alerta">{motivo}</span>}
      {!motivo && nota && <span className="max-w-56 text-right text-xs text-tinta-suave">{nota}</span>}
      {estado !== undefined && <EstadoCelda estado={estado} />}
    </div>
  );
}

/**
 * «Guardando…» / «Guardado» / «No se guardó: …» junto a una celda. La región `aria-live` está siempre montada (vacía sin estado) para que el
 * lector de pantalla anuncie cada cambio.
 */
export function EstadoCelda({ estado }: { estado: EstadoGuardadoCelda | null }) {
  const tono = estado?.tipo === "error" ? "text-alerta" : estado?.tipo === "guardado" ? "text-exito" : "text-tinta-suave";
  return (
    <span role="status" aria-live="polite" className={`max-w-56 text-right text-xs ${tono}`}>
      {estado ? textoEstadoCelda(estado) : ""}
    </span>
  );
}

/**
 * Crecimiento bruto por fila (solo alimenta la propuesta del año siguiente): vacío = el de la combinación género · mundo o, si no
 * tiene celda, el Resto (0.10.8, ficha 07c). Debajo del campo va el % efectivo con su origen («20 % · HOMBRE · URBANO»). Enter guarda
 * el porcentaje; vaciarlo y Enter vuelve al de la combinación.
 */
export function CeldaCrecimiento({
  registro,
  anio,
  anioEnCurso,
  bloqueada,
  ocupado,
  onDecidir,
  etiqueta,
  estado,
}: {
  registro: AnioFilaApi | undefined;
  anio: number;
  anioEnCurso: number;
  bloqueada: boolean;
  ocupado: boolean;
  onDecidir: (d: DecisionFila) => Promise<boolean>;
  etiqueta: string;
  estado?: EstadoGuardadoCelda | null;
}) {
  const textoInicial = registro?.crecimiento_pct === null || registro?.crecimiento_pct === undefined ? "" : String(registro.crecimiento_pct);
  const [texto, setTexto] = useState(textoInicial);
  const [motivo, setMotivo] = useState<string | null>(null);
  if (!registro) return <span className="text-tinta-suave">—</span>;
  const efectivo = registro.crecimiento_efectivo;
  const ayuda = ayudaCrecimientoFila(efectivo, anio, anioEnCurso);
  const marcador = marcadorCrecimiento(registro);

  async function enviar() {
    if (!registro) return;
    if (texto.trim() === "") {
      setMotivo(null);
      if (registro.crecimiento_pct !== null && !(await onDecidir({ origen: "manual", crecimiento_pct: null }))) setTexto(textoInicial);
      return;
    }
    const l = leerPorcentaje(texto);
    if (!l.ok) {
      setMotivo(l.motivo);
      return;
    }
    if (registro.crecimiento_pct === l.valor) return;
    setMotivo(null);
    if (!(await onDecidir({ origen: "manual", crecimiento_pct: l.valor }))) setTexto(textoInicial);
  }

  return (
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center gap-1">
        <Input
          inputMode="decimal"
          value={texto}
          disabled={bloqueada || ocupado}
          placeholder={efectivo ? String(efectivo.pct) : "—"}
          aria-label={etiqueta}
          aria-invalid={motivo !== null}
          title={motivo ?? ayuda}
          onChange={(e) => {
            setTexto(e.target.value);
            setMotivo(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void enviar();
            }
          }}
          className={`h-8 w-16! text-right font-mono tabular-nums ${motivo ? "border-alerta!" : ""}`}
        />
        <span className="text-xs text-tinta-suave">%</span>
      </div>
      {motivo && <span className="max-w-40 text-right text-xs text-alerta">{motivo}</span>}
      {!motivo && marcador && (
        <span className="max-w-32 text-right text-[11px] leading-tight text-tinta-suave" title={ayuda}>
          {marcador}
        </span>
      )}
      {estado !== undefined && <EstadoCelda estado={estado} />}
    </div>
  );
}
