"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/ui/data-table";
import { Field, Select } from "@/components/ui/form";
import { TablaAgrupada } from "@/components/ui/tabla-agrupada";
import { fechaCorta } from "@/components/direccion/formato";
import { api } from "@/lib/api-client";
import { ETIQUETA_ROL } from "@/lib/auth/roles";
import type { DecisionPreviaApi, OpcionesMesaApi, ResultadoDecisionesApi, TiendaImportadaApi, VistaPreviaDecisionesApi } from "@/lib/mesa/tipos-api";
import { useAccion, useLectura } from "../../planificacion/proyeccion/use-proyeccion";
import { u } from "../../planificacion/mesa/vista";
import {
  aHex,
  anioDelArchivo,
  avisosAgregados,
  candidatosAsignables,
  claveVistaPrevia,
  cuerpoImportar,
  decisionesDeArchivos,
  elegirHuerfana,
  ELECCIONES_VACIAS,
  entradasDeArchivo,
  ETIQUETA_METODO,
  erroresDeArchivos,
  grupoDeDecision,
  grupoDeHuerfana,
  hayDatosJson,
  huellaCorta,
  malClasificadoBloqueado,
  malMarcado,
  marcarMalClasificado,
  MAX_ARCHIVO_MB,
  motivosNoImportar,
  motivosNoPrevisualizar,
  NO_IMPORTAR,
  nombreDelCuerpo,
  perfilDe,
  pideOtraVistaPrevia,
  pideVerificar,
  quitarAsignacion,
  recordarCandidatos,
  requisitosImportar,
  resumenArchivo,
  textoAprobado,
  textoAvisoDecision,
  textoClaudioHoy,
  textoFuente,
  textoMotivoHuerfana,
  textoResultado,
  textoResumenVista,
  textoTamano,
  textoTiendas,
  textoTipo,
  tonoAvisoImportacion,
  URL_IMPORTAR,
  URL_OPCIONES,
  URL_PESTANA_LAMINAS,
  URL_PREVISUALIZAR,
  usuariosDelError,
  usuariosSinPerfil,
  type ArchivoDecisiones,
  type Elecciones,
} from "./vista";

const NUM = "text-right font-mono tabular-nums whitespace-nowrap";
/** Primera columna fija: en 390 px la tabla hace scroll horizontal y el id queda a la vista. */
const FIJA = "sticky left-0 z-10 bg-superficie min-w-36";
const CLASE_ARCHIVO = "block w-full text-sm file:mr-3 file:h-11 file:rounded-md file:border file:border-borde file:bg-superficie file:px-4 file:text-sm disabled:opacity-50";

async function sha256(texto: string): Promise<string> {
  return aHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
}

/** Lee un archivo elegido: tope de tamaño, JSON y sus documentos (el `datos.json` sale con el mensaje de «ya no se importa»). */
async function leerArchivo(f: File): Promise<ArchivoDecisiones> {
  const base = { nombre: f.name, tamano: f.size, huella: "" };
  if (f.size > MAX_ARCHIVO_MB * 1024 * 1024) return { ...base, entradas: [], error: `${f.name}: pesa más de ${MAX_ARCHIVO_MB} MB; no parece un archivo de decisiones.` };
  const texto = await f.text();
  const huella = await sha256(texto);
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return { ...base, huella, entradas: [], error: `${f.name}: no es un JSON válido.` };
  }
  return { ...base, huella, entradas: entradasDeArchivo(f.name, json), error: null };
}

// ─── Requisitos (§4.2 punto 1) ───

export function Requisitos({ opciones }: { opciones: Pick<OpcionesMesaApi, "avisos" | "corrida_vigente" | "mes_nuevo" | "solo_lectura" | "anio"> }) {
  const r = requisitosImportar(opciones);
  return (
    <div className="space-y-3">
      <ol className="space-y-2">
        {r.requisitos.map((q, i) => (
          <li key={q.clave} className="flex flex-wrap items-center gap-2 text-sm text-tinta">
            <span className="font-mono text-tinta-suave">{i + 1}.</span>
            <Badge tono={q.ok ? "exito" : "aviso"}>{q.ok ? "listo" : "falta"}</Badge>
            <span>{q.texto}</span>
            {q.enlace && (
              <Link href={q.enlace.href} className="inline-flex min-h-11 items-center font-medium text-marca underline underline-offset-2 hover:text-marca-oscura">
                {q.enlace.texto}
              </Link>
            )}
          </li>
        ))}
      </ol>
      {r.soloLectura && <Alert tono="aviso">{r.soloLectura}</Alert>}
    </div>
  );
}

// ─── Vista previa (§4.2 punto 4) ───

function ListaTiendas({ titulo, tiendas }: { titulo: string; tiendas: readonly TiendaImportadaApi[] }) {
  if (tiendas.length === 0) return null;
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-tinta">{titulo}</p>
      <ul className="mt-1 space-y-0.5 text-xs">
        {tiendas.map((t) => (
          <li key={t.tienda_id} className={`flex justify-between gap-3 ${t.origen === "repartida" ? "text-tinta-suave" : "font-semibold text-tinta"}`}>
            <span className="min-w-0 break-words">
              {t.codigo} {t.nombre}
              {t.origen === "apertura" ? " (apertura)" : t.origen === "repartida" ? " · repartida" : " · ajustada"}
            </span>
            <span className="font-mono tabular-nums">{u(t.u)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** La fila desplegable con el reparto por tienda: ajustado en negrita, repartido en gris. */
function RepartoPorTienda({ d, anio }: { d: DecisionPreviaApi; anio: number }) {
  const n = d.por_tienda.cierre.length + d.por_tienda.siguiente.length;
  if (n === 0) return <span className="text-tinta-suave">—</span>;
  return (
    <details className="min-w-56">
      <summary className="min-h-11 cursor-pointer py-2.5 text-xs font-medium text-marca">Ver tiendas</summary>
      <div className="grid gap-3 pb-2">
        {d.metodo && <p className="text-xs text-tinta-suave">Las no ajustadas, {ETIQUETA_METODO[d.metodo]}.</p>}
        <ListaTiendas titulo={`Cierre ${anio}`} tiendas={d.por_tienda.cierre} />
        <ListaTiendas titulo={String(anio + 1)} tiendas={d.por_tienda.siguiente} />
      </div>
    </details>
  );
}

export function VistaPreviaDecisiones({
  p,
  elecciones,
  apertura,
  recordados,
  ocupado,
  onElecciones,
}: {
  p: VistaPreviaDecisionesApi;
  elecciones: Elecciones;
  apertura: string | null;
  recordados: Readonly<Record<string, { gml_id: string; nombre: string }[]>>;
  ocupado: boolean;
  onElecciones: (e: Elecciones) => void;
}) {
  const Y = p.anio;
  const avisos = avisosAgregados(p);
  return (
    <div className="space-y-5">
      <p className="text-sm text-tinta">{textoResumenVista(p)}</p>
      {p.repetida && <Alert tono="info">No hay nada nuevo que importar: todas las decisiones del archivo ya están en la mesa o no se pueden importar.</Alert>}
      {p.laminas.otras_vacias.length > 0 && <Alert tono="neutro">Quedan vacías y se desactivan: {p.laminas.otras_vacias.join(", ")}.</Alert>}

      {avisos.length > 0 && (
        <section className="space-y-2" aria-label="Avisos de la vista previa">
          <h3 className="text-sm font-semibold text-tinta">Avisos</h3>
          <ul className="space-y-1">
            {avisos.map((a) => (
              <li key={a.codigo} className="flex flex-wrap items-start gap-2 text-sm text-tinta">
                <Badge tono={a.tono}>{a.n}</Badge>
                <span className="min-w-0 flex-1 break-words">{a.texto}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-tinta">Decisiones a importar</h3>
        <TablaAgrupada
          etiqueta="Decisiones a importar"
          filas={p.decisiones}
          grupo={grupoDeDecision}
          claveFila={(d) => d.id}
          vacio="Ninguna decisión del archivo se importa."
          columnas={[
            {
              clave: "id",
              titulo: "Id del prototipo",
              className: FIJA,
              render: (d) => (
                <span className="block">
                  <span className="block break-all font-mono text-xs">{d.id}</span>
                  {d.titulo_prototipo && <span className="block text-xs text-tinta-suave">«{d.titulo_prototipo}»</span>}
                </span>
              ),
            },
            {
              clave: "lamina",
              titulo: "Lámina destino",
              render: (d) => (
                <span className="flex flex-wrap items-center gap-1">
                  <span className="font-mono text-xs">{d.lamina_id}</span>
                  {d.lamina_nueva && <Badge tono="marca">nueva</Badge>}
                </span>
              ),
            },
            {
              clave: "gml",
              titulo: "GML",
              render: (d) => {
                const asignada = elecciones.asignaciones[d.id];
                return (
                  <span className="flex min-w-48 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-1">
                      <span className="font-medium">{d.gml.nombre}</span>
                      {pideVerificar(d, elecciones) && <Badge tono="aviso">verificar</Badge>}
                      {d.resolucion === "asignada" && asignada?.origen === "huerfana" && <Badge tono="neutro">asignada</Badge>}
                    </span>
                    {d.mal_clasificado && (
                      <label className="flex min-h-11 items-center gap-2 text-xs text-tinta">
                        <Checkbox
                          checked={malMarcado(d, elecciones)}
                          disabled={ocupado || malClasificadoBloqueado(d)}
                          label={`${d.mal_clasificado.nombre} como mal clasificado de ${d.lamina_id}`}
                          className="h-5 w-5"
                          onChange={(v) => onElecciones(marcarMalClasificado(elecciones, d, v))}
                        />
                        + {d.mal_clasificado.nombre} como mal clasificado
                      </label>
                    )}
                    {asignada?.origen === "huerfana" && (
                      <Button variante="fantasma" tamano="sm" className="h-11! self-start md:h-8!" disabled={ocupado} onClick={() => onElecciones(quitarAsignacion(elecciones, d.id))}>
                        Quitar asignación
                      </Button>
                    )}
                  </span>
                );
              },
            },
            {
              clave: "tipo",
              titulo: "Tipo y fuente",
              render: (d) => (
                <span className="block min-w-36">
                  <span className="block">{textoTipo(d)}</span>
                  <span className="block text-xs text-tinta-suave">{textoFuente(d, Y)}</span>
                  {d.fecha_origen && (
                    <span className="block text-xs text-tinta-suave">
                      {d.por ?? "—"} · {fechaCorta(d.fecha_origen)}
                    </span>
                  )}
                </span>
              ),
            },
            { clave: "aprobado", titulo: "Aprobado", className: `${NUM} text-xs`, render: (d) => textoAprobado(d, Y, apertura) },
            { clave: "claudio", titulo: "Claudio hoy", className: `${NUM} text-xs text-tinta-suave`, render: (d) => textoClaudioHoy(d, Y) },
            { clave: "tiendas", titulo: "Tiendas ajustadas / repartidas", className: `${NUM} text-xs`, render: (d) => textoTiendas(d, Y) },
            {
              clave: "avisos",
              titulo: "Avisos",
              render: (d) =>
                d.avisos.length === 0 ? (
                  <span className="text-tinta-suave">—</span>
                ) : (
                  <ul className="min-w-56 space-y-1 text-xs">
                    {d.avisos.map((a) => (
                      <li key={a} className={tonoAvisoImportacion(a) === "aviso" ? "text-tinta" : "text-tinta-suave"}>
                        {tonoAvisoImportacion(a) === "aviso" ? "⚠ " : ""}
                        {textoAvisoDecision(a, d, Y)}
                      </li>
                    ))}
                  </ul>
                ),
            },
            { clave: "reparto", titulo: "Por tienda", render: (d) => <RepartoPorTienda d={d} anio={Y} /> },
          ]}
        />
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-tinta">Huérfanas (no se importan)</h3>
        <p className="text-xs text-tinta-suave">Con «Asignar a…», la decisión pasa a «a importar» en la siguiente vista previa. Las de láminas ya divididas (mundo con «+») no se asignan.</p>
        <TablaAgrupada
          etiqueta="Huérfanas"
          filas={p.huerfanas}
          grupo={grupoDeHuerfana}
          claveFila={(h) => h.id}
          vacio="Ninguna decisión quedó huérfana."
          columnas={[
            { clave: "id", titulo: "Id del prototipo", className: `${FIJA} break-all font-mono text-xs`, render: (h) => h.id },
            { clave: "gen", titulo: "Género", render: (h) => h.gen ?? "—" },
            { clave: "mundo", titulo: "Mundo", render: (h) => h.mundo ?? "—" },
            { clave: "titulo", titulo: "Título", render: (h) => h.titulo ?? "—" },
            { clave: "motivo", titulo: "Motivo", render: (h) => <span className="block min-w-48 text-xs">{textoMotivoHuerfana(h.motivo)}</span> },
            {
              clave: "asignar",
              titulo: "Asignar a…",
              render: (h) => {
                const candidatos = candidatosAsignables(h, recordados);
                if (candidatos.length === 0) return <span className="text-tinta-suave">—</span>;
                const actual = elecciones.asignaciones[h.id];
                const valor = actual === undefined ? "" : actual === null ? NO_IMPORTAR : actual.gml_id;
                return (
                  <Select className="h-11 min-w-48" aria-label={`Asignar ${h.id} a un GML`} value={valor} disabled={ocupado} onChange={(e) => onElecciones(elegirHuerfana(elecciones, h.id, e.target.value))}>
                    <option value="">{h.motivo === "no_importar" ? "Volver a resolver sola" : "Sin asignar"}</option>
                    {candidatos.map((c) => (
                      <option key={c.gml_id} value={c.gml_id}>
                        {c.nombre}
                      </option>
                    ))}
                    <option value={NO_IMPORTAR}>No importar</option>
                  </Select>
                );
              },
            },
          ]}
        />
      </section>

      {(p.ya_importadas.length > 0 || p.con_versiones_posteriores.length > 0) && (
        <section className="grid gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-lg border border-borde p-3">
            <h3 className="text-xs font-medium uppercase tracking-wide text-tinta-suave">Ya importadas ({p.ya_importadas.length})</h3>
            <p className="mt-1 break-words font-mono text-xs text-tinta">{p.ya_importadas.join(", ") || "—"}</p>
          </div>
          <div className="min-w-0 rounded-lg border border-borde p-3">
            <h3 className="text-xs font-medium uppercase tracking-wide text-tinta-suave">Con versiones hechas en la mesa ({p.con_versiones_posteriores.length})</h3>
            <p className="mt-1 break-words font-mono text-xs text-tinta">{p.con_versiones_posteriores.join(", ") || "—"}</p>
            <p className="mt-1 text-xs text-tinta-suave">No se tocan.</p>
          </div>
        </section>
      )}
    </div>
  );
}

/** Usuarios del prototipo (§4.2 punto 3): una fila por identificador con su perfil (la propuesta del servidor por nombre, cambiable). */
export function UsuariosPrototipo({ p, elecciones, ocupado, onElecciones }: { p: VistaPreviaDecisionesApi; elecciones: Elecciones; ocupado: boolean; onElecciones: (e: Elecciones) => void }) {
  const sin = usuariosSinPerfil(p, elecciones);
  return (
    <div className="space-y-2">
      <DataTable
        etiqueta="Usuarios del prototipo"
        columnas={[
          { clave: "por", titulo: "Identificador", className: FIJA, render: (x) => <span className="font-medium">{x.por}</span> },
          { clave: "n", titulo: "Decisiones", className: NUM, render: (x) => x.decisiones },
          {
            clave: "perfil",
            titulo: "Perfil",
            render: (x) => (
              <Select
                className="h-11 min-w-48"
                aria-label={`Perfil de ${x.por}`}
                value={perfilDe(x, elecciones)}
                disabled={ocupado}
                onChange={(e) => onElecciones({ ...elecciones, usuarios: { ...elecciones.usuarios, [x.por]: e.target.value } })}
              >
                <option value="">Sin asignar</option>
                {p.perfiles.map((pf) => (
                  <option key={pf.id} value={pf.id}>
                    {pf.nombre} ({ETIQUETA_ROL[pf.rol]})
                  </option>
                ))}
              </Select>
            ),
          },
        ]}
        filas={p.usuarios}
        claveFila={(x) => x.por}
        vacio="Las decisiones a importar no traen usuarios."
      />
      {sin.length > 0 && <p className="text-xs font-medium text-alerta">Sin perfil: {sin.join(", ")}.</p>}
    </div>
  );
}

/** El resultado de importar (§4.2 punto 5), con las omitidas y su motivo en español. */
export function ResultadoImportacion({ r, onCerrar }: { r: ResultadoDecisionesApi; onCerrar: () => void }) {
  return (
    <Alert tono={r.repetida ? "info" : "exito"} onCerrar={onCerrar}>
      <span className="block">{textoResultado(r)}</span>
      {r.omitidas.length > 0 && (
        <>
          <span className="mt-1 block font-medium">No se importaron ({r.omitidas.length}):</span>
          <ul className="mt-0.5 list-disc pl-5 text-xs">
            {r.omitidas.map((o) => (
              <li key={o.id} className="break-words">
                <span className="font-mono">{o.id}</span>: {o.texto}
              </li>
            ))}
          </ul>
        </>
      )}
      {!r.repetida && (
        <Link href="/planificacion/mesa" className="mt-1 inline-flex min-h-11 items-center font-medium underline underline-offset-2">
          Abrir la mesa
        </Link>
      )}
    </Alert>
  );
}

/**
 * Pantalla /administracion/mesa-importar, «Migración del prototipo (una vez)» (ficha E1c «Láminas desde Vector2», §4.2). Solo admin. Pide el
 * catálogo de láminas creado y la corrida de Claudio vigente; el admin elige el archivo de decisiones (el `datos.json` ya no se importa), lo lee
 * el navegador, revisa la vista previa (perfiles, «verificar», [D9] desmarcable, huérfanas con «Asignar a…») e importa con la huella de esa vista
 * previa. Repetir con el mismo archivo no crea nada («No había nada nuevo que importar»).
 */
export function Importador() {
  const opciones = useLectura<OpcionesMesaApi>(URL_OPCIONES);
  const accion = useAccion();
  const [archivos, setArchivos] = useState<ArchivoDecisiones[]>([]);
  const [archivo, setArchivo] = useState<{ nombre: string; huella: string } | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [errorLectura, setErrorLectura] = useState<string | null>(null);
  const [elecciones, setElecciones] = useState<Elecciones>(ELECCIONES_VACIAS);
  const [vistaPrevia, setVistaPrevia] = useState<{ datos: VistaPreviaDecisionesApi; clave: string } | null>(null);
  const [recordados, setRecordados] = useState<Record<string, { gml_id: string; nombre: string }[]>>({});
  const [revisado, setRevisado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoDecisionesApi | null>(null);

  const o = opciones.datos;
  const req = o ? requisitosImportar(o) : null;
  const decisiones = useMemo(() => decisionesDeArchivos(archivos), [archivos]);
  const errores = erroresDeArchivos(archivos);
  const datosJson = hayDatosJson(archivos);
  const anio = anioDelArchivo(decisiones);
  const clave = claveVistaPrevia({ archivo, decisiones, elecciones });
  const p = vistaPrevia?.datos ?? null;
  const vieja = vistaPrevia !== null && vistaPrevia.clave !== clave;
  const noPrevisualizar = motivosNoPrevisualizar({ puedeSeguir: req?.puedeSeguir ?? false, decisiones: decisiones.length, anioError: anio.error, datosJson });
  const noImportar = motivosNoImportar({ vistaPrevia: p, vieja, revisado, elecciones });
  const apertura = o?.aperturas[0]?.nombre ?? null;

  const elegirArchivos = async (lista: FileList | null) => {
    const fs = lista ? [...lista] : [];
    setResultado(null);
    setVistaPrevia(null);
    setRevisado(false);
    setElecciones(ELECCIONES_VACIAS);
    setRecordados({});
    setErrorLectura(null);
    accion.limpiar();
    if (fs.length === 0) {
      setArchivos([]);
      setArchivo(null);
      return;
    }
    setLeyendo(true);
    try {
      const leidos = await Promise.all(fs.map(leerArchivo));
      const huella = leidos.length === 1 ? leidos[0].huella : await sha256(leidos.map((a) => a.huella).join("\n"));
      setArchivos(leidos);
      setArchivo({ nombre: nombreDelCuerpo(leidos), huella });
    } catch (e) {
      setArchivos([]);
      setArchivo(null);
      setErrorLectura(`No se pudo leer el archivo: ${e instanceof Error ? e.message : "error inesperado"}.`);
    } finally {
      setLeyendo(false);
    }
  };

  const previsualizar = async () => {
    if (!archivo || clave === null) return;
    setResultado(null);
    setRevisado(false);
    const cuerpo = cuerpoImportar({ archivo, decisiones, elecciones, usuariosVista: p?.usuarios ?? null, simular: true });
    const r = await accion.ejecutar(() => api.post<VistaPreviaDecisionesApi>(URL_PREVISUALIZAR, cuerpo));
    if (!r.ok) return;
    setRecordados((x) => recordarCandidatos(x, r.valor));
    setVistaPrevia({ datos: r.valor, clave });
  };

  const importar = async () => {
    if (!archivo || !p) return;
    const cuerpo = cuerpoImportar({ archivo, decisiones, elecciones, usuariosVista: p.usuarios, simular: false, huellaPrevia: p.huella_previa });
    const r = await accion.ejecutar(() => api.post<ResultadoDecisionesApi>(URL_IMPORTAR, cuerpo));
    if (!r.ok) return;
    setResultado(r.valor);
    setRevisado(false);
    setVistaPrevia(null);
  };

  const errorUsuarios = usuariosDelError(accion.error?.detalle);

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Migración del prototipo (una vez)</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Trae a la mesa las decisiones que ya se tomaron en el prototipo. Las láminas y las cifras salen de Vector2: del prototipo solo se importa el archivo de decisiones. El archivo se lee en
          este navegador y al servidor solo va lo ya revisado. Importar dos veces el mismo archivo no crea nada nuevo.
        </p>
      </div>

      {resultado && <ResultadoImportacion r={resultado} onCerrar={() => setResultado(null)} />}
      {accion.error && (
        <Alert tono="alerta" onCerrar={accion.limpiar}>
          <span className="block">{accion.error.mensaje}</span>
          {errorUsuarios.length > 0 && <span className="mt-1 block text-xs">Sin perfil: {errorUsuarios.join(", ")}.</span>}
          {accion.error.codigo === "sin_catalogo" && (
            <Link href={URL_PESTANA_LAMINAS} className="mt-1 inline-flex min-h-11 items-center font-medium underline underline-offset-2">
              Ir a la pestaña Láminas
            </Link>
          )}
          {pideOtraVistaPrevia(accion.error.codigo) && p && (
            <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => void previsualizar()} disabled={accion.ocupado}>
              Volver a previsualizar
            </Button>
          )}
        </Alert>
      )}

      <Card titulo="1 · Requisitos" descripcion="En este orden: primero el catálogo de láminas, después la corrida de Claudio vigente." nivel={2}>
        {opciones.error && (
          <Alert tono="alerta">
            <span className="block">No se pudieron leer los requisitos: {opciones.error}</span>
            <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={() => void opciones.recargar()}>
              Reintentar
            </Button>
          </Alert>
        )}
        {opciones.cargando && !o && <p className="text-sm text-tinta-suave">Revisando los requisitos…</p>}
        {o && <Requisitos opciones={o} />}
      </Card>

      <Card titulo="2 · Archivo de decisiones" descripcion="El archivo único del prototipo ({ id: documento }) o documentos sueltos (.json). No el datos.json: ya no se importa." nivel={2}>
        <Field label="Archivo de decisiones (.json)" hint="Puedes elegir varios documentos sueltos a la vez; un id repetido cuenta una vez (gana el último).">
          <input type="file" multiple accept=".json,application/json" disabled={!req?.puedeSeguir || leyendo || accion.ocupado} onChange={(e) => void elegirArchivos(e.target.files)} className={CLASE_ARCHIVO} />
        </Field>
        {leyendo && <p className="mt-2 text-sm text-tinta-suave" aria-live="polite">Leyendo el archivo…</p>}
        {errorLectura && (
          <div className="mt-3">
            <Alert tono="alerta">{errorLectura}</Alert>
          </div>
        )}
        {datosJson && (
          <div className="mt-3">
            <Alert tono="alerta">Este archivo es el datos.json del prototipo: ya no se importa. Sube el archivo de decisiones.</Alert>
          </div>
        )}
        {archivos.length > 0 && (
          <div className="mt-3 space-y-3">
            <DataTable
              etiqueta="Archivos leídos"
              columnas={[
                { clave: "nombre", titulo: "Archivo", className: FIJA, render: (a) => <span className="break-all">{a.nombre}</span> },
                { clave: "tamano", titulo: "Tamaño", className: NUM, render: (a) => textoTamano(a.tamano) },
                { clave: "huella", titulo: "Huella", render: (a) => <span className="font-mono text-xs">{a.huella ? huellaCorta(a.huella) : "—"}</span> },
                { clave: "n", titulo: "Decisiones leídas", className: NUM, render: (a) => resumenArchivo(a).decisiones },
                { clave: "anio", titulo: "Año de las claves", className: NUM, render: (a) => resumenArchivo(a).anio },
              ]}
              filas={archivos}
              claveFila={(a) => `${a.nombre}-${a.huella}`}
            />
            {errores.length > 0 && !datosJson && (
              <Alert tono="aviso">
                <span className="block font-medium">Entradas que se omiten ({errores.length}):</span>
                <ul className="mt-1 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs">
                  {errores.map((e, i) => (
                    <li key={i} className="break-words">
                      {e}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
            {decisiones.length > 0 && (
              <p className="text-sm text-tinta">
                {decisiones.length === 1 ? "1 decisión válida" : `${decisiones.length} decisiones válidas`}
                {anio.anio !== null ? ` del año ${anio.anio}` : ""}.
              </p>
            )}
          </div>
        )}
        <div className="mt-4 space-y-2">
          <Button className="h-11! px-5!" onClick={() => void previsualizar()} disabled={noPrevisualizar.length > 0 || accion.ocupado || leyendo}>
            {accion.ocupado ? "Un momento…" : p ? "Actualizar la vista previa" : "Ver la vista previa"}
          </Button>
          {noPrevisualizar.length > 0 && archivos.length > 0 && (
            <ul className="space-y-0.5 text-xs text-tinta-suave">
              {noPrevisualizar.map((m) => (
                <li key={m}>· {m}</li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {p && (
        <>
          {vieja && <Alert tono="aviso">Cambiaste el archivo o las asignaciones: pulsa «Actualizar la vista previa» antes de importar.</Alert>}

          <Card titulo="3 · Usuarios del prototipo" descripcion="Una fila por identificador de «por» o «ajustado_por». Cada decisión se registra a nombre del perfil elegido." nivel={2}>
            <UsuariosPrototipo p={p} elecciones={elecciones} ocupado={accion.ocupado} onElecciones={setElecciones} />
          </Card>

          <Card titulo="4 · Vista previa" nivel={2}>
            <VistaPreviaDecisiones p={p} elecciones={elecciones} apertura={apertura} recordados={recordados} ocupado={accion.ocupado} onElecciones={setElecciones} />
          </Card>

          <Card titulo="5 · Importar" nivel={2}>
            <div className="space-y-3">
              <p className="text-xs text-tinta-suave">
                Se importa exactamente esta vista previa (huella <span className="font-mono">{huellaCorta(p.huella_previa)}</span>): si algo cambió en la mesa desde entonces, el servidor pedirá
                otra.
              </p>
              <label className="inline-flex min-h-11 items-center gap-2 text-sm text-tinta">
                <Checkbox label="Revisé la vista previa" checked={revisado} onChange={setRevisado} disabled={accion.ocupado} className="h-5 w-5" />
                Revisé la vista previa
              </label>
              {noImportar.length > 0 && (
                <ul className="space-y-0.5 text-xs text-tinta-suave">
                  {noImportar.map((m) => (
                    <li key={m}>· {m}</li>
                  ))}
                </ul>
              )}
              <Button className="h-11! px-5!" onClick={() => void importar()} disabled={noImportar.length > 0 || accion.ocupado}>
                {accion.ocupado ? "Importando…" : "Importar"}
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
