"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Estado de un campo de búsqueda cuyo valor confirmado vive fuera (en la URL): `texto` es lo que se ve en el campo, `visto` el último valor
 * externo que se tuvo en cuenta y `propio` el último valor que confirmó este mismo campo (para no pisar lo que se sigue escribiendo cuando
 * ese valor vuelve por la URL). Puro, para poder probarlo.
 */
export type EstadoTextoDiferido = { texto: string; visto: string; propio: string | null };

export const estadoTextoInicial = (externo: string): EstadoTextoDiferido => ({ texto: externo, visto: externo, propio: null });

/**
 * Si el valor externo cambió desde la última vez: cuando es el que confirmó el propio campo, se conserva lo escrito (puede ir por delante);
 * si viene de otro sitio (atrás del navegador, «Quitar filtros», un enlace), el campo pasa a mostrarlo. Sin cambio devuelve el mismo objeto.
 */
export function sincronizarTextoDiferido(e: EstadoTextoDiferido, externo: string): EstadoTextoDiferido {
  if (externo === e.visto) return e;
  return { texto: externo === e.propio ? e.texto : externo, visto: externo, propio: null };
}

/** Espera por defecto entre la última tecla y la confirmación (informe de UX, M10). */
export const ESPERA_BUSQUEDA_MS = 250;

/**
 * Campo de búsqueda con espera: lo escrito se ve al instante y se confirma (`onConfirmar`, p. ej. reescribir la URL y filtrar) cuando se
 * deja de teclear `espera` milisegundos. Devuelve `[texto, cambiar]` para un `<Input>` controlado.
 */
export function useTextoDiferido(externo: string, onConfirmar: (valor: string) => void, espera = ESPERA_BUSQUEDA_MS) {
  const [estado, setEstado] = useState(() => estadoTextoInicial(externo));
  const confirmar = useRef(onConfirmar);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    confirmar.current = onConfirmar;
  });
  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    []
  );

  // Ajuste durante el render (patrón de React para estado derivado de una prop): sin efecto ni render intermedio desfasado.
  const actual = sincronizarTextoDiferido(estado, externo);
  if (actual !== estado) setEstado(actual);

  const cambiar = (valor: string) => {
    setEstado((e) => ({ ...e, texto: valor }));
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      setEstado((e) => ({ ...e, propio: valor }));
      confirmar.current(valor);
    }, espera);
  };

  return [actual.texto, cambiar] as const;
}
