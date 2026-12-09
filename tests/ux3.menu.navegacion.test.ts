import { afterEach, describe, expect, it, vi } from "vitest";
import type { Rol } from "@/lib/auth/roles";
import { claveMenu, leerPlegado, type BloquePlegable } from "@/lib/nav";

/**
 * UX 3 · §5.3 «Al navegar (cambio de `pathname`, o de `pestana` en curvas)». Reproduce el hallazgo de QA del bloque A: plegar a mano
 * Planificación en `/planificacion/mesa` y pasar a la pestaña Láminas lo volvía a abrir, porque la clave de navegación llevaba `?pestana=` en
 * todas las pantallas.
 *
 * Sin DOM ni librerías nuevas: un arnés mínimo que imita a React lo justo para `useMenuPlegado` (estado y memo por posición, actualización durante
 * el render que obliga a repintar, efectos tras pintar cuando cambian sus dependencias y la foto de `useSyncExternalStore` del cliente).
 */
const r = vi.hoisted(() => ({
  ranuras: [] as unknown[],
  i: 0,
  sucio: false,
  pendientes: [] as { i: number; deps: unknown[] | undefined; f: () => void | (() => void) }[],
}));

vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  return {
    ...real,
    useState: (inicial: unknown) => {
      const i = r.i++;
      if (!(i in r.ranuras)) r.ranuras[i] = typeof inicial === "function" ? (inicial as () => unknown)() : inicial;
      const poner = (v: unknown) => {
        const nuevo = typeof v === "function" ? (v as (x: unknown) => unknown)(r.ranuras[i]) : v;
        if (!Object.is(nuevo, r.ranuras[i])) {
          r.ranuras[i] = nuevo;
          r.sucio = true;
        }
      };
      return [r.ranuras[i], poner];
    },
    useMemo: (f: () => unknown, deps: unknown[]) => {
      const i = r.i++;
      const previa = r.ranuras[i] as { deps: unknown[]; valor: unknown } | undefined;
      if (previa && deps.every((d, k) => Object.is(d, previa.deps[k]))) return previa.valor;
      const valor = f();
      r.ranuras[i] = { deps, valor };
      return valor;
    },
    useSyncExternalStore: (_suscribir: unknown, foto: () => unknown) => foto(),
    useEffect: (f: () => void | (() => void), deps?: unknown[]) => {
      const i = r.i++;
      const previas = r.ranuras[i] as unknown[] | undefined;
      if (!previas || !deps || deps.some((d, k) => !Object.is(d, previas[k]))) r.pendientes.push({ i, deps, f });
    },
  };
});

// El arnés hace de componente: se renombra para que la regla de hooks no lo confunda con una llamada fuera de un componente.
const { useMenuPlegado: pintarMenuPlegado } = await import("@/components/layout/menu-plegado");

type Vista = ReturnType<typeof pintarMenuPlegado>;

/** Monta el hook de un perfil y lo repinta con cada URL, como el sidebar (pathname, `?pestana=`, `?gm=`). */
function montar(rol: Rol, perfilId: string) {
  r.ranuras = [];
  let vista: Vista | null = null;
  let ultima: [string, string | null, boolean] = ["/", null, false];
  const pintar = (pathname: string, pestana: string | null = null, gm = false): Vista => {
    ultima = [pathname, pestana, gm];
    for (let vuelta = 0; vuelta < 20; vuelta++) {
      r.i = 0;
      r.sucio = false;
      r.pendientes = [];
      vista = pintarMenuPlegado(rol, perfilId, pathname, pestana, gm);
      if (r.sucio) continue; // actualización durante el render: React descarta este pintado y repinta
      if (r.pendientes.length === 0) return vista;
      for (const p of r.pendientes) {
        r.ranuras[p.i] = p.deps;
        p.f();
      }
    }
    throw new Error("el hook no se estabiliza");
  };
  return {
    pintar,
    /** Pulsar el título de un bloque y repintar en la misma URL. */
    alternar(bloque: BloquePlegable): Vista {
      vista!.alternar(bloque);
      return pintar(...ultima);
    },
    guardado: () => leerPlegado(datos.get(claveMenu(perfilId)) ?? null),
  };
}

const datos = new Map<string, string>();
vi.stubGlobal("window", {
  localStorage: {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
  },
});

afterEach(() => {
  datos.clear();
});

describe("§5.3: plegar a mano el bloque activo y cambiar de pestaña", () => {
  it("Mesa: plegar Planificación y pasar a la pestaña Láminas lo deja plegado (y guardado plegado)", () => {
    const m = montar("planner", "p-mesa");
    expect(m.pintar("/planificacion/mesa").abiertos.planificacion).toBe(true);
    expect(m.alternar("planificacion").abiertos.planificacion).toBe(false);
    expect(m.pintar("/planificacion/mesa", "laminas").abiertos.planificacion).toBe(false);
    expect(m.guardado().planificacion).toBe(false);
    expect(m.pintar("/planificacion/mesa", null).abiertos.planificacion).toBe(false);
  });

  it("Flujo: plegar Compras y pasar a Conciliación lo deja plegado", () => {
    const m = montar("comprador", "p-flujo");
    expect(m.pintar("/compras/flujo").abiertos.compras).toBe(true);
    expect(m.alternar("compras").abiertos.compras).toBe(false);
    expect(m.pintar("/compras/flujo", "conciliacion").abiertos.compras).toBe(false);
  });

  it("al llegar desde otro bloque, el bloque activo se abre aunque se hubiera plegado a mano (también con pestaña)", () => {
    const m = montar("admin", "p-otro");
    m.pintar("/planificacion/mesa");
    m.alternar("planificacion");
    expect(m.pintar("/compras").abiertos.planificacion).toBe(false);
    expect(m.pintar("/planificacion/mesa", "laminas").abiertos.planificacion).toBe(true);
    expect(m.guardado().planificacion).toBe(true);
  });

  it("curvas: cambiar de pestaña o abrir un detalle `gm` sí es navegar y vuelve a abrir Planificación", () => {
    const curvas = "/planificacion/curvas-estacionalidad";
    const m = montar("planner", "p-curvas");
    m.pintar(curvas);
    expect(m.alternar("planificacion").abiertos.planificacion).toBe(false);
    expect(m.pintar(curvas, "genero-mundo").abiertos.planificacion).toBe(true);
    expect(m.alternar("planificacion").abiertos.planificacion).toBe(false);
    expect(m.pintar(curvas, null, true).abiertos.planificacion).toBe(true);
  });
});
