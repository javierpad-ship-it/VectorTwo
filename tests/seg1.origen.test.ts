import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { hostDeOrigen, origenPermitido, rechazoPorOrigen, type DatosOrigen } from "@/lib/seguridad/origen";
import { origenPermitido as origenPermitidoDeFotos } from "@/lib/fotos/validar";

/**
 * SEG 1 (D-08, R3, decisión 509): matriz pura de `rechazoPorOrigen` y la estática del matcher de `src/proxy.ts`, que sigue excluyendo
 * `/api` (si el proxy corriera sobre `/api`, Next clonaría el cuerpo de cada petición antes de autenticar).
 */

const HOST = "vector2.up.railway.app";
const base: DatosOrigen = { secFetchSite: null, origin: null, host: HOST, forwardedHost: null };

describe("rechazoPorOrigen: Sec-Fetch-Site manda", () => {
  it("same-origin y none pasan (aunque el Origin no cuadre: la cabecera del navegador es la fuente)", () => {
    for (const s of ["same-origin", "none", "Same-Origin", " none "]) {
      expect(rechazoPorOrigen({ ...base, secFetchSite: s }), s).toBeNull();
      expect(rechazoPorOrigen({ ...base, secFetchSite: s, origin: `https://${HOST}` }), s).toBeNull();
    }
  });

  it("same-site, cross-site y cualquier otro valor se rechazan, también con un Origin propio", () => {
    for (const s of ["same-site", "cross-site", "otra-cosa", "same-origin, cross-site"]) {
      expect(rechazoPorOrigen({ ...base, secFetchSite: s }), s).toBe("origen_no_permitido");
      expect(rechazoPorOrigen({ ...base, secFetchSite: s, origin: `https://${HOST}` }), s).toBe("origen_no_permitido");
    }
  });
});

describe("rechazoPorOrigen: sin Sec-Fetch-Site, el Origin", () => {
  it("un Origin ajeno, mal formado o la cadena \"null\" se rechazan", () => {
    for (const o of ["https://otro.example", "null", "no es una url", `https://${HOST}.otro.example`, "https://otra-app.up.railway.app"]) {
      expect(rechazoPorOrigen({ ...base, origin: o }), o).toBe("origen_no_permitido");
    }
  });

  it("el Origin del propio host pasa, por host o por x-forwarded-host (el proxy de Railway, primer valor)", () => {
    expect(rechazoPorOrigen({ ...base, origin: `https://${HOST}` })).toBeNull();
    expect(rechazoPorOrigen({ ...base, host: "interno:8080", forwardedHost: HOST, origin: `https://${HOST}` })).toBeNull();
    expect(rechazoPorOrigen({ ...base, host: "interno:8080", forwardedHost: `${HOST}, otro.example`, origin: `https://${HOST}` })).toBeNull();
    expect(rechazoPorOrigen({ ...base, host: "interno:8080", forwardedHost: `otro.example, ${HOST}`, origin: `https://${HOST}` })).toBe("origen_no_permitido");
  });

  it("sin ninguna de las dos cabeceras pasa (curl, scripts, el chequeo de salud)", () => {
    expect(rechazoPorOrigen(base)).toBeNull();
    expect(rechazoPorOrigen({ ...base, secFetchSite: "", origin: "" })).toBeNull();
    expect(rechazoPorOrigen({ secFetchSite: null, origin: null, host: null, forwardedHost: null })).toBeNull();
  });
});

describe("origenPermitido (movida desde fotos) y hostDeOrigen", () => {
  it("fotos/validar reexporta la misma función (la subida de fotos la sigue usando con urlHost)", () => {
    expect(origenPermitidoDeFotos).toBe(origenPermitido);
    expect(origenPermitido({ origin: "http://localhost:3000", host: null, forwardedHost: null, urlHost: "localhost:3000" })).toBe(true);
    expect(origenPermitido({ origin: "http://localhost:3000", host: null, forwardedHost: null })).toBe(false);
  });

  it("hostDeOrigen solo da el host (para el log)", () => {
    expect(hostDeOrigen("https://otro.example/ruta?x=1")).toBe("otro.example");
    expect(hostDeOrigen("null")).toBeNull();
    expect(hostDeOrigen(null)).toBeNull();
  });
});

describe("estática: el matcher de src/proxy.ts sigue excluyendo /api", () => {
  const proxy = readFileSync(path.resolve(__dirname, "..", "src", "proxy.ts"), "utf8");
  const matcher = proxy.slice(proxy.indexOf("matcher"));

  it("conserva (?!api y no contiene /api/:path*", () => {
    expect(matcher).toContain("(?!api");
    expect(matcher).not.toContain("/api/:path*");
    expect(proxy).not.toContain("proxyClientMaxBodySize");
  });

  it("origen.ts es puro (sin server-only ni imports de la app)", () => {
    const origen = readFileSync(path.resolve(__dirname, "..", "src", "lib", "seguridad", "origen.ts"), "utf8");
    expect(origen).not.toMatch(/import\s+"server-only"/);
    expect(origen).not.toMatch(/^import /m);
  });
});
