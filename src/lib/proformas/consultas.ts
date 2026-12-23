import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { leerTodo } from "@/lib/arbol/consultas";
import type { CompraLeida, DatosProformas, EntregaLeida, FotoLeida, LineaLeida, MarcaAgrupacionLeida, ProveedorLeido, ViajeLeido } from "./armar";

/**
 * Lecturas de Proformas (08q §3; solo servidor y SOLO lectura, R-21). Cada una pide sus columnas por nombre —nunca `*`: la respuesta no puede
 * arrastrar notas, contactos, identificación ni formas de pago— y va con `leerTodo` y orden estable: ya hay más de 1 000 líneas y PostgREST corta en
 * 1 000. Nada se filtra con `in`: se lee la tabla completa por páginas, así que ninguna lista de ids viaja en la URL.
 */

type Db = SupabaseClient<Database>;
type Resultado<T> = { data: T; error: null } | { data: null; error: PostgrestError };

export type BaseProformas = Pick<DatosProformas, "compras" | "lineas">;
export type DetalleProformas = Omit<DatosProformas, keyof BaseProformas>;

/** Compras no canceladas y líneas activas (también las de compras canceladas: las descarta `lineasQueEntran`). */
export async function leerBaseProformas(db: Db): Promise<Resultado<BaseProformas>> {
  const [compras, lineas] = await Promise.all([
    leerTodo<CompraLeida>((d, h) =>
      db
        .from("compras")
        .select("id, numero, numero_oc, referencia, fecha_compra, estado, etapa, confirmada_at, origen, moneda, proveedor_id, viaje_id")
        .neq("estado", "cancelada")
        .order("id")
        .range(d, h)
    ),
    leerTodo<LineaLeida>((d, h) =>
      db
        .from("compra_lineas")
        .select(
          "id, compra_id, tipo, genero_mundo_linea_id, equivalencia_id, marca_id, agrupacion_marca_id, tallas, unidades, unidades_canceladas, costo_unitario, descripcion, modelo"
        )
        .eq("activo", true)
        .order("id")
        .range(d, h)
    ),
  ]);
  const fallo = compras.error ?? lineas.error;
  if (fallo) return { data: null, error: fallo };
  return { data: { compras: compras.data, lineas: lineas.data }, error: null };
}

/** Lo que cuelga de las compras ya leídas. Va DESPUÉS de la base: así todo proveedor y viaje al que apunta una compra ya existe al leerlo. */
export async function leerDetalleProformas(db: Db): Promise<Resultado<DetalleProformas>> {
  const [entregas, fotos, proveedores, viajes, marcas] = await Promise.all([
    leerTodo<EntregaLeida>((d, h) => db.from("compra_linea_entregas").select("id, linea_id, periodo, unidades").eq("activo", true).order("id").range(d, h)),
    leerTodo<FotoLeida>((d, h) => db.from("compra_linea_fotos").select("id, linea_id, created_at").eq("activo", true).order("id").range(d, h)),
    leerTodo<ProveedorLeido>((d, h) => db.from("proveedores").select("id, nombre, pais").order("id").range(d, h)),
    leerTodo<ViajeLeido>((d, h) => db.from("compra_viajes").select("id, codigo, nombre").order("id").range(d, h)),
    leerTodo<MarcaAgrupacionLeida>((d, h) => db.from("marcas").select("id, agrupacion_marca_id").order("id").range(d, h)),
  ]);
  const fallo = entregas.error ?? fotos.error ?? proveedores.error ?? viajes.error ?? marcas.error;
  if (fallo) return { data: null, error: fallo };
  return { data: { entregas: entregas.data, fotos: fotos.data, proveedores: proveedores.data, viajes: viajes.data, marcas: marcas.data }, error: null };
}
