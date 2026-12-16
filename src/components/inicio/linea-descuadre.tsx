"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { Esqueleto } from "@/components/ui/esqueleto";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { escribirParametros } from "@/lib/url/use-parametros-url";
import { useCoberturaInicio } from "./cobertura-inicio";
import { cambiosVerCobertura, cifraDescuadre, desgloseDescuadre, enlaceVerCobertura, ID_GRILLA_COBERTURA, PALABRA_DESCUADRE, resumenDescuadre } from "./vista-cobertura";

/**
 * Línea de descuadre bajo el saludo de Inicio (UX 8, §3.3): «Tienes el X% de tus líneas fuera de rangos aceptables», el desglose y «Ver
 * cobertura» (ancla a la sección de la misma página; `inline-block` + `whitespace-nowrap` para que no se parta, y su área táctil crece con un
 * pseudo-elemento, 16 + 14 + 14 = 44 px, sin estirar el renglón). Toma la lectura compartida (`useCoberturaInicio`), sin pedir nada.
 *
 * Cargando → un renglón gris (sin «%»); error o sin dato fiable (`resumenDescuadre` = `null`) → nada: el error ya lo muestra la sección.
 *
 * UX 9 §4.5 (decisión 496): «Ver cobertura» abre la grilla filtrada en Quiebre y Exceso. El `href` es la URL completa (con clic central o
 * Ctrl/Cmd abre otra pestaña ya filtrada); el clic normal no navega: escribe con `pushState` (Atrás vuelve a la grilla sin filtro), baja al
 * bloque «Cobertura por línea» (su `<h3>`, sobre las casillas de banda) y le pasa el foco. Sin `useSearchParams`: esta línea va fuera del `<Suspense>` de la página.
 */

export const ANCLA_COBERTURA = `#${ID_GRILLA_COBERTURA}`;

/** Clic normal en «Ver cobertura»: filtra la grilla sin navegar. Con tecla modificadora u otro botón, el navegador hace lo suyo. */
function verCobertura(e: MouseEvent<HTMLAnchorElement>, rol: Rol): void {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  escribirParametros(cambiosVerCobertura(rol), "push", { ancla: ID_GRILLA_COBERTURA });
  const titulo = document.getElementById(ID_GRILLA_COBERTURA);
  if (!titulo) return;
  titulo.scrollIntoView({ block: "start" });
  titulo.focus({ preventScroll: true });
}

export function LineaDescuadre({ rol }: { rol: Rol }) {
  const { datos, error } = useCoberturaInicio();
  return <LineaDescuadreVista datos={datos} error={error} rol={rol} />;
}

/** Presentacional (las pruebas la pintan sin contexto). */
export function LineaDescuadreVista({ datos, error, rol }: { datos: CoberturaApi | null; error: string | null; rol: Rol }) {
  if (datos === null) return error !== null ? null : (
      <div className="mt-2" aria-hidden="true">
        <Esqueleto className="h-5 w-full max-w-md" />
        <Esqueleto className="mt-0.5 h-4 w-full max-w-sm" />
      </div>
    );
  const r = resumenDescuadre(datos, rol);
  if (r === null) return null;
  const c = cifraDescuadre(r.pct);
  return (
    <div className="mt-2">
      <p className="text-sm text-tinta">
        {c === null ? (
          <>Ninguna de tus líneas está {PALABRA_DESCUADRE.singular}</>
        ) : (
          <>
            Tienes {c.antes}
            <strong className="num">{c.cifra}</strong> de tus líneas <strong>{PALABRA_DESCUADRE.plural}</strong>
          </>
        )}
      </p>
      <p className="mt-0.5 text-xs text-tinta-suave">
        <span className="num">{desgloseDescuadre(r)}</span> ·{" "}
        <Link
          href={enlaceVerCobertura(rol)}
          prefetch={false}
          onClick={(e) => verCobertura(e, rol)}
          className="relative inline-block whitespace-nowrap min-h-6 leading-6 font-medium text-marca-oscura underline underline-offset-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:after:absolute tactil:after:inset-x-0 tactil:after:-inset-y-3.5 tactil:after:content-['']"
        >
          Ver cobertura
        </Link>
      </p>
    </div>
  );
}
