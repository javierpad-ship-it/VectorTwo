"use client";

import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/ui/data-table";
import { Field, Select } from "@/components/ui/form";
import { api } from "@/lib/api-client";
import { normalizarPrototipo } from "@/lib/mesa/importar";
import type { ResultadoImportacionApi, VistaPreviaImportacionApi } from "@/lib/mesa/tipos-api";
import { useAccion, useLectura } from "../../planificacion/proyeccion/use-proyeccion";
import {
  aHex,
  claveMal,
  claveVistaPrevia,
  cuerpoImportar,
  decisionesDeArchivo,
  decisionesValidas,
  ELECCIONES_VACIAS,
  huellaCorta,
  malClasificadosPropuestos,
  motivosNoImportar,
  tarjetasVistaPrevia,
  textoOmitido,
  textoResultado,
  textoTamano,
  URL_IMPORTAR,
  URL_MUNDOS,
  URL_PREVISUALIZAR,
  usuariosDelPrototipo,
  usuariosIniciales,
  usuariosSinPerfil,
  type DecisionLeida,
  type Elecciones,
  type PrototipoLeido,
} from "./vista";

type Mundo = { id: string; nombre: string; activo?: boolean };

/** Auditoría 07j E1a M-2: tope antes de leer, para que un archivo enorme no cuelgue la pestaña (el servidor corta además a 6 MB). */
const MAX_ARCHIVO_MB = 20;

async function leerArchivo(f: File): Promise<{ texto: string; huella: string }> {
  if (f.size > MAX_ARCHIVO_MB * 1024 * 1024) throw new Error(`pesa más de ${MAX_ARCHIVO_MB} MB; no parece un archivo del prototipo`);
  const texto = await f.text();
  const huella = aHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return { texto, huella };
}

function parsear(texto: string): { valor: unknown; error: string | null } {
  try {
    return { valor: JSON.parse(texto), error: null };
  } catch {
    return { valor: null, error: "no es un JSON válido" };
  }
}

/** Las tarjetas y listas de la vista previa (§4.6 paso 5). */
export function VistaPrevia({ p }: { p: VistaPreviaImportacionApi }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {tarjetasVistaPrevia(p).map((t) => (
        <section key={t.clave} aria-label={t.titulo} className="min-w-0 rounded-lg border border-borde p-3">
          <h3 className="text-xs font-medium uppercase tracking-wide text-tinta-suave">{t.titulo}</h3>
          <p className="mt-1 text-sm font-semibold text-tinta">{t.valor}</p>
          {t.detalle.length > 0 && (
            <ul className="mt-1 max-h-48 space-y-0.5 overflow-y-auto text-xs text-tinta-suave">
              {t.detalle.map((d, i) => (
                <li key={i} className="break-words">
                  {d}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/**
 * Pantalla /administracion/mesa-importar (ficha 07j, §4.6): el admin elige el `datos.json` del prototipo y los documentos de decisiones (un `.json` con todas o varios sueltos,
 * sin `.zip`), los lee y normaliza el navegador, asigna los usuarios del prototipo, el mundo vacío y los mal clasificados, revisa la vista previa e
 * importa. Repetir con los mismos archivos no crea nada («No había nada nuevo que importar»).
 */
export function Importador() {
  const mundos = useLectura<Mundo[]>(URL_MUNDOS);
  const accion = useAccion();
  const [prototipo, setPrototipo] = useState<PrototipoLeido | null>(null);
  const [errorPrototipo, setErrorPrototipo] = useState<string | null>(null);
  const [leidas, setLeidas] = useState<DecisionLeida[]>([]);
  const [elecciones, setElecciones] = useState<Elecciones>(ELECCIONES_VACIAS);
  const [vistaPrevia, setVistaPrevia] = useState<{ datos: VistaPreviaImportacionApi; clave: string } | null>(null);
  const [revisado, setRevisado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoImportacionApi | null>(null);
  const [leyendo, setLeyendo] = useState(false);

  const decisiones = useMemo(() => decisionesValidas(leidas), [leidas]);
  const usuarios = useMemo(() => usuariosDelPrototipo(decisiones), [decisiones]);
  const clave = claveVistaPrevia({ prototipo, decisiones, elecciones });
  const vieja = vistaPrevia !== null && vistaPrevia.clave !== clave;
  const p = vistaPrevia?.datos ?? null;
  const motivos = motivosNoImportar({ vistaPrevia: p, vieja, revisado, elecciones });
  const mundosActivos = (mundos.datos ?? []).filter((m) => m.activo !== false);

  const elegirPrototipo = async (archivos: FileList | null) => {
    const f = archivos?.[0];
    setResultado(null);
    setVistaPrevia(null);
    setErrorPrototipo(null);
    if (!f) {
      setPrototipo(null);
      return;
    }
    setLeyendo(true);
    try {
      const { texto, huella } = await leerArchivo(f);
      const j = parsear(texto);
      if (j.error) {
        setPrototipo(null);
        setErrorPrototipo(`${f.name}: ${j.error}.`);
        return;
      }
      const n = normalizarPrototipo(j.valor);
      if ("error" in n) {
        setPrototipo(null);
        setErrorPrototipo(`${f.name}: ${n.error}`);
        return;
      }
      setPrototipo({ nombre: f.name, tamano: f.size, huella, meta: n.meta, laminas: n.laminas });
    } catch (e) {
      setPrototipo(null);
      setErrorPrototipo(`No se pudo leer ${f.name}: ${e instanceof Error ? e.message : "error inesperado"}`);
    } finally {
      setLeyendo(false);
    }
  };

  const elegirDecisiones = async (archivos: FileList | null) => {
    setResultado(null);
    setVistaPrevia(null);
    const lista = archivos ? [...archivos] : [];
    setLeyendo(true);
    try {
      const r: DecisionLeida[] = [];
      for (const f of lista) {
        let leido: { texto: string; huella: string };
        try {
          leido = await leerArchivo(f);
        } catch (e) {
          r.push({ nombre: f.name, tamano: f.size, huella: "", ok: false, error: `${f.name}: ${e instanceof Error ? e.message : "no se pudo leer"}.` });
          continue;
        }
        const { texto, huella } = leido;
        const base = { nombre: f.name, tamano: f.size, huella };
        const j = parsear(texto);
        if (j.error) {
          r.push({ ...base, ok: false, error: `${f.name}: ${j.error}.` });
          continue;
        }
        r.push(...decisionesDeArchivo(base, j.valor));
      }
      setLeidas(r);
    } finally {
      setLeyendo(false);
    }
  };

  const previsualizar = async () => {
    if (!prototipo) return;
    setResultado(null);
    setRevisado(false);
    const cuerpo = cuerpoImportar({ prototipo, decisiones, elecciones, simular: true });
    const r = await accion.ejecutar(() => api.post<VistaPreviaImportacionApi>(URL_PREVISUALIZAR, cuerpo));
    if (!r.ok) return;
    const primera = vistaPrevia === null;
    // La primera vista previa propone los mal clasificados ([D9]) y los perfiles que reconoce; el admin los confirma o los cambia.
    const nuevas: Elecciones = {
      ...elecciones,
      usuarios: usuariosIniciales(r.valor, elecciones.usuarios),
      malClasificados: primera && Object.keys(elecciones.malClasificados).length === 0 ? malClasificadosPropuestos(r.valor) : elecciones.malClasificados,
    };
    setElecciones(nuevas);
    // Si las elecciones cambiaron con las propuestas, la vista previa ya no corresponde: se marca vieja para repetirla con ellas.
    setVistaPrevia({ datos: r.valor, clave: claveVistaPrevia({ prototipo, decisiones, elecciones }) ?? "" });
  };

  const importar = async () => {
    if (!prototipo || !p) return;
    const cuerpo = cuerpoImportar({ prototipo, decisiones, elecciones, simular: false, huellaPrevia: p.huella_previa });
    const r = await accion.ejecutar(() => api.post<ResultadoImportacionApi>(URL_IMPORTAR, cuerpo));
    if (r.ok) {
      setResultado(r.valor);
      setRevisado(false);
      setVistaPrevia(null);
    }
  };

  const sinPerfil = p ? usuariosSinPerfil(p, elecciones) : [];

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Migración del prototipo (una vez)</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Trae al sistema las láminas, el plan de Luis, la corrida del prototipo y las decisiones ya tomadas en el prototipo «Mesa de decisión». Los archivos se leen en este navegador; al
          servidor solo va lo ya revisado. Importar dos veces los mismos archivos no crea nada nuevo.
        </p>
      </div>

      {accion.error && (
        <Alert tono="alerta" onCerrar={accion.limpiar}>
          {accion.error.mensaje}
        </Alert>
      )}
      {resultado && (
        <Alert tono={resultado.repetida ? "info" : "exito"} onCerrar={() => setResultado(null)}>
          <span className="block">{textoResultado(resultado)}</span>
          {resultado.omitidos.length > 0 && (
            <ul className="mt-1 min-w-0 list-disc pl-5 text-xs">
              {resultado.omitidos.map((o, i) => (
                <li key={i} className="break-words">
                  {textoOmitido(o)}
                </li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      <Card titulo="1 · Archivos" nivel={2}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="datos.json del prototipo">
            <input type="file" accept=".json,application/json" onChange={(e) => void elegirPrototipo(e.target.files)} className="block w-full text-sm file:mr-3 file:h-11 file:rounded-md file:border file:border-borde file:bg-superficie file:px-4 file:text-sm" />
          </Field>
          <Field
            label="Documentos de decisiones (.json)"
            hint="Un archivo con todas las decisiones (un objeto cuyas claves son los ids de lámina) o varios archivos sueltos, cuyo id es el nombre del archivo sin «.json»."
          >
            <input type="file" multiple accept=".json,application/json" onChange={(e) => void elegirDecisiones(e.target.files)} className="block w-full text-sm file:mr-3 file:h-11 file:rounded-md file:border file:border-borde file:bg-superficie file:px-4 file:text-sm" />
          </Field>
        </div>
        {leyendo && <p className="mt-2 text-sm text-tinta-suave">Leyendo archivos…</p>}
        {errorPrototipo && (
          <div className="mt-3">
            <Alert tono="alerta">{errorPrototipo}</Alert>
          </div>
        )}
        {prototipo && (
          <p className="mt-3 text-sm text-tinta">
            {prototipo.nombre} · {textoTamano(prototipo.tamano)} · huella <span className="font-mono">{huellaCorta(prototipo.huella)}</span> · {prototipo.laminas.length} láminas · corte {prototipo.meta.corte}
          </p>
        )}
        {leidas.length > 0 && (
          <div className="mt-3">
            <DataTable
              etiqueta="Documentos de decisiones"
              columnas={[
                { clave: "nombre", titulo: "Archivo", render: (d) => <span className="break-all">{d.nombre}</span> },
                { clave: "tamano", titulo: "Tamaño", className: "whitespace-nowrap text-right", render: (d) => textoTamano(d.tamano) },
                { clave: "huella", titulo: "Huella", render: (d) => <span className="font-mono text-xs">{huellaCorta(d.huella)}</span> },
                { clave: "estado", titulo: "Estado", render: (d) => (d.ok ? <Badge tono="exito">{d.decision.d26 && d.decision.d27 ? "aprobación" : "ajustes"}</Badge> : <span className="text-xs text-alerta">{d.error} Se omite.</span>) },
              ]}
              filas={leidas}
              claveFila={(d) => `${d.nombre}-${d.huella}`}
            />
          </div>
        )}
        <div className="mt-4">
          <Button className="h-11! px-5!" onClick={() => void previsualizar()} disabled={!prototipo || accion.ocupado || leyendo}>
            {accion.ocupado ? "Un momento…" : p ? "Actualizar la vista previa" : "Ver la vista previa"}
          </Button>
        </div>
      </Card>

      {p && (
        <>
          {vieja && <Alert tono="aviso">Cambiaste archivos o elecciones: vuelve a pedir la vista previa antes de importar.</Alert>}

          <Card titulo="2 · Usuarios del prototipo" descripcion="Una fila por identificador de «por» o «ajustado_por». Sin asignarlos todos no se puede importar." nivel={2}>
            <DataTable
              etiqueta="Usuarios del prototipo"
              columnas={[
                { clave: "por", titulo: "Identificador", render: (x) => <span className="font-medium">{x.por}</span> },
                { clave: "n", titulo: "Decisiones", className: "text-right", render: (x) => x.decisiones },
                {
                  clave: "perfil",
                  titulo: "Perfil",
                  render: (x) => (
                    <Select
                      className="h-11 min-w-48"
                      aria-label={`Perfil de ${x.por}`}
                      value={elecciones.usuarios[x.por] ?? x.perfil_id ?? ""}
                      onChange={(e) => setElecciones((s) => ({ ...s, usuarios: { ...s.usuarios, [x.por]: e.target.value } }))}
                    >
                      <option value="">Sin asignar</option>
                      {p.perfiles.map((pf) => (
                        <option key={pf.id} value={pf.id}>
                          {pf.nombre} ({pf.rol})
                        </option>
                      ))}
                    </Select>
                  ),
                },
              ]}
              filas={p.usuarios.length > 0 ? p.usuarios : usuarios.map((x) => ({ ...x, perfil_id: null }))}
              claveFila={(x) => x.por}
              vacio="Las decisiones no traen usuarios."
            />
            {sinPerfil.length > 0 && <p className="mt-2 text-xs text-alerta">Sin perfil: {sinPerfil.join(", ")}.</p>}
          </Card>

          <Card titulo="3 · Mundo vacío" descripcion="Algunos GML del prototipo vienen sin mundo («SUBGÉNERO ·  · LÍNEA»). Sin elegir, quedan sin resolver." nivel={2}>
            {mundos.error && <Alert tono="alerta">No se pudieron leer los mundos: {mundos.error}</Alert>}
            <Field label="El mundo vacío del prototipo es…" className="max-w-sm">
              <Select className="h-11" value={elecciones.mundoVacioId ?? ""} onChange={(e) => setElecciones((s) => ({ ...s, mundoVacioId: e.target.value || null }))}>
                <option value="">Ninguno (quedan sin resolver)</option>
                {mundosActivos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            {p.laminas.mundo_vacio.length > 0 && <p className="mt-2 text-xs text-tinta-suave">{p.laminas.mundo_vacio.length} GML con mundo vacío.</p>}
          </Card>

          <Card titulo="4 · Mal clasificados" descripcion="GML de una lámina cuyo mundo no es el de la lámina. Marcado, va con su GML destino y deja de contar como «varios mundos»." nivel={2}>
            <DataTable
              etiqueta="Mal clasificados"
              columnas={[
                { clave: "lamina", titulo: "Lámina", render: (x) => x.lamina_id },
                { clave: "gml", titulo: "GML", render: (x) => <span className="break-words">{x.gml}</span> },
                { clave: "mundo", titulo: "Su mundo", render: (x) => x.mundo },
                {
                  clave: "marca",
                  titulo: "Mal clasificado",
                  render: (x) => {
                    const k = claveMal(x.lamina_id, x.gml);
                    const marcado = k in elecciones.malClasificados;
                    return (
                      <Checkbox
                        label={`${x.gml} mal clasificado`}
                        checked={marcado}
                        className="h-5! w-5!"
                        onChange={(v) =>
                          setElecciones((s) => {
                            const mc = { ...s.malClasificados };
                            if (v) mc[k] = x.candidatos_destino[0] ?? "";
                            else delete mc[k];
                            return { ...s, malClasificados: mc };
                          })
                        }
                      />
                    );
                  },
                },
                {
                  clave: "destino",
                  titulo: "GML destino",
                  render: (x) => {
                    const k = claveMal(x.lamina_id, x.gml);
                    if (!(k in elecciones.malClasificados)) return <span className="text-tinta-suave">—</span>;
                    return (
                      <Select className="h-11 min-w-48" aria-label={`Destino de ${x.gml}`} value={elecciones.malClasificados[k]} onChange={(e) => setElecciones((s) => ({ ...s, malClasificados: { ...s.malClasificados, [k]: e.target.value } }))}>
                        <option value="">Elige el destino</option>
                        {x.candidatos_destino.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </Select>
                    );
                  },
                },
              ]}
              filas={p.laminas.gml_de_otro_mundo}
              claveFila={(x) => claveMal(x.lamina_id, x.gml)}
              vacio="Ninguna lámina tiene GML de otro mundo."
            />
          </Card>

          <Card titulo="5 · Vista previa" nivel={2}>
            <VistaPrevia p={p} />
          </Card>

          <Card titulo="6 · Importar" nivel={2}>
            <div className="space-y-3">
              <label className="inline-flex min-h-11 items-center gap-2 text-sm text-tinta">
                <Checkbox label="Revisé la vista previa" checked={revisado} onChange={setRevisado} className="h-5! w-5!" />
                Revisé la vista previa
              </label>
              {motivos.length > 0 && (
                <ul className="space-y-0.5 text-xs text-tinta-suave">
                  {motivos.map((m) => (
                    <li key={m}>· {m}</li>
                  ))}
                </ul>
              )}
              <Button className="h-11! px-5!" onClick={() => void importar()} disabled={motivos.length > 0 || accion.ocupado}>
                {accion.ocupado ? "Importando…" : "Importar"}
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
