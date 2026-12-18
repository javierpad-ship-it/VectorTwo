import { describe, expect, it } from "vitest";
import {
  MAX_MARCAS_TARJETA,
  OTRAS_MARCAS,
  entregasSinAsignar,
  estadoTarjeta,
  huellaContenido,
  ingresoDeEmbarque,
  ordenTarjetas,
  pasaFiltroPendiente,
  sinEmbarque,
  validacionApi,
  validacionVigente,
  type AsignacionTarjeta,
  type ContextoTarjeta,
  type EmbarqueTarjeta,
  type EntradaSinAsignar,
  type ValidacionGuardada,
} from "@/lib/compras/agrupadores/tarjetas";

/**
 * Ficha 08f (tarjetas de embarques), reglas puras de `tarjetas.ts`: R-1 a R-5, R-11 y R-13 y los casos borde de §7. Datos inventados:
 * embarques 261101 y 261102, proveedores «Proveedor Norte» y «Taller Lima Centro». `k' = 2026-11`, hoy 2026-12-04 (Lima).
 */

const CTX: ContextoTarjeta = { k_prima: "2026-11", hoy: "2026-12-04" };
const EMB: EmbarqueTarjeta = { estado: "en_transito", periodo_llegada: "2027-03", fecha_llegada_estimada: "2027-02-20" };

let n = 0;
const asig = (p: Omit<Partial<AsignacionTarjeta>, "compra"> & { compra?: Partial<AsignacionTarjeta["compra"]> } = {}): AsignacionTarjeta => {
  n += 1;
  const { compra, ...resto } = p;
  return {
    id: `a${String(n).padStart(3, "0")}`,
    unidades: 1000,
    pendiente: 1000,
    historica: false,
    mes: "2027-03",
    paquete: null,
    marca: "ALFA",
    ...resto,
    compra: { id: "c1", estado: "confirmada", revision: 1, numero: "C-000101", numero_oc: "OC-1", ...compra },
  };
};

// ─── R-1 · por ingresar ───

describe("R-1: por ingresar = Σ por_mes; sin borradores, históricas ni canceladas; los borradores aparte", () => {
  // 08o (decisión 561): el borrador sigue aparte de `por_ingresar`, pero ahora entra en `por_mes` como `posibles` (antes no aparecía).
  it("suma solo las compras que cuentan y deja el borrador aparte", () => {
    const i = ingresoDeEmbarque(
      EMB,
      [
        asig({ unidades: 10000, pendiente: 10000 }),
        asig({ unidades: 5000, pendiente: 2400, mes: "2027-04", compra: { id: "c2", numero: "C-000102", numero_oc: null } }),
        asig({ unidades: 2000, pendiente: 2000, compra: { id: "c3", estado: "borrador", numero: "C-000103", numero_oc: null } }),
        // Histórica (compra cancelada): no cuenta ni como borrador.
        asig({ unidades: 700, pendiente: 0, historica: true, compra: { id: "c4", estado: "cancelada" } }),
        // Histórica (línea recibida al 100 %): no cuenta en `asignadas`.
        asig({ unidades: 300, pendiente: 0, historica: true }),
      ],
      CTX,
    );
    expect(i.por_ingresar).toBe(12400);
    expect(i.por_ingresar).toBe(i.por_mes.reduce((s, m) => s + m.unidades, 0));
    expect(i.asignadas).toBe(15000);
    expect(i.borrador).toBe(2000);
    expect(i.por_mes).toEqual([
      { mes: "2027-03", unidades: 10000, posibles: 2000, paquetes: [] },
      { mes: "2027-04", unidades: 2400, posibles: 0, paquetes: [] },
    ]);
    expect(i.primer_mes).toBe("2027-03");
  });

  it("pendiente parcial (recibido en parte, FIFO): «3.000 u de 10.000»", () => {
    const i = ingresoDeEmbarque(EMB, [asig({ unidades: 10000, pendiente: 3000 })], CTX);
    expect({ por_ingresar: i.por_ingresar, asignadas: i.asignadas }).toEqual({ por_ingresar: 3000, asignadas: 10000 });
  });

  it("una compra recibida no histórica cuenta (ESTADOS_QUE_CUENTAN); un borrador histórico no suma al borrador", () => {
    const i = ingresoDeEmbarque(EMB, [asig({ pendiente: 50, compra: { estado: "recibida" } }), asig({ pendiente: 0, historica: true, compra: { estado: "borrador" } })], CTX);
    expect(i.por_ingresar).toBe(50);
    expect(i.borrador).toBe(0);
  });

  it("embarque vacío: Sin pendientes, 0 u, sin desglose y con huella", () => {
    const i = ingresoDeEmbarque({ ...EMB, estado: "planificado" }, [], CTX);
    expect(i).toMatchObject({ por_ingresar: 0, asignadas: 0, borrador: 0, por_mes: [], por_marca: [], primer_mes: null, estado: "sin_pendientes", en_cd_desde: null, ocs: [] });
    expect(i.huella).toMatch(/^[0-9a-f]{32}$/);
  });

  // 08o (decisión 560): cambia la expectativa de 08f. Antes «Sin pendientes»; ahora lo sin OC emitida se espera: «Ingreso pendiente».
  it("solo borradores asignados: Ingreso pendiente (08o), con el firme en 0 y lo sin OC emitida en `borrador`", () => {
    const i = ingresoDeEmbarque(EMB, [asig({ pendiente: 2000, compra: { estado: "borrador" } })], CTX);
    expect(i.estado).toBe("ingreso_pendiente");
    expect(i.por_ingresar).toBe(0);
    expect(i.borrador).toBe(2000);
    expect(i.ocs).toEqual([]);
    expect(i.primer_mes).toBe("2027-03");
  });

  it("OCs con pendiente, sin repetir y en orden; sin número de OC, el número de la compra; las que ya no tienen pendiente no salen", () => {
    const i = ingresoDeEmbarque(
      EMB,
      [
        asig({ compra: { id: "c2", numero: "C-000102", numero_oc: "OC-9" } }),
        asig({ compra: { id: "c2", numero: "C-000102", numero_oc: "OC-9" } }),
        asig({ compra: { id: "c5", numero: "C-000105", numero_oc: null } }),
        asig({ compra: { id: "c1", numero: "C-000101", numero_oc: "OC-1" } }),
        asig({ pendiente: 0, compra: { id: "c6", numero: "C-000106", numero_oc: "OC-6" } }),
      ],
      CTX,
    );
    expect(i.ocs).toEqual(["C-000105", "OC-1", "OC-9"]);
  });
});

// ─── R-2 · mes de ingreso por paquete ───

describe("R-2: el mes de ingreso es el de la asignación (mesDeDestino): un paquete con ingreso propio cae en su mes", () => {
  it("dos filas en por_mes, con el código del paquete de ingreso propio en su mes; un paquete sin ingreso propio no se nombra", () => {
    const i = ingresoDeEmbarque(
      EMB,
      [
        asig({ pendiente: 10000, paquete: { id: "p1", codigo: "T1", ingreso_propio: false } }),
        asig({ pendiente: 2400, mes: "2027-04", paquete: { id: "p2", codigo: "T2", ingreso_propio: true } }),
        asig({ pendiente: 100, mes: "2027-04", paquete: { id: "p3", codigo: "T0", ingreso_propio: true } }),
      ],
      CTX,
    );
    expect(i.por_mes).toEqual([
      { mes: "2027-03", unidades: 10000, posibles: 0, paquetes: [] },
      { mes: "2027-04", unidades: 2500, posibles: 0, paquetes: ["T0", "T2"] },
    ]);
    expect(i.primer_mes).toBe("2027-03");
  });

  it("si el primer mes es ≤ k' y otro no, manda «Ingreso vencido»", () => {
    const i = ingresoDeEmbarque(EMB, [asig({ mes: "2026-11" }), asig({ mes: "2027-04", paquete: { id: "p2", codigo: "T2", ingreso_propio: true } })], CTX);
    expect(i.primer_mes).toBe("2026-11");
    expect(i.estado).toBe("ingreso_vencido");
  });
});

// ─── R-3 · estado de la tarjeta ───

describe("R-3: una sola insignia, Cancelado > Ingreso vencido > Retrasado > Ingreso pendiente > Sin pendientes", () => {
  const conPendiente = [{ mes: "2027-03", unidades: 100 }];

  it("cancelado gana aunque tenga pendiente vencido y CD pasado", () => {
    expect(estadoTarjeta({ estado: "cancelado", fecha_llegada_estimada: "2026-03-12" }, [{ mes: "2026-10", unidades: 5 }], CTX)).toBe("cancelado");
    expect(estadoTarjeta({ estado: "cancelado", fecha_llegada_estimada: "2026-03-12" }, [], CTX)).toBe("cancelado");
  });

  it("ingreso vencido: algún mes ≤ k' (el propio k' incluido) gana a retrasado", () => {
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2026-03-12" }, [{ mes: "2026-11", unidades: 5 }], CTX)).toBe("ingreso_vencido");
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2027-01-12" }, [{ mes: "2026-10", unidades: 5 }], CTX)).toBe("ingreso_vencido");
  });

  it("con k' = null nunca es «Ingreso vencido»", () => {
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2027-01-12" }, [{ mes: "2020-01", unidades: 5 }], { ...CTX, k_prima: null })).toBe("ingreso_pendiente");
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2026-03-12" }, [{ mes: "2020-01", unidades: 5 }], { ...CTX, k_prima: null })).toBe("retrasado");
  });

  it("retrasado exige Ingreso CD estrictamente anterior a hoy (Lima): el mismo día todavía es «Ingreso pendiente»", () => {
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2026-12-03" }, conPendiente, CTX)).toBe("retrasado");
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2026-12-04" }, conPendiente, CTX)).toBe("ingreso_pendiente");
    expect(estadoTarjeta({ estado: "en_transito", fecha_llegada_estimada: "2026-12-05" }, conPendiente, CTX)).toBe("ingreso_pendiente");
  });

  it("sin pendientes: por ingresar = 0 (los meses con 0 u no cuentan), aunque el CD ya pasó", () => {
    expect(estadoTarjeta({ estado: "recibido", fecha_llegada_estimada: "2026-03-12" }, [], CTX)).toBe("sin_pendientes");
    expect(estadoTarjeta({ estado: "planificado", fecha_llegada_estimada: "2026-03-12" }, [{ mes: "2026-10", unidades: 0 }], CTX)).toBe("sin_pendientes");
  });

  it("contenedor en CD desde mar-26 que entra al stock en mar-27: «Retrasado · en CD desde 2026-03-12», «Entra al stock: mar-2027»", () => {
    const i = ingresoDeEmbarque({ estado: "en_transito", periodo_llegada: "2027-03", fecha_llegada_estimada: "2026-03-12" }, [asig({ mes: "2027-03" })], CTX);
    expect(i).toMatchObject({ estado: "retrasado", en_cd_desde: "2026-03-12", primer_mes: "2027-03" });
  });

  it("en_cd_desde solo con «Retrasado»", () => {
    expect(ingresoDeEmbarque({ ...EMB, fecha_llegada_estimada: "2026-03-12" }, [asig({ mes: "2026-10" })], CTX).en_cd_desde).toBeNull();
    expect(ingresoDeEmbarque(EMB, [asig()], CTX)).toMatchObject({ estado: "ingreso_pendiente", en_cd_desde: null });
    expect(ingresoDeEmbarque({ ...EMB, fecha_llegada_estimada: "2026-03-12" }, [], CTX)).toMatchObject({ estado: "sin_pendientes", en_cd_desde: null });
  });

  it("un local sin arribo se califica igual, con el Ingreso CD", () => {
    expect(ingresoDeEmbarque({ estado: "planificado", periodo_llegada: "2027-03", fecha_llegada_estimada: "2026-11-30" }, [asig()], CTX).estado).toBe("retrasado");
  });
});

// ─── R-4 · huella de contenido ───

describe("R-4: huella de contenido estable, independiente del orden y sensible a lo que cambia lo que falta ingresar", () => {
  const base = (): AsignacionTarjeta[] => [
    { id: "a1", unidades: 1000, pendiente: 1000, historica: false, mes: "2027-03", paquete: null, marca: "ALFA", compra: { id: "c1", estado: "confirmada", revision: 3, numero: "C-000101", numero_oc: "OC-1" } },
    { id: "a2", unidades: 500, pendiente: 200, historica: false, mes: "2027-04", paquete: { id: "p1", codigo: "T2", ingreso_propio: true }, marca: "BETA", compra: { id: "c2", estado: "confirmada", revision: 1, numero: "C-000102", numero_oc: null } },
  ];
  const h = (a: AsignacionTarjeta[], e: Pick<EmbarqueTarjeta, "estado" | "periodo_llegada"> = EMB) => huellaContenido(e, a);

  it("es md5 hexadecimal (32) y no depende del orden de entrada", () => {
    expect(h(base())).toMatch(/^[0-9a-f]{32}$/);
    expect(h([...base()].reverse())).toBe(h(base()));
  });

  it.each([
    ["unidades", (a: AsignacionTarjeta[]) => (a[0].unidades = 999)],
    ["pendiente", (a: AsignacionTarjeta[]) => (a[0].pendiente = 999)],
    ["mes", (a: AsignacionTarjeta[]) => (a[0].mes = "2027-05")],
    ["paquete", (a: AsignacionTarjeta[]) => (a[0].paquete = { id: "p9", codigo: "T9", ingreso_propio: false })],
    ["estado de la compra", (a: AsignacionTarjeta[]) => (a[0].compra.estado = "recibida")],
    ["revisión de la compra", (a: AsignacionTarjeta[]) => (a[0].compra.revision = 4)],
    ["una asignación menos", (a: AsignacionTarjeta[]) => a.pop()],
  ])("cambia si cambia %s", (_n, mutar) => {
    const a = base();
    mutar(a);
    expect(h(a)).not.toBe(h(base()));
  });

  it("cambia si cambia el periodo_llegada o el estado del embarque", () => {
    expect(h(base(), { ...EMB, periodo_llegada: "2027-04" })).not.toBe(h(base()));
    expect(h(base(), { ...EMB, estado: "recibido" })).not.toBe(h(base()));
  });

  it("no cambia por nombre, nota, responsable, marca, número de OC ni por una fecha que no mueve el mes", () => {
    const otra = base().map((a) => ({ ...a, marca: "OTRA", compra: { ...a.compra, numero_oc: "OC-X", numero: "C-999999" }, paquete: a.paquete && { ...a.paquete, codigo: "ZZ" } }));
    const embarqueConMas = { ...EMB, nombre: "Contenedor Norte", nota: "x", responsable_id: "r1", fecha_llegada_estimada: "2027-02-01" };
    expect(h(otra, embarqueConMas)).toBe(h(base()));
  });

  it("sin asignaciones también es estable", () => {
    expect(h([])).toBe(h([]));
    expect(h([])).not.toBe(h(base()));
  });

  it("ingresoDeEmbarque devuelve la misma huella que huellaContenido", () => {
    expect(ingresoDeEmbarque(EMB, base(), CTX).huella).toBe(h(base()));
  });
});

// ─── R-5 · validación vigente ───

describe("R-5: una validación es vigente solo si coinciden revisión y huella; desactualizada_por dice cuál falló (la revisión primero)", () => {
  const g: ValidacionGuardada = {
    id: "v1",
    created_at: "2026-12-04T15:00:00.000Z",
    validado_por_id: "u-javier",
    validado_por_nombre: "Javier",
    validado_revision: 7,
    validado_huella: "a".repeat(32),
    unidades_por_ingresar: 12400,
    nota: "Coincide",
  };

  it("vigente", () => expect(validacionVigente(g, { revision: 7, huella: "a".repeat(32) })).toEqual({ vigente: true, desactualizada_por: null }));
  it("cambió la revisión", () => expect(validacionVigente(g, { revision: 8, huella: "a".repeat(32) })).toEqual({ vigente: false, desactualizada_por: "revision" }));
  it("cambió el contenido", () => expect(validacionVigente(g, { revision: 7, huella: "b".repeat(32) })).toEqual({ vigente: false, desactualizada_por: "contenido" }));
  it("cambiaron las dos: manda la revisión", () => expect(validacionVigente(g, { revision: 8, huella: "b".repeat(32) })).toEqual({ vigente: false, desactualizada_por: "revision" }));

  it("validacionApi: null sin validación abierta; con ella, el bloque completo", () => {
    expect(validacionApi(null, { revision: 7, huella: "a".repeat(32) })).toBeNull();
    expect(validacionApi(undefined, { revision: 7, huella: "a".repeat(32) })).toBeNull();
    expect(validacionApi(g, { revision: 7, huella: "b".repeat(32) })).toEqual({
      id: "v1",
      validado_at: "2026-12-04T15:00:00.000Z",
      por: { perfil_id: "u-javier", nombre: "Javier" },
      revision: 7,
      unidades: 12400,
      nota: "Coincide",
      vigente: false,
      desactualizada_por: "contenido",
    });
  });
});

// ─── Por marca ───

describe("desglose por marca o agrupación: las cinco mayores y «Otras»", () => {
  // 08o: el borrador ya no queda fuera: va en `posibles` de su marca y ordena por el total.
  it("con cinco o menos, todas, de mayor a menor (firme + sin OC emitida) y por nombre al empatar; el borrador va en `posibles`", () => {
    const i = ingresoDeEmbarque(EMB, [asig({ marca: "BETA", pendiente: 300 }), asig({ marca: "ALFA", pendiente: 300 }), asig({ marca: "GAMMA", pendiente: 900 }), asig({ marca: "DELTA", pendiente: 5000, compra: { estado: "borrador" } })], CTX);
    expect(i.por_marca).toEqual([
      { etiqueta: "DELTA", unidades: 0, posibles: 5000 },
      { etiqueta: "GAMMA", unidades: 900, posibles: 0 },
      { etiqueta: "ALFA", unidades: 300, posibles: 0 },
      { etiqueta: "BETA", unidades: 300, posibles: 0 },
    ]);
  });

  it("con más de cinco, las cinco mayores y el resto sumado en «Otras»", () => {
    const marcas = ["M1", "M2", "M3", "M4", "M5", "M6", "M7"];
    const i = ingresoDeEmbarque(EMB, marcas.map((m, k) => asig({ marca: m, pendiente: 1000 - k * 100 })), CTX);
    expect(i.por_marca).toHaveLength(MAX_MARCAS_TARJETA + 1);
    expect(i.por_marca.at(-1)).toEqual({ etiqueta: OTRAS_MARCAS, unidades: 500 + 400, posibles: 0 });
    expect(i.por_marca.reduce((s, m) => s + m.unidades, 0)).toBe(i.por_ingresar);
  });
});

// ─── R-11 · sin embarque ───

describe("R-11: «Sin embarque» = lo sin asignar de compras confirmadas, con la misma regla que «Sin agrupador»", () => {
  const entrada: EntradaSinAsignar = {
    compras: [
      { id: "c1", estado: "confirmada" },
      { id: "c2", estado: "borrador" },
      { id: "c3", estado: "recibida" },
      { id: "c4", estado: "cancelada" },
      { id: "c5", estado: "confirmada" },
    ],
    lineas: [
      { id: "l1", compra_id: "c1", activo: true, unidades: 500, unidades_recibidas: 0, unidades_canceladas: 0 },
      { id: "l2", compra_id: "c2", activo: true, unidades: 120, unidades_recibidas: 0, unidades_canceladas: 0 },
      { id: "l3", compra_id: "c3", activo: true, unidades: 50, unidades_recibidas: 0, unidades_canceladas: 0 },
      { id: "l4", compra_id: "c4", activo: true, unidades: 50, unidades_recibidas: 0, unidades_canceladas: 0 },
      // Inactiva y completa (recibidas + canceladas = unidades): fuera.
      { id: "l5", compra_id: "c5", activo: false, unidades: 80, unidades_recibidas: 0, unidades_canceladas: 0 },
      { id: "l6", compra_id: "c5", activo: true, unidades: 80, unidades_recibidas: 60, unidades_canceladas: 20 },
      { id: "l7", compra_id: "c5", activo: true, unidades: 90, unidades_recibidas: 10, unidades_canceladas: 0 },
    ],
    entregas: [
      { id: "e1", linea_id: "l1", periodo: "2026-12", unidades: 300 },
      { id: "e2", linea_id: "l1", periodo: "2026-11", unidades: 200 },
      { id: "e3", linea_id: "l2", periodo: "2026-11", unidades: 120 },
      { id: "e4", linea_id: "l3", periodo: "2026-11", unidades: 50 },
      { id: "e5", linea_id: "l4", periodo: "2026-11", unidades: 50 },
      { id: "e6", linea_id: "l5", periodo: "2026-11", unidades: 80 },
      { id: "e7", linea_id: "l6", periodo: "2026-11", unidades: 80 },
      { id: "e8", linea_id: "l7", periodo: "2026-11", unidades: 90 },
    ],
    asignaciones: [
      { entrega_id: "e1", unidades: 250 },
      { entrega_id: "e1", unidades: 50 },
      { entrega_id: "e2", unidades: 137 },
    ],
  };

  it("entregasSinAsignar: borrador y confirmada por defecto; la línea inactiva, la completa y la entrega ya asignada quedan fuera", () => {
    expect(entregasSinAsignar(entrada).map((x) => [x.entrega_id, x.sin_asignar])).toEqual([
      ["e2", 63],
      ["e3", 120],
      ["e8", 90],
    ]);
  });

  it("sinEmbarque: solo confirmadas, cuántas compras y por mes ordenado; coincide con la suma de entregasSinAsignar de las confirmadas", () => {
    const s = sinEmbarque(entrada);
    expect(s).toEqual({ por_ingresar: 153, compras: 2, por_mes: [{ mes: "2026-11", unidades: 153 }], compras_vencidas: 0, unidades_vencidas: 0 });
    const confirmadas = new Set(entrada.compras.filter((c) => c.estado === "confirmada").map((c) => c.id));
    expect(s.por_ingresar).toBe(entregasSinAsignar(entrada).filter((x) => confirmadas.has(x.compra_id)).reduce((t, x) => t + x.sin_asignar, 0));
  });

  it("sin nada sin asignar: 0, 0 compras y sin meses", () => {
    expect(sinEmbarque({ compras: [], lineas: [], entregas: [], asignaciones: [] })).toEqual({ por_ingresar: 0, compras: 0, por_mes: [], compras_vencidas: 0, unidades_vencidas: 0 });
  });

  it("varios meses quedan ordenados", () => {
    const s = sinEmbarque({ ...entrada, asignaciones: [] });
    expect(s.por_mes.map((m) => m.mes)).toEqual(["2026-11", "2026-12"]);
    expect(s.por_ingresar).toBe(300 + 200 + 90);
  });
});

// ─── R-13 · orden ───

describe("R-13: orden de las tarjetas", () => {
  const t = (id: string, codigo: string, estado: EmbarqueTarjeta["estado"], periodo_llegada: string, por_ingresar: number, primer_mes: string | null) => ({ id, codigo, estado, periodo_llegada, ingreso: { por_ingresar, borrador: 0, primer_mes } });

  it("con pendiente por primer mes; luego sin pendiente por periodo_llegada; cancelados al final; desempate por código", () => {
    const lista = [
      t("1", "261105", "cancelado", "2026-01", 500, "2026-01"),
      t("2", "261104", "planificado", "2026-12", 0, null),
      t("3", "261103", "en_transito", "2027-05", 100, "2027-04"),
      t("4", "261102", "en_transito", "2027-01", 100, "2027-03"),
      t("5", "261101", "en_transito", "2027-06", 100, "2027-03"),
      t("6", "261106", "recibido", "2026-10", 0, null),
      t("7", "261100", "cancelado", "2026-01", 0, null),
    ];
    expect([...lista].sort(ordenTarjetas).map((x) => x.codigo)).toEqual(["261101", "261102", "261103", "261106", "261104", "261100", "261105"]);
  });

  it("orden total: a igual código decide el id", () => {
    const a = t("b", "X", "planificado", "2027-01", 0, null);
    const b = t("a", "X", "planificado", "2027-01", 0, null);
    expect([a, b].sort(ordenTarjetas).map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("filtro `pendiente` de la lista", () => {
  const e = (estado: EmbarqueTarjeta["estado"], por_ingresar: number) => ({ estado, ingreso: { por_ingresar, borrador: 0, primer_mes: null } });
  it("con: no cancelados con por ingresar; sin: no cancelados sin pendiente; todos: todo", () => {
    expect(pasaFiltroPendiente(e("en_transito", 5), "con")).toBe(true);
    expect(pasaFiltroPendiente(e("en_transito", 0), "con")).toBe(false);
    expect(pasaFiltroPendiente(e("cancelado", 5), "con")).toBe(false);
    expect(pasaFiltroPendiente(e("planificado", 0), "sin")).toBe(true);
    expect(pasaFiltroPendiente(e("cancelado", 0), "sin")).toBe(false);
    expect(pasaFiltroPendiente(e("cancelado", 0), "todos")).toBe(true);
  });
});
