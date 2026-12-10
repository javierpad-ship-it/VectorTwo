"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { mensajeError, formatearNumero } from "@/lib/formato";
import type { ProyeccionApi } from "@/lib/proyeccion/tipos-api";
import type { FotoApi, ListaFotosApi, ProyeccionVivaApi, TipoFotoApi } from "@/lib/proyeccion/tipos-viva";
import { conSigno, deltaFrenteALaViva, etiquetaTipoFoto, mesCorto, NOTA_CERRADA_ANTERIOR, quienTomoFoto, totalesPorAnio } from "@/lib/proyeccion/viva-vista";
import { Alert } from "@/components/ui/alert";
import { Button, clasesBoton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { EnlaceFila } from "@/components/ui/enlace-fila";
import { useLectura } from "../use-proyeccion";
import { formatearMomento } from "../vista";
import { urlCompararConViva, urlCompararDosFotos } from "./comparar/comparar-vista";

type Filtro = "todas" | TipoFotoApi;

const FILTROS: ChipItem<Filtro>[] = [
  { id: "todas", label: "Todas" },
  { id: "mensual", label: "Mensual" },
  { id: "manual", label: "Guardada a mano" },
  { id: "aprobacion", label: "Aprobación de dirección" },
  { id: "cierre_anio", label: "Cierre de año" },
];

const urlFotos = (f: Filtro, cursor?: string) => {
  const q = new URLSearchParams();
  if (f !== "todas") q.set("motivo", f);
  if (cursor) q.set("cursor", cursor);
  const s = q.toString();
  return s ? `/api/proyeccion/fotos?${s}` : "/api/proyeccion/fotos";
};

/**
 * Pantalla /planificacion/proyeccion/fotos (07k §4.2). Las fotos de la proyección viva, de la más nueva a la más vieja: nombre, tipo (los cuatro que
 * se ven), mes de referencia, datos hasta, quién la tomó («Automática» en las mensuales), totales por año y Δ frente a la viva. «Abrir» la lleva
 * a Proyección en solo lectura. Al pie, plegado, el «Archivo anterior» (archivadas y cerradas de antes de 07k). E2a (§12.5.5): por foto y en el
 * archivo, «Comparar con la viva» (si tienen un año en común); una casilla por foto y «Comparar dos fotos» (activo con exactamente dos marcadas;
 * A = la más vieja). Una foto no se edita, no se renombra ni se elimina (fuera de alcance).
 */
export function FotosPanel() {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const url = urlFotos(filtro);
  const lista = useLectura<ListaFotosApi>(url);
  const viva = useLectura<ProyeccionVivaApi>("/api/proyeccion/viva");
  // Las páginas siguientes, del filtro con que se pidieron (cambiar el filtro las descarta sin tocar el estado en un efecto).
  const [mas, setMas] = useState<{ url: string; fotos: FotoApi[]; siguiente: string | null } | null>(null);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);

  const masDeEste = mas?.url === url ? mas : null;
  const fotos = useMemo(() => [...(lista.datos?.fotos ?? []), ...(masDeEste?.fotos ?? [])], [lista.datos, masDeEste]);
  const siguiente = masDeEste ? masDeEste.siguiente : (lista.datos?.siguiente ?? null);
  const totalesViva = useMemo(() => (viva.datos ? totalesPorAnio(viva.datos.resumen) : null), [viva.datos]);
  const sinViva = viva.codigo === "sin_viva";
  // Las fotos marcadas para «Comparar dos fotos» (se conservan al cambiar el filtro: se puede marcar una mensual y una guardada a mano).
  const [marcadas, setMarcadas] = useState<FotoApi[]>([]);
  const urlDosFotos = urlCompararDosFotos(marcadas);
  const alternar = (f: FotoApi, v: boolean) => setMarcadas((m) => (v ? [...m.filter((x) => x.id !== f.id), f] : m.filter((x) => x.id !== f.id)));

  async function verMas() {
    if (!siguiente) return;
    setCargandoMas(true);
    setErrorMas(null);
    try {
      const r = await api.get<ListaFotosApi>(urlFotos(filtro, siguiente));
      setMas({ url, fotos: [...(masDeEste?.fotos ?? []), ...r.fotos], siguiente: r.siguiente });
    } catch (e) {
      setErrorMas(mensajeError(e));
    } finally {
      setCargandoMas(false);
    }
  }

  const columnas: Columna<FotoApi>[] = [
    {
      clave: "nombre",
      titulo: "Nombre",
      fija: true,
      render: (f) => (
        <div className="flex min-w-44 items-start gap-2">
          <span className="pt-0.5">
            <Checkbox checked={marcadas.some((m) => m.id === f.id)} onChange={(v) => alternar(f, v)} label={`Marcar ${f.nombre} para comparar`} />
          </span>
          <div>
            <p className="font-medium text-tinta">{f.nombre}</p>
            {f.motivo_db === "cerrada_anterior" && <p className="text-xs text-tinta-suave">{NOTA_CERRADA_ANTERIOR}</p>}
            {f.nota && <p className="text-xs text-tinta-suave">{f.nota}</p>}
          </div>
        </div>
      ),
    },
    { clave: "tipo", titulo: "Tipo", render: (f) => etiquetaTipoFoto(f.motivo_db) ?? f.motivo },
    { clave: "referencia", titulo: "Mes de referencia", render: (f) => (f.meses_referencia.length > 0 ? f.meses_referencia.map(mesCorto).join(", ") : "—") },
    { clave: "hasta", titulo: "Datos hasta", render: (f) => mesCorto(f.hasta_periodo) },
    { clave: "tomada", titulo: "Tomada", render: (f) => <span className="whitespace-nowrap">{quienTomoFoto(f, formatearMomento)}</span> },
    {
      clave: "totales",
      titulo: "Total por año",
      className: "text-right",
      render: (f) => (
        <ul className="space-y-0.5 whitespace-nowrap font-mono tabular-nums">
          {f.totales.map((t) => (
            <li key={t.anio}>
              <span className="font-sans text-xs text-tinta-suave">{t.anio}</span> {formatearNumero(Math.round(t.total))}
            </li>
          ))}
        </ul>
      ),
    },
    {
      clave: "delta",
      titulo: "Δ frente a la viva",
      className: "text-right",
      render: (f) => {
        const d = deltaFrenteALaViva(f, totalesViva);
        if (d.size === 0) return <span className="text-tinta-suave">—</span>;
        return (
          <ul className="space-y-0.5 whitespace-nowrap font-mono tabular-nums" title="Viva menos foto: lo que cambió la viva desde esta foto">
            {[...d.entries()].map(([anio, delta]) => (
              <li key={anio}>
                <span className="font-sans text-xs text-tinta-suave">{anio}</span> {conSigno(delta)}
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      clave: "abrir",
      titulo: "Acciones",
      render: (f) => {
        const comparar = urlCompararConViva(f, viva.datos);
        return (
          <div className="flex flex-wrap gap-2">
            <EnlaceFila href={`/planificacion/proyeccion?foto=${encodeURIComponent(f.id)}`} className={clasesBoton({ variante: "secundario", tamano: "sm" })} aria-label={`Abrir ${f.nombre} en solo lectura`}>
              Abrir
            </EnlaceFila>
            {comparar && (
              <EnlaceFila href={comparar} className={clasesBoton({ variante: "secundario", tamano: "sm", className: "whitespace-nowrap" })}>
                Comparar con la viva<span className="sr-only">: {f.nombre}</span>
              </EnlaceFila>
            )}
          </div>
        );
      },
    },
  ];

  const columnasArchivo: Columna<ProyeccionApi>[] = [
    { clave: "nombre", titulo: "Nombre", fija: true, render: (p) => <span className="font-medium text-tinta">{p.nombre}</span> },
    { clave: "estado", titulo: "Estado", render: (p) => (p.estado === "cerrada" ? "Cerrada" : "Archivada") },
    { clave: "anios", titulo: "Años", render: (p) => `${p.anio_en_curso}–${p.anio_siguiente}` },
    { clave: "hasta", titulo: "Datos hasta", render: (p) => mesCorto(p.hasta_periodo) },
    { clave: "cerrada", titulo: "Cerrada", render: (p) => (p.cerrada_at ? `${formatearMomento(p.cerrada_at)}${p.cerrada_por_nombre ? ` · ${p.cerrada_por_nombre}` : ""}` : "—") },
    {
      clave: "abrir",
      titulo: "Acciones",
      render: (p) => {
        const comparar = urlCompararConViva(p, viva.datos);
        return (
          <div className="flex flex-wrap gap-2">
            <EnlaceFila href={`/planificacion/proyeccion?proyeccion=${encodeURIComponent(p.id)}`} className={clasesBoton({ variante: "secundario", tamano: "sm" })} aria-label={`Abrir ${p.nombre} en solo lectura`}>
              Abrir
            </EnlaceFila>
            {comparar && (
              <EnlaceFila href={comparar} className={clasesBoton({ variante: "secundario", tamano: "sm", className: "whitespace-nowrap" })}>
                Comparar con la viva<span className="sr-only">: {p.nombre}</span>
              </EnlaceFila>
            )}
          </div>
        );
      },
    },
  ];

  const archivadas = lista.datos?.archivadas ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Fotos de la proyección</h1>
          <p className="mt-1 text-sm text-tinta-suave">
            Copias de solo lectura de la proyección viva: una por mes publicado (si nada cambió se reutiliza la anterior), las que guardas a mano, las de cada aprobación de dirección y las de cierre de año. No
            cambian nunca y Compras no las lee: sirven para conservar un momento y comparar.
          </p>
        </div>
        <EnlaceBoton href="/planificacion/proyeccion" variante="secundario">
          Volver a Proyección
        </EnlaceBoton>
      </div>

      {viva.error && !sinViva && (
        <Alert tono="aviso" onReintentar={() => void viva.recargar()}>
          No se pudo leer la proyección viva, así que no se muestra la Δ frente a ella: {viva.error}
        </Alert>
      )}
      {sinViva && <Alert tono="info">Todavía no hay proyección viva: el paso a la proyección viva no se hizo. Abajo está el archivo de proyecciones de antes.</Alert>}
      {lista.error && (
        <Alert onCerrar={() => lista.setError(null)} onReintentar={() => void lista.recargar()} reintentando={lista.cargando}>
          No se pudieron leer las fotos: {lista.error}
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Chips items={FILTROS} activo={filtro} onCambiar={setFiltro} etiqueta="Filtrar por tipo de foto" />
        <BarraDosFotos marcadas={marcadas} url={urlDosFotos} onLimpiar={() => setMarcadas([])} />
      </div>

      {lista.cargando && !lista.datos && <p className="py-8 text-center text-sm text-tinta-suave">Cargando las fotos…</p>}
      {lista.datos && fotos.length === 0 && (
        <EmptyState
          titulo={filtro === "todas" ? "Todavía no hay fotos" : "No hay fotos de este tipo"}
          detalle="La primera foto mensual se toma sola al publicar un mes en Venta y stock; también puedes guardar una desde Proyección."
        />
      )}
      {fotos.length > 0 && <DataTable columnas={columnas} filas={fotos} claveFila={(f) => f.id} etiqueta="Fotos de la proyección" />}
      {errorMas && (
        <Alert onCerrar={() => setErrorMas(null)} onReintentar={() => void verMas()} reintentando={cargandoMas}>
          No se pudieron leer más fotos: {errorMas}
        </Alert>
      )}
      {siguiente && (
        <div className="flex justify-center">
          <Button variante="secundario" disabled={cargandoMas} onClick={() => void verMas()}>
            {cargandoMas ? "Cargando…" : "Ver más fotos"}
          </Button>
        </div>
      )}

      {archivadas.length > 0 && (
        <details className="rounded-xl border border-borde bg-superficie px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-tinta tactil:min-h-11 tactil:py-2.5">Archivo anterior ({archivadas.length})</summary>
          <p className="mt-2 text-xs text-tinta-suave">Proyecciones cerradas y archivadas de antes de la proyección viva. Se abren en solo lectura.</p>
          <div className="mt-3">
            <DataTable columnas={columnasArchivo} filas={archivadas} claveFila={(p) => p.id} etiqueta="Archivo anterior" />
          </div>
        </details>
      )}
    </div>
  );
}

/** «Comparar dos fotos» (§12.5.5): activo con exactamente dos marcadas (A = la más vieja); dice cuántas hay marcadas y deja desmarcarlas. */
export function BarraDosFotos({ marcadas, url, onLimpiar }: { marcadas: readonly Pick<FotoApi, "id">[]; url: string | null; onLimpiar: () => void }) {
  const n = marcadas.length;
  const texto = n === 0 ? "Marca dos fotos para compararlas." : n === 1 ? "1 foto marcada: marca otra." : n === 2 ? "2 fotos marcadas." : `${n} fotos marcadas: deja solo dos.`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-tinta-suave" role="status">
        {texto}
      </span>
      {n > 0 && (
        <Button variante="fantasma" tamano="sm" onClick={onLimpiar}>
          Desmarcar
        </Button>
      )}
      {url ? (
        <EnlaceBoton href={url} variante="secundario" tamano="sm">
          Comparar dos fotos
        </EnlaceBoton>
      ) : (
        <Button variante="secundario" tamano="sm" disabled>
          Comparar dos fotos
        </Button>
      )}
    </div>
  );
}
