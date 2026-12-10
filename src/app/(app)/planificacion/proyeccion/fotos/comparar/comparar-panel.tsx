"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { porcentaje, unidades, unidadesConSigno } from "@/components/direccion/formato";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { Card } from "@/components/ui/card";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Select } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import type { SerieGrafico } from "@/lib/curvas/grafico";
import { api } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import { CLAVE_FUERA } from "@/lib/proyeccion/comparar";
import { ETIQUETA_NIVEL_COMPARAR, hojaComparar, nombreArchivoComparar, nombreFilaComparar, textoLado } from "@/lib/proyeccion/comparar-excel";
import type { ComparacionApi, FilaComparacionApi, ListaFotosApi, ProyeccionVivaApi } from "@/lib/proyeccion/tipos-viva";
import { descargarLibro } from "../../descarga-libro";
import { GraficoMensualFila } from "../../grafico-mensual-fila";
import { useLectura } from "../../use-proyeccion";
import {
  destinoAlBajar,
  esClaveOrdenComparar,
  ETIQUETA_GRUPO_LADO,
  leerEstadoComparar,
  leerFotosParaComparar,
  migasComparar,
  opcionesLados,
  ORDEN_COMPARAR_DEFECTO,
  ordenarFilasComparar,
  salidaDeErrorComparar,
  siguienteOrdenComparar,
  TEXTO_AL_BAJAR,
  urlApiComparar,
  urlPaginaComparar,
  type EstadoComparar,
  type GrupoOpcionLado,
  type OpcionLado,
  type OrdenComparar,
} from "./comparar-vista";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

const NUM = "whitespace-nowrap text-right font-mono tabular-nums";
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Setiembre", "Octubre", "Noviembre", "Diciembre"] as const;

type FilaMes = { mes: number; a: number; b: number };

/**
 * Pantalla /planificacion/proyeccion/fotos/comparar (07k E2a §12.5.6). Dos proyecciones (A y B: la viva, una foto o el archivo anterior) en un año
 * común, por nivel del árbol de hoy (Total › Género › Género × mundo › Línea › Fila; clic en una fila baja un nivel), con «Solo lo que cambió», la serie
 * de doce meses de la fila elegida y «Descargar Excel». Todo vive en la URL (se comparte el enlace). Solo lectura: la API suma lo guardado.
 */
export function CompararPanel() {
  const params = useSearchParams();
  const estado = useMemo(() => leerEstadoComparar(params), [params]);
  const urlApi = urlApiComparar(estado);
  // Se conserva lo último leído mientras llega lo nuevo (en frío tarda cerca de un segundo): la tabla no parpadea al bajar de nivel.
  const lectura = useLectura<ComparacionApi>(urlApi, true);
  const viva = useLectura<ProyeccionVivaApi>("/api/proyeccion/viva");
  const fotos = useFotosParaComparar();

  const [orden, setOrden] = useState<OrdenComparar>(ORDEN_COMPARAR_DEFECTO);
  // La fila elegida para la serie mensual, de la consulta con que se eligió (cambiar de nivel la descarta sin tocar el estado en un efecto).
  const [eleccion, setEleccion] = useState<{ url: string; clave: string } | null>(null);
  const [descargando, setDescargando] = useState(false);
  const [errorExcel, setErrorExcel] = useState<string | null>(null);

  const navegar = useCallback((e: EstadoComparar, modo: "push" | "replace" = "push") => {
    const url = urlPaginaComparar(e);
    if (modo === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  // Con error, lo último leído es de otra consulta: no se muestra debajo del error.
  const c = lectura.error === null ? lectura.datos : null;
  const actualizando = lectura.cargando && c !== null;
  const filas = useMemo(() => (c ? ordenarFilasComparar(c.filas, orden) : []), [c, orden]);
  const opciones = useMemo(
    () =>
      opcionesLados({
        viva: viva.datos,
        fotos: fotos.datos?.fotos ?? [],
        archivadas: fotos.datos?.archivadas ?? [],
        lados: c ? [c.a, c.b] : [],
        pedidos: [estado.a, estado.b],
      }),
    [viva.datos, fotos.datos, c, estado.a, estado.b]
  );
  const claveElegida = eleccion?.url === urlApi ? eleccion.clave : null;
  const salida = salidaDeErrorComparar(lectura.codigo, estado);

  async function exportar() {
    if (!c) return;
    setDescargando(true);
    setErrorExcel(null);
    try {
      await descargarLibro({ Comparar: hojaComparar(c, filas, estado.solo_cambios) }, nombreArchivoComparar(c));
    } catch (e) {
      setErrorExcel(mensajeError(e));
    } finally {
      setDescargando(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Comparar proyecciones</h1>
          <IntroPantalla pantalla="planificacion.comparar" resumen="Lo guardado en A frente a lo guardado en B, en un año que tengan las dos.">
            Por defecto, la foto de referencia del mes frente a la proyección viva. Nada se recalcula: si una cifra difiere, es porque alguien la cambió o porque se recalculó entre las dos.
          </IntroPantalla>
        </div>
        <EnlaceBoton href="/planificacion/proyeccion/fotos" variante="secundario">
          Volver a Fotos
        </EnlaceBoton>
      </div>

      {(fotos.error || (viva.error && viva.codigo !== "sin_viva")) && (
        <Alert
          tono="aviso"
          onReintentar={() => {
            if (fotos.error) void fotos.recargar();
            if (viva.error) void viva.recargar();
          }}
        >
          No se pudo leer la lista de proyecciones para elegir A y B: {fotos.error ?? viva.error}. La comparación de abajo sigue valiendo.
        </Alert>
      )}

      <SelectoresComparar estado={estado} comparacion={c} opciones={opciones} onCambiar={navegar} />

      {lectura.error && (
        <Alert onCerrar={() => lectura.setError(null)} onReintentar={() => void lectura.recargar()} reintentando={lectura.cargando}>
          <span className="block">No se pudo comparar: {lectura.error}</span>
          {salida && (
            <button type="button" onClick={() => navegar(salida.destino)} className="mt-1 font-medium underline underline-offset-2 tactil:min-h-11">
              {salida.texto}
            </button>
          )}
          {(lectura.codigo === "sin_fotos" || lectura.codigo === "sin_viva") && (
            <Link href="/planificacion/proyeccion/fotos" className="mt-1 block font-medium underline underline-offset-2">
              Ir a Fotos
            </Link>
          )}
        </Alert>
      )}
      {errorExcel && <Alert onCerrar={() => setErrorExcel(null)}>No se pudo generar el Excel: {errorExcel}</Alert>}

      {lectura.cargando && !c && !lectura.error && (
        <p className="py-10 text-center text-sm text-tinta-suave" role="status">
          Sumando las dos proyecciones…
        </p>
      )}

      {c && (
        <VistaComparacion
          comparacion={c}
          estado={estado}
          filas={filas}
          orden={orden}
          claveElegida={claveElegida}
          actualizando={actualizando}
          descargando={descargando}
          onOrdenar={(clave) => {
            if (esClaveOrdenComparar(clave)) setOrden((o) => siguienteOrdenComparar(o, clave));
          }}
          onNavegar={navegar}
          onElegir={(clave) => setEleccion(clave === null ? null : { url: urlApi, clave })}
          onExcel={() => void exportar()}
        />
      )}
    </div>
  );
}

/**
 * Las fotos de los selectores de A y B (QA E2a H5): todas las páginas de `/api/proyeccion/fotos` hasta `MAX_PAGINAS_FOTOS_COMPARAR`, no solo la
 * primera. Misma forma que `useLectura` en lo que usa la pantalla (`datos`, `error`, `recargar`).
 */
function useFotosParaComparar() {
  const [datos, setDatos] = useState<ListaFotosApi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const secuencia = useRef(0);
  const recargar = useCallback(() => {
    const numero = ++secuencia.current;
    return leerFotosParaComparar((url) => api.get<ListaFotosApi>(url))
      .then((r) => {
        if (numero !== secuencia.current) return;
        setDatos(r);
        setError(null);
      })
      .catch((e: unknown) => {
        if (numero !== secuencia.current) return;
        setError(mensajeError(e));
      });
  }, []);
  useEffect(() => {
    void recargar();
  }, [recargar]);
  return { datos, error, recargar };
}

/** Selectores de A, B y año (§12.5.6). Cambiar A o B vuelve al año por defecto (el elegido puede no estar en la pareja nueva). */
export function SelectoresComparar({
  estado,
  comparacion,
  opciones,
  onCambiar,
}: {
  estado: EstadoComparar;
  comparacion: ComparacionApi | null;
  opciones: readonly OpcionLado[];
  onCambiar: (e: EstadoComparar, modo?: "push" | "replace") => void;
}) {
  const valorA = comparacion?.a.id ?? estado.a ?? "";
  const valorB = comparacion?.b.id ?? estado.b ?? "";
  const anios = comparacion?.anios_comunes ?? [];
  const grupos: GrupoOpcionLado[] = ["viva", "fotos", "archivo"];
  const opcionesSelect = (
    <>
      {valorA === "" && valorB === "" && <option value="">Por defecto</option>}
      {grupos.map((g) => {
        const deGrupo = opciones.filter((o) => o.grupo === g);
        if (deGrupo.length === 0) return null;
        return (
          <optgroup key={g} label={ETIQUETA_GRUPO_LADO[g]}>
            {deGrupo.map((o) => (
              <option key={o.id} value={o.id}>
                {o.texto}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_1fr_10rem]">
      <Field label="A (antes)">
        <Select value={valorA} onChange={(ev) => onCambiar({ ...estado, a: ev.target.value || null, b: estado.b ?? comparacion?.b.id ?? null, anio: null })}>
          {opcionesSelect}
        </Select>
      </Field>
      <Field label="B (después)">
        <Select value={valorB} onChange={(ev) => onCambiar({ ...estado, b: ev.target.value || null, a: estado.a ?? comparacion?.a.id ?? null, anio: null })}>
          {opcionesSelect}
        </Select>
      </Field>
      <Field label="Año">
        <Select value={comparacion ? String(comparacion.anio) : estado.anio !== null ? String(estado.anio) : ""} disabled={anios.length < 2} onChange={(ev) => onCambiar({ ...estado, anio: Number(ev.target.value) }, "replace")}>
          {anios.length === 0 && <option value="">—</option>}
          {anios.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

/** Lo que se ve con la comparación cargada: encabezado, migas, interruptor, tabla, serie mensual de la fila elegida. Sin lecturas (se prueba en node). */
export function VistaComparacion({
  comparacion: c,
  estado,
  filas,
  orden,
  claveElegida,
  actualizando,
  descargando,
  onOrdenar,
  onNavegar,
  onElegir,
  onExcel,
}: {
  comparacion: ComparacionApi;
  estado: EstadoComparar;
  /** Las filas de `c` ya ordenadas (`ordenarFilasComparar`). */
  filas: readonly FilaComparacionApi[];
  orden: OrdenComparar;
  claveElegida: string | null;
  actualizando: boolean;
  descargando: boolean;
  onOrdenar: (clave: string) => void;
  onNavegar: (e: EstadoComparar, modo?: "push" | "replace") => void;
  onElegir: (clave: string | null) => void;
  onExcel: () => void;
}) {
  const migas = migasComparar(estado, c.ruta);
  const elegida = claveElegida === null ? null : (c.filas.find((f) => f.clave_nivel === claveElegida) ?? null);
  const textoBajar = TEXTO_AL_BAJAR[c.nivel];

  const columnas: Columna<FilaComparacionApi>[] = [
    {
      clave: "nombre",
      titulo: "Nombre",
      fija: true,
      ordenable: true,
      pie: "Total",
      render: (f) => {
        const destino = actualizando ? null : destinoAlBajar(estado, f);
        return (
          <div className="flex flex-col items-start gap-0.5">
            {destino ? (
              <button type="button" onClick={() => onNavegar(destino)} className="text-left font-medium text-marca-oscura underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca">
                {f.nombre}
                {textoBajar && <span className="sr-only">, {textoBajar}</span>}
              </button>
            ) : (
              <span className={`font-medium ${f.clave_nivel === CLAVE_FUERA ? "text-tinta-suave" : "text-tinta"}`}>{f.nombre}</span>
            )}
            {(f.inactiva || f.solo_en) && (
              <span className="flex flex-wrap items-center gap-1 text-xs text-tinta-suave">
                {f.inactiva && <span>(inactiva)</span>}
                {f.solo_en && <Badge tono="aviso">solo en {f.solo_en.toUpperCase()}</Badge>}
              </span>
            )}
          </div>
        );
      },
    },
    { clave: "total_a", titulo: "A", unidad: "u", ordenable: true, className: NUM, render: (f) => unidades(f.total_a), pie: unidades(c.totales.total_a) },
    { clave: "total_b", titulo: "B", unidad: "u", ordenable: true, className: NUM, render: (f) => unidades(f.total_b), pie: unidades(c.totales.total_b) },
    { clave: "delta_u", titulo: "Δ u", unidad: "B − A", ordenable: true, className: `${NUM} font-semibold`, render: (f) => unidadesConSigno(f.delta_u), pie: unidadesConSigno(c.totales.delta_u) },
    { clave: "delta_pct", titulo: "Δ %", unidad: "frente a A", ordenable: true, className: NUM, render: (f) => porcentaje(f.delta_pct), pie: porcentaje(c.totales.delta_pct) },
    {
      clave: "meses",
      titulo: "Meses",
      render: (f) => {
        const activa = f.clave_nivel === claveElegida;
        return (
          <Button tamano="xs" variante={activa ? "primario" : "secundario"} aria-pressed={activa} onClick={() => onElegir(activa ? null : f.clave_nivel)}>
            Ver meses<span className="sr-only"> de {nombreFilaComparar(f)}</span>
          </Button>
        );
      },
      pie: (
        <Button tamano="xs" variante={claveElegida === null ? "primario" : "secundario"} aria-pressed={claveElegida === null} onClick={() => onElegir(null)}>
          Ver meses<span className="sr-only"> del total</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4" aria-busy={actualizando}>
      <p className="text-sm text-tinta">
        <span className="font-semibold">A:</span> {textoLado(c.a)} <span aria-hidden>·</span> <span className="font-semibold">B:</span> {textoLado(c.b)}
        <span className="text-tinta-suave"> · {c.anio}</span>
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Nivel de la comparación">
          <ol className="flex flex-wrap items-center gap-1 text-sm">
            {migas.map((m, i) => (
              <li key={`${i}-${m.texto}`} className="inline-flex items-center gap-1">
                {i > 0 && (
                  <span aria-hidden className="text-tinta-suave">
                    ›
                  </span>
                )}
                {m.destino ? (
                  <button type="button" onClick={() => onNavegar(m.destino as EstadoComparar)} className="rounded-sm text-marca-oscura underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca tactil:min-h-11">
                    {m.texto}
                  </button>
                ) : (
                  <span aria-current="page" className="font-semibold text-tinta">
                    {m.texto}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <Switch checked={estado.solo_cambios} onChange={(v) => onNavegar({ ...estado, solo_cambios: v }, "replace")} label="Solo lo que cambió" />
          <Button variante="secundario" tamano="sm" disabled={descargando} onClick={onExcel}>
            {descargando ? "Armando el Excel…" : "Descargar Excel"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-suave">
        <div className="inline-flex items-center gap-1">
          Δ u
          <Ayuda titulo="Δ u">B menos A, en unidades: lo que cambió la cifra desde A. La tabla se ordena por defecto por su tamaño, sin mirar el signo.</Ayuda>
        </div>
        <div className="inline-flex items-center gap-1">
          Δ %
          <Ayuda titulo="Δ %">Δ u sobre la cifra de A. Vacío («—») cuando A es 0.</Ayuda>
        </div>
        <div className="inline-flex items-center gap-1">
          Solo en A / B
          <Ayuda titulo="Solo en A o solo en B">El nodo tiene cifras en un solo lado: se agregó o se quitó entre las dos.</Ayuda>
        </div>
        <div className="inline-flex items-center gap-1">
          Solo lo que cambió
          <Ayuda titulo="Solo lo que cambió">Oculta las filas con la misma cifra y los mismos meses en A y en B. Un cambio de curva mueve meses sin mover el total y sí se muestra. El total de abajo sigue siendo el de todo el nivel.</Ayuda>
        </div>
        <div className="inline-flex items-center gap-1">
          Fuera del árbol de hoy
          <Ayuda titulo="Fuera del árbol de hoy">Lo que no tiene padre en el catálogo de hoy. Va siempre al final, para que la suma de las filas sea el total.</Ayuda>
        </div>
        {actualizando && <span role="status">Actualizando…</span>}
      </div>

      <DataTable
        encabezadoFijo
        etiqueta={`Comparación de A frente a B, ${c.anio}, por ${ETIQUETA_NIVEL_COMPARAR[c.nivel].toLowerCase()}`}
        columnas={columnas}
        filas={[...filas]}
        claveFila={(f) => f.clave_nivel}
        ordenActual={orden}
        onOrdenar={onOrdenar}
        filaActual={(f) => f.clave_nivel === claveElegida}
        claseFila={(f) => (f.clave_nivel === claveElegida ? "bg-marca-suave/40" : "hover:bg-fondo/60")}
        vacio={estado.solo_cambios ? "Nada cambió en este nivel entre A y B." : "Ninguna de las dos tiene cifras en este alcance."}
      />

      <SerieMeses comparacion={c} fila={elegida} />
    </div>
  );
}

/** La serie de doce meses de A y B de la fila elegida (o del total del alcance): gráfico y tabla de meses (§12.5.6). */
export function SerieMeses({ comparacion: c, fila }: { comparacion: ComparacionApi; fila: FilaComparacionApi | null }) {
  const datos = fila ?? c.totales;
  const nombre = fila ? nombreFilaComparar(fila) : "Total";
  const series: SerieGrafico[] = [
    { clave: "a", etiqueta: `A · ${c.a.nombre}`, valores: datos.meses_a, color: "var(--tinta-suave)", trazo: "discontinuo", grosor: 2 },
    { clave: "b", etiqueta: `B · ${c.b.nombre}`, valores: datos.meses_b, color: "var(--marca)", trazo: "continuo", grosor: 2.5 },
  ];
  const meses: FilaMes[] = Array.from({ length: 12 }, (_, i) => ({ mes: i, a: datos.meses_a[i] ?? 0, b: datos.meses_b[i] ?? 0 }));
  const columnas: Columna<FilaMes>[] = [
    { clave: "mes", titulo: "Mes", render: (m) => MESES[m.mes], pie: "Total" },
    { clave: "a", titulo: "A", unidad: "u", className: NUM, render: (m) => unidades(m.a), pie: unidades(datos.total_a) },
    { clave: "b", titulo: "B", unidad: "u", className: NUM, render: (m) => unidades(m.b), pie: unidades(datos.total_b) },
    { clave: "delta", titulo: "Δ u", unidad: "B − A", className: NUM, render: (m) => unidadesConSigno(m.b - m.a), pie: unidadesConSigno(datos.delta_u) },
  ];
  return (
    <Card nivel={2} titulo={`Mes a mes · ${nombre}`} descripcion={`Unidades de ${c.anio} por mes en A y en B.`}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <GraficoMensualFila series={series} />
        <DataTable etiqueta={`Meses de ${nombre}: A frente a B`} columnas={columnas} filas={meses} claveFila={(m) => String(m.mes)} />
      </div>
    </Card>
  );
}
