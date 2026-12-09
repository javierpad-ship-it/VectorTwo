import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HAY_BASE, abrirConTransaccion, cerrarConRollback, escalar, filas, sembrarBase, uid, type Base } from "./ayudas";
import { conexion } from "./cliente-pg";

/**
 * 07k E3 por los SERVICIOS, de punta a punta contra el Postgres real (con la 0056): vista previa → una decisión en la viva → abrir el año. Todo corre
 * en la transacción de la prueba (`cliente-pg.ts`, como `service_role`) y se deshace al final. Se fijan solo el contexto del cálculo (meses
 * publicados hasta `k'`, una tienda de mismas tiendas, sin nodos: no se lee venta) y el motor: `calcularProyeccion` devuelve las filas de la viva
 * con las decisiones que le llegan en `previas`, así se ve QUÉ hereda el cálculo (D1). Lo demás es lo real: crear la en preparación, guardar el
 * cálculo, `registrar_herencia_anio`, `pasar_viva` (con su `share row exclusive`, su foto de referencia y sus poscondiciones) y leer la viva nueva.
 *
 * Los años salen del `k'` real (el mes anterior al de hoy en Lima): la nueva es la del año de `k'` y la saliente, la del anterior. La guardia sube
 * la revisión una vez por transacción y proyección: para que una decisión de la prueba cuente como «otra transacción», se apaga su bandera local
 * (`vector2.vista_<id>`) antes. Cifras inventadas.
 */

vi.mock("@/lib/supabase/admin", async () => {
  const m = await import("./cliente-pg");
  return { supabaseAdmin: () => m.clienteSupabasePg() };
});

const CTX: { valor: import("@/lib/proyeccion/contexto").ContextoCalculo | null } = { valor: null };
vi.mock("@/lib/proyeccion/contexto", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/contexto")>();
  return {
    ...real,
    cargarCatalogo: async () => ({
      data: { catalogo: { nodos: new Map(), agrupacionesMarca: new Map(), ordenAgrupacionesMarca: new Map(), agrupacionesEstacionalidad: new Map() }, equivalencias: [], nodosDb: [], generos: [] },
      respuesta: null,
    }),
    cargarContextoCalculo: async () => ({ data: CTX.valor, respuesta: null }),
    leerVentaTiendaMeses: async () => ({ data: [], respuesta: null }),
  };
});

type Entrada = import("@/lib/proyeccion/tipos").EntradaCalculo;
type Salida = ReturnType<typeof import("@/lib/proyeccion/calculo").calcularProyeccion>;
/** El motor de la prueba: las filas base de la viva para `anio` y `anio + 1`, con las decisiones de `previas`. `romper` deja un registro inválido. */
const MOTOR: { plantilla: import("@/lib/proyeccion/tipos").FilaModelo[]; entradas: Entrada[]; romper: boolean } = { plantilla: [], entradas: [], romper: false };
vi.mock("@/lib/proyeccion/calculo", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/proyeccion/calculo")>();
  const { bloquesDeAnio, clavesPertenencia } = await import("@/lib/proyeccion/bloques");
  return {
    ...real,
    calcularProyeccion: (e: Entrada): Salida => {
      MOTOR.entradas.push(e);
      const filas = MOTOR.plantilla.map((f) => ({
        ...f,
        registros: [e.anio, e.anio + 1].map((anio) => {
          const plantilla = f.registros[f.registros.length - 1];
          const p = e.previas?.filas.get(`${f.clave}#${anio}`);
          const decidido = p?.decidido ?? null;
          return {
            ...plantilla,
            anio,
            vendido: MOTOR.romper ? -1 : anio === e.anio ? 60 : 0,
            propuesto: 450,
            decidido,
            origen: decidido === null ? null : (p?.origen ?? "manual"),
            propuesta_al_decidir: decidido === null ? null : (p?.propuesta_al_decidir ?? 450),
            nota: p?.nota ?? null,
            crecimiento_pct: p?.crecimiento_pct ?? null,
            decidido_por_nombre: p?.decidido_por_nombre ?? null,
            decidido_at: p?.decidido_at ?? null,
            vigente: decidido ?? 450,
            meses: null,
            meses_propuestos: null,
            origen_meses: null,
            avisos: [],
          };
        }),
      }));
      // Los bloques de tiendas como los arma el motor de verdad: sin ellos la proyección quedaría «desactualizada» (tiendas_cambiadas) y la vista
      // previa no se reutilizaría nunca.
      const claves = clavesPertenencia(e.tiendas, e.anio);
      const bloques = { [e.anio]: bloquesDeAnio(e.tiendas, e.anio, claves), [e.anio + 1]: bloquesDeAnio(e.tiendas, e.anio + 1, claves) };
      return { filas, tiendas: [], bloques, resumen: {} } as unknown as Salida;
    },
  };
});

const { simularCambioDeAnio, confirmarCambioDeAnio } = await import("@/lib/proyeccion/servicio-cambio-de-anio");
const { cambioDeAnioDe } = await import("@/lib/proyeccion/servicio-viva");
const { calcularServicio } = await import("@/lib/proyeccion/servicio");
const { leerFilasConAnios, leerProyeccionDb } = await import("@/lib/proyeccion/consultas");
const { aFilaModelo } = await import("@/lib/proyeccion/persistencia");
const { supabaseAdmin } = await import("@/lib/supabase/admin");

const NS = 9757;
const clave = (k: number) => `IT${NS}-CS${k}`;

describe.skipIf(!HAY_BASE)("07k E3 por los servicios: simular → decidir en la viva → abrir el año (Postgres real)", () => {
  let c: Client;
  let b: Base;
  let saliente = "";
  let kPrima = "";
  let anioNuevo = 0;
  let anioSal = 0;
  const actor = () => ({ id: b.planner, nombre: "IT Planner", rol: "planner" });
  const d = () => supabaseAdmin();

  const registroDe = async (proy: string, k: number, anio: number) =>
    (
      await filas<{ decidido: string | null; origen: string | null; nota: string | null; crecimiento_pct: string | null }>(
        c,
        "select a.decidido, a.origen, a.nota, a.crecimiento_pct from public.proyeccion_fila_anios a join public.proyeccion_filas f on f.id = a.fila_id where f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3",
        [proy, clave(k), anio]
      )
    )[0];
  const proyeccion = async (id: string) =>
    (await filas<{ estado: string; es_viva: boolean; foto_motivo: string | null; nombre: string; anio_en_curso: number; copiada_de_id: string | null; hasta: string }>(
      c,
      "select estado, es_viva, foto_motivo, nombre, anio_en_curso, copiada_de_id::text, to_char(hasta_periodo, 'YYYY-MM') as hasta from public.proyecciones where id = $1",
      [id]
    ))[0];
  const delAnioNuevo = async () => filas<{ id: string }>(c, "select id::text from public.proyecciones where anio_en_curso = $1 and estado = 'en_trabajo' and not es_viva", [anioNuevo]);
  /** Una decisión en la viva como si fuera otra transacción (la guardia sube la revisión una vez por transacción y proyección). */
  const decidirEnViva = async (k: number, decidido: number) => {
    await c.query("select set_config($1, '0', true)", [`vector2.vista_${saliente.replace(/-/g, "")}`]);
    await c.query(
      "update public.proyeccion_fila_anios a set decidido = $4, origen = 'manual', propuesta_al_decidir = a.propuesto, nota = 'Comité IT' from public.proyeccion_filas f where f.id = a.fila_id and f.proyeccion_id = $1 and f.clave = $2 and a.anio = $3",
      [saliente, clave(k), anioNuevo, decidido]
    );
  };

  beforeAll(async () => {
    c = await abrirConTransaccion();
    conexion.c = c;
    b = await sembrarBase(c, NS);
    if (Number(await escalar(c, "select count(*) from public.proyecciones where es_viva")) > 0) throw new Error("La base de pruebas ya tiene una viva: esta prueba crea la suya.");

    const kEsperado = await escalar<string>(c, "select to_char(date_trunc('month', (now() at time zone 'America/Lima')::date) - interval '1 month', 'YYYY-MM-DD')");
    if (Number(await escalar(c, "select count(*) from public.cargas_venta_stock where periodo = $1::date and estado = 'publicada'", [kEsperado])) === 0) {
      await c.query("insert into public.cargas_venta_stock (periodo, estado, publicada_at) values ($1::date, 'publicada', now())", [kEsperado]);
    }
    kPrima = (await escalar<string>(c, "select to_char(public.flujo_k_prima(), 'YYYY-MM')")) as string;
    anioNuevo = Number(kPrima.slice(0, 4));
    anioSal = anioNuevo - 1;
    // Otras pruebas confirman proyecciones en trabajo en la base clonada: dentro de ESTA transacción (se deshace) se archivan las del año nuevo, que
    // de otro modo serían «otra en trabajo del año nuevo que no sale de la viva» (`409 en_preparacion`).
    await c.query("update public.proyecciones set estado = 'archivada' where anio_en_curso = $1 and estado = 'en_trabajo'", [anioNuevo]);

    // La viva saliente: tres filas base. En el año nuevo: F1 decidida en 500, F2 en 600 y F3 sin decidir con un % propio (no es una decisión).
    const ag = await escalar<string>(c, "insert into public.agrupaciones_marca (codigo, nombre) values ($1, $2) returning id::text", [`AGCS${NS}`, `AGRUPACION CS ${NS}`]);
    saliente = uid(NS, 501);
    await c.query(
      "insert into public.proyecciones (id, anio_en_curso, nombre, hasta_periodo, parametros, resumen, calculado_at) values ($1, $2, $3, $4::date, $5::jsonb, '{}'::jsonb, now())",
      [saliente, anioSal, `IT Viva ${NS}`, `${anioSal}-12-01`, JSON.stringify({ crecimiento_pct_defecto: 4, crecimiento_objetivo_pct: 9 })]
    );
    for (let k = 1; k <= 3; k++) {
      const f = await escalar<string>(
        c,
        "insert into public.proyeccion_filas (proyeccion_id, gml_id, agrupacion_marca_id, clave, nivel_proyectado, historico) values ($1, $2, $3, $4, 'GML', '{}'::jsonb) returning id::text",
        [saliente, b.gml, ag, clave(k)]
      );
      for (const anio of [anioSal, anioNuevo]) {
        const decidido = anio === anioNuevo && k < 3 ? 400 + k * 100 : null;
        await c.query(
          "insert into public.proyeccion_fila_anios (fila_id, anio, bloque, vendido, propuesto, metodo, decidido, origen, propuesta_al_decidir, nota, crecimiento_pct) values ($1, $2, 'mismas', 0, 450, 'avance', $3, $4, $5, $6, $7)",
          [f, anio, decidido, decidido === null ? null : "manual", decidido === null ? null : 450, decidido === null ? null : `Nota ${k}`, anio === anioNuevo && k === 3 ? 12 : null]
        );
      }
    }
    await c.query("update public.proyecciones set es_viva = true where id = $1", [saliente]);

    const leidas = await leerFilasConAnios(d(), saliente, { columnas: "completas", soloActivas: true });
    if (leidas.error) throw new Error(`no se pudo leer la viva: ${leidas.error.message}`);
    MOTOR.plantilla = leidas.data.map((x) => aFilaModelo(x, 12, anioSal));

    const publicados: string[] = [];
    for (let a = anioNuevo - 3; a <= anioNuevo; a++) for (let m = 1; m <= 12; m++) publicados.push(`${a}-${String(m).padStart(2, "0")}`);
    const pub = publicados.filter((m) => m <= kPrima);
    CTX.valor = {
      tiendasDb: [],
      tiendas: [{ id: uid(NS, 601), codigo: "T1", nombre: "TIENDA IT CS", tipo: "Tienda", activo: true, fecha_apertura: "2015-01-01", fecha_cierre: null, zona: null, venta_esperada: null, referente_id: null }],
      cargas: Object.fromEntries(pub.map((m) => [m, `carga-${m}`])),
      cargasLista: [],
      publicados: pub,
      catalogo: { nodos: new Map(), agrupacionesMarca: new Map(), ordenAgrupacionesMarca: new Map(), agrupacionesEstacionalidad: new Map() },
      nodos: [],
      agrupaciones: [],
      vigentesFilas: [],
      vigentes: [],
      periodos: [],
      periodosClase: [],
      factoresDb: [],
      factores: [],
      configFlujo: {},
      huellaFlujo: null,
      generosMatriz: [],
      huellaCargas: "",
      huellasComposicion: { invierno: "", verano: "", todo_el_ano: "" },
      hoy: `${kPrima}-28`,
      ultimoCerrado: kPrima,
      hastaDefecto: kPrima,
    } as unknown as import("@/lib/proyeccion/contexto").ContextoCalculo;
    conexion.escrituras = true;
  });

  afterAll(async () => {
    conexion.escrituras = false;
    conexion.c = null;
    await cerrarConRollback(c);
  });

  it("el cambio de año está disponible con k' en el año siguiente al de la viva", async () => {
    const viva = await leerProyeccionDb(d(), saliente);
    const r = await cambioDeAnioDe(d(), viva.data as NonNullable<typeof viva.data>, kPrima);
    expect(r.data).toEqual({ disponible: true, anio_nuevo: anioNuevo, motivo: null, en_preparacion_id: null });
  });

  it("si el cálculo falla, la en preparación se retira y la viva sigue igual (fallo inyectado)", async () => {
    MOTOR.romper = true;
    try {
      const r = await simularCambioDeAnio(actor());
      expect(r.respuesta?.status).toBeGreaterThanOrEqual(400);
    } finally {
      MOTOR.romper = false;
    }
    expect(await delAnioNuevo()).toEqual([]);
    expect(await proyeccion(saliente)).toMatchObject({ estado: "en_trabajo", es_viva: true, foto_motivo: null });
  });

  let nueva = "";
  it("vista previa: la en preparación hereda por el cálculo las decisiones del año nuevo y la herencia SQL las verifica por clave", async () => {
    const n = MOTOR.entradas.length;
    const r = await simularCambioDeAnio(actor());
    if (r.respuesta) throw new Error(`simular falló: ${r.respuesta.status} ${JSON.stringify(await r.respuesta.json())}`);
    expect(r.data).toMatchObject({ simulado: true, anio_nuevo: anioNuevo, k: kPrima, heredadas: 2, no_heredadas: [], bajo_vendido: [], viva: { id: saliente } });
    nueva = r.data.en_preparacion.id;
    expect(await delAnioNuevo()).toEqual([{ id: nueva }]);
    expect(await proyeccion(nueva)).toMatchObject({ estado: "en_trabajo", es_viva: false, anio_en_curso: anioNuevo, copiada_de_id: saliente, hasta: kPrima });
    // D1: al cálculo le llegaron solo las decisiones del año nuevo, sin el % de F3; el plan anterior es la viva (I4).
    const e = MOTOR.entradas[n];
    expect(e.anio).toBe(anioNuevo);
    expect([...(e.previas?.filas.keys() ?? [])].sort()).toEqual([`${clave(1)}#${anioNuevo}`, `${clave(2)}#${anioNuevo}`]);
    expect(e.planAnterior?.nombre).toBe(`IT Viva ${NS}`);
    expect(await registroDe(nueva, 1, anioNuevo)).toMatchObject({ decidido: 500, origen: "manual", nota: "Nota 1", crecimiento_pct: null });
    expect(await registroDe(nueva, 3, anioNuevo)).toMatchObject({ decidido: null, crecimiento_pct: null });
    // Los parámetros: los de trabajo de la viva, sin el objetivo global.
    const params = await escalar<Record<string, unknown>>(c, "select parametros from public.proyecciones where id = $1", [nueva]);
    expect(params).toMatchObject({ crecimiento_pct_defecto: 4 });
    expect(params).not.toHaveProperty("crecimiento_objetivo_pct");
    // Compras sigue con la viva; la herencia quedó anotada en la nueva.
    expect(await proyeccion(saliente)).toMatchObject({ es_viva: true, estado: "en_trabajo" });
    expect(Number(await escalar(c, "select count(*) from public.proyeccion_eventos where proyeccion_id = $1 and tipo = 'cambio_de_anio' and resumen ->> 'accion' = 'heredar'", [nueva]))).toBe(1);
    const disp = await cambioDeAnioDe(d(), (await leerProyeccionDb(d(), saliente)).data as NonNullable<Awaited<ReturnType<typeof leerProyeccionDb>>["data"]>, kPrima);
    expect(disp.data?.en_preparacion_id).toBe(nueva);
  });

  it("una vista previa repetida sin cambios reutiliza la en preparación (sin recalcular)", async () => {
    const n = MOTOR.entradas.length;
    const r = await simularCambioDeAnio(actor());
    expect(r.data?.en_preparacion).toMatchObject({ id: nueva, reutilizada: true });
    expect(MOTOR.entradas.length).toBe(n);
  });

  it("si el recálculo de la en preparación (ya con herencias anotadas) falla, se retira con sus eventos y la viva sigue igual", async () => {
    await c.query("savepoint it_retiro");
    try {
      await decidirEnViva(2, 650);
      MOTOR.romper = true;
      const r = await simularCambioDeAnio(actor());
      expect(r.respuesta?.status).toBeGreaterThanOrEqual(400);
      expect(await delAnioNuevo()).toEqual([]);
      expect(Number(await escalar(c, "select count(*) from public.proyeccion_eventos where proyeccion_id = $1", [nueva]))).toBe(0);
      expect(await proyeccion(saliente)).toMatchObject({ estado: "en_trabajo", es_viva: true });
    } finally {
      MOTOR.romper = false;
      await c.query("rollback to savepoint it_retiro");
    }
    expect(await delAnioNuevo()).toEqual([{ id: nueva }]);
  });

  it("abrir tras una decisión en la viva: recalcula la en preparación (la viva cambió), hereda también esa decisión y pasa; la viva es la nueva", async () => {
    await decidirEnViva(3, 700);
    const n = MOTOR.entradas.length;
    const r = await confirmarCambioDeAnio(actor());
    if (r.respuesta) throw new Error(`confirmar falló: ${r.respuesta.status} ${JSON.stringify(await r.respuesta.json())}`);
    expect(MOTOR.entradas.length).toBe(n + 1);
    expect(r.data).toMatchObject({ id: nueva, es_viva: true, anio_en_curso: anioNuevo, nombre: `Proyección ${anioNuevo}–${anioNuevo + 1}` });
    expect(r.data.cambio_de_anio).toMatchObject({ anio_nuevo: anioNuevo, heredadas: 3, no_heredadas: [], foto_cierre: { id: saliente, nombre: `Cierre ${anioSal}–${anioNuevo}` }, repetida: false });
    expect(r.data.cambio_de_anio.foto_referencia_id).toBeTruthy();
    expect(await registroDe(nueva, 3, anioNuevo)).toMatchObject({ decidido: 700, nota: "Comité IT" });

    // R21: una viva (la nueva); la saliente es foto `cierre_anio`; la referencia (año nuevo, k') es una foto de la nueva.
    expect(Number(await escalar(c, "select count(*) from public.proyecciones where es_viva"))).toBe(1);
    expect(await proyeccion(saliente)).toMatchObject({ estado: "archivada", es_viva: false, foto_motivo: "cierre_anio", nombre: `Cierre ${anioSal}–${anioNuevo}` });
    const ref = await escalar<string>(
      c,
      "select f.foto_de_id::text from public.proyeccion_fotos_referencia r join public.proyecciones f on f.id = r.foto_id where r.anio_en_curso = $1 and r.periodo = $2::date and r.activo",
      [anioNuevo, `${kPrima}-01`]
    );
    expect(ref).toBe(nueva);
    expect(r.data.k_prima).toBe(kPrima);
  });

  it("después del pase, el plan anterior (I4) de un recálculo de la viva nueva sale de la foto cierre_anio", async () => {
    const n = MOTOR.entradas.length;
    const r = await calcularServicio(nueva, actor());
    if (r.respuesta) throw new Error(`calcular falló: ${r.respuesta.status} ${JSON.stringify(await r.respuesta.json())}`);
    expect(MOTOR.entradas[n].planAnterior?.nombre).toBe(`Cierre ${anioSal}–${anioNuevo}`);
    // Y un nuevo «Abrir» dice que el año ya está abierto.
    const otra = await confirmarCambioDeAnio(actor());
    expect(otra.respuesta?.status).toBe(409);
    expect(await otra.respuesta?.json()).toMatchObject({ codigo: "anio_no_disponible" });
  });
});
