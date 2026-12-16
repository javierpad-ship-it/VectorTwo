import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { ESTILO_DE_MARCADOR, idsDeMarcadores, MARCADORES, parchearLibro, parchearStylesXml, parchearWorkbookXml } from "@/lib/necesidades/excel-estilos";

/**
 * Ficha 08l, §4.7 (Q7): prueba de concepto del parche de estilos, en CI. SheetJS da a cada formato marcador su propio `xf`; el parche pone
 * Arial 10, la negrita y el amarillo como relleno 2, y `calcPr` después de `definedNames`. Lo que no tenga la forma esperada LANZA (y la
 * descarga sigue sin colores).
 */

function libroDePrueba(): ArrayBuffer {
  const ws = XLSX.utils.aoa_to_sheet([["Concepto", "ene"], ["Objetivo", 6], ["Ajuste", 0], ["Texto", "normal"]]);
  ws.A1.z = MARCADORES.negrita;
  ws.B1.z = MARCADORES.negrita;
  ws.B2.z = MARCADORES.amarilloDecimal;
  ws.B3.z = MARCADORES.amarilloEntero;
  ws.C3 = { t: "n", v: 12, f: "B2*2", z: MARCADORES.negrita };
  ws["!ref"] = "A1:C4";
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Resumen");
  wb.Workbook = { Names: [{ Name: "Objetivo", Ref: "Resumen!$B$2" }] };
  return XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
}

const leer = (bytes: Uint8Array | ArrayBuffer, ruta: string) => {
  const zip = XLSX.CFB.read(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { type: "array" });
  return new TextDecoder().decode(XLSX.CFB.find(zip, ruta).content);
};

describe("los marcadores", () => {
  it("son formatos personalizados distintos, y SheetJS les da un numFmt y un xf propios", () => {
    const codigos = Object.values(MARCADORES);
    expect(new Set(codigos).size).toBe(codigos.length);
    const styles = leer(libroDePrueba(), "/xl/styles.xml");
    const ids = idsDeMarcadores(styles);
    expect(ids.size).toBe(3);
    expect([...ids.values()]).toEqual(expect.arrayContaining([ESTILO_DE_MARCADOR[MARCADORES.negrita], ESTILO_DE_MARCADOR[MARCADORES.amarilloDecimal]]));
  });

  it("se ven como los formatos normales: «#,##0», «0.0» y el texto tal cual", () => {
    expect(XLSX.SSF.format(MARCADORES.negrita, 1234)).toBe("1,234");
    expect(XLSX.SSF.format(MARCADORES.negrita, "Concepto")).toBe("Concepto");
    expect(XLSX.SSF.format(MARCADORES.amarilloDecimal, 6)).toBe("6.0");
    expect(XLSX.SSF.format(MARCADORES.amarilloEntero, -1200)).toBe("-1,200");
  });
});

describe("parche de styles.xml y workbook.xml", () => {
  it("Arial 10 por defecto, una negrita, el amarillo como relleno 2 y los count al día", () => {
    const original = leer(libroDePrueba(), "/xl/styles.xml");
    expect(original).toContain("Calibri");
    const s = parchearStylesXml(original);
    expect(s).not.toContain("Calibri");
    expect(s).toMatch(/<fonts count="2"><font><sz val="10"\/><color theme="1"\/><name val="Arial"\/>/);
    expect(s).toMatch(/<fills count="3"><fill><patternFill patternType="none"\/><\/fill><fill><patternFill patternType="gray125"\/><\/fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"\/>/);
    const xfs = /<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/.exec(s);
    expect(xfs?.[2].match(/<xf /g)).toHaveLength(Number(xfs?.[1]));
    expect(xfs?.[2].match(/fillId="2"/g)).toHaveLength(2);
    expect(xfs?.[2].match(/fontId="1"/g)).toHaveLength(1);
    // El xf 0 (General) queda como estaba.
    expect(xfs?.[2]).toMatch(/^<xf numFmtId="0" fontId="0" fillId="0"/);
  });

  it("lanza si el styles.xml no es el que escribe SheetJS", () => {
    expect(() => parchearStylesXml("<styleSheet/>")).toThrow(/styles.xml inesperado/);
    expect(() => parchearStylesXml('<fonts count="1"><font/></fonts><fills count="3"></fills><cellXfs count="1"><xf/></cellXfs>')).toThrow(/2 rellenos/);
  });

  it("calcPr después de definedNames (o de sheets), una sola vez", () => {
    const wb = '<workbook><sheets><sheet name="A"/></sheets><definedNames><definedName name="x">A!$A$1</definedName></definedNames></workbook>';
    const p = parchearWorkbookXml(wb);
    expect(p).toContain('</definedNames><calcPr fullCalcOnLoad="1"/></workbook>');
    expect(parchearWorkbookXml(p)).toBe(p);
    expect(parchearWorkbookXml('<workbook><sheets><sheet name="A"/></sheets></workbook>')).toContain('</sheets><calcPr fullCalcOnLoad="1"/>');
    expect(() => parchearWorkbookXml("<workbook/>")).toThrow();
  });

  it("el libro parchado se vuelve a leer con SheetJS, con la fórmula y el nombre", () => {
    const bytes = parchearLibro(libroDePrueba(), XLSX.CFB);
    const wb = XLSX.read(bytes, { type: "array" });
    expect(wb.Sheets.Resumen.C3.f).toBe("B2*2");
    expect(wb.Workbook?.Names?.[0]).toMatchObject({ Name: "Objetivo", Ref: "Resumen!$B$2" });
    expect(leer(bytes, "/xl/workbook.xml")).toMatch(/<\/definedNames><calcPr fullCalcOnLoad="1"\/>/);
  });
});
