"use client";

import { useEffect, useRef, useState } from "react";
import { BarraProgreso } from "@/components/ui/barra-progreso";
import type { AvanceCalculo } from "@/lib/proyeccion/tipos-api";
import { barraCalculo, claveAvance, notaBarraCalculo, textoTranscurrido } from "./avance-calculo-vista";

/**
 * Barra del recálculo en la cabecera (pedido de Javier, 2026-12-12). Presentación pura: recibe `ahora` para poder probarla sin reloj.
 * - Con `avance` del servidor: la etapa («Leyendo la venta: 7 de 20»), el porcentaje y la barra determinada.
 * - Sin `avance` (los primeros segundos, o un servidor que todavía no lo informa): «Preparando…» con la barra indeterminada.
 * - «Empezó hace 25 s» desde `avance.desde` (o, sin él, `desde`).
 * - `nota`: p. ej. «El cálculo sigue en el servidor» cuando el pedido de esta pantalla se cortó. Si el avance no cambió desde `ultimoCambio`
 *   en 90 s, la reemplaza el aviso de «parece detenido» (`notaBarraCalculo`).
 * En el teléfono la etapa y el porcentaje van en una línea que se parte si no caben; la barra ocupa todo el ancho.
 */
export function BarraAvanceCalculo({
  avance,
  desde,
  ahora,
  nota,
  ultimoCambio,
}: {
  avance: AvanceCalculo | null | undefined;
  desde: string | number | null;
  ahora: number;
  nota?: string | null;
  /** Cuándo cambió por última vez el avance (ms); sin él no se evalúa si está detenido. */
  ultimoCambio?: number | null;
}) {
  const b = barraCalculo(avance);
  const textoNota = notaBarraCalculo(nota, ultimoCambio, ahora);
  const hace = textoTranscurrido(avance?.desde ?? desde, ahora);
  return (
    <div className="space-y-2 rounded-lg border border-marca/30 bg-marca-suave px-3 py-3 text-marca-oscura" data-avance-calculo="">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <span className="font-medium">{b.texto}</span>
        {b.porcentaje !== null && <span className="num font-semibold">{b.porcentaje} %</span>}
      </div>
      <BarraProgreso
        porcentaje={b.porcentaje}
        etiqueta="Avance del cálculo de la proyección"
        textoValor={b.porcentaje !== null ? `${b.texto} (${b.porcentaje} %)` : undefined}
        tono="claro"
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
        {hace && <span className="num">Empezó {hace}</span>}
        {textoNota && <span className="font-medium">{textoNota}</span>}
      </div>
      <p className="text-xs leading-relaxed">La proyección se está calculando. Mientras tanto no se puede editar; esta pantalla se actualiza sola al terminar.</p>
    </div>
  );
}

/**
 * La barra con su reloj: `ahora` avanza cada segundo mientras está montada (solo se monta mientras se calcula). En cada tic se anota cuándo
 * cambió por última vez el avance (etapa y conteo), para avisar si parece detenido.
 */
export function AvanceCalculoEnVivo({ avance, desde, nota }: { avance: AvanceCalculo | null | undefined; desde: string | null; nota?: string | null }) {
  // Sin `desde` del servidor (el pedido acaba de salir), se cuenta desde que apareció la barra.
  const [montada] = useState(() => Date.now());
  const [ahora, setAhora] = useState(montada);
  const clave = claveAvance(avance);
  const claveActual = useRef(clave);
  useEffect(() => {
    claveActual.current = clave;
  }, [clave]);
  const [cambio, setCambio] = useState(() => ({ clave, en: montada }));
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      setAhora(n);
      setCambio((c) => (c.clave === claveActual.current ? c : { clave: claveActual.current, en: n }));
    }, 1000);
    return () => clearInterval(t);
  }, []);
  return <BarraAvanceCalculo avance={avance} desde={desde ?? montada} ahora={ahora} nota={nota} ultimoCambio={cambio.en} />;
}
