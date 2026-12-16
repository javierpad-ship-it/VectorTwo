"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import type { BloquesApi, ProyeccionApi, RespuestaProyeccionApi } from "@/lib/proyeccion/tipos-api";
import { DISPONIBILIDAD_MINIMA, RAMPA_MADURACION, UMBRAL_COLA_LARGA, UMBRAL_DISPONIBILIDAD } from "@/lib/proyeccion/tipos-api";
import { AlertaError, BotonCancelarOCerrar, BotonEnlace, TextoOperacionEnCurso } from "./comunes";
import { ComposicionBloques } from "./composicion-bloques";
import { ayudaRestoProvisional, restoAprobadoReciente, restoDeFoto, textoRestoDeFoto } from "./crecimientos-vista";
import { textoFalloTrasCerrar } from "./operacion-larga-vista";
import { useAccion, useOperacionLarga } from "./use-proyeccion";
import { leerDisponibilidadMinima, leerEntero, leerPorcentaje, leerRampa, leerUmbralDisponibilidad, RUTA_APROBAR_CRECIMIENTOS, mesAaaaMm, mesesElegibles, nombrePorDefecto, textoPerfilApertura, textoTendencia, textoRampa } from "./vista";

const ID_FORM = "form-proyeccion";

/** Casillas de la rampa de maduración (de 1 a 6 valores). */
function CamposRampa({ textos, onCambio, disabled }: { textos: readonly string[]; onCambio: (t: string[]) => void; disabled: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {textos.map((v, i) => (
        <Field key={i} label={`Mes ${i + 1}`} className="w-16">
          <Input
            inputMode="decimal"
            value={v}
            disabled={disabled}
            onChange={(e) => onCambio(textos.map((x, j) => (j === i ? e.target.value : x)))}
            className="h-9 text-center font-mono"
          />
        </Field>
      ))}
    </div>
  );
}

const casillasDeRampa = (rampa: readonly number[]): string[] => Array.from({ length: 6 }, (_, i) => (rampa[i] === undefined ? "" : String(rampa[i])));

/**
 * Nueva proyección (ficha 07, paso 1) o edición de sus parámetros. Nombre, «datos hasta» (arranca en el último mes
 * cerrado y solo se puede retroceder dentro del año en curso), Resto provisional del año siguiente, rampa de
 * maduración (sin rampa por defecto: `1 · 1 · 1`; con el perfil observado de las aperturas históricas como referencia),
 * umbral de cola larga, umbral y mínimo de disponibilidad y, al crear, «copiar decisiones de» otra proyección del mismo año. Debajo, la composición de los
 * bloques de tiendas que el sistema deduce de Tiendas. Al crear se calcula: puede tardar.
 */
export function FormularioProyeccion({
  estado,
  proyeccion,
  bloques,
  perfiles,
  copiarDeInicial,
  onCerrar,
  onGuardada,
  onIrACrecimientos,
  onFalloTrasCerrar,
}: {
  estado: RespuestaProyeccionApi;
  /** Con proyección, se editan sus parámetros; sin ella, se crea una nueva. */
  proyeccion?: ProyeccionApi;
  bloques: BloquesApi;
  perfiles: { tienda: string; ratios: number[] }[];
  /** Al crear, la proyección de la que se copian las decisiones de entrada («Copiar para seguir»). */
  copiarDeInicial?: string;
  onCerrar: () => void;
  onGuardada: (p: ProyeccionApi) => Promise<void> | void;
  /** Al editar, el Resto provisional ya no se escribe aquí: se ve el Resto de la foto y se puede ir a la pestaña Crecimientos. */
  onIrACrecimientos?: () => void;
  /** Si la operación falla después de que se cerró la ventana con «Cerrar», el error va al panel (no se traga). */
  onFalloTrasCerrar?: (mensaje: string) => void;
}) {
  const editando = proyeccion !== undefined;
  const ultimo = estado.datos.ultimo_mes_cerrado;
  const anioBase = editando ? proyeccion.anio_en_curso : Number((ultimo ?? estado.datos.hasta ?? "0000").slice(0, 4));
  const [nombre, setNombre] = useState(editando ? proyeccion.nombre : nombrePorDefecto(anioBase));
  const [hasta, setHasta] = useState(editando ? mesAaaaMm(proyeccion.hasta_periodo) : ultimo ? mesAaaaMm(ultimo) : "");
  // 0.12.1 (06d): este campo es el Resto PROVISIONAL: se usa solo mientras no haya un Resto aprobado para el año. Desde 0.14.0 (06e) se aplica sobre
  // el año en curso CORREGIDO del Niño. Al copiar, arranca con el del origen.
  const [crecimiento, setCrecimiento] = useState(() => {
    if (editando) return String(proyeccion.parametros.crecimiento_pct_defecto);
    const origen = copiarDeInicial ? estado.proyecciones.find((p) => p.id === copiarDeInicial) : undefined;
    return String(origen ? origen.parametros.crecimiento_pct_defecto : 0);
  });
  const [rampa, setRampa] = useState<string[]>(casillasDeRampa(editando ? proyeccion.parametros.rampa_maduracion : RAMPA_MADURACION));
  const [cola, setCola] = useState(String(editando ? proyeccion.parametros.umbral_cola_larga : UMBRAL_COLA_LARGA));
  const [disponibilidad, setDisponibilidad] = useState(String(editando ? (proyeccion.parametros.umbral_disponibilidad ?? UMBRAL_DISPONIBILIDAD) : UMBRAL_DISPONIBILIDAD));
  // 0.20.0 · M7 i (método 6): bajo esta disponibilidad la cola larga no se corrige (de 0 al umbral de disponibilidad; 0.25 por defecto).
  const [minima, setMinima] = useState(String(editando ? (proyeccion.parametros.disponibilidad_minima ?? DISPONIBILIDAD_MINIMA) : DISPONIBILIDAD_MINIMA));
  const [copiarDe, setCopiarDe] = useState(copiarDeInicial ?? "");
  const [motivo, setMotivo] = useState<string | null>(null);
  const accion = useAccion();
  const operacionLarga = useOperacionLarga(accion.ocupado);
  const operacion = editando ? "parametros" : copiarDe ? "copiar" : "crear";

  const mesesHasta = ultimo ? mesesElegibles(editando ? `${proyeccion.anio_en_curso}-12` : ultimo).filter((m) => !ultimo || m <= mesAaaaMm(ultimo)) : [];
  const mismoAnio = estado.proyecciones.filter((p) => p.anio_en_curso === anioBase && (!editando || p.id !== proyeccion.id));
  const sinMeses = !editando && !ultimo;
  const rampaActual = leerRampa(rampa);

  async function enviar(e?: React.FormEvent) {
    e?.preventDefault();
    if (accion.ocupado) return;
    if (nombre.trim() === "") return setMotivo("El nombre es obligatorio.");
    const g = leerPorcentaje(crecimiento);
    if (!g.ok) return setMotivo(g.motivo);
    const r = leerRampa(rampa);
    if (!r.ok) return setMotivo(r.motivo);
    const c = leerEntero(cola, "El umbral de cola larga");
    if (!c.ok) return setMotivo(c.motivo);
    const u = leerUmbralDisponibilidad(disponibilidad);
    if (!u.ok) return setMotivo(u.motivo);
    const m = leerDisponibilidadMinima(minima, u.valor);
    if (!m.ok) return setMotivo(m.motivo);
    setMotivo(null);
    const parametros = { crecimiento_pct_defecto: g.valor, rampa_maduracion: r.valor, umbral_cola_larga: c.valor, umbral_disponibilidad: u.valor, disponibilidad_minima: m.valor };
    let cuerpoEdicion: Record<string, unknown> | null = null;
    if (editando) {
      // Al editar solo se manda lo que cambió: un parámetro igual no debe dejar la proyección «pendiente de recalcular».
      const p0 = proyeccion.parametros;
      const cambiados: Record<string, unknown> = {};
      // El Resto provisional no se manda: solo se fija al crear (el PATCH respondería `usar_crecimientos`); el aprobado se aprueba en Curvas.
      if (parametros.umbral_cola_larga !== p0.umbral_cola_larga) cambiados.umbral_cola_larga = parametros.umbral_cola_larga;
      if (parametros.umbral_disponibilidad !== (p0.umbral_disponibilidad ?? UMBRAL_DISPONIBILIDAD)) cambiados.umbral_disponibilidad = parametros.umbral_disponibilidad;
      if (parametros.disponibilidad_minima !== (p0.disponibilidad_minima ?? DISPONIBILIDAD_MINIMA)) cambiados.disponibilidad_minima = parametros.disponibilidad_minima;
      if (textoRampa(parametros.rampa_maduracion) !== textoRampa(p0.rampa_maduracion)) cambiados.rampa_maduracion = parametros.rampa_maduracion;
      cuerpoEdicion = {
        ...(nombre.trim() !== proyeccion.nombre ? { nombre: nombre.trim() } : {}),
        ...(hasta !== "" && hasta !== mesAaaaMm(proyeccion.hasta_periodo) ? { hasta_periodo: hasta } : {}),
        ...(Object.keys(cambiados).length > 0 ? { parametros: cambiados } : {}),
      };
      if (Object.keys(cuerpoEdicion).length === 0) {
        onCerrar();
        return;
      }
    }
    operacionLarga.empezar();
    const res = await accion.ejecutar(() =>
      editando
        ? api.patch<ProyeccionApi>(`/api/proyeccion/proyecciones/${proyeccion.id}`, cuerpoEdicion)
        : api.post<ProyeccionApi>("/api/proyeccion/proyecciones", { nombre: nombre.trim(), ...(hasta ? { hasta_periodo: hasta } : {}), parametros, ...(copiarDe ? { copiar_de: copiarDe } : {}) })
    );
    // Con la ventana ya cerrada («Cerrar» durante la operación): el error va al panel y no se vuelve a llamar a `onCerrar` (cerraría otro diálogo).
    if (!res.ok) {
      if (operacionLarga.seCerro()) onFalloTrasCerrar?.(textoFalloTrasCerrar(operacion, res.error.mensaje));
      return;
    }
    await onGuardada(res.valor);
    if (!operacionLarga.seCerro()) onCerrar();
  }

  function cerrarEnCurso() {
    operacionLarga.cerrarEnCurso();
    onCerrar();
  }

  // La tendencia del último año completo como referencia del crecimiento: se muestra solo si la API la entrega
  // (`datos.tendencia_ultimo_anio_pct`, en %); si no, no se inventa.
  const tendencia = textoTendencia((estado.datos as unknown as { tendencia_ultimo_anio_pct?: number | null }).tendencia_ultimo_anio_pct, anioBase);
  const perfilTexto = perfiles.length > 0 ? perfiles.map((p) => `${p.tienda}: ${textoPerfilApertura(p.ratios)}`).join(" · ") : null;

  return (
    <Modal
      titulo={editando ? `Parámetros · ${proyeccion.nombre}` : "Nueva proyección"}
      descripcion={editando ? "Cambiar un parámetro deja la proyección pendiente de recalcular; tus decisiones se conservan." : "Al crearla se calcula con la venta publicada hasta el mes elegido. Puede tardar hasta un minuto."}
      onCerrar={onCerrar}
      cerrable={!accion.ocupado}
      ancho="max-w-3xl"
      pie={
        <>
          {accion.ocupado && <TextoOperacionEnCurso operacion={operacion} segundos={operacionLarga.segundos} />}
          <BotonCancelarOCerrar enCurso={accion.ocupado} onCancelar={onCerrar} onCerrarEnCurso={cerrarEnCurso} />
          <Button type="submit" form={ID_FORM} disabled={accion.ocupado || sinMeses}>
            {accion.ocupado ? (editando ? "Guardando…" : "Calculando…") : editando ? "Guardar parámetros" : "Crear y calcular"}
          </Button>
        </>
      }
    >
      <form id={ID_FORM} onSubmit={(e) => void enviar(e)} className="space-y-4">
        {sinMeses && <Alert tono="alerta">No hay meses publicados en Venta y stock: carga venta y stock antes de proyectar.</Alert>}
        {accion.error && <AlertaError error={accion.error} onCerrar={accion.limpiar} onRecalcular={() => void enviar()} />}
        {motivo && <Alert tono="alerta">{motivo}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre">
            <Input value={nombre} maxLength={80} disabled={accion.ocupado} onChange={(e) => setNombre(e.target.value)} />
          </Field>
          <Field label="Datos hasta" hint={ultimo ? `Último mes cerrado: ${mesAaaaMm(ultimo)}. Solo se puede retroceder dentro de ${anioBase}.` : "Sin meses publicados."}>
            <Select value={hasta} disabled={accion.ocupado || mesesHasta.length === 0} onChange={(e) => setHasta(e.target.value)}>
              {mesesHasta.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              {mesesHasta.length === 0 && <option value="">—</option>}
            </Select>
          </Field>
          {editando ? (
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Crecimiento del Resto aplicado: <span className="font-mono">{textoRestoDeFoto(restoDeFoto(proyeccion))}</span>
              </p>
              <p className="text-xs text-tinta-suave">
                El Resto provisional solo se fija al crear la proyección; el Resto aprobado se aprueba en {RUTA_APROBAR_CRECIMIENTOS}.{" "}
                {onIrACrecimientos && (
                  <BotonEnlace
                    onClick={() => {
                      onCerrar();
                      onIrACrecimientos();
                    }}
                    disabled={accion.ocupado}
                  >
                    Ver los crecimientos
                  </BotonEnlace>
                )}
              </p>
            </div>
          ) : (
            <Field
              label={`Resto provisional (%, sobre ${anioBase} corregido)`}
              hint={`${ayudaRestoProvisional(anioBase + 1, restoAprobadoReciente(estado.proyecciones, anioBase))} Se aplica sobre ${anioBase} corregido del Niño de las mismas tiendas de ${anioBase + 1}; sin Niño, corregido = real.${tendencia ? ` ${tendencia}` : ""}`}
            >
              <Input inputMode="decimal" value={crecimiento} disabled={accion.ocupado} onChange={(e) => setCrecimiento(e.target.value)} className="font-mono" />
            </Field>
          )}
          <Field label="Umbral de cola larga (unidades)" hint="Una fila con propuesta menor se puede cerrar sin decidir: toma la propuesta.">
            <Input inputMode="numeric" value={cola} disabled={accion.ocupado} onChange={(e) => setCola(e.target.value)} className="font-mono" />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Umbral de disponibilidad (0 a 1)"
          hint={`Una fila de cola larga con disponibilidad menor que este umbral tuvo un quiebre relevante y se corrige por demanda (queda «para revisión» si supera el umbral de cola larga). Por defecto ${UMBRAL_DISPONIBILIDAD}. La disponibilidad es un proxy mensual: tienda-meses con stock al cierre del mes ÷ tienda-meses totales. Una tienda sin stock puede ser un quiebre o una línea que no se surte en esa tienda; por eso el umbral es editable.`}
        >
          <Input inputMode="decimal" value={disponibilidad} disabled={accion.ocupado} onChange={(e) => { setDisponibilidad(e.target.value); setMotivo(null); }} className="max-w-40 font-mono" />
        </Field>
        <Field
          label="Disponibilidad mínima (0 al umbral)"
          hint={`Por debajo de esta disponibilidad la medición no es fiable y la cola larga NO se corrige por quiebres: se propone el avance normal y la demanda corregida queda solo como referencia (aviso «bajo el mínimo»). Por defecto ${DISPONIBILIDAD_MINIMA} (25 %); entre 0 y el umbral de disponibilidad. Solo afecta a la corrección de cola larga.`}
        >
          <Input inputMode="decimal" value={minima} disabled={accion.ocupado} aria-label="Disponibilidad mínima" onChange={(e) => { setMinima(e.target.value); setMotivo(null); }} className="max-w-40 font-mono" />
        </Field>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">
            Rampa de maduración de las tiendas nuevas: <span className="font-mono">{rampaActual.ok ? textoRampa(rampaActual.valor) : "—"}</span>
            {rampaActual.ok && rampaActual.valor.every((v) => v === 1) ? <span className="font-normal text-tinta-suave"> (sin rampa)</span> : null}
          </p>
          <CamposRampa textos={rampa} onCambio={(t) => { setRampa(t); setMotivo(null); }} disabled={accion.ocupado} />
          <p className="text-xs text-tinta-suave">
            Cada valor multiplica a la curva en los meses desde la apertura; después, 1. Por defecto no hay rampa. Valores entre 0 y 5: una tienda puede vender más al abrir.
            {perfilTexto ? ` Perfil observado en aperturas con historia (ritmo del mes frente al total maduro): ${perfilTexto}.` : " Aún no hay una apertura con historia para mostrar su perfil como referencia."}
          </p>
        </div>

        {!editando && (
          <Field label="Copiar decisiones de" hint={mismoAnio.length === 0 ? `No hay otra proyección de ${anioBase}.` : "Trae las decisiones y el objetivo de otra proyección del mismo año; los crecimientos salen de los aprobados en Curvas de estacionalidad. Lo que ya no exista se ignora."}>
            <Select
              value={copiarDe}
              disabled={accion.ocupado || mismoAnio.length === 0}
              onChange={(e) => {
                setCopiarDe(e.target.value);
                // Al elegir de dónde copiar, el Resto provisional arranca con el del origen (la copia trae también su objetivo).
                const origen = mismoAnio.find((p) => p.id === e.target.value);
                if (origen) setCrecimiento(String(origen.parametros.crecimiento_pct_defecto));
              }}
            >
              <option value="">No copiar</option>
              {mismoAnio.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} ({p.estado === "en_trabajo" ? "en trabajo" : p.estado})
                </option>
              ))}
            </Select>
          </Field>
        )}

        <ComposicionBloques bloques={bloques} anios={[anioBase, anioBase + 1]} abierto titulo="Composición de los bloques de tiendas que se deduce de Tiendas" />
      </form>
    </Modal>
  );
}
