"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import type { Fuente } from "@/lib/mesa/tipos-api";
import { u, type AperturaViva, type Eleccion, type OpcionFuente } from "./vista";

/** Una columna de radios: Claudio · Vector2 · Luis · Otra cifra, con barra y % (§4.4.2). */
function ColumnaFuente({
  titulo,
  nombre,
  opciones,
  elegida,
  manual,
  editable,
  rotuloPct,
  rotuloPct2,
  onElegir,
  onManual,
}: {
  titulo: string;
  nombre: string;
  opciones: readonly OpcionFuente[];
  elegida: Fuente;
  manual: string;
  editable: boolean;
  rotuloPct: string;
  rotuloPct2: string | null;
  onElegir: (f: Fuente) => void;
  onManual: (t: string) => void;
}) {
  return (
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-borde p-3">
      <legend className="px-1 text-sm font-semibold text-tinta">{titulo}</legend>
      <ul className="space-y-1.5">
        {opciones.map((o) => {
          const id = `${nombre}-${o.fuente}`;
          return (
            <li key={o.fuente}>
              <label htmlFor={id} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 ${elegida === o.fuente ? "bg-marca-suave" : "hover:bg-neutro-suave"} ${o.habilitada && editable ? "" : "cursor-not-allowed opacity-60"}`}>
                <input
                  id={id}
                  type="radio"
                  name={nombre}
                  value={o.fuente}
                  checked={elegida === o.fuente}
                  disabled={!o.habilitada || !editable}
                  onChange={() => onElegir(o.fuente)}
                  className="mt-1 h-4 w-4 accent-marca"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="text-sm font-medium text-tinta">{o.etiqueta}</span>
                    {o.fuente !== "manual" && <span className="font-mono text-sm tabular-nums text-tinta">{u(o.valor)}</span>}
                  </span>
                  {o.fuente !== "manual" && (
                    <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-neutro-suave">
                      <span className="block h-full rounded-full bg-marca" style={{ width: `${Math.round(o.barra * 100)}%` }} />
                    </span>
                  )}
                  <span className="mt-0.5 block text-xs text-tinta-suave">
                    {o.valor !== null && (
                      <>
                        {o.pct} {rotuloPct}
                        {rotuloPct2 && o.pct2 !== null ? ` · ${o.pct2} ${rotuloPct2}` : ""}
                      </>
                    )}
                    {o.nota && <span className="block">{o.nota}</span>}
                  </span>
                </span>
              </label>
              {o.fuente === "manual" && elegida === "manual" && (
                <div className="mt-1 pl-8">
                  <Input inputMode="numeric" aria-label={`Otra cifra · ${titulo}`} value={manual} disabled={!editable} onChange={(e) => onManual(e.target.value)} className="h-11 w-36 text-right font-mono tabular-nums" />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/**
 * Bloque de decisión (§4.4.2): cierre de `Y` y `Y+1` de tiendas actuales (Vector2 sin aperturas), cada apertura en su caja (sin selector de fuente),
 * la nota y «Aprobar lámina»; debajo, quién aprobó y los enlaces «Retirar aprobación» y «Versiones».
 */
export function BloqueDecision({
  anio,
  apertura,
  opcionesCierre,
  opcionesSiguiente,
  eleccion,
  aperturas,
  editable,
  motivos,
  textoAprobacion,
  hayAprobacion,
  avisoGuardado,
  ocupado,
  onEleccion,
  onVerComparacion,
  onAprobar,
  onRetirar,
  onVersiones,
}: {
  anio: number;
  apertura: string;
  opcionesCierre: readonly OpcionFuente[];
  opcionesSiguiente: readonly OpcionFuente[];
  eleccion: Eleccion;
  aperturas: readonly AperturaViva[];
  editable: boolean;
  /** Por qué no se puede aprobar todavía (vacío = se puede). */
  motivos: readonly string[];
  textoAprobacion: string;
  hayAprobacion: boolean;
  /** Se ve con una corrida y se guarda con otra (QA 07j E1a #1): aviso informativo junto a «Aprobar lámina». */
  avisoGuardado: string | null;
  ocupado: boolean;
  onEleccion: (e: Partial<Eleccion>) => void;
  /** Activa «Comparar con la corrida vigente» (solo si la lámina la ofrece y no está activa). */
  onVerComparacion: (() => void) | null;
  onAprobar: () => void;
  onRetirar: () => void;
  onVersiones: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <ColumnaFuente
          titulo={`Cierre ${anio}`}
          nombre="fuente-cierre"
          opciones={opcionesCierre}
          elegida={eleccion.cierre}
          manual={eleccion.manualCierre}
          editable={editable}
          rotuloPct={`vs ${anio - 1} real`}
          rotuloPct2={null}
          onElegir={(f) => onEleccion({ cierre: f })}
          onManual={(t) => onEleccion({ manualCierre: t })}
        />
        <ColumnaFuente
          titulo={`${anio + 1} · tiendas actuales`}
          nombre="fuente-siguiente"
          opciones={opcionesSiguiente}
          elegida={eleccion.siguiente}
          manual={eleccion.manualSiguiente}
          editable={editable}
          rotuloPct={`vs cierre ${anio} del motor`}
          rotuloPct2={`vs ${anio - 1} real`}
          onElegir={(f) => onEleccion({ siguiente: f })}
          onManual={(t) => onEleccion({ manualSiguiente: t })}
        />
      </div>

      {aperturas.map((a) => (
        <section key={a.a.tienda_id} aria-label={`${a.a.nombre} ${anio + 1}`} className="rounded-lg border border-borde bg-neutro-suave/40 p-3">
          <h4 className="text-sm font-semibold text-tinta">
            {a.a.nombre} {anio + 1} <span className="font-normal text-tinta-suave">· aparte, no suma en tiendas actuales</span>
          </h4>
          {a.falta ? (
            <p className="mt-1 text-sm text-alerta">Escribe la cifra de {a.a.nombre}: no hay Vector2. Se escribe en la fila de la apertura de la tabla por tienda.</p>
          ) : (
            <p className="mt-1 text-sm text-tinta">
              <span className="font-mono text-base font-semibold tabular-nums">{u(a.siguiente.final)}</span>
              <span className="text-tinta-suave">
                {" "}
                · Vector2 propone {u(a.a.vector2)} · se ajusta en la tabla{a.siguiente.cambiada ? " (ajustado)" : ""}
              </span>
            </p>
          )}
        </section>
      ))}
      {aperturas.length === 0 && <p className="text-xs text-tinta-suave">Sin aperturas de {apertura === "aperturas" ? `${anio + 1}` : apertura} en esta lámina.</p>}

      <Field label="Nota" hint="Hasta 1 000 caracteres. Obligatoria (al menos 10) con «Otra cifra».">
        <Textarea maxLength={1000} rows={2} value={eleccion.nota} disabled={!editable} onChange={(e) => onEleccion({ nota: e.target.value })} />
      </Field>

      {editable && avisoGuardado && (
        <Alert tono="neutro">
          <span className="block min-w-0 break-words">{avisoGuardado}</span>
          {onVerComparacion && (
            <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onVerComparacion}>
              Ver la comparación
            </Button>
          )}
        </Alert>
      )}

      {editable && motivos.length > 0 && (
        <ul className="min-w-0 space-y-0.5 text-xs break-words text-tinta-suave" aria-live="polite">
          {motivos.map((m) => (
            <li key={m}>· {m}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <Button className="h-11! px-5!" onClick={onAprobar} disabled={ocupado || motivos.length > 0}>
            {ocupado ? "Aprobando…" : "Aprobar lámina"}
          </Button>
        )}
        <Button variante="fantasma" className="h-11!" onClick={onVersiones}>
          Versiones
        </Button>
        {editable && hayAprobacion && (
          <Button variante="fantasma" className="h-11! text-alerta!" onClick={onRetirar} disabled={ocupado}>
            Retirar aprobación
          </Button>
        )}
      </div>
      <p className="text-sm text-tinta-suave">{textoAprobacion}</p>
    </div>
  );
}
