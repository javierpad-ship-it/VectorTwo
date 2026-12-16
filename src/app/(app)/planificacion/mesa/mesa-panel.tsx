"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chips } from "@/components/ui/chips";
import { DialogoConfirmar } from "@/components/ui/dialogo-confirmar";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { api } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import type { CorridaApi, EstadoMesaApi, LaminaDetalleApi, LaminaPropiaApi, MesaApi, MesaExportarApi, OpcionesMesaApi, ParametrosMotorMesa } from "@/lib/mesa/tipos-api";
import { conPlazo, useAccion, type ErrorAccion } from "../proyeccion/use-proyeccion";
import { descargarExcelMesa, PLAZO_COBERTURA_EXCEL_MS, TEXTO_COBERTURA_SIN_TIEMPO } from "./descarga-excel";
import type { CoberturaApi } from "@/lib/cobertura/tipos-api";
import { URL_COBERTURA } from "@/components/inicio/vista-cobertura";
import { DialogoLaminaPropia } from "./desglose-gml";
import { DialogoGuardar, DialogoRetirar, DialogoVersiones } from "./dialogos-lamina";
import { BarraEscritura, DialogoEscritura, DialogoHistorial } from "./escritura-mesa";
import { Lamina } from "./lamina";
import { ListaLaminas } from "./lista-laminas";
import { PestanaCorridas } from "./pestana-corridas";
import { PestanaLaminas } from "./pestana-laminas";
import { useMesa } from "./use-mesa";
import { nombresTiendas, puedeEscribirLamina, type AlcanceEscritura } from "./vista-escritura";
import { urlExportar } from "./vista-stock";
import { cuerpoLaminaPropia, filasDesglose, gmlCoincidentes, pideConfirmarComposicion, TEXTO_CONFIRMAR_COMPOSICION, type FilaDesglose } from "./vista-composicion";
import {
  aplicarCambio,
  avisosBarra,
  calcularLamina,
  consultaPagina,
  cuerpoAjustes,
  cuerpoAprobar,
  cuerpoRetirar,
  eleccionInicial,
  esAprobada,
  filtrarLista,
  GRUPOS,
  guardarPideDialogo,
  kpisMesa,
  leerFiltrosUrl,
  limpiarFiltrosLista,
  mesCorto,
  textoGmlAOtras,
  muestraSelectorAnio,
  nombreApertura,
  sinCorridaConVigente,
  sinCorridaMotor,
  SIN_EDICIONES,
  TEXTO_SIN_CORRIDA_GUARDADO,
  TEXTO_CAMBIO_AL_VOLVER,
  textoContexto,
  textoSoloLectura,
  URL_CORRIDAS,
  urlAccionLamina,
  urlEstado,
  vecinos,
  versionesCambiadas,
  versionesDeLista,
  volverAlMixBase,
  volverAPropuesta,
  type Ediciones,
  type Eleccion,
  type FiltrosMesa,
  type PestanaMesa,
} from "./vista";

type Edicion = { clave: string | null; ediciones: Ediciones; eleccion: Eleccion | null };
type Dialogo = "guardar" | "retirar" | "versiones" | "composicion" | null;

/** Barra superior (§4.2): grupo, año, «Descargar Excel», KPIs del grupo, contexto con el selector de proyección y los avisos sin bloquear. */
function BarraSuperior({
  filtros,
  o,
  m,
  apertura,
  ocupado,
  descargando,
  onCambiar,
  onRecalcular,
  onExcel,
}: {
  filtros: FiltrosMesa;
  o: OpcionesMesaApi;
  m: MesaApi | null;
  apertura: string;
  ocupado: boolean;
  descargando: boolean;
  onCambiar: (c: Partial<FiltrosMesa>) => void;
  onRecalcular: () => void;
  onExcel: () => void;
}) {
  const anio = m?.anio ?? o.anio;
  const avisos = avisosBarra(o, m ? m.laminas.length : undefined);
  return (
    <Card>
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <Chips etiqueta="Grupo" items={GRUPOS.map((g) => ({ id: g.id, label: g.label }))} activo={filtros.grupo} onCambiar={(g) => onCambiar({ grupo: g })} className="[&>button]:min-h-11 [&>button]:px-4 [&>button]:text-sm md:[&>button]:min-h-8" />
          {muestraSelectorAnio(o) && (
            <Field label="Año" className="w-32">
              <Select className="h-11" value={String(anio)} onChange={(e) => onCambiar({ anio: Number(e.target.value) })}>
                {o.anios.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {o.solo_lectura && <Badge tono="neutro">solo lectura</Badge>}
          <span className="flex flex-wrap gap-2 sm:ml-auto">
            <Button variante="secundario" className="h-11!" onClick={onExcel} disabled={descargando || !m}>
              {descargando ? "Preparando el Excel…" : "Descargar Excel"}
            </Button>
            {!o.solo_lectura && (
              <Button variante="secundario" className="h-11!" onClick={onRecalcular} disabled={ocupado}>
                {ocupado ? "Recalculando…" : "Recalcular el motor"}
              </Button>
            )}
          </span>
        </div>
        {/* UX 10 · B4: los `<h3>` de los indicadores quedan bajo un `<h2>` (sin saltos de nivel de título). */}
        {m && <h2 className="sr-only">Resumen de la mesa</h2>}
        {m && (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {kpisMesa(m, anio, apertura).map((k) => (
              <section key={k.clave} aria-label={k.titulo} className="min-w-0 rounded-lg border border-borde px-3 py-2">
                <h3 className="text-xs leading-snug text-tinta-suave">{k.titulo}</h3>
                <p className="mt-0.5 break-words font-mono text-base font-semibold tabular-nums text-tinta">{k.valor}</p>
              </section>
            ))}
          </div>
        )}
        {m && <p className="text-sm text-tinta">{textoContexto(o, m)}</p>}
        {o.proyecciones.length > 1 && (
          <Field label="Proyección de Vector2" className="max-w-md">
            <Select className="h-11" value={filtros.proyeccion ?? o.proyecciones[0].id} onChange={(e) => onCambiar({ proyeccion: e.target.value === o.proyecciones[0].id ? null : e.target.value })}>
              {o.proyecciones.map((p, i) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                  {i === 0 ? " (la más reciente)" : ""}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {o.solo_lectura && <Alert tono="neutro">{textoSoloLectura(anio)}</Alert>}
        {avisos.length > 0 && (
          <ul className="space-y-2">
            {avisos.map((a) => (
              <li key={a.codigo}>
                <Alert tono={a.tono}>
                  <span className="block">{a.texto}</span>
                  {a.accion === "recalcular" && (
                    <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onRecalcular} disabled={ocupado}>
                      Recalcular el motor
                    </Button>
                  )}
                  {a.accion === "ver_laminas" && (
                    <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => onCambiar({ pestana: "laminas" })}>
                      {a.codigo === "catalogo_vacio" ? "Ir a la pestaña Láminas" : "Ver en la pestaña Láminas"}
                    </Button>
                  )}
                </Alert>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/**
 * Pantalla /planificacion/mesa (ficha 07j, §4.1 a §4.5): la mesa de decisión del objetivo anual por lámina. Lista a la izquierda (en el teléfono, la
 * primera vista) y la lámina abierta con su bloque de decisión, la tabla por tienda editable, el gráfico y el mix por agrupación, todo recalculado en el
 * navegador al escribir. Año, grupo, filtros, lámina, proyección y pestaña viven en la URL. Admin y planner ajustan, aprueban y retiran; recalcular con
 * otros parámetros es solo del admin [D8]. Stock, llegadas con su ventana flotante y «Descargar Excel» del grupo (E1b, §5.6 y §8).
 */
export function MesaPanel({ esAdmin = false }: { esAdmin?: boolean } = {}) {
  const params = useSearchParams();
  const pathname = usePathname();
  const filtros = useMemo(() => leerFiltrosUrl(params), [params]);
  const [comparar, setComparar] = useState(false);
  const { opciones, mesa, lamina, recargarTodo } = useMesa(filtros, comparar);
  const accion = useAccion();
  const accionCorrida = useAccion();
  const accionExcel = useAccion();
  const accionPropia = useAccion();
  /** «Darle lámina propia» abierto desde el desglose (el de la búsqueda sale de la URL, `&accion=lamina-propia`). */
  const [filaPropia, setFilaPropia] = useState<FilaDesglose | null>(null);
  const [propiaCreada, setPropiaCreada] = useState<{ texto: string; id: string } | null>(null);

  const [edicion, setEdicion] = useState<Edicion>({ clave: null, ediciones: SIN_EDICIONES, eleccion: null });
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [pendiente, setPendiente] = useState<Partial<FiltrosMesa> | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [mensajeBarra, setMensajeBarra] = useState<string | null>(null);
  // E2 (§4.7): diálogo de escritura (con su alcance) e historial de escrituras.
  const [escribir, setEscribir] = useState<AlcanceEscritura | null>(null);
  const [historial, setHistorial] = useState(false);
  const [avisoCambio, setAvisoCambio] = useState<string | null>(null);
  const [errorEstado, setErrorEstado] = useState<string | null>(null);
  // La búsqueda se escribe en un estado propio (la URL se actualiza a la par); si la URL cambia por otro lado (atrás), se toma la de la URL.
  const [texto, setTexto] = useState(filtros.q);
  const [qDeUrl, setQDeUrl] = useState(filtros.q);
  if (qDeUrl !== filtros.q) {
    setQDeUrl(filtros.q);
    setTexto(filtros.q);
  }

  const o = opciones.datos;
  const m = mesa.error === null ? mesa.datos : null;
  const anio = m?.anio ?? o?.anio ?? filtros.anio ?? new Date().getFullYear();
  const apertura = nombreApertura(o?.aperturas ?? []);
  const ctxTextos = useMemo(() => ({ anio, apertura }), [anio, apertura]);
  const d: LaminaDetalleApi | null = lamina.error === null && lamina.datos && lamina.datos.id === filtros.lamina ? lamina.datos : null;

  // Al llegar otra lámina u otra versión, la edición vuelve a lo guardado (limpiar al guardar con éxito, cambiar de lámina).
  const clave = d ? `${d.id}:${d.version}` : null;
  if (d && clave !== edicion.clave) {
    setEdicion({ clave, ediciones: SIN_EDICIONES, eleccion: eleccionInicial(d) });
    setComparar(false);
  }
  const ediciones = d && edicion.clave === clave ? edicion.ediciones : SIN_EDICIONES;
  const eleccion = d ? (edicion.clave === clave && edicion.eleccion ? edicion.eleccion : eleccionInicial(d)) : null;
  const c = useMemo(() => (d && eleccion ? calcularLamina(d, ediciones, eleccion, ctxTextos) : null), [d, ediciones, eleccion, ctxTextos]);
  const sucia = c?.sucia ?? false;

  const lista = useMemo(() => (m ? filtrarLista(m.laminas, filtros) : []), [m, filtros]);
  const v = vecinos(lista, filtros.lamina);
  /** GML resaltados en el desglose: el de `&gml=` y, si la búsqueda casa con varios de esa lámina, todos (§4.4 punto 1). */
  const resaltados = useMemo(() => {
    const s = new Set<string>();
    if (!filtros.gml) return s;
    s.add(filtros.gml);
    const l = m?.laminas.find((x) => x.id === filtros.lamina);
    if (l) for (const g of gmlCoincidentes(l, filtros.q, false)) s.add(g.gml_id);
    return s;
  }, [filtros.gml, filtros.lamina, filtros.q, m]);
  const destino = m?.proyeccion ?? null;
  const tiendasEscritura = useMemo(() => nombresTiendas(o?.aperturas ?? []), [o?.aperturas]);
  const titulos = useMemo(() => Object.fromEntries((m?.laminas ?? []).map((l) => [l.id, l.titulo])), [m?.laminas]);
  const itemAbierto = m && filtros.lamina ? (m.laminas.find((l) => l.id === filtros.lamina) ?? null) : null;
  const aprobadasSinEscribir = (m?.laminas ?? []).filter((l) => esAprobada(l.estado) && (l.escritura === "sin_escribir" || l.escritura === "escrita_otra_version")).length;

  const cambiar = useCallback(
    (cambio: Partial<FiltrosMesa>, modo: "push" | "replace" = "replace") => {
      const q = consultaPagina(aplicarCambio(filtros, cambio, o?.anio ?? null));
      const url = q === "" ? pathname : `${pathname}?${q}`;
      if (modo === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [filtros, o?.anio, pathname]
  );

  /** Un cambio que cierra la lámina abierta con cambios sin guardar pide confirmar (§4.4: salir con ajustes sin guardar). */
  const navegar = (cambio: Partial<FiltrosMesa>, modo: "push" | "replace" = "push") => {
    const destino = aplicarCambio(filtros, cambio, o?.anio ?? null);
    if (sucia && destino.lamina !== filtros.lamina) {
      setPendiente(cambio);
      return;
    }
    setMensaje(null);
    accion.limpiar();
    setAvisoCambio(null);
    cambiar(cambio, modo);
  };

  // Salir de la página (cerrar la pestaña, recargar) con cambios sin guardar: el navegador pide confirmar.
  useEffect(() => {
    if (!sucia) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sucia]);

  // §4.5: al volver a la pestaña, ¿cambió alguna versión o la corrida? Sin tiempo real.
  const recargarMesa = mesa.recargar;
  const recargarLamina = lamina.recargar;
  const recargarOpciones = opciones.recargar;
  useEffect(() => {
    if (!m) return;
    const antes = versionesDeLista(m.laminas);
    const corridaAntes = m.corrida?.id ?? null;
    const abierta = filtros.lamina;
    const h = () => {
      if (document.visibilityState !== "visible") return;
      api
        .get<EstadoMesaApi>(urlEstado(filtros))
        .then((e) => {
          setErrorEstado(null);
          const cambiadas = versionesCambiadas(antes, e.versiones);
          const otraCorrida = e.corrida_id !== corridaAntes;
          if (cambiadas.length === 0 && !otraCorrida) return;
          void recargarMesa();
          if (otraCorrida) void recargarOpciones();
          if (abierta && (cambiadas.includes(abierta) || otraCorrida)) {
            if (sucia) setAvisoCambio(TEXTO_CAMBIO_AL_VOLVER);
            else void recargarLamina();
          }
        })
        .catch((err: unknown) => setErrorEstado(`No se pudo comprobar si hubo cambios: ${mensajeError(err)}`));
    };
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, [m, filtros, sucia, recargarMesa, recargarLamina, recargarOpciones]);

  const editar = (f: (e: Ediciones) => Ediciones) => setEdicion((x) => ({ ...x, ediciones: f(x.clave === clave ? x.ediciones : SIN_EDICIONES) }));
  const onCelda = (anioClave: "cierre" | "siguiente", tiendaId: string, valor: string) => editar((e) => ({ ...e, [anioClave]: { ...e[anioClave], [tiendaId]: valor } }));
  const onMix = (id: string, valor: string) => editar((e) => ({ ...e, mix: { ...e.mix, [id]: valor } }));
  const onEleccion = (cambio: Partial<Eleccion>) => setEdicion((x) => (d ? { ...x, eleccion: { ...(x.clave === clave && x.eleccion ? x.eleccion : eleccionInicial(d)), ...cambio } } : x));

  /** Descarta lo editado y vuelve a leer la lámina (tras `409 lamina_cambio` o `fuentes_cambiaron`, o el aviso de §4.5). */
  const recargarDescartando = () => {
    if (d) setEdicion({ clave, ediciones: SIN_EDICIONES, eleccion: eleccionInicial(d) });
    accion.limpiar();
    setAvisoCambio(null);
    void recargarMesa();
    void recargarLamina();
  };

  const ctxEnvio = { anio, proyeccionId: m?.proyeccion?.id ?? d?.proyeccion?.id ?? null };

  const tras = async (texto: string) => {
    setDialogo(null);
    setMensaje(texto);
    await Promise.all([recargarMesa(), recargarLamina()]);
  };

  /**
   * `409 sin_corrida` con `corrida_id`: hay corrida vigente pero se envió otra (QA 07j E1a #1). Se relee la lámina (trae la `corrida_guardado` buena;
   * si la versión no cambió, lo editado se conserva) y el mensaje del servidor queda a la vista en el `Alert` de la lámina.
   */
  const trasSinCorrida = (e: ErrorAccion) => {
    if (sinCorridaConVigente(e)) void recargarLamina();
  };

  const enviarAjustes = async (modo: "borrador" | "reaprobar") => {
    if (!d || !c || !eleccion) return;
    setMensaje(null);
    const r = await accion.ejecutar(() => api.post<unknown>(urlAccionLamina(d.id, "ajustes"), cuerpoAjustes(d, c.viva, ediciones, eleccion, ctxEnvio, modo)));
    if (r.ok) await tras(modo === "reaprobar" ? "Ajustes guardados y lámina aprobada de nuevo." : "Ajustes guardados.");
    else {
      setDialogo(null);
      trasSinCorrida(r.error);
    }
  };

  const guardar = () => {
    if (!d || !c?.guardable) return;
    if (guardarPideDialogo(d)) setDialogo("guardar");
    else void enviarAjustes("borrador");
  };

  /** Aprobar; con el aviso `ajustes_otra_composicion` (R-P4) pide confirmar antes y manda `confirmo_composicion: true`. */
  const aprobar = async (confirmoComposicion = false) => {
    if (!d || !c || !eleccion || !c.guardable) return;
    if (!confirmoComposicion && pideConfirmarComposicion(d)) {
      setDialogo("composicion");
      return;
    }
    setMensaje(null);
    const cuerpo = cuerpoAprobar(d, c.viva, ediciones, eleccion, ctxEnvio);
    const r = await accion.ejecutar(() => api.post<unknown>(urlAccionLamina(d.id, "aprobar"), confirmoComposicion ? { ...cuerpo, confirmo_composicion: true } : cuerpo));
    if (r.ok) await tras("Lámina aprobada.");
    else if (r.error.codigo === "composicion_sin_confirmar") {
      accion.limpiar();
      setDialogo("composicion");
    } else {
      setDialogo(null);
      trasSinCorrida(r.error);
    }
  };

  // «Darle lámina propia» (§4.4 punto 3): desde el desglose (estado local) o desde la búsqueda (`&gml=…&accion=lamina-propia`).
  const filaDeUrl = d && filtros.accion === "lamina-propia" && filtros.gml ? (filasDesglose(d).find((f) => f.gml_id === filtros.gml) ?? null) : null;
  const filaDialogo = filaPropia ?? filaDeUrl;
  const cerrarPropia = () => {
    setFilaPropia(null);
    accionPropia.limpiar();
    if (filtros.accion) cambiar({ accion: null });
  };
  const darLaminaPropia = async (fila: FilaDesglose, confirmoAjustes: boolean) => {
    if (!d) return;
    setPropiaCreada(null);
    const r = await accionPropia.ejecutar(() => api.post<LaminaPropiaApi>(urlAccionLamina(d.id, "lamina-propia"), cuerpoLaminaPropia(d, fila.gml_id, confirmoAjustes)));
    if (!r.ok) {
      if (r.error.codigo === "lamina_cambio" || r.error.codigo === "gml_no_esta") void recargarLamina();
      return;
    }
    const p = r.valor;
    setFilaPropia(null);
    setPropiaCreada({ texto: p.ya_tenia ? `${fila.nombre} ya tenía lámina propia: ${p.lamina.titulo}.` : `${fila.nombre} ya tiene lámina propia: ${p.lamina.titulo}.`, id: p.lamina.id });
    if (p.otras_desactivada) {
      // La «Otras» quedó vacía y se desactivó: se abre la lámina nueva.
      cambiar({ lamina: p.lamina.id, accion: null, gml: null });
      await Promise.all([recargarMesa(), recargarOpciones()]);
      return;
    }
    if (filtros.accion) cambiar({ accion: null });
    await Promise.all([recargarMesa(), recargarLamina(), recargarOpciones()]);
  };

  const retirar = async (nota: string) => {
    if (!d) return;
    setMensaje(null);
    const r = await accion.ejecutar(() => api.post<unknown>(urlAccionLamina(d.id, "retirar"), cuerpoRetirar(anio, d.version, nota)));
    if (r.ok) await tras("Aprobación retirada. Los ajustes guardados se conservan.");
  };

  const recalcular = async (parametros: Partial<ParametrosMotorMesa> | null = null) => {
    setMensajeBarra(null);
    const r = await accionCorrida.ejecutar(() => api.post<CorridaApi>(URL_CORRIDAS, parametros ? { anio, parametros } : { anio }));
    if (!r.ok) return;
    setMensajeBarra(
      (r.valor.repetida
        ? "La corrida vigente ya tenía estos datos y parámetros: no se creó otra."
        : `Motor por tienda recalculado con venta hasta ${mesCorto(r.valor.k_prima)}. Las láminas aprobadas conservan su foto; las pendientes muestran la corrida nueva.`) +
        textoGmlAOtras(r.valor.gml_a_otras)
    );
    await recargarTodo();
  };

  /**
   * «Descargar Excel» (§8): las láminas del grupo con la proyección elegida; el libro se arma en el navegador. M16 (ficha 16 §4.6, pregunta 8): pide
   * a la par la cobertura de líneas de Inicio y suma su hoja `cobertura`, con un plazo (`PLAZO_COBERTURA_EXCEL_MS`, 30 s): si la lectura falla o no
   * llega a tiempo, el libro sale sin ella y el mensaje lo dice. La descarga de la Mesa nunca espera más que eso por la hoja de Inicio.
   */
  const descargarExcel = async () => {
    setMensajeBarra(null);
    const r = await accionExcel.ejecutar(async () => {
      const [e, cobertura] = await Promise.all([
        api.get<MesaExportarApi>(urlExportar({ anio: filtros.anio, grupo: filtros.grupo, proyeccion: filtros.proyeccion })),
        conPlazo(api.get<CoberturaApi>(URL_COBERTURA), PLAZO_COBERTURA_EXCEL_MS, TEXTO_COBERTURA_SIN_TIEMPO).then(
          (c) => ({ datos: c, error: null }),
          (err: unknown) => ({ datos: null, error: mensajeError(err) })
        ),
      ]);
      await descargarExcelMesa(e, cobertura.datos);
      return { laminas: e.laminas.length, errorCobertura: cobertura.error };
    });
    if (r.ok) {
      const n = r.valor.laminas === 1 ? "1 lámina" : `${r.valor.laminas} láminas`;
      setMensajeBarra(`Excel descargado: ${n}.${r.valor.errorCobertura ? ` Sin la hoja de cobertura de líneas: ${r.valor.errorCobertura}` : ""}`);
    }
  };

  const puedeRecalcular = o !== null && !o.solo_lectura;
  const vacio = o ? sinCorridaMotor(o) : false;

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Mesa de decisión anual</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Lámina por lámina, compara el motor por tienda con Vector2 y con el plan comercial, corrige tiendas, reparte por agrupación de marca y aprueba el cierre de {anio} y el
          objetivo de {anio + 1}. Cada aprobación queda como versión con la foto de lo que se vio.
        </p>
      </div>

      {opciones.error && (
        <Alert tono="alerta">
          <span className="block">No se pudieron leer las opciones de la mesa: {opciones.error}</span>
          <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => void recargarOpciones()}>
            Reintentar
          </Button>
        </Alert>
      )}
      {!o && !opciones.error && <p className="py-6 text-center text-sm text-tinta-suave">Cargando la mesa…</p>}

      {o && <BarraSuperior filtros={filtros} o={o} m={m} apertura={apertura} ocupado={accionCorrida.ocupado} descargando={accionExcel.ocupado} onCambiar={(x) => navegar(x)} onRecalcular={() => void recalcular()} onExcel={() => void descargarExcel()} />}

      {accionCorrida.error && (
        <Alert tono="alerta" onCerrar={accionCorrida.limpiar}>
          {accionCorrida.error.mensaje}
        </Alert>
      )}
      {accionExcel.error && (
        <Alert tono="alerta" onCerrar={accionExcel.limpiar}>
          No se pudo descargar el Excel: {accionExcel.error.mensaje}
        </Alert>
      )}
      {mensajeBarra && (
        <Alert tono="exito" onCerrar={() => setMensajeBarra(null)}>
          {mensajeBarra}
        </Alert>
      )}
      {errorEstado && (
        <Alert tono="alerta" onCerrar={() => setErrorEstado(null)}>
          {errorEstado}
        </Alert>
      )}
      {mesa.error && (
        <Alert tono="alerta">
          <span className="block">{mesa.error}</span>
          <span className="mt-2 flex flex-wrap gap-2">
            {(mesa.codigo === "proyeccion_no_encontrada" || mesa.codigo === "proyeccion_no_editable") && (
              <Button variante="secundario" className="h-11! px-5!" onClick={() => navegar({ proyeccion: null })}>
                Usar la proyección en trabajo más reciente
              </Button>
            )}
            <Button variante="secundario" className="h-11! px-5!" onClick={() => void recargarMesa()}>
              Reintentar
            </Button>
          </span>
        </Alert>
      )}

      {o && vacio && (
        <EmptyState
          titulo="Todavía no hay una corrida del motor por tienda con la venta de Vector2"
          detalle="Recalcula el motor para trabajar la mesa: las láminas pendientes muestran «—» en «Motor» hasta entonces, y el catálogo de láminas se crea con la corrida vigente."
        >
          {puedeRecalcular && (
            <Button className="h-11! px-5!" onClick={() => void recalcular()} disabled={accionCorrida.ocupado}>
              {accionCorrida.ocupado ? "Recalculando…" : "Recalcular el motor"}
            </Button>
          )}
        </EmptyState>
      )}

      {o && (
        <Tabs<PestanaMesa>
          items={[
            { id: "mesa", label: "Mesa" },
            { id: "laminas", label: "Láminas" },
            { id: "corridas", label: "Corridas" },
          ]}
          activa={filtros.pestana}
          onCambiar={(p) => cambiar({ pestana: p }, "push")}
          idBase="mesa"
          etiqueta="Secciones de la mesa"
        />
      )}

      {o && (
        <TabPanel idBase="mesa" activa={filtros.pestana} className="space-y-5">
          {filtros.pestana === "laminas" && (
            <PestanaLaminas laminas={m?.laminas ?? []} sinLamina={o.gml_sin_lamina} opciones={o} verMigracion={esAdmin} onAbrir={(id) => navegar({ lamina: id, pestana: "mesa" })} onCatalogoCambiado={() => recargarTodo()} />
          )}

          {filtros.pestana === "corridas" && <PestanaCorridas opciones={o} ocupado={accionCorrida.ocupado} onRecalcular={(p) => void recalcular(p)} />}

          {filtros.pestana === "mesa" && m && (
            <BarraEscritura proyeccion={destino} anio={anio} aprobadasSinEscribir={aprobadasSinEscribir} onEscribirTodas={() => setEscribir({ tipo: "pendientes" })} onHistorial={() => setHistorial(true)} />
          )}

          {filtros.pestana === "mesa" && (
            <div className="grid gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
              <div className={filtros.lamina ? "hidden lg:block" : "min-w-0"} data-columna="lista">
                {m ? (
                  <ListaLaminas
                    laminas={lista}
                    total={m.laminas.length}
                    mundos={m.mundos}
                    filtros={filtros}
                    texto={texto}
                    anio={anio}
                    soloLectura={o.solo_lectura}
                    cargando={mesa.cargando}
                    onTexto={(t) => {
                      setTexto(t);
                      cambiar({ q: t });
                    }}
                    onCambiar={(x) => cambiar(x)}
                    onLimpiar={() => {
                      setTexto("");
                      cambiar(limpiarFiltrosLista(filtros));
                    }}
                    onElegir={(id, gml, acc) => navegar({ lamina: id, gml: gml ?? null, accion: acc ?? null })}
                  />
                ) : (
                  !mesa.error && <p className="py-6 text-center text-sm text-tinta-suave">Cargando las láminas…</p>
                )}
              </div>
              <div className={filtros.lamina ? "min-w-0" : "hidden min-w-0 lg:block"} data-columna="lamina">
                {!filtros.lamina && <EmptyState titulo="Elige una lámina de la lista" detalle="La lista va de mayor a menor objetivo de tiendas actuales; «Otras líneas menores» al final." />}
                {filtros.lamina && lamina.error && (
                  <Alert tono="alerta">
                    <span className="block">{lamina.error}</span>
                    <span className="mt-2 flex flex-wrap gap-2">
                      {lamina.codigo === "lamina_no_encontrada" ? (
                        <Button variante="secundario" className="h-11! px-5!" onClick={() => navegar({ lamina: null })}>
                          Volver a la lista
                        </Button>
                      ) : (
                        <Button variante="secundario" className="h-11! px-5!" onClick={() => void recargarLamina()}>
                          Reintentar
                        </Button>
                      )}
                    </span>
                  </Alert>
                )}
                {filtros.lamina && !d && !lamina.error && <p className="py-6 text-center text-sm text-tinta-suave">Cargando la lámina…</p>}
                {propiaCreada && (
                  <Alert tono="exito" onCerrar={() => setPropiaCreada(null)}>
                    <span className="block">{propiaCreada.texto}</span>
                    {propiaCreada.id !== filtros.lamina && (
                      <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => navegar({ lamina: propiaCreada.id })}>
                        Abrir
                      </Button>
                    )}
                  </Alert>
                )}
                {d && c && eleccion && (
                  <Lamina
                    d={d}
                    c={c}
                    anio={anio}
                    apertura={apertura}
                    kPrima={o.k_prima}
                    eleccion={eleccion}
                    comparar={comparar}
                    anterior={v.anterior}
                    siguientePendiente={v.siguientePendiente}
                    ocupado={accion.ocupado}
                    error={dialogo === "retirar" ? null : accion.error}
                    aviso={avisoCambio}
                    mensaje={mensaje}
                    onCelda={onCelda}
                    onMix={onMix}
                    onEleccion={onEleccion}
                    onVolverPropuesta={() => editar((e) => volverAPropuesta(d, e))}
                    onVolverMixBase={() => editar((e) => volverAlMixBase(d, e))}
                    onGuardar={guardar}
                    onAprobar={() => void aprobar()}
                    resaltados={resaltados}
                    onLaminaPropia={(f) => {
                      accionPropia.limpiar();
                      setFilaPropia(f);
                    }}
                    onRetirar={() => {
                      accion.limpiar();
                      setDialogo("retirar");
                    }}
                    onVersiones={() => setDialogo("versiones")}
                    onComparar={setComparar}
                    onIr={(id) => navegar({ lamina: id })}
                    onVolver={() => navegar({ lamina: null })}
                    onRecargar={recargarDescartando}
                    onRecalcular={puedeRecalcular ? () => void recalcular() : null}
                    onCerrarError={accion.limpiar}
                    onCerrarMensaje={() => setMensaje(null)}
                    escritura={itemAbierto?.escritura ?? null}
                    onEscribir={
                      puedeEscribirLamina({ aprobada: d.aprobacion_vigente !== null, proyeccionId: destino?.id ?? null }) && !sucia
                        ? () => setEscribir({ tipo: "lamina", laminaId: d.id, titulo: d.titulo })
                        : null
                    }
                  />
                )}
              </div>
            </div>
          )}
        </TabPanel>
      )}

      {d && dialogo === "guardar" && (
        <DialogoGuardar
          titulo={d.titulo}
          ocupado={accion.ocupado}
          bloqueo={c && !c.guardable ? TEXTO_SIN_CORRIDA_GUARDADO : null}
          aviso={c?.avisoGuardado ?? null}
          onReaprobar={() => void enviarAjustes("reaprobar")}
          onSinAprobar={() => void enviarAjustes("borrador")}
          onCancelar={() => setDialogo(null)}
        />
      )}
      {d && dialogo === "retirar" && <DialogoRetirar titulo={d.titulo} ocupado={accion.ocupado} error={accion.error?.mensaje ?? null} onRetirar={(n) => void retirar(n)} onCancelar={() => setDialogo(null)} />}
      {d && dialogo === "composicion" && (
        <DialogoConfirmar
          titulo="Aprobar con otra composición"
          mensaje={TEXTO_CONFIRMAR_COMPOSICION}
          confirmar="Los revisé: aprobar"
          peligro={false}
          ocupado={accion.ocupado}
          onCancelar={() => setDialogo(null)}
          onConfirmar={() => void aprobar(true)}
        />
      )}
      {d && filaDialogo && (
        <DialogoLaminaPropia
          d={d}
          fila={filaDialogo}
          ocupado={accionPropia.ocupado}
          error={accionPropia.error?.mensaje ?? null}
          onConfirmar={(confirmo) => void darLaminaPropia(filaDialogo, confirmo)}
          onCancelar={cerrarPropia}
          onRetirarAprobacion={
            d.aprobacion_vigente && !d.solo_lectura
              ? () => {
                  cerrarPropia();
                  accion.limpiar();
                  setDialogo("retirar");
                }
              : null
          }
        />
      )}
      {d && dialogo === "versiones" && <DialogoVersiones laminaId={d.id} titulo={d.titulo} anio={filtros.anio} onCerrar={() => setDialogo(null)} />}
      {destino && escribir && (
        <DialogoEscritura proyeccion={destino} alcance={escribir} tiendas={tiendasEscritura} onCerrar={() => setEscribir(null)} onCambio={() => void recargarMesa()} />
      )}
      {/* 07k E2a (decisión 439): `?escritura=<lote>` («Ir a su deshacer» del Historial de Proyección) abre el historial con esa escritura resaltada. */}
      {destino && (historial || filtros.escritura !== null) && (
        <DialogoHistorial
          proyeccion={destino}
          titulos={titulos}
          resaltada={filtros.escritura}
          onCerrar={() => {
            setHistorial(false);
            if (filtros.escritura !== null) cambiar({ escritura: null });
          }}
          onCambio={() => void recargarMesa()}
        />
      )}
      {pendiente && (
        <DialogoConfirmar
          titulo="Hay cambios sin guardar"
          mensaje={`Tienes ajustes sin guardar en ${d?.titulo ?? "esta lámina"}. Si sales, se pierden.`}
          confirmar="Salir sin guardar"
          cancelar="Seguir editando"
          onCancelar={() => setPendiente(null)}
          onConfirmar={() => {
            const cambio = pendiente;
            setPendiente(null);
            if (d) setEdicion({ clave: null, ediciones: SIN_EDICIONES, eleccion: null });
            setMensaje(null);
            accion.limpiar();
            setAvisoCambio(null);
            cambiar(cambio, "push");
          }}
        />
      )}
    </div>
  );
}
