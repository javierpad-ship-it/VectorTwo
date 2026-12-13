/**
 * Saludo de Inicio (UX 8, ficha `docs/modulos/ux8-saludo-de-inicio.md` §3.2; decisión 494 propuesta). PURO: sin React ni reloj (la hora llega
 * como `ahora`).
 *
 * - Solo el nombre de pila (`nombreDePila`): nunca el apellido, el nombre completo ni el correo; sin nombre, la variante sin nombre.
 * - Franja con la hora de Lima (no la del servidor): mañana 05:00–11:59, tarde 12:00–18:59, noche 19:00–04:59.
 * - Elección determinista: FNV-1a de 32 bits sobre `perfil.id | fecha de Lima | franja`, módulo el tamaño de la bolsa (las 4 de la franja + las
 *   4 neutras). Se elige en el servidor, así el HTML llega final: recargar en la misma franja da la misma frase, cambia con la franja y el día, y
 *   dos usuarios ven frases distintas. Ni `Math.random` (bailaría en cada recarga) ni el cliente (desajuste SSR/cliente).
 */

export type Franja = "manana" | "tarde" | "noche";

/** Una frase con su variante con nombre (`{n}` aparece una sola vez) y sin nombre. Sin punto final en las que no son pregunta. */
export type Frase = { con: string; sin: string };

/** Marcador del nombre en `Frase.con`. */
export const MARCA_NOMBRE = "{n}";

/** El banco de frases (cambiar o sumar frases no toca la lógica). */
export const BANCO_SALUDOS: Record<Franja | "neutra", readonly Frase[]> = {
  manana: [
    { con: "Buenos días, {n}", sin: "Buenos días" },
    { con: "¿Qué movemos hoy, {n}?", sin: "¿Qué movemos hoy?" },
    { con: "Café en mano, {n}. ¿Por dónde empezamos?", sin: "Café en mano. ¿Por dónde empezamos?" },
    { con: "Arrancamos, {n}", sin: "Arrancamos" },
  ],
  tarde: [
    { con: "Buenas tardes, {n}", sin: "Buenas tardes" },
    { con: "¿Cómo va la tarde, {n}?", sin: "¿Cómo va la tarde?" },
    { con: "Sigamos, {n}: ¿qué toca ahora?", sin: "Sigamos: ¿qué toca ahora?" },
    { con: "Buena hora para cuadrar números, {n}", sin: "Buena hora para cuadrar números" },
  ],
  noche: [
    { con: "Buenas noches, {n}", sin: "Buenas noches" },
    { con: "¿Cerrando el día, {n}?", sin: "¿Cerrando el día?" },
    { con: "¿Una última revisada, {n}?", sin: "¿Una última revisada?" },
    { con: "Noche tranquila para revisar, {n}", sin: "Noche tranquila para revisar" },
  ],
  neutra: [
    { con: "Hola, {n}", sin: "Hola" },
    { con: "¿Qué tal, {n}?", sin: "¿Qué tal?" },
    { con: "Qué gusto verte, {n}", sin: "Qué gusto verte" },
    { con: "¿Todo bien por ahí, {n}?", sin: "¿Todo bien por ahí?" },
  ],
};

const ZONA_LIMA = "America/Lima";
const LOCALE = "es-PE";

/**
 * El nombre de pila: el primer token de `nombre` (sin espacios de más). Todo en mayúsculas («JAVIER») pasa a «Javier»; si no, tal cual
 * («María José» → «María»). Vacío, `null` o algo con «@» (un correo) → `null`.
 */
export function nombreDePila(nombre: string | null | undefined): string | null {
  const token = (nombre ?? "").trim().split(/\s+/)[0] ?? "";
  if (token === "" || token.includes("@")) return null;
  const minus = token.toLocaleLowerCase(LOCALE);
  const todoMayus = token === token.toLocaleUpperCase(LOCALE) && token !== minus;
  if (!todoMayus) return token;
  return minus.charAt(0).toLocaleUpperCase(LOCALE) + minus.slice(1);
}

const formatoHora = new Intl.DateTimeFormat("en-US", { timeZone: ZONA_LIMA, hour: "2-digit", hourCycle: "h23" });
const formatoFecha = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_LIMA, year: "numeric", month: "2-digit", day: "2-digit" });

/** Hora de Lima (0 a 23) en el instante `ahora`. */
export function horaLima(ahora: Date): number {
  const h = formatoHora.formatToParts(ahora).find((p) => p.type === "hour")?.value ?? "0";
  return Number(h) % 24;
}

/** Fecha de Lima (`aaaa-mm-dd`) en el instante `ahora`. */
export function fechaLima(ahora: Date): string {
  return formatoFecha.format(ahora);
}

/** Franja del día con la hora de Lima. */
export function franjaDe(ahora: Date): Franja {
  const h = horaLima(ahora);
  if (h >= 5 && h < 12) return "manana";
  if (h >= 12 && h < 19) return "tarde";
  return "noche";
}

/** FNV-1a de 32 bits (sin signo) sobre las unidades UTF-16 del texto. */
export function fnv1a(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** La bolsa de una franja: sus frases y las neutras, en ese orden. */
export function bolsaDe(franja: Franja): readonly Frase[] {
  return [...BANCO_SALUDOS[franja], ...BANCO_SALUDOS.neutra];
}

/** La semilla de la elección: perfil, fecha de Lima y franja. */
export function semillaSaludo(perfilId: string, ahora: Date): string {
  return `${perfilId}|${fechaLima(ahora)}|${franjaDe(ahora)}`;
}

/** La frase elegida (sin rellenar): misma persona, mismo día de Lima y misma franja → la misma. */
export function eleccionSaludo(perfilId: string, ahora: Date): Frase {
  const bolsa = bolsaDe(franjaDe(ahora));
  return bolsa[fnv1a(semillaSaludo(perfilId, ahora)) % bolsa.length];
}

/** El saludo listo: con el nombre de pila si lo hay; si no, la variante sin nombre. */
export function saludoDelDia({ perfilId, nombre, ahora }: { perfilId: string; nombre: string | null | undefined; ahora: Date }): string {
  const f = eleccionSaludo(perfilId, ahora);
  const n = nombreDePila(nombre);
  return n === null ? f.sin : f.con.replace(MARCA_NOMBRE, n);
}
