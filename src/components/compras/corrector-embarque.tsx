"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TarjetaRadio } from "@/components/ui/opciones-grandes";
import { normalizarCodigo } from "@/lib/compras/agrupadores/codigos";
import { useOpciones } from "@/lib/compras/agrupadores/use-agrupadores";
import type { OpcionEmbarqueApi } from "@/lib/compras/agrupadores/tipos-api";
import type { PorCorregirApi } from "@/lib/compras/tipos-api";
import { ModalEmbarque } from "./agrupadores/modal-embarque";
import { CabeceraCorrector, type PropsCorrector } from "./corrector-comun";
import { notaCreadoAlImportar } from "./corrector-viaje";
import { EditorEntregas } from "./editor-entregas";
import { crearCorreccion, textoDelGrupo, textoEntregas } from "./vista-correcciones";

type GrupoEmbarque = Extract<PorCorregirApi, { campo: "embarque" }>;
type Candidato = GrupoEmbarque["candidatos"][number];

export const AVISO_PAQUETE_SE_VACIA = "El PAQUETE del archivo se vacía: era de otro embarque.";

/** «EMB-261201 · paquete PQ-2701, ingreso 2027-01» o «EMB-261201 · ingreso 2026-12». */
export function textoCandidatoEmbarque(c: Pick<Candidato, "codigo" | "mes_destino" | "paquete">): string {
  return c.paquete ? `${c.codigo} · paquete ${c.paquete.codigo}, ingreso ${c.mes_destino}` : `${c.codigo} · ingreso ${c.mes_destino}`;
}

/** Los embarques a los que se puede asignar (ni cancelados ni recibidos), sin los que ya van como candidatos, por mes y código. */
export function otrosEmbarques(embarques: readonly OpcionEmbarqueApi[], candidatos: readonly Pick<Candidato, "id">[]): OpcionEmbarqueApi[] {
  const ya = new Set(candidatos.map((c) => c.id));
  return embarques
    .filter((e) => e.estado !== "cancelado" && e.estado !== "recibido" && !ya.has(e.id))
    .sort((a, b) => a.periodo_llegada.localeCompare(b.periodo_llegada) || a.codigo.localeCompare(b.codigo, "es"));
}

/** El día 15 del mes de las filas (`aaaa-mm-15`): el Ingreso CD propuesto al crear el embarque. */
export const quinceDelMes = (mes: string | null): string | null => (mes && /^\d{4}-\d{2}$/.test(mes) ? `${mes}-15` : null);

/** El valor de la opción elegida: `embarque|paquete` (paquete vacío = sin paquete). */
const valorDe = (embarque: string, paquete: string | null) => `${embarque}|${paquete ?? ""}`;

/**
 * El corrector de EMBARQUE, por (código, mes de las filas) (ficha 08n §4.3, B1): los candidatos del mes de las filas (embarque, o embarque y
 * paquete abierto), un selector con los demás asignables, [Nuevo embarque] con `ModalEmbarque` prellenado y con `mesRequerido`, e [Importar
 * sin embarque] (también vacía PAQUETE). Si las filas traían PAQUETE y el elegido no lo lleva, lo dice. Con `llegada_distinta_del_embarque`
 * ofrece además «o cambia el mes de las filas», con el editor de entregas de cada una (una corrección de entregas por fila).
 */
export function CorrectorEmbarque({ grupo, alcance, ctx, onCerrar }: PropsCorrector<"embarque">) {
  const idBase = useId();
  const opciones = useOpciones(true);
  const datos = opciones.datos;
  const texto = textoDelGrupo(grupo);
  const [elegido, setElegido] = useState("");
  const [creando, setCreando] = useState(false);
  const [intento, setIntento] = useState(false);
  const [editandoFila, setEditandoFila] = useState<number | null>(null);
  const otros = datos ? otrosEmbarques(datos.embarques, grupo.candidatos) : [];
  const donde = { valor: texto, mes: grupo.mes };
  const [embarqueId, paqueteId] = elegido === "" ? ["", ""] : elegido.split("|");
  const elegidoCandidato = grupo.candidatos.find((c) => c.id === embarqueId && (c.paquete?.id ?? "") === paqueteId) ?? null;
  const elegidoOtro = elegidoCandidato ? null : (datos?.embarques.find((e) => e.id === embarqueId) ?? null);
  const pierdePaquete = grupo.con_paquete && elegido !== "" && paqueteId === "";
  const cambiaMes = grupo.motivo === "llegada_distinta_del_embarque";
  // El mes del embarque del archivo (para proponerlo en el editor de entregas de cada fila).
  const mesDelEmbarque = datos?.embarques.find((e) => normalizarCodigo(e.codigo) === normalizarCodigo(texto))?.periodo_llegada ?? "";

  function guardar(embarque: { id: string; codigo: string } | null, paquete: { id: string; codigo: string } | null, creado: boolean) {
    const c = crearCorreccion(
      { campo: "embarque", donde, embarque_id: embarque?.id ?? null, paquete_id: embarque ? (paquete?.id ?? null) : null },
      { texto: embarque ? (paquete ? `${embarque.codigo} · ${paquete.codigo}` : embarque.codigo) : "sin embarque", antes: `«${texto}»`, filas: grupo.filas },
    );
    if (creado) ctx.onMaestroCreado([c]);
    else ctx.onCorregir(c);
    onCerrar();
  }

  function usar() {
    setIntento(true);
    if (elegidoCandidato) guardar({ id: elegidoCandidato.id, codigo: elegidoCandidato.codigo }, elegidoCandidato.paquete, false);
    else if (elegidoOtro) guardar({ id: elegidoOtro.id, codigo: elegidoOtro.codigo }, null, false);
  }

  const omitida = (fila: number) => ctx.omitidas.find((o) => o.fila === fila);
  const filaEditada = editandoFila === null ? null : omitida(editandoFila);
  const totalFila = editandoFila === null ? null : ctx.unidadesDeFila(editandoFila);

  return (
    <>
      <Modal
        titulo={`Embarque «${texto}»`}
        descripcion={alcance}
        onCerrar={onCerrar}
        ancho="max-w-2xl"
        pantallaCompleta
        enPortal
        pie={
          <>
            <Button variante="secundario" className="w-full sm:w-auto" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button variante="secundario" className="w-full sm:w-auto" onClick={() => guardar(null, null, false)} disabled={ctx.ocupado}>
              Importar sin embarque
            </Button>
            <Button className="w-full sm:w-auto" onClick={usar} disabled={ctx.ocupado}>
              Usar este embarque
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <CabeceraCorrector alcance={alcance} detalle={grupo.detalle} />
          {opciones.error && <Alert onReintentar={() => void opciones.recargar()}>{opciones.error}</Alert>}
          {intento && elegido === "" && <Alert>Elige un embarque, créalo o importa sin embarque.</Alert>}
          {grupo.candidatos.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-tinta">{grupo.mes ? `Embarques que ingresan en ${grupo.mes}` : "Embarques posibles"}</legend>
              {grupo.candidatos.map((c) => {
                const v = valorDe(c.id, c.paquete?.id ?? null);
                return (
                  <TarjetaRadio
                    key={v}
                    name={`${idBase}-embarque`}
                    valor={v}
                    elegido={elegido === v}
                    onElegir={setElegido}
                    titulo={textoCandidatoEmbarque(c)}
                    descripcion={[c.nombre, c.viaje ? `viaje ${c.viaje.codigo}` : null].filter(Boolean).join(" · ")}
                  />
                );
              })}
            </fieldset>
          )}
          <Field label={grupo.candidatos.length > 0 ? "U otro embarque" : "Embarque"} hint="Con su mes de ingreso al stock: si no es el de las filas, no entrarán.">
            <Select className="h-11 sm:h-10" value={elegidoOtro ? elegido : ""} onChange={(e) => setElegido(e.target.value === "" ? "" : valorDe(e.target.value, null))} disabled={datos === null}>
              <option value="">{datos === null ? "Cargando los embarques…" : "Elige…"}</option>
              {otros.map((e) => (
                <option key={e.id} value={e.id}>
                  {`${e.codigo} · ${e.nombre} · ingreso ${e.periodo_llegada}`}
                </option>
              ))}
            </Select>
          </Field>
          {pierdePaquete && <Alert tono="aviso">{AVISO_PAQUETE_SE_VACIA}</Alert>}
          <div className="space-y-1">
            <Button variante="secundario" className="w-full tactil:min-h-11 sm:w-auto" onClick={() => setCreando(true)} disabled={datos === null || ctx.ocupado}>
              Nuevo embarque
            </Button>
            <p className="text-xs text-tinta-suave">Se abre el formulario de embarque con el código del archivo y el Ingreso CD en el mes de las filas.</p>
          </div>
          {cambiaMes && (
            <div className="space-y-2 rounded-md border border-borde p-3">
              <p className="text-sm font-semibold text-tinta">O cambia el mes de las filas</p>
              <p className="text-xs text-tinta-suave">Si el embarque está bien y la fecha de la fila no, corrige sus entregas.</p>
              <ul className="space-y-2">
                {grupo.filas.map((f) => {
                  const o = omitida(f);
                  return (
                    <li key={f} className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <span className="min-w-0 break-words">
                        Fila <span className="num">{f}</span>
                        {o ? ` · ${o.referencia} · línea ${o.linea_ordinal}` : ""}
                      </span>
                      <Button variante="secundario" tamano="sm" className="w-full tactil:min-h-11 sm:w-auto" onClick={() => setEditandoFila(f)} disabled={!o || ctx.ocupado}>
                        Editar entregas
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </Modal>
      {creando && datos && (
        <ModalEmbarque
          embarque={null}
          viajes={datos.viajes}
          asignables={datos.asignables}
          perfilId={ctx.perfilId}
          puertos={datos.puertos}
          origenes={datos.origenes ?? []}
          codigosExistentes={datos.codigos?.embarques ?? datos.embarques.map((e) => e.codigo)}
          viajeInicial={grupo.crear.viaje_id}
          inicial={{ codigo: grupo.crear.codigo, nombre: grupo.crear.codigo ?? texto, llegada: grupo.crear.fecha_ingreso_cd ?? quinceDelMes(grupo.mes) ?? undefined, tipo: "importacion", nota: notaCreadoAlImportar(ctx.archivoNombre) }}
          mesRequerido={grupo.mes ? { mes: grupo.mes, filas: grupo.filas.length } : null}
          onCerrar={() => setCreando(false)}
          onGuardado={(e, creado) => {
            setCreando(false);
            if (creado) guardar({ id: e.id, codigo: e.codigo }, null, true);
          }}
          onRecargar={() => opciones.recargar()}
        />
      )}
      {editandoFila !== null && filaEditada && (
        <EditorEntregas
          titulo={`Entregas de la fila ${editandoFila}`}
          alcance={`Fila ${editandoFila} · ${filaEditada.proveedor} · ${filaEditada.referencia} · línea ${filaEditada.linea_ordinal}`}
          detalle={grupo.detalle}
          inicial={[{ mes: mesDelEmbarque, unidades: totalFila === null ? "" : String(totalFila) }]}
          total={totalFila}
          conEmbarque
          ocupado={ctx.ocupado}
          onCerrar={() => setEditandoFila(null)}
          onUsar={(entregas) => {
            const fila = editandoFila;
            setEditandoFila(null);
            ctx.onCorregir(
              crearCorreccion(
                { campo: "entregas", donde: { fila, referencia: filaEditada.referencia.trim(), linea_ordinal: filaEditada.linea_ordinal.trim() }, entregas },
                { texto: textoEntregas(entregas), antes: `la fila ${fila}`, filas: [fila] },
              ),
            );
          }}
        />
      )}
    </>
  );
}
