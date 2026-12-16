import { Ayuda } from "@/components/ui/ayuda";
import { ETIQUETA_SENAL, type Senal } from "@/lib/flujo/tipos-api";
import { AYUDA_SENAL, imi as textoImi, TONO_SENAL, tonoImi, type TonoSenal } from "./formato";

/**
 * Piezas visuales compartidas por Huecos y Flujo mensual. La tarjeta de la referencia (COTBV2) usa un sello de inspección y un
 * medidor de código de barras; aquí se reproducen con el kit y los tokens de Vector2 (sin importar su CSS).
 */

const CLASES_SELLO: Record<TonoSenal, string> = {
  alerta: "border-alerta text-alerta",
  exito: "border-exito text-exito",
  marca: "border-marca text-marca-oscura",
  neutro: "border-borde text-tinta-suave",
};

/**
 * Sello de estado de una fila: Falta / Al día / Exceso / Quiebre / Sin curva / Sin demanda.
 *
 * UX 7 (§3.4.3, decisión 466): con `conAyuda`, el sello es el disparador de una `Ayuda` del kit (`forma="linea"`) con la misma definición, que se
 * abre con clic o toque; es para el detalle de una fila y el recuadro del hueco. Sin `conAyuda` conserva su `title`: en las listas (se repite por
 * fila) y dentro de un `<summary>` (que ya es el control que abre su `<details>`: ahí no va un botón).
 */
export function SelloSenal({ senal, className = "", conAyuda = false }: { senal: Senal; className?: string; conAyuda?: boolean }) {
  const clase = `inline-block shrink-0 -rotate-2 rounded-sm border-2 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${CLASES_SELLO[TONO_SENAL[senal]]}`;
  if (conAyuda) {
    return (
      <Ayuda forma="linea" titulo={ETIQUETA_SENAL[senal]} className={`shrink-0 ${className}`.trim()} disparador={<span className={clase}>{ETIQUETA_SENAL[senal]}</span>}>
        {AYUDA_SENAL[senal]}
      </Ayuda>
    );
  }
  return (
    <span title={AYUDA_SENAL[senal]} className={`${clase} ${className}`}>
      {ETIQUETA_SENAL[senal]}
    </span>
  );
}

/**
 * Medidor de IMI (meses de inventario) con las marcas del rango objetivo. La escala llega a una vez y media el máximo para que las
 * marcas queden siempre en el mismo sitio entre tarjetas; el valor real se escribe al lado. Verde dentro del rango, rojo por debajo
 * del mínimo y azul por encima del máximo. Sin IMI (sin demanda o sin curva) muestra la pista vacía.
 */
export function MedidorImi({ valor, min, max, etiqueta, pequeno = false }: { valor: number | null; min: number; max: number; etiqueta: string; pequeno?: boolean }) {
  const escala = Math.max(max * 1.5, 1);
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / escala) * 100))}%`;
  const color = valor === null ? "" : valor < min ? "bg-alerta" : valor > max ? "bg-marca" : "bg-exito";
  const alto = pequeno ? "h-1.5" : "h-2.5";
  const pista = (
    <>
      <div className={`relative ${alto} overflow-hidden rounded-full bg-neutro-suave`}>
        <div className="absolute inset-y-0 bg-exito-suave" style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }} />
        {valor !== null && <div className={`absolute inset-y-0 left-0 rounded-full ${color}`} style={{ width: pct(valor) }} />}
      </div>
      <span aria-hidden className="absolute top-0 h-full w-px bg-tinta/60" style={{ left: pct(min) }} />
      <span aria-hidden className="absolute top-0 h-full w-px bg-tinta/60" style={{ left: pct(max) }} />
    </>
  );
  // UX 10 · B1 (decisión 503): un `meter` sin `aria-valuenow` no es válido (axe, crítico). Sin IMI es una imagen con su texto; con IMI, el
  // valor va acotado entre 0 y la escala (en el Flujo el IMI puede ser negativo) y `aria-valuetext` sigue diciendo el real.
  if (valor === null)
    return (
      <div role="img" aria-label={`${etiqueta}: sin IMI`} className="relative min-w-0 flex-1 py-1">
        {pista}
      </div>
    );
  return (
    <div
      role="meter"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={escala}
      aria-valuenow={Math.max(0, Math.min(valor, escala))}
      aria-valuetext={`${textoImi(valor)} meses; rango ${min} a ${max}`}
      className="relative min-w-0 flex-1 py-1"
    >
      {pista}
    </div>
  );
}

/**
 * Cifra de IMI con la regla única de Compras (`tonoImi`): rojo y ▼ bajo el mínimo, azul y ▲ sobre el máximo, sin color en rango. La flecha
 * es decorativa; el lado se dice en texto para el lector de pantalla.
 */
export function CifraImi({ valor, min, max, fueraDeRango, className = "" }: { valor: number | null | undefined; min: number; max: number; fueraDeRango?: boolean; className?: string }) {
  const t = tonoImi(valor, { min, max }, fueraDeRango);
  return (
    // `relative`: ancla el `sr-only` (absoluto) a la cifra para que no se salga del contenedor que desplaza en horizontal.
    <span className={`relative num ${t.clase} ${className}`} title={t.lectura ? `IMI ${t.lectura}` : undefined}>
      {textoImi(valor)}
      {t.flecha && (
        <span aria-hidden className="ml-0.5 text-[0.7em]">
          {t.flecha}
        </span>
      )}
      {t.lectura && <span className="sr-only">, {t.lectura}</span>}
    </span>
  );
}
