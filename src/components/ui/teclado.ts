/**
 * Teclado del kit (UX 5, ficha `docs/modulos/ux4-kit-y-accesibilidad.md`, §3.4 y §3.5; decisiones 443 y 444). Funciones puras, sin DOM ni
 * React, que comparten `Tabs` y `SelectMultiple`: el componente lee el evento, pide aquí el destino y solo entonces mueve el foco y llama a
 * `preventDefault`. Así lo que se captura y lo que no se prueba en node.
 */

/** Tecla de navegación ya normalizada. */
export type TeclaNavegacion = "siguiente" | "anterior" | "inicio" | "fin";

/**
 * Qué flechas cuentan: `horizontal` (→ ←, una barra de pestañas), `vertical` (↓ ↑, una lista) o `ambas` (por defecto). Inicio y Fin cuentan
 * siempre.
 */
export type OrientacionTeclado = "horizontal" | "vertical" | "ambas";

/** Lo que hace falta de un `KeyboardEvent` (nativo o de React). */
export type EventoTecla = { key: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean };

/** ¿Lleva Alt, Ctrl o Meta? Esas combinaciones son del navegador o del sistema (Alt+← es «atrás») y no se capturan. */
export function conModificador(e: EventoTecla): boolean {
  return !!(e.altKey || e.ctrlKey || e.metaKey);
}

/**
 * Normaliza la tecla: → y ↓ dan `siguiente`, ← y ↑ `anterior`, Inicio `inicio` y Fin `fin`. Devuelve `null` si no es de navegación, si es una
 * flecha que no corresponde a la `orientacion`, o si lleva Alt, Ctrl o Meta.
 */
export function teclaNavegacion(e: EventoTecla, orientacion: OrientacionTeclado = "ambas"): TeclaNavegacion | null {
  if (conModificador(e)) return null;
  const horizontal = orientacion !== "vertical";
  const vertical = orientacion !== "horizontal";
  switch (e.key) {
    case "ArrowRight":
      return horizontal ? "siguiente" : null;
    case "ArrowLeft":
      return horizontal ? "anterior" : null;
    case "ArrowDown":
      return vertical ? "siguiente" : null;
    case "ArrowUp":
      return vertical ? "anterior" : null;
    case "Home":
      return "inicio";
    case "End":
      return "fin";
    default:
      return null;
  }
}

export type OpcionesSiguienteIndice = {
  /** Alineado con los índices: `true` en las posiciones que se saltan. */
  deshabilitados?: readonly boolean[];
  /** Con `true`, de la última pasa a la primera y al revés (pestañas); con `false`, en el borde se queda donde está (listas). */
  ciclico?: boolean;
};

/**
 * Índice destino al pulsar `tecla` estando en `actual` (de 0 a `total - 1`; fuera de ese rango cuenta como «antes de la primera» o «después
 * de la última»). Salta los deshabilitados. Sin vuelta (`ciclico: false`), en el borde devuelve `actual`. `null` si no hay ninguno habilitado.
 */
export function siguienteIndice(total: number, actual: number, tecla: TeclaNavegacion, { deshabilitados = [], ciclico = false }: OpcionesSiguienteIndice = {}): number | null {
  const habilitado = (i: number) => i >= 0 && i < total && !deshabilitados[i];
  const habilitados: number[] = [];
  for (let i = 0; i < total; i++) if (habilitado(i)) habilitados.push(i);
  if (habilitados.length === 0) return null;
  const primero = habilitados[0];
  const ultimo = habilitados[habilitados.length - 1];

  switch (tecla) {
    case "inicio":
      return primero;
    case "fin":
      return ultimo;
    case "siguiente": {
      const despues = habilitados.find((i) => i > actual);
      if (despues !== undefined) return despues;
      return ciclico ? primero : habilitado(actual) ? actual : ultimo;
    }
    case "anterior": {
      const antes = [...habilitados].reverse().find((i) => i < actual);
      if (antes !== undefined) return antes;
      return ciclico ? ultimo : habilitado(actual) ? actual : primero;
    }
  }
}

/**
 * Índice del elemento que lleva la única parada del tabulador (`tabIndex={0}`) en una barra: el de `activa` si está habilitado; si está
 * deshabilitado o no existe, el primero habilitado, para que la barra siga siendo alcanzable. `-1` si no hay ninguno habilitado.
 */
export function indiceConParada<T>(items: readonly { id: T; disabled?: boolean }[], activa: T): number {
  const i = items.findIndex((t) => t.id === activa && !t.disabled);
  return i >= 0 ? i : items.findIndex((t) => !t.disabled);
}

/**
 * ¿Se cierra el desplegable cuando el foco sale de él (`focusout`)? Solo si el foco va a **otro control** fuera: con `relatedTarget` nulo no
 * se cierra, porque en Safari y en el iPad tocar la etiqueta de una casilla deja el foco en el cuerpo de la página y la lista se cerraría a
 * mitad de la elección (el toque fuera ya lo cubre `pointerdown`).
 */
export function debeCerrarAlSalirFoco<N>(relatedTarget: N | null | undefined, contiene: (nodo: N) => boolean): boolean {
  return relatedTarget != null && !contiene(relatedTarget);
}

/** Dónde está el foco respecto de un `SelectMultiple`: en el resumen, en la opción de ese índice, o en otro lado. */
export type PosicionFocoSelect = "resumen" | number | "fuera";

/** Destino del foco tras una acción: el resumen (`<summary>`) o la opción de ese índice. */
export type DestinoFocoSelect = "resumen" | number;

/**
 * Lo que hace `SelectMultiple` con una tecla: `abrir` la lista, `mover` el foco dentro o `cerrar` la lista; siempre con el destino del foco.
 */
export type AccionTeclaSelect = { tipo: "abrir" | "mover" | "cerrar"; foco: DestinoFocoSelect };

/** Tras «Limpiar selección» el botón desaparece (la selección queda vacía): el foco vuelve al resumen, no al cuerpo de la página. */
export const FOCO_TRAS_LIMPIAR: DestinoFocoSelect = "resumen";

/**
 * Tecla en un `SelectMultiple` (§3.5). Las opciones son las casillas y, si está, «Limpiar selección», que cuenta como la última (`total` la
 * incluye).
 * - En el resumen: ↓ abre y da la primera opción; ↑ abre y da la última. Enter y Espacio quedan al `<details>` nativo.
 * - En una opción, con la lista abierta: ↓ y ↑ a la siguiente o la anterior **sin vuelta**; Inicio y Fin, primera y última.
 * - Con la lista abierta, Esc la cierra y da el resumen (desde cualquier sitio, como hasta ahora).
 * - Con Alt, Ctrl o Meta, ninguna acción. ← y → no cuentan (son de las casillas).
 */
export function accionTeclaSelect(e: EventoTecla, { donde, total, abierta }: { donde: PosicionFocoSelect; total: number; abierta: boolean }): AccionTeclaSelect | null {
  if (conModificador(e)) return null;
  if (e.key === "Escape") return abierta ? { tipo: "cerrar", foco: "resumen" } : null;
  const tecla = teclaNavegacion(e, "vertical");
  if (!tecla || total <= 0 || donde === "fuera") return null;
  if (donde === "resumen") {
    if (tecla === "siguiente") return { tipo: "abrir", foco: 0 };
    if (tecla === "anterior") return { tipo: "abrir", foco: total - 1 };
    return null;
  }
  if (!abierta) return null;
  const destino = siguienteIndice(total, donde, tecla, { ciclico: false });
  return destino === null ? null : { tipo: "mover", foco: destino };
}
