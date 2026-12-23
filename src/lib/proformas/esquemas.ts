import { z } from "zod";

/** `GET /api/compras/proformas` (08q §4.1) no recibe parámetros: manda todas las líneas y el navegador filtra. Uno cualquiera da `400`. */
export const proformasQuerySchema = z.strictObject(
  {},
  {
    error: (iss: { code?: string; keys?: string[] }) =>
      iss.code === "unrecognized_keys" ? `Esta consulta no recibe parámetros (llegó: ${(iss.keys ?? []).join(", ").slice(0, 80)}).` : undefined,
  }
);
