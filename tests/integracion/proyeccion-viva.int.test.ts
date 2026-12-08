import type { Client } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, contar, escalar, filas } from "./ayudas";
import { conexion } from "./cliente-pg";
import { sembrarProyeccion, type Escenario } from "./fixture-proyeccion";

/**
 * 07k (E1) por los SERVICIOS contra el Postgres real con la 0055: el resolutor `proyeccionDeCompras` (viva, foto de referencia con el cálculo
 * incompleto, transición sin viva), `asegurarFotoReferencia` (mensual, repetida), la foto manual (FT004 con el nombre repetido), la lista de
 * fotos, el evento con su `evento_id` en el registro (y la guardia que lo anula si caduca), `aprobarConFoto` (M14 sobre la viva, con su foto
 * `aprobacion`) y `registrarEvento` sobre una foto (no inserta). `supabaseAdmin()` es el cliente de `cliente-pg.ts` (service_role, dentro de
 * la transacción de la prueba, que se revierte). La viva se marca a mano (`update … set es_viva = true`): lo que haría el paso 07K2, que NO
 * se ejecuta aquí. Cifras inventadas.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const { proyeccionDeCompras, asegurarFotoReferencia, tomarFotoManual, listarFotos, registrarEvento, leerViva } = await import("@/lib/proyeccion/viva");
const { aprobarConFoto } = await import("@/lib/direccion/consultas");
const { archivarProyeccion, cerrarProyeccion, ejecutarCalculo } = await import("@/lib/proyeccion/servicio");
const { marcarCalculoIncompleto, tomarCalculo } = await import("@/lib/proyeccion/consultas");
const { clienteSupabasePg } = await import("./cliente-pg");

type Db = Parameters<typeof proyeccionDeCompras>[0];
const db = (): Db => clienteSupabasePg() as unknown as Db;
const NS = 9701;

describe.skipIf(!HAY_BASE)("07k E1: la proyección viva por los servicios (Postgres real)", () => {
  let c: Client;
  let e: Escenario;
  let kPrima = "";

  beforeEach(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    e = await sembrarProyeccion(c, NS);
    // Un mes publicado y terminado (el anterior al de hoy en Lima): `k'` de la viva.
    const kEsperado = await escalar<string>(c, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
    if ((await contar(c, "cargas_venta_stock", "periodo = $1::date and estado = 'publicada'", [kEsperado])) === 0) {
      await c.query("insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now())", [kEsperado]);
    }
    kPrima = await escalar<string>(c, "select to_char(public.flujo_k_prima(), 'YYYY-MM')");
    // La viva: la proyección del fixture, calculada, del año de k'.
    await c.query("update public.proyecciones set es_viva = true, anio_en_curso = $2, resumen = $3::jsonb where id = $1", [
      e.proy,
      Number(kPrima.slice(0, 4)),
      JSON.stringify({ totales: { [kPrima.slice(0, 4)]: { total: 4000 } } }),
    ]);
  });

  afterEach(async () => {
    conexion.c = null;
    conexion.escrituras = false;
    await cerrarConRollback(c);
  });

  it("proyeccionDeCompras: con la viva al día, la viva (fuente viva, cubre en_curso y el año siguiente)", async () => {
    const anio = Number(kPrima.slice(0, 4));
    const r = await proyeccionDeCompras(db(), anio);
    expect(r.respuesta).toBeNull();
    expect(r.data).toMatchObject({ fuente: "viva", motivo_foto: null, cubre: "en_curso", k_prima: kPrima });
    expect(r.data?.proyeccion.id).toBe(e.proy);
    expect((await proyeccionDeCompras(db(), anio + 1)).data?.cubre).toBe("siguiente");
    const fuera = await proyeccionDeCompras(db(), anio + 2);
    expect(fuera.respuesta?.status).toBe(404);
  });

  it("asegurarFotoReferencia: copia la viva a una foto mensual con su referencia; la segunda vez es la misma (repetida)", async () => {
    const actor = { id: e.b.planner, nombre: "IT Planner", rol: "planner" as const };
    const r1 = await asegurarFotoReferencia(db(), actor);
    expect(r1.respuesta).toBeNull();
    expect(r1.data?.tomada).toBe(true);
    const fotoId = r1.data?.foto_id as string;
    const [foto] = await filas<{ estado: string; foto_motivo: string; es_viva: boolean; foto_de_id: string }>(c, "select estado, foto_motivo, es_viva, foto_de_id from public.proyecciones where id = $1", [fotoId]);
    expect(foto).toMatchObject({ estado: "archivada", foto_motivo: "mensual", es_viva: false, foto_de_id: e.proy });
    expect(await contar(c, "proyeccion_fotos_referencia", "foto_id = $1 and periodo = $2::date and activo", [fotoId, `${kPrima}-01`])).toBe(1);
    // Copia las filas de la viva (sin histórico).
    expect(await contar(c, "proyeccion_filas", "proyeccion_id = $1", [fotoId])).toBe(await contar(c, "proyeccion_filas", "proyeccion_id = $1", [e.proy]));

    const r2 = await asegurarFotoReferencia(db(), actor);
    expect(r2.data).toEqual({ foto_id: fotoId, tomada: false, reutilizada: false });
  });

  it("con el cálculo incompleto, Compras lee la foto de referencia (R14); sin foto, la viva (R6)", async () => {
    const anio = Number(kPrima.slice(0, 4));
    await c.query("update public.proyecciones set calculo_incompleto = true where id = $1", [e.proy]);
    const sinFoto = await proyeccionDeCompras(db(), anio);
    expect(sinFoto.data).toMatchObject({ fuente: "viva", foto_referencia: null });
    // La foto exige la viva sin cálculo pendiente: se toma antes y luego queda el cálculo incompleto.
    await c.query("update public.proyecciones set calculo_incompleto = false where id = $1", [e.proy]);
    const foto = await asegurarFotoReferencia(db(), null);
    await c.query("update public.proyecciones set calculo_incompleto = true where id = $1", [e.proy]);
    const conFoto = await proyeccionDeCompras(db(), anio);
    expect(conFoto.data).toMatchObject({ fuente: "foto_referencia", motivo_foto: "calculo_incompleto" });
    expect(conFoto.data?.proyeccion.id).toBe(foto.data?.foto_id);
    // Y la foto no se toma con el cálculo incompleto: 409 calculo_en_curso (FT001).
    const manual = await tomarFotoManual(db(), { nombre: "Durante el cálculo" }, { id: e.b.planner, nombre: "IT Planner", rol: "planner" });
    expect(manual.respuesta?.status).toBe(409);
  });

  it("sin viva (transición): la cerrada de siempre; sin cerrada, 404 sin_proyeccion", async () => {
    await c.query("update public.proyecciones set es_viva = false where id = $1", [e.proy]);
    expect((await leerViva(db())).data).toBeNull();
    const anio = Number(kPrima.slice(0, 4));
    const sin = await proyeccionDeCompras(db(), anio);
    expect(sin.respuesta?.status).toBe(404);
    expect(await sin.respuesta?.json()).toMatchObject({ codigo: "sin_proyeccion" });
    await c.query("update public.proyecciones set estado = 'cerrada', cerrada_at = now() where id = $1", [e.proyB]);
    await c.query("update public.proyecciones set anio_en_curso = $2 where id = $1", [e.proyB, anio]);
    const conCerrada = await proyeccionDeCompras(db(), anio);
    expect(conCerrada.data).toMatchObject({ fuente: "cerrada_transicion", cubre: "en_curso" });
    expect(conCerrada.data?.proyeccion.id).toBe(e.proyB);
  });

  it("foto manual: 201 con su nombre y nota; el mismo nombre en el año, 409 nombre_repetido; la lista las trae de la más reciente a la más antigua", async () => {
    const actor = { id: e.b.planner, nombre: "IT Planner", rol: "planner" as const };
    const a = await tomarFotoManual(db(), { nombre: "Antes del comité", nota: "Para comparar" }, actor);
    expect(a.respuesta).toBeNull();
    expect(a.data).toMatchObject({ nombre: "Antes del comité", motivo: "manual", nota: "Para comparar", foto_por_nombre: "IT Planner" });
    const rep = await tomarFotoManual(db(), { nombre: "ANTES DEL COMITÉ" }, actor);
    expect(rep.respuesta?.status).toBe(409);
    expect(await rep.respuesta?.json()).toMatchObject({ codigo: "nombre_repetido" });
    const ref = await asegurarFotoReferencia(db(), actor);
    const lista = await listarFotos(db(), {});
    expect(lista.respuesta).toBeNull();
    const ids = lista.data?.fotos.map((f) => f.id) ?? [];
    expect(ids).toContain(a.data?.id);
    // La viva no cambió desde la manual: la referencia de k' REUTILIZA esa foto (no copia otra) y la manual pasa a ser la referencia del mes.
    expect(ref.data).toMatchObject({ foto_id: a.data?.id, reutilizada: true, tomada: false });
    expect(lista.data?.fotos.find((f) => f.id === a.data?.id)?.meses_referencia).toEqual([kPrima]);
    const mensuales = await listarFotos(db(), { motivo: "mensual" });
    expect(mensuales.data?.fotos.every((f) => f.motivo === "mensual")).toBe(true);
    expect(mensuales.data?.fotos.some((f) => f.id === a.data?.id)).toBe(false);
  });

  it("el evento de una decisión queda en el registro; una escritura sin evento nuevo lo anula (guardia); sobre una foto no se inserta", async () => {
    const actor = { id: e.b.planner, nombre: "IT Planner", rol: "planner" as const };
    const ev = await registrarEvento(db(), { proyeccionId: e.proy, tipo: "decision", actor, resumen: { prueba: true } });
    expect(ev.respuesta).toBeNull();
    const reg = [...e.registros.values()][0];
    await c.query("update public.proyeccion_fila_anios set decidido = 1500, origen = 'manual', evento_id = $2 where id = $1", [reg.id, ev.data]);
    expect(await escalar(c, "select evento_id::text from public.proyeccion_fila_anios where id = $1", [reg.id])).toBe(ev.data);
    // Otra decisión que no trae evento: la guardia lo pone en NULL (un camino que olvidó su evento no se atribuye al anterior).
    await c.query("update public.proyeccion_fila_anios set decidido = 1600 where id = $1", [reg.id]);
    expect(await escalar(c, "select evento_id from public.proyeccion_fila_anios where id = $1", [reg.id])).toBeNull();
    // Los cambios quedan en el historial de la viva y la revisión sube.
    expect(await contar(c, "proyeccion_cambios", "proyeccion_id = $1", [e.proy])).toBeGreaterThan(0);
    expect(Number(await escalar(c, "select revision from public.proyeccion_revision where proyeccion_id = $1", [e.proy]))).toBeGreaterThan(0);

    const foto = await asegurarFotoReferencia(db(), actor);
    const [pf] = await filas<{ estado: string; foto_motivo: string }>(c, "select estado, foto_motivo from public.proyecciones where id = $1", [foto.data?.foto_id]);
    const sobreFoto = await registrarEvento(db(), { proyeccionId: foto.data?.foto_id as string, tipo: "decision", actor }, pf);
    expect(sobreFoto.data).toBeNull();
  });

  it("M14 sobre la viva: aprobarConFoto toma la foto `aprobacion` y la ata a la aprobación; con otra huella, huella_distinta sin foto", async () => {
    const huella = await escalar<string>(c, "select public.huella_proyeccion($1)", [e.proy]);
    const params = {
      proyeccion_id: e.proy,
      huella_vista: huella,
      resultado: "aprobada" as const,
      motivo: null,
      comentario: null,
      resumen: { huella } as never,
      perfil_id: e.b.admin,
      usuario_nombre: "IT Admin",
      rol: "admin" as const,
    };
    const fotosAntes = await contar(c, "proyecciones", "foto_motivo = 'aprobacion'");
    const mala = await aprobarConFoto(db() as never, { ...params, huella_vista: "0".repeat(32), resumen: { huella: "0".repeat(32) } as never });
    expect(mala.error).toBeNull();
    expect(mala.data).toMatchObject({ error: "huella_distinta", huella_actual: huella });
    expect(await contar(c, "proyecciones", "foto_motivo = 'aprobacion'")).toBe(fotosAntes);

    const r = await aprobarConFoto(db() as never, params);
    expect(r.error).toBeNull();
    const fila = r.data as { id: string; foto_id: string; foto_reutilizada: boolean; estado_proyeccion: string };
    expect(fila.foto_id).toBeTruthy();
    expect(fila.estado_proyeccion).toBe("en_trabajo");
    expect(fila.foto_reutilizada).toBe(false);
    const [foto] = await filas<{ foto_motivo: string; foto_de_id: string }>(c, "select foto_motivo, foto_de_id from public.proyecciones where id = $1", [fila.foto_id]);
    expect(foto).toEqual({ foto_motivo: "aprobacion", foto_de_id: e.proy });

    // Pedir aprobar otra que no es la viva: no_es_viva.
    const otra = await aprobarConFoto(db() as never, { ...params, proyeccion_id: e.proyB });
    expect(otra.data).toMatchObject({ error: "no_es_viva" });
  });

  it("decisión de construcción, 410 solo con viva: con viva, cerrar y archivar responden 410 retirada; sin viva, archivar sigue con las reglas de siempre", async () => {
    const actor = { id: "00000000-0000-4000-8000-000000000000", nombre: "Prueba" };
    const conViva = [await cerrarProyeccion(e.proy, null, true, actor), await archivarProyeccion(e.proyB)];
    for (const r of conViva) {
      expect(r.respuesta?.status).toBe(410);
      expect(((await r.respuesta?.json()) as { codigo: string }).codigo).toBe("retirada");
    }
    expect(await escalar<string>(c, "select estado from public.proyecciones where id = $1", [e.proyB])).not.toBe("archivada");

    // Sin viva (antes del paso): archivar pasa a las reglas de siempre. Sobre una ya archivada responde el `409 archivada` de M7 (no 410): así se
    // prueba el camino sin escrituras directas (el cliente de prueba no las admite; el archivado completo lo prueban los handlers con la base falsa).
    await c.query("update public.proyecciones set es_viva = false where id = $1", [e.proy]);
    await c.query("update public.proyecciones set estado = 'archivada' where id = $1", [e.proyB]);
    const sinViva = await archivarProyeccion(e.proyB);
    expect(sinViva.respuesta?.status).toBe(409);
    expect(((await sinViva.respuesta?.json()) as { codigo: string }).codigo).toBe("archivada");
  });
  it("R11 (QA E1): un cálculo que se retira antes de escribir no enciende calculo_incompleto; la bandera solo la enciende la escritura condicional con el candado", async () => {
    type Ctx = Parameters<typeof ejecutarCalculo>[2];
    type Proy = Parameters<typeof ejecutarCalculo>[1];
    conexion.escrituras = true;
    const [viva] = await filas<Proy>(c, "select * from public.proyecciones where id = $1", [e.proy]);
    // Sin el mes del corte publicado (`cargas` vacío): `calcularYGuardar` se retira con 409 hasta_periodo_sin_cargar antes de escribir.
    const r = await ejecutarCalculo(db(), viva, { cargas: {} } as unknown as Ctx, { previasDe: null });
    expect(r.respuesta?.status).toBe(409);
    expect(((await r.respuesta?.json()) as { codigo: string }).codigo).toBe("hasta_periodo_sin_cargar");
    const [tras] = await filas<{ calculo_incompleto: boolean; calculando_desde: string | null }>(c, "select calculo_incompleto, calculando_desde from public.proyecciones where id = $1", [e.proy]);
    expect(tras).toEqual({ calculo_incompleto: false, calculando_desde: null });
    // Y la foto se sigue pudiendo tomar (tomar_foto_proyeccion no responde FT001).
    const foto = await tomarFotoManual(db(), { nombre: "Tras el rechazo" }, { id: e.b.planner, nombre: "IT Planner", rol: "planner" });
    expect(foto.respuesta).toBeNull();

    // La escritura condicional: con otro candado no toca nada; con el tomado (el texto que devolvió la base) enciende la bandera.
    const t = await tomarCalculo(db(), e.proy, null, new Date().toISOString());
    const tomado = t.data?.calculando_desde as string;
    expect(tomado).toBeTruthy();
    expect(t.data?.calculo_incompleto).toBe(false);
    expect((await marcarCalculoIncompleto(db(), e.proy, "2000-01-01T00:00:00Z")).data).toBeNull();
    expect(await escalar<boolean>(c, "select calculo_incompleto from public.proyecciones where id = $1", [e.proy])).toBe(false);
    expect((await marcarCalculoIncompleto(db(), e.proy, tomado)).data?.calculo_incompleto).toBe(true);
  });
});
