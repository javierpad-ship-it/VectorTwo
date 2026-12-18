"use client";

import { useId } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { CorreccionDescartadaApi, FilaOmitidaCompra, PorCorregirApi } from "@/lib/compras/tipos-api";
import { formatearNumero } from "@/lib/formato";
import type { ContextoCorrector } from "./corrector-comun";
import { CorrectorEmbarque } from "./corrector-embarque";
import { CorrectorGml } from "./corrector-gml";
import { CorrectorLlegada } from "./corrector-llegada";
import { CorrectorMarca } from "./corrector-marca";
import { CorrectorViaje } from "./corrector-viaje";
import { CorrectorEntregas } from "./editor-entregas";
import { MOTIVOS_PROVEEDOR_POR_RESOLVER } from "./vista-importar";
import {
  admiteSoloEstaFila,
  alcanceGrupo,
  esPorFila,
  gruposEnTarjeta,
  grupoSoloFila,
  textoCorreccionHecha,
  tituloGrupo,
  TEXTO_BOTON_CORREGIR,
  type CorreccionPantalla,
} from "./vista-correcciones";

/** Atributo de lo enfocable de cada grupo (el encabezado de la tarjeta o el primer botón de la fila en la tabla): adonde va el foco al volver. */
export const ATRIBUTO_FOCO_GRUPO = "data-foco-grupo";
/** `id` del bloque «Por corregir» (el foco va a su encabezado si ya no queda ninguna tarjeta). */
export const ID_BLOQUE_POR_CORREGIR = "importar-por-corregir";
export const TEXTO_NADA_POR_CORREGIR = "No queda nada por corregir aquí.";
export const TEXTO_CORRIGELO_EN_ARCHIVO = "Corrígelo en el archivo";
export const TEXTO_SE_RESUELVE_PROVEEDOR = "Se resuelve en «Proveedores por resolver».";

/** La clave de foco de una fila de la tabla. */
export const claveFocoFila = (fila: number): string => `fila:${fila}`;

/** Lo que la pantalla abre: el grupo (de lote, o de una sola fila con «Corregir solo esta fila») y desde dónde. */
export type Apertura = { grupo: PorCorregirApi; foco: string };

/** «Se corrige junto con 29 filas más». */
export const textoJuntoCon = (otras: number): string => `Se corrige junto con ${otras === 1 ? "1 fila más" : `${formatearNumero(otras)} filas más`}`;

/**
 * Abre el corrector del campo del grupo (ficha 08n §4.3). Las correcciones que guarda llevan el grupo (para [Cambiar] cuando ya no aparezca en
 * la vista previa).
 */
export function CorrectorDeGrupo({ grupo, ctx, onCerrar }: { grupo: PorCorregirApi; ctx: ContextoCorrector; onCerrar: () => void }) {
  const omitida = esPorFila(grupo.donde) ? ctx.omitidas.find((o) => o.fila === (grupo.donde as { fila: number }).fila) : undefined;
  const alcance = alcanceGrupo(grupo, omitida);
  const conGrupo = (lista: CorreccionPantalla | readonly CorreccionPantalla[]) => (Array.isArray(lista) ? lista : [lista as CorreccionPantalla]).map((c) => (c.clave === grupo.clave ? { ...c, grupo } : c));
  const ctxGrupo: ContextoCorrector = { ...ctx, onCorregir: (l) => ctx.onCorregir(conGrupo(l)), onMaestroCreado: (l) => ctx.onMaestroCreado(l ? conGrupo(l) : undefined) };
  switch (grupo.campo) {
    case "marca":
      return <CorrectorMarca grupo={grupo} alcance={alcance} ctx={ctxGrupo} onCerrar={onCerrar} />;
    case "gml":
      return <CorrectorGml grupo={grupo} alcance={alcance} ctx={ctxGrupo} onCerrar={onCerrar} />;
    case "llegada":
      return <CorrectorLlegada grupo={grupo} alcance={alcance} ctx={ctxGrupo} onCerrar={onCerrar} />;
    case "entregas":
      return <CorrectorEntregas grupo={grupo} alcance={alcance} ctx={ctxGrupo} onCerrar={onCerrar} />;
    case "viaje":
      return <CorrectorViaje grupo={grupo} alcance={alcance} ctx={ctxGrupo} onCerrar={onCerrar} />;
    case "embarque":
      return <CorrectorEmbarque grupo={grupo} alcance={alcance} ctx={ctxGrupo} onCerrar={onCerrar} />;
  }
}

/**
 * «Por corregir» (ficha 08n §4.2 y §4.4): una tarjeta por cada grupo de dos o más filas (primero los de más filas), en tono aviso, con su botón
 * de 44 px; debajo, las correcciones hechas («Se usará BRISSA (VALOR) · 30 filas») con [Cambiar] y [Quitar corrección], y las que el servidor
 * descartó porque ya no valían. Sin tarjetas pendientes pero con correcciones: «No queda nada por corregir aquí.».
 */
export function PorCorregirImportacion({
  porCorregir,
  correcciones,
  descartadas,
  ocupado,
  onAbrir,
  onQuitar,
}: {
  porCorregir: readonly PorCorregirApi[];
  correcciones: readonly CorreccionPantalla[];
  descartadas: readonly CorreccionDescartadaApi[];
  ocupado: boolean;
  onAbrir: (a: Apertura) => void;
  onQuitar: (clave: string, foco: string) => void;
}) {
  const idTitulo = useId();
  const tarjetas = gruposEnTarjeta(porCorregir);
  const porClave = new Map(porCorregir.map((g) => [g.clave, g]));
  if (tarjetas.length === 0 && correcciones.length === 0 && descartadas.length === 0) return null;
  return (
    <section id={ID_BLOQUE_POR_CORREGIR} aria-labelledby={idTitulo} className="space-y-3 rounded-lg border border-borde p-3">
      <h3 id={idTitulo} tabIndex={-1} {...{ [ATRIBUTO_FOCO_GRUPO]: "bloque" }} className="text-sm font-semibold outline-none">
        Por corregir{tarjetas.length > 0 ? ` (${formatearNumero(tarjetas.length)})` : ""}
      </h3>
      {tarjetas.length > 0 ? (
        <Alert tono="aviso">Estas filas tienen el mismo problema: se corrige una vez para todas, sin volver a Excel. La previsualización se rehace sola.</Alert>
      ) : (
        <Alert tono="exito">{TEXTO_NADA_POR_CORREGIR}</Alert>
      )}
      {descartadas.length > 0 && (
        <Alert tono="alerta">
          {descartadas.map((d) => (
            <span key={d.clave} className="block">
              {d.detalle}
            </span>
          ))}
        </Alert>
      )}
      {tarjetas.length > 0 && (
        <ul className="space-y-3" aria-label="Grupos por corregir">
          {tarjetas.map((g) => (
            <li key={g.clave} className="space-y-2 rounded-md border border-aviso/40 border-l-4 border-l-aviso bg-aviso-suave px-3 py-3">
              <h4 tabIndex={-1} {...{ [ATRIBUTO_FOCO_GRUPO]: g.clave }} className="break-words text-sm font-semibold text-tinta outline-none">
                {tituloGrupo(g)}
              </h4>
              {g.detalle && <p className="text-xs text-tinta-suave">{g.detalle}</p>}
              <Button className="w-full min-h-11 sm:w-auto" disabled={ocupado} onClick={() => onAbrir({ grupo: g, foco: g.clave })}>
                {TEXTO_BOTON_CORREGIR[g.campo]}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {correcciones.length > 0 && (
        <details className="group" open={correcciones.length <= 10}>
          <summary className="cursor-pointer text-sm font-medium text-tinta">
            Correcciones hechas ({formatearNumero(correcciones.length)})
          </summary>
          <ul className="mt-2 space-y-2" aria-label="Correcciones hechas">
            {correcciones.map((c) => {
              const grupo = porClave.get(c.clave) ?? c.grupo;
              return (
                <li key={c.clave} className="flex flex-col gap-2 rounded-md border border-borde bg-neutro-suave px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0 break-words">
                    {c.antes}: {textoCorreccionHecha(c)}
                  </span>
                  <span className="flex flex-col gap-2 sm:flex-row">
                    {grupo && (
                      <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => onAbrir({ grupo, foco: c.clave })} aria-label={`Cambiar la corrección de ${c.antes}`}>
                        Cambiar
                      </Button>
                    )}
                    <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => onQuitar(c.clave, c.clave)} aria-label={`Quitar la corrección de ${c.antes}`}>
                      Quitar corrección
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

/**
 * La celda «Corregir» de «Filas con errores» (ficha 08n §4.2): un botón por familia corregible de la fila (su motivo y `tambien`), hasta cuatro;
 * si el grupo es de varias filas, «Se corrige junto con N filas más» y, en marca y GML, «Corregir solo esta fila»; con una corrección hecha,
 * «Corregida: BRISSA» y [Cambiar]. Sin nada corregible aquí: «Corrígelo en el archivo». Las de proveedor remiten a su bloque.
 */
export function CeldaCorregir({
  fila,
  grupos,
  hechas,
  ocupado,
  onAbrir,
}: {
  fila: FilaOmitidaCompra;
  grupos: readonly PorCorregirApi[];
  hechas: readonly CorreccionPantalla[];
  ocupado: boolean;
  onAbrir: (a: Apertura) => void;
}) {
  const foco = claveFocoFila(fila.fila);
  const deProveedor = MOTIVOS_PROVEEDOR_POR_RESOLVER.has(fila.motivo);
  const claves = new Set(grupos.map((g) => g.clave));
  const hechasSueltas = hechas.filter((c) => !claves.has(c.clave));
  if (grupos.length === 0 && hechasSueltas.length === 0) {
    return <span className="text-xs text-tinta-suave">{deProveedor ? TEXTO_SE_RESUELVE_PROVEEDOR : TEXTO_CORRIGELO_EN_ARCHIVO}</span>;
  }
  // El primer botón de la celda es el destino del foco de esta fila.
  const indiceSuelta = grupos.length > 0 ? -1 : hechasSueltas.findIndex((c) => c.grupo !== undefined);
  const marcaFoco = (esPrimero: boolean) => (esPrimero ? { [ATRIBUTO_FOCO_GRUPO]: foco } : {});
  return (
    <span className="flex flex-col items-stretch gap-2 sm:items-start">
      {deProveedor && <span className="text-xs text-tinta-suave">{TEXTO_SE_RESUELVE_PROVEEDOR}</span>}
      {grupos.slice(0, 4).map((g, i) => {
        const hecha = hechas.find((c) => c.clave === g.clave);
        const otras = g.filas.length - 1;
        return (
          <span key={g.clave} className="flex flex-col gap-1">
            {hecha && <span className="text-xs">Corregida: {hecha.texto}</span>}
            <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => onAbrir({ grupo: g, foco })} {...marcaFoco(i === 0)}>
              {hecha ? "Cambiar" : TEXTO_BOTON_CORREGIR[g.campo]}
            </Button>
            {otras > 0 && <span className="text-[11px] text-tinta-suave">{textoJuntoCon(otras)}</span>}
            {otras > 0 && admiteSoloEstaFila(g.campo) && (
              <button type="button" className="self-start text-[11px] font-medium text-marca underline underline-offset-2 tactil:min-h-11" disabled={ocupado} onClick={() => onAbrir({ grupo: grupoSoloFila(g, fila), foco })}>
                Corregir solo esta fila
              </button>
            )}
          </span>
        );
      })}
      {hechasSueltas.map((c, i) => (
        <span key={c.clave} className="flex flex-col gap-1">
          <span className="text-xs">Corregida: {c.texto}</span>
          {c.grupo && (
            <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" disabled={ocupado} onClick={() => c.grupo && onAbrir({ grupo: c.grupo, foco })} {...marcaFoco(i === indiceSuelta)}>
              Cambiar
            </Button>
          )}
        </span>
      ))}
    </span>
  );
}
