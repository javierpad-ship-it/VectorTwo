import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import nextConfig from "../next.config";
import { PERMISSIONS_POLICY, cabecerasDeSeguridad, construirCsp, cspSoloObservar, origenDeSupabase } from "@/lib/seguridad/cabeceras";

const SUPABASE = "https://tzjsxzmsvvhxyiooihyq.supabase.co";
const prod = { isDev: false, supabaseUrl: SUPABASE };
const dev = { isDev: true, supabaseUrl: SUPABASE };

const directivas = (csp: string) => new Map(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)] as const));
const cabecera = (lista: { key: string; value: string }[], nombre: string) => lista.find((c) => c.key === nombre)?.value;

describe("construirCsp (etapa 1: sin nonce)", () => {
  it("producción: directivas esperadas y sin unsafe-eval", () => {
    const d = directivas(construirCsp(prod));
    expect(d.get("default-src")).toEqual(["'self'"]);
    expect(d.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d.get("script-src-attr")).toEqual(["'none'"]);
    expect(d.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d.get("img-src")).toEqual(["'self'", "data:", "blob:", SUPABASE]);
    expect(d.get("font-src")).toEqual(["'self'"]);
    expect(d.get("connect-src")).toEqual(["'self'", SUPABASE]);
    expect(d.get("object-src")).toEqual(["'none'"]);
    expect(d.get("base-uri")).toEqual(["'self'"]);
    expect(d.get("form-action")).toEqual(["'self'"]);
    expect(d.get("frame-ancestors")).toEqual(["'none'"]);
    expect(d.get("frame-src")).toEqual(["'none'"]);
    expect(d.get("manifest-src")).toEqual(["'self'"]);
    expect(d.get("worker-src")).toEqual(["'self'"]);
    expect(construirCsp(prod)).not.toContain("unsafe-eval");
    expect(construirCsp(prod)).not.toContain("ws:");
  });

  it("desarrollo: unsafe-eval y websocket local para HMR; el resto igual", () => {
    const d = directivas(construirCsp(dev));
    expect(d.get("script-src")).toEqual(["'self'", "'unsafe-inline'", "'unsafe-eval'"]);
    expect(d.get("script-src-attr")).toEqual(["'none'"]);
    expect(d.get("connect-src")).toEqual(["'self'", SUPABASE, "ws://localhost:*", "ws://127.0.0.1:*"]);
  });

  it("ninguna directiva se repite (el navegador ignora la segunda en silencio)", () => {
    for (const o of [prod, dev]) {
      const nombres = construirCsp(o).split("; ").map((x) => x.split(" ")[0]);
      expect(new Set(nombres).size).toBe(nombres.length);
    }
  });

  it("ninguna fuente comodín ni esquema abierto (*, https:, http:) en ninguna directiva", () => {
    for (const o of [prod, dev]) {
      for (const [nombre, fuentes] of directivas(construirCsp(o))) {
        for (const f of fuentes) expect(["*", "https:", "http:", "'unsafe-hashes'"], `${nombre}: ${f}`).not.toContain(f);
      }
    }
  });

  it("no usa upgrade-insecure-requests ni report-uri/report-to (nada sale a terceros)", () => {
    for (const o of [prod, dev]) {
      const csp = construirCsp(o);
      expect(csp).not.toContain("upgrade-insecure-requests");
      expect(csp).not.toMatch(/report-(?:uri|to)/);
    }
  });

  it("connect-src toma solo el ORIGEN de NEXT_PUBLIC_SUPABASE_URL (ruta y barra final fuera)", () => {
    expect(directivas(construirCsp({ isDev: false, supabaseUrl: `${SUPABASE}/rest/v1/` })).get("connect-src")).toEqual(["'self'", SUPABASE]);
  });

  it("img-src admite el origen de Supabase (foto grande por URL firmada) y sin URL queda como antes", () => {
    expect(directivas(construirCsp({ isDev: false, supabaseUrl: `${SUPABASE}/storage/v1/` })).get("img-src")).toEqual(["'self'", "data:", "blob:", SUPABASE]);
    expect(directivas(construirCsp({ isDev: false, supabaseUrl: undefined })).get("img-src")).toEqual(["'self'", "data:", "blob:"]);
    expect(directivas(construirCsp(dev)).get("img-src")).toEqual(["'self'", "data:", "blob:", SUPABASE]);
  });

  it("la URL ficticia de la CI es válida; una ausente o inválida deja connect-src en 'self' sin romper", () => {
    expect(directivas(construirCsp({ isDev: false, supabaseUrl: "https://ci-ficticio.supabase.invalid" })).get("connect-src")).toEqual([
      "'self'",
      "https://ci-ficticio.supabase.invalid",
    ]);
    for (const malo of [undefined, "", "no es una url", "javascript:alert(1)", "ftp://x.test"]) {
      expect(directivas(construirCsp({ isDev: false, supabaseUrl: malo })).get("connect-src"), String(malo)).toEqual(["'self'"]);
    }
  });

  it("origenDeSupabase", () => {
    expect(origenDeSupabase(SUPABASE)).toBe(SUPABASE);
    expect(origenDeSupabase("http://localhost:54321")).toBe("http://localhost:54321");
    expect(origenDeSupabase("x")).toBeNull();
  });

  it("es una sola línea sin saltos ni espacios dobles (cabecera HTTP válida)", () => {
    expect(construirCsp(dev)).not.toMatch(/[\n\r]|\s{2,}/);
  });
});

describe("cabecerasDeSeguridad", () => {
  const lista = cabecerasDeSeguridad(prod);

  it("conserva las cuatro de siempre y HSTS sin preload", () => {
    expect(cabecera(lista, "X-Frame-Options")).toBe("DENY");
    expect(cabecera(lista, "X-Content-Type-Options")).toBe("nosniff");
    expect(cabecera(lista, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(cabecera(lista, "Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
    expect(cabecera(lista, "Strict-Transport-Security")).not.toContain("preload");
  });

  it("añade COOP, CORP y X-Permitted-Cross-Domain-Policies; no añade COEP", () => {
    expect(cabecera(lista, "Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(cabecera(lista, "Cross-Origin-Resource-Policy")).toBe("same-origin");
    expect(cabecera(lista, "X-Permitted-Cross-Domain-Policies")).toBe("none");
    expect(cabecera(lista, "Cross-Origin-Embedder-Policy")).toBeUndefined();
  });

  it("Permissions-Policy: sin interest-cohort y con las funciones nuevas cerradas", () => {
    const pp = cabecera(lista, "Permissions-Policy");
    expect(pp).toBe(PERMISSIONS_POLICY);
    expect(pp).not.toContain("interest-cohort");
    for (const f of ["camera=(self)", "microphone=()", "geolocation=()", "payment=()", "usb=()", "serial=()", "accelerometer=()", "gyroscope=()", "magnetometer=()", "midi=()", "display-capture=()", "fullscreen=(self)"]) {
      expect(pp, f).toContain(f);
    }
  });

  it("SEG 1 (R2): por defecto la CSP completa va APLICADA, incluye frame-ancestors 'none' y no hay Report-Only", () => {
    expect(cabecera(lista, "Content-Security-Policy")).toBe(construirCsp(prod));
    expect(cabecera(lista, "Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(cabecera(lista, "Content-Security-Policy-Report-Only")).toBeUndefined();
    expect(cabecerasDeSeguridad({ ...prod, soloObservar: false })).toEqual(lista);
  });

  it("SEG 1 (R2): con soloObservar vuelve exactamente lo de antes (frame-ancestors aplicada y la completa en Report-Only)", () => {
    const observar = cabecerasDeSeguridad({ ...prod, soloObservar: true });
    expect(cabecera(observar, "Content-Security-Policy")).toBe("frame-ancestors 'none'");
    expect(cabecera(observar, "Content-Security-Policy-Report-Only")).toBe(construirCsp(prod));
    // El resto de las cabeceras no cambia con el interruptor.
    const sinCsp = (l: { key: string }[]) => l.filter((c) => !c.key.startsWith("Content-Security-Policy"));
    expect(sinCsp(observar)).toEqual(sinCsp(lista));
  });

  it("SEG 1 (R2): el interruptor solo se enciende con el valor exacto \"1\"", () => {
    expect(cspSoloObservar("1")).toBe(true);
    for (const v of [undefined, "", "0", "true", "si", "SI", " 1", "1 ", "yes"]) expect(cspSoloObservar(v), String(v)).toBe(false);
  });

  it("SEG 1 (R13): X-Robots-Tag noindex, nofollow en toda respuesta, con y sin el interruptor", () => {
    expect(cabecera(lista, "X-Robots-Tag")).toBe("noindex, nofollow");
    expect(cabecera(cabecerasDeSeguridad({ ...prod, soloObservar: true }), "X-Robots-Tag")).toBe("noindex, nofollow");
    expect(cabecera(cabecerasDeSeguridad(dev), "X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("ninguna clave se repite (Next se queda con la última y se perdería una en silencio)", () => {
    for (const l of [lista, cabecerasDeSeguridad({ ...prod, soloObservar: true })]) {
      const claves = l.map((c) => c.key.toLowerCase());
      expect(new Set(claves).size).toBe(claves.length);
    }
  });
});

describe("next.config.ts", () => {
  const original = process.env.CSP_SOLO_OBSERVAR;
  const reglasCon = async (valor: string | undefined) => {
    if (valor === undefined) delete process.env.CSP_SOLO_OBSERVAR;
    else process.env.CSP_SOLO_OBSERVAR = valor;
    try {
      return await nextConfig.headers!();
    } finally {
      if (original === undefined) delete process.env.CSP_SOLO_OBSERVAR;
      else process.env.CSP_SOLO_OBSERVAR = original;
    }
  };

  it("aplica las cabeceras a /:path*, apaga x-powered-by y las toma de cabecerasDeSeguridad", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const reglas = await reglasCon(undefined);
    expect(reglas).toHaveLength(1);
    expect(reglas[0].source).toBe("/:path*");
    const claves = reglas[0].headers.map((h) => h.key);
    expect(claves).toEqual(expect.arrayContaining(["Content-Security-Policy", "Cross-Origin-Opener-Policy", "Permissions-Policy", "X-Robots-Tag"]));
    expect(claves).not.toContain("Content-Security-Policy-Report-Only");
  });

  it("SEG 1 (R2): solo CSP_SOLO_OBSERVAR=1 vuelve a Report-Only; true, si o vacío dejan la CSP aplicada", async () => {
    const tieneReportOnly = async (v: string | undefined) => (await reglasCon(v))[0].headers.some((h) => h.key === "Content-Security-Policy-Report-Only");
    expect(await tieneReportOnly("1")).toBe(true);
    for (const v of [undefined, "", "true", "si", "0"]) expect(await tieneReportOnly(v), String(v)).toBe(false);
  });

  it("SEG 1 (R2): next.config lee el interruptor con cspSoloObservar(process.env.CSP_SOLO_OBSERVAR) (no NEXT_PUBLIC_)", () => {
    const fuente = readFileSync(path.resolve(__dirname, "..", "next.config.ts"), "utf8");
    expect(fuente).toMatch(/soloObservar:\s*cspSoloObservar\(process\.env\.CSP_SOLO_OBSERVAR\)/);
    expect(fuente).not.toContain("NEXT_PUBLIC_CSP");
  });
});
