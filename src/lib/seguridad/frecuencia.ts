/**
 * Límite de frecuencia por clave con ventana deslizante, en memoria y sin I/O (seguridad 07k E2b, H2). Guarda, por clave, los instantes de las
 * solicitudes aceptadas dentro de la ventana; una solicitud pasa si hay menos de `maximo` en los últimos `ventanaMs` milisegundos. Las rechazadas no
 * cuentan: quien insiste no alarga su propia espera.
 *
 * Es por proceso: con varias instancias del servidor cada una lleva su cuenta (hoy Vector2 corre en un solo proceso de Node). Sirve como freno contra un
 * bucle o un abuso de un usuario con sesión, no como cuota exacta.
 *
 * Para no crecer sin fin: en cada solicitud se recortan los instantes viejos de su propia clave (que nunca queda vacía, porque o se suma el instante
 * nuevo o ya estaba llena). Las claves que se quedan sin instantes dentro de la ventana se borran en una pasada por todas, que corre al llegar una
 * solicitud cuando pasó al menos una ventana desde la pasada anterior, o a pedido con `podar()`. Así una clave que deja de usarse dura como mucho unas
 * dos ventanas.
 *
 * El reloj por defecto es monótono (`performance.now()`): un ajuste de la hora del sistema no abre ni cierra la ventana de golpe.
 */

export type ResultadoFrecuencia = { permitido: true } | { permitido: false; reintentarEnMs: number };

export type LimitadorFrecuencia = {
  /** Cuenta una solicitud de `clave` si cabe en la ventana; si no, dice cuánto falta para que quepa. */
  intentar(clave: string): ResultadoFrecuencia;
  /** Borra las claves sin solicitudes dentro de la ventana. Se llama sola; queda expuesta para las pruebas. */
  podar(): void;
  /** Olvida todo (pruebas). */
  reiniciar(): void;
  /** Cuántas claves se guardan ahora. */
  readonly claves: number;
};

export type OpcionesFrecuencia = {
  /** Solicitudes aceptadas por clave dentro de la ventana (entero ≥ 1). */
  maximo: number;
  /** Largo de la ventana, en milisegundos (> 0). */
  ventanaMs: number;
  /** Reloj en milisegundos; por defecto `performance.now()` (monótono). Las pruebas pasan uno propio o falsean `performance`. */
  ahora?: () => number;
};

export function crearLimitadorFrecuencia({ maximo, ventanaMs, ahora = () => performance.now() }: OpcionesFrecuencia): LimitadorFrecuencia {
  if (!Number.isInteger(maximo) || maximo < 1) throw new Error("crearLimitadorFrecuencia: maximo debe ser un entero mayor o igual que 1.");
  if (!(ventanaMs > 0)) throw new Error("crearLimitadorFrecuencia: ventanaMs debe ser mayor que 0.");

  /** Por clave, los instantes aceptados dentro de la ventana, del más viejo al más nuevo. */
  const registros = new Map<string, number[]>();
  let ultimaPoda = ahora();

  /** Quita de la lista los instantes que ya salieron de la ventana (`t ≤ t0 − ventana`). */
  const recortar = (lista: number[], t0: number) => {
    const limite = t0 - ventanaMs;
    let i = 0;
    while (i < lista.length && lista[i] <= limite) i += 1;
    if (i > 0) lista.splice(0, i);
  };

  const podarEn = (t0: number) => {
    for (const [clave, lista] of registros) {
      recortar(lista, t0);
      if (lista.length === 0) registros.delete(clave);
    }
    ultimaPoda = t0;
  };

  return {
    intentar(clave) {
      const t0 = ahora();
      if (t0 - ultimaPoda >= ventanaMs) podarEn(t0);
      const lista = registros.get(clave) ?? [];
      recortar(lista, t0);
      if (lista.length >= maximo) {
        registros.set(clave, lista);
        return { permitido: false, reintentarEnMs: Math.max(1, lista[0] + ventanaMs - t0) };
      }
      lista.push(t0);
      registros.set(clave, lista);
      return { permitido: true };
    },
    podar() {
      podarEn(ahora());
    },
    reiniciar() {
      registros.clear();
      ultimaPoda = ahora();
    },
    get claves() {
      return registros.size;
    },
  };
}

/** Segundos enteros para la cabecera `Retry-After` (al menos 1). */
export function segundosDeEspera(ms: number): number {
  return Math.max(1, Math.ceil(ms / 1000));
}
