"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { instantePantalla, mensajeError } from "@/lib/formato";
import { describirEvento, NOMBRE_ACCION } from "@/lib/usuarios/eventos";
import type { HistorialUsuariosApi, ObjetivoHistorial, UsuarioEventoApi } from "@/lib/usuarios/tipos-api";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Select } from "@/components/ui/form";
import { TarjetasDeColumnas } from "@/components/ui/tarjetas-columnas";
import {
  ACCIONES_FILTRO,
  FILTROS_HISTORIAL_VACIOS,
  TEXTO_HISTORIAL_SIN_COINCIDENCIAS,
  TEXTO_HISTORIAL_VACIO,
  accionDeFiltro,
  aQuienDelEvento,
  hayFiltrosHistorial,
  opcionesUsuarioHistorial,
  quienDelEvento,
  unirPagina,
  urlHistorial,
  type FiltrosHistorial,
} from "./vista-historial";

/** Las cuatro columnas del Historial (§4.3). Exportadas para la vista pura de las pruebas. */
export const COLUMNAS_HISTORIAL: Columna<UsuarioEventoApi>[] = [
  { clave: "cuando", titulo: "Cuándo", className: "whitespace-nowrap", render: (e) => instantePantalla(e.created_at) },
  {
    clave: "quien",
    titulo: "Quién",
    render: (e) => {
      const q = quienDelEvento(e);
      return (
        <div>
          <div className="font-medium">{q.nombre}</div>
          <div className="text-xs text-tinta-suave">{q.rol}</div>
        </div>
      );
    },
  },
  { clave: "a_quien", titulo: "A quién", render: (e) => <span className="break-words">{aQuienDelEvento(e)}</span> },
  { clave: "que", titulo: "Qué", render: (e) => describirEvento(e) },
];

type Pagina = { eventos: UsuarioEventoApi[]; siguiente: string | null; cargando: boolean; error: string | null };

/**
 * SEG 1 (§4.3, decisión 509): la pestaña «Historial» de Usuarios, solo para el admin (la API responde 403 a los demás). Filtros «Usuario» (los
 * perfiles de hoy más los del historial, con «(eliminado)») y «Acción», la tabla (tarjetas en el celular) y «Mostrar más» con el cursor
 * `siguiente`. Nunca muestra una contraseña: la API solo trae correo, nombre, rol y estado.
 */
export function HistorialUsuarios({ perfiles }: { perfiles: readonly { id: string; email: string }[] }) {
  const [filtros, setFiltros] = useState<FiltrosHistorial>(FILTROS_HISTORIAL_VACIOS);
  const [version, setVersion] = useState(0);
  const [pagina, setPagina] = useState<Pagina>({ eventos: [], siguiente: null, cargando: true, error: null });
  /** Los usuarios del historial (llegan con la primera página): se conservan al filtrar, para que el filtro no se vacíe. */
  const [objetivos, setObjetivos] = useState<ObjetivoHistorial[] | null>(null);
  const [masCargando, setMasCargando] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);

  const url = urlHistorial(filtros);
  /** La URL de la primera página vigente: una página de «Mostrar más» que llega después de cambiar los filtros se descarta. */
  const urlVigente = useRef(url);
  useEffect(() => {
    urlVigente.current = url;
  }, [url]);

  // El estado solo se toca dentro de la promesa (reglas de hooks de React 19); «cargando» lo pone quien cambia los filtros o recarga.
  useEffect(() => {
    let vigente = true;
    api
      .get<HistorialUsuariosApi>(url)
      .then((d) => {
        if (!vigente) return;
        setPagina({ eventos: d.eventos, siguiente: d.siguiente, cargando: false, error: null });
        if (d.objetivos) setObjetivos(d.objetivos);
      })
      .catch((e: unknown) => {
        if (vigente) setPagina({ eventos: [], siguiente: null, cargando: false, error: mensajeError(e) });
      });
    return () => {
      vigente = false;
    };
  }, [url, version]);

  function cambiarFiltros(f: FiltrosHistorial) {
    setFiltros(f);
    setPagina((p) => ({ ...p, cargando: true, error: null }));
    setErrorMas(null);
  }

  function recargar() {
    setVersion((v) => v + 1);
    setPagina((p) => ({ ...p, cargando: true, error: null }));
    setErrorMas(null);
  }

  async function mostrarMas() {
    if (!pagina.siguiente || masCargando) return;
    const base = url;
    setMasCargando(true);
    setErrorMas(null);
    try {
      const d = await api.get<HistorialUsuariosApi>(urlHistorial(filtros, pagina.siguiente));
      if (urlVigente.current !== base) return;
      setPagina((p) => ({ ...p, eventos: unirPagina(p.eventos, d.eventos), siguiente: d.siguiente }));
    } catch (e) {
      // 404: el punto del historial ya no está («vuelve a cargar»); se ofrece volver a cargar desde el principio.
      if (urlVigente.current === base) setErrorMas(mensajeError(e));
    } finally {
      setMasCargando(false);
    }
  }

  const opciones = opcionesUsuarioHistorial(perfiles, objetivos);
  const conFiltros = hayFiltrosHistorial(filtros);
  const vacio = conFiltros ? TEXTO_HISTORIAL_SIN_COINCIDENCIAS : TEXTO_HISTORIAL_VACIO;

  return (
    <Card titulo="Historial de cambios" descripcion="Quién creó, cambió o eliminó usuarios, y cuándo (hora de Lima). Nunca se registran contraseñas.">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Usuario" className="w-full sm:w-72">
            <Select value={filtros.objetivo} onChange={(e) => cambiarFiltros({ ...filtros, objetivo: e.target.value })}>
              <option value="">Todos</option>
              {opciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.texto}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Acción" className="w-full sm:w-64">
            <Select value={filtros.accion} onChange={(e) => cambiarFiltros({ ...filtros, accion: accionDeFiltro(e.target.value) })}>
              <option value="">Todas</option>
              {ACCIONES_FILTRO.map((a) => (
                <option key={a} value={a}>
                  {NOMBRE_ACCION[a]}
                </option>
              ))}
            </Select>
          </Field>
          {conFiltros && (
            <Button variante="secundario" onClick={() => cambiarFiltros(FILTROS_HISTORIAL_VACIOS)}>
              Quitar filtros
            </Button>
          )}
        </div>

        {pagina.error && (
          <Alert onReintentar={recargar} reintentando={pagina.cargando}>
            {pagina.error}
          </Alert>
        )}

        {pagina.cargando ? (
          <DataTable etiqueta="Historial de usuarios" columnas={COLUMNAS_HISTORIAL} filas={[]} claveFila={(e) => e.id} cargando />
        ) : pagina.eventos.length === 0 ? (
          !pagina.error && <p className="text-sm text-tinta-suave">{vacio}</p>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable etiqueta="Historial de usuarios" columnas={COLUMNAS_HISTORIAL} filas={pagina.eventos} claveFila={(e) => e.id} vacio={vacio} />
            </div>
            <TarjetasDeColumnas
              className="space-y-2 md:hidden"
              etiqueta="Historial de usuarios"
              columnas={COLUMNAS_HISTORIAL}
              filas={pagina.eventos}
              claveFila={(e) => e.id}
              primero={["cuando", "que"]}
              ancho={{ que: 2, quien: 3, a_quien: 3 }}
            />
          </>
        )}

        {errorMas && (
          <Alert onCerrar={() => setErrorMas(null)} onReintentar={recargar}>
            {errorMas}
          </Alert>
        )}

        {!pagina.cargando && pagina.siguiente && (
          <div>
            <Button variante="secundario" onClick={() => void mostrarMas()} disabled={masCargando}>
              {masCargando ? "Cargando…" : "Mostrar más"}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
