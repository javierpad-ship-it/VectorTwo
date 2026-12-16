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
  return { texto: esValorPropio(e.propio, externo) ? e.texto : externo, visto: externo, propio: null };
}

/**
 * ¿El valor externo es el que confirmó el campo? Un texto solo de espacios no se escribe en la URL (vuelve como `""`): también cuenta como
 * propio, para que el campo no se vacíe solo mientras se escribe.
 */
export function esValorPropio(propio: string | null, externo: string): boolean {
  if (propio === null) return false;
  return externo === propio || (externo === "" && propio.trim() === "");
}

/**
 * «Borrar búsqueda» (la «×» del campo): el texto se vacía al instante y queda como propio el valor vacío que se confirma en el acto; si la
 * URL tarda en reflejarlo, al llegar no pisa lo que se haya vuelto a escribir entretanto.
 */
export function borrarTextoDiferido(e: EstadoTextoDiferido): EstadoTextoDiferido {
  return { ...e, texto: "", propio: "" };
}

/** Espera por defecto entre la última tecla y la confirmación (informe de UX, M10). */
export const ESPERA_BUSQUEDA_MS = 250;

/**
 * La confirmación con espera, sin React (para probarla con relojes falsos). Lleva el temporizador pendiente, el valor externo vigente y el
 * último valor que confirmó el campo:
 * - `programar(valor, alConfirmar)` reinicia la espera; al vencer, llama a `alConfirmar(valor)`.
 * - `externoCambio(nuevo)` avisa de un valor externo nuevo: si es el que confirmó el campo, no hace nada; si llega por otra vía (atrás del
 *   navegador, «Quitar filtros»), descarta lo pendiente para que no reescriba el texto viejo.
 * - `confirmarYa(valor, alConfirmar)` descarta lo pendiente y confirma `valor` en el acto (la «×» de «Borrar búsqueda»): la confirmación
 *   vieja ya no reescribe el texto borrado.
 * - `descartar()` cancela lo pendiente (al desmontar).
 */
export type ConfirmacionDiferida = {
  programar: (valor: string, alConfirmar: (valor: string) => void) => void;
  externoCambio: (nuevo: string) => void;
  confirmarYa: (valor: string, alConfirmar: (valor: string) => void) => void;
  descartar: () => void;
};

export function crearConfirmacionDiferida(
  externoInicial: string,
  espera = ESPERA_BUSQUEDA_MS,
  // Envueltas en flechas: llamadas como `reloj.poner(...)` con las funciones del navegador tal cual, `this` sería `reloj` y Chromium
  // lanza «TypeError: Illegal invocation» (en Node no falla, por eso las pruebas con reloj real no lo veían).
  reloj: { poner: typeof setTimeout; quitar: typeof clearTimeout } = {
    poner: ((fn: () => void, ms?: number) => setTimeout(fn, ms)) as typeof setTimeout,
    quitar: ((id?: ReturnType<typeof setTimeout>) => clearTimeout(id)) as typeof clearTimeout,
  },
): ConfirmacionDiferida {
  let pendiente: ReturnType<typeof setTimeout> | null = null;
  let externo = externoInicial;
  let ultimoConfirmado: string | null = null;
  const descartar = () => {
    if (pendiente !== null) reloj.quitar(pendiente);
    pendiente = null;
  };
  return {
    programar(valor, alConfirmar) {
      descartar();
      pendiente = reloj.poner(() => {
        pendiente = null;
        ultimoConfirmado = valor;
        alConfirmar(valor);
      }, espera);
    },
    externoCambio(nuevo) {
      if (nuevo === externo) return;
      externo = nuevo;
      if (esValorPropio(ultimoConfirmado, nuevo)) {
        ultimoConfirmado = null;
        return;
      }
      descartar();
    },
    confirmarYa(valor, alConfirmar) {
      descartar();
      ultimoConfirmado = valor;
      alConfirmar(valor);
    },
    descartar,
  };
}

/**
 * Campo de búsqueda con espera: lo escrito se ve al instante y se confirma (`onConfirmar`, p. ej. reescribir la URL y filtrar) cuando se
 * deja de teclear `espera` milisegundos. Devuelve `[texto, cambiar]` para un `<Input>` controlado. Si el valor externo cambia por otra vía
 * (atrás del navegador, «Quitar filtros») con una confirmación pendiente, esa confirmación se descarta: no reescribe el texto viejo.
 * El tercer elemento, `borrar()`, es para la «×» del campo: vacía el texto al instante, descarta lo pendiente y confirma `""` sin esperar.
 */
export function useTextoDiferido(externo: string, onConfirmar: (valor: string) => void, espera = ESPERA_BUSQUEDA_MS) {
  const [estado, setEstado] = useState(() => estadoTextoInicial(externo));
  const confirmar = useRef(onConfirmar);
  const [diferida] = useState(() => crearConfirmacionDiferida(externo, espera));

  useEffect(() => {
    confirmar.current = onConfirmar;
  });
  useEffect(() => diferida.externoCambio(externo), [diferida, externo]);
  useEffect(() => () => diferida.descartar(), [diferida]);

  // Ajuste durante el render (patrón de React para estado derivado de una prop): sin efecto ni render intermedio desfasado.
  const actual = sincronizarTextoDiferido(estado, externo);
  if (actual !== estado) setEstado(actual);

  const cambiar = (valor: string) => {
    setEstado((e) => ({ ...e, texto: valor }));
    diferida.programar(valor, (v) => {
      setEstado((e) => ({ ...e, propio: v }));
      confirmar.current(v);
    });
  };

  const borrar = () => {
    setEstado(borrarTextoDiferido);
    diferida.confirmarYa("", (v) => confirmar.current(v));
  };

  return [actual.texto, cambiar, borrar] as const;
}
