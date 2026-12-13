"use client";

import Link from "next/link";
import { Esqueleto } from "@/components/ui/esqueleto";
import type { Rol } from "@/lib/auth/roles";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { useCoberturaInicio } from "./cobertura-inicio";
import { cifraDescuadre, desgloseDescuadre, PALABRA_DESCUADRE, resumenDescuadre } from "./vista-cobertura";

/**
 * Línea de descuadre bajo el saludo de Inicio (UX 8, §3.3): «Tienes el X% de tus líneas fuera de rangos aceptables», el desglose y «Ver
 * cobertura» (ancla a la sección de la misma página; `inline-block` + `whitespace-nowrap` para que no se parta, y su área táctil crece con un
 * pseudo-elemento, 16 + 14 + 14 = 44 px, sin estirar el renglón). Toma la lectura compartida (`useCoberturaInicio`), sin pedir nada.
 *
 * Cargando → un renglón gris (sin «%»); error o sin dato fiable (`resumenDescuadre` = `null`) → nada: el error ya lo muestra la sección.
 */

export const ANCLA_COBERTURA = "#titulo-cobertura";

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
          href={ANCLA_COBERTURA}
          className="relative inline-block whitespace-nowrap font-medium text-marca-oscura underline underline-offset-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:after:absolute tactil:after:inset-x-0 tactil:after:-inset-y-3.5 tactil:after:content-['']"
        >
          Ver cobertura
        </Link>
      </p>
    </div>
  );
}
