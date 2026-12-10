/** Helpers de presentación compartidos por las pantallas (sin dependencias de React). */

export function formatearNumero(n: number): string {
  return n.toLocaleString("es-PE");
}

/** Lo que se muestra cuando el navegador no llega al servidor (sin conexión, corte, DNS). */
export const MENSAJE_SIN_CONEXION = "No se pudo conectar con el servidor. Revisa tu conexión y vuelve a intentar.";

/** ¿Es el error en inglés que lanza `fetch` cuando no hay red? (Chrome, Firefox y Safari lo escriben distinto.) */
export function esFalloDeRed(e: unknown): boolean {
  return e instanceof TypeError && /failed to fetch|networkerror|load failed|network request failed/i.test(e.message);
}

export function mensajeError(e: unknown): string {
  if (esFalloDeRed(e)) return MENSAJE_SIN_CONEXION;
  return e instanceof Error ? e.message : "Error inesperado";
}

/** `plural(1, "fila", "filas")` → "1 fila"; `plural(3, …)` → "3 filas". */
export function plural(n: number, singular: string, pluralTxt: string): string {
  return `${formatearNumero(n)} ${n === 1 ? singular : pluralTxt}`;
}

/**
 * Número decimal con el formato `es-PE` de la pantalla (decimal con punto, miles
 * con coma): `formatearDecimal(27.43, 1)` → `"27.4"`. Lo usan igual el servidor
 * (frases, avisos y motivos que genera) y la pantalla, para que un mismo número
 * se lea igual en los dos sitios.
 */
export function formatearDecimal(n: number, decimales = 1): string {
  return n.toLocaleString("es-PE", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

/** Puntos porcentuales sin la unidad: `27.4`. Es lo que muestra `formatearPp` sin el " pp". */
export function formatearPuntos(n: number, decimales = 1): string {
  return formatearDecimal(n, decimales);
}

/** Puntos porcentuales con la unidad: `27.4 pp`. */
export function formatearPp(n: number, decimales = 1): string {
  return `${formatearPuntos(n, decimales)} pp`;
}

// ─── Fechas en pantalla (UX 7, decisión 462) ───
//
// Un solo formato para leer una fecha en pantalla: `01-dic-26` (con hora, `01-dic-26 09:22`), siempre con año. Solo para PINTAR: nada de lo
// que viaja (cuerpos y respuestas de la API, URL, `value` de un `<input type="date">`, Excel, correo, portapapeles) pasa por aquí. Una prueba
// estática (UX 7, R-3) impide importarlas desde `src/app/api/**` y desde el resto de `src/lib/**`. Funciones puras, sin React ni reloj.

/** Meses abreviados de la app («set», no «sep»: la misma lista que `nombreMes` de Compras). */
export const MESES_CORTOS: readonly string[] = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** `aaaa-mm-dd`, opcionalmente seguido de una hora SIN zona (` 09:22`, `T09:39`, `T09:39:05.123`). Con zona (`Z`, `±hh:mm`) no encaja. */
const FECHA_SIN_ZONA = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/;

type Partes = { dia: string; hora: string | null };

function partesDeFecha(texto: string): Partes | null {
  const m = FECHA_SIN_ZONA.exec(texto.trim());
  if (!m) return null;
  const [, a, mm, d, hh, mi] = m;
  const mes = Number(mm);
  const dia = Number(d);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return { dia: `${d}-${MESES_CORTOS[mes - 1]}-${a.slice(2, 4)}`, hora: hh === undefined ? null : `${hh}:${mi}` };
}

/**
 * Fecha de calendario `aaaa-mm-dd` (o un texto que empiece así sin zona: `2026-12-01 09:22`, o `2026-12-08T09:39`, la hora local que arma
 * `isoALimaLocal`) → `01-dic-26`. `—` si viene `null`, `undefined` o vacía; el texto tal cual si no se entiende o si trae zona (`Z`,
 * `±hh:mm`). Nunca convierte de zona horaria: un instante (`timestamptz`) va con `instantePantalla`.
 */
export function fechaPantalla(fecha: string | null | undefined): string {
  if (fecha === null || fecha === undefined || fecha.trim() === "") return "—";
  return partesDeFecha(fecha)?.dia ?? fecha;
}

/**
 * Fecha con hora `hh:mm` → `01-dic-26 09:22`. Si no se pasa `hora` y el texto trae una sin zona (`2026-12-08T09:39` o
 * `2026-12-08 09:39`), la toma de ahí; sin hora, como `fechaPantalla`. Con zona, el texto tal cual.
 */
export function fechaHoraPantalla(fecha: string | null | undefined, hora?: string | null): string {
  if (fecha === null || fecha === undefined || fecha.trim() === "") return "—";
  const p = partesDeFecha(fecha);
  if (p === null) return fecha;
  const h = hora ? hora.slice(0, 5) : p.hora;
  return h ? `${p.dia} ${h}` : p.dia;
}

const FORMATO_LIMA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Lima",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Un instante ISO con zona (`timestamptz`) en la hora de Lima, reloj de 24 horas (la medianoche es `00:30`, nunca `24:30`) →
 * `30-nov-26 22:00`; con `conHora = false`, solo `30-nov-26`. `—` si no hay; el texto tal cual si no se entiende.
 */
export function instantePantalla(iso: string | null | undefined, conHora = true): string {
  if (iso === null || iso === undefined || iso.trim() === "") return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const partes = FORMATO_LIMA.formatToParts(d);
  const dato = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "00";
  const dia = `${dato("day")}-${MESES_CORTOS[Number(dato("month")) - 1]}-${dato("year").slice(2, 4)}`;
  return conHora ? `${dia} ${dato("hour")}:${dato("minute")}` : dia;
}
