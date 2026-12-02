import { clienteAprobacionFalso, estado, type Fila } from "./aprobacion.fake-db";

/**
 * Base falsa de «Devolver la cola larga» (ficha 07h §8.1 b, `0.20.0`). Envuelve la de la aprobación en bloque (07g) y le añade `devolver_cola_larga` (migración 0042)
 * como un MODELO en TypeScript de lo que dice su documentación: validación del payload (`DC007`: tipo, `deshace_lote_id`, año, las nueve columnas del objetivo,
 * nulas al devolver e iguales a `anterior` al deshacer, ninguna en un registro no objetivo, objetivo de una fila base), idempotencia (`repetido` o `DC004`), estado
 * (`DC001`), cálculo vivo (`DC002`), `calculado_at` (`DC003`), lote deshecho (`DC005`), `fila_no_devuelta` (`DC009`) y, por fila, `cambio_concurrente`,
 * `fila_inactiva`, `cambiada_despues` y `ya_revertida`. Escribe `anterior` en las líneas aplicadas y la cabecera AL FINAL. Lo que SQL garantiza de verdad lo
 * prueba el humo de `datos` (`scripts/humo-0042.sql`).
 */

export { estado };

type ErrorDb = { code: string; message: string; details: null; hint: null };
const err = (code: string, message: string): ErrorDb => ({ code, message, details: null, hint: null });

export const estadoDevolver = {
  llamadas: 0,
  payloads: [] as unknown[],
  /** Hace fallar la próxima llamada con ese SQLSTATE (una vez). */
  falloRpc: null as { code: string; message: string } | null,
  /** Corre justo antes de la función (otra persona cambia algo entre la simulación y la escritura). */
  antesDeRpc: null as null | (() => void),
  reloj: 0,
};

export function reiniciarDevolver() {
  estadoDevolver.llamadas = 0;
  estadoDevolver.payloads = [];
  estadoDevolver.falloRpc = null;
  estadoDevolver.antesDeRpc = null;
  estadoDevolver.reloj = 0;
}

const tabla = (t: string): Fila[] => (estado.tablas[t] ??= []);
const ahora = () => new Date(Date.UTC(2026, 10, 20, 12, 0, 0) + estadoDevolver.reloj++ * 1000).toISOString();

const PERMITIDAS = [
  "bloque", "subbloque", "vendido", "propuesto", "metodo", "referencia_alternativa", "referencia_tres_meses", "explicacion", "base_siguiente", "base_normalizada", "meses",
  "origen_meses", "curva_origen_usada", "meses_propuestos", "curva_origen_propuesta", "avisos", "crecimiento_pct", "decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at",
  "decidido_por_id", "decidido_por_nombre", "decision_ia_fila_id", "decision_lote_id",
];
export const DECISION = ["decidido", "origen", "nota", "propuesta_al_decidir", "decidido_por_id", "decidido_por_nombre", "decidido_at", "decision_lote_id", "decision_ia_fila_id"] as const;

type RegistroPayload = { id: string; updated_at_esperado: string; objetivo: boolean; set: Fila };
type FilaPayload = { fila_id?: string; fila_clave: string; gm_clave?: string; anio: number; decidido_esperado?: number; valor_esperado?: number; valor_actual?: number; decidido_anterior?: number; rechazo?: string; registros?: RegistroPayload[] };
type LotePayload = Fila & { id: string; proyeccion_id: string; tipo: string; deshace_lote_id?: string; huella_cuerpo: string; calculado_at_esperado: string; anio: number };

class ErrorLote extends Error {
  constructor(public readonly code: string, mensaje: string) {
    super(mensaje);
  }
}

const nulo = (v: unknown) => (v === undefined ? null : v);
/**
 * S2 (07g §13.1, migración 0043): al deshacer, el `decidido_por_id` que se acepta es el de la foto si su perfil existe y `null` si se borró (un null con el
 * perfil vivo, o el id con el perfil borrado, siguen siendo DC007).
 */
const porEsperado = (anterior: Fila): unknown => {
  const id = nulo(anterior.decidido_por_id);
  return id !== null && tabla("perfiles").some((x) => x.id === id) ? id : null;
};
/** Compara como timestamptz cuando los dos son fechas válidas (la función compara ya tipado). */
const igual = (a: unknown, b: unknown): boolean => {
  if (nulo(a) === nulo(b)) return true;
  if (typeof a === "string" && typeof b === "string" && !Number.isNaN(Date.parse(a)) && !Number.isNaN(Date.parse(b)) && /T|\s/.test(a)) return Date.parse(a) === Date.parse(b);
  return false;
};

function respuesta(loteId: string, repetido: boolean) {
  const lote = tabla("proyeccion_lotes").find((l) => l.id === loteId) as Fila;
  const filas = tabla("proyeccion_lote_filas")
    .filter((f) => f.lote_id === loteId)
    .sort((a, b) => String(a.gm_clave).localeCompare(String(b.gm_clave)) || String(a.fila_clave).localeCompare(String(b.fila_clave)) || (a.anio as number) - (b.anio as number))
    .map((f) => ({ fila_id: f.fila_id, fila_clave: f.fila_clave, anio: f.anio, gm_clave: f.gm_clave, fuente: f.fuente, resultado: f.resultado === "aplicada" ? "aplicada" : "rechazada", codigo: f.resultado === "aplicada" ? null : f.resultado, valor: f.valor, valor_actual: f.valor_actual }));
  return { lote_id: loteId, repetido, resumen: lote.resumen, filas };
}

function devolver(p: { lote: LotePayload; filas: FilaPayload[] }): { data: unknown; error: ErrorDb | null } {
  estadoDevolver.llamadas += 1;
  estadoDevolver.payloads.push(JSON.parse(JSON.stringify(p)));
  if (estadoDevolver.falloRpc) {
    const e = estadoDevolver.falloRpc;
    estadoDevolver.falloRpc = null;
    return { data: null, error: err(e.code, e.message) };
  }
  estadoDevolver.antesDeRpc?.();
  const lote = p.lote;
  if (!["devolver_cola_larga", "revertir_cola_larga"].includes(lote.tipo)) return { data: null, error: err("DC007", "payload_invalido: tipo de lote desconocido") };
  if ((lote.tipo === "revertir_cola_larga") !== !!lote.deshace_lote_id) return { data: null, error: err("DC007", "payload_invalido: deshace_lote_id va con el tipo revertir_cola_larga y solo con el") };
  const proy = tabla("proyecciones").find((x) => x.id === lote.proyeccion_id);
  if (!proy) return { data: null, error: err("DC006", "proyeccion_no_encontrada") };
  const previo = tabla("proyeccion_lotes").find((l) => l.id === lote.id);
  if (previo) {
    if (previo.proyeccion_id === proy.id && previo.huella_cuerpo === lote.huella_cuerpo) return { data: respuesta(lote.id, true), error: null };
    return { data: null, error: err("DC004", "lote_ajeno") };
  }
  if (proy.estado !== "en_trabajo") return { data: null, error: err("DC001", `proyeccion_${String(proy.estado)}`) };
  if (proy.calculando_desde && Date.parse(proy.calculando_desde as string) > Date.now() - 15 * 60_000) return { data: null, error: err("DC002", "calculo_en_curso") };
  if (!proy.calculado_at || proy.calculado_at !== lote.calculado_at_esperado) return { data: null, error: err("DC003", "datos_cambiaron") };
  if (lote.tipo === "revertir_cola_larga") {
    const des = tabla("proyeccion_lotes").find((l) => l.id === lote.deshace_lote_id);
    if (!des || des.proyeccion_id !== proy.id || des.tipo !== "devolver_cola_larga") return { data: null, error: err("DC005", "no_revertible") };
    if (des.anio !== lote.anio) return { data: null, error: err("DC007", "payload_invalido: el lote que deshace no es del anio del lote devuelto") };
  }

  const copia = JSON.parse(JSON.stringify({ a: tabla("proyeccion_fila_anios"), f: tabla("proyeccion_lote_filas") })) as { a: Fila[]; f: Fila[] };
  try {
    const delProy = (id: string): Fila | undefined => {
      const a = tabla("proyeccion_fila_anios").find((x) => x.id === id);
      const fila = a ? tabla("proyeccion_filas").find((f) => f.id === a.fila_id) : undefined;
      return fila?.proyeccion_id === proy.id ? a : undefined;
    };
    const claves = new Set<string>();
    const vistos = new Set<string>();
    // Pasada 1: veredictos con el estado del INICIO del lote.
    const veredictos = p.filas.map((f) => {
      if (f.anio !== lote.anio) throw new ErrorLote("DC007", "payload_invalido: una fila no es del anio del lote");
      const k = `${f.fila_clave}#${f.anio}`;
      if (claves.has(k)) throw new ErrorLote("DC007", "payload_invalido: una fila aparece dos veces en el lote");
      claves.add(k);
      let cf: string | null = f.rechazo ?? null;
      let foto: Fila | null = null;
      let leido: number | null = null;
      let leyo = false;
      if (cf !== null) return { cf, foto, leido, leyo };
      if (!f.fila_id) throw new ErrorLote("DC007", "payload_invalido: fila sin fila_id");
      if (lote.tipo === "devolver_cola_larga" && f.decidido_esperado === undefined) throw new ErrorLote("DC007", "payload_invalido: devolver exige decidido_esperado");
      let anterior: Fila | null = null;
      if (lote.tipo === "revertir_cola_larga") {
        const l = tabla("proyeccion_lote_filas").find((x) => x.lote_id === lote.deshace_lote_id && x.fila_clave === f.fila_clave && x.anio === f.anio && x.resultado === "aplicada");
        anterior = (l?.anterior as Fila | null | undefined) ?? null;
        if (!anterior) throw new ErrorLote("DC009", "fila_no_devuelta");
      }
      let objetivos = 0;
      for (const r of f.registros ?? []) {
        if (vistos.has(r.id)) throw new ErrorLote("DC007", "payload_invalido: un registro aparece en mas de una fila del lote");
        vistos.add(r.id);
        const llaves = Object.keys(r.set ?? {});
        if (llaves.some((x) => !PERMITIDAS.includes(x))) throw new ErrorLote("DC007", "payload_invalido: columna fuera de la lista fija de set");
        if (r.objetivo) {
          objetivos += 1;
          if (DECISION.some((c) => !(c in r.set))) throw new ErrorLote("DC007", "payload_invalido: el set del objetivo lleva las nueve columnas de decision");
          if (lote.tipo === "devolver_cola_larga") {
            if (DECISION.some((c) => r.set[c] !== null)) throw new ErrorLote("DC007", "payload_invalido: devolver deja las columnas de decision en null");
          } else if (DECISION.some((c) => !igual(r.set[c], c === "decidido_por_id" ? porEsperado(anterior as Fila) : (anterior as Fila)[c]))) {
            throw new ErrorLote("DC007", "payload_invalido: deshacer restaura exactamente la decision de anterior");
          }
        } else if ([...DECISION, "crecimiento_pct"].some((c) => c in r.set)) throw new ErrorLote("DC007", "payload_invalido: un registro no objetivo no lleva columnas de decision");
        const a = delProy(r.id);
        if (!a) {
          cf ??= "cambio_concurrente";
          continue;
        }
        if (a.fila_id !== f.fila_id) throw new ErrorLote("DC007", "payload_invalido: un registro no es de la fila indicada");
        if (r.objetivo) {
          if (a.anio !== f.anio) throw new ErrorLote("DC007", "payload_invalido: el registro objetivo no es del anio de la fila");
          const fila = tabla("proyeccion_filas").find((x) => x.id === a.fila_id);
          if (fila?.tienda_id) throw new ErrorLote("DC007", "payload_invalido: el registro objetivo no es de una fila base");
          leyo = true;
          leido = (a.decidido as number | null | undefined) ?? null;
          foto = Object.fromEntries(DECISION.map((c) => [c, nulo(a[c])]));
        }
        if (cf === null && a.updated_at !== r.updated_at_esperado) cf = "cambio_concurrente";
        if (cf === null && !a.activo) cf = "fila_inactiva";
        if (cf === null && r.objetivo) {
          if (lote.tipo === "devolver_cola_larga") {
            const dec = nulo(a.decidido);
            if (dec === null || dec !== f.decidido_esperado || a.origen !== "propuesta" || dec !== nulo(a.propuesta_al_decidir) || nulo(a.decision_ia_fila_id) !== null) cf = "cambiada_despues";
          } else {
            const ya = tabla("proyeccion_lotes").some(
              (l) => l.deshace_lote_id === lote.deshace_lote_id && l.tipo === "revertir_cola_larga" && tabla("proyeccion_lote_filas").some((x) => x.lote_id === l.id && x.fila_clave === f.fila_clave && x.anio === f.anio && x.resultado === "aplicada")
            );
            if (ya) cf = "ya_revertida";
            else if (nulo(a.decidido) !== null) cf = "cambiada_despues";
          }
        }
      }
      if (objetivos !== 1) throw new ErrorLote("DC007", "payload_invalido: cada fila lleva exactamente un registro objetivo");
      return { cf, foto, leido, leyo };
    });

    // Pasada 2: escribe lo que pasó, inserta las líneas y la cabecera al final.
    const fuente = lote.tipo === "devolver_cola_larga" ? "devolver" : "revertir";
    const lineas: Fila[] = [];
    p.filas.forEach((f, i) => {
      const v = veredictos[i];
      let escrito: number | null = null;
      if (v.cf === null) {
        for (const r of f.registros ?? []) {
          const a = delProy(r.id) as Fila;
          if (!a.activo) throw new ErrorLote("DC008", "registro_no_escrito");
          Object.assign(a, r.set, { updated_at: ahora() });
          if (r.objetivo) escrito = (r.set.decidido as number | null) ?? null;
        }
      }
      lineas.push({
        lote_id: lote.id,
        fila_id: f.fila_id && tabla("proyeccion_filas").some((x) => x.id === f.fila_id && x.proyeccion_id === proy.id) ? f.fila_id : null,
        fila_clave: f.fila_clave,
        gm_clave: f.gm_clave ?? "",
        anio: f.anio,
        fuente,
        resultado: v.cf ?? "aplicada",
        valor: v.cf === null ? escrito : null,
        valor_esperado: f.valor_esperado ?? f.decidido_esperado ?? null,
        valor_actual: v.cf === null ? null : v.leyo ? v.leido : (f.valor_actual ?? null),
        decidido_anterior: v.leyo ? v.leido : (f.decidido_anterior ?? null),
        propuesta_fila_id: null,
        anterior: v.cf === null ? v.foto : null,
      });
    });
    for (const l of lineas) tabla("proyeccion_lote_filas").push({ id: `lf-${tabla("proyeccion_lote_filas").length + 1}`, created_at: ahora(), ...l });
    const aplicadas = lineas.filter((l) => l.resultado === "aplicada");
    const rechazadas: Record<string, number> = {};
    for (const l of lineas) if (l.resultado !== "aplicada") rechazadas[l.resultado as string] = (rechazadas[l.resultado as string] ?? 0) + 1;
    const porFuente: Record<string, { filas: number; unidades: number }> = { ia: { filas: 0, unidades: 0 }, metodo: { filas: 0, unidades: 0 } };
    if (aplicadas.length > 0) porFuente[fuente] = { filas: aplicadas.length, unidades: aplicadas.reduce((s, l) => s + ((l.valor as number | null) ?? 0), 0) };
    tabla("proyeccion_lotes").push({
      id: lote.id,
      confirmacion_id: lote.confirmacion_id,
      proyeccion_id: proy.id,
      tipo: lote.tipo,
      revierte_lote_id: null,
      deshace_lote_id: lote.deshace_lote_id ?? null,
      anio: lote.anio,
      huella_cuerpo: lote.huella_cuerpo,
      calculado_at_proyeccion: proy.calculado_at,
      filtro: lote.filtro ?? {},
      resumen: { pedidas: lineas.length, aplicadas: aplicadas.length, rechazadas, por_fuente: porFuente },
      efecto_gm_previsto: lote.efecto_gm_previsto ?? [],
      revision_confirmada: lote.revision_confirmada ?? false,
      propuestas_gm: lote.propuestas_gm ?? [],
      nota: lote.nota ?? null,
      perfil_id: lote.perfil_id ?? null,
      usuario_nombre: lote.usuario_nombre ?? null,
      created_at: ahora(),
    });
    return { data: respuesta(lote.id, false), error: null };
  } catch (e) {
    estado.tablas.proyeccion_fila_anios = copia.a;
    estado.tablas.proyeccion_lote_filas = copia.f;
    if (e instanceof ErrorLote) return { data: null, error: err(e.code, e.message) };
    throw e;
  }
}

export function clienteDevolverFalso() {
  const base = clienteAprobacionFalso();
  return {
    from: base.from,
    rpc: (nombre: string, args: Record<string, unknown>) => (nombre === "devolver_cola_larga" ? Promise.resolve(devolver(args.p as never)) : base.rpc(nombre, args)),
  };
}
