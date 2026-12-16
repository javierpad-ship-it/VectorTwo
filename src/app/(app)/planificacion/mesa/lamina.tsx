"use client";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { BotonVolver } from "@/components/ui/boton-volver";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Switch } from "@/components/ui/switch";
import { fechaCorta } from "@/components/direccion/formato";
import type { ErrorAccion } from "../proyeccion/use-proyeccion";
import type { EstadoEscritura, LaminaDetalleApi } from "@/lib/mesa/tipos-api";
import { BloqueDecision } from "./bloque-decision";
import { DesgloseGml } from "./desglose-gml";
import { badgeEscritura } from "./vista-escritura";
import { GraficoTiendas } from "./grafico-tiendas";
import { TablaAgrupaciones } from "./tabla-agrupaciones";
import { TablaTiendas } from "./tabla-tiendas";
import { muestraDesglose, type FilaDesglose } from "./vista-composicion";
import { accionDeErrorLamina, GRUPOS, TEXTO_GRUPOS_GMLE, TEXTO_SIN_CORRIDA_GUARDADO, textoAprobacion, textoCorridaTabla, textoMix, tonoAviso, u, type Eleccion, type LaminaCalculada } from "./vista";

const ETIQUETA_TEMPORADA: Record<string, string> = { invierno: "invierno", verano: "verano", todo_el_ano: "todo el año" };

/** El error de una acción de la lámina, con la acción que corresponde a su código (§3.5, §4.5). El mensaje del servidor se muestra siempre. */
export function ErrorLamina({ error, onRecargar, onRecalcular, onCerrar }: { error: ErrorAccion; onRecargar: () => void; onRecalcular: (() => void) | null; onCerrar: () => void }) {
  const accion = accionDeErrorLamina(error);
  return (
    <Alert tono="alerta" onCerrar={onCerrar}>
      <span className="block">{error.mensaje}</span>
      {accion === "recargar_lamina" && (
        <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onRecargar}>
          Recargar la lámina
        </Button>
      )}
      {accion === "recalcular" && onRecalcular && (
        <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onRecalcular}>
          Recalcular el motor
        </Button>
      )}
    </Alert>
  );
}

/**
 * La lámina abierta (§4.4): cabecera, bloque de decisión, tabla por tienda, gráfico, agrupaciones, grupos de GMLE y «Cómo proyecta el motor por tienda».
 * Presentacional: el estado de edición y las acciones viven en el panel. En el teléfono ocupa la pantalla y trae «Volver» a la lista.
 */
export function Lamina({
  d,
  c,
  anio,
  apertura,
  kPrima,
  eleccion,
  comparar,
  anterior,
  siguientePendiente,
  ocupado,
  error,
  aviso,
  mensaje,
  onCelda,
  onMix,
  onEleccion,
  onVolverPropuesta,
  onVolverMixBase,
  onGuardar,
  onAprobar,
  onRetirar,
  onVersiones,
  onComparar,
  onIr,
  onVolver,
  onRecargar,
  onRecalcular,
  onCerrarError,
  onCerrarMensaje,
  resaltados = new Set<string>(),
  onLaminaPropia = null,
  escritura = null,
  onEscribir = null,
}: {
  d: LaminaDetalleApi;
  c: LaminaCalculada;
  anio: number;
  apertura: string;
  kPrima: string | null;
  eleccion: Eleccion;
  comparar: boolean;
  anterior: string | null;
  siguientePendiente: string | null;
  ocupado: boolean;
  error: ErrorAccion | null;
  /** Aviso de §4.5: otra persona guardó la lámina y aquí hay cambios sin guardar. */
  aviso: string | null;
  mensaje: string | null;
  onCelda: (anioClave: "cierre" | "siguiente", tiendaId: string, texto: string) => void;
  onMix: (agrupacionId: string, texto: string) => void;
  onEleccion: (e: Partial<Eleccion>) => void;
  onVolverPropuesta: () => void;
  onVolverMixBase: () => void;
  onGuardar: () => void;
  onAprobar: () => void;
  onRetirar: () => void;
  onVersiones: () => void;
  onComparar: (v: boolean) => void;
  onIr: (id: string) => void;
  onVolver: () => void;
  onRecargar: () => void;
  onRecalcular: (() => void) | null;
  onCerrarError: () => void;
  onCerrarMensaje: () => void;
  /** E1c (§4.4): GML resaltados en el desglose (vienen de la búsqueda, `&gml=`). */
  resaltados?: ReadonlySet<string>;
  /** E1c (§4.4 punto 3): «Darle lámina propia» desde el desglose; `null` = sin la acción. */
  onLaminaPropia?: ((fila: FilaDesglose) => void) | null;
  /** E2 (§4.3): estado de escritura de la lámina en la proyección mirada. */
  escritura?: EstadoEscritura | null;
  /** E2 (§4.7): «Escribir en Vector2» (simula y abre la vista previa). `null` si no está aprobada o no hay proyección en trabajo. */
  onEscribir?: (() => void) | null;
}) {
  const escrita = badgeEscritura(escritura);
  const grupo = GRUPOS.find((g) => g.id === d.grupo)?.label ?? d.grupo;
  const aprobadaEl = d.aprobacion_vigente ? fechaCorta(d.aprobacion_vigente.fecha_origen ?? d.aprobacion_vigente.at) : null;
  /** «Comparar con la corrida vigente» se ofrece con aprobación vigente y una corrida que no es la vigente (la importada, la de la foto). */
  const ofreceComparar = d.aprobacion_vigente !== null && d.corrida !== null;
  const verComparacion = ofreceComparar && d.corrida !== null && !d.corrida.vigente && !comparar ? () => onComparar(true) : null;
  /** Junto a «Guardar ajustes»: por qué no se puede guardar, o con qué corrida se guarda. */
  const notaGuardado = c.editable ? (c.guardable ? c.avisoGuardado : TEXTO_SIN_CORRIDA_GUARDADO) : null;
  return (
    <article className="min-w-0 space-y-4" aria-label={`Lámina ${d.titulo}`}>
      <div className="flex flex-wrap items-center gap-2">
        <BotonVolver tamano="md" className="h-11! lg:hidden" onClick={onVolver}>
          Volver
        </BotonVolver>
        <div className="ml-auto flex gap-2">
          <Button variante="secundario" className="h-11!" onClick={() => anterior && onIr(anterior)} disabled={!anterior}>
            Anterior
          </Button>
          <Button variante="secundario" className="h-11!" onClick={() => siguientePendiente && onIr(siguientePendiente)} disabled={!siguientePendiente}>
            Siguiente pendiente
          </Button>
        </div>
      </div>

      <Card>
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-tinta-suave">
            {grupo} · {d.es_otras ? "Otras líneas menores" : (d.mundo ?? "—")} · {d.genero}
          </p>
          <h2 className="break-words text-xl font-semibold text-tinta">{d.titulo}</h2>
          <ul className="flex flex-wrap gap-1.5" aria-label="GML de la lámina">
            {d.gml.map((g) => (
              <li key={g.id} className={`inline-flex items-center gap-1 rounded-full border border-borde px-2 py-0.5 text-xs ${g.activo ? "text-tinta" : "text-tinta-suave line-through"}`}>
                {g.nombre}
                {g.temporada_motor && <span className="text-tinta-suave">· {ETIQUETA_TEMPORADA[g.temporada_motor] ?? g.temporada_motor}</span>}
                {g.rol === "mal_clasificado" && <Badge tono="aviso">mal clasificado</Badge>}
                {!g.activo && <span className="sr-only">(inactivo)</span>}
              </li>
            ))}
          </ul>
          {d.nota_lamina && <p className="text-sm text-tinta-suave">{d.nota_lamina}</p>}
          {d.avisos.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Avisos de la lámina">
              {d.avisos.map((a, i) => (
                <li key={`${a.codigo}-${i}`}>
                  <Badge tono={tonoAviso(a)}>{a.texto}</Badge>
                </li>
              ))}
            </ul>
          )}
          {d.solo_lectura && <Badge tono="neutro">solo lectura</Badge>}
          {(escrita || onEscribir) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-borde pt-2">
              {escrita && <Badge tono={escrita.tono}>{escrita.texto}</Badge>}
              {onEscribir && (
                <Button variante="secundario" className="h-11! px-5!" onClick={onEscribir} disabled={ocupado}>
                  Escribir en Vector2
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      {aviso && (
        <Alert tono="aviso">
          <span className="block">{aviso}</span>
          <Button variante="secundario" className="mt-2 h-11! px-5!" onClick={onRecargar}>
            Recargar la lámina
          </Button>
        </Alert>
      )}
      {error && <ErrorLamina error={error} onRecargar={onRecargar} onRecalcular={onRecalcular} onCerrar={onCerrarError} />}
      {mensaje && (
        <Alert tono="exito" onCerrar={onCerrarMensaje}>
          {mensaje}
        </Alert>
      )}
      {d.corrida === null && <Alert tono="aviso">No hay corrida del motor por tienda para esta lámina: pulsa «Recalcular el motor» para poder ajustarla y aprobarla.</Alert>}

      <Card titulo="Decisión" nivel={3}>
        <BloqueDecision
          anio={anio}
          apertura={apertura}
          opcionesCierre={c.opcionesCierre}
          opcionesSiguiente={c.opcionesSiguiente}
          eleccion={eleccion}
          aperturas={c.viva.aperturas}
          editable={c.editable}
          motivos={c.motivos}
          textoAprobacion={textoAprobacion(d)}
          hayAprobacion={d.aprobacion_vigente !== null}
          avisoGuardado={c.avisoGuardado}
          ocupado={ocupado}
          onEleccion={onEleccion}
          onVerComparacion={verComparacion}
          onAprobar={onAprobar}
          onRetirar={onRetirar}
          onVersiones={onVersiones}
        />
      </Card>

      <Card titulo="Por tienda" descripcion={textoCorridaTabla(d.corrida)} nivel={3}>
        <div className="space-y-3">
          {ofreceComparar && d.corrida !== null && (
            <Switch checked={comparar} onChange={onComparar} label="Comparar con la corrida vigente" disabled={d.corrida.vigente && !comparar} />
          )}
          <TablaTiendas d={d} viva={c.viva} anio={anio} editable={c.editable} comparar={comparar} onCelda={onCelda} />
          {c.editable && (
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" className="h-11!" onClick={onVolverPropuesta} disabled={ocupado}>
                Volver a la propuesta
              </Button>
              <Button className="h-11! px-5!" onClick={onGuardar} disabled={ocupado || !c.guardable || !c.ajustesSinGuardar || c.viva.errores || c.agrupaciones.hayErrores}>
                {ocupado ? "Guardando…" : "Guardar ajustes"}
              </Button>
            </div>
          )}
          {notaGuardado && <p className="min-w-0 text-xs break-words text-tinta-suave">{notaGuardado}</p>}
          <GraficoTiendas viva={c.viva} anio={anio} />
        </div>
      </Card>

      {muestraDesglose(d) && (
        <Card titulo="Desglose por GML" descripcion="Los GML de esta lámina, de mayor a menor venta. A uno que vende lo suficiente se le puede dar lámina propia." nivel={3}>
          <DesgloseGml d={d} anio={anio} kPrima={kPrima} resaltados={resaltados} ocupado={ocupado} onLaminaPropia={(f) => onLaminaPropia?.(f)} />
        </Card>
      )}

      <Card titulo="Por agrupación de marca" nivel={3}>
        <TablaAgrupaciones d={d} vivas={c.agrupaciones} total={c.total} anio={anio} kPrima={kPrima} editable={c.editable} aprobadaEl={aprobadaEl} onMix={onMix} onVolverMixBase={onVolverMixBase} />
      </Card>

      {d.grupos_gmle && d.grupos_gmle.length > 0 && (
        <Card titulo="Por grupo de GMLE" descripcion={TEXTO_GRUPOS_GMLE} nivel={3}>
          <DataTable
            etiqueta="Por grupo de GMLE"
            columnas={[
              { clave: "grupo", titulo: "Grupo", render: (g) => <span className="font-medium">{g.grupo}</span> },
              { clave: "descripcion", titulo: "Descripción", render: (g) => <span className="text-tinta-suave">{g.descripcion ?? "—"}</span> },
              { clave: "estado", titulo: "Estado", render: (g) => (g.por_definir ? <Badge tono="aviso">por definir</Badge> : g.es_resto ? "resto" : "") },
              { clave: "mix", titulo: "Mix guardado", className: "text-right font-mono tabular-nums", render: (g) => textoMix(g.mix) },
              { clave: "u", titulo: `${anio + 1} u`, className: "text-right font-mono tabular-nums", render: (g) => u(g.unidades_siguiente) },
            ]}
            filas={d.grupos_gmle}
            claveFila={(g) => g.id}
          />
        </Card>
      )}

      {d.como_se_proyecta.length > 0 && (
        <details className="rounded-xl border border-borde bg-superficie px-5 py-3 text-sm">
          <summary className="min-h-11 cursor-pointer py-2 font-medium text-tinta">Cómo proyecta el motor por tienda</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-tinta-suave">
            {d.como_se_proyecta.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
