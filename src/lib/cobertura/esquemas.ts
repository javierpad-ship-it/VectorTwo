import { z } from "zod";

/**
 * Esquemas de M16 (ficha 16 §3.2). `GET /api/cobertura` no recibe parámetros: el servidor manda las dos series de llegadas y el navegador elige
 * (§5.4); un parámetro cualquiera da `400`. El esquema de los parámetros (`POST /api/cobertura/parametros`) es de la T3.
 */
export const coberturaQuerySchema = z.strictObject(
  {},
  {
    error: (iss: { code?: string; keys?: string[] }) =>
      iss.code === "unrecognized_keys" ? `Esta consulta no recibe parámetros (llegó: ${(iss.keys ?? []).join(", ").slice(0, 80)}).` : undefined,
  }
);
export type CoberturaQuery = z.infer<typeof coberturaQuerySchema>;
