"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { veTodo, type Rol } from "@/lib/auth/roles";
import { useHuecos } from "@/lib/flujo/use-flujo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { Chips, type ChipItem } from "@/components/ui/chips";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { AvisoLlegadasVencidas } from "@/components/compras/aviso-llegadas";
import { puedeCerrarLlegadas } from "@/components/compras/agrupadores/vista-agrupadores";
import { AvisosFlujo } from "@/components/compras/avisos-flujo";
import { AvisosFiltros, BarraFiltros, BotonQuitarFiltros, ConteoFiltros, FiltroAlcance, FiltrosArbol, SelectFiltroId } from "@/components/compras/barra-filtros";
import {
  acortarVolver,
  alcanceInicial,
  gmAjeno,
  hayFiltrosAparteDelAlcance,
  nombreEnCatalogo,
  quitarFiltros,
  TEXTO_VACIO_HUECOS,
  textoGmAjeno,
} from "@/components/compras/filtros-compartidos";
import { InterruptorSinOc } from "@/components/compras/interruptor-sin-oc";
import { BandasOrigenProyeccion, LineaOrigenProyeccion } from "@/components/compras/origen-proyeccion";
import { mesLargo } from "@/components/compras/formato";
import { TarjetaHueco } from "@/components/compras/tarjeta-hueco";
import { botonComprar, hrefComprar } from "@/components/compras/vista-hueco-compra";
import {
  aplanarTarjetas,
  catalogoHuecosLeido,
  consultaHuecos,
  contarPorEstado,
  enlaceFila,
  ETIQUETA_ESTADO,
  filtrarTarjetas,
  haciaFlujo,
  leerParametrosHuecos,
  mesesDeSelector,
  OPCIONES_MESES,
  opcionesHuecos,
  ORDEN_ESTADO,
  resolverUrlHuecos,
  type EstadoHuecos,
  type ParametrosHuecos,
} from "@/components/compras/vista-huecos";
import { EsqueletoTarjetas } from "@/components/ui/esqueleto";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

/** Tarjetas que se pintan de una vez; el resto se pide con «Mostrar más» (la lista puede tener más de mil filas). */
const PAGINA = 48;

/** El id de la barra de Huecos: el «Quitar filtros» del estado vacío devuelve el foco a su primer control. */
const ID_BARRA_HUECOS = "filtros-huecos";

/**
 * Pantalla /compras (Huecos, M8; ficha 08 §4.2), pensada primero para el celular: una tarjeta por fila del flujo con el estado, el IMI,
 * el saldo por comprar, el stock de la cadena y lo que viene en camino. Los chips de alcance («Mis líneas» o «Todas») y de estado, y los
 * selectores de género, mundo, línea y agrupación viven en la URL y filtran en el navegador; el comprador abre en «Mis líneas» si tiene
 * combinaciones asignadas. El sistema muestra y advierte; qué hueco atacar lo decide la persona.
 *
 * UX 3 (§3.1 a §4.4): los filtros compartidos van por id con `filtros-compartidos.ts` y la barra común (`BarraFiltros`). Los enlaces viejos
 * (nombres y `alcance=`) se resuelven solo con el catálogo leído con éxito y la URL se reescribe una vez; un id sin tarjetas se conserva
 * (405). «Flujo mensual» y «Ver flujo» llevan los filtros que tocan, con la regla de los meses (§3.2.1).
 */
export function HuecosPanel({ rol }: { rol: Rol }) {
  const search = useSearchParams();
  const pathname = usePathname();
  // `meses` y, desde 08j, «Incluir compras sin OC» viajan al servidor: cambian las cifras.
  const deUrl = leerParametrosHuecos((k) => search.get(k));
  const huecos = useHuecos(deUrl.meses, true, deUrl.incluyeSinOc);
  const [paginado, setPaginado] = useState<{ clave: string; limite: number }>({ clave: "", limite: PAGINA });

  // §3.1.4 (405): el catálogo solo cuenta leído con éxito; mientras carga o tras un error es `null` y no se normaliza nada.
  const { datos: respuesta, error: errorLectura } = huecos;
  const catalogo = useMemo(() => catalogoHuecosLeido({ datos: respuesta, error: errorLectura }), [respuesta, errorLectura]);
  const combinaciones = useMemo(() => huecos.datos?.mis_combinaciones ?? [], [huecos.datos]);
  // Si se ofrece el alcance no depende de `mio` (solo del rol y de tener GM): la URL reescrita lleva `mio` solo si se ofrece.
  const resuelta = resolverUrlHuecos((k) => search.get(k), catalogo, { ofreceAlcance: alcanceInicial(rol, combinaciones.length, null).ofrece });
  const { parametros } = resuelta;

  const datos = huecos.datos?.datos ?? null;
  const { alcance, ofrece } = alcanceInicial(rol, combinaciones.length, parametros.mio);
  const meses = huecos.datos?.meses ?? resuelta.parametros.meses ?? 6;
  const mesesTarjeta = datos?.parametros.meses_tarjeta ?? null;

  // §3.1.3: resuelto el enlace viejo (o quitado lo que no se encontró), la URL se reescribe UNA vez en la forma nueva (ids y `mio`).
  const reescribir = resuelta.reescribir;
  useEffect(() => {
    if (reescribir === null) return;
    window.history.replaceState(null, "", reescribir === "" ? pathname : `${pathname}?${reescribir}`);
  }, [reescribir, pathname]);

  // Los avisos de lo quitado sobreviven a la reescritura: se guardan con la URL de la que salieron (ajuste de estado en el render, sin efecto).
  const claveUrl = search.toString();
  const [avisos, setAvisos] = useState<{ clave: string; textos: readonly string[] }>({ clave: "", textos: [] });
  if (resuelta.avisos.length > 0 && avisos.clave !== claveUrl) setAvisos({ clave: claveUrl, textos: resuelta.avisos });

  const irA = (siguiente: ParametrosHuecos) => {
    const q = consultaHuecos(siguiente, { ofreceAlcance: ofrece });
    window.history.replaceState(null, "", q === "" ? pathname : `${pathname}?${q}`);
  };
  const cambiar = (c: Partial<ParametrosHuecos>) => irA({ ...parametros, ...c });

  // El catálogo se resuelve una sola vez por respuesta; filtros, conteos y opciones trabajan sobre las tarjetas ya planas.
  const tarjetas = useMemo(() => (huecos.datos ? aplanarTarjetas(huecos.datos) : []), [huecos.datos]);
  const claveFiltros = consultaHuecos({ ...parametros, mio: alcance === "mias" });
  // Cálculos puros y baratos sobre las tarjetas ya planas (como antes: el `useMemo` con `parametros`, nuevo en cada render, no ahorraba nada).
  const visibles = filtrarTarjetas(tarjetas, parametros, alcance);
  const conteos = contarPorEstado(tarjetas, parametros, alcance);
  const opciones = opcionesHuecos(tarjetas, parametros);

  // 08i: «Volver al hueco» lleva a esta misma pantalla con sus filtros (ya por id), acortado si no cabe (§3.2.2 punto 6).
  const volver = acortarVolver(consultaHuecos(parametros, { ofreceAlcance: ofrece }), "/compras") ?? "";
  const limite = paginado.clave === claveFiltros ? paginado.limite : PAGINA;
  const mostradas = visibles.slice(0, limite);

  // §3.2: lo que pasa al Flujo («Flujo mensual» y «Ver flujo»). Sin los meses de Parámetros todavía, «Falta» y «Exceso» no viajan.
  const { href: hrefFlujoMensual, consulta: consultaAFlujo, aviso: avisoSenal } = haciaFlujo(parametros, mesesTarjeta);

  const fichasMeses = [...new Set<number>([...OPCIONES_MESES, meses])].sort((a, b) => a - b);
  const estados: ChipItem<EstadoHuecos>[] = ORDEN_ESTADO.map((e) => ({ id: e, label: ETIQUETA_ESTADO[e], conteo: conteos[e] }));
  const hayFiltros = hayFiltrosAparteDelAlcance("huecos", parametros);
  const quitar = () => irA(quitarFiltros("huecos", parametros));
  const cargandoInicial = huecos.cargando && !huecos.datos;

  // §3.1.1: con «Mis líneas» y un GM que no es suyo, el vacío lo dice con el nombre del GM.
  const nombreGenero = nombreEnCatalogo(catalogo?.generos, parametros.genero);
  const nombreMundo = nombreEnCatalogo(catalogo?.mundos, parametros.mundo);
  const detalleVacio =
    alcance === "mias"
      ? gmAjeno(parametros, alcance, combinaciones) && nombreGenero && nombreMundo
        ? textoGmAjeno(nombreGenero, nombreMundo)
        : "«Mis líneas» muestra solo las combinaciones género-mundo de las que eres responsable; prueba con «Todas»."
      : "Prueba quitando algún filtro.";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold">Huecos</h1>
          <IntroPantalla pantalla="compras.huecos" resumen="Qué filas necesitan compra, cuáles tienen de más y qué viene en camino.">
            El estado es la peor señal de los próximos meses; el medidor es el IMI (meses de inventario) al cierre del último mes publicado, con el rango objetivo marcado. El sistema propone y avisa: tú decides qué hueco atacar.
          </IntroPantalla>
          {datos && datos.proyeccion && (
            // 07k §4.4: la línea de origen de la demanda; el enlace a Proyección, solo para quien la puede abrir.
            <LineaOrigenProyeccion origen={datos.proyeccion} planifica={veTodo(rol)}>
              {` · stock de ${mesLargo(datos.k_prima)} · IMI objetivo ${datos.parametros.imi_min}–${datos.parametros.imi_max}`}
            </LineaOrigenProyeccion>
          )}
          {datos && !datos.proyeccion && (
            <p className="mt-1 text-xs text-tinta-suave">
              Datos hasta {mesLargo(datos.k_prima)} · proyección cerrada «{datos.cerrada.nombre}» · IMI objetivo {datos.parametros.imi_min}–{datos.parametros.imi_max}
            </p>
          )}
        </div>
        <div className="flex max-w-sm flex-col items-end gap-2">
          <EnlaceBoton href={hrefFlujoMensual} variante="secundario">
            Flujo mensual
          </EnlaceBoton>
          {/* §3.2.1: «Falta» y «Exceso» medidos a otros meses no pasan al Flujo, que mide a los de Parámetros. */}
          <AvisosFiltros avisos={[avisoSenal]} />
        </div>
      </div>

      {huecos.error && (
        <Alert
          onCerrar={() => huecos.setError(null)}
          onReintentar={() => {
            huecos.setError(null);
            void huecos.recargar();
          }}
        >
          {huecos.error}
          {veTodo(rol) && (
            <>
              {" "}
              <Link href="/planificacion/proyeccion" className="underline underline-offset-2">
                Ir a Proyección
              </Link>
            </>
          )}
        </Alert>
      )}

      {datos?.proyeccion && <BandasOrigenProyeccion origen={datos.proyeccion} planifica={veTodo(rol)} />}
      {datos && <AvisosFlujo datos={datos} enlaceProyeccion={veTodo(rol)} />}
      {/* 08e §5.1: llegadas vencidas sin cerrar ni reprogramar (admin y planner); reemplaza al aviso «Por confirmar». */}
      {puedeCerrarLlegadas(rol) && <AvisoLlegadasVencidas />}

      {cargandoInicial && <EsqueletoTarjetas variante="rejilla" cantidad={6} etiqueta="Cargando huecos…" />}

      {huecos.datos && (
        <>
          <BarraFiltros
            id={ID_BARRA_HUECOS}
            avisos={<AvisosFiltros avisos={avisos.textos} onCerrar={(a) => setAvisos((v) => ({ ...v, textos: v.textos.filter((x) => x !== a) }))} />}
            chips={
              <>
                <FiltroAlcance ofrece={ofrece} alcance={alcance} etiquetaMias="Mis líneas" etiquetaTodas="Todas" onCambiar={(mio) => cambiar({ mio })} />
                <Chips etiqueta="Estado" items={estados} activo={parametros.estado} onCambiar={(id) => cambiar({ estado: id })} />
              </>
            }
            clasesCampos="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6"
            campos={
              <>
                <Field label="Próximos meses">
                  <Select value={meses} onChange={(e) => cambiar({ meses: mesesDeSelector(Number(e.target.value), mesesTarjeta) })} aria-label="Meses del saldo por comprar">
                    {fichasMeses.map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "mes" : "meses"}
                      </option>
                    ))}
                  </Select>
                </Field>
                {/* 08j (decisión 469): junto a «Próximos meses»; no es un filtro («Quitar filtros» no lo toca). */}
                <div className="flex items-end pb-1">
                  <InterruptorSinOc incluye={parametros.incluyeSinOc} onCambiar={(incluyeSinOc) => cambiar({ incluyeSinOc })} />
                </div>
                <FiltrosArbol valor={parametros} opciones={opciones} onCambiar={(c) => cambiar(c)} />
                <SelectFiltroId etiqueta="Agrupación" valor={parametros.agrupacion} opciones={opciones.agrupaciones} textoTodos="Todas" onCambiar={(agrupacion) => cambiar({ agrupacion })} />
              </>
            }
            pie={
              <>
                <ConteoFiltros visibles={visibles.length} total={tarjetas.length} singular="tarjeta" pluralTxt="tarjetas" actualizando={huecos.cargando} />
                <BotonQuitarFiltros hay={hayFiltros} onQuitar={quitar} />
              </>
            }
          />

          {tarjetas.length === 0 ? (
            <EmptyState titulo="Todavía no hay filas en el flujo" detalle="Aparecen cuando hay una proyección cerrada y stock publicado." />
          ) : visibles.length === 0 ? (
            <EmptyState titulo={hayFiltros ? TEXTO_VACIO_HUECOS : "Ninguna tarjeta con estos filtros"} detalle={detalleVacio}>
              {alcance === "mias" && (
                <Button variante="secundario" tamano="sm" onClick={() => cambiar({ mio: false })}>
                  Ver todas
                </Button>
              )}
              {/* El botón desaparece al quitar: el foco va al primer control de la barra, como hace el «Quitar filtros» del pie. */}
              <BotonQuitarFiltros hay={hayFiltros} onQuitar={quitar} idBarra={ID_BARRA_HUECOS} />
            </EmptyState>
          ) : (
            <>
              {/* UX 10 · B4: el `<h3>` de cada tarjeta queda bajo un `<h2>` (sin saltos de nivel de título). */}
              <h2 className="sr-only">Filas del flujo</h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {mostradas.map((t) => (
                  <li key={t.clave}>
                    <TarjetaHueco
                      // UX 3 (§3.2.2 punto 3): «Ver flujo» abre la fila con los filtros de la lista, para volver a la lista filtrada.
                      hrefFlujo={enlaceFila(t, consultaAFlujo)}
                      // 08i (decisiones 350 y 356): «Comprar» en todas; el rol solo decide el tono (filtro de presentación, nunca un permiso).
                      hrefComprar={hrefComprar(t, { meses, saldo: t.saldo_n_meses, mes: t.primer_mes_falta, volver, incluyeSinOc: huecos.datos!.datos.incluye_sin_oc })}
                      tonoComprar={botonComprar(rol, t.mia, t.senal).tono}
                      tarjeta={t} imiMin={huecos.datos!.datos.parametros.imi_min} imiMax={huecos.datos!.datos.parametros.imi_max} periodos={huecos.datos!.datos.periodos} meses={meses} kPrima={huecos.datos!.datos.k_prima} fotoReferencia={huecos.datos!.datos.proyeccion?.foto_referencia ?? null} fuente={huecos.datos!.datos.proyeccion?.fuente ?? null} />
                  </li>
                ))}
              </ul>
              {visibles.length > mostradas.length && (
                <div className="flex justify-center">
                  <Button variante="secundario" onClick={() => setPaginado({ clave: claveFiltros, limite: limite + PAGINA })}>
                    Mostrar más ({visibles.length - mostradas.length} restantes)
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
