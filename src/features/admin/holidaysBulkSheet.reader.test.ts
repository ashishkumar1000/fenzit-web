import { describe, expect, it } from "bun:test";
import ExcelJS from "exceljs";
import { readHolidaySheet } from "./holidaysBulkSheet";
import { storeZip, XLSX_CONTENT_TYPES } from "./holidaysBulkSheetTestSupport";

/**
 * The xlsx reader's failure and edge paths: a valid archive that holds no
 * worksheet, inline-string cells, blank filler rows, an Offices cell with no
 * names, and the workbook-order rule that picks the first tab the user sees
 * (not the lowest-numbered part Excel happened to keep).
 */

const OFFICES = [{ name: "Head Office" }];

function sheetXml(rows: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>${rows}</sheetData>
</worksheet>`;
}

function workbookXml(rid: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Holidays" sheetId="1" r:id="${rid}"/></sheets>
</workbook>`;
}

function relsXml(relationships: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${relationships}
</Relationships>`;
}

function rel(id: string, target: string): string {
  return `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${target}"/>`;
}

function dataRow(row: number, date: string, name: string, inline = false): string {
  const nameCell = inline
    ? `<c r="B${row}" t="inlineStr"><is><t>${name}</t></is></c>`
    : `<c r="B${row}"><v>${name}</v></c>`;
  return `<row r="${row}"><c r="A${row}"><v>${date}</v></c>${nameCell}</row>`;
}

describe("readHolidaySheet: the reader's edge paths", () => {
  it("rejects a valid archive that holds no worksheet", async () => {
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["readme.txt", "not a workbook"],
    ]);
    const result = await readHolidaySheet(new File([zip], "noworksheet.xlsx"), OFFICES);
    expect(result.rows).toEqual([]);
    expect(result.generatedOn).toBeNull();
    expect(result.problems).toEqual([
      {
        row: 0,
        date: null,
        name: null,
        message:
          "This file could not be read as an Excel (.xlsx) sheet. Download the template and fill it.",
      },
    ]);
  });

  it("reads inline strings and skips a blank filler row without a problem", async () => {
    const rows = [
      dataRow(1, "Date", "Holiday Name"),
      dataRow(2, "2026-08-15", "Independence Day", true),
      `<row r="3"><c r="A3"/></row>`,
      dataRow(4, "2026-10-02", "Gandhi Jayanti"),
    ].join("");
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/worksheets/sheet1.xml", sheetXml(rows)],
    ]);
    const result = await readHolidaySheet(new File([zip], "inline.xlsx"), OFFICES);
    expect(result.problems).toEqual([]);
    expect(result.rows.map((r) => [r.row, r.date, r.name])).toEqual([
      [2, "2026-08-15", "Independence Day"],
      [4, "2026-10-02", "Gandhi Jayanti"],
    ]);
  });

  it("skips a self-closing empty row without merging the row that follows it", async () => {
    const rows = [
      dataRow(1, "Date", "Holiday Name"),
      dataRow(2, "2026-08-15", "Independence Day"),
      `<row r="3"/>`,
      dataRow(4, "2026-10-02", "Gandhi Jayanti"),
    ].join("");
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/worksheets/sheet1.xml", sheetXml(rows)],
    ]);
    const result = await readHolidaySheet(new File([zip], "self-closing.xlsx"), OFFICES);
    expect(result.problems).toEqual([]);
    expect(result.rows.map((r) => [r.row, r.date, r.name])).toEqual([
      [2, "2026-08-15", "Independence Day"],
      [4, "2026-10-02", "Gandhi Jayanti"],
    ]);
  });

  it("asks for at least one office when the Offices cell holds only separators", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Holidays");
    ws.addRow(["Date", "Holiday Name", "Description (optional)", "Offices (optional)"]);
    ws.addRow(["2026-08-15", "Independence Day", null, " , ; "]);
    const buffer = await wb.xlsx.writeBuffer();
    const result = await readHolidaySheet(new File([buffer], "blank-offices.xlsx"), OFFICES);
    expect(result.rows).toEqual([]);
    expect(result.problems).toEqual([
      {
        row: 2,
        date: "2026-08-15",
        name: "Independence Day",
        message: "Name at least one office, or leave the cell blank for every office.",
      },
    ]);
  });

  it("picks the first worksheet in workbook order when Excel kept sheet1 second", async () => {
    const first = dataRow(1, "Date", "Holiday Name") + dataRow(2, "2026-08-15", "Second Tab");
    const second = dataRow(1, "Date", "Holiday Name") + dataRow(2, "2026-08-15", "First Tab");
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/workbook.xml", workbookXml("rId1")],
      ["xl/_rels/workbook.xml.rels", relsXml(rel("rId1", "worksheets/sheet2.xml"))],
      ["xl/worksheets/sheet1.xml", sheetXml(second)],
      ["xl/worksheets/sheet2.xml", sheetXml(first)],
    ]);
    const result = await readHolidaySheet(new File([zip], "reordered.xlsx"), OFFICES);
    expect(result.problems).toEqual([]);
    expect(result.rows.map((r) => r.name)).toEqual(["Second Tab"]);
  });

  it("falls back to the lowest part when workbook rels omit the target or the part", async () => {
    const rows = dataRow(1, "Date", "Holiday Name") + dataRow(2, "2026-08-15", "Only Tab");
    const noTarget = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/workbook.xml", workbookXml("rId1")],
      ["xl/_rels/workbook.xml.rels", relsXml(`<Relationship Id="rId1" Type="x"/>`)],
      ["xl/worksheets/sheet1.xml", sheetXml(rows)],
    ]);
    const targetless = await readHolidaySheet(new File([noTarget], "no-target.xlsx"), OFFICES);
    expect(targetless.rows.map((r) => r.name)).toEqual(["Only Tab"]);

    const missingPart = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/workbook.xml", workbookXml("rId1")],
      ["xl/_rels/workbook.xml.rels", relsXml(rel("rId1", "worksheets/missing.xml"))],
      ["xl/worksheets/sheet1.xml", sheetXml(rows)],
    ]);
    const missing = await readHolidaySheet(new File([missingPart], "missing.xlsx"), OFFICES);
    expect(missing.rows.map((r) => r.name)).toEqual(["Only Tab"]);
  });

  it("falls back when no relationship matches the workbook's first sheet", async () => {
    const rows = dataRow(1, "Date", "Holiday Name") + dataRow(2, "2026-08-15", "Only Tab");
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/workbook.xml", workbookXml("rId1")],
      ["xl/_rels/workbook.xml.rels", relsXml(rel("rId9", "worksheets/sheet1.xml"))],
      ["xl/worksheets/sheet1.xml", sheetXml(rows)],
    ]);
    const result = await readHolidaySheet(new File([zip], "no-match.xlsx"), OFFICES);
    expect(result.rows.map((r) => r.name)).toEqual(["Only Tab"]);
  });

  it("prefers a sheet named Holidays over the first tab", async () => {
    const instructions = `<sheets><sheet name="Instructions" sheetId="1" r:id="rId1"/><sheet name="Holidays" sheetId="2" r:id="rId2"/></sheets>`;
    const firstSheet = dataRow(1, "Date", "Holiday Name") + dataRow(2, "2026-08-15", "Wrong Tab");
    const dataSheet = dataRow(1, "Date", "Holiday Name") + dataRow(2, "2026-09-05", "Right Tab");
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      [
        "xl/workbook.xml",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${instructions}</workbook>`,
      ],
      [
        "xl/_rels/workbook.xml.rels",
        relsXml(rel("rId1", "worksheets/sheet1.xml") + rel("rId2", "worksheets/sheet2.xml")),
      ],
      ["xl/worksheets/sheet1.xml", sheetXml(firstSheet)],
      ["xl/worksheets/sheet2.xml", sheetXml(dataSheet)],
    ]);
    const result = await readHolidaySheet(new File([zip], "named.xlsx"), OFFICES);
    expect(result.problems).toEqual([]);
    expect(result.rows.map((r) => r.name)).toEqual(["Right Tab"]);
  });

  it("keeps row 1 as data when A1 is not the Date header (matches the backend)", async () => {
    const rows =
      dataRow(1, "2026-01-26", "Republic Day") + dataRow(2, "2026-08-15", "Independence Day");
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/workbook.xml", workbookXml("rId1")],
      ["xl/_rels/workbook.xml.rels", relsXml(rel("rId1", "worksheets/sheet1.xml"))],
      ["xl/worksheets/sheet1.xml", sheetXml(rows)],
    ]);
    const result = await readHolidaySheet(new File([zip], "headerless.xlsx"), OFFICES);
    expect(result.problems).toEqual([]);
    expect(result.rows.map((r) => [r.row, r.date, r.name])).toEqual([
      [1, "2026-01-26", "Republic Day"],
      [2, "2026-08-15", "Independence Day"],
    ]);
  });

  it("preserves explicit All Offices versus a blank cell in the reader output", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Holidays");
    ws.addRow(["Date", "Holiday Name", "Description (optional)", "Offices (optional)"]);
    ws.addRow(["2026-08-15", "Independence Day", null, "All Offices"]);
    ws.addRow(["2026-08-16", "Blank Cell", null, null]);
    const result = await readHolidaySheet(
      new File([await wb.xlsx.writeBuffer()], "all-vs-blank.xlsx"),
      OFFICES,
    );
    expect(result.problems).toEqual([]);
    expect(result.rows.map((r) => [r.name, r.scope, r.officesRaw])).toEqual([
      ["Independence Day", "all", "All Offices"],
      ["Blank Cell", "all", null],
    ]);
  });

  it("keeps shared-string indexes aligned across a mid-list <si/> and reads inline <t/> parts", async () => {
    const sharedStrings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">
<si><t>Date</t></si><si><t>Holiday Name</t></si><si/><si><t>Diwali</t></si>
</sst>`;
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
<row r="2"><c r="A2"><v>2026-11-08</v></c><c r="B2" t="s"><v>3</v></c></row>
<row r="3"><c r="A3"><v>2026-11-09</v></c><c r="B3" t="s"><v>2</v></c></row>
<row r="4"><c r="A4"><v>2026-11-10</v></c><c r="B4" t="inlineStr"><is><t/><t>Inline After</t></is></c></row>
</sheetData>
</worksheet>`;
    const zip = storeZip([
      ["[Content_Types].xml", XLSX_CONTENT_TYPES],
      ["xl/sharedStrings.xml", sharedStrings],
      ["xl/worksheets/sheet1.xml", sheet],
    ]);
    const result = await readHolidaySheet(new File([zip], "shared-empty.xlsx"), OFFICES);
    expect(result.rows.map((r) => [r.row, r.date, r.name])).toEqual([
      [2, "2026-11-08", "Diwali"],
      [4, "2026-11-10", "Inline After"],
    ]);
    expect(result.problems).toEqual([
      { row: 3, date: "2026-11-09", name: null, message: "Give the holiday a name." },
    ]);
  });
});
