import type { PuntoMiniLinea } from "./vista-tarjetas";

/**
 * Mini línea de tiempo de una tarjeta de embarque (ficha 08f §5.1): cinco puntos Zarpe · Arribo · CD · Inicio op. · Stock, lleno si la fecha
 * ya pasó o es real, hueco si es futura y «—» si no aplica (arribo de un local). El de Stock va resaltado: manda el mes. Fecha (`04-dic-26`,
 * UX 7) debajo de cada punto, siempre en un renglón (`whitespace-nowrap`, nunca parte por el guion): a 10 px por debajo de 360 px de ancho y
 * a 11 px desde ahí, con `tracking-tighter` y la rejilla sin `gap` para que el peor mes («may», en seminegrita) quepa en su columna sin
 * salirse (medido en Chromium: a 320 px de pantalla la columna mide 50,8 px y «28-may-27» en seminegrita 48,7 px; en escritorio `xl`, con
 * tres tarjetas, 55,6 px frente a 53,6 px). Sin `gap` los centros de las columnas caen justo en el 10 % y el 90 %, donde empieza y acaba la
 * raya. **Sin** etiquetas de vencido: eso queda para la línea de tiempo del detalle. La forma (lleno o hueco) y el texto para
 * lectores de pantalla llevan la información; el color solo acompaña. UX 12: los puntos, el halo de Stock y el tramo ya cumplido toman el
 * color del mes de la tarjeta (`--mes`, por `data-color-mes`); el resto de la raya va en gris y la de Stock lleva rótulo y fecha en una
 * pastilla tintada (`--mes-suave`) del ancho de su columna. Raya de 3 px centrada en el punto de 15 px (`top-[6px]`).
 */
export function MiniLineaTiempo({ puntos }: { puntos: readonly PuntoMiniLinea[] }) {
  // UX 12: el tramo hasta el último punto cumplido va en el color del mes (`--mes`); el resto, en gris.
  const ultimoLleno = puntos.reduce((u, p, i) => (p.forma === "lleno" ? i : u), -1);
  // `pointer-events-none`: es `relative` y quedaría encima del enlace de toda la tarjeta (el clic en los puntos no abría el detalle; QA de UX 12).
  return (
    <div className="pointer-events-none relative">
      <span aria-hidden="true" className="absolute left-[10%] right-[10%] top-[6px] h-[3px] rounded-full bg-borde" />
      {ultimoLleno > 0 && <span aria-hidden="true" className={`absolute left-[10%] top-[6px] h-[3px] rounded-full bg-mes ${ANCHO_TRAMO[ultimoLleno]}`} data-tramo-cumplido="" />}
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
                className={`block h-[15px] w-[15px] rounded-full border-2 border-mes ${p.forma === "lleno" ? "bg-mes" : "bg-superficie"} ${p.resaltado ? "ring-[3px] ring-mes/30 ring-offset-1 ring-offset-superficie" : ""}`}
              />
            )}
            {p.resaltado ? (
              // Stock (manda el mes): rótulo y fecha en una pastilla con el tinte del mes, del ancho de su columna (sin relleno lateral, para
              // que la fecha en seminegrita siga cabiendo en un renglón a 320 px).
              <span className="mt-1 flex w-full flex-col items-center rounded-md bg-mes-suave py-0.5" data-pastilla-stock="">
                <EtiquetaYFecha p={p} />
              </span>
            ) : (
              <span className="mt-1 flex w-full flex-col items-center">
                <EtiquetaYFecha p={p} />
              </span>
            )}
            <span className="sr-only">{p.descripcion}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Ancho del tramo cumplido: de la primera columna (10 %) al centro de la del último punto lleno (cada columna mide 20 %). */
const ANCHO_TRAMO = ["w-0", "w-[20%]", "w-[40%]", "w-[60%]", "w-[80%]"] as const;

function EtiquetaYFecha({ p }: { p: PuntoMiniLinea }) {
  return (
    <>
      <span aria-hidden="true" className={`max-w-full truncate text-[11px] leading-tight ${p.resaltado ? "font-semibold text-tinta" : "text-tinta-suave"}`}>
        {p.etiqueta}
      </span>
      <span aria-hidden="true" className={`num whitespace-nowrap text-[10px] leading-tight tracking-tighter min-[360px]:text-[11px] ${p.resaltado ? "font-semibold text-tinta" : "text-tinta-suave"}`}>
        {p.fecha}
      </span>
    </>
  );
}
