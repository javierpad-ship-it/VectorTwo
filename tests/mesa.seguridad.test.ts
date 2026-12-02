import { describe, expect, it } from "vitest";
import { z } from "zod";

/** Auditoría 07j E1a M-3: una clave `__proto__` en los `z.record` del archivo del prototipo no contamina `Object.prototype`. */
describe("mesa · importador · __proto__ en registros", () => {
  it("z.record con __proto__ no cambia Object.prototype", () => {
    const ag = z.record(z.string().max(60), z.tuple([z.int(), z.int(), z.int()]));
    ag.safeParse(JSON.parse('{"__proto__":[1,2,3],"A":[1,2,3]}'));
    const libre = z.record(z.string().max(60), z.unknown());
    libre.safeParse(JSON.parse('{"__proto__":{"contaminado":1}}'));
    expect(({} as Record<string, unknown>).contaminado).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty("contaminado");
  });
});
