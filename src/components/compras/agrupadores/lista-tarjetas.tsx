"use client";

import { useState, type ReactNode } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import type { EmbarqueApi, SinEmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import { fechaLima } from "../formato";
import { LeyendaColorMes, TarjetaEmbarque, TarjetaSinEmbarque } from "./tarjeta-embarque";
import { posicionSinEmbarque } from "./vista-tarjetas";
import { EsqueletoTarjetas } from "@/components/ui/esqueleto";

/**
 * La pestaña Embarques en tarjetas (ficha 08f §5.1; sustituye la tabla de 18 columnas): una columna en el celular, dos en `md` y tres en `xl`,
 * sin scroll horizontal. El orden es el de la API (con pendiente por primer mes, después sin pendiente y los cancelados al final); la tarjeta
 * «Sin embarque», si se muestra, va al final de los que tienen pendiente. UX 12: cada tarjeta lleva el color del mes en que entra al stock y
 * una línea sobre la rejilla lo explica (`LeyendaColorMes`).
 */
export function ListaTarjetas({
  embarques,
  enlace,
  sinEmbarque = null,
  hrefSinEmbarque,
  mes = null,
  cargando = false,
  vacio,
  hoy: hoyDado,
  hrefVencido = null,
  porCerrarSinEmbarque = null,
  onMoverOPartir = null,
}: {
  embarques: readonly EmbarqueApi[];
  enlace: (e: EmbarqueApi) => string;
  /** El resumen «Sin embarque» si corresponde mostrarlo (`null` = no se muestra). */
  sinEmbarque?: SinEmbarqueApi | null;
  hrefSinEmbarque: string;
  /** Mes de ingreso elegido (la tarjeta «Sin embarque» muestra la cifra de ese mes). */
  mes?: string | null;
  cargando?: boolean;
  /** El texto de vacío (depende del chip activo). */
  vacio: { titulo: string; detalle?: string };
  /** Hoy en Lima (`aaaa-mm-dd`); solo lo fija una prueba. */
  hoy?: string;
  /** 08e: a dónde lleva la insignia «Ingreso vencido» (la pestaña «Por cerrar»); `null` = no es enlace. */
  hrefVencido?: string | null;
  /** 08e: la línea «… con ingreso vencido · Por cerrar» de la tarjeta «Sin embarque». */
  porCerrarSinEmbarque?: { texto: string; href: string } | null;
  /** 08m: «Mover o partir…» en cada tarjeta que lo admite (`null` = sin botón). La tarjeta «Sin embarque» nunca lo lleva. */
  onMoverOPartir?: ((e: EmbarqueApi) => void) | null;
}) {
  const [hoyPropio] = useState(() => fechaLima());
  const hoy = hoyDado ?? hoyPropio;
  if (cargando) return <EsqueletoTarjetas variante="rejilla" cantidad={6} etiqueta="Cargando los embarques…" />;
  if (embarques.length === 0 && !sinEmbarque) return <EmptyState titulo={vacio.titulo} detalle={vacio.detalle} />;

  const corte = sinEmbarque ? posicionSinEmbarque(embarques) : embarques.length;
  const items: ReactNode[] = embarques.map((e) => (
    <li key={e.id} className="min-w-0">
      <TarjetaEmbarque embarque={e} href={enlace(e)} hoy={hoy} hrefVencido={hrefVencido} onMoverOPartir={onMoverOPartir ? () => onMoverOPartir(e) : null} />
    </li>
  ));
  if (sinEmbarque)
    items.splice(
      corte,
      0,
      <li key="sin-embarque" className="min-w-0">
        <TarjetaSinEmbarque sinEmbarque={sinEmbarque} href={hrefSinEmbarque} mes={mes} porCerrar={porCerrarSinEmbarque} />
      </li>,
    );
  return (
    <div className="space-y-2">
      {/* Los títulos de las tarjetas son h3: este h2 (solo para lectores de pantalla) completa el orden de encabezados bajo el h1 de la página. */}
      <h2 className="sr-only">Tarjetas de embarques</h2>
      {embarques.length > 0 && <LeyendaColorMes />}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Embarques">
        {items}
      </ul>
    </div>
  );
}
