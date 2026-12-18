import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvisoLlegadasVencidasVista } from "../src/components/compras/aviso-llegadas";
import { AvisosFlujo } from "../src/components/compras/avisos-flujo";
import { DetalleCompra } from "../src/components/compras/detalle-compra";
import { DetalleFila } from "../src/components/compras/detalle-fila";
import { DialogoCancelar } from "../src/components/compras/dialogo-cancelar";
import { DialogoIngreso } from "../src/components/compras/dialogo-ingreso";
import { DialogoParametros } from "../src/components/compras/dialogo-parametros";
import { BarraFiltrosCompras } from "../src/components/compras/barra-filtros-compras";
import { ImportarCompras, ReporteImportacionCompras } from "../src/components/compras/importar-compras";
import { TotalesGrupo } from "../src/components/compras/totales-grupo";
import { textoErrorImportar } from "../src/components/compras/use-importar-compras";
import { ErrorApi } from "../src/lib/api-client";
import { PARAMETROS_COMPRAS_VACIOS } from "../src/components/compras/vista-compras";
import { ListaCompras } from "../src/components/compras/lista-compras";
import { vistaTabla } from "./registro.soporte";
import { ListaFilas } from "../src/components/compras/lista-filas";
import { PestanaConciliacion } from "../src/components/compras/pestana-conciliacion";
import { MedidorImi, SelloSenal } from "../src/components/compras/senal";
import { TablaMatriz } from "../src/components/compras/tabla-matriz";
import { TarjetaHueco } from "../src/components/compras/tarjeta-hueco";
import { aplanarTarjetas, type TarjetaVista } from "../src/components/compras/vista-huecos";
import { columnasDetalle, columnasTotales, filasMatrizDetalle, filasMatrizTotales } from "../src/components/compras/matriz";
import { unidades } from "../src/components/compras/formato";
import { filasDeLista, ORDEN_INICIAL } from "../src/components/compras/vista-flujo";
import {
  compraApiC09Vencida,
  compraApiC12,
  compraApiC12Parcial,
  compraApiC12SaldoCerrado,
  compraApiC20Lote,
  compraApiCancelada,
  comprasApiEjemplo,
  reporteImportacionEjemplo,
} from "./compras.fixture";
import { FormularioLinea } from "../src/components/compras/formulario-linea";
import { NuevaCompra } from "../src/components/compras/nueva-compra";
import { RecuadroHueco } from "../src/components/compras/recuadro-hueco";
import { TEXTO_CUANDO_CUENTA } from "../src/components/compras/vista-captura";
import {
  aporteAlHueco,
  aporteConPosibles,
  botonComprar,
  hrefComprar,
  lineaPropuesta,
  referenciaHueco,
  TEXTO_CALCULANDO,
  TEXTO_ENLACE_INVALIDO,
  TEXTO_FILA_NO_EXISTE,
  TEXTO_SIN_AGRUPACION,
  type EstadoReferencia,
} from "../src/components/compras/vista-hueco-compra";
import { catalogoHueco, contextoDenim, detalleHueco, FECHA_COMPRA, HUECO, lineaHueco, llegadaPosible } from "./compras.hueco-compra.fixture";
import { MARCA_M8, PROVEEDOR } from "./compras.fixture";
import { conciliacionEjemplo, filaCamisaJhEjemplo, filaDenimEjemplo, flujoEjemplo, huecosEjemplo, parametrosEjemplo } from "./flujo.fixture";

/** Humo de render con los fixtures de T0: ningún componente de presentación de M8 debe lanzar y los textos y cifras clave deben salir. */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const RANGO = { imi_min: 4, imi_max: 8, meses_tarjeta: 6 };

describe("Huecos: tarjeta, sello y medidor", () => {
  const huecos = huecosEjemplo();
  const planas = aplanarTarjetas(huecos);
  const tarjeta = (pred: (t: TarjetaVista) => boolean) => {
    const t = planas.find(pred);
    if (!t) throw new Error("el fixture no trae la tarjeta esperada");
    return t;
  };
  const props = { imiMin: 4, imiMax: 8, periodos: huecos.datos.periodos, meses: 6, kPrima: huecos.datos.k_prima };

  it("DENIM × RECONOCIDO: falta, IMI de set con el rango, saldo de los próximos seis meses y el stock con el CD como detalle", () => {
    const t = tarjeta((x) => x.linea === "DENIM");
    const h = html(createElement(TarjetaHueco, { ...props, tarjeta: t }));
    for (const t of ["HOMBRE · URBANO", "DENIM", "RECONOCIDO", "Falta", "IMI a set", "4.4 m", "(4 · 8)", "Saldo oct–mar", "700 u", "CD 300", "500 u", "(nov)", "Ver flujo"]) expect(h, t).toContain(t);
    expect(h).toContain(`${unidades(t.saldo_n_meses)} u`);
    expect(h).toContain("falta en oct (83) y desde feb");
    expect(h).toContain('role="meter"');
  });

  it("toda la tarjeta abre el flujo de la fila con su clave en la URL", () => {
    const h = html(createElement(TarjetaHueco, { ...props, tarjeta: tarjeta((t) => t.linea === "DENIM") }));
    expect(h).toMatch(/href="\/compras\/flujo\?gml=[^"]+&amp;agr=[^"]+"/);
  });

  it("la fila de JH muestra el subflujo con su rango; una equivalencia se escribe «línea › equivalencia»", () => {
    const h = html(createElement(TarjetaHueco, { ...props, tarjeta: tarjeta((t) => t.subflujos.length > 0 && t.linea === "CAMISA") }));
    expect(h).toContain("CAMISA › MANGA LARGA");
    expect(h).toContain("JOHN HOLDEN");
    expect(h).toContain("rango 4–8");
  });

  it("una tarjeta con entregas por confirmar lleva la banda; con respaldo del inventario, «posible doble conteo»", () => {
    const base = tarjeta((t) => t.linea === "DENIM");
    const sin = html(createElement(TarjetaHueco, { ...props, tarjeta: { ...base, por_confirmar: 200, posible_doble_conteo: 0 } }));
    expect(sin).toContain("200 u por confirmar");
    expect(sin).not.toContain("posible doble conteo");
    const con = html(createElement(TarjetaHueco, { ...props, tarjeta: { ...base, por_confirmar: 200, posible_doble_conteo: 200 } }));
    expect(con).toContain("⚠ 200 u por confirmar · posible doble conteo");
    expect(html(createElement(TarjetaHueco, { ...props, tarjeta: base }))).not.toContain("por confirmar");
  });

  it("una fila sin curva lo dice y no muestra IMI", () => {
    const base = tarjeta((t) => t.linea === "DENIM");
    const h = html(createElement(TarjetaHueco, { ...props, tarjeta: { ...base, senal: "sin_curva", imi_k: null } }));
    expect(h).toContain("Sin curva");
    expect(h).toContain("sin repartir por mes");
    expect(h).toContain("— m");
  });

  it("el medidor: sin IMI queda vacío y el valor accesible dice el rango", () => {
    expect(html(createElement(MedidorImi, { valor: 4.4, min: 4, max: 8, etiqueta: "IMI" }))).toContain("4.4 meses; rango 4 a 8");
    expect(html(createElement(MedidorImi, { valor: null, min: 4, max: 8, etiqueta: "IMI" }))).toContain("sin IMI");
    for (const s of ["quiebre", "falta", "exceso", "al_dia", "sin_demanda", "sin_curva"] as const) expect(html(createElement(SelloSenal, { senal: s }))).toContain("uppercase");
  });
});

describe("avisos de cabecera", () => {
  const { datos } = flujoEjemplo();

  it("08e: la alerta de llegadas vencidas empieza con la frase de Javier, da las cifras y enlaza a «Por cerrar»; con 0 o sin resumen no pinta nada", () => {
    const resumen = { estado: "ok" as const, k_prima: "2026-11", periodo_actual: "2026-12", llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 };
    const h = html(createElement(AvisoLlegadasVencidasVista, { resumen }));
    expect(h).toContain("<strong class=\"block\">Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar.</strong>");
    expect(h).toContain("3 llegadas con ingreso anterior a diciembre 2026 (2 embarques y 1 compra sin embarque · 850 u)");
    expect(h).toContain("El stock está cargado hasta noviembre 2026");
    expect(h).toContain('href="/compras/agrupadores?pestana=por-cerrar"');
    expect(html(createElement(AvisoLlegadasVencidasVista, { resumen: { ...resumen, llegadas: 0, embarques: 0, compras: 0, unidades: 0 } }))).toBe("");
    expect(html(createElement(AvisoLlegadasVencidasVista, { resumen: { estado: "no_disponible" } }))).toBe("");
    expect(html(createElement(AvisoLlegadasVencidasVista, { resumen: null }))).toBe("");
    expect(html(createElement(AvisoLlegadasVencidasVista, { resumen, onRevisar: noop }))).toContain("<button");
  });

  it("los avisos con cifras salen en castellano y `entregas_sin_confirmar` no se repite aquí", () => {
    const h = html(createElement(AvisosFlujo, { datos: { ...datos, avisos: ["entregas_sin_confirmar", "filas_sin_curva", "cerrada_atrasada", "stock_en_tiendas_inactivas"], stock_excluido: { stock: 0, unidades: 120 } }, enlaceProyeccion: true }));
    expect(h).toContain("quedan fuera del IMI total");
    expect(h).toContain("120 u en tiendas desactivadas");
    expect(h).toContain("Cierra una nueva");
    expect(h).toContain("/planificacion/proyeccion");
    expect(h).not.toContain("vencidas sin confirmar");
    expect(html(createElement(AvisosFlujo, { datos: { ...datos, avisos: ["cerrada_atrasada"] } }))).not.toContain("/planificacion/proyeccion");
    expect(html(createElement(AvisosFlujo, { datos: { ...datos, avisos: [] } }))).toBe("");
  });
});

describe("Flujo mensual: la tabla de una fila (DENIM × RECONOCIDO, caso 1)", () => {
  const denim = filaDenimEjemplo();
  const ctx = { imiMin: 4, imiMax: 8 };
  const celda = (filas: ReturnType<typeof filasMatrizDetalle>, clave: string, periodo: string, columnas = columnasDetalle(denim, 3)) => {
    const fila = filas.find((f) => f.clave === clave);
    const i = columnas.findIndex((c) => c.periodo === periodo);
    if (!fila || i < 0) throw new Error(`sin celda ${clave} ${periodo}`);
    return fila.celdas[i];
  };

  it("tres meses de historia, el mes publicado y el horizonte; las cifras del ejemplo de la ficha", () => {
    const columnas = columnasDetalle(denim, 3);
    expect(columnas.slice(0, 3).map((c) => [c.periodo, c.fase])).toEqual([["2026-07", "historia"], ["2026-08", "historia"], ["2026-09", "k"]]);
    expect(columnas[3]).toEqual({ periodo: "2026-10", fase: "horizonte" });
    const filas = filasMatrizDetalle(denim, columnas, ctx);
    expect(celda(filas, "demanda", "2026-09").texto).toBe("1,410");
    expect(celda(filas, "demanda", "2026-10").texto).toBe("150");
    expect(celda(filas, "stock", "2026-09").texto).toBe("700");
    expect(celda(filas, "stock", "2026-10").texto).toBe("550");
    expect(celda(filas, "stock", "2026-11").texto).toBe("900");
    expect(celda(filas, "entregas", "2026-11").texto).toBe("500");
    expect(celda(filas, "vpm", "2026-10").texto).toBe("158.3");
    expect(celda(filas, "imi", "2026-09").texto).toBe("4.4");
    expect(celda(filas, "imi", "2026-10")).toMatchObject({ texto: "3.5", tono: "alerta" });
    // Informe de UX (A4): el saldo va en tinta normal (el color queda en el punto del renglón); el IMI bajo el mínimo, en rojo y con ▼.
    expect(celda(filas, "saldo", "2026-10")).toMatchObject({ texto: "83" });
    expect(celda(filas, "saldo", "2026-10").tono).toBeUndefined();
    expect(filas.find((f) => f.clave === "saldo")?.punto).toBe("alerta");
    expect(celda(filas, "imi", "2026-10").indicador).toEqual({ simbolo: "▼", lectura: "bajo el mínimo (4)" });
    expect(celda(filas, "senal", "2026-10").senal).toBe("falta");
    expect(filas[0].clave).toBe("senal");
    expect(celda(filas, "saldo", "2026-11").texto).toBe("0");
    expect(celda(filas, "senal", "2026-10").texto).toBe("falta");
  });

  it("sin historia solo quedan el mes publicado y el horizonte; con doce meses, doce a la izquierda", () => {
    expect(columnasDetalle(denim, 1)[0]).toEqual({ periodo: "2026-09", fase: "k" });
    expect(columnasDetalle(denim, 12).filter((c) => c.fase !== "horizonte")).toHaveLength(12);
  });

  it("la fila de ingresos del inventario y las recepciones registradas marcan lo que quedó sin registrar", () => {
    const filas = filasMatrizDetalle(denim, columnasDetalle(denim, 3), ctx);
    expect(filas.find((f) => f.clave === "ingreso_inferido")?.celdas.map((c) => c.texto)[2]).toBe("120");
    const recepciones = filas.find((f) => f.clave === "recepciones");
    expect(recepciones?.celdas.some((c) => c.texto.includes("sin registrar"))).toBe(true);
  });

  it("la tabla se pinta con encabezados de mes, una fila por magnitud y la primera columna fija", () => {
    const columnas = columnasDetalle(denim, 3);
    const h = html(createElement(TablaMatriz, { columnas, filas: filasMatrizDetalle(denim, columnas, ctx), titulo: "Flujo" }));
    for (const t of ["jul-26", "ago-26", "set-26", "oct-26", "último publicado", "Stock fin de mes (cadena)", "IMI sin compras sugeridas", "Saldo por comprar (debe llegar)", "Exceso (sobre 8 meses)", "Señal (IMI fuera de 4–8)"]) expect(h, t).toContain(t);
    expect(h).toContain("sticky left-0");
    expect(h).toContain("overflow-x-auto");
  });

  it("entregas vencidas: la celda del primer mes las separa; con posible doble conteo, los meses siguientes llevan la marca", () => {
    const d = filaDenimEjemplo();
    d.entregas = [{ ...d.entregas[0], vencida: true, pendiente: 200, periodo: "2026-09" }];
    d.avisos = ["entregas_vencidas", "posible_doble_conteo"];
    d.resumen = { ...d.resumen, por_confirmar: 200, posible_doble_conteo: 200 };
    const columnas = columnasDetalle(d, 3);
    const filas = filasMatrizDetalle(d, columnas, ctx);
    expect(celda(filas, "entregas", "2026-10", columnas).texto).toContain("200 vencidas ⚠");
    expect(celda(filas, "stock", "2026-12", columnas)).toMatchObject({ tono: "alerta" });
    expect(celda(filas, "stock", "2026-12", columnas).ayuda).toContain("Puede estar inflado");
    const h = html(createElement(DetalleFila, { detalle: d, parametros: RANGO, historia: 3, onHistoria: noop }));
    expect(h).toContain("posible doble conteo");
    expect(h).toContain("Llegadas de esta fila");
    expect(h).toContain("Firme por recibir: 500 u · Posibles (sin OC): 0 u");
    expect(h).toContain("C-000012");
    expect(h).toContain("/compras/registro?compra=");
  });

  it("detalle completo: título, stock de la cadena con el CD y la historia elegible", () => {
    const h = html(createElement(DetalleFila, { detalle: denim, parametros: RANGO, historia: 3, onHistoria: noop }));
    for (const t of ["HOMBRE · URBANO · DENIM", "RECONOCIDO", "cadena 700 (CD 300 · tiendas 400)", "Sin historia", "12 meses", "Ninguna compra"]) {
      if (t === "Ninguna compra") continue;
      expect(h, t).toContain(t);
    }
    expect(h).not.toContain("Subflujo intercompany");
  });

  it("una fila con JH muestra el subflujo (rango, % directo, observado frente a la regla), la reposición directa y el resto", () => {
    const camisa = filaCamisaJhEjemplo();
    const columnas = columnasDetalle(camisa, 3);
    const filas = filasMatrizDetalle(camisa, columnas, ctx);
    const repos = filas.find((f) => f.clave === "reposicion");
    expect(repos?.etiqueta).toContain("JOHN HOLDEN 80 %");
    expect(celda(filas, "reposicion", "2026-10", columnas).texto).toBe("384");
    const h = html(createElement(DetalleFila, { detalle: camisa, parametros: RANGO, historia: 3, onHistoria: noop }));
    for (const t of ["Subflujo intercompany", "JOHN HOLDEN", "rango 4–8", "80 % directo", "Directo observado", "52 %", "regla: 80 %", "se infla si no se registran las compras al CD", "Resto de la fila", "no la demanda entera"]) expect(h, t).toContain(t);
    expect(h).toContain("demanda JOHN HOLDEN (40 %)");
  });

  it("los totales de la lista suman por mes e incluyen la reposición solo si la serie la trae", () => {
    const flujo = flujoEjemplo();
    const cols = columnasTotales(flujo.datos.periodos);
    const filas = filasMatrizTotales(flujo.totales, cols, ctx);
    expect(filas.map((f) => f.clave)).toEqual(["senal", "demanda", "ingresos", "stock", "imi", "saldo", "exceso"]);
    expect(filasMatrizTotales({ ...flujo.totales, reposicion: flujo.totales.demanda }, cols, ctx).some((f) => f.clave === "reposicion")).toBe(true);
    expect(cols[0].fase).toBe("k");
  });
});

describe("Flujo mensual: la lista de filas", () => {
  const flujo = flujoEjemplo();
  const filas = filasDeLista(flujo.filas, flujo.catalogo);
  const h = html(createElement(ListaFilas, { filas, parametros: RANGO, orden: ORDEN_INICIAL, onOrdenar: noop, enlace: (f) => `/compras/flujo?gml=${f.fila.gml_id}` }));

  it("columnas de la ficha con orden por columna, el CD como detalle y un enlace por fila", () => {
    for (const t of ["Fila", "Estado", "IMI", "meses", "Saldo por comprar", "u · próx. 6 meses", "En camino", "Stock cadena", "Por confirmar", "HOMBRE · URBANO · DENIM", "RECONOCIDO", "CD 300"]) expect(h, t).toContain(t);
    expect(h).toContain('aria-sort="descending"');
    // UX 5 (§3.3): encabezado fijo; el contenedor desplaza en las dos direcciones y es una región con nombre.
    expect(h).toContain("overflow-auto");
    expect(h).toContain('aria-label="Filas del flujo (desplazable)"');
    // UX 6 (§3.4.1): la tabla y las tarjetas van las dos en el HTML; un enlace por fila en cada vista.
    expect(vistaTabla(h).match(/href="\/compras\/flujo\?gml=/g)?.length).toBe(flujo.filas.length);
    expect(h.match(/href="\/compras\/flujo\?gml=/g)?.length).toBe(2 * flujo.filas.length);
  });

  it("las filas sin curva llevan su aviso", () => {
    expect(h).toContain("Sin curva");
  });
});

describe("Conciliación (caso 9b), de solo lectura desde 08e", () => {
  const datos = conciliacionEjemplo();
  const props = { datos, cargando: false, periodo: "2026-09", meses: ["2026-09", "2026-08"], onPeriodo: noop };

  it("muestra la sugerencia sin botón «Aceptar» y enlaza a «Por cerrar» (R-23)", () => {
    const h = html(createElement(PestanaConciliacion, props));
    expect(h).not.toContain("Aceptar sugerencia");
    expect(h).not.toContain("<button");
    expect(h).toContain("C-000009");
    expect(h).toContain("vencida");
    expect(h).toContain("Para cerrar o reprogramar llegadas vencidas, usa");
    expect(h).toContain("Viajes y embarques › Por cerrar");
    expect(h).toContain('href="/compras/agrupadores?pestana=por-cerrar"');
  });

  it("la diferencia dice sin registrar o sin respaldo, el directo observado se compara con la regla y hay totales y avisos del mes", () => {
    const h = html(createElement(PestanaConciliacion, props));
    for (const t of ["+120 sin registrar", "+500 sin registrar", "sin respaldo", "de la cual JOHN HOLDEN", "directo observado 80 %", "regla: 80 %", "Totales", "Avisos del mes", "2 filas sin el stock del mes anterior", "Conciliación de ingresos de set-2026", "Mes conciliado"]) expect(h, t).toContain(t);
  });

  it("sin mes anterior publicado, lo explica", () => {
    const sinMes = html(createElement(PestanaConciliacion, { ...props, datos: { ...datos, mes_anterior_publicado: false, filas: [] } }));
    expect(sinMes).toContain("no está publicado");
    expect(sinMes).toContain("Ninguna fila con estos filtros");
  });
});

describe("Compras: lista y detalle", () => {
  it("la lista trae las columnas de la ficha, el estado (con saldo cancelado) y el aviso de entregas por confirmar", () => {
    // UX 5 · T8: la tabla y las tarjetas van las dos en el HTML; se mira la tabla (las columnas de la ficha).
    const h = vistaTabla(html(createElement(ListaCompras, { compras: comprasApiEjemplo(), enlace: (c) => `/compras/registro?compra=${c.id}`, masColumnas: true })));
    for (const t of ["Compra", "Fecha", "Proveedor", "Origen", "Líneas", "Unidades", "Costo", "Entregas", "Recibidas", "Estado", "Creada por", "Último cambio", "Avisos", "C-000012", "Proveedor Norte", "Feria Sur", "Carga inicial", "Cancelada", "Recibida · saldo cancelado (200 u)", "500 u por confirmar", "S/ 19,000.00"]) expect(h, t).toContain(t);
    expect(html(createElement(ListaCompras, { compras: [], enlace: () => "" }))).toContain("Ninguna compra con esos filtros.");
  });

  const detalle = (c = compraApiC12Parcial(), puedeEscribir = true) => html(createElement(DetalleCompra, { compra: c, puedeEscribir, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));

  it("el planner ve Confirmar ingreso en cada entrega pendiente, Quitar en cada ingreso y Cancelar; el comprador no ve ningún botón", () => {
    const planner = detalle(compraApiC12Parcial(), true);
    expect(planner).toContain("Confirmar ingreso");
    expect(planner).toContain("Cancelar compra");
    const conIngreso = detalle(compraApiC12SaldoCerrado(), true);
    expect(conIngreso).toContain("Quitar");
    const comprador = detalle(compraApiC12Parcial(), false);
    expect(comprador).not.toContain("<button");
    expect(comprador).toContain("C-000012");
    expect(comprador).toContain("Historial de cambios");
  });

  it("muestra cabecera, líneas con costo, entregas con pendiente, ingresos e historial (más reciente primero)", () => {
    const h = detalle(compraApiC12Parcial(), true);
    for (const t of ["Compra C-000012", "Proveedor Norte", "ref. PO-2211", "HOMBRE · URBANO · DENIM", "ALFA", "centrales", "S/ 38.00", "Pendiente", "Parcial", "Ingresos confirmados", "oct-26", "Planner Uno"]) expect(h, t).toContain(t);
    const conHistorial = detalle(compraApiC12SaldoCerrado(), true);
    expect(conHistorial.indexOf("Cerró el saldo de 200 u")).toBeLessThan(conHistorial.indexOf("Importó la línea 1"));
  });

  it("el saldo cerrado se lee «Recibida · saldo cancelado», con quién y el motivo, y ofrece el ingreso tardío", () => {
    const h = detalle(compraApiC12SaldoCerrado(), true);
    expect(h).toContain("Recibida · saldo cancelado (200 u)");
    expect(h).toContain("El proveedor no entrega el saldo");
    expect(h).toContain("Confirmar ingreso tardío");
    expect(h).not.toContain("Cancelar compra");
  });

  it("una compra cancelada no ofrece ninguna acción", () => {
    const h = detalle(compraApiCancelada(), true);
    expect(h).toContain("Cancelada");
    expect(h).toContain("Se compró por error");
    expect(h).not.toContain("Confirmar ingreso");
    expect(h).not.toContain("Quitar");
    expect(h).not.toContain("Cancelar compra");
  });

  it("una entrega vencida se marca «por confirmar» y muestra el mes que propone la conciliación", () => {
    const h = detalle(compraApiC09Vencida(), true);
    expect(h).toContain("Vencida · por confirmar");
    expect(h).toContain("La conciliación propone 500 u en set-26");
    expect(h).toContain("Tiene entregas vencidas sin confirmar");
  });

  it("un lote muestra su reparto guardado por GML con la versión y el error histórico", () => {
    const h = detalle(compraApiC20Lote(), true);
    for (const t of ["Lote de una marca", "al barrer", "Reparto guardado · versión 2 · error histórico 8 pp", "HOMBRE · URBANO · DENIM", "(verano)"]) expect(h, t).toContain(t);
  });

  it("un lote sin reparto vigente lo dice", () => {
    const c = compraApiC20Lote();
    c.lineas[0].reparto = null;
    expect(detalle(c, true)).toContain("Sin reparto vigente");
  });
});

describe("diálogos", () => {
  const compra = compraApiC09Vencida();
  const linea = compra.lineas[0];

  it("Confirmar ingreso: el mes sugerido por la conciliación, las unidades sugeridas, la fecha y el efecto en el flujo", () => {
    // Sin k' (sin mes cargado) se ofrece el mes sugerido aunque sea anterior.
    const h = html(createElement(DialogoIngreso, { compra, linea, numeroLinea: 1, entrega: linea.entregas[0], kPrima: null, hoyFecha: "2026-10-27", onGuardado: noop, onRecargar: async () => {}, onCerrar: noop }));
    for (const t of ["Confirmar ingreso · C-000009, línea 1", "Sugerido por la conciliación", 'value="500"', "2026-09-30", "Vas a confirmar 500 u de C-000009, línea 1, como ingresadas en set-2026, a tu nombre"]) expect(h, t).toContain(t);
    expect(h).toMatch(/<option value="2026-09" selected/);
    expect(h).toContain("Confirmar ingreso</button>");
  });

  it("08e (R-22, decisión 253): con un mes cargado, «Confirmar ingreso» solo ofrece meses posteriores a k'", () => {
    const h = html(createElement(DialogoIngreso, { compra, linea, numeroLinea: 1, entrega: linea.entregas[0], kPrima: "2026-09", hoyFecha: "2026-10-27", onGuardado: noop, onRecargar: async () => {}, onCerrar: noop }));
    expect(h).not.toContain('value="2026-09"');
    expect(h).toMatch(/<option value="2026-10" selected/);
    expect(h).toContain("suman al flujo en ese mes");
  });

  it("Confirmar ingreso de una entrega futura propone el mes en curso y dice que suma al flujo", () => {
    const futura = compraApiC12();
    const l = futura.lineas[0];
    const h = html(createElement(DialogoIngreso, { compra: futura, linea: l, numeroLinea: 1, entrega: l.entregas[0], kPrima: "2026-09", hoyFecha: "2026-10-27", onGuardado: noop, onRecargar: async () => {}, onCerrar: noop }));
    expect(h).toMatch(/<option value="2026-10" selected/);
    expect(h).toContain("2026-10-27");
    expect(h).toContain("suman al flujo en ese mes");
  });

  it("Cancelar pide el motivo y avisa de qué pasa con y sin ingresos", () => {
    const sin = html(createElement(DialogoCancelar, { compra: compraApiC12(), onCancelada: noop, onRecargar: async () => {}, onCerrar: noop }));
    expect(sin).toContain("Motivo de la cancelación");
    expect(sin).toContain("deja de contar en el flujo");
    const con = html(createElement(DialogoCancelar, { compra: compraApiC12Parcial(), onCancelada: noop, onRecargar: async () => {}, onCerrar: noop }));
    expect(con).toContain("se cancela solo el saldo");
  });

  it("Parámetros: rango, meses de la tarjeta, temporadas, umbrales y el aviso de que los repartos quedan obsoletos", () => {
    const h = html(createElement(DialogoParametros, { parametros: parametrosEjemplo(), onGuardado: noop, onCerrar: noop }));
    for (const t of ["Parámetros del flujo", "IMI mínimo (meses)", "IMI máximo (meses)", "Meses de la tarjeta", "Extender el horizonte", "Verano desde", "Invierno hasta", "Umbral de la conciliación (unidades)", "Guardar parámetros", "Último cambio: Planner Uno"]) expect(h, t).toContain(t);
  });
});

describe("Importar compras", () => {
  it("empieza con la plantilla, la casilla de carga inicial sin marcar (08h) y el paso del archivo", () => {
    const h = html(createElement(ImportarCompras, { onAplicado: noop }));
    for (const t of ["Descargar plantilla (Excel)", "Carga inicial de compras ya hechas", "1. Archivo", "entran en Negociación"]) expect(h, t).toContain(t);
    expect(h).not.toMatch(/type="checkbox"[^>]*checked/);
  });

  it("la previsualización muestra compras, líneas con su clasificación y las omitidas con su motivo (08k: el proveedor no registrado se omite, no se crea)", () => {
    const h = html(createElement(ReporteImportacionCompras, { titulo: "3. Previsualización", reporte: reporteImportacionEjemplo("previsualizar"), nombreArchivo: "compras.xlsx" }));
    // 08n (§3.6): la fila 4 del ejemplo ya entra (manda MARCA): tres líneas y tres filas con errores, sin «Marca y agrupación a la vez».
    for (const t of ["Se crearán", "Feria Surr", "Compras (1)", "Líneas (3)", "Nueva", "Filas con errores (3)", "Entregas inválidas", "Tipo no disponible todavía", "El proveedor no está en Proveedores", "NO se cargarán"]) expect(h, t).toContain(t);
    expect(h).not.toContain("Proveedores que se crearán");
  });

  it("el resultado lista las compras aplicadas con su número", () => {
    const h = html(createElement(ReporteImportacionCompras, { titulo: "4. Resultado", reporte: reporteImportacionEjemplo("aplicar"), nombreArchivo: "compras.xlsx" }));
    expect(h).toContain("Se crearon");
    expect(h).toContain("Compras aplicadas (1)");
    expect(h).toContain("C-000012");
    expect(h).toContain("NO se cargaron");
  });

  it("las compras que no se aplicaron se muestran con el motivo", () => {
    const r = reporteImportacionEjemplo("aplicar");
    r.no_aplicadas = [{ clave: "FERIA SUR|FS-001", proveedor: "Feria Sur", referencia: "FS-001", motivo: "compra_cambio", mensaje: "Otra persona cambió la compra." }];
    expect(html(createElement(ReporteImportacionCompras, { titulo: "4. Resultado", reporte: r, nombreArchivo: "a.xlsx" }))).toContain("Compras que no se aplicaron (1)");
  });
});

describe("Flujo mensual: totales por género, mundo y línea", () => {
  it("la tabla trae las columnas de la ficha, empieza por género y ofrece mundo y línea", () => {
    const flujo = flujoEjemplo();
    const h = html(createElement(TotalesGrupo, { filas: filasDeLista(flujo.filas, flujo.catalogo), rango: { imi_min: 4, imi_max: 8 }, meses: 6 }));
    for (const t of ["Totales por género, mundo y línea", "Por género", "Por mundo", "Por línea", "Stock cadena", "Saldo por comprar", "u · próx. 6 meses", "En camino", "En falta", "En exceso", "Por confirmar", "HOMBRE"]) expect(h, t).toContain(t);
    // UX 5 (§3.3): encabezado fijo y fila de totales al pie.
    expect(h).toContain("overflow-auto");
    expect(h).toContain('aria-label="Totales por grupo (desplazable)"');
    expect(h).toContain("<tfoot");
  });
});

describe("Compras: filtros de la lista", () => {
  const props = {
    parametros: PARAMETROS_COMPRAS_VACIOS,
    proveedores: [{ id: "p1", nombre: "Proveedor Norte" }],
    generos: [{ id: "g1", nombre: "HOMBRE" }],
    mundos: [{ id: "m1", nombre: "URBANO" }],
    lineas: [{ id: "l1", nombre: "DENIM" }],
    marcas: [{ id: "k1", nombre: "ALFA" }],
    onCambiar: noop,
  };

  it("ofrece mes de entrega, género, mundo, línea y marca además de estado, proveedor y origen", () => {
    const h = html(createElement(BarraFiltrosCompras, props));
    for (const t of ["Entrega desde", "Entrega hasta", "Género", "Mundo", "Línea", "Marca", "Proveedor", "Origen", "Buscar", "Por confirmar", "Proveedor Norte", "ALFA", "DENIM"]) expect(h, t).toContain(t);
    expect(h).toContain('type="month"');
    expect(h).not.toContain("Quitar filtros");
  });

  it("con algún filtro activo aparece «Quitar filtros»", () => {
    expect(html(createElement(BarraFiltrosCompras, { ...props, parametros: { ...PARAMETROS_COMPRAS_VACIOS, desde: "2026-11" } }))).toContain("Quitar filtros");
  });
});

describe("Importar compras: errores de la API", () => {
  it("un 403 explica quién puede importar y los demás errores salen con el mensaje de la API", () => {
    expect(textoErrorImportar(new ErrorApi("Tu rol es de solo lectura.", 403))).toContain("administración y planeamiento");
    expect(textoErrorImportar(new ErrorApi("Por ahora solo se pueden importar compras ya hechas: marca la casilla.", 400, "carga_inicial_requerida"))).toContain("marca la casilla");
    expect(textoErrorImportar(new Error("sin red"))).toBe("sin red");
  });
});

describe("08i · «Comprar» desde el hueco", () => {
  const huecos = huecosEjemplo();
  const planas = aplanarTarjetas(huecos);
  const denim = planas.find((t) => t.linea === "DENIM")!;
  const props = { imiMin: 4, imiMax: 8, periodos: huecos.datos.periodos, meses: 6, kPrima: huecos.datos.k_prima };
  const href = hrefComprar(denim, { meses: 6, saldo: denim.saldo_n_meses, mes: denim.primer_mes_falta, volver: "/compras?estado=falta" });

  it("la tarjeta lleva «Comprar» por encima del enlace de toda la tarjeta, con su etiqueta accesible y su tono; sin enlace no hay botón", () => {
    const h = html(createElement(TarjetaHueco, { ...props, tarjeta: denim, hrefComprar: href, tonoComprar: botonComprar("admin", false, denim.senal).tono }));
    expect(h).toContain(">Comprar</a>");
    expect(h).toContain(`href="${href.replace(/&/g, "&amp;")}"`);
    expect(h).toContain(`aria-label="Comprar para HOMBRE URBANO DENIM, RECONOCIDO"`);
    expect(h).toMatch(/class="[^"]*bg-marca[^"]*relative z-20[^"]*"[^>]*>Comprar/);
    // Tocar el resto de la tarjeta sigue abriendo el flujo.
    expect(h).toMatch(/href="\/compras\/flujo\?gml=/);
    const discreto = html(createElement(TarjetaHueco, { ...props, tarjeta: denim, hrefComprar: href, tonoComprar: botonComprar("comprador", false, denim.senal).tono }));
    expect(discreto).toMatch(/class="[^"]*border-borde bg-superficie[^"]*relative z-20[^"]*"[^>]*>Comprar/);
    expect(html(createElement(TarjetaHueco, { ...props, tarjeta: denim }))).not.toContain(">Comprar<");
  });

  it("el detalle de una fila lleva «Comprar» en la cabecera, junto al sello", () => {
    const d = filaDenimEjemplo();
    const h = html(createElement(DetalleFila, { detalle: d, parametros: RANGO, historia: 3, onHistoria: noop, hrefComprar: href, tonoComprar: "primario" }));
    expect(h).toContain(">Comprar</a>");
    expect(h).toContain(`aria-label="Comprar para HOMBRE · URBANO · DENIM, RECONOCIDO"`);
    expect(html(createElement(DetalleFila, { detalle: d, parametros: RANGO, historia: 3, onHistoria: noop }))).not.toContain(">Comprar<");
  });

  describe("recuadro de referencia del hueco", () => {
    const cat = catalogoHueco();
    const recuadro = (estado: EstadoReferencia, op: { lineas?: ReturnType<typeof lineaHueco>[]; contexto?: ReturnType<typeof contextoDenim>; rolLimitado?: boolean } = {}) => {
      const contexto = op.contexto ?? contextoDenim();
      const r = estado.tipo === "lista" ? referenciaHueco(estado.detalle, 6) : null;
      const aporte = r ? aporteAlHueco(r, op.lineas ?? [], contexto, cat) : null;
      return html(createElement(RecuadroHueco, { estado, contexto, referencia: r, aporte, conPosibles: r && aporte ? aporteConPosibles(r, aporte) : null, hayLineas: (op.lineas ?? []).length > 0, rolLimitado: op.rolLimitado ?? false, onActualizar: noop }));
    };

    it("sin agrupación, cargando, fila inexistente y flujo no disponible: cada uno con su texto y el aviso fijo", () => {
      expect(recuadro({ tipo: "sin_agrupacion" })).toContain(TEXTO_SIN_AGRUPACION);
      expect(recuadro({ tipo: "cargando" })).toContain(TEXTO_CALCULANDO);
      expect(recuadro({ tipo: "no_existe" })).toContain(TEXTO_FILA_NO_EXISTE);
      const b3 = recuadro({ tipo: "sin_flujo", mensaje: "No hay una proyección que alimente el flujo para estos meses. Revísalo en Proyección." });
      expect(b3).toContain("No hay una proyección que alimente el flujo para estos meses. Revísalo en Proyección.");
      expect(b3).toContain("Reintentar");
      for (const e of [{ tipo: "sin_agrupacion" }, { tipo: "cargando" }, { tipo: "no_existe" }] as const) expect(recuadro(e)).toContain(TEXTO_CUANDO_CUENTA);
    });

    it("con la fila (interruptor «Incluir compras sin OC» apagado): título, sello, mes de necesidad, saldo por mes, lo de después, en camino, compras sin OC enlazadas, estimación y frescura", () => {
      const detalle = detalleHueco({ posibles: { "2027-01": 400 }, llegadas: [llegadaPosible(HUECO.compraPosible1, "C-000081", "2027-01", 400)], incluyeSinOc: false });
      const h = recuadro({ tipo: "lista", detalle }, { lineas: [lineaHueco({ unidades: "800", mes: "2027-01" }), lineaHueco({ marca: MARCA_M8.alfa, unidades: "50", mes: "2027-01" })] });
      for (const t of [
        "HOMBRE · URBANO · DENIM",
        "VALOR",
        "Falta",
        `Hueco: ${unidades(1200)} u desde ene-27`,
        "Hace falta desde ene-27",
        "Saldo por comprar ene–jun: ",
        `${unidades(1200)} u`,
        "(ya descuenta lo firme en camino)",
        "ene 300 · feb 200 · abr 700",
        "Después de jun: 900 u más",
        "En camino (firme): 300 u, ya restado del saldo.",
        "Compras sin OC para esta fila (no restadas del saldo):",
        `href="/compras/registro?compra=${HUECO.compraPosible1}"`,
        "C-000081",
        "Con esta compra (estimado)",
        "Esta compra aporta 800 u: en los próximos 6 meses quedaría un saldo de 400 u, desde abr-27.",
        "Después del tramo quedaría 900 u, desde ago-27.",
        "Línea 2 (ALFA · RECONOCIDO): es de otra fila",
        "Si también se confirmaran las compras sin OC (400 u), quedaría 0 u en los próximos 6 meses: revisa que no estés duplicando.",
        TEXTO_CUANDO_CUENTA,
        "Flujo con datos hasta dic-26",
        "Actualizar",
      ])
        expect(h.replace(/<!-- -->/g, ""), t).toContain(t);
      expect(h).toContain('aria-expanded="false"');
      expect(h).not.toContain("El saldo cambió");
    });

    it("08j · con el interruptor encendido (por defecto): el saldo ya descuenta las compras sin OC, la lista dice que ya están restadas y no hay simulación «si también se confirmaran»", () => {
      const detalle = detalleHueco({ posibles: { "2027-01": 400 }, llegadas: [llegadaPosible(HUECO.compraPosible1, "C-000081", "2027-01", 400)] });
      const h = recuadro({ tipo: "lista", detalle }, { lineas: [lineaHueco({ unidades: "800", mes: "2027-01" })] }).replace(/<!-- -->/g, "");
      expect(h).toContain("(ya descuenta lo con OC en camino y las compras sin OC)");
      expect(h).toContain("Compras sin OC para esta fila (ya restadas del saldo):");
      expect(h).toContain("C-000081");
      expect(h).not.toContain("Si también se confirmaran");
      expect(h).not.toContain("(ya descuenta lo firme en camino)");
      expect(h).toContain(TEXTO_CUANDO_CUENTA);
    });

    it("el saldo que cambió se avisa; el comprador fuera de sus GM ve el responsable y solo el total de compras sin OC, que dice si ya están restadas", () => {
      const detalle = detalleHueco({ mia: false, ocultas: true, posibles: { "2027-01": 600 } });
      const h = recuadro({ tipo: "lista", detalle }, { contexto: contextoDenim({ saldoVisto: 1500 }), rolLimitado: true }).replace(/<!-- -->/g, "");
      expect(h).toContain(`El saldo cambió desde que lo viste: era ${unidades(1500)} u, ahora ${unidades(1200)} u.`);
      expect(h).toContain("Responsable: C2");
      // Encendido (el defecto): el total ya está restado del saldo y lo dice, con el mismo vocabulario que la lista.
      expect(h).toContain("600 u en compras sin OC (ya restadas del saldo).");
      expect(h).not.toContain("/compras/registro?compra=");
      const apagado = recuadro({ tipo: "lista", detalle: detalleHueco({ mia: false, ocultas: true, posibles: { "2027-01": 600 }, incluyeSinOc: false }) }, { rolLimitado: true });
      expect(apagado.replace(/<!-- -->/g, "")).toContain("600 u en compras sin OC (no restadas del saldo).");
      // Ningún texto del recuadro dice ya «compras sin confirmar».
      expect(h).not.toContain("sin confirmar");
      expect(apagado).not.toContain("sin confirmar");
    });

    it("a 390 px el saldo cambiado se ve sin desplegar: la línea plegada dice «· cambió» y el aviso queda fuera del contenido plegable", () => {
      const detalle = detalleHueco({});
      const h = recuadro({ tipo: "lista", detalle }, { contexto: contextoDenim({ saldoVisto: 1500 }) }).replace(/<!-- -->/g, "");
      expect(h).toContain('aria-expanded="false"');
      expect(h).toContain(`Hueco: ${unidades(1200)} u desde ene-27 · cambió`);
      const aviso = h.indexOf("El saldo cambió desde que lo viste");
      const plegable = h.indexOf('class="hidden mt-3 space-y-3 sm:block"');
      expect(aviso).toBeGreaterThan(h.indexOf('aria-expanded="false"'));
      expect(plegable).toBeGreaterThan(aviso);
      // Sin cambio, la línea plegada no lo dice.
      expect(recuadro({ tipo: "lista", detalle })).not.toContain("· cambió");
    });
  });

  describe("«Nueva compra» con contexto de hueco", () => {
    const cat = catalogoHueco();
    const base = { catalogo: cat, proveedores: [{ id: PROVEEDOR.norte, nombre: "Proveedor Norte", moneda: "USD" as const, contacto_compras: true }], viajes: [], viajeInicial: "", hoy: FECHA_COMPRA, onCreada: noop, onSalir: noop };

    it("«← Volver al hueco», la referencia calculándose (la captura ya se usa), la línea propuesta sin agregar y «Guardar compra» habilitado", () => {
      const h = html(createElement(NuevaCompra, { ...base, hueco: { contexto: contextoDenim(), mesesTarjeta: 6, rolLimitado: false } })).replace(/<!-- -->/g, "");
      for (const t of ['<span aria-hidden="true">←</span>Volver al hueco', TEXTO_CALCULANDO, "Línea propuesta desde el hueco", "Específica · HOMBRE · URBANO · DENIM · marca de VALOR por elegir · llega ene-27 · faltan las unidades", "Completar la línea", "o agrega otra línea", "Líneas (0)", TEXTO_CUANDO_CUENTA])
        expect(h, t).toContain(t);
      // UX 7 (§6.1.1): la flecha va en un `span aria-hidden`; se niega lo mismo, que no haya ningún «Volver a Compras» con contexto de hueco.
      expect(h).not.toContain("Volver a Compras");
      expect(h).not.toContain("Todavía no hay líneas");
      expect(h).toMatch(/<button[^>]*>Guardar compra<\/button>/);
      expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>Guardar compra/);
      // 08h §2.9 con 08i §8: «Llegada esperada (todas las líneas)» nace con el mes propuesto.
      expect(h).toMatch(/<option value="2027-01" selected="">/);
    });

    it("sin agrupación (B1): sin recuadro de saldo, con su texto; un enlace inválido abre en blanco con aviso", () => {
      const b1 = html(createElement(NuevaCompra, { ...base, hueco: { contexto: contextoDenim({ agr: null }), mesesTarjeta: 6, rolLimitado: false } }));
      expect(b1).toContain(TEXTO_SIN_AGRUPACION);
      expect(b1).not.toContain(TEXTO_CALCULANDO);
      expect(b1).toContain("marca por elegir");
      const invalido = html(createElement(NuevaCompra, { ...base, huecoInvalido: true }));
      expect(invalido).toContain(TEXTO_ENLACE_INVALIDO);
      expect(invalido).toContain('<span aria-hidden="true">←</span>Volver a Compras');
      expect(invalido).toContain("Todavía no hay líneas");
    });

    it("el formulario de la línea propuesta: renglón del hueco, «Marcas de VALOR» primero, «Usar el saldo», «Repartir como el saldo» y el aviso de otra agrupación", () => {
      const r = referenciaHueco(detalleHueco(), 6);
      const { borrador } = lineaPropuesta(contextoDenim(), r, cat, FECHA_COMPRA);
      const referencia = { texto: `Hueco: saldo ene–jun ${unidades(1200)} u (con lo firme en camino ya descontado) · hace falta desde ene-27`, saldoTramo: 1200, entregas: [{ periodo: "2027-01", unidades: 300 }, { periodo: "2027-02", unidades: 200 }], agrupacion: { id: borrador.agrupacion, nombre: "VALOR" }, mes: "2027-01" };
      const props = { onCambiar: noop, catalogo: cat, moneda: "PEN" as const, fechaCompra: FECHA_COMPRA, nueva: true, errores: {}, referencia };
      const h = html(createElement(FormularioLinea, { ...props, valor: borrador }));
      expect(h).toContain(referencia.texto);
      expect(h).toMatch(/<optgroup label="Marcas de VALOR"><option value="[^"]+">BETA<\/option><option value="[^"]+">GAMA<\/option><option value="[^"]+">MIEMBRO<\/option><\/optgroup><optgroup label="Otras marcas"><option value="[^"]+">ALFA<\/option><\/optgroup>/);
      expect(h).toContain(`Usar el saldo (${unidades(1200)} u)`);
      expect(h).toContain("Repartir como el saldo");
      expect(h).not.toContain("no cuenta para el hueco");
      expect(html(createElement(FormularioLinea, { ...props, valor: { ...borrador, marca: MARCA_M8.alfa } }))).toContain("ALFA es RECONOCIDO: esta línea no cuenta para el hueco de VALOR.");
      // Sin referencia (la captura de siempre), nada de esto.
      const normal = html(createElement(FormularioLinea, { ...props, referencia: undefined, valor: borrador }));
      expect(normal).not.toMatch(/optgroup|Usar el saldo|Repartir como el saldo/);
    });
  });
});
