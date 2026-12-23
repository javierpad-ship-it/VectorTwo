"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { descargarLibro } from "@/app/(app)/planificacion/proyeccion/descarga-libro";
import { BarraViajeActiva } from "@/components/compras/agrupadores/barra-viaje-activo";
import { useViajeActivo } from "@/components/compras/agrupadores/use-viaje-activo";
import { etiquetaViaje, VIAJE_TODOS } from "@/components/compras/agrupadores/vista-agrupadores";
import { textoErrorAccion } from "@/components/compras/agrupadores/vista-errores";
import { BarraFiltros, BotonQuitarFiltros, ConteoFiltros, EtiquetasFiltros, SelectFiltroId, textoEtiquetaRango, TEXTO_CARGANDO_VALOR, TEXTO_SIN_FILAS, valorDeFiltro } from "@/components/compras/barra-filtros";
import { ROTULO_SIN_OC } from "@/components/compras/filtros-compartidos";
import { AvisosProformas, BloquesCompras, TotalesPorMoneda } from "@/components/proformas/avisos";
import { CuadroCompras } from "@/components/proformas/cuadro-compras";
import { TablaInterna } from "@/components/proformas/tabla-interna";
import { TarjetasCuadro, TarjetasInterna } from "@/components/proformas/tarjetas";
import {
  AYUDA_SIN_OC_PROFORMAS,
  consultaProformas,
  ERROR_FECHAS,
  fechasAlReves,
  filtrosProforma,
  hayFiltrosProformas,
  hrefProformas,
  leerParametrosProformas,
  opcionesProveedor,
  opcionesViaje,
  quitarFiltrosProformas,
  textoConteoLineas,
  textoSinLineas,
  textosFiltros,
  type ParametrosProformas,
} from "@/components/proformas/vista-proformas";
import { Alert } from "@/components/ui/alert";
import { Ayuda } from "@/components/ui/ayuda";
import { Button } from "@/components/ui/button";
import { CampoBusqueda } from "@/components/ui/campo-busqueda";
import { EmptyState } from "@/components/ui/empty-state";
import { EsqueletoTabla } from "@/components/ui/esqueleto";
import { Field, Input } from "@/components/ui/form";
import { Segmentado } from "@/components/ui/segmentado";
import { Switch } from "@/components/ui/switch";
import { idPestana, TabPanel, Tabs } from "@/components/ui/tabs";
import { useViajes } from "@/lib/compras/agrupadores/use-agrupadores";
import { fechaPantalla, formatearNumero, mensajeError, plural } from "@/lib/formato";
import { usePantallaAncha } from "@/lib/necesidades/use-necesidades";
import { agregarProforma } from "@/lib/proformas/agregar";
import { libroProformas, nombreArchivoProformas } from "@/lib/proformas/excel";
import { useProformas } from "@/lib/proformas/use-proformas";
import type { FilaProformaApi } from "@/lib/proformas/tipos-api";
import { useTextoDiferido } from "@/lib/use-texto-diferido";

const ID_PESTANAS = "proformas";
const ID_BARRA = "filtros-proformas";
/** Líneas que se pintan de una vez en la interna; los totales y el Excel son siempre de todas las filtradas. */
export const LINEAS_POR_TANDA = 100;
const SIN_FILAS: FilaProformaApi[] = [];

/** Lo que dice la URL AHORA, no en el último render: dos cambios seguidos (una fecha y la búsqueda) no se pisan. */
const parametrosDeAhora = (): ParametrosProformas => {
  const q = new URLSearchParams(window.location.search);
  return leerParametrosProformas((k) => q.get(k));
};

function irA(p: ParametrosProformas, modo: "push" | "replace" = "push") {
  const destino = hrefProformas(p);
  if (modo === "push") window.history.pushState(null, "", destino);
  else window.history.replaceState(null, "", destino);
}

const cambiar = (c: Partial<ParametrosProformas>, modo: "push" | "replace" = "push") => irA({ ...parametrosDeAhora(), ...c }, modo);

/** Una fecha del filtro. Lo tecleado se ve al instante y pasa a la URL al parar: un año a medio escribir no filtra. */
function CampoFecha({ rotulo, valor, onCambiar, error }: { rotulo: string; valor: string | null; onCambiar: (v: string | null) => void; error?: string }) {
  const [texto, escribir] = useTextoDiferido(valor ?? "", (v) => onCambiar(v === "" ? null : v));
  return (
    <Field label={rotulo} error={error}>
      <Input type="date" value={texto} onChange={(e) => escribir(e.target.value)} />
    </Field>
  );
}

/**
 * `/compras/proformas` (ficha 08q §5, E1): lo comprado por viaje y por proveedor, y la Proforma interna, línea por línea. Solo lectura, para los
 * cuatro roles. La API entrega todas las líneas una vez; los filtros viven en la URL y se aplican aquí. Las cifras salen de `agregarProforma`: la
 * pantalla no suma, y los soles y los dólares nunca se juntan.
 *
 * Los resultados van con `useDeferredValue`: con muchas líneas, escribir o cambiar de agrupación no espera a que se vuelvan a pintar.
 */
export function ProformasPanel({ perfilId, viajeActivoInicial }: { perfilId: string; viajeActivoInicial: string | null }) {
  const search = useSearchParams();
  const p = useMemo(() => leerParametrosProformas((k) => search.get(k)), [search]);
  const interna = p.vista === "interna";
  const ancha = usePantallaAncha();
  const lectura = useProformas();
  const hoja = lectura.datos;
  const filas = hoja?.filas ?? SIN_FILAS;

  // El viaje activo solo hace falta en la interna, y solo filtra si la URL no trae `viaje`.
  const viajes = useViajes(interna);
  const activo = useViajeActivo({ inicial: viajeActivoInicial, viajes: viajes.datos?.viajes ?? null, perfilId });
  const esperaViaje = interna && p.viaje === null && !activo.listo && viajes.error === null;
  const porEnlace = p.viaje !== null && p.viaje !== activo.valor;

  const actual = useMemo(() => ({ p, filtros: filtrosProforma(p, activo.valor) }), [p, activo.valor]);
  const visto = useDeferredValue(actual);
  const agregada = useMemo(() => (hoja === null ? null : agregarProforma(hoja.filas, visto.filtros)), [hoja, visto.filtros]);

  const claveLimite = `${consultaProformas(visto.p)}|${visto.filtros.viaje ?? ""}`;
  const [tanda, setTanda] = useState({ clave: claveLimite, n: LINEAS_POR_TANDA });
  const limite = tanda.clave === claveLimite ? tanda.n : LINEAS_POR_TANDA;

  const [texto, buscar, borrarBusqueda] = useTextoDiferido(p.q, (q) => cambiar({ q }, "replace"));
  const [descargando, setDescargando] = useState(false);
  const [errorExcel, setErrorExcel] = useState<string | null>(null);

  const deViaje = useMemo(() => opcionesViaje(filas), [filas]);
  const deProveedor = useMemo(() => opcionesProveedor(filas), [filas]);
  const cargandoOpciones = hoja === null && lectura.error === null;

  const verLineas = useCallback((destino: ParametrosProformas) => {
    irA(destino);
    // La interna empieza arriba: el foco va a su pestaña y no se queda en un enlace que ya no está.
    document.getElementById(idPestana(ID_PESTANAS, "interna"))?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);

  /** El nombre de un viaje, esté en las líneas o solo en la lista de viajes. */
  const nombreViaje = (id: string | null): string => {
    if (id === null) return "Todos";
    const v = viajes.datos?.viajes.find((x) => x.id === id);
    return deViaje.find((o) => o.id === id)?.nombre ?? (v ? etiquetaViaje(v) : TEXTO_SIN_FILAS);
  };

  async function descargarExcel() {
    if (!agregada || !hoja) return;
    setDescargando(true);
    setErrorExcel(null);
    try {
      const filtros = textosFiltros(visto.p, { viaje: nombreViaje(visto.filtros.viaje), proveedor: valorDeFiltro(deProveedor, visto.p.proveedor) ?? "Todos" });
      await descargarLibro(libroProformas({ agregada, hoy: hoja.hoy, vista: visto.p.vista, filtros }), nombreArchivoProformas(visto.p.vista, hoja.hoy));
    } catch (e) {
      setErrorExcel(`No se pudo generar el Excel: ${mensajeError(e)}`);
    } finally {
      setDescargando(false);
    }
  }

  const alReves = fechasAlReves(p);
  const rango = textoEtiquetaRango("Fecha de compra", p.desde && fechaPantalla(p.desde), p.hasta && fechaPantalla(p.hasta));
  const verTodosLosViajes = (
    <Button variante="secundario" tamano="sm" onClick={() => cambiar({ viaje: VIAJE_TODOS })}>
      Ver todos los viajes
    </Button>
  );
  const listo = agregada !== null && !esperaViaje;
  const vacia = listo && agregada.filas.length === 0;
  const sinLineas = textoSinLineas(filas, visto.filtros.viaje);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Proformas</h1>
          <p className="mt-1 text-sm text-tinta-suave">
            Lo comprado por viaje y por proveedor, con el costo registrado. Todavía no reemplaza la proforma de COTBV: faltan sus fotos, PDF, PVP y CV.
          </p>
        </div>
        <Button variante="secundario" onClick={() => void descargarExcel()} disabled={!listo || vacia || descargando}>
          {descargando ? "Generando…" : "Descargar Excel"}
        </Button>
      </div>

      <Tabs
        idBase={ID_PESTANAS}
        etiqueta="Vistas de Proformas"
        items={[
          { id: "viajes", label: "Compras por viaje" },
          { id: "interna", label: "Proforma interna" },
        ]}
        activa={p.vista}
        onCambiar={(vista) => cambiar({ vista })}
      />

      <TabPanel idBase={ID_PESTANAS} activa={p.vista} className="space-y-5">
        <BarraFiltros
          id={ID_BARRA}
          clasesCampos="grid grid-cols-2 items-end gap-3 md:grid-cols-4"
          chips={
            <div className="inline-flex items-center gap-1.5">
              <Switch checked={p.incluirSinOc} onChange={(v) => cambiar({ incluirSinOc: v })} label={ROTULO_SIN_OC} className="tactil:min-h-11" />
              <Ayuda titulo={ROTULO_SIN_OC}>{AYUDA_SIN_OC_PROFORMAS}</Ayuda>
            </div>
          }
          campos={
            <>
              {interna ? (
                <BarraViajeActiva
                  compacta
                  valor={p.viaje ?? activo.valor}
                  viajes={viajes.datos?.viajes ?? []}
                  onCambiar={(id) => {
                    // Elegir aquí sí cambia la preferencia, como en el Registro. El viaje del enlace se suelta cuando ya se guardó: antes se
                    // vería por un instante el viaje activo anterior, y si falla no cambia nada.
                    void activo.cambiar(id).then((guardado) => {
                      if (guardado && parametrosDeAhora().viaje !== null) cambiar({ viaje: null });
                    });
                  }}
                  ocupado={activo.ocupado}
                  error={activo.error ? textoErrorAccion(activo.error) : null}
                  onCerrarError={activo.limpiarError}
                  textoSinOpcion={viajes.cargando ? TEXTO_CARGANDO_VALOR : nombreViaje(p.viaje ?? activo.valor)}
                />
              ) : (
                <SelectFiltroId etiqueta="Viaje" valor={p.viaje === VIAJE_TODOS ? null : p.viaje} opciones={deViaje} cargando={cargandoOpciones} onCambiar={(viaje) => cambiar({ viaje })} className="min-w-0" />
              )}
              <SelectFiltroId etiqueta="Proveedor" valor={p.proveedor} opciones={deProveedor} cargando={cargandoOpciones} onCambiar={(proveedor) => cambiar({ proveedor })} className="min-w-0" />
              <Field label="Buscar" className="min-w-0">
                <CampoBusqueda valor={texto} onCambiar={buscar} onBorrar={borrarBusqueda} aria-label="Buscar por proveedor, compra, OC, marca, descripción o modelo" placeholder="Proveedor, compra, OC, marca…" />
              </Field>
            </>
          }
          masFiltros={{
            aplicados: Number(p.desde !== null) + Number(p.hasta !== null),
            contenido: (
              <>
                <CampoFecha rotulo="Comprado desde" valor={p.desde} onCambiar={(desde) => cambiar({ desde }, "replace")} />
                <CampoFecha rotulo="Comprado hasta" valor={p.hasta} onCambiar={(hasta) => cambiar({ hasta }, "replace")} error={alReves ? ERROR_FECHAS : undefined} />
              </>
            ),
          }}
          pie={
            <>
              {listo && !interna && <ConteoFiltros visibles={agregada.filas.length} total={agregada.lineas_en_total} singular="línea" pluralTxt="líneas" />}
              <EtiquetasFiltros etiquetas={rango === null ? [] : [{ id: "fechas", texto: rango, onQuitar: () => cambiar({ desde: null, hasta: null }) }]} />
              <BotonQuitarFiltros hay={hayFiltrosProformas(p)} onQuitar={() => irA(quitarFiltrosProformas(parametrosDeAhora()))} />
            </>
          }
        />

        {lectura.error && (
          <Alert onReintentar={() => void lectura.recargar()} reintentando={lectura.cargando}>
            {lectura.error}
          </Alert>
        )}
        {interna && viajes.error && (
          <Alert onReintentar={() => void viajes.recargar()}>
            No se pudo leer la lista de viajes: {viajes.error}
          </Alert>
        )}
        {errorExcel && <Alert onCerrar={() => setErrorExcel(null)}>{errorExcel}</Alert>}

        {!listo && !lectura.error && <EsqueletoTabla columnas={7} etiqueta="Cargando las compras" />}

        {listo && interna && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p aria-live="polite" className="num text-base font-semibold" data-conteo-lineas="">
              {textoConteoLineas(agregada.filas.length, agregada.lineas_en_total)}
            </p>
            {actual.filtros.viaje !== null && verTodosLosViajes}
            {porEnlace && (
              <>
                <Button variante="fantasma" tamano="sm" onClick={() => cambiar({ viaje: null })}>
                  Volver al viaje activo
                </Button>
                <span className="text-sm text-tinta-suave">Tu viaje activo no cambió.</span>
              </>
            )}
          </div>
        )}

        {vacia && (
          <EmptyState titulo={sinLineas.titulo} detalle={sinLineas.detalle}>
            {/* En la interna, a un viaje sin compras no lo arregla quitar filtros: [Ver todos los viajes] ya está arriba. */}
            {filas.length > 0 && !(interna && sinLineas.porViaje) && (
              <BotonQuitarFiltros hay={hayFiltrosProformas(p)} onQuitar={() => irA(quitarFiltrosProformas(parametrosDeAhora()))} idBarra={ID_BARRA} />
            )}
          </EmptyState>
        )}

        {listo && !vacia && visto.p.vista === "viajes" && (
          <>
            <BloquesCompras agregada={agregada} />
            <AvisosProformas agregada={agregada} />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-sm font-medium" aria-hidden="true">
                Agrupar por
              </span>
              <Segmentado
                etiqueta="Agrupar por"
                opciones={[
                  { id: "viaje", texto: "Viaje" },
                  { id: "proveedor", texto: "Proveedor" },
                ]}
                valor={p.agrupar}
                onCambiar={(agrupar) => cambiar({ agrupar })}
              />
            </div>
            {ancha ? (
              <CuadroCompras key={visto.p.agrupar} agregada={agregada} agrupar={visto.p.agrupar} parametros={visto.p} onIr={verLineas} />
            ) : (
              <TarjetasCuadro key={visto.p.agrupar} agregada={agregada} agrupar={visto.p.agrupar} parametros={visto.p} onIr={verLineas} />
            )}
          </>
        )}

        {listo && !vacia && visto.p.vista === "interna" && (
          <>
            <AvisosProformas agregada={agregada} />
            {ancha ? (
              <TablaInterna agregada={agregada} limite={limite} />
            ) : (
              <>
                <section aria-label="Totales de las líneas filtradas" className="space-y-2 rounded-xl border border-borde bg-superficie p-3 shadow-sm">
                  <p className="num text-sm">{plural(agregada.total.unidades, "unidad", "unidades")}</p>
                  <TotalesPorMoneda cifras={agregada.total} />
                </section>
                <TarjetasInterna agregada={agregada} limite={limite} />
              </>
            )}
            {agregada.filas.length > limite && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variante="secundario" onClick={() => setTanda({ clave: claveLimite, n: limite + LINEAS_POR_TANDA })}>
                  Ver {Math.min(LINEAS_POR_TANDA, agregada.filas.length - limite)} más
                </Button>
                <span className="num text-sm text-tinta-suave">
                  Se ven {formatearNumero(limite)} de {formatearNumero(agregada.filas.length)}. Los totales y el Excel son de todas.
                </span>
              </div>
            )}
          </>
        )}
      </TabPanel>
    </div>
  );
}
