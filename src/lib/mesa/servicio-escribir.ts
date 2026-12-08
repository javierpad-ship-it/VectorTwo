import { esAdmin } from "@/lib/auth/roles";
import { errorConCodigo, errorConDetalle } from "@/lib/api/respuestas";
import { cargarCatalogo } from "@/lib/proyeccion/contexto";
import { leerFilasConAnios, leerTiendasProyeccion, type ProyeccionDb } from "@/lib/proyeccion/consultas";
import { aplicarDecision, armarRegistro, contextoDeReparto, recalcularBaseSiguiente, registroDe as registroModeloDe, restaurarDecision, type ContextoModelo, type DecisionRestaurada } from "@/lib/proyeccion/decision";
import { aFilaModelo, payloadAnioDecision, type AnioDb, type FilaConAnios, type TiendaPyDb } from "@/lib/proyeccion/persistencia";
import { cargarMatriz, contextoModelo, falla, kDe, listo, parametrosDe, sello, type Salida } from "@/lib/proyeccion/servicio-base";
import { refrescarResumen } from "@/lib/proyeccion/servicio-edicion";
import { registrarEvento, rolDeEvento } from "@/lib/proyeccion/viva";
import { claveBaseDe, type DecisionPrevia, type FilaModelo, type OrigenDecision, type RegistroModelo } from "@/lib/proyeccion/tipos";
import type { Json } from "@/lib/supabase/database.types";
import { aplicarDecisionMesa, leerDeshechoPor, leerDeshechosDe, leerLineasLoteMesa, leerLoteMesa, leerLotesDeEscritura, respuestaDecisionMesa, type LineaLoteMesaDb, type LoteMesaCabeceraDb } from "./consultas";
import { escriturasPosterioresQueBloquean, MENSAJES_ESCRITURA, notaMesa, planDeshacerEscritura, RESULTADO_ESCRITA_PARCIAL, sumarResumenes, TOPE_DURO_TANDA, totalTiendaTrasMesa, traducirCodigoMesa } from "./escritura";
import type { DeshacerCuerpo, EscribirCuerpo } from "./esquemas";
import { db, fallaBase, fallaInterna, type ActorMesa } from "./servicio";
import { leerEscrituras } from "./servicio-escritura";
import { conCupo, evaluar, loteRepetido, porTexto, proyeccionEditable, sha256, type Evaluada } from "./servicio-simular";

/**
 * Escribir y deshacer la mesa en la proyección (07j E2, §3.2, §5.7 pasos 4 a 7 y «Deshacer»). Cada tanda:
 *   1. reintento con el mismo `lote_id` → lo guardado (`200`), antes de evaluar;
 *   2. reevalúa SOLO las láminas de la tanda (`evaluar` sin las ya escritas) y compara, por GML, la huella que vio la vista previa (así la tanda 2
 *      no depende de lo que escribió la 1, que comparte la `huella_simulacion` y mueve los mismos totales de tienda);
 *   3. [D4]: con filas ajenas, `sobrescribir_manual = 'todas'` exige admin (`403 manual_ajeno_requiere_admin`); sin la casilla, la lámina se omite;
 *   4. aplica las cifras con la lógica de M7 en memoria (paso 4: tiendas de `Y`, base de `Y` con B2, base de `Y+1`, aperturas) y arma los totales de
 *      tienda (`max(D + Δ, Σ fijadas)`) con el `updated_at` leído en ESTA petición;
 *   5. `aplicar_decision_mesa` (todo o nada) y `refrescarResumen` de M7.
 * Una lámina repartida en varias tandas deja `escrita_parcial` en las que no completan sus GML y `escrita` en la que los completa: así, si una tanda
 * intermedia falla, la lámina sigue pendiente (no sale en «Deriva») y sus GML que faltan vuelven a la vista previa. Una lámina en «Deriva» solo se
 * escribe si viene en `incluir_deriva`. Datos con `supabaseAdmin()` (vía `servicio.ts`/`consultas.ts`).
 */

type ResultadoLote = { status: 200 | 201; resultado: Record<string, unknown> };

const COLUMNAS_FUERA_DEL_SET = ["fila_id", "anio", "activo"];
const COLUMNAS_DE_DECISION = ["crecimiento_pct", "decidido", "origen", "propuesta_al_decidir", "nota", "decidido_at", "decidido_por_id", "decidido_por_nombre", "decision_ia_fila_id", "decision_lote_id"];

/** `set` de la función SQL: el registro objetivo lleva toda la lista; el `Y+1` que B2 reescribe, sin ninguna columna de decisión (igual que 07g). */
export function setMesa(payload: Record<string, unknown>, objetivo: boolean): Record<string, unknown> {
  const fuera = new Set<string>(objetivo ? COLUMNAS_FUERA_DEL_SET : [...COLUMNAS_FUERA_DEL_SET, ...COLUMNAS_DE_DECISION]);
  return Object.fromEntries(Object.entries(payload).filter(([k, v]) => !fuera.has(k) && v !== undefined));
}

/** MD010 en TypeScript: antes de mandar nada, Σ meses = vigente en cada registro tocado (y un decidido siempre con meses). */
export function mesesCuadran(r: Pick<RegistroModelo, "meses" | "decidido" | "propuesto">): boolean {
  if (r.meses === null) return r.decidido === null;
  return r.meses.reduce((s, x) => s + x, 0) === Math.round(r.decidido ?? r.propuesto ?? 0);
}

const vigenteDb = (a: Pick<AnioDb, "decidido" | "propuesto">): number => Number(a.decidido ?? a.propuesto ?? 0);
const regDb = (f: FilaConAnios, anio: number): AnioDb | undefined => f.proyeccion_fila_anios.find((a) => a.anio === anio);
const sustituir = (f: FilaModelo, r: RegistroModelo): FilaModelo => ({ ...f, registros: f.registros.map((x) => (x.anio === r.anio ? r : x)) });

/** Una fila de tienda vuelve a la decisión de `anterior` tal cual (como `restaurarDecision`, que solo trata filas base). */
export function restaurarDecisionTienda(fila: FilaModelo, anio: number, anterior: DecisionRestaurada, ctx: ContextoModelo): FilaModelo {
  const registro = registroModeloDe(fila, anio);
  if (!registro) return fila;
  const decidido = anterior.decidido === null ? null : Math.max(0, Math.round(anterior.decidido));
  const previa: DecisionPrevia = {
    decidido,
    origen: decidido === null ? null : (anterior.origen ?? "manual"),
    nota: decidido === null ? null : anterior.nota,
    propuesta_al_decidir: decidido === null ? null : anterior.propuesta_al_decidir,
    crecimiento_pct: registro.crecimiento_pct,
    decidido_por_nombre: decidido === null ? null : anterior.decidido_por_nombre,
    decidido_at: decidido === null ? null : anterior.decidido_at,
    meses: null,
    curva_origen_usada: fila.curva_origen,
  };
  const sinAvisos = registro.avisos.filter((a) => a !== "curva_cambio" && a !== "propuesta_cambio");
  return sustituir(fila, armarRegistro({ ...registro, avisos: sinAvisos }, previa, contextoDeReparto(fila, anio, ctx)));
}

function traducirFalla(e: { code?: string; message?: string }, rol: ActorMesa["rol"], contexto: string): Salida<never> {
  const t = traducirCodigoMesa(e.code, e.message ?? "", { rol });
  if (!t) {
    console.error(`[mesa] aplicar_decision_mesa (${contexto}): ${e.code ?? ""} ${e.message ?? ""}`);
    return falla(errorConCodigo(MENSAJES_ESCRITURA.error_interno, 500, "error_interno"));
  }
  if (t.status === 500) console.error(`[mesa] aplicar_decision_mesa (${contexto}): ${e.code ?? ""} ${e.message ?? ""}`);
  return falla(errorConCodigo(t.mensaje, t.status, t.codigo));
}

type Contexto = { p: ProyeccionDb; Y: number; ctx: ContextoModelo; filas: FilaConAnios[]; tiendas: TiendaPyDb[]; catalogo: Awaited<ReturnType<typeof cargarCatalogo>> };

/** Lo que M7 necesita para aplicar en memoria: filas COMPLETAS de los GML (base y tienda), tiendas de la proyección, catálogo y foto de crecimientos. */
async function contextoM7(p: ProyeccionDb, gmlIds: readonly string[]): Promise<Salida<Contexto>> {
  const d = db();
  const [filas, tiendas, catalogo, foto] = await Promise.all([
    gmlIds.length > 0 ? leerFilasConAnios(d, p.id, { columnas: "completas", gmlIds, soloActivas: true }) : Promise.resolve({ data: [] as FilaConAnios[], error: null }),
    leerTiendasProyeccion(d, p.id),
    cargarCatalogo(d),
    cargarMatriz(d, p),
  ]);
  if (filas.error) return fallaBase(filas.error, "leer las filas a escribir");
  if (tiendas.error) return fallaBase(tiendas.error, "leer las tiendas de la proyección");
  if (catalogo.respuesta) return falla(catalogo.respuesta);
  if (foto.respuesta) return falla(foto.respuesta);
  const Y = p.anio_en_curso;
  const k = kDe(p);
  const ctx = contextoModelo(p, parametrosDe(p.parametros), catalogo.data.catalogo, tiendas.data, filas.data.map((f) => aFilaModelo(f, k, Y)), foto.data);
  return listo({ p, Y, ctx, filas: filas.data, tiendas: tiendas.data, catalogo });
}

/** Σ fijadas a mano (`origen = manual` con cifra) de TODAS las filas activas de una tienda en un año, con las cifras nuevas de esta escritura. */
async function sumaFijadasTienda(p: ProyeccionDb, tiendaId: string, anio: number, nuevas: ReadonlyMap<string, RegistroModelo>): Promise<Salida<{ fijadas: number; vigenteAntes: number }>> {
  const r = await leerFilasConAnios(db(), p.id, { columnas: "ligeras", tiendaId, soloAnio: anio, soloActivas: true });
  if (r.error) return fallaBase(r.error, "leer las filas de la tienda");
  let fijadas = 0;
  let vigenteAntes = 0;
  for (const f of r.data) {
    const a = regDb(f, anio);
    if (!a || !a.activo) continue;
    vigenteAntes += vigenteDb(a);
    const n = nuevas.get(`${f.id}#${anio}`);
    const decidido = n ? n.decidido : a.decidido === null ? null : Number(a.decidido);
    const origen = n ? n.origen : a.origen;
    if (origen === "manual" && decidido !== null) fijadas += decidido;
  }
  return listo({ fijadas, vigenteAntes });
}

const fechaCorta = (iso: string | null): string => (iso ? iso.slice(0, 10) : "");

// ─── POST /api/mesa/escritura ───

type LaminaTanda = { x: Evaluada; gmls: string[]; sobrescribirAjeno: boolean; completa: boolean };

export async function escribirTanda(cuerpo: EscribirCuerpo, actor: ActorMesa): Promise<Salida<ResultadoLote>> {
  const incluirDeriva = new Set(cuerpo.incluir_deriva ?? []);
  const laminasOrden = [...cuerpo.laminas].sort((a, b) => porTexto(a.lamina_id, b.lamina_id));
  const huellasOrden = [...cuerpo.huellas].sort((a, b) => porTexto(`${a.lamina_id}#${a.gml_id}`, `${b.lamina_id}#${b.gml_id}`));
  const huellaCuerpo = sha256(
    JSON.stringify(["escribir", cuerpo.lote_id, cuerpo.confirmacion_id, cuerpo.proyeccion_id, cuerpo.huella_simulacion, laminasOrden, [...cuerpo.gml_ids].sort(porTexto), huellasOrden, cuerpo.nota, [...incluirDeriva].sort(porTexto)])
  );
  const previo = await loteRepetido(cuerpo.lote_id, cuerpo.proyeccion_id, huellaCuerpo);
  if (previo.respuesta) return previo;
  if (previo.data) return listo({ status: 200, resultado: previo.data });

  const e = await conCupo(() => evaluar(cuerpo.proyeccion_id, laminasOrden.map((l) => l.lamina_id), actor, { incluirEscritas: false }));
  if (e.respuesta) return e;
  const { p, Y } = e.data;
  const porId = new Map(e.data.laminas.map((x) => [x.api.lamina_id, x]));
  const gmlTanda = new Set(cuerpo.gml_ids);
  const huellaPedida = new Map(cuerpo.huellas.map((h) => [`${h.lamina_id}#${h.gml_id}`, h.huella]));
  const distinta = () => falla(errorConCodigo(MENSAJES_ESCRITURA.simulacion_distinta, 409, "simulacion_distinta"));

  const lineas: Record<string, unknown>[] = [];
  const aEscribir: LaminaTanda[] = [];
  let omitidas = 0;
  const gmlsDeLaminas = new Set<string>();
  for (const l of laminasOrden) {
    const x = porId.get(l.lamina_id);
    if (!x || !x.plan || !x.aprobacion || !x.manual || x.api.decision_id !== l.decision_id) return falla(errorConCodigo(MENSAJES_ESCRITURA.decision_no_vigente, 409, "decision_no_vigente"));
    for (const g of x.gml) gmlsDeLaminas.add(g.gml_id);
    if (x.plan.rechazo === "lamina_desactualizada") return falla(errorConCodigo(`${x.api.rechazo?.mensaje ?? x.api.titulo} No se escribió nada.`, 409, "lamina_desactualizada"));
    if (x.plan.rechazo) return falla(errorConCodigo(`${x.api.rechazo?.mensaje ?? x.api.titulo} No se escribió nada: vuelve a simular.`, 409, "simulacion_distinta"));
    // §5.8: una lámina en «Deriva» (escrita con la aprobación vigente y cambiada después) no se reescribe salvo que se marque.
    if (x.api.clase === "deriva" && !incluirDeriva.has(x.api.lamina_id))
      return falla(errorConCodigo(`${x.api.titulo} cambió en Por línea después de escribirla: márcala en «Deriva» para reescribirla y vuelve a simular. No se escribió nada.`, 409, "simulacion_distinta"));
    const valor = x.api.valor_siguiente;
    if (x.manual.ajenas.length > 0) {
      if (l.sobrescribir_manual === "todas") {
        // [D4], R27: sobrescribir lo fijado a mano por otra persona es de admin (el guard de la ruta; la base lo repite con MD009).
        if (!esAdmin(actor.rol)) return falla(errorConCodigo(MENSAJES_ESCRITURA.manual_ajeno_requiere_admin, 403, "manual_ajeno_requiere_admin"));
      } else {
        lineas.push({ lamina_id: x.api.lamina_id, resultado: "omitida_manual_ajeno", decision_lamina_id: x.aprobacion.id, valor });
        omitidas++;
        continue;
      }
    } else if (l.sobrescribir_manual === "no" && x.manual.propias + x.manual.mesa_copiada > 0) return distinta();
    const gmls = x.gml.map((g) => g.gml_id).filter((g) => gmlTanda.has(g));
    for (const g of gmls) {
      const pedida = huellaPedida.get(`${x.api.lamina_id}#${g}`);
      const cambia = (x.cambianPorGml.get(g) ?? 0) > 0;
      if ((cambia || pedida !== undefined) && pedida !== x.huellaPorGml.get(g)) return distinta();
    }
    const conCambios = gmls.filter((g) => (x.cambianPorGml.get(g) ?? 0) > 0);
    // GML de la lámina con cambios, estén o no en esta tanda: si alguno queda fuera, la tanda la escribe a medias.
    const pendientes = [...x.cambianPorGml].filter(([, n]) => n > 0).map(([g]) => g);
    if (conCambios.length === 0) {
      // Sus GML de esta tanda ya están como lo aprobado pero otros no: la vista previa no era esta (no se marca «sin cambios»).
      if (pendientes.length > 0) return distinta();
      lineas.push({ lamina_id: x.api.lamina_id, resultado: "sin_cambios", decision_lamina_id: x.aprobacion.id, valor });
      continue;
    }
    aEscribir.push({ x, gmls: conCambios, sobrescribirAjeno: l.sobrescribir_manual === "todas" && esAdmin(actor.rol), completa: pendientes.every((g) => gmlTanda.has(g)) });
  }
  if (cuerpo.gml_ids.some((g) => !gmlsDeLaminas.has(g))) return falla(errorConCodigo("Un GML de la tanda no es de sus láminas: vuelve a simular.", 400, "tanda_invalida"));
  if (aEscribir.length === 0) {
    if (omitidas > 0) {
      return esAdmin(actor.rol)
        ? falla(errorConCodigo(MENSAJES_ESCRITURA.manual_ajeno_sin_confirmar, 409, "manual_ajeno_sin_confirmar"))
        : falla(errorConCodigo(MENSAJES_ESCRITURA.manual_ajeno_requiere_admin, 403, "manual_ajeno_requiere_admin"));
    }
    return falla(errorConCodigo("No hay nada que escribir en esta tanda: vuelve a simular.", 409, "simulacion_distinta"));
  }

  // ─── Paso 4: aplicar con la lógica de M7 ───
  const gmlsEscribir = [...new Set(aEscribir.flatMap((a) => a.gmls))].sort(porTexto);
  const m7 = await contextoM7(p, gmlsEscribir);
  if (m7.respuesta) return m7;
  const { ctx, filas, tiendas } = m7.data;
  const k = kDe(p);
  const ahora = sello();
  // Registro → { cifra, lámina }, solo de los registros que cambian en los GML de la tanda; y el `updated_at` que vio la evaluación.
  const objetivo = new Map<string, { valor: number; lam: LaminaTanda }>();
  const leidoEnEvaluacion = new Map<string, string>();
  const laminaDeGml = new Map<string, LaminaTanda>();
  for (const a of aEscribir) {
    const gs = new Set(a.gmls);
    for (const g of a.gmls) laminaDeGml.set(g, a);
    for (const r of a.x.registros) {
      if (!gs.has(r.gml_id)) continue;
      leidoEnEvaluacion.set(r.id, r.updated_at);
      const v = a.x.plan?.objetivos.get(r.id);
      if (v !== undefined && (r.decidido !== v || r.origen !== "manual")) objetivo.set(r.id, { valor: v, lam: a });
    }
  }
  const decisionDe = (lam: LaminaTanda, valor: number) => {
    const ap = lam.x.aprobacion;
    const aprobadaPor = ap?.usuario_nombre ?? "—";
    return {
      decidido: valor,
      origen: "manual" as const,
      nota: notaMesa({ anioSiguiente: Y + 1, titulo: lam.x.api.titulo, aprobadaPor, aprobadaEl: fechaCorta(ap?.fecha_origen ?? ap?.created_at ?? null), escritaPor: actor.nombre }),
      decidido_por_nombre: ap?.usuario_nombre ?? actor.nombre,
      decidido_at: ahora,
    };
  };

  const grupos = new Map<string, FilaConAnios[]>();
  for (const f of filas) {
    const kb = claveBaseDe(f.clave);
    const lista = grupos.get(kb);
    if (lista) lista.push(f);
    else grupos.set(kb, [f]);
  }
  const registros: Record<string, unknown>[] = [];
  const nuevosTienda = new Map<string, RegistroModelo>();
  const deltaTienda = new Map<string, { tienda_id: string; anio: number; delta: number; porGml: Record<string, number> }>();
  for (const [, lista] of [...grupos].sort((a, b) => porTexto(a[0], b[0]))) {
    const modelos = new Map(lista.map((f) => [f.id, aFilaModelo(f, k, Y)]));
    const objDe = (f: FilaConAnios, anio: number) => {
      const a = regDb(f, anio);
      return a ? objetivo.get(a.id) : undefined;
    };
    // (1) Filas de tienda de `Y` (R511).
    let tiendaYCambio = false;
    for (const f of lista) {
      if (f.tienda_id === null) continue;
      const o = objDe(f, Y);
      if (!o) continue;
      modelos.set(f.id, aplicarDecision(modelos.get(f.id) as FilaModelo, [], Y, decisionDe(o.lam, o.valor), ctx));
      tiendaYCambio = true;
    }
    const tiendasDelGrupo = lista.filter((f) => f.tienda_id !== null).map((f) => modelos.get(f.id) as FilaModelo);
    // (2) Base de `Y` (B2 recalcula el `propuesto` de `Y+1`) y (3) base de `Y+1`.
    const base = lista.find((f) => f.tienda_id === null);
    let b2 = false;
    if (base) {
      let m = modelos.get(base.id) as FilaModelo;
      const oY = objDe(base, Y);
      if (oY) {
        m = aplicarDecision(m, tiendasDelGrupo, Y, decisionDe(oY.lam, oY.valor), ctx);
        b2 = true;
      } else if (tiendaYCambio) {
        m = recalcularBaseSiguiente(m, tiendasDelGrupo, ctx);
        b2 = true;
      }
      const oY1 = objDe(base, Y + 1);
      if (oY1) m = aplicarDecision(m, tiendasDelGrupo, Y + 1, decisionDe(oY1.lam, oY1.valor), ctx);
      modelos.set(base.id, m);
    }
    // (4) Filas de las aperturas de `Y+1`.
    for (const f of lista) {
      if (f.tienda_id === null) continue;
      const o = objDe(f, Y + 1);
      if (o) modelos.set(f.id, aplicarDecision(modelos.get(f.id) as FilaModelo, [], Y + 1, decisionDe(o.lam, o.valor), ctx));
    }
    // Lo que se manda: los objetivos y el `Y+1` base que B2 reescribe.
    for (const f of lista) {
      const lam = laminaDeGml.get(f.gml_id);
      if (!lam) continue;
      const m = modelos.get(f.id) as FilaModelo;
      for (const anio of [Y, Y + 1]) {
        const a = regDb(f, anio);
        const r = registroModeloDe(m, anio);
        if (!a || !a.activo || !r) continue;
        const o = objetivo.get(a.id);
        const esB2 = !o && f.tienda_id === null && anio === Y + 1 && b2;
        if (!o && !esB2) continue;
        if (o) {
          const visto = leidoEnEvaluacion.get(a.id);
          if (visto !== undefined && visto !== a.updated_at) return falla(errorConCodigo(MENSAJES_ESCRITURA.cambio_concurrente, 409, "cambio_concurrente"));
        }
        if (!mesesCuadran(r)) {
          console.error(`[mesa] escribir: meses que no cuadran en ${f.clave}#${anio}`);
          return falla(errorConCodigo(MENSAJES_ESCRITURA.error_interno, 500, "error_interno"));
        }
        const payload = o
          ? (payloadAnioDecision(f.id, r, o.lam.x.aprobacion?.perfil_id ?? actor.id, null, cuerpo.lote_id) as Record<string, unknown>)
          : (payloadAnioDecision(f.id, r, undefined) as Record<string, unknown>);
        registros.push({
          id: a.id,
          lamina_id: lam.x.api.lamina_id,
          fila_clave: f.clave,
          gm_clave: "",
          anio,
          updated_at_esperado: a.updated_at,
          objetivo: o !== undefined,
          set: setMesa(payload, o !== undefined),
          ...(o ? { valor_esperado: o.valor } : {}),
        });
        if (o && f.tienda_id !== null) {
          nuevosTienda.set(`${f.id}#${anio}`, r);
          const key = `${f.tienda_id}#${anio}`;
          const t = deltaTienda.get(key) ?? { tienda_id: f.tienda_id, anio, delta: 0, porGml: {} };
          const dl = Math.round(r.vigente ?? 0) - vigenteDb(a);
          t.delta += dl;
          t.porGml[f.gml_id] = (t.porGml[f.gml_id] ?? 0) + dl;
          deltaTienda.set(key, t);
        }
      }
    }
  }
  const nObjetivo = registros.filter((r) => r.objetivo === true).length;
  if (nObjetivo > TOPE_DURO_TANDA) return falla(errorConCodigo(MENSAJES_ESCRITURA.tanda_grande, 413, "tanda_grande"));
  if (nObjetivo === 0) return distinta();

  // Totales de tienda: `D' = max(D + Δ, Σ fijadas)` (sin `D`, `D = Σ vigente antes`), con el `updated_at` leído ahora.
  const totales: Record<string, unknown>[] = [];
  for (const t of [...deltaTienda.values()].sort((a, b) => porTexto(a.tienda_id, b.tienda_id) || a.anio - b.anio)) {
    if (t.delta === 0) continue;
    const fila = tiendas.find((x) => x.tienda_id === t.tienda_id && x.anio === t.anio && x.activo);
    if (!fila) continue;
    const s = await sumaFijadasTienda(p, t.tienda_id, t.anio, nuevosTienda);
    if (s.respuesta) return s;
    const decidido = totalTiendaTrasMesa({ decidido: fila.decidido, vigenteAntes: s.data.vigenteAntes, delta: t.delta, sumaFijadasDespues: s.data.fijadas });
    totales.push({
      id: fila.id,
      updated_at_esperado: fila.updated_at,
      set: {
        decidido,
        origen: "manual",
        nota: `Mesa de decisión ${Y + 1} · total movido por la escritura de la mesa · escrita por ${actor.nombre}`,
        propuesta_al_decidir: fila.propuesto,
        decidido_at: ahora,
        decidido_por_id: actor.id,
        decidido_por_nombre: actor.nombre,
      },
      delta_por_gml: t.porGml,
    });
  }

  for (const a of aEscribir) {
    const gs = new Set(a.gmls);
    const escritos = new Set(registros.map((r) => r.id as string));
    lineas.push({
      lamina_id: a.x.api.lamina_id,
      resultado: a.completa ? "escrita" : RESULTADO_ESCRITA_PARCIAL,
      decision_lamina_id: a.x.aprobacion?.id,
      valor: a.x.api.valor_siguiente,
      sobrescribir_ajeno: a.sobrescribirAjeno,
      gml: a.x.gml.filter((g) => gs.has(g.gml_id)),
      lectura: a.x.registros.filter((r) => gs.has(r.gml_id) && a.x.plan?.objetivos.has(r.id) && !escritos.has(r.id)).map((r) => ({ id: r.id, updated_at_esperado: r.updated_at })),
    });
  }
  lineas.sort((a, b) => porTexto(String(a.lamina_id), String(b.lamina_id)));
  const payload = {
    lote: {
      id: cuerpo.lote_id,
      confirmacion_id: cuerpo.confirmacion_id,
      proyeccion_id: p.id,
      tipo: "mesa",
      anio: Y,
      huella_cuerpo: huellaCuerpo,
      calculado_at_esperado: p.calculado_at,
      perfil_id: actor.id,
      usuario_nombre: actor.nombre,
      nota: cuerpo.nota,
      revision_confirmada: cuerpo.confirmo,
    },
    laminas: lineas,
    registros,
    tiendas: totales,
  };
  const conEv = await conEventoMesa(p, actor, "lote_mesa", cuerpo.lote_id, { anio: Y, laminas: lineas.length, registros: registros.length, tiendas: totales.length }, cuerpo.nota ?? null, payload);
  if (conEv.respuesta) return conEv;
  const r = await aplicarDecisionMesa(db(), conEv.data);
  if (r.error) return traducirFalla(r.error, actor.rol, "escribir");
  if (!r.data) return fallaInterna("escribir la mesa");
  if (r.data.repetido !== true) await refrescarResumen(db(), p, m7.data.catalogo.data?.catalogo);
  return listo({ status: r.data.repetido === true ? 200 : 201, resultado: r.data });
}

/**
 * 07k (R8): el evento `lote_mesa` (o `deshacer`) de la viva justo antes de escribir, con el id del lote; `aplicar_decision_mesa` deja su id en cada
 * registro y total de tienda que escribe (MD011 si no es de esta proyección, de ese tipo y de ese lote). En otra proyección no hay evento.
 */
async function conEventoMesa<T extends Record<string, unknown>>(
  p: ProyeccionDb,
  actor: ActorMesa,
  tipo: "lote_mesa" | "deshacer",
  loteId: string,
  resumen: Record<string, unknown>,
  nota: string | null,
  payload: T
): Promise<Salida<T & { evento_id?: string }>> {
  const ev = await registrarEvento(db(), { proyeccionId: p.id, tipo, actor: { id: actor.id, nombre: actor.nombre, rol: rolDeEvento(actor.rol) }, resumen, nota, loteId }, p);
  if (ev.respuesta) return falla(ev.respuesta);
  return listo(ev.data ? { ...payload, evento_id: ev.data } : payload);
}

// ─── POST /api/mesa/lotes/[loteId]/deshacer ───

const textoONulo = (v: unknown): string | null => (typeof v === "string" ? v : null);
const numeroONulo = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const objeto = (v: Json | null): Record<string, unknown> => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Lo que guardó la línea del lote (`anterior`): las nueve columnas de decisión, tal cual (la base exige restaurarlas exactas). */
export function anteriorDe(a: Json | null): { modelo: DecisionRestaurada; nueve: Record<string, unknown> } {
  const o = objeto(a);
  const origen = textoONulo(o.origen);
  const nueve = {
    decidido: numeroONulo(o.decidido),
    origen,
    nota: textoONulo(o.nota),
    propuesta_al_decidir: numeroONulo(o.propuesta_al_decidir),
    decidido_por_id: textoONulo(o.decidido_por_id),
    decidido_por_nombre: textoONulo(o.decidido_por_nombre),
    decidido_at: textoONulo(o.decidido_at),
    decision_lote_id: textoONulo(o.decision_lote_id),
    decision_ia_fila_id: textoONulo(o.decision_ia_fila_id),
  };
  return {
    modelo: {
      decidido: nueve.decidido,
      origen: (origen as OrigenDecision | null) ?? null,
      nota: nueve.nota,
      propuesta_al_decidir: nueve.propuesta_al_decidir,
      decidido_por_nombre: nueve.decidido_por_nombre,
      decidido_at: nueve.decidido_at,
    },
    nueve,
  };
}

/** Vista previa del deshacer de una escritura: `tandas` = cuántas tandas se deshacen juntas; los conteos, sumados (las tiendas, sin repetir). */
export type ResumenDeshacer = { simulado: true; tandas: number; registros: number; cambiadas_despues: number; filas_inactivas: number; tiendas: number };

/** Línea de un registro que B2 reescribió SIN objetivo (el `Y+1` base cuyo `propuesto` rehízo escribir `Y`): el lote no le puso decisión. */
export const esLineaB2 = (l: Pick<LineaLoteMesaDb, "valor_esperado">): boolean => l.valor_esperado === null;

const SIN_ID = "00000000-0000-0000-0000-000000000000";

/** El id del lote `revertir_mesa` de una tanda que no es la más reciente de la escritura: derivado del `lote_id` del cuerpo y de la tanda (UUID con
 * forma de v5), así un reintento con el mismo cuerpo vuelve a dar los mismos ids y la base responde `repetido`. */
export function idDeshacerTanda(loteIdCuerpo: string, loteDeshecho: string): string {
  const h = sha256(`deshacer-tanda|${loteIdCuerpo}|${loteDeshecho}`);
  const variante = ((parseInt(h[16] ?? "0", 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const huellaDeshacer = (revId: string, confirmacionId: string, loteId: string): string => sha256(JSON.stringify(["deshacer", revId, confirmacionId, loteId]));

type DeshacerUno = { simulado: true; resumen: Omit<ResumenDeshacer, "simulado" | "tandas">; tiendas: string[] } | { simulado: false; status: 200 | 201; resultado: Record<string, unknown> };

/**
 * «Deshacer» una ESCRITURA de la mesa (`POST /api/mesa/lotes/[loteId]/deshacer`, tras la QA final de E2): el lote nombrado y todas las tandas de su
 * misma confirmación (`confirmacion_id`) que sigan sin deshacer, de la más reciente a la más antigua (`planDeshacerEscritura`), cada una con su lote
 * `revertir_mesa` (la base exige ese orden: MD005). La más reciente usa el `lote_id` del cuerpo; las demás, `idDeshacerTanda`. `simular: true` suma la
 * vista previa de las tandas (cada una contra lo de hoy). Si una tanda falla después de deshacer otras, el error lo dice («se deshicieron n de m»):
 * lo que queda escrito son las tandas más antiguas, y otro «Deshacer» sigue con ellas. Pasa por el semáforo de la escritura (`conCupo`).
 */
export async function deshacerLote(loteId: string, cuerpo: DeshacerCuerpo, actor: ActorMesa): Promise<Salida<ResultadoLote | { status: 200; resultado: ResumenDeshacer }>> {
  const d = db();
  const lote = await leerLoteMesa(d, loteId);
  if (lote.error) return fallaBase(lote.error, "leer el lote");
  if (!lote.data) return falla(errorConCodigo("Ese lote no existe.", 404, "lote_no_encontrado"));
  if (lote.data.tipo !== "mesa") return falla(errorConCodigo(MENSAJES_ESCRITURA.no_revertible, 409, "no_revertible"));
  const proyeccionId = lote.data.proyeccion_id;
  if (!proyeccionId) return falla(errorConCodigo(MENSAJES_ESCRITURA.no_revertible, 409, "no_revertible"));
  const elegido = lote.data;
  return conCupo(() => deshacerEscritura(elegido, proyeccionId, cuerpo, actor));
}

async function deshacerEscritura(lote: LoteMesaCabeceraDb, proyeccionId: string, cuerpo: DeshacerCuerpo, actor: ActorMesa): Promise<Salida<ResultadoLote | { status: 200; resultado: ResumenDeshacer }>> {
  const d = db();
  const grupo = await leerLotesDeEscritura(d, proyeccionId, lote.confirmacion_id);
  if (grupo.error) return fallaBase(grupo.error, "leer las tandas de la escritura");
  const lotes = grupo.data.some((l) => l.id === lote.id) ? grupo.data : [lote];
  const deshechos = await leerDeshechosDe(d, lotes.map((l) => l.id));
  if (deshechos.error) return fallaBase(deshechos.error, "leer si la escritura ya se deshizo");
  const masReciente = lotes[0]?.id ?? lote.id;
  const idDe = (id: string): string => (id === masReciente ? cuerpo.lote_id : idDeshacerTanda(cuerpo.lote_id, id));
  const plan = planDeshacerEscritura(lotes.map((l) => ({ id: l.id, deshecho_por: deshechos.data.get(l.id) ?? null })), idDe);
  const porId = new Map(lotes.map((l) => [l.id, l]));
  const noRevertible = () => falla(errorConCodigo(MENSAJES_ESCRITURA.no_revertible, 409, "no_revertible"));

  if (plan.pendientes.length === 0) {
    // Reintento de un deshacer que ya terminó: lo guardado (`200`). Si lo deshizo otro cuerpo, ya no hay nada que deshacer.
    if (cuerpo.simular || plan.repetidas.length === 0) return noRevertible();
    for (const id of plan.repetidas) {
      const r = await loteRepetido(idDe(id), proyeccionId, huellaDeshacer(idDe(id), cuerpo.confirmacion_id, id));
      if (r.respuesta) return r;
    }
    const guardadas = await respuestasDeshechas(lotes, deshechos.data);
    if (guardadas.respuesta) return guardadas;
    if (guardadas.data.length === 0) return noRevertible();
    return listo({ status: 200, resultado: resultadoEscritura(guardadas.data, true) });
  }

  // H2 (recheck de QA): si otra escritura POSTERIOR volvió a escribir, completó o adoptó alguna de estas láminas, primero se deshace esa.
  const todas = await leerEscrituras(d, proyeccionId);
  if (todas.respuesta) return todas;
  const bloquean = escriturasPosterioresQueBloquean(todas.data, plan.pendientes, lote.confirmacion_id);
  if (bloquean.length > 0) {
    return falla(errorConDetalle(MENSAJES_ESCRITURA.escritura_posterior_sin_deshacer, 409, "escritura_posterior_sin_deshacer", { laminas: bloquean }));
  }

  if (cuerpo.simular) {
    const suma: ResumenDeshacer = { simulado: true, tandas: plan.pendientes.length, registros: 0, cambiadas_despues: 0, filas_inactivas: 0, tiendas: 0 };
    const tiendas = new Set<string>();
    for (const id of plan.pendientes) {
      const l = porId.get(id);
      if (!l) return noRevertible();
      const r = await deshacerUnLote(l, proyeccionId, idDe(id), cuerpo.confirmacion_id, true, actor);
      if (r.respuesta) return r;
      if (!r.data.simulado) return fallaInterna("simular el deshacer");
      suma.registros += r.data.resumen.registros;
      suma.cambiadas_despues += r.data.resumen.cambiadas_despues;
      suma.filas_inactivas += r.data.resumen.filas_inactivas;
      for (const t of r.data.tiendas) tiendas.add(t);
    }
    suma.tiendas = tiendas.size;
    return listo({ status: 200, resultado: suma });
  }

  // H4 (recheck de QA): al reanudar un deshacer cortado, el resultado cuenta también las tandas de la escritura que ya se deshicieron (las más
  // recientes; su respuesta guardada), así `tandas` y `lotes` son los de la escritura entera.
  const previas = await respuestasDeshechas(lotes, deshechos.data);
  if (previas.respuesta) return previas;
  const respuestas: Record<string, unknown>[] = [...previas.data];
  const total = previas.data.length + plan.pendientes.length;
  let nuevas = 0;
  for (const [i, id] of plan.pendientes.entries()) {
    const l = porId.get(id);
    if (!l) return noRevertible();
    const r = await deshacerUnLote(l, proyeccionId, idDe(id), cuerpo.confirmacion_id, false, actor);
    if (r.respuesta) return i === 0 && previas.data.length === 0 ? r : falla(await avisoDeshacerParcial(r.respuesta, previas.data.length + i, total));
    if (r.data.simulado) return fallaInterna("deshacer la escritura");
    if (r.data.status === 201) nuevas++;
    respuestas.push(r.data.resultado);
  }
  return listo({ status: nuevas > 0 ? 201 : 200, resultado: resultadoEscritura(respuestas, nuevas === 0) });
}

/** Las respuestas guardadas de las tandas de la escritura que ya se deshicieron (por este cuerpo o por otro), de la más reciente a la más antigua. */
async function respuestasDeshechas(lotes: readonly LoteMesaCabeceraDb[], deshechos: ReadonlyMap<string, string>): Promise<Salida<Record<string, unknown>[]>> {
  const salida: Record<string, unknown>[] = [];
  for (const l of lotes) {
    const rev = deshechos.get(l.id);
    if (!rev) continue;
    const r = await respuestaDecisionMesa(db(), rev);
    if (r.error) return fallaBase(r.error, "leer lo que ya se deshizo de la escritura");
    if (r.data) salida.push(r.data);
  }
  return listo(salida);
}

/** El resultado de deshacer una escritura: cuántas tandas, la respuesta de la base de cada una y sus conteos sumados (los pinta la pantalla). */
function resultadoEscritura(respuestas: readonly Record<string, unknown>[], repetido: boolean): Record<string, unknown> {
  return { tipo: "revertir_mesa", tandas: respuestas.length, repetido, resumen: sumarResumenes(respuestas.map((r) => r.resumen)), lotes: respuestas };
}

/** Una tanda falló después de deshacer otras: el mismo error (código y estado) con lo que sí se deshizo, para que la pantalla lo diga. */
async function avisoDeshacerParcial(r: Response, hechas: number, total: number) {
  let mensaje = MENSAJES_ESCRITURA.error_interno as string;
  let codigo = "error_interno";
  try {
    const j = (await r.clone().json()) as { error?: unknown; codigo?: unknown };
    if (typeof j.error === "string") mensaje = j.error;
    if (typeof j.codigo === "string") codigo = j.codigo;
  } catch {
    // Sin cuerpo legible: el mensaje genérico.
  }
  return errorConDetalle(
    `Se deshicieron ${hechas} de ${total} tandas de esta escritura (las más recientes); las demás siguen escritas. ${mensaje} Vuelve a «Deshacer» para terminar.`,
    r.status,
    codigo,
    { tandas_deshechas: hechas, tandas: total }
  );
}

/**
 * Deshace UNA tanda (`revertir_mesa`): restaura `anterior` en cada registro objetivo que SIGUE con `decision_lote_id` = el lote
 * (`restaurarDecision`; en `Y`, B2 rehace el `Y+1` base); lo cambiado después va como `cambiada_despues` y se conserva; lo que ya no está activo, como
 * `fila_inactiva` (un rechazo por registro, identificado por `fila_clave` y año). Las líneas B2 del lote (sin objetivo, `valor_esperado` nulo) no se
 * restauran ni cuentan como cambiadas: su `Y+1` se recalcula con B2 tras restaurar `Y`. Totales de tienda: si nadie los movió después, vuelven exactos
 * a `anterior`; si no, bajan en el `Δ` del lote sin quedar bajo lo fijado (`max(D − Δ, Σ fijadas)`).
 */
async function deshacerUnLote(lote: LoteMesaCabeceraDb, proyeccionId: string, revId: string, confirmacionId: string, simular: boolean, actor: ActorMesa): Promise<Salida<DeshacerUno>> {
  const d = db();
  const loteId = lote.id;
  const huellaCuerpo = huellaDeshacer(revId, confirmacionId, loteId);
  if (!simular) {
    const previo = await loteRepetido(revId, proyeccionId, huellaCuerpo);
    if (previo.respuesta) return previo;
    if (previo.data) return listo({ simulado: false, status: 200, resultado: previo.data });
  }
  const pr = await proyeccionEditable(proyeccionId);
  if (pr.respuesta) return pr;
  const p = pr.data;
  if (lote.anio !== p.anio_en_curso) return falla(errorConCodigo(MENSAJES_ESCRITURA.no_revertible, 409, "no_revertible"));
  const ya = await leerDeshechoPor(d, loteId);
  if (ya.error) return fallaBase(ya.error, "leer si el lote ya se deshizo");
  if (ya.data) return falla(errorConCodigo(MENSAJES_ESCRITURA.no_revertible, 409, "no_revertible"));
  const lineasR = await leerLineasLoteMesa(d, loteId);
  if (lineasR.error) return fallaBase(lineasR.error, "leer las líneas del lote");
  const lineas: LineaLoteMesaDb[] = lineasR.data;
  const deRegistro = lineas.filter((l) => l.objetivo === "fila_anio" && l.resultado === "aplicada");
  const objetivos = deRegistro.filter((l) => !esLineaB2(l));
  const tocadas = new Set(deRegistro.map((l) => `${l.fila_clave}#${l.anio}`));
  const gmlIds = [...new Set(deRegistro.map((l) => l.fila_clave.split("|")[1] ?? "").filter((g) => g !== ""))].sort(porTexto);
  const m7 = await contextoM7(p, gmlIds);
  if (m7.respuesta) return m7;
  const { ctx, filas, tiendas, Y } = m7.data;
  const k = kDe(p);
  const ahora = sello();
  const porClave = new Map(filas.map((f) => [f.clave, f]));

  const registros: Record<string, unknown>[] = [];
  const nuevosTienda = new Map<string, RegistroModelo>();
  let cambiadas = 0;
  // Rechazos: la fila ya no está o alguien la cambió después (uno por registro: la base los identifica por `fila_clave` y año).
  const restaurables = new Map<string, { f: FilaConAnios; anio: number; ant: ReturnType<typeof anteriorDe> }>();
  const rechazadas = new Set<string>();
  let inactivas = 0;
  for (const l of objetivos) {
    const f = porClave.get(l.fila_clave);
    const a = f ? regDb(f, l.anio) : undefined;
    if (!f || !a || !a.activo) {
      inactivas++;
      rechazadas.add(`${l.fila_clave}#${l.anio}`);
      registros.push({ id: a?.id ?? l.fila_id ?? SIN_ID, fila_clave: l.fila_clave, anio: l.anio, rechazo: "fila_inactiva" });
      continue;
    }
    if (a.decision_lote_id !== loteId) {
      cambiadas++;
      rechazadas.add(`${l.fila_clave}#${l.anio}`);
      registros.push({ id: a.id, fila_clave: l.fila_clave, anio: l.anio, rechazo: "cambiada_despues", valor_actual: vigenteDb(a), decidido_anterior: a.decidido });
      continue;
    }
    restaurables.set(`${l.fila_clave}#${l.anio}`, { f, anio: l.anio, ant: anteriorDe(l.anterior) });
  }
  const grupos = new Map<string, FilaConAnios[]>();
  for (const f of filas) {
    const kb = claveBaseDe(f.clave);
    const lista = grupos.get(kb);
    if (lista) lista.push(f);
    else grupos.set(kb, [f]);
  }
  for (const [, lista] of [...grupos].sort((a, b) => porTexto(a[0], b[0]))) {
    const modelos = new Map(lista.map((f) => [f.id, aFilaModelo(f, k, Y)]));
    const rest = (f: FilaConAnios, anio: number) => restaurables.get(`${f.clave}#${anio}`);
    let tiendaY = false;
    for (const f of lista) {
      const x = f.tienda_id !== null ? rest(f, Y) : undefined;
      if (!x) continue;
      modelos.set(f.id, restaurarDecisionTienda(modelos.get(f.id) as FilaModelo, Y, x.ant.modelo, ctx));
      tiendaY = true;
    }
    const tiendasDelGrupo = lista.filter((f) => f.tienda_id !== null).map((f) => modelos.get(f.id) as FilaModelo);
    const base = lista.find((f) => f.tienda_id === null);
    let b2 = false;
    if (base) {
      let m = modelos.get(base.id) as FilaModelo;
      const xY = rest(base, Y);
      if (xY) {
        m = restaurarDecision(m, tiendasDelGrupo, Y, xY.ant.modelo, ctx);
        b2 = true;
      } else if (tiendaY) {
        m = recalcularBaseSiguiente(m, tiendasDelGrupo, ctx);
        b2 = true;
      }
      const xY1 = rest(base, Y + 1);
      if (xY1) m = restaurarDecision(m, tiendasDelGrupo, Y + 1, xY1.ant.modelo, ctx);
      modelos.set(base.id, m);
    }
    for (const f of lista) {
      const x = f.tienda_id !== null ? rest(f, Y + 1) : undefined;
      if (x) modelos.set(f.id, restaurarDecisionTienda(modelos.get(f.id) as FilaModelo, Y + 1, x.ant.modelo, ctx));
    }
    for (const f of lista) {
      const m = modelos.get(f.id) as FilaModelo;
      for (const anio of [Y, Y + 1]) {
        const a = regDb(f, anio);
        const r = registroModeloDe(m, anio);
        if (!a || !a.activo || !r) continue;
        const x = rest(f, anio);
        // El `Y+1` base de B2 solo se manda si el lote deshecho lo escribió (línea `fila_anio` aplicada): la base rechaza con MD011 cualquier
        // registro de `revertir_mesa` que el lote deshecho no tocó (seguridad, menor 2).
        const esB2 = !x && f.tienda_id === null && anio === Y + 1 && b2 && !rechazadas.has(`${f.clave}#${anio}`) && tocadas.has(`${f.clave}#${anio}`);
        if (!x && !esB2) continue;
        if (!mesesCuadran(r)) {
          console.error(`[mesa] deshacer: meses que no cuadran en ${f.clave}#${anio}`);
          return falla(errorConCodigo(MENSAJES_ESCRITURA.error_interno, 500, "error_interno"));
        }
        const set = x
          ? { ...setMesa(payloadAnioDecision(f.id, r, x.ant.nueve.decidido_por_id as string | null, null, null) as Record<string, unknown>, true), ...x.ant.nueve }
          : setMesa(payloadAnioDecision(f.id, r, undefined) as Record<string, unknown>, false);
        registros.push({ id: a.id, fila_clave: f.clave, gm_clave: "", anio, updated_at_esperado: a.updated_at, objetivo: x !== undefined, set });
        if (x && f.tienda_id !== null) nuevosTienda.set(`${f.id}#${anio}`, r);
      }
    }
  }

  const totales: Record<string, unknown>[] = [];
  for (const l of lineas.filter((x) => x.objetivo === "tienda" && x.tienda_id !== null).sort((a, b) => porTexto(a.tienda_id ?? "", b.tienda_id ?? "") || a.anio - b.anio)) {
    const fila = tiendas.find((t) => t.tienda_id === l.tienda_id && t.anio === l.anio && t.activo);
    if (!fila) continue;
    const ant = objeto(l.anterior);
    const exacto = fila.decidido !== null && l.valor !== null && Number(fila.decidido) === Number(l.valor);
    let set: Record<string, unknown>;
    if (exacto) {
      set = {
        decidido: numeroONulo(ant.decidido),
        origen: textoONulo(ant.origen),
        nota: textoONulo(ant.nota),
        propuesta_al_decidir: numeroONulo(ant.propuesta_al_decidir),
        decidido_at: textoONulo(ant.decidido_at),
        decidido_por_id: textoONulo(ant.decidido_por_id),
        decidido_por_nombre: textoONulo(ant.decidido_por_nombre),
      };
    } else {
      const porGml = objeto((ant.delta_por_gml ?? null) as Json | null);
      const delta = Object.values(porGml).reduce<number>((s, v) => s + (numeroONulo(v) ?? 0), 0);
      const s = await sumaFijadasTienda(p, fila.tienda_id, fila.anio, nuevosTienda);
      if (s.respuesta) return s;
      set = {
        decidido: Math.max(0, Math.max(Number(fila.decidido ?? s.data.vigenteAntes) - delta, s.data.fijadas)),
        origen: "manual",
        nota: `Mesa de decisión · total devuelto al deshacer una escritura · por ${actor.nombre}`,
        propuesta_al_decidir: fila.propuesto,
        decidido_at: ahora,
        decidido_por_id: actor.id,
        decidido_por_nombre: actor.nombre,
      };
    }
    totales.push({ id: fila.id, updated_at_esperado: fila.updated_at, set });
  }

  if (simular) {
    return listo({
      simulado: true,
      resumen: { registros: registros.filter((r) => r.objetivo === true).length, cambiadas_despues: cambiadas, filas_inactivas: inactivas, tiendas: totales.length },
      tiendas: totales.map((t) => String(t.id)),
    });
  }
  const payload = {
    lote: {
      id: revId,
      confirmacion_id: confirmacionId,
      proyeccion_id: p.id,
      tipo: "revertir_mesa",
      deshace_lote_id: loteId,
      anio: Y,
      huella_cuerpo: huellaCuerpo,
      calculado_at_esperado: p.calculado_at,
      perfil_id: actor.id,
      usuario_nombre: actor.nombre,
      nota: null,
    },
    laminas: [],
    registros,
    tiendas: totales,
  };
  const conEv = await conEventoMesa(p, actor, "deshacer", revId, { anio: Y, deshace_lote_id: loteId, registros: registros.length, tiendas: totales.length }, null, payload);
  if (conEv.respuesta) return conEv;
  const r = await aplicarDecisionMesa(d, conEv.data);
  if (r.error) return traducirFalla(r.error, actor.rol, "deshacer");
  if (!r.data) return fallaInterna("deshacer la escritura");
  if (r.data.repetido !== true) await refrescarResumen(d, p, m7.data.catalogo.data?.catalogo);
  return listo({ simulado: false, status: r.data.repetido === true ? 200 : 201, resultado: r.data });
}
