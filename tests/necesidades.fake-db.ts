/**
 * Base falsa en memoria para las rutas de Necesidades de compra (ficha 08l, §2.3 y §3), sin red ni datos reales.
 *
 * Imita lo que usa `src/lib/necesidades/consultas.ts`:
 *   - `from("necesidades_parametros").select(...).order("version", { ascending: false }).limit(n)`;
 *   - las escrituras directas (`insert`, `update`, `upsert`, `delete`) LANZAN: la tabla es de solo inserción y solo escribe la función;
 *   - `rpc("guardar_parametros_necesidades", …)` con un ESPEJO de la función de la 0061 (§2.3): versión base vieja → `parametros_cambiaron` con la
 *     vigente; mismos valores → `sin_cambios`; si no, inserta `vigente + 1` con el actor recibido. Con la 0063 (08l2): `fin_verano`,
 *     `fin_invierno` y `objetivo_fuera` ausentes se toman de la vigente (`coalesce`) y entran en la comparación.
 *
 * Anota las tablas leídas y las llamadas a funciones. Cualquier otra tabla o función lanza (Necesidades no lee nada más directo).
 */

export type Fila = Record<string, unknown>;
type ErrorFalso = { code: string; message: string; details: null; hint: null };

export const PERFILES = {
  admin: { id: "00000000-0000-4000-8000-00000000f0a1", email: "a@example.invalid", nombre: "Admin A", rol: "admin", activo: true },
  planner: { id: "00000000-0000-4000-8000-00000000f0a2", email: "p@example.invalid", nombre: "Planner P", rol: "planner", activo: true },
  gerente: { id: "00000000-0000-4000-8000-00000000f0a3", email: "g@example.invalid", nombre: "Gerente G", rol: "gerente_compras", activo: true },
  comprador: { id: "00000000-0000-4000-8000-00000000f0a4", email: "c@example.invalid", nombre: "Comprador C", rol: "comprador", activo: true },
};

export const SEMILLA: Fila = {
  id: "00000000-0000-4000-8000-00000000f101",
  version: 1,
  objetivo: 6,
  reposicion: 3,
  desde_offset: 1,
  hasta_offset: 7,
  lead_meses: 2,
  base_venta: "decidido_o_propuesto",
  fin_verano: 4,
  fin_invierno: 9,
  objetivo_fuera: 5,
  nota: null,
  perfil_id: null,
  usuario_nombre: "Sistema",
  created_at: "2026-12-16T10:00:00.000000+00:00",
};

export const bd = {
  parametros: [] as Fila[],
  leidas: [] as string[],
  rpcs: [] as { nombre: string; args: Record<string, unknown> }[],
  falloLectura: null as ErrorFalso | null,
};

export function reiniciarBd(): void {
  bd.parametros = [{ ...SEMILLA }];
  bd.leidas = [];
  bd.rpcs = [];
  bd.falloLectura = null;
}

const prohibida = (que: string) => () => {
  throw new Error(`escritura directa prohibida en necesidades_parametros: ${que}`);
};

const vigente = (): Fila | null => [...bd.parametros].sort((a, b) => Number(b.version) - Number(a.version))[0] ?? null;
const r1 = (x: unknown) => Math.round(Number(x) * 10) / 10;

function guardar(args: Record<string, unknown>): { data: unknown; error: null } {
  const vig = vigente();
  if (!vig || args.p_base_version !== vig.version) return { data: { ok: false, motivo: "parametros_cambiaron", version: vig?.version ?? null }, error: null };
  const p = args.p_parametros as Fila;
  const actor = args.p_actor as Fila;
  const finVerano = p.fin_verano ?? vig.fin_verano;
  const finInvierno = p.fin_invierno ?? vig.fin_invierno;
  const objetivoFuera = r1(p.objetivo_fuera ?? vig.objetivo_fuera);
  const iguales =
    finVerano === vig.fin_verano &&
    finInvierno === vig.fin_invierno &&
    objetivoFuera === Number(vig.objetivo_fuera) &&
    r1(p.objetivo) === Number(vig.objetivo) &&
    r1(p.reposicion) === Number(vig.reposicion) &&
    p.desde_offset === vig.desde_offset &&
    p.hasta_offset === vig.hasta_offset &&
    p.lead_meses === vig.lead_meses &&
    p.base_venta === vig.base_venta;
  if (iguales) return { data: { ok: true, accion: "sin_cambios", vigente: vig }, error: null };
  const nueva: Fila = {
    id: `00000000-0000-4000-8000-${String(900000000000 + bd.parametros.length).padStart(12, "0")}`,
    version: Number(vig.version) + 1,
    objetivo: r1(p.objetivo),
    reposicion: r1(p.reposicion),
    desde_offset: p.desde_offset,
    hasta_offset: p.hasta_offset,
    lead_meses: p.lead_meses,
    base_venta: p.base_venta,
    fin_verano: finVerano,
    fin_invierno: finInvierno,
    objetivo_fuera: objetivoFuera,
    nota: typeof p.nota === "string" && p.nota.trim() !== "" ? p.nota.trim() : null,
    perfil_id: actor.perfil_id ?? null,
    usuario_nombre: actor.usuario_nombre,
    created_at: `2026-12-16T11:${String(bd.parametros.length).padStart(2, "0")}:00.000000+00:00`,
  };
  bd.parametros.push(nueva);
  return { data: { ok: true, accion: "guardada", vigente: nueva }, error: null };
}

/** El cliente falso (la forma mínima que usan las consultas de Necesidades). */
export function clienteFalso() {
  return {
    from(tabla: string) {
      if (tabla !== "necesidades_parametros") throw new Error(`tabla no esperada: ${tabla}`);
      bd.leidas.push(tabla);
      let filas = [...bd.parametros];
      const q = {
        select: () => q,
        order: (columna: string, o: { ascending?: boolean } = {}) => {
          const signo = o.ascending === false ? -1 : 1;
          filas = filas.sort((a, b) => signo * (Number(a[columna]) - Number(b[columna])));
          return q;
        },
        limit: async (n: number) => (bd.falloLectura ? { data: null, error: bd.falloLectura } : { data: filas.slice(0, n), error: null }),
        insert: prohibida("insert"),
        update: prohibida("update"),
        upsert: prohibida("upsert"),
        delete: prohibida("delete"),
      };
      return q;
    },
    async rpc(nombre: string, args: Record<string, unknown>) {
      bd.rpcs.push({ nombre, args });
      if (nombre !== "guardar_parametros_necesidades") throw new Error(`función no esperada: ${nombre}`);
      return guardar(args);
    },
  };
}
