import type { PuntoMiniLinea } from "./vista-tarjetas";

/**
 * Mini línea de tiempo de una tarjeta de embarque (ficha 08f §5.1): cinco puntos Zarpe · Arribo · CD · Inicio op. · Stock, lleno si la fecha
 * ya pasó o es real, hueco si es futura y «—» si no aplica (arribo de un local). El de Stock va resaltado: manda el mes. Fecha (`04-dic-26`,
 * UX 7) debajo de cada punto, siempre en un renglón (`whitespace-nowrap`, nunca parte por el guion): a 10 px por debajo de 360 px de ancho y
 * a 11 px desde ahí, con `tracking-tighter` y la rejilla sin `gap` para que el peor mes («may», en seminegrita) quepa en su columna sin
 * salirse (medido en Chromium: a 320 px de pantalla la columna mide 50,8 px y «28-may-27» en seminegrita 48,7 px; en escritorio `xl`, con
 * tres tarjetas, 55,6 px frente a 53,6 px). Sin `gap` los centros de las columnas caen justo en el 10 % y el 90 %, donde empieza y acaba la
 * raya. **Sin** etiquetas de vencido: eso queda para la línea de tiempo del detalle. La forma (lleno o hueco) y el texto para
 * lectores de pantalla llevan la información; el color solo acompaña.
 */
export function MiniLineaTiempo({ puntos }: { puntos: readonly PuntoMiniLinea[] }) {
  return (
    <div className="relative">
      <span aria-hidden="true" className="absolute left-[10%] right-[10%] top-[7px] h-px bg-borde" />
      <ol className="relative grid grid-cols-5" aria-label="Hitos del embarque">
        {puntos.map((p) => (
          <li key={p.hito} className="flex min-w-0 flex-col items-center text-center" data-hito={p.hito} data-forma={p.forma}>
            {p.forma === "no_aplica" ? (
              <span aria-hidden="true" className="flex h-[15px] items-center bg-superficie px-0.5 text-xs leading-none text-tinta-suave">
                —
              </span>
            ) : (
              <span
                aria-hidden="true"
                className={`block h-[15px] w-[15px] rounded-full border-2 ${p.forma === "lleno" ? "border-marca bg-marca" : "border-marca bg-superficie"} ${p.resaltado ? "ring-2 ring-marca/30 ring-offset-1 ring-offset-superficie" : ""}`}
              />
            )}
            <span aria-hidden="true" className={`mt-1 truncate text-[11px] leading-tight ${p.resaltado ? "font-semibold text-tinta" : "text-tinta-suave"}`}>
              {p.etiqueta}
            </span>
            <span aria-hidden="true" className={`num whitespace-nowrap text-[10px] leading-tight tracking-tighter min-[360px]:text-[11px] ${p.resaltado ? "font-semibold text-tinta" : "text-tinta-suave"}`}>
              {p.fecha}
            </span>
            <span className="sr-only">{p.descripcion}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
