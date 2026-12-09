/**
 * UX 6 (§3.2.1, decisión 451): esqueletos de carga del kit. Sin `"use client"`: los pintan también los `loading.tsx` (Server Components).
 *
 * - **Un solo estado anunciado por pantalla:** la pieza que «carga» lleva `role="status"`, `aria-busy="true"` y el texto oculto con su
 *   etiqueta («Cargando…» o el texto propio de la pantalla, p. ej. «Cargando huecos…»); los bloques de relleno van con `aria-hidden`. Con
 *   `anunciar={false}` la pieza no lleva ni `role` ni texto, para ir dentro de otra que ya anuncia (`EsqueletoPagina`, `ListaCompras`).
 * - **Sin azar:** los anchos siguen un patrón fijo, así el HTML del servidor y el del cliente son el mismo (sin desajuste al hidratar).
 * - `animate-pulse` se apaga con movimiento reducido (`motion-reduce:animate-none`). Solo tokens del tema.
 */

/** Atributos de la región que carga (con `anunciar`) o ninguno (sin `anunciar`). */
function anuncio(anunciar: boolean): { role?: "status"; "aria-busy"?: true } {
  return anunciar ? { role: "status", "aria-busy": true } : {};
}

/** Texto oculto que lee el lector de pantalla mientras carga. */
function TextoCarga({ etiqueta }: { etiqueta?: string }) {
  return <span className="sr-only">{etiqueta ?? "Cargando…"}</span>;
}

/**
 * La pieza base: un bloque gris que late. El alto, el ancho y, si hace falta, `inline-block` los da `className`. `tono="borde"` es un gris
 * más oscuro para ir sobre un fondo `bg-neutro-suave` (el encabezado de una tabla).
 */
export function Esqueleto({ className = "", tono = "suave" }: { className?: string; tono?: "suave" | "borde" }) {
  return <div aria-hidden="true" className={`rounded ${tono === "borde" ? "bg-borde" : "bg-neutro-suave"} animate-pulse motion-reduce:animate-none ${className}`} />;
}

/** Anchos de los bloques de una tabla, en un patrón fijo por renglón y columna. */
const ANCHOS_CELDA = ["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-2/5", "w-3/5"] as const;
const anchoCelda = (fila: number, columna: number) => ANCHOS_CELDA[(fila * 2 + columna) % ANCHOS_CELDA.length];

/** Una tabla que carga: contenedor con borde como el de `DataTable`, un renglón de encabezado y `filas` renglones de `columnas` bloques. */
export function EsqueletoTabla({
  filas = 6,
  columnas,
  etiqueta,
  anunciar = true,
}: {
  filas?: number;
  columnas: number;
  /** Texto oculto mientras carga (por defecto «Cargando…»); solo con `anunciar`. */
  etiqueta?: string;
  anunciar?: boolean;
}) {
  const cols = Array.from({ length: Math.max(1, columnas) }, (_, i) => i);
  return (
    <div className="overflow-hidden rounded-lg border border-borde" {...anuncio(anunciar)}>
      {anunciar && <TextoCarga etiqueta={etiqueta} />}
      <div aria-hidden="true">
        <div className="flex gap-4 bg-neutro-suave px-3 py-2.5">
          {cols.map((c) => (
            <div key={c} className="min-w-0 flex-1">
              <Esqueleto tono="borde" className={`h-3 ${c === 0 ? "w-2/3" : "w-1/2"}`} />
            </div>
          ))}
        </div>
        <div className="divide-y divide-borde">
          {Array.from({ length: Math.max(0, filas) }, (_, f) => (
            <div key={f} className="flex gap-4 px-3 py-3">
              {cols.map((c) => (
                <div key={c} className="min-w-0 flex-1">
                  <Esqueleto className={`h-3.5 ${anchoCelda(f, c)}`} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Una tarjeta de relleno: título, dos renglones y una rejilla de tres cifras. */
function TarjetaEsqueleto({ indice }: { indice: number }) {
  return (
    <div className="space-y-3 rounded-lg border border-borde bg-superficie p-3">
      <Esqueleto className={`h-4 ${indice % 2 === 0 ? "w-1/2" : "w-2/3"}`} />
      <div className="space-y-2">
        <Esqueleto className="h-3 w-full" />
        <Esqueleto className={`h-3 ${indice % 2 === 0 ? "w-2/3" : "w-3/5"}`} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-1.5">
            <Esqueleto className="h-2.5 w-12" />
            <Esqueleto className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** `cantidad` tarjetas que cargan, en una columna (`"lista"`) o en rejilla como Huecos y embarques (`"rejilla"`). */
export function EsqueletoTarjetas({
  cantidad = 4,
  variante,
  etiqueta,
  anunciar = true,
}: {
  cantidad?: number;
  variante: "lista" | "rejilla";
  etiqueta?: string;
  anunciar?: boolean;
}) {
  return (
    <div {...anuncio(anunciar)}>
      {anunciar && <TextoCarga etiqueta={etiqueta} />}
      <div aria-hidden="true" className={variante === "rejilla" ? "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" : "space-y-2"}>
        {Array.from({ length: Math.max(0, cantidad) }, (_, i) => (
          <TarjetaEsqueleto key={i} indice={i} />
        ))}
      </div>
    </div>
  );
}

/**
 * La forma de una pantalla que carga: título, una línea de texto, una barra de filtros y, debajo, una tabla o tarjetas. La pintan los
 * `loading.tsx` (`carga-pantalla.tsx`) y los `Suspense` de las páginas. El `role="status"` va solo aquí, en el contenedor (sus piezas, con
 * `anunciar={false}`).
 */
export function EsqueletoPagina({ variante = "tabla", etiqueta }: { variante?: "tabla" | "tarjetas"; etiqueta?: string }) {
  return (
    <div className="space-y-5" role="status" aria-busy="true">
      <TextoCarga etiqueta={etiqueta} />
      <div aria-hidden="true" className="space-y-2">
        <Esqueleto className="h-7 w-64 max-w-full" />
        <Esqueleto className="h-4 w-96 max-w-full" />
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-3 rounded-lg border border-borde bg-superficie p-3">
        {["w-40", "w-32", "w-40", "w-28"].map((w, i) => (
          <Esqueleto key={i} className={`h-9 ${w}`} />
        ))}
      </div>
      {variante === "tabla" ? <EsqueletoTabla columnas={6} anunciar={false} /> : <EsqueletoTarjetas variante="rejilla" cantidad={6} anunciar={false} />}
    </div>
  );
}
