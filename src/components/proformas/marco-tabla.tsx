"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { aMedias, ladosConMas } from "./vista-proformas";

/** Lo que se lee en el pie de una tabla larga mientras queden filas por debajo. Lo enciende `MarcoTabla`; ocupa su renglón siempre, para que el pie no cambie de alto. */
export function AvisoFilasAbajo() {
  return <span className="invisible block text-xs font-medium text-marca-oscura group-data-[abajo]/marco:visible">↓ Hay más filas</span>;
}

/** La variable con que `MarcoTabla` apaga las cifras de una columna que se ve a medias. */
const varDeColumna = (clave: string) => `--ver-${clave}`;

/**
 * Una cifra de una columna que desplaza. Se ve entera o no se ve: con el borde de la tabla o una columna fija encima, «20.775» se leería «20.7».
 * `clave` es la de su columna. Va en cifras y códigos; un texto cortado se nota y no engaña.
 */
export function Cifra({ clave, className = "", children }: { clave: string; className?: string; children: ReactNode }) {
  return (
    <span className={`num ${className}`} style={{ opacity: `var(${varDeColumna(clave)}, 1)` }}>
      {children}
    </span>
  );
}

/**
 * Lo que rodea a las tablas de Proformas (QA de la E1). `DataTable` con encabezado fijo tiene un alto máximo y desplaza por dentro: en una lista
 * corta tapaba las últimas filas con el pie, sin avisar.
 * - Corta (`larga` = false): sin alto máximo, se ve entera y desplaza la página.
 * - Larga: conserva el encabezado y el total a la vista, y el pie dice «Hay más filas» mientras queden (`AvisoFilasAbajo`).
 * - Si no cabe a lo ancho, dice arriba a qué lado hay más columnas; la sombra de la columna fija de la derecha solo sale si tapa algo.
 * - Las cifras (`Cifra`) de una columna que quedó a medias no se pintan hasta que se ve entera.
 *
 * Lo medido se escribe en el marco (atributos `data-*` y variables), sin pasar por React: desplazar no vuelve a pintar la tabla.
 */
export function MarcoTabla({ larga, claves, marco, children }: { larga: boolean; /** Las de las columnas, en su orden. */ claves: string; /** Para quien necesita la tabla por dentro (p. ej. volver a su posición). */ marco?: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const propio = useRef<HTMLDivElement>(null);
  const ref = marco ?? propio;

  useEffect(() => {
    const caja = ref.current;
    const tabla = caja?.querySelector("table");
    const region = tabla?.parentElement;
    if (!caja || !tabla || !region) return;
    const medir = () => {
      const lados = ladosConMas(region);
      for (const lado of ["izquierda", "derecha", "abajo"] as const) caja.toggleAttribute(`data-${lado}`, lados[lado]);
      const nombres = claves.split(" ");
      const celdas = [...(tabla.tHead?.rows[0]?.cells ?? [])].map((c) => ({ caja: c.getBoundingClientRect(), estilo: getComputedStyle(c) }));
      const fija = (i: number, lado: "left" | "right") => celdas[i]?.estilo.position === "sticky" && celdas[i].estilo[lado] !== "auto";
      const borde = region.getBoundingClientRect().left + region.clientLeft;
      const ultima = celdas.length - 1;
      const vista = { left: fija(0, "left") ? celdas[0].caja.right : borde, right: fija(ultima, "right") ? celdas[ultima].caja.left : borde + region.clientWidth };
      celdas.forEach((c, i) => {
        if (c.estilo.position !== "sticky" && aMedias(c.caja, vista)) caja.style.setProperty(varDeColumna(nombres[i]), "0");
        else caja.style.removeProperty(varDeColumna(nombres[i]));
      });
    };
    const observador = new ResizeObserver(medir);
    observador.observe(region);
    observador.observe(tabla);
    // Al filtrar, las columnas pueden cambiar de ancho sin que cambie el de la tabla.
    for (const celda of tabla.tHead?.rows[0]?.cells ?? []) observador.observe(celda);
    region.addEventListener("scroll", medir, { passive: true });
    return () => {
      observador.disconnect();
      region.removeEventListener("scroll", medir);
    };
  }, [ref, claves]);

  return (
    <div
      ref={ref}
      data-marco-tabla={larga ? "larga" : "corta"}
      className={`group/marco not-data-[derecha]:[--sombra-columna-fija:transparent]${larga ? "" : " [&_[role=region]]:max-h-none"}`}
    >
      <p className="mb-1 hidden justify-between gap-3 text-xs font-medium text-marca-oscura group-data-[derecha]/marco:flex group-data-[izquierda]/marco:flex">
        <span className="invisible group-data-[izquierda]/marco:visible">◂ Más columnas a la izquierda</span>
        <span className="invisible text-right group-data-[derecha]/marco:visible">Más columnas a la derecha ▸</span>
      </p>
      {children}
    </div>
  );
}
