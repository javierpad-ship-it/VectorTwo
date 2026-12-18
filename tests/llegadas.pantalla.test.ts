import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvisoLlegadasVencidasVista } from "../src/components/compras/aviso-llegadas";
import { DialogoCerrarLlegadas } from "../src/components/compras/agrupadores/dialogo-cerrar-llegadas";
import { DialogoDeshacerCierre } from "../src/components/compras/agrupadores/dialogo-deshacer-cierre";
import { DialogoReprogramarLlegada } from "../src/components/compras/agrupadores/dialogo-reprogramar-llegada";
import { ListaTarjetas } from "../src/components/compras/agrupadores/lista-tarjetas";
import { ListaCierres, ListaVacios, PieEmbarque, TarjetaCompraLlegada } from "../src/components/compras/agrupadores/panel-por-cerrar";
import { TarjetaEmbarque, TarjetaSinEmbarque } from "../src/components/compras/agrupadores/tarjeta-embarque";
import {
  aplicaViajeActivo,
  consultaAgrupadores,
  etiquetaPestana,
  leerParametrosAgrupadores,
  mioEfectivo,
  PARAMETROS_AGRUPADORES_VACIOS,
  PESTANAS,
  puedeCerrarLlegadas,
} from "../src/components/compras/agrupadores/vista-agrupadores";
import {
  alternar,
  avisosLlegada,
  cabeceraPorCerrar,
  claveGrupo,
  conteoPorCerrar,
  conteoPorCerrarDeLista,
  cierresTruncados,
  conteosLlegada,
  cuerpoCerrar,
  cuerpoReprogramar,
  desgloseLlegadas,
  esVistaCompra,
  filtrarLlegadas,
  filtrarVacios,
  grupoCerrarDe,
  grupoCerrarPaquete,
  grupoCerrarVacio,
  hayLlegadasMias,
  lineaVistaCerrar,
  listaMeses,
  mesEnPalabras,
  mesesParaReprogramar,
  notaCerrar,
  NOTA_REPROGRAMAR,
  objetivoDeGrupo,
  objetivoDePaquete,
  primerDiaPeriodo,
  reaccionError,
  resumenSeleccion,
  RUTA_POR_CERRAR,
  textoCerrarSeleccionados,
  textoCierre,
  textoCierreHecho,
  textoCierresTruncados,
  textoEmbarqueCerrado,
  TEXTO_PAQUETE_CERRADO,
  textoConfirmarDeshacer,
  textoFijaPaquete,
  textoNoMueveStock,
  textoNoVencido,
  textoReprogramado,
  textoVencidoSinEmbarque,
  textoVistaReprogramar,
  TITULO_ALERTA_LLEGADAS,
  tituloVacios,
  tituloVistaCerrar,
  totalesDe,
  vistaAvisoLlegadas,
} from "../src/components/compras/agrupadores/vista-por-cerrar";
import type { CierreDetalleApi, EmbarqueDetalleApi, GrupoLlegadaApi, PlanFechasApi, ResumenLlegadasApi, VistaReprogramarCompraApi } from "../src/lib/compras/agrupadores/tipos-api";
import { DetalleCompra, textoCausaEvento, textoEntregaVencidaCerrada } from "../src/components/compras/detalle-compra";
import { DetalleEmbarque } from "../src/components/compras/agrupadores/detalle-embarque";
import { MAX_CIERRES_RECIENTES } from "../src/lib/compras/agrupadores/tipos";
import { compraApiC12Parcial } from "./compras.fixture";
import { embarqueDetalleApi261101 } from "./agrupadores.fixture";
import { mesesParaIngreso, mesPorDefectoIngreso, minimoIngreso } from "../src/components/compras/vista-compras";
import { PERFIL_AGR } from "./agrupadores.fixture";
import {
  cierreDeshecho,
  cierreVigente,
  grupo261101,
  grupo261102,
  grupoC52,
  ID_LLEGADAS,
  llegadasEjemplo,
  vacio260301,
  vistaCerrarBloque,
  vistaCerrarT1,
} from "./llegadas.pantalla.fixture";

/**
 * 08e T3 (frontend): la alerta al entrar (§5.1), la pestaña «Por cerrar» (§5.2), los diálogos de cerrar, reprogramar y deshacer (§5.3, §5.4)
 * y la Conciliación de lectura. Lógica pura y render estático con el ejemplo de la ficha (261101, 261102, C-000052; `k' = nov-2026`), sin red.
 */

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const noop = () => {};
const HOY = "2026-12-04";
const RESUMEN: ResumenLlegadasApi = { estado: "ok", k_prima: "2026-11", periodo_actual: "2026-12", llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 };
const datos = llegadasEjemplo();
const RAIZ = path.resolve(__dirname, "..");
const fuente = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("R-21 · la alerta al entrar", () => {
  it("empieza con la frase de Javier, literal, y dice 3 llegadas, 850 u, diciembre 2026 y noviembre 2026", () => {
    const v = vistaAvisoLlegadas(RESUMEN);
    expect(v.tipo).toBe("aviso");
    if (v.tipo !== "aviso") return;
    expect(v.titulo).toBe("Tienes paquetes con fecha de llegada previa al periodo actual sin confirmar.");
    expect(TITULO_ALERTA_LLEGADAS).toBe(v.titulo);
    expect(v.detalle).toBe(
      "3 llegadas con ingreso anterior a diciembre 2026 (2 embarques y 1 compra sin embarque · 850 u). El stock está cargado hasta noviembre 2026: ciérralas si ya llegaron (no mueve stock) o reprográmalas si no.",
    );
    expect(v.enlace).toBe("/compras/agrupadores?pestana=por-cerrar");
  });

  it("con una sola llegada habla en singular; con solo embarques no nombra compras", () => {
    const v = vistaAvisoLlegadas({ ...RESUMEN, llegadas: 1, embarques: 1, compras: 0, unidades: 250, unidades_posibles: 0 });
    expect(v.tipo === "aviso" && v.detalle).toBe("1 llegada con ingreso anterior a diciembre 2026 (1 embarque · 250 u). El stock está cargado hasta noviembre 2026: ciérrala si ya llegó (no mueve stock) o reprográmala si no.");
    expect(desgloseLlegadas({ embarques: 0, compras: 2 })).toBe("2 compras sin embarque");
  });

  it("con 0 vencidos, con no_disponible o si la lectura falló no pinta nada", () => {
    expect(vistaAvisoLlegadas({ ...RESUMEN, llegadas: 0, embarques: 0, compras: 0, unidades: 0, unidades_posibles: 0 }).tipo).toBe("nada");
    expect(vistaAvisoLlegadas({ estado: "no_disponible" }).tipo).toBe("nada");
    expect(vistaAvisoLlegadas(null).tipo).toBe("nada");
    expect(html(createElement(AvisoLlegadasVencidasVista, { resumen: { estado: "no_disponible" } }))).toBe("");
  });

  it("R-1: el periodo lo pone k', no el calendario (con noviembre sin publicar dice «anterior a noviembre 2026»)", () => {
    const v = vistaAvisoLlegadas({ ...RESUMEN, k_prima: "2026-10", periodo_actual: "2026-11", llegadas: 2, embarques: 1, compras: 1, unidades: 450, unidades_posibles: 0 });
    expect(v.tipo === "aviso" && v.detalle).toContain("anterior a noviembre 2026");
    expect(v.tipo === "aviso" && v.detalle).toContain("cargado hasta octubre 2026");
    expect(mesEnPalabras("2026-09")).toBe("setiembre 2026");
  });

  it("se monta solo para admin y planner: en Inicio, Huecos, Flujo mensual, Compras y Viajes y embarques", () => {
    expect(puedeCerrarLlegadas("admin")).toBe(true);
    expect(puedeCerrarLlegadas("planner")).toBe(true);
    expect(puedeCerrarLlegadas("comprador")).toBe(false);
    // M16 (ficha 16 §4.2): en Inicio va dentro de la franja de pendientes, con la misma condición.
    expect(sinComentarios(fuente("src/components/inicio/franja-pendientes.tsx"))).toMatch(/puedeCerrarLlegadas\(rol\) && <AvisoLlegadasVencidas \/>/);
    for (const f of ["src/app/(app)/compras/huecos-panel.tsx", "src/app/(app)/compras/flujo/flujo-panel.tsx", "src/app/(app)/compras/registro/registro-panel.tsx"]) expect(sinComentarios(fuente(f)), f).toContain("<AvisoLlegadasVencidas />");
    const agr = sinComentarios(fuente("src/app/(app)/compras/agrupadores/agrupadores-panel.tsx"));
    expect(agr).toContain("<AvisoLlegadasVencidasVista");
    expect(agr).toContain('onRevisar={() => cambiarPestana("por-cerrar")}');
  });

  it("el conteo de la pestaña sale del resumen («Por cerrar (3)»); sin resumen, solo la etiqueta", () => {
    expect(conteoPorCerrar(RESUMEN)).toBe(3);
    expect(conteoPorCerrar({ estado: "no_disponible" })).toBeNull();
    expect(etiquetaPestana("por-cerrar", 3)).toBe("Por cerrar (3)");
    expect(etiquetaPestana("por-cerrar", null)).toBe("Por cerrar");
    expect(etiquetaPestana("embarques", 3)).toBe("Embarques");
  });

  it("QA 08e: el comprador (sin resumen) toma el «(n)» del total de la lista GET /api/compras/llegadas", () => {
    expect(conteoPorCerrarDeLista(datos)).toBe(3);
    // Manda `totales_todos` (todo «Por cerrar»), no `totales` (que con `?solo=mios` serían solo los suyos).
    if (datos.estado === "ok") expect(conteoPorCerrarDeLista({ ...datos, totales: { llegadas: 1, embarques: 1, compras: 0, unidades: 300, unidades_posibles: 0 } })).toBe(3);
    expect(conteoPorCerrarDeLista({ estado: "sin_mes" })).toBeNull();
    expect(conteoPorCerrarDeLista(null)).toBeNull();
    const agr = sinComentarios(fuente("src/app/(app)/compras/agrupadores/agrupadores-panel.tsx"));
    expect(agr).toContain("useLlegadas(!puedeCerrarLlegadas(rol))");
    expect(agr).toContain("conteoPorCerrarDeLista(llegadasComprador.datos)");
    // La misma lectura alimenta la pestaña: no se pide dos veces.
    expect(agr).toContain("lectura={puedeCerrarLlegadas(rol) ? null : llegadasComprador}");
  });
});

describe("pestaña «Por cerrar» (§5.2): pestaña, URL, filtros y cabecera", () => {
  it("va después de Embarques, no aplica el viaje activo y guarda el chip de tipo en la URL", () => {
    expect(PESTANAS).toEqual(["embarques", "por-cerrar", "viajes", "sin-agrupador", "importar"]);
    expect(aplicaViajeActivo("por-cerrar")).toBe(false);
    expect(aplicaViajeActivo("importar")).toBe(false);
    expect(aplicaViajeActivo("embarques")).toBe(true);
    const p = { ...PARAMETROS_AGRUPADORES_VACIOS, pestana: "por-cerrar" as const, llegada: "compras" as const };
    const q = consultaAgrupadores(p);
    expect(q).toBe("pestana=por-cerrar&llegada=compras");
    expect(leerParametrosAgrupadores((k) => new URLSearchParams(q).get(k))).toEqual(p);
    expect(leerParametrosAgrupadores((k) => new URLSearchParams("llegada=zzz").get(k)).llegada).toBe("todas");
    expect(RUTA_POR_CERRAR).toBe(`/compras/agrupadores?${consultaAgrupadores({ ...PARAMETROS_AGRUPADORES_VACIOS, pestana: "por-cerrar" })}`);
  });

  it("R-2: grupos por embarque y por compra sin embarque, nunca por línea; los totales son los de la alerta", () => {
    expect(datos.grupos.map((g) => g.rotulo)).toEqual(["Embarque 261102", "Compra C-000052 · OC 4512", "Embarque 261101"]);
    expect(totalesDe(datos.grupos)).toEqual({ llegadas: 3, embarques: 2, compras: 1, unidades: 850, unidades_posibles: 0 });
    expect(datos.grupos.every((g) => g.tipo === "embarque" || g.tipo === "compra")).toBe(true);
  });

  it("cabecera: stock cargado, periodo actual, llegadas y unidades, y dónde las sigue esperando el flujo", () => {
    expect(cabeceraPorCerrar("2026-11", "2026-12", totalesDe(datos.grupos))).toEqual({
      stock: "nov-2026",
      actual: "dic-2026",
      cifra: "3 llegadas · 850 u",
      espera: "Todo esto el flujo lo sigue esperando en dic-2026.",
    });
    expect(cabeceraPorCerrar("2026-11", "2026-12", totalesDe([])).cifra).toBeNull();
  });

  it("chips: Todas · Mis embarques (responsable efectivo; las compras sueltas se siguen viendo) · Embarques · Compras sin embarque", () => {
    const c1 = PERFIL_AGR.c1;
    expect(filtrarLlegadas(datos.grupos, "todas", false, c1)).toHaveLength(3);
    expect(filtrarLlegadas(datos.grupos, "embarques", false, c1).map((g) => g.rotulo)).toEqual(["Embarque 261102", "Embarque 261101"]);
    expect(filtrarLlegadas(datos.grupos, "compras", false, c1).map((g) => g.rotulo)).toEqual(["Compra C-000052 · OC 4512"]);
    // QA 08e: el comprador que abre en «Mis embarques» no pierde de vista las compras sin embarque (no tienen responsable).
    expect(filtrarLlegadas(datos.grupos, "todas", true, c1).map((g) => g.rotulo)).toEqual(["Compra C-000052 · OC 4512", "Embarque 261101"]);
    expect(filtrarLlegadas(datos.grupos, "compras", true, c1).map((g) => g.rotulo)).toEqual(["Compra C-000052 · OC 4512"]);
    expect(filtrarLlegadas(datos.grupos, "embarques", true, c1).map((g) => g.rotulo)).toEqual(["Embarque 261101"]);
    expect(conteosLlegada(datos.grupos, false, c1)).toEqual({ todas: 3, embarques: 2, compras: 1 });
    expect(conteosLlegada(datos.grupos, true, c1)).toEqual({ todas: 2, embarques: 1, compras: 1 });
    // El comprador responsable de alguno abre en «Mis embarques»; el planner, en «Todas».
    expect(hayLlegadasMias(datos.grupos, datos.vacios, c1)).toBe(true);
    expect(mioEfectivo(null, "comprador", true)).toBe(true);
    expect(mioEfectivo(null, "planner", hayLlegadasMias(datos.grupos, datos.vacios, PERFIL_AGR.pl))).toBe(false);
  });

  it("embarques vacíos: fuera con «Compras sin embarque», solo los propios con «Mis embarques»", () => {
    expect(filtrarVacios(datos.vacios, "todas", false, PERFIL_AGR.c1)).toHaveLength(1);
    expect(filtrarVacios(datos.vacios, "compras", false, PERFIL_AGR.c1)).toHaveLength(0);
    expect(filtrarVacios(datos.vacios, "todas", true, PERFIL_AGR.c1)).toHaveLength(0);
    expect(tituloVacios(12, "2026-12")).toBe("12 embarques con fecha anterior a dic-2026 y sin nada por ingresar");
  });

  it("las dos notas explícitas: cerrar no mueve stock; reprogramar mueve lo pendiente", () => {
    expect(notaCerrar("2026-11")).toBe("Cerrar no mueve stock: ya está en el stock cargado hasta nov-2026.");
    expect(NOTA_REPROGRAMAR).toBe("Reprogramar mueve lo pendiente al mes que elijas.");
    expect(sinComentarios(fuente("src/components/compras/agrupadores/panel-por-cerrar.tsx"))).toContain("{notaCerrar(datos.k_prima)}");
  });

  it("textos de lo que no se cierra, de los meses y de los avisos", () => {
    expect(textoNoVencido({ mes: "2027-01", unidades: 200, posibles: 0, paquetes: ["T2"] })).toBe("T2 llega ene-2027: no se cierra");
    expect(textoNoVencido({ mes: "2027-01", unidades: 200, posibles: 0, paquetes: [] })).toBe("200 u llegan ene-2027: no se cierran");
    expect(listaMeses(["2026-11", "2026-10", "2026-11"])).toBe("oct-2026 y nov-2026");
    expect(listaMeses(["2026-09", "2026-10", "2026-11"])).toBe("set-2026, oct-2026 y nov-2026");
    expect(avisosLlegada(grupo261102())).toHaveLength(1);
    // I2: un borrador asignado no se cierra y, mientras siga en el embarque, este no pasa a Recibido.
    expect(avisosLlegada(grupo261101())).toEqual(["1 compra sin OC emitida: no se cierra y, mientras siga en el embarque, este no pasa a Recibido (desestimarla la libera)."]);
    expect(avisosLlegada({ estimado: false, desalineadas: 0, borradores_excluidos: 2 })).toEqual(["2 compras sin OC emitida: no se cierran y, mientras sigan en el embarque, este no pasa a Recibido (desestimarlas las libera)."]);
  });

  it("08f §2 cumplido: la tarjeta «Sin embarque» dice cuántas compras tienen ingreso vencido (el número de la API, no las unidades)", () => {
    // 3 compras sin asignar y 450 u (300 de meses ≤ k'), pero solo 1 compra con vencido pendiente: manda el número de la API.
    const s = { por_ingresar: 450, compras: 3, por_mes: [{ mes: "2026-10", unidades: 200 }, { mes: "2026-11", unidades: 100 }, { mes: "2026-12", unidades: 150 }], compras_vencidas: 1, unidades_vencidas: 300 };
    expect(textoVencidoSinEmbarque(s)).toBe("1 compra con ingreso vencido · Por cerrar");
    expect(textoVencidoSinEmbarque({ ...s, compras_vencidas: 2 })).toBe("2 compras con ingreso vencido · Por cerrar");
    expect(textoVencidoSinEmbarque({ compras_vencidas: 0 })).toBeNull();
    expect(textoVencidoSinEmbarque(null)).toBeNull();
    const tarjeta = html(createElement(TarjetaSinEmbarque, { sinEmbarque: s, href: "/x", porCerrar: { texto: textoVencidoSinEmbarque(s) ?? "", href: "/por-cerrar" } }));
    expect(tarjeta).toContain("1 compra con ingreso vencido · Por cerrar");
    expect(sinComentarios(fuente("src/components/compras/agrupadores/panel-embarques.tsx"))).toContain("textoVencidoSinEmbarque(sinEmbarque)");
  });
});

describe("cerrar: selección, cuerpos y vista previa (§5.3)", () => {
  it("cada grupo manda su revisión; un paquete, la del embarque; un vacío, la suya", () => {
    expect(grupoCerrarDe(grupo261101())).toEqual({ tipo: "embarque", embarque_id: ID_LLEGADAS.e261101, revision: 4 });
    expect(grupoCerrarDe(grupoC52())).toEqual({ tipo: "compra", compra_id: ID_LLEGADAS.c52, revision: 3 });
    expect(grupoCerrarPaquete(grupo261101(), ID_LLEGADAS.t1)).toEqual({ tipo: "paquete", paquete_id: ID_LLEGADAS.t1, revision_embarque: 4 });
    expect(grupoCerrarVacio(vacio260301())).toEqual({ tipo: "embarque", embarque_id: ID_LLEGADAS.e260301, revision: 1 });
    expect(cuerpoCerrar([grupoCerrarDe(grupoC52())], "2026-11", "  ")).toEqual({ grupos: [{ tipo: "compra", compra_id: ID_LLEGADAS.c52, revision: 3 }], k_prima: "2026-11" });
    expect(cuerpoCerrar([grupoCerrarDe(grupoC52())], "2026-11", " Llegó ").nota).toBe("Llegó");
  });

  it("«Cerrar seleccionados (3 · 850 u)», hasta 50 por vez; lo que ya no está en la lista no cuenta", () => {
    let sel = new Set<string>();
    for (const g of datos.grupos) sel = alternar(sel, claveGrupo(g), true);
    sel = alternar(sel, "embarque:otro", true);
    const r = resumenSeleccion(datos.grupos, sel);
    expect([r.n, r.unidades, r.excede]).toEqual([3, 850, false]);
    expect(textoCerrarSeleccionados(r.n, r.unidades)).toBe("Cerrar seleccionados (3 · 850 u)");
    const muchos: GrupoLlegadaApi[] = Array.from({ length: 51 }, (_, i) => ({ ...grupoC52(), id: `c${i}` }));
    expect(resumenSeleccion(muchos, new Set(muchos.map(claveGrupo))).excede).toBe(true);
    expect(alternar(sel, claveGrupo(grupoC52()), false).has(claveGrupo(grupoC52()))).toBe(false);
  });

  it("la vista previa en bloque dice «No mueve stock», cómo queda cada embarque y lo que no se cierra", () => {
    const v = vistaCerrarBloque();
    expect(tituloVistaCerrar(v)).toBe("Cerrar 3 llegadas · 850 u, a tu nombre.");
    expect(textoNoMueveStock(v)).toBe("estas unidades ya están en el stock cargado (oct-2026 y nov-2026). Solo dejan de contarse como por recibir y el flujo deja de esperarlas en dic-2026.");
    expect(v.grupos.map(lineaVistaCerrar)).toEqual([
      "Embarque 261102 · 250 u (estimado) · pasa a Recibido",
      "Embarque 261101 · 300 u · sigue En tránsito (T2, 200 u, llega en ene-2027 y no se cierra)",
      "Compra C-000052 · OC 4512 · 300 u",
    ]);
    expect(textoCierreHecho(v)).toContain("Cerrado sin mover stock: 3 llegadas · 850 u, a tu nombre. El flujo deja de esperarlas en dic-2026.");
  });

  it("R-7: cerrar un paquete sin ingreso propio avisa que queda fijado con la fecha que ya tenía", () => {
    const v = vistaCerrarT1();
    expect(tituloVistaCerrar(v)).toBe("Cerrar Paquete T1 de 261101 · 100 u, a tu nombre.");
    expect(textoFijaPaquete(v.grupos[0])).toBe("Paquete T1 de 261101 queda con ingreso propio el 20-nov-26 (el que ya tenía), para que reprogramar el resto del embarque no lo mueva.");
  });

  it("embarques vacíos: «Marcar como recibidos», sin unidades", () => {
    const v = { ...vistaCerrarT1(), unidades: 0, grupos: [{ ...vistaCerrarT1().grupos[0], tipo: "embarque" as const, rotulo: "Embarque 260301", unidades: 0, estado_embarque_despues: "recibido" as const, fija_paquete: null }] };
    expect(tituloVistaCerrar(v)).toBe("Marcar como recibido Embarque 260301, a tu nombre.");
    expect(textoNoMueveStock(v)).toContain("solo pasan a Recibido");
  });

  it("el diálogo muestra la vista previa, la nota opcional y «Cerrar sin mover stock»", () => {
    const h = html(createElement(DialogoCerrarLlegadas, { grupos: [], vista: vistaCerrarBloque(), onCerrado: noop, onCerrar: noop, onDatosCambiaron: noop, onRecargar: noop }));
    for (const t of ["Cerrar 3 llegadas · 850 u, a tu nombre.", "<strong>No mueve stock</strong>", "pasa a Recibido", "sigue En tránsito (T2, 200 u, llega en ene-2027 y no se cierra)", "Nota (opcional)", "Cerrar sin mover stock", "1 compra sin OC emitida", "Si algo no llegó, cancela y reprográmalo antes"]) expect(h, t).toContain(t);
    const t1 = html(createElement(DialogoCerrarLlegadas, { grupos: [], vista: vistaCerrarT1(), onCerrado: noop, onCerrar: noop, onDatosCambiaron: noop, onRecargar: noop }));
    expect(t1).toContain("queda con ingreso propio el 20-nov-26");
  });

  it("I2: un embarque que no pasa a Recibido por sus borradores lo dice en la vista previa", () => {
    const base = vistaCerrarBloque();
    const aviso = "El embarque sigue planificado porque tiene la compra borrador C-000099: confírmala o quítala del embarque para que pase a Recibido.";
    const v = { ...base, grupos: [{ ...base.grupos[0], borradores_excluidos: 1, estado_embarque_despues: null, aviso_estado: aviso }] };
    expect(lineaVistaCerrar(v.grupos[0])).toBe("Embarque 261102 · 250 u (estimado) · sigue Planificado");
    const h = html(createElement(DialogoCerrarLlegadas, { grupos: [], vista: v, onCerrado: noop, onCerrar: noop, onDatosCambiaron: noop, onRecargar: noop }));
    expect(h).toContain(`Embarque 261102: ${aviso}`);
  });
});

describe("reprogramar (§5.3)", () => {
  const plan = (meses: PlanFechasApi["meses"]): PlanFechasApi => ({ huella_plan: "x".repeat(32), movimientos: [], avisos: [], meses, cambios: [], reprograma: true }) as unknown as PlanFechasApi;

  it("el selector no ofrece días anteriores al 1 del periodo actual; una compra, meses desde dic-2026 (y no antes de la compra)", () => {
    expect(primerDiaPeriodo("2026-12")).toBe("2026-12-01");
    expect(mesesParaReprogramar("2026-12", "2026-09", 3)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(mesesParaReprogramar("2026-12", "2027-02", 2)).toEqual(["2027-02", "2027-03"]);
  });

  it("el cuerpo exige fecha o mes posterior a k', causa y motivo; si no, dice qué falta", () => {
    const e = objetivoDeGrupo(grupo261101());
    const ok = { fecha: "2026-12-05", periodo: "", motivo: " El proveedor se retrasó ", causa: "produccion" as const };
    expect(cuerpoReprogramar(e, ok, "2026-11").cuerpo).toEqual({ tipo: "embarque", embarque_id: ID_LLEGADAS.e261101, revision: 4, fecha_ingreso_stock: "2026-12-05", motivo: "El proveedor se retrasó", causa: "produccion", k_prima: "2026-11" });
    expect(cuerpoReprogramar(e, { ...ok, fecha: "2026-11-28" }, "2026-11")).toEqual({ cuerpo: null, pista: "La fecha nueva debe ser del 01-dic-26 en adelante." });
    expect(cuerpoReprogramar(e, { ...ok, causa: null }, "2026-11").pista).toBe("Elige la causa.");
    expect(cuerpoReprogramar(e, { ...ok, motivo: "  " }, "2026-11").pista).toBe("Escribe el motivo.");
    const c = objetivoDeGrupo(grupoC52());
    expect(cuerpoReprogramar(c, { ...ok, periodo: "2027-02" }, "2026-11").cuerpo).toEqual({ tipo: "compra", compra_id: ID_LLEGADAS.c52, revision: 3, periodo: "2027-02", motivo: "El proveedor se retrasó", causa: "produccion", k_prima: "2026-11" });
    expect(cuerpoReprogramar(c, { ...ok, periodo: "2026-11" }, "2026-11").pista).toBe("El mes nuevo debe ser dic-2026 o posterior.");
    const g = grupo261101();
    const t1 = g.paquetes[1];
    if (!t1.paquete) throw new Error("T1 sin paquete");
    const p = objetivoDePaquete(g, { ...t1, paquete: t1.paquete });
    expect(cuerpoReprogramar(p, ok, "2026-11").cuerpo).toMatchObject({ tipo: "paquete", paquete_id: ID_LLEGADAS.t1, revision_embarque: 4, fecha_ingreso_stock: "2026-12-05" });
  });

  it("la vista previa: «Embarque 261101 · 300 u de nov-2026 → dic-2026. T2 no cambia.» y, en una compra, el texto del servidor", () => {
    const e = objetivoDeGrupo(grupo261101());
    expect(textoVistaReprogramar(e, plan([{ de: "2026-11", a: "2026-12", unidades: 300 }]))).toBe("Embarque 261101 · 300 u de nov-2026 → dic-2026. T2 no cambia.");
    expect(textoVistaReprogramar(e, plan([]))).toContain("no cambia el mes");
    const vc: VistaReprogramarCompraApi = { huella_plan: "y".repeat(32), desde: ["2026-10", "2026-11"], hacia: "2027-02", unidades: 300, avisos: [], texto: "C-000052 · oct-2026 y nov-2026 → feb-2027 · 300 u" };
    expect(esVistaCompra(vc)).toBe(true);
    expect(esVistaCompra(plan([]))).toBe(false);
    expect(textoVistaReprogramar(objetivoDeGrupo(grupoC52()), vc)).toBe("C-000052 · oct-2026 y nov-2026 → feb-2027 · 300 u");
    expect(textoReprogramado("Embarque 261101", { tipo: "embarque", objeto_id: "x", desde: ["2026-11"], hacia: "2026-12", unidades: 300 })).toBe("Embarque 261101: 300 u de nov-2026 pasan a dic-2026. El flujo las espera ahí.");
  });

  it("el diálogo pide el nuevo ingreso al stock desde el 1-dic (embarque) o el nuevo mes de llegada (compra), con causa y motivo", () => {
    const e = html(createElement(DialogoReprogramarLlegada, { objetivo: objetivoDeGrupo(grupo261101()), kPrima: "2026-11", onReprogramado: noop, onCerrar: noop, onDatosCambiaron: noop, onRecargar: noop }));
    for (const t of ["Reprogramar · Embarque 261101", "Nuevo ingreso al stock *", 'min="2026-12-01"', "Causa *", "Motivo *", "Ver vista previa", "Reprogramar mueve lo pendiente al mes que elijas.", "El Ingreso CD no cambia"]) expect(e, t).toContain(t);
    expect(e).toMatch(/<button[^>]*disabled[^>]*>Reprogramar<\/button>/);
    const c = html(createElement(DialogoReprogramarLlegada, { objetivo: objetivoDeGrupo(grupoC52()), kPrima: "2026-11", onReprogramado: noop, onCerrar: noop, onDatosCambiaron: noop, onRecargar: noop }));
    expect(c).toContain("Nuevo mes de llegada *");
    expect(c).toMatch(/<option value="2026-12"[^>]*>dic-2026<\/option>/);
    expect(c).not.toContain('value="2026-11"');
  });
});

describe("cerradas recientemente y deshacer (§5.4)", () => {
  it("cada cierre dice cuándo, quién, qué, unidades, el k' y la nota; uno deshecho dice por quién y por qué", () => {
    expect(textoCierre(cierreVigente())).toEqual({ cuando: "04-dic-26 10:00", quien: "Planner P", que: "Embarque 261090", cifra: "120 u · stock de nov-2026", nota: "Llegó completo", deshecho: null });
    expect(textoCierre(cierreDeshecho()).deshecho).toBe("Deshecho por Planner P el 05-dic-26: No había llegado");
  });

  it("deshacer confirma qué se borra y cómo vuelve el embarque", () => {
    expect(textoConfirmarDeshacer(cierreVigente(), "2026-12")).toBe("Se borran las 120 u cerradas de Embarque 261090; vuelven a esperarse en dic-2026 y el embarque vuelve a Planificado.");
    const vacio = { ...cierreVigente(), unidades: 0 };
    expect(textoConfirmarDeshacer(vacio, "2026-12")).toBe("Embarque 261090 no tenía nada por ingresar: el embarque vuelve a Planificado.");
  });

  it("solo admin y planner ven «Deshacer»; el diálogo pide motivo y confirma en rojo", () => {
    const planner = html(createElement(ListaCierres, { cierres: [cierreVigente(), cierreDeshecho()], puedeDeshacer: true, onDeshacer: noop }));
    expect(planner.match(/>Deshacer</g)).toHaveLength(1);
    expect(planner).toContain("Deshecho por Planner P el 05-dic-26: No había llegado");
    expect(planner).toContain("Nota: Llegó completo");
    const comprador = html(createElement(ListaCierres, { cierres: [cierreVigente()], puedeDeshacer: false, onDeshacer: noop }));
    expect(comprador).not.toContain(">Deshacer<");
    expect(html(createElement(ListaCierres, { cierres: [], puedeDeshacer: true, onDeshacer: noop }))).toContain("No hay cierres en los últimos 60 días.");
    // QA 08e: si la API recortó la lista (`cierres_truncado`), se avisa; si no, nada.
    expect(planner).not.toContain("data-cierres-truncados");
    const recortada = html(createElement(ListaCierres, { cierres: [cierreVigente()], truncado: true, puedeDeshacer: true, onDeshacer: noop }));
    expect(recortada).toContain(`Se muestran los ${MAX_CIERRES_RECIENTES} cierres más recientes.`);
    expect(textoCierresTruncados()).toBe("Se muestran los 1000 cierres más recientes.");
    expect(cierresTruncados({ cierres_truncado: true })).toBe(true);
    expect(cierresTruncados(datos.estado === "ok" ? datos : null)).toBe(false);
    expect(sinComentarios(fuente("src/components/compras/agrupadores/panel-por-cerrar.tsx"))).toContain("truncado={cierresTruncados(datos)}");
    const d = html(createElement(DialogoDeshacerCierre, { cierre: cierreVigente(), periodoActual: "2026-12", onDeshecho: noop, onCerrar: noop, onRecargar: noop }));
    for (const t of ["Deshacer el cierre · Embarque 261090", "Se borran las 120 u cerradas", "Motivo *"]) expect(d, t).toContain(t);
    expect(d).toMatch(/<button[^>]*disabled[^>]*>Deshacer el cierre<\/button>/);
  });
});

describe("08e en el detalle de la compra (§5.5, decisión 253)", () => {
  it("«Confirmar ingreso» solo ofrece meses posteriores a k'; una entrega de un mes cargado dice cómo se cierra", () => {
    expect(minimoIngreso("2026-09-10", "2026-11")).toBe("2026-12");
    expect(minimoIngreso("2027-01-05", "2026-11")).toBe("2027-01");
    expect(minimoIngreso("2026-09-10", null)).toBe("2026-09");
    expect(mesesParaIngreso({ fechaCompra: "2026-09-10", hoyMes: "2026-12", kPrima: "2026-11" })[0]).toBe("2026-12");
    expect(mesPorDefectoIngreso({ entrega: { periodo: "2026-10", sugerencia: null }, fechaCompra: "2026-09-10", hoyMes: "2026-12", kPrima: "2026-11" })).toBe("2026-12");
    expect(textoEntregaVencidaCerrada(true)).toBe("Vencida · se cierra con su embarque");
    expect(textoEntregaVencidaCerrada(false)).toBe("Vencida · se cierra con su compra");
    const d = sinComentarios(fuente("src/components/compras/detalle-compra.tsx"));
    expect(d).toContain('r.origen === "cierre" ? (');
    expect(d).toContain("Deshacer desde Por cerrar");
    expect(sinComentarios(fuente("src/app/(app)/compras/registro/registro-panel.tsx"))).toContain("kPrima={datosFlujo?.k_prima ?? null}");
  });
});

describe("errores de la API", () => {
  it("los datos que cambiaron recargan solos; los que piden mirar la lista ofrecen «Recargar»; el resto se muestra", () => {
    for (const c of ["periodo_cambio", "plan_cambio", "compra_cambio", "agrupador_cambio"]) expect(reaccionError(c), c).toBe("recargar");
    for (const c of ["sin_vencido", "no_vencida", "ya_revertido", "recepcion_de_cierre", "entrega_con_cierre", "mes_cerrado_usar_cierre", "conflicto_reintentar"]) expect(reaccionError(c), c).toBe("ofrecer");
    for (const c of ["sigue_vencida", "llegada_antes_de_compra", null]) expect(reaccionError(c), String(c)).toBe("mostrar");
    // B1: corregida la fecha de la compra en Registro, «Recargar» trae la llegada ya cerrable.
    for (const c of ["fecha_compra_posterior", "recepcion_antes_de_compra"]) expect(reaccionError(c), c).toBe("ofrecer");
  });
});

describe("B1: una llegada con compra de fecha posterior al mes en que llegó no se cierra desde «Por cerrar»", () => {
  const TEXTO = "La compra C-000031 tiene fecha 01-dic-2026, posterior al mes en que llegó (nov-2026): corrige la fecha de compra (Registro › compra › Editar cabecera) y vuelve a cerrar.";
  const bloqueo = (id: string, numero: string) => ({ motivo: "fecha_compra_posterior" as const, texto: TEXTO, compras: [{ id, numero, fecha_compra: "2026-12-01", mes_llegada: "2026-11" }] });
  const bloqueado = (): GrupoLlegadaApi => {
    const g = grupo261101();
    return { ...g, bloqueo_cierre: bloqueo(ID_LLEGADAS.c31, "C-000031"), paquetes: g.paquetes.map((p) => ({ ...p, bloqueo_cierre: bloqueo(ID_LLEGADAS.c31, "C-000031") })) };
  };

  it("el embarque: el aviso con el enlace a la compra en vez de [Cerrar] y de la casilla; Reprogramar sigue (también por paquete)", () => {
    const g = bloqueado();
    if (g.tipo !== "embarque") throw new Error("embarque");
    const h = html(createElement(PieEmbarque, { g, puedeCerrar: true, marcado: false, onMarcar: noop, abierto: true, onAbrir: noop, ocupado: false, pidiendo: null, onCerrar: noop, onReprogramar: noop }));
    expect(h).toContain(TEXTO);
    expect(h).toContain(`href="/compras/registro?mio=0&amp;compra=${ID_LLEGADAS.c31}&amp;viaje=todos"`);
    expect(h).toContain("Abrir C-000031");
    expect(h).not.toContain(">Cerrar<");
    expect(h).not.toContain("Cerrar paquete");
    expect(h).not.toContain('type="checkbox"');
    expect(h).toContain(">Reprogramar<");
    expect(h).toContain("Reprogramar paquete");
  });

  it("la compra sin embarque: igual (aviso, enlace, Reprogramar; sin Cerrar ni casilla)", () => {
    const c = html(createElement(TarjetaCompraLlegada, { g: { ...grupoC52(), bloqueo_cierre: bloqueo(ID_LLEGADAS.c52, "C-000052") }, puedeCerrar: true, marcado: true, onMarcar: noop, ocupado: false, cerrando: false, onCerrar: noop, onReprogramar: noop }));
    expect(c).toContain("Abrir C-000052");
    expect(c).toContain("Registro › compra › Editar cabecera");
    expect(c).not.toContain(">Cerrar<");
    expect(c).not.toContain('type="checkbox"');
    expect(c).toContain(">Reprogramar<");
  });

  it("un grupo bloqueado no entra en «Cerrar seleccionados» aunque siguiera marcado de antes", () => {
    const grupos = [bloqueado(), grupo261102(), grupoC52()];
    const r = resumenSeleccion(grupos, new Set(grupos.map(claveGrupo)));
    expect([r.n, r.unidades]).toEqual([2, 550]);
    expect(r.grupos.map((g) => g.id)).toEqual([ID_LLEGADAS.e261102, ID_LLEGADAS.c52]);
  });
});

describe("render de «Por cerrar» por rol", () => {
  const pie = (g = grupo261101(), puedeCerrar = true, abierto = false) =>
    html(createElement(PieEmbarque, { g, puedeCerrar, marcado: false, onMarcar: noop, abierto, onAbrir: noop, ocupado: false, pidiendo: null, onCerrar: noop, onReprogramar: noop }));

  it("la tarjeta de 08f tal cual, con un pie: «Vencido: 300 u», lo que no se cierra, la casilla y [Cerrar] [Reprogramar]", () => {
    const g = grupo261101();
    const h = html(createElement(TarjetaEmbarque, { embarque: g.embarque, href: "/e", hoy: HOY, pie: createElement(PieEmbarque, { g, puedeCerrar: true, marcado: false, onMarcar: noop, abierto: false, onAbrir: noop, ocupado: false, pidiendo: null, onCerrar: noop, onReprogramar: noop }) }));
    for (const t of ["261101 · Nov-26 · Proveedor Norte", "Ingreso vencido", "Por ingresar", "Vencido: <span", "300 u", "T2 llega ene-2027: no se cierra", ">Cerrar<", ">Reprogramar<", "Ver paquetes", 'aria-label="Marcar Embarque 261101 para cerrar en bloque"']) expect(h, t).toContain(t);
    // El pie queda por encima del enlace que cubre la tarjeta y no hay botones de paquete en el pie (solo en el despliegue).
    expect(h).toContain("relative z-10");
    expect(h).not.toContain("Cerrar paquete");
  });

  it("el despliegue muestra cada paquete con su ingreso, «Sin paquete: 200 u», las compras con OC (no líneas) y las acciones por paquete", () => {
    const h = pie(grupo261101(), true, true);
    for (const t of ["Sin paquete: <span", "200 u", "Paquete T1 · Bolsos: <span", "nov-2026 · 100 u · sigue al embarque", "C-000031 · OC 4501 · Proveedor Norte · 100 u", "Cerrar paquete", "Reprogramar paquete"]) expect(h, t).toContain(t);
    expect(h.match(/Cerrar paquete/g)).toHaveLength(1);
  });

  it("el comprador ve la pestaña y reprograma, pero no cierra: sin casillas ni «Cerrar»", () => {
    const h = pie(grupo261101(), false, true);
    expect(h).not.toContain(">Cerrar<");
    expect(h).not.toContain("Cerrar paquete");
    expect(h).not.toContain('type="checkbox"');
    expect(h).toContain(">Reprogramar<");
    expect(h).toContain("Reprogramar paquete");
    const c = html(createElement(TarjetaCompraLlegada, { g: grupoC52(), puedeCerrar: false, marcado: false, onMarcar: noop, ocupado: false, cerrando: false, onCerrar: noop, onReprogramar: noop }));
    expect(c).not.toContain(">Cerrar<");
    expect(c).toContain(">Reprogramar<");
  });

  it("una compra sin embarque: «Compra C-000052 · OC 4512 · Taller Lima Centro · sin embarque · oct-2026 y nov-2026 · 300 u»", () => {
    const c = html(createElement(TarjetaCompraLlegada, { g: grupoC52(), puedeCerrar: true, marcado: true, onMarcar: noop, ocupado: false, cerrando: false, onCerrar: noop, onReprogramar: noop }));
    for (const t of ["Compra C-000052 · OC 4512", "Taller Lima Centro · sin embarque · oct-2026 y nov-2026 · 300 u · 2 líneas", "Ingreso vencido", "Vencido: <span", ">Cerrar<", ">Reprogramar<", "checked", `href="/compras/registro?compra=${ID_LLEGADAS.c52}"`]) expect(c, t).toContain(t);
  });

  it("los embarques vacíos llevan casilla para marcarlos como recibidos", () => {
    const h = html(createElement(ListaVacios, { vacios: [vacio260301()], seleccion: new Set<string>(), onMarcar: noop }));
    expect(h).toContain("Embarque 260301");
    expect(h).toContain("mar-2026");
    expect(h).toContain('aria-label="Marcar Embarque 260301 como recibido"');
  });
});

describe("08f §2: la insignia «Ingreso vencido» enlaza a «Por cerrar», sin enlaces anidados", () => {
  const sinAnidar = (h: string) => {
    let abiertos = 0;
    for (const m of h.matchAll(/<(\/?)a[\s>]/g)) {
      abiertos += m[1] === "/" ? -1 : 1;
      if (abiertos > 1) return false;
    }
    return abiertos === 0;
  };

  it("con `hrefVencido`, la insignia es un enlace a la pestaña; sin él (o si no está vencido), no", () => {
    const e = grupo261101().embarque;
    const h = html(createElement(TarjetaEmbarque, { embarque: e, href: "/e", hoy: HOY, hrefVencido: RUTA_POR_CERRAR }));
    const enlace = /<a [^>]*data-enlace-por-cerrar=""[^>]*>/.exec(h)?.[0] ?? "";
    expect(enlace).toContain('href="/compras/agrupadores?pestana=por-cerrar"');
    expect(sinAnidar(h)).toBe(true);
    expect(html(createElement(TarjetaEmbarque, { embarque: e, href: "/e", hoy: HOY }))).not.toContain("data-enlace-por-cerrar");
    const noVencido = { ...e, ingreso: { ...e.ingreso, estado: "ingreso_pendiente" as const } };
    expect(html(createElement(TarjetaEmbarque, { embarque: noVencido, href: "/e", hoy: HOY, hrefVencido: RUTA_POR_CERRAR }))).not.toContain("data-enlace-por-cerrar");
  });

  it("la lista de Embarques pasa el enlace a cada tarjeta y a «Sin embarque»", () => {
    const sinEmb = { por_ingresar: 300, compras: 1, por_mes: [{ mes: "2026-10", unidades: 300 }], compras_vencidas: 1, unidades_vencidas: 300 };
    const h = html(createElement(ListaTarjetas, { embarques: [grupo261101().embarque], enlace: () => "/e", sinEmbarque: sinEmb, hrefSinEmbarque: "/s", vacio: { titulo: "x" }, hoy: HOY, hrefVencido: RUTA_POR_CERRAR, porCerrarSinEmbarque: { texto: "300 u con ingreso vencido · Por cerrar", href: RUTA_POR_CERRAR } }));
    expect(h.match(/data-enlace-por-cerrar/g)).toHaveLength(2);
    expect(h).toContain("300 u con ingreso vencido · Por cerrar");
    expect(sinAnidar(h)).toBe(true);
    expect(sinAnidar(html(createElement(TarjetaSinEmbarque, { sinEmbarque: sinEmb, href: "/s", porCerrar: { texto: "x", href: "/p" } })))).toBe(true);
    expect(sinComentarios(fuente("src/components/compras/agrupadores/panel-embarques.tsx"))).toContain("hrefVencido={hrefPorCerrar}");
  });
});

describe("estructura (patrones del frontend y 390 px)", () => {
  const panel = sinComentarios(fuente("src/components/compras/agrupadores/panel-por-cerrar.tsx"));

  it("datos solo por /api con los hooks de `use-llegadas`, cerrar y deshacer ocultos al comprador con `puedeCerrarLlegadas`", () => {
    const hook = sinComentarios(fuente("src/lib/compras/agrupadores/use-llegadas.ts"));
    for (const r of ["/api/compras/llegadas", "/api/compras/llegadas/resumen", "/api/compras/llegadas/cerrar", "/api/compras/llegadas/reprogramar", "/deshacer", "?previsualizar=1"]) expect(hook, r).toContain(r);
    expect(hook).not.toMatch(/supabase|\bfetch\(/);
    expect(panel).toContain("const puedeCerrar = puedeCerrarLlegadas(rol)");
    expect(panel).toMatch(/\{puedeCerrar && sel\.n > 0 && \(/);
    expect(panel).toMatch(/\{puedeCerrar && vacios\.length > 0 && \(/);
    expect(panel).toContain("puedeDeshacer={puedeCerrar}");
  });

  it("confirmar exige la vista previa y manda su huella; los errores van con Alert", () => {
    const cerrar = sinComentarios(fuente("src/components/compras/agrupadores/dialogo-cerrar-llegadas.tsx"));
    expect(cerrar).toContain("huella_plan: vista.huella_plan");
    expect(cerrar).toContain("disabled={accion.ocupado || enviado}");
    expect(cerrar).toContain("<Alert");
    const rep = sinComentarios(fuente("src/components/compras/agrupadores/dialogo-reprogramar-llegada.tsx"));
    expect(rep).toContain("huella_plan: vigente.huella_plan");
    // UX 7b: sin vista previa vigente, «Reprogramar» la calcula primero; confirmar sigue exigiéndola.
    expect(rep).toContain("if (cuerpo === null || vigente === null) return;");
    expect(rep).toContain("onClick={() => void (vigente === null ? previsualizar() : confirmar())} disabled={accion.ocupado}");
    expect(panel).toContain("previsualizarCierre(cuerpoCerrar(gs, datos.k_prima))");
    expect(panel).toContain("<Alert");
  });

  it("sin scroll horizontal a 390 px: una columna en el celular, textos que parten y filas que envuelven", () => {
    expect(panel).toContain('className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3"');
    expect(panel).not.toMatch(/whitespace-nowrap|min-w-\[|w-\[\d{3,}px\]/);
    expect(panel.match(/flex flex-wrap/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    expect(panel).toContain("break-words");
    for (const f of ["dialogo-cerrar-llegadas", "dialogo-reprogramar-llegada", "dialogo-deshacer-cierre"]) expect(sinComentarios(fuente(`src/components/compras/agrupadores/${f}.tsx`)), f).not.toMatch(/whitespace-nowrap/);
  });
});

describe("§5.5 · cómo se ve un cierre en el detalle del embarque y en el historial de la compra (QA 08e)", () => {
  const props = { opciones: null, viajes: [], asignables: [], perfilId: "p-1", codigosEmbarque: [], codigosPaquete: [], hrefViaje: (x: string) => `/v/${x}`, onRecargar: noop, onMensaje: noop };
  const cierre: CierreDetalleApi = { at: "2026-12-04T15:30:00.000Z", por: { perfil_id: null, nombre: "P" } };

  it("el rótulo: «Cerrado sin mover stock el 04-dic-26 (P)», con la fecha en Lima y siempre con año (UX 7)", () => {
    expect(textoEmbarqueCerrado(cierre, HOY)).toBe("Cerrado sin mover stock el 04-dic-26 (P)");
    // 04:00 UTC del 5 sigue siendo el 4 en Lima.
    expect(textoEmbarqueCerrado({ at: "2026-12-05T04:00:00.000Z", por: { nombre: "P" } }, HOY)).toBe("Cerrado sin mover stock el 04-dic-26 (P)");
    expect(textoEmbarqueCerrado({ at: "2025-11-20T15:00:00.000Z", por: { nombre: null } }, HOY)).toBe("Cerrado sin mover stock el 20-nov-25 (sin nombre)");
    expect(TEXTO_PAQUETE_CERRADO).toBe("Cerrado sin mover stock");
  });

  it("un embarque Recibido por un cierre dice «Recibido · Cerrado sin mover stock el …» y su paquete cerrado lleva la insignia", () => {
    const base = embarqueDetalleApi261101();
    const [t1, t2] = base.paquetes;
    const e: EmbarqueDetalleApi = { ...base, estado: "recibido", cierre, paquetes: [{ ...t1, cierre: { ...cierre, quedan_posibles: 0 } }, { ...t2, cierre: null }] };
    const h = html(createElement(DetalleEmbarque, { ...props, embarque: e, rol: "planner" }));
    expect(h).toContain("data-embarque-cerrado");
    expect(h).toMatch(/<strong>Recibido<\/strong> · Cerrado sin mover stock el \d{2}-dic-\d{2} \(P\)/);
    expect(h.match(/data-paquete-cerrado/g)).toHaveLength(1);
  });

  it("sin cierre (o sin el dato en la respuesta) no hay rótulos; un cierre en un embarque que no está Recibido tampoco lo pinta", () => {
    const sinDato = html(createElement(DetalleEmbarque, { ...props, embarque: embarqueDetalleApi261101(), rol: "planner" }));
    expect(sinDato).not.toContain("Cerrado sin mover stock");
    const conCierre: EmbarqueDetalleApi = { ...embarqueDetalleApi261101(), cierre };
    const enTransito = html(createElement(DetalleEmbarque, { ...props, embarque: conCierre, rol: "planner" }));
    expect(enTransito).not.toContain("data-embarque-cerrado");
  });

  it("el historial de la compra muestra la causa de «reprogramar_suelta»", () => {
    expect(textoCausaEvento({ causa: "produccion" })).toBe("causa: El proveedor no terminó a tiempo");
    expect(textoCausaEvento({ causa: null })).toBeNull();
    const c = compraApiC12Parcial();
    const ev = {
      id: "00000000-0000-4000-8000-00000000e001",
      linea_id: null,
      accion: "reprogramar_suelta" as const,
      antes: null,
      despues: null,
      motivo: "El taller se atrasó",
      resumen: "oct-2026 y nov-2026 → feb-2027 (300 u)",
      causa: "produccion" as const,
      usuario_nombre: "Planner P",
      created_at: "2026-12-04T15:30:00.000Z",
    };
    const h = html(createElement(DetalleCompra, { compra: { ...c, historial: [...c.historial, ev] }, puedeEscribir: true, onConfirmarIngreso: noop, onQuitarIngreso: noop, onCancelar: noop }));
    expect(h).toContain("oct-2026 y nov-2026 → feb-2027 (300 u)");
    expect(h).toContain("motivo: El taller se atrasó · causa: El proveedor no terminó a tiempo");
  });
});
