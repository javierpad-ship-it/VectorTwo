import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Pruebas estáticas del envío de correos (ficha 08h §12.4.2, R-43): leen el código como texto. La clave del proveedor y su URL viven en UN
 * archivo; la configuración no secreta, en otro; sin SDK nuevo; nada de la clave en el navegador; el correo y su cuerpo no van al registro.
 */

const RAIZ = path.resolve(__dirname, "..");
const SRC = path.join(RAIZ, "src");

function archivos(dir: string): string[] {
  const salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = path.join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...archivos(ruta));
    else if (/\.(ts|tsx)$/.test(ruta)) salida.push(ruta);
  }
  return salida;
}

const sinComentarios = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const leer = (f: string): string => sinComentarios(readFileSync(f, "utf8"));
const rel = (f: string): string => path.relative(RAIZ, f).split(path.sep).join("/");
const FUENTES = archivos(SRC);
const aislar = (re: RegExp, permitidos: string[]): string[] => FUENTES.filter((f) => re.test(leer(f)) && !permitidos.includes(rel(f))).map(rel);

describe("correo: la clave y el proveedor (R-43)", () => {
  it("solo transporte-resend.ts nombra RESEND_API_KEY y api.resend.com", () => {
    expect(aislar(/RESEND_API_KEY/, ["src/lib/correo/transporte-resend.ts"])).toEqual([]);
    expect(aislar(/resend\.com/i, ["src/lib/correo/transporte-resend.ts"])).toEqual([]);
    expect(leer(path.join(SRC, "lib/correo/transporte-resend.ts"))).toContain("RESEND_API_KEY");
  });

  it("solo configuracion.ts lee CORREO_ENVIO, CORREO_REMITENTE y URL_PUBLICA", () => {
    expect(aislar(/CORREO_ENVIO|CORREO_REMITENTE|URL_PUBLICA/, ["src/lib/correo/configuracion.ts"])).toEqual([]);
    const conf = leer(path.join(SRC, "lib/correo/configuracion.ts"));
    for (const v of ["CORREO_ENVIO", "CORREO_REMITENTE", "URL_PUBLICA"]) expect(conf).toContain(v);
  });

  it("sin SDK del proveedor (el transporte usa fetch) y sin variables NEXT_PUBLIC_ del correo", () => {
    expect(aislar(/from\s+["']resend["']|require\(["']resend["']\)|nodemailer/, [])).toEqual([]);
    const pkg = JSON.parse(readFileSync(path.join(RAIZ, "package.json"), "utf8")) as { dependencies: Record<string, string>; devDependencies?: Record<string, string> };
    expect([...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies ?? {})]).not.toEqual(expect.arrayContaining(["resend"]));
    expect(aislar(/NEXT_PUBLIC_[A-Z_]*(CORREO|RESEND|URL_PUBLICA)/, [])).toEqual([]);
    expect(readFileSync(path.join(RAIZ, ".env.local.example"), "utf8")).toMatch(/^RESEND_API_KEY=$/m);
  });

  it("los módulos con la clave o la configuración son solo de servidor y ningún componente de cliente los importa", () => {
    for (const f of ["src/lib/correo/transporte-resend.ts", "src/lib/correo/configuracion.ts"]) expect(readFileSync(path.join(RAIZ, f), "utf8"), f).toMatch(/^import "server-only";/);
    const clientes = FUENTES.filter((f) => /^\s*["']use client["']/.test(readFileSync(f, "utf8")));
    expect(clientes.filter((f) => /@\/lib\/correo\/(transporte-resend|configuracion)/.test(leer(f))).map(rel)).toEqual([]);
  });

  it("solo configuracion.ts crea el transporte de Resend; las rutas reciben el contexto, no la clave", () => {
    expect(aislar(/crearTransporteResend\(/, ["src/lib/correo/configuracion.ts", "src/lib/correo/transporte-resend.ts"])).toEqual([]);
    expect(aislar(/hayClaveResend\(/, ["src/lib/correo/configuracion.ts", "src/lib/correo/transporte-resend.ts"])).toEqual([]);
  });

  it("el cuerpo del correo y los correos de los destinatarios no van al registro del servidor", () => {
    const servicio = leer(path.join(SRC, "lib/compras/servicio.ts"));
    for (const l of servicio.split("\n").filter((x) => /console\.(log|warn|error|info)/.test(x))) expect(l, l).not.toMatch(/\.(html|texto|asunto|email|para|cc)\b|mensaje\b/);
  });
});
