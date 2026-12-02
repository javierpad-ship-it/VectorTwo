"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import type { ResultadoCatalogoApi, ResultadoDeshacerApi, VistaPreviaCatalogoApi, VistaPreviaDeshacerApi } from "@/lib/mesa/tipos-api";
import { useAccion } from "../proyeccion/use-proyeccion";
import { u } from "./vista";
import {
  agrupar,
  catalogoSinCambios,
  cuerpoCrearCatalogo,
  cuerpoDeshacer,
  cuerpoPreviaCatalogo,
  ETIQUETA_BLOQUEO,
  ETIQUETA_NO_DESHACIBLE,
  filasConteoCatalogo,
  grupoDeId,
  leerUmbral,
  mismaSeleccion,
  resumenCrecimiento,
  textoFueraDeMesa,
  textoOtrasGrande,
  textoResultadoCatalogo,
  textoResultadoDeshacer,
  textoVentaAnio,
  UMBRAL_LAMINA_PROPIA,
  URL_CATALOGO,
  URL_CATALOGO_DESHACER,
  URL_CATALOGO_PREVIA,
} from "./vista-composicion";

const NUM = "text-right font-mono tabular-nums";
/** Primera columna fija (390 px: la tabla hace scroll horizontal y el nombre queda a la vista). */
const FIJA = "sticky left-0 z-10 bg-superficie min-w-40";

/**
 * Tabla agrupada por grupo de pantalla y plegada (§4: en 390 px cada grupo es un `<details>` con el conteo en el resumen). El primer grupo sale
 * abierto.
 */
export function TablaAgrupada<T>({ etiqueta, filas, grupo, columnas, claveFila, vacio }: { etiqueta: string; filas: readonly T[]; grupo: (f: T) => string; columnas: Columna<T>[]; claveFila: (f: T) => string; vacio: string }) {
  const grupos = agrupar(filas, grupo);
  if (grupos.length === 0) return <p className="text-sm text-tinta-suave">{vacio}</p>;
  return (
    <div className="space-y-2">
      {grupos.map((g, i) => (
        <details key={g.grupo} open={i === 0} className="rounded-lg border border-borde">
          <summary className="min-h-11 cursor-pointer px-3 py-2.5 text-sm font-medium text-tinta">
            {g.grupo} <span className="font-mono tabular-nums text-tinta-suave">({g.filas.length})</span>
          </summary>
          <div className="px-2 pb-2">
            <DataTable etiqueta={`${etiqueta} · ${g.grupo}`} columnas={columnas} filas={g.filas} claveFila={claveFila} />
          </div>
        </details>
      ))}
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-tinta">{titulo}</h3>
      {children}
    </section>
  );
}

/**
 * «Crear láminas desde Vector2» (admin; ficha E1c §4.1). El umbral siempre arranca en 500 y no se recuerda entre aperturas; cambiarlo o desmarcar
 * un GML «por crecimiento» pide otra vista previa (la huella del servidor cuenta los dos). «Crear láminas» exige «Revisé la vista previa».
 */
export function DialogoCatalogo({ anio, kPrima, onCerrar, onHecho }: { anio: number; kPrima: string | null; onCerrar: () => void; onHecho: (texto: string) => void }) {
  const [umbralTexto, setUmbralTexto] = useState(String(UMBRAL_LAMINA_PROPIA));
  const [excluir, setExcluir] = useState<string[]>([]);
  const [vista, setVista] = useState<VistaPreviaCatalogoApi | null>(null);
  const [cargandoVista, setCargandoVista] = useState(true);
  const [errorVista, setErrorVista] = useState<string | null>(null);
  const [revise, setRevise] = useState(false);
  const [buscar, setBuscar] = useState("");
  const crear = useAccion();
  const pedida = useRef(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const umbral = leerUmbral(umbralTexto);
  const anioAnt = anio - 1;
  const ventaAnio = textoVentaAnio(anio, kPrima);

  const pedirVista = async (valorUmbral: number, excl: readonly string[]) => {
    const n = ++pedida.current;
    setCargandoVista(true);
    setErrorVista(null);
    setRevise(false);
    try {
      const v = await api.post<VistaPreviaCatalogoApi>(URL_CATALOGO_PREVIA, cuerpoPreviaCatalogo(anio, valorUmbral, excl));
      if (n === pedida.current) setVista(v);
    } catch (e) {
      if (n === pedida.current) {
        setVista(null);
        setErrorVista(mensajeError(e));
      }
    } finally {
      if (n === pedida.current) setCargandoVista(false);
    }
  };

  // Primera vista previa al abrir, con el umbral de siempre (500) y nada desmarcado. El estado se fija al llegar la respuesta (nunca síncrono).
  useEffect(() => {
    const n = ++pedida.current;
    api
      .post<VistaPreviaCatalogoApi>(URL_CATALOGO_PREVIA, cuerpoPreviaCatalogo(anio, UMBRAL_LAMINA_PROPIA, []))
      .then((v) => {
        if (n === pedida.current) setVista(v);
      })
      .catch((e: unknown) => {
        if (n === pedida.current) setErrorVista(mensajeError(e));
      })
      .finally(() => {
        if (n === pedida.current) setCargandoVista(false);
      });
    const t = temporizador;
    return () => {
      pedida.current += 1;
      if (t.current) clearTimeout(t.current);
    };
  }, [anio]);

  const cambiarUmbral = (t: string) => {
    setUmbralTexto(t);
    if (temporizador.current) clearTimeout(temporizador.current);
    const l = leerUmbral(t);
    if (l.valor === null) return;
    const valor = l.valor;
    temporizador.current = setTimeout(() => void pedirVista(valor, excluir), 500);
  };

  const cambiarExcluir = (nuevo: string[]) => {
    setExcluir(nuevo);
    if (umbral.valor !== null) void pedirVista(umbral.valor, nuevo);
  };

  const enviar = async () => {
    if (!vista || umbral.valor === null) return;
    const r = await crear.ejecutar(() => api.post<ResultadoCatalogoApi>(URL_CATALOGO, cuerpoCrearCatalogo(anio, umbral.valor as number, excluir, vista.huella_previa)));
    if (r.ok) onHecho(textoResultadoCatalogo(r.valor, anio));
  };

  const aguja = buscar.trim().toLocaleLowerCase("es");
  const propias = vista ? [...vista.propias].filter((p) => aguja === "" || `${p.id} ${p.titulo} ${p.mundo}`.toLocaleLowerCase("es").includes(aguja)).sort((a, b) => b.venta_anterior - a.venta_anterior) : [];
  const sinCambios = vista ? catalogoSinCambios(vista) : true;
  const ocupado = crear.ocupado;

  return (
    <Modal
      titulo="Crear láminas desde Vector2"
      descripcion="Lámina propia para cada GML que vendió el umbral; el resto va a «Otras líneas menores» de su género. Nada se escribe hasta «Crear láminas»."
      cerrable={!ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5!" onClick={onCerrar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button className="h-11! px-5!" onClick={() => void enviar()} disabled={ocupado || cargandoVista || !vista || !revise || sinCambios || umbral.valor === null || vista.umbral !== umbral.valor}>
            {ocupado ? "Creando…" : "Crear láminas"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label={`Umbral de lámina propia (u vendidas en tiendas en ${anioAnt})`} error={umbral.error ?? undefined} className="max-w-xs">
          <Input className="h-11" inputMode="numeric" value={umbralTexto} onChange={(e) => cambiarUmbral(e.target.value)} />
        </Field>

        {errorVista && <Alert tono="alerta">{errorVista}</Alert>}
        {cargandoVista && <p className="text-sm text-tinta-suave" aria-live="polite">Calculando la vista previa…</p>}
        {crear.error && (
          <Alert tono="alerta" onCerrar={crear.limpiar}>
            <span className="block">{crear.error.mensaje}</span>
            {crear.error.codigo === "vista_previa_distinta" && umbral.valor !== null && (
              <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => void pedirVista(umbral.valor as number, excluir)}>
                Volver a previsualizar
              </Button>
            )}
          </Alert>
        )}

        {vista && (
          <>
            {sinCambios && <Alert tono="info">No había láminas nuevas que crear: el catálogo ya está al día con este umbral.</Alert>}
            <Seccion titulo="Por grupo">
              <DataTable
                etiqueta="Conteos por grupo"
                columnas={[
                  { clave: "grupo", titulo: "Grupo", className: FIJA, render: (g) => <span className="font-medium">{g.etiqueta}</span> },
                  { clave: "propias", titulo: `Propias por ${anioAnt}`, className: NUM, render: (g) => g.propias_nuevas },
                  { clave: "promovidas", titulo: "Promovidas desde Otras", className: NUM, render: (g) => g.promovidas },
                  { clave: "crecimiento", titulo: `Por crecimiento en ${anio}`, className: NUM, render: (g) => g.por_crecimiento },
                  { clave: "a_otras", titulo: "GML a Otras", className: NUM, render: (g) => g.a_otras },
                  { clave: "otras_nuevas", titulo: "Otras nuevas", className: NUM, render: (g) => g.otras_nuevas },
                  { clave: "ya", titulo: "Ya en una lámina", className: NUM, render: (g) => g.ya_en_lamina },
                  { clave: "bloqueados", titulo: "Bloqueados", className: NUM, render: (g) => g.bloqueados },
                ]}
                filas={filasConteoCatalogo(vista)}
                claveFila={(g) => g.grupo}
              />
            </Seccion>

            <Seccion titulo="Láminas propias que se crean">
              <Field label="Buscar" className="max-w-xs">
                <Input className="h-11" type="search" value={buscar} maxLength={80} placeholder="Id, título o mundo" onChange={(e) => setBuscar(e.target.value)} />
              </Field>
              <TablaAgrupada
                etiqueta="Láminas propias que se crean"
                filas={propias}
                grupo={(p) => grupoDeId(p.id)}
                claveFila={(p) => p.gml_id}
                vacio="Ninguna lámina propia nueva."
                columnas={[
                  { clave: "id", titulo: "Id", className: `${FIJA} font-mono text-xs`, render: (p) => p.id },
                  { clave: "titulo", titulo: "Título", render: (p) => <span className="font-medium">{p.titulo}</span> },
                  { clave: "genero", titulo: "Género", render: (p) => p.genero },
                  { clave: "mundo", titulo: "Mundo", render: (p) => p.mundo },
                  { clave: "ant", titulo: `Venta ${anioAnt}`, className: NUM, render: (p) => u(p.venta_anterior) },
                  { clave: "anio", titulo: `Venta ${ventaAnio}`, className: NUM, render: (p) => u(p.venta_anio) },
                  {
                    clave: "marcas",
                    titulo: "Notas",
                    render: (p) => (
                      <span className="flex flex-wrap gap-1">
                        {p.motivo === "crecimiento" && <Badge tono="marca">por crecimiento</Badge>}
                        {p.desde === "otras" && <Badge tono="neutro">desde Otras</Badge>}
                        {p.reutiliza && <Badge tono="aviso">se completa</Badge>}
                      </span>
                    ),
                  },
                ]}
              />
            </Seccion>

            <Seccion titulo={`Por crecimiento en ${anio}`}>
              <p className="text-sm text-tinta-suave">
                Bajo el umbral en {anioAnt} pero con {ventaAnio} por encima. Salen marcados: las marcadas se crean como propias; una desmarcada va (o se queda) en su «Otras». {resumenCrecimiento(vista)}.
              </p>
              {vista.crecimiento.some((c) => c.marcado) && (
                <Button variante="secundario" tamano="sm" className="h-11! md:h-8!" disabled={cargandoVista || ocupado} onClick={() => cambiarExcluir(vista.crecimiento.map((c) => c.gml_id))}>
                  Desmarcar todas
                </Button>
              )}
              {excluir.length > 0 && (
                <Button variante="fantasma" tamano="sm" className="ml-2 h-11! md:h-8!" disabled={cargandoVista || ocupado} onClick={() => cambiarExcluir([])}>
                  Marcar todas
                </Button>
              )}
              <TablaAgrupada
                etiqueta={`Por crecimiento en ${anio}`}
                filas={vista.crecimiento}
                grupo={(c) => grupoDeId(c.id_propuesto)}
                claveFila={(c) => c.gml_id}
                vacio="Ningún GML creció hasta el umbral."
                columnas={[
                  {
                    clave: "marca",
                    titulo: "Crear",
                    className: "sticky left-0 z-10 bg-superficie w-12",
                    render: (c) => (
                      <Checkbox
                        checked={c.marcado}
                        disabled={cargandoVista || ocupado}
                        label={`Crear lámina propia para ${c.nombre}`}
                        className="h-5 w-5"
                        onChange={(v) => cambiarExcluir(v ? excluir.filter((x) => x !== c.gml_id) : [...excluir, c.gml_id])}
                      />
                    ),
                  },
                  { clave: "id", titulo: "Id propuesto", className: "font-mono text-xs", render: (c) => c.id_propuesto },
                  { clave: "gml", titulo: "GML", render: (c) => <span className="font-medium">{c.nombre}</span> },
                  { clave: "ant", titulo: `Venta ${anioAnt}`, className: NUM, render: (c) => u(c.venta_anterior) },
                  { clave: "anio", titulo: `Venta ${ventaAnio}`, className: NUM, render: (c) => u(c.venta_anio) },
                  { clave: "desde", titulo: "Desde", render: (c) => (c.otras_id ? <Badge tono="neutro">desde Otras</Badge> : "—") },
                ]}
              />
            </Seccion>

            <Seccion titulo="A Otras líneas menores">
              <TablaAgrupada
                etiqueta="A Otras líneas menores"
                filas={vista.a_otras}
                grupo={(a) => grupoDeId(a.otras_id)}
                claveFila={(a) => a.gml_id}
                vacio="Ningún GML va a «Otras»."
                columnas={[
                  { clave: "gml", titulo: "GML", className: FIJA, render: (a) => <span className="font-medium">{a.nombre}</span> },
                  {
                    clave: "otras",
                    titulo: "Otras destino",
                    render: (a) => (
                      <span className="flex flex-wrap items-center gap-1 font-mono text-xs">
                        {a.otras_id}
                        {a.nueva && <Badge tono="marca">nueva</Badge>}
                      </span>
                    ),
                  },
                  { clave: "ant", titulo: `Venta ${anioAnt}`, className: NUM, render: (a) => u(a.venta_anterior) },
                  { clave: "anio", titulo: `Venta ${ventaAnio}`, className: NUM, render: (a) => u(a.venta_anio) },
                ]}
              />
            </Seccion>

            {vista.bloqueados.length > 0 && (
              <Alert tono="aviso">
                <span className="block font-medium">No se mueven ({vista.bloqueados.length})</span>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {vista.bloqueados.map((b) => (
                    <li key={b.gml_id} className="break-words">
                      {b.nombre} ({u(b.venta_anterior)} u en {anioAnt}, en {b.lamina_id}): {ETIQUETA_BLOQUEO[b.motivo]}.
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
            {vista.otras_grandes.map((g) => (
              <Alert key={g.id} tono="aviso">
                {textoOtrasGrande(g)}
              </Alert>
            ))}
            {vista.otras_vacias.length > 0 && <Alert tono="neutro">Quedan sin GML y se desactivan: {vista.otras_vacias.join(", ")}.</Alert>}
            {textoFueraDeMesa(vista.fuera_de_mesa) && <Alert tono="info">{textoFueraDeMesa(vista.fuera_de_mesa)}</Alert>}
            {vista.slugs_ajustados.length > 0 && (
              <Alert tono="neutro">
                <span className="block font-medium">Ids ajustados (el id base ya existía)</span>
                <ul className="mt-1 list-disc pl-5 font-mono text-xs">
                  {vista.slugs_ajustados.map((s) => (
                    <li key={s.gml_id}>
                      {s.base} → {s.id}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}

            <label className="flex min-h-11 items-center gap-3 text-sm text-tinta">
              <Checkbox checked={revise} onChange={setRevise} label="Revisé la vista previa" disabled={cargandoVista || ocupado || sinCambios} className="h-5 w-5" />
              Revisé la vista previa
            </label>
          </>
        )}
      </div>
    </Modal>
  );
}

/**
 * «Deshacer catálogo» (admin; §4.1, R-C13): las propias del catálogo sin versiones, marcadas por defecto, y las que no se pueden deshacer con su
 * motivo. Con una parte marcada, se vuelve a simular esa selección para tener su huella antes de deshacer.
 */
export function DialogoDeshacerCatalogo({ anio, onCerrar, onHecho }: { anio: number; onCerrar: () => void; onHecho: (texto: string) => void }) {
  const [vista, setVista] = useState<VistaPreviaDeshacerApi | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [revise, setRevise] = useState(false);
  const [leyendo, setLeyendo] = useState(true);
  const [errorLectura, setErrorLectura] = useState<string | null>(null);
  const accion = useAccion();

  const vivo = useRef(true);
  const cargar = () =>
    api
      .post<VistaPreviaDeshacerApi>(URL_CATALOGO_DESHACER, cuerpoDeshacer(anio, null, true, null))
      .then((v) => {
        if (!vivo.current) return;
        setVista(v);
        setMarcadas(new Set(v.deshacibles.map((d) => d.id)));
      })
      .catch((e: unknown) => {
        if (vivo.current) setErrorLectura(mensajeError(e));
      })
      .finally(() => {
        if (vivo.current) setLeyendo(false);
      });
  // Vista previa al abrir (el estado se fija al llegar la respuesta).
  useEffect(() => {
    vivo.current = true;
    void cargar();
    return () => {
      vivo.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir el diálogo
  }, []);
  const leer = () => {
    setRevise(false);
    setLeyendo(true);
    setErrorLectura(null);
    accion.limpiar();
    void cargar();
  };

  const deshacer = async () => {
    if (!vista) return;
    const ids = vista.deshacibles.filter((d) => marcadas.has(d.id)).map((d) => d.id);
    const todas = ids.length === vista.deshacibles.length;
    const r = await accion.ejecutar(async () => {
      let huella = vista.huella_previa;
      if (!todas) {
        const sim = await api.post<VistaPreviaDeshacerApi>(URL_CATALOGO_DESHACER, cuerpoDeshacer(anio, ids, true, null));
        if (!mismaSeleccion(sim, ids)) throw new Error("Las láminas que se pueden deshacer cambiaron desde la vista previa: vuelve a revisarla.");
        huella = sim.huella_previa;
      }
      return api.post<ResultadoDeshacerApi>(URL_CATALOGO_DESHACER, cuerpoDeshacer(anio, todas ? null : ids, false, huella));
    });
    if (r.ok) onHecho(textoResultadoDeshacer(r.valor));
  };

  const ocupado = accion.ocupado;
  const n = marcadas.size;
  return (
    <Modal
      titulo="Deshacer catálogo"
      descripcion="Las láminas propias creadas por el catálogo que nadie decidió todavía devuelven su GML a «Otras líneas menores» y se desactivan."
      ancho="max-w-3xl"
      cerrable={!ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5!" onClick={onCerrar} disabled={ocupado}>
            Cancelar
          </Button>
          <Button variante="peligro" className="h-11! px-5!" onClick={() => void deshacer()} disabled={ocupado || !vista || n === 0 || !revise}>
            {ocupado ? "Deshaciendo…" : `Deshacer ${n === 1 ? "1 lámina" : `${n} láminas`}`}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errorLectura && (
          <Alert tono="alerta">
            <span className="block">{errorLectura}</span>
            <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => void leer()}>
              Reintentar
            </Button>
          </Alert>
        )}
        {accion.error && (
          <Alert tono="alerta" onCerrar={accion.limpiar}>
            <span className="block">{accion.error.mensaje}</span>
            <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => void leer()}>
              Volver a previsualizar
            </Button>
          </Alert>
        )}
        {leyendo && <p className="text-sm text-tinta-suave">Leyendo las láminas del catálogo…</p>}
        {vista && (
          <>
            <TablaAgrupada
              etiqueta="Láminas que se pueden deshacer"
              filas={vista.deshacibles}
              grupo={(d) => grupoDeId(d.id)}
              claveFila={(d) => d.id}
              vacio="No hay láminas del catálogo sin decisiones que deshacer."
              columnas={[
                {
                  clave: "marca",
                  titulo: "Deshacer",
                  className: "sticky left-0 z-10 bg-superficie w-12",
                  render: (d) => (
                    <Checkbox
                      checked={marcadas.has(d.id)}
                      disabled={ocupado}
                      className="h-5 w-5"
                      label={`Deshacer ${d.titulo}`}
                      onChange={(v) =>
                        setMarcadas((m) => {
                          const s = new Set(m);
                          if (v) s.add(d.id);
                          else s.delete(d.id);
                          return s;
                        })
                      }
                    />
                  ),
                },
                { clave: "id", titulo: "Id", className: "font-mono text-xs", render: (d) => d.id },
                { clave: "titulo", titulo: "Título", render: (d) => <span className="font-medium">{d.titulo}</span> },
                { clave: "gml", titulo: "GML", render: (d) => d.gml },
                { clave: "otras", titulo: "Vuelve a", className: "font-mono text-xs", render: (d) => d.otras_destino },
              ]}
            />
            {vista.no_deshacibles.length > 0 && (
              <Alert tono="neutro">
                <span className="block font-medium">No se pueden deshacer ({vista.no_deshacibles.length})</span>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {vista.no_deshacibles.map((x) => (
                    <li key={x.id} className="break-words">
                      <span className="font-mono text-xs">{x.id}</span>: {ETIQUETA_NO_DESHACIBLE[x.motivo]}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
            {vista.deshacibles.length > 0 && (
              <label className="flex min-h-11 items-center gap-3 text-sm text-tinta">
                <Checkbox checked={revise} onChange={setRevise} label="Revisé lo que se deshace" disabled={ocupado} className="h-5 w-5" />
                Revisé lo que se deshace
              </label>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
